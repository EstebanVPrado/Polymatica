import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Columns2,
  PanelLeft,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  SquarePen,
  FileJson,
  FileText,
} from 'lucide-react';
import {
  attachmentDetail,
  ChatAttachment,
  ChatMessage,
  ChatQuote,
  ChatMode,
  LiteratureScope,
  CHATS_FOLDER,
  INITIAL_LLM_PROVIDERS,
  NOTES_FOLDER,
  NoteBlock,
  ReferenceRecord,
  SourceChip,
  normalizeSidebarConfig,
  parseWorkspaceMetadata,
  serializeWorkspaceMetadata,
  sidebarConfigOf,
  type WorkspaceMetadata,
  workspaceStoresSidebarOrder,
  PROJECT_MARKER,
  idsAfterFolderRename,
  relativePathOf,
  userProjects,
  ProjectState,
  ProjectSummary,
  WorkspaceFile,
  type SidebarConfig,
} from '@shared/types';
import { DEFAULT_MODEL_ID, modelsForConfiguredProviders, type ModelOption } from '@shared/models';
import { noteBlocksMatch } from '@shared/markdown';
import { FileSidebar, readLegacySidebarModuleOrder } from './components/FileSidebar';
import { BlockNoteEditor } from './components/BlockNoteEditor';
import { EnvFileEditor } from './components/EnvFileEditor';
import {
  AIChatScreen,
  type ChatComposeDraft,
  type ChatComposeInjection,
  type ChatLaunch,
} from './components/AIChatScreen';
import { ProjectFilePreview } from './components/ProjectFilePreview';
import { PdfViewer } from './components/PdfViewer';
import { SettingsPage, WorkspaceSettings } from './components/SettingsPage';
import { WelcomeScreen } from './components/LoginScreen';

const HOME_CHAT_ID = '__home__';

function workspaceIsNew(fileList: WorkspaceFile[]): boolean {
  const raw = fileList.find((file) => file.type === 'workspace')?.textContent;
  return parseWorkspaceMetadata(raw).homePending === true;
}

const DEFAULT_SIDEBAR_WIDTH = 240;
const DEFAULT_SPLIT_LEFT_RATIO = 0.52;
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 440;
type PaneKey = 'main' | 'split';

interface EditorPane {
  tabs: string[];
  activeTabId: string;
}

interface WorkspaceLayout {
  /** Left pane, and the only pane when the workspace is not split. */
  main: EditorPane;
  /** Right pane. Null while the workstation is a single pane. */
  split: EditorPane | null;
  focused: PaneKey;
}

function replaceFileId(layout: WorkspaceLayout, fromId: string, toId: string): WorkspaceLayout {
  if (fromId === toId) return layout;
  const swap = (pane: EditorPane): EditorPane => ({
    tabs: pane.tabs.map((id) => (id === fromId ? toId : id)),
    activeTabId: pane.activeTabId === fromId ? toId : pane.activeTabId,
  });
  return {
    ...layout,
    main: swap(layout.main),
    split: layout.split ? swap(layout.split) : null,
  };
}

