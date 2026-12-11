import { app, BrowserWindow, clipboard, ipcMain, Menu, dialog, shell, globalShortcut } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import { IPC } from '../shared/ipc'
import { ProjectStore } from './project'
import { clearActiveProject, forgetProject, projectSnapshot, rememberProject } from './catalog'
import { flushWindowState, initialWindowState, scheduleWindowStateSave } from './windowState'
import {
  configuredProviderIds,
  providersFromEnv,
  readEnvFile,
  readWorkspaceModelSettings,
  writeEnvFile,
} from './env'
import { runAgentCompletion } from './chat'
import { readPdfFile } from './pdfText'
import { downloadPdfForViewing, downloadPdfToTemp } from './documentDownload'
import type { ChatMessage, ChatMode, ChatQuote, DocumentDownloadRequest, DocumentOpenRequest, DocumentSaveRequest, DocumentSources, NoteBlock, PdfComment, WorkspaceFile, WorkstationState } from '../shared/types'
import {
  POLYMATICA_FOLDER,
  FILES_FOLDER,
  LEGACY_WORKSPACE_SCHEMA,
  WORKSPACE_SCHEMA,
  chatModeFrom,
  documentSourcesFrom,
  isDraftFileId,
  parseWorkstationState,
  TEMP_FILE_PREFIX,
} from '../shared/types'
import { serializeBlocksToMarkdown } from '../shared/markdown'
import type { NewNotePosition } from '../shared/notePosition'

const isDev = !app.isPackaged && Boolean(process.env.ELECTRON_START_URL)
const MODE_SWITCH_ACCELERATOR = 'CommandOrControl+Tab'
let mainWindow: BrowserWindow | null = null
let projectStore: ProjectStore
/**
 * PDFs the reader opened from a chat card. Each one lives in the OS temp
 * folder, keyed by its transient file id and by the link it came from so a
 * second click reuses the download.
 */
const openDocuments = new Map<string, WorkspaceFile>()
const openDocumentsByUrl = new Map<string, WorkspaceFile>()

/** The workspace path for a file id, or the temp path of an opened document. */
function readablePath(fileId: string): string {
  return openDocuments.get(fileId)?.localPath ?? projectStore.resolve(fileId)
}

function clearOpenDocuments() {
  for (const file of openDocuments.values()) {
    fs.rmSync(file.localPath, { force: true })
  }
  openDocuments.clear()
  openDocumentsByUrl.clear()
}
let modeShortcutWanted = false
let aiSidebarShortcutWanted = false
/** Latest workstation session for the open workspace. Flushed before a switch, close, or quit. */
let rememberedWorkstation: { root: string; state: WorkstationState } | null = null
let lastFlushedSignature = ''
let workstationFlushTimer: ReturnType<typeof setTimeout> | null = null

function flushWorkstationNow() {
  const remembered = rememberedWorkstation
  if (!remembered) return
  const signature = `${remembered.root}\n${JSON.stringify(remembered.state)}`
  if (signature === lastFlushedSignature) return
  const file = path.join(remembered.root, POLYMATICA_FOLDER, 'workspace.json')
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
  if (!text.includes(WORKSPACE_SCHEMA) && !text.includes(LEGACY_WORKSPACE_SCHEMA)) return text
  const remembered = rememberedWorkstation
  const root = projectStore.projectRoot
  if (!remembered || !root || path.resolve(root) !== remembered.root) return text
  let abs: string
  try {
    abs = projectStore.resolve(fileId)
  } catch {
    return text
  }
  const workspaceFile = path.join(root, POLYMATICA_FOLDER, 'workspace.json')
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

/** When the AI sidebar owns ⌘T / ⌘W / ⌘R, strip those accelerators so macOS does not steal them. */
function rebuildApplicationMenu(canvasTabShortcuts: boolean) {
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
          ...(canvasTabShortcuts ? { accelerator: 'CmdOrCtrl+T' as const } : {}),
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
          ...(canvasTabShortcuts ? { accelerator: 'CmdOrCtrl+W' as const } : {}),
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
    {
      label: 'View',
      submenu: canvasTabShortcuts
        ? [{ role: 'reload' as const }, { role: 'toggleDevTools' as const }]
        : [
            {
              label: 'Reload',
              click: (_item: Electron.MenuItem, window: BrowserWindow | undefined) => {
                window?.webContents.reload()
              },
            },
            { role: 'toggleDevTools' as const },
          ],
    },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
  ]
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[])
  )
}

