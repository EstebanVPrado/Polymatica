import { useState, type MouseEvent, type ReactNode } from 'react';
import {
  Check,
  ChevronRight,
  FilePlus,
  Folder,
  FolderInput,
  FolderMinus,
  FolderPlus,
  MessageSquare,
  Pencil,
  SquarePen,
} from 'lucide-react';
import {
  canTagToProject,
  containingProject,
  defaultFolderFor,
  type AccountWorkspace,
  type ProjectSummary,
  type UserProject,
  type WorkspaceFile,
} from '@shared/types';
import { MENU_ITEM_CLASS } from '../solidChrome';

/** Sidebar empty copy: module empties, empty folders, and "No projects yet". */
export const EMPTY_ROW_CLASS = 'px-2.5 py-2 text-[11px] text-zinc-400 italic';

/** Roomier empty copy inside the full-list canvas card. */
export const VIEW_ALL_EMPTY_CLASS = 'px-3 py-4 text-sm italic text-zinc-400';

/** Blue inset ring shown on a module body that accepts a move to its root. */
export const ROOT_DROP_RING_CLASS =
  'rounded-md bg-white/30 ring-1 ring-inset ring-indigo-300/80';

/** Quiet action in a full-list section header, mirroring the project home. */
export function GhostActionButton({
  children,
  onClick,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-white/60 hover:text-zinc-900"
    >
      {icon}
      {children}
    </button>
  );
}

/** The row under a truncated side bar module that opens its full-list tab. */
export function ViewAllRow({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      data-view-all-row
      onClick={onClick}
      className="group flex h-7 w-full cursor-pointer items-center gap-1 rounded-md px-2 text-left text-[13px] text-zinc-500 transition hover:bg-white/55 hover:text-zinc-900"
    >
      <span className="flex-1 truncate">View all</span>
      <ChevronRight className="h-3 w-3 shrink-0 text-zinc-400 group-hover:text-zinc-600" />
    </button>
  );
}

/** Rename row. The mouse-down guard keeps the rename field from blurring. */
export function RenameMenuItem({ onRename }: { onRename: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={onRename}
      className={MENU_ITEM_CLASS}
    >
      <Pencil className="w-3 h-3 text-zinc-400" />
      <span>Rename</span>
    </button>
  );
}

export function ProjectTagActions({
  file,
  projects,
  projectFolders,
  onTag,
}: {
  file: WorkspaceFile;
  projects: UserProject[];
  projectFolders: ReadonlySet<string>;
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
        className={MENU_ITEM_CLASS}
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
            <div className={EMPTY_ROW_CLASS}>No projects yet</div>
          )}
          {projects.map((project) => {
            const selected = project.folder === current;
            return (
              <button
                key={project.id}
                type="button"
                disabled={selected}
                onClick={() => onTag(file.id, project.folder)}
                className={`${MENU_ITEM_CLASS} disabled:cursor-default disabled:text-zinc-400 disabled:hover:bg-transparent`}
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
          className={MENU_ITEM_CLASS}
        >
          <FolderMinus className="w-3 h-3 text-zinc-400 shrink-0" />
          <span>Remove from project</span>
        </button>
      )}
    </>
  );
}

/** Right-click opens the row's `…` menu. A rename field keeps the native text menu. */
export function rowContextMenu(
  event: MouseEvent<HTMLElement>,
  open: (anchor: HTMLElement) => void
) {
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, textarea')) return;
  event.preventDefault();
  event.stopPropagation();
  const anchor = event.currentTarget.querySelector<HTMLElement>('[data-row-actions]');
  if (!anchor) return;
  open(anchor);
}

export function rowIconButtonClass(active: boolean): string {
  return `w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${
    active
      ? 'opacity-100 bg-white/85 text-zinc-900'
      : 'opacity-0 group-hover:opacity-100 bg-white/45 hover:bg-white/80 text-zinc-600 hover:text-zinc-900'
  }`;
}

export function nextNewFileName(files: WorkspaceFile[], parent: string): string {
  const used = new Set(files.filter((file) => file.folder === parent).map((file) => file.name));
  let index = 1;
  let name = 'New file.txt';
  while (used.has(name)) {
    index += 1;
    name = `New file ${index}.txt`;
  }
  return name;
}

export function nextNewFolderName(files: WorkspaceFile[], parent: string): string {
  const used = new Set(files.filter((file) => file.folder === parent).map((file) => file.name));
  let index = 1;
  let name = `New Folder ${index}`;
  while (used.has(name)) {
    index += 1;
    name = `New Folder ${index}`;
  }
  return name;
}

export function LibraryAddActions({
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

export function ProjectAddActions({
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

export function projectAsWorkspace(project: ProjectSummary): AccountWorkspace {
  return {
    id: project.id,
    name: project.name,
    emoji: project.emoji,
    initial: project.name.trim().charAt(0).toUpperCase() || 'W',
    guest: project.guest,
  };
}

export function WorkspaceMark({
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
