export interface OpenAlexWork {
  id: string
  title: string
  authors: string
  year: string
  url?: string
  doi?: string
  abstract?: string
}

export async function searchOpenAlex(
  query: string,
  mailto: string
): Promise<OpenAlexWork[]> {
  const params = new URLSearchParams({
    search: query,
    per_page: '10',
    mailto,
  })
  const res = await fetch(`https://api.openalex.org/works?${params.toString()}`)
  if (!res.ok) throw new Error(`OpenAlex error ${res.status}`)
  const data = (await res.json()) as { results?: unknown[] }
  const results = data.results ?? []
  return results.map((raw, idx) => mapWork(raw, idx))
}

function mapWork(raw: unknown, idx: number): OpenAlexWork {
  const w = raw as Record<string, unknown>
  const id = typeof w.id === 'string' ? w.id : `openalex-${idx}`
  const title = typeof w.title === 'string' ? w.title : 'Untitled work'
  const year =
    typeof w.publication_year === 'number' ? String(w.publication_year) : 'n.d.'
  const authorships = Array.isArray(w.authorships) ? w.authorships : []
  const authors = authorships
    .map((a) => {
      const auth = a as Record<string, unknown>
      const author = auth.author as Record<string, unknown> | undefined
      return typeof author?.display_name === 'string' ? author.display_name : ''
    })
    .filter(Boolean)
    .slice(0, 4)
    .join(', ')
  const doi = typeof w.doi === 'string' ? w.doi.replace('https://doi.org/', '') : undefined
  const primary =
    w.primary_location && typeof w.primary_location === 'object'
      ? (w.primary_location as Record<string, unknown>)
      : undefined
  const landing =
    primary && typeof primary.landing_page_url === 'string'
      ? primary.landing_page_url
      : doi
        ? `https://doi.org/${doi}`
        : undefined
  const abstract = reconstructAbstract(w.abstract_inverted_index)
  return {
    id,
    title,
    authors: authors || 'Unknown',
    year,
    url: landing,
    doi,
    abstract,
  }
}

function reconstructAbstract(index: unknown): string | undefined {
  if (!index || typeof index !== 'object') return undefined
  const entries = Object.entries(index as Record<string, number[]>)
  if (entries.length === 0) return undefined
  const max = Math.max(...entries.flatMap(([, positions]) => positions))
  const words: string[] = Array(max + 1).fill('')
  for (const [word, positions] of entries) {
    for (const pos of positions) words[pos] = word
  }
  return words.join(' ').trim() || undefined
}