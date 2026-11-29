import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Columns2, PanelLeft, Plus, X, ChevronLeft, ChevronRight, MessageSquarePlus, SquarePen, FileJson, FileText, } from 'lucide-react';
import { attachmentDetail, CHATS_FOLDER, DAEDALUS_FOLDER, INITIAL_LLM_PROVIDERS, NOTES_FOLDER, REFS_FOLDER, WORKSTATION_LAUNCHER, normalizeSidebarConfig, parseWorkspaceMetadata, serializeWorkspaceMetadata, workspaceStoresSidebarOrder, PROJECT_MARKER, FILES_FOLDER, PROJECTS_FOLDER, idsAfterFolderRename, relativePathOf, userProjects, projectsUiConfigOf, isUserProjectTab, parseUserProjectTabId, userProjectTabId, } from '@shared/types';
import { DEFAULT_MODEL_ID, modelsForConfiguredProviders } from '@shared/models';
import { noteBlocksMatch } from '@shared/markdown';
import { companionFolderForParent, noteBreadcrumbs, noteRelPath } from '@shared/notePages';
import { FileSidebar, defaultCollapsedModules, readLegacyCollapsedModules, readLegacySidebarModuleOrder, } from './components/FileSidebar';
import { ProjectHome } from './components/ProjectHome';
import { BlockNoteEditor } from './components/BlockNoteEditor';
import { EnvFileEditor } from './components/EnvFileEditor';
import { AIChatScreen, } from './components/AIChatScreen';
import { ProjectFilePreview } from './components/ProjectFilePreview';
import { PdfViewer } from './components/PdfViewer';
import { NewTabLauncher } from './components/NewTabLauncher';
import { SettingsPage } from './components/SettingsPage';
import { WelcomeScreen } from './components/LoginScreen';
const HOME_CHAT_ID = '__home__';
const NEW_TAB_PREFIX = '__new__:';
function isNewTab(tabId) {
    return typeof tabId === 'string' && tabId.startsWith(NEW_TAB_PREFIX);
}
let newTabSerial = 0;
function nextNewTabId() {
    newTabSerial += 1;
    return `${NEW_TAB_PREFIX}${newTabSerial}`;
}
function isWorkspacePdf(file) {
    return (file.type === 'file' &&
        (file.extension?.toLowerCase() === '.pdf' || file.name.toLowerCase().endsWith('.pdf')));
}
function workspaceIsNew(fileList) {
    const raw = fileList.find((file) => file.type === 'workspace')?.textContent;
    return parseWorkspaceMetadata(raw).homePending === true;
}
const DEFAULT_SIDEBAR_WIDTH = 240;
const DEFAULT_SPLIT_LEFT_RATIO = 0.52;
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 440;
function replaceFileId(layout, fromId, toId) {
    if (fromId === toId)
        return layout;
    const swap = (pane) => ({
        tabs: pane.tabs.map((id) => (id === fromId ? toId : id)),
        activeTabId: pane.activeTabId === fromId ? toId : pane.activeTabId,
    });
    return {
        ...layout,
        main: swap(layout.main),
        split: layout.split ? swap(layout.split) : null,
    };
}
function uniqueSiblingName(files, folder, desiredName, currentId) {
    const used = new Set(files.filter((file) => file.folder === folder && file.id !== currentId).map((file) => file.name));
    if (!used.has(desiredName))
        return desiredName;
    const dot = desiredName.lastIndexOf('.');
    const ext = dot > 0 ? desiredName.slice(dot) : '';
    const stem = ext ? desiredName.slice(0, -ext.length) : desiredName;
    let n = 2;
    let candidate = `${stem} ${n}${ext}`;
    while (used.has(candidate)) {
        n += 1;
        candidate = `${stem} ${n}${ext}`;
    }
    return candidate;
}
function nextNoteName(files, folder) {
    return uniqueSiblingName(files, folder, 'New note.md');
}
function chatNameForSource(fileName) {
    const stem = fileName.replace(/\.(pdf|md)$/i, '').replace(/[\\/]/g, ' ').trim() || 'Chat';
    const clipped = stem.length > 48 ? stem.slice(0, 48).trim() : stem;
    return `Chat — ${clipped}.json`;
}
/** Join PDF line wraps, and keep blank lines as paragraph breaks. */
function plainSelection(text) {
    return text
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim())
        .filter(Boolean)
        .join('\n\n');
}
/** The file and, when it is a folder, everything stored inside it. */
function idsInside(files, target) {
    if (target.type !== 'folder')
        return [target.id];
    const prefix = relativePathOf(target);
    return files
        .filter((file) => {
        const rel = relativePathOf(file);
        return rel === prefix || rel.startsWith(`${prefix}/`);
    })
        .map((file) => file.id);
}
function paneWithFile(pane, fileId) {
    return {
        tabs: pane.tabs.includes(fileId) ? pane.tabs : [...pane.tabs, fileId],
        activeTabId: fileId,
    };
}
function paneWithoutFile(pane, fileId) {
    const index = pane.tabs.indexOf(fileId);
    if (index < 0)
        return pane;
    const tabs = pane.tabs.filter((id) => id !== fileId);
    if (tabs.length === 0)
        return null;
    return {
        tabs,
        activeTabId: pane.activeTabId === fileId ? tabs[Math.min(index, tabs.length - 1)] : pane.activeTabId,
    };
}
function focusedEditor(layout) {
    return layout.focused === 'split' && layout.split ? layout.split : layout.main;
}
/** Opens the active editor in a new group on the right. Stops at two panes. */
function splitEditorLayout(layout) {
    if (layout.split)
        return layout;
    const activeId = layout.main.activeTabId;
    if (!activeId)
        return layout;
    const splitId = isNewTab(activeId) ? nextNewTabId() : activeId;
    return {
        main: layout.main,
        split: { tabs: [splitId], activeTabId: splitId },
        focused: 'split',
    };
}
/** A launcher tab in the pane. It is not a file. */
function openNewTab(layout, paneKey) {
    const id = nextNewTabId();
    if (paneKey === 'split' && layout.split) {
        return { ...layout, split: paneWithFile(layout.split, id), focused: 'split' };
    }
    return { ...layout, main: paneWithFile(layout.main, id), focused: 'main' };
}
/** Open a file in place of the launcher tab that asked for it. */
function replaceLauncher(layout, launcherId, fileId, fallbackPane) {
    const pane = layout.split?.tabs.includes(launcherId)
        ? 'split'
        : layout.main.tabs.includes(launcherId)
            ? 'main'
            : fallbackPane;
    const opened = openFileInLayout(layout, fileId, pane);
    const closePane = opened.split?.tabs.includes(launcherId)
        ? 'split'
        : opened.main.tabs.includes(launcherId)
            ? 'main'
            : null;
    return closePane ? closeFileInLayout(opened, closePane, launcherId) : opened;
}
function openFileInLayout(layout, fileId, pane) {
    if (!pane) {
        if (layout.split?.tabs.includes(fileId)) {
            return {
                ...layout,
                split: { ...layout.split, activeTabId: fileId },
                focused: 'split',
            };
        }
        if (layout.main.tabs.includes(fileId)) {
            return { ...layout, main: { ...layout.main, activeTabId: fileId }, focused: 'main' };
        }
    }
    const target = pane === 'split' && layout.split
        ? 'split'
        : pane === 'main' || !(layout.focused === 'split' && layout.split)
            ? 'main'
            : 'split';
    if (target === 'split' && layout.split) {
        return { ...layout, split: paneWithFile(layout.split, fileId), focused: 'split' };
    }
    return { ...layout, main: paneWithFile(layout.main, fileId), focused: 'main' };
}
const SPLIT_EDGE_PX = 144;
function sameTabDrop(a, b) {
    if (a === b)
        return true;
    if (!a || !b || a.type !== b.type)
        return false;
    if (a.type === 'split')
        return true;
    if (a.type === 'pane' && b.type === 'pane')
        return a.pane === b.pane;
    return a.type === 'tab' && b.type === 'tab' && a.pane === b.pane && a.index === b.index;
}
/** Same-pane drops onto the tab itself, or the gap immediately after it, do not move it. */
function dropIndexForMove(drag, toPane, rawIndex) {
    if (drag.fromPane === toPane && (rawIndex === drag.fromIndex || rawIndex === drag.fromIndex + 1)) {
        return null;
    }
    return rawIndex;
}
function placeTab(tabs, fileId, toIndex) {
    const fromIndex = tabs.indexOf(fileId);
    const next = tabs.filter((id) => id !== fileId);
    const insertAt = Math.max(0, Math.min(fromIndex >= 0 && toIndex > fromIndex ? toIndex - 1 : toIndex, next.length));
    next.splice(insertAt, 0, fileId);
    return next;
}
/** Move a tab within its pane or into the other pane. An emptied pane collapses. */
function moveTabInLayout(layout, fileId, fromPane, toPane, toIndex) {
    if (fromPane === toPane) {
        const pane = fromPane === 'split' ? layout.split : layout.main;
        if (!pane?.tabs.includes(fileId))
            return layout;
        const tabs = placeTab(pane.tabs, fileId, toIndex);
        if (tabs.every((id, index) => id === pane.tabs[index]))
            return layout;
        const next = { tabs, activeTabId: fileId };
        return fromPane === 'split'
            ? { ...layout, split: next, focused: 'split' }
            : { ...layout, main: next, focused: 'main' };
    }
    const source = fromPane === 'split' ? layout.split : layout.main;
    const target = toPane === 'split' ? layout.split : layout.main;
    if (!source?.tabs.includes(fileId) || !target)
        return layout;
    const sourceNext = paneWithoutFile(source, fileId);
    const targetNext = {
        tabs: placeTab(target.tabs, fileId, toIndex),
        activeTabId: fileId,
    };
    if (!sourceNext)
        return { main: targetNext, split: null, focused: 'main' };
    if (fromPane === 'main') {
        return { ...layout, main: sourceNext, split: targetNext, focused: 'split' };
    }
    return { ...layout, main: targetNext, split: sourceNext, focused: 'main' };
}
/** Pull one tab out of the single pane and open it on the right. */
function splitOffTab(layout, fileId) {
    if (layout.split || layout.main.tabs.length < 2 || !layout.main.tabs.includes(fileId)) {
        return layout;
    }
    const main = paneWithoutFile(layout.main, fileId);
    if (!main)
        return layout;
    return {
        main,
        split: { tabs: [fileId], activeTabId: fileId },
        focused: 'split',
    };
}
function locateTabDrop(x, y, drag, from) {
    const el = (from instanceof Element ? from : null) ?? document.elementFromPoint(x, y);
    const tab = el?.closest('[data-tab-id]');
    if (tab?.dataset.tabPane === 'main' || tab?.dataset.tabPane === 'split') {
        const pane = tab.dataset.tabPane;
        const index = Number(tab.dataset.tabIndex);
        if (Number.isNaN(index))
            return null;
        const rect = tab.getBoundingClientRect();
        const rawIndex = index + (x > rect.left + rect.width / 2 ? 1 : 0);
        const resolved = dropIndexForMove(drag, pane, rawIndex);
        return resolved == null ? null : { type: 'tab', pane, index: resolved };
    }
    const strip = el?.closest('[data-tab-strip]');
    if (strip?.dataset.tabStrip === 'main' || strip?.dataset.tabStrip === 'split') {
        const pane = strip.dataset.tabStrip;
        const count = Number(strip.dataset.tabCount);
        if (!Number.isNaN(count)) {
            const resolved = dropIndexForMove(drag, pane, count);
            if (resolved != null)
                return { type: 'tab', pane, index: resolved };
        }
    }
    const splitMounted = document.querySelector('[data-pane="split"]');
    if (!splitMounted) {
        const surface = document.querySelector('[data-editor-surface]');
        const mainCount = Number(document.querySelector('[data-tab-strip="main"]')?.dataset.tabCount);
        if (surface && mainCount > 1) {
            const rect = surface.getBoundingClientRect();
            if (x >= rect.right - SPLIT_EDGE_PX && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                return { type: 'split' };
            }
        }
    }
    const zone = el?.closest('[data-tab-drop-zone]');
    const zoneName = zone?.dataset.tabDropZone;
    if (zoneName === 'new-pane')
        return { type: 'split' };
    if ((zoneName === 'main' || zoneName === 'split') && zoneName !== drag.fromPane) {
        return { type: 'pane', pane: zoneName };
    }
    return null;
}
/** Same as the + on the focused pane's tab bar: a launcher tab, not a file. */
function openFocusedLauncher(layout) {
    const paneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
    return openNewTab(layout, paneKey);
}
/** Close the tab that is active in the focused pane. */
function closeFocusedTab(layout) {
    const paneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
    const pane = paneKey === 'split' ? layout.split : layout.main;
    const fileId = pane?.activeTabId;
    if (!fileId || !pane?.tabs.includes(fileId))
        return layout;
    return closeFileInLayout(layout, paneKey, fileId);
}
/** Closing the last tab in a split pane leaves the other pane as the workstation. */
function closeFileInLayout(layout, paneKey, fileId) {
    if (paneKey === 'split') {
        if (!layout.split)
            return layout;
        const next = paneWithoutFile(layout.split, fileId);
        if (next)
            return { ...layout, split: next };
        return { ...layout, split: null, focused: 'main' };
    }
    const next = paneWithoutFile(layout.main, fileId);
    if (next)
        return { ...layout, main: next };
    if (layout.split)
        return { main: layout.split, split: null, focused: 'main' };
    return { main: { tabs: [], activeTabId: '' }, split: null, focused: 'main' };
}
/** Conversation stays in the left pane. The note opens in the right pane's own tabs. */
function openNoteBesideLayout(layout, chatId, noteId) {
    const chatInSplit = layout.split?.tabs.includes(chatId) ?? false;
    const leftBase = layout.main.tabs.includes(chatId) || !chatInSplit ? layout.main : layout.split;
    const rightBase = layout.split == null ? null : leftBase === layout.main ? layout.split : layout.main;
    const leftWithoutNote = paneWithoutFile(leftBase, noteId);
    const leftTabs = leftWithoutNote?.tabs ?? [];
    const rightWithoutNote = rightBase ? paneWithoutFile(rightBase, noteId) : null;
    return {
        main: {
            tabs: leftTabs.includes(chatId) ? leftTabs : [...leftTabs, chatId],
            activeTabId: chatId,
        },
        split: {
            tabs: [...(rightWithoutNote?.tabs ?? []), noteId],
            activeTabId: noteId,
        },
        focused: 'split',
    };
}
function pdfPaneFor(layout, sourceFileId) {
    const inMain = layout.main.tabs.includes(sourceFileId);
    const inSplit = layout.split?.tabs.includes(sourceFileId) ?? false;
    return inSplit && (!inMain || layout.focused === 'split') ? 'split' : 'main';
}
/** Chat already showing in the pane opposite the PDF, if one is open. */
function sideChatId(layout, sourceFileId, workspaceFiles) {
    const side = pdfPaneFor(layout, sourceFileId) === 'main' ? layout.split : layout.main;
    if (!side)
        return null;
    const isChat = (id) => workspaceFiles.some((file) => file.id === id && file.type === 'chat');
    if (isChat(side.activeTabId))
        return side.activeTabId;
    for (let index = side.tabs.length - 1; index >= 0; index -= 1) {
        if (isChat(side.tabs[index]))
            return side.tabs[index];
    }
    return null;
}
/** Keep the PDF where it is and show `chatId` in the other pane. */
function openChatBesideLayout(layout, sourceFileId, chatId) {
    const empty = { tabs: [], activeTabId: '' };
    if (pdfPaneFor(layout, sourceFileId) === 'main') {
        const left = paneWithoutFile(layout.main, chatId) ?? empty;
        const main = left.tabs.includes(sourceFileId)
            ? { ...left, activeTabId: sourceFileId }
            : paneWithFile(left.tabs.length ? left : { tabs: [sourceFileId], activeTabId: sourceFileId }, sourceFileId);
        return {
            main: main.tabs.length ? main : { tabs: [sourceFileId], activeTabId: sourceFileId },
            split: paneWithFile(layout.split ?? empty, chatId),
            focused: 'split',
        };
    }
    const splitBase = paneWithoutFile(layout.split ?? empty, chatId) ?? empty;
    const split = splitBase.tabs.includes(sourceFileId)
        ? { ...splitBase, activeTabId: sourceFileId }
        : paneWithFile(splitBase.tabs.length ? splitBase : { tabs: [sourceFileId], activeTabId: sourceFileId }, sourceFileId);
    return {
        main: paneWithFile(layout.main, chatId),
        split: split.tabs.length ? split : { tabs: [sourceFileId], activeTabId: sourceFileId },
        focused: 'main',
    };
}
function mergeDiskFiles(prev, incoming, editPending) {
    const prevById = new Map(prev.map((file) => [file.id, file]));
    return incoming.map((file) => {
        const local = prevById.get(file.id);
        if (!local || file.type !== 'note' || local.type !== 'note')
            return file;
        const pending = editPending(file.id);
        if (!pending && !noteBlocksMatch(local.blocks, file.blocks))
            return file;
        return {
            ...file,
            blocks: local.blocks,
            icon: pending ? local.icon : file.icon,
        };
    });
}
function noteBesideChat(layout, chatId, workspaceFiles) {
    if (!layout.split)
        return undefined;
    const chatOnLeft = layout.main.tabs.includes(chatId);
    const chatOnRight = layout.split.tabs.includes(chatId);
    if (!chatOnLeft && !chatOnRight)
        return undefined;
    const other = chatOnLeft ? layout.split : layout.main;
    const active = workspaceFiles.find((file) => file.id === other.activeTabId);
    return active?.type === 'note' ? active.id : undefined;
}
function defaultExpandedFolders() {
    return {
        [DAEDALUS_FOLDER]: false,
        [CHATS_FOLDER]: false,
        [NOTES_FOLDER]: false,
        [REFS_FOLDER]: false,
    };
}
function expandedFoldersFromSession(paths) {
    const next = defaultExpandedFolders();
    for (const folder of paths ?? [])
        next[folder] = true;
    return next;
}
function expandedFolderPaths(record) {
    return Object.entries(record)
        .filter(([, open]) => open)
        .map(([folder]) => folder)
        .sort();
}
function collapsedFromSession(saved) {
    const base = saved ? defaultCollapsedModules() : readLegacyCollapsedModules();
    return {
        files: saved?.files ?? base.files,
        notes: saved?.notes ?? base.notes,
        chat: saved?.chat ?? base.chat,
    };
}
function tabToken(id, workspaceFiles) {
    if (isNewTab(id))
        return WORKSTATION_LAUNCHER;
    if (isUserProjectTab(id)) {
        const folder = parseUserProjectTabId(id);
        if (!folder || folder.split('/').some((part) => part === '' || part === '..'))
            return null;
        return id;
    }
    const file = workspaceFiles.find((item) => item.id === id);
    if (!file || file.type === 'folder')
        return null;
    return relativePathOf(file);
}
function paneToSession(pane, workspaceFiles) {
    const tabs = [];
    let activeIndex = -1;
    for (const id of pane.tabs) {
        const token = tabToken(id, workspaceFiles);
        if (!token)
            continue;
        if (id === pane.activeTabId)
            activeIndex = tabs.length;
        tabs.push(token);
    }
    if (activeIndex < 0)
        activeIndex = tabs.length > 0 ? tabs.length - 1 : 0;
    return { tabs, activeIndex };
}
function resolveSessionToken(token, workspaceFiles) {
    if (token === WORKSTATION_LAUNCHER)
        return nextNewTabId();
    if (isUserProjectTab(token)) {
        const folder = parseUserProjectTabId(token);
        if (!folder)
            return null;
        const exists = workspaceFiles.some((file) => file.folder === folder && file.name === PROJECT_MARKER);
        return exists ? token : null;
    }
    const file = workspaceFiles.find((item) => item.type !== 'folder' && relativePathOf(item) === token);
    return file?.id ?? null;
}
function sessionPaneToEditor(pane, workspaceFiles) {
    const tabs = [];
    let activeIndex = -1;
    pane.tabs.forEach((token, index) => {
        const id = resolveSessionToken(token, workspaceFiles);
        if (!id)
            return;
        if (index === pane.activeIndex)
            activeIndex = tabs.length;
        tabs.push(id);
    });
    if (tabs.length === 0)
        return null;
    if (activeIndex < 0)
        activeIndex = tabs.length - 1;
    return { tabs, activeTabId: tabs[activeIndex] };
}
function emptyEditorLayout() {
    return { main: { tabs: [], activeTabId: '' }, split: null, focused: 'main' };
}
function legacyOpenLayout(workspaceFiles) {
    const welcome = workspaceFiles.find((file) => file.type === 'note' && file.name === 'Welcome.md') ??
        workspaceFiles.find((file) => file.type === 'note');
    const openedFile = welcome ?? workspaceFiles.find((file) => file.type === 'chat');
    if (!openedFile)
        return emptyEditorLayout();
    return {
        main: { tabs: [openedFile.id], activeTabId: openedFile.id },
        split: null,
        focused: 'main',
    };
}
/** Null when every saved tab is gone, so the caller can fall back to the welcome note. */
function layoutFromSession(session, workspaceFiles) {
    const main = sessionPaneToEditor(session.main, workspaceFiles);
    const split = session.split ? sessionPaneToEditor(session.split, workspaceFiles) : null;
    const savedWasHome = session.main.tabs.length === 0 && (!session.split || session.split.tabs.length === 0);
    if (!main && !split)
        return savedWasHome ? emptyEditorLayout() : null;
    if (!main && split)
        return { main: split, split: null, focused: 'main' };
    return {
        main: main,
        split,
        focused: session.focused === 'split' && split ? 'split' : 'main',
    };
}
function captureWorkstation(input) {
    const split = input.layout.split ? paneToSession(input.layout.split, input.files) : null;
    const expanded = expandedFolderPaths(input.expandedFolders);
    return {
        sidebarOpen: input.sidebarOpen,
        sidebarWidth: Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, input.sidebarWidth)),
        splitRatio: Math.min(0.72, Math.max(0.28, input.splitRatio)),
        focused: input.layout.focused === 'split' && input.layout.split ? 'split' : 'main',
        main: paneToSession(input.layout.main, input.files),
        split: split && split.tabs.length > 0 ? split : null,
        modulesCollapsed: input.modulesCollapsed,
        ...(expanded.length > 0 ? { expandedFolders: expanded } : {}),
    };
}
function ShortcutTip({ label }) {
    return (_jsx("span", { "data-shortcut-tip": "", className: "app-no-drag pointer-events-none absolute left-1/2 top-full z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-1.5 py-1 text-[10px] font-medium leading-none text-white opacity-0 shadow-md group-hover/tip:opacity-100", children: label }));
}
export function App() {
    const [files, setFiles] = useState([]);
    const filesRef = useRef(files);
    filesRef.current = files;
    const [configuredProviders, setConfiguredProviders] = useState([]);
    const [chatStreams, setChatStreams] = useState({});
    const [projectRoot, setProjectRoot] = useState('');
    const [projects, setProjects] = useState([]);
    const [defaultDirectory, setDefaultDirectory] = useState('');
    const [gate, setGate] = useState('loading');
    const [projectError, setProjectError] = useState(null);
    const projectRootRef = useRef('');
    const gateRef = useRef(gate);
    gateRef.current = gate;
    const createFileRef = useRef(async () => { });
    const [initialFocusId, setInitialFocusId] = useState(null);
    const [titleEnterFocus, setTitleEnterFocus] = useState(null);
    const lastNewFileAt = useRef(0);
    const createFromShortcutRef = useRef(() => { });
    createFromShortcutRef.current = (type) => {
        if (gateRef.current !== 'workspace')
            return;
        const now = Date.now();
        if (now - lastNewFileAt.current < 350)
            return;
        lastNewFileAt.current = now;
        void createFileRef.current(type);
    };
    const lastNewTabAt = useRef(0);
    const openLauncherRef = useRef(() => { });
    openLauncherRef.current = () => {
        if (gateRef.current !== 'workspace')
            return;
        const now = Date.now();
        if (now - lastNewTabAt.current < 50)
            return;
        lastNewTabAt.current = now;
        setLayout((prev) => {
            const next = openFocusedLauncher(prev);
            layoutRef.current = next;
            return next;
        });
    };
    const lastCloseTabAt = useRef(0);
    const closeFocusedTabRef = useRef(() => { });
    closeFocusedTabRef.current = () => {
        if (gateRef.current !== 'workspace')
            return;
        const now = Date.now();
        if (now - lastCloseTabAt.current < 50)
            return;
        lastCloseTabAt.current = now;
        setLayout((prev) => {
            const next = closeFocusedTab(prev);
            layoutRef.current = next;
            return next;
        });
    };
    const enterFlight = useRef(new Map());
    const noteEditGen = useRef(new Map());
    const noteEditAck = useRef(new Map());
    const duplicateFlight = useRef(false);
    const layoutRef = useRef({
        main: { tabs: [], activeTabId: '' },
        split: null,
        focused: 'main',
    });
    const adoptDiskFilesRef = useRef(() => { });
    adoptDiskFilesRef.current = (incoming) => {
        setFiles((prev) => mergeDiskFiles(prev, incoming, (fileId) => (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0)));
    };
    const workspaceWriteRef = useRef(Promise.resolve());
    const sessionLiveRef = useRef(false);
    const workstationRef = useRef(null);
    const lastSentWorkstation = useRef('');
    const commitWorkspaceMetadata = useCallback((next) => {
        const workspace = filesRef.current.find((file) => file.type === 'workspace');
        if (!workspace || !window.daedalus)
            return;
        const withSession = (metadata) => {
            if (!sessionLiveRef.current || !workstationRef.current)
                return metadata;
            return { ...metadata, workstation: workstationRef.current };
        };
        const json = serializeWorkspaceMetadata(withSession(next));
        const optimistic = filesRef.current.map((file) => file.id === workspace.id ? { ...file, textContent: json, updatedAt: 'Just now' } : file);
        filesRef.current = optimistic;
        setFiles(optimistic);
        const fileId = workspace.id;
        const rootAtSchedule = projectRootRef.current;
        const pending = workspaceWriteRef.current.then(async () => {
            if (projectRootRef.current !== rootAtSchedule)
                return;
            const latest = serializeWorkspaceMetadata(withSession(next));
            const written = (await window.daedalus.writePlain(fileId, latest));
            if (projectRootRef.current !== rootAtSchedule)
                return;
            adoptDiskFilesRef.current(written);
        });
        workspaceWriteRef.current = pending.then(() => undefined, () => undefined);
    }, []);
    const readWorkspaceMetadata = () => {
        const workspace = filesRef.current.find((file) => file.type === 'workspace');
        if (!workspace?.textContent?.trim())
            return null;
        try {
            const parsed = JSON.parse(workspace.textContent);
            if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.workspaces)) {
                return null;
            }
            return parseWorkspaceMetadata(workspace.textContent);
        }
        catch {
            return null;
        }
    };
    const updateProjectsConfig = useCallback((patch) => {
        const current = readWorkspaceMetadata();
        if (!current)
            return;
        const folders = userProjects(filesRef.current).map((project) => project.folder);
        const base = projectsUiConfigOf(current, folders);
        commitWorkspaceMetadata({ ...current, projects: { ...base, ...patch } });
    }, [commitWorkspaceMetadata]);
    const updateSidebarConfig = useCallback((patch) => {
        const workspace = filesRef.current.find((file) => file.type === 'workspace');
        const current = readWorkspaceMetadata();
        if (!workspace || !current)
            return;
        const legacyOrder = workspaceStoresSidebarOrder(workspace.textContent)
            ? undefined
            : readLegacySidebarModuleOrder();
        const sidebar = normalizeSidebarConfig({
            ...current.sidebar,
            ...(legacyOrder ? { moduleOrder: legacyOrder } : {}),
            ...patch,
        });
        commitWorkspaceMetadata({ ...current, sidebar });
    }, [commitWorkspaceMetadata]);
    const updateActiveWorkspace = useCallback((patch) => {
        const current = readWorkspaceMetadata();
        if (!current)
            return;
        const workspaces = current.workspaces.map((item) => {
            if (item.id !== current.activeId)
                return item;
            const next = { ...item };
            if (patch.name !== undefined) {
                const name = patch.name.trim();
                if (!name)
                    return item;
                next.name = name;
                next.initial = name.charAt(0).toUpperCase();
            }
            if (patch.emoji !== undefined) {
                const emoji = patch.emoji.trim();
                if (emoji)
                    next.emoji = emoji;
                else
                    delete next.emoji;
            }
            return next;
        });
        commitWorkspaceMetadata({ ...current, workspaces });
    }, [commitWorkspaceMetadata]);
    const availableModels = modelsForConfiguredProviders(configuredProviders);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
    const [isResizingSidebar, setIsResizingSidebar] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [modulesCollapsed, setModulesCollapsed] = useState(defaultCollapsedModules);
    const [expandedFolders, setExpandedFolders] = useState(defaultExpandedFolders);
    const [splitLeftRatio, setSplitLeftRatio] = useState(DEFAULT_SPLIT_LEFT_RATIO);
    const [isResizingSplit, setIsResizingSplit] = useState(false);
    const handleStartResizeSidebar = (e) => {
        e.preventDefault();
        setIsResizingSidebar(true);
    };
    const handleResetSidebarWidth = () => {
        setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    };
    const handleTabBarDoubleClick = (event) => {
        const target = event.target;
        if (!(target instanceof Element))
            return;
        if (target.closest('button, a, input, textarea, select, [data-no-window-zoom]'))
            return;
        void window.daedalus?.toggleMaximize();
    };
    React.useEffect(() => {
        if (!isResizingSidebar)
            return;
        const handleMouseMove = (e) => {
            const clamped = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, e.clientX));
            setSidebarWidth(clamped);
        };
        const handleMouseUp = () => {
            setIsResizingSidebar(false);
        };
        document.body.style.cursor = 'col-resize';
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            document.body.style.cursor = '';
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingSidebar]);
    React.useEffect(() => {
        if (!isResizingSplit)
            return;
        const handleMouseMove = (e) => {
            const sidebar = sidebarOpen ? sidebarWidth : 0;
            const workspace = window.innerWidth - sidebar;
            const relativeX = e.clientX - sidebar;
            const ratio = Math.min(0.72, Math.max(0.28, relativeX / workspace));
            setSplitLeftRatio(ratio);
        };
        const handleMouseUp = () => setIsResizingSplit(false);
        document.body.style.cursor = 'col-resize';
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            document.body.style.cursor = '';
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingSplit, sidebarOpen, sidebarWidth]);
    const [layout, setLayout] = useState({
        main: { tabs: [], activeTabId: '' },
        split: null,
        focused: 'main',
    });
    const seenLayout = useRef(layout);
    if (layout !== seenLayout.current) {
        seenLayout.current = layout;
        layoutRef.current = layout;
    }
    const workstationSnapshot = sessionLiveRef.current && gate === 'workspace'
        ? captureWorkstation({
            layout,
            files,
            sidebarOpen,
            sidebarWidth,
            splitRatio: splitLeftRatio,
            modulesCollapsed,
            expandedFolders,
        })
        : null;
    if (workstationSnapshot)
        workstationRef.current = workstationSnapshot;
    useLayoutEffect(() => {
        if (!workstationSnapshot)
            return;
        const json = JSON.stringify(workstationSnapshot);
        if (json === lastSentWorkstation.current)
            return;
        lastSentWorkstation.current = json;
        window.daedalus?.rememberWorkstation?.(workstationSnapshot);
    }, [workstationSnapshot]);
    const [homeModelId, setHomeModelId] = useState(DEFAULT_MODEL_ID);
    const [homeMode, setHomeMode] = useState('agent');
    const [homeScopes, setHomeScopes] = useState([]);
    const [chatLaunch, setChatLaunch] = useState(null);
    const [chatInjection, setChatInjection] = useState(null);
    const injectionSeq = useRef(0);
    const launchOnce = useRef(new Set());
    const activeTabId = focusedEditor(layout).activeTabId;
    const tabDragRef = useRef(null);
    const tabDropRef = useRef(null);
    const suppressTabClickRef = useRef(false);
    const stopTabPointerRef = useRef(null);
    const [tabDrag, setTabDrag] = useState(null);
    const [tabDrop, setTabDrop] = useState(null);
    useEffect(() => () => stopTabPointerRef.current?.(), []);
    useEffect(() => {
        const preventFileNavigation = (event) => {
            const types = Array.from(event.dataTransfer?.types ?? []);
            if (!types.includes('Files'))
                return;
            event.preventDefault();
        };
        window.addEventListener('dragover', preventFileNavigation);
        window.addEventListener('drop', preventFileNavigation);
        return () => {
            window.removeEventListener('dragover', preventFileNavigation);
            window.removeEventListener('drop', preventFileNavigation);
        };
    }, []);
    const [settings, setSettings] = useState({
        vaultPath: '~/Documents/DaedalusVault',
        providers: INITIAL_LLM_PROVIDERS,
    });
    const [settingsOpen, setSettingsOpen] = useState(false);
    const vaultPath = settings.vaultPath;
    const enterProject = useCallback(async (root) => {
        if (!window.daedalus)
            return;
        if (projectRootRef.current === root &&
            gateRef.current === 'workspace' &&
            !enterFlight.current.has(root)) {
            return;
        }
        const existing = enterFlight.current.get(root);
        if (existing)
            return existing;
        const api = window.daedalus;
        const run = (async () => {
            sessionLiveRef.current = false;
            projectRootRef.current = root;
            gateRef.current = 'workspace';
            const opened = await api.openProject(root);
            if (projectRootRef.current !== root)
                return;
            noteEditGen.current.clear();
            noteEditAck.current.clear();
            const configured = await api.providerStatus();
            if (projectRootRef.current !== root)
                return;
            const env = await api.readEnvFull();
            if (projectRootRef.current !== root)
                return;
            setProjectRoot(opened.root);
            setFiles(opened.files);
            setConfiguredProviders(configured);
            setSettings((current) => ({
                ...current,
                vaultPath: opened.root,
                providers: env.providers,
            }));
            setChatLaunch(null);
            setHomeModelId(DEFAULT_MODEL_ID);
            setHomeMode('agent');
            setHomeScopes([]);
            setSearchQuery('');
            const meta = parseWorkspaceMetadata(opened.files.find((file) => file.type === 'workspace')?.textContent);
            const saved = meta.workstation;
            const nextLayout = meta.homePending
                ? emptyEditorLayout()
                : (saved && layoutFromSession(saved, opened.files)) || legacyOpenLayout(opened.files);
            setSidebarOpen(saved?.sidebarOpen ?? true);
            setSidebarWidth(Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, saved?.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH)));
            setSplitLeftRatio(Math.min(0.72, Math.max(0.28, saved?.splitRatio ?? DEFAULT_SPLIT_LEFT_RATIO)));
            setModulesCollapsed(collapsedFromSession(saved?.modulesCollapsed));
            setExpandedFolders(expandedFoldersFromSession(saved?.expandedFolders));
            lastSentWorkstation.current = '';
            sessionLiveRef.current = true;
            setLayout(nextLayout);
            setProjectError(null);
            setGate('workspace');
        })().catch((error) => {
            if (projectRootRef.current === root) {
                projectRootRef.current = '';
                gateRef.current = 'projects';
                setGate('projects');
            }
            throw error;
        });
        enterFlight.current.set(root, run);
        try {
            await run;
        }
        finally {
            enterFlight.current.delete(root);
        }
    }, []);
    useEffect(() => {
        if (!window.daedalus) {
            gateRef.current = 'projects';
            setGate('projects');
            return;
        }
        const api = window.daedalus;
        let offFiles;
        let offStream;
        let offProject;
        const boot = async () => {
            offProject = api.onProjectChanged((state) => {
                setProjects(state.projects);
                setDefaultDirectory(state.defaultDirectory);
                if (!state.active) {
                    sessionLiveRef.current = false;
                    projectRootRef.current = '';
                    gateRef.current = 'projects';
                    setProjectRoot('');
                    setFiles([]);
                    setLayout(emptyEditorLayout());
                    setChatLaunch(null);
                    setSettingsOpen(false);
                    setGate('projects');
                    return;
                }
                if (projectRootRef.current === state.active.root && gateRef.current === 'workspace') {
                    return;
                }
                void enterProject(state.active.root).catch((error) => {
                    setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
                });
            });
            offFiles = api.onFilesChanged((next) => adoptDiskFilesRef.current(next));
            offStream = api.onChatStream((raw) => {
                const data = raw;
                if (data.done) {
                    void api.listFiles().then((next) => {
                        adoptDiskFilesRef.current(next);
                        setChatStreams((prev) => {
                            const { [data.chatId]: _, ...rest } = prev;
                            return rest;
                        });
                    });
                    return;
                }
                if (data.chunk) {
                    setChatStreams((prev) => ({
                        ...prev,
                        [data.chatId]: (prev[data.chatId] ?? '') + data.chunk,
                    }));
                }
            });
            const state = await api.projectState();
            setProjects(state.projects);
            setDefaultDirectory(state.defaultDirectory);
            if (state.active) {
                try {
                    await enterProject(state.active.root);
                }
                catch (error) {
                    setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
                }
            }
            else {
                gateRef.current = 'projects';
                setGate('projects');
            }
        };
        void boot().catch((error) => {
            gateRef.current = 'projects';
            setGate('projects');
            setProjectError(error instanceof Error ? error.message : 'Could not load workspaces');
        });
        return () => {
            offFiles?.();
            offStream?.();
            offProject?.();
        };
    }, [enterProject]);
    // Settings used to be a tab. Drop that tab if a live session still has it.
    const openIds = [...layout.main.tabs, ...(layout.split?.tabs ?? [])];
    if (openIds.includes('__settings__')) {
        const strip = (pane) => {
            const tabs = pane.tabs.filter((id) => id !== '__settings__');
            if (tabs.length === 0)
                return null;
            return {
                tabs,
                activeTabId: pane.activeTabId === '__settings__' ? tabs[tabs.length - 1] : pane.activeTabId,
            };
        };
        const main = strip(layout.main) ?? {
            tabs: ['note-welcome'],
            activeTabId: 'note-welcome',
        };
        setLayout({
            main,
            split: layout.split ? strip(layout.split) : null,
            focused: 'main',
        });
        if (activeTabId === '__settings__')
            setSettingsOpen(true);
    }
    const handleOpenSettings = () => {
        setSettingsOpen((open) => !open);
    };
    React.useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && settingsOpen) {
                e.preventDefault();
                setSettingsOpen(false);
                return;
            }
            if ((e.metaKey || e.ctrlKey) && e.key === ',') {
                e.preventDefault();
                handleOpenSettings();
            }
            if ((e.metaKey || e.ctrlKey) &&
                e.key === '\\' &&
                !e.shiftKey &&
                !e.altKey) {
                e.preventDefault();
                setLayout((prev) => splitEditorLayout(prev));
            }
        };
        const onCapture = (e) => {
            if (gateRef.current !== 'workspace')
                return;
            if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat)
                return;
            const key = e.key.toLowerCase();
            if (key === 'n') {
                e.preventDefault();
                e.stopPropagation();
                createFromShortcutRef.current(e.shiftKey ? 'chat' : 'note');
                return;
            }
            if (key === 't' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                openLauncherRef.current();
                return;
            }
            if (key === 'w' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                closeFocusedTabRef.current();
            }
        };
        window.addEventListener('keydown', onCapture, true);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', onCapture, true);
            window.removeEventListener('keydown', handleKeyDown);
        };
    });
    useEffect(() => {
        const subscribe = window.daedalus?.onNewFile;
        if (!subscribe)
            return;
        const unsubscribe = subscribe((type) => {
            createFromShortcutRef.current(type);
        });
        return () => {
            unsubscribe();
        };
    }, []);
    useEffect(() => {
        const subscribe = window.daedalus?.onNewTab;
        if (!subscribe)
            return;
        const unsubscribe = subscribe(() => {
            openLauncherRef.current();
        });
        return () => {
            unsubscribe();
        };
    }, []);
    useEffect(() => {
        const subscribe = window.daedalus?.onCloseTab;
        if (!subscribe)
            return;
        const unsubscribe = subscribe(() => {
            closeFocusedTabRef.current();
        });
        return () => {
            unsubscribe();
        };
    }, []);
    const pushLog = () => { };
    const clearHomePending = async (current) => {
        const workspace = current.find((file) => file.type === 'workspace');
        if (!workspace?.textContent || !window.daedalus)
            return null;
        if (!parseWorkspaceMetadata(workspace.textContent).homePending)
            return null;
        let parsed;
        try {
            parsed = JSON.parse(workspace.textContent);
        }
        catch {
            return null;
        }
        delete parsed.homePending;
        if (sessionLiveRef.current && workstationRef.current) {
            parsed.workstation = workstationRef.current;
        }
        const text = JSON.stringify(parsed, null, 2) + '\n';
        return (await window.daedalus.writePlain(workspace.id, text));
    };
    const settleHome = () => {
        const current = filesRef.current;
        if (!workspaceIsNew(current))
            return;
        void clearHomePending(current).then((next) => {
            if (next)
                adoptDiskFilesRef.current(next);
        });
    };
    const handleOpenFile = (fileId, pane) => {
        const targetFile = files.find((f) => f.id === fileId);
        if (!targetFile)
            return;
        setLayout((prev) => openFileInLayout(prev, fileId, pane));
        settleHome();
        pushLog();
    };
    const handleOpenCreatedNoteFromChat = (noteId, chatFileId) => {
        const note = files.find((f) => f.id === noteId);
        const chat = files.find((f) => f.id === chatFileId);
        if (!note || !chat)
            return;
        setLayout((prev) => openNoteBesideLayout(prev, chatFileId, noteId));
        pushLog();
    };
    const handleCloseTab = (paneKey, fileId, e) => {
        e.stopPropagation();
        setLayout((prev) => {
            const next = closeFileInLayout(prev, paneKey, fileId);
            layoutRef.current = next;
            return next;
        });
    };
    const handleCreateFile = async (type, targetFolder, pane) => {
        if (!window.daedalus)
            return;
        const count = files.filter((f) => f.type === type).length + 1;
        const defaultFolder = type === 'note' ? NOTES_FOLDER : CHATS_FOLDER;
        const folder = targetFolder ?? defaultFolder;
        const meta = readWorkspaceMetadata();
        const projectFolders = userProjects(files).map((project) => project.folder);
        const activeProject = meta ? projectsUiConfigOf(meta, projectFolders).active : null;
        const name = type === 'note' ? nextNoteName(files, folder) : `AI Thread ${count}.json`;
        const newFile = (await window.daedalus.createFile(type, name, folder, activeProject));
        let next = (await window.daedalus.listFiles());
        const cleared = await clearHomePending(next);
        if (cleared)
            next = cleared;
        adoptDiskFilesRef.current(next);
        setInitialFocusId(newFile.id);
        setLayout((prev) => {
            const opened = openFileInLayout(prev, newFile.id, pane);
            layoutRef.current = opened;
            return opened;
        });
    };
    createFileRef.current = handleCreateFile;
    const revealCreatedFile = (launcherId, fileId, pane) => {
        setInitialFocusId(fileId);
        setLayout((prev) => {
            const next = replaceLauncher(prev, launcherId, fileId, pane);
            layoutRef.current = next;
            return next;
        });
    };
    const handleLauncherNote = async (pane, launcherId) => {
        if (!window.daedalus)
            return;
        try {
            const name = nextNoteName(filesRef.current, NOTES_FOLDER);
            const created = (await window.daedalus.createFile('note', name, NOTES_FOLDER));
            let next = (await window.daedalus.listFiles());
            const cleared = await clearHomePending(next);
            if (cleared)
                next = cleared;
            adoptDiskFilesRef.current(next);
            revealCreatedFile(launcherId, created.id, pane);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not create that note');
        }
    };
    const handleLauncherChat = async (mode, pane, launcherId) => {
        if (!window.daedalus)
            return;
        try {
            const count = filesRef.current.filter((file) => file.type === 'chat').length + 1;
            const created = (await window.daedalus.createFile('chat', `AI Thread ${count}.json`, CHATS_FOLDER));
            let next = (await window.daedalus.writeChat(created.id, {
                schema: 'daedalus.chat.v1',
                file: created.name,
                selectedModel: created.selectedModel || DEFAULT_MODEL_ID,
                chatMode: mode,
                literature: mode === 'literature'
                    ? {
                        phase: 'idle',
                        researchQuestion: '',
                        pendingSources: [],
                        approvedSources: [],
                        scopes: [],
                    }
                    : undefined,
                messages: [],
            }));
            const cleared = await clearHomePending(next);
            if (cleared)
                next = cleared;
            adoptDiskFilesRef.current(next);
            revealCreatedFile(launcherId, created.id, pane);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not create that chat');
        }
    };
    const handleLauncherOpenPdf = async (pane, launcherId, fileId) => {
        const current = filesRef.current;
        const cleared = await clearHomePending(current);
        if (cleared)
            adoptDiskFilesRef.current(cleared);
        revealCreatedFile(launcherId, fileId, pane);
    };
    const handleLauncherAddPdf = async (pane, launcherId) => {
        if (!window.daedalus)
            return;
        const before = new Set(filesRef.current.filter(isWorkspacePdf).map((file) => file.id));
        try {
            let next = (await window.daedalus.importFiles('file', FILES_FOLDER));
            const added = next.filter((file) => isWorkspacePdf(file) && !before.has(file.id));
            const tag = activeLibraryProject();
            if (tag) {
                for (const file of added) {
                    await window.daedalus.setFileProject(file.id, tag);
                }
                next = (await window.daedalus.listFiles());
            }
            if (added.length === 1) {
                const cleared = await clearHomePending(next);
                if (cleared)
                    next = cleared;
                adoptDiskFilesRef.current(next);
                revealCreatedFile(launcherId, added[0].id, pane);
                return;
            }
            adoptDiskFilesRef.current(next);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not add that PDF');
        }
    };
    const injectIntoSourceChat = async (source, payload) => {
        if (!window.daedalus)
            return;
        let chatId = sideChatId(layoutRef.current, source.id, filesRef.current);
        if (!chatId) {
            const name = uniqueSiblingName(filesRef.current, CHATS_FOLDER, chatNameForSource(source.name));
            const created = (await window.daedalus.createFile('chat', name, CHATS_FOLDER));
            const next = (await window.daedalus.listFiles());
            adoptDiskFilesRef.current(next);
            chatId = created.id;
        }
        const targetId = chatId;
        injectionSeq.current += 1;
        setChatInjection({
            token: injectionSeq.current,
            chatId: targetId,
            text: payload.text,
            attachment: payload.attachment,
            fileContext: payload.fileContext,
        });
        setLayout((prev) => {
            const next = openChatBesideLayout(prev, source.id, targetId);
            layoutRef.current = next;
            return next;
        });
    };
    const handleSendSelectionToChat = async (source, text) => {
        const quote = plainSelection(text);
        if (!quote)
            return;
        await injectIntoSourceChat(source, {
            text: quote,
            attachment: {
                id: `vault:${source.id}`,
                kind: 'file',
                name: source.name,
                detail: attachmentDetail('file', source.name),
                fileId: source.id,
            },
        });
    };
    const handleAddNoteToChat = async (source, payload) => {
        const text = payload.text.trim();
        if (!text)
            return;
        const name = payload.title.trim() || source.name.replace(/\.md$/i, '').trim() || 'Untitled';
        await injectIntoSourceChat(source, {
            text,
            fileContext: true,
            attachment: {
                id: `vault:${source.id}:note`,
                kind: 'note',
                name,
                detail: attachmentDetail('note', name),
                fileId: source.id,
                icon: source.icon || undefined,
            },
        });
    };
    const handleSendPdfToChat = async (source, payload) => {
        const pagesLabel = payload.pageCount === 1 ? '1 page' : `${payload.pageCount} pages`;
        const detail = payload.scope === 'page'
            ? `PDF · page ${payload.pageNumber}`
            : payload.truncated
                ? `PDF · ${pagesLabel} · excerpt`
                : `PDF · ${pagesLabel}`;
        const id = payload.scope === 'page'
            ? `vault:${source.id}:page:${payload.pageNumber}`
            : `vault:${source.id}:pdf`;
        await injectIntoSourceChat(source, {
            text: payload.text,
            fileContext: true,
            attachment: {
                id,
                kind: 'file',
                name: source.name,
                detail,
                fileId: source.id,
            },
        });
    };
    const handleUpdatePlainFile = async (fileId, textContent) => {
        if (!window.daedalus)
            return;
        const next = (await window.daedalus.writePlain(fileId, textContent));
        adoptDiskFilesRef.current(next);
    };
    const handleUpdateBlocks = (fileId, blocks, _reason) => {
        const existing = files.find((f) => f.id === fileId);
        if (!existing || !window.daedalus)
            return;
        const updated = { ...existing, blocks, updatedAt: 'Just now' };
        const gen = (noteEditGen.current.get(fileId) ?? 0) + 1;
        noteEditGen.current.set(fileId, gen);
        setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, blocks, updatedAt: 'Just now' } : f)));
        void Promise.resolve(window.daedalus.writeNote(fileId, updated)).finally(() => {
            const acked = noteEditAck.current.get(fileId) ?? 0;
            if (gen > acked)
                noteEditAck.current.set(fileId, gen);
        });
    };
    const retargetOpenFile = (fromId, toId) => {
        if (!toId || toId === fromId)
            return;
        setLayout((prev) => {
            const next = replaceFileId(prev, fromId, toId);
            layoutRef.current = next;
            return next;
        });
        setChatStreams((prev) => {
            if (!(fromId in prev))
                return prev;
            const next = { ...prev, [toId]: prev[fromId] };
            delete next[fromId];
            return next;
        });
        setInitialFocusId((current) => (current === fromId ? toId : current));
        setTitleEnterFocus((current) => current?.fileId === fromId ? { fileId: toId, blockId: current.blockId } : current);
        const gen = noteEditGen.current.get(fromId);
        const ack = noteEditAck.current.get(fromId);
        if (gen !== undefined)
            noteEditGen.current.set(toId, gen);
        if (ack !== undefined)
            noteEditAck.current.set(toId, ack);
        noteEditGen.current.delete(fromId);
        noteEditAck.current.delete(fromId);
    };
    const handleUpdateTitle = async (fileId, newName) => {
        if (!window.daedalus)
            return;
        const existing = files.find((file) => file.id === fileId);
        if (!existing)
            return;
        const tagged = userProjects(files).find((project) => project.id === fileId);
        if (tagged) {
            const nextName = newName.replace(/[\\/]/g, '').trim();
            if (!nextName || nextName === tagged.name)
                return;
            try {
                const renamed = (await window.daedalus.renameTaggedProject(fileId, nextName));
                const pairs = idsAfterFolderRename(files, tagged.folder, relativePathOf(renamed));
                for (const [fromId, toId] of pairs)
                    retargetOpenFile(fromId, toId);
                const next = (await window.daedalus.listFiles());
                adoptDiskFilesRef.current(next);
            }
            catch (error) {
                window.alert(error instanceof Error ? error.message : 'Could not rename that project');
            }
            return;
        }
        const unique = uniqueSiblingName(files, existing.folder, newName, fileId);
        if (unique === existing.name)
            return;
        try {
            const editPending = (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
            if (existing.type === 'note' && editPending) {
                const latest = filesRef.current.find((file) => file.id === fileId) ?? existing;
                await window.daedalus.writeNote(fileId, { ...latest, name: unique });
            }
            const renamed = (await window.daedalus.renameFile(fileId, unique));
            const carriedBlocks = existing.type === 'note'
                ? (filesRef.current.find((file) => file.id === fileId)?.blocks ?? existing.blocks)
                : undefined;
            if (existing.type === 'folder') {
                const pairs = idsAfterFolderRename(files, relativePathOf(existing), relativePathOf(renamed));
                for (const [fromId, toId] of pairs)
                    retargetOpenFile(fromId, toId);
            }
            else if (renamed?.id) {
                // Swap the id in the same update as the open tab. A gap lets the pane
                // fall back to another file and remount the note.
                if (carriedBlocks && renamed.id !== fileId) {
                    setFiles((prev) => {
                        const next = prev.map((file) => file.id === fileId ? { ...renamed, blocks: carriedBlocks, icon: file.icon } : file);
                        filesRef.current = next;
                        return next;
                    });
                }
                retargetOpenFile(fileId, renamed.id);
            }
            const next = (await window.daedalus.listFiles());
            const carried = carriedBlocks && renamed?.id
                ? next.map((file) => file.id === renamed.id ? { ...file, blocks: carriedBlocks } : file)
                : next;
            adoptDiskFilesRef.current(carried);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not rename that file');
        }
    };
    const handleCreateProject = async (name, emoji) => {
        if (!window.daedalus)
            return null;
        try {
            const created = (await window.daedalus.createTaggedProject(name, emoji));
            adoptDiskFilesRef.current(created.files);
            const folders = userProjects(created.files).map((project) => project.folder);
            const meta = parseWorkspaceMetadata(created.files.find((file) => file.type === 'workspace')?.textContent);
            const prior = projectsUiConfigOf(meta, folders);
            updateProjectsConfig({
                order: [...prior.order.filter((item) => item !== created.folder.folder), created.folder.folder],
                active: created.folder.folder,
            });
            return { id: created.folder.id, name: created.name, folder: created.folder.folder };
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not create that project');
            return null;
        }
    };
    const handleOpenProjectTab = useCallback((projectFolder) => {
        const tabId = userProjectTabId(projectFolder);
        setLayout((prev) => {
            const opened = openFileInLayout(prev, tabId);
            layoutRef.current = opened;
            return opened;
        });
    }, []);
    const activeLibraryProject = () => {
        const meta = readWorkspaceMetadata();
        if (!meta)
            return null;
        const folders = userProjects(filesRef.current).map((project) => project.folder);
        return projectsUiConfigOf(meta, folders).active;
    };
    const handleTagFile = async (fileId, destFolder) => {
        if (!window.daedalus)
            return;
        const existing = files.find((file) => file.id === fileId);
        if (!existing)
            return;
        try {
            const editPending = (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
            if (existing.type === 'note' && editPending) {
                await window.daedalus.writeNote(fileId, existing);
            }
            const inLibrary = relativePathOf(existing).startsWith(`${FILES_FOLDER}/`);
            const isNoteOrChat = existing.type === 'note' || existing.type === 'chat';
            if (isNoteOrChat || inLibrary) {
                const addingToProject = destFolder.startsWith(`${PROJECTS_FOLDER}/`) && destFolder.split('/').length === 2;
                const updated = (await window.daedalus.setFileProject(fileId, addingToProject ? destFolder : null));
                const next = (await window.daedalus.listFiles());
                adoptDiskFilesRef.current(next.map((file) => (file.id === updated.id ? { ...file, project: updated.project } : file)));
                return;
            }
            const moved = (await window.daedalus.moveFile(fileId, destFolder));
            if (moved?.id)
                retargetOpenFile(fileId, moved.id);
            const next = (await window.daedalus.listFiles());
            adoptDiskFilesRef.current(next);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not move that file');
        }
    };
    const handleDuplicateFile = async (fileId) => {
        if (!window.daedalus || duplicateFlight.current)
            return;
        const existing = files.find((file) => file.id === fileId);
        if (!existing || (existing.type !== 'note' && existing.type !== 'chat'))
            return;
        const ext = existing.type === 'chat' ? '.json' : '.md';
        const stem = existing.name.toLowerCase().endsWith(ext)
            ? existing.name.slice(0, -ext.length)
            : existing.name;
        const desired = uniqueSiblingName(files, existing.folder, `${stem} copy${ext}`);
        duplicateFlight.current = true;
        try {
            const created = (await window.daedalus.duplicateFile(fileId, desired));
            const next = (await window.daedalus.listFiles());
            adoptDiskFilesRef.current(next);
            if (created?.id)
                setLayout((prev) => openFileInLayout(prev, created.id));
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not duplicate that file');
        }
        finally {
            duplicateFlight.current = false;
        }
    };
    const handleUpdateIcon = (fileId, icon) => {
        const existing = files.find((f) => f.id === fileId);
        if (!existing)
            return;
        handleUpdateBlocks(fileId, existing.blocks ?? [], `icon:${icon}`);
        setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, icon, updatedAt: 'Just now' } : f)));
    };
    const handleUpdateNoteMeta = (fileId, patch) => {
        const existing = files.find((f) => f.id === fileId);
        if (!existing || !window.daedalus)
            return;
        const updated = { ...existing, ...patch, updatedAt: 'Just now' };
        setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
        void window.daedalus.writeNote(fileId, updated);
    };
    const handleToggleNoteFavorite = useCallback((rel) => {
        const workspace = filesRef.current.find((f) => f.type === 'workspace');
        const meta = parseWorkspaceMetadata(workspace?.textContent);
        const favorites = new Set(meta.notes?.favorites ?? []);
        if (favorites.has(rel))
            favorites.delete(rel);
        else
            favorites.add(rel);
        commitWorkspaceMetadata({
            ...meta,
            notes: { ...meta.notes, favorites: [...favorites] },
        });
    }, [commitWorkspaceMetadata]);
    const handleToggleNoteExpanded = useCallback((rel) => {
        const workspace = filesRef.current.find((f) => f.type === 'workspace');
        const meta = parseWorkspaceMetadata(workspace?.textContent);
        const expanded = new Set(meta.notes?.expanded ?? []);
        if (expanded.has(rel))
            expanded.delete(rel);
        else
            expanded.add(rel);
        commitWorkspaceMetadata({
            ...meta,
            notes: { ...meta.notes, expanded: [...expanded] },
        });
    }, [commitWorkspaceMetadata]);
    const handleNestNote = async (childId, parentId) => {
        if (!window.daedalus)
            return;
        try {
            const result = (await window.daedalus.nestNote(childId, parentId));
            if (result.moved?.id && result.moved.id !== childId) {
                retargetOpenFile(childId, result.moved.id);
            }
            adoptDiskFilesRef.current(result.files);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not move that note');
        }
    };
    const handleNoteReorder = async (fileId, order) => {
        if (!window.daedalus)
            return;
        const next = (await window.daedalus.setNoteOrder(fileId, order));
        adoptDiskFilesRef.current(next);
    };
    const handleCreateChildNote = (parentId) => {
        const parent = filesRef.current.find((f) => f.id === parentId);
        if (!parent)
            return;
        void handleCreateFile('note', companionFolderForParent(parent));
    };
    const handleCreateChildPage = async (parentFileId, title) => {
        if (!window.daedalus)
            return null;
        const parent = filesRef.current.find((f) => f.id === parentFileId);
        if (!parent)
            return null;
        const folder = companionFolderForParent(parent);
        const name = `${title}.md`;
        try {
            const created = (await window.daedalus.createFile('note', name, folder));
            const next = (await window.daedalus.listFiles());
            adoptDiskFilesRef.current(next);
            return created.id;
        }
        catch {
            return null;
        }
    };
    const handleCopyNotePath = async (rel) => {
        if (!window.daedalus)
            return;
        await window.daedalus.writeClipboard(rel);
    };
    const handleOpenNoteInSplit = (fileId) => {
        setLayout((prev) => {
            const split = splitEditorLayout(prev);
            const next = openFileInLayout(split, fileId, 'split');
            layoutRef.current = next;
            return next;
        });
    };
    const tagNewLibraryItem = async (fileId, projectFolder) => {
        if (!window.daedalus || !projectFolder)
            return;
        await window.daedalus.setFileProject(fileId, projectFolder);
    };
    const handleCreateFolder = async (name, parent = FILES_FOLDER) => {
        if (!window.daedalus)
            return null;
        const folder = parent || FILES_FOLDER;
        try {
            const next = (await window.daedalus.createFolder(name, folder));
            const created = next.find((file) => file.type === 'folder' && file.folder === folder && file.name === name);
            if (created)
                await tagNewLibraryItem(created.id, activeLibraryProject());
            const listed = (await window.daedalus.listFiles());
            adoptDiskFilesRef.current(listed);
            return created?.id ?? null;
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not create that folder');
            return null;
        }
    };
    const handleCreatePlainFile = async (name, parent = FILES_FOLDER) => {
        if (!window.daedalus)
            return null;
        try {
            const created = (await window.daedalus.createPlainFile(name, parent || FILES_FOLDER));
            await tagNewLibraryItem(created.id, activeLibraryProject());
            let next = (await window.daedalus.listFiles());
            const cleared = await clearHomePending(next);
            if (cleared)
                next = cleared;
            adoptDiskFilesRef.current(next);
            setLayout((prev) => {
                const opened = openFileInLayout(prev, created.id);
                layoutRef.current = opened;
                return opened;
            });
            return { id: created.id, name: created.name };
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not create that file');
            return null;
        }
    };
    const handleImport = async (kind, parent, projectFolder) => {
        if (!window.daedalus)
            return;
        const dest = parent && (parent === FILES_FOLDER || parent.startsWith(`${FILES_FOLDER}/`))
            ? parent
            : FILES_FOLDER;
        try {
            const before = new Set(filesRef.current.map((file) => file.id));
            const next = (await window.daedalus.importFiles(kind, dest));
            const tag = projectFolder === undefined ? activeLibraryProject() : projectFolder;
            if (tag) {
                const added = next.filter((file) => !before.has(file.id) &&
                    file.folder === dest &&
                    (file.type === 'file' || file.type === 'folder'));
                for (const file of added) {
                    await window.daedalus.setFileProject(file.id, tag);
                }
                adoptDiskFilesRef.current((await window.daedalus.listFiles()));
                return;
            }
            adoptDiskFilesRef.current(next);
        }
        catch (error) {
            window.alert(error instanceof Error ? error.message : 'Could not add that');
        }
    };
    const handleDeleteFile = async (fileId) => {
        if (!window.daedalus)
            return;
        const target = files.find((file) => file.id === fileId);
        if (!target)
            return;
        const remaining = files.filter((file) => file.id !== fileId);
        if (remaining.length === 0)
            return;
        const doomed = idsInside(files, target);
        const taggedProject = userProjects(files).find((project) => project.id === fileId);
        if (taggedProject) {
            const message = `Delete “${taggedProject.name}”? Notes, chats, and files stay in your library. Only the project is removed.`;
            if (!window.confirm(message))
                return;
            const next = (await window.daedalus.deleteTaggedProject(fileId));
            adoptDiskFilesRef.current(next);
            const tabId = userProjectTabId(taggedProject.folder);
            const meta = readWorkspaceMetadata();
            if (meta) {
                const folders = userProjects(next).map((project) => project.folder);
                const prior = projectsUiConfigOf(meta, folders);
                updateProjectsConfig({
                    order: prior.order.filter((item) => item !== taggedProject.folder),
                    active: prior.active === taggedProject.folder ? null : prior.active,
                });
            }
            setLayout((prev) => {
                let layoutNext = prev;
                for (const id of [tabId, ...doomed]) {
                    if (layoutNext.split?.tabs.includes(id)) {
                        layoutNext = closeFileInLayout(layoutNext, 'split', id);
                    }
                    if (layoutNext.main.tabs.includes(id)) {
                        layoutNext = closeFileInLayout(layoutNext, 'main', id);
                    }
                }
                layoutRef.current = layoutNext;
                return layoutNext;
            });
            return;
        }
        const next = (await window.daedalus.deleteFile(fileId));
        adoptDiskFilesRef.current(next);
        const doomedSet = new Set(doomed);
        setLayout((prev) => {
            let layoutNext = prev;
            for (const id of doomedSet) {
                if (layoutNext.split?.tabs.includes(id)) {
                    layoutNext = closeFileInLayout(layoutNext, 'split', id);
                }
                if (layoutNext.main.tabs.includes(id)) {
                    layoutNext = closeFileInLayout(layoutNext, 'main', id);
                }
            }
            return layoutNext;
        });
    };
    const buildSourceChips = (contextNoteIds, urlSourceChips = []) => {
        const localChips = contextNoteIds.map((noteId) => {
            const note = files.find((f) => f.id === noteId);
            return {
                id: `local-${noteId}`,
                kind: 'local',
                label: note?.name.replace(/\.md$/, '') || noteId,
                localFileId: noteId,
            };
        });
        return [...localChips, ...urlSourceChips];
    };
    const handleSendMessage = async (chatFileId, userText, modelId, contextNoteIds, _urlSourceChips = [], attachments = [], rewindBeforeMessageId, literatureScopes, quotes = []) => {
        if (!window.daedalus)
            return;
        const liveFiles = filesRef.current;
        if (rewindBeforeMessageId) {
            setFiles((prev) => prev.map((f) => {
                if (f.id !== chatFileId)
                    return f;
                const thread = f.messages ?? [];
                const index = thread.findIndex((message) => message.id === rewindBeforeMessageId);
                if (index < 0)
                    return f;
                const next = { ...f, messages: thread.slice(0, index) };
                if (f.chatMode === 'literature') {
                    next.literature = {
                        phase: 'idle',
                        researchQuestion: '',
                        pendingSources: [],
                        approvedSources: [],
                        scopes: f.literature?.scopes ?? [],
                    };
                }
                return next;
            }));
        }
        const chatFile = liveFiles.find((f) => f.id === chatFileId);
        const mode = chatFile?.chatMode ?? 'agent';
        const contextSummary = contextNoteIds
            .map((id) => {
            const note = liveFiles.find((f) => f.id === id);
            if (!note?.blocks?.length)
                return '';
            return `${note.name}:\n${note.blocks
                .slice(0, 6)
                .map((b) => b.content)
                .join('\n')}`;
        })
            .filter(Boolean)
            .join('\n\n');
        const attachmentSummary = attachments.map((a) => `${a.kind}: ${a.name}`).join(', ');
        const result = (await window.daedalus.chatSend({
            chatId: chatFileId,
            mode,
            userText,
            modelId,
            contextSummary: [contextSummary, attachmentSummary].filter(Boolean).join('\n'),
            contextNoteIds,
            attachments,
            quotes,
            literatureAction: 'message',
            rewindBeforeMessageId,
            literatureScopes: mode === 'literature' ? literatureScopes ?? chatFile?.literature?.scopes ?? [] : undefined,
        }));
        if (result.files)
            adoptDiskFilesRef.current(result.files);
        if (result.noteId) {
            setLayout((prev) => openNoteBesideLayout(prev, chatFileId, result.noteId));
        }
    };
    const handleChangeChatMode = (chatFileId, mode) => {
        if (chatFileId === HOME_CHAT_ID) {
            setHomeMode(mode);
            return;
        }
        const chat = files.find((f) => f.id === chatFileId);
        if (!chat || !window.daedalus)
            return;
        const next = {
            ...chat,
            chatMode: mode,
            literature: mode === 'literature'
                ? chat.literature ?? {
                    phase: 'idle',
                    researchQuestion: '',
                    pendingSources: [],
                    approvedSources: [],
                }
                : chat.literature,
        };
        setFiles((prev) => prev.map((f) => (f.id === chatFileId ? next : f)));
        void window.daedalus.writeChat(chatFileId, {
            schema: 'daedalus.chat.v1',
            file: chat.name,
            selectedModel: next.selectedModel,
            chatMode: mode,
            literature: next.literature,
            messages: next.messages ?? [],
        });
    };
    const handleChangeLiteratureScopes = (chatFileId, scopes) => {
        if (chatFileId === HOME_CHAT_ID) {
            setHomeScopes(scopes);
            return;
        }
        const chat = filesRef.current.find((f) => f.id === chatFileId);
        if (!chat || !window.daedalus)
            return;
        const literature = {
            phase: chat.literature?.phase ?? 'idle',
            researchQuestion: chat.literature?.researchQuestion ?? '',
            pendingSources: chat.literature?.pendingSources ?? [],
            approvedSources: chat.literature?.approvedSources ?? [],
            linkedReviewNoteId: chat.literature?.linkedReviewNoteId,
            scopes,
        };
        const next = { ...chat, literature };
        setFiles((prev) => prev.map((f) => (f.id === chatFileId ? next : f)));
        void window.daedalus.writeChat(chatFileId, {
            schema: 'daedalus.chat.v1',
            file: chat.name,
            selectedModel: next.selectedModel,
            chatMode: next.chatMode ?? 'literature',
            literature,
            messages: next.messages ?? [],
        });
    };
    const handleTogglePendingSource = async (chatFileId, sourceId) => {
        if (!window.daedalus)
            return;
        const next = (await window.daedalus.literatureToggle(chatFileId, sourceId));
        adoptDiskFilesRef.current(next);
    };
    const handleApproveLiteratureSources = async (chatFileId) => {
        if (!window.daedalus)
            return;
        const chat = files.find((f) => f.id === chatFileId);
        const modelId = chat?.selectedModel || availableModels[0]?.id || DEFAULT_MODEL_ID;
        const result = (await window.daedalus.chatSend({
            chatId: chatFileId,
            mode: 'literature',
            userText: chat?.literature?.researchQuestion || '',
            modelId,
            literatureAction: 'approve',
        }));
        if (result.files)
            adoptDiskFilesRef.current(result.files);
        if (result.noteId) {
            setLayout((prev) => openNoteBesideLayout(prev, chatFileId, result.noteId));
        }
    };
    const handleSaveClaimFromPaper = async (noteFileId, block) => {
        if (!window.daedalus)
            return;
        const defaultClaim = block.content.slice(0, 280);
        const claim = window.prompt('Save claim to References', defaultClaim) ?? defaultClaim;
        if (!claim.trim())
            return;
        const row = {
            id: `ref-${Date.now()}`,
            claim: claim.trim(),
            paper_title: block.paperTitle || 'Untitled',
            authors: block.paperAuthors || '',
            year: block.paperYear || '',
            url: block.paperUrl?.startsWith('http') ? block.paperUrl : '',
            quote: block.paperAbstract,
            tags: ['literature-review'],
            lit_review_note_id: noteFileId,
            created_at: new Date().toISOString().slice(0, 10),
        };
        const next = (await window.daedalus.saveClaim(row, noteFileId));
        adoptDiskFilesRef.current(next);
        const references = next.find((f) => f.name === 'references.md');
        if (references)
            setLayout((prev) => openFileInLayout(prev, references.id));
    };
    const handleChatWithPaper = async (noteFileId, block) => {
        if (!window.daedalus)
            return;
        const title = `Chat — ${(block.paperTitle || 'Paper').slice(0, 42)}.json`;
        const created = (await window.daedalus.createFile('chat', title, CHATS_FOLDER));
        const context = [
            `Title: ${block.paperTitle}`,
            `Authors: ${block.paperAuthors}`,
            `Year: ${block.paperYear}`,
            `URL: ${block.paperUrl}`,
            `Abstract: ${block.paperAbstract || 'N/A'}`,
        ].join('\n');
        await window.daedalus.writeChat(created.id, {
            schema: 'daedalus.chat.v1',
            file: title,
            selectedModel: availableModels[0]?.id || DEFAULT_MODEL_ID,
            chatMode: 'agent',
            messages: [
                {
                    id: `sys-${Date.now()}`,
                    role: 'system',
                    content: context,
                    timestamp: 'Just now',
                },
                {
                    id: `u-${Date.now()}`,
                    role: 'user',
                    content: `Discuss how "${block.paperTitle}" relates to the literature note.`,
                    timestamp: 'Just now',
                    contextRefs: [noteFileId],
                },
            ],
        });
        const next = (await window.daedalus.listFiles());
        adoptDiskFilesRef.current(next);
        const fresh = next.find((f) => f.id === created.id) ?? created;
        setLayout((prev) => openFileInLayout(prev, fresh.id));
    };
    const handleChangeModel = (chatFileId, modelId) => {
        if (chatFileId === HOME_CHAT_ID) {
            setHomeModelId(modelId);
            return;
        }
        setFiles((prev) => prev.map((f) => (f.id === chatFileId ? { ...f, selectedModel: modelId } : f)));
        pushLog();
    };
    const handleBeginChatFromHome = async (draft) => {
        if (!window.daedalus)
            throw new Error('Open the Polymatica window to start a chat.');
        const count = filesRef.current.filter((file) => file.type === 'chat').length + 1;
        const created = (await window.daedalus.createFile('chat', `AI Thread ${count}.json`, CHATS_FOLDER));
        let next = (await window.daedalus.writeChat(created.id, {
            schema: 'daedalus.chat.v1',
            file: created.name,
            selectedModel: draft.modelId,
            chatMode: draft.mode,
            literature: draft.mode === 'literature'
                ? {
                    phase: 'idle',
                    researchQuestion: '',
                    pendingSources: [],
                    approvedSources: [],
                    scopes: draft.scopes ?? [],
                }
                : undefined,
            messages: [],
        }));
        const cleared = await clearHomePending(next);
        if (cleared)
            next = cleared;
        filesRef.current = next;
        adoptDiskFilesRef.current(next);
        setChatLaunch({
            chatId: created.id,
            text: draft.text,
            modelId: draft.modelId,
            noteIds: draft.noteIds,
            attachments: draft.attachments,
            scopes: draft.scopes,
        });
        setLayout((prev) => openFileInLayout(prev, created.id));
    };
    const handleInsertBlocksIntoNote = (targetNoteId, newBlocks) => {
        const target = files.find((f) => f.id === targetNoteId);
        if (!target)
            return;
        const cloned = newBlocks.map((b, i) => ({
            ...b,
            id: `ins-${Date.now()}-${i}`,
        }));
        const updated = [...(target.blocks || []), ...cloned];
        handleUpdateBlocks(targetNoteId, updated, `Inserted ${cloned.length} AI blocks into ${target.localPath}`);
    };
    const activeFile = files.find((f) => f.id === activeTabId && f.type !== 'folder') ??
        files.find((f) => f.type !== 'folder') ??
        null;
    const allNotes = files.filter((f) => f.type === 'note');
    const workspacePdfs = files.filter(isWorkspacePdf);
    const activeNoteForInsert = activeFile?.type === 'note' ? activeFile : allNotes[0];
    const homeFile = {
        id: HOME_CHAT_ID,
        name: 'Home',
        folder: CHATS_FOLDER,
        type: 'chat',
        extension: '.json',
        icon: '',
        updatedAt: '',
        localPath: '',
        messages: [],
        selectedModel: homeModelId,
        chatMode: homeMode,
        literature: homeMode === 'literature'
            ? {
                phase: 'idle',
                researchQuestion: '',
                pendingSources: [],
                approvedSources: [],
                scopes: homeScopes,
            }
            : undefined,
    };
    const consumeLaunch = (chatId) => {
        if (launchOnce.current.has(chatId))
            return false;
        launchOnce.current.add(chatId);
        return true;
    };
    const handleUpdateSettings = async (next) => {
        setSettings(next);
        if (!window.daedalus)
            return;
        const patch = {};
        for (const p of next.providers) {
            patch[p.envVar] = p.apiKey;
            if (p.endpointEnvVar && p.endpoint)
                patch[p.endpointEnvVar] = p.endpoint;
            if (p.deploymentEnvVar && p.deployment)
                patch[p.deploymentEnvVar] = p.deployment;
            if (p.apiVersionEnvVar && p.apiVersion)
                patch[p.apiVersionEnvVar] = p.apiVersion;
        }
        const result = await window.daedalus.writeEnv(patch);
        setSettings((s) => ({ ...s, providers: result.providers }));
        setConfiguredProviders(result.configured);
    };
    const renderHome = () => (_jsx(AIChatScreen, { file: homeFile, allNotes: allNotes, pdfs: workspacePdfs, activeNoteForInsert: activeNoteForInsert, onSendMessage: handleSendMessage, onChangeModel: handleChangeModel, onChangeLiteratureScopes: handleChangeLiteratureScopes, onInsertBlocksIntoNote: handleInsertBlocksIntoNote, onChangeChatMode: handleChangeChatMode, onTogglePendingSource: handleTogglePendingSource, onApproveLiteratureSources: handleApproveLiteratureSources, onToggleCreatedFile: () => { }, availableModels: availableModels, configuredProviders: configuredProviders, autoFocusInput: true, onCompose: handleBeginChatFromHome }));
    const renderPaneContent = (paneFile) => {
        if (paneFile.type === 'env' || paneFile.type === 'workspace') {
            return _jsx(EnvFileEditor, { file: paneFile, onUpdateText: handleUpdatePlainFile });
        }
        if (paneFile.type === 'folder')
            return null;
        if (paneFile.type === 'file' && paneFile.extension.toLowerCase() === '.pdf') {
            return (_jsx(PdfViewer, { file: paneFile, onSendSelection: (text) => handleSendSelectionToChat(paneFile, text), onSendPdf: (payload) => handleSendPdfToChat(paneFile, payload) }, paneFile.id));
        }
        if (paneFile.type === 'file') {
            return _jsx(ProjectFilePreview, { file: paneFile });
        }
        if (paneFile.type === 'note') {
            const noteWorkspaceMeta = parseWorkspaceMetadata(files.find((f) => f.type === 'workspace')?.textContent);
            return (_jsx(BlockNoteEditor, { file: paneFile, onUpdateBlocks: handleUpdateBlocks, onUpdateTitle: handleUpdateTitle, onUpdateIcon: handleUpdateIcon, onChatWithPaper: handleChatWithPaper, onSaveClaimFromPaper: handleSaveClaimFromPaper, onOpenLinkedFile: (targetId) => handleOpenFile(targetId), onSendToChat: (text) => handleSendSelectionToChat(paneFile, text), onAddNoteToChat: (payload) => handleAddNoteToChat(paneFile, payload), autoFocusTitle: initialFocusId === paneFile.id, onAutoFocusTitle: () => setInitialFocusId((current) => (current === paneFile.id ? null : current)), titleEnterFocusId: titleEnterFocus?.fileId === paneFile.id ? titleEnterFocus.blockId : null, onTitleEnterFocus: (fileId, blockId) => setTitleEnterFocus({ fileId, blockId }), onTitleEnterFocusConsumed: () => setTitleEnterFocus(null), breadcrumbNotes: noteBreadcrumbs(paneFile, allNotes), onOpenBreadcrumb: (id) => handleOpenFile(id), isFavorite: (noteWorkspaceMeta.notes?.favorites ?? []).includes(noteRelPath(paneFile)), onToggleFavorite: () => handleToggleNoteFavorite(noteRelPath(paneFile)), onUpdateCover: (cover) => handleUpdateNoteMeta(paneFile.id, { cover }), onCreateChildPage: handleCreateChildPage, vaultNotes: allNotes }));
        }
        return (_jsx(AIChatScreen, { file: paneFile, allNotes: allNotes, pdfs: workspacePdfs, activeNoteForInsert: activeNoteForInsert, onSendMessage: handleSendMessage, onChangeModel: handleChangeModel, onChangeLiteratureScopes: handleChangeLiteratureScopes, onInsertBlocksIntoNote: handleInsertBlocksIntoNote, onChangeChatMode: handleChangeChatMode, onTogglePendingSource: handleTogglePendingSource, onApproveLiteratureSources: handleApproveLiteratureSources, onToggleCreatedFile: (noteId) => handleOpenCreatedNoteFromChat(noteId, paneFile.id), openBesideNoteId: noteBesideChat(layout, paneFile.id, files), availableModels: availableModels, configuredProviders: configuredProviders, streamBuffer: chatStreams[paneFile.id], autoFocusInput: initialFocusId === paneFile.id, onAutoFocusInput: () => setInitialFocusId((current) => (current === paneFile.id ? null : current)), launch: chatLaunch?.chatId === paneFile.id ? chatLaunch : null, injection: chatInjection?.chatId === paneFile.id ? chatInjection : null, onConsumeInjection: (token) => {
                setChatInjection((current) => (current?.token === token ? null : current));
            }, onConsumeLaunch: consumeLaunch, onLaunchSettled: () => setChatLaunch((current) => (current?.chatId === paneFile.id ? null : current)) }));
    };
    const selectPaneTab = (paneKey, tabId) => {
        if (suppressTabClickRef.current)
            return;
        setLayout((prev) => {
            if (paneKey === 'split' && prev.split?.tabs.includes(tabId)) {
                return { ...prev, split: { ...prev.split, activeTabId: tabId }, focused: 'split' };
            }
            if (paneKey === 'main' && prev.main.tabs.includes(tabId)) {
                return { ...prev, main: { ...prev.main, activeTabId: tabId }, focused: 'main' };
            }
            return prev;
        });
    };
    const applyTabDrop = (drag, drop) => {
        setLayout((prev) => {
            if (drop.type === 'split')
                return splitOffTab(prev, drag.fileId);
            if (drop.type === 'pane') {
                const target = drop.pane === 'split' ? prev.split : prev.main;
                if (!target)
                    return prev;
                return moveTabInLayout(prev, drag.fileId, drag.fromPane, drop.pane, target.tabs.length);
            }
            return moveTabInLayout(prev, drag.fileId, drag.fromPane, drop.pane, drop.index);
        });
    };
    const clearTabDrag = () => {
        stopTabPointerRef.current?.();
        tabDragRef.current = null;
        tabDropRef.current = null;
        document.body.style.cursor = '';
        setTabDrag(null);
        setTabDrop(null);
    };
    const onTabDragStart = (event, paneKey, fileId, fromIndex) => {
        const origin = document.elementFromPoint(event.clientX, event.clientY);
        if (origin?.closest('[data-tab-close]')) {
            event.preventDefault();
            return;
        }
        const pane = paneKey === 'split' ? layout.split : layout.main;
        const tabCanDrag = Boolean(layout.split) || (pane?.tabs.length ?? 0) > 1;
        if (!tabCanDrag) {
            event.preventDefault();
            return;
        }
        clearTabDrag();
        const drag = { fileId, fromPane: paneKey, fromIndex };
        tabDragRef.current = drag;
        setTabDrag(drag);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', `daedalus-tab:${fileId}`);
        event.dataTransfer.setDragImage(event.currentTarget, 24, 16);
        document.body.style.cursor = 'grabbing';
        const onOver = (ev) => {
            const current = tabDragRef.current;
            if (!current)
                return;
            const next = locateTabDrop(ev.clientX, ev.clientY, current, ev.target);
            if (next) {
                ev.preventDefault();
                if (ev.dataTransfer)
                    ev.dataTransfer.dropEffect = 'move';
            }
            if (sameTabDrop(tabDropRef.current, next))
                return;
            tabDropRef.current = next;
            setTabDrop(next);
        };
        const onDrop = (ev) => {
            const current = tabDragRef.current;
            const drop = current ? locateTabDrop(ev.clientX, ev.clientY, current, ev.target) : null;
            if (!current || !drop)
                return;
            ev.preventDefault();
            suppressTabClickRef.current = true;
            window.setTimeout(() => {
                suppressTabClickRef.current = false;
            }, 0);
            applyTabDrop(current, drop);
            clearTabDrag();
        };
        const detach = () => {
            window.removeEventListener('dragover', onOver, true);
            window.removeEventListener('drop', onDrop, true);
            if (stopTabPointerRef.current === detach)
                stopTabPointerRef.current = null;
        };
        stopTabPointerRef.current = detach;
        window.addEventListener('dragover', onOver, true);
        window.addEventListener('drop', onDrop, true);
    };
    const renderHistoryNav = (paneKey) => {
        const pane = paneKey === 'split' ? layout.split : layout.main;
        if (!pane)
            return null;
        const index = Math.max(0, pane.tabs.indexOf(pane.activeTabId));
        const canGoBack = index > 0;
        const canGoForward = index < pane.tabs.length - 1;
        const side = layout.split ? (paneKey === 'split' ? 'right pane' : 'left pane') : '';
        return (_jsxs("div", { className: "flex shrink-0 items-center gap-0.5 border-r border-zinc-200/80 px-2", children: [_jsx("button", { onClick: () => {
                        if (canGoBack)
                            selectPaneTab(paneKey, pane.tabs[index - 1]);
                    }, disabled: !canGoBack, "aria-label": side ? `Previous tab in ${side}` : 'Previous Tab', className: `app-no-drag p-1 rounded-md transition ${canGoBack
                        ? 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer'
                        : 'text-zinc-300 cursor-default'}`, title: "Previous Tab", children: _jsx(ChevronLeft, { className: "w-3.5 h-3.5" }) }), _jsx("button", { onClick: () => {
                        if (canGoForward)
                            selectPaneTab(paneKey, pane.tabs[index + 1]);
                    }, disabled: !canGoForward, "aria-label": side ? `Next tab in ${side}` : 'Next Tab', className: `app-no-drag p-1 rounded-md transition ${canGoForward
                        ? 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer'
                        : 'text-zinc-300 cursor-default'}`, title: "Next Tab", children: _jsx(ChevronRight, { className: "w-3.5 h-3.5" }) })] }));
    };
    const renderTabStrip = (paneKey) => {
        const pane = paneKey === 'split' ? layout.split : layout.main;
        if (!pane)
            return null;
        const isFocused = !layout.split || layout.focused === paneKey;
        const canClose = pane.tabs.length > 0;
        const tabCanDrag = Boolean(layout.split) || pane.tabs.length > 1;
        const markerIndex = tabDrop?.type === 'tab' && tabDrop.pane === paneKey
            ? tabDrop.index
            : tabDrop?.type === 'pane' && tabDrop.pane === paneKey
                ? pane.tabs.length
                : null;
        const receiving = tabDrag != null &&
            tabDrag.fromPane !== paneKey &&
            (markerIndex != null || (tabDrop?.type === 'pane' && tabDrop.pane === paneKey));
        return (_jsxs("div", { role: "tablist", "aria-label": layout.split ? (paneKey === 'split' ? 'Right pane' : 'Left pane') : 'Open tabs', "data-tab-strip": paneKey, "data-tab-count": pane.tabs.length, className: `app-no-drag flex h-full min-w-0 flex-1 items-stretch overflow-x-auto no-scrollbar ${receiving ? 'bg-indigo-50/90' : ''}`, children: [pane.tabs.map((tabId, index) => {
                    const active = tabId === pane.activeTabId;
                    const launcher = isNewTab(tabId);
                    const projectTabFolder = parseUserProjectTabId(tabId);
                    const tabFile = launcher
                        ? undefined
                        : projectTabFolder
                            ? undefined
                            : files.find((f) => f.id === tabId);
                    if (!tabFile && !launcher && !projectTabFolder)
                        return null;
                    const projectTab = projectTabFolder &&
                        userProjects(files).find((project) => project.folder === projectTabFolder);
                    const isChat = tabFile?.type === 'chat';
                    const dragging = tabDrag?.fileId === tabId && tabDrag.fromPane === paneKey;
                    const showBefore = markerIndex === index;
                    const showAfter = markerIndex === pane.tabs.length && index === pane.tabs.length - 1;
                    return (_jsxs("div", { role: "tab", "aria-selected": active, "aria-grabbed": dragging, "data-tab-id": tabId, "data-tab-pane": paneKey, "data-tab-index": index, draggable: tabCanDrag, title: tabCanDrag ? 'Drag to move' : undefined, onClick: () => selectPaneTab(paneKey, tabId), onDragStart: (e) => onTabDragStart(e, paneKey, tabId, index), onDragEnd: clearTabDrag, onMouseDown: (e) => {
                            if (e.button === 1 && canClose) {
                                handleCloseTab(paneKey, tabId, e);
                            }
                        }, className: `app-no-drag group relative inline-flex items-center justify-between gap-2.5 px-3.5 h-full text-xs transition-colors border-r border-zinc-200/80 shrink-0 min-w-[120px] max-w-[210px] ${tabCanDrag ? 'cursor-grab' : 'cursor-pointer'} ${dragging ? 'opacity-40' : ''} ${showBefore
                            ? 'shadow-[inset_2px_0_0_#6366f1]'
                            : showAfter
                                ? 'shadow-[inset_-2px_0_0_#6366f1]'
                                : ''} ${active && isFocused
                            ? 'bg-white text-zinc-900 font-medium'
                            : active
                                ? 'bg-zinc-50 text-zinc-700 font-medium'
                                : 'bg-transparent text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-800'}`, children: [_jsxs("div", { className: "flex items-center gap-2 min-w-0", children: [launcher ? (_jsx(Plus, { className: "w-3.5 h-3.5 text-zinc-400 shrink-0" })) : projectTab ? (projectTab.emoji ? (_jsx("span", { className: "shrink-0 text-sm leading-none", children: projectTab.emoji })) : (_jsx(FileText, { className: "w-3.5 h-3.5 text-indigo-500 shrink-0" }))) : tabFile?.icon ? (_jsx("span", { className: "shrink-0 text-sm leading-none", children: tabFile.icon })) : isChat ? (_jsx(FileJson, { className: "w-3.5 h-3.5 text-amber-600 shrink-0" })) : (_jsx(FileText, { className: "w-3.5 h-3.5 text-zinc-400 shrink-0" })), _jsx("span", { className: "truncate", children: launcher
                                            ? 'New Tab'
                                            : projectTab
                                                ? projectTab.name
                                                : tabFile.name.replace(/\.(md|json)$/, '') })] }), canClose && (_jsx("button", { "data-tab-close": true, draggable: false, onClick: (e) => handleCloseTab(paneKey, tabId, e), className: `p-0.5 rounded hover:bg-zinc-200/80 hover:text-rose-600 transition cursor-pointer shrink-0 ${active
                                    ? 'opacity-60 group-hover:opacity-100'
                                    : 'opacity-0 group-hover:opacity-100'}`, title: "Close Tab (\u2318W)", children: _jsx(X, { className: "w-3 h-3" }) }))] }, tabId));
                }), _jsx("button", { onClick: () => setLayout((prev) => {
                        const next = openNewTab(prev, paneKey);
                        layoutRef.current = next;
                        return next;
                    }), className: "app-no-drag px-2.5 h-full flex items-center justify-center hover:bg-zinc-200/60 text-zinc-500 hover:text-zinc-800 cursor-pointer shrink-0 transition", title: "New Tab (\u2318T)", "aria-label": "New Tab", children: _jsx(Plus, { className: "w-3.5 h-3.5" }) })] }));
    };
    const workspacePdfs = files.filter(isWorkspacePdf).sort((a, b) => a.name.localeCompare(b.name));
    const renderLauncher = (paneKey, launcherId) => (_jsx(NewTabLauncher, { pdfs: workspacePdfs, onCreateNote: () => handleLauncherNote(paneKey, launcherId), onCreateChat: (mode) => handleLauncherChat(mode, paneKey, launcherId), onOpenPdf: (file) => handleLauncherOpenPdf(paneKey, launcherId, file.id), onAddPdf: () => handleLauncherAddPdf(paneKey, launcherId) }));
    const renderEditorGroup = (paneKey, file) => {
        const pane = paneKey === 'split' ? layout.split : layout.main;
        const launcherId = pane && isNewTab(pane.activeTabId) ? pane.activeTabId : null;
        const projectTabId = pane && isUserProjectTab(pane.activeTabId) ? pane.activeTabId : null;
        const paneDrop = tabDrop?.type === 'pane' && tabDrop.pane === paneKey;
        return (_jsx("div", { "data-pane": paneKey, "data-tab-drop-zone": paneKey, className: `flex h-full min-h-0 min-w-0 flex-1 flex-col ${paneDrop ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-400/80' : ''}`, onMouseDown: () => setLayout((prev) => (prev.focused === paneKey ? prev : { ...prev, focused: paneKey })), children: _jsx("div", { className: "flex min-h-0 flex-1 flex-col", children: projectTabId
                    ? renderProjectPane(projectTabId)
                    : file
                        ? renderPaneContent(file)
                        : launcherId
                            ? renderLauncher(paneKey, launcherId)
                            : null }) }));
    };
    const renderProjectPane = (tabId) => {
        const folder = parseUserProjectTabId(tabId);
        if (!folder)
            return null;
        const project = userProjects(files).find((item) => item.folder === folder);
        if (!project)
            return null;
        return (_jsx(ProjectHome, { projectFolder: folder, project: project, files: files, onOpenFile: handleOpenFile, onCreateNote: () => void handleCreateFile('note'), onCreateChat: () => void handleCreateFile('chat'), onImportFile: () => void handleImport('file', FILES_FOLDER, folder), onImportFolder: () => void handleImport('folder', FILES_FOLDER, folder), onRename: (name) => {
                void window.daedalus
                    ?.renameTaggedProject(project.id, name)
                    .then(() => window.daedalus?.listFiles())
                    .then((next) => {
                    if (next)
                        adoptDiskFilesRef.current(next);
                });
            }, onUpdateDescription: (description) => {
                void window.daedalus
                    ?.updateProjectMarker(project.id, { description })
                    .then((next) => adoptDiskFilesRef.current(next));
            }, onUpdateEmoji: (emoji) => {
                void window.daedalus
                    ?.updateProjectMarker(project.id, { emoji })
                    .then((next) => adoptDiskFilesRef.current(next));
            }, onDelete: () => void handleDeleteFile(project.id) }));
    };
    const renderMainWorkspace = () => {
        const showHomeScreen = layout.main.tabs.length === 0 && !layout.split;
        const leftProjectTab = parseUserProjectTabId(layout.main.activeTabId);
        const leftLauncherId = isNewTab(layout.main.activeTabId) ? layout.main.activeTabId : null;
        const leftFile = files.find((f) => f.id === layout.main.activeTabId) ??
            (showHomeScreen || leftLauncherId || leftProjectTab ? undefined : activeFile);
        const rightPane = layout.split;
        const rightLauncherId = rightPane && isNewTab(rightPane.activeTabId) ? rightPane.activeTabId : null;
        const rightProjectTab = rightPane ? parseUserProjectTabId(rightPane.activeTabId) : null;
        const rightFile = rightPane
            ? files.find((f) => f.id === rightPane.activeTabId)
            : undefined;
        const splitOpen = Boolean(layout.split && (rightFile || rightLauncherId || rightProjectTab));
        const canSplitOff = tabDrag != null && layout.main.tabs.length > 1 && !splitOpen;
        const mainDrop = tabDrop?.type === 'pane' && tabDrop.pane === 'main';
        const leftBody = leftLauncherId
            ? renderLauncher('main', leftLauncherId)
            : leftProjectTab
                ? renderProjectPane(layout.main.activeTabId)
                : leftFile
                    ? renderPaneContent(leftFile)
                    : showHomeScreen
                        ? renderHome()
                        : null;
        return (_jsxs("div", { "data-editor-surface": true, className: "relative flex min-h-0 min-w-0 flex-1", children: [_jsx("div", { "data-pane": "main", "data-tab-drop-zone": "main", style: splitOpen ? { width: `${splitLeftRatio * 100}%` } : undefined, className: `flex h-full min-h-0 min-w-0 flex-col ${splitOpen ? 'border-r border-zinc-200/80' : 'flex-1'} ${mainDrop ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-400/80' : ''}`, onMouseDown: () => setLayout((prev) => (prev.focused === 'main' ? prev : { ...prev, focused: 'main' })), children: _jsx("div", { className: "flex min-h-0 flex-1 flex-col", children: leftBody }) }), splitOpen && (_jsx("div", { onMouseDown: () => setIsResizingSplit(true), className: "w-1 shrink-0 cursor-col-resize bg-zinc-100 hover:bg-indigo-400/60 transition-colors", title: "Drag to resize split" })), splitOpen && (_jsx("div", { className: "flex min-h-0 min-w-0 flex-1 flex-col", children: renderEditorGroup('split', rightFile) })), canSplitOff && (_jsx("div", { "data-tab-drop-zone": "new-pane", style: { width: SPLIT_EDGE_PX }, className: `absolute inset-y-0 right-0 z-20 flex items-center justify-center border-l ${tabDrop?.type === 'split'
                        ? 'border-indigo-400 bg-indigo-500/20'
                        : 'border-indigo-200/70 bg-indigo-500/[0.07]'}`, children: _jsx("span", { className: "pointer-events-none rounded-md bg-white/95 px-2 py-1 text-[11px] font-medium text-indigo-700 shadow-sm ring-1 ring-indigo-200", children: "New pane" }) }))] }));
    };
    const handleLogout = () => {
        setProjectError(null);
        void window.daedalus?.closeProject();
    };
    if (gate === 'loading') {
        return (_jsx("div", { className: "relative h-screen w-screen bg-white", children: _jsx("div", { className: "app-drag-region absolute inset-x-0 top-0 h-10" }) }));
    }
    if (gate === 'projects') {
        return (_jsx(WelcomeScreen, { projects: projects, defaultDirectory: defaultDirectory, error: projectError, onOpenProject: async (root) => {
                setProjectError(null);
                await enterProject(root);
            }, onCreateProject: async (name, directory) => {
                setProjectError(null);
                if (!window.daedalus) {
                    throw new Error('Open the Polymatica window to choose a folder.');
                }
                await window.daedalus.createProject(name, directory);
            }, onPickFolder: async () => {
                setProjectError(null);
                if (!window.daedalus) {
                    throw new Error('Open the Polymatica window to choose a folder.');
                }
                await window.daedalus.pickProject();
            }, onChooseDirectory: async () => {
                if (!window.daedalus) {
                    throw new Error('Open the Polymatica window to choose a folder.');
                }
                return window.daedalus.chooseDirectory();
            }, onRefresh: async () => {
                if (!window.daedalus)
                    return;
                const state = await window.daedalus.projectState();
                setProjects(state.projects);
                setDefaultDirectory(state.defaultDirectory);
            }, onRemoveProject: async (root) => {
                if (!window.daedalus) {
                    throw new Error('Open the Polymatica window to remove a workspace from the list.');
                }
                const state = await window.daedalus.forgetProject(root);
                setProjects(state.projects);
                setDefaultDirectory(state.defaultDirectory);
            } }));
    }
    const workspaceMeta = parseWorkspaceMetadata(files.find((file) => file.type === 'workspace')?.textContent);
    const activeWorkspace = workspaceMeta.workspaces.find((item) => item.id === workspaceMeta.activeId) ??
        workspaceMeta.workspaces[0];
    const taggedProjects = userProjects(files);
    const projectsUi = projectsUiConfigOf(workspaceMeta, taggedProjects.map((project) => project.folder));
    return (_jsxs("div", { className: "h-screen w-screen flex flex-col bg-white text-zinc-900 overflow-hidden select-none", children: [_jsxs("header", { className: "app-drag-region relative z-40 h-10 shrink-0 bg-zinc-100/90 flex items-stretch", children: [_jsxs("div", { style: sidebarOpen
                            ? { width: sidebarWidth }
                            : undefined, className: `relative flex items-center justify-between px-3 shrink-0 border-r border-zinc-200/80 ${isResizingSidebar ? '' : 'transition-colors'} ${sidebarOpen
                            ? 'bg-zinc-100/70'
                            : 'border-b border-zinc-200'}`, children: [_jsxs("div", { className: "flex items-center gap-2.5", children: [typeof window !== 'undefined' &&
                                        (window.electronAPI
                                            ?.isElectron ||
                                            navigator.userAgent.includes('Electron')) ? (
                                    /* Native macOS traffic lights occupy this inset area */
                                    _jsx("div", { className: "w-14 shrink-0" })) : (_jsxs("div", { className: "flex items-center gap-2 mr-1", children: [_jsx("span", { className: "w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E] inline-block" }), _jsx("span", { className: "w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123] inline-block" }), _jsx("span", { className: "w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29] inline-block" })] })), _jsx("button", { onClick: () => setSidebarOpen((v) => !v), className: `app-no-drag p-1 rounded-md text-xs transition cursor-pointer ${sidebarOpen
                                            ? 'text-zinc-700 hover:bg-zinc-200/70'
                                            : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800'}`, title: "Toggle Sidebar", children: _jsx(PanelLeft, { className: "w-4 h-4" }) })] }), _jsxs("div", { className: "flex items-center gap-0.5 ml-2", children: [_jsxs("button", { type: "button", onClick: () => handleCreateFile('note'), onMouseEnter: (e) => {
                                            const el = e.currentTarget;
                                            let dragAncestor = false;
                                            let node = el.parentElement;
                                            while (node) {
                                                if (getComputedStyle(node).getPropertyValue('-webkit-app-region') === 'drag') {
                                                    dragAncestor = true;
                                                    break;
                                                }
                                                node = node.parentElement;
                                            }
                                            // #region agent log
                                            fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '182c9d' }, body: JSON.stringify({ sessionId: '182c9d', runId: 'pre-fix', hypothesisId: 'A', location: 'App.tsx:new-note-hover', message: 'header note button hover', data: { title: el.title, region: getComputedStyle(el).getPropertyValue('-webkit-app-region'), dragAncestor, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }, timestamp: Date.now() }) }).catch(() => { });
                                            // #endregion
                                            const tip = el.querySelector('[data-shortcut-tip]');
                                            // #region agent log
                                            fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '182c9d' }, body: JSON.stringify({ sessionId: '182c9d', runId: 'post-fix', hypothesisId: 'A', location: 'App.tsx:new-note-tip', message: 'custom note tooltip', data: { present: Boolean(tip), opacity: tip ? getComputedStyle(tip).opacity : null, text: tip?.textContent ?? null }, timestamp: Date.now() }) }).catch(() => { });
                                            // #endregion
                                        }, className: "group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition cursor-pointer", "aria-label": "New Note (\u2318N)", children: [_jsx(SquarePen, { className: "w-3.5 h-3.5" }), _jsx(ShortcutTip, { label: "New Note (\u2318N)" })] }), _jsxs("button", { type: "button", onClick: () => handleCreateFile('chat'), onMouseEnter: (e) => {
                                            const el = e.currentTarget;
                                            let dragAncestor = false;
                                            let node = el.parentElement;
                                            while (node) {
                                                if (getComputedStyle(node).getPropertyValue('-webkit-app-region') === 'drag') {
                                                    dragAncestor = true;
                                                    break;
                                                }
                                                node = node.parentElement;
                                            }
                                            // #region agent log
                                            fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '182c9d' }, body: JSON.stringify({ sessionId: '182c9d', runId: 'pre-fix', hypothesisId: 'B', location: 'App.tsx:new-chat-hover', message: 'header chat button hover', data: { title: el.title, region: getComputedStyle(el).getPropertyValue('-webkit-app-region'), dragAncestor, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }, timestamp: Date.now() }) }).catch(() => { });
                                            // #endregion
                                            const tip = el.querySelector('[data-shortcut-tip]');
                                            // #region agent log
                                            fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '182c9d' }, body: JSON.stringify({ sessionId: '182c9d', runId: 'post-fix', hypothesisId: 'B', location: 'App.tsx:new-chat-tip', message: 'custom chat tooltip', data: { present: Boolean(tip), opacity: tip ? getComputedStyle(tip).opacity : null, text: tip?.textContent ?? null }, timestamp: Date.now() }) }).catch(() => { });
                                            // #endregion
                                        }, className: "group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition cursor-pointer", "aria-label": "New Chat (\u2318\u21E7N)", children: [_jsx(MessageSquarePlus, { className: "w-3.5 h-3.5" }), _jsx(ShortcutTip, { label: "New Chat (\u2318\u21E7N)" })] })] }), sidebarOpen && (_jsx("div", { onMouseDown: handleStartResizeSidebar, onDoubleClick: handleResetSidebarWidth, title: "Drag to resize sidebar (double-click to reset)", className: "app-no-drag group/resizer absolute top-0 -right-1 bottom-0 w-2 cursor-col-resize z-30 flex justify-center", children: _jsx("div", { className: `w-[2px] h-full transition-colors ${isResizingSidebar
                                        ? 'bg-indigo-500'
                                        : 'bg-transparent group-hover/resizer:bg-indigo-400/70'}` }) }))] }), _jsx("div", { className: "flex min-w-0 flex-1 items-stretch border-b border-zinc-200", onDoubleClick: handleTabBarDoubleClick, children: layout.split ? (_jsxs(_Fragment, { children: [_jsxs("div", { style: { width: `${splitLeftRatio * 100}%` }, className: "flex min-w-0 items-stretch border-r border-zinc-200/80", children: [renderHistoryNav('main'), renderTabStrip('main')] }), _jsx("div", { "data-no-window-zoom": true, onMouseDown: () => setIsResizingSplit(true), className: "w-1 shrink-0 cursor-col-resize bg-zinc-100 hover:bg-indigo-400/60 transition-colors", title: "Drag to resize split" }), _jsxs("div", { className: "flex min-w-0 flex-1 items-stretch", children: [renderHistoryNav('split'), renderTabStrip('split')] })] })) : (_jsxs(_Fragment, { children: [renderHistoryNav('main'), renderTabStrip('main'), _jsx("div", { className: "app-no-drag flex shrink-0 items-center bg-zinc-100/90 px-1.5", children: _jsx("button", { type: "button", onClick: () => setLayout((prev) => splitEditorLayout(prev)), "aria-label": "Split Editor Right", title: "Split Editor Right (\u2318\\)", className: "flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-800", children: _jsx(Columns2, { className: "h-4 w-4" }) }) })] })) })] }), _jsxs("div", { className: "flex-1 flex min-h-0", children: [sidebarOpen && (_jsx(FileSidebar, { isSettingsOpen: settingsOpen, onOpenSettings: handleOpenSettings, width: sidebarWidth, isResizing: isResizingSidebar, onResizeStart: handleStartResizeSidebar, onResizeReset: handleResetSidebarWidth, workspaceName: activeWorkspace.name, workspacePath: projects.find((project) => project.root === projectRoot)?.displayPath ?? projectRoot, activeProject: projectsUi.active, projectsOrder: projectsUi.order, onSelectProject: (folder) => updateProjectsConfig({ active: folder }), onReorderProjects: (order) => updateProjectsConfig({ order }), onOpenProjectTab: handleOpenProjectTab, files: files, activeFileId: activeTabId, searchQuery: searchQuery, onSearchChange: setSearchQuery, onOpenFile: handleOpenFile, onCreateFile: handleCreateFile, onCreateProject: handleCreateProject, onTagFile: handleTagFile, onCreateFolder: handleCreateFolder, onCreatePlainFile: handleCreatePlainFile, onImport: handleImport, onOpenApiKeyModal: handleOpenSettings, onRenameFile: handleUpdateTitle, onDuplicateFile: handleDuplicateFile, onDeleteFile: handleDeleteFile, onUpdateFileText: handleUpdatePlainFile, onCommitMetadata: commitWorkspaceMetadata, onUpdateSidebar: updateSidebarConfig, onLogout: handleLogout, notesFavorites: workspaceMeta.notes?.favorites ?? [], notesExpanded: workspaceMeta.notes?.expanded ?? [], onToggleNoteFavorite: handleToggleNoteFavorite, onToggleNoteExpanded: handleToggleNoteExpanded, onNestNote: handleNestNote, onNoteReorder: handleNoteReorder, onCreateChildNote: handleCreateChildNote, onCopyNotePath: handleCopyNotePath, onOpenNoteInSplit: handleOpenNoteInSplit, modulesCollapsed: modulesCollapsed, onModulesCollapsedChange: setModulesCollapsed, expandedFolders: expandedFolders, onExpandedFoldersChange: setExpandedFolders })), _jsx("div", { className: "flex-1 flex flex-col min-w-0", children: _jsx("div", { className: "flex-1 min-h-0 flex flex-col", children: renderMainWorkspace() }) })] }), settingsOpen && (_jsx(SettingsPage, { settings: settings, onUpdateSettings: handleUpdateSettings, workspaceName: activeWorkspace.name, workspaceEmoji: activeWorkspace.emoji, onUpdateWorkspace: updateActiveWorkspace, onCloseSettings: () => setSettingsOpen(false) }))] }));
}
export default App;
