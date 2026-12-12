/** How a run of note text was suggested. Absent on text written in edit mode. */
export type SuggestionKind = 'insert' | 'delete'

/** Who made a suggestion. Text with no author tag is a user suggestion. */
export type SuggestionAuthor = 'user' | 'ai'

export type SuggestionRun = {
  text: string
  suggestion?: SuggestionKind
  author?: SuggestionAuthor
}

/** `<ins>` or `<del>`, with an optional author attribute, and its content. */
const TAG = /<(ins|del)((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g

function escapeSuggestionText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function unescapeSuggestionText(text: string): string {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

function authorOf(attrs: string): SuggestionAuthor {
  return /data-author\s*=\s*["']?ai["']?/i.test(attrs) ? 'ai' : 'user'
}

function sameAuthor(left: SuggestionRun, right: SuggestionRun): boolean {
  return (left.author ?? 'user') === (right.author ?? 'user')
}

function mergeRuns(runs: SuggestionRun[]): SuggestionRun[] {
  const merged: SuggestionRun[] = []
  for (const run of runs) {
    if (!run.text) continue
    const last = merged[merged.length - 1]
    if (last && last.suggestion === run.suggestion && sameAuthor(last, run)) last.text += run.text
    else merged.push({ text: run.text, suggestion: run.suggestion, author: run.author })
  }
  return merged
}

/** Reads suggestion tags out of a block's stored text. Text with no tags is one plain run. */
export function parseSuggestionRuns(text: string): SuggestionRun[] {
  if (!text || !/<\/?(?:ins|del)[\s>]/.test(text)) return text ? [{ text }] : []
  const runs: SuggestionRun[] = []
  let cursor = 0
  for (const match of text.matchAll(TAG)) {
    const index = match.index ?? 0
    if (index > cursor) {
      runs.push({ text: unescapeSuggestionText(text.slice(cursor, index)) })
    }
    const suggestion: SuggestionKind = match[1] === 'ins' ? 'insert' : 'delete'
    runs.push({
      text: unescapeSuggestionText(match[3] ?? ''),
      suggestion,
      author: authorOf(match[2] ?? ''),
    })
    cursor = index + match[0].length
  }
  if (cursor < text.length) runs.push({ text: unescapeSuggestionText(text.slice(cursor)) })
  return mergeRuns(runs)
}

/**
 * Writes runs back to the block text. A block with no suggestions stays plain,
 * so opening a note does not rewrite it. Suggested runs use `<ins>` and `<del>`;
 * an AI run carries `data-author="ai"`, and a tag without it is a user run.
 */
export function serializeSuggestionRuns(runs: SuggestionRun[]): string {
  const merged = mergeRuns(runs)
  if (!merged.some((run) => run.suggestion)) return merged.map((run) => run.text).join('')
  return merged
    .map((run) => {
      const text = escapeSuggestionText(run.text)
      const author = run.author === 'ai' ? ' data-author="ai"' : ''
      if (run.suggestion === 'insert') return `<ins${author}>${text}</ins>`
      if (run.suggestion === 'delete') return `<del${author}>${text}</del>`
      return text
    })
    .join('')
}

/** The words of a block, with suggestion tags removed, for search and chat. */
export function suggestionPlain(text: string): string {
  if (!text || !/<\/?(?:ins|del)[\s>]/.test(text)) return text
  return serializeSuggestionRuns(
    parseSuggestionRuns(text).map((run) => ({ text: run.text }))
  )
}
