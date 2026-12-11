import fs from 'node:fs'
import path from 'node:path'
import chokidar from 'chokidar'
import type { BrowserWindow } from 'electron'
import {
  CHATS_FOLDER,
  POLYMATICA_FOLDER,
  LEGACY_POLYMATICA_FOLDER,
  FILES_FOLDER,
  FILES_INDEX,
  FILES_INDEX_SCHEMA,
  PDF_COMMENTS_INDEX,
  PDF_COMMENTS_INDEX_SCHEMA,
  NOTES_FOLDER,
  REFS_FOLDER,
  PROJECT_MARKER,
  PROJECT_MARKER_SCHEMA,
  PROJECTS_FOLDER,
  WORKSPACE_SCHEMA,
  defaultWorkspaceMetadata,
  fileIdForRelative,
  idsAfterFolderRename,
  isChatSchema,
  isLibraryRel,
  projectSlug,
  relativePathOf,
  sanitizeProjectName,
  serializeWorkspaceMetadata,
  type NoteBlock,
  type PdfComment,
  type WorkspaceFile,
} from '../shared/types'
import { noteBlocksFromMarkdown, noteFileTitle } from '../shared/chatNote'
import {
  parseMarkdownToBlocks,
  parseNoteFrontMatter,
  serializeBlocksToMarkdown,
} from '../shared/markdown'
import { chatModeFrom, documentSourcesFrom, parseProjectMarker, serializeChatToJson } from '../shared/types'
import { companionDirRel, noteSiblings, parentNoteRel } from '../shared/notePages'
import { orderForNewSibling, type NewNotePosition } from '../shared/notePosition'

export { fileIdForRelative }

const POLYMATICA_META_FILES = new Set(['.env', 'workspace.json'])

function inferFileType(relPath: string): WorkspaceFile['type'] {
  const base = path.posix.basename(relPath.replace(/\\/g, '/'))
  if (base === PROJECT_MARKER) return 'file'
  if (relPath === `${POLYMATICA_FOLDER}/.env`) return 'env'
  if (relPath === `${POLYMATICA_FOLDER}/workspace.json`) return 'workspace'
  if (relPath.endsWith('.json') && relPath.startsWith(`${CHATS_FOLDER}/`)) return 'chat'
  if (relPath.endsWith('.md') && relPath.startsWith(`${NOTES_FOLDER}/`)) return 'note'
  if (relPath.endsWith('.md')) return 'note'
  if (relPath.endsWith('.json')) return 'chat'
  return 'file'
}

function relativeFromProject(projectRoot: string, abs: string): string {
  return path.relative(projectRoot, abs).split(path.sep).join('/')
}

export class ProjectStore {
  projectRoot: string | null = null
  private watcher: import('chokidar').FSWatcher | null = null
  /** Absolute paths whose next watcher events were caused by this process. */
  private ownWriteUntil = new Map<string, number>()

  constructor(private notify: (ev: 'changed') => void) {}

  /** Skip the file watcher echo for a note this process is about to write. */
  expectOwnWrite(abs: string) {
    this.ownWriteUntil.set(path.resolve(abs), Date.now() + 800)
  }

  private pathIsOwnWrite(filePath: string): boolean {
    const key = path.resolve(filePath)
    const until = this.ownWriteUntil.get(key)
    if (!until) return false
    if (until < Date.now()) {
      this.ownWriteUntil.delete(key)
      return false
    }
    return true
  }

  close() {
    this.watcher?.close()
    this.watcher = null
    this.projectRoot = null
  }

