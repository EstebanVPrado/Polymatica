import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Folder,
  FolderOpen,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Settings,
  LogOut,
  Check,
  FilePlus,
  FolderPlus,
  FileText,
  MoreVertical,
  Pencil,
  Trash2,
  MessageSquare,
} from 'lucide-react';
import {
  AccountWorkspace,
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  CHATS_FOLDER,
  ChatAttachmentKind,
  DAEDALUS_FOLDER,
  DAEDALUS_WORKSPACE_FILE_ID,
  NOTES_FOLDER,
  parseWorkspaceMetadata,
  serializeChatDrop,
  serializeWorkspaceMetadata,
  isSidebarChat,
  sidebarChatLabel,
  WorkspaceFile,
  WorkspaceMetadata,
} from '../mockData';

export type SidebarModule = 'files' | 'notes' | 'chat';

const MODULE_META: Record<
  SidebarModule,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  files: { label: 'File System', icon: Folder },
  notes: { label: 'Notes', icon: FileText },
  chat: { label: 'Chat', icon: MessageSquare },
};

const DEFAULT_MODULE_ORDER: SidebarModule[] = ['files', 'notes', 'chat'];
const MODULE_ORDER_KEY = 'notchai.sidebar.moduleOrder';
const MODULE_COLLAPSED_KEY = 'notchai.sidebar.moduleCollapsed';

function isSidebarModule(value: unknown): value is SidebarModule {
  return value === 'files' || value === 'notes' || value === 'chat';
}

function readModuleOrder(): SidebarModule[] {
  try {
    const raw = localStorage.getItem(MODULE_ORDER_KEY);
    if (!raw) return DEFAULT_MODULE_ORDER;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_MODULE_ORDER;
    const next = parsed.filter(isSidebarModule);
    const unique = next.filter((id, index) => next.indexOf(id) === index);
    const missing = DEFAULT_MODULE_ORDER.filter((id) => !unique.includes(id));
    const merged = [...unique, ...missing];
    return merged.length === DEFAULT_MODULE_ORDER.length
      ? merged
      : DEFAULT_MODULE_ORDER;
  } catch {
    return DEFAULT_MODULE_ORDER;
  }
}

function readCollapsedModules(): Record<SidebarModule, boolean> {
  const fallback: Record<SidebarModule, boolean> = {
    files: false,
    notes: false,
    chat: false,
  };
  try {
    const raw = localStorage.getItem(MODULE_COLLAPSED_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const record = parsed as Partial<Record<SidebarModule, boolean>>;
    return {
      files: Boolean(record.files),
      notes: Boolean(record.notes),
      chat: Boolean(record.chat),
    };
  } catch {
    return fallback;
  }
}

function dragKindForFile(file: WorkspaceFile): ChatAttachmentKind {
  if (file.type === 'note') return 'note';
  if (file.type === 'chat') return 'chat';
  return 'file';
}

function dragNameForFile(file: WorkspaceFile): string {
  if (file.type === 'note') return file.name.replace(/\.md$/, '');
  if (file.type === 'chat') return sidebarChatLabel(file);
  return file.name;
}

function reorderModules(
  order: SidebarModule[],
  from: SidebarModule,
  to: SidebarModule
): SidebarModule[] {
  if (from === to) return order;
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (fromIndex < 0 || toIndex < 0) return order;
  const next = [...order];
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, from);
  return next;
}

interface FileSidebarProps {
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  width?: number;
  isResizing?: boolean;
  onResizeStart?: (e: React.MouseEvent) => void;
  onResizeReset?: () => void;
  files: WorkspaceFile[];
  activeFileId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenFile: (fileId: string) => void;
  onCreateFile: (type: 'note' | 'chat', targetFolder?: string) => void;
  onOpenApiKeyModal: () => void;
  onRenameFile?: (fileId: string, newName: string) => void;
  onDeleteFile?: (fileId: string) => void;
  onUpdateFileText?: (fileId: string, textContent: string) => void;
  onLogout?: () => void;
}

