import fs from 'node:fs'
import path from 'node:path'
import { streamText } from 'ai'
import { createAnthropic } from '@ai-sdk/anthropic'
import type {
  ChatMessage,
  LiteratureScope,
  LiteratureSource,
  NoteBlock,
} from '../shared/types'
import { literatureScopePhrase } from '../shared/literatureFields'
import { NOTES_FOLDER } from '../shared/types'
import { serializeBlocksToMarkdown } from '../shared/markdown'
import { searchOpenAlex, type OpenAlexWork } from './openalex'
import { readChatBundle, saveChat } from './chat'
import { ANTHROPIC_API_MODEL } from '../shared/models'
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

async function relationText(
  question: string,
  source: LiteratureSource | OpenAlexWork,
  env: Record<string, string>,
  scopes: LiteratureScope[]
): Promise<string> {
  const fields = literatureScopePhrase(scopes)
  const snippet = source.abstract || source.title
  const frame = fields ? ` within ${fields}` : ''
  const fallback = `In the context of "${question.slice(0, 120)}"${frame}, this source is relevant because it discusses ${snippet.slice(0, 160)}…`
  const key = env.ANTHROPIC_API_KEY
  if (!key) return fallback
  try {
    const anthropic = (await import('@ai-sdk/anthropic')).createAnthropic({ apiKey: key })
    const result = streamText({
      model: anthropic(ANTHROPIC_API_MODEL),
      prompt: `Write 2-3 sentences explaining how this paper relates to the research question.${fields ? ` Prefer the perspective of these fields: ${fields}.` : ''}\n\nQuestion: ${question}\n\nPaper: ${source.title}\nAuthors: ${source.authors}\nAbstract: ${source.abstract ?? 'N/A'}`,
    })
    let text = ''
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') text += part.textDelta
      if (part.type === 'error') return fallback
    }
    return text.trim() || fallback
  } catch {
    return fallback
  }
}

export async function buildReviewNote(
  projectRoot: string,
  question: string,
  sources: LiteratureSource[],
  envPath: string,
  scopes: LiteratureScope[] = []
): Promise<{ relPath: string; title: string; blocks: NoteBlock[] }> {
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

  for (const source of sources) {
    const content = await relationText(question, source, env, scopes)
    blocks.push({
      id: `pc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'paperCard',
      content,
      paperTitle: source.title,
      paperUrl: source.url,
      paperAuthors: source.authors,
      paperYear: source.year,
      paperAbstract: source.abstract,
      sourceKind: source.kind,
      sourceId: source.id,
    })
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
    blocks,
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, serializeBlocksToMarkdown(file))
  return { relPath, title, blocks }
}

export function persistLiteratureChat(
  chatAbs: string,
  patch: {
    messages?: ChatMessage[]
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