  /**
   * Guarantee `.polymatica/workspace.json` exists so sidebar favorites, module
   * order, project selection, and the workstation session can persist. Legacy
   * workspaces kept this file under `.daedalus/`; carry that content over.
   */
  private ensureWorkspaceMetadata() {
    if (!this.projectRoot) return
    const metaFile = path.join(this.projectRoot, POLYMATICA_FOLDER, 'workspace.json')
    if (fs.existsSync(metaFile)) return
    try {
      fs.mkdirSync(path.dirname(metaFile), { recursive: true })
    } catch {
      return
    }
    const legacyFile = path.join(this.projectRoot, LEGACY_POLYMATICA_FOLDER, 'workspace.json')
    let text: string | null = null
    if (fs.existsSync(legacyFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(legacyFile, 'utf8')) as Record<string, unknown>
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.workspaces)) {
          text = JSON.stringify({ ...parsed, schema: WORKSPACE_SCHEMA }, null, 2) + '\n'
        }
      } catch {
        /* fall back to fresh workspace metadata */
      }
    }
    try {
      fs.writeFileSync(
        metaFile,
        text ?? serializeWorkspaceMetadata(defaultWorkspaceMetadata()),
        'utf8'
      )
    } catch {
      /* a read-only workspace still opens; metadata stays in memory */
    }
  }

  async openProject(root: string, window: BrowserWindow | null): Promise<{ root: string; files: WorkspaceFile[] }> {
    this.projectRoot = path.resolve(root)
    this.ensureWorkspaceMetadata()
    this.startWatch(window)
    const files = this.listFiles()
    return { root: this.projectRoot, files }
  }

  private startWatch(_window: BrowserWindow | null) {
    this.watcher?.close()
    if (!this.projectRoot) return
    this.watcher = chokidar.watch(this.projectRoot, {
      ignored: [
        /(^|[/\\])\.git([/\\]|$)/,
        /(^|[/\\])node_modules([/\\]|$)/,
        /(^|[/\\])dist([/\\]|$)/,
        /(^|[/\\])dist-electron([/\\]|$)/,
      ],
      ignoreInitial: true,
      depth: 8,
    })
    let sawExternal = false
    const flush = debounce(() => {
      if (!sawExternal) return
      sawExternal = false
      this.notify('changed')
    }, 120)
    this.watcher.on('all', (_event, filePath) => {
      if (typeof filePath === 'string' && this.pathIsOwnWrite(filePath)) return
      sawExternal = true
      flush()
    })
  }

  listFiles(): WorkspaceFile[] {
    if (!this.projectRoot) return []
    this.settleRootProjects()
    this.migrateNotesAndChatsOutOfProjects()
    this.migrateUserFilesIntoLibrary()
    const files: WorkspaceFile[] = []
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return
      for (const name of fs.readdirSync(dir)) {
        if (
          name === 'node_modules' ||
          name === 'dist' ||
          name === 'dist-electron' ||
          name === '.git' ||
          name === '.gitkeep'
        ) {
          continue
        }
        const abs = path.join(dir, name)
        const stat = fs.statSync(abs)
        const rel = relativeFromProject(this.projectRoot!, abs)
        if (stat.isDirectory()) {
          files.push(this.folderEntry(rel, abs, stat.mtimeMs))
          walk(abs)
          continue
        }
        files.push(this.fileEntry(rel, abs, stat.mtimeMs))
      }
    }
    walk(this.projectRoot)
    this.applyLibraryProjects(files)
    files.sort((a, b) => a.localPath.localeCompare(b.localPath))
    return files
  }

  fileEntry(rel: string, abs: string, mtimeMs: number): WorkspaceFile {
    const type = inferFileType(rel)
    const name = path.basename(abs)
    const folderRaw = path.dirname(rel)
    const folder = folderRaw === '.' ? '' : folderRaw
    const id = fileIdForRelative(rel)
    const updatedAt = formatTime(mtimeMs)
    const localPath = abs
    const base: WorkspaceFile = {
      id,
      name,
      folder,
      type,
      extension: path.extname(name),
      icon: '',
      updatedAt,
      updatedAtMs: mtimeMs,
      localPath,
    }
    if (type === 'env' || type === 'workspace' || name === PROJECT_MARKER) {
      base.textContent = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : ''
    }
    if (type === 'note' && fs.existsSync(abs)) {
      const md = fs.readFileSync(abs, 'utf8')
      const fm = parseNoteFrontMatter(md)
      if (typeof fm.title === 'string') base.title = fm.title
      if (fm.icon) base.icon = fm.icon
      if (fm.cover) base.cover = fm.cover
      if (fm.color) base.color = fm.color
      if (typeof fm.order === 'number') base.order = fm.order
      if (fm.project) base.project = fm.project
      if (fm.comments) base.comments = fm.comments
      base.blocks = parseMarkdownToBlocks(md)
    }
    if (type === 'file' && abs.toLowerCase().endsWith('.pdf')) {
      const pdfComments = this.pdfCommentsFor(rel)
      if (pdfComments) base.pdfComments = pdfComments
    }
    if (type === 'chat' && fs.existsSync(abs)) {
      try {
        const data = JSON.parse(fs.readFileSync(abs, 'utf8'))
        base.messages = data.messages ?? []
        base.selectedModel = data.openRouterConfig?.activeModel ?? data.selectedModel
        base.chatMode = chatModeFrom(data.chatMode)
        base.documentSources = documentSourcesFrom(data.documentSources)
        if (typeof data.project === 'string' && data.project.trim()) {
          base.project = data.project.trim()
        }
      } catch {
        base.messages = []
      }
    }
    return base
  }

  folderEntry(rel: string, abs: string, mtimeMs: number): WorkspaceFile {
    const folderRaw = path.dirname(rel)
    return {
      id: fileIdForRelative(rel),
      name: path.basename(abs),
      folder: folderRaw === '.' ? '' : folderRaw,
      type: 'folder',
      extension: '',
      icon: '',
      updatedAt: formatTime(mtimeMs),
      updatedAtMs: mtimeMs,
      localPath: abs,
    }
  }

  preview(fileId: string): {
    kind: 'image' | 'text' | 'none'
    text?: string
    dataUrl?: string
    bytes: number
  } {
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) return { kind: 'none', bytes: 0 }
    const ext = path.extname(abs).toLowerCase()
    const imageMime: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    }
    if (imageMime[ext] && stat.size <= 8_000_000) {
      const data = fs.readFileSync(abs).toString('base64')
      return {
        kind: 'image',
        dataUrl: `data:${imageMime[ext]};base64,${data}`,
        bytes: stat.size,
      }
    }
    const textExt = new Set(['.csv', '.txt', '.md', '.json', '.bib', '.log'])
    if (textExt.has(ext) && stat.size <= 1_000_000) {
      return { kind: 'text', text: fs.readFileSync(abs, 'utf8'), bytes: stat.size }
    }
    return { kind: 'none', bytes: stat.size }
  }

  readBytes(fileId: string): Buffer {
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    if (!stat.isFile()) throw new Error('Not a file')
    if (stat.size > 64 * 1024 * 1024) throw new Error('This PDF is larger than 64 MB.')
    return fs.readFileSync(abs)
  }

  /** Create `projects/<slug>` and mark it so the sidebar can list it. */
  createUserProject(
    rawName: string,
    emoji?: string,
    description?: string
  ): { folder: WorkspaceFile; name: string; files: WorkspaceFile[] } {
    if (!this.projectRoot) throw new Error('No project open')
    const base = sanitizeProjectName(rawName)
    if (!base) throw new Error('Enter a project name')
    const placed = this.uniqueProjectDir(base)
    this.expectOwnWrite(placed.abs)
    fs.mkdirSync(placed.abs, { recursive: true })
    this.writeProjectMarker(placed.abs, {
      name: placed.name,
      ...(emoji?.trim() ? { emoji: emoji.trim() } : {}),
      ...(description !== undefined ? { description } : {}),
    })
    const rel = `${PROJECTS_FOLDER}/${placed.slug}`
    return {
      folder: this.folderEntry(rel, placed.abs, Date.now()),
      name: placed.name,
      files: this.listFiles(),
    }
  }

  /** Rename a project label and move its folder to the matching slug. */
  renameUserProject(fileId: string, rawName: string): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const display = sanitizeProjectName(rawName)
    if (!display) throw new Error('Enter a project name')
    const abs = this.resolve(fileId)
    if (!fs.statSync(abs).isDirectory()) throw new Error('That is not a project')
    const rel = relativeFromProject(this.projectRoot, abs)
    const parts = rel.split('/')
    if (parts.length !== 2 || parts[0] !== PROJECTS_FOLDER || !fs.existsSync(path.join(abs, PROJECT_MARKER))) {
      throw new Error('That is not a project')
    }
    const placed = this.uniqueProjectDir(display, abs)
    const marker = parseProjectMarker(
      fs.existsSync(path.join(abs, PROJECT_MARKER))
        ? fs.readFileSync(path.join(abs, PROJECT_MARKER), 'utf8')
        : undefined
    )
    this.writeProjectMarker(abs, {
      name: placed.name,
      emoji: marker.emoji,
      description: marker.description,
    })
    const prevRel = rel
    let nextAbs = abs
    if (path.resolve(placed.abs) !== path.resolve(abs)) {
      this.expectOwnWrite(abs)
      this.expectOwnWrite(placed.abs)
      fs.renameSync(abs, placed.abs)
      nextAbs = placed.abs
    }
    const nextRel = relativeFromProject(this.projectRoot, nextAbs)
    if (nextRel !== prevRel) {
      this.rewriteProjectMembershipPaths(prevRel, nextRel)
    }
    return this.folderEntry(nextRel, nextAbs, Date.now())
  }

  updateProjectMarker(
    fileId: string,
    patch: { name?: string; emoji?: string; description?: string }
  ): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    if (!fs.statSync(abs).isDirectory()) throw new Error('That is not a project')
    const rel = relativeFromProject(this.projectRoot, abs)
    const parts = rel.split('/')
    if (parts.length !== 2 || parts[0] !== PROJECTS_FOLDER) throw new Error('That is not a project')
    const raw = fs.existsSync(path.join(abs, PROJECT_MARKER))
      ? fs.readFileSync(path.join(abs, PROJECT_MARKER), 'utf8')
      : ''
    const current = parseProjectMarker(raw)
    const name = patch.name !== undefined ? patch.name : current.name ?? parts[1]
    const display = sanitizeProjectName(name)
    if (!display) throw new Error('Enter a project name')
    this.writeProjectMarker(abs, {
      name: display,
      emoji: patch.emoji !== undefined ? patch.emoji : current.emoji,
      description: patch.description !== undefined ? patch.description : current.description,
    })
    if (patch.name !== undefined && display !== (current.name ?? parts[1])) {
      this.renameUserProject(fileId, display)
    }
    return this.listFiles()
  }

  deleteUserProject(fileId: string): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const rel = relativeFromProject(this.projectRoot, abs)
    const parts = rel.split('/')
    if (parts.length !== 2 || parts[0] !== PROJECTS_FOLDER) {
      throw new Error('That is not a project')
    }
    for (const file of this.listFilesInternal()) {
      if (file.type !== 'note' && file.type !== 'chat') continue
      if (file.project !== rel) continue
      this.setFileProjectOnDisk(file.localPath, null)
    }
    this.clearLibraryProject(rel)
    this.expectOwnWrite(abs)
    fs.rmSync(abs, { recursive: true, force: true })
    return this.listFiles()
  }

  /**
   * The project selected in the switcher, or null for All.
   * Read from disk so note and chat creation in the main process matches the sidebar.
   */
  activeProjectFolder(): string | null {
    if (!this.projectRoot) return null
    const abs = path.join(this.projectRoot, POLYMATICA_FOLDER, 'workspace.json')
    let active: unknown
    try {
      const data = JSON.parse(fs.readFileSync(abs, 'utf8')) as {
        projects?: { active?: unknown }
      }
      active = data.projects?.active
    } catch {
      return null
    }
    if (typeof active !== 'string') return null
    const folder = active.trim()
    if (!folder.startsWith(`${PROJECTS_FOLDER}/`) || folder.split('/').length !== 2) {
      return null
    }
    if (!fs.existsSync(path.join(this.projectRoot, folder, PROJECT_MARKER))) return null
    return folder
  }

  /**
   * Membership for a file the user just created.
   * `null` means All (leave it untagged). Omitted means the active project, if one is selected.
   */
  private projectForNewItem(explicit?: string | null): string | undefined {
    if (explicit === null) return undefined
    if (typeof explicit === 'string' && explicit.trim()) return explicit.trim()
    return this.activeProjectFolder() ?? undefined
  }

  /** A note born from a chat follows that chat's project, then the active switcher. */
  private projectForCreatedNote(fromChat?: string): string | undefined {
    const chat = fromChat?.trim()
    if (chat) return chat
    return this.activeProjectFolder() ?? undefined
  }

  private assignLibraryProject(rel: string, projectFolder?: string | null) {
    if (!projectFolder) return
    try {
      this.assertProjectFolder(projectFolder)
    } catch {
      return
    }
    this.setLibraryProject(rel, projectFolder)
  }

  /** Set project membership without moving the file. Library folders can be tagged too. */
  setFileProject(fileId: string, projectFolder: string | null): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    const rel = relativeFromProject(this.projectRoot, abs)
    if (projectFolder) this.assertProjectFolder(projectFolder)
    if (isLibraryRel(rel) && rel !== FILES_FOLDER) {
      this.setLibraryProject(rel, projectFolder)
      return this.libraryEntry(rel, abs, Date.now())
    }
    if (stat.isDirectory()) throw new Error('Folders stay where they are')
    this.setFileProjectOnDisk(abs, projectFolder)
    return this.fileEntry(rel, abs, Date.now())
  }

  /** Pick `projects/<slug>`, adding a numeric suffix when that folder is taken. */
  private uniqueProjectDir(display: string, exceptAbs?: string): {
    name: string
    slug: string
    abs: string
  } {
    if (!this.projectRoot) throw new Error('No project open')
    const parent = path.join(this.projectRoot, PROJECTS_FOLDER)
    fs.mkdirSync(parent, { recursive: true })
    const baseSlug = projectSlug(display)
    let name = display
    let slug = baseSlug
    let n = 2
    let abs = path.join(parent, slug)
    while (fs.existsSync(abs) && (!exceptAbs || path.resolve(abs) !== path.resolve(exceptAbs))) {
      name = `${display} ${n}`
      slug = `${baseSlug}_${n}`
      n += 1
      abs = path.join(parent, slug)
    }
    return { name, slug, abs: this.assertInside(abs) }
  }

  private writeProjectMarker(
    dir: string,
    data: { name: string; emoji?: string; description?: string }
  ) {
    const marker = path.join(dir, PROJECT_MARKER)
    this.expectOwnWrite(marker)
    const payload: Record<string, string> = {
      schema: PROJECT_MARKER_SCHEMA,
      name: data.name,
    }
    if (data.emoji?.trim()) payload.emoji = data.emoji.trim()
    if (data.description !== undefined && data.description.trim()) {
      payload.description = data.description.trim()
    }
    fs.writeFileSync(marker, JSON.stringify(payload, null, 2) + '\n')
  }

  private libraryIndexPath(): string {
    return path.join(this.projectRoot!, POLYMATICA_FOLDER, FILES_INDEX)
  }

  private readLibraryTags(): Record<string, string> {
    if (!this.projectRoot) return {}
    const abs = this.libraryIndexPath()
    if (!fs.existsSync(abs)) return {}
    try {
      const data = JSON.parse(fs.readFileSync(abs, 'utf8')) as { projects?: unknown }
      if (!data.projects || typeof data.projects !== 'object') return {}
      const out: Record<string, string> = {}
      for (const [key, value] of Object.entries(data.projects as Record<string, unknown>)) {
        if (typeof value !== 'string') continue
        const rel = key.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
        if (!rel.startsWith(`${FILES_FOLDER}/`)) continue
        out[rel] = value
      }
      return out
    } catch {
      return {}
    }
  }

  private writeLibraryTags(tags: Record<string, string>) {
    if (!this.projectRoot) return
    const abs = this.libraryIndexPath()
    this.expectOwnWrite(abs)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(
      abs,
      JSON.stringify({ schema: FILES_INDEX_SCHEMA, projects: tags }, null, 2) + '\n'
    )
  }

  /**
   * A tag on a folder applies to everything inside it. An entry with its own tag wins,
   * and an empty string marks that path explicitly untagged even when a parent is tagged.
   */
  private inheritedLibraryTag(tags: Record<string, string>, rel: string): string {
    let current = rel
    for (;;) {
      if (Object.prototype.hasOwnProperty.call(tags, current)) return tags[current]
      const slash = current.lastIndexOf('/')
      if (slash <= 0) return ''
      current = current.slice(0, slash)
    }
  }

  private applyLibraryProjects(files: WorkspaceFile[]) {
    const tags = this.readLibraryTags()
    if (Object.keys(tags).length === 0) return
    for (const file of files) {
      const rel = relativePathOf(file)
      if (!rel.startsWith(`${FILES_FOLDER}/`)) continue
      const tagged = this.inheritedLibraryTag(tags, rel)
      if (tagged) file.project = tagged
      else delete file.project
    }
  }

  private libraryEntry(rel: string, abs: string, mtimeMs: number): WorkspaceFile {
    const stat = fs.statSync(abs)
    const entry = stat.isDirectory()
      ? this.folderEntry(rel, abs, mtimeMs)
      : this.fileEntry(rel, abs, mtimeMs)
    const tagged = this.inheritedLibraryTag(this.readLibraryTags(), rel)
    if (tagged) entry.project = tagged
    return entry
  }

  private assertProjectFolder(projectFolder: string) {
    if (!this.projectRoot) throw new Error('No project open')
    if (
      !projectFolder.startsWith(`${PROJECTS_FOLDER}/`) ||
      projectFolder.split('/').length !== 2
    ) {
      throw new Error('Invalid project')
    }
    const destAbs = this.assertInside(path.join(this.projectRoot, projectFolder))
    if (!fs.existsSync(destAbs) || !fs.statSync(destAbs).isDirectory()) {
      throw new Error('That project is missing')
    }
  }

  /**
   * Tag a library path. A folder tag reaches everything inside it, so an item that only
   * inherits its project still gets an explicit empty tag when it is removed from one.
   */
  private setLibraryProject(rel: string, projectFolder: string | null) {
    const tags = this.readLibraryTags()
    if (projectFolder) tags[rel] = projectFolder
    else if (this.inheritedLibraryTag(tags, rel)) tags[rel] = ''
    else return
    this.writeLibraryTags(tags)
  }

  /** Project for a new library item: parent's own tag, else the creator's choice (switcher / home). */
  private projectForNewLibraryItem(parentRel: string, explicit?: string | null): string | undefined {
    const tags = this.readLibraryTags()
    const parent = parentRel.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    if (parent.startsWith(`${FILES_FOLDER}/`) && Object.prototype.hasOwnProperty.call(tags, parent)) {
      const tagged = tags[parent]
      if (tagged) return tagged
    }
    return this.projectForNewItem(explicit)
  }

  /** Keep the effective project after a move, including one inherited from the old parent. */
  private preserveLibraryProject(rel: string, projectBefore: string) {
    const tags = this.readLibraryTags()
    if (this.inheritedLibraryTag(tags, rel) === projectBefore) return
    tags[rel] = projectBefore
    this.writeLibraryTags(tags)
  }

  private retargetLibraryTags(fromRel: string, toRel: string) {
    if (fromRel === toRel) return
    const tags = this.readLibraryTags()
    const next: Record<string, string> = {}
    let changed = false
    for (const [key, value] of Object.entries(tags)) {
      if (key === fromRel || key.startsWith(`${fromRel}/`)) {
        next[toRel + key.slice(fromRel.length)] = value
        changed = true
      } else {
        next[key] = value
      }
    }
    if (changed) this.writeLibraryTags(next)
  }

  private dropLibraryTagsUnder(rel: string) {
    const tags = this.readLibraryTags()
    let changed = false
    for (const key of Object.keys(tags)) {
      if (key === rel || key.startsWith(`${rel}/`)) {
        delete tags[key]
        changed = true
      }
    }
    if (changed) this.writeLibraryTags(tags)
  }

  private clearLibraryProject(projectFolder: string) {
    const tags = this.readLibraryTags()
    let changed = false
    for (const [key, value] of Object.entries(tags)) {
      if (value !== projectFolder) continue
      delete tags[key]
      changed = true
    }
    if (changed) this.writeLibraryTags(tags)
  }

  private retargetLibraryProjectFolder(fromFolder: string, toFolder: string) {
    if (fromFolder === toFolder) return
    const tags = this.readLibraryTags()
    let changed = false
    for (const key of Object.keys(tags)) {
      if (tags[key] !== fromFolder) continue
      tags[key] = toFolder
      changed = true
    }
    if (changed) this.writeLibraryTags(tags)
  }

  private pdfCommentsIndexPath(): string {
    return path.join(this.projectRoot!, POLYMATICA_FOLDER, PDF_COMMENTS_INDEX)
  }

  private readPdfCommentsIndex(): Record<string, PdfComment[]> {
    if (!this.projectRoot) return {}
    const abs = this.pdfCommentsIndexPath()
    if (!fs.existsSync(abs)) return {}
    try {
      const data = JSON.parse(fs.readFileSync(abs, 'utf8')) as { comments?: unknown }
      if (!data.comments || typeof data.comments !== 'object') return {}
      const out: Record<string, PdfComment[]> = {}
      for (const [key, value] of Object.entries(data.comments as Record<string, unknown>)) {
        if (!Array.isArray(value)) continue
        const rel = key.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
        if (!isLibraryRel(rel)) continue
        out[rel] = value as PdfComment[]
      }
      return out
    } catch {
      return {}
    }
  }

  private writePdfCommentsIndex(comments: Record<string, PdfComment[]>) {
    if (!this.projectRoot) return
    const abs = this.pdfCommentsIndexPath()
    this.expectOwnWrite(abs)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(
      abs,
      JSON.stringify({ schema: PDF_COMMENTS_INDEX_SCHEMA, comments }, null, 2) + '\n'
    )
  }

  private pdfCommentsFor(rel: string): PdfComment[] | undefined {
    const comments = this.readPdfCommentsIndex()[rel]
    return comments && comments.length > 0 ? comments : undefined
  }

  /** Save the comments anchored in one library PDF. */
  setPdfComments(fileId: string, comments: PdfComment[]): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const rel = relativeFromProject(this.projectRoot, abs)
    if (!isLibraryRel(rel) || !abs.toLowerCase().endsWith('.pdf')) {
      throw new Error('Comments belong to a library PDF')
    }
    const all = this.readPdfCommentsIndex()
    if (comments.length > 0) all[rel] = comments
    else delete all[rel]
    this.writePdfCommentsIndex(all)
    return this.fileEntry(rel, abs, fs.statSync(abs).mtimeMs)
  }

  private retargetPdfComments(fromRel: string, toRel: string) {
    if (fromRel === toRel) return
    const all = this.readPdfCommentsIndex()
    const next: Record<string, PdfComment[]> = {}
    let changed = false
    for (const [key, value] of Object.entries(all)) {
      if (key === fromRel || key.startsWith(`${fromRel}/`)) {
        next[toRel + key.slice(fromRel.length)] = value
        changed = true
      } else {
        next[key] = value
      }
    }
    if (changed) this.writePdfCommentsIndex(next)
  }

  private dropPdfCommentsUnder(rel: string) {
    const all = this.readPdfCommentsIndex()
    let changed = false
    for (const key of Object.keys(all)) {
      if (key === rel || key.startsWith(`${rel}/`)) {
        delete all[key]
        changed = true
      }
    }
    if (changed) this.writePdfCommentsIndex(all)
  }

  private collectTree(abs: string, rel: string): string[] {
    const out = [rel]
    let stat: fs.Stats
    try {
      stat = fs.statSync(abs)
    } catch {
      return out
    }
    if (!stat.isDirectory()) return out
    for (const name of fs.readdirSync(abs)) {
      if (name === '.gitkeep' || name === 'node_modules' || name === '.git') continue
      out.push(...this.collectTree(path.join(abs, name), `${rel}/${name}`))
    }
    return out
  }

  private moveIntoLibrary(abs: string, tag: string | null, idPairs: Array<[string, string]>) {
    if (!this.projectRoot) return
    const filesDir = path.join(this.projectRoot, FILES_FOLDER)
    fs.mkdirSync(filesDir, { recursive: true })
    const oldRel = relativeFromProject(this.projectRoot, abs)
    const tree = this.collectTree(abs, oldRel)
    const name = unusedName(filesDir, path.basename(abs))
    const dest = this.assertInside(path.join(filesDir, name))
    this.expectOwnWrite(abs)
    this.expectOwnWrite(dest)
    fs.renameSync(abs, dest)
    const newRel = `${FILES_FOLDER}/${name}`
    for (const rel of tree) {
      const nextRel = newRel + rel.slice(oldRel.length)
      const fromId = fileIdForRelative(rel)
      const toId = fileIdForRelative(nextRel)
      if (fromId !== toId) idPairs.push([fromId, toId])
    }
    if (tag) {
      const tags = this.readLibraryTags()
      tags[newRel] = tag
      this.writeLibraryTags(tags)
    }
  }

  private rewritePageLinkIds(pairs: Array<[string, string]>) {
    if (!this.projectRoot || pairs.length === 0) return
    const map = new Map(pairs)
    const notesRoot = path.join(this.projectRoot, NOTES_FOLDER)
    const visit = (blocks: NoteBlock[]): { blocks: NoteBlock[]; changed: boolean } => {
      let changed = false
      const next = blocks.map((block) => {
        let current = block
        if (
          block.linkTargetId &&
          (block.type === 'pageLink' || block.type === 'file') &&
          map.has(block.linkTargetId)
        ) {
          changed = true
          current = { ...block, linkTargetId: map.get(block.linkTargetId) }
        }
        if (current.children?.length) {
          const kids = visit(current.children)
          if (kids.changed) {
            changed = true
            current = { ...current, children: kids.blocks }
          }
        }
        return current
      })
      return { blocks: next, changed }
    }
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return
      for (const name of fs.readdirSync(dir)) {
        const abs = path.join(dir, name)
        const stat = fs.statSync(abs)
        if (stat.isDirectory()) {
          walk(abs)
          continue
        }
        if (!name.toLowerCase().endsWith('.md')) continue
        const rel = relativeFromProject(this.projectRoot!, abs)
        const entry = this.fileEntry(rel, abs, stat.mtimeMs)
        const mapped = visit(entry.blocks ?? [])
        if (!mapped.changed) continue
        this.expectOwnWrite(abs)
        fs.writeFileSync(abs, serializeBlocksToMarkdown({ ...entry, blocks: mapped.blocks }))
      }
    }
    walk(notesRoot)
  }

  /**
   * Move imported project files and loose workspace files into `files/`.
   * Project membership becomes a tag. Notes and chats are left alone.
   */
  private migrateUserFilesIntoLibrary() {
    if (!this.projectRoot) return
    const idPairs: Array<[string, string]> = []
    const projectsRoot = path.join(this.projectRoot, PROJECTS_FOLDER)
    if (fs.existsSync(projectsRoot)) {
      for (const slug of fs.readdirSync(projectsRoot)) {
        if (slug.startsWith('.')) continue
        const projectAbs = path.join(projectsRoot, slug)
        if (!fs.statSync(projectAbs).isDirectory()) continue
        if (!fs.existsSync(path.join(projectAbs, PROJECT_MARKER))) continue
        const projectRel = `${PROJECTS_FOLDER}/${slug}`
        for (const name of fs.readdirSync(projectAbs)) {
          if (name.startsWith('.') || name === PROJECT_MARKER) continue
          this.moveIntoLibrary(path.join(projectAbs, name), projectRel, idPairs)
        }
        this.pruneEmptyDirs(projectAbs)
      }
    }
    const reserved = new Set([
      POLYMATICA_FOLDER,
      NOTES_FOLDER,
      CHATS_FOLDER,
      REFS_FOLDER,
      FILES_FOLDER,
      PROJECTS_FOLDER,
      'node_modules',
      'dist',
      'dist-electron',
    ])
    for (const name of fs.readdirSync(this.projectRoot)) {
      if (name.startsWith('.') || reserved.has(name)) continue
      const abs = path.join(this.projectRoot, name)
      if (this.keepAtWorkspaceRoot(abs, name)) continue
      this.moveIntoLibrary(abs, null, idPairs)
    }
    this.rewritePageLinkIds(idPairs)
  }

  /** Root notes and chats stay put. Everything else at the root can move into Files. */
  private keepAtWorkspaceRoot(abs: string, name: string): boolean {
    let stat: fs.Stats
    try {
      stat = fs.statSync(abs)
    } catch {
      return true
    }
    if (stat.isDirectory()) {
      return fs.existsSync(path.join(abs, PROJECT_MARKER))
    }
    const lower = name.toLowerCase()
    if (lower.endsWith('.md')) return true
    if (!lower.endsWith('.json')) return false
    try {
      const data = JSON.parse(fs.readFileSync(abs, 'utf8')) as { schema?: string }
      return isChatSchema(data.schema)
    } catch {
      return false
    }
  }

  private pruneEmptyDirs(dir: string) {
    if (!fs.existsSync(dir)) return
    for (const name of fs.readdirSync(dir)) {
      if (name === PROJECT_MARKER || name.startsWith('.')) continue
      const child = path.join(dir, name)
      if (!fs.statSync(child).isDirectory()) continue
      this.pruneEmptyDirs(child)
      if (fs.readdirSync(child).length === 0) fs.rmdirSync(child)
    }
  }

  private migrateNotesAndChatsOutOfProjects() {
    if (!this.projectRoot) return
    const projectsRoot = path.join(this.projectRoot, PROJECTS_FOLDER)
    if (!fs.existsSync(projectsRoot)) return
    const walk = (dir: string, projectRel: string) => {
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.')) continue
        const abs = path.join(dir, name)
        const stat = fs.statSync(abs)
        if (stat.isDirectory()) {
          walk(abs, projectRel)
          continue
        }
        const lower = name.toLowerCase()
        if (lower.endsWith('.md')) {
          const notesDir = path.join(this.projectRoot!, NOTES_FOLDER)
          fs.mkdirSync(notesDir, { recursive: true })
          const next = this.moveNoteBundle(abs, notesDir)
          this.setFileProjectOnDisk(next, projectRel)
          continue
        }
        if (lower.endsWith('.json')) {
          let schema = ''
          try {
            const data = JSON.parse(fs.readFileSync(abs, 'utf8')) as { schema?: string }
            schema = data.schema ?? ''
          } catch {
            continue
          }
          if (!isChatSchema(schema)) continue
          const chatsDir = path.join(this.projectRoot!, CHATS_FOLDER)
          fs.mkdirSync(chatsDir, { recursive: true })
          const fileName = unusedName(chatsDir, name)
          const dest = path.join(chatsDir, fileName)
          this.expectOwnWrite(abs)
          this.expectOwnWrite(dest)
          fs.renameSync(abs, dest)
          this.rewriteIdentity(dest, fileName)
          this.setFileProjectOnDisk(dest, projectRel)
        }
      }
    }
    for (const slug of fs.readdirSync(projectsRoot)) {
      if (slug.startsWith('.')) continue
      const projectAbs = path.join(projectsRoot, slug)
      if (!fs.statSync(projectAbs).isDirectory()) continue
      if (!fs.existsSync(path.join(projectAbs, PROJECT_MARKER))) continue
      walk(projectAbs, `${PROJECTS_FOLDER}/${slug}`)
    }
  }

  private setFileProjectOnDisk(abs: string, projectFolder: string | null) {
    const lower = abs.toLowerCase()
    if (lower.endsWith('.md')) {
      const entry = this.fileEntry(
        relativeFromProject(this.projectRoot!, abs),
        abs,
        Date.now()
      )
      const next = { ...entry, project: projectFolder ?? undefined }
      this.expectOwnWrite(abs)
      fs.writeFileSync(abs, serializeBlocksToMarkdown(next))
      return
    }
    if (lower.endsWith('.json')) {
      let data: Record<string, unknown>
      try {
        data = JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>
      } catch {
        throw new Error('Could not read that chat')
      }
      if (!isChatSchema(data.schema)) throw new Error('Not a chat file')
      const entry = this.fileEntry(
        relativeFromProject(this.projectRoot!, abs),
        abs,
        Date.now()
      )
      const next = { ...entry, project: projectFolder ?? undefined }
      this.expectOwnWrite(abs)
      fs.writeFileSync(abs, serializeChatToJson(next))
    }
  }

  private rewriteProjectMembershipPaths(fromFolder: string, toFolder: string) {
    if (!this.projectRoot || fromFolder === toFolder) return
    const files = this.listFilesInternal()
    for (const file of files) {
      if (file.type !== 'note' && file.type !== 'chat') continue
      if (file.project !== fromFolder) continue
      this.setFileProjectOnDisk(file.localPath, toFolder)
    }
    this.retargetLibraryProjectFolder(fromFolder, toFolder)
  }

  /** List files without running migration (used while rewriting membership). */
  private listFilesInternal(): WorkspaceFile[] {
    const files: WorkspaceFile[] = []
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return
      for (const name of fs.readdirSync(dir)) {
        if (
          name === 'node_modules' ||
          name === 'dist' ||
          name === 'dist-electron' ||
          name === '.git' ||
          name === '.gitkeep'
        ) {
          continue
        }
        const abs = path.join(dir, name)
        const stat = fs.statSync(abs)
        const rel = relativeFromProject(this.projectRoot!, abs)
        if (stat.isDirectory()) {
          files.push(this.folderEntry(rel, abs, stat.mtimeMs))
          walk(abs)
          continue
        }
        files.push(this.fileEntry(rel, abs, stat.mtimeMs))
      }
    }
    walk(this.projectRoot!)
    return files
  }

  /** Move a project that was created at the workspace root into `projects/<slug>`. */
  private settleRootProjects() {
    if (!this.projectRoot) return
    const reserved = new Set([
      POLYMATICA_FOLDER,
      NOTES_FOLDER,
      CHATS_FOLDER,
      REFS_FOLDER,
      FILES_FOLDER,
      PROJECTS_FOLDER,
      'node_modules',
      'dist',
      'dist-electron',
    ])
    let names: string[]
    try {
      names = fs.readdirSync(this.projectRoot)
    } catch {
      return
    }
    for (const name of names) {
      if (name.startsWith('.') || reserved.has(name)) continue
      const abs = path.join(this.projectRoot, name)
      let stat: fs.Stats
      try {
        stat = fs.statSync(abs)
      } catch {
        continue
      }
      if (!stat.isDirectory()) continue
      const marker = path.join(abs, PROJECT_MARKER)
      if (!fs.existsSync(marker)) continue
      let display = name
      try {
        const data = JSON.parse(fs.readFileSync(marker, 'utf8')) as { name?: unknown }
        if (typeof data.name === 'string' && data.name.trim()) display = data.name.trim()
      } catch {
        /* keep the folder name as the label */
      }
      const placed = this.uniqueProjectDir(display)
      this.expectOwnWrite(abs)
      this.expectOwnWrite(placed.abs)
      fs.renameSync(abs, placed.abs)
      this.writeProjectMarker(placed.abs, { name: placed.name })
    }
  }

  /**
   * Move a note, chat, or file into a folder inside the workspace.
   * An empty destFolder places it at the workspace root.
   */
  private noteCompanionAbs(noteAbs: string): string {
    const dir = path.dirname(noteAbs)
    const stem = path.basename(noteAbs, '.md')
    return path.join(dir, stem)
  }

  private moveNoteBundle(noteAbs: string, destDirAbs: string, nextBaseName?: string) {
    const fileName = nextBaseName ?? path.basename(noteAbs)
    const nextFile = path.join(destDirAbs, fileName)
    if (path.resolve(noteAbs) === path.resolve(nextFile)) return nextFile
    const fromCompanion = this.noteCompanionAbs(noteAbs)
    const toCompanion = this.noteCompanionAbs(nextFile)
    this.expectOwnWrite(noteAbs)
    this.expectOwnWrite(nextFile)
    fs.renameSync(noteAbs, nextFile)
    if (fs.existsSync(fromCompanion)) {
      if (fs.existsSync(toCompanion)) fs.rmSync(toCompanion, { recursive: true, force: true })
      fs.renameSync(fromCompanion, toCompanion)
    }
    return nextFile
  }

  /** Nest a note under a parent page, or unnest when parentFileId is null. */
  nestNote(fileId: string, parentFileId: string | null): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    if (!abs.toLowerCase().endsWith('.md')) throw new Error('Only notes can be nested')
    const rel = relativeFromProject(this.projectRoot, abs)
    const current = this.fileEntry(rel, abs, Date.now())
    if (!parentFileId) {
      const parentRel = parentNoteRel(rel)
      if (!parentRel) throw new Error('Note is already at the top level')
      const normalized = rel.replace(/\\/g, '/')
      const destRel = normalized.startsWith(`${NOTES_FOLDER}/`) ? NOTES_FOLDER : ''
      const destAbs = this.assertInside(path.join(this.projectRoot, destRel))
      fs.mkdirSync(destAbs, { recursive: true })
      const fileName = unusedName(destAbs, path.basename(abs))
      const next = this.moveNoteBundle(abs, destAbs, fileName)
      this.rewriteIdentity(next, path.basename(next), current.title)
      const nextRel = relativeFromProject(this.projectRoot, next)
      return this.fileEntry(nextRel, next, Date.now())
    }
    const parentAbs = this.resolve(parentFileId)
    if (!parentAbs.toLowerCase().endsWith('.md')) throw new Error('Parent must be a note')
    const parentRel = relativeFromProject(this.projectRoot, parentAbs)
    const destRel = companionDirRel(parentRel)
    const destAbs = this.assertInside(path.join(this.projectRoot, destRel))
    fs.mkdirSync(destAbs, { recursive: true })
    const next = this.moveNoteBundle(abs, destAbs)
    this.rewriteIdentity(next, path.basename(next))
    const nextRel = relativeFromProject(this.projectRoot, next)
    return this.fileEntry(nextRel, next, Date.now())
  }

  setNoteOrder(fileId: string, order: number): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const file = this.fileEntry(
      relativeFromProject(this.projectRoot, this.resolve(fileId)),
      this.resolve(fileId),
      Date.now()
    )
  if (file.type !== 'note') throw new Error('Not a note')
    const updated: WorkspaceFile = { ...file, order }
    const abs = this.resolve(fileId)
    this.expectOwnWrite(abs)
    fs.writeFileSync(abs, serializeBlocksToMarkdown(updated))
    return this.fileEntry(relativeFromProject(this.projectRoot, abs), abs, Date.now())
  }

  copyAssetFromSystem(sourcePath: string): string {
    if (!this.projectRoot) throw new Error('No project open')
    if (!fs.existsSync(sourcePath)) throw new Error('Source file is missing')
    const assetsRel = `${POLYMATICA_FOLDER}/assets`
    const assetsAbs = this.assertInside(path.join(this.projectRoot, assetsRel))
    fs.mkdirSync(assetsAbs, { recursive: true })
    const fileName = unusedName(assetsAbs, path.basename(sourcePath))
    const dest = path.join(assetsAbs, fileName)
    this.expectOwnWrite(dest)
    fs.copyFileSync(sourcePath, dest)
    return `${assetsRel}/${fileName}`
  }

  readWorkspaceAsset(rel: string): Buffer {
    if (!this.projectRoot) throw new Error('No project open')
    let assetRel = rel.replace(/^\.\//, '')
    // Notes saved before the rename point at `.daedalus/assets/…`.
    if (assetRel.startsWith(`${LEGACY_POLYMATICA_FOLDER}/`)) {
      assetRel = `${POLYMATICA_FOLDER}/${assetRel.slice(LEGACY_POLYMATICA_FOLDER.length + 1)}`
    }
    const abs = this.assertInside(path.join(this.projectRoot, assetRel))
    return fs.readFileSync(abs)
  }

  writeWorkspaceAsset(fileName: string, bytes: Buffer): string {
    if (!this.projectRoot) throw new Error('No project open')
    const assetsRel = `${POLYMATICA_FOLDER}/assets`
    const assetsAbs = this.assertInside(path.join(this.projectRoot, assetsRel))
    fs.mkdirSync(assetsAbs, { recursive: true })
    const base = fileName.replace(/[^\w.\-]+/g, '_') || 'paste.png'
    const destName = unusedName(assetsAbs, base)
    const dest = path.join(assetsAbs, destName)
    this.expectOwnWrite(dest)
    fs.writeFileSync(dest, bytes)
    return `${assetsRel}/${destName}`
  }

  moveFile(fileId: string, destFolder: string): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    const currentRel = relativeFromProject(this.projectRoot, abs)
    if (isLibraryRel(currentRel) && currentRel !== FILES_FOLDER) {
      return this.moveLibraryItem(abs, stat, currentRel, destFolder)
    }
    if (stat.isDirectory()) throw new Error('Folders stay where they are')
    const baseName = path.basename(abs)
    if (baseName === PROJECT_MARKER || baseName.startsWith('.')) {
      throw new Error('That file cannot be added to a project')
    }
    if (
      currentRel === POLYMATICA_FOLDER ||
      currentRel.startsWith(`${POLYMATICA_FOLDER}/`)
    ) {
      throw new Error(`Workspace settings stay in ${POLYMATICA_FOLDER}`)
    }
    const destRel = destFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    if (destRel.split('/').some((part) => part === '..' || part === '.')) {
      throw new Error('Invalid folder')
    }
    const destAbs = this.assertInside(path.join(this.projectRoot, destRel))
    if (!fs.existsSync(destAbs) || !fs.statSync(destAbs).isDirectory()) {
      throw new Error('That folder is missing')
    }
    const currentDir = path.dirname(abs)
    if (path.resolve(currentDir) === path.resolve(destAbs)) {
      const rel = relativeFromProject(this.projectRoot, abs)
      return this.fileEntry(rel, abs, stat.mtimeMs)
    }
    const fileName = unusedName(destAbs, baseName)
    if (abs.toLowerCase().endsWith('.md')) {
      fs.mkdirSync(destAbs, { recursive: true })
      const next = this.moveNoteBundle(abs, destAbs, fileName)
      this.rewriteIdentity(next, path.basename(next))
      const rel = relativeFromProject(this.projectRoot, next)
      return this.fileEntry(rel, next, Date.now())
    }
    const next = this.assertInside(path.join(destAbs, fileName))
    this.expectOwnWrite(abs)
    this.expectOwnWrite(next)
    fs.renameSync(abs, next)
    this.rewriteIdentity(next, fileName)
    const rel = relativeFromProject(this.projectRoot, next)
    return this.fileEntry(rel, next, Date.now())
  }

  private moveLibraryItem(
    abs: string,
    stat: fs.Stats,
    currentRel: string,
    destFolder: string
  ): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const destRel = this.libraryParent(destFolder)
    const destAbs = this.assertInside(path.join(this.projectRoot, destRel))
    if (!fs.existsSync(destAbs) || !fs.statSync(destAbs).isDirectory()) {
      throw new Error('That folder is missing')
    }
    const currentDir = path.dirname(abs)
    if (path.resolve(currentDir) === path.resolve(destAbs)) {
      return this.libraryEntry(currentRel, abs, stat.mtimeMs)
    }
    if (stat.isDirectory()) {
      const sourceAbs = path.resolve(abs)
      if (destAbs === sourceAbs || destAbs.startsWith(`${sourceAbs}${path.sep}`)) {
        throw new Error('A folder cannot be moved into itself')
      }
    }
    const before = stat.isDirectory() ? this.listFilesInternal() : []
    const baseName = path.basename(abs)
    const fileName = stat.isDirectory()
      ? unusedFolderName(destAbs, baseName)
      : unusedName(destAbs, baseName)
    let next = this.assertInside(path.join(destAbs, fileName))
    if (stat.isDirectory()) {
      this.expectOwnWrite(abs)
      this.expectOwnWrite(next)
      fs.renameSync(abs, next)
    } else if (abs.toLowerCase().endsWith('.md')) {
      fs.mkdirSync(destAbs, { recursive: true })
      next = this.moveNoteBundle(abs, destAbs, fileName)
      this.rewriteIdentity(next, path.basename(next))
    } else {
      this.expectOwnWrite(abs)
      this.expectOwnWrite(next)
      fs.renameSync(abs, next)
      this.rewriteIdentity(next, fileName)
    }
    const nextRel = relativeFromProject(this.projectRoot, next)
    const projectBefore = this.inheritedLibraryTag(this.readLibraryTags(), currentRel)
    const pairs = stat.isDirectory()
      ? idsAfterFolderRename(before, currentRel, nextRel)
      : ([[fileIdForRelative(currentRel), fileIdForRelative(nextRel)]] as Array<[string, string]>)
    this.retargetLibraryTags(currentRel, nextRel)
    this.retargetPdfComments(currentRel, nextRel)
    this.preserveLibraryProject(nextRel, projectBefore)
    this.rewritePageLinkIds(pairs)
    return this.libraryEntry(nextRel, next, Date.now())
  }

  /** Parent is a folder inside `files/`. An empty parent is the library root. */
  private libraryParent(parentRel: string): string {
    const parent = this.safeRelative(parentRel)
    if (!parent || parent === FILES_FOLDER) return FILES_FOLDER
    if (!parent.startsWith(`${FILES_FOLDER}/`)) {
      throw new Error('Files belong in the Files library')
    }
    return parent
  }

  createFolder(name: string, parentRel = '', projectFolder?: string | null): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const safe = path.basename(name.trim())
    if (!safe || safe === '.' || safe === '..' || safe.startsWith('.')) {
      throw new Error('Invalid folder name')
    }
    const parent = this.libraryParent(parentRel)
    const parentAbs = this.assertInside(path.join(this.projectRoot, parent))
    fs.mkdirSync(parentAbs, { recursive: true })
    if (!fs.statSync(parentAbs).isDirectory()) throw new Error('That folder is missing')
    const rel = `${parent}/${safe}`
    const abs = this.assertInside(path.join(this.projectRoot, rel))
    if (fs.existsSync(abs)) throw new Error('A folder with that name already exists')
    this.expectOwnWrite(abs)
    fs.mkdirSync(abs)
    const tag = this.projectForNewLibraryItem(parent, projectFolder) ?? null
    this.assignLibraryProject(rel, tag)
    return this.listFiles()
  }

  /** Empty text file in the Files library. */
  createPlainFile(name: string, parentRel = '', projectFolder?: string | null): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const safe = path.basename(name.trim())
    if (!safe || safe === '.' || safe === '..' || safe.startsWith('.')) {
      throw new Error('Invalid file name')
    }
    const parent = this.libraryParent(parentRel)
    const parentAbs = this.assertInside(path.join(this.projectRoot, parent))
    fs.mkdirSync(parentAbs, { recursive: true })
    const fileName = unusedName(parentAbs, safe)
    const abs = this.assertInside(path.join(parentAbs, fileName))
    this.expectOwnWrite(abs)
    fs.writeFileSync(abs, '')
    const rel = `${parent}/${fileName}`
    const tag = this.projectForNewLibraryItem(parent, projectFolder) ?? null
    this.assignLibraryProject(rel, tag)
    return this.libraryEntry(rel, abs, Date.now())
  }

  importInto(sources: string[], parentRel = '', projectFolder?: string | null): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const parent = this.libraryParent(parentRel)
    const destDir = this.assertInside(path.join(this.projectRoot, parent))
    fs.mkdirSync(destDir, { recursive: true })
    if (!fs.statSync(destDir).isDirectory()) {
      throw new Error('That folder is missing')
    }
    const added: string[] = []
    for (const src of sources) {
      if (!fs.existsSync(src)) continue
      const fileName = unusedName(destDir, path.basename(src))
      const dest = this.assertInside(path.join(destDir, fileName))
      this.expectOwnWrite(dest)
      fs.cpSync(src, dest, { recursive: true, force: false })
      added.push(`${parent}/${fileName}`)
    }
    const tag = this.projectForNewLibraryItem(parent, projectFolder) ?? null
    for (const rel of added) this.assignLibraryProject(rel, tag)
    return this.listFiles()
  }

  /**
   * Copy a PDF the main process fetched into the library. The source lives
   * outside the workspace, so the destination is resolved and checked here. The
   * file watcher reports the new file, so an open Files module shows it at once.
   */
  addDownloadedFile(
    sourceAbs: string,
    fileName: string,
    parentRel = '',
    projectFolder?: string | null
  ): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const stat = fs.statSync(sourceAbs)
    if (!stat.isFile()) throw new Error('The download was not a file')
    const safe = path.basename(fileName.trim())
    if (!safe || safe === '.' || safe === '..' || safe.startsWith('.')) {
      throw new Error('Invalid file name')
    }
    const parent = this.libraryParent(parentRel)
    const destDir = this.assertInside(path.join(this.projectRoot, parent))
    fs.mkdirSync(destDir, { recursive: true })
    if (!fs.statSync(destDir).isDirectory()) throw new Error('That folder is missing')
    const savedName = unusedName(destDir, safe)
    const dest = this.assertInside(path.join(destDir, savedName))
    fs.copyFileSync(sourceAbs, dest)
    const rel = `${parent}/${savedName}`
    const tag = this.projectForNewLibraryItem(parent, projectFolder) ?? null
    this.assignLibraryProject(rel, tag)
    return this.libraryEntry(rel, dest, Date.now())
  }

  /** A workspace-relative folder, or '' for the workspace root. Rejects `.` and `..`. */
  private safeRelative(rel: string): string {
    const cleaned = rel.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    if (!cleaned) return ''
    if (cleaned.split('/').some((part) => part === '' || part === '.' || part === '..')) {
      throw new Error('Invalid folder')
    }
    return cleaned
  }

  private assertInside(abs: string): string {
    if (!this.projectRoot) throw new Error('No project open')
    const root = path.resolve(this.projectRoot)
    const resolved = path.resolve(abs)
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new Error('Path escapes the project')
    }
    return resolved
  }

  writePlain(relOrId: string, text: string) {
    const abs = this.resolve(relOrId)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, text)
  }

  resolve(relOrId: string): string {
    if (!this.projectRoot) throw new Error('No project open')
    if (relOrId.includes('/') || relOrId.startsWith('.')) {
      return path.join(this.projectRoot, relOrId)
    }
    const files = this.listFiles()
    const hit = files.find((f) => f.id === relOrId)
    if (!hit) throw new Error(`Unknown file id ${relOrId}`)
    return hit.localPath
  }

  createFile(
    type: 'note' | 'chat',
    name: string,
    folder?: string,
    projectFolder?: string | null
  ): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const targetFolder =
      folder ?? (type === 'note' ? NOTES_FOLDER : CHATS_FOLDER)
    const dir = path.join(this.projectRoot, targetFolder)
    fs.mkdirSync(dir, { recursive: true })
    const fileName = unusedName(dir, name)
    const rel = `${targetFolder}/${fileName}`
    const abs = path.join(dir, fileName)
    const project = this.projectForNewItem(projectFolder)
    if (type === 'note') {
      const stub: WorkspaceFile = {
        id: fileIdForRelative(rel),
        name: fileName,
        folder: targetFolder,
        type: 'note',
        extension: '.md',
        icon: '',
        updatedAt: 'Just now',
        localPath: abs,
        project,
        blocks: [{ id: 'b1', type: 'paragraph', content: '\u200b' }],
      }
      fs.writeFileSync(abs, serializeBlocksToMarkdown(stub))
    } else {
      const stub: WorkspaceFile = {
        id: fileIdForRelative(rel),
        name: fileName,
        folder: targetFolder,
        type: 'chat',
        extension: '.json',
        icon: '',
        updatedAt: 'Just now',
        localPath: abs,
        project,
        messages: [],
        selectedModel: 'anthropic/claude-sonnet-4-6',
      }
      fs.writeFileSync(abs, serializeChatToJson(stub))
    }
    return this.fileEntry(rel, abs, Date.now())
  }

  /** Order that inserts a new note at the top or bottom of its siblings. */
  orderForNewNote(folder: string, name: string, position: NewNotePosition = 'top'): number {
    return orderForNewSibling(noteSiblings(this.listFiles(), folder, name), position)
  }

  /** Write a note the chat composed. The title becomes the filename. */
  createNoteDocument(
    title: string,
    markdown: string,
    project?: string,
    position: NewNotePosition = 'top'
  ): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const blocks = noteBlocksFromMarkdown(markdown)
    if (blocks.length === 0) throw new Error('The note was empty.')
    const dir = path.join(this.projectRoot, NOTES_FOLDER)
    fs.mkdirSync(dir, { recursive: true })
    const typedTitle = noteFileTitle(title)
    const fileName = unusedName(dir, `${typedTitle}.md`)
    const rel = `${NOTES_FOLDER}/${fileName}`
    const abs = path.join(dir, fileName)
    const stub: WorkspaceFile = {
      id: fileIdForRelative(rel),
      name: fileName,
      title: typedTitle,
      folder: NOTES_FOLDER,
      type: 'note',
      extension: '.md',
      icon: '',
      updatedAt: 'Just now',
      localPath: abs,
      project: this.projectForCreatedNote(project),
      order: this.orderForNewNote(NOTES_FOLDER, fileName, position),
      blocks,
    }
    this.expectOwnWrite(abs)
    fs.writeFileSync(abs, serializeBlocksToMarkdown(stub))
    return this.fileEntry(rel, abs, Date.now())
  }

  /** Write suggestion marks into a note the chat is allowed to edit. */
  writeNoteBlocks(fileId: string, blocks: NoteBlock[]) {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const rel = relativeFromProject(this.projectRoot, abs)
    const entry = this.fileEntry(rel, abs, Date.now())
    if (entry.type !== 'note') throw new Error('That file is not a note.')
    const next: WorkspaceFile = { ...entry, blocks, updatedAt: 'Just now' }
    this.expectOwnWrite(abs)
    fs.writeFileSync(abs, serializeBlocksToMarkdown(next))
  }

  deleteFile(fileId: string) {
    const abs = this.resolve(fileId)
    const rel = relativeFromProject(this.projectRoot!, abs)
    if (
      rel === POLYMATICA_FOLDER ||
      rel === PROJECTS_FOLDER ||
      rel === FILES_FOLDER ||
      rel === NOTES_FOLDER ||
      rel === CHATS_FOLDER ||
      rel === REFS_FOLDER
    ) {
      return
    }
    if (POLYMATICA_META_FILES.has(path.basename(abs))) return
    if (isLibraryRel(rel)) this.dropLibraryTagsUnder(rel)
    if (isLibraryRel(rel)) this.dropPdfCommentsUnder(rel)
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) {
      fs.rmSync(abs, { recursive: true, force: true })
      return
    }
    if (abs.toLowerCase().endsWith('.md')) {
      const companion = this.noteCompanionAbs(abs)
      fs.unlinkSync(abs)
      if (fs.existsSync(companion)) fs.rmSync(companion, { recursive: true, force: true })
      return
    }
    fs.unlinkSync(abs)
  }

  renameFile(fileId: string, newName: string, displayTitle?: string) {
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    const currentRel = relativeFromProject(this.projectRoot!, abs)
    if (
      currentRel === PROJECTS_FOLDER ||
      currentRel === POLYMATICA_FOLDER ||
      currentRel === FILES_FOLDER
    ) {
      throw new Error('That folder stays where it is')
    }
    const safe = path.basename(newName.trim())
    if (!safe || safe === '.' || safe === '..') throw new Error('Invalid name')
    const next = this.assertInside(path.join(path.dirname(abs), safe))
    const before = isLibraryRel(currentRel) ? this.listFilesInternal() : []
    if (path.resolve(abs) !== path.resolve(next)) {
      if (fs.existsSync(next) && fs.realpathSync(abs) !== fs.realpathSync(next)) {
        throw new Error('A file with that name already exists')
      }
      this.expectOwnWrite(abs)
      this.expectOwnWrite(next)
      if (!stat.isDirectory() && abs.toLowerCase().endsWith('.md') && safe.toLowerCase().endsWith('.md')) {
        const fromCompanion = this.noteCompanionAbs(abs)
        fs.renameSync(abs, next)
        if (fs.existsSync(fromCompanion)) {
          const toCompanion = this.noteCompanionAbs(next)
          if (fs.existsSync(toCompanion)) fs.rmSync(toCompanion, { recursive: true, force: true })
          fs.renameSync(fromCompanion, toCompanion)
        }
      } else {
        fs.renameSync(abs, next)
      }
      if (!fs.statSync(next).isDirectory()) this.rewriteIdentity(next, safe, displayTitle)
    } else if (displayTitle && abs.toLowerCase().endsWith('.md')) {
      this.rewriteIdentity(abs, safe, displayTitle)
    }
    const rel = relativeFromProject(this.projectRoot!, next)
    if (isLibraryRel(currentRel) && rel !== currentRel) {
      const pairs = fs.statSync(next).isDirectory()
        ? idsAfterFolderRename(before, currentRel, rel)
        : ([[fileIdForRelative(currentRel), fileIdForRelative(rel)]] as Array<[string, string]>)
      this.retargetLibraryTags(currentRel, rel)
      this.retargetPdfComments(currentRel, rel)
      this.rewritePageLinkIds(pairs)
    }
    return this.libraryEntry(rel, next, Date.now())
  }

  duplicateFile(fileId: string, newName: string): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    if (fs.statSync(abs).isDirectory()) throw new Error('Cannot duplicate a folder')
    const safe = path.basename(newName.trim())
    if (!safe || safe === '.' || safe === '..') throw new Error('Invalid name')
    const copyName = unusedName(path.dirname(abs), safe)
    const next = this.assertInside(path.join(path.dirname(abs), copyName))
    this.expectOwnWrite(next)
    fs.copyFileSync(abs, next)
    if (abs.toLowerCase().endsWith('.md')) {
      const fromCompanion = this.noteCompanionAbs(abs)
      const toCompanion = this.noteCompanionAbs(next)
      if (fs.existsSync(fromCompanion)) {
        fs.cpSync(fromCompanion, toCompanion, { recursive: true, force: true })
      }
    }
    this.rewriteIdentity(next, copyName)
    const rel = relativeFromProject(this.projectRoot, next)
    return this.fileEntry(rel, next, Date.now())
  }

  /**
   * Point a note's path at the file. `displayTitle` is the typed title.
   * A duplicate leaves that out, so the title matches the new file name.
   */
  private rewriteIdentity(abs: string, fileName: string, displayTitle?: string) {
    const ext = path.extname(fileName).toLowerCase()
    if (ext === '.md') {
      const md = fs.readFileSync(abs, 'utf8')
      const match = md.match(/^---\n([\s\S]*?)\n---/)
      if (!match) return
      const typed = displayTitle?.replace(/[\\/]/g, '').trim()
      const title = (typed || fileName.replace(/\.md$/i, '')).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      const escapedPath = abs.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      let body = match[1]
      if (/^title:\s*.*$/m.test(body)) {
        body = body.replace(/^title:\s*.*$/m, () => `title: "${title}"`)
      } else {
        body = `title: "${title}"\n${body}`
      }
      if (/^path:\s*.*$/m.test(body)) {
        body = body.replace(/^path:\s*.*$/m, () => `path: "${escapedPath}"`)
      }
      const next = `---\n${body}\n---` + md.slice(match[0].length)
      if (next === md) return
      this.expectOwnWrite(abs)
      fs.writeFileSync(abs, next)
      return
    }
    if (ext !== '.json') return
    let data: { schema?: string; file?: string; localPath?: string }
    try {
      data = JSON.parse(fs.readFileSync(abs, 'utf8'))
    } catch {
      return
    }
    if (!data || !isChatSchema(data.schema)) return
    data.file = fileName
    if ('localPath' in data) data.localPath = abs
    this.expectOwnWrite(abs)
    fs.writeFileSync(abs, JSON.stringify(data, null, 2) + '\n')
  }
}

function unusedName(dir: string, name: string): string {
  if (!fs.existsSync(path.join(dir, name))) return name
  const ext = path.extname(name)
  const stem = ext ? name.slice(0, -ext.length) : name
  let n = 2
  let candidate = `${stem} ${n}${ext}`
  while (fs.existsSync(path.join(dir, candidate))) {
    n += 1
    candidate = `${stem} ${n}${ext}`
  }
  return candidate
}

function unusedFolderName(dir: string, name: string): string {
  if (!fs.existsSync(path.join(dir, name))) return name
  let n = 2
  let candidate = `${name} ${n}`
  while (fs.existsSync(path.join(dir, candidate))) {
    n += 1
    candidate = `${name} ${n}`
  }
  return candidate
}

function debounce(fn: () => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | null = null
  return () => {
    if (t) clearTimeout(t)
    t = setTimeout(fn, ms)
  }
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Today'
  return d.toLocaleDateString()
}
