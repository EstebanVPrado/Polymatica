import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Folder,
  FolderInput,
  FolderMinus,
  FolderOpen,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Settings,
  Mail,
  LogOut,
  Check,
  FilePlus,
  FolderPlus,
  FileText,
  MoreVertical,
  Pencil,
  Copy,
  Trash2,
  MessageSquare,
  SquarePen,
  Smile,
  Star,
  Link2,
  PanelRight,
} from 'lucide-react';
import { openFeedback } from '../feedback';
import { NotesTree } from './NotesTree';
import { ProjectSwitcher } from './ProjectSwitcher';
import { noteDisplayTitle, noteRelPath } from '@shared/notePages';
import {
  AccountWorkspace,
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  CHATS_FOLDER,
  ChatAttachmentKind,
  DAEDALUS_FOLDER,
  FILES_FOLDER,
  NOTES_FOLDER,
  REFS_FOLDER,
  canTagToProject,
  compareChatsNewestFirst,
  containingProject,
  defaultFolderFor,
  isDraftFileId,
  isSidebarNote,
  normalizeSidebarConfig,
  parseChatDropPayload,
  parseWorkspaceMetadata,
  PROJECT_MARKER,
  ProjectSummary,
  serializeChatDrop,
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
  type SidebarModuleId,
  type UserProject,
} from '@shared/types';
import { AnchoredEmojiPicker } from './EmojiPicker';

export type SidebarModule = SidebarModuleId;

const MODULE_META: Record<
  SidebarModule,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  favorites: { label: 'Favorites', icon: Star },
  files: { label: 'Files', icon: Folder },
  notes: { label: 'Notes', icon: FileText },
  chat: { label: 'Chat', icon: MessageSquare },
};

const MODULE_ORDER_KEY = 'notchai.sidebar.moduleOrder';
const MODULE_COLLAPSED_KEY = 'notchai.sidebar.moduleCollapsed';

/** Previous installs kept module order in localStorage. Used once, then workspace.json wins. */
export function readLegacySidebarModuleOrder(): SidebarModule[] {
  try {
    const raw = localStorage.getItem(MODULE_ORDER_KEY);
    if (!raw) return normalizeSidebarConfig(undefined).moduleOrder;
    return normalizeSidebarConfig({ moduleOrder: JSON.parse(raw) }).moduleOrder;
  } catch {
    return normalizeSidebarConfig(undefined).moduleOrder;
  }
}

export function defaultCollapsedModules(): Record<SidebarModule, boolean> {
  return { favorites: false, files: false, notes: false, chat: false };
}

/** Previous installs kept section collapse in localStorage. Used until the workspace stores its own. */
export function readLegacyCollapsedModules(): Record<SidebarModule, boolean> {
  const fallback = defaultCollapsedModules();
  try {
    const raw = localStorage.getItem(MODULE_COLLAPSED_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const record = parsed as Partial<Record<SidebarModule, boolean>>;
    return {
      favorites: Boolean(record.favorites),
      files: Boolean(record.files),
      notes: Boolean(record.notes),
      chat: Boolean(record.chat),
    };
  } catch {
    return fallback;
  }
}

function useRecordState<T>(
  controlled: T | undefined,
  onChange: ((next: T) => void) | undefined,
  fallback: T
): [T, (updater: T | ((prev: T) => T)) => void] {
  const [internal, setInternal] = useState(fallback);
  const value = controlled ?? internal;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const setValue = (updater: T | ((prev: T) => T)) => {
    const prev = valueRef.current;
    const next = typeof updater === 'function' ? (updater as (prev: T) => T)(prev) : updater;
    valueRef.current = next;
    if (onChangeRef.current) onChangeRef.current(next);
    else setInternal(next);
  };
  return [value, setValue];
}

function dragKindForFile(file: WorkspaceFile): ChatAttachmentKind {
  if (file.type === 'note') return 'note';
  if (file.type === 'chat') return 'chat';
  return 'file';
}

function isPdfFile(file: { name: string; extension?: string }): boolean {
  return file.extension?.toLowerCase() === '.pdf' || file.name.toLowerCase().endsWith('.pdf');
}

/** Filled page icon for a PDF, which opens in the viewer. */
function PdfFileIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <title>Opens in the PDF viewer</title>
      <path
        fill="currentColor"
        d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
      />
      <path fill="#fff" fillOpacity="0.45" d="M14 2.4V8h5.6" />
      <path fill="#fff" d="M7 13.6h10v1.5H7zm0 3h6.5v1.5H7z" />
    </svg>
  );
}

function fileGlyph(file: WorkspaceFile) {
  if (file.icon) {
    return (
      <span className="shrink-0 w-4 text-center text-[15px] leading-none">{file.icon}</span>
    );
  }
  if (isPdfFile(file)) {
    return <PdfFileIcon className="w-3 h-3 text-rose-600 shrink-0" />;
  }
  return <FileText className="w-3 h-3 text-zinc-400 shrink-0" />;
}

function dragNameForFile(file: WorkspaceFile): string {
  if (file.type === 'note') return noteDisplayTitle(file);
  if (file.type === 'chat') return sidebarChatLabel(file);
  return file.name;
}

/** Notes and chats are renamed without their extension in the field. */
function moduleFileName(raw: string, ext: '.md' | '.json'): string | null {
  const stripped = raw.replace(/[\\/]/g, '').replace(/\.(md|json)$/i, '').trim();
  if (!stripped || stripped === '.' || stripped === '..') return null;
  return `${stripped}${ext}`;
}

function InlineRenameInput({
  initial,
  ariaLabel,
  onCommit,
  onCancel,
}: {
  initial: string;
  ariaLabel: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);
  const [value, setValue] = useState(initial);

  React.useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== input) {
        input.focus();
        input.select();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const finish = (next: string | null) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (next == null) onCancel();
    else onCommit(inputRef.current?.value ?? next);
  };

  return (
    <input
      ref={inputRef}
      aria-label={ariaLabel}
      value={value}
      draggable={false}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          finish(value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          finish(null);
        }
      }}
      onBlur={() => finish(value)}
      className="min-w-0 flex-1 select-text rounded bg-white px-1 py-0 text-[13px] font-normal text-zinc-900 outline outline-1 outline-indigo-400"
    />
  );
}

