import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  FilePlus,
  FolderPlus,
  Link2,
  Mail,
  PanelRight,
  Pencil,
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
  compareChatsNewestFirst,
  isDraftFileId,
  isSidebarNote,
  parseWorkspaceMetadata,
  sidebarConfigOf,
  isSidebarChat,
  isSidebarModuleId,
  sidebarChatLabel,
  userProjects,
  matchesProjectFilter,
  workspaceStoresSidebarOrder,
  WorkspaceFile,
  WorkspaceMetadata,
  type SidebarConfig,
} from '@shared/types';
import { MENU_ITEM_CLASS, MENU_PANEL_CLASS } from './solidChrome';
import {
  LibraryAddActions,
  ProjectAddActions,
  ProjectTagActions,
} from './sidebar/sidebarActions';
import { FloatingRowMenu } from './sidebar/sidebarMenus';
import { sidebarRows } from './sidebar/sidebarRows';
import {
  defaultCollapsedModules,
  dropEdgeForPointer,
  readLegacyCollapsedModules,
  readLegacySidebarModuleOrder,
  reorderVisibleModules,
  useRecordState,
  type ModuleDropEdge,
  type SidebarModule,
} from './sidebar/sidebarState';
import { UserNameDropdown } from './sidebar/UserNameDropdown';

export type { SidebarModule } from './sidebar/sidebarState';
export {
  defaultCollapsedModules,
  readLegacyCollapsedModules,
  readLegacySidebarModuleOrder,
} from './sidebar/sidebarState';
export { UserNameDropdown } from './sidebar/UserNameDropdown';

