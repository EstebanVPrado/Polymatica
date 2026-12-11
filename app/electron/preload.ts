import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { ChatMode, DocumentSources, DocumentDownloadRequest, DocumentDownloadResponse, DocumentOpenRequest, DocumentOpenResponse, DocumentSaveRequest, DocumentSaveResponse, FilePreview, PdfComment, ProjectState, WorkstationState, WorkspaceFile } from '../shared/types'

type SpellcheckSuggestions = {
  word: string
  suggestions: string[]
}

const api = {
  isElectron: true as const,
  platform: process.platform,
  projectState: (): Promise<ProjectState> => ipcRenderer.invoke(IPC.projectGetState),
  openProject: (root: string): Promise<{ root: string; files: WorkspaceFile[] }> =>
    ipcRenderer.invoke(IPC.projectOpen, root),
  createProject: (
    name: string,
    directory: string,
    emoji?: string
  ): Promise<{ root: string; files: WorkspaceFile[] }> =>
    ipcRenderer.invoke(IPC.projectCreate, name, directory, emoji),
  pickProject: (): Promise<{ root: string; files: WorkspaceFile[] } | null> =>
    ipcRenderer.invoke(IPC.projectPick),
  chooseDirectory: (): Promise<string | null> => ipcRenderer.invoke(IPC.projectChooseDirectory),
  closeProject: (): Promise<ProjectState> => ipcRenderer.invoke(IPC.projectClose),
  forgetProject: (root: string): Promise<ProjectState> =>
    ipcRenderer.invoke(IPC.projectForget, root),
  listFiles: () => ipcRenderer.invoke(IPC.filesList),
  writePlain: (fileId: string, text: string) =>
    ipcRenderer.invoke(IPC.fileWritePlain, fileId, text),
  writeNote: (fileId: string, file: unknown) =>
    ipcRenderer.invoke(IPC.fileWriteNote, fileId, file),
  writeChat: (fileId: string, payload: unknown) =>
    ipcRenderer.invoke(IPC.fileWriteChat, fileId, payload),
  writePdfComments: (fileId: string, comments: PdfComment[]): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileWritePdfComments, fileId, comments),
  createFile: (
    type: 'note' | 'chat',
    name: string,
    folder?: string,
    projectFolder?: string | null
  ) => ipcRenderer.invoke(IPC.fileCreate, type, name, folder, projectFolder),
  createFolder: (
    name: string,
    parent?: string,
    projectFolder?: string | null
  ): Promise<WorkspaceFile[]> => ipcRenderer.invoke(IPC.fileCreateFolder, name, parent, projectFolder),
  createPlainFile: (
    name: string,
    parent?: string,
    projectFolder?: string | null
  ): Promise<WorkspaceFile> => ipcRenderer.invoke(IPC.fileCreatePlain, name, parent, projectFolder),
  createTaggedProject: (
    name: string,
    emoji?: string,
    description?: string
  ): Promise<{ folder: WorkspaceFile; name: string; files: WorkspaceFile[] }> =>
    ipcRenderer.invoke(IPC.fileCreateProject, name, emoji, description),
  renameTaggedProject: (fileId: string, name: string): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileRenameProject, fileId, name),
  deleteTaggedProject: (fileId: string): Promise<WorkspaceFile[]> =>
    ipcRenderer.invoke(IPC.fileDeleteProject, fileId),
  setFileProject: (fileId: string, projectFolder: string | null): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileSetProject, fileId, projectFolder),
  updateProjectMarker: (
    fileId: string,
    patch: { name?: string; emoji?: string; description?: string }
  ): Promise<WorkspaceFile[]> => ipcRenderer.invoke(IPC.fileUpdateProjectMarker, fileId, patch),
  moveFile: (fileId: string, destFolder: string): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileMove, fileId, destFolder),
  importFiles: (
    kind: 'file' | 'folder',
    parent?: string,
    projectFolder?: string | null
  ): Promise<WorkspaceFile[]> => ipcRenderer.invoke(IPC.fileImport, kind, parent, projectFolder),
  downloadDocument: (
    request: DocumentDownloadRequest,
    parentRel?: string,
    projectFolder?: string | null
  ): Promise<DocumentDownloadResponse> =>
    ipcRenderer.invoke(IPC.fileDownload, request, parentRel, projectFolder),
  openDocument: (request: DocumentOpenRequest): Promise<DocumentOpenResponse> =>
    ipcRenderer.invoke(IPC.fileOpenDocument, request),
  saveOpenDocument: (request: DocumentSaveRequest): Promise<DocumentSaveResponse> =>
    ipcRenderer.invoke(IPC.fileSaveOpenDocument, request),
  previewFile: (fileId: string): Promise<FilePreview> =>
    ipcRenderer.invoke(IPC.filePreview, fileId),
  readFileBytes: (fileId: string): Promise<Uint8Array> =>
    ipcRenderer.invoke(IPC.fileReadBytes, fileId),
  revealFile: (fileId: string): Promise<void> => ipcRenderer.invoke(IPC.fileReveal, fileId),
  deleteFile: (fileId: string) => ipcRenderer.invoke(IPC.fileDelete, fileId),
  renameFile: (fileId: string, newName: string, displayTitle?: string) =>
    ipcRenderer.invoke(IPC.fileRename, fileId, newName, displayTitle),
  duplicateFile: (fileId: string, newName: string) =>
    ipcRenderer.invoke(IPC.fileDuplicate, fileId, newName),
  nestNote: (fileId: string, parentFileId: string | null) =>
    ipcRenderer.invoke(IPC.fileNestNote, fileId, parentFileId),
  setNoteOrder: (fileId: string, order: number) =>
    ipcRenderer.invoke(IPC.fileSetNoteOrder, fileId, order),
  copyAsset: () => ipcRenderer.invoke(IPC.fileCopyAsset),
  readAsset: (relPath: string) => ipcRenderer.invoke(IPC.fileReadAsset, relPath),
  writeAsset: (fileName: string, bytes: Uint8Array) =>
    ipcRenderer.invoke(IPC.fileWriteAsset, fileName, bytes),
  readEnvFull: () => ipcRenderer.invoke(IPC.envReadFull),
  writeEnv: (patch: Record<string, string | null>) => ipcRenderer.invoke(IPC.envWrite, patch),
  providerStatus: () => ipcRenderer.invoke(IPC.envProviderStatus),
  chatSend: (payload: unknown) => ipcRenderer.invoke(IPC.chatSend, payload),
  writeChatMode: (
    fileId: string,
    payload: { chatMode: ChatMode; documentSources: DocumentSources }
  ): Promise<WorkspaceFile[]> => ipcRenderer.invoke(IPC.chatWriteMode, fileId, payload),
  onChatStream: (cb: (data: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC.chatStream, handler)
    return () => ipcRenderer.removeListener(IPC.chatStream, handler)
  },
  rememberWorkstation: (state: WorkstationState) => {
    ipcRenderer.send(IPC.workstationRemember, state)
  },
  onFilesChanged: (cb: (files: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, files: unknown) => cb(files)
    ipcRenderer.on(IPC.filesChanged, handler)
    return () => ipcRenderer.removeListener(IPC.filesChanged, handler)
  },
  onProjectChanged: (cb: (state: ProjectState) => void) => {
    const handler = (_: Electron.IpcRendererEvent, state: ProjectState) => cb(state)
    ipcRenderer.on(IPC.projectChanged, handler)
    return () => ipcRenderer.removeListener(IPC.projectChanged, handler)
  },
  onNewFile: (cb: (type: 'note' | 'chat') => void) => {
    const handler = (_: Electron.IpcRendererEvent, type: unknown) => {
      if (type === 'note' || type === 'chat') cb(type)
    }
    ipcRenderer.on(IPC.commandNewFile, handler)
    return () => ipcRenderer.removeListener(IPC.commandNewFile, handler)
  },
  onNewTab: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on(IPC.commandNewTab, handler)
    return () => ipcRenderer.removeListener(IPC.commandNewTab, handler)
  },
  onCloseTab: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on(IPC.commandCloseTab, handler)
    return () => ipcRenderer.removeListener(IPC.commandCloseTab, handler)
  },
  setAiSidebarShortcuts: (enabled: boolean) => {
    ipcRenderer.send(IPC.aiSidebarShortcutSet, enabled)
  },
  onAiSidebarShortcut: (cb: (key: 't' | 'w' | 'r') => void) => {
    const handler = (_: Electron.IpcRendererEvent, key: unknown) => {
      if (key === 't' || key === 'w' || key === 'r') cb(key)
    }
    ipcRenderer.on(IPC.aiSidebarShortcut, handler)
    return () => {
      ipcRenderer.removeListener(IPC.aiSidebarShortcut, handler)
    }
  },
  toggleMaximize: (): Promise<void> => ipcRenderer.invoke(IPC.windowToggleMaximize),
  readClipboard: (): Promise<string> => ipcRenderer.invoke(IPC.editClipboardRead),
  writeClipboard: (text: string): Promise<void> => ipcRenderer.invoke(IPC.editClipboardWrite, text),
  editCut: (): Promise<void> => ipcRenderer.invoke(IPC.editCut),
  editCopy: (): Promise<void> => ipcRenderer.invoke(IPC.editCopy),
  editPaste: (): Promise<void> => ipcRenderer.invoke(IPC.editPaste),
  spellcheckReplace: (text: string): Promise<void> => ipcRenderer.invoke(IPC.spellcheckReplace, text),
  spellcheckAddWord: (word: string): Promise<boolean> => ipcRenderer.invoke(IPC.spellcheckAddWord, word),
  spellcheckDisable: (): Promise<void> => ipcRenderer.invoke(IPC.spellcheckDisable),
  onSpellcheckSuggestions: (cb: (data: SpellcheckSuggestions) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: unknown) => {
      if (!data || typeof data !== 'object') return
      const { word, suggestions } = data as Partial<SpellcheckSuggestions>
      if (typeof word !== 'string' || !Array.isArray(suggestions)) return
      cb({
        word,
        suggestions: suggestions.filter((item): item is string => typeof item === 'string'),
      })
    }
    ipcRenderer.on(IPC.spellcheckSuggestions, handler)
    return () => ipcRenderer.removeListener(IPC.spellcheckSuggestions, handler)
  },
}

contextBridge.exposeInMainWorld('polymatica', api)

export type PolymaticaApi = typeof api