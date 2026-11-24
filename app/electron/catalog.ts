import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DAEDALUS_FOLDER, type ProjectState, type ProjectSummary } from '../shared/types'

interface CatalogFile {
  activeRoot: string | null
  projects: string[]
  hidden?: string[]
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []
}

function catalogPath() {
  return path.join(app.getPath('userData'), 'daedalus-projects.json')
}

function legacyPath() {
  return path.join(app.getPath('userData'), 'daedalus-project.json')
}

export function mvpProjectRoot() {
  const candidates = [
    path.resolve(app.getAppPath(), '..', 'daedalus_mvp_folder'),
    path.resolve(app.getAppPath(), 'daedalus_mvp_folder'),
    path.resolve(process.cwd(), '..', 'daedalus_mvp_folder'),
    path.resolve(process.cwd(), 'daedalus_mvp_folder'),
  ]
  const found = candidates.find((candidate) =>
    fs.existsSync(path.join(candidate, DAEDALUS_FOLDER, 'workspace.json'))
  )
  return found ?? candidates[0]
}

function readCatalog(): CatalogFile {
  const file = catalogPath()
  if (!fs.existsSync(file)) {
    // The catalog used to live in Application Support/Daedalus.
    const previous = path.join(app.getPath('appData'), 'Daedalus', 'daedalus-projects.json')
    if (fs.existsSync(previous)) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.copyFileSync(previous, file)
    }
  }
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as {
        activeRoot?: unknown
        projects?: unknown
        hidden?: unknown
      }
      const projects = stringList(parsed.projects)
      const hidden = stringList(parsed.hidden)
      const activeRoot = typeof parsed.activeRoot === 'string' ? parsed.activeRoot : null
      return { activeRoot, projects, hidden }
    } catch {
      return { activeRoot: null, projects: [] }
    }
  }

  if (fs.existsSync(legacyPath())) {
    try {
      const parsed = JSON.parse(fs.readFileSync(legacyPath(), 'utf8')) as { root?: unknown }
      if (typeof parsed.root === 'string' && parsed.root.trim()) {
        const migrated: CatalogFile = { activeRoot: null, projects: [parsed.root] }
        writeCatalog(migrated)
        return migrated
      }
    } catch {
      /* start with an empty catalog */
    }
  }

  return { activeRoot: null, projects: [] }
}

function writeCatalog(catalog: CatalogFile) {
  fs.mkdirSync(path.dirname(catalogPath()), { recursive: true })
  fs.writeFileSync(catalogPath(), JSON.stringify(catalog, null, 2) + '\n')
}

function displayPath(root: string) {
  const home = os.homedir()
  if (root === home) return '~'
  const prefix = home.endsWith(path.sep) ? home : home + path.sep
  if (root.startsWith(prefix)) return '~' + path.sep + root.slice(prefix.length)
  return root
}

function describeProject(root: string): ProjectSummary {
  const resolved = path.resolve(root)
  let name = path.basename(resolved)
  let emoji: string | undefined
  let guest: boolean | undefined
  const workspacePath = path.join(resolved, DAEDALUS_FOLDER, 'workspace.json')
  if (fs.existsSync(workspacePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(workspacePath, 'utf8')) as {
        activeId?: unknown
        workspaces?: unknown
      }
      const list = Array.isArray(parsed.workspaces) ? parsed.workspaces : []
      const active =
        list.find(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            (entry as { id?: unknown }).id === parsed.activeId
        ) ?? list[0]
      if (active && typeof active === 'object') {
        const record = active as { name?: unknown; emoji?: unknown; guest?: unknown }
        if (typeof record.name === 'string' && record.name.trim()) name = record.name.trim()
        if (typeof record.emoji === 'string' && record.emoji.trim()) emoji = record.emoji.trim()
        if (record.guest === true) guest = true
      }
    } catch {
      /* the folder name is the label */
    }
  }
  return {
    id: resolved,
    name,
    root: resolved,
    emoji,
    displayPath: displayPath(resolved),
    guest,
  }
}

export function projectSnapshot(): ProjectState {
  const catalog = readCatalog()
  const hidden = new Set(
    (catalog.hidden ?? []).map((entry) => path.resolve(entry))
  )
  const seen = new Set<string>()
  const projects: ProjectSummary[] = []
  const add = (root: string) => {
    if (!root) return
    const resolved = path.resolve(root)
    if (hidden.has(resolved) || seen.has(resolved) || !fs.existsSync(resolved)) return
    seen.add(resolved)
    projects.push(describeProject(resolved))
  }

  const mvp = mvpProjectRoot()
  if (fs.existsSync(path.join(mvp, DAEDALUS_FOLDER))) add(mvp)
  for (const root of catalog.projects) add(root)

  let active: ProjectSummary | null = null
  if (catalog.activeRoot && fs.existsSync(catalog.activeRoot)) {
    active = describeProject(path.resolve(catalog.activeRoot))
    add(catalog.activeRoot)
  } else if (catalog.activeRoot) {
    writeCatalog({ ...catalog, activeRoot: null })
  }

  return {
    active,
    projects,
    defaultDirectory: path.join(os.homedir(), 'Documents'),
  }
}

export function rememberProject(root: string) {
  const resolved = path.resolve(root)
  const current = readCatalog()
  const known = current.projects.some((entry) => path.resolve(entry) === resolved)
  const projects = known
    ? current.projects
    : [...current.projects, resolved].slice(-20)
  const hidden = (current.hidden ?? []).filter((entry) => path.resolve(entry) !== resolved)
  writeCatalog({ ...current, activeRoot: resolved, projects, hidden })
}

export function clearActiveProject() {
  const current = readCatalog()
  writeCatalog({ ...current, activeRoot: null })
}

export function forgetProject(root: string): boolean {
  const resolved = path.resolve(root)
  const current = readCatalog()
  const hidden = new Set((current.hidden ?? []).map((entry) => path.resolve(entry)))
  hidden.add(resolved)
  const projects = current.projects.filter((entry) => path.resolve(entry) !== resolved)
  const activeRoot =
    current.activeRoot && path.resolve(current.activeRoot) === resolved
      ? null
      : current.activeRoot
  writeCatalog({
    ...current,
    projects,
    activeRoot,
    hidden: [...hidden],
  })
  return Boolean(current.activeRoot && path.resolve(current.activeRoot) === resolved)
}
