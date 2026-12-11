import React, { type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  MessageSquare,
  MoreVertical,
  Plus,
  Star,
} from 'lucide-react';
import {
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  CHATS_FOLDER,
  FILES_FOLDER,
  NOTES_FOLDER,
  REFS_FOLDER,
  serializeChatDrop,
  sidebarChatLabel,
  type ChatAttachmentKind,
  type UserProject,
  type WorkspaceFile,
} from '@shared/types';
import { companionDirRel, noteDisplayTitle, noteRelPath } from '@shared/notePages';
import { PdfPageIcon } from '../PdfPageIcon';
import { MENU_ITEM_CLASS } from '../solidChrome';
import {
  EMPTY_ROW_CLASS,
  nextNewFileName,
  nextNewFolderName,
  rowContextMenu,
  rowIconButtonClass,
  VIEW_ALL_EMPTY_CLASS,
} from './sidebarActions';
import { InlineRenameInput } from './sidebarMenus';
import {
  dragKindForFile,
  dragNameForFile,
  isPdfFile,
  LIBRARY_MOVE_MIME,
  MODULE_META,
  moduleFileName,
  type ModuleDropEdge,
  type SidebarModule,
} from './sidebarState';

export interface SidebarReorderApi {
  dragging: { moduleId: SidebarModule; id: string } | null;
  over: { id: string; edge: ModuleDropEdge } | null;
  /** Start a manual reorder. Returns true when the drag is a reorder, not an attachment. */
  begin: (
    event: React.DragEvent<HTMLElement>,
    moduleId: SidebarModule,
    id: string
  ) => boolean;
  overRow: (event: React.DragEvent<HTMLElement>, moduleId: SidebarModule, id: string) => void;
  leaveRow: () => void;
  dropRow: (event: React.DragEvent<HTMLElement>, moduleId: SidebarModule, id: string) => void;
  end: () => void;
  canReorder: (moduleId: SidebarModule) => boolean;
}

export interface SidebarRowsApi {
  onToggleFavorite?: (rel: string) => void;
  isFavorited: (file: WorkspaceFile) => boolean;
  renameKey: string | null;
  renameInitial: string;
  setRenameKey: Dispatch<SetStateAction<string | null>>;
  setRenameInitial: Dispatch<SetStateAction<string>>;
  projectPathOf: (file: WorkspaceFile) => string;
  openMenuId: string | null;
  expandedFolders: Record<string, boolean>;
  favoriteExpandedFolders: Record<string, boolean>;
  searchQuery: string;
  entryMatchesSearch: (file: WorkspaceFile) => boolean;
  entriesIn: (parent: string) => WorkspaceFile[];
  draggingItemId: string | null;
  setDraggingItemId: Dispatch<SetStateAction<string | null>>;
  /** Set the item id while a Files library move drag is active. */
  setLibraryDragId: Dispatch<SetStateAction<string | null>>;
  toggleFolder: (folderKey: string) => void;
  toggleFavoriteFolder: (folderKey: string) => void;
  onOpenFile: (fileId: string) => void;
  activeProject: string | null;
  files: WorkspaceFile[];
  projectList: UserProject[];
  projectFolders: Set<string>;
  onCopyNotePath?: (rel: string) => void;
  onRevealFile?: (fileId: string) => void;
  onDeleteFile?: (fileId: string) => void;
  setOpenMenuId: Dispatch<SetStateAction<string | null>>;
  setMenuAnchor: Dispatch<SetStateAction<HTMLElement | null>>;
  onRenameFile?: (fileId: string, newName: string) => void;
  activeFileId: string;
  noteChildrenByRel: Map<string, WorkspaceFile[]>;
  noteMatchesFavoriteQuery: (file: WorkspaceFile) => boolean;
  favoriteQuery: string;
  favoriteExpandedNotePaths: Set<string>;
  favoriteLabel: (file: WorkspaceFile) => string;
  favoriteProjectName: (file: WorkspaceFile) => string | undefined;
  expandModule: (moduleId: SidebarModule) => void;
  ensureFolderExpanded: (folderKey: string) => void;
  toggleFavoriteNote: (rel: string) => void;
  collapsedModules: Record<SidebarModule, boolean>;
  showRootAddMenu: boolean;
  suppressHeaderClickRef: MutableRefObject<boolean>;
  toggleModuleCollapsed: (moduleId: SidebarModule) => void;
  draggingIdRef: MutableRefObject<SidebarModule | null>;
  setDraggingId: Dispatch<SetStateAction<SidebarModule | null>>;
  setDragOver: Dispatch<SetStateAction<{ id: SidebarModule; edge: ModuleDropEdge } | null>>;
  setShowRootAddMenu: Dispatch<SetStateAction<boolean>>;
  moveModuleBy: (moduleId: SidebarModule, delta: number) => void;
  filesAddRef: MutableRefObject<HTMLButtonElement | null>;
  toggleFilesAddMenu: () => void;
  onCreateFile: (type: 'note' | 'chat', targetFolder?: string) => void;
  onCreateFolder?: (
    name: string,
    parent?: string
  ) => void | Promise<string | null | void>;
  onCreatePlainFile?: (
    name: string,
    parent?: string
  ) => void | Promise<{ id: string; name: string } | null | void>;
  onImport?: (kind: 'file' | 'folder', parent?: string) => void;
  onTagFile?: (fileId: string, destFolder: string) => void;
  onMoveFile?: (fileId: string, destFolder: string) => void;
  moveDropTargetId: string | null;
  setMoveDropTargetId: Dispatch<SetStateAction<string | null>>;
  moduleMenuOpen: SidebarModule | null;
  onOpenModuleMenu: (moduleId: SidebarModule, anchor: HTMLElement) => void;
  reorder: SidebarReorderApi;
  /** Roomier rows for the full-list canvas tab. */
  viewAll?: boolean;
}

