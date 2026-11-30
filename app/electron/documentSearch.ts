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
 * file. OpenAlex does the same for open-access papers, keyless, and shows the
 * repository or journal the PDF lives in. `sources` narrows the search to the
 * repositories the user checked; with no `sources`, every repository the
 * workspace can reach answers.
 */
export async function searchOnlineDocuments(input: {
  query: string
  limit?: number
  env: Record<string, string>
  /** Repositories the user checked in the composer. Omitted means all of them. */
  sources?: Pick<DocumentSources, 'internetArchive' | 'scientificPapers' | 'internetSearch'>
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
  const openAlexKey = (input.env.OPENALEX_API_KEY ?? '').trim()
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
  if (input.sources?.scientificPapers !== false) {
    jobs.push({
      provider: 'openalex',
      run: () =>
        openAlexSearch({ query, limit, apiKey: openAlexKey, fetchJson }).catch((error) => {
          throw new Error(openAlexFailure(error))
        }),
    })
  }
  if (jobs.length === 0) {
    return {
      documents: [],
      providers: [],
      note: 'No search source is selected. Check Internet Archive or Scientific Papers, or add a Brave or Tavily key in Settings → Search.',
    }
  }

  const settled = await Promise.allSettled(jobs.map((job) => job.run()))
  const providers: string[] = []
  const failures: string[] = []
  const batches: FoundDocument[][] = []
  settled.forEach((result, index) => {
    const job = jobs[index]
    if (result.status === 'rejected') {
      failures.push(`${job.provider} (${errorText(result.reason)})`)
      return
    }
    providers.push(job.provider)
    batches.push(result.value)
  })
  const documents = mixProviderResults(batches, limit)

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

/**
 * One row from each provider in turn, so a repository that answers with many
 * rows cannot crowd out another checked source: three checks share the card
 * whether the archive has eight hits or none. Every provider gives up to its
 * fair share first; any room left over is filled in provider order. Two
 * documents that resolve to the same link still make one row.
 */
function mixProviderResults(batches: FoundDocument[][], limit: number): FoundDocument[] {
  const seen = new Set<string>()
  const documents: FoundDocument[] = []
  const cursors = batches.map(() => 0)
  const takeOne = (index: number): boolean => {
    const batch = batches[index]
    while (cursors[index] < batch.length) {
      const doc = batch[cursors[index]]
      cursors[index] += 1
      if (!doc.url || seen.has(doc.url)) continue
      seen.add(doc.url)
      documents.push(doc)
      return true
    }
    return false
  }
  const share = Math.max(2, Math.ceil(limit / Math.max(1, batches.length)))
  for (let round = 0; round < share && documents.length < limit; round += 1) {
    for (let index = 0; index < batches.length && documents.length < limit; index += 1) {
      if (cursors[index] >= batches[index].length) continue
      takeOne(index)
    }
  }
  for (let index = 0; index < batches.length && documents.length < limit; index += 1) {
    while (documents.length < limit && takeOne(index)) {
      /* fill what the fair share left */
    }
  }
  return documents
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

type OpenAlexLocation = {
  pdf_url?: string | null
  landing_page_url?: string | null
  source?: { display_name?: string | null } | null
}

type OpenAlexWork = {
  doi?: string | null
  title?: string | null
  display_name?: string | null
  publication_year?: number | null
  authorships?: { author?: { display_name?: string | null } | null }[]
  open_access?: { is_oa?: boolean; oa_status?: string | null; oa_url?: string | null } | null
  best_oa_location?: OpenAlexLocation | null
  primary_location?: OpenAlexLocation | null
  locations?: OpenAlexLocation[]
  abstract_inverted_index?: Record<string, number[]> | null
}

/** Open-access papers only: a row that links to a paywall is no use to a chat. */
const OPENALEX_FILTER = 'is_oa:true,type:article|preprint|review'

/** Only the fields the card reads. `authorships` is large, so it comes alone. */
const OPENALEX_FIELDS = [
  'title',
  'display_name',
  'doi',
  'publication_year',
  'authorships',
  'best_oa_location',
  'primary_location',
  'locations',
  'abstract_inverted_index',
].join(',')

/**
 * OpenAlex, no key needed. The API has no filter for "has a PDF link", so the
 * batch is over-fetched and works without one are dropped here. OpenAlex already
 * merges the Crossref and repository copies of a paper, and `best_oa_location`
 * picks the copy most likely to serve the file.
 */
async function openAlexSearch(input: {
  query: string
  limit: number
  /** Optional. Raises the shared keyless daily budget. */
  apiKey: string
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const url = new URL('https://api.openalex.org/works')
  url.searchParams.set('search', input.query)
  url.searchParams.set('filter', OPENALEX_FILTER)
  url.searchParams.set('per-page', String(Math.min(50, Math.max(1, input.limit) * 5)))
  url.searchParams.set('select', OPENALEX_FIELDS)
  if (input.apiKey) url.searchParams.set('api_key', input.apiKey)
  const data = (await input.fetchJson(url.toString())) as { results?: OpenAlexWork[] } | null

  const documents: FoundDocument[] = []
  for (const work of data?.results ?? []) {
    const pdfUrl = openAlexPdfUrl(work)
    if (!pdfUrl) continue
    const author = openAlexAuthor(work)
    const year = typeof work.publication_year === 'number' ? String(work.publication_year) : ''
    const description = abstractSnippet(work.abstract_inverted_index)
    documents.push({
      id: documentIdFor(pdfUrl),
      title:
        cleanTitle(work.title ?? work.display_name ?? undefined) ||
        cleanTitle(work.doi ?? undefined) ||
        fileNameFromUrl(pdfUrl),
      url: pdfUrl,
      source:
        cleanTitle(work.best_oa_location?.source?.display_name ?? undefined) ||
        hostLabel(pdfUrl) ||
        'OpenAlex',
      ...(author ? { author } : {}),
      ...(year ? { year } : {}),
      ...(description ? { description } : {}),
    })
    if (documents.length >= input.limit) break
  }
  return documents
}

/** The PDF link OpenAlex holds: best copy, then primary, then any location. */
function openAlexPdfUrl(work: OpenAlexWork): string | null {
  const candidates = [
    work.best_oa_location?.pdf_url,
    work.primary_location?.pdf_url,
    ...(work.locations ?? []).map((location) => location?.pdf_url),
  ]
  for (const candidate of candidates) {
    const value = typeof candidate === 'string' ? candidate.trim() : ''
    if (/^https?:\/\//i.test(value)) return value
  }
  // `oa_url` is the landing page when no copy has a PDF; only an obvious file
  // link is used, because a paywalled page would fail every download.
  const oaUrl = (work.open_access?.oa_url ?? '').trim()
  return /\.pdf(?:$|[?#])/i.test(oaUrl) || /\/pdf\//i.test(oaUrl) ? oaUrl : null
}

/** "Yujin Nagasawa et al." so a six-author paper keeps one short card line. */
function openAlexAuthor(work: OpenAlexWork): string | undefined {
  const names = (work.authorships ?? [])
    .map((entry) => cleanTitle(entry?.author?.display_name ?? undefined))
    .filter(Boolean)
  if (names.length === 0) return undefined
  return names.length > 1 ? `${names[0]} et al.` : names[0]
}

/** OpenAlex sends an abstract as word → positions. Sorting the words rebuilds it. */
function abstractSnippet(index: Record<string, number[]> | null | undefined): string | undefined {
  if (!index || typeof index !== 'object') return undefined
  const words: { position: number; word: string }[] = []
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue
    for (const position of positions) {
      if (typeof position === 'number' && Number.isFinite(position)) {
        words.push({ position, word })
      }
    }
  }
  if (words.length === 0) return undefined
  words.sort((a, b) => a.position - b.position)
  return snippet(words.map((entry) => entry.word).join(' '))
}

/** A 429 is the daily budget, not a broken query; say what to do about it. */
function openAlexFailure(error: unknown): string {
  const text = errorText(error)
  return /\b429\b/.test(text) || /rate limit/i.test(text)
    ? 'daily budget spent; add an OpenAlex key in Settings → Search'
    : text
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
  return snippet((value ?? '').replace(/<[^>]*>/g, ' '))
}

/** One line of context: whitespace collapsed, cut at 220 characters. */
function snippet(value: string): string | undefined {
  const text = value.replace(/\s+/g, ' ').trim()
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
