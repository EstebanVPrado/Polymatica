import { app, BrowserWindow, clipboard, ipcMain, Menu, dialog, shell, globalShortcut } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { IPC } from '../shared/ipc'
import { ProjectStore, fileIdForRelative } from './project'
import { clearActiveProject, forgetProject, projectSnapshot, rememberProject } from './catalog'
import { ensureProjectScaffold } from './seed'
import {
  configuredProviderIds,
  providersFromEnv,
  readEnvFile,
  readWorkspaceModelSettings,
  writeEnvFile,
} from './env'
import { runAgentCompletion } from './chat'
import { DEFAULT_MODEL_ID, formatCostUsd } from '../shared/models'
import { readPdfFile } from './pdfText'
import { buildReviewNote, persistLiteratureChat, suggestLiteratureSources } from './literature'
import {
  literatureScopePhrase,
  literatureSearchQuery,
  normalizeLiteratureScopes,
} from '../shared/literatureFields'
import type { ChatMessage, ChatQuote, LLMProviderConfig, ReferenceRecord, WorkspaceFile, WorkstationState } from '../shared/types'
import { DAEDALUS_FOLDER, NOTES_FOLDER, parseWorkstationState, withClaimOnReferencesNote, createReferencesNote } from '../shared/types'
import { serializeBlocksToMarkdown } from '../shared/markdown'
import { parseMarkdownToBlocks } from '../shared/markdown'
import type { NewNotePosition } from '../shared/notePosition'

const isDev = !app.isPackaged && Boolean(process.env.ELECTRON_START_URL)
const MODE_SWITCH_ACCELERATOR = 'CommandOrControl+Tab'
let mainWindow: BrowserWindow | null = null
let projectStore: ProjectStore
let modeShortcutWanted = false
/** Latest workstation session for the open workspace. Flushed before a switch, close, or quit. */
let rememberedWorkstation: { root: string; state: WorkstationState } | null = null
let lastFlushedSignature = ''
let workstationFlushTimer: ReturnType<typeof setTimeout> | null = null

function flushWorkstationNow() {
  const remembered = rememberedWorkstation
  if (!remembered) return
  const signature = `${remembered.root}\n${JSON.stringify(remembered.state)}`
  if (signature === lastFlushedSignature) return
  const file = path.join(remembered.root, DAEDALUS_FOLDER, 'workspace.json')
  if (!fs.existsSync(file)) return
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
    parsed.workstation = remembered.state
    if (projectStore.projectRoot && path.resolve(projectStore.projectRoot) === remembered.root) {
      projectStore.expectOwnWrite(file)
    }
    fs.writeFileSync(file, JSON.stringify(parsed, null, 2) + '\n')
    lastFlushedSignature = signature
  } catch {
    /* leave a hand-edited workspace file alone */
  }
}

function scheduleWorkstationFlush() {
  if (workstationFlushTimer) clearTimeout(workstationFlushTimer)
  workstationFlushTimer = setTimeout(() => {
    workstationFlushTimer = null
    flushWorkstationNow()
  }, 400)
}

/** Keep a renderer rewrite of workspace.json from dropping the session the main process is holding. */
function withRememberedWorkstation(fileId: string, text: string): string {
  if (!text.includes('daedalus.workspace.v1')) return text
  const remembered = rememberedWorkstation
  const root = projectStore.projectRoot
  if (!remembered || !root || path.resolve(root) !== remembered.root) return text
  let abs: string
  try {
    abs = projectStore.resolve(fileId)
  } catch {
    return text
  }
  const workspaceFile = path.join(root, DAEDALUS_FOLDER, 'workspace.json')
  if (path.resolve(abs) !== path.resolve(workspaceFile)) return text
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return text
    parsed.workstation = remembered.state
    return JSON.stringify(parsed, null, 2) + '\n'
  } catch {
    return text
  }
}

function rememberWorkstation(state: WorkstationState) {
  const root = projectStore.projectRoot ? path.resolve(projectStore.projectRoot) : null
  if (!root) return
  rememberedWorkstation = { root, state }
  scheduleWorkstationFlush()
}

function dropRememberedWorkstation() {
  if (workstationFlushTimer) clearTimeout(workstationFlushTimer)
  workstationFlushTimer = null
  flushWorkstationNow()
  rememberedWorkstation = null
}

