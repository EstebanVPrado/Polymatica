import { parseMarkdownToBlocks } from './markdown'
import type { ChatQuote, NoteBlock } from './types'

const MARKDOWN_FENCE = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/

/** Turn a model-written note body into blocks the editor can save. */
export function noteBlocksFromMarkdown(markdown: string): NoteBlock[] {
  const trimmed = markdown.trim()
  if (!trimmed) return []
  const fenced = trimmed.match(MARKDOWN_FENCE)
  const body = fenced ? fenced[1] : trimmed
  return parseMarkdownToBlocks(body).map(padTable)
}

export function noteFileTitle(title: string): string {
  const cleaned = title
    .replace(/\.md$/i, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim()
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'New note'
  return cleaned
}

export function userAskedForTable(text: string): boolean {
  return /\btable\b/i.test(text)
}

/** The user asked for a note to be written, rather than asking how notes work. */
export function userAskedForNote(text: string): boolean {
  if (/\bhow (?:do|can|to|would)\b/i.test(text)) return false
  return /\b(?:create|make|write|save)\b/i.test(text) && /\bnote\b/i.test(text)
}

export function titleFromBlocks(blocks: NoteBlock[]): string {
  const heading = blocks.find((block) => block.type === 'h1' || block.type === 'h2')
  const title = heading?.content?.replace(/[#*_]/g, '').trim()
  return title || 'New note'
}

export function blocksIncludeTable(blocks: NoteBlock[]): boolean {
  return blocks.some((block) => block.type === 'table' && (block.tableCells?.length ?? 0) > 1)
}

/**
 * A full-document quote is already in the prompt. A single page is not enough
 * when the user asks about a range that may sit on other pages.
 */
export function quoteCoversPdf(quote: ChatQuote): boolean {
  if (!quote.fileContext || !quote.fileId) return false
  const text = quote.text.trim()
  if (text.length < 800) return false
  if (/^From .+, page \d+ of \d+:/.test(text)) return false
  return true
}

/** A viewer page chip. It carries that page, not the rest of the file. */
export function isPdfPageAttachment(attachment: { id: string }): boolean {
  return attachment.id.includes(':page:')
}

/**
 * A PDF card in the composer. The card means the whole file is sent to Claude.
 * A single-page chip is not this card.
 */
export function isWholePdfAttachment(attachment: {
  id: string
  kind: string
  name: string
  fileId?: string
}): boolean {
  if (attachment.kind !== 'file' || !attachment.fileId) return false
  if (!attachment.name.toLowerCase().endsWith('.pdf')) return false
  return !isPdfPageAttachment(attachment)
}

export function pdfStemMentioned(userText: string, fileName: string): boolean {
  if (!fileName.toLowerCase().endsWith('.pdf')) return false
  const stem = fileName.replace(/\.pdf$/i, '').trim()
  if (stem.length < 3) return false
  return userText.toLowerCase().includes(stem.toLowerCase())
}

/** Keep a short confirmation in the thread. The table lives in the note. */
export function assistantTextForCreatedNote(streamed: string, toolMessage: string): string {
  const fallback = toolMessage.trim() || 'Here is the note you asked for.'
  const text = streamed.trim()
  if (!text) return fallback
  const tableLines = text.split('\n').filter((line) => line.includes('|')).length
  if (text.length > 500 || tableLines >= 3) return fallback
  return text
}

function padTable(block: NoteBlock): NoteBlock {
  if (block.type !== 'table' || !block.tableCells?.length) return block
  const width = Math.max(...block.tableCells.map((row) => row.length))
  return {
    ...block,
    tableCells: block.tableCells.map((row) => {
      const next = [...row]
      while (next.length < width) next.push('')
      return next
    }),
  }
}
