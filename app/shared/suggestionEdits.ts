import { createBlockId } from './noteBlockTree'
import { noteDisplayTitle } from './notePages'
import {
  parseSuggestionRuns,
  serializeSuggestionRuns,
  suggestionPlain,
  type SuggestionAuthor,
  type SuggestionKind,
  type SuggestionRun,
} from './suggestionText'
import type { ChatAttachment, ChatMessage, ChatQuote, NoteBlock, WorkspaceFile } from './types'

/** A note the chat may suggest edits in: attached to the thread, or open on the canvas. */
export type SuggestableNote = {
  id: string
  title: string
  blocks: NoteBlock[]
  /** The note currently showing in the canvas. */
  focused?: boolean
}

export type SuggestionEdit = {
  find: string
  replace: string
}

export type SuggestionEditResult =
  | { ok: true; blocks: NoteBlock[]; applied: number }
  | { ok: false; error: string }

const EDITABLE = new Set<NoteBlock['type']>([
  'paragraph',
  'h1',
  'h2',
  'h3',
  'bullet',
  'numbered',
  'todo',
  'quote',
  'callout',
  'toggle',
])

const INVISIBLE = /[\u200b\u200c\u200d\ufeff\u2060]/
const MAX_EDITS = 20
const MAX_PASSAGE = 8_000
const MAX_NOTES = 8
const MAX_PROMPT_CHARS = 80_000

/**
 * The user asked for edits, or agreed to them. A bare "yes" counts. A question
 * about how editing works does not.
 */