function syncAiSidebarMenu() {
  rebuildApplicationMenu(!aiSidebarShortcutWanted)
}

function createMenu() {
  rebuildApplicationMenu(true)
}

function createWindow() {
  const restored = initialWindowState()
  mainWindow = new BrowserWindow({
    ...restored.bounds,
    minWidth: 920,
    minHeight: 600,
    title: 'Polymatica',
    backgroundColor: '#e4e9f4',
    titleBarStyle: 'hiddenInset',
    // §2.4: the floating glass top bar starts 8px down and is 40px tall, so the
    // traffic lights sit at its centre rather than at the window's old top edge.
    // The 8px gutter plus x: 21 leaves the same 13px on the panel's left as
    // y: 21 leaves above the lights, so the first row reads symmetrical.
    trafficLightPosition: { x: 21, y: 21 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const spellChecker = mainWindow.webContents.session
  spellChecker.setSpellCheckerEnabled(true)
  const locale = app.getLocale()
  try {
    spellChecker.setSpellCheckerLanguages(locale ? [locale] : ['en-US'])
  } catch {
    try {
      spellChecker.setSpellCheckerLanguages(['en-US'])
    } catch {
      // No dictionary for the system language: keep the platform default.
    }
  }

  if (isDev && process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (!aiSidebarShortcutWanted || input.type !== 'keyDown') return
    if (!input.meta && !input.control) return
    if (input.alt) return
    if (input.shift && input.key?.toLowerCase() === 't') return
    const key = input.key?.toLowerCase()
    if (key === 't' || key === 'w' || key === 'r') {
      event.preventDefault()
      const win = BrowserWindow.getFocusedWindow() ?? mainWindow
      if (win && !win.isDestroyed()) win.webContents.send(IPC.aiSidebarShortcut, key)
    }
  })

  // The renderer opens its own note text menu, so the native suggestions come
  // through IPC instead. `preventDefault()` on the page's contextmenu event
  // suppresses this event, so the note editor no longer prevents it.
  mainWindow.webContents.on('context-menu', (_event, params) => {
    const word = params.misspelledWord
    if (!word || !params.isEditable) return
    mainWindow?.webContents.send(IPC.spellcheckSuggestions, {
      word,
      suggestions: params.dictionarySuggestions.slice(0, 5),
    })
  })

  const win = mainWindow
  win.on('move', () => scheduleWindowStateSave(win))
  win.on('resize', () => scheduleWindowStateSave(win))
  win.on('maximize', () => scheduleWindowStateSave(win))
  win.on('unmaximize', () => scheduleWindowStateSave(win))
  win.on('restore', () => scheduleWindowStateSave(win))
  if (restored.maximized) win.maximize()

  mainWindow.on('close', () => {
    flushWindowState(mainWindow)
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
  return path.join(projectStore.projectRoot, POLYMATICA_FOLDER, '.env')
}

// Menu bar and process name. The Dock label is the Polymatica.app bundle
// launched by electron/run-polymatica.sh, not this call.
app.setName('Polymatica')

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
  flushWindowState(mainWindow)
  dropRememberedWorkstation()
  clearOpenDocuments()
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

  ipcMain.handle(IPC.editCut, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    win.webContents.cut()
  })

  ipcMain.handle(IPC.editCopy, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    win.webContents.copy()
  })

  ipcMain.handle(IPC.editPaste, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    win.webContents.paste()
  })

  ipcMain.handle(IPC.spellcheckReplace, (event, text: string) => {
    if (typeof text !== 'string' || !text) return
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    win.webContents.replaceMisspelling(text)
  })

  ipcMain.handle(IPC.spellcheckAddWord, (event, word: string) => {
    if (typeof word !== 'string' || !word.trim()) return false
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return false
    return win.webContents.session.addWordToSpellCheckerDictionary(word)
  })

  ipcMain.handle(IPC.spellcheckDisable, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    win.webContents.session.setSpellCheckerEnabled(false)
  })

  ipcMain.on(IPC.modeShortcutSet, (_e, enabled: boolean) => {
    modeShortcutWanted = Boolean(enabled)
    syncModeShortcut()
  })

  ipcMain.on(IPC.aiSidebarShortcutSet, (_e, enabled: boolean) => {
    aiSidebarShortcutWanted = Boolean(enabled)
    syncAiSidebarMenu()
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

  ipcMain.handle(IPC.fileWritePdfComments, (_e, fileId: string, comments: PdfComment[]) => {
    if (!Array.isArray(comments)) throw new Error('Invalid comments')
    return projectStore.setPdfComments(fileId, comments)
  })

  /**
   * Saves the composer's mode and its Document Search sources on the chat file
   * without rewriting the thread, so a mode change cannot drop a message (§3.4).
   */
  ipcMain.handle(
    IPC.chatWriteMode,
    (_e, fileId: string, payload: { chatMode?: unknown; documentSources?: unknown }) => {
      const abs = projectStore.resolve(fileId)
      const bundle = JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>
      bundle.chatMode = chatModeFrom(payload?.chatMode)
      bundle.documentSources = documentSourcesFrom(payload?.documentSources)
      projectStore.expectOwnWrite(abs)
      fs.writeFileSync(abs, JSON.stringify(bundle, null, 2) + '\n')
      return projectStore.listFiles()
    }
  )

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

  /**
   * Save one PDF the chat found into a folder in the Files library.
   *
   * The renderer sends a link and a library-relative folder path, never a
   * filesystem path. The bytes stream to a temp file first, so a failed or
   * partial fetch leaves the library untouched, and the watcher then shows the
   * finished copy in Files.
   */
  ipcMain.handle(
    IPC.fileDownload,
    async (
      _e,
      request: DocumentDownloadRequest,
      parentRel?: string,
      projectFolder?: string | null
    ) => {
      if (!projectStore.projectRoot) return { ok: false, error: 'Open a workspace first.' }
      const url = typeof request?.url === 'string' ? request.url.trim() : ''
      if (!url) return { ok: false, error: 'That document has no link.' }
      const fallbackName =
        typeof request?.name === 'string' ? request.name.trim().slice(0, 300) : undefined
      const folder = typeof parentRel === 'string' && parentRel.trim() ? parentRel : FILES_FOLDER
      const project =
        typeof projectFolder === 'string' && projectFolder.trim() ? projectFolder.trim() : null

      let prepared: { tempPath: string; fileName: string } | null = null
      try {
        prepared = await downloadPdfToTemp({ url, fallbackName })
        const file = projectStore.addDownloadedFile(
          prepared.tempPath,
          prepared.fileName,
          folder,
          project
        )
        return { ok: true, file }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'The download failed.',
        }
      } finally {
        if (prepared) await fs.promises.rm(prepared.tempPath, { force: true }).catch(() => {})
      }
    }
  )

  /**
   * Open one PDF from the chat's document card in the reader.
   *
   * The link is fetched with the same checks as a library download, but the
   * file stays in the OS temp folder and is never written to the workspace. The
   * renderer gets a transient file entry; `file:readBytes` resolves its id from
   * the map below. A second click on the same link reuses the finished copy.
   */
  ipcMain.handle(IPC.fileOpenDocument, async (_e, request: DocumentOpenRequest) => {
    const url = typeof request?.url === 'string' ? request.url.trim() : ''
    if (!url) return { ok: false, error: 'That document has no link.' }
    const cached = openDocumentsByUrl.get(url)
    if (cached) {
      if (fs.existsSync(cached.localPath)) return { ok: true, file: cached }
      openDocuments.delete(cached.id)
      openDocumentsByUrl.delete(url)
    }
    const fallbackName =
      typeof request?.name === 'string' ? request.name.trim().slice(0, 300) : undefined
    try {
      const prepared = await downloadPdfForViewing({ url, fallbackName })
      const file: WorkspaceFile = {
        id: `${TEMP_FILE_PREFIX}${randomUUID()}`,
        name: prepared.fileName,
        folder: '',
        type: 'file',
        extension: '.pdf',
        icon: '',
        updatedAt: 'Just now',
        updatedAtMs: Date.now(),
        localPath: prepared.tempPath,
      }
      openDocuments.set(file.id, file)
      openDocumentsByUrl.set(url, file)
      return { ok: true, file }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'The download failed.',
      }
    }
  })

  ipcMain.handle(IPC.fileSaveOpenDocument, (_e, request: DocumentSaveRequest) => {
    if (!projectStore.projectRoot) return { ok: false, error: 'Open a workspace first.' }
    const fileId = typeof request?.fileId === 'string' ? request.fileId.trim() : ''
    const opened = openDocuments.get(fileId)
    if (!opened) return { ok: false, error: 'That PDF is no longer open.' }
    if (!fs.existsSync(opened.localPath)) {
      return { ok: false, error: 'That PDF is no longer available.' }
    }
    const folder =
      typeof request?.folder === 'string' && request.folder.trim()
        ? request.folder.trim()
        : FILES_FOLDER
    const project =
      typeof request?.project === 'string' && request.project.trim()
        ? request.project.trim()
        : null
    try {
      const file = projectStore.addDownloadedFile(opened.localPath, opened.name, folder, project)
      return { ok: true, file }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'The PDF could not be saved.',
      }
    }
  })

  ipcMain.handle(IPC.filePreview, (_e, fileId: string) => projectStore.preview(fileId))

  ipcMain.handle(IPC.fileReadBytes, (_e, fileId: string) => {
    const opened = openDocuments.get(fileId)
    if (!opened) return projectStore.readBytes(fileId)
    const stat = fs.statSync(opened.localPath)
    if (stat.size > 64 * 1024 * 1024) throw new Error('This PDF is larger than 64 MB.')
    return fs.readFileSync(opened.localPath)
  })

  ipcMain.handle(IPC.fileReveal, (_e, fileId: string) => {
    const abs = projectStore.resolve(fileId)
    if (!fs.existsSync(abs)) throw new Error('That item is no longer in the workspace')
    shell.showItemInFolder(abs)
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

  ipcMain.handle(
    IPC.chatSend,
    async (
      _e,
      payload: {
        chatId: string
        userText: string
        modelId: string
        contextSummary?: string
        contextNoteIds?: string[]
        attachments?: ChatMessage['attachments']
        quotes?: ChatQuote[]
        rewindBeforeMessageId?: string
        newNotePosition?: NewNotePosition
        chatMode?: ChatMode
        documentSources?: DocumentSources
        suggestableNotes?: unknown
      }
    ) => {
      const newNotePosition: NewNotePosition =
        payload.newNotePosition === 'bottom' ? 'bottom' : 'top'
      const chatAbs = projectStore.resolve(payload.chatId)
      const bundle = JSON.parse(fs.readFileSync(chatAbs, 'utf8')) as Record<string, unknown>
      const messages = (bundle.messages as ChatMessage[]) ?? []
      if (payload.rewindBeforeMessageId) {
        const index = messages.findIndex((message) => message.id === payload.rewindBeforeMessageId)
        if (index >= 0) {
          messages.splice(index)
          bundle.messages = messages
          projectStore.expectOwnWrite(chatAbs)
          fs.writeFileSync(chatAbs, JSON.stringify(bundle, null, 2) + '\n')
        }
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
        contextNoteIds: payload.contextNoteIds,
        attachments: payload.attachments,
        quotes: payload.quotes,
        chatMode: chatModeFrom(payload.chatMode),
        documentSources: documentSourcesFrom(payload.documentSources),
        pdfs,
        readPdfText: async (fileId, maxChars) =>
          readPdfFile(readablePath(fileId), maxChars),
        readPdfBytes: async (fileId) => fs.readFileSync(readablePath(fileId)),
        createNote: ({ title, markdown, project }) => {
          const note = projectStore.createNoteDocument(title, markdown, project, newNotePosition)
          return { id: note.id, name: note.name.replace(/\.md$/i, '') }
        },
        suggestableNotes: payload.suggestableNotes,
        suggestNote: ({ id, blocks }: { id: string; blocks: NoteBlock[] }) => {
          if (!isDraftFileId(id)) projectStore.writeNoteBlocks(id, blocks)
        },
        push: ({ chatId, chunk, done, error, status }) => {
          mainWindow?.webContents.send(IPC.chatStream, { chatId, chunk, done, error, status })
        },
      })
      return {
        files: projectStore.listFiles(),
        noteId: completion.noteId,
        suggestedNotes: completion.suggestedNotes,
      }
    }
  )
}