function uniqueSiblingName(
  files: WorkspaceFile[],
  folder: string,
  desiredName: string,
  currentId?: string
): string {
  const used = new Set(
    files.filter((file) => file.folder === folder && file.id !== currentId).map((file) => file.name)
  );
  if (!used.has(desiredName)) return desiredName;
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

function nextNoteName(files: WorkspaceFile[], folder: string): string {
  return uniqueSiblingName(files, folder, 'New note.md');
}

function chatNameForSource(fileName: string): string {
  const stem = fileName.replace(/\.(pdf|md)$/i, '').replace(/[\\/]/g, ' ').trim() || 'Chat';
  const clipped = stem.length > 48 ? stem.slice(0, 48).trim() : stem;
  return `Chat — ${clipped}.json`;
}

/** Join PDF line wraps, and keep blank lines as paragraph breaks. */
function plainSelection(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

/** The file and, when it is a folder, everything stored inside it. */
function idsInside(files: WorkspaceFile[], target: WorkspaceFile): string[] {
  if (target.type !== 'folder') return [target.id];
  const prefix = relativePathOf(target);
  return files
    .filter((file) => {
      const rel = relativePathOf(file);
      return rel === prefix || rel.startsWith(`${prefix}/`);
    })
    .map((file) => file.id);
}

function paneWithFile(pane: EditorPane, fileId: string): EditorPane {
  return {
    tabs: pane.tabs.includes(fileId) ? pane.tabs : [...pane.tabs, fileId],
    activeTabId: fileId,
  };
}

function paneWithoutFile(pane: EditorPane, fileId: string): EditorPane | null {
  const index = pane.tabs.indexOf(fileId);
  if (index < 0) return pane;
  const tabs = pane.tabs.filter((id) => id !== fileId);
  if (tabs.length === 0) return null;
  return {
    tabs,
    activeTabId:
      pane.activeTabId === fileId ? tabs[Math.min(index, tabs.length - 1)] : pane.activeTabId,
  };
}

function focusedEditor(layout: WorkspaceLayout): EditorPane {
  return layout.focused === 'split' && layout.split ? layout.split : layout.main;
}

/** Opens the active editor in a new group on the right. Stops at two panes. */
function splitEditorLayout(layout: WorkspaceLayout): WorkspaceLayout {
  if (layout.split) return layout;
  const activeId = layout.main.activeTabId;
  if (!activeId) return layout;
  return {
    main: layout.main,
    split: { tabs: [activeId], activeTabId: activeId },
    focused: 'split',
  };
}

function openFileInLayout(
  layout: WorkspaceLayout,
  fileId: string,
  pane?: PaneKey
): WorkspaceLayout {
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
  const target: PaneKey =
    pane === 'split' && layout.split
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

type TabDrag = {
  fileId: string;
  fromPane: PaneKey;
  fromIndex: number;
};

type TabDropTarget =
  | { type: 'tab'; pane: PaneKey; index: number }
  | { type: 'pane'; pane: PaneKey }
  | { type: 'split' };

function sameTabDrop(a: TabDropTarget | null, b: TabDropTarget | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'split') return true;
  if (a.type === 'pane' && b.type === 'pane') return a.pane === b.pane;
  return a.type === 'tab' && b.type === 'tab' && a.pane === b.pane && a.index === b.index;
}

/** Same-pane drops onto the tab itself, or the gap immediately after it, do not move it. */
function dropIndexForMove(
  drag: { fromPane: PaneKey; fromIndex: number },
  toPane: PaneKey,
  rawIndex: number
): number | null {
  if (drag.fromPane === toPane && (rawIndex === drag.fromIndex || rawIndex === drag.fromIndex + 1)) {
    return null;
  }
  return rawIndex;
}

function placeTab(tabs: string[], fileId: string, toIndex: number): string[] {
  const fromIndex = tabs.indexOf(fileId);
  const next = tabs.filter((id) => id !== fileId);
  const insertAt = Math.max(
    0,
    Math.min(fromIndex >= 0 && toIndex > fromIndex ? toIndex - 1 : toIndex, next.length)
  );
  next.splice(insertAt, 0, fileId);
  return next;
}

/** Move a tab within its pane or into the other pane. An emptied pane collapses. */
function moveTabInLayout(
  layout: WorkspaceLayout,
  fileId: string,
  fromPane: PaneKey,
  toPane: PaneKey,
  toIndex: number
): WorkspaceLayout {
  if (fromPane === toPane) {
    const pane = fromPane === 'split' ? layout.split : layout.main;
    if (!pane?.tabs.includes(fileId)) return layout;
    const tabs = placeTab(pane.tabs, fileId, toIndex);
    if (tabs.every((id, index) => id === pane.tabs[index])) return layout;
    const next: EditorPane = { tabs, activeTabId: fileId };
    return fromPane === 'split'
      ? { ...layout, split: next, focused: 'split' }
      : { ...layout, main: next, focused: 'main' };
  }

  const source = fromPane === 'split' ? layout.split : layout.main;
  const target = toPane === 'split' ? layout.split : layout.main;
  if (!source?.tabs.includes(fileId) || !target) return layout;

  const sourceNext = paneWithoutFile(source, fileId);
  const targetNext: EditorPane = {
    tabs: placeTab(target.tabs, fileId, toIndex),
    activeTabId: fileId,
  };

  if (!sourceNext) return { main: targetNext, split: null, focused: 'main' };
  if (fromPane === 'main') {
    return { ...layout, main: sourceNext, split: targetNext, focused: 'split' };
  }
  return { ...layout, main: targetNext, split: sourceNext, focused: 'main' };
}

/** Pull one tab out of the single pane and open it on the right. */
function splitOffTab(layout: WorkspaceLayout, fileId: string): WorkspaceLayout {
  if (layout.split || layout.main.tabs.length < 2 || !layout.main.tabs.includes(fileId)) {
    return layout;
  }
  const main = paneWithoutFile(layout.main, fileId);
  if (!main) return layout;
  return {
    main,
    split: { tabs: [fileId], activeTabId: fileId },
    focused: 'split',
  };
}

function locateTabDrop(
  x: number,
  y: number,
  drag: { fromPane: PaneKey; fromIndex: number },
  from?: EventTarget | null
): TabDropTarget | null {
  const el =
    (from instanceof Element ? from : null) ?? document.elementFromPoint(x, y);
  const tab = el?.closest('[data-tab-id]') as HTMLElement | null;
  if (tab?.dataset.tabPane === 'main' || tab?.dataset.tabPane === 'split') {
    const pane = tab.dataset.tabPane as PaneKey;
    const index = Number(tab.dataset.tabIndex);
    if (Number.isNaN(index)) return null;
    const rect = tab.getBoundingClientRect();
    const rawIndex = index + (x > rect.left + rect.width / 2 ? 1 : 0);
    const resolved = dropIndexForMove(drag, pane, rawIndex);
    return resolved == null ? null : { type: 'tab', pane, index: resolved };
  }

  const strip = el?.closest('[data-tab-strip]') as HTMLElement | null;
  if (strip?.dataset.tabStrip === 'main' || strip?.dataset.tabStrip === 'split') {
    const pane = strip.dataset.tabStrip as PaneKey;
    const count = Number(strip.dataset.tabCount);
    if (!Number.isNaN(count)) {
      const resolved = dropIndexForMove(drag, pane, count);
      if (resolved != null) return { type: 'tab', pane, index: resolved };
    }
  }

  const splitMounted = document.querySelector('[data-pane="split"]');
  if (!splitMounted) {
    const surface = document.querySelector('[data-editor-surface]');
    const mainCount = Number(
      (document.querySelector('[data-tab-strip="main"]') as HTMLElement | null)?.dataset.tabCount
    );
    if (surface && mainCount > 1) {
      const rect = surface.getBoundingClientRect();
      if (x >= rect.right - SPLIT_EDGE_PX && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return { type: 'split' };
      }
    }
  }

  const zone = el?.closest('[data-tab-drop-zone]') as HTMLElement | null;
  const zoneName = zone?.dataset.tabDropZone;
  if (zoneName === 'new-pane') return { type: 'split' };
  if ((zoneName === 'main' || zoneName === 'split') && zoneName !== drag.fromPane) {
    return { type: 'pane', pane: zoneName };
  }
  return null;
}

/** Close the tab that is active in the focused pane. */
function closeFocusedTab(layout: WorkspaceLayout): WorkspaceLayout {
  const paneKey: PaneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
  const pane = paneKey === 'split' ? layout.split : layout.main;
  const fileId = pane?.activeTabId;
  if (!fileId || !pane?.tabs.includes(fileId)) return layout;
  return closeFileInLayout(layout, paneKey, fileId);
}

/** Closing the last tab in a split pane leaves the other pane as the workstation. */
function closeFileInLayout(
  layout: WorkspaceLayout,
  paneKey: PaneKey,
  fileId: string
): WorkspaceLayout {
  if (paneKey === 'split') {
    if (!layout.split) return layout;
    const next = paneWithoutFile(layout.split, fileId);
    if (next) return { ...layout, split: next };
    return { ...layout, split: null, focused: 'main' };
  }
  const next = paneWithoutFile(layout.main, fileId);
  if (next) return { ...layout, main: next };
  if (layout.split) return { main: layout.split, split: null, focused: 'main' };
  return { main: { tabs: [], activeTabId: '' }, split: null, focused: 'main' };
}

/** Conversation stays in the left pane. The note opens in the right pane's own tabs. */
function openNoteBesideLayout(
  layout: WorkspaceLayout,
  chatId: string,
  noteId: string
): WorkspaceLayout {
  const chatInSplit = layout.split?.tabs.includes(chatId) ?? false;
  const leftBase =
    layout.main.tabs.includes(chatId) || !chatInSplit ? layout.main : layout.split!;
  const rightBase =
    layout.split == null ? null : leftBase === layout.main ? layout.split : layout.main;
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

function pdfPaneFor(layout: WorkspaceLayout, sourceFileId: string): PaneKey {
  const inMain = layout.main.tabs.includes(sourceFileId);
  const inSplit = layout.split?.tabs.includes(sourceFileId) ?? false;
  return inSplit && (!inMain || layout.focused === 'split') ? 'split' : 'main';
}

/** Chat already showing in the pane opposite the PDF, if one is open. */
function sideChatId(
  layout: WorkspaceLayout,
  sourceFileId: string,
  workspaceFiles: WorkspaceFile[]
): string | null {
  const side = pdfPaneFor(layout, sourceFileId) === 'main' ? layout.split : layout.main;
  if (!side) return null;
  const isChat = (id: string) =>
    workspaceFiles.some((file) => file.id === id && file.type === 'chat');
  if (isChat(side.activeTabId)) return side.activeTabId;
  for (let index = side.tabs.length - 1; index >= 0; index -= 1) {
    if (isChat(side.tabs[index])) return side.tabs[index];
  }
  return null;
}

/** Keep the PDF where it is and show `chatId` in the other pane. */
function openChatBesideLayout(
  layout: WorkspaceLayout,
  sourceFileId: string,
  chatId: string
): WorkspaceLayout {
  const empty: EditorPane = { tabs: [], activeTabId: '' };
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
    : paneWithFile(
        splitBase.tabs.length ? splitBase : { tabs: [sourceFileId], activeTabId: sourceFileId },
        sourceFileId
      );
  return {
    main: paneWithFile(layout.main, chatId),
    split: split.tabs.length ? split : { tabs: [sourceFileId], activeTabId: sourceFileId },
    focused: 'main',
  };
}

function mergeDiskFiles(
  prev: WorkspaceFile[],
  incoming: WorkspaceFile[],
  editPending: (fileId: string) => boolean
): WorkspaceFile[] {
  const prevById = new Map(prev.map((file) => [file.id, file]));
  return incoming.map((file) => {
    const local = prevById.get(file.id);
    if (!local || file.type !== 'note' || local.type !== 'note') return file;
    const pending = editPending(file.id);
    if (!pending && !noteBlocksMatch(local.blocks, file.blocks)) return file;
    return {
      ...file,
      blocks: local.blocks,
      icon: pending ? local.icon : file.icon,
    };
  });
}

function noteBesideChat(
  layout: WorkspaceLayout,
  chatId: string,
  workspaceFiles: WorkspaceFile[]
): string | undefined {
  if (!layout.split) return undefined;
  const chatOnLeft = layout.main.tabs.includes(chatId);
  const chatOnRight = layout.split.tabs.includes(chatId);
  if (!chatOnLeft && !chatOnRight) return undefined;
  const other = chatOnLeft ? layout.split : layout.main;
  const active = workspaceFiles.find((file) => file.id === other.activeTabId);
  return active?.type === 'note' ? active.id : undefined;
}

function ShortcutTip({ label }: { label: string }) {
  return (
    <span
      data-shortcut-tip=""
      className="app-no-drag pointer-events-none absolute left-1/2 top-full z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-1.5 py-1 text-[10px] font-medium leading-none text-white opacity-0 shadow-md group-hover/tip:opacity-100"
    >
      {label}
    </span>
  );
}

export function App() {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const filesRef = useRef(files);
  filesRef.current = files;
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);
  const [chatStreams, setChatStreams] = useState<Record<string, string>>({});
  const [projectRoot, setProjectRoot] = useState('');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [defaultDirectory, setDefaultDirectory] = useState('');
  const [gate, setGate] = useState<'loading' | 'projects' | 'workspace'>('loading');
  const [projectError, setProjectError] = useState<string | null>(null);
  const projectRootRef = useRef('');
  const gateRef = useRef(gate);
  gateRef.current = gate;
  const createFileRef = useRef<
    (type: 'note' | 'chat', targetFolder?: string, pane?: PaneKey) => Promise<void>
  >(async () => {});
  const [initialFocusId, setInitialFocusId] = useState<string | null>(null);
  const [titleEnterFocus, setTitleEnterFocus] = useState<{ fileId: string; blockId: string } | null>(
    null
  );
  const lastNewFileAt = useRef(0);
  const createFromShortcutRef = useRef<(type: 'note' | 'chat') => void>(() => {});
  createFromShortcutRef.current = (type) => {
    if (gateRef.current !== 'workspace') return;
    const now = Date.now();
    if (now - lastNewFileAt.current < 350) return;
    lastNewFileAt.current = now;
    void createFileRef.current(type);
  };
  const lastCloseTabAt = useRef(0);
  const closeFocusedTabRef = useRef<() => void>(() => {});
  closeFocusedTabRef.current = () => {
    if (gateRef.current !== 'workspace') return;
    const now = Date.now();
    if (now - lastCloseTabAt.current < 50) return;
    lastCloseTabAt.current = now;
    setLayout((prev) => {
      const next = closeFocusedTab(prev);
      layoutRef.current = next;
      return next;
    });
  };
  const enterFlight = useRef<Map<string, Promise<void>>>(new Map());
  const noteEditGen = useRef(new Map<string, number>());
  const noteEditAck = useRef(new Map<string, number>());
  const duplicateFlight = useRef(false);
  const layoutRef = useRef<WorkspaceLayout>({
    main: { tabs: [], activeTabId: '' },
    split: null,
    focused: 'main',
  });
  const adoptDiskFilesRef = useRef<(incoming: WorkspaceFile[]) => void>(() => {});
  adoptDiskFilesRef.current = (incoming) => {
    setFiles((prev) =>
      mergeDiskFiles(
        prev,
        incoming,
        (fileId) =>
          (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0)
      )
    );
  };
  const workspaceWriteRef = useRef(Promise.resolve());
  const commitWorkspaceMetadata = useCallback((next: WorkspaceMetadata) => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    if (!workspace || !window.daedalus) return;
    const json = serializeWorkspaceMetadata(next);
    const optimistic = filesRef.current.map((file) =>
      file.id === workspace.id ? { ...file, textContent: json, updatedAt: 'Just now' } : file
    );
    filesRef.current = optimistic;
    setFiles(optimistic);
    const fileId = workspace.id;
    const pending = workspaceWriteRef.current.then(async () => {
      const written = (await window.daedalus!.writePlain(fileId, json)) as WorkspaceFile[];
      adoptDiskFilesRef.current(written);
    });
    workspaceWriteRef.current = pending.then(
      () => undefined,
      () => undefined
    );
  }, []);
  const readWorkspaceMetadata = (): WorkspaceMetadata | null => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    if (!workspace?.textContent?.trim()) return null;
    try {
      const parsed: unknown = JSON.parse(workspace.textContent);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { workspaces?: unknown }).workspaces)) {
        return null;
      }
      return parseWorkspaceMetadata(workspace.textContent);
    } catch {
      return null;
    }
  };
  const updateSidebarConfig = useCallback((patch: Partial<SidebarConfig>) => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    const current = readWorkspaceMetadata();
    if (!workspace || !current) return;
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
  const updateActiveWorkspace = useCallback((patch: { name?: string; emoji?: string }) => {
    const current = readWorkspaceMetadata();
    if (!current) return;
    const workspaces = current.workspaces.map((item) => {
      if (item.id !== current.activeId) return item;
      const next = { ...item };
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) return item;
        next.name = name;
        next.initial = name.charAt(0).toUpperCase();
      }
      if (patch.emoji !== undefined) {
        const emoji = patch.emoji.trim();
        if (emoji) next.emoji = emoji;
        else delete next.emoji;
      }
      return next;
    });
    commitWorkspaceMetadata({ ...current, workspaces });
  }, [commitWorkspaceMetadata]);
  const availableModels: ModelOption[] = modelsForConfiguredProviders(configuredProviders);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [splitLeftRatio, setSplitLeftRatio] = useState(DEFAULT_SPLIT_LEFT_RATIO);
  const [isResizingSplit, setIsResizingSplit] = useState(false);

  const handleStartResizeSidebar = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingSidebar(true);
  };

  const handleResetSidebarWidth = () => {
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
  };

  const handleTabBarDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('button, a, input, textarea, select, [data-no-window-zoom]')) return;
    void window.daedalus?.toggleMaximize();
  };

  React.useEffect(() => {
    if (!isResizingSidebar) return;

    const handleMouseMove = (e: MouseEvent) => {
      const clamped = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, e.clientX)
      );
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
    if (!isResizingSplit) return;

    const handleMouseMove = (e: MouseEvent) => {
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

  const [layout, setLayout] = useState<WorkspaceLayout>({
    main: { tabs: [], activeTabId: '' },
    split: null,
    focused: 'main',
  });
  const seenLayout = useRef(layout);
  if (layout !== seenLayout.current) {
    seenLayout.current = layout;
    layoutRef.current = layout;
  }
  const [homeModelId, setHomeModelId] = useState(DEFAULT_MODEL_ID);
  const [homeMode, setHomeMode] = useState<ChatMode>('agent');
  const [homeScopes, setHomeScopes] = useState<LiteratureScope[]>([]);
  const [chatLaunch, setChatLaunch] = useState<ChatLaunch | null>(null);
  const [chatInjection, setChatInjection] = useState<ChatComposeInjection | null>(null);
  const injectionSeq = useRef(0);
  const launchOnce = useRef(new Set<string>());
  const activeTabId = focusedEditor(layout).activeTabId;
  const tabDragRef = useRef<TabDrag | null>(null);
  const tabDropRef = useRef<TabDropTarget | null>(null);
  const suppressTabClickRef = useRef(false);
  const stopTabPointerRef = useRef<(() => void) | null>(null);
  const [tabDrag, setTabDrag] = useState<TabDrag | null>(null);
  const [tabDrop, setTabDrop] = useState<TabDropTarget | null>(null);

  useEffect(() => () => stopTabPointerRef.current?.(), []);

  useEffect(() => {
    const preventFileNavigation = (event: DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? []);
      if (!types.includes('Files')) return;
      event.preventDefault();
    };
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
    };
  }, []);

  const [settings, setSettings] = useState<WorkspaceSettings>({
    vaultPath: '~/Documents/DaedalusVault',
    providers: INITIAL_LLM_PROVIDERS,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const vaultPath = settings.vaultPath;

  const emptyLayout = (): WorkspaceLayout => ({
    main: { tabs: [], activeTabId: '' },
    split: null,
    focused: 'main',
  });

  const enterProject = useCallback(async (root: string) => {
    if (!window.daedalus) return;
    if (
      projectRootRef.current === root &&
      gateRef.current === 'workspace' &&
      !enterFlight.current.has(root)
    ) {
      return;
    }
    const existing = enterFlight.current.get(root);
    if (existing) return existing;

    const api = window.daedalus;
    const run = (async () => {
      projectRootRef.current = root;
      gateRef.current = 'workspace';
      const opened = await api.openProject(root);
      if (projectRootRef.current !== root) return;
      setProjectRoot(opened.root);
      noteEditGen.current.clear();
      noteEditAck.current.clear();
      setFiles(opened.files);
      const configured = await api.providerStatus();
      if (projectRootRef.current !== root) return;
      setConfiguredProviders(configured);
      const env = await api.readEnvFull();
      if (projectRootRef.current !== root) return;
      setSettings((current) => ({
        ...current,
        vaultPath: opened.root,
        providers: env.providers,
      }));
      setChatLaunch(null);
      setHomeModelId(DEFAULT_MODEL_ID);
      setHomeMode('agent');
      setHomeScopes([]);
      const welcome =
        opened.files.find((file) => file.name === 'Welcome.md') ??
        opened.files.find((file) => file.type === 'note');
      const firstChat = opened.files.find((file) => file.type === 'chat');
      const openedFile = welcome ?? firstChat;
      setLayout(
        workspaceIsNew(opened.files)
          ? emptyLayout()
          : openedFile
            ? {
                main: { tabs: [openedFile.id], activeTabId: openedFile.id },
                split: null,
                focused: 'main',
              }
            : emptyLayout()
      );
      setProjectError(null);
      setGate('workspace');
    })().catch((error: unknown) => {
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
    } finally {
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
    let offFiles: (() => void) | undefined;
    let offStream: (() => void) | undefined;
    let offProject: (() => void) | undefined;

    const boot = async () => {
      offProject = api.onProjectChanged((state: ProjectState) => {
        setProjects(state.projects);
        setDefaultDirectory(state.defaultDirectory);
        if (!state.active) {
          projectRootRef.current = '';
          gateRef.current = 'projects';
          setProjectRoot('');
          setFiles([]);
          setLayout(emptyLayout());
          setChatLaunch(null);
          setSettingsOpen(false);
          setGate('projects');
          return;
        }
        if (projectRootRef.current === state.active.root && gateRef.current === 'workspace') {
          return;
        }
        void enterProject(state.active.root).catch((error: unknown) => {
          setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
        });
      });
      offFiles = api.onFilesChanged((next) => adoptDiskFilesRef.current(next as WorkspaceFile[]));
      offStream = api.onChatStream((raw) => {
        const data = raw as { chatId: string; chunk: string; done?: boolean };
        if (data.done) {
          void api.listFiles().then((next) => {
            adoptDiskFilesRef.current(next as WorkspaceFile[]);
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
        } catch (error) {
          setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
        }
      } else {
        gateRef.current = 'projects';
        setGate('projects');
      }
    };

    void boot().catch((error: unknown) => {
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
    const strip = (pane: EditorPane): EditorPane | null => {
      const tabs = pane.tabs.filter((id) => id !== '__settings__');
      if (tabs.length === 0) return null;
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
    if (activeTabId === '__settings__') setSettingsOpen(true);
  }

  const handleOpenSettings = () => {
    setSettingsOpen((open) => !open);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && settingsOpen) {
        e.preventDefault();
        setSettingsOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        handleOpenSettings();
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === '\\' &&
        !e.shiftKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setLayout((prev) => splitEditorLayout(prev));
      }
    };
    const onCapture = (e: KeyboardEvent) => {
      if (gateRef.current !== 'workspace') return;
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat) return;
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
        createFromShortcutRef.current('note');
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
    if (!subscribe) return;
    const unsubscribe = subscribe((type) => {
      createFromShortcutRef.current(type);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const subscribe = window.daedalus?.onCloseTab;
    if (!subscribe) return;
    const unsubscribe = subscribe(() => {
      closeFocusedTabRef.current();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const pushLog = () => {};

  const clearHomePending = async (current: WorkspaceFile[]): Promise<WorkspaceFile[] | null> => {
    const workspace = current.find((file) => file.type === 'workspace');
    if (!workspace?.textContent || !window.daedalus) return null;
    if (!parseWorkspaceMetadata(workspace.textContent).homePending) return null;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(workspace.textContent) as Record<string, unknown>;
    } catch {
      return null;
    }
    delete parsed.homePending;
    const text = JSON.stringify(parsed, null, 2) + '\n';
    return (await window.daedalus.writePlain(workspace.id, text)) as WorkspaceFile[];
  };

  const settleHome = () => {
    const current = filesRef.current;
    if (!workspaceIsNew(current)) return;
    void clearHomePending(current).then((next) => {
      if (next) adoptDiskFilesRef.current(next);
    });
  };

  const handleOpenFile = (fileId: string, pane?: PaneKey) => {
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;
    setLayout((prev) => openFileInLayout(prev, fileId, pane));
    settleHome();
    pushLog();
  };

  const handleOpenCreatedNoteFromChat = (noteId: string, chatFileId: string) => {
    const note = files.find((f) => f.id === noteId);
    const chat = files.find((f) => f.id === chatFileId);
    if (!note || !chat) return;

    setLayout((prev) => openNoteBesideLayout(prev, chatFileId, noteId));
    pushLog();
  };

  const handleCloseTab = (paneKey: PaneKey, fileId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLayout((prev) => {
      const next = closeFileInLayout(prev, paneKey, fileId);
      layoutRef.current = next;
      return next;
    });
  };

  const handleCreateFile = async (
    type: 'note' | 'chat',
    targetFolder?: string,
    pane?: PaneKey
  ) => {
    if (!window.daedalus) return;
    const count = files.filter((f) => f.type === type).length + 1;
    const defaultFolder = type === 'note' ? NOTES_FOLDER : CHATS_FOLDER;
    const folder = targetFolder ?? defaultFolder;
    const name =
      type === 'note' ? nextNoteName(files, folder) : `AI Thread ${count}.json`;
    const newFile = (await window.daedalus.createFile(type, name, folder)) as WorkspaceFile;
    let next = (await window.daedalus.listFiles()) as WorkspaceFile[];
    const cleared = await clearHomePending(next);
    if (cleared) next = cleared;
    adoptDiskFilesRef.current(next);
    setInitialFocusId(newFile.id);
    setLayout((prev) => {
      const opened = openFileInLayout(prev, newFile.id, pane);
      layoutRef.current = opened;
      return opened;
    });
  };
  createFileRef.current = handleCreateFile;

  const handleSendSelectionToChat = async (source: WorkspaceFile, text: string) => {
    if (!window.daedalus) return;
    const quote = plainSelection(text);
    if (!quote) return;
    const attachment: ChatAttachment = {
      id: `vault:${source.id}`,
      kind: 'file',
      name: source.name,
      detail: attachmentDetail('file', source.name),
      fileId: source.id,
    };
    let chatId = sideChatId(layoutRef.current, source.id, filesRef.current);
    if (!chatId) {
      const name = uniqueSiblingName(filesRef.current, CHATS_FOLDER, chatNameForSource(source.name));
      const created = (await window.daedalus.createFile('chat', name, CHATS_FOLDER)) as WorkspaceFile;
      const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      chatId = created.id;
    }
    const targetId = chatId;
    injectionSeq.current += 1;
    setChatInjection({
      token: injectionSeq.current,
      chatId: targetId,
      text: quote,
      attachment,
    });
    setLayout((prev) => {
      const next = openChatBesideLayout(prev, source.id, targetId);
      layoutRef.current = next;
      return next;
    });
  };

  const handleUpdatePlainFile = async (fileId: string, textContent: string) => {
    if (!window.daedalus) return;
    const next = (await window.daedalus.writePlain(fileId, textContent)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
  };

  const handleUpdateBlocks = (fileId: string, blocks: NoteBlock[], _reason: string) => {
    const existing = files.find((f) => f.id === fileId);
    if (!existing || !window.daedalus) return;
    const updated = { ...existing, blocks, updatedAt: 'Just now' };
    const gen = (noteEditGen.current.get(fileId) ?? 0) + 1;
    noteEditGen.current.set(fileId, gen);
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, blocks, updatedAt: 'Just now' } : f))
    );
    void Promise.resolve(window.daedalus.writeNote(fileId, updated)).finally(() => {
      const acked = noteEditAck.current.get(fileId) ?? 0;
      if (gen > acked) noteEditAck.current.set(fileId, gen);
    });
  };

  const retargetOpenFile = (fromId: string, toId: string) => {
    if (!toId || toId === fromId) return;
    setLayout((prev) => {
      const next = replaceFileId(prev, fromId, toId);
      layoutRef.current = next;
      return next;
    });
    setChatStreams((prev) => {
      if (!(fromId in prev)) return prev;
      const next = { ...prev, [toId]: prev[fromId] };
      delete next[fromId];
      return next;
    });
    setInitialFocusId((current) => (current === fromId ? toId : current));
    setTitleEnterFocus((current) =>
      current?.fileId === fromId ? { fileId: toId, blockId: current.blockId } : current
    );
    const gen = noteEditGen.current.get(fromId);
    const ack = noteEditAck.current.get(fromId);
    if (gen !== undefined) noteEditGen.current.set(toId, gen);
    if (ack !== undefined) noteEditAck.current.set(toId, ack);
    noteEditGen.current.delete(fromId);
    noteEditAck.current.delete(fromId);
  };


  const handleUpdateTitle = async (fileId: string, newName: string) => {
    if (!window.daedalus) return;
    const existing = files.find((file) => file.id === fileId);
    if (!existing) return;
    const tagged = userProjects(files).find((project) => project.id === fileId);
    if (tagged) {
      const nextName = newName.replace(/[\\/]/g, '').trim();
      if (!nextName || nextName === tagged.name) return;
      try {
        const renamed = (await window.daedalus.renameTaggedProject(fileId, nextName)) as WorkspaceFile;
        const pairs = idsAfterFolderRename(files, tagged.folder, relativePathOf(renamed));
        for (const [fromId, toId] of pairs) retargetOpenFile(fromId, toId);
        const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
        adoptDiskFilesRef.current(next);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Could not rename that project');
      }
      return;
    }
    const unique = uniqueSiblingName(files, existing.folder, newName, fileId);
    if (unique === existing.name) return;
    try {
      const editPending =
        (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
      if (existing.type === 'note' && editPending) {
        const latest = filesRef.current.find((file) => file.id === fileId) ?? existing;
        await window.daedalus.writeNote(fileId, { ...latest, name: unique });
      }
      const renamed = (await window.daedalus.renameFile(fileId, unique)) as WorkspaceFile;
      const carriedBlocks =
        existing.type === 'note'
          ? (filesRef.current.find((file) => file.id === fileId)?.blocks ?? existing.blocks)
          : undefined;
      if (existing.type === 'folder') {
        const pairs = idsAfterFolderRename(files, relativePathOf(existing), relativePathOf(renamed));
        for (const [fromId, toId] of pairs) retargetOpenFile(fromId, toId);
      } else if (renamed?.id) {
        // Swap the id in the same update as the open tab. A gap lets the pane
        // fall back to another file and remount the note.
        if (carriedBlocks && renamed.id !== fileId) {
          setFiles((prev) => {
            const next = prev.map((file) =>
              file.id === fileId ? { ...renamed, blocks: carriedBlocks, icon: file.icon } : file
            );
            filesRef.current = next;
            return next;
          });
        }
        retargetOpenFile(fileId, renamed.id);
      }
      const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
      const carried =
        carriedBlocks && renamed?.id
          ? next.map((file) =>
              file.id === renamed.id ? { ...file, blocks: carriedBlocks } : file
            )
          : next;
      adoptDiskFilesRef.current(carried);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not rename that file');
    }
  };

  const handleCreateProject = async (): Promise<{ id: string; name: string } | null> => {
    if (!window.daedalus) return null;
    try {
      const created = (await window.daedalus.createTaggedProject('New project')) as {
        folder: WorkspaceFile;
        name: string;
        files: WorkspaceFile[];
      };
      adoptDiskFilesRef.current(created.files);
      return { id: created.folder.id, name: created.name };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that project');
      return null;
    }
  };

  const handleTagFile = async (fileId: string, destFolder: string) => {
    if (!window.daedalus) return;
    const existing = files.find((file) => file.id === fileId);
    if (!existing) return;
    try {
      const editPending =
        (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
      if (existing.type === 'note' && editPending) {
        await window.daedalus.writeNote(fileId, existing);
      }
      const moved = (await window.daedalus.moveFile(fileId, destFolder)) as WorkspaceFile;
      if (moved?.id) retargetOpenFile(fileId, moved.id);
      const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not move that file');
    }
  };

  const handleDuplicateFile = async (fileId: string) => {
    if (!window.daedalus || duplicateFlight.current) return;
    const existing = files.find((file) => file.id === fileId);
    if (!existing || (existing.type !== 'note' && existing.type !== 'chat')) return;
    const ext = existing.type === 'chat' ? '.json' : '.md';
    const stem = existing.name.toLowerCase().endsWith(ext)
      ? existing.name.slice(0, -ext.length)
      : existing.name;
    const desired = uniqueSiblingName(files, existing.folder, `${stem} copy${ext}`);
    duplicateFlight.current = true;
    try {
      const created = (await window.daedalus.duplicateFile(fileId, desired)) as WorkspaceFile;
      const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      if (created?.id) setLayout((prev) => openFileInLayout(prev, created.id));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not duplicate that file');
    } finally {
      duplicateFlight.current = false;
    }
  };

  const handleUpdateIcon = (fileId: string, icon: string) => {
    const existing = files.find((f) => f.id === fileId);
    if (!existing) return;
    handleUpdateBlocks(fileId, existing.blocks ?? [], `icon:${icon}`);
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, icon, updatedAt: 'Just now' } : f))
    );
  };

  const handleCreateFolder = async (name: string, parent = ''): Promise<string | null> => {
    if (!window.daedalus) return null;
    try {
      const next = (await window.daedalus.createFolder(name, parent)) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      const created = next.find(
        (file) => file.type === 'folder' && file.folder === parent && file.name === name
      );
      return created?.id ?? null;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that folder');
      return null;
    }
  };

  const handleImport = async (kind: 'file' | 'folder', parent?: string) => {
    if (!window.daedalus) return;
    try {
      const next = (await window.daedalus.importFiles(kind, parent)) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not add that');
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!window.daedalus) return;
    const target = files.find((file) => file.id === fileId);
    if (!target) return;
    const remaining = files.filter((file) => file.id !== fileId);
    if (remaining.length === 0) return;
    const doomed = idsInside(files, target);
    const taggedProject = userProjects(files).find((project) => project.id === fileId);
    if (taggedProject) {
      const itemCount = doomed.filter((id) => {
        const file = files.find((entry) => entry.id === id);
        return file && file.id !== fileId && file.name !== PROJECT_MARKER;
      }).length;
      const message = itemCount
        ? `Delete “${taggedProject.name}” and the ${itemCount} item${itemCount === 1 ? '' : 's'} stored in it?`
        : `Delete “${taggedProject.name}”?`;
      if (!window.confirm(message)) return;
    }
    const next = (await window.daedalus.deleteFile(fileId)) as WorkspaceFile[];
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

  const buildSourceChips = (
    contextNoteIds: string[],
    urlSourceChips: SourceChip[] = []
  ): SourceChip[] => {
    const localChips: SourceChip[] = contextNoteIds.map((noteId) => {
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

  const handleSendMessage = async (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    _urlSourceChips: SourceChip[] = [],
    attachments: ChatAttachment[] = [],
    rewindBeforeMessageId?: string,
    literatureScopes?: LiteratureScope[],
    quotes: ChatQuote[] = []
  ) => {
    if (!window.daedalus) return;
    const liveFiles = filesRef.current;
    if (rewindBeforeMessageId) {
      setFiles((prev) =>
        prev.map((f) => {
          if (f.id !== chatFileId) return f;
          const thread = f.messages ?? [];
          const index = thread.findIndex((message) => message.id === rewindBeforeMessageId);
          if (index < 0) return f;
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
        })
      );
    }
    const chatFile = liveFiles.find((f) => f.id === chatFileId);
    const mode: ChatMode = chatFile?.chatMode ?? 'agent';
    const contextSummary = contextNoteIds
      .map((id) => {
        const note = liveFiles.find((f) => f.id === id);
        if (!note?.blocks?.length) return '';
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
      literatureScopes:
        mode === 'literature' ? literatureScopes ?? chatFile?.literature?.scopes ?? [] : undefined,
    })) as { files?: WorkspaceFile[]; noteId?: string };
    if (result.files) adoptDiskFilesRef.current(result.files);
    if (result.noteId) {
      setLayout((prev) => openNoteBesideLayout(prev, chatFileId, result.noteId!));
    }
  };

  const handleChangeChatMode = (chatFileId: string, mode: ChatMode) => {
    if (chatFileId === HOME_CHAT_ID) {
      setHomeMode(mode);
      return;
    }
    const chat = files.find((f) => f.id === chatFileId);
    if (!chat || !window.daedalus) return;
    const next = {
      ...chat,
      chatMode: mode,
      literature:
        mode === 'literature'
          ? chat.literature ?? {
              phase: 'idle' as const,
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

  const handleChangeLiteratureScopes = (chatFileId: string, scopes: LiteratureScope[]) => {
    if (chatFileId === HOME_CHAT_ID) {
      setHomeScopes(scopes);
      return;
    }
    const chat = filesRef.current.find((f) => f.id === chatFileId);
    if (!chat || !window.daedalus) return;
    const literature = {
      phase: chat.literature?.phase ?? ('idle' as const),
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

  const handleTogglePendingSource = async (chatFileId: string, sourceId: string) => {
    if (!window.daedalus) return;
    const next = (await window.daedalus.literatureToggle(chatFileId, sourceId)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
  };

  const handleApproveLiteratureSources = async (chatFileId: string) => {
    if (!window.daedalus) return;
    const chat = files.find((f) => f.id === chatFileId);
    const modelId = chat?.selectedModel || availableModels[0]?.id || DEFAULT_MODEL_ID;
    const result = (await window.daedalus.chatSend({
      chatId: chatFileId,
      mode: 'literature',
      userText: chat?.literature?.researchQuestion || '',
      modelId,
      literatureAction: 'approve',
    })) as { files?: WorkspaceFile[]; noteId?: string };
    if (result.files) adoptDiskFilesRef.current(result.files);
    if (result.noteId) {
      setLayout((prev) => openNoteBesideLayout(prev, chatFileId, result.noteId!));
    }
  };

  const handleSaveClaimFromPaper = async (noteFileId: string, block: NoteBlock) => {
    if (!window.daedalus) return;
    const defaultClaim = block.content.slice(0, 280);
    const claim =
      window.prompt('Save claim to References', defaultClaim) ?? defaultClaim;
    if (!claim.trim()) return;
    const row: ReferenceRecord = {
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
    const next = (await window.daedalus.saveClaim(row, noteFileId)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
    const references = next.find((f) => f.name === 'references.md');
    if (references) setLayout((prev) => openFileInLayout(prev, references.id));
  };

  const handleChatWithPaper = async (noteFileId: string, block: NoteBlock) => {
    if (!window.daedalus) return;
    const title = `Chat — ${(block.paperTitle || 'Paper').slice(0, 42)}.json`;
    const created = (await window.daedalus.createFile(
      'chat',
      title,
      CHATS_FOLDER
    )) as WorkspaceFile;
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
    const next = (await window.daedalus.listFiles()) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
    const fresh = next.find((f) => f.id === created.id) ?? created;
    setLayout((prev) => openFileInLayout(prev, fresh.id));
  };

  const handleChangeModel = (chatFileId: string, modelId: string) => {
    if (chatFileId === HOME_CHAT_ID) {
      setHomeModelId(modelId);
      return;
    }
    setFiles((prev) =>
      prev.map((f) => (f.id === chatFileId ? { ...f, selectedModel: modelId } : f))
    );
    pushLog();
  };

  const handleBeginChatFromHome = async (draft: ChatComposeDraft) => {
    if (!window.daedalus) throw new Error('Open the Polymatica AI window to start a chat.');
    const count = filesRef.current.filter((file) => file.type === 'chat').length + 1;
    const created = (await window.daedalus.createFile(
      'chat',
      `AI Thread ${count}.json`,
      CHATS_FOLDER
    )) as WorkspaceFile;
    let next = (await window.daedalus.writeChat(created.id, {
      schema: 'daedalus.chat.v1',
      file: created.name,
      selectedModel: draft.modelId,
      chatMode: draft.mode,
      literature:
        draft.mode === 'literature'
          ? {
              phase: 'idle',
              researchQuestion: '',
              pendingSources: [],
              approvedSources: [],
              scopes: draft.scopes ?? [],
            }
          : undefined,
      messages: [],
    })) as WorkspaceFile[];
    const cleared = await clearHomePending(next);
    if (cleared) next = cleared;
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

  const handleInsertBlocksIntoNote = (targetNoteId: string, newBlocks: NoteBlock[]) => {
    const target = files.find((f) => f.id === targetNoteId);
    if (!target) return;
    const cloned = newBlocks.map((b, i) => ({
      ...b,
      id: `ins-${Date.now()}-${i}`,
    }));
    const updated = [...(target.blocks || []), ...cloned];
    handleUpdateBlocks(
      targetNoteId,
      updated,
      `Inserted ${cloned.length} AI blocks into ${target.localPath}`
    );
  };

  const activeFile =
    files.find((f) => f.id === activeTabId && f.type !== 'folder') ??
    files.find((f) => f.type !== 'folder') ??
    null;
  const allNotes = files.filter((f) => f.type === 'note');
  const activeNoteForInsert =
    activeFile?.type === 'note' ? activeFile : allNotes[0];

  const homeFile: WorkspaceFile = {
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
    literature:
      homeMode === 'literature'
        ? {
            phase: 'idle',
            researchQuestion: '',
            pendingSources: [],
            approvedSources: [],
            scopes: homeScopes,
          }
        : undefined,
  };

  const consumeLaunch = (chatId: string) => {
    if (launchOnce.current.has(chatId)) return false;
    launchOnce.current.add(chatId);
    return true;
  };

  const handleUpdateSettings = async (next: WorkspaceSettings) => {
    setSettings(next);
    if (!window.daedalus) return;
    const patch: Record<string, string> = {};
    for (const p of next.providers) {
      patch[p.envVar] = p.apiKey;
      if (p.endpointEnvVar && p.endpoint) patch[p.endpointEnvVar] = p.endpoint;
      if (p.deploymentEnvVar && p.deployment) patch[p.deploymentEnvVar] = p.deployment;
      if (p.apiVersionEnvVar && p.apiVersion) patch[p.apiVersionEnvVar] = p.apiVersion;
    }
    const result = await window.daedalus.writeEnv(patch);
    setSettings((s) => ({ ...s, providers: result.providers }));
    setConfiguredProviders(result.configured);
  };

  const renderHome = () => (
    <AIChatScreen
      file={homeFile}
      allNotes={allNotes}
      activeNoteForInsert={activeNoteForInsert}
      onSendMessage={handleSendMessage}
      onChangeModel={handleChangeModel}
      onChangeLiteratureScopes={handleChangeLiteratureScopes}
      onInsertBlocksIntoNote={handleInsertBlocksIntoNote}
      onChangeChatMode={handleChangeChatMode}
      onTogglePendingSource={handleTogglePendingSource}
      onApproveLiteratureSources={handleApproveLiteratureSources}
      onToggleCreatedFile={() => {}}
      availableModels={availableModels}
      configuredProviders={configuredProviders}
      autoFocusInput
      onCompose={handleBeginChatFromHome}
    />
  );

  const renderPaneContent = (paneFile: WorkspaceFile) => {
    if (paneFile.type === 'env' || paneFile.type === 'workspace') {
      return <EnvFileEditor file={paneFile} onUpdateText={handleUpdatePlainFile} />;
    }
    if (paneFile.type === 'folder') return null;
    if (paneFile.type === 'file' && paneFile.extension.toLowerCase() === '.pdf') {
      return (
        <PdfViewer
          key={paneFile.id}
          file={paneFile}
          onSendSelection={(text) => handleSendSelectionToChat(paneFile, text)}
        />
      );
    }
    if (paneFile.type === 'file') {
      return <ProjectFilePreview file={paneFile} />;
    }
    if (paneFile.type === 'note') {
      return (
        <BlockNoteEditor
          file={paneFile}
          onUpdateBlocks={handleUpdateBlocks}
          onUpdateTitle={handleUpdateTitle}
          onUpdateIcon={handleUpdateIcon}
          onChatWithPaper={handleChatWithPaper}
          onSaveClaimFromPaper={handleSaveClaimFromPaper}
          onOpenLinkedFile={(targetId) => handleOpenFile(targetId)}
          onSendToChat={(text) => handleSendSelectionToChat(paneFile, text)}
          autoFocusTitle={initialFocusId === paneFile.id}
          onAutoFocusTitle={() =>
            setInitialFocusId((current) => (current === paneFile.id ? null : current))
          }
          titleEnterFocusId={
            titleEnterFocus?.fileId === paneFile.id ? titleEnterFocus.blockId : null
          }
          onTitleEnterFocus={(fileId, blockId) => setTitleEnterFocus({ fileId, blockId })}
          onTitleEnterFocusConsumed={() => setTitleEnterFocus(null)}
        />
      );
    }
    return (
      <AIChatScreen
        file={paneFile}
        allNotes={allNotes}
        activeNoteForInsert={activeNoteForInsert}
        onSendMessage={handleSendMessage}
        onChangeModel={handleChangeModel}
        onChangeLiteratureScopes={handleChangeLiteratureScopes}
        onInsertBlocksIntoNote={handleInsertBlocksIntoNote}
        onChangeChatMode={handleChangeChatMode}
        onTogglePendingSource={handleTogglePendingSource}
        onApproveLiteratureSources={handleApproveLiteratureSources}
        onToggleCreatedFile={(noteId) =>
          handleOpenCreatedNoteFromChat(noteId, paneFile.id)
        }
        openBesideNoteId={noteBesideChat(layout, paneFile.id, files)}
        availableModels={availableModels}
        configuredProviders={configuredProviders}
        streamBuffer={chatStreams[paneFile.id]}
        autoFocusInput={initialFocusId === paneFile.id}
        onAutoFocusInput={() =>
          setInitialFocusId((current) => (current === paneFile.id ? null : current))
        }
        launch={chatLaunch?.chatId === paneFile.id ? chatLaunch : null}
        injection={chatInjection?.chatId === paneFile.id ? chatInjection : null}
        onConsumeInjection={(token) => {
          setChatInjection((current) => (current?.token === token ? null : current));
        }}
        onConsumeLaunch={consumeLaunch}
        onLaunchSettled={() =>
          setChatLaunch((current) => (current?.chatId === paneFile.id ? null : current))
        }
      />
    );
  };

  const selectPaneTab = (paneKey: PaneKey, tabId: string) => {
    if (suppressTabClickRef.current) return;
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

  const applyTabDrop = (drag: TabDrag, drop: TabDropTarget) => {
    setLayout((prev) => {
      if (drop.type === 'split') return splitOffTab(prev, drag.fileId);
      if (drop.type === 'pane') {
        const target = drop.pane === 'split' ? prev.split : prev.main;
        if (!target) return prev;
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

  const onTabDragStart = (
    event: React.DragEvent<HTMLElement>,
    paneKey: PaneKey,
    fileId: string,
    fromIndex: number
  ) => {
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
    const drag: TabDrag = { fileId, fromPane: paneKey, fromIndex };
    tabDragRef.current = drag;
    setTabDrag(drag);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `daedalus-tab:${fileId}`);
    event.dataTransfer.setDragImage(event.currentTarget, 24, 16);
    document.body.style.cursor = 'grabbing';

    const onOver = (ev: DragEvent) => {
      const current = tabDragRef.current;
      if (!current) return;
      const next = locateTabDrop(ev.clientX, ev.clientY, current, ev.target);
      if (next) {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      }
      if (sameTabDrop(tabDropRef.current, next)) return;
      tabDropRef.current = next;
      setTabDrop(next);
    };
    const onDrop = (ev: DragEvent) => {
      const current = tabDragRef.current;
      const drop = current ? locateTabDrop(ev.clientX, ev.clientY, current, ev.target) : null;
      if (!current || !drop) return;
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
      if (stopTabPointerRef.current === detach) stopTabPointerRef.current = null;
    };
    stopTabPointerRef.current = detach;
    window.addEventListener('dragover', onOver, true);
    window.addEventListener('drop', onDrop, true);
  };

  const renderHistoryNav = (paneKey: PaneKey) => {
    const pane = paneKey === 'split' ? layout.split : layout.main;
    if (!pane) return null;
    const index = Math.max(0, pane.tabs.indexOf(pane.activeTabId));
    const canGoBack = index > 0;
    const canGoForward = index < pane.tabs.length - 1;
    const side = layout.split ? (paneKey === 'split' ? 'right pane' : 'left pane') : '';

    return (
      <div className="flex shrink-0 items-center gap-0.5 border-r border-zinc-200/80 px-2">
        <button
          onClick={() => {
            if (canGoBack) selectPaneTab(paneKey, pane.tabs[index - 1]);
          }}
          disabled={!canGoBack}
          aria-label={side ? `Previous tab in ${side}` : 'Previous Tab'}
          className={`app-no-drag p-1 rounded-md transition ${
            canGoBack
              ? 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer'
              : 'text-zinc-300 cursor-default'
          }`}
          title="Previous Tab"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            if (canGoForward) selectPaneTab(paneKey, pane.tabs[index + 1]);
          }}
          disabled={!canGoForward}
          aria-label={side ? `Next tab in ${side}` : 'Next Tab'}
          className={`app-no-drag p-1 rounded-md transition ${
            canGoForward
              ? 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer'
              : 'text-zinc-300 cursor-default'
          }`}
          title="Next Tab"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const renderTabStrip = (paneKey: PaneKey) => {
    const pane = paneKey === 'split' ? layout.split : layout.main;
    if (!pane) return null;
    const isFocused = !layout.split || layout.focused === paneKey;
    const canClose = pane.tabs.length > 0;
    const tabCanDrag = Boolean(layout.split) || pane.tabs.length > 1;
    const markerIndex =
      tabDrop?.type === 'tab' && tabDrop.pane === paneKey
        ? tabDrop.index
        : tabDrop?.type === 'pane' && tabDrop.pane === paneKey
          ? pane.tabs.length
          : null;
    const receiving =
      tabDrag != null &&
      tabDrag.fromPane !== paneKey &&
      (markerIndex != null || (tabDrop?.type === 'pane' && tabDrop.pane === paneKey));

    return (
      <div
        role="tablist"
        aria-label={
          layout.split ? (paneKey === 'split' ? 'Right pane' : 'Left pane') : 'Open tabs'
        }
        data-tab-strip={paneKey}
        data-tab-count={pane.tabs.length}
        className={`app-no-drag flex h-full min-w-0 flex-1 items-stretch overflow-x-auto no-scrollbar ${
          receiving ? 'bg-indigo-50/90' : ''
        }`}
      >
        {pane.tabs.map((tabId, index) => {
          const active = tabId === pane.activeTabId;
          const tabFile = files.find((f) => f.id === tabId);
          if (!tabFile) return null;
          const isChat = tabFile.type === 'chat';
          const dragging = tabDrag?.fileId === tabId && tabDrag.fromPane === paneKey;
          const showBefore = markerIndex === index;
          const showAfter = markerIndex === pane.tabs.length && index === pane.tabs.length - 1;
          return (
            <div
              key={tabId}
              role="tab"
              aria-selected={active}
              aria-grabbed={dragging}
              data-tab-id={tabId}
              data-tab-pane={paneKey}
              data-tab-index={index}
              draggable={tabCanDrag}
              title={tabCanDrag ? 'Drag to move' : undefined}
              onClick={() => selectPaneTab(paneKey, tabId)}
              onDragStart={(e) => onTabDragStart(e, paneKey, tabId, index)}
              onDragEnd={clearTabDrag}
              onMouseDown={(e) => {
                if (e.button === 1 && canClose) {
                  handleCloseTab(paneKey, tabId, e);
                }
              }}
              className={`app-no-drag group relative inline-flex items-center justify-between gap-2.5 px-3.5 h-full text-xs transition-colors border-r border-zinc-200/80 shrink-0 min-w-[120px] max-w-[210px] ${
                tabCanDrag ? 'cursor-grab' : 'cursor-pointer'
              } ${dragging ? 'opacity-40' : ''} ${
                showBefore
                  ? 'shadow-[inset_2px_0_0_#6366f1]'
                  : showAfter
                    ? 'shadow-[inset_-2px_0_0_#6366f1]'
                    : ''
              } ${
                active && isFocused
                  ? 'bg-white text-zinc-900 font-medium'
                  : active
                    ? 'bg-zinc-50 text-zinc-700 font-medium'
                    : 'bg-transparent text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {tabFile.icon ? (
                  <span className="shrink-0 text-sm leading-none">{tabFile.icon}</span>
                ) : isChat ? (
                  <FileJson className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <span className="truncate">{tabFile.name.replace(/\.(md|json)$/, '')}</span>
              </div>
              {canClose && (
                <button
                  data-tab-close
                  draggable={false}
                  onClick={(e) => handleCloseTab(paneKey, tabId, e)}
                  className={`p-0.5 rounded hover:bg-zinc-200/80 hover:text-rose-600 transition cursor-pointer shrink-0 ${
                    active
                      ? 'opacity-60 group-hover:opacity-100'
                      : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Close Tab (⌘W)"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          onClick={() => handleCreateFile('note', undefined, paneKey)}
          className="app-no-drag px-2.5 h-full flex items-center justify-center hover:bg-zinc-200/60 text-zinc-500 hover:text-zinc-800 cursor-pointer shrink-0 transition"
          title="New Note (⌘T)"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const renderEditorGroup = (paneKey: PaneKey, file: WorkspaceFile | undefined) => {
    const paneDrop = tabDrop?.type === 'pane' && tabDrop.pane === paneKey;
    return (
      <div
        data-pane={paneKey}
        data-tab-drop-zone={paneKey}
        className={`flex h-full min-h-0 min-w-0 flex-1 flex-col ${
          paneDrop ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-400/80' : ''
        }`}
        onMouseDown={() =>
          setLayout((prev) => (prev.focused === paneKey ? prev : { ...prev, focused: paneKey }))
        }
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {file ? renderPaneContent(file) : null}
        </div>
      </div>
    );
  };

  const renderMainWorkspace = () => {
    const showHomeScreen = layout.main.tabs.length === 0 && !layout.split;
    const leftFile =
      files.find((f) => f.id === layout.main.activeTabId) ??
      (showHomeScreen ? undefined : activeFile);
    const rightPane = layout.split;
    const rightFile = rightPane
      ? files.find((f) => f.id === rightPane.activeTabId)
      : undefined;

    if (!layout.split || !rightFile) {
      const canSplitOff = tabDrag != null && layout.main.tabs.length > 1;
      return (
        <div data-editor-surface className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {leftFile ? renderPaneContent(leftFile) : showHomeScreen ? renderHome() : null}
          {canSplitOff && (
            <div
              data-tab-drop-zone="new-pane"
              style={{ width: SPLIT_EDGE_PX }}
              className={`absolute inset-y-0 right-0 z-20 flex items-center justify-center border-l ${
                tabDrop?.type === 'split'
                  ? 'border-indigo-400 bg-indigo-500/20'
                  : 'border-indigo-200/70 bg-indigo-500/[0.07]'
              }`}
            >
              <span className="pointer-events-none rounded-md bg-white/95 px-2 py-1 text-[11px] font-medium text-indigo-700 shadow-sm ring-1 ring-indigo-200">
                New pane
              </span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex min-h-0 min-w-0 flex-1">
        <div
          key="split-left"
          style={{ width: `${splitLeftRatio * 100}%` }}
          className="flex h-full min-h-0 min-w-0 flex-col border-r border-zinc-200/80"
        >
          {renderEditorGroup('main', leftFile ?? undefined)}
        </div>
        <div
          key="split-resizer"
          onMouseDown={() => setIsResizingSplit(true)}
          className="w-1 shrink-0 cursor-col-resize bg-zinc-100 hover:bg-indigo-400/60 transition-colors"
          title="Drag to resize split"
        />
        <div key="split-right" data-pane="split" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {renderEditorGroup('split', rightFile)}
        </div>
      </div>
    );
  };

  const handleLogout = () => {
    setProjectError(null);
    void window.daedalus?.closeProject();
  };

  if (gate !== 'workspace') {
    return (
      <WelcomeScreen
        projects={projects}
        defaultDirectory={defaultDirectory}
        error={projectError}
        loading={gate === 'loading'}
        onOpenProject={async (root) => {
          setProjectError(null);
          await enterProject(root);
        }}
        onCreateProject={async (name, directory) => {
          setProjectError(null);
          if (!window.daedalus) {
            throw new Error('Open the Polymatica AI window to choose a folder.');
          }
          await window.daedalus.createProject(name, directory);
        }}
        onPickFolder={async () => {
          setProjectError(null);
          if (!window.daedalus) {
            throw new Error('Open the Polymatica AI window to choose a folder.');
          }
          await window.daedalus.pickProject();
        }}
        onChooseDirectory={async () => {
          if (!window.daedalus) {
            throw new Error('Open the Polymatica AI window to choose a folder.');
          }
          return window.daedalus.chooseDirectory();
        }}
        onRefresh={async () => {
          if (!window.daedalus) return;
          const state = await window.daedalus.projectState();
          setProjects(state.projects);
          setDefaultDirectory(state.defaultDirectory);
        }}
        onRemoveProject={async (root) => {
          if (!window.daedalus) {
            throw new Error('Open the Polymatica AI window to remove a workspace from the list.');
          }
          const state = await window.daedalus.forgetProject(root);
          setProjects(state.projects);
          setDefaultDirectory(state.defaultDirectory);
        }}
      />
    );
  }

  const workspaceMeta = parseWorkspaceMetadata(
    files.find((file) => file.type === 'workspace')?.textContent
  );
  const activeWorkspace =
    workspaceMeta.workspaces.find((item) => item.id === workspaceMeta.activeId) ??
    workspaceMeta.workspaces[0];
  const showFileSystem = sidebarConfigOf(workspaceMeta).showFileSystem;

  return (
    <div className="h-screen w-screen flex flex-col bg-white text-zinc-900 overflow-hidden select-none">
      {/* Notion-style macOS Upper Bar with integrated Tabs */}
      <header className="app-drag-region relative z-40 h-10 shrink-0 bg-zinc-100/90 flex items-stretch">
        {/* Left Sidebar Header Section: Traffic Lights + Sidebar Toggle + Quick New Note / Chat */}
        <div
          style={
            sidebarOpen
              ? { width: sidebarWidth }
              : undefined
          }
          className={`relative flex items-center justify-between px-3 shrink-0 border-r border-zinc-200/80 ${
            isResizingSidebar ? '' : 'transition-colors'
          } ${
            sidebarOpen
              ? 'bg-zinc-100/70'
              : 'border-b border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {typeof window !== 'undefined' &&
            ((window as unknown as { electronAPI?: { isElectron?: boolean } }).electronAPI
              ?.isElectron ||
              navigator.userAgent.includes('Electron')) ? (
              /* Native macOS traffic lights occupy this inset area */
              <div className="w-14 shrink-0" />
            ) : (
              <div className="flex items-center gap-2 mr-1">
                <span className="w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E] inline-block" />
                <span className="w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123] inline-block" />
                <span className="w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29] inline-block" />
              </div>
            )}

            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className={`app-no-drag p-1 rounded-md text-xs transition cursor-pointer ${
                sidebarOpen
                  ? 'text-zinc-700 hover:bg-zinc-200/70'
                  : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800'
              }`}
              title="Toggle Sidebar"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-0.5 ml-2">
            <button
              type="button"
              onClick={() => handleCreateFile('note')}
              onMouseEnter={(e) => {
                const el = e.currentTarget;
                let dragAncestor = false;
                let node: HTMLElement | null = el.parentElement;
                while (node) {
                  if (getComputedStyle(node).getPropertyValue('-webkit-app-region') === 'drag') {
                    dragAncestor = true;
                    break;
                  }
                  node = node.parentElement;
                }
                // #region agent log
                fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'182c9d'},body:JSON.stringify({sessionId:'182c9d',runId:'pre-fix',hypothesisId:'A',location:'App.tsx:new-note-hover',message:'header note button hover',data:{title:el.title,region:getComputedStyle(el).getPropertyValue('-webkit-app-region'),dragAncestor,w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height},timestamp:Date.now()})}).catch(()=>{});
                // #endregion
                const tip = el.querySelector('[data-shortcut-tip]');
                // #region agent log
                fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'182c9d'},body:JSON.stringify({sessionId:'182c9d',runId:'post-fix',hypothesisId:'A',location:'App.tsx:new-note-tip',message:'custom note tooltip',data:{present:Boolean(tip),opacity:tip?getComputedStyle(tip).opacity:null,text:tip?.textContent??null},timestamp:Date.now()})}).catch(()=>{});
                // #endregion
              }}
              className="group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition cursor-pointer"
              aria-label="New Note (⌘N)"
            >
              <SquarePen className="w-3.5 h-3.5" />
              <ShortcutTip label="New Note (⌘N)" />
            </button>
            <button
              type="button"
              onClick={() => handleCreateFile('chat')}
              onMouseEnter={(e) => {
                const el = e.currentTarget;
                let dragAncestor = false;
                let node: HTMLElement | null = el.parentElement;
                while (node) {
                  if (getComputedStyle(node).getPropertyValue('-webkit-app-region') === 'drag') {
                    dragAncestor = true;
                    break;
                  }
                  node = node.parentElement;
                }
                // #region agent log
                fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'182c9d'},body:JSON.stringify({sessionId:'182c9d',runId:'pre-fix',hypothesisId:'B',location:'App.tsx:new-chat-hover',message:'header chat button hover',data:{title:el.title,region:getComputedStyle(el).getPropertyValue('-webkit-app-region'),dragAncestor,w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height},timestamp:Date.now()})}).catch(()=>{});
                // #endregion
                const tip = el.querySelector('[data-shortcut-tip]');
                // #region agent log
                fetch('http://127.0.0.1:7261/ingest/9daa6d63-9495-4d97-b812-0fe2753b6d28',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'182c9d'},body:JSON.stringify({sessionId:'182c9d',runId:'post-fix',hypothesisId:'B',location:'App.tsx:new-chat-tip',message:'custom chat tooltip',data:{present:Boolean(tip),opacity:tip?getComputedStyle(tip).opacity:null,text:tip?.textContent??null},timestamp:Date.now()})}).catch(()=>{});
                // #endregion
              }}
              className="group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition cursor-pointer"
              aria-label="New Chat (⌘⇧N)"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <ShortcutTip label="New Chat (⌘⇧N)" />
            </button>
          </div>

          {sidebarOpen && (
            <div
              onMouseDown={handleStartResizeSidebar}
              onDoubleClick={handleResetSidebarWidth}
              title="Drag to resize sidebar (double-click to reset)"
              className="app-no-drag group/resizer absolute top-0 -right-1 bottom-0 w-2 cursor-col-resize z-30 flex justify-center"
            >
              <div
                className={`w-[2px] h-full transition-colors ${
                  isResizingSidebar
                    ? 'bg-indigo-500'
                    : 'bg-transparent group-hover/resizer:bg-indigo-400/70'
                }`}
              />
            </div>
          )}
        </div>

        {/* Tab row. Split groups share this row so each pane's tabs sit where the single tab bar sits. */}
        <div
          className="flex min-w-0 flex-1 items-stretch border-b border-zinc-200"
          onDoubleClick={handleTabBarDoubleClick}
        >
          {layout.split ? (
            <>
              <div
                style={{ width: `${splitLeftRatio * 100}%` }}
                className="flex min-w-0 items-stretch border-r border-zinc-200/80"
              >
                {renderHistoryNav('main')}
                {renderTabStrip('main')}
              </div>
              <div
                data-no-window-zoom
                onMouseDown={() => setIsResizingSplit(true)}
                className="w-1 shrink-0 cursor-col-resize bg-zinc-100 hover:bg-indigo-400/60 transition-colors"
                title="Drag to resize split"
              />
              <div className="flex min-w-0 flex-1 items-stretch">
                {renderHistoryNav('split')}
                {renderTabStrip('split')}
              </div>
            </>
          ) : (
            <>
              {renderHistoryNav('main')}
              {renderTabStrip('main')}
              <div className="app-no-drag flex shrink-0 items-center bg-zinc-100/90 px-1.5">
                <button
                  type="button"
                  onClick={() => setLayout((prev) => splitEditorLayout(prev))}
                  aria-label="Split Editor Right"
                  title="Split Editor Right (⌘\)"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-800"
                >
                  <Columns2 className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Workspace Area: Unified Sidebar + Editor/Chat Body */}
      <div className="flex-1 flex min-h-0">
        {sidebarOpen && (
          <FileSidebar
            isSettingsOpen={settingsOpen}
            onOpenSettings={handleOpenSettings}
            width={sidebarWidth}
            isResizing={isResizingSidebar}
            onResizeStart={handleStartResizeSidebar}
            onResizeReset={handleResetSidebarWidth}
            projectPath={
              projects.find((project) => project.root === projectRoot)?.displayPath ?? projectRoot
            }
            files={files}
            activeFileId={activeTabId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenFile={handleOpenFile}
            onCreateFile={handleCreateFile}
            onCreateProject={handleCreateProject}
            onTagFile={handleTagFile}
            onCreateFolder={handleCreateFolder}
            onImport={handleImport}
            onOpenApiKeyModal={handleOpenSettings}
            onRenameFile={handleUpdateTitle}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onUpdateFileText={handleUpdatePlainFile}
            onCommitMetadata={commitWorkspaceMetadata}
            onUpdateSidebar={updateSidebarConfig}
            onLogout={handleLogout}
          />
        )}

        {/* Main Content Pane */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 min-h-0 flex flex-col">{renderMainWorkspace()}</div>
        </div>
      </div>

      {settingsOpen && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          workspaceName={activeWorkspace.name}
          workspaceEmoji={activeWorkspace.emoji}
          onUpdateWorkspace={updateActiveWorkspace}
          showFileSystem={showFileSystem}
          onShowFileSystemChange={(show) => updateSidebarConfig({ showFileSystem: show })}
          onCloseSettings={() => setSettingsOpen(false)}
        />
      )}

    </div>
  );
}
export default App;