export function userAllowsNoteSuggestions(text: string): boolean {
  const trimmed = text.replace(/\s+/g, ' ').trim()
  if (!trimmed) return false
  if (
    /^(?:yes|yeah|yep|yup|ok|okay|sure|please|do it|go ahead|go for it|sounds good|you can|please do|lgtm)(?:[.!]|,?\s+please)?$/i.test(
      trimmed
    )
  ) {
    return true
  }
  if (/\b(?:go ahead|you can edit|you can suggest|sounds good|that's fine|that is fine)\b/i.test(trimmed)) {
    return true
  }
  if (
    /\bwhat (?:do|would|should) you suggest\b/i.test(trimmed) &&
    !/\b(?:edit|revise|rewrite|fix|change)\b/i.test(trimmed)
  ) {
    return false
  }
  if (
    /\bhow (?:do|can|would|should|does)\b/i.test(trimmed) &&
    !/\b(?:suggest|edit|revise|rewrite)\b/i.test(trimmed)
  ) {
    return false
  }
  return /\b(?:suggest(?:ions|ion|ed)?|revise|revision|rewrite|reword|rephrase|tighten|proofread|shorten|clarify|simplify|polish|clean up|edit(?:s|ing)? (?:the|this|my|it)|make (?:this|it|the|these)|fix (?:this|the|my|it|grammar|spelling)|correct (?:this|the|my|it)|change (?:this|the|my|it)|update (?:this|the|my) (?:note|paragraph|section|sentence|wording)|improve (?:this|the|my|it)|(?:add|insert) (?:a |an )?(?:sentence|paragraph|line|section|heading|example)|(?:remove|delete|drop|cut) (?:the |this |that )?(?:sentence|paragraph|line|section|heading|word|phrase|intro|introduction|ending|conclusion))\b/i.test(
    trimmed
  )
}

/** Notes attached to this chat, plus the note open on the canvas, newest context first. */
export function suggestableNotesForChat(input: {
  files: WorkspaceFile[]
  messages?: ChatMessage[]
  contextNoteIds?: string[]
  attachments?: ChatAttachment[]
  quotes?: ChatQuote[]
  activeFileId?: string | null
}): SuggestableNote[] {
  const rank = new Map<string, number>()
  const consider = (id: string | undefined, score: number) => {
    if (!id) return
    const prior = rank.get(id)
    if (prior == null || score < prior) rank.set(id, score)
  }
  for (const message of input.messages ?? []) {
    for (const id of message.contextRefs ?? []) consider(id, 2)
    for (const attachment of message.attachments ?? []) {
      if (attachment.kind === 'note') consider(attachment.fileId, 2)
    }
    for (const quote of message.quotes ?? []) consider(quote.fileId, 2)
  }
  for (const id of input.contextNoteIds ?? []) consider(id, 1)
  for (const attachment of input.attachments ?? []) {
    if (attachment.kind === 'note') consider(attachment.fileId, 1)
  }
  for (const quote of input.quotes ?? []) consider(quote.fileId, 1)
  consider(input.activeFileId ?? undefined, 0)

  const notes: SuggestableNote[] = []
  const ordered = [...rank.entries()].sort((a, b) => a[1] - b[1])
  for (const [id] of ordered) {
    const file = input.files.find((item) => item.id === id)
    if (!file || file.type !== 'note') continue
    notes.push({
      id: file.id,
      title: noteDisplayTitle(file),
      blocks: file.blocks ?? [],
      focused: file.id === input.activeFileId,
    })
    if (notes.length >= MAX_NOTES) break
  }
  return notes
}

/** Drops a payload that is not a list of notes. The model only edits notes from this list. */
export function suggestableNotesFromPayload(value: unknown): SuggestableNote[] {
  if (!Array.isArray(value)) return []
  const notes: SuggestableNote[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Partial<SuggestableNote>
    if (typeof record.id !== 'string' || !record.id) continue
    if (typeof record.title !== 'string' || !record.title.trim()) continue
    if (!Array.isArray(record.blocks)) continue
    notes.push({
      id: record.id,
      title: record.title,
      blocks: record.blocks,
      focused: Boolean(record.focused),
    })
    if (notes.length >= MAX_NOTES) break
  }
  return notes
}

export function resolveSuggestableNote(
  notes: SuggestableNote[],
  requested: string
): SuggestableNote | { error: string } {
  const name = requested.trim()
  if (!notes.length) return { error: 'No note is open or attached.' }
  const byId = notes.find((note) => note.id === name)
  if (byId) return byId
  const stem = name.replace(/\.md$/i, '').trim().toLowerCase()
  const byTitle = notes.filter(
    (note) => note.title.trim().toLowerCase() === stem || note.title.trim().toLowerCase() === name.toLowerCase()
  )
  if (byTitle.length === 1) return byTitle[0]
  if (byTitle.length > 1) {
    return { error: `Several notes are named “${name}”. Pass the note id.` }
  }
  if (notes.length === 1) return notes[0]
  const list = notes.map((note) => `${note.title} (${note.id})`).join(', ')
  return { error: `No open or attached note matches “${name}”. Choose one of: ${list}.` }
}

/** The note body the model copies from, and the text edits are matched against. */
export function suggestionSearchText(blocks: NoteBlock[]): string {
  return collectPieces(blocks)
    .map((piece) => piece.plain)
    .join('\n\n')
}

/** System-prompt section. Blank lines are the gaps between blocks. */
export function suggestionNotesPrompt(notes: SuggestableNote[]): string {
  if (!notes.length) return ''
  const parts = notes.map((note) => {
    let body = suggestionSearchText(note.blocks)
    if (body.length > MAX_PROMPT_CHARS) {
      body = `${body.slice(0, MAX_PROMPT_CHARS).trimEnd()}\n\n[The rest of the note was omitted because it is too long.]`
    }
    if (!body) body = '(This note is empty.)'
    const where = note.focused ? 'open in the editor' : 'attached to the chat'
    return `id: ${note.id}\ntitle: ${note.title}\n(${where})\n${body}`
  })
  return `\n\nNotes you can suggest edits in. Copy each edit's find text from the body below. A blank line separates blocks. Do not include heading marks, list marks, or the id line:\n\n${parts.join('\n\n')}`
}

/**
 * Records each edit as suggestion marks. Deletions stay in the note with the
 * deletion mark. Insertions gain the insertion mark. Nothing is accepted.
 */
export function applySuggestionEdits(blocks: NoteBlock[], edits: SuggestionEdit[]): SuggestionEditResult {
  if (!Array.isArray(edits) || edits.length === 0) {
    return { ok: false, error: 'Include at least one edit.' }
  }
  if (edits.length > MAX_EDITS) {
    return { ok: false, error: `Send at most ${MAX_EDITS} edits.` }
  }
  const next = structuredClone(blocks) as NoteBlock[]
  const pieces = collectPieces(next)
  const haystack = pieces.map((piece) => piece.plain).join('\n\n')
  const located: Located[] = []
  for (const edit of edits) {
    const find = typeof edit?.find === 'string' ? edit.find : ''
    const replace = typeof edit?.replace === 'string' ? edit.replace : ''
    if (find.length > MAX_PASSAGE || replace.length > MAX_PASSAGE) {
      return { ok: false, error: 'That passage is too long. Split it into shorter edits.' }
    }
    const found = locatePassage(haystack, find)
    if ('error' in found) return { ok: false, error: found.error }
    const replacement = normalizeReplace(replace)
    if (haystack.slice(found.start, found.end) === replacement) continue
    located.push({ start: found.start, end: found.end, replace: replacement, seq: located.length })
  }
  if (!located.length) return { ok: false, error: 'Those edits do not change the note.' }
  located.sort((a, b) => a.start - b.start || a.end - b.end)
  for (let index = 1; index < located.length; index += 1) {
    if (located[index].start < located[index - 1].end) {
      return { ok: false, error: 'Those edits overlap. Quote separate passages.' }
    }
  }

  const splices: Splice[] = []
  const inserts: Insert[] = []
  for (const edit of located) {
    const paragraphs = replacementParagraphs(edit.replace)
    let placed = false
    for (const piece of pieces) {
      if (piece.end <= edit.start || piece.start >= edit.end) continue
      const localStart = Math.max(edit.start, piece.start) - piece.start
      const localEnd = Math.min(edit.end, piece.end) - piece.start
      if (localEnd <= localStart) continue
      const inline = placed ? '' : (paragraphs[0] ?? '')
      if (!placed) {
        placed = true
        const rest = paragraphs.slice(1)
        if (rest.length) {
          inserts.push({
            parent: piece.parent,
            index: piece.index,
            seq: edit.seq,
            blocks: rest.map(paragraphBlock),
          })
        }
      }
      splices.push({ block: piece.block, start: localStart, end: localEnd, replacement: inline })
    }
    if (!placed) return { ok: false, error: 'Could not place that edit in the note.' }
  }

  const byBlock = new Map<NoteBlock, Splice[]>()
  for (const splice of splices) {
    const list = byBlock.get(splice.block) ?? []
    list.push(splice)
    byBlock.set(splice.block, list)
  }
  try {
    for (const [block, list] of byBlock) {
      list.sort((a, b) => b.start - a.start)
      for (const splice of list) {
        block.content = spliceSuggestion(block.content, splice.start, splice.end, splice.replacement)
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not place that edit.'
    return { ok: false, error: message }
  }

  inserts.sort((a, b) => b.index - a.index || b.seq - a.seq)
  for (const insert of inserts) {
    insert.parent.splice(insert.index + 1, 0, ...insert.blocks)
  }
  return { ok: true, blocks: next, applied: located.length }
}

type Piece = {
  parent: NoteBlock[]
  index: number
  block: NoteBlock
  plain: string
}

type Located = { start: number; end: number; replace: string; seq: number }
type Splice = { block: NoteBlock; start: number; end: number; replacement: string }
type Insert = { parent: NoteBlock[]; index: number; seq: number; blocks: NoteBlock[] }

function collectPieces(blocks: NoteBlock[]): Array<Piece & { start: number; end: number }> {
  const pieces: Array<Piece & { start: number; end: number }> = []
  let cursor = 0
  const visit = (list: NoteBlock[]) => {
    list.forEach((block, index) => {
      if (EDITABLE.has(block.type)) {
        const plain = plainOf(block.content)
        if (plain.length > 0) {
          if (pieces.length > 0) cursor += 2
          pieces.push({
            parent: list,
            index,
            block,
            plain,
            start: cursor,
            end: cursor + plain.length,
          })
          cursor += plain.length
        }
      }
      if (block.children?.length) visit(block.children)
    })
  }
  visit(blocks)
  return pieces
}

function plainOf(content: string | undefined): string {
  return suggestionPlain(content ?? '')
    .replace(new RegExp(INVISIBLE.source, 'g'), '')
    .replace(/\u00a0/g, ' ')
}

function normalizeFind(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(new RegExp(INVISIBLE.source, 'g'), '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function normalizeReplace(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ')
  return normalized.trim().length === 0 ? '' : normalized
}

function stripFromHeader(text: string): string {
  return text.replace(/^From [^:\n]+:\s*\n+/i, '').trim()
}

function stripLine(line: string): string {
  let text = line.trim()
  text = text.replace(/^#{1,6}\s+/, '')
  text = text.replace(/^>\s*/, '')
  text = text.replace(/^\[!toggle\]\s*/, '')
  text = text.replace(/^\S+\s\*\*Note:\*\*\s+/, '')
  text = text.replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
  text = text.replace(/^[-*+]\s+/, '')
  text = text.replace(/^\d+[.)]\s+/, '')
  return text.trim()
}

function stripNoteMarkup(text: string): string {
  return text
    .split('\n')
    .map(stripLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0
  let count = 0
  let from = 0
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) break
    count += 1
    from = at + needle.length
  }
  return count
}

function findFlexible(haystack: string, needle: string): { start: number; end: number }[] {
  const lines = needle
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (lines.length < 2) return []
  const hits: { start: number; end: number }[] = []
  let from = 0
  while (from <= haystack.length) {
    const at = haystack.indexOf(lines[0], from)
    if (at < 0) break
    let cursor = at + lines[0].length
    let matched = true
    for (let index = 1; index < lines.length; index += 1) {
      while (cursor < haystack.length && /\s/.test(haystack[cursor])) cursor += 1
      if (!haystack.startsWith(lines[index], cursor)) {
        matched = false
        break
      }
      cursor += lines[index].length
    }
    if (matched) hits.push({ start: at, end: cursor })
    from = at + 1
  }
  return hits
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > 80 ? `${flat.slice(0, 77)}…` : flat
}

function locatePassage(haystack: string, find: string): { start: number; end: number } | { error: string } {
  const tried = new Set<string>()
  const queue = [normalizeFind(find)]
  const headed = stripFromHeader(queue[0] ?? '')
  if (headed) queue.push(headed)
  const stripped = stripNoteMarkup(headed || queue[0] || '')
  if (stripped) queue.push(stripped)
  for (const candidate of queue) {
    if (!candidate || tried.has(candidate)) continue
    tried.add(candidate)
    const count = countOccurrences(haystack, candidate)
    if (count === 1) {
      const start = haystack.indexOf(candidate)
      return { start, end: start + candidate.length }
    }
    if (count > 1) {
      const shown = preview(candidate)
      return { error: `“${shown}” appears more than once. Quote a longer passage.` }
    }
  }
  const flexibleNeedle = stripped || headed || normalizeFind(find)
  const flexible = findFlexible(haystack, flexibleNeedle)
  const shown = preview(find)
  if (!shown) return { error: 'Quote the passage to change.' }
  if (flexible.length === 1) return flexible[0]
  if (flexible.length > 1) {
    return { error: `“${shown}” appears more than once. Quote a longer passage.` }
  }
  return { error: `Could not find “${shown}”. Copy it from the note text.` }
}

function replacementParagraphs(replace: string): string[] {
  if (!replace) return []
  return replace
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/^\n+|\n+$/g, ''))
    .filter((paragraph) => paragraph.length > 0)
}

