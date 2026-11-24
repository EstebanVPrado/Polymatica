import fs from 'node:fs'
import path from 'node:path'
import { streamText } from 'ai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { promptTextForModel, type ChatMessage, type ChatQuote, type WorkspaceFile } from '../shared/types'
import { ANTHROPIC_API_MODEL } from '../shared/models'
import { readEnvFile } from './env'
import { polymathSystem } from './polymath'

export type StreamPush = (payload: { chatId: string; chunk: string; done?: boolean; error?: string }) => void

function loadChat(abs: string): WorkspaceFile['messages'] & object {
  const data = JSON.parse(fs.readFileSync(abs, 'utf8'))
  return data
}

export function saveChat(abs: string, body: Record<string, unknown>) {
  fs.writeFileSync(abs, JSON.stringify(body, null, 2) + '\n')
}

export function readChatBundle(abs: string) {
  return JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>
}

function modelFromId(modelId: string, env: Record<string, string>) {
  if (modelId.startsWith('anthropic/') && env.ANTHROPIC_API_KEY) {
    const anthropic = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })
    return anthropic(ANTHROPIC_API_MODEL)
  }
  if (modelId.startsWith('gpt-') && env.OPENAI_API_KEY) {
    const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY })
    return openai(modelId)
  }
  if (modelId.startsWith('gemini') && env.GOOGLE_API_KEY) {
    const google = createGoogleGenerativeAI({ apiKey: env.GOOGLE_API_KEY })
    return google('gemini-2.0-flash')
  }
  if (modelId.startsWith('deepseek') && env.DEEPSEEK_API_KEY) {
    const deepseek = createOpenAI({
      apiKey: env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com/v1',
    })
    return deepseek('deepseek-chat')
  }
  if (modelId.startsWith('azure') && env.AZURE_OPENAI_API_KEY && env.AZURE_OPENAI_ENDPOINT) {
    const apiVersion = env.AZURE_OPENAI_API_VERSION || '2024-10-21'
    const azure = createOpenAI({
      apiKey: env.AZURE_OPENAI_API_KEY,
      baseURL: `${env.AZURE_OPENAI_ENDPOINT.replace(/\/$/, '')}/openai/deployments/${env.AZURE_OPENAI_DEPLOYMENT}?api-version=${apiVersion}`,
    })
    return azure('gpt-4o')
  }
  return null
}

export async function runAgentCompletion(opts: {
  envPath: string
  chatAbs: string
  chatId: string
  modelId: string
  userText: string
  contextSummary: string
  mode?: 'agent' | 'polymath'
  contextNoteIds?: string[]
  attachments?: ChatMessage['attachments']
  quotes?: ChatQuote[]
  push: StreamPush
}) {
  const env = readEnvFile(opts.envPath)
  const model = modelFromId(opts.modelId, env)
  const bundle = readChatBundle(opts.chatAbs)
  const messages = (bundle.messages as ChatMessage[]) ?? []

  const userMsg: ChatMessage = {
    id: `u-${Date.now()}`,
    role: 'user',
    content: opts.userText,
    timestamp: 'Just now',
    contextRefs: opts.contextNoteIds?.length ? opts.contextNoteIds : undefined,
    attachments: opts.attachments?.length ? opts.attachments : undefined,
    quotes: opts.quotes?.length ? opts.quotes : undefined,
  }
  messages.push(userMsg)

  if (!model) {
    const assistantMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content:
        'No model is configured. Add a provider API key in **Settings → Models**.',
      timestamp: 'Just now',
    }
    messages.push(assistantMsg)
    bundle.messages = messages
    saveChat(opts.chatAbs, bundle)
    opts.push({ chatId: opts.chatId, chunk: assistantMsg.content, done: true })
    return
  }

  const system =
    opts.mode === 'polymath'
      ? polymathSystem(opts.contextSummary)
      : opts.contextSummary
        ? `You are Polymatica AI. The user attached context:\n${opts.contextSummary}`
        : 'You are Polymatica AI, a concise research assistant.'

  let full = ''
  let failed: string | null = null
  const result = streamText({
    model,
    system,
    messages: messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: promptTextForModel(m.content, m.quotes) })),
  })

  try {
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') {
        full += part.textDelta
        opts.push({ chatId: opts.chatId, chunk: part.textDelta })
      } else if (part.type === 'error') {
        failed = errorMessage(part.error)
      }
    }
  } catch (error) {
    failed = errorMessage(error)
  }

  if (!full.trim()) {
    full = failed || 'The model returned an empty reply.'
  }

  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}`,
    role: 'assistant',
    model: opts.modelId,
    content: full,
    timestamp: 'Just now',
  }
  messages.push(assistantMsg)
  bundle.messages = messages
  bundle.selectedModel = opts.modelId
  saveChat(opts.chatAbs, bundle)
  opts.push({
    chatId: opts.chatId,
    chunk: '',
    done: true,
    error: failed ?? undefined,
  })
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'The model request failed.'
}