import { noteSiblingRank } from './notePosition'
import {
  POLYMATICA_FOLDER,
  LEGACY_POLYMATICA_FOLDER,
  NOTES_FOLDER,
  relativePathOf,
  type WorkspaceFile,
} from './types'

/** Workspace-relative path for a note, e.g. `notes/Research.md`. */
export function noteRelPath(file: { folder: string; name: string }): string {
  return relativePathOf(file)
}

export function noteStem(name: string): string {
  return name.replace(/\.md$/i, '')
}

/** A generated filename. The note has no name of its own yet. */
const GENERATED_NOTE_NAME = /^New note(?: \d+)?$/

export function isGeneratedNoteTitle(value: string): boolean {
  return GENERATED_NOTE_NAME.test(value.trim())
}

/** Sidebar label: the note's name, or "New note" when it has none. */
export function noteTreeLabel(fileName: string): string {
  const stem = noteStem(fileName)
  const trimmed = stem.trim()
  if (!trimmed || isGeneratedNoteTitle(trimmed)) return 'New note'
  return stem
}

/**
 * Name shown in the sidebar, the tab, and the editor.
 * Front matter `title` wins. A generated "New note" title stays "New note".
 */
export function noteDisplayTitle(file: { name: string; title?: string }): string {
  const titled = file.title?.trim() ?? ''
  if (titled && !isGeneratedNoteTitle(titled)) return titled
  return noteTreeLabel(file.name)
}

/** Title field text. Empty while the note still has only a generated name. */
export function noteEditorTitle(file: { name: string; title?: string }): string {
  const titled = file.title?.trim() ?? ''
  if (titled && !isGeneratedNoteTitle(titled)) return titled
  const stem = noteStem(file.name).trim()
  if (stem && !isGeneratedNoteTitle(stem)) return stem
  return ''
}

/** Companion folder for child pages: `notes/Research.md` → `notes/Research`. */
export function companionDirRel(noteRel: string): string {
  if (!noteRel.toLowerCase().endsWith('.md')) return ''
  const normalized = noteRel.replace(/\\/g, '/')
  const base = normalized.slice(0, -3)
  return base
}

/** Parent note rel for a child in a companion folder, or null if at notes root. */
export function parentNoteRel(childRel: string): string | null {
  const normalized = childRel.replace(/\\/g, '/')
  if (!normalized.toLowerCase().endsWith('.md')) return null
  const dir = normalized.includes('/') ? normalized.slice(0, normalized.lastIndexOf('/')) : ''
  if (!dir) return null
  const parentMd = `${dir}.md`
  return parentMd
}

export function isSidebarNotePath(folder: string, name: string): boolean {
  if (!name.toLowerCase().endsWith('.md') || name.startsWith('.')) return false
  const folderNorm = folder.replace(/\\/g, '/')
  if (
    folderNorm === POLYMATICA_FOLDER ||
    folderNorm.startsWith(`${POLYMATICA_FOLDER}/`) ||
    folderNorm.includes(`/${LEGACY_POLYMATICA_FOLDER}`)
  ) {
    return false
  }
  if (folderNorm.includes('/_assets') || folderNorm.endsWith('_assets')) return false
  if (folderNorm === NOTES_FOLDER || folderNorm.startsWith(`${NOTES_FOLDER}/`)) return true
  if (folderNorm === '' && name.toLowerCase().endsWith('.md')) return true
  return false
}

export type NoteTreeNode = {
  file: WorkspaceFile
  children: NoteTreeNode[]
  depth: number
};

export function compareNoteSiblings(a: WorkspaceFile, b: WorkspaceFile): number {
  const rank = noteSiblingRank(a.order) - noteSiblingRank(b.order)
  if (rank !== 0) return rank
  return noteDisplayTitle(a).toLowerCase().localeCompare(noteDisplayTitle(b).toLowerCase())
}

export function compareNoteSiblingsByLastEdited(a: WorkspaceFile, b: WorkspaceFile): number {
  const delta = (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)
  if (delta !== 0) return delta
  return noteDisplayTitle(a).toLowerCase().localeCompare(noteDisplayTitle(b).toLowerCase())
}

export type NoteForestSort = 'manual' | 'lastEdited'

function noteSiblingComparator(sort: NoteForestSort) {
  return sort === 'lastEdited' ? compareNoteSiblingsByLastEdited : compareNoteSiblings
}

/** Parent path used by the note tree, or '' when the note is a root. */
function noteParentKey(rel: string, byRel: ReadonlyMap<string, WorkspaceFile>): string {
  const parent = parentNoteRel(rel)
  if (parent && byRel.has(parent)) return parent
  return ''
}

function sidebarNotes(notes: WorkspaceFile[]): WorkspaceFile[] {
  return notes.filter(
    (file) => file.type === 'note' && isSidebarNotePath(file.folder, file.name)
  )
}

/** Notes that share a parent with the note at `folder`/`name`, excluding that note. */
export function noteSiblings(notes: WorkspaceFile[], folder: string, name: string): WorkspaceFile[] {
  const rel = relativePathOf({ folder, name })
  const eligible = sidebarNotes(notes)
  const byRel = new Map(eligible.map((file) => [noteRelPath(file), file]))
  const parentKey = noteParentKey(rel, byRel)
  return eligible.filter((file) => {
    const fileRel = noteRelPath(file)
    if (fileRel === rel) return false
    return noteParentKey(fileRel, byRel) === parentKey
  })
}

/** Build a forest of note pages (roots only in the returned array). */
export function buildNoteForest(
  notes: WorkspaceFile[],
  sort: NoteForestSort = 'manual'
): NoteTreeNode[] {
  const eligible = notes.filter((file) => file.type === 'note' && isSidebarNotePath(file.folder, file.name))
  const byRel = new Map(eligible.map((file) => [noteRelPath(file), file]))
  const childrenOf = new Map<string, WorkspaceFile[]>()
  const compare = noteSiblingComparator(sort)

  for (const file of eligible) {
    const rel = noteRelPath(file)
    const key = noteParentKey(rel, byRel)
    const list = childrenOf.get(key) ?? []
    list.push(file)
    childrenOf.set(key, list)
  }

  const build = (file: WorkspaceFile, depth: number): NoteTreeNode => {
    const rel = noteRelPath(file)
    const kids = [...(childrenOf.get(rel) ?? [])].sort(compare)
    return {
      file,
      depth,
      children: kids.map((child) => build(child, depth + 1)),
    }
  }

  const roots = [...(childrenOf.get('') ?? [])].sort(compare)
  return roots.map((file) => build(file, 0))
}

/** Breadcrumb chain from root to this note (exclusive of self). */
export function noteBreadcrumbs(file: WorkspaceFile, notes: WorkspaceFile[]): WorkspaceFile[] {
  const byRel = new Map(notes.filter((n) => n.type === 'note').map((n) => [noteRelPath(n), n]))
  const crumbs: WorkspaceFile[] = []
  let rel = noteRelPath(file)
  for (;;) {
    const parentRel = parentNoteRel(rel)
    if (!parentRel) break
    const parent = byRel.get(parentRel)
    if (!parent) break
    crumbs.unshift(parent)
    rel = parentRel
  }
  return crumbs
}

export function companionFolderForParent(parent: WorkspaceFile): string {
  return companionDirRel(noteRelPath(parent))
}