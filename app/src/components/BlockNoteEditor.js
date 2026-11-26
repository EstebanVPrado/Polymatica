import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Spec-aligned note editor (slash menu, paper cards, references table). Persisted as Markdown via the main process. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { noteBlocksMatch, serializeBlocksToMarkdown } from '@shared/markdown';
import { adjacentTextBlockInTree, deleteBlockById, findBlockById, findBlockPath, flattenBlocks, indentBlock, insertAfterBlock, insertSiblingAfter, mapBlockById, normalizeLegacyDepth, outdentBlock, renumberNumberedLists, } from '@shared/noteBlockTree';
import { CHAT_DROP_MIME, parseChatDropPayload } from '@shared/types';
import { createPortal } from 'react-dom';
import { Plus, Trash2, CheckSquare, Square, Type, Heading1, Heading2, Heading3, List, Code, AlertCircle, GripVertical, MessageSquare, BookmarkPlus, Smile, Star, Minus, Image as ImageIcon, Quote, ListOrdered, ChevronDown, ChevronRight, Table, Columns2, Bookmark, FileText, ExternalLink, AlignCenter, AlignLeft, Maximize2, PlusCircle, MinusCircle, } from 'lucide-react';
import { companionDirRel, noteRelPath } from '@shared/notePages';
import { RichTextField, getRichSelectionOffsets } from './RichTextField';
import { fieldSelection, fieldValue, focusField, isEditableField, isRichField, setFieldSelection, } from './noteEditorFields';
import { ReferencesTable } from './ReferencesTable';
import { EmojiPicker } from './EmojiPicker';
import { modShortcut, rangeAnchor, SelectionToolbar } from './SelectionToolbar';
const BLOCK_COMMANDS = [
    { type: 'paragraph', label: 'Text', desc: 'Plain text', keywords: ['paragraph', 'text', 'plain'], icon: _jsx(Type, { className: "w-4 h-4" }) },
    { type: 'h1', label: 'Heading 1', desc: 'Large heading', keywords: ['h1', 'heading', 'title', 'large'], icon: _jsx(Heading1, { className: "w-4 h-4" }) },
    { type: 'h2', label: 'Heading 2', desc: 'Medium heading', keywords: ['h2', 'heading', 'subtitle'], icon: _jsx(Heading2, { className: "w-4 h-4" }) },
    { type: 'h3', label: 'Heading 3', desc: 'Small heading', keywords: ['h3', 'heading', 'small'], icon: _jsx(Heading3, { className: "w-4 h-4" }) },
    { type: 'bullet', label: 'Bulleted list', desc: 'A simple bulleted list', keywords: ['bullet', 'list', 'ul'], icon: _jsx(List, { className: "w-4 h-4" }) },
    { type: 'todo', label: 'To-do list', desc: 'Track tasks with a checkbox', keywords: ['todo', 'task', 'check', 'checkbox'], icon: _jsx(CheckSquare, { className: "w-4 h-4" }) },
    { type: 'callout', label: 'Callout', desc: 'Highlight an important note', keywords: ['callout', 'note', 'alert'], icon: _jsx(AlertCircle, { className: "w-4 h-4" }) },
    { type: 'code', label: 'Code', desc: 'A snippet of code', keywords: ['code', 'snippet'], icon: _jsx(Code, { className: "w-4 h-4" }) },
    { type: 'numbered', label: 'Numbered list', desc: 'A numbered list', keywords: ['numbered', 'ol', 'ordered'], icon: _jsx(ListOrdered, { className: "w-4 h-4" }) },
    { type: 'toggle', label: 'Toggle list', desc: 'Toggles hide nested blocks', keywords: ['toggle', 'accordion'], icon: _jsx(ChevronRight, { className: "w-4 h-4" }) },
    { type: 'quote', label: 'Quote', desc: 'Capture a quote', keywords: ['quote', 'blockquote'], icon: _jsx(Quote, { className: "w-4 h-4" }) },
    { type: 'divider', label: 'Divider', desc: 'Visual divider', keywords: ['divider', 'hr', 'line'], icon: _jsx(Minus, { className: "w-4 h-4" }) },
    { type: 'page', label: 'Subpage', desc: 'Create a child page', keywords: ['page', 'subpage', 'child'], icon: _jsx(FileText, { className: "w-4 h-4" }) },
    { type: 'image', label: 'Image', desc: 'Upload an image', keywords: ['image', 'photo', 'picture'], icon: _jsx(ImageIcon, { className: "w-4 h-4" }) },
    { type: 'bookmark', label: 'Bookmark', desc: 'Save a link preview', keywords: ['bookmark', 'embed', 'url'], icon: _jsx(Bookmark, { className: "w-4 h-4" }) },
    { type: 'table', label: 'Table', desc: 'Simple table', keywords: ['table'], icon: _jsx(Table, { className: "w-4 h-4" }) },
    { type: 'columnList', label: 'Columns', desc: '2-column layout', keywords: ['column', 'columns'], icon: _jsx(Columns2, { className: "w-4 h-4" }) },
];
function entriesFor(menu) {
    const entries = menu.options.map((command) => ({
        id: command.type,
        kind: 'type',
        command,
    }));
    if (menu.fromButton)
        entries.push({ id: 'delete', kind: 'delete' });
    return entries;
}
function createBlockId() {
    return `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
function isTextBlock(type) {
    return (type === 'paragraph' ||
        type === 'h1' ||
        type === 'h2' ||
        type === 'h3' ||
        type === 'bullet' ||
        type === 'todo' ||
        type === 'callout' ||
        type === 'code' ||
        type === 'numbered' ||
        type === 'quote' ||
        type === 'toggle');
}
const BLOCK_COLOR_CLASS = {
    gray: 'bg-zinc-100',
    brown: 'bg-stone-100',
    orange: 'bg-orange-50',
    yellow: 'bg-yellow-50',
    green: 'bg-emerald-50',
    blue: 'bg-blue-50',
    purple: 'bg-violet-50',
    pink: 'bg-pink-50',
    red: 'bg-rose-50',
};
function applyMarkdownShortcut(value) {
    if (value === '# ')
        return { content: '', type: 'h1' };
    if (value === '## ')
        return { content: '', type: 'h2' };
    if (value === '### ')
        return { content: '', type: 'h3' };
    if (value === '- ')
        return { content: '', type: 'bullet' };
    if (value === '1. ')
        return { content: '', type: 'numbered' };
    if (value === '[] ')
        return { content: '', type: 'todo' };
    if (value === '> ')
        return { content: '', type: 'quote' };
    if (value === '```')
        return { content: '', type: 'code' };
    return null;
}
function acceptsSlashMenu(type) {
    return isTextBlock(type) && type !== 'code';
}
function getSlashCommand(content) {
    const match = /(?:^|\s)\/([^\s]*)$/.exec(content);
    if (!match)
        return null;
    return { query: match[1], start: content.length - match[1].length - 1 };
}
function filterBlockCommands(query) {
    const q = query.trim().toLowerCase();
    if (!q)
        return BLOCK_COMMANDS;
    const ranked = BLOCK_COMMANDS.map((item, index) => {
        const fields = [item.label, item.type, ...item.keywords].map((field) => field.toLowerCase());
        const starts = fields.some((field) => field.startsWith(q) || field.split(/\s+/).some((word) => word.startsWith(q)));
        const includes = fields.some((field) => field.includes(q));
        return { item, index, rank: starts ? 0 : includes ? 1 : 2 };
    }).filter((row) => row.rank < 2);
    ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
    return ranked.map((row) => row.item);
}
/** Match the textarea to the lines it actually wraps to. A character-count guess leaves a blank row under some one-line sentences. */
function fitGrowingTextarea(el) {
    // `height: auto` falls back to the rows attribute, so scrollHeight is the wrapped content rather than the previous pixel height.
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
}
/** Share of the table for each content column, from the longest cell, leaving room for the row action. */
function tableColumnWidths(rows) {
    const count = rows[0]?.length ?? 0;
    const weights = Array.from({ length: count }, (_, index) => {
        let longest = 8;
        for (const row of rows)
            longest = Math.max(longest, (row[index] ?? '').trim().length);
        return longest;
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
    return weights.map((weight) => `calc((100% - 1.75rem) * ${(weight / total).toFixed(4)})`);
}
/** A table cell that wraps inside the column and grows with its text. */
function TableCellEditor({ value, onChange, }) {
    const ref = useRef(null);
    const widthRef = useRef(-1);
    useLayoutEffect(() => {
        const el = ref.current;
        const cell = el?.parentElement;
        if (!el || !cell)
            return;
        const fit = () => {
            const width = cell.clientWidth;
            if (width === widthRef.current)
                return;
            widthRef.current = width;
            const scroller = el.closest('[data-note-scroll]');
            const scrollTop = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
            fitGrowingTextarea(el);
            if (scroller instanceof HTMLElement && scroller.scrollTop !== scrollTop)
                scroller.scrollTop = scrollTop;
        };
        widthRef.current = -1;
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(cell);
        return () => observer.disconnect();
    }, [value]);
    return (_jsx("textarea", { ref: ref, rows: 1, value: value, onChange: (event) => onChange(event.target.value), className: "note-table-cell" }));
}
function fitGrowingTextareas(fields, extras = []) {
    const growing = [...Object.values(fields), ...extras].filter((el) => el instanceof HTMLTextAreaElement && el.dataset.grow === 'true');
    const scroller = growing[0]?.closest('[data-note-scroll]');
    const scrollTop = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
    for (const el of growing)
        fitGrowingTextarea(el);
    // Measuring sets height to auto for a moment. Put the note back so that collapse does not move the viewport.
    if (scroller instanceof HTMLElement && scroller.scrollTop !== scrollTop)
        scroller.scrollTop = scrollTop;
}
function stripSlashCommand(content) {
    const command = getSlashCommand(content);
    if (!command)
        return content;
    let next = content.slice(0, command.start);
    if (next.trim().length === 0)
        return '';
    if (next.endsWith(' '))
        next = next.slice(0, -1);
    return next;
}
function nearestTextBlock(list, start) {
    for (let index = start; index >= 0; index -= 1) {
        if (isTextBlock(list[index].type))
            return list[index];
    }
    for (let index = start + 1; index < list.length; index += 1) {
        if (isTextBlock(list[index].type))
            return list[index];
    }
    return null;
}
function SlashMenu({ anchorRef, menuRef, entries, highlighted, title, onHighlight, onSelect, }) {
    const optionRefs = useRef([]);
    const [pos, setPos] = useState(null);
    const typeEntries = entries.flatMap((entry, index) => (entry.kind === 'type' ? [{ entry, index }] : []));
    const deleteIndex = entries.findIndex((entry) => entry.kind === 'delete');
    useLayoutEffect(() => {
        const anchor = anchorRef.current;
        if (!anchor)
            return;
        const update = () => {
            const rect = anchor.getBoundingClientRect();
            const width = 288;
            const gap = 6;
            const edge = 8;
            const headerClearance = 52;
            const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - gap - edge);
            const spaceAbove = Math.max(0, rect.top - gap - headerClearance);
            const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
            const maxHeight = Math.min(360, Math.max(140, openUp ? spaceAbove : spaceBelow));
            const natural = menuRef.current?.scrollHeight ?? maxHeight;
            const height = Math.min(natural, maxHeight);
            const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
            const top = openUp
                ? Math.max(headerClearance, rect.top - gap - height)
                : rect.bottom + gap;
            setPos((prev) => prev && prev.top === top && prev.left === left && prev.maxHeight === maxHeight
                ? prev
                : { top, left, maxHeight });
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(anchor);
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [anchorRef, menuRef, entries.length, title]);
    useEffect(() => {
        const option = optionRefs.current[highlighted];
        const list = option?.parentElement;
        if (!option || !list)
            return;
        const top = option.offsetTop;
        const bottom = top + option.offsetHeight;
        if (top < list.scrollTop)
            list.scrollTop = top;
        else if (bottom > list.scrollTop + list.clientHeight) {
            list.scrollTop = bottom - list.clientHeight;
        }
    }, [highlighted, entries.length]);
    return createPortal(_jsxs("div", { ref: (node) => {
            menuRef.current = node;
        }, id: "block-slash-menu", role: "listbox", "data-slash-menu": "true", onMouseDown: (event) => event.preventDefault(), style: {
            top: pos?.top ?? -9999,
            left: pos?.left ?? 0,
            maxHeight: pos?.maxHeight,
            visibility: pos ? 'visible' : 'hidden',
        }, className: "fixed z-50 flex w-72 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl", children: [_jsx("div", { className: "shrink-0 px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: title }), _jsx("div", { className: "min-h-0 flex-1 overflow-y-auto p-1", children: typeEntries.length === 0 ? (_jsx("div", { className: "px-2.5 py-3 text-xs text-zinc-500", children: "No matching commands" })) : (typeEntries.map(({ entry, index }) => {
                    if (entry.kind !== 'type')
                        return null;
                    const selected = index === highlighted;
                    return (_jsxs("button", { type: "button", role: "option", "aria-selected": selected, ref: (el) => {
                            optionRefs.current[index] = el;
                        }, onMouseEnter: () => onHighlight(index), onClick: () => onSelect(index), className: `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer ${selected ? 'bg-zinc-100' : 'hover:bg-zinc-100'}`, children: [_jsx("span", { className: "rounded border border-indigo-100 bg-indigo-50 p-1 text-indigo-600", children: entry.command.icon }), _jsxs("span", { children: [_jsx("span", { className: "block font-medium text-zinc-800", children: entry.command.label }), _jsx("span", { className: "block text-[10px] text-zinc-500", children: entry.command.desc })] })] }, entry.id));
                })) }), deleteIndex >= 0 && (_jsx("div", { className: "shrink-0 border-t border-zinc-200 p-1", children: _jsxs("button", { type: "button", role: "option", "aria-selected": deleteIndex === highlighted, ref: (el) => {
                        optionRefs.current[deleteIndex] = el;
                    }, onMouseEnter: () => onHighlight(deleteIndex), onClick: () => onSelect(deleteIndex), className: `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 cursor-pointer ${deleteIndex === highlighted ? 'bg-rose-50' : 'hover:bg-rose-50'}`, children: [_jsx("span", { className: "rounded border border-rose-100 bg-rose-50 p-1 text-rose-600", children: _jsx(Trash2, { className: "h-4 w-4" }) }), _jsxs("span", { children: [_jsx("span", { className: "block font-medium", children: "Delete" }), _jsx("span", { className: "block text-[10px] text-rose-400", children: "Remove this block" })] })] }) })), _jsx("div", { className: "shrink-0 border-t border-zinc-100 px-2.5 py-1.5 text-[10px] text-zinc-400", children: deleteIndex >= 0
                    ? '↑↓ navigate · Enter select · Del delete · Esc close'
                    : '↑↓ navigate · Enter select · Esc close' })] }), document.body);
}
const HIGHLIGHT_COPY = [
    'boxSizing',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'fontStyle',
    'fontVariant',
    'fontWeight',
    'fontStretch',
    'fontSize',
    'fontFamily',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'textTransform',
    'textIndent',
    'wordSpacing',
    'tabSize',
];
/**
 * Paints a selection that stays after the field blurs.
 * Textarea and input highlights disappear once focus moves to the chat.
 */
