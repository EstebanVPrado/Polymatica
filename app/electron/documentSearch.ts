import {
  documentIdFor,
  hostLabel,
  isPdfUrl,
  MAX_FOUND_DOCUMENTS,
  type FoundDocument,
} from '../shared/documents'
import type { DocumentSources } from '../shared/types'

const REQUEST_TIMEOUT_MS = 15_000
const DEFAULT_LIMIT = 8

/** Longest query sent to a provider. */
const MAX_QUERY_CHARS = 160

export type DocumentSearchOutcome = {
  documents: FoundDocument[]
  /** Repositories that answered, e.g. ["brave", "internetarchive"]. */
  providers: string[]
  /** Why the result is empty, or which provider failed. */
  note?: string
}

type FetchJson = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<unknown>

/**
 * Finds PDFs on the web for a chat.
 *
 * A keyed web search (Brave, and Tavily when both keys are set) answers when the
 * workspace has a key. Internet Archive answers every time with no key: for
 * public-domain books it holds the PDF itself, so the card links straight to the
 * file. `sources` narrows the search to the repositories the user checked; with
 * no `sources`, every repository the workspace can reach answers.
 */
export async function searchOnlineDocuments(input: {
  query: string
  limit?: number
  env: Record<string, string>
  /** Repositories the user checked in the composer. Omitted means all of them. */
  sources?: Pick<DocumentSources, 'internetArchive' | 'internetSearch'>
  /** Test seam. Production uses the global fetch. */
  fetchImpl?: typeof fetch
}): Promise<DocumentSearchOutcome> {
  const query = cleanQuery(input.query)
  if (!query) {
    return { documents: [], providers: [], note: 'The search query was empty.' }
  }
  const limit = Math.max(1, Math.min(input.limit ?? DEFAULT_LIMIT, MAX_FOUND_DOCUMENTS))
  const fetchJson = jsonFetcher(input.fetchImpl ?? fetch)

  const jobs: { provider: string; run: () => Promise<FoundDocument[]> }[] = []
  const braveKey = (input.env.BRAVE_SEARCH_API_KEY ?? '').trim()
  const tavilyKey = (input.env.TAVILY_API_KEY ?? '').trim()
  const useWeb = input.sources?.internetSearch !== false
  if (useWeb && braveKey) {
    jobs.push({ provider: 'brave', run: () => braveSearch({ key: braveKey, query, limit, fetchJson }) })
  }
  if (useWeb && tavilyKey) {
    jobs.push({ provider: 'tavily', run: () => tavilySearch({ key: tavilyKey, query, limit, fetchJson }) })
  }
  if (input.sources?.internetArchive !== false) {
    jobs.push({
      provider: 'internetarchive',
      run: () => archiveSearch({ query, limit, fetchJson }),
    })
  }
  if (jobs.length === 0) {
    return {
      documents: [],
      providers: [],
      note: 'No search source is selected. Check Internet Archive, or add a Brave or Tavily key in Settings → Search.',
    }
  }

  const settled = await Promise.allSettled(jobs.map((job) => job.run()))
  const documents: FoundDocument[] = []
  const providers: string[] = []
  const failures: string[] = []
  const seen = new Set<string>()
  settled.forEach((result, index) => {
    const job = jobs[index]
    if (result.status === 'rejected') {
      failures.push(`${job.provider} (${errorText(result.reason)})`)
      return
    }
    providers.push(job.provider)
    for (const doc of result.value) {
      if (seen.has(doc.url)) continue
      seen.add(doc.url)
      documents.push(doc)
      if (documents.length >= limit) break
    }
  })

  if (documents.length === 0) {
    return {
      documents,
      providers,
      note:
        failures.length === jobs.length
          ? `The document search failed: ${failures.join('; ')}.`
          : `No PDFs matched "${query}".${
              failures.length > 0 ? ` ${failures.join('; ')}.` : ''
            }`,
    }
  }
  return { documents, providers }
}

/** Trims the prompt down to search words: no markup, no "pdf", no filler. */
export function cleanQuery(raw: string): string {
  const flattened = raw
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const withoutPdf = flattened.replace(/\bpdfs?\b/gi, ' ')
  const words = withoutPdf
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{N}'-]+/gu, ''))
    .filter(Boolean)
    .filter((word) => !FILLER_WORDS.has(word.toLowerCase()))
  const kept = words.join(' ').trim() || withoutPdf.trim() || flattened
  if (/^pdfs?$/i.test(kept)) return ''
  return kept.slice(0, MAX_QUERY_CHARS).trim()
}

