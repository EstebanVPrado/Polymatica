import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const nodeRequire = createRequire(__filename)

const MAX_PDF_CHAT_CHARS = 80_000

type PdfTextItem = { str?: string; hasEOL?: boolean }
type PdfPage = { getTextContent: () => Promise<{ items: PdfTextItem[] }> }
type PdfDoc = {
  numPages: number
  getPage: (pageNumber: number) => Promise<PdfPage>
  destroy: () => Promise<void>
}
type Pdfjs = {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument: (src: Record<string, unknown>) => { promise: Promise<PdfDoc> }
}

let pdfjsPromise: Promise<Pdfjs> | null = null

/** Keep a real dynamic import. The CommonJS compile turns `import()` into `require`. */
const importEsm = new Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<Pdfjs>

function loadPdfjs(): Promise<Pdfjs> {
  if (!pdfjsPromise) {
    const entry = nodeRequire.resolve('pdfjs-dist/legacy/build/pdf.mjs')
    const worker = nodeRequire.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')
    pdfjsPromise = importEsm(pathToFileURL(entry).href).then((mod) => {
      const pdfjs = mod as Pdfjs
      pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(worker).href
      return pdfjs
    })
  }
  return pdfjsPromise
}

function standardFontDataUrl(): string {
  const pkg = nodeRequire.resolve('pdfjs-dist/package.json')
  const dir = path.join(path.dirname(pkg), 'standard_fonts') + path.sep
  const href = pathToFileURL(dir).href
  return href.endsWith('/') ? href : `${href}/`
}

function cleanPdfText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Selectable text from a PDF on disk, capped the same way the viewer caps chat text. */
export async function readPdfFile(absPath: string): Promise<string> {
  const pdfjs = await loadPdfjs()
  const data = new Uint8Array(fs.readFileSync(absPath))
  const task = pdfjs.getDocument({
    data,
    disableFontFace: true,
    isEvalSupported: false,
    useSystemFonts: true,
    standardFontDataUrl: standardFontDataUrl(),
  })
  const doc = await task.promise
  try {
    const blocks: string[] = []
    let used = 0
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      let raw = ''
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue
        raw += item.str
        raw += item.hasEOL ? '\n' : ' '
      }
      const body = cleanPdfText(raw) || '(No selectable text on this page.)'
      const block = `[page ${pageNumber}]\n${body}`
      const separator = blocks.length > 0 ? 2 : 0
      if (used + separator + block.length > MAX_PDF_CHAT_CHARS) {
        blocks.push('[The rest of the PDF was omitted because it is too long.]')
        break
      }
      blocks.push(block)
      used += separator + block.length
    }
    return blocks.join('\n\n')
  } finally {
    await doc.destroy()
  }
}
