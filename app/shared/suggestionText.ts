/** How a run of note text was suggested. Absent on text written in edit mode. */
export type SuggestionKind = 'insert' | 'delete'

export type SuggestionRun = {
  text: string
  suggestion?: SuggestionKind
}

const TAG = /<ins>([\s\S]*?)<\/ins>|<del>([\s\S]*?)<\/del>/g

function escapeSuggestionText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function unescapeSuggestionText(text: string): string {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

function mergeRuns(runs: SuggestionRun[]): SuggestionRun[] {
  const merged: SuggestionRun[] = []
  for (const run of runs) {
    if (!run.text) continue
    const last = merged[merged.length - 1]
    if (last && last.suggestion === run.suggestion) last.text += run.text
    else merged.push({ text: run.text, suggestion: run.suggestion })
  }
  return merged
}

/** Reads suggestion tags out of a block's stored text. Text with no tags is one plain run. */
export function parseSuggestionRuns(text: string): SuggestionRun[] {
  if (!text || !/<\/?(?:ins|del)>/.test(text)) return text ? [{ text }] : []
  const runs: SuggestionRun[] = []
  let cursor = 0
  for (const match of text.matchAll(TAG)) {
    const index = match.index ?? 0
    if (index > cursor) {
      runs.push({ text: unescapeSuggestionText(text.slice(cursor, index)) })
    }
    if (match[1] != null) runs.push({ text: unescapeSuggestionText(match[1]), suggestion: 'insert' })
    else if (match[2] != null) runs.push({ text: unescapeSuggestionText(match[2]), suggestion: 'delete' })
    cursor = index + match[0].length
  }
  if (cursor < text.length) runs.push({ text: unescapeSuggestionText(text.slice(cursor)) })
  return mergeRuns(runs)
}

/**
 * Writes runs back to the block text. A block with no suggestions stays plain,
 * so opening a note does not rewrite it. Suggested runs use `<ins>` and `<del>`.
 */
export function serializeSuggestionRuns(runs: SuggestionRun[]): string {
  const merged = mergeRuns(runs)
  if (!merged.some((run) => run.suggestion)) return merged.map((run) => run.text).join('')
  return merged
    .map((run) => {
      const text = escapeSuggestionText(run.text)
      if (run.suggestion === 'insert') return `<ins>${text}</ins>`
      if (run.suggestion === 'delete') return `<del>${text}</del>`
      return text
    })
    .join('')
}

/** The words of a block, with suggestion tags removed, for search and chat. */
export function suggestionPlain(text: string): string {
  if (!text || !/<\/?(?:ins|del)>/.test(text)) return text
  return serializeSuggestionRuns(
    parseSuggestionRuns(text).map((run) => ({ text: run.text }))
  )
}