function PinnedFieldHighlight({ fieldKey, value, start, end, resolveField, }) {
    const nodeRef = useRef(null);
    const resolveRef = useRef(resolveField);
    resolveRef.current = resolveField;
    useLayoutEffect(() => {
        const node = nodeRef.current;
        const field = resolveRef.current(fieldKey);
        if (!node || !field)
            return;
        const sync = () => {
            const computed = window.getComputedStyle(field);
            const parent = node.offsetParent;
            if (!parent)
                return;
            const fieldRect = field.getBoundingClientRect();
            const parentRect = parent.getBoundingClientRect();
            const style = node.style;
            style.top = `${fieldRect.top - parentRect.top}px`;
            style.left = `${fieldRect.left - parentRect.left}px`;
            style.width = `${fieldRect.width}px`;
            style.height = `${fieldRect.height}px`;
            style.margin = '0';
            style.whiteSpace = computed.whiteSpace;
            style.wordBreak = computed.wordBreak;
            style.overflowWrap = computed.overflowWrap;
            style.borderStyle = 'solid';
            style.borderColor = 'transparent';
            style.borderRadius = computed.borderRadius;
            style.color = 'transparent';
            style.webkitTextFillColor = 'transparent';
            style.background = 'transparent';
            for (const prop of HIGHLIGHT_COPY) {
                style[prop] = computed[prop];
            }
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
                node.scrollTop = field.scrollTop;
                node.scrollLeft = field.scrollLeft;
            }
            // The live selection shows while the field is focused. This layer takes over on blur.
            style.visibility = document.activeElement === field ? 'hidden' : 'visible';
        };
        const onBlur = () => {
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
                const top = field.scrollTop;
                const left = field.scrollLeft;
                const caret = field.selectionEnd ?? field.value.length;
                try {
                    field.setSelectionRange(caret, caret);
                }
                catch {
                    // The field can reject a selection before its value is committed.
                }
                field.scrollTop = top;
                field.scrollLeft = left;
            }
            sync();
        };
        sync();
        const observer = new ResizeObserver(sync);
        observer.observe(field);
        field.addEventListener('scroll', sync, { passive: true });
        field.addEventListener('focus', sync);
        field.addEventListener('blur', onBlur);
        const scroller = field.closest('[data-note-scroll]');
        scroller?.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', sync);
        return () => {
            observer.disconnect();
            field.removeEventListener('scroll', sync);
            field.removeEventListener('focus', sync);
            field.removeEventListener('blur', onBlur);
            scroller?.removeEventListener('scroll', sync);
            window.removeEventListener('resize', sync);
        };
    }, [fieldKey, value, start, end]);
    const from = Math.max(0, Math.min(start, value.length));
    const to = Math.max(from, Math.min(end, value.length));
    if (from >= to)
        return null;
    return (_jsxs("div", { ref: nodeRef, "aria-hidden": true, "data-chat-highlight": "true", className: "pointer-events-none absolute top-0 left-0 overflow-hidden text-transparent", children: [value.slice(0, from), _jsx("mark", { className: "rounded-[2px] bg-[rgba(37,99,235,0.28)] p-0 font-[inherit] leading-[inherit] tracking-[inherit] text-transparent", children: value.slice(from, to) }), value.slice(to)] }));
}
function NoteField({ fieldKey, value, pin, resolveField, className, children, }) {
    const active = pin && pin.fieldKey === fieldKey && value.slice(pin.start, pin.end) === pin.text ? pin : null;
    return (_jsxs("div", { className: className ? `relative ${className}` : 'relative', children: [children, active && (_jsx(PinnedFieldHighlight, { fieldKey: fieldKey, value: value, start: active.start, end: active.end, resolveField: resolveField }))] }));
}
const CARET_STYLE = [
    'direction',
    'boxSizing',
    'width',
    'height',
    'overflowX',
    'overflowY',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'fontStyle',
    'fontVariant',
    'fontWeight',
    'fontStretch',
    'fontSize',
    'fontFamily',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'textTransform',
    'textIndent',
    'wordSpacing',
    'tabSize',
];
/** Viewport box of the character where a field selection starts. */
function caretBox(field, index) {
    const computed = window.getComputedStyle(field);
    const mirror = document.createElement('div');
    const style = mirror.style;
    style.position = 'fixed';
    style.top = '0';
    style.left = '0';
    style.visibility = 'hidden';
    style.pointerEvents = 'none';
    style.whiteSpace = field instanceof HTMLInputElement ? 'pre' : 'pre-wrap';
    style.wordWrap = 'break-word';
    style.overflow = 'hidden';
    for (const prop of CARET_STYLE) {
        style[prop] = computed[prop];
    }
    if (field instanceof HTMLInputElement)
        style.width = 'auto';
    mirror.textContent = field.value.slice(0, index);
    const marker = document.createElement('span');
    marker.textContent = field.value.slice(index) || '.';
    mirror.appendChild(marker);
    document.body.appendChild(mirror);
    const borderTop = parseFloat(computed.borderTopWidth) || 0;
    const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
    const parsedLine = parseFloat(computed.lineHeight);
    const height = Number.isFinite(parsedLine) && parsedLine > 0 ? parsedLine : marker.offsetHeight || 20;
    const y = field.getBoundingClientRect().top + marker.offsetTop + borderTop - field.scrollTop;
    const x = field.getBoundingClientRect().left + marker.offsetLeft + borderLeft - field.scrollLeft;
    mirror.remove();
    return {
        left: Math.round(x),
        top: Math.round(y),
        bottom: Math.round(y + height),
    };
}
function fieldMenuAnchor(field) {
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? 0;
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    if (from === to)
        return null;
    const text = field.value.slice(from, to);
    if (!text.trim())
        return null;
    return { ...caretBox(field, from), text, start: from, end: to };
}
function richFieldMenuAnchor(field) {
    const { start, end, text } = getRichSelectionOffsets(field);
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    if (from === to || !text.trim())
        return null;
    const sel = window.getSelection();
    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    if (!range)
        return null;
    const anchor = rangeAnchor(range);
    if (!anchor)
        return null;
    return { ...anchor, text, start: from, end: to };
}
function anchorInView(anchor, field, scroller) {
    const fieldRect = field.getBoundingClientRect();
    const inField = anchor.bottom > fieldRect.top + 1 &&
        anchor.top < fieldRect.bottom - 1 &&
        anchor.left < fieldRect.right - 1 &&
        anchor.left > fieldRect.left - 24;
    if (!inField || !scroller)
        return inField;
    const bounds = scroller.getBoundingClientRect();
    return anchor.bottom > bounds.top + 2 && anchor.top < bounds.bottom - 2;
}
function selectedFieldTextFromTarget(target, rich) {
    const { start, end } = fieldSelection(target, rich);
    if (start === end)
        return '';
    const value = fieldValue(target, rich);
    return value.slice(Math.min(start, end), Math.max(start, end));
}
function plainInserted(target, insert) {
    return target instanceof HTMLTextAreaElement ? insert : insert.replace(/\r?\n/g, ' ');
}
async function writeClipboard(text) {
    if (window.daedalus?.writeClipboard) {
        await window.daedalus.writeClipboard(text);
        return;
    }
    try {
        await navigator.clipboard.writeText(text);
    }
    catch {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
    }
}
async function readClipboard() {
    if (window.daedalus?.readClipboard) {
        const text = await window.daedalus.readClipboard();
        return typeof text === 'string' ? text : '';
    }
    try {
        return await navigator.clipboard.readText();
    }
    catch {
        return '';
    }
}
/** Fresh notes keep a generated filename so the title field can stay empty. */
function isPlaceholderNoteName(name) {
    return /^New note( \d+)?$/.test(name.replace(/\.md$/, ''));
}
const MAX_NOTE_CHAT_CHARS = 80000;
function visibleNoteTitle(draft, fileName) {
    const typed = draft.replace(/\s+/g, ' ').trim();
    if (typed)
        return typed;
    const fromFile = fileName.replace(/\.md$/i, '').trim();
    if (fromFile && !isPlaceholderNoteName(fromFile))
        return fromFile;
    return 'Untitled';
}
/** Markdown the model should read when the whole note is added to chat. */
function noteTextForChat(file, blocks, title) {
    const serialized = serializeBlocksToMarkdown({ ...file, blocks });
    const body = serialized
        .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, '')
        .replace(/\u200b/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    let text = body === '<!-- daedalus-empty -->' ? '' : body;
    let truncated = false;
    if (text.length > MAX_NOTE_CHAT_CHARS) {
        text = text.slice(0, MAX_NOTE_CHAT_CHARS).trimEnd();
        truncated = true;
    }
    if (!text)
        text = '(This note is empty.)';
    else if (truncated)
        text += '\n\n[The rest of the note was omitted because it is too long.]';
    return `From ${title}:\n\n${text}`;
}
function editorHost(target) {
    if (target instanceof Element)
        return target.closest('[data-note-editor]');
    if (target instanceof Node)
        return target.parentElement?.closest('[data-note-editor]') ?? null;
    return null;
}
function titleFromFileName(name) {
    const base = name.replace(/\.md$/, '');
    return isPlaceholderNoteName(base) ? '' : base;
}
/** The title wraps visually, but a line break would land in the filename. */
function singleLineTitle(value) {
    return value.replace(/\r?\n+/g, ' ');
}
export const BlockNoteEditor = ({ file, onUpdateBlocks, onUpdateTitle, onUpdateIcon, onChatWithPaper, onSaveClaimFromPaper, onOpenLinkedFile, onSendToChat, onAddNoteToChat, autoFocusTitle = false, onAutoFocusTitle, titleEnterFocusId = null, onTitleEnterFocus, onTitleEnterFocusConsumed, breadcrumbNotes = [], onOpenBreadcrumb, isFavorite = false, onToggleFavorite, onUpdateCover, onCreateChildPage, vaultNotes = [], embedded = false, }) => {
    const [dragBlockId, setDragBlockId] = useState(null);
    const [expandedSubpageId, setExpandedSubpageId] = useState(null);
    const [dropBeforeId, setDropBeforeId] = useState(null);
    const syncedSubpagesRef = useRef(null);
    useEffect(() => {
        if (!vaultNotes.length || syncedSubpagesRef.current === file.id)
            return;
        const rel = noteRelPath(file);
        const childPrefix = `${companionDirRel(rel)}/`;
        const children = vaultNotes.filter((note) => {
            const noteRel = noteRelPath(note);
            return noteRel.startsWith(childPrefix) && noteRel !== rel;
        });
        if (children.length === 0) {
            syncedSubpagesRef.current = file.id;
            return;
        }
        const existing = new Set((file.blocks ?? []).filter((b) => b.type === 'page').map((b) => b.linkTargetId));
        const missing = children.filter((child) => !existing.has(child.id));
        if (missing.length === 0) {
            syncedSubpagesRef.current = file.id;
            return;
        }
        const appended = [
            ...(file.blocks ?? []),
            ...missing.map((child) => ({
                id: createBlockId(),
                type: 'page',
                content: child.name.replace(/\.md$/i, ''),
                linkTargetId: child.id,
            })),
        ];
        syncedSubpagesRef.current = file.id;
        onUpdateBlocks(file.id, appended, 'sync subpages');
    }, [file, onUpdateBlocks, vaultNotes]);
    const [turnIntoBlockId, setTurnIntoBlockId] = useState(null);
    const [focusedBlockId, setFocusedBlockId] = useState(null);
    // Enter leaves the pointer over the previous block, so CSS :hover would keep
    // that block highlighted. While locked, only the focused block is highlighted.
    const [hoverLocked, setHoverLocked] = useState(false);
    const [slashSuppressed, setSlashSuppressed] = useState(false);
    const [slashIndex, setSlashIndex] = useState(0);
    const [iconPickerOpen, setIconPickerOpen] = useState(false);
    const [textMenu, setTextMenu] = useState(null);
    const [addMenu, setAddMenu] = useState(null);
    const [pinnedChat, setPinnedChat] = useState(null);
    const [recentIcons, setRecentIcons] = useState([]);
    const [titleFileId, setTitleFileId] = useState(file.id);
    const [titleSourceName, setTitleSourceName] = useState(file.name);
    const [titleDraft, setTitleDraft] = useState(() => titleFromFileName(file.name));
    if (titleFileId !== file.id || titleSourceName !== file.name) {
        setTitleFileId(file.id);
        setTitleSourceName(file.name);
        setTitleDraft(titleFromFileName(file.name));
    }
    const iconAnchorRef = useRef(null);
    const titleRef = useRef(null);
    const titleEnterBlockRef = useRef(null);
    const titleEnterOriginRef = useRef(null);
    const onAutoFocusTitleRef = useRef(onAutoFocusTitle);
    onAutoFocusTitleRef.current = onAutoFocusTitle;
    const menuAnchorRef = useRef(null);
    const menuRef = useRef(null);
    const openingMenuForRef = useRef(null);
    const focusedBlockIdRef = useRef(null);
    const hoverLockedRef = useRef(false);
    const pointerRef = useRef(null);
    const menuKeyRef = useRef('');
    const blocksRef = useRef(file.blocks || []);
    const blocksFileIdRef = useRef(null);
    const inputRefs = useRef({});
    const richRefs = useRef({});
    const editorRootRef = useRef(null);
    const addControlRef = useRef(null);
    const engagedRef = useRef(false);
    const addMenuRef = useRef(null);
    addMenuRef.current = addMenu;
    const onAddNoteToChatRef = useRef(onAddNoteToChat);
    onAddNoteToChatRef.current = onAddNoteToChat;
    const addWholeNoteRef = useRef(() => { });
    const selectionOwnedRef = useRef(() => false);
    const menuTargetRef = useRef(null);
    const menuRichRef = useRef(null);
    const selectingRef = useRef(false);
    const textMenuStateRef = useRef(null);
    textMenuStateRef.current = textMenu;
    const pinnedChatRef = useRef(null);
    pinnedChatRef.current = pinnedChat;
    const titleDraftRef = useRef(titleDraft);
    titleDraftRef.current = titleDraft;
    addWholeNoteRef.current = () => {
        const send = onAddNoteToChatRef.current;
        if (!send)
            return;
        const title = visibleNoteTitle(titleDraftRef.current, file.name);
        send({ text: noteTextForChat(file, blocksRef.current, title), title });
    };
    const undoStack = useRef([]);
    const redoStack = useRef([]);
    const typingMark = useRef(null);
    const undoArmed = useRef(false);
    const historyLock = useRef(false);
    const pasteOwned = useRef(false);
    const historyFromKey = useRef(false);
    const historyApi = useRef({
        beforeInput: (_event) => { },
        keyDown: (_event) => { },
    });
    const incomingBlocks = normalizeLegacyDepth(file.blocks || []);
    // A disk reload parses the same markdown into new block ids. Keep the mounted
    // blocks when the text matches so the caret stays in the field being typed.
    if (blocksFileIdRef.current !== file.id) {
        const sameBlocks = blocksFileIdRef.current != null &&
            incomingBlocks.length === blocksRef.current.length &&
            incomingBlocks.every((block, index) => block.id === blocksRef.current[index]?.id);
        // A parsed reload assigns new ids. Keep the mounted blocks while Enter-in-title
        // is still settling so the new paragraph does not redraw.
        const sameNote = blocksFileIdRef.current != null &&
            (titleEnterBlockRef.current != null || titleEnterOriginRef.current != null) &&
            noteBlocksMatch(blocksRef.current, incomingBlocks);
        blocksFileIdRef.current = file.id;
        if (!sameBlocks && !sameNote)
            blocksRef.current = incomingBlocks;
    }
    else if (!noteBlocksMatch(blocksRef.current, incomingBlocks)) {
        blocksRef.current = incomingBlocks;
    }
    const blocks = blocksRef.current;
    const rememberFocusedBlock = (id, lockHover) => {
        if (focusedBlockIdRef.current !== id) {
            setSlashSuppressed(false);
            if (openingMenuForRef.current !== id)
                setTurnIntoBlockId(null);
        }
        openingMenuForRef.current = null;
        focusedBlockIdRef.current = id;
        setFocusedBlockId(id);
        if (lockHover) {
            hoverLockedRef.current = true;
            setHoverLocked(true);
        }
    };
    const focusBlock = (id, caret, preventScroll = false) => {
        rememberFocusedBlock(id, true);
        const apply = (attempt) => {
            const rich = richRefs.current[id];
            if (rich) {
                if (document.activeElement !== rich.element)
                    rich.focus();
                rich.setSelection(caret, caret);
                return;
            }
            const el = inputRefs.current[id];
            if (!el) {
                if (attempt < 6)
                    window.setTimeout(() => apply(attempt + 1), 20);
                return;
            }
            if (document.activeElement !== el)
                el.focus(preventScroll ? { preventScroll: true } : undefined);
            const pos = Math.max(0, Math.min(caret, el.value.length));
            try {
                el.setSelectionRange(pos, pos);
            }
            catch {
                // Some inputs reject a selection range before they are fully mounted.
            }
        };
        window.setTimeout(() => apply(0), 0);
    };
    const handleBlockFocus = (id) => {
        rememberFocusedBlock(id, false);
    };
    // ⌘Z restores these snapshots. Typing in one field groups into a single step;
    // paste, cut, and block changes each get their own step.
    const richForTarget = (target) => {
        if (!(target instanceof HTMLDivElement))
            return null;
        return Object.values(richRefs.current).find((field) => field?.element === target) ?? null;
    };
    const isOurField = (target) => {
        if (!isEditableField(target))
            return false;
        if (isRichField(target)) {
            return Object.values(richRefs.current).some((field) => field?.element === target);
        }
        if (target === titleRef.current)
            return true;
        return Object.values(inputRefs.current).some((field) => field === target);
    };
    const fieldKey = (target) => {
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            if (target === titleRef.current)
                return 'type:title';
            const id = Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0];
            return id ? `type:${id}` : 'type:field';
        }
        const id = Object.entries(richRefs.current).find(([, field]) => field?.element === target)?.[0];
        return id ? `type:${id}` : 'type:field';
    };
    const currentCaret = () => {
        const active = document.activeElement;
        if (titleRef.current && active === titleRef.current) {
            return {
                kind: 'title',
                start: titleRef.current.selectionStart ?? 0,
                end: titleRef.current.selectionEnd ?? 0,
            };
        }
        for (const [id, field] of Object.entries(inputRefs.current)) {
            if (field && active === field) {
                return { kind: 'block', id, start: field.selectionStart ?? 0, end: field.selectionEnd ?? 0 };
            }
        }
        for (const [id, field] of Object.entries(richRefs.current)) {
            if (field?.element && active === field.element) {
                return { kind: 'block', id, start: field.selectionStart(), end: field.selectionEnd() };
            }
        }
        return null;
    };
    const takeSnapshot = () => ({
        blocks: structuredClone(blocksRef.current),
        title: titleDraftRef.current,
        caret: currentCaret(),
    });
    const rememberUndo = (coalesceKey) => {
        if (historyLock.current)
            return;
        const now = Date.now();
        const mark = typingMark.current;
        if (coalesceKey && mark?.key === coalesceKey && now - mark.at < 800) {
            mark.at = now;
            redoStack.current = [];
            return;
        }
        undoStack.current.push(takeSnapshot());
        if (undoStack.current.length > 100)
            undoStack.current.shift();
        redoStack.current = [];
        typingMark.current = coalesceKey ? { key: coalesceKey, at: now } : null;
    };
    const noteHistory = (mode, key = 'edit') => {
        if (historyLock.current)
            return;
        if (mode === 'coalesce' && undoArmed.current) {
            undoArmed.current = false;
            return;
        }
        undoArmed.current = false;
        rememberUndo(mode === 'coalesce' ? key : null);
    };
    const commitBlocks = (next, reason, history = 'break', key = 'edit') => {
        const pin = pinnedChatRef.current;
        if (pin && pin.fieldKey !== 'title') {
            const prev = blocksRef.current.find((block) => block.id === pin.fieldKey);
            const after = next.find((block) => block.id === pin.fieldKey);
            if (!prev || !after || after.content !== prev.content || after.type !== prev.type) {
                setPinnedChat(null);
            }
        }
        if (!noteBlocksMatch(blocksRef.current, next))
            noteHistory(history, key);
        else if (history === 'coalesce')
            undoArmed.current = false;
        const numbered = renumberNumberedLists(next);
        blocksRef.current = numbered;
        onUpdateBlocks(file.id, numbered, reason);
    };
    const placeCaret = (caret) => {
        const apply = (attempt) => {
            const field = caret.kind === 'title'
                ? titleRef.current
                : richRefs.current[caret.id]?.element ?? inputRefs.current[caret.id];
            if (!field) {
                if (attempt < 6)
                    window.setTimeout(() => apply(attempt + 1), 20);
                return;
            }
            if (caret.kind === 'block')
                rememberFocusedBlock(caret.id, true);
            if (document.activeElement !== field)
                field.focus();
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
                const start = Math.max(0, Math.min(caret.start, field.value.length));
                const end = Math.max(0, Math.min(caret.end, field.value.length));
                try {
                    field.setSelectionRange(start, end);
                }
                catch {
                    // The field can reject a selection before its value is committed.
                }
            }
            else if (caret.kind === 'block' && field instanceof HTMLDivElement) {
                richRefs.current[caret.id]?.setSelection(caret.start, caret.end);
            }
        };
        window.setTimeout(() => apply(0), 0);
    };
    const restoreSnapshot = (snapshot) => {
        historyLock.current = true;
        typingMark.current = null;
        undoArmed.current = false;
        setTextMenu(null);
        setPinnedChat(null);
        blocksRef.current = structuredClone(snapshot.blocks);
        setTitleDraft(snapshot.title);
        onUpdateBlocks(file.id, blocksRef.current, 'history');
        if (snapshot.caret)
            placeCaret(snapshot.caret);
    };
    const undoEdit = () => {
        const prev = undoStack.current.pop();
        if (!prev)
            return;
        redoStack.current.push(takeSnapshot());
        restoreSnapshot(prev);
    };
    const redoEdit = () => {
        const next = redoStack.current.pop();
        if (!next)
            return;
        undoStack.current.push(takeSnapshot());
        restoreSnapshot(next);
    };
    const replaceRange = (target, insert) => {
        const start = target.selectionStart ?? 0;
        const end = target.selectionEnd ?? 0;
        const onTitle = target === titleRef.current;
        const text = onTitle ? singleLineTitle(insert) : plainInserted(target, insert);
        const joined = target.value.slice(0, start) + text + target.value.slice(end);
        const nextValue = onTitle ? singleLineTitle(joined) : joined;
        const caret = start + text.length;
        if (onTitle) {
            noteHistory('break');
            setTitleDraft(nextValue);
            if (pinnedChatRef.current?.fieldKey === 'title')
                setPinnedChat(null);
            placeCaret({ kind: 'title', start: caret, end: caret });
            return;
        }
        const blockId = Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0];
        if (!blockId) {
            target.focus();
            target.setRangeText(text, start, end, 'end');
            target.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }
        const next = blocksRef.current.map((block) => block.id === blockId ? { ...block, content: nextValue } : block);
        commitBlocks(next, 'clipboard', 'break');
        placeCaret({ kind: 'block', id: blockId, start: caret, end: caret });
    };
    const closeTextMenu = () => setTextMenu(null);
    const copySelection = (target) => {
        const text = selectedFieldTextFromTarget(target, richForTarget(target));
        if (!text)
            return false;
        void writeClipboard(text);
        return true;
    };
    const cutSelection = (target) => {
        const text = selectedFieldTextFromTarget(target, richForTarget(target));
        if (!text)
            return;
        void writeClipboard(text);
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            replaceRange(target, '');
        }
        else {
            const blockId = fieldKeyOf(target);
            if (!blockId)
                return;
            const rich = richForTarget(target);
            const { start, end } = fieldSelection(target, rich);
            const content = fieldValue(target, rich);
            handleBlockChange(blockId, content.slice(0, Math.min(start, end)) + content.slice(Math.max(start, end)));
        }
        window.setTimeout(() => {
            pasteOwned.current = false;
        }, 0);
    };
    const pasteSelection = (target) => {
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement))
            return;
        const before = target.value;
        const start = target.selectionStart ?? 0;
        const end = target.selectionEnd ?? 0;
        void readClipboard().then((text) => {
            window.setTimeout(() => {
                pasteOwned.current = false;
            }, 0);
            if (!text || !target.isConnected || target.value !== before)
                return;
            target.focus();
            target.setSelectionRange(start, Math.min(end, target.value.length));
            replaceRange(target, text);
        });
    };
    historyApi.current.beforeInput = (event) => {
        const target = event.target;
        if (!isEditableField(target) || !isOurField(target))
            return;
        if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
            event.preventDefault();
            if (historyFromKey.current) {
                historyFromKey.current = false;
                return;
            }
            if (event.inputType === 'historyUndo')
                undoEdit();
            else
                redoEdit();
            return;
        }
        const paste = event.inputType === 'insertFromPaste' || event.inputType === 'insertFromPasteAsQuotation';
        if ((paste || event.inputType === 'deleteByCut') && pasteOwned.current) {
            event.preventDefault();
            return;
        }
        const typing = event.inputType === 'insertText' ||
            event.inputType === 'insertCompositionText' ||
            event.inputType === 'deleteContentBackward' ||
            event.inputType === 'deleteContentForward' ||
            event.inputType === 'deleteCompositionText';
        const editing = typing ||
            paste ||
            event.inputType === 'insertLineBreak' ||
            event.inputType === 'insertParagraph' ||
            event.inputType === 'insertFromDrop' ||
            event.inputType === 'deleteByCut' ||
            event.inputType === 'insertReplacementText' ||
            event.inputType === 'deleteByDrag';
        if (!editing || historyLock.current)
            return;
        rememberUndo(typing ? fieldKey(target) : null);
        undoArmed.current = true;
    };
    historyApi.current.keyDown = (event) => {
        if (event.isComposing || event.altKey)
            return;
        if (!(event.metaKey || event.ctrlKey))
            return;
        const target = event.target;
        if (!isEditableField(target) || !isOurField(target))
            return;
        const key = event.key.toLowerCase();
        if (key === 'z' || (key === 'y' && !event.shiftKey)) {
            event.preventDefault();
            event.stopPropagation();
            historyFromKey.current = true;
            if (key === 'y' || event.shiftKey)
                redoEdit();
            else
                undoEdit();
            window.setTimeout(() => {
                historyFromKey.current = false;
            }, 0);
            return;
        }
        if (event.shiftKey || event.repeat)
            return;
        if (key === 'l') {
            const text = selectedFieldTextFromTarget(target, richForTarget(target));
            if (!text.trim() || !onSendToChat)
                return;
            event.preventDefault();
            event.stopPropagation();
            pinFieldSelection(target);
            setTextMenu(null);
            onSendToChat(text);
            return;
        }
        if (key === 'c') {
            if (!copySelection(target))
                return;
            event.preventDefault();
            return;
        }
        if (key === 'x') {
            if (!selectedFieldTextFromTarget(target, richForTarget(target)))
                return;
            event.preventDefault();
            event.stopPropagation();
            pasteOwned.current = true;
            cutSelection(target);
            return;
        }
        if (key === 'v') {
            event.preventDefault();
            event.stopPropagation();
            pasteOwned.current = true;
            pasteSelection(target);
        }
    };
    const collapseMenuSelection = () => {
        const target = menuTargetRef.current;
        const menu = textMenu;
        if (!target || !menu)
            return;
        const rich = menuRichRef.current;
        const pos = Math.min(menu.end, fieldValue(target, rich).length);
        focusField(target);
        setFieldSelection(target, pos, pos, rich);
    };
    const cutFromMenu = () => {
        const target = menuTargetRef.current;
        const menu = textMenu;
        if (!target || !menu)
            return;
        const rich = menuRichRef.current;
        focusField(target);
        setFieldSelection(target, menu.start, menu.end, rich);
        void writeClipboard(menu.text);
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            replaceRange(target, '');
        }
        else if (focusedBlockIdRef.current) {
            const content = fieldValue(target, rich);
            const next = content.slice(0, menu.start) + content.slice(menu.end);
            handleBlockChange(focusedBlockIdRef.current, next);
        }
        closeTextMenu();
    };
    const wrapSelectionWith = (before, after = before) => {
        const target = menuTargetRef.current;
        const blockId = focusedBlockIdRef.current;
        if (!target || !blockId)
            return;
        const rich = menuRichRef.current;
        const { start, end } = fieldSelection(target, rich);
        const content = fieldValue(target, rich);
        const from = Math.min(start, end);
        const to = Math.max(start, end);
        const selected = content.slice(from, to);
        const next = `${content.slice(0, from)}${before}${selected}${after}${content.slice(to)}`;
        handleBlockChange(blockId, next);
        const pos = from + before.length + selected.length + after.length;
        window.requestAnimationFrame(() => setFieldSelection(target, pos, pos, rich));
    };
    const copyFromMenu = () => {
        const menu = textMenu;
        if (!menu)
            return;
        void writeClipboard(menu.text);
        collapseMenuSelection();
        closeTextMenu();
    };
    const fieldKeyOf = (target) => {
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            if (target === titleRef.current)
                return 'title';
            return Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0] ?? null;
        }
        return Object.entries(richRefs.current).find(([, field]) => field?.element === target)?.[0] ?? null;
    };
    const resolveField = (fieldKey) => {
        if (fieldKey === 'title')
            return titleRef.current;
        return inputRefs.current[fieldKey] ?? richRefs.current[fieldKey]?.element ?? null;
    };
    const pinFieldSelection = (target, range) => {
        const fieldKey = fieldKeyOf(target);
        if (!fieldKey)
            return;
        const rich = richForTarget(target);
        const { start, end } = range
            ? { start: range.start, end: range.end }
            : fieldSelection(target, rich);
        const from = Math.min(start, end);
        const to = Math.max(start, end);
        const value = fieldValue(target, rich);
        const text = range?.text ?? value.slice(from, to);
        if (!text.trim() || value.slice(from, to) !== text)
            return;
        setPinnedChat({ fieldKey, start: from, end: to, text });
    };
    const sendToChatFromMenu = () => {
        const menu = textMenu;
        const target = menuTargetRef.current;
        if (!menu || !target)
            return;
        pinFieldSelection(target, { start: menu.start, end: menu.end, text: menu.text });
        closeTextMenu();
        onSendToChat?.(menu.text);
    };
    const captureAddSelection = () => {
        const empty = { selection: '', fieldKey: null, start: 0, end: 0 };
        const root = editorRootRef.current;
        const active = document.activeElement;
        if (isEditableField(active) && isOurField(active)) {
            const rich = richForTarget(active);
            const { start, end } = fieldSelection(active, rich);
            const value = fieldValue(active, rich);
            const from = Math.min(start, end);
            const to = Math.max(start, end);
            const text = value.slice(from, to);
            if (!text.trim())
                return empty;
            return { selection: text, fieldKey: fieldKeyOf(active), start: from, end: to };
        }
        const selection = window.getSelection();
        if (!root || !selection || selection.isCollapsed || !selection.anchorNode)
            return empty;
        const anchorEl = selection.anchorNode instanceof Element
            ? selection.anchorNode
            : selection.anchorNode.parentElement;
        if (!anchorEl || editorHost(anchorEl) !== root)
            return empty;
        const text = selection.toString();
        if (!text.trim())
            return empty;
        return { selection: text, fieldKey: null, start: 0, end: 0 };
    };
    const sendCapturedSelection = (menu) => {
        const text = menu.selection;
        if (!text.trim() || !onSendToChat)
            return;
        if (menu.fieldKey != null) {
            const target = resolveField(menu.fieldKey);
            if (target)
                pinFieldSelection(target, { start: menu.start, end: menu.end, text });
        }
        setTextMenu(null);
        setAddMenu(null);
        onSendToChat(text);
    };
    selectionOwnedRef.current = () => {
        const captured = captureAddSelection();
        return captured.selection.trim().length > 0;
    };
    const suppressSlash = (blockId) => {
        const block = blocksRef.current.find((item) => item.id === blockId);
        if (block && getSlashCommand(block.content))
            setSlashSuppressed(true);
    };
    const handleBlockBlur = (id) => {
        window.setTimeout(() => {
            if (focusedBlockIdRef.current !== id)
                return;
            setTurnIntoBlockId(null);
            focusedBlockIdRef.current = null;
            setFocusedBlockId(null);
            hoverLockedRef.current = false;
            setHoverLocked(false);
        }, 0);
    };
    const handleBlockChange = (blockId, content) => {
        if (focusedBlockIdRef.current !== blockId) {
            focusedBlockIdRef.current = blockId;
            setFocusedBlockId(blockId);
        }
        if (getSlashCommand(content))
            setSlashSuppressed(false);
        if (turnIntoBlockId === blockId)
            setTurnIntoBlockId(null);
        const shortcut = applyMarkdownShortcut(content);
        if (shortcut?.type) {
            const next = mapBlockById(blocksRef.current, blockId, (b) => ({
                ...b,
                type: shortcut.type,
                content: shortcut.content,
            }));
            commitBlocks(next, `markdown shortcut -> ${shortcut.type}`);
            return;
        }
        const next = mapBlockById(blocksRef.current, blockId, (b) => ({ ...b, content }));
        commitBlocks(next, `fs.writeFile("${file.localPath}")`, 'coalesce', `type:${blockId}`);
    };
    const moveBlockToIndex = (blockId, targetIndex) => {
        const current = [...blocksRef.current];
        const from = current.findIndex((b) => b.id === blockId);
        if (from < 0 || from === targetIndex)
            return;
        const [item] = current.splice(from, 1);
        const index = targetIndex > from ? targetIndex - 1 : targetIndex;
        current.splice(index, 0, item);
        commitBlocks(current, `reorder block ${blockId}`);
    };
    const finishSpecialBlockType = async (blockId, newType, stripSlash) => {
        if (newType === 'divider') {
            const next = blocksRef.current.map((block) => block.id === blockId
                ? { ...block, type: 'divider', content: stripSlash ? stripSlashCommand(block.content) : '' }
                : block);
            commitBlocks(next, 'BlockNote divider');
            return;
        }
        if (newType === 'columnList') {
            const next = blocksRef.current.map((block) => block.id === blockId
                ? {
                    ...block,
                    type: 'columnList',
                    content: '',
                    children: [
                        {
                            id: createBlockId(),
                            type: 'column',
                            content: '',
                            widthFraction: 0.5,
                            children: [{ id: createBlockId(), type: 'paragraph', content: '' }],
                        },
                        {
                            id: createBlockId(),
                            type: 'column',
                            content: '',
                            widthFraction: 0.5,
                            children: [{ id: createBlockId(), type: 'paragraph', content: '' }],
                        },
                    ],
                }
                : block);
            commitBlocks(next, 'BlockNote columns');
            return;
        }
        if (newType === 'table') {
            const next = blocksRef.current.map((block) => block.id === blockId
                ? {
                    ...block,
                    type: 'table',
                    content: '',
                    tableCells: [
                        ['', ''],
                        ['', ''],
                    ],
                }
                : block);
            commitBlocks(next, 'BlockNote table');
            return;
        }
        if (newType === 'image' && window.daedalus) {
            const rel = (await window.daedalus.copyAsset());
            if (!rel)
                return;
            const next = blocksRef.current.map((block) => block.id === blockId
                ? {
                    ...block,
                    type: 'image',
                    content: '',
                    assetPath: rel,
                }
                : block);
            commitBlocks(next, 'BlockNote image');
            return;
        }
        if (newType === 'page' && onCreateChildPage) {
            const childId = await onCreateChildPage(file.id, 'New note');
            if (!childId)
                return;
            const next = blocksRef.current.map((block) => block.id === blockId
                ? {
                    ...block,
                    type: 'page',
                    content: 'New note',
                    linkTargetId: childId,
                }
                : block);
            commitBlocks(next, 'BlockNote subpage');
            return;
        }
        applyBlockType(blockId, newType, stripSlash);
    };
    const applyBlockType = (blockId, newType, stripSlash) => {
        const next = mapBlockById(blocksRef.current, blockId, (block) => ({
            ...block,
            type: newType,
            content: stripSlash ? stripSlashCommand(block.content) : block.content,
            checked: newType === 'todo' ? block.checked ?? false : undefined,
            calloutIcon: newType === 'callout' ? block.calloutIcon || '💡' : undefined,
            language: newType === 'code' ? block.language || 'typescript' : undefined,
        }));
        setTurnIntoBlockId(null);
        setSlashSuppressed(false);
        commitBlocks(next, `BlockNote changeBlockType -> ${newType}`);
        const updated = next.find((block) => block.id === blockId);
        focusBlock(blockId, updated?.content.length ?? 0);
    };
    const convertToParagraph = (blockId) => {
        const next = mapBlockById(blocksRef.current, blockId, (block) => ({
            ...block,
            type: 'paragraph',
            checked: undefined,
            calloutIcon: undefined,
            listIndex: undefined,
        }));
        commitBlocks(next, 'BlockNote changeBlockType -> paragraph');
        focusBlock(blockId, 0);
    };
    const handleToggleTodo = (blockId) => {
        const next = mapBlockById(blocksRef.current, blockId, (b) => ({ ...b, checked: !b.checked }));
        commitBlocks(next, `fs.writeFile("${file.localPath}") [toggle checkbox]`);
    };
    const insertBlockAfter = (afterId, block, caret = 0) => {
        const next = insertAfterBlock(blocksRef.current, afterId, block);
        commitBlocks(next, `BlockNote insertBlock after ${afterId}`);
        focusBlock(block.id, caret);
    };
    const handleAddBlockAfter = (afterId, type = 'paragraph') => {
        insertBlockAfter(afterId, {
            id: createBlockId(),
            type,
            content: '',
            checked: type === 'todo' ? false : undefined,
            calloutIcon: type === 'callout' ? '💡' : undefined,
            language: type === 'code' ? 'typescript' : undefined,
        });
    };
    // Notion: a click in the empty page below the last block focuses that block
    // when it is already a blank paragraph, and otherwise appends one.
    const focusOrCreateTrailingBlock = () => {
        const current = blocksRef.current;
        const last = current[current.length - 1];
        if (last?.type === 'paragraph' && last.content.length === 0) {
            focusBlock(last.id, 0);
            return;
        }
        const block = {
            id: createBlockId(),
            type: 'paragraph',
            content: '',
        };
        if (!last) {
            commitBlocks([block], 'BlockNote insertBlock at end');
            focusBlock(block.id, 0);
            return;
        }
        insertBlockAfter(last.id, block);
    };
    const handleDeleteBlock = (blockId) => {
        const path = findBlockPath(blocksRef.current, blockId);
        const flatBefore = flattenBlocks(blocksRef.current);
        const idx = flatBefore.findIndex((block) => block.id === blockId);
        const next = deleteBlockById(blocksRef.current, blockId);
        setTurnIntoBlockId(null);
        commitBlocks(next, `BlockNote deleteBlock(${blockId})`);
        const flatAfter = flattenBlocks(next);
        const neighbor = flatAfter[Math.max(0, idx - 1)] ?? flatAfter[0];
        if (neighbor)
            focusBlock(neighbor.id, neighbor.content.length);
        if (!path)
            return;
    };
    const deleteBlockRef = useRef(handleDeleteBlock);
    deleteBlockRef.current = handleDeleteBlock;
    // The grip button focuses the block on a timeout, so Delete can arrive before
    // that field is focused. Listen on the document while the grip menu is open.
    useEffect(() => {
        if (!turnIntoBlockId)
            return;
        const onKeyDown = (event) => {
            if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey)
                return;
            if (event.key !== 'Delete' && event.key !== 'Backspace')
                return;
            event.preventDefault();
            event.stopPropagation();
            deleteBlockRef.current(turnIntoBlockId);
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [turnIntoBlockId]);
    const mergeWithPrevious = (block) => {
        const current = blocksRef.current;
        const idx = current.findIndex((item) => item.id === block.id);
        if (idx < 0)
            return false;
        if (idx === 0) {
            if (block.content.length === 0) {
                handleDeleteBlock(block.id);
                return true;
            }
            return false;
        }
        const prev = current[idx - 1];
        if (!isTextBlock(prev.type) || prev.type === 'code') {
            if (block.content.length === 0) {
                handleDeleteBlock(block.id);
                return true;
            }
            return false;
        }
        const caret = prev.content.length;
        const next = current
            .filter((item) => item.id !== block.id)
            .map((item) => (item.id === prev.id ? { ...item, content: prev.content + block.content } : item));
        commitBlocks(next, `BlockNote mergeBlock(${block.id})`);
        focusBlock(prev.id, caret);
        return true;
    };
    const handleBackspaceAtStart = (block) => {
        if (block.type === 'paperCard' || block.type === 'referencesTable')
            return false;
        if (block.type === 'code') {
            if (block.content.length > 0)
                return false;
            if (flattenBlocks(blocksRef.current).length <= 1) {
                convertToParagraph(block.id);
                return true;
            }
            handleDeleteBlock(block.id);
            return true;
        }
        const path = findBlockPath(blocksRef.current, block.id);
        if (path && path.length > 1 && (block.type === 'bullet' || block.type === 'todo' || block.type === 'numbered')) {
            commitBlocks(outdentBlock(blocksRef.current, path), `outdent ${block.id}`);
            return true;
        }
        const convertible = block.type === 'h1' ||
            block.type === 'h2' ||
            block.type === 'h3' ||
            block.type === 'bullet' ||
            block.type === 'todo' ||
            block.type === 'numbered' ||
            block.type === 'quote' ||
            block.type === 'toggle' ||
            block.type === 'callout';
        if (convertible) {
            convertToParagraph(block.id);
            return true;
        }
        return mergeWithPrevious(block);
    };
    const adjacentTextBlock = (blockId, direction) => {
        const path = findBlockPath(blocksRef.current, blockId);
        if (!path)
            return null;
        return adjacentTextBlockInTree(blocksRef.current, path, direction)?.block ?? null;
    };
    const resolveMenu = (block, value) => {
        if (turnIntoBlockId === block.id && isTextBlock(block.type)) {
            return { blockId: block.id, query: '', fromButton: true, options: BLOCK_COMMANDS };
        }
        if (slashSuppressed || focusedBlockId !== block.id || !acceptsSlashMenu(block.type))
            return null;
        const command = getSlashCommand(value);
        if (!command)
            return null;
        return {
            blockId: block.id,
            query: command.query,
            fromButton: false,
            options: filterBlockCommands(command.query),
        };
    };
    const activateMenuEntry = (block, menu, index) => {
        const entries = entriesFor(menu);
        const entry = entries[Math.min(index, entries.length - 1)];
        if (!entry)
            return;
        if (entry.kind === 'delete') {
            handleDeleteBlock(block.id);
            return;
        }
        void finishSpecialBlockType(block.id, entry.command.type, !menu.fromButton);
    };
    const handleBlockKeyDown = (event, block) => {
        if (event.nativeEvent.isComposing)
            return;
        const live = findBlockById(blocksRef.current, block.id) ?? block;
        const value = event.currentTarget instanceof HTMLDivElement
            ? richRefs.current[block.id]?.value() ?? live.content
            : event.currentTarget.value;
        const liveMenu = resolveMenu(live, value);
        const entries = liveMenu ? entriesFor(liveMenu) : [];
        if (entries.length > 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setSlashIndex((index) => {
                const current = Math.min(index, entries.length - 1);
                return event.key === 'ArrowDown'
                    ? (current + 1) % entries.length
                    : (current - 1 + entries.length) % entries.length;
            });
            return;
        }
        if (entries.length > 0 && (event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && liveMenu) {
            event.preventDefault();
            activateMenuEntry(block, liveMenu, slashIndex);
            return;
        }
        if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !liveMenu) {
            event.preventDefault();
            const path = findBlockPath(blocksRef.current, block.id);
            if (!path)
                return;
            const next = event.shiftKey
                ? outdentBlock(blocksRef.current, path)
                : indentBlock(blocksRef.current, path);
            commitBlocks(next, `indent ${block.id}`);
            return;
        }
        if (event.key === 'Escape' && (liveMenu || turnIntoBlockId === block.id)) {
            event.preventDefault();
            event.stopPropagation();
            setTurnIntoBlockId(null);
            suppressSlash(block.id);
            return;
        }
        // The grip menu selects the block. Delete (and the Mac key labeled Delete,
        // which reports as Backspace) removes it instead of editing its text.
        if (liveMenu?.fromButton &&
            (event.key === 'Delete' || event.key === 'Backspace') &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.altKey) {
            event.preventDefault();
            handleDeleteBlock(block.id);
            return;
        }
        const multiline = block.type === 'paragraph' || block.type === 'quote' || block.type === 'callout' || block.type === 'code';
        if (event.key === 'Enter' && !(event.shiftKey && multiline)) {
            if (block.type === 'code') {
                if (value.length === 0) {
                    event.preventDefault();
                    convertToParagraph(block.id);
                }
                return;
            }
            event.preventDefault();
            const path = findBlockPath(blocksRef.current, block.id);
            if (!path)
                return;
            const rich = richRefs.current[block.id];
            const { start, end } = event.currentTarget instanceof HTMLDivElement
                ? { start: rich?.selectionStart() ?? value.length, end: rich?.selectionEnd() ?? value.length }
                : {
                    start: event.currentTarget.selectionStart ?? value.length,
                    end: event.currentTarget.selectionEnd ?? value.length,
                };
            if (block.type === 'toggle' && value.length === 0) {
                const child = { id: createBlockId(), type: 'paragraph', content: '' };
                const next = mapBlockById(blocksRef.current, block.id, (b) => ({
                    ...b,
                    children: [...(b.children ?? []), child],
                }));
                commitBlocks(next, 'toggle child paragraph');
                focusBlock(child.id, 0);
                return;
            }
            if ((block.type === 'bullet' || block.type === 'todo' || block.type === 'numbered') && value.length === 0) {
                if (path.length > 1) {
                    commitBlocks(outdentBlock(blocksRef.current, path), `outdent ${block.id}`);
                }
                else {
                    convertToParagraph(block.id);
                }
                return;
            }
            if (block.type === 'toggle') {
                const child = { id: createBlockId(), type: 'paragraph', content: value.slice(end) };
                const next = mapBlockById(blocksRef.current, block.id, (b) => ({
                    ...b,
                    content: value.slice(0, start),
                    children: [...(b.children ?? []), child],
                }));
                commitBlocks(next, 'toggle child');
                focusBlock(child.id, 0);
                return;
            }
            const nextType = block.type === 'bullet' || block.type === 'todo' || block.type === 'numbered' ? block.type : 'paragraph';
            const newId = createBlockId();
            const after = path;
            const withSplit = mapBlockById(blocksRef.current, block.id, (b) => ({
                ...b,
                content: value.slice(0, start),
            }));
            const sibling = {
                id: newId,
                type: nextType,
                content: value.slice(end),
                checked: nextType === 'todo' ? false : undefined,
            };
            const next = renumberNumberedLists(insertSiblingAfter(withSplit, after, sibling));
            commitBlocks(next, `BlockNote insertBlock after ${block.id}`);
            focusBlock(newId, 0);
            return;
        }
        if (event.key === 'Backspace') {
            const rich = richRefs.current[block.id];
            const { start, end } = event.currentTarget instanceof HTMLDivElement
                ? { start: rich?.selectionStart() ?? 0, end: rich?.selectionEnd() ?? 0 }
                : {
                    start: event.currentTarget.selectionStart ?? 0,
                    end: event.currentTarget.selectionEnd ?? 0,
                };
            if (start === 0 && end === 0 && handleBackspaceAtStart(live)) {
                event.preventDefault();
            }
            return;
        }
        if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.shiftKey) {
            const el = event.currentTarget;
            const rich = richRefs.current[block.id];
            const start = el instanceof HTMLDivElement ? rich?.selectionStart() ?? 0 : el.selectionStart ?? 0;
            const end = el instanceof HTMLDivElement ? rich?.selectionEnd() ?? 0 : el.selectionEnd ?? 0;
            if (event.key === 'ArrowUp' && start === 0 && end === 0) {
                const prev = adjacentTextBlock(block.id, -1);
                if (prev) {
                    event.preventDefault();
                    focusBlock(prev.id, prev.content.length);
                }
            }
            if (event.key === 'ArrowDown' && start === end && start === value.length) {
                const next = adjacentTextBlock(block.id, 1);
                if (next) {
                    event.preventDefault();
                    focusBlock(next.id, 0);
                }
            }
        }
    };
    useLayoutEffect(() => {
        if (!autoFocusTitle || titleEnterBlockRef.current || titleEnterFocusId)
            return;
        const focusedId = focusedBlockIdRef.current;
        const focusedEl = focusedId ? inputRefs.current[focusedId] : null;
        if (focusedEl && document.activeElement === focusedEl)
            return;
        const el = titleRef.current;
        if (!el)
            return;
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
        onAutoFocusTitleRef.current?.();
    }, [autoFocusTitle, file.id, titleEnterFocusId]);
    useLayoutEffect(() => {
        const blockId = titleEnterFocusId || titleEnterBlockRef.current;
        if (!blockId || !blocksRef.current.some((block) => block.id === blockId))
            return;
        const el = inputRefs.current[blockId];
        // The node is missing until this commit. After that, a rename must not focus it again.
        if (el && document.activeElement !== el) {
            el.focus({ preventScroll: true });
            try {
                el.setSelectionRange(0, 0);
            }
            catch {
                // The field can reject a selection before its value is committed.
            }
        }
        const waitingForRename = titleEnterOriginRef.current != null && titleEnterOriginRef.current === file.id;
        if (!waitingForRename) {
            titleEnterBlockRef.current = null;
            titleEnterOriginRef.current = null;
            onTitleEnterFocusConsumed?.();
        }
    }, [titleEnterFocusId, file.id]);
    useEffect(() => {
        const focusedId = focusedBlockIdRef.current;
        const focusedEl = focusedId ? inputRefs.current[focusedId] : null;
        const keepCaret = Boolean(titleEnterFocusId || titleEnterBlockRef.current) ||
            Boolean(focusedId &&
                focusedEl &&
                document.activeElement === focusedEl &&
                blocksRef.current.some((block) => block.id === focusedId));
        if (keepCaret)
            return;
        setIconPickerOpen(false);
        setTurnIntoBlockId(null);
        setSlashSuppressed(false);
        setFocusedBlockId(null);
        focusedBlockIdRef.current = null;
        hoverLockedRef.current = false;
        setHoverLocked(false);
    }, [file.id]);
    useEffect(() => {
        undoStack.current = [];
        redoStack.current = [];
        typingMark.current = null;
        undoArmed.current = false;
        selectingRef.current = false;
        setTextMenu(null);
        setAddMenu(null);
        setPinnedChat(null);
    }, [file.id]);
    useLayoutEffect(() => {
        historyLock.current = false;
    });
    useLayoutEffect(() => {
        fitGrowingTextareas(inputRefs.current, [titleRef.current]);
    });
    useEffect(() => {
        const root = editorRootRef.current;
        if (!root)
            return;
        let width = root.clientWidth;
        const observer = new ResizeObserver(() => {
            const next = root.clientWidth;
            if (next === width)
                return;
            width = next;
            fitGrowingTextareas(inputRefs.current, [titleRef.current]);
        });
        observer.observe(root);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const root = editorRootRef.current;
        if (!root || !window.daedalus?.writeAsset)
            return;
        const onPaste = (event) => {
            const items = event.clipboardData?.items;
            if (!items)
                return;
            for (const item of items) {
                if (!item.type.startsWith('image/'))
                    continue;
                event.preventDefault();
                const file = item.getAsFile();
                if (!file)
                    return;
                void file.arrayBuffer().then((buf) => {
                    const ext = file.type.split('/')[1] || 'png';
                    void window.daedalus.writeAsset(`paste.${ext}`, new Uint8Array(buf)).then((rel) => {
                        if (!rel)
                            return;
                        const image = {
                            id: createBlockId(),
                            type: 'image',
                            content: '',
                            assetPath: rel,
                        };
                        const current = blocksRef.current;
                        const anchor = focusedBlockIdRef.current;
                        const next = anchor
                            ? insertAfterBlock(current, anchor, image)
                            : [...current, image];
                        commitBlocks(next, 'paste image');
                    });
                });
                break;
            }
        };
        root.addEventListener('paste', onPaste);
        return () => root.removeEventListener('paste', onPaste);
    }, [file.id]);
    useEffect(() => {
        const root = editorRootRef.current;
        if (!root)
            return;
        const onBeforeInput = (event) => historyApi.current.beforeInput(event);
        const onKeyDown = (event) => historyApi.current.keyDown(event);
        const ownsField = (target) => {
            if (!isEditableField(target))
                return false;
            if (isRichField(target))
                return true;
            if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement))
                return false;
            if (target === titleRef.current)
                return true;
            return Object.values(inputRefs.current).includes(target);
        };
        const hideMenu = () => setTextMenu((current) => (current ? null : current));
        const showFromField = () => {
            const scroller = root.querySelector('[data-note-scroll]');
            const active = document.activeElement;
            if (!ownsField(active)) {
                hideMenu();
                return;
            }
            const next = active instanceof HTMLDivElement
                ? richFieldMenuAnchor(active)
                : active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
                    ? fieldMenuAnchor(active)
                    : null;
            if (!next || !anchorInView(next, active, scroller)) {
                hideMenu();
                return;
            }
            menuTargetRef.current = active;
            menuRichRef.current = active instanceof HTMLDivElement ? richForTarget(active) : null;
            setTextMenu((current) => {
                if (current &&
                    current.left === next.left &&
                    current.top === next.top &&
                    current.bottom === next.bottom &&
                    current.text === next.text &&
                    current.start === next.start &&
                    current.end === next.end) {
                    return current;
                }
                return next;
            });
        };
        const onPointerDown = (event) => {
            if (event.button !== 0)
                return;
            const target = event.target;
            if (!(target instanceof Node))
                return;
            engagedRef.current = editorHost(target) === root;
            const inAddControl = target instanceof Element && Boolean(addControlRef.current?.contains(target));
            if (addMenuRef.current && !inAddControl)
                setAddMenu(null);
            if (target instanceof Element && target.closest('[data-selection-toolbar]'))
                return;
            if (root.contains(target))
                setPinnedChat(null);
            if (ownsField(target)) {
                selectingRef.current = true;
                hideMenu();
                return;
            }
            selectingRef.current = false;
            hideMenu();
        };
        const onPointerUp = (event) => {
            if (event.button !== 0 || !selectingRef.current)
                return;
            selectingRef.current = false;
            requestAnimationFrame(showFromField);
        };
        const onSelectionChange = () => {
            if (selectingRef.current)
                return;
            showFromField();
        };
        const onEscape = (event) => {
            if (event.key !== 'Escape')
                return;
            if (addMenuRef.current) {
                event.preventDefault();
                event.stopPropagation();
                setAddMenu(null);
                return;
            }
            if (!textMenuStateRef.current)
                return;
            const field = menuTargetRef.current;
            if (field && document.activeElement === field) {
                const rich = menuRichRef.current;
                const pos = fieldSelection(field, rich).end;
                setFieldSelection(field, pos, pos, rich);
            }
            setTextMenu(null);
        };
        const onScroll = () => {
            if (addMenuRef.current)
                setAddMenu(null);
            if (selectingRef.current)
                return;
            showFromField();
        };
        const scroller = root.querySelector('[data-note-scroll]');
        root.addEventListener('beforeinput', onBeforeInput, true);
        root.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('pointerup', onPointerUp, true);
        document.addEventListener('selectionchange', onSelectionChange);
        window.addEventListener('keydown', onEscape);
        window.addEventListener('resize', onScroll);
        scroller?.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            root.removeEventListener('beforeinput', onBeforeInput, true);
            root.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('pointerup', onPointerUp, true);
            document.removeEventListener('selectionchange', onSelectionChange);
            window.removeEventListener('keydown', onEscape);
            window.removeEventListener('resize', onScroll);
            scroller?.removeEventListener('scroll', onScroll);
        };
    }, []);
    useEffect(() => {
        const onKey = (event) => {
            if (event.repeat || event.shiftKey || event.altKey)
                return;
            if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l')
                return;
            const root = editorRootRef.current;
            if (!root || !onAddNoteToChatRef.current)
                return;
            if (selectionOwnedRef.current())
                return;
            const active = document.activeElement;
            const focusedHere = editorHost(active) === root;
            if (!focusedHere && !engagedRef.current)
                return;
            const typingElsewhere = !focusedHere &&
                (active instanceof HTMLTextAreaElement ||
                    active instanceof HTMLInputElement ||
                    (active instanceof HTMLElement && active.isContentEditable));
            if (typingElsewhere)
                return;
            event.preventDefault();
            event.stopPropagation();
            setAddMenu(null);
            addWholeNoteRef.current();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, []);
    useEffect(() => {
        const onMove = (event) => {
            const prev = pointerRef.current;
            pointerRef.current = { x: event.clientX, y: event.clientY };
            if (!hoverLockedRef.current || !prev)
                return;
            if (prev.x === event.clientX && prev.y === event.clientY)
                return;
            hoverLockedRef.current = false;
            setHoverLocked(false);
        };
        window.addEventListener('mousemove', onMove);
        return () => window.removeEventListener('mousemove', onMove);
    }, []);
    useEffect(() => {
        if (!focusedBlockId)
            return;
        const block = blocks.find((item) => item.id === focusedBlockId);
        if (!block || !getSlashCommand(block.content))
            setSlashSuppressed(false);
    }, [blocks, focusedBlockId]);
    useEffect(() => {
        if (!iconPickerOpen)
            return;
        const onPointerDown = (event) => {
            if (!iconAnchorRef.current?.contains(event.target)) {
                setIconPickerOpen(false);
            }
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape')
                setIconPickerOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [iconPickerOpen]);
    const rememberIcon = (emoji) => {
        setRecentIcons((prev) => [emoji, ...prev.filter((item) => item !== emoji)].slice(0, 16));
    };
    const handleSelectIcon = (emoji, keepOpen = false) => {
        onUpdateIcon(file.id, emoji);
        rememberIcon(emoji);
        if (!keepOpen)
            setIconPickerOpen(false);
    };
    const commitTitle = (value) => {
        const trimmed = value.trim();
        if (!trimmed && isPlaceholderNoteName(file.name))
            return;
        const next = `${trimmed || 'New note'}.md`;
        if (next !== file.name)
            onUpdateTitle(file.id, next);
    };
    const handleTitleKeyDown = (event) => {
        if (event.nativeEvent.isComposing)
            return;
        if (event.key !== 'Enter')
            return;
        // The title wraps on its own. Enter still opens the page body, and never inserts a break.
        event.preventDefault();
        if (event.shiftKey)
            return;
        const block = {
            id: createBlockId(),
            type: 'paragraph',
            content: '',
        };
        titleEnterBlockRef.current = block.id;
        const trimmedTitle = titleDraft.trim();
        const nextName = `${trimmedTitle || 'New note'}.md`;
        const willRename = !(!trimmedTitle && isPlaceholderNoteName(file.name)) && nextName !== file.name;
        titleEnterOriginRef.current = willRename ? file.id : null;
        onTitleEnterFocus?.(file.id, block.id);
        commitBlocks([block, ...blocksRef.current], 'BlockNote insertBlock at start');
        // Highlight now. The layout effect places the caret once, before paint.
        // focusBlock's timeout would focus this node again after the rename.
        rememberFocusedBlock(block.id, true);
    };
    const menuBlock = flattenBlocks(blocks).find((block) => block.id === (turnIntoBlockId ?? focusedBlockId)) ?? null;
    const menu = menuBlock ? resolveMenu(menuBlock, menuBlock.content) : null;
    const menuEntries = menu ? entriesFor(menu) : [];
    const menuKey = menu ? `${menu.blockId}:${menu.query}:${menu.fromButton}` : '';
    if (menuKeyRef.current !== menuKey) {
        menuKeyRef.current = menuKey;
        if (slashIndex !== 0)
            setSlashIndex(0);
    }
    const highlighted = menuEntries.length ? Math.min(slashIndex, menuEntries.length - 1) : 0;
    useEffect(() => {
        if (!menuKey)
            return;
        const onPointerDown = (event) => {
            const target = event.target;
            if (menuAnchorRef.current?.contains(target) || menuRef.current?.contains(target))
                return;
            setTurnIntoBlockId(null);
            suppressSlash(focusedBlockIdRef.current);
        };
        document.addEventListener('mousedown', onPointerDown);
        return () => document.removeEventListener('mousedown', onPointerDown);
    }, [menuKey]);
    const bindRichField = (block) => ({
        ref: (el) => {
            richRefs.current[block.id] = el;
        },
        value: block.content,
        onChange: (value) => handleBlockChange(block.id, value),
        onKeyDown: (event) => handleBlockKeyDown(event, block),
        onFocus: () => handleBlockFocus(block.id),
        onBlur: () => handleBlockBlur(block.id),
    });
    const bindField = (block) => ({
        ref: (el) => {
            inputRefs.current[block.id] = el;
        },
        value: block.content,
        onChange: (event) => handleBlockChange(block.id, event.target.value),
        onKeyDown: (event) => handleBlockKeyDown(event, block),
        onFocus: () => handleBlockFocus(block.id),
        onBlur: () => handleBlockBlur(block.id),
        'aria-expanded': menu?.blockId === block.id ? true : undefined,
        'aria-controls': menu?.blockId === block.id ? 'block-slash-menu' : undefined,
        'aria-autocomplete': 'list',
    });
    function renderBlockList(list) {
        return list.map((block) => {
            const activeBlock = block.id === focusedBlockId && block.type !== 'paperCard';
            return (_jsxs(React.Fragment, { children: [_jsxs("div", { ref: menu?.blockId === block.id ? menuAnchorRef : undefined, "data-block-id": block.id, "data-block-type": block.type, "data-active": activeBlock ? 'true' : undefined, className: `group relative rounded-lg ${block.type === 'paperCard'
                            ? ''
                            : `${activeBlock ? 'bg-zinc-100/70' : ''} ${hoverLocked ? '' : 'hover:bg-zinc-100/70'} ${block.color ? BLOCK_COLOR_CLASS[block.color] ?? '' : ''}`} ${menu?.blockId === block.id ? 'z-20' : ''} ${dropBeforeId === block.id ? 'ring-2 ring-indigo-300' : ''}`, onDragOver: (event) => {
                            if (!dragBlockId || dragBlockId === block.id)
                                return;
                            event.preventDefault();
                            setDropBeforeId(block.id);
                        }, onDrop: (event) => {
                            event.preventDefault();
                            if (!dragBlockId)
                                return;
                            const idx = blocks.findIndex((b) => b.id === block.id);
                            moveBlockToIndex(dragBlockId, idx);
                            setDragBlockId(null);
                            setDropBeforeId(null);
                        }, children: [block.type !== 'paperCard' && block.type !== 'referencesTable' && (_jsxs("div", { className: `${block.id === focusedBlockId
                                    ? 'opacity-100'
                                    : `opacity-0${hoverLocked ? '' : ' group-hover:opacity-100'}`} transition-opacity flex items-center gap-0.5 absolute -left-14 top-1.5 text-zinc-400`, children: [_jsx("button", { type: "button", onMouseDown: (event) => event.preventDefault(), onClick: () => handleAddBlockAfter(block.id), className: "p-1 hover:text-zinc-800 hover:bg-zinc-200/70 rounded cursor-pointer", title: "Insert block below", children: _jsx(Plus, { className: "w-3.5 h-3.5" }) }), _jsx("button", { type: "button", draggable: true, onMouseDown: (event) => event.preventDefault(), onDragStart: (event) => {
                                            event.dataTransfer.effectAllowed = 'move';
                                            event.dataTransfer.setData('text/plain', block.id);
                                            setDragBlockId(block.id);
                                        }, onDragEnd: () => {
                                            setDragBlockId(null);
                                            setDropBeforeId(null);
                                        }, onClick: () => {
                                            setSlashIndex(0);
                                            if (turnIntoBlockId === block.id) {
                                                setTurnIntoBlockId(null);
                                                return;
                                            }
                                            openingMenuForRef.current = block.id;
                                            setTurnIntoBlockId(block.id);
                                            focusBlock(block.id, block.content.length);
                                        }, className: "p-1 hover:text-zinc-800 hover:bg-zinc-200/70 rounded cursor-grab active:cursor-grabbing", title: "Drag to reorder, click to turn into", children: _jsx(GripVertical, { className: "w-3.5 h-3.5" }) })] })), _jsxs("div", { className: "px-2.5 py-1.5", children: [block.type === 'h1' && (_jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Heading 1", singleLine: true, className: "w-full bg-transparent text-xl font-bold text-zinc-900 focus:outline-none mt-2" }) })), block.type === 'h2' && (_jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Heading 2", singleLine: true, className: "w-full bg-transparent text-base font-semibold text-zinc-800 focus:outline-none mt-1" }) })), block.type === 'h3' && (_jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Heading 3", singleLine: true, className: "w-full bg-transparent text-sm font-semibold text-zinc-800 focus:outline-none" }) })), block.type === 'paragraph' && (_jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { value: block.content, placeholder: "Type '/' for commands", className: "w-full min-h-[1.5rem] bg-transparent text-sm text-zinc-700 leading-relaxed", onChange: (value) => handleBlockChange(block.id, value), onFocus: () => handleBlockFocus(block.id), onBlur: () => handleBlockBlur(block.id), onKeyDown: (event) => handleBlockKeyDown(event, block) }) })), block.type === 'numbered' && (_jsxs("div", { className: "flex items-start gap-2.5", children: [_jsxs("span", { className: "text-zinc-500 font-medium select-none mt-0.5 tabular-nums", children: [block.listIndex ?? 1, "."] }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, className: "min-w-0 flex-1", children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "List item", singleLine: true, className: "w-full bg-transparent text-sm text-zinc-700 focus:outline-none" }) })] })), block.type === 'quote' && (_jsx("div", { className: "border-l-2 border-zinc-300 pl-3", children: _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Quote", className: "w-full bg-transparent text-sm text-zinc-600 italic leading-relaxed" }) }) })), block.type === 'toggle' && (_jsx("div", { className: "space-y-1", children: _jsxs("div", { className: "flex items-start gap-2", children: [_jsx("button", { type: "button", onClick: () => commitBlocks(mapBlockById(blocks, block.id, (b) => ({
                                                        ...b,
                                                        toggleOpen: !b.toggleOpen,
                                                    })), 'toggle open'), className: "mt-0.5 text-zinc-500 cursor-pointer", children: _jsx(ChevronRight, { className: `w-4 h-4 transition-transform ${block.toggleOpen !== false ? 'rotate-90' : ''}` }) }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, className: "min-w-0 flex-1", children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Toggle", singleLine: true, className: "w-full bg-transparent text-sm font-medium text-zinc-800 focus:outline-none" }) })] }) })), block.type === 'divider' && _jsx("hr", { className: "border-zinc-200" }), block.type === 'page' && (_jsxs("div", { className: "space-y-2", children: [_jsxs("div", { className: "flex w-full items-center gap-1", children: [_jsxs("button", { type: "button", onClick: () => setExpandedSubpageId((current) => current === block.id ? null : block.id), className: "inline-flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 cursor-pointer", children: [_jsx(FileText, { className: "h-4 w-4 shrink-0" }), _jsx("span", { className: "truncate text-left", children: block.content || 'Untitled subpage' })] }), _jsx("button", { type: "button", title: "Open in tab", onClick: () => block.linkTargetId && onOpenLinkedFile?.(block.linkTargetId, 'note'), className: "rounded-lg border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50 cursor-pointer", children: _jsx(ExternalLink, { className: "h-4 w-4" }) })] }), expandedSubpageId === block.id && block.linkTargetId ? (_jsx("div", { className: "rounded-xl border border-zinc-200 bg-white p-2", children: (() => {
                                                    const child = vaultNotes.find((n) => n.id === block.linkTargetId);
                                                    if (!child) {
                                                        return (_jsx("p", { className: "text-sm text-zinc-500 px-2 py-4", children: "Subpage not found." }));
                                                    }
                                                    return (_jsx(BlockNoteEditor, { embedded: true, file: child, vaultNotes: vaultNotes, onUpdateBlocks: onUpdateBlocks, onUpdateTitle: onUpdateTitle, onUpdateIcon: onUpdateIcon, onOpenLinkedFile: onOpenLinkedFile, onCreateChildPage: onCreateChildPage }));
                                                })() })) : null] })), block.type === 'image' && block.assetPath && (_jsxs("button", { className: "group/image relative w-full text-left rounded-xl border border-zinc-200 bg-zinc-50 p-2", onMouseDown: (event) => event.preventDefault(), type: "button", children: [_jsx(NoteImageBlock, { block: block, onResize: (width) => commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, imageWidth: width })), 'image width'), onAlign: (imageAlign) => commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, imageAlign })), 'image align') }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Caption", singleLine: true, className: "mt-2 w-full bg-transparent text-xs text-zinc-600 px-1" }) })] })), block.type === 'bookmark' && (_jsxs("a", { href: block.assetPath || block.content, target: "_blank", rel: "noreferrer", className: "flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50", children: [_jsx(Bookmark, { className: "h-4 w-4" }), block.content || block.assetPath] })), block.type === 'table' && (_jsxs("div", { className: "note-table-wrap group/table rounded-xl border border-zinc-200", children: [_jsxs("div", { className: "flex gap-1 border-b border-zinc-100 p-1 opacity-0 group-hover/table:opacity-100", children: [_jsxs("button", { type: "button", className: "rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer", onClick: () => {
                                                            const cells = block.tableCells ?? [['', '']];
                                                            const cols = cells[0]?.length ?? 2;
                                                            const next = [...cells, Array(cols).fill('')];
                                                            commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: next })), 'table add row');
                                                        }, children: [_jsx(PlusCircle, { className: "inline h-3.5 w-3.5" }), " Row"] }), _jsxs("button", { type: "button", className: "rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer", onClick: () => {
                                                            const cells = (block.tableCells ?? [['', '']]).map((row) => [...row, '']);
                                                            commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })), 'table add col');
                                                        }, children: [_jsx(PlusCircle, { className: "inline h-3.5 w-3.5" }), " Col"] })] }), _jsxs("table", { className: "note-table text-sm text-zinc-800", children: [_jsxs("colgroup", { children: [tableColumnWidths(block.tableCells ?? [['', '']]).map((width, index) => (_jsx("col", { style: { width } }, index))), _jsx("col", { className: "note-table-actions" })] }), _jsx("tbody", { children: (block.tableCells ?? [['', '']]).map((row, rowIndex) => (_jsxs("tr", { className: "border-t border-zinc-100 first:border-t-0 group/row", children: [row.map((cell, cellIndex) => (_jsx("td", { className: "border-l border-zinc-100 p-1 align-top first:border-l-0", children: _jsx(TableCellEditor, { value: cell, onChange: (nextValue) => {
                                                                            const cells = (block.tableCells ?? [['', '']]).map((r, ri) => ri === rowIndex
                                                                                ? r.map((c, ci) => (ci === cellIndex ? nextValue : c))
                                                                                : r);
                                                                            commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })), 'table edit');
                                                                        } }) }, cellIndex))), _jsx("td", { className: "w-6 p-0 align-middle", children: _jsx("button", { type: "button", title: "Delete row", className: "opacity-0 group-hover/row:opacity-100 p-1 text-zinc-400 hover:text-rose-600 cursor-pointer", onClick: () => {
                                                                            const cells = (block.tableCells ?? []).filter((_, ri) => ri !== rowIndex);
                                                                            if (cells.length === 0)
                                                                                return;
                                                                            commitBlocks(mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })), 'table delete row');
                                                                        }, children: _jsx(MinusCircle, { className: "h-3.5 w-3.5" }) }) })] }, rowIndex))) })] })] })), block.type === 'columnList' && (_jsx("div", { className: "grid grid-cols-2 gap-3", children: (block.children ?? []).map((column) => (_jsx("div", { className: "rounded-xl border border-zinc-200 p-2 min-h-[80px]", children: (column.children ?? []).map((child) => (_jsx("p", { className: "text-sm text-zinc-700", children: child.content }, child.id))) }, column.id))) })), block.type === 'bullet' && (_jsxs("div", { className: "flex items-start gap-2.5", children: [_jsx("span", { className: "text-indigo-600 font-bold select-none mt-0.5", children: "\u2022" }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, className: "min-w-0 flex-1", children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "List item", singleLine: true, className: "w-full bg-transparent text-sm text-zinc-700 focus:outline-none" }) })] })), block.type === 'todo' && (_jsxs("div", { className: "flex items-start gap-2.5", children: [_jsx("button", { type: "button", onMouseDown: (event) => event.preventDefault(), onClick: () => handleToggleTodo(block.id), className: "mt-0.5 text-indigo-600 hover:text-indigo-500 cursor-pointer shrink-0", children: block.checked ? (_jsx(CheckSquare, { className: "w-4 h-4 text-emerald-600" })) : (_jsx(Square, { className: "w-4 h-4 text-zinc-400" })) }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, className: "min-w-0 flex-1", children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "To-do", singleLine: true, className: `w-full bg-transparent text-sm focus:outline-none ${block.checked ? 'line-through text-zinc-400' : 'text-zinc-800'}` }) })] })), block.type === 'callout' && (_jsxs("div", { className: "flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200/80", children: [_jsx("span", { className: "text-lg select-none", children: block.calloutIcon || '💡' }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, className: "min-w-0 flex-1", children: _jsx(RichTextField, { ref: bindRichField(block).ref, value: block.content, onChange: bindRichField(block).onChange, onFocus: bindRichField(block).onFocus, onBlur: bindRichField(block).onBlur, onKeyDown: bindRichField(block).onKeyDown, placeholder: "Callout", className: "w-full bg-transparent text-sm text-indigo-950 leading-relaxed" }) })] })), block.type === 'paperCard' && (_jsxs("article", { className: "rounded-xl border border-zinc-200 bg-gradient-to-br from-zinc-50 to-white p-4 shadow-2xs space-y-3", children: [_jsxs("div", { className: "space-y-1", children: [_jsx("div", { className: "text-[10px] font-semibold uppercase tracking-wide text-teal-800/80", children: "Paper" }), _jsx("h3", { className: "text-base font-semibold text-zinc-900 leading-snug", children: block.paperTitle || 'Untitled source' }), _jsxs("p", { className: "text-[11px] text-zinc-500", children: [block.paperAuthors || '—', block.paperYear ? ` · ${block.paperYear}` : '', block.paperUrl && block.paperUrl.startsWith('http') ? (_jsxs(_Fragment, { children: [' · ', _jsx("a", { href: block.paperUrl, className: "text-indigo-700 hover:underline", target: "_blank", rel: "noreferrer", children: "Link" })] })) : null] })] }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx("textarea", { ref: (el) => {
                                                        inputRefs.current[block.id] = el;
                                                    }, rows: Math.max(3, Math.ceil(block.content.length / 72)), value: block.content, onChange: (e) => handleBlockChange(block.id, e.target.value), onFocus: () => handleBlockFocus(block.id), onBlur: () => handleBlockBlur(block.id), placeholder: "How this paper relates to your research question\u2026", className: "w-full bg-white/80 text-sm text-zinc-800 leading-relaxed resize-none rounded-lg border border-zinc-200/90 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-teal-500/30" }) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsxs("button", { type: "button", onClick: () => onChatWithPaper?.(file.id, block), className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer", children: [_jsx(MessageSquare, { className: "w-3.5 h-3.5 text-indigo-600" }), "Chat with paper"] }), _jsxs("button", { type: "button", onClick: () => onSaveClaimFromPaper?.(file.id, block), className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer", children: [_jsx(BookmarkPlus, { className: "w-3.5 h-3.5" }), "Save claim to References"] })] })] })), block.type === 'pageLink' && (_jsxs("button", { type: "button", onClick: () => block.linkTargetId &&
                                            onOpenLinkedFile?.(block.linkTargetId, block.linkKind ?? 'note'), className: "inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 cursor-pointer", children: [block.linkKind === 'chat' ? (_jsx(MessageSquare, { className: "h-3.5 w-3.5" })) : (_jsx(FileText, { className: "h-3.5 w-3.5" })), block.content || 'Open linked page'] })), block.type === 'referencesTable' && (_jsx(ReferencesTable, { records: block.records ?? [], onChange: (next, detail) => {
                                            const updated = blocks.map((b) => b.id === block.id ? { ...b, records: next } : b);
                                            commitBlocks(updated, detail);
                                        } })), block.type === 'code' && (_jsxs("div", { className: "rounded-xl bg-zinc-50 border border-zinc-200/90 p-3 font-mono text-xs shadow-2xs", children: [_jsxs("div", { className: "flex items-center justify-between text-[10px] text-zinc-500 pb-1.5 mb-1.5 border-b border-zinc-200", children: [_jsx("span", { className: "font-semibold text-zinc-600", children: block.language || 'json' }), _jsx("span", { children: "BlockNote Code Block" })] }), _jsx(NoteField, { fieldKey: block.id, value: block.content, pin: pinnedChat, resolveField: resolveField, children: _jsx("textarea", { ...bindField(block), "data-grow": "true", rows: 2, spellCheck: false, className: "w-full min-h-[calc(2*1.625*1em)] bg-transparent text-emerald-800 focus:outline-none resize-none overflow-hidden leading-relaxed" }) })] }))] })] }), block.children?.length &&
                        (block.type !== 'toggle' || block.toggleOpen !== false) ? (_jsx("div", { className: "ml-5 space-y-1.5 border-l border-zinc-100 pl-2", children: renderBlockList(block.children) })) : null] }, block.id));
        });
    }
    return (_jsxs("div", { ref: editorRootRef, "data-note-editor": "true", className: "relative flex flex-col h-full bg-white text-zinc-900 select-text", children: [!embedded && (onAddNoteToChat || onToggleFavorite || file.updatedAt) && (_jsxs("div", { className: "relative z-20 flex shrink-0 items-center gap-1.5 border-b border-zinc-200 px-3 py-1.5", children: [file.updatedAt ? (_jsxs("span", { className: "min-w-0 truncate text-[11px] text-zinc-400", children: ["Edited ", file.updatedAt] })) : null, _jsxs("div", { className: "ml-auto flex items-center gap-1.5", children: [onAddNoteToChat && (_jsxs("div", { ref: addControlRef, className: "relative shrink-0", children: [_jsxs("div", { className: "flex items-center overflow-hidden rounded-md border border-zinc-200", children: [_jsx("button", { type: "button", onClick: () => {
                                                    setAddMenu(null);
                                                    addWholeNoteRef.current();
                                                }, title: `Add this note to chat (${modShortcut('L')})`, className: "h-7 px-2.5 text-[12px] text-zinc-700 hover:bg-zinc-100 cursor-pointer", children: "Add to Chat" }), _jsx("button", { type: "button", "aria-label": "Choose what to add to chat", "aria-haspopup": "menu", "aria-expanded": addMenu != null, onMouseDown: (event) => event.preventDefault(), onClick: () => {
                                                    if (addMenu) {
                                                        setAddMenu(null);
                                                        return;
                                                    }
                                                    setAddMenu(captureAddSelection());
                                                }, className: "flex h-7 w-6 items-center justify-center border-l border-zinc-200 text-zinc-600 hover:bg-zinc-100 cursor-pointer", children: _jsx(ChevronDown, { className: "h-3.5 w-3.5" }) })] }), addMenu && (_jsxs("div", { role: "menu", className: "absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg", children: [_jsxs("button", { type: "button", role: "menuitem", onClick: () => {
                                                    setAddMenu(null);
                                                    addWholeNoteRef.current();
                                                }, className: "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100 cursor-pointer", children: [_jsx("span", { children: "This note" }), !addMenu.selection && (_jsx("span", { className: "text-[11px] text-zinc-400", children: modShortcut('L') }))] }), addMenu.selection && (_jsxs("button", { type: "button", role: "menuitem", onClick: () => sendCapturedSelection(addMenu), className: "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100 cursor-pointer", children: [_jsx("span", { children: "Selection" }), _jsx("span", { className: "text-[11px] text-zinc-400", children: modShortcut('L') })] }))] }))] })), onToggleFavorite && (_jsx("button", { type: "button", onClick: onToggleFavorite, "aria-label": isFavorite ? 'Remove from favorites' : 'Add to favorites', title: isFavorite ? 'Remove from favorites' : 'Add to favorites', className: "inline-flex items-center rounded-md p-1 text-zinc-400 hover:bg-zinc-100 cursor-pointer", children: _jsx(Star, { className: `h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'}` }) }))] })] })), _jsx("div", { "data-note-scroll": "true", className: "flex min-h-0 flex-1 flex-col overflow-y-auto bg-white", onDragOver: (event) => {
                    if (event.dataTransfer.types.includes(CHAT_DROP_MIME))
                        event.preventDefault();
                }, onDrop: (event) => {
                    const raw = event.dataTransfer.getData(CHAT_DROP_MIME) ||
                        event.dataTransfer.getData('text/plain');
                    const payload = parseChatDropPayload(raw);
                    if (!payload)
                        return;
                    event.preventDefault();
                    const linkBlock = {
                        id: createBlockId(),
                        type: 'pageLink',
                        content: payload.name,
                        linkKind: payload.kind,
                        linkTargetId: payload.id,
                    };
                    commitBlocks([...blocks, linkBlock], `Linked ${payload.kind} ${payload.name}`);
                }, children: _jsxs("div", { className: "flex w-full flex-1 flex-col", children: [_jsxs("div", { className: "mx-auto w-full min-w-0 max-w-2xl px-8 pt-7", children: [!embedded && file.cover && (_jsx("div", { className: "relative -mx-8 mb-6 h-44 w-[calc(100%+4rem)] overflow-hidden rounded-xl bg-cover bg-center", style: {
                                        backgroundImage: file.cover.startsWith('gradient:')
                                            ? file.cover.replace(/^gradient:/, '')
                                            : `url("${file.cover}")`,
                                    }, children: onUpdateCover && (_jsx("button", { type: "button", onClick: () => onUpdateCover(''), className: "absolute right-3 top-3 rounded-md bg-black/40 px-2 py-1 text-xs text-white hover:bg-black/55 cursor-pointer", children: "Remove cover" })) })), !embedded && !file.cover && onUpdateCover && (_jsxs("div", { className: "group/cover relative mb-4", children: [_jsx("button", { type: "button", onClick: async () => {
                                                const preset = 'gradient:linear-gradient(135deg,#e0e7ff,#fce7f3)';
                                                onUpdateCover(preset);
                                            }, className: "opacity-0 group-hover/cover:opacity-100 rounded-md px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 cursor-pointer", children: "Add cover" }), _jsx("button", { type: "button", onClick: async () => {
                                                if (!window.daedalus)
                                                    return;
                                                const rel = (await window.daedalus.copyAsset());
                                                if (rel)
                                                    onUpdateCover(rel);
                                            }, className: "ml-2 opacity-0 group-hover/cover:opacity-100 rounded-md px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 cursor-pointer", children: "Upload image" })] })), !embedded && breadcrumbNotes.length > 0 && (_jsx("div", { className: "mb-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500", children: breadcrumbNotes.map((crumb, index) => (_jsxs(React.Fragment, { children: [index > 0 && _jsx("span", { children: "/" }), _jsx("button", { type: "button", onClick: () => onOpenBreadcrumb?.(crumb.id), className: "hover:text-zinc-800 cursor-pointer", children: crumb.name.replace(/\.md$/i, '') })] }, crumb.id))) })), _jsxs("div", { ref: iconAnchorRef, className: "group/title relative mb-8", children: [_jsxs("div", { className: "relative", children: [file.icon ? (_jsx("button", { type: "button", onClick: () => setIconPickerOpen((open) => !open), "aria-label": "Change icon", "aria-expanded": iconPickerOpen, title: "Change icon", className: `mb-3 block rounded-xl px-1 text-[68px] leading-none cursor-pointer ${iconPickerOpen ? 'bg-zinc-100' : 'hover:bg-zinc-100'}`, children: file.icon })) : (_jsxs("button", { type: "button", onClick: () => setIconPickerOpen(true), "aria-label": "Add icon", "aria-expanded": iconPickerOpen, className: `mb-2 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer ${iconPickerOpen
                                                        ? 'pointer-events-auto opacity-100'
                                                        : 'pointer-events-none opacity-0 group-hover/title:pointer-events-auto group-hover/title:opacity-100'}`, children: [_jsx(Smile, { className: "h-4 w-4" }), "Add icon"] })), iconPickerOpen && (_jsx(EmojiPicker, { current: file.icon, recent: recentIcons, onSelect: handleSelectIcon, onRemove: file.icon
                                                        ? () => {
                                                            onUpdateIcon(file.id, '');
                                                            setIconPickerOpen(false);
                                                        }
                                                        : undefined }))] }), _jsx(NoteField, { fieldKey: "title", value: titleDraft, pin: pinnedChat, resolveField: resolveField, children: _jsx("textarea", { ref: titleRef, rows: 1, "data-grow": "true", value: titleDraft, autoFocus: autoFocusTitle && !titleEnterFocusId, onChange: (e) => {
                                                    noteHistory('coalesce', 'type:title');
                                                    setTitleDraft(singleLineTitle(e.target.value));
                                                    if (pinnedChatRef.current?.fieldKey === 'title')
                                                        setPinnedChat(null);
                                                }, onBlur: () => commitTitle(titleDraft), onKeyDown: handleTitleKeyDown, className: "block w-full min-w-0 resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent text-[40px] font-bold leading-[1.2] tracking-tight text-zinc-900 focus:outline-none placeholder:text-zinc-300", placeholder: "New note" }) })] }), _jsxs("div", { className: "space-y-1.5", children: [renderBlockList(blocks), menu && menuBlock && (_jsx(SlashMenu, { anchorRef: menuAnchorRef, menuRef: menuRef, entries: menuEntries, highlighted: highlighted, title: menu.fromButton ? 'Turn into' : menu.query ? 'Commands' : 'Basic blocks', onHighlight: setSlashIndex, onSelect: (index) => activateMenuEntry(menuBlock, menu, index) }))] })] }), _jsx("div", { className: "min-h-[30vh] flex-1 cursor-text", "aria-hidden": "true", onMouseDown: (event) => {
                                if (event.button !== 0)
                                    return;
                                event.preventDefault();
                                focusOrCreateTrailingBlock();
                            } })] }) }), textMenu && (_jsx(SelectionToolbar, { anchor: { left: textMenu.left, top: textMenu.top, bottom: textMenu.bottom }, actions: [
                    ...(onSendToChat
                        ? [
                            {
                                label: 'Add to Chat',
                                shortcut: modShortcut('L'),
                                onClick: sendToChatFromMenu,
                            },
                        ]
                        : []),
                    { label: 'Copy', shortcut: modShortcut('C'), onClick: copyFromMenu },
                    { label: 'Cut', shortcut: modShortcut('X'), onClick: cutFromMenu },
                    {
                        label: 'Bold',
                        shortcut: modShortcut('B'),
                        onClick: () => wrapSelectionWith('**'),
                    },
                    {
                        label: 'Italic',
                        shortcut: modShortcut('I'),
                        onClick: () => wrapSelectionWith('*'),
                    },
                    {
                        label: 'Strikethrough',
                        onClick: () => wrapSelectionWith('~~'),
                    },
                    {
                        label: 'Code',
                        onClick: () => wrapSelectionWith('`'),
                    },
                    {
                        label: 'Link',
                        shortcut: modShortcut('K'),
                        onClick: () => {
                            const url = window.prompt('URL');
                            if (!url)
                                return;
                            wrapSelectionWith('[', `](${url})`);
                        },
                    },
                ] }))] }));
};
function NoteImageBlock({ block, onResize, onAlign, }) {
    const width = block.imageWidth ?? undefined;
    const align = block.imageAlign ?? 'left';
    const wrap = align === 'full'
        ? 'w-full'
        : align === 'center'
            ? 'mx-auto block'
            : 'block';
    return (_jsxs("div", { className: "relative", children: [_jsxs("div", { className: "mb-1 flex gap-1 opacity-0 group-hover/image:opacity-100", children: [_jsx("button", { type: "button", className: "rounded p-1 hover:bg-zinc-200 cursor-pointer", onClick: () => onAlign('left'), children: _jsx(AlignLeft, { className: "h-3.5 w-3.5" }) }), _jsx("button", { type: "button", className: "rounded p-1 hover:bg-zinc-200 cursor-pointer", onClick: () => onAlign('center'), children: _jsx(AlignCenter, { className: "h-3.5 w-3.5" }) }), _jsx("button", { type: "button", className: "rounded p-1 hover:bg-zinc-200 cursor-pointer", onClick: () => onAlign('full'), children: _jsx(Maximize2, { className: "h-3.5 w-3.5" }) })] }), _jsxs("div", { className: `relative inline-block max-w-full ${wrap}`, style: width ? { width } : undefined, children: [block.assetPath ? _jsx(AssetImage, { assetPath: block.assetPath, alt: block.content || 'image' }) : null, _jsx("button", { type: "button", "aria-label": "Resize image", className: "absolute bottom-1 right-1 h-4 w-4 cursor-ew-resize rounded bg-white/80 border border-zinc-200 opacity-0 group-hover/image:opacity-100", onMouseDown: (event) => {
                            event.preventDefault();
                            const startX = event.clientX;
                            const startW = width ?? 320;
                            const onMove = (move) => onResize(Math.max(120, startW + (move.clientX - startX)));
                            const onUp = () => {
                                window.removeEventListener('mousemove', onMove);
                                window.removeEventListener('mouseup', onUp);
                            };
                            window.addEventListener('mousemove', onMove);
                            window.addEventListener('mouseup', onUp);
                        } })] })] }));
}
function AssetImage({ assetPath, alt }) {
    const [src, setSrc] = useState(null);
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            if (!window.daedalus?.readAsset)
                return;
            try {
                const bytes = (await window.daedalus.readAsset(assetPath));
                const blob = new Blob([bytes]);
                const url = URL.createObjectURL(blob);
                if (!cancelled)
                    setSrc(url);
            }
            catch {
                if (!cancelled)
                    setSrc(null);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [assetPath]);
    if (!src)
        return _jsx("div", { className: "text-xs text-zinc-400 p-4", children: "Loading image\u2026" });
    return _jsx("img", { src: src, alt: alt, className: "max-h-80 w-full object-contain" });
}
