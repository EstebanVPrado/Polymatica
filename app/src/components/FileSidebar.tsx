import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  FolderOpen,
  Link2,
  Mail,
  PanelRight,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import { openFeedback } from '../feedback';
import { NotesTree } from './NotesTree';
import { ProjectSwitcher } from './ProjectSwitcher';
import {
  buildNoteForest,
  noteDisplayTitle,
  noteRelPath,
  type NoteTreeNode,
} from '@shared/notePages';
import {
  CHATS_FOLDER,
  POLYMATICA_FOLDER,
  FILES_FOLDER,
  NOTES_FOLDER,
  REFS_FOLDER,
  isDraftFileId,
  isSidebarNote,
  parseWorkspaceMetadata,
  sidebarConfigOf,
  sidebarModuleOptionsOf,
  isSidebarChat,
  isSidebarModuleId,
  sidebarChatLabel,
  userProjects,
  matchesProjectFilter,
  workspaceStoresSidebarOrder,
  WorkspaceFile,
  WorkspaceMetadata,
  type SidebarConfig,
  type SidebarModuleOptions,
} from '@shared/types';
import { MENU_DANGER_CLASS, MENU_ITEM_CLASS, MENU_PANEL_CLASS } from './solidChrome';
import {
  EMPTY_ROW_CLASS,
  GhostActionButton,
  LibraryAddActions,
  ProjectAddActions,
  ProjectTagActions,
  RenameMenuItem,
  ROOT_DROP_RING_CLASS,
  ViewAllRow,
  VIEW_ALL_EMPTY_CLASS,
} from './sidebar/sidebarActions';
import { FloatingRowMenu } from './sidebar/sidebarMenus';
import { ModuleOptionsMenu } from './sidebar/ModuleOptionsMenu';
import { sidebarRows } from './sidebar/sidebarRows';
import {
  LIBRARY_MOVE_MIME,
  MODULE_META,
  compareSidebarItems,
  defaultCollapsedModules,
  dropEdgeForPointer,
  manualRank,
  movePath,
  readLegacyCollapsedModules,
  readLegacySidebarModuleOrder,
  reorderVisibleModules,
  useRecordState,
  type ModuleDropEdge,
  type SidebarModule,
} from './sidebar/sidebarState';
import { UserNameDropdown } from './sidebar/UserNameDropdown';

const SIDEBAR_REORDER_MIME = 'application/x-polymatica-sidebar-reorder';

export type { SidebarModule } from './sidebar/sidebarState';
export {
  defaultCollapsedModules,
  readLegacyCollapsedModules,
  readLegacySidebarModuleOrder,
} from './sidebar/sidebarState';
export { UserNameDropdown } from './sidebar/UserNameDropdown';

export interface FileSidebarProps {
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  width?: number;
  /** §2.4: space kept clear at the panel top for the floating window controls. */
  contentTopInset?: number;
  isResizing?: boolean;
  onResizeStart?: (e: React.MouseEvent) => void;
  onResizeReset?: () => void;
  activeProject?: string | null;
  projectsOrder?: string[];
  onSelectProject?: (folder: string | null) => void;
  onReorderProjects?: (order: string[]) => void;
  onOpenProjectTab?: (folder: string) => void;
  onOpenViewAll?: (moduleId: SidebarModule) => void;
  /** Render one module's full list in a canvas tab. */
  viewAllModule?: SidebarModule;
  files: WorkspaceFile[];
  activeFileId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenFile: (fileId: string) => void;
  onCreateFile: (type: 'note' | 'chat', targetFolder?: string) => void;
  onCreateProject?: (
    name: string,
    emoji?: string
  ) => Promise<{ id: string; name: string; folder: string } | null>;
  onTagFile?: (fileId: string, destFolder: string) => void;
  onMoveFile?: (fileId: string, destFolder: string) => void;
  onOpenApiKeyModal: () => void;
  onRenameFile?: (fileId: string, newName: string) => void;
  onDuplicateFile?: (fileId: string) => void;
  onDeleteFile?: (fileId: string) => void;
  onUpdateFileText?: (fileId: string, textContent: string) => void;
  onCommitMetadata?: (metadata: WorkspaceMetadata) => void;
  onUpdateSidebar?: (patch: Partial<SidebarConfig>) => void;
  onCreateFolder?: (
    name: string,
    parent?: string
  ) => void | Promise<string | null | void>;
  onCreatePlainFile?: (
    name: string,
    parent?: string
  ) => void | Promise<{ id: string; name: string } | null | void>;
  onImport?: (kind: 'file' | 'folder', parent?: string) => void;
  onLogout?: () => void;
  favorites?: string[];
  notesExpanded?: string[];
  onToggleFavorite?: (rel: string) => void;
  onToggleNoteExpanded?: (rel: string) => void;
  onNestNote?: (childId: string, parentId: string | null) => void;
  onNoteReorder?: (childId: string, order: number) => void;
  onCreateChildNote?: (parentId: string) => void;
  onCopyNotePath?: (rel: string) => void;
  onRevealFile?: (fileId: string) => void;
  onOpenNoteInSplit?: (fileId: string) => void;
  modulesCollapsed?: Record<SidebarModule, boolean>;
  onModulesCollapsedChange?: (next: Record<SidebarModule, boolean>) => void;
  expandedFolders?: Record<string, boolean>;
  onExpandedFoldersChange?: (next: Record<string, boolean>) => void;
  favoriteExpandedFolders?: Record<string, boolean>;
  onFavoriteExpandedFoldersChange?: (next: Record<string, boolean>) => void;
  favoriteExpandedNotes?: Record<string, boolean>;
  onFavoriteExpandedNotesChange?: (next: Record<string, boolean>) => void;
}