function paragraphBlock(text: string): NoteBlock {
  return {
    id: createBlockId(),
    type: 'paragraph',
    content: serializeSuggestionRuns([{ text, suggestion: 'insert', author: 'ai' }]),
  }
}

function spliceSuggestion(content: string, start: number, end: number, replacement: string): string {
  const runs = parseSuggestionRuns(content)
  const before: SuggestionRun[] = []
  const deleted: SuggestionRun[] = []
  const after: SuggestionRun[] = []
  let pos = 0

  const push = (
    bucket: SuggestionRun[],
    text: string,
    suggestion?: SuggestionKind,
    author?: SuggestionAuthor
  ) => {
    if (!text) return
    const last = bucket[bucket.length - 1]
    if (
      last &&
      last.suggestion === suggestion &&
      (last.author ?? 'user') === (author ?? 'user')
    ) {
      last.text += text
    } else {
      bucket.push(suggestion ? { text, suggestion, author } : { text })
    }
  }

  for (const run of runs) {
    let mode: 'before' | 'mid' | 'after' | null = null
    let buf = ''
    let pending = ''
    const flush = () => {
      if (!buf || !mode) {
        buf = ''
        return
      }
      if (mode === 'mid' && run.suggestion) {
        throw new Error('That passage already has a suggestion.')
      }
      const bucket = mode === 'before' ? before : mode === 'mid' ? deleted : after
      const suggestion: SuggestionKind | undefined = mode === 'mid' ? 'delete' : run.suggestion
      push(bucket, buf, suggestion, mode === 'mid' ? 'ai' : run.author)
      buf = ''
    }
    for (let index = 0; index < run.text.length; index += 1) {
      const ch = run.text[index]
      if (INVISIBLE.test(ch)) {
        pending += ch
        continue
      }
      const next: 'before' | 'mid' | 'after' = pos < start ? 'before' : pos < end ? 'mid' : 'after'
      pos += 1
      if (next !== mode) {
        flush()
        mode = next
      }
      buf += pending + ch
      pending = ''
    }
    if (pending) buf += pending
    flush()
  }

  if (start < 0 || end > pos || start > end) {
    throw new Error('Could not place that edit.')
  }

  const merged: SuggestionRun[] = [...before, ...deleted]
  if (replacement) merged.push({ text: replacement, suggestion: 'insert', author: 'ai' })
  merged.push(...after)
  return serializeSuggestionRuns(merged)
}