function syncModeShortcut() {
  // Command-Tab is the macOS app switcher, so the page never sees it.
  // Hold the shortcut only while a chat screen wants it and this window is focused.
  const focused = BrowserWindow.getFocusedWindow()
  const shouldHold = modeShortcutWanted && focused != null && !focused.isDestroyed()
  const registered = globalShortcut.isRegistered(MODE_SWITCH_ACCELERATOR)
  if (shouldHold && !registered) {
    globalShortcut.register(MODE_SWITCH_ACCELERATOR, () => {
      const win = BrowserWindow.getFocusedWindow() ?? mainWindow
      if (!win || win.isDestroyed()) return
      win.webContents.send(IPC.modeShortcut)
    })
    return
  }
  if (!shouldHold && registered) globalShortcut.unregister(MODE_SWITCH_ACCELERATOR)
}

function broadcastProject() {
  const state = projectSnapshot()
  mainWindow?.webContents.send(IPC.projectChanged, state)
  if (projectStore.projectRoot) {
    mainWindow?.webContents.send(IPC.filesChanged, projectStore.listFiles())
  }
}

function sendNewFile(type: 'note' | 'chat') {
  const target = BrowserWindow.getFocusedWindow() ?? mainWindow
  if (!target || target.isDestroyed()) return
  target.webContents.send(IPC.commandNewFile, type)
}

function sendNewTab() {
  const target = BrowserWindow.getFocusedWindow() ?? mainWindow
  if (!target || target.isDestroyed()) return
  target.webContents.send(IPC.commandNewTab)
}

function sendCloseTab() {
  const target = BrowserWindow.getFocusedWindow() ?? mainWindow
  if (!target || target.isDestroyed()) return
  target.webContents.send(IPC.commandCloseTab)
}

