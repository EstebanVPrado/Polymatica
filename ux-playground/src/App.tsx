import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  PanelLeft,
  Plus,
  X,
  Terminal,
  ChevronLeft,
  ChevronRight,
  SquarePen,
  FileJson,
  FileText,
} from 'lucide-react';
import {
  BackendLog,
  ChatAttachment,
  ChatMessage,
  ChatMode,
  CHATS_FOLDER,
  createReferencesNote,
  INITIAL_FILES,
  INITIAL_LLM_PROVIDERS,
  NOTES_FOLDER,
  NoteBlock,
  OPENROUTER_MODELS,
  REFERENCES_FILE_ID,
  ReferenceRecord,
  SourceChip,
  withClaimOnReferencesNote,
  WorkspaceFile,
} from './mockData';
import {
  buildLiteratureReviewNote,
  chipsToLiteratureSources,
  mockSuggestSources,
} from './mockLiterature';
import { FileSidebar } from './components/FileSidebar';
import { BlockNoteEditor } from './components/BlockNoteEditor';
import { EnvFileEditor } from './components/EnvFileEditor';
import { AIChatScreen } from './components/AIChatScreen';
import { SettingsPage, WorkspaceSettings } from './components/SettingsPage';
import { LoginScreen } from './components/LoginScreen';

const SESSION_KEY = 'daedalus.session';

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
  if (!layout.split) return layout;
  return { main: layout.split, split: null, focused: 'main' };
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

