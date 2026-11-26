import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
const api = {
    isElectron: true,
    platform: process.platform,
    projectState: () => ipcRenderer.invoke(IPC.projectGetState),
    openProject: (root) => ipcRenderer.invoke(IPC.projectOpen, root),
    createProject: (name, directory, emoji) => ipcRenderer.invoke(IPC.projectCreate, name, directory, emoji),
    pickProject: () => ipcRenderer.invoke(IPC.projectPick),
    chooseDirectory: () => ipcRenderer.invoke(IPC.projectChooseDirectory),
    closeProject: () => ipcRenderer.invoke(IPC.projectClose),
    forgetProject: (root) => ipcRenderer.invoke(IPC.projectForget, root),
    listFiles: () => ipcRenderer.invoke(IPC.filesList),
    readPlain: (fileId) => ipcRenderer.invoke(IPC.fileReadPlain, fileId),
    writePlain: (fileId, text) => ipcRenderer.invoke(IPC.fileWritePlain, fileId, text),
    writeNote: (fileId, file) => ipcRenderer.invoke(IPC.fileWriteNote, fileId, file),
    writeChat: (fileId, payload) => ipcRenderer.invoke(IPC.fileWriteChat, fileId, payload),
    createFile: (type, name, folder, projectFolder) => ipcRenderer.invoke(IPC.fileCreate, type, name, folder, projectFolder),
    createFolder: (name, parent) => ipcRenderer.invoke(IPC.fileCreateFolder, name, parent),
    createPlainFile: (name, parent) => ipcRenderer.invoke(IPC.fileCreatePlain, name, parent),
    createTaggedProject: (name, emoji, description) => ipcRenderer.invoke(IPC.fileCreateProject, name, emoji, description),
    renameTaggedProject: (fileId, name) => ipcRenderer.invoke(IPC.fileRenameProject, fileId, name),
    deleteTaggedProject: (fileId) => ipcRenderer.invoke(IPC.fileDeleteProject, fileId),
    setFileProject: (fileId, projectFolder) => ipcRenderer.invoke(IPC.fileSetProject, fileId, projectFolder),
    updateProjectMarker: (fileId, patch) => ipcRenderer.invoke(IPC.fileUpdateProjectMarker, fileId, patch),
    moveFile: (fileId, destFolder) => ipcRenderer.invoke(IPC.fileMove, fileId, destFolder),
    importFiles: (kind, parent) => ipcRenderer.invoke(IPC.fileImport, kind, parent),
    previewFile: (fileId) => ipcRenderer.invoke(IPC.filePreview, fileId),
    readFileBytes: (fileId) => ipcRenderer.invoke(IPC.fileReadBytes, fileId),
    revealFile: (fileId) => ipcRenderer.invoke(IPC.fileReveal, fileId),
    deleteFile: (fileId) => ipcRenderer.invoke(IPC.fileDelete, fileId),
    renameFile: (fileId, newName) => ipcRenderer.invoke(IPC.fileRename, fileId, newName),
    duplicateFile: (fileId, newName) => ipcRenderer.invoke(IPC.fileDuplicate, fileId, newName),
    nestNote: (fileId, parentFileId) => ipcRenderer.invoke(IPC.fileNestNote, fileId, parentFileId),
    setNoteOrder: (fileId, order) => ipcRenderer.invoke(IPC.fileSetNoteOrder, fileId, order),
    copyAsset: () => ipcRenderer.invoke(IPC.fileCopyAsset),
    readAsset: (relPath) => ipcRenderer.invoke(IPC.fileReadAsset, relPath),
    writeAsset: (fileName, bytes) => ipcRenderer.invoke(IPC.fileWriteAsset, fileName, bytes),
    readEnvFull: () => ipcRenderer.invoke(IPC.envReadFull),
    writeEnv: (patch) => ipcRenderer.invoke(IPC.envWrite, patch),
    providerStatus: () => ipcRenderer.invoke(IPC.envProviderStatus),
    chatSend: (payload) => ipcRenderer.invoke(IPC.chatSend, payload),
    onChatStream: (cb) => {
        const handler = (_, data) => cb(data);
        ipcRenderer.on(IPC.chatStream, handler);
        return () => ipcRenderer.removeListener(IPC.chatStream, handler);
    },
    literatureToggle: (chatId, sourceId) => ipcRenderer.invoke(IPC.chatLiteratureToggle, chatId, sourceId),
    saveClaim: (row, reviewNoteId) => ipcRenderer.invoke(IPC.refsSaveClaim, row, reviewNoteId),
    sessionGet: () => ipcRenderer.invoke(IPC.sessionGet),
    sessionSet: (email) => ipcRenderer.invoke(IPC.sessionSet, email),
    rememberWorkstation: (state) => {
        ipcRenderer.send(IPC.workstationRemember, state);
    },
    onFilesChanged: (cb) => {
        const handler = (_, files) => cb(files);
        ipcRenderer.on(IPC.filesChanged, handler);
        return () => ipcRenderer.removeListener(IPC.filesChanged, handler);
    },
    onProjectChanged: (cb) => {
        const handler = (_, state) => cb(state);
        ipcRenderer.on(IPC.projectChanged, handler);
        return () => ipcRenderer.removeListener(IPC.projectChanged, handler);
    },
    onNewFile: (cb) => {
        const handler = (_, type) => {
            if (type === 'note' || type === 'chat')
                cb(type);
        };
        ipcRenderer.on(IPC.commandNewFile, handler);
        return () => ipcRenderer.removeListener(IPC.commandNewFile, handler);
    },
    onNewTab: (cb) => {
        const handler = () => cb();
        ipcRenderer.on(IPC.commandNewTab, handler);
        return () => ipcRenderer.removeListener(IPC.commandNewTab, handler);
    },
    onCloseTab: (cb) => {
        const handler = () => cb();
        ipcRenderer.on(IPC.commandCloseTab, handler);
        return () => ipcRenderer.removeListener(IPC.commandCloseTab, handler);
    },
    toggleMaximize: () => ipcRenderer.invoke(IPC.windowToggleMaximize),
    readClipboard: () => ipcRenderer.invoke(IPC.editClipboardRead),
    writeClipboard: (text) => ipcRenderer.invoke(IPC.editClipboardWrite, text),
};
contextBridge.exposeInMainWorld('daedalus', api);