export const FileSidebar: React.FC<FileSidebarProps> = ({
  isSettingsOpen = false,
  onOpenSettings,
  width = 240,
  contentTopInset = 0,
  isResizing = false,
  onResizeStart,
  onResizeReset,
  activeProject = null,
  projectsOrder = [],
  onSelectProject,
  onReorderProjects,
  onOpenProjectTab,
  files,
  activeFileId,
  searchQuery,
  onSearchChange,
  onOpenFile,
  onCreateFile,
  onCreateProject,
  onTagFile,
  onMoveFile,
  onOpenApiKeyModal,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onUpdateFileText,
  onCommitMetadata,
  onUpdateSidebar,
  onCreateFolder,
  onCreatePlainFile,
  onImport,
  onLogout,
  favorites = [],
  notesExpanded = [],
  onToggleFavorite,
  onToggleNoteExpanded,
  onNestNote,
  onNoteReorder,
  onCreateChildNote,
  onCopyNotePath,
  onRevealFile,
  onOpenNoteInSplit,
  modulesCollapsed: modulesCollapsedProp,
  onModulesCollapsedChange,
  expandedFolders: expandedFoldersProp,
  onExpandedFoldersChange,
  favoriteExpandedFolders: favoriteExpandedFoldersProp,
  onFavoriteExpandedFoldersChange,
  favoriteExpandedNotes: favoriteExpandedNotesProp,
  onFavoriteExpandedNotesChange,
  onOpenViewAll,
  viewAllModule,
}) => {
  const isViewAll = viewAllModule !== undefined;
  const [expandedFolders, setExpandedFolders] = useRecordState(
    expandedFoldersProp,
    onExpandedFoldersChange,
    {
      [POLYMATICA_FOLDER]: false,
      [CHATS_FOLDER]: false,
      [NOTES_FOLDER]: false,
      [REFS_FOLDER]: false,
    }
  );
  // The Favorites module keeps its own open/closed rows, independent of Files and Notes.
  const [favoriteExpandedFolders, setFavoriteExpandedFolders] = useRecordState(
    favoriteExpandedFoldersProp,
    onFavoriteExpandedFoldersChange,
    {}
  );
  const [favoriteExpandedNotes, setFavoriteExpandedNotes] = useRecordState(
    favoriteExpandedNotesProp,
    onFavoriteExpandedNotesChange,
    {}
  );
  const [showRootAddMenu, setShowRootAddMenu] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [renameKey, setRenameKey] = useState<string | null>(null);
  const [renameInitial, setRenameInitial] = useState('');

  useEffect(() => {
    if (isViewAll || !isDraftFileId(activeFileId)) return;
    const row = document.querySelector(
      `[data-note-tree-row="${CSS.escape(activeFileId)}"], [data-chat-row="${CSS.escape(activeFileId)}"]`
    );
    if (row instanceof HTMLElement) row.scrollIntoView({ block: 'nearest' });
  }, [activeFileId, isViewAll]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const moduleListRef = useRef<HTMLDivElement | null>(null);
  const filesAddRef = useRef<HTMLButtonElement | null>(null);
  const filesMenuRef = useRef<HTMLDivElement | null>(null);
  const draggingIdRef = useRef<SidebarModule | null>(null);
  const suppressHeaderClickRef = useRef(false);
  const seededSidebarFor = useRef<string | null>(null);

  const workspaceFile = files.find((file) => file.type === 'workspace');
  const sidebar = sidebarConfigOf(parseWorkspaceMetadata(workspaceFile?.textContent));
  const showFileSystem = true;
  const fileHasOrder = workspaceStoresSidebarOrder(workspaceFile?.textContent);
  const fileOrderKey = fileHasOrder ? sidebar.moduleOrder.join('\0') : '';

  const moduleOptions: Record<SidebarModule, SidebarModuleOptions> = {
    favorites: sidebarModuleOptionsOf(sidebar, 'favorites'),
    notes: sidebarModuleOptionsOf(sidebar, 'notes'),
    chat: sidebarModuleOptionsOf(sidebar, 'chat'),
    files: sidebarModuleOptionsOf(sidebar, 'files'),
  };

  const [moduleOrder, setModuleOrder] = useState<SidebarModule[]>(
    readLegacySidebarModuleOrder
  );
  const [appliedOrderKey, setAppliedOrderKey] = useState<string | null>(null);
  if (fileHasOrder && appliedOrderKey !== fileOrderKey) {
    setModuleOrder(sidebar.moduleOrder);
    setAppliedOrderKey(fileOrderKey);
  }
  const [collapsedModules, setCollapsedModules] = useRecordState(
    modulesCollapsedProp,
    onModulesCollapsedChange,
    defaultCollapsedModules()
  );
  const [draggingId, setDraggingId] = useState<SidebarModule | null>(null);
  const [dragOver, setDragOver] = useState<{
    id: SidebarModule;
    edge: ModuleDropEdge;
  } | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [libraryDragId, setLibraryDragId] = useState<string | null>(null);
  const [moveDropTargetId, setMoveDropTargetId] = useState<string | null>(null);
  const [moduleMenu, setModuleMenu] = useState<{
    moduleId: SidebarModule;
    anchor: HTMLElement;
  } | null>(null);
  const [reorderDrag, setReorderDrag] = useState<{
    moduleId: SidebarModule;
    id: string;
  } | null>(null);
  const reorderDragRef = useRef<{ moduleId: SidebarModule; id: string } | null>(null);
  const [reorderOver, setReorderOver] = useState<{
    id: string;
    edge: ModuleDropEdge;
  } | null>(null);
  const [filesMenuPos, setFilesMenuPos] = useState<{
    top: number;
    left: number;
  } | null>(null);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  React.useEffect(() => {
    if (isViewAll) return;
    if (!workspaceFile?.textContent?.trim() || !onUpdateSidebar) return;
    if (seededSidebarFor.current === workspaceFile.id) return;
    if (workspaceStoresSidebarOrder(workspaceFile.textContent)) {
      seededSidebarFor.current = workspaceFile.id;
      return;
    }
    seededSidebarFor.current = workspaceFile.id;
    onUpdateSidebar({ moduleOrder: readLegacySidebarModuleOrder() });
  }, [workspaceFile, onUpdateSidebar, isViewAll]);

  const commitModuleOrder = (next: SidebarModule[]) => {
    setModuleOrder(next);
    onUpdateSidebar?.({ moduleOrder: next });
  };

  React.useEffect(() => {
    if (!showRootAddMenu) return;
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (filesMenuRef.current?.contains(target)) return;
      if (filesAddRef.current?.contains(target)) return;
      setShowRootAddMenu(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowRootAddMenu(false);
    };
    const closeMenu = () => setShowRootAddMenu(false);
    window.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', closeMenu);
    const list = moduleListRef.current;
    list?.addEventListener('scroll', closeMenu);
    return () => {
      window.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', closeMenu);
      list?.removeEventListener('scroll', closeMenu);
    };
  }, [showRootAddMenu]);

  const placeFilesMenu = () => {
    const button = filesAddRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const menuWidth = filesMenuRef.current?.offsetWidth || 192;
    const menuHeight = filesMenuRef.current?.offsetHeight || 0;
    let left = rect.right - menuWidth;
    if (left < 8) left = 8;
    if (left + menuWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuWidth - 8);
    }
    let top = rect.bottom + 4;
    if (menuHeight > 0) {
      const spaceBelow = window.innerHeight - top;
      const spaceAbove = rect.top - 4;
      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        top = Math.max(8, rect.top - menuHeight - 4);
      }
    }
    setFilesMenuPos((prev) => {
      if (
        prev &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.left - left) < 0.5
      ) {
        return prev;
      }
      return { top, left };
    });
  };

  React.useLayoutEffect(() => {
    if (!showRootAddMenu) return;
    placeFilesMenu();
  }, [showRootAddMenu]);

  React.useLayoutEffect(() => {
    if (!dragOver || dragOver.edge !== 'after' || !draggingId) return;
    const visible = moduleOrder.filter((id) => showFileSystem || id !== 'files');
    if (dragOver.id !== visible[visible.length - 1]) return;
    const list = moduleListRef.current;
    const end = list?.querySelector('[data-module-drop-end]');
    if (!list || !(end instanceof HTMLElement)) return;
    const listRect = list.getBoundingClientRect();
    const endRect = end.getBoundingClientRect();
    if (endRect.bottom > listRect.bottom) {
      list.scrollTop += endRect.bottom - listRect.bottom;
    } else if (endRect.top < listRect.top) {
      list.scrollTop -= listRect.top - endRect.top;
    }
  }, [dragOver, draggingId, moduleOrder, showFileSystem]);

  const toggleModuleCollapsed = (moduleId: SidebarModule) => {
    setCollapsedModules((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  };

  const expandModule = (moduleId: SidebarModule) => {
    setCollapsedModules((prev) =>
      prev[moduleId] ? { ...prev, [moduleId]: false } : prev
    );
  };

  const toggleFilesAddMenu = () => {
    expandModule('files');
    if (showRootAddMenu) {
      setShowRootAddMenu(false);
      setFilesMenuPos(null);
      return;
    }
    if (!filesAddRef.current) return;
    placeFilesMenu();
    setShowRootAddMenu(true);
  };

  const moveModuleBy = (moduleId: SidebarModule, delta: number) => {
    const visible = moduleOrder.filter((id) => showFileSystem || id !== 'files');
    const index = visible.indexOf(moduleId);
    const target = visible[index + delta];
    if (index < 0 || !target) return;
    commitModuleOrder(
      reorderVisibleModules(
        moduleOrder,
        showFileSystem,
        moduleId,
        target,
        delta > 0 ? 'after' : 'before'
      )
    );
    window.requestAnimationFrame(() => {
      const handle = document.querySelector(
        `[data-module-handle="${moduleId}"]`
      );
      if (handle instanceof HTMLElement) handle.focus();
    });
  };

  const toggleFolder = (folderKey: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folderKey]: !prev[folderKey] }));
  };

  const toggleFavoriteFolder = (folderKey: string) => {
    setFavoriteExpandedFolders((prev) => ({ ...prev, [folderKey]: !prev[folderKey] }));
  };

  const toggleFavoriteNote = (noteKey: string) => {
    setFavoriteExpandedNotes((prev) => ({ ...prev, [noteKey]: !prev[noteKey] }));
  };

  const ensureFolderExpanded = (folderKey: string) => {
    setExpandedFolders((prev) => {
      const next: Record<string, boolean> = { ...prev, [folderKey]: true };
      if (folderKey.startsWith(`${POLYMATICA_FOLDER}/`)) next[POLYMATICA_FOLDER] = true;
      const parts = folderKey.split('/');
      for (let index = 1; index < parts.length; index += 1) {
        next[parts.slice(0, index).join('/')] = true;
      }
      return next;
    });
  };

  const projectPathOf = (file: WorkspaceFile) =>
    file.folder ? `${file.folder}/${file.name}` : file.name;

  const projectList = userProjects(files);
  const projectFolders = new Set(projectList.map((project) => project.folder));
  const matchesQuery = (file: WorkspaceFile) =>
    file.name.toLowerCase().includes(searchQuery.toLowerCase());

  const chatManualRank = manualRank(sidebar.manualOrder?.chat);
  const chatFilesAll = files
    .filter((file) => isSidebarChat(file, projectFolders) && matchesQuery(file))
    .filter((file) => matchesProjectFilter(file, activeProject, files))
    .sort((a, b) =>
      compareSidebarItems(
        a,
        b,
        moduleOptions.chat.sort,
        chatManualRank,
        projectPathOf,
        sidebarChatLabel
      )
    );
  const chatLimit = isViewAll ? chatFilesAll.length : moduleOptions.chat.show;
  const chatFiles = chatFilesAll.slice(0, chatLimit);
  const chatHasMore = chatFilesAll.length > chatLimit;

  const noteFiles = files
    .filter((file) => isSidebarNote(file, projectFolders))
    .filter((file) => matchesProjectFilter(file, activeProject, files));

  const isProjectEntry = (file: WorkspaceFile) => {
    if (file.type !== 'file' && file.type !== 'folder') return false;
    if (!file.name || file.name.startsWith('.')) return false;
    const rel = projectPathOf(file);
    return rel.startsWith(`${FILES_FOLDER}/`);
  };

  const libraryVisible = (file: WorkspaceFile) => {
    if (!activeProject) return true;
    if (file.project === activeProject) return true;
    if (file.type !== 'folder') return false;
    const prefix = projectPathOf(file);
    return files.some((child) => {
      if (child.project !== activeProject) return false;
      return projectPathOf(child).startsWith(`${prefix}/`);
    });
  };

  const entryMatchesSearch = (file: WorkspaceFile): boolean => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    if (file.name.toLowerCase().includes(query)) return true;
    if (file.type !== 'folder') return false;
    const prefix = projectPathOf(file);
    return files.some(
      (child) =>
        isProjectEntry(child) &&
        (child.folder === prefix || child.folder.startsWith(`${prefix}/`)) &&
        child.name.toLowerCase().includes(query)
    );
  };

  const fileManualRank = manualRank(sidebar.manualOrder?.files);
  const sortFileEntries = (entries: WorkspaceFile[]) =>
    entries.sort((a, b) =>
      compareSidebarItems(
        a,
        b,
        moduleOptions.files.sort,
        fileManualRank,
        projectPathOf,
        (file) => file.name
      )
    );
  const entriesIn = (parent: string) =>
    sortFileEntries(
      files.filter(
        (file) =>
          isProjectEntry(file) &&
          libraryVisible(file) &&
          file.folder === parent &&
          entryMatchesSearch(file)
      )
    );

  const topFileEntries = entriesIn(FILES_FOLDER);
  const fileLimit = isViewAll ? topFileEntries.length : moduleOptions.files.show;
  const visibleTopFileEntries = topFileEntries.slice(0, fileLimit);
  const filesHasMore = topFileEntries.length > fileLimit;

  // The library is empty only when `files/` holds nothing to list, regardless of
  // the current search or project filter.
  const libraryIsEmpty = !files.some(
    (file) => isProjectEntry(file) && file.folder === FILES_FOLDER
  );

  const favoriteLabel = (file: WorkspaceFile) => {
    if (file.type === 'note') return noteDisplayTitle(file);
    if (file.type === 'chat') return sidebarChatLabel(file);
    return file.name;
  };

  const favoriteProjectName = (file: WorkspaceFile) => {
    if (activeProject !== null || !file.project) return undefined;
    if (file.type === 'file' || file.type === 'folder') {
      const parent = files.find((item) => projectPathOf(item) === file.folder);
      if (parent?.project === file.project) return undefined;
    }
    return projectList.find((project) => project.folder === file.project)?.name;
  };

  const favoriteMatchesProject = (file: WorkspaceFile) => {
    if (activeProject === null) return true;
    if (file.type === 'note') return file.project === activeProject;
    return matchesProjectFilter(file, activeProject, files);
  };

  const favoriteQuery = searchQuery.trim().toLowerCase();
  const favoriteExpandedNotePaths = new Set(
    Object.entries(favoriteExpandedNotes)
      .filter(([, open]) => open)
      .map(([rel]) => rel)
  );

  // Index subpages once so a favorite note can reveal its descendants in place.
  const noteChildrenByRel = new Map<string, WorkspaceFile[]>();
  const collectNoteChildren = (nodes: NoteTreeNode[]) => {
    for (const node of nodes) {
      noteChildrenByRel.set(
        noteRelPath(node.file),
        node.children.map((child) => child.file)
      );
      collectNoteChildren(node.children);
    }
  };
  collectNoteChildren(buildNoteForest(noteFiles, moduleOptions.notes.sort));

  const noteMatchesFavoriteQuery = (file: WorkspaceFile): boolean => {
    if (!favoriteQuery) return true;
    if (favoriteLabel(file).toLowerCase().includes(favoriteQuery)) return true;
    const children = noteChildrenByRel.get(noteRelPath(file)) ?? [];
    return children.some(noteMatchesFavoriteQuery);
  };

  const favoriteSeen = new Set<string>();
  const favoriteManualRank = manualRank(favorites);
  const favoriteItemsAll = favorites
    .flatMap((rel) => {
      if (favoriteSeen.has(rel)) return [];
      const file = files.find((item) => !isDraftFileId(item.id) && projectPathOf(item) === rel);
      if (!file) return [];
      const eligible =
        (file.type === 'note' && isSidebarNote(file, projectFolders)) ||
        (file.type === 'chat' && isSidebarChat(file, projectFolders)) ||
        isProjectEntry(file);
      if (!eligible || !favoriteMatchesProject(file)) return [];
      if (favoriteQuery && !favoriteLabel(file).toLowerCase().includes(favoriteQuery)) return [];
      favoriteSeen.add(rel);
      return [file];
    })
    .sort((a, b) =>
      compareSidebarItems(
        a,
        b,
        moduleOptions.favorites.sort,
        favoriteManualRank,
        projectPathOf,
        favoriteLabel
      )
    );
  const favoriteLimit = isViewAll
    ? favoriteItemsAll.length
    : moduleOptions.favorites.show;
  const favoriteItems = favoriteItemsAll.slice(0, favoriteLimit);
  const favoritesHasMore = favoriteItemsAll.length > favoriteLimit;

  const isFavorited = (file: WorkspaceFile) => favorites.includes(projectPathOf(file));

  const canReorder = (moduleId: SidebarModule) =>
    moduleOptions[moduleId].sort === 'manual';

  const beginReorder = (
    event: React.DragEvent<HTMLElement>,
    moduleId: SidebarModule,
    id: string
  ): boolean => {
    if (!canReorder(moduleId) || !event.altKey) return false;
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(SIDEBAR_REORDER_MIME, `${moduleId}\u0000${id}`);
    const next = { moduleId, id };
    reorderDragRef.current = next;
    setReorderDrag(next);
    setReorderOver(null);
    setDraggingItemId(id);
    return true;
  };

  const overReorder = (
    event: React.DragEvent<HTMLElement>,
    moduleId: SidebarModule,
    id: string
  ) => {
    const drag = reorderDragRef.current;
    if (!drag || drag.moduleId !== moduleId || drag.id === id) return;
    const from = files.find((file) => file.id === drag.id);
    const target = files.find((file) => file.id === id);
    if (!from || !target) return;
    if (moduleId === 'files' && from.folder !== target.folder) return;
    if (moduleId === 'favorites') {
      const fromPath = projectPathOf(from);
      const targetPath = projectPathOf(target);
      if (!favorites.includes(fromPath) || !favorites.includes(targetPath)) return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const edge = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    setReorderOver({ id, edge });
  };

  const leaveReorder = () => setReorderOver(null);

  const endReorder = () => {
    reorderDragRef.current = null;
    setReorderDrag(null);
    setReorderOver(null);
    setDraggingItemId(null);
  };

  const commitReorder = (
    moduleId: SidebarModule,
    fromId: string,
    targetId: string,
    edge: ModuleDropEdge
  ) => {
    const from = files.find((file) => file.id === fromId);
    const target = files.find((file) => file.id === targetId);
    if (!from || !target) return;

    if (moduleId === 'chat') {
      const base = files
        .filter((file) => isSidebarChat(file, projectFolders))
        .sort((a, b) =>
          compareSidebarItems(
            a,
            b,
            moduleOptions.chat.sort,
            chatManualRank,
            projectPathOf,
            sidebarChatLabel
          )
        )
        .map(projectPathOf);
      const next = movePath(base, projectPathOf(from), projectPathOf(target), edge);
      onUpdateSidebar?.({
        manualOrder: { ...(sidebar.manualOrder ?? {}), chat: next },
      });
      return;
    }

    if (moduleId === 'files') {
      if (from.folder !== target.folder) return;
      const base = sortFileEntries(
        files.filter((file) => isProjectEntry(file) && file.folder === from.folder)
      );
      const siblingPaths = base.map(projectPathOf);
      const fromPath = projectPathOf(from);
      const targetPath = projectPathOf(target);
      if (!siblingPaths.includes(fromPath) || !siblingPaths.includes(targetPath)) return;
      const nextSiblings = movePath(siblingPaths, fromPath, targetPath, edge);
      const others = (sidebar.manualOrder?.files ?? []).filter(
        (path) => !siblingPaths.includes(path)
      );
      onUpdateSidebar?.({
        manualOrder: {
          ...(sidebar.manualOrder ?? {}),
          files: [...others, ...nextSiblings],
        },
      });
      return;
    }

    if (moduleId === 'favorites') {
      const fromPath = projectPathOf(from);
      const targetPath = projectPathOf(target);
      if (!favorites.includes(fromPath) || !favorites.includes(targetPath)) return;
      onUpdateSidebar?.({ favorites: movePath(favorites, fromPath, targetPath, edge) });
    }
  };

  const dropReorder = (
    event: React.DragEvent<HTMLElement>,
    moduleId: SidebarModule,
    id: string
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const drag = reorderDragRef.current;
    if (drag && drag.moduleId === moduleId && drag.id !== id) {
      const rect = event.currentTarget.getBoundingClientRect();
      const edge = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      commitReorder(moduleId, drag.id, id, edge);
    }
    endReorder();
  };

  const reorder = {
    dragging: reorderDrag,
    over: reorderOver,
    begin: beginReorder,
    overRow: overReorder,
    leaveRow: leaveReorder,
    dropRow: dropReorder,
    end: endReorder,
    canReorder,
  };

  const openModuleMenu = (moduleId: SidebarModule, anchor: HTMLElement) => {
    setModuleMenu((current) =>
      current?.moduleId === moduleId && current.anchor === anchor
        ? null
        : { moduleId, anchor }
    );
  };

  const updateModuleOptions = (
    moduleId: SidebarModule,
    patch: Partial<SidebarModuleOptions>
  ) => {
    const next = { ...moduleOptions[moduleId], ...patch };
    onUpdateSidebar?.({
      moduleOptions: {
        ...(sidebar.moduleOptions ?? {}),
        [moduleId]: next,
      },
    });
  };

  const {
    renderFavoriteMenuItem,
    renderInlineRename,
    renderProjectEntry,
    itemDragProps,
    renderModuleItemRow,
    renderFavoriteRow,
    renderModuleHeader,
    closeRowMenu,
    beginRename,
    tagFile,
    addActionsFor,
    handleAddPlainFile,
    handleAddFolder,
  } = sidebarRows({
    onToggleFavorite,
    isFavorited,
    renameKey,
    renameInitial,
    setRenameKey,
    setRenameInitial,
    projectPathOf,
    openMenuId,
    expandedFolders,
    favoriteExpandedFolders,
    searchQuery,
    entryMatchesSearch,
    entriesIn,
    draggingItemId,
    setDraggingItemId,
    setLibraryDragId,
    toggleFolder,
    toggleFavoriteFolder,
    onOpenFile,
    activeProject,
    files,
    projectList,
    projectFolders,
    onCopyNotePath,
    onRevealFile,
    onDeleteFile,
    setOpenMenuId,
    setMenuAnchor,
    onRenameFile,
    activeFileId,
    noteChildrenByRel,
    noteMatchesFavoriteQuery,
    favoriteQuery,
    favoriteExpandedNotePaths,
    favoriteLabel,
    favoriteProjectName,
    expandModule,
    ensureFolderExpanded,
    toggleFavoriteNote,
    collapsedModules,
    showRootAddMenu,
    suppressHeaderClickRef,
    toggleModuleCollapsed,
    draggingIdRef,
    setDraggingId,
    setDragOver,
    setShowRootAddMenu,
    moveModuleBy,
    filesAddRef,
    toggleFilesAddMenu,
    onCreateFile,
    onCreateFolder,
    onCreatePlainFile,
    onImport,
    onTagFile,
    onMoveFile,
    moveDropTargetId,
    setMoveDropTargetId,
    moduleMenuOpen: moduleMenu?.moduleId ?? null,
    onOpenModuleMenu: openModuleMenu,
    reorder,
    viewAll: isViewAll,
  });

  const moduleMenuFileId = openMenuId?.startsWith('module:')
    ? openMenuId.slice('module:'.length)
    : openMenuId?.startsWith('item:')
      ? openMenuId.slice('item:'.length)
      : openMenuId?.startsWith('entry:')
        ? openMenuId.slice('entry:'.length)
        : null;
  const moduleMenuFile = moduleMenuFileId
    ? files.find((file) => file.id === moduleMenuFileId)
    : undefined;
  const projectMenu = openMenuId?.startsWith('project:')
    ? projectList.find((project) => openMenuId === `project:${project.id}`)
    : undefined;
  const folderMenu = openMenuId?.startsWith('pfolder:')
    ? files.find((file) => file.type === 'folder' && openMenuId === `pfolder:${file.id}`)
    : undefined;
  const addMenuFolder = openMenuId?.startsWith('add:')
    ? files.find((file) => file.type === 'folder' && openMenuId === `add:${file.id}`)
    : undefined;
  const visibleModules = isViewAll
    ? [viewAllModule]
    : moduleOrder.filter((moduleId) => showFileSystem || moduleId !== 'files');
  const lastVisibleModule = visibleModules[visibleModules.length - 1] ?? null;

  const isLibraryMoveDrag = (event: React.DragEvent<HTMLElement>) =>
    event.dataTransfer.types.includes(LIBRARY_MOVE_MIME);

  const filesRootDropProps = {
    onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
      if (!isLibraryMoveDrag(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const source = draggingItemId
        ? files.find((file) => file.id === draggingItemId)
        : undefined;
      const valid = Boolean(source && source.folder !== FILES_FOLDER);
      event.dataTransfer.dropEffect = valid ? 'move' : 'none';
      setMoveDropTargetId(valid ? FILES_FOLDER : null);
    },
    onDragLeave: (event: React.DragEvent<HTMLDivElement>) => {
      if (!isLibraryMoveDrag(event)) return;
      const next = event.relatedTarget as Node | null;
      if (!next || !event.currentTarget.contains(next)) {
        setMoveDropTargetId((current) => (current === FILES_FOLDER ? null : current));
      }
    },
    onDrop: (event: React.DragEvent<HTMLDivElement>) => {
      if (!isLibraryMoveDrag(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const fileId = event.dataTransfer.getData(LIBRARY_MOVE_MIME);
      setMoveDropTargetId(null);
      const source = files.find((file) => file.id === fileId);
      if (fileId && source && source.folder !== FILES_FOLDER) {
        onMoveFile?.(fileId, FILES_FOLDER);
      }
    },
  };

  const renderModuleBody = (moduleId: SidebarModule) => {
    const bodyClass = isViewAll
      ? 'min-h-0 overflow-y-auto overscroll-contain rounded-xl border border-white/60 divide-y divide-white/50'
      : 'mt-0.5 space-y-px pb-1';
    const emptyClass = isViewAll ? VIEW_ALL_EMPTY_CLASS : EMPTY_ROW_CLASS;

    if (moduleId === 'files') {
      const filesBodyClass = `${bodyClass} ${
        moveDropTargetId === FILES_FOLDER ? ROOT_DROP_RING_CLASS : ''
      }`;
      const rootDropActive = Boolean(
        libraryDragId &&
          files.some((file) => file.id === libraryDragId && file.folder !== FILES_FOLDER)
      );
      return (
        <div className={filesBodyClass} {...filesRootDropProps}>
          {visibleTopFileEntries.length > 0 ? (
            visibleTopFileEntries.map((entry) => renderProjectEntry(entry))
          ) : (
            <div className={emptyClass}>
              {libraryIsEmpty ? 'No files yet' : 'No files found'}
            </div>
          )}
          {filesHasMore && !isViewAll && (
            <ViewAllRow onClick={() => onOpenViewAll?.('files')} />
          )}
          {rootDropActive && <div data-files-root-drop className="h-8" aria-hidden />}
        </div>
      );
    }

    if (moduleId === 'favorites') {
      return (
        <div className={bodyClass}>
          {favoriteItems.length > 0 ? (
            favoriteItems.map((file) => renderFavoriteRow(file))
          ) : (
            <div className={emptyClass}>No favorites found</div>
          )}
          {favoritesHasMore && !isViewAll && (
            <ViewAllRow onClick={() => onOpenViewAll?.('favorites')} />
          )}
        </div>
      );
    }

    if (moduleId === 'notes') {
      return (
        <div className={bodyClass}>
          {noteFiles.length > 0 ? (
            <NotesTree
              notes={noteFiles}
              favorites={new Set(favorites)}
              expandedPaths={new Set(notesExpanded)}
              activeFileId={activeFileId}
              searchQuery={searchQuery}
              onOpenFile={onOpenFile}
              onCreateChild={(parentId) => onCreateChildNote?.(parentId)}
              onNest={(childId, parentId) => onNestNote?.(childId, parentId)}
              onReorder={(childId, order) => onNoteReorder?.(childId, order)}
              onToggleExpanded={(rel) => onToggleNoteExpanded?.(rel)}
              itemDragProps={(item) => itemDragProps(item, 'notes')}
              renderInlineRename={renderInlineRename}
              renameKey={renameKey}
              openMenuId={openMenuId}
              openRowMenu={(menuId, anchor) => {
                setMenuAnchor(anchor);
                setOpenMenuId(menuId);
              }}
              onRename={onRenameFile}
              projectLabelFor={(file) =>
                activeProject === null && file.project
                  ? projectList.find((project) => project.folder === file.project)?.name
                  : undefined
              }
              sort={moduleOptions.notes.sort}
              canReorder={moduleOptions.notes.sort === 'manual'}
              rootLimit={isViewAll ? undefined : moduleOptions.notes.show}
              onViewAll={isViewAll ? undefined : () => onOpenViewAll?.('notes')}
              viewAll={isViewAll}
            />
          ) : (
            <div className={emptyClass}>No notes found</div>
          )}
        </div>
      );
    }

    if (moduleId === 'chat') {
      return (
        <div className={bodyClass}>
          {chatFiles.map((file) => renderModuleItemRow(file))}
          {chatFiles.length === 0 && (
            <div className={emptyClass}>No chats found</div>
          )}
          {chatHasMore && !isViewAll && (
            <ViewAllRow onClick={() => onOpenViewAll?.('chat')} />
          )}
        </div>
      );
    }

    return null;
  };

  const viewAllMeta = viewAllModule ? MODULE_META[viewAllModule] : null;
  const ViewAllIcon = viewAllMeta?.icon;
  const viewAllCount = !viewAllModule
    ? 0
    : viewAllModule === 'files'
      ? topFileEntries.length
      : viewAllModule === 'favorites'
        ? favoriteItemsAll.length
        : viewAllModule === 'notes'
          ? noteFiles.filter((file) => !favoriteQuery || noteMatchesFavoriteQuery(file)).length
          : chatFilesAll.length;

  const viewAllActions = (moduleId: SidebarModule) => {
    if (moduleId === 'notes') {
      return (
        <GhostActionButton
          onClick={() => onCreateFile('note', NOTES_FOLDER)}
          icon={<Plus className="h-3.5 w-3.5" />}
        >
          New note
        </GhostActionButton>
      );
    }
    if (moduleId === 'chat') {
      return (
        <GhostActionButton
          onClick={() => onCreateFile('chat', CHATS_FOLDER)}
          icon={<Plus className="h-3.5 w-3.5" />}
        >
          New chat
        </GhostActionButton>
      );
    }
    if (moduleId === 'files' && onImport) {
      return (
        <div className="flex gap-1">
          <GhostActionButton
            onClick={() => onImport('file', FILES_FOLDER)}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            Add file
          </GhostActionButton>
          <GhostActionButton
            onClick={() => onImport('folder', FILES_FOLDER)}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            Add folder
          </GhostActionButton>
        </div>
      );
    }
    return null;
  };

  return (
    <aside
      style={
        isViewAll ? { width: '100%', paddingTop: 0 } : { width, paddingTop: contentTopInset }
      }
      className={
        isViewAll
          ? 'flex h-full w-full flex-col overflow-hidden bg-transparent'
          : 'liquid-glass-panel relative z-20 flex h-full shrink-0 flex-col rounded-2xl select-none'
      }
    >
      {/* Drag handle to resize sidebar width */}
      {!isViewAll && onResizeStart && (
        <div
          onMouseDown={onResizeStart}
          onDoubleClick={onResizeReset}
          title="Drag to resize sidebar (double-click to reset)"
          className="app-no-drag group/resizer absolute top-0 -right-1 bottom-0 w-2 cursor-col-resize z-30 flex justify-center"
        >
          <div
            className={`w-[2px] h-full transition-colors ${
              isResizing
                ? 'bg-indigo-500'
                : 'bg-transparent group-hover/resizer:bg-indigo-400/70'
            }`}
          />
        </div>
      )}

      {/* Search */}
      {!isViewAll && (
      <div className="px-2.5 pt-2 pb-1.5">
        <div
          onClick={() => searchInputRef.current?.focus()}
          className="liquid-glass-control group relative flex cursor-text items-center rounded-lg px-2.5 py-1.5 transition focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/15"
        >
          <Search className="w-3.5 h-3.5 text-zinc-400 group-focus-within:text-indigo-500 shrink-0 mr-1.5 transition-colors" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search or ask"
            className="w-full bg-transparent text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
          />
          <kbd className="ml-1.5 shrink-0 inline-flex items-center px-1 py-0.5 rounded bg-white/70 border border-white/70 text-[9px] font-sans font-medium text-zinc-400 leading-none">
            ⌘K
          </kbd>
        </div>
      </div>
      )}

      {!isViewAll && onSelectProject && onReorderProjects && onCreateProject && onOpenProjectTab && (
        <ProjectSwitcher
          projects={projectList}
          order={projectsOrder}
          active={activeProject}
          onSelect={onSelectProject}
          onReorder={onReorderProjects}
          onOpenHome={onOpenProjectTab}
          onCreate={async (name, emoji) => {
            const created = await onCreateProject(name, emoji);
            if (!created) return null;
            return {
              id: created.id,
              name: created.name,
              folder: created.folder,
              emoji,
            };
          }}
        />
      )}

      {/* Stacked, collapsible sidebar modules */}
      <div
        ref={moduleListRef}
        className={
          isViewAll
            ? 'mx-auto flex h-full min-h-0 w-full max-w-2xl flex-col px-8 py-10'
            : 'no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pt-1.5 pb-1 space-y-1'
        }
        onDragOver={(e) => {
          const from = draggingIdRef.current;
          if (!from || !lastVisibleModule || lastVisibleModule === from) return;
          const target = e.target;
          if (target instanceof Element && target.closest('[data-module]')) return;
          const lastSection = moduleListRef.current?.querySelector(
            `[data-module="${lastVisibleModule}"]`
          );
          if (!(lastSection instanceof HTMLElement)) return;
          if (e.clientY < lastSection.getBoundingClientRect().bottom - 4) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setDragOver((current) =>
            current?.id === lastVisibleModule && current.edge === 'after'
              ? current
              : { id: lastVisibleModule, edge: 'after' }
          );
        }}
        onDragLeave={(e) => {
          const next = e.relatedTarget as Node | null;
          if (next && e.currentTarget.contains(next)) return;
          setDragOver(null);
        }}
        onDrop={(e) => {
          const target = e.target;
          if (target instanceof Element && target.closest('[data-module]')) return;
          if (!lastVisibleModule) return;
          const lastSection = moduleListRef.current?.querySelector(
            `[data-module="${lastVisibleModule}"]`
          );
          if (!(lastSection instanceof HTMLElement)) return;
          if (e.clientY < lastSection.getBoundingClientRect().bottom - 4) return;
          e.preventDefault();
          const raw =
            e.dataTransfer.getData('text/plain') || draggingIdRef.current;
          if (isSidebarModuleId(raw) && raw !== lastVisibleModule) {
            commitModuleOrder(
              reorderVisibleModules(
                moduleOrder,
                showFileSystem,
                raw,
                lastVisibleModule,
                'after'
              )
            );
          }
          draggingIdRef.current = null;
          setDraggingId(null);
          setDragOver(null);
        }}
      >
        {isViewAll && viewAllMeta && (
          <header className="mb-8 shrink-0">
            <div className="liquid-glass-control mb-3 flex h-14 w-14 items-center justify-center rounded-2xl">
              {ViewAllIcon && <ViewAllIcon className="h-7 w-7 text-indigo-500" />}
            </div>
            <h1 className="text-3xl font-semibold text-zinc-900">{viewAllMeta.label}</h1>
            <p className="mt-2 text-sm text-zinc-500">{viewAllMeta.description}</p>
          </header>
        )}
        {visibleModules.map((moduleId, index) => {
          const isDragging = draggingId === moduleId;
          const overThis =
            dragOver?.id === moduleId && draggingId !== null && draggingId !== moduleId;
          const showBeforeLine = Boolean(overThis && dragOver?.edge === 'before');
          const showAfterLine = Boolean(
            overThis && dragOver?.edge === 'after' && moduleId !== lastVisibleModule
          );
          return (
            <section
              key={moduleId}
              data-module={moduleId}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const from = draggingIdRef.current;
                if (!from || from === moduleId) return;
                const edge = dropEdgeForPointer(
                  e.clientY,
                  e.currentTarget.getBoundingClientRect()
                );
                setDragOver((current) =>
                  current?.id === moduleId && current.edge === edge
                    ? current
                    : { id: moduleId, edge }
                );
              }}
              onDragLeave={(e) => {
                const next = e.relatedTarget as Node | null;
                if (
                  next &&
                  (e.currentTarget.contains(next) ||
                    moduleListRef.current?.contains(next))
                ) {
                  return;
                }
                setDragOver((current) => (current?.id === moduleId ? null : current));
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const raw =
                  e.dataTransfer.getData('text/plain') || draggingIdRef.current;
                if (isSidebarModuleId(raw) && raw !== moduleId) {
                  commitModuleOrder(
                    reorderVisibleModules(
                      moduleOrder,
                      showFileSystem,
                      raw,
                      moduleId,
                      dropEdgeForPointer(
                        e.clientY,
                        e.currentTarget.getBoundingClientRect()
                      )
                    )
                  );
                }
                draggingIdRef.current = null;
                setDraggingId(null);
                setDragOver(null);
              }}
              className={
                isViewAll
                  ? 'relative flex min-h-0 flex-1 flex-col'
                  : `relative ${index > 0 ? 'mt-3' : ''} ${isDragging ? 'opacity-40' : ''}`
              }
            >
              {showBeforeLine && (
                <div
                  data-module-drop-line="before"
                  className="absolute left-2 right-2 -top-1.5 h-0.5 rounded-full bg-zinc-400 z-10"
                />
              )}
              {showAfterLine && (
                <div
                  data-module-drop-line="after"
                  className="absolute left-2 right-2 -bottom-1.5 h-0.5 rounded-full bg-zinc-400 z-10"
                />
              )}
              {isViewAll ? (
                <>
                  <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                      {viewAllMeta?.allLabel}
                      <span className="ml-2 font-normal normal-case tracking-normal text-zinc-400/80">
                        {viewAllCount} {viewAllCount === 1 ? 'item' : 'items'}
                      </span>
                    </h2>
                    {viewAllActions(moduleId)}
                  </div>
                  {renderModuleBody(moduleId)}
                </>
              ) : (
                <>
                  {renderModuleHeader(moduleId)}
                  {!collapsedModules[moduleId] && renderModuleBody(moduleId)}
                </>
              )}
            </section>
          );
        })}
        {!isViewAll && (
          <div data-module-drop-end="" className="relative h-3">
            {dragOver?.edge === 'after' &&
              dragOver.id === lastVisibleModule &&
              draggingId !== null &&
              draggingId !== lastVisibleModule && (
                <div
                  data-module-drop-line="after"
                  className="absolute left-2 right-2 top-1 h-0.5 rounded-full bg-zinc-400 z-10"
                />
              )}
          </div>
        )}
      </div>

      {!isViewAll && moduleMenu && (
        <ModuleOptionsMenu
          anchor={moduleMenu.anchor}
          options={moduleOptions[moduleMenu.moduleId]}
          onClose={() => setModuleMenu(null)}
          onSortChange={(sort) => updateModuleOptions(moduleMenu.moduleId, { sort })}
          onShowChange={(show) => updateModuleOptions(moduleMenu.moduleId, { show })}
        />
      )}

      {moduleMenuFile && menuAnchor && (
        <FloatingRowMenu anchor={menuAnchor} onClose={closeRowMenu}>
          {onRenameFile && (
            <RenameMenuItem
              onRename={() =>
                beginRename(
                  openMenuId ?? `module:${moduleMenuFile.id}`,
                  moduleMenuFile.type === 'note'
                    ? noteDisplayTitle(moduleMenuFile)
                    : moduleMenuFile.type === 'chat'
                      ? moduleMenuFile.name.replace(/\.json$/i, '')
                      : moduleMenuFile.name
                )
              }
            />
          )}
          {onDuplicateFile &&
            (moduleMenuFile.type === 'note' || moduleMenuFile.type === 'chat') && (
            <button
              type="button"
              onClick={() => {
                onDuplicateFile(moduleMenuFile.id);
                closeRowMenu();
              }}
              className={MENU_ITEM_CLASS}
            >
              <Copy className="w-3 h-3 text-zinc-400" />
              <span>Duplicate</span>
            </button>
          )}
          {renderFavoriteMenuItem(moduleMenuFile, closeRowMenu)}
          {(moduleMenuFile.type === 'note' ||
            moduleMenuFile.type === 'file' ||
            moduleMenuFile.type === 'folder') &&
            onCopyNotePath && (
            <button
              type="button"
              onClick={() => {
                onCopyNotePath(noteRelPath(moduleMenuFile));
                closeRowMenu();
              }}
              className={MENU_ITEM_CLASS}
            >
              <Link2 className="w-3 h-3 text-zinc-400" />
              <span>Copy path</span>
            </button>
          )}
          {onRevealFile &&
            (moduleMenuFile.type === 'file' || moduleMenuFile.type === 'folder') && (
            <button
              type="button"
              onClick={() => {
                onRevealFile(moduleMenuFile.id);
                closeRowMenu();
              }}
              className={MENU_ITEM_CLASS}
            >
              <FolderOpen className="w-3 h-3 text-zinc-400" />
              <span>Reveal in Finder</span>
            </button>
          )}
          {moduleMenuFile.type === 'note' && onOpenNoteInSplit && (
            <button
              type="button"
              onClick={() => {
                onOpenNoteInSplit(moduleMenuFile.id);
                closeRowMenu();
              }}
              className={MENU_ITEM_CLASS}
            >
              <PanelRight className="w-3 h-3 text-zinc-400" />
              <span>Open in new split pane</span>
            </button>
          )}
          <ProjectTagActions
            file={moduleMenuFile}
            projects={projectList}
            projectFolders={projectFolders}
            onTag={tagFile}
          />
          {onDeleteFile && (
            <button
              type="button"
              onClick={() => {
                onDeleteFile(moduleMenuFile.id);
                closeRowMenu();
              }}
              className={MENU_DANGER_CLASS}
            >
              <Trash2 className="w-3 h-3 text-rose-500" />
              <span>Delete</span>
            </button>
          )}
        </FloatingRowMenu>
      )}

      {projectMenu && menuAnchor && (
        <FloatingRowMenu anchor={menuAnchor} onClose={closeRowMenu}>
          <ProjectAddActions {...addActionsFor(projectMenu.folder)} />
          <div className="my-1 border-t border-zinc-100" />
          {onRenameFile && (
            <RenameMenuItem
              onRename={() => beginRename(`project:${projectMenu.id}`, projectMenu.name)}
            />
          )}
          {onDeleteFile && (
            <button
              type="button"
              onClick={() => {
                onDeleteFile(projectMenu.id);
                closeRowMenu();
              }}
              className={MENU_DANGER_CLASS}
            >
              <Trash2 className="w-3 h-3 text-rose-500" />
              <span>Delete</span>
            </button>
          )}
        </FloatingRowMenu>
      )}

      {folderMenu && menuAnchor && (
        <FloatingRowMenu anchor={menuAnchor} onClose={closeRowMenu}>
          <ProjectAddActions {...addActionsFor(projectPathOf(folderMenu))} />
          <div className="my-1 border-t border-zinc-100" />
          {onRenameFile && (
            <RenameMenuItem
              onRename={() => beginRename(`pfolder:${folderMenu.id}`, folderMenu.name)}
            />
          )}
          {onDeleteFile && (
            <button
              type="button"
              onClick={() => {
                onDeleteFile(folderMenu.id);
                closeRowMenu();
              }}
              className={MENU_DANGER_CLASS}
            >
              <Trash2 className="w-3 h-3 text-rose-500" />
              <span>Delete</span>
            </button>
          )}
        </FloatingRowMenu>
      )}

      {addMenuFolder && menuAnchor && (
        <FloatingRowMenu anchor={menuAnchor} onClose={closeRowMenu}>
          {projectPathOf(addMenuFolder).startsWith(`${FILES_FOLDER}/`) ? (
            <LibraryAddActions
              onFile={() => handleAddPlainFile(projectPathOf(addMenuFolder))}
              onFolder={() => handleAddFolder(projectPathOf(addMenuFolder))}
              onImportFile={() => {
                closeRowMenu();
                onImport?.('file', projectPathOf(addMenuFolder));
              }}
              onImportFolder={() => {
                closeRowMenu();
                onImport?.('folder', projectPathOf(addMenuFolder));
              }}
            />
          ) : (
            <ProjectAddActions {...addActionsFor(projectPathOf(addMenuFolder))} />
          )}
        </FloatingRowMenu>
      )}

      {showRootAddMenu &&
        filesMenuPos &&
        createPortal(
          <div
            ref={filesMenuRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: filesMenuPos.top,
              left: filesMenuPos.left,
              zIndex: 80,
            }}
            className={`w-48 font-sans normal-case tracking-normal ${MENU_PANEL_CLASS}`}
          >
            <LibraryAddActions
              onFile={() => handleAddPlainFile()}
              onFolder={() => handleAddFolder()}
              onImportFile={() => {
                setShowRootAddMenu(false);
                onImport?.('file', FILES_FOLDER);
              }}
              onImportFolder={() => {
                setShowRootAddMenu(false);
                onImport?.('folder', FILES_FOLDER);
              }}
            />
          </div>,
          document.body
        )}

      {/* Bottom Footer: Workspace Switcher (left) + Settings (right) */}
      {!isViewAll && (
      <div className="shrink-0 border-t border-white/50 px-2 py-1.5 flex items-center justify-between gap-1.5">
        <UserNameDropdown
          onLogout={onLogout}
          metadataJson={
            files.find((file) => file.type === 'workspace')?.textContent
          }
          onCommitMetadata={onCommitMetadata}
          onUpdateMetadata={(json) => {
            const workspace = files.find((file) => file.type === 'workspace');
            if (workspace) onUpdateFileText?.(workspace.id, json);
          }}
        />

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => openFeedback()}
            title="Send feedback"
            aria-label="Send feedback"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/60 hover:text-zinc-800"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings || onOpenApiKeyModal}
            title="Settings (⌘,)"
            className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition ${
              isSettingsOpen
                ? 'bg-white/85 font-medium text-zinc-900 shadow-2xs'
                : 'text-zinc-500 hover:bg-white/60 hover:text-zinc-800'
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
      )}
    </aside>
  );
};

export const SidebarViewAll: React.FC<
  Omit<FileSidebarProps, 'viewAllModule'> & { moduleId: SidebarModule }
> = ({ moduleId, ...props }) => <FileSidebar {...props} viewAllModule={moduleId} />;

