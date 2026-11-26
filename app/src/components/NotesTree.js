import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, MoreVertical, Plus, Star } from 'lucide-react';
import { CHAT_DROP_MIME, serializeChatDrop, } from '@shared/types';
import { buildNoteForest, companionDirRel, noteRelPath, noteStem, } from '@shared/notePages';
const NOTE_DRAG_MIME = 'application/x-daedalus-note-tree';
export function NotesTree({ notes, projectFolders, favorites, expandedPaths, activeFileId, searchQuery, onOpenFile, onCreateChild, onNest, onReorder, onToggleExpanded, itemDragProps, renderInlineRename, renameKey, openMenuId, openRowMenu, onRename, }) {
    const forest = useMemo(() => buildNoteForest(notes, projectFolders), [notes, projectFolders]);
    const [treeDraggingId, setTreeDraggingId] = useState(null);
    const [dropTarget, setDropTarget] = useState(null);
    const draggingRef = useRef(null);
    const favoriteNotes = useMemo(() => notes
        .filter((file) => favorites.has(noteRelPath(file)))
        .sort((a, b) => noteStem(a.name).localeCompare(noteStem(b.name))), [notes, favorites]);
    const filterForest = (nodes) => {
        if (!searchQuery)
            return nodes;
        const q = searchQuery.toLowerCase();
        const walk = (node) => {
            const name = noteStem(node.file.name).toLowerCase();
            const kids = node.children.map(walk).filter((n) => n !== null);
            if (name.includes(q) || kids.length > 0)
                return { ...node, children: kids };
            return null;
        };
        return nodes.map(walk).filter((n) => n !== null);
    };
    const visibleForest = filterForest(forest);
    const beginTreeDrag = (event, item) => {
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
        setTreeDraggingId(item.id);
    };
    const onTreeDragEnd = () => {
        draggingRef.current = null;
        setTreeDraggingId(null);
        setDropTarget(null);
    };
    const resolveDrop = async (event) => {
        event.preventDefault();
        if (!dropTarget)
            return;
        const childId = event.dataTransfer.getData(NOTE_DRAG_MIME) ||
            event.dataTransfer.getData('text/plain') ||
            draggingRef.current;
        if (!childId) {
            onTreeDragEnd();
            return;
        }
        if (dropTarget.kind === 'nest') {
            if (childId !== dropTarget.parentId)
                await onNest(childId, dropTarget.parentId);
        }
        else {
            const targetFile = notes.find((f) => f.id === dropTarget.targetId);
            const base = targetFile?.order ?? 0;
            await onReorder(childId, dropTarget.edge === 'before' ? base - 1 : base + 1);
        }
        onTreeDragEnd();
    };
    const renderRow = (node) => {
        const file = node.file;
        const rel = noteRelPath(file);
        const menuId = `module:${file.id}`;
        const isActive = file.id === activeFileId;
        const isMenuOpen = openMenuId === menuId;
        const label = noteStem(file.name);
        const hasKids = node.children.length > 0;
        const expanded = expandedPaths.has(rel) || expandedPaths.has(companionDirRel(rel)) || Boolean(searchQuery);
        const renaming = renameKey === menuId;
        const isFavorite = favorites.has(rel);
        const glyph = file.icon ? (_jsx("span", { className: "shrink-0 w-4 text-center text-[15px] leading-none", children: file.icon })) : (_jsx(FileText, { className: "w-3.5 h-3.5 text-zinc-400 shrink-0" }));
        return (_jsxs("div", { className: "relative", children: [dropTarget?.kind === 'reorder' &&
                    dropTarget.targetId === file.id &&
                    dropTarget.edge === 'before' && (_jsx("div", { className: "absolute left-2 right-2 top-0 h-0.5 rounded-full bg-indigo-400 z-20" })), _jsxs("div", { "data-note-tree-row": file.id, style: { paddingLeft: `${8 + node.depth * 14}px` }, className: `group relative flex items-center justify-between h-7 pr-1 rounded-md text-[13px] transition ${treeDraggingId === file.id ? 'opacity-40' : ''} ${isActive || isMenuOpen
                        ? 'bg-zinc-200/80 text-zinc-900 font-medium'
                        : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'}`, onDragOver: (event) => {
                        const from = draggingRef.current;
                        if (!from && !event.dataTransfer.types.includes(NOTE_DRAG_MIME))
                            return;
                        if (event.dataTransfer.types.includes(CHAT_DROP_MIME) && !event.dataTransfer.types.includes(NOTE_DRAG_MIME)) {
                            return;
                        }
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        const rect = event.currentTarget.getBoundingClientRect();
                        const edge = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        if (event.altKey) {
                            setDropTarget({ kind: 'reorder', targetId: file.id, edge });
                        }
                        else {
                            setDropTarget({ kind: 'nest', parentId: file.id });
                        }
                    }, onDragLeave: () => setDropTarget(null), onDrop: (event) => {
                        void resolveDrop(event);
                    }, children: [_jsxs("div", { className: "flex items-center min-w-0 flex-1 gap-0.5", children: [hasKids ? (_jsx("button", { type: "button", onClick: (e) => {
                                        e.stopPropagation();
                                        onToggleExpanded(rel);
                                    }, className: "w-4 h-4 shrink-0 flex items-center justify-center text-zinc-400 hover:text-zinc-700 cursor-pointer", "aria-label": expanded ? 'Collapse' : 'Expand', children: expanded ? _jsx(ChevronDown, { className: "w-3 h-3" }) : _jsx(ChevronRight, { className: "w-3 h-3" }) })) : (_jsx("span", { className: "w-4 shrink-0" })), renaming ? (_jsxs("div", { className: "flex items-center gap-1.5 min-w-0 flex-1", children: [glyph, renderInlineRename(menuId, label, 'Rename note', (value) => onRename?.(file.id, value))] })) : (_jsxs("button", { ...itemDragProps({
                                        id: file.id,
                                        kind: 'note',
                                        name: label,
                                        icon: file.icon || undefined,
                                    }), draggable: true, onDragStart: (event) => beginTreeDrag(event, {
                                        id: file.id,
                                        name: label,
                                        icon: file.icon || undefined,
                                    }), onDragEnd: onTreeDragEnd, onClick: () => onOpenFile(file.id), className: "flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-grab active:cursor-grabbing", children: [glyph, _jsx("span", { className: "truncate", children: label }), isFavorite && _jsx(Star, { className: "w-3 h-3 shrink-0 fill-amber-400 text-amber-400" })] })), _jsx("button", { type: "button", title: "New subpage", onClick: (e) => {
                                        e.stopPropagation();
                                        onCreateChild(file.id);
                                    }, className: "opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-zinc-500 hover:bg-zinc-300/50 cursor-pointer shrink-0", children: _jsx(Plus, { className: "w-3 h-3" }) })] }), _jsx("button", { type: "button", "data-row-menu": true, onClick: (e) => {
                                e.stopPropagation();
                                openRowMenu(menuId, e.currentTarget);
                            }, className: `w-5 h-5 rounded-full flex items-center justify-center transition shrink-0 ml-1 cursor-pointer ${isMenuOpen
                                ? 'opacity-100 bg-zinc-300/80 text-zinc-900'
                                : 'opacity-0 group-hover:opacity-100 bg-zinc-300/50 hover:bg-zinc-300/90 text-zinc-600 hover:text-zinc-900'}`, title: "More actions", children: _jsx(MoreVertical, { className: "w-3 h-3" }) })] }), dropTarget?.kind === 'reorder' &&
                    dropTarget.targetId === file.id &&
                    dropTarget.edge === 'after' && (_jsx("div", { className: "absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-indigo-400 z-20" })), hasKids && expanded && (_jsx("div", { className: "space-y-px", children: node.children.map((child) => renderRow(child)) }))] }, file.id));
    };
    return (_jsxs(_Fragment, { children: [favoriteNotes.length > 0 && !searchQuery && (_jsxs("div", { className: "mb-1 px-1", children: [_jsx("div", { className: "px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400", children: "Favorites" }), _jsx("div", { className: "space-y-px", children: favoriteNotes.map((file) => (_jsxs("button", { type: "button", "data-chat-drag-row": true, ...itemDragProps({
                                id: file.id,
                                kind: 'note',
                                name: noteStem(file.name),
                                icon: file.icon || undefined,
                            }), onClick: () => onOpenFile(file.id), className: "flex w-full items-center gap-1.5 h-7 px-2 rounded-md text-[13px] text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 text-left cursor-grab active:cursor-grabbing", children: [file.icon ? (_jsx("span", { className: "shrink-0 w-4 text-center text-[15px] leading-none", children: file.icon })) : (_jsx(FileText, { className: "w-3.5 h-3.5 text-zinc-400 shrink-0" })), _jsx("span", { className: "truncate flex-1", children: noteStem(file.name) }), _jsx(Star, { className: "w-3 h-3 shrink-0 fill-amber-400 text-amber-400" })] }, `fav-${file.id}`))) })] })), _jsx("div", { className: "space-y-px", children: visibleForest.map((node) => renderRow(node)) })] }));
}
