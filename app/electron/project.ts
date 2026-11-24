import fs from 'node:fs'
import path from 'node:path'
import chokidar from 'chokidar'
import type { BrowserWindow } from 'electron'
import {
  CHATS_FOLDER,
  DAEDALUS_FOLDER,
  NOTES_FOLDER,
  REFS_FOLDER,
  PROJECT_MARKER,
  PROJECT_MARKER_SCHEMA,
  PROJECTS_FOLDER,
  fileIdForRelative,
  projectSlug,
  sanitizeProjectName,
  type WorkspaceFile,
} from '../shared/types'
import { parseMarkdownToBlocks } from '../shared/markdown'
import { ensureProjectScaffold } from './seed'

export { fileIdForRelative }

const DAEDALUS_META_FILES = new Set(['.env', 'workspace.json'])

function inferFileType(relPath: string): WorkspaceFile['type'] {
  const base = path.posix.basename(relPath.replace(/\\/g, '/'))
  if (base === PROJECT_MARKER) return 'file'
  if (relPath === `${DAEDALUS_FOLDER}/.env`) return 'env'
  if (relPath === `${DAEDALUS_FOLDER}/workspace.json`) return 'workspace'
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

  async openProject(root: string, window: BrowserWindow | null): Promise<{ root: string; files: WorkspaceFile[] }> {
    this.projectRoot = path.resolve(root)
    ensureProjectScaffold(this.projectRoot)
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
      localPath,
    }
    if (type === 'env' || type === 'workspace' || name === PROJECT_MARKER) {
      base.textContent = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : ''
    }
    if (type === 'note' && fs.existsSync(abs)) {
      const md = fs.readFileSync(abs, 'utf8')
      const fm = readFrontMatter(md)
      if (fm.icon) base.icon = fm.icon
      base.blocks = parseMarkdownToBlocks(md)
    }
    if (type === 'chat' && fs.existsSync(abs)) {
      try {
        const data = JSON.parse(fs.readFileSync(abs, 'utf8'))
        base.messages = data.messages ?? []
        base.selectedModel = data.selectedModel
        base.chatMode = data.chatMode
        base.literature = data.literature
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
  createUserProject(rawName: string): { folder: WorkspaceFile; name: string; files: WorkspaceFile[] } {
    if (!this.projectRoot) throw new Error('No project open')
    const base = sanitizeProjectName(rawName)
    if (!base) throw new Error('Enter a project name')
    const placed = this.uniqueProjectDir(base)
    this.expectOwnWrite(placed.abs)
    fs.mkdirSync(placed.abs, { recursive: true })
    this.writeProjectMarker(placed.abs, placed.name)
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
    this.writeProjectMarker(abs, placed.name)
    let nextAbs = abs
    if (path.resolve(placed.abs) !== path.resolve(abs)) {
      this.expectOwnWrite(abs)
      this.expectOwnWrite(placed.abs)
      fs.renameSync(abs, placed.abs)
      nextAbs = placed.abs
    }
    const nextRel = relativeFromProject(this.projectRoot, nextAbs)
    return this.folderEntry(nextRel, nextAbs, Date.now())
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

  private writeProjectMarker(dir: string, name: string) {
    const marker = path.join(dir, PROJECT_MARKER)
    this.expectOwnWrite(marker)
    fs.writeFileSync(
      marker,
      JSON.stringify({ schema: PROJECT_MARKER_SCHEMA, name }, null, 2) + '\n'
    )
  }

  /** Move a project that was created at the workspace root into `projects/<slug>`. */
  private settleRootProjects() {
    if (!this.projectRoot) return
    const reserved = new Set([
      DAEDALUS_FOLDER,
      NOTES_FOLDER,
      CHATS_FOLDER,
      REFS_FOLDER,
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
      this.writeProjectMarker(placed.abs, placed.name)
    }
  }

  /**
   * Move a note, chat, or file into a folder inside the workspace.
   * An empty destFolder places it at the workspace root.
   */
  moveFile(fileId: string, destFolder: string): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const abs = this.resolve(fileId)
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) throw new Error('Folders stay where they are')
    const baseName = path.basename(abs)
    if (baseName === PROJECT_MARKER || baseName.startsWith('.')) {
      throw new Error('That file cannot be added to a project')
    }
    const currentRel = relativeFromProject(this.projectRoot, abs)
    if (
      currentRel === DAEDALUS_FOLDER ||
      currentRel.startsWith(`${DAEDALUS_FOLDER}/`)
    ) {
      throw new Error('Workspace settings stay in .daedalus')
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
    const next = this.assertInside(path.join(destAbs, fileName))
    this.expectOwnWrite(abs)
    this.expectOwnWrite(next)
    fs.renameSync(abs, next)
    this.rewriteIdentity(next, fileName)
    const rel = relativeFromProject(this.projectRoot, next)
    return this.fileEntry(rel, next, Date.now())
  }

  createFolder(name: string, parentRel = ''): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const safe = path.basename(name.trim())
    if (!safe || safe === '.' || safe === '..' || safe.startsWith('.')) {
      throw new Error('Invalid folder name')
    }
    const parent = this.safeRelative(parentRel)
    if (parent) {
      const parentAbs = this.assertInside(path.join(this.projectRoot, parent))
      if (!fs.existsSync(parentAbs) || !fs.statSync(parentAbs).isDirectory()) {
        throw new Error('That folder is missing')
      }
    }
    const rel = parent ? `${parent}/${safe}` : safe
    const abs = this.assertInside(path.join(this.projectRoot, rel))
    if (fs.existsSync(abs)) throw new Error('A folder with that name already exists')
    this.expectOwnWrite(abs)
    fs.mkdirSync(abs)
    return this.listFiles()
  }

  importInto(sources: string[], parentRel = ''): WorkspaceFile[] {
    if (!this.projectRoot) throw new Error('No project open')
    const parent = this.safeRelative(parentRel)
    const destDir = this.assertInside(path.join(this.projectRoot, parent))
    if (!fs.existsSync(destDir) || !fs.statSync(destDir).isDirectory()) {
      throw new Error('That folder is missing')
    }
    for (const src of sources) {
      if (!fs.existsSync(src)) continue
      const fileName = unusedName(destDir, path.basename(src))
      const dest = this.assertInside(path.join(destDir, fileName))
      this.expectOwnWrite(dest)
      fs.cpSync(src, dest, { recursive: true, force: false })
    }
    return this.listFiles()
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

  readPlain(relOrId: string): string {
    const abs = this.resolve(relOrId)
    return fs.readFileSync(abs, 'utf8')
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
    folder?: string
  ): WorkspaceFile {
    if (!this.projectRoot) throw new Error('No project open')
    const targetFolder =
      folder ?? (type === 'note' ? NOTES_FOLDER : CHATS_FOLDER)
    const dir = path.join(this.projectRoot, targetFolder)
    fs.mkdirSync(dir, { recursive: true })
    const fileName = unusedName(dir, name)
    const rel = `${targetFolder}/${fileName}`
    const abs = path.join(dir, fileName)
    if (type === 'note') {
      const title = fileName.replace(/\.md$/, '')
      const md = `---\ntitle: "${title}"\nicon: ""\nupdated: "Just now"\npath: "${abs}"\n---\n\n\u200b\n`
      fs.writeFileSync(abs, md)
    } else {
      const json = {
        schema: 'daedalus.chat.v1',
        file: fileName,
        localPath: abs,
        updatedAt: 'Just now',
        selectedModel: 'anthropic/claude-sonnet-4-6',
        chatMode: 'agent',
        literature: undefined,
        messages: [],
      }
      fs.writeFileSync(abs, JSON.stringify(json, null, 2) + '\n')
    }
    return this.fileEntry(rel, abs, Date.now())
  }

  deleteFile(fileId: string) {
    const abs = this.resolve(fileId)
    const rel = relativeFromProject(this.projectRoot!, abs)
    if (rel === DAEDALUS_FOLDER || rel === PROJECTS_FOLDER) return
    if (DAEDALUS_META_FILES.has(path.basename(abs))) return
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) {
      fs.rmSync(abs, { recursive: true, force: true })
      return
    }
    fs.unlinkSync(abs)
  }

  renameFile(fileId: string, newName: string) {
    const abs = this.resolve(fileId)
    const currentRel = relativeFromProject(this.projectRoot!, abs)
    if (currentRel === PROJECTS_FOLDER || currentRel === DAEDALUS_FOLDER) {
      throw new Error('That folder stays where it is')
    }
    const safe = path.basename(newName.trim())
    if (!safe || safe === '.' || safe === '..') throw new Error('Invalid name')
    const next = this.assertInside(path.join(path.dirname(abs), safe))
    if (path.resolve(abs) !== path.resolve(next)) {
      if (fs.existsSync(next) && fs.realpathSync(abs) !== fs.realpathSync(next)) {
        throw new Error('A file with that name already exists')
      }
      this.expectOwnWrite(abs)
      this.expectOwnWrite(next)
      fs.renameSync(abs, next)
      if (!fs.statSync(next).isDirectory()) this.rewriteIdentity(next, safe)
    }
    const rel = relativeFromProject(this.projectRoot!, next)
    return fs.statSync(next).isDirectory()
      ? this.folderEntry(rel, next, Date.now())
      : this.fileEntry(rel, next, Date.now())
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
    this.rewriteIdentity(next, copyName)
    const rel = relativeFromProject(this.projectRoot, next)
    return this.fileEntry(rel, next, Date.now())
  }

  /** Keep a note's title, or a chat's file field, aligned with its filename. */
  private rewriteIdentity(abs: string, fileName: string) {
    const ext = path.extname(fileName).toLowerCase()
    if (ext === '.md') {
      const md = fs.readFileSync(abs, 'utf8')
      const match = md.match(/^---\n([\s\S]*?)\n---/)
      if (!match) return
      const title = fileName.replace(/\.md$/i, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      const escapedPath = abs.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      let body = match[1]
      if (/^title:\s*.*$/m.test(body)) {
        body = body.replace(/^title:\s*.*$/m, () => `title: "${title}"`)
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
    if (!data || data.schema !== 'daedalus.chat.v1') return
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

function readFrontMatter(md: string): { icon?: string } {
  const match = md.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const icon = match[1].match(/^icon:\s*"(.*)"/m)?.[1]
  return { icon }
}