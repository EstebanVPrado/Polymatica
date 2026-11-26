import fs from 'node:fs'
import { jsonSchema, streamText, tool, type CoreMessage, type FilePart, type TextPart } from 'ai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { promptTextForModel, type ChatMessage, type ChatQuote, type WorkspaceFile } from '../shared/types'
import {
  assistantTextForCreatedNote,
  blocksIncludeTable,
  noteBlocksFromMarkdown,
  titleFromBlocks,
  isWholePdfAttachment,
  userAskedForNote,
  userAskedForTable,
} from '../shared/chatNote'
import { ANTHROPIC_API_MODEL } from '../shared/models'
import { usageBillingFields } from '../shared/conversationCost'
import { documentContextForChat, type WorkspacePdf } from './chatSources'
import { readEnvFile } from './env'
import { polymathSystem } from './polymath'

const CREATE_NOTE_INSTRUCTIONS = `You can create a note in the user's workspace with the create_note tool.

When the user asks you to create, make, write, or save a note, page, or table, call create_note in this turn. Put a short confirmation in the message field, such as "Here is a note with the table you requested." Put the note itself in markdown. Do not paste the table or the rest of the note into the chat.

Write the note in markdown. For a table, use a GitHub-flavored markdown table: a header row, a separator row, then one row per item. Do not wrap the table in a code fence. Keep Unicode text, including Sanskrit, as it appears in the source.

Document text below, and any passage already in the user message, is the source. Copy wording that is already there. If the user asks for a language the document does not contain, translate from the source into that language. Include every item they named, such as each verse in a numbered range. If the document has no selectable text for what they asked, say that in the message and do not invent the missing source text. Do not call create_note for an ordinary question that does not ask for a note. This tool creates a new note. It does not edit an existing one.`

type CreateNoteArgs = {
  title: string
  message: string
  markdown: string
}

export type StreamPush = (payload: { chatId: string; chunk: string; done?: boolean; error?: string }) => void

export type CreatedNote = { id: string; name: string }

