import {
  DAEDALUS_FOLDER,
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

/** True when this folder path is the companion dir of a sibling `.md` file. */
export function isCompanionFolderPath(folderRel: string, noteRels: ReadonlySet<string>): boolean {
  const normalized = folderRel.replace(/\\/g, '/')
  const asParent = `${normalized}.md`
  return noteRels.has(asParent)
}

export function isSidebarNotePath(folder: string, name: string, projectFolders: ReadonlySet<string>): boolean {
  if (!name.toLowerCase().endsWith('.md') || name.startsWith('.')) return false
  const folderNorm = folder.replace(/\\/g, '/')
  if (
    folderNorm === DAEDALUS_FOLDER ||
    folderNorm.startsWith(`${DAEDALUS_FOLDER}/`) ||
    folderNorm.includes('/.daedalus')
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

function siblingKey(file: WorkspaceFile): string {
  const order = file.order
  const label = noteDisplayTitle(file).toLowerCase()
  return `${typeof order === 'number' ? String(order).padStart(8, '0') : '99999999'}:${label}`
}

/** Build a forest of note pages (roots only in the returned array). */
export function buildNoteForest(
  notes: WorkspaceFile[],
  projectFolders: ReadonlySet<string>
): NoteTreeNode[] {
  const eligible = notes.filter((file) => file.type === 'note' && isSidebarNotePath(file.folder, file.name, projectFolders))
  const byRel = new Map(eligible.map((file) => [noteRelPath(file), file]))
  const childrenOf = new Map<string, WorkspaceFile[]>()

  for (const file of eligible) {
    const rel = noteRelPath(file)
    const parent = parentNoteRel(rel)
    if (parent && byRel.has(parent)) {
      const list = childrenOf.get(parent) ?? []
      list.push(file)
      childrenOf.set(parent, list)
      continue
    }
    const list = childrenOf.get('') ?? []
    list.push(file)
    childrenOf.set('', list)
  }

  const build = (file: WorkspaceFile, depth: number): NoteTreeNode => {
    const rel = noteRelPath(file)
    const kids = [...(childrenOf.get(rel) ?? [])].sort((a, b) => siblingKey(a).localeCompare(siblingKey(b)))
    return {
      file,
      depth,
      children: kids.map((child) => build(child, depth + 1)),
    }
  }

  const roots = [...(childrenOf.get('') ?? [])].sort((a, b) => siblingKey(a).localeCompare(siblingKey(b)))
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