/**
 * Words a request carries that an index does not need. "Find online documents
 * of the main advaita books" searches as "advaita", which is what a catalog
 * needs to return the actual works.
 */
const FILLER_WORDS = new Set([
  'a', 'an', 'and', 'about', 'all', 'ancient', 'any', 'best', 'book', 'books', 'by', 'can',
  'classic', 'classics', 'copy', 'copies', 'could', 'document', 'documents', 'download',
  'downloadable', 'downloads', 'english', 'famous', 'file', 'files', 'find', 'for', 'free',
  'from', 'get', 'great', 'important', 'in', 'is', 'key', 'link', 'links', 'list', 'main',
  'major', 'me', 'of', 'on', 'online', 'or', 'pdfs', 'please', 'popular', 'read', 'search',
  'show', 'some', 'text', 'texts', 'the', 'to', 'top', 'version', 'with',
])

function jsonFetcher(impl: typeof fetch): FetchJson {
  return async (input, init) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const response = await impl(input, {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Polymatica/0.1 (document search)',
          ...(init?.headers ?? {}),
        },
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return (await response.json()) as unknown
    } finally {
      clearTimeout(timer)
    }
  }
}

type BraveResponse = {
  web?: { results?: { title?: string; url?: string; description?: string }[] }
}

async function braveSearch(input: {
  key: string
  query: string
  limit: number
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const url = new URL('https://api.search.brave.com/res/v1/web/search')
  url.searchParams.set('q', `${input.query} filetype:pdf`)
  url.searchParams.set('count', String(Math.min(20, input.limit * 3)))
  const data = (await input.fetchJson(url.toString(), {
    headers: { 'X-Subscription-Token': input.key },
  })) as BraveResponse | null
  const documents: FoundDocument[] = []
  for (const result of data?.web?.results ?? []) {
    if (!result?.url || !isPdfUrl(result.url)) continue
    documents.push({
      id: documentIdFor(result.url),
      title: cleanTitle(result.title) || fileNameFromUrl(result.url),
      url: result.url,
      source: hostLabel(result.url),
      description: stripHtml(result.description),
    })
    if (documents.length >= input.limit) break
  }
  return documents
}

type TavilyResponse = {
  results?: { title?: string; url?: string; content?: string }[]
}

async function tavilySearch(input: {
  key: string
  query: string
  limit: number
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const data = (await input.fetchJson('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: input.key,
      query: `${input.query} PDF`,
      search_depth: 'basic',
      max_results: Math.min(20, input.limit * 3),
    }),
  })) as TavilyResponse | null
  const documents: FoundDocument[] = []
  for (const result of data?.results ?? []) {
    if (!result?.url || !isPdfUrl(result.url)) continue
    documents.push({
      id: documentIdFor(result.url),
      title: cleanTitle(result.title) || fileNameFromUrl(result.url),
      url: result.url,
      source: hostLabel(result.url),
      description: stripHtml(result.content),
    })
    if (documents.length >= input.limit) break
  }
  return documents
}
type ArchiveDoc = {
  identifier?: string
  title?: string
  creator?: string | string[]
  year?: string | number
}

type ArchiveFile = { name?: string; format?: string; size?: string }

type ArchiveMetadata = {
  metadata?: Record<string, unknown>
  files?: ArchiveFile[]
}

/**
 * Internet Archive, no key. The advanced search lists public items that hold a
 * PDF; the metadata lists the file itself, so the card links to the download.
 * Items that are only readable in the lending library are dropped.
 */