function FloatingRowMenu({
  anchor,
  onClose,
  children,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  React.useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const menu = menuRef.current;
      const menuWidth = menu?.offsetWidth || 144;
      const menuHeight = menu?.offsetHeight || 0;
      let left = rect.right - menuWidth;
      if (left < 8) left = 8;
      if (left + menuWidth > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - menuWidth - 8);
      }
      let top = rect.bottom + 4;
      if (menuHeight > 0 && top + menuHeight > window.innerHeight - 8) {
        const above = rect.top - menuHeight - 4;
        if (above >= 8) top = above;
      }
      setPos((prev) => {
        if (prev && Math.abs(prev.top - top) < 0.5 && Math.abs(prev.left - left) < 0.5) {
          return prev;
        }
        return { top, left };
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  React.useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchor?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={menuRef}
      data-row-menu
      onMouseDown={(event) => event.stopPropagation()}
      style={{
        position: 'fixed',
        top: pos?.top ?? -9999,
        left: pos?.left ?? 0,
        zIndex: 80,
        visibility: pos ? 'visible' : 'hidden',
      }}
      className="w-52 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 text-[11px] font-normal"
    >
      {children}
    </div>,
    document.body
  );
}

type ModuleDropEdge = 'before' | 'after';

function reorderModules(
  order: SidebarModule[],
  from: SidebarModule,
  to: SidebarModule,
  place: ModuleDropEdge = 'before'
): SidebarModule[] {
  if (from === to) return order;
  if (order.indexOf(from) < 0 || order.indexOf(to) < 0) return order;
  const next = order.filter((id) => id !== from);
  let insertAt = next.indexOf(to);
  if (insertAt < 0) return order;
  if (place === 'after') insertAt += 1;
  next.splice(insertAt, 0, from);
  return next;
}

/** Reorder visible modules and leave a hidden File System module in its saved slot. */
function reorderVisibleModules(
  order: SidebarModule[],
  showFileSystem: boolean,
  from: SidebarModule,
  to: SidebarModule,
  place: ModuleDropEdge = 'before'
): SidebarModule[] {
  if (showFileSystem) return reorderModules(order, from, to, place);
  const hidden = new Set<SidebarModule>(['files']);
  if (hidden.has(from) || hidden.has(to)) return order;
  const visible = order.filter((id) => !hidden.has(id));
  const reordered = reorderModules(visible, from, to, place);
  let index = 0;
  return order.map((id) => (hidden.has(id) ? id : reordered[index++]));
}

/** Top half of a module inserts above it; bottom half inserts below it. */
function dropEdgeForPointer(clientY: number, rect: DOMRect): ModuleDropEdge {
  return clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
}

interface FileSidebarProps {
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  width?: number;
  isResizing?: boolean;
  onResizeStart?: (e: React.MouseEvent) => void;
  onResizeReset?: () => void;
  workspaceName?: string;
  workspacePath?: string;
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

function ProjectTagActions({
  file,
  projects,
  projectFolders,
  allFiles,
  onTag,
}: {
  file: WorkspaceFile;
  projects: UserProject[];
  projectFolders: ReadonlySet<string>;
  allFiles: WorkspaceFile[];
  onTag?: (fileId: string, destFolder: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!onTag || !canTagToProject(file)) return null;
  const current =
    file.type === 'note' ? file.project ?? null : file.project ?? containingProject(file, projectFolders);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
      >
        <FolderInput className="w-3 h-3 text-zinc-400 shrink-0" />
        <span className="flex-1">Add to project</span>
        <ChevronRight
          className={`w-3 h-3 text-zinc-400 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {open && (
        <div className="max-h-36 overflow-y-auto">
          {projects.length === 0 && (
            <div className="px-2 py-1 text-zinc-400 italic">No projects yet</div>
          )}
          {projects.map((project) => {
            const selected = project.folder === current;
            return (
              <button
                key={project.id}
                type="button"
                disabled={selected}
                onClick={() => onTag(file.id, project.folder)}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer disabled:cursor-default disabled:text-zinc-400 disabled:hover:bg-transparent"
              >
                <Folder className="w-3 h-3 text-indigo-500 shrink-0" />
                <span className="truncate">{project.name}</span>
                {selected && <Check className="ml-auto w-3 h-3 text-zinc-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
      {current && (
        <button
          type="button"
          onClick={() => onTag(file.id, defaultFolderFor(file))}
          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
        >
          <FolderMinus className="w-3 h-3 text-zinc-400 shrink-0" />
          <span>Remove from project</span>
        </button>
      )}
    </>
  );
}

const MENU_ITEM_CLASS =
  'w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer';

function rowIconButtonClass(active: boolean): string {
  return `w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
    active
      ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
      : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
  }`;
}

function nextNewFileName(files: WorkspaceFile[], parent: string): string {
  const used = new Set(files.filter((file) => file.folder === parent).map((file) => file.name));
  let index = 1;
  let name = 'New file.txt';
  while (used.has(name)) {
    index += 1;
    name = `New file ${index}.txt`;
  }
  return name;
}

function nextNewFolderName(files: WorkspaceFile[], parent: string): string {
  const used = new Set(files.filter((file) => file.folder === parent).map((file) => file.name));
  let index = 1;
  let name = `New Folder ${index}`;
  while (used.has(name)) {
    index += 1;
    name = `New Folder ${index}`;
  }
  return name;
}

function LibraryAddActions({
  onFile,
  onFolder,
  onImportFile,
  onImportFolder,
}: {
  onFile: () => void;
  onFolder: () => void;
  onImportFile: () => void;
  onImportFolder: () => void;
}) {
  return (
    <>
      <button type="button" onClick={onFile} className={MENU_ITEM_CLASS}>
        <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
        <span>New file</span>
      </button>
      <button type="button" onClick={onFolder} className={MENU_ITEM_CLASS}>
        <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
        <span>New folder</span>
      </button>
      <div className="my-1 border-t border-zinc-100" />
      <button type="button" onClick={onImportFile} className={MENU_ITEM_CLASS}>
        <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
        <span>Add file</span>
      </button>
      <button type="button" onClick={onImportFolder} className={MENU_ITEM_CLASS}>
        <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
        <span>Add folder</span>
      </button>
    </>
  );
}

function ProjectAddActions({
  onNote,
  onChat,
  onFolder,
  onImportFile,
  onImportFolder,
}: {
  onNote: () => void;
  onChat: () => void;
  onFolder: () => void;
  onImportFile: () => void;
  onImportFolder: () => void;
}) {
  return (
    <>
      <button type="button" onClick={onNote} className={MENU_ITEM_CLASS}>
        <SquarePen className="w-3 h-3 text-zinc-400 shrink-0" />
        <span>New note</span>
      </button>
      <button type="button" onClick={onChat} className={MENU_ITEM_CLASS}>
        <MessageSquare className="w-3 h-3 text-indigo-500 shrink-0" />
        <span>New chat</span>
      </button>
      <button type="button" onClick={onFolder} className={MENU_ITEM_CLASS}>
        <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
        <span>New folder</span>
      </button>
      <div className="my-1 border-t border-zinc-100" />
      <button type="button" onClick={onImportFile} className={MENU_ITEM_CLASS}>
        <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
        <span>Add file from system…</span>
      </button>
      <button type="button" onClick={onImportFolder} className={MENU_ITEM_CLASS}>
        <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
        <span>Add folder from system…</span>
      </button>
    </>
  );
}

function projectAsWorkspace(project: ProjectSummary): AccountWorkspace {
  return {
    id: project.id,
    name: project.name,
    emoji: project.emoji,
    initial: project.name.trim().charAt(0).toUpperCase() || 'W',
    guest: project.guest,
  };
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

type WorkspaceAddMode = 'choose' | 'open' | 'create';

export const UserNameDropdown: React.FC<{
  onLogout?: () => void;
  metadataJson?: string;
  onUpdateMetadata?: (json: string) => void;
  onCommitMetadata?: (metadata: WorkspaceMetadata) => void;
}> = ({ onLogout, metadataJson }) => {
  const [open, setOpen] = useState(false);
  const [addMode, setAddMode] = useState<WorkspaceAddMode | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('');
  const [draftDirectory, setDraftDirectory] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [knownProjects, setKnownProjects] = useState<ProjectSummary[]>([]);
  const [activeRoot, setActiveRoot] = useState('');
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const emojiAnchorRef = useRef<HTMLButtonElement | null>(null);
  const metadata = parseWorkspaceMetadata(metadataJson);
  const active =
    metadata.workspaces.find((workspace) => workspace.id === metadata.activeId) ??
    metadata.workspaces[0];
  const activeProject =
    knownProjects.find((project) => project.root === activeRoot) ?? null;
  const buttonWorkspace = activeProject ? projectAsWorkspace(activeProject) : active;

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

  React.useEffect(() => {
    if (!window.daedalus) return;
    let cancelled = false;
    void window.daedalus.projectState().then((state) => {
      if (cancelled) return;
      setKnownProjects(state.projects);
      setActiveRoot(state.active?.root ?? '');
    }).catch(() => {});
    const unsubscribe = window.daedalus.onProjectChanged((state) => {
      setKnownProjects(state.projects);
      setActiveRoot(state.active?.root ?? '');
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const chooseProject = (root: string) => {
    setOpen(false);
    if (!window.daedalus || !root || root === activeRoot) return;
    void window.daedalus.openProject(root).catch(() => {});
  };

  const closeAdd = () => {
    setEmojiOpen(false);
    setAddError(null);
    setAddPending(false);
    setDraftDirectory('');
    setAddMode(null);
  };

  const beginAdd = () => {
    setDraftName('');
    setDraftEmoji('');
    setDraftDirectory('');
    setEmojiOpen(false);
    setAddError(null);
    setAddPending(false);
    setAddMode('choose');
    setOpen(false);
  };

  React.useEffect(() => {
    if (!addMode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || emojiOpen) return;
      if (addMode === 'choose') closeAdd();
      else {
        setAddError(null);
        setAddMode('choose');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [addMode, emojiOpen]);

  React.useEffect(() => {
    if (addMode !== 'open' && addMode !== 'create') return;
    let cancelled = false;
    if (addMode === 'open') {
      setProjectsLoading(true);
      setAddError(null);
    }
    void (async () => {
      if (!window.daedalus) {
        if (!cancelled) {
          setKnownProjects([]);
          setActiveRoot('');
          if (addMode === 'open') {
            setAddError('Open the Polymatica window to choose a folder.');
          }
          setProjectsLoading(false);
        }
        return;
      }
      try {
        const state = await window.daedalus.projectState();
        if (cancelled) return;
        setKnownProjects(state.projects);
        setActiveRoot(state.active?.root ?? '');
        setDraftDirectory((current) => current || state.defaultDirectory);
      } catch (error) {
        if (!cancelled && addMode === 'open') {
          setAddError(error instanceof Error ? error.message : 'Could not load workspaces');
        }
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addMode]);

  const openExisting = async (root: string) => {
    if (!window.daedalus) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    if (root === activeRoot) {
      closeAdd();
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      await window.daedalus.openProject(root);
      closeAdd();
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not open that workspace');
      setAddPending(false);
    }
  };

  const pickExisting = async () => {
    if (!window.daedalus) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      const opened = await window.daedalus.pickProject();
      if (opened) closeAdd();
      else setAddPending(false);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not open that workspace');
      setAddPending(false);
    }
  };

  const chooseCreateDirectory = async () => {
    if (!window.daedalus) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    setAddError(null);
    try {
      const next = await window.daedalus.chooseDirectory();
      if (next) setDraftDirectory(next);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not choose a folder');
    }
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (!window.daedalus) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    if (!draftDirectory) {
      setAddError('Choose a folder for the workspace');
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      await window.daedalus.createProject(
        trimmed,
        draftDirectory,
        draftEmoji || undefined
      );
      closeAdd();
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not create that workspace');
      setAddPending(false);
    }
  };

  const orderedProjects = [...knownProjects].sort((a, b) => {
    if (a.root === activeRoot) return -1;
    if (b.root === activeRoot) return 1;
    return a.name.localeCompare(b.name);
  });
  const menuProjects: ProjectSummary[] =
    knownProjects.length > 0
      ? knownProjects
      : [
          {
            id: active.id,
            name: active.name,
            root: activeRoot,
            emoji: active.emoji,
            displayPath: '',
            guest: active.guest,
          },
        ];
  const dialogCardClass =
    'pointer-events-auto w-full max-w-md rounded-xl bg-white p-5 shadow-[0_24px_80px_rgba(0,0,0,0.32),0_0_0_1px_rgba(0,0,0,0.08)]';

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={buttonWorkspace.name}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg transition cursor-pointer ${
          open
            ? 'bg-zinc-200/90 text-zinc-900'
            : 'hover:bg-zinc-200/70 text-zinc-700'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <WorkspaceMark workspace={buttonWorkspace} size="sm" />
          <div className="min-w-0 text-left">
            <div className="text-[11px] font-medium text-zinc-800 truncate leading-tight">
              {buttonWorkspace.name}
            </div>
          </div>
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 mb-1.5 w-[280px] rounded-xl bg-white border border-zinc-200 shadow-xl z-50 overflow-hidden text-[13px]"
        >
          <div className="p-1">
            <div className="max-h-64 overflow-y-auto">
            {menuProjects.map((project) => {
              const selected = Boolean(activeRoot) && project.root === activeRoot;
              return (
                <button
                  key={project.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => chooseProject(project.root)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-zinc-900 hover:bg-zinc-100"
                >
                  <WorkspaceMark workspace={projectAsWorkspace(project)} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{project.name}</span>
                  {project.guest && (
                    <span className="shrink-0 rounded bg-[#f3e4c4] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#8a6424]">
                      Guest
                    </span>
                  )}
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-zinc-700" />
                  )}
                </button>
              );
            })}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={beginAdd}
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

      {addMode &&
        createPortal(
          <div className="app-no-drag fixed inset-0 z-[90]">
            <button
              type="button"
              aria-label="Close workspace dialog"
              className="absolute inset-0 cursor-default bg-black/45"
              onClick={closeAdd}
            />
            <div className="pointer-events-none relative flex h-full items-center justify-center p-6">
              {addMode === 'choose' && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="New workspace"
                  className={dialogCardClass}
                >
                  <h2 className="text-base font-semibold text-zinc-900">New workspace</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Open a workspace folder on this Mac, or create a new one.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        setAddError(null);
                        setProjectsLoading(true);
                        setAddMode('open');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm font-medium text-zinc-900 hover:bg-zinc-50"
                    >
                      <FolderOpen className="h-4 w-4 shrink-0 text-zinc-500" />
                      Open an existing workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddError(null);
                        setDraftName('');
                        setDraftEmoji('');
                        setEmojiOpen(false);
                        setAddMode('create');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm font-medium text-zinc-900 hover:bg-zinc-50"
                    >
                      <Plus className="h-4 w-4 shrink-0 text-zinc-500" />
                      Create a new workspace
                    </button>
                  </div>
                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={closeAdd}
                      className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {addMode === 'open' && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Open an existing workspace"
                  className={dialogCardClass}
                >
                  <h2 className="text-base font-semibold text-zinc-900">
                    Open an existing workspace
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Choose one you have opened before, or pick a folder.
                  </p>
                  {addError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                    >
                      {addError}
                    </p>
                  )}
                  <div className="mt-3 max-h-64 overflow-y-auto">
                    {projectsLoading ? (
                      <p className="px-1 py-2 text-sm text-zinc-500">Loading workspaces…</p>
                    ) : orderedProjects.length === 0 ? (
                      <p className="px-1 py-2 text-sm text-zinc-500">No workspaces yet.</p>
                    ) : (
                      <ul>
                        {orderedProjects.map((project) => {
                          const selected = project.root === activeRoot;
                          return (
                            <li key={project.id}>
                              <button
                                type="button"
                                disabled={addPending}
                                onClick={() => void openExisting(project.root)}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-zinc-100 disabled:cursor-default disabled:opacity-50"
                              >
                                {project.emoji ? (
                                  <span
                                    className="flex h-5 w-5 shrink-0 items-center justify-center text-[15px] leading-none"
                                    aria-hidden
                                  >
                                    {project.emoji}
                                  </span>
                                ) : (
                                  <Folder className="h-4 w-4 shrink-0 text-zinc-400" />
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm text-zinc-900">
                                    {project.name}
                                  </span>
                                  <span className="block truncate text-[11px] text-zinc-500">
                                    {project.displayPath}
                                  </span>
                                </span>
                                {selected && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={addPending}
                    onClick={() => void pickExisting()}
                    className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40"
                  >
                    <FolderOpen className="h-4 w-4 shrink-0" />
                    {addPending ? 'Opening…' : 'Choose a folder…'}
                  </button>
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={addPending}
                      onClick={() => {
                        setAddError(null);
                        setAddMode('choose');
                      }}
                      className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 disabled:cursor-default disabled:opacity-40"
                    >
                      Back
                    </button>
                  </div>
                </div>
              )}

              {addMode === 'create' && (
                <form
                  role="dialog"
                  aria-modal="true"
                  aria-label="Create a new workspace"
                  onSubmit={(event) => void submitCreate(event)}
                  className={dialogCardClass}
                >
                  <h2 className="text-base font-semibold text-zinc-900">Create a new workspace</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    A new folder is created on this Mac. You can open it again from this menu.
                  </p>
                  {addError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                    >
                      {addError}
                    </p>
                  )}
                  <div className="mt-4 flex items-center gap-3">
                    <button
                      ref={emojiAnchorRef}
                      type="button"
                      aria-label="Choose workspace icon"
                      aria-expanded={emojiOpen}
                      disabled={addPending}
                      onClick={() => setEmojiOpen((open) => !open)}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:cursor-default disabled:opacity-40"
                    >
                      {draftEmoji ? (
                        <span className="text-xl leading-none">{draftEmoji}</span>
                      ) : (
                        <Smile className="h-4 w-4 text-zinc-400" />
                      )}
                    </button>
                    <input
                      autoFocus
                      aria-label="Workspace name"
                      value={draftName}
                      onChange={(event) => setDraftName(event.target.value)}
                      placeholder="Workspace name"
                      spellCheck={false}
                      autoComplete="off"
                      disabled={addPending}
                      className="h-10 min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  <div className="mt-3">
                    <span className="text-xs font-medium text-zinc-500">Location</span>
                    <div className="mt-1 flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 px-2.5 py-2 text-xs text-zinc-600">
                        {draftDirectory || 'Choose a folder'}
                      </p>
                      <button
                        type="button"
                        disabled={addPending}
                        onClick={() => void chooseCreateDirectory()}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-default disabled:opacity-40"
                      >
                        Choose
                      </button>
                    </div>
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={addPending}
                      onClick={() => {
                        setEmojiOpen(false);
                        setAddError(null);
                        setAddMode('choose');
                      }}
                      className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 disabled:cursor-default disabled:opacity-40"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={addPending || !draftName.trim() || !draftDirectory}
                      className="cursor-pointer rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40"
                    >
                      {addPending ? 'Creating…' : 'Create'}
                    </button>
                  </div>
                </form>
              )}
            </div>
            {addMode === 'create' && emojiOpen && (
              <AnchoredEmojiPicker
                anchor={emojiAnchorRef.current}
                current={draftEmoji || undefined}
                onClose={() => setEmojiOpen(false)}
                onSelect={(emoji, keepOpen) => {
                  setDraftEmoji(emoji);
                  if (!keepOpen) setEmojiOpen(false);
                }}
                onRemove={
                  draftEmoji
                    ? () => {
                        setDraftEmoji('');
                        setEmojiOpen(false);
                      }
                    : undefined
                }
              />
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

export const FileSidebar: React.FC<FileSidebarProps> = ({
  isSettingsOpen = false,
  onOpenSettings,
  width = 240,
  isResizing = false,
  onResizeStart,
  onResizeReset,
  workspaceName = 'Workspace',
  workspacePath = '',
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
      [DAEDALUS_FOLDER]: false,
      [CHATS_FOLDER]: false,
      [NOTES_FOLDER]: false,
      [REFS_FOLDER]: false,
    }
  );
  const [folderNames, setFolderNames] = useState<Record<string, string>>({
    [DAEDALUS_FOLDER]: DAEDALUS_FOLDER,
    [CHATS_FOLDER]: 'chats',
    [NOTES_FOLDER]: 'notes',
    [REFS_FOLDER]: 'refs',
  });
  const [deletedBuiltInFolders, setDeletedBuiltInFolders] = useState<
    Record<string, boolean>
  >({});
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
  const [dropProjectId, setDropProjectId] = useState<string | null>(null);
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
      if (folderKey.startsWith(`${DAEDALUS_FOLDER}/`)) next[DAEDALUS_FOLDER] = true;
      const parts = folderKey.split('/');
      for (let index = 1; index < parts.length; index += 1) {
        next[parts.slice(0, index).join('/')] = true;
      }
      return next;
    });
  };

  const filtered = files.filter(
    (f) => !isDraftFileId(f.id) && f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const projectList = userProjects(files);
  const projectFolders = new Set(projectList.map((project) => project.folder));
  const folderChats = filtered.filter((file) => isSidebarChat(file));
  const folderNotes = filtered.filter(
    (file) => file.type === 'note' && (file.folder === NOTES_FOLDER || file.folder === '')
  );
  const matchesQuery = (file: WorkspaceFile) =>
    file.name.toLowerCase().includes(searchQuery.toLowerCase());
  const chatFiles = files
    .filter((file) => isSidebarChat(file, projectFolders) && matchesQuery(file))
    .filter((file) => matchesProjectFilter(file, activeProject, files))
    .sort(compareChatsNewestFirst);
  const noteFiles = files
    .filter((file) => isSidebarNote(file, projectFolders))
    .filter((file) => matchesProjectFilter(file, activeProject, files));
  const daedalusFiles = filtered.filter(
    (f) => f.folder === DAEDALUS_FOLDER && f.type !== 'folder' && f.type !== 'file'
  );
  const refFiles = filtered.filter(
    (f) => f.folder === REFS_FOLDER && f.type !== 'folder'
  );

  const projectPathOf = (file: WorkspaceFile) =>
    file.folder ? `${file.folder}/${file.name}` : file.name;

  const reservedRoot = new Set([DAEDALUS_FOLDER, NOTES_FOLDER, CHATS_FOLDER, REFS_FOLDER]);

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
        className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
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

  const query = searchQuery.trim().toLowerCase();
  const visibleProjects = projectList.filter((project) => {
    if (!query) return true;
    if (project.name.toLowerCase().includes(query)) return true;
    return files.some(
      (file) =>
        containingProject(file, projectFolders) === project.folder &&
        file.name !== PROJECT_MARKER &&
        !file.name.startsWith('.') &&
        file.name.toLowerCase().includes(query)
    );
  });

  const projectNameMatches = (folder: string) =>
    projectList.some(
      (project) => project.folder === folder && project.name.toLowerCase().includes(query)
    );

  const owningProject = (parent: string) => {
    let match: string | null = null;
    for (const folder of projectFolders) {
      if (parent !== folder && !parent.startsWith(`${folder}/`)) continue;
      if (!match || folder.length > match.length) match = folder;
    }
    return match;
  };

  const descendantNameMatches = (prefix: string) =>
    files.some((child) => {
      if (!child.name || child.name === PROJECT_MARKER || child.name.startsWith('.')) return false;
      if (child.folder !== prefix && !child.folder.startsWith(`${prefix}/`)) return false;
      return child.name.toLowerCase().includes(query);
    });

  const itemsInProjectFolder = (parent: string, parentNameMatches = false) => {
    const projectFolder = owningProject(parent);
    return files
      .filter((file) => {
        if (file.folder !== parent) return false;
        if (!file.name || file.name === PROJECT_MARKER || file.name.startsWith('.')) return false;
        if (!query || parentNameMatches || (projectFolder && projectNameMatches(projectFolder))) {
          return true;
        }
        if (file.name.toLowerCase().includes(query)) return true;
        if (file.type !== 'folder') return false;
        return descendantNameMatches(projectPathOf(file));
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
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

  const bindFolderDrop = (destFolder: string, highlightId: string) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!Array.from(event.dataTransfer.types).includes(CHAT_DROP_MIME)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
      setDropProjectId((current) => (current === highlightId ? current : highlightId));
    },
    onDragLeave: (event: React.DragEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && event.currentTarget.contains(next)) return;
      setDropProjectId((current) => (current === highlightId ? null : current));
    },
    onDrop: (event: React.DragEvent) => {
      if (!Array.from(event.dataTransfer.types).includes(CHAT_DROP_MIME)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropProjectId(null);
      const raw =
        event.dataTransfer.getData(CHAT_DROP_MIME) || event.dataTransfer.getData('text/plain');
      const payload = parseChatDropPayload(raw);
      if (!payload) return;
      const dropped = files.find((file) => file.id === payload.id);
      if (!dropped || !canTagToProject(dropped) || dropped.folder === destFolder) return;
      tagFile(payload.id, destFolder);
    },
  });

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
    const isMenuOpen = openMenuId === entry.id;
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
          {...(isFolder || renameKey === `entry:${entry.id}`
            ? {}
            : itemDragProps({
                id: entry.id,
                kind: dragKindForFile(entry),
                name: dragNameForFile(entry),
                icon: entry.icon || undefined,
              }))}
          onClick={() => {
            if (renameKey === `entry:${entry.id}`) return;
            if (isFolder) toggleFolder(pathKey);
            else onOpenFile(entry.id);
          }}
          className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition ${
            isFolder ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
          } ${draggingItemId === entry.id ? 'opacity-40' : ''} ${
            isMenuOpen
              ? 'bg-zinc-200/80 text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isFolder ? (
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
                {isPdfFile(entry) ? (
                  <PdfFileIcon className="w-3 h-3 text-rose-600 shrink-0" />
                ) : (
                  <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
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
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenuId(isMenuOpen ? null : entry.id);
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
              className="absolute right-1 top-7 w-44 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px]"
            >
              {onRenameFile && (
                <button
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={() => beginRename(`entry:${entry.id}`, entry.name)}
                  className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                >
                  <Pencil className="w-3 h-3 text-zinc-400" />
                  <span>Rename</span>
                </button>
              )}
              {renderFavoriteMenuItem(entry, () => setOpenMenuId(null))}
              <ProjectTagActions
                file={entry}
                projects={projectList}
                projectFolders={projectFolders}
                allFiles={files}
                onTag={tagFile}
              />
              {onCopyNotePath && (
                <button
                  type="button"
                  onClick={() => {
                    onCopyNotePath(projectPathOf(entry));
                    setOpenMenuId(null);
                  }}
                  className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                >
                  <Link2 className="w-3 h-3 text-zinc-400" />
                  <span>Copy path</span>
                </button>
              )}
              {onDeleteFile && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFile(entry.id);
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

        {isFolder && isExpanded && (
          <div className="mt-0.5 space-y-0.5 pl-2 ml-3 border-l border-zinc-200/80">
            {children.length > 0 ? (
              children.map((child) => renderProjectEntry(child))
            ) : (
              <div className="py-0.5 text-[10px] text-zinc-400 italic">Empty folder</div>
            )}
          </div>
        )}
      </div>
    );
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
    title: 'Drag into a note or chat',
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
        {renameKey === `fs:${file.id}` ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="w-3 shrink-0" />
            {fileGlyph(file)}
            {renderInlineRename(`fs:${file.id}`, file.name, 'Rename file', (value) => {
              const ext =
                file.extension ||
                (file.type === 'chat'
                  ? '.json'
                  : file.type === 'env'
                    ? '.env'
                    : file.type === 'workspace'
                      ? '.json'
                      : '.md');
              const trimmed = value.trim();
              if (!trimmed) return;
              const next = trimmed.endsWith(ext) ? trimmed : `${trimmed}${ext}`;
              if (next !== file.name) onRenameFile?.(file.id, next);
            })}
          </div>
        ) : (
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
          {fileGlyph(file)}
          <span className="truncate">{file.name}</span>
        </button>
        )}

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
            className="absolute right-1 top-7 w-44 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 z-30 text-[11px] font-normal"
          >
            {onRenameFile && (
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={() => beginRename(`fs:${file.id}`, file.name)}
                className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
              >
                <Pencil className="w-3 h-3 text-zinc-400" />
                <span>Rename</span>
              </button>
            )}
            <ProjectTagActions
              file={file}
              projects={projectList}
              projectFolders={projectFolders}
              allFiles={files}
              onTag={tagFile}
            />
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
      <MessageSquare className="w-3 h-3 text-indigo-600 shrink-0" />
    ) : file.icon ? (
      <span className="shrink-0 w-4 text-center text-[15px] leading-none">{file.icon}</span>
    ) : (
      <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
    );
    // Same width as the note/file chevron so chat icons line up. Not interactive.
    const indentChevron = isChat ? (
      <ChevronRight className="w-3 h-3 shrink-0 invisible" aria-hidden />
    ) : null;

    return (
      <div
        key={file.id}
        data-chat-row={file.id}
        data-chat-drag-row
        className={`group relative flex items-center justify-between h-7 pl-2 pr-1 rounded-md text-[13px] transition ${
          draggingItemId === file.id ? 'opacity-40' : ''
        } ${
          isActive || isMenuOpen
            ? 'bg-zinc-200/80 text-zinc-900 font-medium'
            : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
        }`}
      >
        {renaming ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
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
            {...itemDragProps({
              id: file.id,
              kind: isChat ? 'chat' : 'note',
              name: label,
              icon: file.icon || undefined,
            })}
            onClick={() => onOpenFile(file.id)}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing"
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
          </button>
        )}

        <button
          type="button"
          data-row-menu
          onClick={(e) => {
            e.stopPropagation();
            if (isMenuOpen) {
              closeRowMenu();
              return;
            }
            setMenuAnchor(e.currentTarget);
            setOpenMenuId(menuId);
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
      </div>
    );
  };

  const favoriteGlyph = (file: WorkspaceFile) => {
    if (file.type === 'chat') {
      return <MessageSquare className="w-3 h-3 text-indigo-600 shrink-0" />;
    }
    if (file.type === 'folder') {
      return <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />;
    }
    if (file.icon) {
      return (
        <span className="shrink-0 w-4 text-center text-[15px] leading-none">{file.icon}</span>
      );
    }
    if (file.type !== 'note' && isPdfFile(file)) {
      return <PdfFileIcon className="w-3 h-3 text-rose-600 shrink-0" />;
    }
    return (
      <FileText
        className={`${file.type === 'note' ? 'w-3.5 h-3.5' : 'w-3 h-3'} text-zinc-400 shrink-0`}
      />
    );
  };

  const renderFavoriteRow = (file: WorkspaceFile) => {
    const menuId = `module:${file.id}`;
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === menuId;
    const isFolder = file.type === 'folder';
    const label = favoriteLabel(file);
    const taggedName = favoriteProjectName(file);
    const drag = isFolder
      ? {}
      : itemDragProps({
          id: file.id,
          kind: dragKindForFile(file),
          name: label,
          icon: file.icon || undefined,
        });

    return (
      <div
        key={file.id}
        data-favorite-row={file.id}
        data-chat-drag-row={isFolder ? undefined : ''}
        className={`group relative flex items-center justify-between h-7 pl-2 pr-1 rounded-md text-[13px] transition ${
          draggingItemId === file.id ? 'opacity-40' : ''
        } ${
          isActive || isMenuOpen
            ? 'bg-zinc-200/80 text-zinc-900 font-medium'
            : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
        }`}
      >
        <button
          type="button"
          {...drag}
          onClick={() => {
            if (isFolder) {
              const rel = projectPathOf(file);
              expandModule('files');
              ensureFolderExpanded(rel);
              window.setTimeout(() => {
                document
                  .querySelector(`[data-folder-path="${CSS.escape(rel)}"]`)
                  ?.scrollIntoView({ block: 'nearest' });
              }, 50);
              return;
            }
            onOpenFile(file.id);
          }}
          className={`flex items-center gap-1.5 min-w-0 flex-1 text-left ${
            isFolder ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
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
        <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />
        <button
          type="button"
          data-row-menu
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
          className={`w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
            isMenuOpen
              ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
              : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <MoreVertical className="w-3 h-3" />
        </button>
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
          onClick={() => {
            if (renameKey === `builtin:${folderKey}`) return;
            toggleFolder(folderKey);
          }}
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
            {renderInlineRename(
              `builtin:${folderKey}`,
              displayName,
              'Rename folder',
              (value) => {
                const next = value.trim();
                if (!next) return;
                setFolderNames((prev) => ({ ...prev, [folderKey]: next }));
              }
            )}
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
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={() => beginRename(`builtin:${folderKey}`, displayName)}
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

  const renderTaggedRow = (file: WorkspaceFile) => {
    const menuId = `item:${file.id}`;
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === menuId;
    const isChat = file.type === 'chat';
    const isNote = file.type === 'note';
    const label = isChat
      ? sidebarChatLabel(file)
      : isNote
        ? noteDisplayTitle(file)
        : file.name;
    const renaming = renameKey === menuId;
    const glyph = isChat ? (
      <MessageSquare className="w-3 h-3 text-indigo-600 shrink-0" />
    ) : (
      fileGlyph(file)
    );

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
        {renaming ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {glyph}
            {renderInlineRename(
              menuId,
              label,
              isChat ? 'Rename chat' : isNote ? 'Rename note' : 'Rename file',
              (value) => {
                if (isChat || isNote) {
                  const next = moduleFileName(value, isChat ? '.json' : '.md');
                  if (next && next !== file.name) onRenameFile?.(file.id, next);
                  return;
                }
                const next = value.replace(/[\\/]/g, '').trim();
                if (next && next !== file.name) onRenameFile?.(file.id, next);
              }
            )}
          </div>
        ) : (
          <button
            {...itemDragProps({
              id: file.id,
              kind: dragKindForFile(file),
              name: isChat || isNote ? label : file.name,
              icon: file.icon || undefined,
            })}
            onClick={() => onOpenFile(file.id)}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing"
          >
            {glyph}
            <span className="truncate">{label}</span>
          </button>
        )}
        <button
          type="button"
          data-row-menu
          onClick={(event) => {
            event.stopPropagation();
            if (isMenuOpen) {
              closeRowMenu();
              return;
            }
            setMenuAnchor(event.currentTarget);
            setOpenMenuId(menuId);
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
      </div>
    );
  };

  const renderProjectContents = (items: WorkspaceFile[]) =>
    items.map((file) =>
      file.type === 'folder' ? renderProjectFolder(file) : renderTaggedRow(file)
    );

  const renderProjectFolder = (folder: WorkspaceFile): React.ReactNode => {
    const pathKey = projectPathOf(folder);
    const menuId = `pfolder:${folder.id}`;
    const addMenuId = `add:${folder.id}`;
    const rowActive = openMenuId === menuId || openMenuId === addMenuId;
    const renaming = renameKey === menuId;
    const nameHit = Boolean(query) && folder.name.toLowerCase().includes(query);
    const isExpanded =
      Boolean(expandedFolders[pathKey]) ||
      nameHit ||
      (Boolean(query) && descendantNameMatches(pathKey));
    const children = itemsInProjectFolder(pathKey, nameHit);
    const isDropTarget = dropProjectId === folder.id;

    return (
      <div key={folder.id}>
        <div
          onClick={() => {
            if (renaming) return;
            toggleFolder(pathKey);
          }}
          {...bindFolderDrop(pathKey, folder.id)}
          className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition cursor-pointer ${
            isDropTarget
              ? 'bg-indigo-50 text-zinc-900 ring-1 ring-indigo-300'
              : rowActive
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
            {renderInlineRename(menuId, folder.name, 'Rename folder', (value) => {
              const next = value.replace(/[\\/]/g, '').trim();
              if (next && next !== folder.name) onRenameFile?.(folder.id, next);
            })}
          </div>
          <button
            type="button"
            data-row-menu
            aria-label="New folder or file"
            title="New folder or file"
            onClick={(event) => openRowMenu(event, addMenuId)}
            className={rowIconButtonClass(openMenuId === addMenuId)}
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-row-menu
            aria-label="More actions"
            title="More actions"
            onClick={(event) => openRowMenu(event, menuId)}
            className={rowIconButtonClass(openMenuId === menuId)}
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
        {isExpanded && (
          <div className="mt-0.5 space-y-0.5 pl-2 ml-3 border-l border-zinc-200/80">
            {children.length > 0 ? (
              renderProjectContents(children)
            ) : (
              <div className="py-0.5 text-[10px] text-zinc-400 italic">Empty folder</div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderUserProject = (project: UserProject) => {
    const menuId = `project:${project.id}`;
    const addMenuId = `add:${project.id}`;
    const rowActive = openMenuId === menuId || openMenuId === addMenuId;
    const renaming = renameKey === menuId;
    const isExpanded = Boolean(expandedFolders[project.folder]) || Boolean(query);
    const children = itemsInProjectFolder(project.folder);
    const isDropTarget = dropProjectId === project.id;

    return (
      <div key={project.id}>
        <div
          onClick={() => {
            if (renaming) return;
            toggleFolder(project.folder);
          }}
          {...bindFolderDrop(project.folder, project.id)}
          className={`group relative flex items-center justify-between h-7 px-2 rounded-md text-[13px] transition cursor-pointer ${
            isDropTarget
              ? 'bg-indigo-50 text-zinc-900 ring-1 ring-indigo-300'
              : rowActive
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
            {renderInlineRename(menuId, project.name, 'Rename project', (value) => {
              const next = value.replace(/[\\/]/g, '').trim();
              if (next && next !== project.name) onRenameFile?.(project.id, next);
            })}
          </div>
          <button
            type="button"
            data-row-menu
            aria-label="New folder or file"
            title="New folder or file"
            onClick={(event) => openRowMenu(event, addMenuId)}
            className={rowIconButtonClass(openMenuId === addMenuId)}
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-row-menu
            aria-label="More actions"
            title="More actions"
            onClick={(event) => openRowMenu(event, menuId)}
            className={rowIconButtonClass(openMenuId === menuId)}
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
        {isExpanded && (
          <div className="mt-0.5 space-y-0.5 pl-2 ml-3 border-l border-zinc-200/80">
            {children.length > 0 ? (
              renderProjectContents(children)
            ) : (
              <div className="py-0.5 text-[10px] text-zinc-400 italic">Nothing in this project</div>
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
            setDragOver(null);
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
      </div>
    );
  };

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
      style={{ width }}
      className="relative z-20 shrink-0 border-r border-zinc-200/80 bg-zinc-100/70 flex flex-col h-full select-none"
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
        className="flex-1 min-h-0 overflow-y-auto px-1.5 pt-1.5 pb-1 space-y-1"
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
                      No files found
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
                      projectFolders={projectFolders}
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
            >
              <PanelRight className="w-3 h-3 text-zinc-400" />
              <span>Open in new split pane</span>
            </button>
          )}
          <ProjectTagActions
            file={moduleMenuFile}
            projects={projectList}
            projectFolders={projectFolders}
            allFiles={files}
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
            className="w-48 rounded-lg bg-white border border-zinc-200 shadow-lg p-1 text-[11px] font-sans normal-case tracking-normal font-normal"
          >
            <button
              type="button"
              onClick={() => handleAddPlainFile()}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
            >
              <FilePlus className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>New file</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddFolder()}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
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
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium text-left cursor-pointer"
            >
              <FolderPlus className="w-3 h-3 text-indigo-600 shrink-0" />
              <span>Add folder</span>
            </button>
          </div>,
          document.body
        )}

      {/* Bottom Footer: Workspace Switcher (left) + Settings (right) */}
      <div className="shrink-0 border-t border-zinc-200/80 px-2 py-1.5 flex items-center justify-between gap-1.5">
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
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-800"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings || onOpenApiKeyModal}
            title="Settings (⌘,)"
            className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition ${
              isSettingsOpen
                ? 'bg-zinc-200/90 font-medium text-zinc-900 shadow-2xs'
                : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800'
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </aside>
  );
};
