import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { FilePreview, ProjectState, WorkspaceFile } from '../shared/types'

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
  readPlain: (fileId: string) => ipcRenderer.invoke(IPC.fileReadPlain, fileId),
  writePlain: (fileId: string, text: string) =>
    ipcRenderer.invoke(IPC.fileWritePlain, fileId, text),
  writeNote: (fileId: string, file: unknown) =>
    ipcRenderer.invoke(IPC.fileWriteNote, fileId, file),
  writeChat: (fileId: string, payload: unknown) =>
    ipcRenderer.invoke(IPC.fileWriteChat, fileId, payload),
  createFile: (type: 'note' | 'chat', name: string, folder?: string) =>
    ipcRenderer.invoke(IPC.fileCreate, type, name, folder),
  createFolder: (name: string, parent?: string): Promise<WorkspaceFile[]> =>
    ipcRenderer.invoke(IPC.fileCreateFolder, name, parent),
  createTaggedProject: (
    name: string
  ): Promise<{ folder: WorkspaceFile; name: string; files: WorkspaceFile[] }> =>
    ipcRenderer.invoke(IPC.fileCreateProject, name),
  renameTaggedProject: (fileId: string, name: string): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileRenameProject, fileId, name),
  moveFile: (fileId: string, destFolder: string): Promise<WorkspaceFile> =>
    ipcRenderer.invoke(IPC.fileMove, fileId, destFolder),
  importFiles: (kind: 'file' | 'folder', parent?: string): Promise<WorkspaceFile[]> =>
    ipcRenderer.invoke(IPC.fileImport, kind, parent),
  previewFile: (fileId: string): Promise<FilePreview> =>
    ipcRenderer.invoke(IPC.filePreview, fileId),
  readFileBytes: (fileId: string): Promise<Uint8Array> =>
    ipcRenderer.invoke(IPC.fileReadBytes, fileId),
  revealFile: (fileId: string): Promise<void> => ipcRenderer.invoke(IPC.fileReveal, fileId),
  deleteFile: (fileId: string) => ipcRenderer.invoke(IPC.fileDelete, fileId),
  renameFile: (fileId: string, newName: string) =>
    ipcRenderer.invoke(IPC.fileRename, fileId, newName),
  duplicateFile: (fileId: string, newName: string) =>
    ipcRenderer.invoke(IPC.fileDuplicate, fileId, newName),
  readEnvFull: () => ipcRenderer.invoke(IPC.envReadFull),
  writeEnv: (patch: Record<string, string>) => ipcRenderer.invoke(IPC.envWrite, patch),
  providerStatus: () => ipcRenderer.invoke(IPC.envProviderStatus),
  chatSend: (payload: unknown) => ipcRenderer.invoke(IPC.chatSend, payload),
  onChatStream: (cb: (data: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC.chatStream, handler)
    return () => ipcRenderer.removeListener(IPC.chatStream, handler)
  },
  literatureToggle: (chatId: string, sourceId: string) =>
    ipcRenderer.invoke(IPC.chatLiteratureToggle, chatId, sourceId),
  saveClaim: (row: unknown, reviewNoteId?: string) =>
    ipcRenderer.invoke(IPC.refsSaveClaim, row, reviewNoteId),
  sessionGet: () => ipcRenderer.invoke(IPC.sessionGet),
  sessionSet: (email: string | null) => ipcRenderer.invoke(IPC.sessionSet, email),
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
  onCloseTab: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on(IPC.commandCloseTab, handler)
    return () => ipcRenderer.removeListener(IPC.commandCloseTab, handler)
  },
  toggleMaximize: (): Promise<void> => ipcRenderer.invoke(IPC.windowToggleMaximize),
  readClipboard: (): Promise<string> => ipcRenderer.invoke(IPC.editClipboardRead),
  writeClipboard: (text: string): Promise<void> => ipcRenderer.invoke(IPC.editClipboardWrite, text),
}

contextBridge.exposeInMainWorld('daedalus', api)

export type DaedalusApi = typeof api