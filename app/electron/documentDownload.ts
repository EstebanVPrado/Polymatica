import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

/** Largest PDF the document card will save. Archive scans can run long. */
const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024
/** A slow host still has this long before the row reports a failure. */
const DOWNLOAD_TIMEOUT_MS = 180_000
/** A PDF header must sit in the first 1024 bytes (ISO 32000-1, §7.5.2). */
const PDF_MAGIC = '%PDF-'
const PDF_HEADER_SCAN_BYTES = 1024
/** Keeps a long catalog title from overflowing the filesystem name limit. */
const NAME_LIMIT = 150
/** Archive hosts and CDNs answer a browser-like client more often than Node's. */
const DOWNLOAD_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Polymatica/0.1 Safari/537.36'

export interface PreparedDownload {
  /** File in the OS temp folder. The caller copies it and removes it. */
  tempPath: string
  /** Name the PDF suggests for itself, with a `.pdf` extension. */
  fileName: string
  bytes: number
}

/**
 * Fetch one PDF the chat found and write it to a temp file.
 *
 * The bytes come from a link a search provider or the model supplied, so the
 * main process treats them as untrusted: web links only, a size ceiling, a
 * timeout, and a real `%PDF-` header before anything reaches the library. The
 * fetch runs here rather than in the renderer because the renderer cannot write
 * to disk and a cross-origin fetch would be blocked.
 */
export async function downloadPdfToTemp(input: {
  url: string
  fallbackName?: string
}): Promise<PreparedDownload> {
  const url = parseDownloadUrl(input.url)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS)
  const tempPath = path.join(os.tmpdir(), `polymatica-${randomUUID()}.download`)

  try {
    let response: Response
    try {
      response = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.5',
          'User-Agent': DOWNLOAD_USER_AGENT,
        },
      })
    } catch {
      throw new Error(
        controller.signal.aborted ? 'The download timed out.' : 'The server could not be reached.'
      )
    }

    if (!response.ok) throw new Error(`The server answered HTTP ${response.status}.`)
    if (!response.body) throw new Error('The download was empty.')

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
    // A dead or paywalled link often answers 200 with a sign-in page.
    if (contentType.includes('text/html')) {
      throw new Error('That link opened a web page instead of a PDF.')
    }

    const declared = Number(response.headers.get('content-length') ?? '')
    if (Number.isFinite(declared) && declared > MAX_DOWNLOAD_BYTES) {
      throw new Error('That PDF is larger than 250 MB.')
    }

    let bytes = 0
    const ceiling = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length
        if (bytes > MAX_DOWNLOAD_BYTES) {
          callback(new Error('That PDF is larger than 250 MB.'))
          return
        }
        callback(null, chunk)
      },
    })

    try {
      await pipeline(
        Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
        ceiling,
        fs.createWriteStream(tempPath)
      )
    } catch (error) {
      if (controller.signal.aborted) throw new Error('The download timed out.')
      throw error
    }

    await assertPdfHeader(tempPath)

    return {
      tempPath,
      fileName: downloadFileName({
        disposition: response.headers.get('content-disposition'),
        fallbackName: input.fallbackName,
        url,
      }),
      bytes,
    }
  } catch (error) {
    await fs.promises.rm(tempPath, { force: true }).catch(() => {})
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Fetch one PDF for the reader rather than the library.
 *
 * The checks are the same as a library download, but the file stays in the OS
 * temp folder under a `.pdf` name. The caller keeps it until the app quits and
 * removes it then.
 */
export async function downloadPdfForViewing(input: {
  url: string
  fallbackName?: string
}): Promise<PreparedDownload> {
  const prepared = await downloadPdfToTemp(input)
  const target = path.join(os.tmpdir(), `polymatica-view-${randomUUID()}.pdf`)
  try {
    await fs.promises.rename(prepared.tempPath, target)
  } catch (error) {
    await fs.promises.rm(prepared.tempPath, { force: true }).catch(() => {})
    throw error
  }
  return { ...prepared, tempPath: target }
}

function parseDownloadUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new Error('That link is not a web address.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only web links can be downloaded.')
  }
  return url
}

/** `%PDF-` must sit near the start; an HTML page or JSON error does not pass. */
async function assertPdfHeader(filePath: string) {
  const handle = await fs.promises.open(filePath, 'r')
  try {
    const header = Buffer.alloc(PDF_HEADER_SCAN_BYTES)
    const { bytesRead } = await handle.read(header, 0, header.length, 0)
    if (!header.subarray(0, bytesRead).includes(PDF_MAGIC)) {
      throw new Error('That link did not return a PDF.')
    }
  } finally {
    await handle.close()
  }
}

/**
 * Server name first, then the card title, then the link's last segment. The
 * result is one path segment, keeps its `.pdf` extension, and never starts
 * with a dot, so the file is listed in the Files module.
 */
function downloadFileName(input: {
  disposition: string | null
  fallbackName?: string
  url: URL
}): string {
  const fromHeader = nameFromContentDisposition(input.disposition)
  const lastSegment = input.url.pathname.split('/').pop() ?? ''
  let fromUrl = lastSegment
  try {
    fromUrl = decodeURIComponent(lastSegment)
  } catch {
    /* a malformed escape stays encoded */
  }
  const candidate = fromHeader || input.fallbackName || fromUrl || 'Document'
  return safePdfName(candidate)
}

function nameFromContentDisposition(header: string | null): string | null {
  if (!header) return null
  const extended = /filename\*\s*=\s*([^;]+)/i.exec(header)
  if (extended) {
    const value = extended[1].trim().replace(/^["']|["']$/g, '')
    const encoded = value.includes("''") ? value.slice(value.indexOf("''") + 2) : value
    try {
      const decoded = decodeURIComponent(encoded).trim()
      if (decoded) return decoded
    } catch {
      /* fall through to the plain parameter */
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header)
  if (!plain) return null
  return (plain[2] ?? plain[1] ?? '').trim() || null
}

/** One safe file name: no separators, no control characters, always `.pdf`. */
export function safePdfName(raw: string): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() ?? ''
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>:"|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '')
    .trim()
  const stem = cleaned.replace(/\.pdf$/i, '')
  const bounded = stem.slice(0, NAME_LIMIT).trim() || 'Document'
  return `${bounded}.pdf`
}

