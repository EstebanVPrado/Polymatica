import fs from 'node:fs'
import path from 'node:path'
import { streamText } from 'ai'
import { createAnthropic } from '@ai-sdk/anthropic'
import type {
  ChatMessageUsage,
  LiteratureScope,
  LiteratureSource,
  NoteBlock,
} from '../shared/types'
import { usageBillingFields, mergeUsageTotals } from '../shared/conversationCost'
import { literatureScopePhrase } from '../shared/literatureFields'
import { NOTES_FOLDER } from '../shared/types'
import { serializeBlocksToMarkdown } from '../shared/markdown'
import { searchOpenAlex, type OpenAlexWork } from './openalex'
import { readChatBundle, saveChat } from './chat'
import { ANTHROPIC_API_MODEL, DEFAULT_MODEL_ID } from '../shared/models'
import { readEnvFile } from './env'

export async function suggestLiteratureSources(
  question: string,
  mailto: string
): Promise<LiteratureSource[]> {
  const works = await searchOpenAlex(question, mailto)
  return works.slice(0, 10).map((w, i) => ({
    id: w.id,
    title: w.title,
    url: w.url,
    kind: 'web' as const,
    authors: w.authors,
    year: w.year,
    abstract: w.abstract,
    selected: i < 4,
  }))
}

type RelationTextResult = { text: string; usage?: ChatMessageUsage }

async function relationText(
  question: string,
  source: LiteratureSource | OpenAlexWork,
  env: Record<string, string>,
  scopes: LiteratureScope[]
): Promise<RelationTextResult> {
  const fields = literatureScopePhrase(scopes)
  const snippet = source.abstract || source.title
  const frame = fields ? ` within ${fields}` : ''
  const fallback = `In the context of "${question.slice(0, 120)}"${frame}, this source is relevant because it discusses ${snippet.slice(0, 160)}…`
  const key = env.ANTHROPIC_API_KEY
  if (!key) return { text: fallback }
  try {
    const anthropic = (await import('@ai-sdk/anthropic')).createAnthropic({ apiKey: key })
    const result = streamText({
      model: anthropic(ANTHROPIC_API_MODEL),
      prompt: `Write 2-3 sentences explaining how this paper relates to the research question.${fields ? ` Prefer the perspective of these fields: ${fields}.` : ''}\n\nQuestion: ${question}\n\nPaper: ${source.title}\nAuthors: ${source.authors}\nAbstract: ${source.abstract ?? 'N/A'}`,
    })
    let text = ''
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') text += part.textDelta
      if (part.type === 'error') return { text: fallback }
    }
    let usage: ChatMessageUsage | undefined
    try {
      const raw = await result.usage
      const billing = usageBillingFields(
        DEFAULT_MODEL_ID,
        raw.promptTokens ?? 0,
        raw.completionTokens ?? 0,
        raw.totalTokens
      )
      usage = billing?.usage
    } catch {
      /* ignore */
    }
    return { text: text.trim() || fallback, usage }
  } catch {
    return { text: fallback }
  }
}

export async function buildReviewNote(
  projectRoot: string,
  question: string,
  sources: LiteratureSource[],
  envPath: string,
  scopes: LiteratureScope[] = [],
  project?: string,
  insertOrder?: (folder: string, name: string) => number
): Promise<{ relPath: string; title: string; blocks: NoteBlock[]; relationUsage?: ChatMessageUsage }> {
  const env = readEnvFile(envPath)
  const shortQ = question.length > 48 ? `${question.slice(0, 45)}…` : question
  const title = `Literature Review — ${shortQ}.md`
  const fields = literatureScopePhrase(scopes)
  const blocks: NoteBlock[] = [
    { id: `b-${Date.now()}-1`, type: 'h1', content: 'Literature overview' },
    { id: `b-${Date.now()}-2`, type: 'paragraph', content: `Research question: ${question}` },
  ]
  if (fields) {
    blocks.push({
      id: `b-${Date.now()}-fields`,
      type: 'paragraph',
      content: `Fields: ${fields}.`,
    })
  }
  blocks.push(
    {
      id: `b-${Date.now()}-3`,
      type: 'paragraph',
      content: `Synthesized from ${sources.length} approved source${sources.length === 1 ? '' : 's'} via OpenAlex.`,
    },
    { id: `b-${Date.now()}-4`, type: 'h2', content: 'Sources' }
  )

  const usageParts: ChatMessageUsage[] = []
  for (const source of sources) {
    const { text: content, usage } = await relationText(question, source, env, scopes)
    if (usage) usageParts.push(usage)
    const stamp = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    blocks.push({ id: `${stamp}-title`, type: 'h3', content: source.title })
    const byline = [source.authors, source.year].map((part) => part?.trim()).filter(Boolean).join(' · ')
    if (byline) blocks.push({ id: `${stamp}-meta`, type: 'paragraph', content: byline })
    if (source.url?.trim()) {
      blocks.push({ id: `${stamp}-url`, type: 'paragraph', content: source.url.trim() })
    }
    if (content.trim()) blocks.push({ id: `${stamp}-rel`, type: 'paragraph', content: content.trim() })
  }

  const relPath = path.join(NOTES_FOLDER, title)
  const abs = path.join(projectRoot, relPath)
  const file = {
    id: '',
    name: title,
    folder: NOTES_FOLDER,
    type: 'note' as const,
    extension: '.md' as const,
    icon: '📚',
    updatedAt: 'Just now',
    localPath: abs,
    project: project?.trim() || undefined,
    ...(insertOrder ? { order: insertOrder(NOTES_FOLDER, title) } : {}),
    blocks,
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, serializeBlocksToMarkdown(file))
  const relationUsage = mergeUsageTotals(usageParts) ?? undefined
  return { relPath, title, blocks, relationUsage }
}

export function persistLiteratureChat(
  chatAbs: string,
  patch: {
    messages?: import('../shared/types').ChatMessage[]
    literature?: Record<string, unknown>
    chatMode?: string
  }
) {
  const bundle = readChatBundle(chatAbs)
  if (patch.messages) bundle.messages = patch.messages
  if (patch.literature) bundle.literature = patch.literature
  if (patch.chatMode) bundle.chatMode = patch.chatMode
  saveChat(chatAbs, bundle)
}