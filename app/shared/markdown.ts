import { suggestionPlain } from './suggestionText'
import type { NoteBlock, NoteComment, ReferenceRecord, WorkspaceFile } from './types'
import { normalizeLegacyDepth } from './noteBlockTree'
import {
  LEGACY_POLYMATICA_FOLDER,
  POLYMATICA_FOLDER,
  serializeReferencesToMarkdown,
} from './types'

/** Written when the user has removed every block, so an empty note is not refilled. */
const EMPTY_NOTE_MARKER = '<!-- polymatica-empty -->'
/** Notes saved before the rename used the old marker. */
const LEGACY_EMPTY_NOTE_MARKER = '<!-- daedalus-empty -->'

function isEmptyNoteMarker(text: string): boolean {
  return text === EMPTY_NOTE_MARKER || text === LEGACY_EMPTY_NOTE_MARKER
}

export type NoteFrontMatter = {
  title: string
  icon: string
  updated: string
  path: string
  cover?: string
  color?: string
  order?: number
  project?: string
  comments?: NoteComment[]
}

export function parseNoteFrontMatter(md: string): Partial<NoteFrontMatter> {
  const match = md.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const body = match[1]
  const read = (key: string) => body.match(new RegExp(`^${key}:\\s*"?([^"\\n]*)"`, 'm'))?.[1]
  const readNum = (key: string) => {
    const raw = body.match(new RegExp(`^${key}:\\s*(-?\\d+)`, 'm'))?.[1]
    return raw ? Number(raw) : undefined
  }
  const readQuoted = (key: string) => {
    const m = body.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))
    if (!m) return undefined
    const val = m[1].trim()
    if (val.startsWith('"') && val.endsWith('"')) return val.slice(1, -1)
    return val
  }
  // A JSON value is written as a JSON string, so it stays on one front matter line.
  const readJson = (key: string) => {
    const raw = body.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1]?.trim()
    if (!raw) return undefined
    try {
      return JSON.parse(JSON.parse(raw)) as unknown
    } catch {
      return undefined
    }
  }
  const comments = readJson('comments')
  return {
    title: read('title'),
    icon: read('icon'),
    updated: read('updated'),
    path: read('path'),
    cover: readQuoted('cover'),
    color: read('color'),
    order: readNum('order'),
    project: readQuoted('project'),
    comments: Array.isArray(comments) ? (comments as NoteComment[]) : undefined,
  }
}

function noteFrontTitle(file: WorkspaceFile): string {
  const typed = file.title?.replace(/[\\/]/g, '').trim()
  if (typed) return typed
  return file.name.replace(/\.md$/i, '')
}

