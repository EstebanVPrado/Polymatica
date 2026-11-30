import type { ChatMessage } from '../shared/types'
import { isPdfPageAttachment, pdfStemMentioned, quoteCoversPdf } from '../shared/chatNote'
import { MIN_PDF_PROMPT_CHARS } from '../shared/models'

/** The budget a caller gets when it passes none: the floor of §4.5. */
const MAX_DOCUMENT_CHARS = MIN_PDF_PROMPT_CHARS

/** Smallest tail worth sending, so a leftover budget never yields a stub. */
const MIN_PDF_TAIL_CHARS = 400

export type WorkspacePdf = { id: string; name: string }

/**
 * PDF text that is not already inside a full-document quote.
 * Attached PDFs and PDFs named in the latest prompt are included.
 */
export async function documentContextForChat(input: {
  messages: ChatMessage[]
  userText: string
  pdfs: WorkspacePdf[]
  readPdfText: (fileId: string, maxChars?: number) => Promise<string>
  /** Whole-file PDF cards. Those bytes go to Claude, so this text is not also sent. */
  skipFileIds?: Set<string>
  /** Characters of PDF text this prompt may carry, from the model's window (§4.5). */
  maxChars?: number
}): Promise<string> {
  const covered = new Set<string>()
  for (const message of input.messages) {
    for (const quote of message.quotes ?? []) {
      if (quoteCoversPdf(quote) && quote.fileId) covered.add(quote.fileId)
    }
  }

  const wanted: WorkspacePdf[] = []
  const seen = new Set<string>()
  const want = (id: string, name: string) => {
    if (!id || seen.has(id) || covered.has(id) || input.skipFileIds?.has(id)) return
    if (!name.toLowerCase().endsWith('.pdf')) return
    seen.add(id)
    wanted.push({ id, name })
  }

  for (const message of input.messages) {
    for (const attachment of message.attachments ?? []) {
      if (!attachment.fileId || !attachment.name) continue
      if (isPdfPageAttachment(attachment)) continue
      want(attachment.fileId, attachment.name)
    }
  }
  for (const pdf of input.pdfs) {
    if (pdfStemMentioned(input.userText, pdf.name)) want(pdf.id, pdf.name)
  }

  const chunks: string[] = []
  let used = 0
  const budget = Math.max(MIN_PDF_TAIL_CHARS, input.maxChars ?? MAX_DOCUMENT_CHARS)
  for (const pdf of wanted) {
    const header = `From ${pdf.name}:\n`
    const separator = chunks.length > 0 ? 2 : 0
    // Leave the header and the blank line between PDFs inside the budget, so a
    // text that fills its room is never trimmed after the fact.
    const room = budget - used - separator - header.length
    if (room < MIN_PDF_TAIL_CHARS) break
    let text: string | null
    try {
      const raw = (await input.readPdfText(pdf.id, room)).trim()
      // Only the omission line came back, so the room left cannot hold one page.
      // The PDF is left out instead of sending a header with nothing under it.
      text = raw && !raw.includes('[page ') ? null : raw
    } catch {
      text = '(Could not read this PDF.)'
    }
    if (text === null) break
    if (!text) text = '(This PDF has no selectable text.)'
    if (text.length > room) text = text.slice(0, room).trimEnd()
    chunks.push(`${header}${text}`)
    used += separator + header.length + text.length
  }
  return chunks.join('\n\n')
}