async function archiveSearch(input: {
  query: string
  limit: number
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const rows = Math.min(60, input.limit * 6)
  const terms = searchTerms(input.query)
  if (terms.length === 0) return []
  const queries = terms.length > 1 ? [terms.join(' '), terms.join(' OR ')] : [terms.join(' ')]
  for (const query of queries) {
    const docs = await archiveQuery(query, rows, input.fetchJson)
    if (docs.length === 0) continue
    const items = await Promise.allSettled(
      rankArchiveDocs(docs, terms)
        .slice(0, input.limit * 2)
        .map((doc) => archiveItem(doc, input.fetchJson))
    )
    const documents: FoundDocument[] = []
    for (const item of items) {
      if (item.status !== 'fulfilled' || !item.value) continue
      documents.push(item.value)
      if (documents.length >= input.limit) break
    }
    if (documents.length > 0) return documents
  }
  return []
}

/**
 * The catalog answers by download count, which puts large multi-subject series
 * first. An item whose own title carries the search words is the better card,
 * so those come first; the download order stays within a score. The creator is
 * left out, because a publisher named "Advaita Ashrama" would score for every
 * book it printed.
 */
function rankArchiveDocs(docs: ArchiveDoc[], terms: string[]): ArchiveDoc[] {
  const score = (doc: ArchiveDoc) => {
    const title = (doc.title ?? '').toLowerCase().replace(/_+/g, ' ')
    return terms.reduce((total, term) => (title.includes(term.toLowerCase()) ? total + 1 : total), 0)
  }
  return docs
    .map((doc, index) => ({ doc, index, score: score(doc) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.doc)
}

async function archiveQuery(
  query: string,
  rows: number,
  fetchJson: FetchJson
): Promise<ArchiveDoc[]> {
  const url = new URL('https://archive.org/advancedsearch.php')
  url.searchParams.set(
    'q',
    `(${query}) AND mediatype:texts AND format:(PDF) AND -collection:(inlibrary)`
  )
  for (const field of ['identifier', 'title', 'creator', 'year']) {
    url.searchParams.append('fl[]', field)
  }
  url.searchParams.set('sort[]', 'downloads desc')
  url.searchParams.set('rows', String(rows))
  url.searchParams.set('page', '1')
  url.searchParams.set('output', 'json')
  const data = (await fetchJson(url.toString())) as {
    response?: { docs?: ArchiveDoc[] }
  } | null
  return (data?.response?.docs ?? []).filter((doc) => Boolean(doc.identifier))
}

async function archiveItem(
  doc: ArchiveDoc,
  fetchJson: FetchJson
): Promise<FoundDocument | null> {
  const identifier = String(doc.identifier)
  const data = (await fetchJson(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}`
  )) as ArchiveMetadata | null
  if (metadataLocksItem(data?.metadata ?? {})) return null
  const pdf = pickArchivePdf(data?.files ?? [])
  if (!pdf?.name) return null
  const url = `https://archive.org/download/${encodeURIComponent(
    identifier
  )}/${pdf.name.split('/').map(encodeURIComponent).join('/')}`
  const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator
  const author = typeof creator === 'string' ? creator.trim() : ''
  const year = doc.year == null ? '' : String(doc.year).trim()
  const size = sizeLabel(pdf.size)
  return {
    id: documentIdFor(url),
    title: cleanTitle(doc.title) || pdf.name.replace(/\.pdf$/i, ''),
    url,
    source: 'Internet Archive',
    ...(author ? { author } : {}),
    ...(year ? { year } : {}),
    ...(size ? { sizeLabel: size } : {}),
  }
}

/** Lending-library items return no bytes to a download link. */
function metadataLocksItem(metadata: Record<string, unknown>): boolean {
  const restricted = metadata['access-restricted-item']
  if (restricted === true || restricted === 'true') return true
  const collections = metadata.collection
  const list = Array.isArray(collections) ? collections : [collections]
  return list.some((item) => typeof item === 'string' && item.toLowerCase() === 'inlibrary')
}

/** The item's own PDF: its text version when there is one, else the first. */
function pickArchivePdf(files: ArchiveFile[]): ArchiveFile | null {
  const pdfs = files.filter(
    (file) =>
      Boolean(file.name) && /\.pdf$/i.test(file.name ?? '') && /pdf/i.test(file.format ?? 'PDF')
  )
  if (pdfs.length === 0) return null
  const formatOf = (file: ArchiveFile) => (file.format ?? '').toLowerCase()
  return (
    pdfs.find((file) => formatOf(file) === 'text pdf') ??
    pdfs.find((file) => formatOf(file) === 'additional text pdf') ??
    pdfs[0]
  )
}

function searchTerms(query: string): string[] {
  return query
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
}

function cleanTitle(value: string | undefined): string {
  return (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripHtml(value: string | undefined): string | undefined {
  const text = (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  return text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text
}

function fileNameFromUrl(url: string): string {
  try {
    const name = new URL(url).pathname.split('/').pop() ?? ''
    return decodeURIComponent(name).replace(/\.pdf$/i, '') || hostLabel(url) || 'PDF'
  } catch {
    return 'PDF'
  }
}

function sizeLabel(bytes: string | undefined): string | undefined {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return undefined
  const mb = value / 1024 / 1024
  if (mb >= 10) return `${Math.round(mb)} MB`
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(value / 1024))} KB`
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'request failed'
}