function buildFrontMatter(file: WorkspaceFile): string {
  const title = noteFrontTitle(file).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const path = (file.localPath || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const lines = [
    `title: "${title}"`,
    `icon: "${file.icon || ''}"`,
    `updated: "${file.updatedAt || 'Just now'}"`,
    `path: "${path}"`,
  ]
  if (file.cover) lines.push(`cover: ${JSON.stringify(file.cover)}`)
  if (file.color) lines.push(`color: "${file.color}"`)
  if (typeof file.order === 'number') lines.push(`order: ${file.order}`)
  if (file.project) lines.push(`project: ${JSON.stringify(file.project)}`)
  if (file.comments?.length) lines.push(`comments: ${JSON.stringify(JSON.stringify(file.comments))}`)
  return `---\n${lines.join('\n')}\n---\n\n`
}

export function serializeBlocksToMarkdown(file: WorkspaceFile): string {
  const blocks = file.blocks || []
  const body =
    blocks.length === 0 ? EMPTY_NOTE_MARKER : blocks.map((b) => blockToMarkdown(b)).join('\n\n')
  return buildFrontMatter(file) + body + '\n'
}

const MAX_NOTE_CHAT_CHARS = 80_000

function cleanedNoteBody(blocks: NoteBlock[]): string {
  const text = suggestionPlain(
    blocks
      .map((block) => blockToMarkdown(block))
      .join('\n\n')
      .replace(/\u200b/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
  return isEmptyNoteMarker(text) ? '' : text
}

/** Markdown the model should read when a note is attached to chat. */
export function noteChatDocument(blocks: NoteBlock[] | undefined, title: string): string {
  let text = cleanedNoteBody(blocks ?? [])
  let truncated = false
  if (text.length > MAX_NOTE_CHAT_CHARS) {
    text = text.slice(0, MAX_NOTE_CHAT_CHARS).trimEnd()
    truncated = true
  }
  if (!text) text = '(This note is empty.)'
  else if (truncated) text += '\n\n[The rest of the note was omitted because it is too long.]'
  return `From ${title}:\n\n${text}`
}

function blockContains(block: NoteBlock, id: string): boolean {
  if (block.id === id) return true
  return (block.children ?? []).some((child) => blockContains(child, id))
}

function lineRangeAt(
  text: string,
  index: number,
  needle: string
): { startLine: number; endLine: number } {
  const startLine = text.slice(0, index).split('\n').length
  const endLine = startLine + needle.split('\n').length - 1
  return { startLine, endLine }
}

/** Removes block-level Markdown markup so a plain-text highlight can be found. */
function stripBlockMarkup(line: string): string {
  let text = line.trim()
  let changed = true
  while (changed) {
    changed = false
    const next = text
      .replace(/^#{1,6}\s+/, '')
      .replace(/^>\s*(\[!toggle\]|💡\s*\*\*Note:\*\*)?\s*/, '')
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
    if (next !== text) {
      text = next.trim()
      changed = true
    }
  }
  return text
}

/**
 * Line-range fallback for highlights whose plain text does not appear verbatim
 * in the Markdown body, e.g. a selection that spans list items (`- ` prefixes)
 * or headings (`# ` prefixes).
 */
function lineRangeFromPlainText(
  body: string,
  needle: string
): { startLine: number; endLine: number } | null {
  const bodyLines = body.split('\n').map(stripBlockMarkup)
  const needleLines = needle
    .split('\n')
    .map(stripBlockMarkup)
    .filter((line) => line.length > 0)
  if (needleLines.length === 0) return null

  for (let start = 0; start < bodyLines.length; start += 1) {
    if (!bodyLines[start].includes(needleLines[0])) continue
    let bodyIndex = start
    let matchedEnd = start
    let matched = true
    for (let next = 1; next < needleLines.length; next += 1) {
      bodyIndex += 1
      while (bodyIndex < bodyLines.length && bodyLines[bodyIndex].length === 0) {
        bodyIndex += 1
      }
      if (bodyIndex >= bodyLines.length || !bodyLines[bodyIndex].includes(needleLines[next])) {
        matched = false
        break
      }
      matchedEnd = bodyIndex
    }
    if (matched) return { startLine: start + 1, endLine: matchedEnd + 1 }
  }
  return null
}

/**
 * 1-based lines of a highlight inside the note body the model receives.
 * `blockId` picks the right copy when the same words appear more than once.
 */
export function noteSelectionLineRange(
  blocks: NoteBlock[],
  blockId: string | null,
  selection: string
): { startLine: number; endLine: number } | null {
  const needle = selection.replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n').trim()
  if (!needle) return null
  const body = cleanedNoteBody(blocks)
  if (!body) return null

  let index = -1
  if (blockId) {
    const blockIndex = blocks.findIndex((block) => blockContains(block, blockId))
    if (blockIndex >= 0) {
      const piece = suggestionPlain(blockToMarkdown(blocks[blockIndex]).replace(/\u200b/g, ''))
      const local = piece.indexOf(needle)
      if (local >= 0) {
        const lead = Math.max(0, local - 40)
        const anchor = piece.slice(lead, local + needle.length)
        const anchorAt = body.indexOf(anchor)
        if (anchorAt >= 0) index = anchorAt + (local - lead)
      }
    }
  }
  if (index < 0) index = body.indexOf(needle)
  if (index < 0) return lineRangeFromPlainText(body, needle)
  return lineRangeAt(body, index, needle)
}

function indent(depth: number, text: string): string {
  if (depth <= 0) return text
  const pad = '  '.repeat(depth)
  return text
    .split('\n')
    .map((line) => (line.length ? `${pad}${line}` : line))
    .join('\n')
}

function escapeTableCell(cell: string): string {
  return cell.replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function childrenMarkdown(children: NoteBlock[] | undefined, parentDepth: number): string {
  if (!children?.length) return ''
  return children.map((child) => blockToMarkdown(child, parentDepth + 1)).join('\n')
}

function imageTitleAttr(block: NoteBlock): string {
  const parts: string[] = []
  if (block.imageWidth) parts.push(`w=${block.imageWidth}`)
  if (block.imageAlign && block.imageAlign !== 'left') parts.push(`a=${block.imageAlign}`)
  return parts.length ? ` "${parts.join(' ')}"` : ''
}

function parseImageTitle(title: string): { imageWidth?: number; imageAlign?: 'left' | 'center' | 'full' } {
  const out: { imageWidth?: number; imageAlign?: 'left' | 'center' | 'full' } = {}
  const wm = title.match(/\bw=(\d+)/)
  if (wm) out.imageWidth = Number(wm[1])
  const am = title.match(/\ba=(left|center|full)/)
  if (am) out.imageAlign = am[1] as 'left' | 'center' | 'full'
  return out
}

/**
 * Caption of an image block read from Markdown. Notes written before captions
 * were optional saved `![image](path)` for an image with no caption, so that
 * placeholder is dropped for the images the app itself stores.
 */
function imageCaptionFromAlt(alt: string, assetPath: string): string {
  if (
    alt === 'image' &&
    (assetPath.startsWith(`${POLYMATICA_FOLDER}/assets/`) ||
      assetPath.startsWith(`${LEGACY_POLYMATICA_FOLDER}/assets/`))
  ) {
    return ''
  }
  return alt
}

function blockToMarkdown(b: NoteBlock, depth = 0): string {
  switch (b.type) {
    case 'h1':
      return `# ${b.content}`
    case 'h2':
      return `## ${b.content}`
    case 'h3':
      return `### ${b.content}`
    case 'bullet': {
      const head = indent(depth, `- ${b.content}`)
      const kids = childrenMarkdown(b.children, depth)
      return kids ? `${head}\n${kids}` : head
    }
    case 'todo': {
      const head = indent(depth, `- [${b.checked ? 'x' : ' '}] ${b.content}`)
      const kids = childrenMarkdown(b.children, depth)
      return kids ? `${head}\n${kids}` : head
    }
    case 'callout':
      // A line break stays inside the callout, and the parser reads `<br>` back
      // as one, so the block keeps its shape across a save.
      return `> ${b.calloutIcon || '💡'} **Note:** ${b.content.replace(/\n/g, '<br>')}`
    case 'code':
      return `\`\`\`${b.language || 'text'}\n${b.content}\n\`\`\``
    case 'divider':
      return '---'
    case 'referencesTable':
      return serializeReferencesToMarkdown(b.records ?? []).trimEnd()
    case 'pageLink':
      return `[[${b.linkKind || 'note'}:${b.linkTargetId || ''}|${b.content}]]`
    case 'page':
      return `[[page:${b.linkTargetId || ''}|${b.content}]]`
    case 'numbered': {
      const head = indent(depth, `${b.listIndex ?? 1}. ${b.content}`)
      const kids = childrenMarkdown(b.children, depth)
      return kids ? `${head}\n${kids}` : head
    }
    case 'quote':
      return `> ${b.content}`
    case 'toggle': {
      const kids = (b.children ?? []).map((child) => indent(1, blockToMarkdown(child, 0))).join('\n')
      return `> [!toggle] ${b.content}${kids ? `\n${kids}` : ''}`
    }
    case 'image':
      // The alt text is the caption. An image with no caption keeps an empty
      // alt, because any placeholder word would be read back as a caption.
      return `![${b.content ?? ''}](${b.assetPath || ''}${imageTitleAttr(b)})`
    case 'file':
      return `[📎 ${b.content || 'File'}](${b.assetPath || ''})`
    case 'bookmark':
      return `[🔗 ${b.content}](${b.assetPath || b.content})`
    case 'table': {
      const rows = b.tableCells ?? []
      if (rows.length === 0) return '| | |\n| --- | --- |'
      const header = rows[0]
      const sep = header.map(() => '---')
      const lines = [
        `| ${header.map(escapeTableCell).join(' | ')} |`,
        `| ${sep.join(' | ')} |`,
        ...rows.slice(1).map((row) => `| ${row.map(escapeTableCell).join(' | ')} |`),
      ]
      return lines.join('\n')
    }
    case 'columnList':
      return '```columns\n' + JSON.stringify({ columns: b.children ?? [] }, null, 2) + '\n```'
    case 'column':
      return (b.children ?? []).map((child) => blockToMarkdown(child)).join('\n\n')
    default:
      // A blank paragraph is otherwise skipped when the note is read back.
      return b.content.length === 0 ? '\u200b' : b.content
  }
}

/** True when two block lists are the same note, ignoring ids assigned by a fresh parse. */
export function noteBlocksMatch(a: NoteBlock[] | undefined, b: NoteBlock[] | undefined): boolean {
  return canonicalNoteBlocks(a) === canonicalNoteBlocks(b)
}

function visibleBlockText(value: string | undefined): string {
  return (value ?? '')
    .replace(/[\u200b\u200c\u200d\ufeff\u2060]/g, '')
    .replace(/\u00a0/g, ' ')
    .trim()
}

function blockHasUserContent(block: NoteBlock): boolean {
  if (block.children?.some(blockHasUserContent)) return true
  switch (block.type) {
    case 'divider':
      return true
    case 'image':
    case 'file':
      return Boolean(block.assetPath)
    case 'bookmark':
      return Boolean(block.assetPath || visibleBlockText(block.content))
    case 'page':
    case 'pageLink':
      return Boolean(block.linkTargetId)
    case 'referencesTable':
      return (block.records?.length ?? 0) > 0
    case 'table':
      return true
    case 'columnList':
    case 'column':
      return false
    default:
      return visibleBlockText(block.content).length > 0
  }
}

/** True when the note body is more than the blank paragraph a new note starts with. */
export function noteHasUserContent(blocks: NoteBlock[] | undefined): boolean {
  return (blocks ?? []).some(blockHasUserContent)
}

function canonicalNoteBlocks(blocks: NoteBlock[] | undefined): string {
  return JSON.stringify(
    (blocks ?? []).map((block) =>
      Object.entries(block)
        .filter(([key, value]) => key !== 'id' && value !== undefined)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    )
  )
}

/** Stable text for a block list, the same one {@link noteBlocksMatch} compares. */
export function noteBlocksSignature(blocks: NoteBlock[] | undefined): string {
  return canonicalNoteBlocks(blocks)
}

let blockCounter = 0
function nextBlockId() {
  blockCounter += 1
  return `b-${Date.now()}-${blockCounter}`
}

export function parseMarkdownToBlocks(md: string): NoteBlock[] {
  blockCounter = 0
  const body = stripFrontMatter(md)
  if (isEmptyNoteMarker(body.trim())) return []
  const blocks: NoteBlock[] = []
  const parts = splitCustomFences(body)

  for (const part of parts) {
    if (part.kind === 'paper') {
      blocks.push(...paperFenceToBlocks(part.text))
      continue
    }
    if (part.kind === 'refs-table') {
      blocks.push({
        id: nextBlockId(),
        type: 'referencesTable',
        content: '',
        records: part.records,
      })
      continue
    }
    blocks.push(...parseStandardMarkdown(part.text))
  }
  return normalizeLegacyDepth(blocks)
}

function stripFrontMatter(md: string): string {
  const match = md.match(/^---\n[\s\S]*?\n---\n*/)
  return match ? md.slice(match[0].length) : md
}

type MdPart =
  | { kind: 'text'; text: string }
  | { kind: 'paper'; text: string }
  | { kind: 'refs-table'; records: ReferenceRecord[] }

function splitCustomFences(body: string): MdPart[] {
  const parts: MdPart[] = []
  const regex = /```paper\n([\s\S]*?)```/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = regex.exec(body)) !== null) {
    if (m.index > last) {
      parts.push({ kind: 'text', text: body.slice(last, m.index) })
    }
    parts.push({ kind: 'paper', text: m[1] })
    last = m.index + m[0].length
  }
  const tail = body.slice(last)
  if (tail.trim()) {
    const tableStart = tail.indexOf('| claim |')
    if (tableStart >= 0) {
      if (tableStart > 0) parts.push({ kind: 'text', text: tail.slice(0, tableStart) })
      const tableMd = tail.slice(tableStart)
      parts.push({ kind: 'refs-table', records: parseReferencesTable(tableMd) })
    } else {
      parts.push({ kind: 'text', text: tail })
    }
  }
  return parts
}

/** Older notes stored a source as a ```paper fence. Read it as a heading and paragraphs. */
function paperFenceToBlocks(text: string): NoteBlock[] {
  const split = text.split('\n---\n')
  const meta = split[0] || ''
  const content = split.slice(1).join('\n---\n').trim()
  const map: Record<string, string> = {}
  for (const line of meta.split('\n')) {
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    map[key] = val
  }
  const blocks: NoteBlock[] = []
  const title = map.title?.trim()
  if (title) blocks.push({ id: nextBlockId(), type: 'h3', content: title })
  const byline = [map.authors, map.year].map((part) => part?.trim()).filter(Boolean).join(' · ')
  if (byline) blocks.push({ id: nextBlockId(), type: 'paragraph', content: byline })
  const url = map.url?.trim()
  if (url) blocks.push({ id: nextBlockId(), type: 'paragraph', content: url })
  const abstract = map.abstract?.trim()
  if (abstract && abstract !== content) {
    blocks.push({ id: nextBlockId(), type: 'paragraph', content: abstract })
  }
  if (content) blocks.push({ id: nextBlockId(), type: 'paragraph', content })
  if (blocks.length === 0) {
    blocks.push({ id: nextBlockId(), type: 'paragraph', content: text.trim() })
  }
  return blocks
}

function parseReferencesTable(md: string): ReferenceRecord[] {
  const lines = md.split('\n')
  const tableStart = lines.findIndex((l) => l.trim().startsWith('| claim |'))
  if (tableStart === -1) return []
  const headerCells = lines[tableStart]
    .split('|')
    .map((c) => c.trim())
    .filter(Boolean)
  const bodyLines = lines.slice(tableStart + 2).filter((l) => l.trim().startsWith('|'))
  return bodyLines.map((line, idx) => {
    const cells = line
      .split('|')
      .map((c) => c.trim())
      .filter((_, i, arr) => i > 0 && i < arr.length - 1)
    const row: Record<string, string> = {}
    headerCells.forEach((key, i) => {
      row[key] = cells[i] ?? ''
    })
    return {
      id: `ref-parsed-${idx}`,
      claim: row.claim ?? '',
      paper_title: row.paper_title ?? '',
      authors: row.authors ?? '',
      year: row.year ?? '',
      url: row.url ?? '',
      doi: row.doi || undefined,
      venue: row.venue || undefined,
      quote: row.quote || undefined,
      tags: row.tags ? row.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      lit_review_note_id: row.lit_review_note_id || undefined,
      created_at: row.created_at || new Date().toISOString().slice(0, 10),
    }
  })
}

function parseStandardMarkdown(text: string): NoteBlock[] {
  const lines = text.split('\n')
  const blocks: NoteBlock[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim() || 'text'
      i += 1
      const code: string[] = []
      while (i < lines.length && !lines[i].startsWith('```')) {
        code.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      if (lang === 'columns') {
        try {
          const data = JSON.parse(code.join('\n')) as { columns?: NoteBlock[] }
          blocks.push({
            id: nextBlockId(),
            type: 'columnList',
            content: '',
            children: data.columns ?? [],
          })
        } catch {
          blocks.push({ id: nextBlockId(), type: 'paragraph', content: code.join('\n') })
        }
        continue
      }
      blocks.push({ id: nextBlockId(), type: 'code', content: code.join('\n'), language: lang })
      continue
    }
    const numberedIndent = line.match(/^( *)(\d+)\.\s(.*)$/)
    if (numberedIndent) {
      const depth = Math.floor(numberedIndent[1].length / 2)
      blocks.push({
        id: nextBlockId(),
        type: 'numbered',
        content: numberedIndent[3],
        listIndex: Number(numberedIndent[2]),
        depth,
      })
      i += 1
      continue
    }
    if (line.startsWith('> [!toggle]')) {
      const toggle: NoteBlock = {
        id: nextBlockId(),
        type: 'toggle',
        content: line.slice('> [!toggle]'.length).trim(),
        toggleOpen: false,
        children: [],
      }
      i += 1
      while (i < lines.length) {
        const childLine = lines[i]
        if (!childLine.trim()) {
          i += 1
          continue
        }
        if (/^  \S/.test(childLine) || /^\t\S/.test(childLine)) {
          const trimmed = childLine.replace(/^  /, '').replace(/^\t/, '')
          const childBlocks = parseStandardMarkdown(trimmed)
          toggle.children!.push(...childBlocks)
          i += 1
          continue
        }
        break
      }
      blocks.push(toggle)
      continue
    }
    if (line.startsWith('![')) {
      // Asset names can contain spaces (for example `image 4.png`), so the
      // path cannot stop at the first space. The optional `w=`/`a=` title is
      // still separated from the path by whitespace.
      const m = line.match(/^!\[([^\]]*)\]\(([^)]+?)(?:\s+"([^"]*)")?\)$/)
      if (m) {
        const meta = parseImageTitle(m[3] ?? '')
        blocks.push({
          id: nextBlockId(),
          type: 'image',
          content: imageCaptionFromAlt(m[1], m[2]),
          assetPath: m[2],
          ...meta,
        })
        i += 1
        continue
      }
    }
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableRows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const rowLine = lines[i]
        if (!/^\|[\s\-:|]+\|$/.test(rowLine)) {
          const cells = rowLine
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim().replace(/\\\|/g, '|'))
          tableRows.push(cells)
        }
        i += 1
      }
      if (tableRows.length > 0) {
        blocks.push({
          id: nextBlockId(),
          type: 'table',
          content: '',
          tableCells: tableRows,
        })
        continue
      }
    }
    if (line.startsWith('# ')) {
      blocks.push({ id: nextBlockId(), type: 'h1', content: line.slice(2) })
      i += 1
      continue
    }
    if (line.startsWith('## ')) {
      blocks.push({ id: nextBlockId(), type: 'h2', content: line.slice(3) })
      i += 1
      continue
    }
    if (line.startsWith('### ')) {
      blocks.push({ id: nextBlockId(), type: 'h3', content: line.slice(4) })
      i += 1
      continue
    }
    const todoIndent = line.match(/^( *)(- \[[ x]\] )(.*)$/)
    if (todoIndent) {
      const depth = Math.floor(todoIndent[1].length / 2)
      const marker = todoIndent[2]
      blocks.push({
        id: nextBlockId(),
        type: 'todo',
        content: todoIndent[3],
        checked: marker.startsWith('- [x]'),
        depth,
      })
      i += 1
      continue
    }
    const bulletIndent = line.match(/^( *)(- )(.*)$/)
    if (bulletIndent && !bulletIndent[3].startsWith('[')) {
      const depth = Math.floor(bulletIndent[1].length / 2)
      blocks.push({ id: nextBlockId(), type: 'bullet', content: bulletIndent[3], depth })
      i += 1
      continue
    }
    if (line.startsWith('> ')) {
      const m = line.match(/^> (\S+)\s\*\*Note:\*\*\s(.*)$/)
      if (m) {
        blocks.push({
          id: nextBlockId(),
          type: 'callout',
          calloutIcon: m?.[1] || '💡',
          content: (m?.[2] || line.slice(2)).replace(/<br\s*\/?>/gi, '\n'),
        })
        i += 1
        continue
      }
      blocks.push({ id: nextBlockId(), type: 'quote', content: line.slice(2) })
      i += 1
      continue
    }
    if (line.startsWith('[[') && line.includes('|')) {
      const page = line.match(/^\[\[page:([^|]+)\|(.+)\]\]$/)
      if (page) {
        blocks.push({
          id: nextBlockId(),
          type: 'page',
          content: page[2],
          linkTargetId: page[1],
        })
        i += 1
        continue
      }
      const m = line.match(/^\[\[(note|chat|file):([^|]+)\|(.+)\]\]$/)
      if (m) {
        blocks.push({
          id: nextBlockId(),
          type: 'pageLink',
          content: m[3],
          linkKind: m[1] as 'note' | 'chat' | 'file',
          linkTargetId: m[2],
        })
        i += 1
        continue
      }
    }
    if (line.startsWith('[📎 ') && line.includes('](')) {
      const m = line.match(/^\[📎 ([^\]]*)\]\(([^)]+)\)$/)
      if (m) {
        blocks.push({ id: nextBlockId(), type: 'file', content: m[1], assetPath: m[2] })
        i += 1
        continue
      }
    }
    if (line.startsWith('[🔗 ') && line.includes('](')) {
      const m = line.match(/^\[🔗 ([^\]]*)\]\(([^)]+)\)$/)
      if (m) {
        blocks.push({ id: nextBlockId(), type: 'bookmark', content: m[1], assetPath: m[2] })
        i += 1
        continue
      }
    }
    if (line === '---') {
      blocks.push({ id: nextBlockId(), type: 'divider', content: '' })
      i += 1
      continue
    }
    if (line === '\u200b') {
      blocks.push({ id: nextBlockId(), type: 'paragraph', content: '' })
      i += 1
      continue
    }
    const para: string[] = [line]
    i += 1
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i])
      i += 1
    }
    blocks.push({ id: nextBlockId(), type: 'paragraph', content: para.join('\n') })
  }
  return blocks
}

function isBlockStart(line: string): boolean {
  return (
    line.startsWith('#') ||
    line.startsWith('- ') ||
    /^\s+- /.test(line) ||
    /^\d+\.\s/.test(line) ||
    /^\s+\d+\.\s/.test(line) ||
    line.startsWith('|') ||
    line.startsWith('> ') ||
    line.startsWith('```') ||
    line === '---' ||
    line.startsWith('[[') ||
    line.startsWith('![') ||
    line.startsWith('[📎') ||
    line.startsWith('[🔗')
  )
}