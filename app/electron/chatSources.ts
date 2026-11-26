import type { ChatMessage } from '../shared/types'
import { isPdfPageAttachment, pdfStemMentioned, quoteCoversPdf } from '../shared/chatNote'

const MAX_DOCUMENT_CHARS = 80_000

export type WorkspacePdf = { id: string; name: string }

/**
 * PDF text that is not already inside a full-document quote.
 * Attached PDFs and PDFs named in the latest prompt are included.
 */
export async function documentContextForChat(input: {
  messages: ChatMessage[]
  userText: string
  pdfs: WorkspacePdf[]
  readPdfText: (fileId: string) => Promise<string>
  /** Whole-file PDF cards. Those bytes go to Claude, so this text is not also sent. */
  skipFileIds?: Set<string>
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
  for (const pdf of wanted) {
    let text = ''
    try {
      text = (await input.readPdfText(pdf.id)).trim()
    } catch {
      text = '(Could not read this PDF.)'
    }
    if (!text) text = '(This PDF has no selectable text.)'
    const chunk = `From ${pdf.name}:\n${text}`
    if (used + chunk.length > MAX_DOCUMENT_CHARS) {
      const room = MAX_DOCUMENT_CHARS - used
      if (room > 400) chunks.push(chunk.slice(0, room).trimEnd())
      break
    }
    chunks.push(chunk)
    used += chunk.length + 2
  }
  return chunks.join('\n\n')
}