export function App() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [files, setFiles] = useState<WorkspaceFile[]>(INITIAL_FILES);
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
    main: {
      tabs: ['note-welcome', 'note-roadmap', 'note-meeting'],
      activeTabId: 'note-welcome',
    },
    split: null,
    focused: 'main',
  });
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

  // Mock Backend Logs drawer & Workspace Settings state
  const [showBackendDrawer, setShowBackendDrawer] = useState(false);
  const [settings, setSettings] = useState<WorkspaceSettings>({
    vaultPath: '~/Documents/DaedalusVault',
    providers: INITIAL_LLM_PROVIDERS,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const vaultPath = settings.vaultPath;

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
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const [logs, setLogs] = useState<BackendLog[]>([
    {
      id: 'log-1',
      timestamp: '1:57:02 PM',
      service: 'electron.ipc',
      action: 'chokidar.watch',
      detail:
        'Watching ~/Documents/DaedalusVault/.daedalus (chats/, notes/, .env, .settings, and workspace.json) for .json, .env, .settings, and .md changes',
      status: 'ok',
    },
    {
      id: 'log-2',
      timestamp: '1:57:04 PM',
      service: 'openrouter.api',
      action: 'GET /api/v1/models',
      detail: 'Loaded 5 models (Claude 3.7 Sonnet, GPT-4o, DeepSeek R1, Gemini 2.5 Pro, Llama 3.3)',
      status: 'ok',
    },
  ]);

  const pushLog = (
    service: BackendLog['service'],
    action: string,
    detail: string,
    status: BackendLog['status'] = 'ok'
  ) => {
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now,
        service,
        action,
        detail,
        status,
      },
      ...prev.slice(0, 29),
    ]);
  };

  const handleOpenFile = (fileId: string, pane?: PaneKey) => {
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;
    setLayout((prev) => openFileInLayout(prev, fileId, pane));
    pushLog('fs.local', 'fs.readFile', targetFile.localPath);
  };

  const handleOpenCreatedNoteFromChat = (noteId: string, chatFileId: string) => {
    const note = files.find((f) => f.id === noteId);
    const chat = files.find((f) => f.id === chatFileId);
    if (!note || !chat) return;

    setLayout((prev) => openNoteBesideLayout(prev, chatFileId, noteId));
    pushLog('fs.local', 'fs.readFile', note.localPath);
  };

  const handleCloseTab = (paneKey: PaneKey, fileId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLayout((prev) => closeFileInLayout(prev, paneKey, fileId));
  };

  const handleCreateFile = (type: 'note' | 'chat', targetFolder?: string, pane?: PaneKey) => {
    const id = `${type}-${Date.now()}`;
    const count = files.filter((f) => f.type === type).length + 1;
    const defaultFolder = type === 'note' ? NOTES_FOLDER : CHATS_FOLDER;
    const folder = targetFolder ?? defaultFolder;
    const pathPrefix = folder ? `${vaultPath}/${folder}` : vaultPath;

    const newFile: WorkspaceFile =
      type === 'note'
        ? {
            id,
            name: `Untitled Note ${count}.md`,
            folder,
            type: 'note',
            extension: '.md',
            icon: '📝',
            updatedAt: 'Just now',
            localPath: `${pathPrefix}/Untitled Note ${count}.md`,
            blocks: [
              {
                id: `b-${Date.now()}-1`,
                type: 'h1',
                content: `Untitled Note ${count}`,
              },
              {
                id: `b-${Date.now()}-2`,
                type: 'paragraph',
                content: 'Start typing here or press "/" to open the BlockNote command menu...',
              },
            ],
          }
        : {
            id,
            name: `AI Thread ${count}.json`,
            folder,
            type: 'chat',
            extension: '.json',
            icon: '',
            updatedAt: 'Just now',
            localPath: `${pathPrefix}/AI Thread ${count}.json`,
            selectedModel: 'anthropic/claude-3.7-sonnet',
            messages: [],
          };

    setFiles((prev) => [newFile, ...prev]);
    pushLog('fs.local', 'fs.writeFile (create)', newFile.localPath);
    setLayout((prev) => openFileInLayout(prev, id, pane));
  };

  const handleUpdatePlainFile = (fileId: string, textContent: string) => {
    const target = files.find((f) => f.id === fileId);
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, textContent, updatedAt: 'Just now' } : f))
    );
    pushLog(
      'fs.local',
      `fs.writeFile (${target?.extension ?? '.env'})`,
      `Updated ${target?.localPath ?? fileId}`
    );
  };

  const handleUpdateBlocks = (fileId: string, blocks: NoteBlock[], reason: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, blocks, updatedAt: 'Just now' } : f))
    );
    pushLog('fs.local', 'fs.writeFile (.md)', reason);
  };

  const handleUpdateTitle = (fileId: string, newName: string) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== fileId) return f;
        const folder = f.folder ?? (f.type === 'chat' ? CHATS_FOLDER : NOTES_FOLDER);
        const pathPrefix = folder ? `${vaultPath}/${folder}` : vaultPath;
        return {
          ...f,
          name: newName,
          localPath: `${pathPrefix}/${newName}`,
          updatedAt: 'Just now',
        };
      })
    );
    pushLog('fs.local', 'fs.rename', `Renamed to ${newName}`);
  };

  const handleUpdateIcon = (fileId: string, icon: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, icon, updatedAt: 'Just now' } : f))
    );
    pushLog(
      'fs.local',
      'fs.writeFile (.md)',
      icon ? `Set note icon ${icon}` : 'Removed note icon'
    );
  };

  const handleDeleteFile = (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    if (!target || files.length <= 1) return;
    const remaining = files.filter((f) => f.id !== fileId);
    setFiles(remaining);
    setLayout((prev) => {
      const fallback = remaining[0].id;
      let next = prev;
      if (next.split?.tabs.includes(fileId)) next = closeFileInLayout(next, 'split', fileId);
      if (next.main.tabs.includes(fileId)) next = closeFileInLayout(next, 'main', fileId);
      if (next.main.tabs.includes(fileId)) {
        next = {
          ...next,
          main: {
            tabs: next.main.tabs.map((id) => (id === fileId ? fallback : id)),
            activeTabId: next.main.activeTabId === fileId ? fallback : next.main.activeTabId,
          },
        };
      }
      return next;
    });
    pushLog('fs.local', 'fs.unlink', `Deleted ${target.localPath}`);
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

  const runLiteratureSearch = (
    chatFileId: string,
    researchQuestion: string,
    approvedSources: ReturnType<typeof mockSuggestSources>
  ) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === chatFileId
          ? {
              ...f,
              literature: {
                phase: 'searching',
                researchQuestion,
                pendingSources: f.literature?.pendingSources ?? [],
                approvedSources,
                linkedReviewNoteId: f.literature?.linkedReviewNoteId,
              },
              updatedAt: 'Just now',
            }
          : f
      )
    );

    pushLog(
      'openrouter.api',
      'literature.search',
      `Mock retrieval across ${approvedSources.length} sources`,
      'streaming'
    );

    window.setTimeout(() => {
      const noteId = `note-lit-${Date.now()}`;
      const { title, blocks } = buildLiteratureReviewNote(
        researchQuestion,
        approvedSources
      );
      const pathPrefix = `${vaultPath}/${NOTES_FOLDER}`;

      const reviewNote: WorkspaceFile = {
        id: noteId,
        name: title,
        folder: NOTES_FOLDER,
        type: 'note',
        extension: '.md',
        icon: '📚',
        updatedAt: 'Just now',
        localPath: `${pathPrefix}/${title}`,
        blocks,
      };

      setFiles((prev) => {
        const next = [reviewNote, ...prev];
        return next.map((f) => {
          if (f.id !== chatFileId) return f;
          const completionMsg: ChatMessage = {
            id: `a-lit-${Date.now()}`,
            role: 'assistant',
            timestamp: 'Just now',
            content: `I saved the literature review in ${title}.`,
            literatureKind: 'literature_complete',
            createdFileId: noteId,
          };
          return {
            ...f,
            messages: [...(f.messages || []), completionMsg],
            literature: {
              phase: 'complete',
              researchQuestion,
              pendingSources: f.literature?.pendingSources ?? [],
              approvedSources,
              linkedReviewNoteId: noteId,
            },
            updatedAt: 'Just now',
          };
        });
      });

      setLayout((prev) => openNoteBesideLayout(prev, chatFileId, noteId));

      pushLog('fs.local', 'fs.writeFile (.md)', reviewNote.localPath);
      pushLog(
        'fs.local',
        'fs.writeFile (.json)',
        `Linked literature session ${chatFileId} → ${noteId}`
      );
    }, 1200);
  };

  const handleSendMessage = (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    urlSourceChips: SourceChip[] = [],
    attachments: ChatAttachment[] = []
  ) => {
    const chatFile = files.find((f) => f.id === chatFileId);
    const isLiterature = chatFile?.chatMode === 'literature';
    const researchQuestion =
      userText ||
      (attachments.length > 0
        ? `Review the attached ${attachments.map((item) => item.name).join(', ')}`
        : userText);

    const chips = isLiterature
      ? buildSourceChips(contextNoteIds, urlSourceChips)
      : [];

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: userText,
      timestamp: 'Just now',
      contextRefs: contextNoteIds,
      attachments: attachments.length > 0 ? attachments : undefined,
      sourceChips: isLiterature ? chips : undefined,
    };

    if (isLiterature && chips.length === 0) {
      const pending = mockSuggestSources(userText);
      const suggestMsg: ChatMessage = {
        id: `a-suggest-${Date.now()}`,
        role: 'assistant',
        timestamp: 'Just now',
        content:
          'I picked candidate papers for your question. Adjust the checklist, then **Approve & run search**.',
        literatureKind: 'source_suggestions',
      };
      setFiles((prev) =>
        prev.map((f) =>
          f.id === chatFileId
            ? {
                ...f,
                messages: [...(f.messages || []), userMsg, suggestMsg],
                literature: {
                  phase: 'awaiting_approval',
                  researchQuestion,
                  pendingSources: pending,
                  approvedSources: [],
                  linkedReviewNoteId: f.literature?.linkedReviewNoteId,
                },
                updatedAt: 'Just now',
              }
            : f
        )
      );
      pushLog('openrouter.api', 'literature.suggest', `Proposed ${pending.length} mock sources`);
      return;
    }

    setFiles((prev) =>
      prev.map((f) =>
        f.id === chatFileId
          ? {
              ...f,
              messages: [...(f.messages || []), userMsg],
              literature: isLiterature
                ? {
                    phase: f.literature?.phase ?? 'idle',
                    researchQuestion,
                    pendingSources: f.literature?.pendingSources ?? [],
                    approvedSources: f.literature?.approvedSources ?? [],
                    linkedReviewNoteId: f.literature?.linkedReviewNoteId,
                  }
                : f.literature,
              updatedAt: 'Just now',
            }
          : f
      )
    );

    if (isLiterature) {
      const approved = chipsToLiteratureSources(chips, files);
      runLiteratureSearch(chatFileId, researchQuestion, approved);
      return;
    }

    const modelObj =
      OPENROUTER_MODELS.find((m) => m.id === modelId) || OPENROUTER_MODELS[0];
    const referencedNames = contextNoteIds
      .map((id) => files.find((f) => f.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const extraLabel = attachments
      .filter((item) => item.kind !== 'note')
      .map((item) => {
        if (item.kind === 'chat' && item.fileId) {
          const count = files.find((f) => f.id === item.fileId)?.messages?.length ?? 0;
          return count > 0 ? `${item.name} (${count} messages)` : item.name;
        }
        return item.name;
      })
      .join(', ');
    const contextLead = [
      referencedNames ? `local context from **@${referencedNames}**` : '',
      extraLabel ? `attachments **${extraLabel}**` : '',
    ]
      .filter(Boolean)
      .join(' and ');
    const quoted = (userText || attachments.map((item) => item.name).join(', ')).slice(0, 75);

    pushLog(
      'openrouter.api',
      `POST /v1/chat/completions`,
      `model="${modelId}" context=[${referencedNames || 'none'}] attachments=[${
        attachments.map((item) => item.name).join(', ') || 'none'
      }]`,
      'streaming'
    );

    setTimeout(() => {
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        model: modelId,
        timestamp: 'Just now',
        tokens: 284,
        cost: '$0.0009',
        content: `**[Mocked ${modelObj.name} via OpenRouter]**\n\nI analyzed your prompt${
          contextLead ? ` along with ${contextLead}` : ''
        }:\n\n• Everything in this thread is serialized directly to \`${
          files.find((f) => f.id === chatFileId)?.localPath
        }\`.\n• You can click **"Insert into..."** below to push these structured BlockNote blocks straight into your open Markdown editor pane.`,
        suggestedBlocks: [
          {
            id: `sb-${Date.now()}-1`,
            type: 'callout',
            calloutIcon: '✨',
            content: `AI Synthesis (${modelObj.name}): "${quoted}"`,
          },
          {
            id: `sb-${Date.now()}-2`,
            type: 'todo',
            checked: false,
            content: `Review generated blocks and verify local .md file sync on disk`,
          },
        ],
      };

      setFiles((prev) =>
        prev.map((f) =>
          f.id === chatFileId
            ? {
                ...f,
                messages: [...(f.messages || []), assistantMsg],
                updatedAt: 'Just now',
              }
            : f
        )
      );

      pushLog(
        'fs.local',
        'fs.writeFile (.json)',
        `Updated transcript ${files.find((f) => f.id === chatFileId)?.localPath}`
      );
    }, 600);
  };

  const handleChangeChatMode = (chatFileId: string, mode: ChatMode) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === chatFileId
          ? {
              ...f,
              chatMode: mode,
              literature:
                mode === 'literature'
                  ? f.literature ?? {
                      phase: 'idle',
                      researchQuestion: '',
                      pendingSources: [],
                      approvedSources: [],
                    }
                  : f.literature,
            }
          : f
      )
    );
    pushLog('electron.ipc', 'chat.setMode', `${chatFileId} → ${mode}`);
  };

  const handleTogglePendingSource = (chatFileId: string, sourceId: string) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== chatFileId || !f.literature) return f;
        return {
          ...f,
          literature: {
            ...f.literature,
            pendingSources: f.literature.pendingSources.map((s) =>
              s.id === sourceId ? { ...s, selected: !s.selected } : s
            ),
          },
        };
      })
    );
  };

  const handleApproveLiteratureSources = (chatFileId: string) => {
    const chat = files.find((f) => f.id === chatFileId);
    if (!chat?.literature) return;
    const selected = chat.literature.pendingSources.filter((s) => s.selected);
    if (selected.length === 0) return;
    const question = chat.literature.researchQuestion || 'Research question';
    runLiteratureSearch(chatFileId, question, selected);
  };

  const handleSaveClaimFromPaper = (noteFileId: string, block: NoteBlock) => {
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

    const existing =
      files.find((f) => f.id === REFERENCES_FILE_ID) ??
      files.find((f) => f.blocks?.some((b) => b.type === 'referencesTable'));

    if (!existing) {
      const created = createReferencesNote([row]);
      setFiles((prev) => [created, ...prev]);
      setLayout((prev) => openFileInLayout(prev, created.id));
      pushLog(
        'fs.local',
        'fs.writeFile (.daedalus/notes/references.md)',
        `Created references note with claim from ${block.paperTitle}`
      );
      return;
    }

    setFiles((prev) =>
      prev.map((f) => (f.id === existing.id ? withClaimOnReferencesNote(f, row) : f))
    );
    pushLog(
      'fs.local',
      'fs.writeFile (.daedalus/notes/references.md)',
      `Saved claim from ${block.paperTitle} • ${existing.localPath}`
    );
  };

  const handleChatWithPaper = (noteFileId: string, block: NoteBlock) => {
    const id = `chat-paper-${Date.now()}`;
    const title = `Chat — ${(block.paperTitle || 'Paper').slice(0, 42)}.json`;
    const pathPrefix = `${vaultPath}/${CHATS_FOLDER}`;
    const newChat: WorkspaceFile = {
      id,
      name: title,
      folder: CHATS_FOLDER,
      type: 'chat',
      extension: '.json',
      icon: '📄',
      updatedAt: 'Just now',
      localPath: `${pathPrefix}/${title}`,
      selectedModel: OPENROUTER_MODELS[0].id,
      chatMode: 'agent',
      messages: [
        {
          id: `sys-${Date.now()}`,
          role: 'system',
          content: `You are discussing: ${block.paperTitle}`,
          timestamp: 'Just now',
        },
        {
          id: `u-${Date.now()}`,
          role: 'user',
          content: `Summarize how "${block.paperTitle}" relates to the literature review in the linked note.`,
          timestamp: 'Just now',
          contextRefs: [noteFileId],
        },
      ],
    };
    setFiles((prev) => [newChat, ...prev]);
    setLayout((prev) => openFileInLayout(prev, id));
    pushLog('fs.local', 'fs.writeFile (create)', `Paper-scoped chat for ${block.paperTitle}`);
  };

  const handleChangeModel = (chatFileId: string, modelId: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === chatFileId ? { ...f, selectedModel: modelId } : f))
    );
    pushLog('openrouter.api', 'router.setModel', `Switched thread model to ${modelId}`);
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

  const activeFile = files.find((f) => f.id === activeTabId) || files[0];
  const allNotes = files.filter((f) => f.type === 'note');
  const activeNoteForInsert =
    activeFile.type === 'note' ? activeFile : allNotes[0];

  const handleUpdateSettings = (next: WorkspaceSettings, logDetail?: string) => {
    setSettings(next);
    if (logDetail) {
      pushLog('electron.ipc', 'config.save', logDetail);
    }
  };

  const renderPaneContent = (paneFile: WorkspaceFile) => {
    if (paneFile.type === 'env' || paneFile.type === 'settings' || paneFile.type === 'workspace') {
      return <EnvFileEditor file={paneFile} onUpdateText={handleUpdatePlainFile} />;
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
        onInsertBlocksIntoNote={handleInsertBlocksIntoNote}
        onChangeChatMode={handleChangeChatMode}
        onTogglePendingSource={handleTogglePendingSource}
        onApproveLiteratureSources={handleApproveLiteratureSources}
        onToggleCreatedFile={(noteId) =>
          handleOpenCreatedNoteFromChat(noteId, paneFile.id)
        }
        openBesideNoteId={noteBesideChat(layout, paneFile.id, files)}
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
    const canClose = Boolean(layout.split) || pane.tabs.length > 1;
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
                  title="Close Tab"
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
          title="New Note Tab (.md)"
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
    const leftFile = files.find((f) => f.id === layout.main.activeTabId) ?? activeFile;
    const rightPane = layout.split;
    const rightFile = rightPane
      ? files.find((f) => f.id === rightPane.activeTabId)
      : undefined;

    if (!layout.split || !rightFile) {
      const canSplitOff = tabDrag != null && layout.main.tabs.length > 1;
      return (
        <div data-editor-surface className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {renderPaneContent(leftFile)}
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
          {renderEditorGroup('main', leftFile)}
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

  if (!sessionEmail) {
    return (
      <LoginScreen
        onAuthenticated={(email) => {
          try {
            sessionStorage.setItem(SESSION_KEY, email);
          } catch {
            // Storage can be unavailable; the in-memory session still opens the workspace.
          }
          setSessionEmail(email);
        }}
      />
    );
  }

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage can be unavailable; clearing the in-memory session still returns to sign-in.
    }
    setSessionEmail(null);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-white text-zinc-900 overflow-hidden select-none">
      {/* Notion-style macOS Upper Bar with integrated Tabs */}
      <header className="app-drag-region relative z-40 h-10 shrink-0 bg-zinc-100/90 flex items-stretch">
        {/* Left Sidebar Header Section: Traffic Lights + Sidebar Toggle + Quick New Note */}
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
              onClick={() => handleCreateFile('note')}
              className="app-no-drag p-1 rounded-md text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition cursor-pointer"
              title="New Note (.md)"
            >
              <SquarePen className="w-3.5 h-3.5" />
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
        <div className="flex min-w-0 flex-1 items-stretch border-b border-zinc-200">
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
            files={files}
            activeFileId={activeTabId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenFile={handleOpenFile}
            onCreateFile={handleCreateFile}
            onOpenApiKeyModal={handleOpenSettings}
            onRenameFile={handleUpdateTitle}
            onDeleteFile={handleDeleteFile}
            onUpdateFileText={handleUpdatePlainFile}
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
          onCloseSettings={() => setSettingsOpen(false)}
        />
      )}

      {/* Collapsible Mock Backend IPC & OpenRouter Activity Drawer */}
      {showBackendDrawer && (
        <div className="h-44 shrink-0 border-t border-zinc-200 bg-zinc-50 px-4 py-2.5 flex flex-col font-mono text-xs">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-200">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-semibold text-zinc-800">
                MOCKED ELECTRON MAIN PROCESS & OPENROUTER LOGS
              </span>
              <span className="text-[11px] text-zinc-500">
                (Every file write & LLM call is simulated in-memory)
              </span>
            </div>
            <button
              onClick={() => setShowBackendDrawer(false)}
              className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
            >
              Close ×
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center gap-3 text-[11px]">
                <span className="text-zinc-400 shrink-0">{log.timestamp}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-medium shrink-0 ${
                    log.service === 'openrouter.api'
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : log.service === 'fs.local'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {log.service}
                </span>
                <span className="text-zinc-800 font-semibold shrink-0">{log.action}</span>
                <span className="text-zinc-600 truncate">{log.detail}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