export type AgentCompletionResult = { noteId?: string }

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
  pdfs?: WorkspacePdf[]
  readPdfText?: (fileId: string) => Promise<string>
  /** Bytes of a workspace PDF. A PDF card sends this file to Claude. */
  readPdfBytes?: (fileId: string) => Promise<Buffer>
  createNote?: (input: { title: string; markdown: string; project?: string }) => CreatedNote
  push: StreamPush
}): Promise<AgentCompletionResult> {
  const env = readEnvFile(opts.envPath)
  const model = modelFromId(opts.modelId, env)
  const bundle = readChatBundle(opts.chatAbs)
  const messages = (bundle.messages as ChatMessage[]) ?? []
  const project =
    typeof bundle.project === 'string' && bundle.project.trim() ? bundle.project.trim() : undefined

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
    return {}
  }

  const sendPdfFiles = opts.modelId.startsWith('anthropic/') && Boolean(opts.readPdfBytes)
  const pdfCards = new Map<string, string>()
  if (sendPdfFiles) {
    for (const message of messages) {
      for (const attachment of message.attachments ?? []) {
        if (!isWholePdfAttachment(attachment) || !attachment.fileId) continue
        pdfCards.set(attachment.fileId, attachment.name)
      }
    }
  }

  const documents =
    opts.readPdfText && opts.pdfs
      ? await documentContextForChat({
          messages,
          userText: opts.userText,
          pdfs: opts.pdfs,
          readPdfText: opts.readPdfText,
          skipFileIds: new Set(pdfCards.keys()),
        })
      : ''

  const base =
    opts.mode === 'polymath'
      ? polymathSystem(opts.contextSummary)
      : opts.contextSummary
        ? `You are Polymatica AI. The user attached context:\n${opts.contextSummary}`
        : 'You are Polymatica AI, a concise research assistant.'
  const source = documents.trim()
    ? `\n\nDocuments the user pointed at. Use this text as the source:\n${documents.trim()}`
    : ''
  const pdfNote =
    pdfCards.size > 0
      ? '\n\nA PDF card on a user message is the complete PDF file, attached to that message. Read that file. It is not an excerpt, and it was not cut off.'
      : ''
  const system = `${base}\n\n${CREATE_NOTE_INSTRUCTIONS}${pdfNote}${source}`

  const createdNote: { current: CreatedNote | null } = { current: null }
  let toolMessage = ''
  const createNote = tool({
    description:
      'Create a new markdown note in the workspace and show it as a card in the chat. Use this when the user asks for a note, page, or table to be created or saved. Do not use it to edit a note that already exists.',
    parameters: jsonSchema<CreateNoteArgs>({
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Note title, without .md.' },
        message: {
          type: 'string',
          description:
            'Short confirmation shown above the note card. Do not include the table.',
        },
        markdown: {
          type: 'string',
          description:
            'Note body in markdown. A requested table is a GitHub-flavored markdown table, not a code fence.',
        },
      },
      required: ['title', 'message', 'markdown'],
    }),
    execute: async (args) => {
      const title = typeof args?.title === 'string' ? args.title.trim() : ''
      const message = typeof args?.message === 'string' ? args.message.trim() : ''
      const markdown = typeof args?.markdown === 'string' ? args.markdown : ''
      if (!title) return { created: false, error: 'Give the note a title.' }
      if (!markdown.trim()) return { created: false, error: 'The note body was empty.' }
      if (markdown.length > 120_000) return { created: false, error: 'The note is too long.' }
      const blocks = noteBlocksFromMarkdown(markdown)
      if (blocks.length === 0) {
        return { created: false, error: 'The note body did not contain any blocks.' }
      }
      if (userAskedForTable(opts.userText) && !blocksIncludeTable(blocks)) {
        return {
          created: false,
          error:
            'The user asked for a table. Include a GitHub-flavored markdown table with a header row, a separator, and one row per item, then call create_note again. Do not wrap the table in a code fence.',
        }
      }
      if (!opts.createNote) return { created: false, error: 'Notes cannot be created from this chat.' }
      try {
        const note = opts.createNote({ title, markdown, project })
        createdNote.current = note
        toolMessage = message
        return { created: true, title: note.name }
      } catch (error) {
        return { created: false, error: errorMessage(error) }
      }
    },
  })

  let full = ''
  let failed: string | null = null
  const modelMessages: CoreMessage[] = []
  for (const message of messages) {
    if (message.role !== 'user' && message.role !== 'assistant') continue
    if (message.role === 'assistant') {
      modelMessages.push({
        role: 'assistant',
        content: promptTextForModel(message.content, message.quotes),
      })
      continue
    }
    modelMessages.push({
      role: 'user',
      content: await userContentForModel(message, pdfCards, opts.readPdfBytes),
    })
  }

  const result = streamText({
    model,
    system,
    tools: { create_note: createNote },
    maxSteps: 4,
    messages: modelMessages,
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

  if (!createdNote.current && opts.createNote && userAskedForNote(opts.userText)) {
    const blocks = noteBlocksFromMarkdown(full)
    const wantedTable = userAskedForTable(opts.userText)
    const usable = wantedTable ? blocksIncludeTable(blocks) : blocks.length > 0 && full.trim().length > 40
    if (usable) {
      try {
        createdNote.current = opts.createNote({
          title: titleFromBlocks(blocks),
          markdown: full,
          project,
        })
        if (!toolMessage) toolMessage = 'Here is the note you asked for.'
      } catch {
        /* Keep the text reply when the note cannot be written. */
      }
    }
  }

  const created = createdNote.current
  const content = created
    ? assistantTextForCreatedNote(full, toolMessage)
    : full.trim() || failed || 'The model returned an empty reply.'

  let billing: Pick<ChatMessage, 'usage' | 'tokens' | 'cost'> | null = null
  try {
    const usage = await result.usage
    billing = usageBillingFields(
      opts.modelId,
      usage.promptTokens ?? 0,
      usage.completionTokens ?? 0,
      usage.totalTokens
    )
  } catch {
    /* Usage unavailable. */
  }

  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}`,
    role: 'assistant',
    model: opts.modelId,
    content,
    timestamp: 'Just now',
    createdFileId: created?.id,
    ...(billing ?? {}),
  }
  messages.push(assistantMsg)
  bundle.messages = messages
  bundle.selectedModel = opts.modelId
  saveChat(opts.chatAbs, bundle)
  opts.push({
    chatId: opts.chatId,
    chunk: '',
    done: true,
    error: created ? undefined : failed ?? undefined,
  })
  return { noteId: created?.id }
}

/** The user's words, plus the PDF files named by cards on that message. */
async function userContentForModel(
  message: ChatMessage,
  pdfCards: Map<string, string>,
  readPdfBytes?: (fileId: string) => Promise<Buffer>
): Promise<string | Array<TextPart | FilePart>> {
  const attached: { fileId: string; name: string }[] = []
  const seen = new Set<string>()
  for (const attachment of message.attachments ?? []) {
    if (!isWholePdfAttachment(attachment) || !attachment.fileId) continue
    if (!pdfCards.has(attachment.fileId) || seen.has(attachment.fileId)) continue
    seen.add(attachment.fileId)
    attached.push({ fileId: attachment.fileId, name: attachment.name })
  }
  const quotes = (message.quotes ?? []).filter(
    (quote) => !(quote.fileContext && quote.fileId && seen.has(quote.fileId))
  )
  const text = promptTextForModel(message.content, quotes)
  if (attached.length === 0 || !readPdfBytes) return text

  const parts: Array<TextPart | FilePart> = []
  for (const pdf of attached) {
    try {
      parts.push({
        type: 'file',
        data: await readPdfBytes(pdf.fileId),
        mimeType: 'application/pdf',
        filename: pdf.name,
      })
    } catch {
      parts.push({ type: 'text', text: `(Could not read ${pdf.name}.)` })
    }
  }
  parts.push({
    type: 'text',
    text: text || 'The user attached this PDF.',
  })
  return parts
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'The model request failed.'
}