export function sidebarRows(api: SidebarRowsApi) {
  const {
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
    moduleMenuOpen,
    onOpenModuleMenu,
    reorder,
    viewAll = false,
  } = api;

  const emptyRowClass = viewAll ? VIEW_ALL_EMPTY_CLASS : EMPTY_ROW_CLASS;
  const rowSize = viewAll ? 'h-10 px-3 text-sm' : 'h-7 px-2 rounded-md text-[13px]';
  const itemRowSize = viewAll
    ? 'h-10 pl-3 pr-2 text-sm'
    : 'h-7 pl-2 pr-1 rounded-md text-[13px]';
  const rowGap = viewAll ? 'gap-2' : 'gap-1.5';
  const chevronSize = viewAll ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const glyphSize = viewAll ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const fileGlyphSize = viewAll ? 'w-4 h-4' : 'w-3 h-3';
  const emojiSize = viewAll ? 'w-5 text-[17px]' : 'w-4 text-[15px]';

  const favoriteStar = (file: WorkspaceFile) =>
    isFavorited(file) ? (
      <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />
    ) : null;

  const renderFavoriteMenuItem = (file: WorkspaceFile, close: () => void) => {
    if (!onToggleFavorite) return null;
    if (file.type !== 'note' && file.type !== 'chat' && file.type !== 'file' && file.type !== 'folder') {
      return null;
    }
    const rel = projectPathOf(file);
    return (
      <button
        type="button"
        onClick={() => {
          onToggleFavorite(rel);
          close();
        }}
        className={MENU_ITEM_CLASS}
      >
        <Star className="w-3 h-3 text-amber-500" />
        <span>{isFavorited(file) ? 'Remove from favorites' : 'Add to favorites'}</span>
      </button>
    );
  };

  const handleAddFolder = (parent = FILES_FOLDER) => {
    if (!onCreateFolder) return;
    const name = nextNewFolderName(files, parent);
    ensureFolderExpanded(parent);
    setShowRootAddMenu(false);
    closeRowMenu();
    void Promise.resolve(onCreateFolder(name, parent)).then((id) => {
      if (typeof id === 'string') beginRename(`entry:${id}`, name);
    });
  };

  const handleAddPlainFile = (parent = FILES_FOLDER) => {
    if (!onCreatePlainFile) return;
    const name = nextNewFileName(files, parent);
    ensureFolderExpanded(parent);
    setShowRootAddMenu(false);
    closeRowMenu();
    void Promise.resolve(onCreatePlainFile(name, parent)).then((created) => {
      if (created && typeof created === 'object' && 'id' in created) {
        beginRename(`entry:${created.id}`, created.name);
      }
    });
  };

  const closeRowMenu = () => {
    setOpenMenuId(null);
    setMenuAnchor(null);
  };

  const beginRename = (key: string, initial: string) => {
    setRenameKey(key);
    setRenameInitial(initial);
    closeRowMenu();
  };

  const tagFile = (fileId: string, destFolder: string) => {
    if (
      destFolder &&
      destFolder !== NOTES_FOLDER &&
      destFolder !== CHATS_FOLDER &&
      destFolder !== REFS_FOLDER
    ) {
      ensureFolderExpanded(destFolder);
    }
    onTagFile?.(fileId, destFolder);
    closeRowMenu();
  };

  const revealProjectFolder = (parent: string) => {
    ensureFolderExpanded(parent);
  };

  const createFolderInside = (parent: string) => {
    if (!onCreateFolder) return;
    const name = nextNewFolderName(files, parent);
    revealProjectFolder(parent);
    closeRowMenu();
    void Promise.resolve(onCreateFolder(name, parent)).then((id) => {
      if (typeof id === 'string') beginRename(`pfolder:${id}`, name);
    });
  };

  const addActionsFor = (parent: string) => ({
    onNote: () => {
      revealProjectFolder(parent);
      onCreateFile('note', parent);
      closeRowMenu();
    },
    onChat: () => {
      revealProjectFolder(parent);
      onCreateFile('chat', parent);
      closeRowMenu();
    },
    onFolder: () => createFolderInside(parent),
    onImportFile: () => {
      revealProjectFolder(parent);
      closeRowMenu();
      onImport?.('file', parent);
    },
    onImportFolder: () => {
      revealProjectFolder(parent);
      closeRowMenu();
      onImport?.('folder', parent);
    },
  });

  const openRowMenu = (event: React.MouseEvent<HTMLElement>, id: string) => {
    event.stopPropagation();
    if (openMenuId === id) {
      closeRowMenu();
      return;
    }
    setMenuAnchor(event.currentTarget);
    setOpenMenuId(id);
  };

  const renderInlineRename = (
    key: string,
    label: string,
    ariaLabel: string,
    commit: (value: string) => void
  ) => {
    if (renameKey !== key) return <span className="truncate">{label}</span>;
    return (
      <InlineRenameInput
        key={key}
        initial={renameInitial}
        ariaLabel={ariaLabel}
        onCancel={() => setRenameKey(null)}
        onCommit={(value) => {
          setRenameKey(null);
          commit(value);
        }}
      />
    );
  };

  const renderProjectEntry = (entry: WorkspaceFile): React.ReactNode => {
    const isFolder = entry.type === 'folder';
    const pathKey = projectPathOf(entry);
    const menuId = `entry:${entry.id}`;
    const isMenuOpen = openMenuId === menuId;
    const isExpanded =
      Boolean(expandedFolders[pathKey]) ||
      (Boolean(searchQuery) && isFolder && entryMatchesSearch(entry) && !entry.name.toLowerCase().includes(searchQuery.toLowerCase()));
    const children = isFolder ? entriesIn(pathKey) : [];

    return (
      <div key={entry.id} data-folder-path={isFolder ? pathKey : undefined}>
        <div
          data-chat-drag-row={isFolder ? undefined : ''}
          role={isFolder ? undefined : 'button'}
          aria-label={isFolder ? undefined : entry.name}
          {...(renameKey === `entry:${entry.id}`
            ? {}
            : isFolder
              ? libraryFolderDragProps(entry.id)
              : itemDragProps(
                  {
                    id: entry.id,
                    kind: dragKindForFile(entry),
                    name: dragNameForFile(entry),
                    icon: entry.icon || undefined,
                  },
                  'files'
                ))}
          {...filesRowDropProps(entry)}
          onClick={() => {
            if (renameKey === `entry:${entry.id}`) return;
            if (isFolder) toggleFolder(pathKey);
            else onOpenFile(entry.id);
          }}
          onContextMenu={(event) =>
            rowContextMenu(event, (anchor) => {
              setMenuAnchor(anchor);
              setOpenMenuId(menuId);
            })
          }
          className={`group relative flex items-center justify-between transition cursor-pointer ${rowSize} ${
            isFolder ? '' : 'active:cursor-grabbing'
          } ${draggingItemId === entry.id ? 'opacity-40' : ''} ${
            isFolder && moveDropTargetId === entry.id
              ? 'bg-white/75 ring-1 ring-inset ring-indigo-400'
              : ''
          } ${
            isMenuOpen
              ? 'bg-white/75 text-zinc-900'
              : 'text-zinc-600 hover:bg-white/55 hover:text-zinc-900'
          }`}
        >
          {reorderLine('files', entry.id)}
          <div className={`flex items-center min-w-0 flex-1 ${rowGap}`}>
            {isFolder ? (
              <>
                {isExpanded ? (
                  <ChevronDown className={`${chevronSize} text-zinc-400 shrink-0`} />
                ) : (
                  <ChevronRight className={`${chevronSize} text-zinc-400 shrink-0`} />
                )}
                {isExpanded ? (
                  <FolderOpen className={`${glyphSize} text-indigo-500 shrink-0`} />
                ) : (
                  <Folder className={`${glyphSize} text-indigo-500 shrink-0`} />
                )}
              </>
            ) : (
              <>
                <span className={`${viewAll ? 'w-3.5' : 'w-3'} shrink-0`} />
                {isPdfFile(entry) ? (
                  <PdfPageIcon className={`${fileGlyphSize} text-rose-600 shrink-0`} />
                ) : (
                  <FileText className={`${fileGlyphSize} text-zinc-400 shrink-0`} />
                )}
              </>
            )}
            {renderInlineRename(
              `entry:${entry.id}`,
              entry.name,
              isFolder ? 'Rename folder' : 'Rename file',
              (value) => {
                const next = value.trim();
                if (next) onRenameFile?.(entry.id, next);
              }
            )}
            {activeProject === null &&
              entry.project &&
              files.find((item) => projectPathOf(item) === entry.folder)?.project !==
                entry.project && (
              <span
                className="shrink-0 max-w-[72px] truncate text-[10px] font-normal text-zinc-400"
                title={projectList.find((project) => project.folder === entry.project)?.name}
              >
                {projectList.find((project) => project.folder === entry.project)?.name}
              </span>
            )}
            {renameKey !== `entry:${entry.id}` && favoriteStar(entry)}
          </div>

          {isFolder && (
            <button
              type="button"
              data-row-menu
              aria-label="New file or folder"
              title="New file or folder"
              onClick={(event) => openRowMenu(event, `add:${entry.id}`)}
              className={rowIconButtonClass(openMenuId === `add:${entry.id}`)}
            >
              <Plus className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            data-row-menu
            data-row-actions
            onClick={(e) => openRowMenu(e, menuId)}
            className={rowIconButtonClass(isMenuOpen)}
            title="More actions"
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>

        {isFolder && isExpanded && (
          <div className="mt-0.5 space-y-0.5 pl-2 ml-3 border-l border-white/50">
            {children.length > 0 ? (
              children.map((child) => renderProjectEntry(child))
            ) : (
              <div className={emptyRowClass}>Empty folder</div>
            )}
          </div>
        )}
      </div>
    );
  };

  const beginItemDrag = (
    event: React.DragEvent<HTMLElement>,
    item: { id: string; kind: ChatAttachmentKind; name: string; icon?: string },
    moduleId: SidebarModule
  ) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-row-menu]')) {
      event.preventDefault();
      return;
    }
    if (reorder.begin(event, moduleId, item.id)) return;
    event.stopPropagation();
    const payload = serializeChatDrop(item);
    event.dataTransfer.effectAllowed = moduleId === 'files' ? 'copyMove' : 'copy';
    event.dataTransfer.setData(CHAT_DROP_MIME, payload);
    event.dataTransfer.setData('text/plain', `${CHAT_DROP_TEXT_PREFIX}${payload}`);
    if (moduleId === 'files') {
      event.dataTransfer.setData(LIBRARY_MOVE_MIME, item.id);
    }
    const row = event.currentTarget.closest('[data-chat-drag-row]') ?? event.currentTarget;
    event.dataTransfer.setDragImage(row, 12, 14);
    setDraggingItemId(item.id);
    if (moduleId === 'files') setLibraryDragId(item.id);
  };

  const itemDragProps = (
    item: { id: string; kind: ChatAttachmentKind; name: string; icon?: string },
    moduleId: SidebarModule
  ) => ({
    draggable: true as const,
    title:
      moduleId === 'files'
        ? 'Drag to move, or into a note or chat'
        : 'Drag into a note or chat',
    onDragStart: (event: React.DragEvent<HTMLElement>) =>
      beginItemDrag(event, item, moduleId),
    onDragEnd: () => {
      setDraggingItemId((current) => (current === item.id ? null : current));
      if (moduleId === 'files') {
        setLibraryDragId((current) => (current === item.id ? null : current));
      }
      setMoveDropTargetId(null);
      reorder.end();
    },
  });

  /** Folder rows have no attachment drag, so Manual sort makes them draggable for reorder only. */
  const reorderRowProps = (moduleId: SidebarModule, id: string) => {
    if (!reorder.canReorder(moduleId)) return {};
    return {
      draggable: true as const,
      onDragStart: (event: React.DragEvent<HTMLElement>) => {
        reorder.begin(event, moduleId, id);
      },
      onDragEnd: reorder.end,
    };
  };

  const rowDropProps = (moduleId: SidebarModule, id: string) => ({
    onDragOver: (event: React.DragEvent<HTMLElement>) =>
      reorder.overRow(event, moduleId, id),
    onDragLeave: () => reorder.leaveRow(),
    onDrop: (event: React.DragEvent<HTMLElement>) => reorder.dropRow(event, moduleId, id),
  });

  const isLibraryMoveDrag = (event: React.DragEvent<HTMLElement>) =>
    event.dataTransfer.types.includes(LIBRARY_MOVE_MIME);

  /** Files folder rows are draggable for a move; ⌥-drag still reorders under Manual. */
  const libraryFolderDragProps = (id: string) => ({
    draggable: true as const,
    title: reorder.canReorder('files') ? 'Drag to move, or ⌥-drag to reorder' : 'Drag to move',
    onDragStart: (event: React.DragEvent<HTMLElement>) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-row-menu]')) {
        event.preventDefault();
        return;
      }
      if (reorder.begin(event, 'files', id)) return;
      event.stopPropagation();
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(LIBRARY_MOVE_MIME, id);
      event.dataTransfer.setDragImage(event.currentTarget, 12, 14);
      setDraggingItemId(id);
      setLibraryDragId(id);
    },
    onDragEnd: () => {
      setDraggingItemId((current) => (current === id ? null : current));
      setLibraryDragId((current) => (current === id ? null : current));
      setMoveDropTargetId(null);
      reorder.end();
    },
  });

  const filesRowDropProps = (entry: WorkspaceFile) => {
    const isFolder = entry.type === 'folder';
    const entryPath = projectPathOf(entry);
    return {
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (!isLibraryMoveDrag(event)) {
          reorder.overRow(event, 'files', entry.id);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const source = draggingItemId
          ? files.find((file) => file.id === draggingItemId)
          : undefined;
        const sourcePath = source ? projectPathOf(source) : '';
        const invalid =
          !source ||
          source.folder === entryPath ||
          (source.type === 'folder' &&
            (entryPath === sourcePath || entryPath.startsWith(`${sourcePath}/`)));
        event.dataTransfer.dropEffect = isFolder && !invalid ? 'move' : 'none';
        setMoveDropTargetId(isFolder && !invalid ? entry.id : null);
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!isLibraryMoveDrag(event)) {
          reorder.leaveRow();
          return;
        }
        const next = event.relatedTarget as Node | null;
        if (!next || !event.currentTarget.contains(next)) {
          setMoveDropTargetId((current) => (current === entry.id ? null : current));
        }
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        if (!isLibraryMoveDrag(event)) {
          reorder.dropRow(event, 'files', entry.id);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const sourceId = event.dataTransfer.getData(LIBRARY_MOVE_MIME);
        setMoveDropTargetId(null);
        if (!isFolder || !sourceId || sourceId === entry.id) return;
        const source = files.find((file) => file.id === sourceId);
        if (!source || source.folder === entryPath) return;
        const sourcePath = projectPathOf(source);
        if (source.type === 'folder' && entryPath.startsWith(`${sourcePath}/`)) return;
        ensureFolderExpanded(entryPath);
        onMoveFile?.(sourceId, entryPath);
      },
    };
  };

  const reorderLine = (moduleId: SidebarModule, id: string) => {
    if (reorder.dragging?.moduleId !== moduleId || reorder.over?.id !== id) return null;
    return (
      <div
        className={`pointer-events-none absolute left-2 right-2 z-20 h-0.5 rounded-full bg-zinc-400 ${
          reorder.over.edge === 'before' ? 'top-0' : 'bottom-0'
        }`}
      />
    );
  };

  // Module-specific row for Notes and AI Chat modules
  const renderModuleItemRow = (file: WorkspaceFile) => {
    const menuId = `module:${file.id}`;
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === menuId;
    const isChat = file.type === 'chat';
    const label = isChat ? sidebarChatLabel(file) : noteDisplayTitle(file);
    const renaming = renameKey === menuId;
    const taggedName =
      activeProject === null && file.project
        ? projectList.find((project) => project.folder === file.project)?.name
        : undefined;

    const glyph = isChat ? (
      <MessageSquare className={`${fileGlyphSize} text-indigo-600 shrink-0`} />
    ) : file.icon ? (
      <span className={`shrink-0 text-center leading-none ${emojiSize}`}>{file.icon}</span>
    ) : (
      <FileText className={`${glyphSize} text-zinc-400 shrink-0`} />
    );
    // Same width as the note/file chevron so chat icons line up. Not interactive.
    const indentChevron = isChat ? (
      <ChevronRight className={`${chevronSize} shrink-0 invisible`} aria-hidden />
    ) : null;

    return (
      <div
        key={file.id}
        data-chat-row={file.id}
        data-chat-drag-row
        className={`group relative flex items-center justify-between transition ${itemRowSize} ${
          draggingItemId === file.id ? 'opacity-40' : ''
        } ${
          isActive || isMenuOpen
            ? 'bg-white/75 text-zinc-900 font-medium'
            : 'text-zinc-600 hover:bg-white/55 hover:text-zinc-900'
        }`}
        {...rowDropProps('chat', file.id)}
        onContextMenu={(event) =>
          rowContextMenu(event, (anchor) => {
            setMenuAnchor(anchor);
            setOpenMenuId(menuId);
          })
        }
      >
        {reorderLine('chat', file.id)}
        {renaming ? (
          <div className={`flex items-center min-w-0 flex-1 ${rowGap}`}>
            {indentChevron}
            {glyph}
            {renderInlineRename(menuId, label, isChat ? 'Rename chat' : 'Rename note', (value) => {
              const ext = isChat ? '.json' : '.md';
              const next = moduleFileName(value, ext);
              if (next && next !== file.name) onRenameFile?.(file.id, next);
            })}
          </div>
        ) : (
          <button
            {...itemDragProps(
              {
                id: file.id,
                kind: isChat ? 'chat' : 'note',
                name: label,
                icon: file.icon || undefined,
              },
              'chat'
            )}
            onClick={() => onOpenFile(file.id)}
            className={`flex items-center min-w-0 flex-1 text-left cursor-pointer active:cursor-grabbing ${rowGap}`}
          >
            {indentChevron}
            {glyph}
            <span className="truncate">{label}</span>
            {taggedName && (
              <span
                className="shrink-0 max-w-[72px] truncate text-[10px] font-normal text-zinc-400"
                title={taggedName}
              >
                {taggedName}
              </span>
            )}
            {favoriteStar(file)}
          </button>
        )}

        <button
          type="button"
          data-row-menu
          data-row-actions
          onClick={(e) => {
            e.stopPropagation();
            if (isMenuOpen) {
              closeRowMenu();
              return;
            }
            setMenuAnchor(e.currentTarget);
            setOpenMenuId(menuId);
          }}
          className={rowIconButtonClass(isMenuOpen)}
          title="More actions"
        >
          <MoreVertical className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const favoriteGlyph = (file: WorkspaceFile) => {
    if (file.type === 'chat') {
      return <MessageSquare className={`${fileGlyphSize} text-indigo-600 shrink-0`} />;
    }
    if (file.type === 'folder') {
      return <Folder className={`${glyphSize} text-indigo-500 shrink-0`} />;
    }
    if (file.icon) {
      return (
        <span className={`shrink-0 text-center leading-none ${emojiSize}`}>{file.icon}</span>
      );
    }
    if (file.type !== 'note' && isPdfFile(file)) {
      return <PdfPageIcon className={`${fileGlyphSize} text-rose-600 shrink-0`} />;
    }
    return <FileText className={`${file.type === 'note' ? glyphSize : fileGlyphSize} text-zinc-400 shrink-0`} />;
  };

  const renderFavoriteRow = (
    file: WorkspaceFile,
    depth = 0,
    keyPath = 'favorites'
  ): React.ReactNode => {
    const menuId = `module:${file.id}`;
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === menuId;
    const isFolder = file.type === 'folder';
    const folderRel = isFolder ? projectPathOf(file) : '';
    const noteRel = file.type === 'note' ? noteRelPath(file) : '';
    const noteChildren =
      file.type === 'note'
        ? (noteChildrenByRel.get(noteRel) ?? []).filter(noteMatchesFavoriteQuery)
        : [];
    const folderChildren = isFolder ? entriesIn(folderRel) : [];
    const children = isFolder ? folderChildren : noteChildren;
    // Folders expand like in the Files module; a note expands only when it has subpages.
    const expandable = isFolder || noteChildren.length > 0;
    const expanded = !expandable
      ? false
      : isFolder
        ? Boolean(favoriteExpandedFolders[folderRel])
        : Boolean(favoriteQuery) ||
          favoriteExpandedNotePaths.has(noteRel) ||
          favoriteExpandedNotePaths.has(companionDirRel(noteRel));
    const rowKey = `${keyPath}/${file.id}`;
    const label = favoriteLabel(file);
    const taggedName = favoriteProjectName(file);
    const drag = isFolder
      ? reorderRowProps('favorites', file.id)
      : itemDragProps(
          {
            id: file.id,
            kind: dragKindForFile(file),
            name: label,
            icon: file.icon || undefined,
          },
          'favorites'
        );

    const toggleExpanded = () => {
      if (isFolder) toggleFavoriteFolder(folderRel);
      else if (file.type === 'note') toggleFavoriteNote(noteRel);
    };

    return (
      <div key={rowKey}>
        <div
          data-favorite-row={file.id}
          data-chat-drag-row={isFolder ? undefined : ''}
          style={{ paddingLeft: `${(viewAll ? 12 : 8) + depth * (viewAll ? 16 : 14)}px` }}
          className={`group relative flex items-center justify-between transition ${
            viewAll ? 'h-10 pr-2 text-sm' : 'h-7 pr-1 rounded-md text-[13px]'
          } ${
            draggingItemId === file.id ? 'opacity-40' : ''
          } ${
            isActive || isMenuOpen
              ? 'bg-white/75 text-zinc-900 font-medium'
              : 'text-zinc-600 hover:bg-white/55 hover:text-zinc-900'
          }`}
          {...rowDropProps('favorites', file.id)}
          onContextMenu={(event) =>
            rowContextMenu(event, (anchor) => {
              setMenuAnchor(anchor);
              setOpenMenuId(menuId);
            })
          }
        >
          {reorderLine('favorites', file.id)}
          <div className="flex items-center min-w-0 flex-1">
            {expandable ? (
              <button
                type="button"
                data-favorite-ignore-open
                aria-expanded={expanded}
                aria-label={expanded ? 'Collapse' : 'Expand'}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleExpanded();
                }}
                className="w-4 h-4 shrink-0 flex items-center justify-center text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                {expanded ? (
                  <ChevronDown className={`${chevronSize}`} />
                ) : (
                  <ChevronRight className={`${chevronSize}`} />
                )}
              </button>
            ) : (
              <span
                className="w-4 h-4 shrink-0 flex items-center justify-center"
                aria-hidden
              >
                <ChevronRight className={`${chevronSize} invisible`} />
              </span>
            )}
            <button
              type="button"
              {...drag}
              onClick={() => {
                if (isFolder) {
                  toggleFavoriteFolder(folderRel);
                  return;
                }
                onOpenFile(file.id);
              }}
              className={`flex items-center min-w-0 flex-1 text-left cursor-pointer ${rowGap} ${
                isFolder ? '' : 'active:cursor-grabbing'
              }`}
            >
              {favoriteGlyph(file)}
              <span className="truncate">{label}</span>
              {taggedName && (
                <span
                  className="shrink-0 max-w-[72px] truncate text-[10px] font-normal text-zinc-400"
                  title={taggedName}
                >
                  {taggedName}
                </span>
              )}
            </button>
          </div>
          <button
            type="button"
            data-row-menu
            data-row-actions
            aria-label="More actions"
            title="More actions"
            onClick={(event) => {
              event.stopPropagation();
              if (isMenuOpen) {
                closeRowMenu();
                return;
              }
              setMenuAnchor(event.currentTarget);
              setOpenMenuId(menuId);
            }}
            className={rowIconButtonClass(isMenuOpen)}
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
        {expandable && expanded && children.length > 0 && (
          <div className="space-y-px">
            {children.map((child) => renderFavoriteRow(child, depth + 1, rowKey))}
          </div>
        )}
      </div>
    );
  };

  const renderModuleHeader = (moduleId: SidebarModule) => {
    const meta = MODULE_META[moduleId];
    const collapsed = collapsedModules[moduleId];
    const filesMenuOpen = moduleId === 'files' && showRootAddMenu;
    const menuOpen = moduleMenuOpen === moduleId;
    const hoverAction =
      'min-w-0 w-0 overflow-hidden opacity-0 group-hover/section:w-5 group-hover/section:opacity-100 group-focus-within/section:w-5 group-focus-within/section:opacity-100';

    return (
      <div
        data-module-header={moduleId}
        className="group/section flex items-center h-7 pl-1.5 pr-1 rounded-md hover:bg-white/60"
      >
        <button
          type="button"
          draggable
          data-module-handle={moduleId}
          aria-expanded={!collapsed}
          aria-label={`${meta.label}. Drag to reorder.`}
          onClick={() => {
            if (suppressHeaderClickRef.current) return;
            toggleModuleCollapsed(moduleId);
          }}
          onDragStart={(e) => {
            draggingIdRef.current = moduleId;
            setDraggingId(moduleId);
            setShowRootAddMenu(false);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', moduleId);
            const header = (e.currentTarget as HTMLElement).parentElement;
            if (header) e.dataTransfer.setDragImage(header, 16, 14);
          }}
          onDragEnd={() => {
            suppressHeaderClickRef.current = true;
            window.setTimeout(() => {
              suppressHeaderClickRef.current = false;
            }, 0);
            draggingIdRef.current = null;
            setDraggingId(null);
            setDragOver(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            moveModuleBy(moduleId, e.key === 'ArrowUp' ? -1 : 1);
          }}
          className="flex items-center min-w-0 flex-1 text-left cursor-pointer active:cursor-grabbing"
        >
          <span className="truncate text-[13px] font-medium text-zinc-500">
            {meta.label}
          </span>
          <span className="inline-flex items-center min-w-0 w-0 overflow-hidden opacity-0 cursor-pointer group-hover/section:w-4 group-hover/section:ml-0.5 group-hover/section:opacity-100 group-focus-within/section:w-4 group-focus-within/section:ml-0.5 group-focus-within/section:opacity-100 transition-all">
            {collapsed ? (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
          </span>
        </button>

        {moduleId === 'files' ? (
          <button
            ref={filesAddRef}
            type="button"
            title="New file or folder"
            onClick={toggleFilesAddMenu}
            className={`${
              filesMenuOpen ? 'w-5 opacity-100 bg-black/[0.06]' : hoverAction
            } h-5 rounded flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] transition-all cursor-pointer shrink-0`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        ) : moduleId === 'notes' || moduleId === 'chat' ? (
          <span className="relative shrink-0 group/tip">
            <button
              type="button"
              aria-label={moduleId === 'notes' ? 'New note (⌘N)' : 'New chat (⌘⇧N)'}
              onClick={() => {
                expandModule(moduleId);
                onCreateFile(
                  moduleId === 'notes' ? 'note' : 'chat',
                  moduleId === 'notes' ? NOTES_FOLDER : CHATS_FOLDER
                );
              }}
              className={`${hoverAction} h-5 rounded flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] transition-all cursor-pointer shrink-0`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="pointer-events-none absolute right-0 top-full z-50 mt-1 whitespace-nowrap rounded-md bg-zinc-900 px-1.5 py-1 text-[10px] font-medium leading-none text-white opacity-0 shadow-md group-hover/tip:opacity-100">
              {moduleId === 'notes' ? 'New note (⌘N)' : 'New chat (⌘⇧N)'}
            </span>
          </span>
        ) : null}

        <button
          type="button"
          aria-label={`${meta.label} options`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Module options"
          onClick={(event) => {
            event.stopPropagation();
            onOpenModuleMenu(moduleId, event.currentTarget);
          }}
          className={`${
            menuOpen ? 'w-5 opacity-100 bg-black/[0.06]' : hoverAction
          } h-5 rounded flex items-center justify-center text-zinc-500 hover:bg-black/[0.06] transition-all cursor-pointer shrink-0`}
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return {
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
  };
}
