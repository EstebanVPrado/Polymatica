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

/** A short, catalog-style query for an index that matches words strictly. */
const SHORT_QUERY_CHARS = 64
const SHORT_QUERY_TERMS = 6

/** Most per-concept queries one search may fan out into. */
const MAX_SEARCH_QUERIES = 3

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
  const queries = searchQueries(input.query)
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
      run: () => archiveSearch({ queries, limit, fetchJson }),
    })
  }
  if (input.sources?.scientificPapers !== false) {
    jobs.push({
      provider: 'openalex',
      run: () =>
        openAlexSearch({ queries, limit, apiKey: openAlexKey, fetchJson }).catch((error) => {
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
    .map((word) => word.replace(/['’]s$/i, '').replace(/['’]+$/g, ''))
    .filter(Boolean)
    .filter((word) => !FILLER_WORDS.has(word.toLowerCase()))
  const seen = new Set<string>()
  const kept = words
    .filter((word) => {
      const key = word.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .join(' ')
    .trim()
  if (!kept || /^pdfs?$/i.test(kept)) return ''
  return kept.slice(0, MAX_QUERY_CHARS).trim()
}

/**
 * Splits a comparison prompt into its subjects, so each concept is searched on
 * its own. A long natural-language question sent whole makes an index that
 * matches every word return nothing; sent as "holography chris fields" and
 * "interfaces donald hoffman", it returns the work on each side.
 */
export function searchQueries(raw: string): string[] {
  const queries: string[] = []
  const seen = new Set<string>()
  const add = (value: string) => {
    const short = shortQuery(value)
    if (!short) return
    const key = short.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    queries.push(short)
  }
  const pattern = COMPARATIVE_QUERY.test(raw) ? COMPARATIVE_SPLIT : PLAIN_SPLIT
  for (const fragment of raw.split(pattern)) add(fragment)
  if (queries.length === 0) add(cleanQuery(raw))
  return queries.slice(0, MAX_SEARCH_QUERIES)
}

const COMPARATIVE_QUERY =
  /\b(?:relate|relates|related|relating|relationship|relationships|relation|relations|compare|compares|compared|comparing|comparison|contrasts?|contrasted|contrasting|difference|differences|similarity|similarities|distinguish|distinguishes|distinguished|distinguishing|versus|vs|between)\b/i
const COMPARATIVE_SPLIT =
  /\b(?:and|but|while|whereas|versus|vs|between|compar(?:ison|ing|ed|es|e)|contrast(?:ing|ed|s)?)\b|[.;:!?]+/gi
const PLAIN_SPLIT = /[.;:!?]+/

/** The first few content words, which every index can match without a miss. */
function shortQuery(value: string): string {
  const query = cleanQuery(value)
  if (!query) return ''
  let text = query.split(' ').filter(Boolean).slice(0, SHORT_QUERY_TERMS).join(' ')
  if (text.length > SHORT_QUERY_CHARS) {
    text = text.slice(0, SHORT_QUERY_CHARS)
    const cut = text.lastIndexOf(' ')
    if (cut > 0) text = text.slice(0, cut)
  }
  return text.trim()
}

/**
 * Words a request carries that an index does not need. "Find online documents
 * of the main advaita books" searches as "advaita", which is what a catalog
 * needs to return the actual works. Question words and the request's own
 * scaffolding are here too: a spoken prompt is not a catalog subject.
 */
const FILLER_WORDS = new Set([
  'a', 'an', 'and', 'about', 'all', 'ancient', 'any', 'best', 'book', 'books', 'by', 'can',
  'classic', 'classics', 'copy', 'copies', 'could', 'document', 'documents', 'download',
  'downloadable', 'downloads', 'english', 'famous', 'file', 'files', 'find', 'for', 'free',
  'from', 'get', 'great', 'important', 'in', 'is', 'key', 'link', 'links', 'list', 'main',
  'major', 'me', 'of', 'on', 'online', 'or', 'pdfs', 'please', 'popular', 'read', 'search',
  'show', 'some', 'text', 'texts', 'the', 'to', 'top', 'version', 'with',
  // Question words and auxiliaries left over from a spoken prompt.
  'am', 'are', 'be', 'been', 'being', 'did', 'do', 'does', 'had', 'has', 'have', 'how',
  'may', 'might', 'must', 'shall', 'should', 'was', 'were', 'what', 'when', 'where', 'which',
  'who', 'whom', 'whose', 'why', 'will', 'would',
  // The comparison and discourse words a request wraps around its subject.
  'according', 'also', 'between', 'both', 'but', 'compare', 'compared', 'compares',
  'comparing', 'comparison', 'connection', 'connections', 'contrast', 'contrasted',
  'contrasting', 'contrasts', 'each', 'explain', 'explains', 'however', 'idea', 'ideas',
  'if', 'into', 'its', 'less', 'meaning', 'more', 'most', 'not', 'over', 'own', 'relate',
  'related', 'relates', 'relating', 'relationship', 'relationships', 'relation', 'relations',
  'respective', 'respectively', 'same', 'so', 'such', 'than', 'that', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'though', 'through', 'thus', 'too', 'under',
  'very', 'versus', 'vs', 'while', 'yet', 'your',
  'difference', 'differences', 'similarity', 'similarities', 'distinguish', 'distinguishes',
  'distinguished', 'distinguishing',
  // Counts and vague quantifiers that describe the request, not its subject.
  'different', 'eight', 'either', 'few', 'five', 'four', 'many', 'much', 'multiple',
  'neither', 'nine', 'seven', 'several', 'six', 'ten', 'three', 'two', 'various',
  // The meta-request words: they name the task, not its subject.
  'article', 'articles', 'cite', 'cited', 'cites', 'citation', 'citations', 'collect',
  'gather', 'paper', 'papers', 'passage', 'passages', 'reference', 'references', 'research',
  'source', 'sources', 'studies', 'study', 'support', 'supported', 'supports', 'using',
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
  queries: string[]
  limit: number
  /** Optional. Raises the shared keyless daily budget. */
  apiKey: string
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const settled = await Promise.allSettled(
    input.queries.map((query) =>
      openAlexQuery({ query, limit: input.limit, apiKey: input.apiKey, fetchJson: input.fetchJson })
    )
  )
  const batches: FoundDocument[][] = []
  let failure: unknown = null
  for (const result of settled) {
    if (result.status === 'fulfilled') batches.push(result.value)
    else failure = result.reason
  }
  if (batches.length === 0) throw failure ?? new Error('request failed')
  return mixProviderResults(batches, input.limit)
}

async function openAlexQuery(input: {
  query: string
  limit: number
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

  const terms = searchTerms(input.query)
  const required = Math.min(3, terms.length)
  const documents: FoundDocument[] = []
  for (const work of data?.results ?? []) {
    const pdfUrl = openAlexPdfUrl(work)
    if (!pdfUrl) continue
    const author = openAlexAuthor(work)
    const abstract = abstractText(work.abstract_inverted_index)
    // OpenAlex's `search` matches any word, so "holography chris fields" also
    // returns field-theory papers. A concept result must carry all of its own
    // words somewhere in the title, abstract, or author line to be a card.
    const relevance = `${work.title ?? ''} ${abstract} ${author ?? ''}`
    if (terms.length > 0 && termScore(relevance, terms) < required) continue
    const year = typeof work.publication_year === 'number' ? String(work.publication_year) : ''
    const description = snippet(abstract)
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
function abstractText(index: Record<string, number[]> | null | undefined): string {
  if (!index || typeof index !== 'object') return ''
  const words: { position: number; word: string }[] = []
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue
    for (const position of positions) {
      if (typeof position === 'number' && Number.isFinite(position)) {
        words.push({ position, word })
      }
    }
  }
  if (words.length === 0) return ''
  words.sort((a, b) => a.position - b.position)
  return words.map((entry) => entry.word).join(' ')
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
 *
 * The archive matches a query across an item's OCR text, so an unrelated book
 * can match one common word. Each concept is searched separately with all of
 * its words required, and an item survives only when its own title carries the
 * search words; without that floor a query for Chris Fields' holography work
 * surfaced a dating manual by matching the word "how".
 */
async function archiveSearch(input: {
  queries: string[]
  limit: number
  fetchJson: FetchJson
}): Promise<FoundDocument[]> {
  const rows = Math.min(60, input.limit * 6)
  const documents: FoundDocument[] = []
  const seen = new Set<string>()
  for (const query of input.queries) {
    const terms = searchTerms(query)
    if (terms.length === 0) continue
    const docs = await archiveQuery(terms, rows, input.fetchJson)
    if (docs.length === 0) continue
    const items = await Promise.allSettled(
      rankArchiveDocs(docs, terms)
        .slice(0, input.limit * 2)
        .map((doc) => archiveItem(doc, input.fetchJson))
    )
    for (const item of items) {
      if (item.status !== 'fulfilled' || !item.value) continue
      if (seen.has(item.value.url)) continue
      seen.add(item.value.url)
      documents.push(item.value)
      if (documents.length >= input.limit) return documents
    }
  }
  return documents
}

/**
 * The catalog answers a full-text query by relevance, which still lets an OCR
 * hit in an unrelated book through. An item whose own title carries the search
 * words is the better card, so those come first and the rest are dropped. The
 * creator is left out, because a publisher named "Advaita Ashrama" would score
 * for every book it printed.
 */
function rankArchiveDocs(docs: ArchiveDoc[], terms: string[]): ArchiveDoc[] {
  const required = Math.min(2, terms.length)
  return docs
    .map((doc, index) => ({ doc, index, score: termScore(doc.title, terms) }))
    .filter((entry) => entry.score >= required)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.doc)
}

/** Counts query words in a text. A five-letter prefix also finds inflections. */
function termScore(value: string | undefined, terms: string[]): number {
  const text = (value ?? '').toLowerCase().replace(/_+/g, ' ')
  let score = 0
  for (const term of terms) {
    const word = term.toLowerCase()
    if (!word) continue
    if (text.includes(word) || (word.length >= 5 && text.includes(word.slice(0, 5)))) {
      score += 1
    }
  }
  return score
}

async function archiveQuery(
  terms: string[],
  rows: number,
  fetchJson: FetchJson
): Promise<ArchiveDoc[]> {
  const url = new URL('https://archive.org/advancedsearch.php')
  // Explicit AND: the archive's default OR walk turns one shared word into a
  // page of best sellers, which is how a search for Chris Fields' holography
  // once returned a dating manual.
  url.searchParams.set(
    'q',
    `(${terms.join(' AND ')}) AND mediatype:texts AND format:(PDF) AND -collection:(inlibrary)`
  )
  for (const field of ['identifier', 'title', 'creator', 'year']) {
    url.searchParams.append('fl[]', field)
  }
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
  const seen = new Set<string>()
  return query
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .split(/\s+/)
    .map((term) => term.replace(/['’]s$/i, '').replace(/['’]+$/g, ''))
    .filter(Boolean)
    .filter((term) => {
      const key = term.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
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
