import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, MoreVertical, Plus, Star } from 'lucide-react';
import {
  CHAT_DROP_MIME,
  serializeChatDrop,
  WorkspaceFile,
  type ChatAttachmentKind,
} from '@shared/types';
import {
  buildNoteForest,
  companionDirRel,
  noteDisplayTitle,
  noteRelPath,
  type NoteForestSort,
  type NoteTreeNode,
} from '@shared/notePages';
import {
  EMPTY_ROW_CLASS,
  ROOT_DROP_RING_CLASS,
  ViewAllRow,
  VIEW_ALL_EMPTY_CLASS,
  rowContextMenu,
  rowIconButtonClass,
} from './sidebar/sidebarActions';

const NOTE_DRAG_MIME = 'application/x-polymatica-note-tree';

export function NotesTree({
  notes,
  favorites,
  expandedPaths,
  activeFileId,
  searchQuery,
  onOpenFile,
  onCreateChild,
  onNest,
  onReorder,
  onToggleExpanded,
  itemDragProps,
  renderInlineRename,
  renameKey,
  openMenuId,
  openRowMenu,
  onRename,
  projectLabelFor,
  sort,
  canReorder,
  rootLimit,
  onViewAll,
  viewAll = false,
}: {
  notes: WorkspaceFile[];
  favorites: ReadonlySet<string>;
  expandedPaths: ReadonlySet<string>;
  activeFileId: string;
  searchQuery: string;
  onOpenFile: (id: string) => void;
  onCreateChild: (parentId: string) => void;
  onNest: (childId: string, parentId: string | null) => Promise<void> | void;
  onReorder: (childId: string, order: number) => Promise<void> | void;
  onToggleExpanded: (rel: string) => void;
  itemDragProps: (item: {
    id: string;
    kind: ChatAttachmentKind;
    name: string;
    icon?: string;
  }) => React.HTMLAttributes<HTMLElement>;
  renderInlineRename: (
    key: string,
    initial: string,
    label: string,
    onCommit: (value: string) => void
  ) => React.ReactNode;
  renameKey: string | null;
  openMenuId: string | null;
  openRowMenu: (menuId: string, anchor: HTMLElement) => void;
  onRename?: (id: string, name: string) => void;
  /** Project name shown beside a note title. Empty when All is not selected. */
  projectLabelFor?: (file: WorkspaceFile) => string | undefined;
  /** Sibling order for every level of the tree. */
  sort: NoteForestSort;
  /** True when the Notes module is in Manual sort. */
  canReorder: boolean;
  /** Top-level notes to show. Children of a shown note do not count. */
  rootLimit?: number;
  /** Present when the module has more top-level notes than the limit. */
  onViewAll?: () => void;
  /** Roomier rows for the full-list canvas tab. */
  viewAll?: boolean;
}) {
  const forest = useMemo(() => buildNoteForest(notes, sort), [notes, sort]);
  const rootIds = useMemo(() => new Set(forest.map((node) => node.file.id)), [forest]);
  const [treeDraggingId, setTreeDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<
    | { kind: 'nest'; parentId: string }
    | { kind: 'reorder'; targetId: string; edge: 'before' | 'after' }
    | { kind: 'root' }
    | null
  >(null);
  const draggingRef = useRef<string | null>(null);
  const suppressOpenRef = useRef(false);
  const lastOpenRef = useRef<{ id: string; at: number } | null>(null);

  const openRow = (id: string) => {
    if (suppressOpenRef.current) return;
    const now = Date.now();
    const last = lastOpenRef.current;
    if (last && last.id === id && now - last.at < 400) return;
    lastOpenRef.current = { id, at: now };
    onOpenFile(id);
  };

  const filterForest = (nodes: NoteTreeNode[]): NoteTreeNode[] => {
    if (!searchQuery) return nodes;
    const q = searchQuery.toLowerCase();
    const walk = (node: NoteTreeNode): NoteTreeNode | null => {
      const name = noteDisplayTitle(node.file).toLowerCase();
      const kids = node.children.map(walk).filter((n): n is NoteTreeNode => n !== null);
      if (name.includes(q) || kids.length > 0) return { ...node, children: kids };
      return null;
    };
    return nodes.map(walk).filter((n): n is NoteTreeNode => n !== null);
  };

  const visibleForest = filterForest(forest);
  const limit = rootLimit ?? Number.POSITIVE_INFINITY;
  const shownForest = visibleForest.slice(0, limit);
  const hasMore = visibleForest.length > shownForest.length;

  const projectTag = (file: WorkspaceFile) => {
    const name = projectLabelFor?.(file);
    if (!name) return null;
    return (
      <span
        className="shrink-0 max-w-[72px] truncate text-[10px] font-normal text-zinc-400"
        title={name}
      >
        {name}
      </span>
    );
  };

  const rowGap = viewAll ? 'gap-2' : 'gap-1.5';
  const chevronSize = viewAll ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const glyphSize = viewAll ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const emojiSize = viewAll ? 'w-5 text-[17px]' : 'w-4 text-[15px]';

  const beginTreeDrag = (
    event: React.DragEvent,
    item: { id: string; name: string; icon?: string }
  ) => {
    event.stopPropagation();
    // copyMove lets the tree nest the note and the chat attach it.
    const payload = serializeChatDrop({ ...item, kind: 'note' });
    event.dataTransfer.effectAllowed = 'copyMove';
    event.dataTransfer.setData(NOTE_DRAG_MIME, item.id);
    event.dataTransfer.setData(CHAT_DROP_MIME, payload);
    event.dataTransfer.setData('text/plain', item.id);
    const row = event.currentTarget.closest('[data-note-tree-row]') ?? event.currentTarget;
    event.dataTransfer.setDragImage(row, 12, 14);
    draggingRef.current = item.id;
    suppressOpenRef.current = true;
    setTreeDraggingId(item.id);
  };

  const onTreeDragEnd = () => {
    draggingRef.current = null;
    setTreeDraggingId(null);
    setDropTarget(null);
    window.setTimeout(() => {
      suppressOpenRef.current = false;
    }, 50);
  };

  const resolveDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    if (!dropTarget) return;
    const childId =
      event.dataTransfer.getData(NOTE_DRAG_MIME) ||
      event.dataTransfer.getData('text/plain') ||
      draggingRef.current;
    if (!childId) {
      onTreeDragEnd();
      return;
    }
    if (dropTarget.kind === 'nest') {
      if (childId !== dropTarget.parentId) await onNest(childId, dropTarget.parentId);
    } else if (dropTarget.kind === 'reorder') {
      const targetFile = notes.find((f) => f.id === dropTarget.targetId);
      const base = targetFile?.order ?? 0;
      await onReorder(
        childId,
        dropTarget.edge === 'before' ? base - 1 : base + 1
      );
    } else if (!rootIds.has(childId)) {
      await onNest(childId, null);
    }
    onTreeDragEnd();
  };

  const draggingIsSubpage = treeDraggingId !== null && !rootIds.has(treeDraggingId);
  const rootDropActive = dropTarget?.kind === 'root';

  const isInsideNoteRow = (event: React.DragEvent) =>
    event.target instanceof Element && Boolean(event.target.closest('[data-note-tree-row]'));

  // The Notes module body outside a row is the root drop zone. Dropping a subpage
  // there moves it to the top level, leaving a row drop to nest or reorder.
  const rootDropProps = {
    onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
      if (!draggingIsSubpage || isInsideNoteRow(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
      setDropTarget({ kind: 'root' });
    },
    onDragLeave: (event: React.DragEvent<HTMLDivElement>) => {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
        setDropTarget((current) => (current?.kind === 'root' ? null : current));
      }
    },
    onDrop: (event: React.DragEvent<HTMLDivElement>) => {
      if (isInsideNoteRow(event)) return;
      void resolveDrop(event);
    },
  };

  const renderRow = (node: NoteTreeNode) => {
    const file = node.file;
    const rel = noteRelPath(file);
    const menuId = `module:${file.id}`;
    const isActive = file.id === activeFileId;
    const isMenuOpen = openMenuId === menuId;
    const label = noteDisplayTitle(file);
    const hasKids = node.children.length > 0;
    const expanded =
      expandedPaths.has(rel) || expandedPaths.has(companionDirRel(rel)) || Boolean(searchQuery);
    const renaming = renameKey === menuId;
    const isFavorite = favorites.has(rel);

    const glyph = file.icon ? (
      <span className={`shrink-0 text-center leading-none ${emojiSize}`}>{file.icon}</span>
    ) : (
      <FileText className={`${glyphSize} text-zinc-400 shrink-0`} />
    );

    return (
      <div key={file.id} className="relative">
        {dropTarget?.kind === 'reorder' &&
          dropTarget.targetId === file.id &&
          dropTarget.edge === 'before' && (
            <div className="absolute left-2 right-2 top-0 h-0.5 rounded-full bg-zinc-400 z-20" />
          )}
        <div
          data-note-tree-row={file.id}
          style={{ paddingLeft: `${(viewAll ? 12 : 8) + node.depth * (viewAll ? 16 : 14)}px` }}
          className={`group relative flex items-center justify-between transition cursor-pointer ${
            viewAll ? 'h-10 pr-2 text-sm' : 'h-7 pr-1 rounded-md text-[13px]'
          } ${
            treeDraggingId === file.id ? 'opacity-40' : ''
          } ${
            isActive || isMenuOpen
              ? 'bg-white/75 text-zinc-900 font-medium'
              : 'text-zinc-600 hover:bg-white/55 hover:text-zinc-900'
          }`}
          onDragOver={(event) => {
            const from = draggingRef.current;
            if (!from && !event.dataTransfer.types.includes(NOTE_DRAG_MIME)) return;
            if (event.dataTransfer.types.includes(CHAT_DROP_MIME) && !event.dataTransfer.types.includes(NOTE_DRAG_MIME)) {
              return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            const rect = event.currentTarget.getBoundingClientRect();
            const edge = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
            if (canReorder && event.altKey) {
              setDropTarget({ kind: 'reorder', targetId: file.id, edge });
            } else {
              setDropTarget({ kind: 'nest', parentId: file.id });
            }
          }}
          onDragLeave={() => setDropTarget(null)}
          onDrop={(event) => {
            void resolveDrop(event);
          }}
          onClick={(event) => {
            if (renaming) return;
            const target = event.target as HTMLElement;
            if (target.closest('[data-note-ignore-open]')) return;
            openRow(file.id);
          }}
          onPointerUp={(event) => {
            if (renaming || event.button !== 0) return;
            const target = event.target as HTMLElement;
            if (target.closest('[data-note-ignore-open]')) return;
            openRow(file.id);
          }}
          onContextMenu={(event) =>
            rowContextMenu(event, (anchor) => openRowMenu(menuId, anchor))
          }
        >
          <div className="flex items-center min-w-0 flex-1 gap-0.5">
            {hasKids ? (
              <button
                type="button"
                data-note-ignore-open
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpanded(rel);
                }}
                className="w-4 h-4 shrink-0 flex items-center justify-center text-zinc-400 hover:text-zinc-700 cursor-pointer"
                aria-label={expanded ? 'Collapse' : 'Expand'}
              >
                {expanded ? <ChevronDown className={`${chevronSize}`} /> : <ChevronRight className={`${chevronSize}`} />}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            {renaming ? (
              <div className={`flex items-center min-w-0 flex-1 ${rowGap}`}>
                {glyph}
                {renderInlineRename(menuId, label, 'Rename note', (value) => onRename?.(file.id, value))}
              </div>
            ) : (
              <button
                {...itemDragProps({
                  id: file.id,
                  kind: 'note',
                  name: label,
                  icon: file.icon || undefined,
                })}
                draggable
                onDragStart={(event) =>
                  beginTreeDrag(event, {
                    id: file.id,
                    name: label,
                    icon: file.icon || undefined,
                  })
                }
                onDragEnd={onTreeDragEnd}
                onClick={(event) => {
                  event.stopPropagation();
                  openRow(file.id);
                }}
                className={`flex items-center min-w-0 flex-1 text-left cursor-pointer active:cursor-grabbing ${rowGap}`}
              >
                {glyph}
                <span className="truncate">{label}</span>
                {projectTag(file)}
                {isFavorite && <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />}
              </button>
            )}
            <button
              type="button"
              data-note-ignore-open
              title="New subpage"
              onClick={(e) => {
                e.stopPropagation();
                onCreateChild(file.id);
              }}
              className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-zinc-500 hover:bg-white/70 cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <button
            type="button"
            data-row-menu
            data-row-actions
            data-note-ignore-open
            onClick={(e) => {
              e.stopPropagation();
              openRowMenu(menuId, e.currentTarget);
            }}
            className={rowIconButtonClass(isMenuOpen)}
            title="More actions"
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
        {dropTarget?.kind === 'reorder' &&
          dropTarget.targetId === file.id &&
          dropTarget.edge === 'after' && (
            <div className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-zinc-400 z-20" />
          )}
        {hasKids && expanded && (
          <div className="space-y-px">{node.children.map((child) => renderRow(child))}</div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`relative ${rootDropActive ? ROOT_DROP_RING_CLASS : ''}`}
      {...rootDropProps}
    >
      {visibleForest.length > 0 ? (
        viewAll ? (
          <>
            {shownForest.map((node) => renderRow(node))}
          </>
        ) : (
          <div className="space-y-px">
            {shownForest.map((node) => renderRow(node))}
            {hasMore && onViewAll && <ViewAllRow onClick={onViewAll} />}
          </div>
        )
      ) : (
        <div className={viewAll ? VIEW_ALL_EMPTY_CLASS : EMPTY_ROW_CLASS}>No notes found</div>
      )}
      {draggingIsSubpage && <div data-note-root-drop className="h-8" aria-hidden />}
    </div>
  );
}