function workspaceSubtitle(workspace: AccountWorkspace): string | null {
  if (workspace.guest) return 'Guest';
  return null;
}

function WorkspaceMark({
  workspace,
  size,
}: {
  workspace: AccountWorkspace;
  size: 'sm' | 'lg';
}) {
  if (workspace.emoji) {
    return (
      <span
        className={
          size === 'lg'
            ? 'flex h-8 w-8 items-center justify-center text-[26px] leading-none shrink-0'
            : 'flex h-5 w-5 items-center justify-center text-[15px] leading-none shrink-0'
        }
        aria-hidden
      >
        {workspace.emoji}
      </span>
    );
  }

  const markClass = workspace.markClass ?? 'bg-zinc-200 text-zinc-700';
  return (
    <span
      className={`flex items-center justify-center font-semibold shrink-0 ${markClass} ${
        size === 'lg'
          ? 'h-8 w-8 rounded-md text-[13px]'
          : 'h-5 w-5 rounded-[4px] text-[10px]'
      }`}
      aria-hidden
    >
      {workspace.initial ?? workspace.name.charAt(0).toUpperCase()}
    </span>
  );
}

export const UserNameDropdown: React.FC<{
  onLogout?: () => void;
  metadataJson?: string;
  onUpdateMetadata?: (json: string) => void;
}> = ({ onLogout, metadataJson, onUpdateMetadata }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const metadata = parseWorkspaceMetadata(metadataJson);
  const active =
    metadata.workspaces.find((workspace) => workspace.id === metadata.activeId) ??
    metadata.workspaces[0];
  const subtitle = workspaceSubtitle(active);

  const writeMetadata = (next: WorkspaceMetadata) => {
    onUpdateMetadata?.(serializeWorkspaceMetadata(next));
  };

  React.useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectWorkspace = (id: string) => {
    writeMetadata({ ...metadata, activeId: id });
    setOpen(false);
  };

  const addWorkspace = () => {
    const name = window.prompt('Name this workspace');
    if (!name?.trim()) return;
    const trimmed = name.trim();
    const next: AccountWorkspace = {
      id: `workspace-${Date.now()}`,
      name: trimmed,
      initial: trimmed.charAt(0).toUpperCase(),
    };
    writeMetadata({
      ...metadata,
      activeId: next.id,
      workspaces: [...metadata.workspaces, next],
    });
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={active.name}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg transition cursor-pointer ${
          open
            ? 'bg-zinc-200/90 text-zinc-900'
            : 'hover:bg-zinc-200/70 text-zinc-700'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <WorkspaceMark workspace={active} size="sm" />
          <div className="min-w-0 text-left">
            <div className="text-[11px] font-medium text-zinc-800 truncate leading-tight">
              {active.name}
            </div>
          </div>
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 mb-1.5 w-[292px] rounded-xl bg-white border border-zinc-200 shadow-xl z-50 overflow-hidden text-[13px]"
        >
          <div className="flex items-center gap-2.5 px-3 py-3">
            <WorkspaceMark workspace={active} size="lg" />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-zinc-900 truncate leading-tight">
                {active.name}
              </div>
              {subtitle && (
                <div className="mt-0.5 text-[12px] text-zinc-500 truncate leading-tight">
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-zinc-200" />

          <div className="p-1">
            {metadata.workspaces.map((workspace) => {
              const selected = workspace.id === active.id;
              return (
                <button
                  key={workspace.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => selectWorkspace(workspace.id)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-zinc-800 hover:bg-zinc-100 text-left cursor-pointer"
                >
                  <WorkspaceMark workspace={workspace} size="sm" />
                  <span className="min-w-0 truncate">{workspace.name}</span>
                  {workspace.guest && (
                    <span className="shrink-0 rounded bg-[#f3e4c4] px-1 py-px text-[10px] font-medium leading-none text-[#8a6424]">
                      Guest
                    </span>
                  )}
                  {selected && (
                    <Check className="ml-auto w-3.5 h-3.5 text-zinc-600 shrink-0" />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              role="menuitem"
              onClick={addWorkspace}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-blue-600 hover:bg-zinc-100 text-left cursor-pointer"
            >
              <span className="flex h-5 w-5 items-center justify-center shrink-0">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <span>New workspace</span>
            </button>
          </div>

          {onLogout && (
            <>
              <div className="border-t border-zinc-200" />
              <div className="p-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center shrink-0">
                    <LogOut className="w-3 h-3 text-rose-500" />
                  </span>
                  <span>Log out</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface FsSystemItem {
  id: string;
  name: string;
  kind: 'file' | 'folder';
  parentFolder?: string; // undefined = root, or a folder path such as '.daedalus/notes'
}

export const FileSidebar: React.FC<FileSidebarProps> = ({
  isSettingsOpen = false,
  onOpenSettings,
  width = 240,
  isResizing = false,
  onResizeStart,
  onResizeReset,
  files,
  activeFileId,
  searchQuery,
  onSearchChange,
  onOpenFile,
  onCreateFile,
  onOpenApiKeyModal,
  onRenameFile,
  onDeleteFile,
  onUpdateFileText,
  onLogout,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    [DAEDALUS_FOLDER]: true,
    [CHATS_FOLDER]: false,
    [NOTES_FOLDER]: false,
    'sys-folder-1': false,
  });
  const [folderNames, setFolderNames] = useState<Record<string, string>>({
    [DAEDALUS_FOLDER]: DAEDALUS_FOLDER,
    [CHATS_FOLDER]: 'chats',
    [NOTES_FOLDER]: 'notes',
  });
  const [deletedBuiltInFolders, setDeletedBuiltInFolders] = useState<
    Record<string, boolean>
  >({});
  const [showRootAddMenu, setShowRootAddMenu] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [systemItems, setSystemItems] = useState<FsSystemItem[]>([
    { id: 'sys-folder-1', name: 'Assets', kind: 'folder' },
    { id: 'sys-file-1', name: 'architecture-diagram.png', kind: 'file' },
    { id: 'sys-file-2', name: 'q4-metrics.csv', kind: 'file' },
  ]);

  const systemFileInputRef = useRef<HTMLInputElement | null>(null);
  const systemFolderInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const moduleListRef = useRef<HTMLDivElement | null>(null);
  const filesAddRef = useRef<HTMLButtonElement | null>(null);
  const filesMenuRef = useRef<HTMLDivElement | null>(null);
  const draggingIdRef = useRef<SidebarModule | null>(null);
  const suppressHeaderClickRef = useRef(false);

  const [moduleOrder, setModuleOrder] =
    useState<SidebarModule[]>(readModuleOrder);
  const [collapsedModules, setCollapsedModules] =
    useState<Record<SidebarModule, boolean>>(readCollapsedModules);
  const [draggingId, setDraggingId] = useState<SidebarModule | null>(null);
  const [dragOverId, setDragOverId] = useState<SidebarModule | null>(null);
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
    try {
      localStorage.setItem(MODULE_ORDER_KEY, JSON.stringify(moduleOrder));
    } catch {
      /* ignore quota or private mode */
    }
  }, [moduleOrder]);

  React.useEffect(() => {
    try {
      localStorage.setItem(
        MODULE_COLLAPSED_KEY,
        JSON.stringify(collapsedModules)
      );
    } catch {
      /* ignore quota or private mode */
    }
  }, [collapsedModules]);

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
    setModuleOrder((prev) => {
      const index = prev.indexOf(moduleId);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      return reorderModules(prev, moduleId, prev[target]);
    });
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
    setExpandedFolders((prev) => ({
      ...prev,
      [folderKey]: true,
      ...(folderKey.startsWith(`${DAEDALUS_FOLDER}/`)
        ? { [DAEDALUS_FOLDER]: true }
        : {}),
    }));
  };

  const filtered = files.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const chatFiles = filtered.filter(isSidebarChat);
  const noteFiles = filtered.filter(
    (f) => f.folder === NOTES_FOLDER || (!f.folder && f.type === 'note')
  );
  const daedalusFiles = filtered.filter((f) => f.folder === DAEDALUS_FOLDER);

  const filteredSystemItems = systemItems.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddFolder = () => {
    const nextIndex = customFolders.length + 1;
    const newFolderName = `New Folder ${nextIndex}`;
    setCustomFolders((prev) => [...prev, newFolderName]);
    setShowRootAddMenu(false);
  };

  const handleSystemFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    const added: FsSystemItem[] = Array.from(selected).map((file, idx) => ({
      id: `sys-file-${Date.now()}-${idx}`,
      name: file.name,
      kind: 'file',
    }));
    setSystemItems((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleSystemFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    const firstFile = selected[0] as File & { webkitRelativePath?: string };
    const folderName =
      firstFile.webkitRelativePath?.split('/')[0] ||
      `Imported Folder ${systemItems.filter((i) => i.kind === 'folder').length + 1}`;
    setSystemItems((prev) => [
      ...prev,
      {
        id: `sys-folder-${Date.now()}`,
        name: folderName,
        kind: 'folder',
      },
    ]);
    e.target.value = '';
  };

  const beginItemDrag = (
    event: React.DragEvent<HTMLElement>,
    item: { id: string; kind: ChatAttachmentKind; name: string; icon?: string }
  ) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-row-menu]')) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    const payload = serializeChatDrop(item);
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(CHAT_DROP_MIME, payload);
    event.dataTransfer.setData('text/plain', `${CHAT_DROP_TEXT_PREFIX}${payload}`);
    const row = event.currentTarget.closest('[data-chat-drag-row]') ?? event.currentTarget;
    event.dataTransfer.setDragImage(row, 12, 14);
    setDraggingItemId(item.id);
  };

  const itemDragProps = (item: {
    id: string;
    kind: ChatAttachmentKind;
    name: string;
    icon?: string;
  }) => ({
    draggable: true as const,
    title: 'Drag into a chat to attach',
    onDragStart: (event: React.DragEvent<HTMLElement>) => beginItemDrag(event, item),
    onDragEnd: () => setDraggingItemId((current) => (current === item.id ? null : current)),
  });

  // Standard filesystem file row (used in Files module — includes file extension, no special exception styling)
  const renderFileSystemFileRow = (file: WorkspaceFile) => {
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === file.id;

    return (
      <div
        key={file.id}
        data-chat-drag-row
        className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition ${
          draggingItemId === file.id ? 'opacity-40' : ''
        } ${
          isActive || isMenuOpen
            ? 'bg-zinc-200/80 text-zinc-900 font-medium'
            : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
        }`}
      >
        <button
          {...itemDragProps({
            id: file.id,
            kind: dragKindForFile(file),
            name: dragNameForFile(file),
            icon: file.icon || undefined,
          })}
          onClick={() => onOpenFile(file.id)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing"
        >
          <span className="w-3 shrink-0" />
          {file.icon ? (
            <span className="shrink-0 w-4 text-center text-[15px] leading-none">
              {file.icon}
            </span>
          ) : (
            <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
          )}
          <span className="truncate">{file.name}</span>
        </button>

        <button
          type="button"
          data-row-menu
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenuId(isMenuOpen ? null : file.id);
          }}
          className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
            isMenuOpen
              ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
              : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
          }`}
          title="More actions"
        >
          <MoreVertical className="w-3 h-3" />
        </button>

        {isMenuOpen && (
          <div
            data-row-menu
            onClick={(e) => e.stopPropagation()}
            className="absolute right-1 top-7 w-36 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px] font-normal"
          >
            {onRenameFile && (
              <button
                type="button"
                onClick={() => {
                  const ext =
                    file.extension ||
                    (file.type === 'chat'
                      ? '.json'
                      : file.type === 'env'
                        ? '.env'
                        : file.type === 'settings'
                          ? '.settings'
                          : '.md');
                  const next = window.prompt('Rename file:', file.name);
                  if (next && next.trim()) {
                    onRenameFile(
                      file.id,
                      next.trim().endsWith(ext)
                        ? next.trim()
                        : `${next.trim()}${ext}`
                    );
                  }
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
              >
                <Pencil className="w-3 h-3 text-zinc-400" />
                <span>Rename</span>
              </button>
            )}
            {onDeleteFile && (
              <button
                type="button"
                onClick={() => {
                  onDeleteFile(file.id);
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
              >
                <Trash2 className="w-3 h-3 text-rose-500" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // Module-specific row for Notes and AI Chat modules
  const renderModuleItemRow = (file: WorkspaceFile) => {
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === file.id;
    const isChat = file.type === 'chat';

    return (
      <div
        key={file.id}
        data-chat-drag-row
        className={`group relative flex items-center justify-between h-7 pl-2 pr-1 rounded-md text-[13px] transition ${
          draggingItemId === file.id ? 'opacity-40' : ''
        } ${
          isActive || isMenuOpen
            ? 'bg-zinc-200/80 text-zinc-900 font-medium'
            : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
        }`}
      >
        <button
          {...itemDragProps({
            id: file.id,
            kind: isChat ? 'chat' : 'note',
            name: isChat ? sidebarChatLabel(file) : file.name.replace(/\.md$/, ''),
            icon: file.icon || undefined,
          })}
          onClick={() => onOpenFile(file.id)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing"
        >
          {isChat ? (
            <MessageSquare className="w-3 h-3 text-indigo-600 shrink-0" />
          ) : file.icon ? (
            <span className="shrink-0 w-4 text-center text-[15px] leading-none">
              {file.icon}
            </span>
          ) : (
            <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          )}
          <span className="truncate">
            {isChat ? sidebarChatLabel(file) : file.name.replace(/\.md$/, '')}
          </span>
        </button>

        <button
          type="button"
          data-row-menu
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenuId(isMenuOpen ? null : file.id);
          }}
          className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
            isMenuOpen
              ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
              : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
          }`}
          title="More actions"
        >
          <MoreVertical className="w-3 h-3" />
        </button>

        {isMenuOpen && (
          <div
            data-row-menu
            onClick={(e) => e.stopPropagation()}
            className="absolute right-1 top-7 w-36 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px] font-normal"
          >
            {onRenameFile && (
              <button
                type="button"
                onClick={() => {
                  const ext = isChat ? '.json' : '.md';
                  const current = file.name.replace(/\.(md|json)$/, '');
                  const next = window.prompt(
                    `Rename ${isChat ? 'chat' : 'note'}:`,
                    current
                  );
                  if (next && next.trim()) {
                    onRenameFile(
                      file.id,
                      next.trim().endsWith(ext)
                        ? next.trim()
                        : `${next.trim()}${ext}`
                    );
                  }
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
              >
                <Pencil className="w-3 h-3 text-zinc-400" />
                <span>Rename</span>
              </button>
            )}
            {onDeleteFile && (
              <button
                type="button"
                onClick={() => {
                  onDeleteFile(file.id);
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
              >
                <Trash2 className="w-3 h-3 text-rose-500" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderBuiltInFolder = (
    folderKey: string,
    folderFiles: WorkspaceFile[],
    options?: { nested?: React.ReactNode; forceShow?: boolean }
  ) => {
    if (deletedBuiltInFolders[folderKey]) return null;
    const displayName = folderNames[folderKey] || folderKey;
    if (
      searchQuery &&
      !displayName.toLowerCase().includes(searchQuery.toLowerCase()) &&
      folderFiles.length === 0 &&
      !options?.forceShow
    ) {
      return null;
    }

    const menuKey = `folder-${folderKey}`;
    const isMenuOpen = openMenuId === menuKey;
    const isExpanded =
      Boolean(expandedFolders[folderKey]) ||
      (Boolean(searchQuery) &&
        (folderFiles.length > 0 || Boolean(options?.forceShow)));

    return (
      <div key={folderKey}>
        <div
          onClick={() => toggleFolder(folderKey)}
          className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition cursor-pointer ${
            isMenuOpen
              ? 'bg-zinc-200/80 text-zinc-900'
              : 'text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-900'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isExpanded ? (
              <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            ) : (
              <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            )}
            <span className="truncate">{displayName}</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenuId(isMenuOpen ? null : menuKey);
            }}
            className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
              isMenuOpen
                ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
                : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
            }`}
            title="More actions"
          >
            <MoreVertical className="w-3 h-3" />
          </button>

          {isMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-1 top-7 w-36 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px]"
            >
              <button
                type="button"
                onClick={() => {
                  const next = window.prompt('Rename folder:', displayName);
                  if (next && next.trim()) {
                    setFolderNames((prev) => ({
                      ...prev,
                      [folderKey]: next.trim(),
                    }));
                  }
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
              >
                <Pencil className="w-3 h-3 text-zinc-400" />
                <span>Rename</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeletedBuiltInFolders((prev) => ({
                    ...prev,
                    [folderKey]: true,
                  }));
                  setOpenMenuId(null);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
              >
                <Trash2 className="w-3 h-3 text-rose-500" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>

        {isExpanded && (
          <div className="mt-0.5 space-y-0.5 pl-2 ml-3 border-l border-zinc-200/80">
            {options?.nested}
            {folderFiles.length > 0
              ? folderFiles.map((file) => renderFileSystemFileRow(file))
              : !options?.nested && (
                  <div className="py-0.5 text-[10px] text-zinc-400 italic">
                    Empty folder
                  </div>
                )}
          </div>
        )}
      </div>
    );
  };

  const renderModuleHeader = (moduleId: SidebarModule) => {
    const meta = MODULE_META[moduleId];
    const collapsed = collapsedModules[moduleId];
    const filesMenuOpen = moduleId === 'files' && showRootAddMenu;
    const hoverAction =
      'min-w-0 w-0 overflow-hidden opacity-0 group-hover/section:w-5 group-hover/section:opacity-100 group-focus-within/section:w-5 group-focus-within/section:opacity-100';

    return (
      <div
        data-module-header={moduleId}
        className="group/section flex items-center h-7 pl-1.5 pr-1 rounded-md hover:bg-zinc-200/90"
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
            setDragOverId(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            moveModuleBy(moduleId, e.key === 'ArrowUp' ? -1 : 1);
          }}
          className="flex items-center min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing"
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
        ) : (
          <button
            type="button"
            title={moduleId === 'notes' ? 'New note' : 'New chat'}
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
        )}
      </div>
    );
  };

  return (
    <aside
      style={{ width }}
      className="relative shrink-0 border-r border-zinc-200/80 bg-zinc-100/70 flex flex-col h-full select-none"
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
          className="group relative flex items-center rounded-lg bg-white border border-zinc-200/90 shadow-[0_2px_6px_-1px_rgba(0,0,0,0.07),0_1px_2px_-1px_rgba(0,0,0,0.05)] hover:shadow-[0_3px_8px_-1px_rgba(0,0,0,0.1),0_1px_3px_-1px_rgba(0,0,0,0.06)] hover:border-zinc-300/90 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/15 px-2.5 py-1.5 transition-all cursor-text"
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
          <kbd className="ml-1.5 shrink-0 inline-flex items-center px-1 py-0.5 rounded bg-zinc-100 border border-zinc-200/80 text-[9px] font-sans font-medium text-zinc-400 leading-none">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Stacked, collapsible sidebar modules */}
      <div
        ref={moduleListRef}
        className="flex-1 min-h-0 overflow-y-auto px-1.5 py-1.5 space-y-1"
      >
        {moduleOrder.map((moduleId, index) => {
          const isDragging = draggingId === moduleId;
          const isDragOver =
            dragOverId === moduleId && draggingId !== moduleId;
          return (
            <section
              key={moduleId}
              data-module={moduleId}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const from = draggingIdRef.current;
                if (!from || from === moduleId) return;
                setDragOverId((current) =>
                  current === moduleId ? current : moduleId
                );
              }}
              onDragLeave={(e) => {
                const next = e.relatedTarget as Node | null;
                if (next && e.currentTarget.contains(next)) return;
                setDragOverId((current) =>
                  current === moduleId ? null : current
                );
              }}
              onDrop={(e) => {
                e.preventDefault();
                const raw =
                  e.dataTransfer.getData('text/plain') || draggingIdRef.current;
                if (isSidebarModule(raw) && raw !== moduleId) {
                  setModuleOrder((prev) => reorderModules(prev, raw, moduleId));
                }
                draggingIdRef.current = null;
                setDraggingId(null);
                setDragOverId(null);
              }}
              className={`relative ${index > 0 ? 'mt-3' : ''} ${
                isDragging ? 'opacity-40' : ''
              }`}
            >
              {isDragOver && (
                <div className="absolute left-2 right-2 -top-1.5 h-0.5 rounded-full bg-zinc-400 z-10" />
              )}
              {renderModuleHeader(moduleId)}
              {!collapsedModules[moduleId] && moduleId === 'files' && (
                <div className="mt-0.5 space-y-px pb-1">
                  <>
            <div className="px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
              <span className="truncate block" title="~/Documents/DaedalusVault/">
                ~/Documents/DaedalusVault/
              </span>
            </div>

            {renderBuiltInFolder(DAEDALUS_FOLDER, daedalusFiles, {
              forceShow: chatFiles.length > 0 || noteFiles.length > 0,
              nested: (
                <>
                  {renderBuiltInFolder(CHATS_FOLDER, chatFiles)}
                  {renderBuiltInFolder(NOTES_FOLDER, noteFiles)}
                </>
              ),
            })}

            {/* User-Created Custom Folders in the Filesystem */}
            {customFolders.map((folderName, idx) => {
              const menuKey = `custom-folder-${idx}`;
              const isMenuOpen = openMenuId === menuKey;
              const isExpanded = Boolean(expandedFolders[menuKey]);
              return (
                <div key={menuKey}>
                  <div
                    onClick={() => toggleFolder(menuKey)}
                    className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition cursor-pointer ${
                      isMenuOpen
                        ? 'bg-zinc-200/80 text-zinc-900'
                        : 'text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-900'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
                      )}
                      {isExpanded ? (
                        <FolderOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      ) : (
                        <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      )}
                      <span className="truncate">{folderName}</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(isMenuOpen ? null : menuKey);
                      }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
                        isMenuOpen
                          ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
                          : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
                      }`}
                      title="More actions"
                    >
                      <MoreVertical className="w-3 h-3" />
                    </button>

                    {isMenuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-1 top-7 w-36 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const next = window.prompt(
                              'Rename folder:',
                              folderName
                            );
                            if (next && next.trim()) {
                              setCustomFolders((prev) =>
                                prev.map((f, i) => (i === idx ? next.trim() : f))
                              );
                            }
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-zinc-400" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomFolders((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 text-rose-500" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mt-0.5 pl-2 ml-3 border-l border-zinc-200/80 py-0.5 text-[10px] text-zinc-400 italic">
                      Empty folder
                    </div>
                  )}
                </div>
              );
            })}

            {/* Other Filesystem Items (Folders & Files in Root) */}
            {filteredSystemItems.map((item) => {
              const isMenuOpen = openMenuId === item.id;
              const isExpanded = Boolean(expandedFolders[item.id]);
              return (
                <div key={item.id}>
                  <div
                    data-chat-drag-row={item.kind === 'file' ? '' : undefined}
                    role={item.kind === 'file' ? 'button' : undefined}
                    aria-label={item.kind === 'file' ? item.name : undefined}
                    {...(item.kind === 'file'
                      ? itemDragProps({
                          id: item.id,
                          kind: 'file',
                          name: item.name,
                        })
                      : {})}
                    onClick={() => {
                      if (item.kind === 'folder') toggleFolder(item.id);
                    }}
                    className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition ${
                      item.kind === 'file' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${draggingItemId === item.id ? 'opacity-40' : ''} ${
                      isMenuOpen
                        ? 'bg-zinc-200/80 text-zinc-900'
                        : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      {item.kind === 'folder' ? (
                        <>
                          {isExpanded ? (
                            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
                          )}
                          {isExpanded ? (
                            <FolderOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          ) : (
                            <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          )}
                        </>
                      ) : (
                        <>
                          <span className="w-3 shrink-0" />
                          <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
                        </>
                      )}
                      <span className="truncate">{item.name}</span>
                    </div>

                    <button
                      type="button"
                      data-row-menu
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(isMenuOpen ? null : item.id);
                      }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
                        isMenuOpen
                          ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
                          : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
                      }`}
                      title="More actions"
                    >
                      <MoreVertical className="w-3 h-3" />
                    </button>

                    {isMenuOpen && (
                      <div
                        data-row-menu
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-1 top-7 w-36 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const next = window.prompt(
                              `Rename ${item.kind}:`,
                              item.name
                            );
                            if (next && next.trim()) {
                              setSystemItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id
                                    ? { ...it, name: next.trim() }
                                    : it
                                )
                              );
                            }
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-zinc-400" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSystemItems((prev) =>
                              prev.filter((it) => it.id !== item.id)
                            );
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 text-rose-500" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {item.kind === 'folder' && isExpanded && (
                    <div className="mt-0.5 pl-2 ml-3 border-l border-zinc-200/80 py-0.5 text-[10px] text-zinc-400 italic">
                      Empty folder
                    </div>
                  )}
                </div>
              );
            })}
          </>
                </div>
              )}
              {!collapsedModules[moduleId] && moduleId === 'notes' && (
                <div className="mt-0.5 space-y-px pb-1">
                  {noteFiles.map((file) => renderModuleItemRow(file))}
                  {noteFiles.length === 0 && (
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
      </div>

      <input
        ref={systemFileInputRef}
        type="file"
        multiple
        onChange={handleSystemFilesSelected}
        className="hidden"
      />
      <input
        ref={systemFolderInputRef}
        type="file"
        {...({
          webkitdirectory: '',
          directory: '',
        } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={handleSystemFolderSelected}
        className="hidden"
      />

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
            className="w-48 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 text-[11px] font-sans normal-case tracking-normal font-normal"
          >
            <button
              type="button"
              onClick={handleAddFolder}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
            >
              <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
              <span>+ New Folder</span>
            </button>
            <div className="my-1 border-t border-zinc-100" />
            <button
              type="button"
              onClick={() => {
                setShowRootAddMenu(false);
                systemFileInputRef.current?.click();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
            >
              <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>+ Add File from System...</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRootAddMenu(false);
                systemFolderInputRef.current?.click();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
            >
              <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
              <span>+ Add Folder from System...</span>
            </button>
          </div>,
          document.body
        )}

      {/* Bottom Footer: Workspace Switcher (left) + Settings (right) */}
      <div className="shrink-0 border-t border-zinc-200/80 px-2 py-1.5 flex items-center justify-between gap-1.5">
        <UserNameDropdown
          onLogout={onLogout}
          metadataJson={
            files.find((file) => file.id === DAEDALUS_WORKSPACE_FILE_ID)?.textContent
          }
          onUpdateMetadata={(json) =>
            onUpdateFileText?.(DAEDALUS_WORKSPACE_FILE_ID, json)
          }
        />

        <button
          type="button"
          onClick={onOpenSettings || onOpenApiKeyModal}
          title="Settings (⌘,)"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition shrink-0 cursor-pointer ${
            isSettingsOpen
              ? 'bg-zinc-200/90 text-zinc-900 font-medium shadow-2xs'
              : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    </aside>
  );
};
