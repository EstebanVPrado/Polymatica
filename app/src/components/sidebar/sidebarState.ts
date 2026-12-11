import { useRef, useState, type FC } from 'react';
import { FileText, Folder, MessageSquare, Star } from 'lucide-react';
import { noteDisplayTitle } from '@shared/notePages';
import {
  normalizeSidebarConfig,
  sidebarChatLabel,
  type ChatAttachmentKind,
  type SidebarModuleId,
  type SidebarModuleSort,
  type WorkspaceFile,
} from '@shared/types';
import { isPdfName } from '../PdfPageIcon';

export type SidebarModule = SidebarModuleId;

/** Drag payload for moving a Files row into a folder. The value is the item id. */
export const LIBRARY_MOVE_MIME = 'application/x-polymatica-library-move';

export const MODULE_META: Record<
  SidebarModule,
  {
    label: string;
    icon: FC<{ className?: string }>;
    /** One-line summary shown on the full-list canvas tab. */
    description: string;
    /** Section heading on the full-list canvas tab. */
    allLabel: string;
  }
> = {
  favorites: {
    label: 'Favorites',
    icon: Star,
    description: 'Every note, chat, and file you have starred.',
    allLabel: 'All favorites',
  },
  files: {
    label: 'Files',
    icon: Folder,
    description: 'Every file and folder in your workspace.',
    allLabel: 'All files and folders',
  },
  notes: {
    label: 'Notes',
    icon: FileText,
    description: 'Every note and subpage in your workspace.',
    allLabel: 'All notes',
  },
  chat: {
    label: 'Chat',
    icon: MessageSquare,
    description: 'Every conversation you have started.',
    allLabel: 'All chats',
  },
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

export function useRecordState<T>(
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

export function dragKindForFile(file: WorkspaceFile): ChatAttachmentKind {
  if (file.type === 'note') return 'note';
  if (file.type === 'chat') return 'chat';
  return 'file';
}

export function isPdfFile(file: { name: string; extension?: string }): boolean {
  return isPdfName(file.name, file.extension);
}

export function dragNameForFile(file: WorkspaceFile): string {
  if (file.type === 'note') return noteDisplayTitle(file);
  if (file.type === 'chat') return sidebarChatLabel(file);
  return file.name;
}

/** Notes and chats are renamed without their extension in the field. */
export function moduleFileName(raw: string, ext: '.md' | '.json'): string | null {
  const stripped = raw.replace(/[\\/]/g, '').replace(/\.(md|json)$/i, '').trim();
  if (!stripped || stripped === '.' || stripped === '..') return null;
  return `${stripped}${ext}`;
}

export type ModuleDropEdge = 'before' | 'after';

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
export function reorderVisibleModules(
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
export function dropEdgeForPointer(clientY: number, rect: DOMRect): ModuleDropEdge {
  return clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
}

export function manualRank(paths: readonly string[] | undefined): Map<string, number> {
  return new Map((paths ?? []).map((path, index) => [path, index]));
}

export function compareSidebarLastEdited(
  a: WorkspaceFile,
  b: WorkspaceFile,
  label: (file: WorkspaceFile) => string
): number {
  const delta = (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
  if (delta !== 0) return delta;
  return label(a).toLowerCase().localeCompare(label(b).toLowerCase());
}

/** Sort a module at one level; manual ranks win, then last-edited breaks the rest. */
export function compareSidebarItems(
  a: WorkspaceFile,
  b: WorkspaceFile,
  sort: SidebarModuleSort,
  rank: ReadonlyMap<string, number>,
  pathOf: (file: WorkspaceFile) => string,
  label: (file: WorkspaceFile) => string
): number {
  if (sort === 'lastEdited' || rank.size === 0) {
    return compareSidebarLastEdited(a, b, label);
  }
  const aRank = rank.get(pathOf(a));
  const bRank = rank.get(pathOf(b));
  if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
  if (aRank !== undefined) return -1;
  if (bRank !== undefined) return 1;
  return compareSidebarLastEdited(a, b, label);
}

/** Move `from` before or after `target` in a list of paths. */
export function movePath(
  paths: readonly string[],
  from: string,
  target: string,
  edge: ModuleDropEdge
): string[] {
  if (from === target) return [...paths];
  const next = paths.filter((path) => path !== from);
  const targetIndex = next.indexOf(target);
  if (targetIndex < 0) return [...paths];
  next.splice(targetIndex + (edge === 'after' ? 1 : 0), 0, from);
  return next;
}