function createMenu() {
  const isMac = process.platform === 'darwin'
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Tab',
          accelerator: 'CmdOrCtrl+T',
          click: () => sendNewTab(),
        },
        {
          label: 'New Note',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendNewFile('note'),
        },
        {
          label: 'New Chat',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendNewFile('chat'),
        },
        { type: 'separator' },
        {
          label: 'Open Project…',
          accelerator: 'CmdOrCtrl+O',
          click: () => pickProject(),
        },
        {
          label: 'Close Project',
          click: () => closeActiveProject(),
        },
        { type: 'separator' },
        {
          label: 'Close Tab',
          accelerator: 'CmdOrCtrl+W',
          click: () => sendCloseTab(),
        },
        ...(isMac ? [] : [{ role: 'quit' as const }]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { type: 'separator' },
        { role: 'selectAll' },
      ],
    },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
  ]
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[])
  )
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 600,
    title: 'Polymatica',
    backgroundColor: '#ffffff',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 13 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (isDev && process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('close', () => {
    dropRememberedWorkstation()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

async function openAndRemember(root: string) {
  const resolved = path.resolve(root)
  if (!fs.existsSync(resolved)) throw new Error('That folder is missing')
  const current = projectStore.projectRoot ? path.resolve(projectStore.projectRoot) : null
  if (current && current !== resolved) dropRememberedWorkstation()
  ensureProjectScaffold(resolved)
  const opened = await projectStore.openProject(resolved, mainWindow)
  rememberProject(resolved)
  broadcastProject()
  return opened
}

function closeActiveProject() {
  dropRememberedWorkstation()
  projectStore.close()
  clearActiveProject()
  broadcastProject()
}

function dialogParent() {
  const win = BrowserWindow.getFocusedWindow() ?? mainWindow ?? BrowserWindow.getAllWindows()[0]
  win?.show()
  win?.focus()
  return win
}

async function showFolderDialog(options: Electron.OpenDialogOptions) {
  const parent = dialogParent()
  return parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options)
}

async function pickProject() {
  const result = await showFolderDialog({
    title: 'Open an existing folder',
    message: 'Choose a workspace folder',
    buttonLabel: 'Open',
    properties: ['openDirectory'],
    defaultPath: path.join(os.homedir(), 'Documents'),
  })
  if (result.canceled || !result.filePaths[0]) return null
  return openAndRemember(result.filePaths[0])
}

async function chooseDirectory() {
  const result = await showFolderDialog({
    title: 'Choose where to create the workspace',
    message: 'Choose a parent folder',
    buttonLabel: 'Choose',
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: path.join(os.homedir(), 'Documents'),
  })
  if (result.canceled || !result.filePaths[0]) return null
  return result.filePaths[0]
}

function projectFolderName(name: string) {
  const trimmed = name.trim()
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed.includes('..')) {
    throw new Error('Name this workspace')
  }
  if (/[\\/]/.test(trimmed)) throw new Error('Use a name without folders')
  return trimmed.replace(/:/g, '-')
}

function envPath(): string {
  if (!projectStore.projectRoot) throw new Error('No project')
  return path.join(projectStore.projectRoot, '.daedalus', '.env')
}

function workspacePath(): string {
  if (!projectStore.projectRoot) throw new Error('No project')
  return path.join(projectStore.projectRoot, '.daedalus', 'workspace.json')
}

// Menu bar and process name. The Dock label is the Polymatica.app bundle
// launched by electron/run-daedalus.sh, not this call.
app.setName('Polymatica')

// Electron names the userData folder after the app, and it creates that folder
// before this module runs. The app shipped as "Polymatica AI", so move the old
// folder's contents over once, before anything reads them, to keep the
// remembered workspaces, the session, and the renderer’s localStorage.
function migrateUserDataFromFormerName() {
  const current = app.getPath('userData')
  const previous = path.join(app.getPath('appData'), 'Polymatica AI')
  if (current === previous || !fs.existsSync(previous)) return
  for (const entry of fs.readdirSync(previous)) {
    const from = path.join(previous, entry)
    const to = path.join(current, entry)
    if (fs.existsSync(to)) continue
    try {
      fs.renameSync(from, to)
    } catch {
      try {
        fs.cpSync(from, to, { recursive: true })
        fs.rmSync(from, { recursive: true, force: true })
      } catch {
        // Leave this entry in the old folder.
      }
    }
  }
  try {
    if (fs.readdirSync(previous).length === 0) fs.rmdirSync(previous)
  } catch {
    // The old folder still holds something, or is in use. Leave it.
  }
}

migrateUserDataFromFormerName()

function dockIconPath() {
  // Compiled main lives in dist-electron/electron; the PNG stays at app/build.
  return path.join(__dirname, '..', '..', 'build', 'icon.png')
}

function applyDockIcon() {
  // Packaged builds take the icon from electron-builder `mac.icon`.
  // `electron .` is the Electron bundle, so the Dock needs this call.
  if (app.isPackaged || process.platform !== 'darwin' || !app.dock) return
  const iconPath = dockIconPath()
  if (fs.existsSync(iconPath)) app.dock.setIcon(iconPath)
}

app.whenReady().then(async () => {
  applyDockIcon()
  projectStore = new ProjectStore(() => {
    mainWindow?.webContents.send(IPC.filesChanged, projectStore.listFiles())
  })
  createMenu()
  createWindow()
  registerIpc()

  app.on('browser-window-focus', syncModeShortcut)
  app.on('browser-window-blur', syncModeShortcut)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => {
  dropRememberedWorkstation()
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

function registerIpc() {
  ipcMain.handle(IPC.windowToggleMaximize, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })

  ipcMain.handle(IPC.editClipboardRead, () => clipboard.readText())
  ipcMain.handle(IPC.editClipboardWrite, (_event, text: string) => {
    clipboard.writeText(typeof text === 'string' ? text : '')
  })

  ipcMain.on(IPC.modeShortcutSet, (_e, enabled: boolean) => {
    modeShortcutWanted = Boolean(enabled)
    syncModeShortcut()
  })

  ipcMain.handle(IPC.projectGetState, () => projectSnapshot())

  ipcMain.handle(IPC.projectOpen, async (_e, root?: string) => {
    if (!root) throw new Error('Choose a workspace folder')
    return openAndRemember(root)
  })

  ipcMain.handle(IPC.projectCreate, async (_e, name: string, directory: string, emoji?: string) => {
    const folderName = projectFolderName(name || '')
    if (!directory || !fs.existsSync(directory)) throw new Error('Choose a folder for the workspace')
    const root = path.join(directory, folderName)
    fs.mkdirSync(root, { recursive: true })
    const icon = typeof emoji === 'string' ? emoji.trim() : ''
    ensureProjectScaffold(root, {
      name: name.trim(),
      ...(icon ? { emoji: icon } : {}),
    })
    return openAndRemember(root)
  })

  ipcMain.handle(IPC.projectPick, () => pickProject())

  ipcMain.handle(IPC.projectChooseDirectory, () => chooseDirectory())

  ipcMain.handle(IPC.projectClose, () => {
    closeActiveProject()
    return projectSnapshot()
  })

  ipcMain.handle(IPC.projectForget, (_e, root: string) => {
    const wasActive = forgetProject(root)
    if (wasActive) {
      dropRememberedWorkstation()
      projectStore.close()
    }
    broadcastProject()
    return projectSnapshot()
  })

  ipcMain.on(IPC.workstationRemember, (_e, payload: unknown) => {
    const state = parseWorkstationState(payload)
    if (!state) return
    rememberWorkstation(state)
  })

  ipcMain.handle(IPC.filesList, () => projectStore.listFiles())

  ipcMain.handle(IPC.fileReadPlain, (_e, fileId: string) =>
    projectStore.readPlain(fileId)
  )

  ipcMain.handle(IPC.fileWritePlain, (_e, fileId: string, text: string) => {
    projectStore.writePlain(fileId, withRememberedWorkstation(fileId, text))
    return projectStore.listFiles()
  })

  ipcMain.handle(IPC.fileWriteNote, (_e, fileId: string, file: WorkspaceFile) => {
    const abs = projectStore.resolve(fileId)
    projectStore.expectOwnWrite(abs)
    fs.writeFileSync(abs, serializeBlocksToMarkdown(file))
    return projectStore.fileEntry(
      path.relative(projectStore.projectRoot!, abs).split(path.sep).join('/'),
      abs,
      Date.now()
    )
  })

  ipcMain.handle(IPC.fileWriteChat, (_e, fileId: string, payload: Record<string, unknown>) => {
    const abs = projectStore.resolve(fileId)
    fs.writeFileSync(abs, JSON.stringify(payload, null, 2) + '\n')
    return projectStore.listFiles()
  })

  ipcMain.handle(
    IPC.fileCreate,
    (
      _e,
      type: 'note' | 'chat',
      name: string,
      folder?: string,
      projectFolder?: string | null
    ) => projectStore.createFile(type, name, folder, projectFolder)
  )

  ipcMain.handle(IPC.fileCreateFolder, (_e, name: string, parent?: string) =>
    projectStore.createFolder(name, parent)
  )

  ipcMain.handle(IPC.fileCreatePlain, (_e, name: string, parent?: string) =>
    projectStore.createPlainFile(name, typeof parent === 'string' ? parent : '')
  )

  ipcMain.handle(IPC.fileCreateProject, (_e, name: string, emoji?: string, description?: string) =>
    projectStore.createUserProject(name, emoji, description)
  )

  ipcMain.handle(IPC.fileRenameProject, (_e, fileId: string, name: string) =>
    projectStore.renameUserProject(fileId, name)
  )

  ipcMain.handle(IPC.fileDeleteProject, (_e, fileId: string) =>
    projectStore.deleteUserProject(fileId)
  )

  ipcMain.handle(IPC.fileSetProject, (_e, fileId: string, projectFolder: string | null) =>
    projectStore.setFileProject(fileId, projectFolder)
  )

  ipcMain.handle(
    IPC.fileUpdateProjectMarker,
    (
      _e,
      fileId: string,
      patch: { name?: string; emoji?: string; description?: string }
    ) => projectStore.updateProjectMarker(fileId, patch)
  )

  ipcMain.handle(IPC.fileMove, (_e, fileId: string, destFolder: string) =>
    projectStore.moveFile(fileId, destFolder)
  )

  ipcMain.handle(IPC.fileImport, async (_e, kind: 'file' | 'folder', parent?: string) => {
    const properties: Electron.OpenDialogOptions['properties'] =
      kind === 'folder' ? ['openDirectory'] : ['openFile', 'multiSelections']
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { properties })
      : await dialog.showOpenDialog({ properties })
    if (result.canceled || result.filePaths.length === 0) return projectStore.listFiles()
    return projectStore.importInto(result.filePaths, typeof parent === 'string' ? parent : '')
  })

  ipcMain.handle(IPC.filePreview, (_e, fileId: string) => projectStore.preview(fileId))

  ipcMain.handle(IPC.fileReadBytes, (_e, fileId: string) => projectStore.readBytes(fileId))

  ipcMain.handle(IPC.fileReveal, (_e, fileId: string) => {
    shell.showItemInFolder(projectStore.resolve(fileId))
  })

  ipcMain.handle(IPC.fileDelete, (_e, fileId: string) => {
    projectStore.deleteFile(fileId)
    return projectStore.listFiles()
  })

  ipcMain.handle(IPC.fileRename, (_e, fileId: string, newName: string, displayTitle?: string) =>
    projectStore.renameFile(fileId, newName, displayTitle)
  )

  ipcMain.handle(IPC.fileDuplicate, (_e, fileId: string, newName: string) =>
    projectStore.duplicateFile(fileId, newName)
  )

  ipcMain.handle(IPC.fileNestNote, (_e, fileId: string, parentFileId: string | null) => {
    const moved = projectStore.nestNote(fileId, parentFileId)
    return { moved, files: projectStore.listFiles() }
  })

  ipcMain.handle(IPC.fileSetNoteOrder, (_e, fileId: string, order: number) => {
    projectStore.setNoteOrder(fileId, order)
    return projectStore.listFiles()
  })

  ipcMain.handle(IPC.fileCopyAsset, async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { properties: ['openFile'] })
      : await dialog.showOpenDialog({ properties: ['openFile'] })
    if (result.canceled || result.filePaths.length === 0) return null
    return projectStore.copyAssetFromSystem(result.filePaths[0])
  })

  ipcMain.handle(IPC.fileReadAsset, (_e, relPath: string) =>
    projectStore.readWorkspaceAsset(relPath)
  )

  ipcMain.handle(IPC.fileWriteAsset, (_e, fileName: string, bytes: Uint8Array) =>
    projectStore.writeWorkspaceAsset(fileName, Buffer.from(bytes))
  )

  ipcMain.handle(IPC.envReadFull, () => {
    return {
      text: readEnvFile(envPath()),
      providers: providersFromEnv(envPath()),
      ...readWorkspaceModelSettings(envPath()),
    }
  })

  ipcMain.handle(IPC.envWrite, (_e, patch: Record<string, string | null>) => {
    writeEnvFile(envPath(), patch)
    return {
      providers: providersFromEnv(envPath()),
      configured: configuredProviderIds(envPath()),
      ...readWorkspaceModelSettings(envPath()),
    }
  })

  ipcMain.handle(IPC.envProviderStatus, () => configuredProviderIds(envPath()))

  ipcMain.handle(IPC.sessionGet, () => {
    const p = path.join(app.getPath('userData'), 'session.json')
    if (!fs.existsSync(p)) return null
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8')) as { email: string }
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.sessionSet, (_e, email: string | null) => {
    const p = path.join(app.getPath('userData'), 'session.json')
    if (!email) {
      if (fs.existsSync(p)) fs.unlinkSync(p)
      return
    }
    fs.writeFileSync(p, JSON.stringify({ email }))
  })

  ipcMain.handle(
    IPC.chatSend,
    async (
      _e,
      payload: {
        chatId: string
        mode: 'agent' | 'literature' | 'polymath'
        userText: string
        modelId: string
        contextSummary?: string
        contextNoteIds?: string[]
        attachments?: ChatMessage['attachments']
        quotes?: ChatQuote[]
        literatureAction?: 'message' | 'approve'
        approvedSourceIds?: string[]
        rewindBeforeMessageId?: string
        literatureScopes?: {
          fieldId: string
          subfieldId: string
          fieldLabel?: string
          subfieldLabel?: string
        }[]
        newNotePosition?: NewNotePosition
      }
    ) => {
      const newNotePosition: NewNotePosition =
        payload.newNotePosition === 'bottom' ? 'bottom' : 'top'
      const chatAbs = projectStore.resolve(payload.chatId)
      const bundle = JSON.parse(fs.readFileSync(chatAbs, 'utf8')) as Record<string, unknown>
      const messages = (bundle.messages as ChatMessage[]) ?? []
      if (payload.rewindBeforeMessageId && payload.literatureAction !== 'approve') {
        const index = messages.findIndex((message) => message.id === payload.rewindBeforeMessageId)
        if (index >= 0) {
          messages.splice(index)
          bundle.messages = messages
          if (payload.mode === 'literature') {
            const previous = bundle.literature as { scopes?: unknown } | undefined
            bundle.literature = {
              phase: 'idle',
              researchQuestion: '',
              pendingSources: [],
              approvedSources: [],
              scopes: normalizeLiteratureScopes(previous?.scopes),
            }
          }
          projectStore.expectOwnWrite(chatAbs)
          fs.writeFileSync(chatAbs, JSON.stringify(bundle, null, 2) + '\n')
        }
      }
      const workspace = JSON.parse(fs.readFileSync(workspacePath(), 'utf8')) as {
        contactEmail?: string
      }
      const mailto = workspace.contactEmail || 'researcher@example.com'

      if (payload.mode === 'literature') {
        const lit = (bundle.literature as Record<string, unknown>) ?? {}
        const phase = (lit.phase as string) || 'idle'

        const scopes = normalizeLiteratureScopes(
          payload.literatureAction === 'approve'
            ? lit.scopes
            : payload.literatureScopes ?? lit.scopes
        )

        if (payload.literatureAction === 'approve') {
          const pending = (lit.pendingSources as Array<{ id: string; selected: boolean }>) ?? []
          const approved = pending.filter((s) => s.selected)
          lit.phase = 'searching'
          lit.scopes = scopes
          persistLiteratureChat(chatAbs, { literature: lit })
          const question = (lit.researchQuestion as string) || 'Research question'
          const sources = approved as import('../shared/types').LiteratureSource[]
          const chatProject =
            typeof bundle.project === 'string' && bundle.project.trim()
              ? bundle.project.trim()
              : undefined
          const { relPath, title, relationUsage } = await buildReviewNote(
            projectStore.projectRoot!,
            question,
            sources,
            envPath(),
            scopes,
            projectStore.noteProjectFromChat(chatProject),
            (folder, name) => projectStore.orderForNewNote(folder, name, newNotePosition)
          )
          const files = projectStore.listFiles()
          const noteFile = files.find((f) => f.name === title)
          const completion: ChatMessage = {
            id: `a-lit-${Date.now()}`,
            role: 'assistant',
            model: DEFAULT_MODEL_ID,
            timestamp: 'Just now',
            content: `I saved the literature review in ${title}.`,
            literatureKind: 'literature_complete',
            createdFileId: noteFile?.id,
            ...(relationUsage
              ? {
                  usage: relationUsage,
                  tokens: relationUsage.totalTokens,
                  ...(typeof relationUsage.costUsd === 'number'
                    ? { cost: formatCostUsd(relationUsage.costUsd) }
                    : {}),
                }
              : {}),
          }
          messages.push(completion)
          lit.phase = 'complete'
          lit.linkedReviewNoteId = noteFile?.id
          persistLiteratureChat(chatAbs, { messages, literature: lit })
          return { files: projectStore.listFiles(), noteId: noteFile?.id }
        }

        const userMsg: ChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          content: payload.userText,
          timestamp: 'Just now',
          contextRefs: payload.contextNoteIds?.length ? payload.contextNoteIds : undefined,
          attachments: payload.attachments?.length ? payload.attachments : undefined,
          quotes: payload.quotes?.length ? payload.quotes : undefined,
        }
        messages.push(userMsg)

        if (phase === 'idle' || phase === 'complete') {
          const quoteText = (payload.quotes ?? [])
            .filter((quote) => !quote.fileContext)
            .map((quote) => quote.text.trim())
            .filter(Boolean)
            .join('\n\n')
          const fileHint = (payload.quotes ?? [])
            .filter((quote) => quote.fileContext)
            .map((quote) => quote.text.trim().slice(0, 500))
            .filter(Boolean)
            .join('\n\n')
          const asked = payload.userText.trim()
          const pending = await suggestLiteratureSources(
            literatureSearchQuery([asked, quoteText, fileHint].filter(Boolean).join('\n\n'), scopes),
            mailto
          )
          const fields = literatureScopePhrase(scopes)
          const suggest: ChatMessage = {
            id: `a-suggest-${Date.now()}`,
            role: 'assistant',
            timestamp: 'Just now',
            content: fields
              ? `I picked candidate papers in ${fields}. Adjust the checklist, then **Approve & run search**.`
              : 'I picked candidate papers for your question. Adjust the checklist, then **Approve & run search**.',
            literatureKind: 'source_suggestions',
          }
          messages.push(suggest)
          persistLiteratureChat(chatAbs, {
            messages,
            chatMode: 'literature',
            literature: {
              phase: 'awaiting_approval',
              researchQuestion: asked || quoteText || fileHint,
              pendingSources: pending,
              approvedSources: [],
              scopes,
            },
          })
          return { files: projectStore.listFiles() }
        }

        persistLiteratureChat(chatAbs, { messages })
        return { files: projectStore.listFiles() }
      }

      const pdfs = projectStore
        .listFiles()
        .filter((file) => file.type === 'file' && file.name.toLowerCase().endsWith('.pdf'))
        .map((file) => ({ id: file.id, name: file.name }))
      const completion = await runAgentCompletion({
        envPath: envPath(),
        chatAbs,
        chatId: payload.chatId,
        modelId: payload.modelId,
        userText: payload.userText,
        contextSummary: payload.contextSummary ?? '',
        mode: payload.mode === 'polymath' ? 'polymath' : 'agent',
        contextNoteIds: payload.contextNoteIds,
        attachments: payload.attachments,
        quotes: payload.quotes,
        pdfs,
        readPdfText: async (fileId) => readPdfFile(projectStore.resolve(fileId)),
        readPdfBytes: async (fileId) => fs.readFileSync(projectStore.resolve(fileId)),
        createNote: ({ title, markdown, project }) => {
          const note = projectStore.createNoteDocument(title, markdown, project, newNotePosition)
          return { id: note.id, name: note.name.replace(/\.md$/i, '') }
        },
        push: ({ chatId, chunk, done, error }) => {
          mainWindow?.webContents.send(IPC.chatStream, { chatId, chunk, done, error })
        },
      })
      return { files: projectStore.listFiles(), noteId: completion.noteId }
    }
  )

  ipcMain.handle(
    IPC.chatLiteratureToggle,
    (_e, chatId: string, sourceId: string) => {
      const chatAbs = projectStore.resolve(chatId)
      const bundle = JSON.parse(fs.readFileSync(chatAbs, 'utf8')) as Record<string, unknown>
      const lit = bundle.literature as Record<string, unknown>
      if (!lit?.pendingSources) return
      lit.pendingSources = (lit.pendingSources as Array<{ id: string; selected: boolean }>).map(
        (s) => (s.id === sourceId ? { ...s, selected: !s.selected } : s)
      )
      persistLiteratureChat(chatAbs, { literature: lit })
      return projectStore.listFiles()
    }
  )

  ipcMain.handle(IPC.refsSaveClaim, (_e, row: ReferenceRecord, reviewNoteId?: string) => {
    const refPath = path.join(projectStore.projectRoot!, NOTES_FOLDER, 'references.md')
    let file: WorkspaceFile
    if (!fs.existsSync(refPath)) {
      file = createReferencesNote([{ ...row, lit_review_note_id: reviewNoteId }])
      fs.mkdirSync(path.dirname(refPath), { recursive: true })
      fs.writeFileSync(refPath, serializeBlocksToMarkdown(file))
      return projectStore.listFiles()
    }
    const md = fs.readFileSync(refPath, 'utf8')
    const blocks = parseMarkdownToBlocks(md)
    const id = fileIdForRelative(path.join(NOTES_FOLDER, 'references.md'))
    file = {
      id,
      name: 'references.md',
      folder: NOTES_FOLDER,
      type: 'note',
      extension: '.md',
      icon: '📎',
      updatedAt: 'Just now',
      localPath: refPath,
      blocks,
    }
    file = withClaimOnReferencesNote(file, { ...row, lit_review_note_id: reviewNoteId })
    fs.writeFileSync(refPath, serializeBlocksToMarkdown(file))
    return projectStore.listFiles()
  })
}