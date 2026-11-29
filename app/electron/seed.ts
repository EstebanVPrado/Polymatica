import fs from 'node:fs'
import path from 'node:path'
import {
  CHATS_FOLDER,
  DAEDALUS_FOLDER,
  NOTES_FOLDER,
  FILES_FOLDER,
  PROJECTS_FOLDER,
  REFS_FOLDER,
  defaultSidebarConfig,
  serializeWorkspaceMetadata,
  type WorkspaceMetadata,
} from '../shared/types'

const ENV_TEMPLATE = [
  'ANTHROPIC_API_KEY=',
  'OPENAI_API_KEY=',
  'AZURE_OPENAI_API_KEY=',
  'AZURE_OPENAI_ENDPOINT=',
  'AZURE_OPENAI_DEPLOYMENT=',
  'AZURE_OPENAI_API_VERSION=2024-10-21',
  'GOOGLE_API_KEY=',
  'DEEPSEEK_API_KEY=',
  '# Optional. A web search key lets the chat find PDFs beyond Internet Archive.',
  'BRAVE_SEARCH_API_KEY=',
  'TAVILY_API_KEY=',
  '',
].join('\n')

function workspaceId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug || 'project'
}

function relocate(from: string, to: string) {
  if (!fs.existsSync(from)) return
  fs.mkdirSync(path.dirname(to), { recursive: true })
  if (!fs.existsSync(to)) {
    fs.renameSync(from, to)
    return
  }
  for (const name of fs.readdirSync(from)) {
    const src = path.join(from, name)
    const dest = path.join(to, name)
    if (!fs.existsSync(dest)) relocate(src, dest)
  }
  if (fs.readdirSync(from).length === 0) fs.rmdirSync(from)
}

function readLegacyContactEmail(settingsPath: string): string | undefined {
  if (!fs.existsSync(settingsPath)) return undefined
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8')) as { contactEmail?: unknown }
    if (typeof parsed.contactEmail === 'string' && parsed.contactEmail.trim()) {
      return parsed.contactEmail.trim()
    }
  } catch {
    /* the old file is dropped either way */
  }
  return undefined
}

export function ensureProjectScaffold(
  projectRoot: string,
  workspace?: { name: string; emoji?: string }
) {
  const d = path.join(projectRoot, DAEDALUS_FOLDER)
  relocate(path.join(d, 'notes'), path.join(projectRoot, NOTES_FOLDER))
  relocate(path.join(d, 'chats'), path.join(projectRoot, CHATS_FOLDER))
  relocate(path.join(d, 'refs'), path.join(projectRoot, REFS_FOLDER))

  for (const dir of [
    d,
    path.join(projectRoot, NOTES_FOLDER),
    path.join(projectRoot, CHATS_FOLDER),
    path.join(projectRoot, REFS_FOLDER),
    path.join(projectRoot, FILES_FOLDER),
    path.join(projectRoot, PROJECTS_FOLDER),
  ]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  }

  const envPath = path.join(d, '.env')
  const settingsPath = path.join(d, '.settings')
  const workspacePath = path.join(d, 'workspace.json')
  const legacyEmail = readLegacyContactEmail(settingsPath)

  if (!fs.existsSync(envPath)) fs.writeFileSync(envPath, ENV_TEMPLATE)
  if (!fs.existsSync(workspacePath)) {
    const name = workspace?.name?.trim() || path.basename(projectRoot)
    const id = workspaceId(name)
    const metadata: WorkspaceMetadata = {
      schema: 'daedalus.workspace.v1',
      activeId: id,
      workspaces: [
        {
          id,
          name,
          initial: name.charAt(0).toUpperCase() || 'P',
          ...(workspace?.emoji ? { emoji: workspace.emoji } : {}),
        },
      ],
      contactEmail: legacyEmail || 'researcher@example.com',
      homePending: true,
      sidebar: defaultSidebarConfig(),
    }
    fs.writeFileSync(workspacePath, serializeWorkspaceMetadata(metadata))
  } else if (legacyEmail) {
    try {
      const current = JSON.parse(fs.readFileSync(workspacePath, 'utf8')) as WorkspaceMetadata
      if (!current.contactEmail) {
        current.contactEmail = legacyEmail
        fs.writeFileSync(workspacePath, serializeWorkspaceMetadata(current))
      }
    } catch {
      /* leave a hand-edited workspace file alone */
    }
  }
  if (fs.existsSync(settingsPath)) fs.unlinkSync(settingsPath)
}
