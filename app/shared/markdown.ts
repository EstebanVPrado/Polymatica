import type { NoteBlock, ReferenceRecord, WorkspaceFile } from './types'
import { serializeReferencesToMarkdown } from './types'

/** Written when the user has removed every block, so an empty note is not refilled. */
const EMPTY_NOTE_MARKER = '<!-- daedalus-empty -->'

export function serializeBlocksToMarkdown(file: WorkspaceFile): string {
  const header = `---\ntitle: "${file.name.replace(/\.md$/, '')}"\nicon: "${file.icon}"\nupdated: "${file.updatedAt}"\npath: "${file.localPath}"\n---\n\n`
  const blocks = file.blocks || []
  const body =
    blocks.length === 0 ? EMPTY_NOTE_MARKER : blocks.map((b) => blockToMarkdown(b)).join('\n\n')
  return header + body + '\n'
}

function blockToMarkdown(b: NoteBlock): string {
  switch (b.type) {
    case 'h1':
      return `# ${b.content}`
    case 'h2':
      return `## ${b.content}`
    case 'h3':
      return `### ${b.content}`
    case 'bullet':
      return `- ${b.content}`
    case 'todo':
      return `- [${b.checked ? 'x' : ' '}] ${b.content}`
    case 'callout':
      return `> ${b.calloutIcon || '💡'} **Note:** ${b.content}`
    case 'code':
      return `\`\`\`${b.language || 'text'}\n${b.content}\n\`\`\``
    case 'divider':
      return '---'
    case 'referencesTable':
      return serializeReferencesToMarkdown(b.records ?? []).trimEnd()
    case 'paperCard': {
      const lines = [
        `title: ${b.paperTitle || ''}`,
        `authors: ${b.paperAuthors || ''}`,
        `year: "${b.paperYear || ''}"`,
        b.paperUrl ? `url: ${b.paperUrl}` : null,
        b.sourceId ? `sourceId: ${b.sourceId}` : null,
        b.paperAbstract ? `abstract: ${escapeYaml(b.paperAbstract)}` : null,
        '---',
        b.content,
      ].filter((line): line is string => Boolean(line))
      return '```paper\n' + lines.join('\n') + '\n```'
    }
    case 'pageLink':
      return `[[${b.linkKind || 'note'}:${b.linkTargetId || ''}|${b.content}]]`
    default:
      // A blank paragraph is otherwise skipped when the note is read back.
      return b.content.length === 0 ? '\u200b' : b.content
  }
}

function escapeYaml(text: string): string {
  if (text.includes('\n') || text.includes(':')) return JSON.stringify(text)
  return text
}

/** True when two block lists are the same note, ignoring ids assigned by a fresh parse. */
export function noteBlocksMatch(a: NoteBlock[] | undefined, b: NoteBlock[] | undefined): boolean {
  return canonicalNoteBlocks(a) === canonicalNoteBlocks(b)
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

let blockCounter = 0
function nextBlockId() {
  blockCounter += 1
  return `b-${Date.now()}-${blockCounter}`
}

export function parseMarkdownToBlocks(md: string): NoteBlock[] {
  blockCounter = 0
  const body = stripFrontMatter(md)
  if (body.trim() === EMPTY_NOTE_MARKER) return []
  const blocks: NoteBlock[] = []
  const parts = splitCustomFences(body)

  for (const part of parts) {
    if (part.kind === 'paper') {
      blocks.push(parsePaperFence(part.text))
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
  return blocks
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

function parsePaperFence(text: string): NoteBlock {
  const split = text.split('\n---\n')
  const meta = split[0] || ''
  const content = split.slice(1).join('\n---\n').trim()
  const map: Record<string, string> = {}
  for (const line of meta.split('\n')) {
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1)
    map[key] = val
  }
  return {
    id: nextBlockId(),
    type: 'paperCard',
    content,
    paperTitle: map.title,
    paperAuthors: map.authors,
    paperYear: map.year,
    paperUrl: map.url,
    paperAbstract: map.abstract,
    sourceId: map.sourceId,
    sourceKind: 'web',
  }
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
      blocks.push({ id: nextBlockId(), type: 'code', content: code.join('\n'), language: lang })
      continue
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
    if (line.startsWith('- [ ] ') || line.startsWith('- [x] ')) {
      blocks.push({
        id: nextBlockId(),
        type: 'todo',
        content: line.slice(6),
        checked: line.startsWith('- [x]'),
      })
      i += 1
      continue
    }
    if (line.startsWith('- ')) {
      blocks.push({ id: nextBlockId(), type: 'bullet', content: line.slice(2) })
      i += 1
      continue
    }
    if (line.startsWith('> ')) {
      const m = line.match(/^> (\S+)\s\*\*Note:\*\*\s(.*)$/)
      blocks.push({
        id: nextBlockId(),
        type: 'callout',
        calloutIcon: m?.[1] || '💡',
        content: m?.[2] || line.slice(2),
      })
      i += 1
      continue
    }
    if (line.startsWith('[[') && line.includes('|')) {
      const m = line.match(/^\[\[(note|chat):([^|]+)\|(.+)\]\]$/)
      if (m) {
        blocks.push({
          id: nextBlockId(),
          type: 'pageLink',
          content: m[3],
          linkKind: m[1] as 'note' | 'chat',
          linkTargetId: m[2],
        })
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
    line.startsWith('> ') ||
    line.startsWith('```') ||
    line === '---' ||
    line.startsWith('[[')
  )
}