interface FileSidebarProps {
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
  onOpenNoteInSplit?: (fileId: string) => void;
  modulesCollapsed?: Record<SidebarModule, boolean>;
  onModulesCollapsedChange?: (next: Record<SidebarModule, boolean>) => void;
  expandedFolders?: Record<string, boolean>;
  onExpandedFoldersChange?: (next: Record<string, boolean>) => void;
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
  onOpenNoteInSplit,
  modulesCollapsed: modulesCollapsedProp,
  onModulesCollapsedChange,
  expandedFolders: expandedFoldersProp,
  onExpandedFoldersChange,
}) => {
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
  const [showRootAddMenu, setShowRootAddMenu] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [renameKey, setRenameKey] = useState<string | null>(null);
  const [renameInitial, setRenameInitial] = useState('');

  useEffect(() => {
    if (!isDraftFileId(activeFileId)) return;
    const row = document.querySelector(
      `[data-note-tree-row="${CSS.escape(activeFileId)}"], [data-chat-row="${CSS.escape(activeFileId)}"]`
    );
    if (row instanceof HTMLElement) row.scrollIntoView({ block: 'nearest' });
  }, [activeFileId]);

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
    if (!workspaceFile?.textContent?.trim() || !onUpdateSidebar) return;
    if (seededSidebarFor.current === workspaceFile.id) return;
    if (workspaceStoresSidebarOrder(workspaceFile.textContent)) {
      seededSidebarFor.current = workspaceFile.id;
      return;
    }
    seededSidebarFor.current = workspaceFile.id;
    onUpdateSidebar({ moduleOrder: readLegacySidebarModuleOrder() });
  }, [workspaceFile, onUpdateSidebar]);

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

  const projectList = userProjects(files);
  const projectFolders = new Set(projectList.map((project) => project.folder));
  const matchesQuery = (file: WorkspaceFile) =>
    file.name.toLowerCase().includes(searchQuery.toLowerCase());
  const chatFiles = files
    .filter((file) => isSidebarChat(file, projectFolders) && matchesQuery(file))
    .filter((file) => matchesProjectFilter(file, activeProject, files))
    .sort(compareChatsNewestFirst);
  const noteFiles = files
    .filter((file) => isSidebarNote(file, projectFolders))
    .filter((file) => matchesProjectFilter(file, activeProject, files));

  const projectPathOf = (file: WorkspaceFile) =>
    file.folder ? `${file.folder}/${file.name}` : file.name;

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

  const entriesIn = (parent: string) =>
    files
      .filter(
        (file) =>
          isProjectEntry(file) &&
          libraryVisible(file) &&
          file.folder === parent &&
          entryMatchesSearch(file)
      )
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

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
  const expandedNotePaths = new Set(notesExpanded);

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
  collectNoteChildren(buildNoteForest(noteFiles));

  const noteMatchesFavoriteQuery = (file: WorkspaceFile): boolean => {
    if (!favoriteQuery) return true;
    if (favoriteLabel(file).toLowerCase().includes(favoriteQuery)) return true;
    const children = noteChildrenByRel.get(noteRelPath(file)) ?? [];
    return children.some(noteMatchesFavoriteQuery);
  };

  const favoriteSeen = new Set<string>();
  const favoriteItems = favorites.flatMap((rel) => {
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
  });

  const isFavorited = (file: WorkspaceFile) => favorites.includes(projectPathOf(file));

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
    searchQuery,
    entryMatchesSearch,
    entriesIn,
    draggingItemId,
    setDraggingItemId,
    toggleFolder,
    onOpenFile,
    activeProject,
    files,
    projectList,
    projectFolders,
    onCopyNotePath,
    onDeleteFile,
    setOpenMenuId,
    setMenuAnchor,
    onRenameFile,
    activeFileId,
    noteChildrenByRel,
    noteMatchesFavoriteQuery,
    favoriteQuery,
    expandedNotePaths,
    favoriteLabel,
    favoriteProjectName,
    expandModule,
    ensureFolderExpanded,
    onToggleNoteExpanded,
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
  });

  const moduleMenuFileId = openMenuId?.startsWith('module:')
    ? openMenuId.slice('module:'.length)
    : openMenuId?.startsWith('item:')
      ? openMenuId.slice('item:'.length)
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
  const visibleModules = moduleOrder.filter(
    (moduleId) => showFileSystem || moduleId !== 'files'
  );
  const lastVisibleModule = visibleModules[visibleModules.length - 1] ?? null;

  return (
    <aside
      style={{ width, paddingTop: contentTopInset }}
      className="liquid-glass-panel relative z-20 flex h-full shrink-0 flex-col rounded-2xl select-none"
    >
      {/* Drag handle to resize sidebar width */}
      {onResizeStart && (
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

      {onSelectProject && onReorderProjects && onCreateProject && onOpenProjectTab && (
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
        className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-1.5 pt-1.5 pb-1 space-y-1"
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
              className={`relative ${index > 0 ? 'mt-3' : ''} ${
                isDragging ? 'opacity-40' : ''
              }`}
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
              {renderModuleHeader(moduleId)}
              {!collapsedModules[moduleId] && moduleId === 'files' && (
                <div className="mt-0.5 space-y-px pb-1">
                  {entriesIn(FILES_FOLDER).length > 0 ? (
                    entriesIn(FILES_FOLDER).map((entry) => renderProjectEntry(entry))
                  ) : (
                    <div className="px-2.5 py-2 text-[11px] text-zinc-400 italic">
                      {libraryIsEmpty ? 'No files yet' : 'No files found'}
                    </div>
                  )}
                </div>
              )}
              {!collapsedModules[moduleId] && moduleId === 'favorites' && (
                <div className="mt-0.5 space-y-px pb-1">
                  {favoriteItems.length > 0 ? (
                    favoriteItems.map((file) => renderFavoriteRow(file))
                  ) : (
                    <div className="px-2.5 py-2 text-[11px] text-zinc-400 italic">
                      No favorites found
                    </div>
                  )}
                </div>
              )}
              {!collapsedModules[moduleId] && moduleId === 'notes' && (
                <div className="mt-0.5 space-y-px pb-1">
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
                      itemDragProps={itemDragProps}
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
                    />
                  ) : (
                    <div className="px-2.5 py-2 text-[11px] text-zinc-400 italic">
                      No notes found
                    </div>
                  )}
                </div>
              )}
              {!collapsedModules[moduleId] && moduleId === 'chat' && (
                <div className="mt-0.5 space-y-px pb-1">
                  {chatFiles.map((file) => renderModuleItemRow(file))}
                  {chatFiles.length === 0 && (
                    <div className="px-2.5 py-2 text-[11px] text-zinc-400 italic">
                      No chats found
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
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
      </div>

      {moduleMenuFile && menuAnchor && (
        <FloatingRowMenu anchor={menuAnchor} onClose={closeRowMenu}>
          {onRenameFile && (
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={() =>
                beginRename(
                  openMenuId ?? `module:${moduleMenuFile.id}`,
                  moduleMenuFile.type === 'note'
                    ? noteDisplayTitle(moduleMenuFile)
                    : moduleMenuFile.type === 'chat'
                      ? moduleMenuFile.name.replace(/\.json$/i, '')
                      : moduleMenuFile.name
                )
              }
              className={MENU_ITEM_CLASS}
            >
              <Pencil className="w-3 h-3 text-zinc-400" />
              <span>Rename</span>
            </button>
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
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
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={() => beginRename(`project:${projectMenu.id}`, projectMenu.name)}
              className={MENU_ITEM_CLASS}
            >
              <Pencil className="w-3 h-3 text-zinc-400" />
              <span>Rename</span>
            </button>
          )}
          {onDeleteFile && (
            <button
              type="button"
              onClick={() => {
                onDeleteFile(projectMenu.id);
                closeRowMenu();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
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
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={() => beginRename(`pfolder:${folderMenu.id}`, folderMenu.name)}
              className={MENU_ITEM_CLASS}
            >
              <Pencil className="w-3 h-3 text-zinc-400" />
              <span>Rename</span>
            </button>
          )}
          {onDeleteFile && (
            <button
              type="button"
              onClick={() => {
                onDeleteFile(folderMenu.id);
                closeRowMenu();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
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
            <button
              type="button"
              onClick={() => handleAddPlainFile()}
              className={MENU_ITEM_CLASS}
            >
              <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>New file</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddFolder()}
              className={MENU_ITEM_CLASS}
            >
              <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
              <span>New folder</span>
            </button>
            <div className="my-1 border-t border-zinc-100" />
            <button
              type="button"
              onClick={() => {
                setShowRootAddMenu(false);
                onImport?.('file', FILES_FOLDER);
              }}
              className={MENU_ITEM_CLASS}
            >
              <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>Add file</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRootAddMenu(false);
                onImport?.('folder', FILES_FOLDER);
              }}
              className={MENU_ITEM_CLASS}
            >
              <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
              <span>Add folder</span>
            </button>
          </div>,
          document.body
        )}

      {/* Bottom Footer: Workspace Switcher (left) + Settings (right) */}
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
    </aside>
  );
};

