/** Spec-aligned note editor (slash menu, paper cards, references table). Persisted as Markdown via the main process. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { noteBlocksMatch, noteChatDocument, noteSelectionLineRange } from '@shared/markdown';
import {
  adjacentTextBlockInTree,
  deleteBlockById,
  findBlockById,
  findBlockPath,
  flattenBlocks,
  indentBlock,
  insertAfterBlock,
  insertSiblingAfter,
  mapBlockById,
  normalizeLegacyDepth,
  outdentBlock,
  renumberNumberedLists,
} from '@shared/noteBlockTree';
import { CHAT_DROP_MIME, parseChatDropPayload } from '@shared/types';
import { createPortal } from 'react-dom';
import {
  Plus,
  Trash2,
  CheckSquare,
  Square,
  Type,
  Heading1,
  Heading2,
  Heading3,
  List,
  Code,
  AlertCircle,
  GripVertical,
  MessageSquare,
  BookmarkPlus,
  Smile,
  Star,
  Minus,
  Image as ImageIcon,
  Link,
  Quote,
  ListOrdered,
  ChevronRight,
  Table,
  Columns2,
  File as FileIcon,
  Bookmark,
  FileText,
  ExternalLink,
  AlignCenter,
  AlignLeft,
  Maximize2,
  PlusCircle,
  MinusCircle,
} from 'lucide-react';
import {
  companionDirRel,
  isGeneratedNoteTitle,
  noteDisplayTitle,
  noteEditorTitle,
  noteRelPath,
} from '@shared/notePages';
import { RichTextField, RichTextFieldHandle, getRichSelectionOffsets } from './RichTextField';
import {
  fieldSelection,
  fieldValue,
  focusField,
  isEditableField,
  isRichField,
  setFieldSelection,
  type EditableField,
} from './noteEditorFields';
import { BlockType, ChatSelectionRef, NoteBlock, ReferenceRecord, WorkspaceFile } from '@shared/types';
import { ReferencesTable } from './ReferencesTable';
import { EmojiPicker } from './EmojiPicker';
import { modShortcut, rangeAnchor, SelectionToolbar } from './SelectionToolbar';
import { NoteBlockNoteCanvas } from '../noteEditor/NoteBlockNoteCanvas';

interface BlockNoteEditorProps {
  file: WorkspaceFile;
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  onUpdateTitle: (fileId: string, newTitle: string) => void;
  onUpdateIcon: (fileId: string, icon: string) => void;
  onChatWithPaper?: (noteFileId: string, block: NoteBlock) => void;
  onSaveClaimFromPaper?: (noteFileId: string, block: NoteBlock) => void;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat' | 'file') => void;
  /** Drop the highlighted passage into the chat beside this note. */
  onSendToChat?: (selection: ChatSelectionRef, options?: { newChat?: boolean }) => void;
  /** Attach this note from the keyboard shortcut. */
  onAddNoteToChat?: (payload: { text: string; title: string }) => void;
  /** Place the caret in the title. Set for a note the user just created. */
  autoFocusTitle?: boolean;
  onAutoFocusTitle?: () => void;
  /** Block created by Enter in the title. Survives the rename that saves a new note. */
  titleEnterFocusId?: string | null;
  onTitleEnterFocus?: (fileId: string, blockId: string) => void;
  onTitleEnterFocusConsumed?: () => void;
  breadcrumbNotes?: WorkspaceFile[];
  onOpenBreadcrumb?: (fileId: string) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onUpdateCover?: (cover: string) => void;
  onCreateChildPage?: (parentFileId: string, title: string) => Promise<string | null>;
  vaultNotes?: WorkspaceFile[];
  /** Inline subpage: no cover, compact chrome. */
  embedded?: boolean;
}

type BlockCommand = {
  type: BlockType;
  label: string;
  desc: string;
  keywords: string[];
  icon: React.ReactNode;
};

const BLOCK_COMMANDS: BlockCommand[] = [
  { type: 'paragraph', label: 'Text', desc: 'Plain text', keywords: ['paragraph', 'text', 'plain'], icon: <Type className="w-4 h-4" /> },
  { type: 'h1', label: 'Heading 1', desc: 'Large heading', keywords: ['h1', 'heading', 'title', 'large'], icon: <Heading1 className="w-4 h-4" /> },
  { type: 'h2', label: 'Heading 2', desc: 'Medium heading', keywords: ['h2', 'heading', 'subtitle'], icon: <Heading2 className="w-4 h-4" /> },
  { type: 'h3', label: 'Heading 3', desc: 'Small heading', keywords: ['h3', 'heading', 'small'], icon: <Heading3 className="w-4 h-4" /> },
  { type: 'bullet', label: 'Bulleted list', desc: 'A simple bulleted list', keywords: ['bullet', 'list', 'ul'], icon: <List className="w-4 h-4" /> },
  { type: 'todo', label: 'To-do list', desc: 'Track tasks with a checkbox', keywords: ['todo', 'task', 'check', 'checkbox'], icon: <CheckSquare className="w-4 h-4" /> },
  { type: 'callout', label: 'Callout', desc: 'Highlight an important note', keywords: ['callout', 'note', 'alert'], icon: <AlertCircle className="w-4 h-4" /> },
  { type: 'code', label: 'Code', desc: 'A snippet of code', keywords: ['code', 'snippet'], icon: <Code className="w-4 h-4" /> },
  { type: 'numbered', label: 'Numbered list', desc: 'A numbered list', keywords: ['numbered', 'ol', 'ordered'], icon: <ListOrdered className="w-4 h-4" /> },
  { type: 'toggle', label: 'Toggle list', desc: 'Toggles hide nested blocks', keywords: ['toggle', 'accordion'], icon: <ChevronRight className="w-4 h-4" /> },
  { type: 'quote', label: 'Quote', desc: 'Capture a quote', keywords: ['quote', 'blockquote'], icon: <Quote className="w-4 h-4" /> },
  { type: 'divider', label: 'Divider', desc: 'Visual divider', keywords: ['divider', 'hr', 'line'], icon: <Minus className="w-4 h-4" /> },
  { type: 'page', label: 'Subpage', desc: 'Create a child page', keywords: ['page', 'subpage', 'child'], icon: <FileText className="w-4 h-4" /> },
  { type: 'image', label: 'Image', desc: 'Upload an image', keywords: ['image', 'photo', 'picture'], icon: <ImageIcon className="w-4 h-4" /> },
  { type: 'bookmark', label: 'Bookmark', desc: 'Save a link preview', keywords: ['bookmark', 'embed', 'url'], icon: <Bookmark className="w-4 h-4" /> },
  { type: 'table', label: 'Table', desc: 'Simple table', keywords: ['table'], icon: <Table className="w-4 h-4" /> },
  { type: 'columnList', label: 'Columns', desc: '2-column layout', keywords: ['column', 'columns'], icon: <Columns2 className="w-4 h-4" /> },
];

type OpenMenu = {
  blockId: string;
  query: string;
  fromButton: boolean;
  options: BlockCommand[];
};

type MenuEntry =
  | { id: string; kind: 'type'; command: BlockCommand }
  | { id: 'delete'; kind: 'delete' };

function entriesFor(menu: OpenMenu): MenuEntry[] {
  const entries: MenuEntry[] = menu.options.map((command) => ({
    id: command.type,
    kind: 'type',
    command,
  }));
  if (menu.fromButton) entries.push({ id: 'delete', kind: 'delete' });
  return entries;
}

function createBlockId() {
  return `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isTextBlock(type: BlockType) {
  return (
    type === 'paragraph' ||
    type === 'h1' ||
    type === 'h2' ||
    type === 'h3' ||
    type === 'bullet' ||
    type === 'todo' ||
    type === 'callout' ||
    type === 'code' ||
    type === 'numbered' ||
    type === 'quote' ||
    type === 'toggle'
  );
}

const BLOCK_COLOR_CLASS: Record<string, string> = {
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

function applyMarkdownShortcut(value: string): { content: string; type?: BlockType } | null {
  if (value === '# ') return { content: '', type: 'h1' };
  if (value === '## ') return { content: '', type: 'h2' };
  if (value === '### ') return { content: '', type: 'h3' };
  if (value === '- ') return { content: '', type: 'bullet' };
  if (value === '1. ') return { content: '', type: 'numbered' };
  if (value === '[] ') return { content: '', type: 'todo' };
  if (value === '> ') return { content: '', type: 'quote' };
  if (value === '```') return { content: '', type: 'code' };
  return null;
}

function acceptsSlashMenu(type: BlockType) {
  return isTextBlock(type) && type !== 'code';
}

function getSlashCommand(content: string): { query: string; start: number } | null {
  const match = /(?:^|\s)\/([^\s]*)$/.exec(content);
  if (!match) return null;
  return { query: match[1], start: content.length - match[1].length - 1 };
}

function filterBlockCommands(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return BLOCK_COMMANDS;
  const ranked = BLOCK_COMMANDS.map((item, index) => {
    const fields = [item.label, item.type, ...item.keywords].map((field) => field.toLowerCase());
    const starts = fields.some(
      (field) => field.startsWith(q) || field.split(/\s+/).some((word) => word.startsWith(q))
    );
    const includes = fields.some((field) => field.includes(q));
    return { item, index, rank: starts ? 0 : includes ? 1 : 2 };
  }).filter((row) => row.rank < 2);
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((row) => row.item);
}

/** Match the textarea to the lines it actually wraps to. A character-count guess leaves a blank row under some one-line sentences. */
function fitGrowingTextarea(el: HTMLTextAreaElement) {
  // `height: auto` falls back to the rows attribute, so scrollHeight is the wrapped content rather than the previous pixel height.
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

/** Share of the table for each content column, from the longest cell, leaving room for the row action. */
function tableColumnWidths(rows: string[][]): string[] {
  const count = rows[0]?.length ?? 0;
  const weights = Array.from({ length: count }, (_, index) => {
    let longest = 8;
    for (const row of rows) longest = Math.max(longest, (row[index] ?? '').trim().length);
    return longest;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  return weights.map((weight) => `calc((100% - 1.75rem) * ${(weight / total).toFixed(4)})`);
}

/** A table cell that wraps inside the column and grows with its text. */
function TableCellEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const widthRef = useRef(-1);

  useLayoutEffect(() => {
    const el = ref.current;
    const cell = el?.parentElement;
    if (!el || !cell) return;
    const fit = () => {
      const width = cell.clientWidth;
      if (width === widthRef.current) return;
      widthRef.current = width;
      const scroller = el.closest('[data-note-scroll]');
      const scrollTop = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
      fitGrowingTextarea(el);
      if (scroller instanceof HTMLElement && scroller.scrollTop !== scrollTop) scroller.scrollTop = scrollTop;
    };
    widthRef.current = -1;
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(cell);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="note-table-cell"
    />
  );
}

function fitGrowingTextareas(
  fields: Record<string, HTMLTextAreaElement | HTMLInputElement | null>,
  extras: Array<HTMLTextAreaElement | null> = []
) {
  const growing = [...Object.values(fields), ...extras].filter(
    (el): el is HTMLTextAreaElement => el instanceof HTMLTextAreaElement && el.dataset.grow === 'true'
  );
  const scroller = growing[0]?.closest('[data-note-scroll]');
  const scrollTop = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
  for (const el of growing) fitGrowingTextarea(el);
  // Measuring sets height to auto for a moment. Put the note back so that collapse does not move the viewport.
  if (scroller instanceof HTMLElement && scroller.scrollTop !== scrollTop) scroller.scrollTop = scrollTop;
}

function stripSlashCommand(content: string) {
  const command = getSlashCommand(content);
  if (!command) return content;
  let next = content.slice(0, command.start);
  if (next.trim().length === 0) return '';
  if (next.endsWith(' ')) next = next.slice(0, -1);
  return next;
}

function nearestTextBlock(list: NoteBlock[], start: number) {
  for (let index = start; index >= 0; index -= 1) {
    if (isTextBlock(list[index].type)) return list[index];
  }
  for (let index = start + 1; index < list.length; index += 1) {
    if (isTextBlock(list[index].type)) return list[index];
  }
  return null;
}

function SlashMenu({
  anchorRef,
  menuRef,
  entries,
  highlighted,
  title,
  onHighlight,
  onSelect,
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  menuRef: { current: HTMLDivElement | null };
  entries: MenuEntry[];
  highlighted: number;
  title: string;
  onHighlight: (index: number) => void;
  onSelect: (index: number) => void;
}) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const typeEntries = entries.flatMap((entry, index) => (entry.kind === 'type' ? [{ entry, index }] : []));
  const deleteIndex = entries.findIndex((entry) => entry.kind === 'delete');

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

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
      setPos((prev) =>
        prev && prev.top === top && prev.left === left && prev.maxHeight === maxHeight
          ? prev
          : { top, left, maxHeight }
      );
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
    if (!option || !list) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [highlighted, entries.length]);

  return createPortal(
    <div
      ref={(node) => {
        menuRef.current = node;
      }}
      id="block-slash-menu"
      role="listbox"
      data-slash-menu="true"
      onMouseDown={(event) => event.preventDefault()}
      style={{
        top: pos?.top ?? -9999,
        left: pos?.left ?? 0,
        maxHeight: pos?.maxHeight,
        visibility: pos ? 'visible' : 'hidden',
      }}
      className="fixed z-50 flex w-72 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
    >
      <div className="shrink-0 px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        {title}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {typeEntries.length === 0 ? (
          deleteIndex >= 0 ? null : (
            <div className="px-2.5 py-3 text-xs text-zinc-500">No matching commands</div>
          )
        ) : (
          typeEntries.map(({ entry, index }) => {
            if (entry.kind !== 'type') return null;
            const selected = index === highlighted;
            return (
              <button
                key={entry.id}
                type="button"
                role="option"
                aria-selected={selected}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                onMouseEnter={() => onHighlight(index)}
                onClick={() => onSelect(index)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                  selected ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                }`}
              >
                <span className="rounded border border-indigo-100 bg-indigo-50 p-1 text-indigo-600">
                  {entry.command.icon}
                </span>
                <span>
                  <span className="block font-medium text-zinc-800">{entry.command.label}</span>
                  <span className="block text-[10px] text-zinc-500">{entry.command.desc}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
      {deleteIndex >= 0 && (
        <div className="shrink-0 border-t border-zinc-200 p-1">
          <button
            type="button"
            role="option"
            aria-selected={deleteIndex === highlighted}
            ref={(el) => {
              optionRefs.current[deleteIndex] = el;
            }}
            onMouseEnter={() => onHighlight(deleteIndex)}
            onClick={() => onSelect(deleteIndex)}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 cursor-pointer ${
              deleteIndex === highlighted ? 'bg-rose-50' : 'hover:bg-rose-50'
            }`}
          >
            <span className="rounded border border-rose-100 bg-rose-50 p-1 text-rose-600">
              <Trash2 className="h-4 w-4" />
            </span>
            <span>
              <span className="block font-medium">Delete</span>
              <span className="block text-[10px] text-rose-400">Remove this block</span>
            </span>
          </button>
        </div>
      )}
      <div className="shrink-0 border-t border-zinc-100 px-2.5 py-1.5 text-[10px] text-zinc-400">
        {deleteIndex >= 0
          ? '↑↓ navigate · Enter select · Del delete · Esc close'
          : '↑↓ navigate · Enter select · Esc close'}
      </div>
    </div>,
    document.body
  );
}

type Caret =
  | { kind: 'title'; start: number; end: number }
  | { kind: 'block'; id: string; start: number; end: number };

type EditorSnapshot = {
  blocks: NoteBlock[];
  title: string;
  caret: Caret | null;
};

type TextSelectionMenuState = {
  left: number;
  top: number;
  bottom: number;
  text: string;
  start: number;
  end: number;
};

/** Passage kept painted after Send to Chat moves focus into the chat pane. */
type PinnedChatSelection = {
  fieldKey: string;
  start: number;
  end: number;
  text: string;
};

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
] as const;

/**
 * Paints a selection that stays after the field blurs.
 * Textarea and input highlights disappear once focus moves to the chat.
 */
function PinnedFieldHighlight({
  fieldKey,
  value,
  start,
  end,
  resolveField,
}: {
  fieldKey: string;
  value: string;
  start: number;
  end: number;
  resolveField: (fieldKey: string) => HTMLInputElement | HTMLTextAreaElement | HTMLDivElement | null;
}) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const resolveRef = useRef(resolveField);
  resolveRef.current = resolveField;

  useLayoutEffect(() => {
    const node = nodeRef.current;
    const field = resolveRef.current(fieldKey);
    if (!node || !field) return;

    const sync = () => {
      const computed = window.getComputedStyle(field);
      const parent = node.offsetParent as HTMLElement | null;
      if (!parent) return;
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
        } catch {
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
  if (from >= to) return null;
  return (
    <div
      ref={nodeRef}
      aria-hidden
      data-chat-highlight="true"
      className="pointer-events-none absolute top-0 left-0 overflow-hidden text-transparent"
    >
      {value.slice(0, from)}
      <mark className="rounded-[2px] bg-[rgba(37,99,235,0.28)] p-0 font-[inherit] leading-[inherit] tracking-[inherit] text-transparent">
        {value.slice(from, to)}
      </mark>
      {value.slice(to)}
    </div>
  );
}

function NoteField({
  fieldKey,
  value,
  pin,
  resolveField,
  className,
  children,
}: {
  fieldKey: string;
  value: string;
  pin: PinnedChatSelection | null;
  resolveField: (fieldKey: string) => HTMLInputElement | HTMLTextAreaElement | HTMLDivElement | null;
  className?: string;
  children: React.ReactNode;
}) {
  const active =
    pin && pin.fieldKey === fieldKey && value.slice(pin.start, pin.end) === pin.text ? pin : null;
  return (
    <div className={className ? `relative ${className}` : 'relative'}>
      {children}
      {active && (
        <PinnedFieldHighlight
          fieldKey={fieldKey}
          value={value}
          start={active.start}
          end={active.end}
          resolveField={resolveField}
        />
      )}
    </div>
  );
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
] as const;

/** Viewport box of the character where a field selection starts. */
function caretBox(field: HTMLInputElement | HTMLTextAreaElement, index: number) {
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
  if (field instanceof HTMLInputElement) style.width = 'auto';
  mirror.textContent = field.value.slice(0, index);
  const marker = document.createElement('span');
  marker.textContent = field.value.slice(index) || '.';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  const parsedLine = parseFloat(computed.lineHeight);
  const height =
    Number.isFinite(parsedLine) && parsedLine > 0 ? parsedLine : marker.offsetHeight || 20;
  const y = field.getBoundingClientRect().top + marker.offsetTop + borderTop - field.scrollTop;
  const x = field.getBoundingClientRect().left + marker.offsetLeft + borderLeft - field.scrollLeft;
  mirror.remove();
  return {
    left: Math.round(x),
    top: Math.round(y),
    bottom: Math.round(y + height),
  };
}

function fieldMenuAnchor(field: HTMLInputElement | HTMLTextAreaElement): TextSelectionMenuState | null {
  const start = field.selectionStart ?? 0;
  const end = field.selectionEnd ?? 0;
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to) return null;
  const text = field.value.slice(from, to);
  if (!text.trim()) return null;
  return { ...caretBox(field, from), text, start: from, end: to };
}

function richFieldMenuAnchor(field: HTMLDivElement): TextSelectionMenuState | null {
  const { start, end, text } = getRichSelectionOffsets(field);
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to || !text.trim()) return null;
  const sel = window.getSelection();
  const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
  if (!range) return null;
  const anchor = rangeAnchor(range);
  if (!anchor) return null;
  return { ...anchor, text, start: from, end: to };
}

function anchorInView(
  anchor: { left: number; top: number; bottom: number },
  field: HTMLElement,
  scroller: HTMLElement | null
) {
  const fieldRect = field.getBoundingClientRect();
  const inField =
    anchor.bottom > fieldRect.top + 1 &&
    anchor.top < fieldRect.bottom - 1 &&
    anchor.left < fieldRect.right - 1 &&
    anchor.left > fieldRect.left - 24;
  if (!inField || !scroller) return inField;
  const bounds = scroller.getBoundingClientRect();
  return anchor.bottom > bounds.top + 2 && anchor.top < bounds.bottom - 2;
}

function selectedFieldTextFromTarget(
  target: EditableField,
  rich?: RichTextFieldHandle | null
): string {
  const { start, end } = fieldSelection(target, rich);
  if (start === end) return '';
  const value = fieldValue(target, rich);
  return value.slice(Math.min(start, end), Math.max(start, end));
}

function plainInserted(target: HTMLInputElement | HTMLTextAreaElement, insert: string) {
  return target instanceof HTMLTextAreaElement ? insert : insert.replace(/\r?\n/g, ' ');
}

async function writeClipboard(text: string) {
  if (window.daedalus?.writeClipboard) {
    await window.daedalus.writeClipboard(text);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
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
  } catch {
    return '';
  }
}

function visibleNoteTitle(draft: string, file: { name: string; title?: string }): string {
  const typed = draft.replace(/\s+/g, ' ').trim();
  if (typed && !isGeneratedNoteTitle(typed)) return typed;
  const shown = noteDisplayTitle(file);
  if (shown !== 'New note') return shown;
  return typed || 'Untitled';
}

function selectionRef(
  blocks: NoteBlock[],
  fieldKey: string | null,
  text: string,
  title: string
): ChatSelectionRef {
  const range =
    fieldKey && fieldKey !== 'title' ? noteSelectionLineRange(blocks, fieldKey, text) : null;
  return {
    text,
    startLine: range?.startLine,
    endLine: range?.endLine,
    documentText: noteChatDocument(blocks, title),
  };
}

function editorHost(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target.closest('[data-note-editor]');
  if (target instanceof Node) return target.parentElement?.closest('[data-note-editor]') ?? null;
  return null;
}

function inBlockNoteCanvas(target: EventTarget | null): boolean {
  if (target instanceof Element) return Boolean(target.closest('[data-polymatica-blocknote]'));
  if (target instanceof Node)
    return Boolean(target.parentElement?.closest('[data-polymatica-blocknote]'));
  return false;
}

/** The note whose block edits Command-Z should undo when focus is not in a text field. */
let noteHistoryOwner = '';

/** Keep the text the user is typing when a save only resolves a subpage link. */
function withResolvedLinks(current: NoteBlock[], incoming: NoteBlock[]): NoteBlock[] {
  if (current.length !== incoming.length) return current;
  let changed = false;
  const next = current.map((block, index) => {
    const from = incoming[index];
    if (!from || from.id !== block.id) return block;
    let blockChanged = false;
    let linkTargetId = block.linkTargetId;
    if (from.linkTargetId && from.linkTargetId !== block.linkTargetId) {
      linkTargetId = from.linkTargetId;
      blockChanged = true;
    }
    let children = block.children;
    if (block.children && from.children) {
      const nextChildren = withResolvedLinks(block.children, from.children);
      if (nextChildren !== block.children) {
        children = nextChildren;
        blockChanged = true;
      }
    }
    if (!blockChanged) return block;
    changed = true;
    return { ...block, linkTargetId, children };
  });
  return changed ? next : current;
}

/** The title wraps visually, but a line break would land in the filename. */
function singleLineTitle(value: string): string {
  return value.replace(/\r?\n+/g, ' ');
}

function isImageIcon(icon: string): boolean {
  return /^(https?:|data:image\/)/i.test(icon) || /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(icon);
}

/** Icon beside a breadcrumb name: the note emoji, an image icon, or a page glyph. */
function BreadcrumbIcon({ icon }: { icon?: string }) {
  const value = icon?.trim() ?? '';
  if (value && isImageIcon(value)) {
    return (
      <img
        src={value}
        alt=""
        className="h-4 w-auto max-w-4 shrink-0 rounded-[3px] object-contain"
      />
    );
  }
  if (value) {
    return (
      <span className="shrink-0 text-[16px] leading-none" aria-hidden>
        {value}
      </span>
    );
  }
  return <FileText className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />;
}

export const BlockNoteEditor: React.FC<BlockNoteEditorProps> = ({
  file,
  onUpdateBlocks,
  onUpdateTitle,
  onUpdateIcon,
  onChatWithPaper,
  onSaveClaimFromPaper,
  onOpenLinkedFile,
  onSendToChat,
  onAddNoteToChat,
  autoFocusTitle = false,
  onAutoFocusTitle,
  titleEnterFocusId = null,
  onTitleEnterFocus,
  onTitleEnterFocusConsumed,
  breadcrumbNotes = [],
  onOpenBreadcrumb,
  isFavorite = false,
  onToggleFavorite,
  onUpdateCover,
  onCreateChildPage,
  vaultNotes = [],
  embedded = false,
}) => {
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [expandedSubpageId, setExpandedSubpageId] = useState<string | null>(null);
  const [dropBeforeId, setDropBeforeId] = useState<string | null>(null);
  const syncedSubpagesRef = useRef<string | null>(null);

  useEffect(() => {
    if (!vaultNotes.length || syncedSubpagesRef.current === file.id) return;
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
    const existing = new Set(
      (file.blocks ?? []).filter((b) => b.type === 'page').map((b) => b.linkTargetId)
    );
    const missing = children.filter((child) => !existing.has(child.id));
    if (missing.length === 0) {
      syncedSubpagesRef.current = file.id;
      return;
    }
    const appended: NoteBlock[] = [
      ...(file.blocks ?? []),
      ...missing.map((child) => ({
        id: createBlockId(),
        type: 'page' as const,
        content: noteDisplayTitle(child),
        linkTargetId: child.id,
      })),
    ];
    syncedSubpagesRef.current = file.id;
    onUpdateBlocks(file.id, appended, 'sync subpages');
  }, [file, onUpdateBlocks, vaultNotes]);
  const [turnIntoBlockId, setTurnIntoBlockId] = useState<string | null>(null);
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  // Enter leaves the pointer over the previous block, so CSS :hover would keep
  // that block highlighted. While locked, only the focused block is highlighted.
  const [hoverLocked, setHoverLocked] = useState(false);
  const [slashSuppressed, setSlashSuppressed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [textMenu, setTextMenu] = useState<TextSelectionMenuState | null>(null);
  const [pinnedChat, setPinnedChat] = useState<PinnedChatSelection | null>(null);
  const [recentIcons, setRecentIcons] = useState<string[]>([]);
  const [titleSourceKey, setTitleSourceKey] = useState(
    () => `${file.id}\0${file.name}\0${file.title ?? ''}`
  );
  const [titleDraft, setTitleDraft] = useState(() => noteEditorTitle(file));
  const incomingTitle = noteEditorTitle(file);
  const titleKey = `${file.id}\0${file.name}\0${file.title ?? ''}`;
  const titleDraftRef = useRef(titleDraft);
  // The editor stays mounted when the open note changes, including a new blank
  // note. Take that note's own title. An untitled note is empty, so the field
  // shows the "New note" placeholder instead of the previous note's title.
  if (titleSourceKey !== titleKey) {
    setTitleSourceKey(titleKey);
    if (titleDraft !== incomingTitle) setTitleDraft(incomingTitle);
    titleDraftRef.current = incomingTitle;
  } else {
    titleDraftRef.current = titleDraft;
  }
  const iconAnchorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const titleEnterBlockRef = useRef<string | null>(null);
  const titleEnterOriginRef = useRef<string | null>(null);
  const bodyCaretArmedRef = useRef(false);
  const titleEnterSeenFileRef = useRef(file.id);
  if (titleEnterSeenFileRef.current !== file.id) {
    titleEnterSeenFileRef.current = file.id;
    if (!titleEnterFocusId) {
      titleEnterBlockRef.current = null;
      titleEnterOriginRef.current = null;
      bodyCaretArmedRef.current = false;
    }
  }
  const [bodyCaretRequest, setBodyCaretRequest] = useState(0);
  const onAutoFocusTitleRef = useRef(onAutoFocusTitle);
  onAutoFocusTitleRef.current = onAutoFocusTitle;
  const menuAnchorRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openingMenuForRef = useRef<string | null>(null);
  const focusedBlockIdRef = useRef<string | null>(null);
  const hoverLockedRef = useRef(false);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const menuKeyRef = useRef('');
  const blocksRef = useRef<NoteBlock[]>(file.blocks || []);
  const blocksFileIdRef = useRef<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLTextAreaElement | HTMLInputElement | null>>({});
  const richRefs = useRef<Record<string, RichTextFieldHandle | null>>({});
  const editorRootRef = useRef<HTMLDivElement>(null);
  const engagedRef = useRef(false);
  const onAddNoteToChatRef = useRef(onAddNoteToChat);
  onAddNoteToChatRef.current = onAddNoteToChat;
  const addWholeNoteRef = useRef<() => void>(() => {});
  const selectionOwnedRef = useRef<() => boolean>(() => false);
  const menuTargetRef = useRef<EditableField | null>(null);
  const menuRichRef = useRef<RichTextFieldHandle | null>(null);
  const selectingRef = useRef(false);
  const textMenuStateRef = useRef<TextSelectionMenuState | null>(null);
  textMenuStateRef.current = textMenu;
  const pinnedChatRef = useRef<PinnedChatSelection | null>(null);
  pinnedChatRef.current = pinnedChat;
  addWholeNoteRef.current = () => {
    const send = onAddNoteToChatRef.current;
    if (!send) return;
    const title = visibleNoteTitle(titleDraftRef.current, file);
    send({ text: noteChatDocument(blocksRef.current, title), title });
  };
  const undoStack = useRef<EditorSnapshot[]>([]);
  const redoStack = useRef<EditorSnapshot[]>([]);
  const typingMark = useRef<{ key: string; at: number } | null>(null);
  const undoArmed = useRef(false);
  const historyLock = useRef(false);
  const pasteOwned = useRef(false);
  const historyFromKey = useRef(false);
  const historyApi = useRef({
    beforeInput: (_event: InputEvent) => {},
    keyDown: (_event: KeyboardEvent) => {},
    globalKey: (_event: KeyboardEvent) => {},
  });
  const historyFileIdRef = useRef(file.id);
  historyFileIdRef.current = file.id;
  const incomingBlocks = normalizeLegacyDepth(file.blocks || []);
  // A disk reload parses the same markdown into new block ids. Keep the mounted
  // blocks when the text matches so the caret stays in the field being typed.
  if (blocksFileIdRef.current !== file.id) {
    const sameBlocks =
      blocksFileIdRef.current != null &&
      incomingBlocks.length === blocksRef.current.length &&
      incomingBlocks.every((block, index) => block.id === blocksRef.current[index]?.id);
    // A parsed reload assigns new ids. Keep the mounted blocks while Enter-in-title
    // is still settling so the new paragraph does not redraw.
    const sameNote =
      blocksFileIdRef.current != null &&
      (titleEnterBlockRef.current != null || titleEnterOriginRef.current != null) &&
      noteBlocksMatch(blocksRef.current, incomingBlocks);
    blocksFileIdRef.current = file.id;
    if (!sameBlocks && !sameNote) blocksRef.current = incomingBlocks;
    else blocksRef.current = withResolvedLinks(blocksRef.current, incomingBlocks);
  } else if (!noteBlocksMatch(blocksRef.current, incomingBlocks)) {
    const linked = withResolvedLinks(blocksRef.current, incomingBlocks);
    blocksRef.current =
      linked !== blocksRef.current && noteBlocksMatch(linked, incomingBlocks)
        ? linked
        : incomingBlocks;
  }
  const blocks = blocksRef.current;

  const rememberFocusedBlock = (id: string, lockHover: boolean) => {
    if (focusedBlockIdRef.current !== id) {
      setSlashSuppressed(false);
      if (openingMenuForRef.current !== id) setTurnIntoBlockId(null);
    }
    openingMenuForRef.current = null;
    focusedBlockIdRef.current = id;
    setFocusedBlockId(id);
    if (lockHover) {
      hoverLockedRef.current = true;
      setHoverLocked(true);
    }
  };

  const focusBlock = (id: string, caret: number, preventScroll = false) => {
    rememberFocusedBlock(id, true);
    const apply = (attempt: number) => {
      const rich = richRefs.current[id];
      if (rich) {
        if (document.activeElement !== rich.element) rich.focus();
        rich.setSelection(caret, caret);
        return;
      }
      const el = inputRefs.current[id];
      if (!el) {
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      if (document.activeElement !== el) el.focus(preventScroll ? { preventScroll: true } : undefined);
      const pos = Math.max(0, Math.min(caret, el.value.length));
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Some inputs reject a selection range before they are fully mounted.
      }
    };
    window.setTimeout(() => apply(0), 0);
  };

  const handleBlockFocus = (id: string) => {
    rememberFocusedBlock(id, false);
  };

  // ⌘Z restores these snapshots. Typing in one field groups into a single step;
  // paste, cut, and block changes each get their own step.
  const richForTarget = (target: EditableField): RichTextFieldHandle | null => {
    if (!(target instanceof HTMLDivElement)) return null;
    return Object.values(richRefs.current).find((field) => field?.element === target) ?? null;
  };

  const isOurField = (target: EventTarget | null): boolean => {
    if (!isEditableField(target)) return false;
    if (isRichField(target)) {
      return Object.values(richRefs.current).some((field) => field?.element === target);
    }
    if (target === titleRef.current) return true;
    return Object.values(inputRefs.current).some((field) => field === target);
  };

  const fieldKey = (target: EditableField) => {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      if (target === titleRef.current) return 'type:title';
      const id = Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0];
      return id ? `type:${id}` : 'type:field';
    }
    const id = Object.entries(richRefs.current).find(([, field]) => field?.element === target)?.[0];
    return id ? `type:${id}` : 'type:field';
  };

  const currentCaret = (): Caret | null => {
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

  const takeSnapshot = (): EditorSnapshot => ({
    blocks: structuredClone(blocksRef.current),
    title: titleDraftRef.current,
    caret: currentCaret(),
  });

  const rememberUndo = (coalesceKey: string | null) => {
    if (historyLock.current) return;
    const now = Date.now();
    const mark = typingMark.current;
    if (coalesceKey && mark?.key === coalesceKey && now - mark.at < 800) {
      mark.at = now;
      redoStack.current = [];
      return;
    }
    undoStack.current.push(takeSnapshot());
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    typingMark.current = coalesceKey ? { key: coalesceKey, at: now } : null;
  };

  const noteHistory = (mode: 'coalesce' | 'break', key = 'edit') => {
    if (historyLock.current) return;
    if (mode === 'coalesce' && undoArmed.current) {
      undoArmed.current = false;
      return;
    }
    undoArmed.current = false;
    rememberUndo(mode === 'coalesce' ? key : null);
  };

  const commitBlocks = (
    next: NoteBlock[],
    reason: string,
    history: 'coalesce' | 'break' = 'break',
    key = 'edit'
  ) => {
    const pin = pinnedChatRef.current;
    if (pin && pin.fieldKey !== 'title') {
      const prev = blocksRef.current.find((block) => block.id === pin.fieldKey);
      const after = next.find((block) => block.id === pin.fieldKey);
      if (!prev || !after || after.content !== prev.content || after.type !== prev.type) {
        setPinnedChat(null);
      }
    }
    if (!noteBlocksMatch(blocksRef.current, next)) noteHistory(history, key);
    else if (history === 'coalesce') undoArmed.current = false;
    const numbered = renumberNumberedLists(next);
    blocksRef.current = numbered;
    noteHistoryOwner = file.id;
    onUpdateBlocks(file.id, numbered, reason);
  };

  const placeCaret = (caret: Caret) => {
    const apply = (attempt: number) => {
      const field =
        caret.kind === 'title'
          ? titleRef.current
          : richRefs.current[caret.id]?.element ?? inputRefs.current[caret.id];
      if (!field) {
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      if (caret.kind === 'block') rememberFocusedBlock(caret.id, true);
      if (document.activeElement !== field) field.focus();
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        const start = Math.max(0, Math.min(caret.start, field.value.length));
        const end = Math.max(0, Math.min(caret.end, field.value.length));
        try {
          field.setSelectionRange(start, end);
        } catch {
          // The field can reject a selection before its value is committed.
        }
      } else if (caret.kind === 'block' && field instanceof HTMLDivElement) {
        richRefs.current[caret.id]?.setSelection(caret.start, caret.end);
      }
    };
    window.setTimeout(() => apply(0), 0);
  };

  const restoreSnapshot = (snapshot: EditorSnapshot) => {
    historyLock.current = true;
    typingMark.current = null;
    undoArmed.current = false;
    setTextMenu(null);
    setPinnedChat(null);
    blocksRef.current = structuredClone(snapshot.blocks);
    setTitleDraft(snapshot.title);
    onUpdateBlocks(file.id, blocksRef.current, 'history');
    if (snapshot.caret) placeCaret(snapshot.caret);
  };

  const undoEdit = () => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(takeSnapshot());
    restoreSnapshot(prev);
  };

  const redoEdit = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(takeSnapshot());
    restoreSnapshot(next);
  };

  const replaceRange = (target: HTMLInputElement | HTMLTextAreaElement, insert: string) => {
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
      if (pinnedChatRef.current?.fieldKey === 'title') setPinnedChat(null);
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
    const next = blocksRef.current.map((block) =>
      block.id === blockId ? { ...block, content: nextValue } : block
    );
    commitBlocks(next, 'clipboard', 'break');
    placeCaret({ kind: 'block', id: blockId, start: caret, end: caret });
  };

  const closeTextMenu = () => setTextMenu(null);

  const copySelection = (target: EditableField) => {
    const text = selectedFieldTextFromTarget(target, richForTarget(target));
    if (!text) return false;
    void writeClipboard(text);
    return true;
  };

  const cutSelection = (target: EditableField) => {
    const text = selectedFieldTextFromTarget(target, richForTarget(target));
    if (!text) return;
    void writeClipboard(text);
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      replaceRange(target, '');
    } else {
      const blockId = fieldKeyOf(target);
      if (!blockId) return;
      const rich = richForTarget(target);
      const { start, end } = fieldSelection(target, rich);
      const content = fieldValue(target, rich);
      handleBlockChange(blockId, content.slice(0, Math.min(start, end)) + content.slice(Math.max(start, end)));
    }
    window.setTimeout(() => {
      pasteOwned.current = false;
    }, 0);
  };

  const pasteSelection = (target: EditableField) => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    const before = target.value;
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    void readClipboard().then((text) => {
      window.setTimeout(() => {
        pasteOwned.current = false;
      }, 0);
      if (!text || !target.isConnected || target.value !== before) return;
      target.focus();
      target.setSelectionRange(start, Math.min(end, target.value.length));
      replaceRange(target, text);
    });
  };

  historyApi.current.beforeInput = (event) => {
    if (inBlockNoteCanvas(event.target)) return;
    const target = event.target;
    if (!isEditableField(target) || !isOurField(target)) return;
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
      event.preventDefault();
      if (historyFromKey.current) {
        historyFromKey.current = false;
        return;
      }
      if (event.inputType === 'historyUndo') undoEdit();
      else redoEdit();
      return;
    }
    const paste =
      event.inputType === 'insertFromPaste' || event.inputType === 'insertFromPasteAsQuotation';
    if ((paste || event.inputType === 'deleteByCut') && pasteOwned.current) {
      event.preventDefault();
      return;
    }
    const typing =
      event.inputType === 'insertText' ||
      event.inputType === 'insertCompositionText' ||
      event.inputType === 'deleteContentBackward' ||
      event.inputType === 'deleteContentForward' ||
      event.inputType === 'deleteCompositionText';
    const editing =
      typing ||
      paste ||
      event.inputType === 'insertLineBreak' ||
      event.inputType === 'insertParagraph' ||
      event.inputType === 'insertFromDrop' ||
      event.inputType === 'deleteByCut' ||
      event.inputType === 'insertReplacementText' ||
      event.inputType === 'deleteByDrag';
    if (!editing || historyLock.current) return;
    rememberUndo(typing ? fieldKey(target) : null);
    undoArmed.current = true;
  };

  const runHistoryShortcut = (event: KeyboardEvent, key: string) => {
    event.preventDefault();
    event.stopPropagation();
    historyFromKey.current = true;
    noteHistoryOwner = file.id;
    if (key === 'y' || event.shiftKey) redoEdit();
    else undoEdit();
    window.setTimeout(() => {
      historyFromKey.current = false;
    }, 0);
  };

  historyApi.current.globalKey = (event) => {
    if (event.isComposing || event.altKey) return;
    if (!(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && !(key === 'y' && !event.shiftKey)) return;
    const root = editorRootRef.current;
    if (!root) return;
    const host = editorHost(event.target);
    const inThisEditor = host === root;
    if (inThisEditor && isEditableField(event.target) && isOurField(event.target)) return;
    if (!inThisEditor) {
      if (host) return;
      if (isEditableField(event.target)) return;
      if (noteHistoryOwner !== historyFileIdRef.current) return;
    }
    runHistoryShortcut(event, key);
  };

  historyApi.current.keyDown = (event) => {
    if (inBlockNoteCanvas(event.target)) return;
    if (event.isComposing || event.altKey) return;
    if (!(event.metaKey || event.ctrlKey)) return;
    const target = event.target;
    if (!isEditableField(target) || !isOurField(target)) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || (key === 'y' && !event.shiftKey)) {
      runHistoryShortcut(event, key);
      return;
    }
    if (event.shiftKey || event.repeat) return;
    if (key === 'l') {
      const text = selectedFieldTextFromTarget(target, richForTarget(target));
      if (!text.trim() || !onSendToChat) return;
      event.preventDefault();
      event.stopPropagation();
      pinFieldSelection(target);
      setTextMenu(null);
      onSendToChat(
        selectionRef(
          blocksRef.current,
          fieldKeyOf(target),
          text,
          visibleNoteTitle(titleDraftRef.current, file)
        ),
        { newChat: true }
      );
      return;
    }
    if (key === 'c') {
      if (!copySelection(target)) return;
      event.preventDefault();
      return;
    }
    if (key === 'x') {
      if (!selectedFieldTextFromTarget(target, richForTarget(target))) return;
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
    if (!target || !menu) return;
    const rich = menuRichRef.current;
    const pos = Math.min(menu.end, fieldValue(target, rich).length);
    focusField(target);
    setFieldSelection(target, pos, pos, rich);
  };

  const cutFromMenu = () => {
    const target = menuTargetRef.current;
    const menu = textMenu;
    if (!target || !menu) return;
    const rich = menuRichRef.current;
    focusField(target);
    setFieldSelection(target, menu.start, menu.end, rich);
    void writeClipboard(menu.text);
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      replaceRange(target, '');
    } else if (focusedBlockIdRef.current) {
      const content = fieldValue(target, rich);
      const next = content.slice(0, menu.start) + content.slice(menu.end);
      handleBlockChange(focusedBlockIdRef.current, next);
    }
    closeTextMenu();
  };

  const wrapSelectionWith = (before: string, after = before) => {
    const target = menuTargetRef.current;
    const blockId = focusedBlockIdRef.current;
    if (!target || !blockId) return;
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
    if (!menu) return;
    void writeClipboard(menu.text);
    collapseMenuSelection();
    closeTextMenu();
  };

  const fieldKeyOf = (target: EditableField) => {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      if (target === titleRef.current) return 'title';
      return Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0] ?? null;
    }
    return Object.entries(richRefs.current).find(([, field]) => field?.element === target)?.[0] ?? null;
  };

  const resolveField = (fieldKey: string) => {
    if (fieldKey === 'title') return titleRef.current;
    return inputRefs.current[fieldKey] ?? richRefs.current[fieldKey]?.element ?? null;
  };

  const pinFieldSelection = (target: EditableField, range?: { start: number; end: number; text: string }) => {
    const fieldKey = fieldKeyOf(target);
    if (!fieldKey) return;
    const rich = richForTarget(target);
    const { start, end } = range
      ? { start: range.start, end: range.end }
      : fieldSelection(target, rich);
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    const value = fieldValue(target, rich);
    const text = range?.text ?? value.slice(from, to);
    if (!text.trim() || value.slice(from, to) !== text) return;
    setPinnedChat({ fieldKey, start: from, end: to, text });
  };

  const sendToChatFromMenu = () => {
    const menu = textMenu;
    const target = menuTargetRef.current;
    if (!menu || !target) return;
    pinFieldSelection(target, { start: menu.start, end: menu.end, text: menu.text });
    closeTextMenu();
    onSendToChat?.(
      selectionRef(
        blocksRef.current,
        fieldKeyOf(target),
        menu.text,
        visibleNoteTitle(titleDraftRef.current, file)
      )
    );
  };

  selectionOwnedRef.current = () => {
    const root = editorRootRef.current;
    const active = document.activeElement;
    if (isEditableField(active) && isOurField(active)) {
      const rich = richForTarget(active);
      const { start, end } = fieldSelection(active, rich);
      const value = fieldValue(active, rich);
      const from = Math.min(start, end);
      const to = Math.max(start, end);
      return value.slice(from, to).trim().length > 0;
    }
    const selection = window.getSelection();
    if (!root || !selection || selection.isCollapsed || !selection.anchorNode) return false;
    const anchorEl =
      selection.anchorNode instanceof Element
        ? selection.anchorNode
        : selection.anchorNode.parentElement;
    if (!anchorEl || editorHost(anchorEl) !== root) return false;
    return selection.toString().trim().length > 0;
  };

  const suppressSlash = (blockId: string | null) => {
    const block = blocksRef.current.find((item) => item.id === blockId);
    if (block && getSlashCommand(block.content)) setSlashSuppressed(true);
  };

  const handleBlockBlur = (id: string) => {
    window.setTimeout(() => {
      if (focusedBlockIdRef.current !== id) return;
      setTurnIntoBlockId(null);
      focusedBlockIdRef.current = null;
      setFocusedBlockId(null);
      hoverLockedRef.current = false;
      setHoverLocked(false);
    }, 0);
  };

  const handleBlockChange = (blockId: string, content: string) => {
    if (focusedBlockIdRef.current !== blockId) {
      focusedBlockIdRef.current = blockId;
      setFocusedBlockId(blockId);
    }
    if (getSlashCommand(content)) setSlashSuppressed(false);
    if (turnIntoBlockId === blockId) setTurnIntoBlockId(null);
    const shortcut = applyMarkdownShortcut(content);
    if (shortcut?.type) {
      const next = mapBlockById(blocksRef.current, blockId, (b) => ({
        ...b,
        type: shortcut.type!,
        content: shortcut.content,
      }));
      commitBlocks(next, `markdown shortcut -> ${shortcut.type}`);
      return;
    }
    const next = mapBlockById(blocksRef.current, blockId, (b) => ({ ...b, content }));
    commitBlocks(next, `fs.writeFile("${file.localPath}")`, 'coalesce', `type:${blockId}`);
  };

  const moveBlockToIndex = (blockId: string, targetIndex: number) => {
    const current = [...blocksRef.current];
    const from = current.findIndex((b) => b.id === blockId);
    if (from < 0 || from === targetIndex) return;
    const [item] = current.splice(from, 1);
    const index = targetIndex > from ? targetIndex - 1 : targetIndex;
    current.splice(index, 0, item);
    commitBlocks(current, `reorder block ${blockId}`);
  };

  const finishSpecialBlockType = async (blockId: string, newType: BlockType, stripSlash: boolean) => {
    if (newType === 'divider') {
      const next = blocksRef.current.map((block) =>
        block.id === blockId
          ? { ...block, type: 'divider' as const, content: stripSlash ? stripSlashCommand(block.content) : '' }
          : block
      );
      commitBlocks(next, 'BlockNote divider');
      return;
    }
    if (newType === 'columnList') {
      const next = blocksRef.current.map((block) =>
        block.id === blockId
          ? {
              ...block,
              type: 'columnList' as const,
              content: '',
              children: [
                {
                  id: createBlockId(),
                  type: 'column' as const,
                  content: '',
                  widthFraction: 0.5,
                  children: [{ id: createBlockId(), type: 'paragraph' as const, content: '' }],
                },
                {
                  id: createBlockId(),
                  type: 'column' as const,
                  content: '',
                  widthFraction: 0.5,
                  children: [{ id: createBlockId(), type: 'paragraph' as const, content: '' }],
                },
              ],
            }
          : block
      );
      commitBlocks(next, 'BlockNote columns');
      return;
    }
    if (newType === 'table') {
      const next = blocksRef.current.map((block) =>
        block.id === blockId
          ? {
              ...block,
              type: 'table' as const,
              content: '',
              tableCells: [
                ['', ''],
                ['', ''],
              ],
            }
          : block
      );
      commitBlocks(next, 'BlockNote table');
      return;
    }
    if (newType === 'image' && window.daedalus) {
      const rel = (await window.daedalus.copyAsset()) as string | null;
      if (!rel) return;
      const next = blocksRef.current.map((block) =>
        block.id === blockId
          ? {
              ...block,
              type: 'image' as const,
              content: '',
              assetPath: rel,
            }
          : block
      );
      commitBlocks(next, 'BlockNote image');
      return;
    }
    if (newType === 'page' && onCreateChildPage) {
      const childId = await onCreateChildPage(file.id, 'New note');
      if (!childId) return;
      const next = blocksRef.current.map((block) =>
        block.id === blockId
          ? {
              ...block,
              type: 'page' as const,
              content: 'New note',
              linkTargetId: childId,
            }
          : block
      );
      commitBlocks(next, 'BlockNote subpage');
      return;
    }
    applyBlockType(blockId, newType, stripSlash);
  };

  const applyBlockType = (blockId: string, newType: BlockType, stripSlash: boolean) => {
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

  const convertToParagraph = (blockId: string) => {
    const next = mapBlockById(blocksRef.current, blockId, (block) => ({
      ...block,
      type: 'paragraph' as const,
      checked: undefined,
      calloutIcon: undefined,
      listIndex: undefined,
    }));
    commitBlocks(next, 'BlockNote changeBlockType -> paragraph');
    focusBlock(blockId, 0);
  };

  const handleToggleTodo = (blockId: string) => {
    const next = mapBlockById(blocksRef.current, blockId, (b) => ({ ...b, checked: !b.checked }));
    commitBlocks(next, `fs.writeFile("${file.localPath}") [toggle checkbox]`);
  };

  const insertBlockAfter = (afterId: string, block: NoteBlock, caret = 0) => {
    const next = insertAfterBlock(blocksRef.current, afterId, block);
    commitBlocks(next, `BlockNote insertBlock after ${afterId}`);
    focusBlock(block.id, caret);
  };

  const handleAddBlockAfter = (afterId: string, type: BlockType = 'paragraph') => {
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
    const block: NoteBlock = {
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

  const handleDeleteBlock = (blockId: string) => {
    const path = findBlockPath(blocksRef.current, blockId);
    const flatBefore = flattenBlocks(blocksRef.current);
    const idx = flatBefore.findIndex((block) => block.id === blockId);
    const next = deleteBlockById(blocksRef.current, blockId);
    setTurnIntoBlockId(null);
    commitBlocks(next, `BlockNote deleteBlock(${blockId})`);
    const flatAfter = flattenBlocks(next);
    const neighbor = flatAfter[Math.max(0, idx - 1)] ?? flatAfter[0];
    if (neighbor) focusBlock(neighbor.id, neighbor.content.length);
    if (!path) return;
  };
  const deleteBlockRef = useRef(handleDeleteBlock);
  deleteBlockRef.current = handleDeleteBlock;

  // The grip button focuses the block on a timeout, so Delete can arrive before
  // that field is focused. Listen on the document while the grip menu is open.
  useEffect(() => {
    if (!turnIntoBlockId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      event.stopPropagation();
      deleteBlockRef.current(turnIntoBlockId);
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [turnIntoBlockId]);

  const mergeWithPrevious = (block: NoteBlock) => {
    const current = blocksRef.current;
    const idx = current.findIndex((item) => item.id === block.id);
    if (idx < 0) return false;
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

  const handleBackspaceAtStart = (block: NoteBlock) => {
    if (block.type === 'paperCard' || block.type === 'referencesTable') return false;
    if (block.type === 'code') {
      if (block.content.length > 0) return false;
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

    const convertible =
      block.type === 'h1' ||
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

  const adjacentTextBlock = (blockId: string, direction: -1 | 1) => {
    const path = findBlockPath(blocksRef.current, blockId);
    if (!path) return null;
  return adjacentTextBlockInTree(blocksRef.current, path, direction)?.block ?? null;
  };

  const resolveMenu = (block: NoteBlock, value: string): OpenMenu | null => {
    if (turnIntoBlockId === block.id) {
      return {
        blockId: block.id,
        query: '',
        fromButton: true,
        options: isTextBlock(block.type) ? BLOCK_COMMANDS : [],
      };
    }
    if (slashSuppressed || focusedBlockId !== block.id || !acceptsSlashMenu(block.type)) return null;
    const command = getSlashCommand(value);
    if (!command) return null;
    return {
      blockId: block.id,
      query: command.query,
      fromButton: false,
      options: filterBlockCommands(command.query),
    };
  };

  const activateMenuEntry = (block: NoteBlock, menu: OpenMenu, index: number) => {
    const entries = entriesFor(menu);
    const entry = entries[Math.min(index, entries.length - 1)];
    if (!entry) return;
    if (entry.kind === 'delete') {
      handleDeleteBlock(block.id);
      return;
    }
    void finishSpecialBlockType(block.id, entry.command.type, !menu.fromButton);
  };

  const handleBlockKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement | HTMLDivElement>,
    block: NoteBlock
  ) => {
    if (event.nativeEvent.isComposing) return;
    const live = findBlockById(blocksRef.current, block.id) ?? block;
    const value =
      event.currentTarget instanceof HTMLDivElement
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
      if (!path) return;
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
    if (
      liveMenu?.fromButton &&
      (event.key === 'Delete' || event.key === 'Backspace') &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      handleDeleteBlock(block.id);
      return;
    }

    const multiline =
      block.type === 'paragraph' || block.type === 'quote' || block.type === 'callout' || block.type === 'code';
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
      if (!path) return;
      const rich = richRefs.current[block.id];
      const { start, end } =
        event.currentTarget instanceof HTMLDivElement
          ? { start: rich?.selectionStart() ?? value.length, end: rich?.selectionEnd() ?? value.length }
          : {
              start: event.currentTarget.selectionStart ?? value.length,
              end: event.currentTarget.selectionEnd ?? value.length,
            };
      if (block.type === 'toggle' && value.length === 0) {
        const child: NoteBlock = { id: createBlockId(), type: 'paragraph', content: '' };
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
        } else {
          convertToParagraph(block.id);
        }
        return;
      }
      if (block.type === 'toggle') {
        const child: NoteBlock = { id: createBlockId(), type: 'paragraph', content: value.slice(end) };
        const next = mapBlockById(blocksRef.current, block.id, (b) => ({
          ...b,
          content: value.slice(0, start),
          children: [...(b.children ?? []), child],
        }));
        commitBlocks(next, 'toggle child');
        focusBlock(child.id, 0);
        return;
      }
      const nextType: BlockType =
        block.type === 'bullet' || block.type === 'todo' || block.type === 'numbered' ? block.type : 'paragraph';
      const newId = createBlockId();
      const after = path;
      const withSplit = mapBlockById(blocksRef.current, block.id, (b) => ({
        ...b,
        content: value.slice(0, start),
      }));
      const sibling: NoteBlock = {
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
      const { start, end } =
        event.currentTarget instanceof HTMLDivElement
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
      const start =
        el instanceof HTMLDivElement ? rich?.selectionStart() ?? 0 : el.selectionStart ?? 0;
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
    if (!autoFocusTitle || titleEnterBlockRef.current || titleEnterFocusId || bodyCaretArmedRef.current) return;
    const focusedId = focusedBlockIdRef.current;
    const focusedEl = focusedId ? inputRefs.current[focusedId] : null;
    if (focusedEl && document.activeElement === focusedEl) return;
    const el = titleRef.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
    onAutoFocusTitleRef.current?.();
  }, [autoFocusTitle, file.id, titleEnterFocusId]);

  const releaseTitleEnterCaret = () => {
    const waitingForRename =
      titleEnterOriginRef.current != null && titleEnterOriginRef.current === file.id;
    if (waitingForRename) return;
    titleEnterBlockRef.current = null;
    titleEnterOriginRef.current = null;
    bodyCaretArmedRef.current = false;
    onTitleEnterFocusConsumed?.();
  };

  useLayoutEffect(() => {
    const blockId = titleEnterFocusId || titleEnterBlockRef.current;
    if (!blockId || !blocksRef.current.some((block) => block.id === blockId)) return;
    const el = inputRefs.current[blockId];
    // The body is the BlockNote canvas, which has no input for this id.
    // Leave the request in place so the canvas can place the caret.
    if (!el || document.activeElement === el) return;
    el.focus({ preventScroll: true });
    try {
      el.setSelectionRange(0, 0);
    } catch {
      // The field can reject a selection before its value is committed.
    }
    releaseTitleEnterCaret();
  }, [titleEnterFocusId, file.id]);

  useEffect(() => {
    const focusedId = focusedBlockIdRef.current;
    const focusedEl = focusedId ? inputRefs.current[focusedId] : null;
    const keepCaret =
      Boolean(titleEnterFocusId || titleEnterBlockRef.current) ||
      Boolean(
        focusedId &&
          focusedEl &&
          document.activeElement === focusedEl &&
          blocksRef.current.some((block) => block.id === focusedId)
      );
    if (keepCaret) return;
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
    if (!root) return;
    let width = root.clientWidth;
    const observer = new ResizeObserver(() => {
      const next = root.clientWidth;
      if (next === width) return;
      width = next;
      fitGrowingTextareas(inputRefs.current, [titleRef.current]);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const root = editorRootRef.current;
    if (!root || !window.daedalus?.writeAsset) return;
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (!item.type.startsWith('image/')) continue;
        event.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        void file.arrayBuffer().then((buf) => {
          const ext = file.type.split('/')[1] || 'png';
          void window.daedalus!.writeAsset(`paste.${ext}`, new Uint8Array(buf)).then((rel) => {
            if (!rel) return;
            const image: NoteBlock = {
              id: createBlockId(),
              type: 'image',
              content: '',
              assetPath: rel as string,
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
    if (!root) return;
    const onBeforeInput = (event: Event) => historyApi.current.beforeInput(event as InputEvent);
    const onKeyDown = (event: KeyboardEvent) => historyApi.current.keyDown(event);
    const onGlobalKey = (event: KeyboardEvent) => historyApi.current.globalKey(event);
    const ownsField = (target: EventTarget | null): boolean => {
      if (!isEditableField(target)) return false;
      if (isRichField(target)) return true;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return false;
      if (target === titleRef.current) return true;
      return Object.values(inputRefs.current).includes(target);
    };
    const hideMenu = () => setTextMenu((current) => (current ? null : current));
    const showFromField = () => {
      const scroller = root.querySelector<HTMLElement>('[data-note-scroll]');
      const active = document.activeElement;
      if (!ownsField(active)) {
        hideMenu();
        return;
      }
      const next =
        active instanceof HTMLDivElement
          ? richFieldMenuAnchor(active)
          : active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
            ? fieldMenuAnchor(active)
            : null;
      if (!next || !anchorInView(next, active as HTMLElement, scroller)) {
        hideMenu();
        return;
      }
      menuTargetRef.current = active as EditableField;
      menuRichRef.current = active instanceof HTMLDivElement ? richForTarget(active) : null;
      setTextMenu((current) => {
        if (
          current &&
          current.left === next.left &&
          current.top === next.top &&
          current.bottom === next.bottom &&
          current.text === next.text &&
          current.start === next.start &&
          current.end === next.end
        ) {
          return current;
        }
        return next;
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      const host = editorHost(target);
      engagedRef.current = host === root;
      if (host === root) noteHistoryOwner = historyFileIdRef.current;
      if (target instanceof Element && target.closest('[data-selection-toolbar]')) return;
      if (root.contains(target)) setPinnedChat(null);
      if (ownsField(target)) {
        selectingRef.current = true;
        hideMenu();
        return;
      }
      selectingRef.current = false;
      hideMenu();
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.button !== 0 || !selectingRef.current) return;
      selectingRef.current = false;
      requestAnimationFrame(showFromField);
    };
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !root.contains(target)) return;
      if (target instanceof Element && target.closest('[data-selection-toolbar]')) return;
      const active = document.activeElement;
      const field: EditableField | null =
        isEditableField(target) && ownsField(target)
          ? (target as EditableField)
          : isEditableField(active) && ownsField(active)
            ? (active as EditableField)
            : null;
      if (!field) return;
      const next =
        field instanceof HTMLDivElement
          ? richFieldMenuAnchor(field)
          : field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
            ? fieldMenuAnchor(field)
            : null;
      if (!next) return;
      event.preventDefault();
      menuTargetRef.current = field;
      menuRichRef.current = field instanceof HTMLDivElement ? richForTarget(field) : null;
      setTextMenu(next);
    };
    const onSelectionChange = () => {
      if (selectingRef.current) return;
      showFromField();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!textMenuStateRef.current) return;
      const field = menuTargetRef.current;
      if (field && document.activeElement === field) {
        const rich = menuRichRef.current;
        const pos = fieldSelection(field, rich).end;
        setFieldSelection(field, pos, pos, rich);
      }
      setTextMenu(null);
    };
    const onScroll = () => {
      if (selectingRef.current) return;
      showFromField();
    };
    const scroller = root.querySelector('[data-note-scroll]');
    root.addEventListener('beforeinput', onBeforeInput, true);
    root.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keydown', onGlobalKey, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    root.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('keydown', onEscape);
    window.addEventListener('resize', onScroll);
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      root.removeEventListener('beforeinput', onBeforeInput, true);
      root.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keydown', onGlobalKey, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      if (noteHistoryOwner === historyFileIdRef.current) noteHistoryOwner = '';
      window.removeEventListener('pointerup', onPointerUp, true);
      root.removeEventListener('contextmenu', onContextMenu, true);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('keydown', onEscape);
      window.removeEventListener('resize', onScroll);
      scroller?.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.shiftKey || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      const root = editorRootRef.current;
      if (!root || !onAddNoteToChatRef.current) return;
      if (selectionOwnedRef.current()) return;
      const active = document.activeElement;
      const focusedHere = editorHost(active) === root;
      if (!focusedHere && !engagedRef.current) return;
      const typingElsewhere =
        !focusedHere &&
        (active instanceof HTMLTextAreaElement ||
          active instanceof HTMLInputElement ||
          (active instanceof HTMLElement && active.isContentEditable));
      if (typingElsewhere) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      addWholeNoteRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      const prev = pointerRef.current;
      pointerRef.current = { x: event.clientX, y: event.clientY };
      if (!hoverLockedRef.current || !prev) return;
      if (prev.x === event.clientX && prev.y === event.clientY) return;
      hoverLockedRef.current = false;
      setHoverLocked(false);
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useEffect(() => {
    if (!focusedBlockId) return;
    const block = blocks.find((item) => item.id === focusedBlockId);
    if (!block || !getSlashCommand(block.content)) setSlashSuppressed(false);
  }, [blocks, focusedBlockId]);

  useEffect(() => {
    if (!iconPickerOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!iconAnchorRef.current?.contains(event.target as Node)) {
        setIconPickerOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIconPickerOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [iconPickerOpen]);

  const rememberIcon = (emoji: string) => {
    setRecentIcons((prev) => [emoji, ...prev.filter((item) => item !== emoji)].slice(0, 16));
  };

  const handleSelectIcon = (emoji: string, keepOpen = false) => {
    onUpdateIcon(file.id, emoji);
    rememberIcon(emoji);
    if (!keepOpen) setIconPickerOpen(false);
  };

  const commitTitle = (value: string) => {
    const trimmed = value.replace(/[\\/]/g, '').trim();
    const stored = noteEditorTitle(file);
    // A generated "New note" file keeps its name when the title field is cleared.
    if (!trimmed && !stored) return;
    if (trimmed === stored) return;
    onUpdateTitle(file.id, `${trimmed || 'New note'}.md`);
  };

  const handleTitleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter') return;
    // The title wraps on its own. Enter still opens the page body, and never inserts a break.
    event.preventDefault();
    if (event.shiftKey) return;
    const block: NoteBlock = {
      id: createBlockId(),
      type: 'paragraph',
      content: '',
    };
    titleEnterBlockRef.current = block.id;
    bodyCaretArmedRef.current = true;
    const trimmedTitle = titleDraft.replace(/[\\/]/g, '').trim();
    const storedTitle = noteEditorTitle(file);
    const unchanged = trimmedTitle === storedTitle || (!trimmedTitle && !storedTitle);
    const nextName = `${trimmedTitle || 'New note'}.md`;
    const willRename = !unchanged && nextName !== file.name;
    titleEnterOriginRef.current = willRename ? file.id : null;
    onTitleEnterFocus?.(file.id, block.id);
    onAutoFocusTitleRef.current?.();
    commitBlocks([block, ...blocksRef.current], 'BlockNote insertBlock at start');
    setBodyCaretRequest((request) => request + 1);
    // Leave the title so the rename runs, the same as leaving the field.
    // The body takes the caret on the next frame.
    event.currentTarget.blur();
  };
  const menuBlock =
    flattenBlocks(blocks).find((block) => block.id === (turnIntoBlockId ?? focusedBlockId)) ?? null;
  const menu = menuBlock ? resolveMenu(menuBlock, menuBlock.content) : null;
  const menuEntries = menu ? entriesFor(menu) : [];
  const menuKey = menu ? `${menu.blockId}:${menu.query}:${menu.fromButton}` : '';
  if (menuKeyRef.current !== menuKey) {
    menuKeyRef.current = menuKey;
    if (slashIndex !== 0) setSlashIndex(0);
  }
  const highlighted = menuEntries.length ? Math.min(slashIndex, menuEntries.length - 1) : 0;

  useEffect(() => {
    if (!menuKey) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuAnchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setTurnIntoBlockId(null);
      suppressSlash(focusedBlockIdRef.current);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [menuKey]);

  const bindRichField = (block: NoteBlock) => ({
    ref: (el: RichTextFieldHandle | null) => {
      richRefs.current[block.id] = el;
    },
    value: block.content,
    onChange: (value: string) => handleBlockChange(block.id, value),
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => handleBlockKeyDown(event, block),
    onFocus: () => handleBlockFocus(block.id),
    onBlur: () => handleBlockBlur(block.id),
  });

  const bindField = (block: NoteBlock) => ({
    ref: (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      inputRefs.current[block.id] = el;
    },
    value: block.content,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      handleBlockChange(block.id, event.target.value),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      handleBlockKeyDown(event, block),
    onFocus: () => handleBlockFocus(block.id),
    onBlur: () => handleBlockBlur(block.id),
    'aria-expanded': menu?.blockId === block.id ? true : undefined,
    'aria-controls': menu?.blockId === block.id ? 'block-slash-menu' : undefined,
    'aria-autocomplete': 'list' as const,
  });

  const linkedLabel = (block: NoteBlock) => {
    if (block.linkKind === 'chat') return block.content || 'Open linked page';
    const linked = block.linkTargetId
      ? vaultNotes.find((note) => note.id === block.linkTargetId)
      : undefined;
    if (linked) return noteDisplayTitle(linked);
    return block.content || (block.type === 'page' ? 'Untitled subpage' : 'Open linked page');
  };

  function renderBlockList(list: NoteBlock[]) {
    return list.map((block) => {
                  const activeBlock = block.id === focusedBlockId && block.type !== 'paperCard';
                  return (
                    <React.Fragment key={block.id}>
                    <div
                      ref={menu?.blockId === block.id ? menuAnchorRef : undefined}
                      data-block-id={block.id}
                      data-block-type={block.type}
                      data-active={activeBlock ? 'true' : undefined}
                      className={`group relative rounded-lg ${
                        block.type === 'paperCard'
                          ? ''
                          : `${activeBlock ? 'bg-zinc-100/70' : ''} ${hoverLocked ? '' : 'hover:bg-zinc-100/70'} ${
                              block.color ? BLOCK_COLOR_CLASS[block.color] ?? '' : ''
                            }`
                      } ${menu?.blockId === block.id ? 'z-20' : ''} ${
                        dropBeforeId === block.id ? 'ring-2 ring-indigo-300' : ''
                      }`}
                      onDragOver={(event) => {
                        if (!dragBlockId || dragBlockId === block.id) return;
                        event.preventDefault();
                        setDropBeforeId(block.id);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (!dragBlockId) return;
                        const idx = blocks.findIndex((b) => b.id === block.id);
                        moveBlockToIndex(dragBlockId, idx);
                        setDragBlockId(null);
                        setDropBeforeId(null);
                      }}
                    >
                      {block.type !== 'paperCard' && block.type !== 'referencesTable' && (
                      <div className={`${
                        block.id === focusedBlockId
                          ? 'opacity-100'
                          : `opacity-0${hoverLocked ? '' : ' group-hover:opacity-100'}`
                      } transition-opacity flex items-center gap-0.5 absolute -left-14 top-1.5 text-zinc-400`}>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => handleAddBlockAfter(block.id)}
                          className="p-1 hover:text-zinc-800 hover:bg-zinc-200/70 rounded cursor-pointer"
                          title="Insert block below"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          draggable
                          onMouseDown={(event) => event.preventDefault()}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', block.id);
                            setDragBlockId(block.id);
                          }}
                          onDragEnd={() => {
                            setDragBlockId(null);
                            setDropBeforeId(null);
                          }}
                          onClick={() => {
                            setSlashIndex(0);
                            if (turnIntoBlockId === block.id) {
                              setTurnIntoBlockId(null);
                              return;
                            }
                            openingMenuForRef.current = block.id;
                            setTurnIntoBlockId(block.id);
                            focusBlock(block.id, block.content.length);
                          }}
                          className="p-1 hover:text-zinc-800 hover:bg-zinc-200/70 rounded cursor-grab active:cursor-grabbing"
                          title="Drag to reorder, click to turn into"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      )}

                      <div className="px-2.5 py-1.5">
                        {block.type === 'h1' && (
                          <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                            <RichTextField
                              ref={bindRichField(block).ref}
                              value={block.content}
                              onChange={bindRichField(block).onChange}
                              onFocus={bindRichField(block).onFocus}
                              onBlur={bindRichField(block).onBlur}
                              onKeyDown={bindRichField(block).onKeyDown}
                              placeholder="Heading 1"
                              singleLine
                              className="w-full bg-transparent text-xl font-bold text-zinc-900 focus:outline-none mt-2"
                            />
                          </NoteField>
                        )}

                        {block.type === 'h2' && (
                          <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                            <RichTextField
                              ref={bindRichField(block).ref}
                              value={block.content}
                              onChange={bindRichField(block).onChange}
                              onFocus={bindRichField(block).onFocus}
                              onBlur={bindRichField(block).onBlur}
                              onKeyDown={bindRichField(block).onKeyDown}
                              placeholder="Heading 2"
                              singleLine
                              className="w-full bg-transparent text-base font-semibold text-zinc-800 focus:outline-none mt-1"
                            />
                          </NoteField>
                        )}

                        {block.type === 'h3' && (
                          <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                            <RichTextField
                              ref={bindRichField(block).ref}
                              value={block.content}
                              onChange={bindRichField(block).onChange}
                              onFocus={bindRichField(block).onFocus}
                              onBlur={bindRichField(block).onBlur}
                              onKeyDown={bindRichField(block).onKeyDown}
                              placeholder="Heading 3"
                              singleLine
                              className="w-full bg-transparent text-sm font-semibold text-zinc-800 focus:outline-none"
                            />
                          </NoteField>
                        )}

                        {block.type === 'paragraph' && (
                          <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                            <RichTextField
                              value={block.content}
                              placeholder="Type '/' for commands"
                              className="w-full min-h-[1.5rem] bg-transparent text-sm text-zinc-700 leading-relaxed"
                              onChange={(value) => handleBlockChange(block.id, value)}
                              onFocus={() => handleBlockFocus(block.id)}
                              onBlur={() => handleBlockBlur(block.id)}
                              onKeyDown={(event) =>
                                handleBlockKeyDown(
                                  event as unknown as React.KeyboardEvent<HTMLTextAreaElement>,
                                  block
                                )
                              }
                            />
                          </NoteField>
                        )}

                        {block.type === 'numbered' && (
                          <div className="flex items-start gap-2.5">
                            <span className="text-zinc-500 font-medium select-none mt-0.5 tabular-nums">
                              {block.listIndex ?? 1}.
                            </span>
                            <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField} className="min-w-0 flex-1">
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="List item"
                                singleLine
                                className="w-full bg-transparent text-sm text-zinc-700 focus:outline-none"
                              />
                            </NoteField>
                          </div>
                        )}

                        {block.type === 'quote' && (
                          <div className="border-l-2 border-zinc-300 pl-3">
                            <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="Quote"
                                className="w-full bg-transparent text-sm text-zinc-600 italic leading-relaxed"
                              />
                            </NoteField>
                          </div>
                        )}

                        {block.type === 'toggle' && (
                          <div className="space-y-1">
                            <div className="flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  commitBlocks(
                                    mapBlockById(blocks, block.id, (b) => ({
                                      ...b,
                                      toggleOpen: !b.toggleOpen,
                                    })),
                                    'toggle open'
                                  )
                                }
                                className="mt-0.5 text-zinc-500 cursor-pointer"
                              >
                                <ChevronRight
                                  className={`w-4 h-4 transition-transform ${block.toggleOpen !== false ? 'rotate-90' : ''}`}
                                />
                              </button>
                              <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField} className="min-w-0 flex-1">
                                <RichTextField
                                  ref={bindRichField(block).ref}
                                  value={block.content}
                                  onChange={bindRichField(block).onChange}
                                  onFocus={bindRichField(block).onFocus}
                                  onBlur={bindRichField(block).onBlur}
                                  onKeyDown={bindRichField(block).onKeyDown}
                                  placeholder="Toggle"
                                  singleLine
                                  className="w-full bg-transparent text-sm font-medium text-zinc-800 focus:outline-none"
                                />
                              </NoteField>
                            </div>
                          </div>
                        )}

                        {block.type === 'divider' && <hr className="border-zinc-200" />}

                        {block.type === 'page' && (
                          <div className="space-y-2">
                            <div className="flex w-full items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSubpageId((current) =>
                                    current === block.id ? null : block.id
                                  )
                                }
                                className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                              >
                                <FileText className="h-4 w-4 shrink-0" />
                                <span className="truncate text-left">{linkedLabel(block)}</span>
                              </button>
                              <button
                                type="button"
                                title="Open in tab"
                                onClick={() => block.linkTargetId && onOpenLinkedFile?.(block.linkTargetId, 'note')}
                                className="rounded-lg border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50 cursor-pointer"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </button>
                            </div>
                            {expandedSubpageId === block.id && block.linkTargetId ? (
                              <div className="rounded-xl border border-zinc-200 bg-white p-2">
                                {(() => {
                                  const child = vaultNotes.find((n) => n.id === block.linkTargetId);
                                  if (!child) {
                                    return (
                                      <p className="text-sm text-zinc-500 px-2 py-4">Subpage not found.</p>
                                    );
                                  }
                                  return (
                                    <BlockNoteEditor
                                      embedded
                                      file={child}
                                      vaultNotes={vaultNotes}
                                      onUpdateBlocks={onUpdateBlocks}
                                      onUpdateTitle={onUpdateTitle}
                                      onUpdateIcon={onUpdateIcon}
                                      onOpenLinkedFile={onOpenLinkedFile}
                                      onCreateChildPage={onCreateChildPage}
                                    />
                                  );
                                })()}
                              </div>
                            ) : null}
                          </div>
                        )}

                        {block.type === 'image' && block.assetPath && (
                          <button
                            className="group/image relative w-full text-left rounded-xl border border-zinc-200 bg-zinc-50 p-2"
                            onMouseDown={(event) => event.preventDefault()}
                            type="button"
                          >
                            <NoteImageBlock
                              block={block}
                              onResize={(width) =>
                                commitBlocks(
                                  mapBlockById(blocks, block.id, (b) => ({ ...b, imageWidth: width })),
                                  'image width'
                                )
                              }
                              onAlign={(imageAlign) =>
                                commitBlocks(
                                  mapBlockById(blocks, block.id, (b) => ({ ...b, imageAlign })),
                                  'image align'
                                )
                              }
                            />
                            <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="Caption"
                                singleLine
                                className="mt-2 w-full bg-transparent text-xs text-zinc-600 px-1"
                              />
                            </NoteField>
                          </button>
                        )}

                        {block.type === 'bookmark' && (
                          <a
                            href={block.assetPath || block.content}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50"
                          >
                            <Bookmark className="h-4 w-4" />
                            {block.content || block.assetPath}
                          </a>
                        )}

                        {block.type === 'table' && (
                          <div className="note-table-wrap group/table rounded-xl border border-zinc-200">
                            <div className="flex gap-1 border-b border-zinc-100 p-1 opacity-0 group-hover/table:opacity-100">
                              <button
                                type="button"
                                className="rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                                onClick={() => {
                                  const cells = block.tableCells ?? [['', '']];
                                  const cols = cells[0]?.length ?? 2;
                                  const next = [...cells, Array(cols).fill('')];
                                  commitBlocks(
                                    mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: next })),
                                    'table add row'
                                  );
                                }}
                              >
                                <PlusCircle className="inline h-3.5 w-3.5" /> Row
                              </button>
                              <button
                                type="button"
                                className="rounded px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                                onClick={() => {
                                  const cells = (block.tableCells ?? [['', '']]).map((row) => [...row, '']);
                                  commitBlocks(
                                    mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })),
                                    'table add col'
                                  );
                                }}
                              >
                                <PlusCircle className="inline h-3.5 w-3.5" /> Col
                              </button>
                            </div>
                            <table className="note-table text-sm text-zinc-800">
                              <colgroup>
                                {tableColumnWidths(block.tableCells ?? [['', '']]).map((width, index) => (
                                  <col key={index} style={{ width }} />
                                ))}
                                <col className="note-table-actions" />
                              </colgroup>
                              <tbody>
                                {(block.tableCells ?? [['', '']]).map((row, rowIndex) => (
                                  <tr key={rowIndex} className="border-t border-zinc-100 first:border-t-0 group/row">
                                    {row.map((cell, cellIndex) => (
                                      <td key={cellIndex} className="border-l border-zinc-100 p-1 align-top first:border-l-0">
                                        <TableCellEditor
                                          value={cell}
                                          onChange={(nextValue) => {
                                            const cells = (block.tableCells ?? [['', '']]).map((r, ri) =>
                                              ri === rowIndex
                                                ? r.map((c, ci) => (ci === cellIndex ? nextValue : c))
                                                : r
                                            );
                                            commitBlocks(
                                              mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })),
                                              'table edit'
                                            );
                                          }}
                                        />
                                      </td>
                                    ))}
                                    <td className="w-6 p-0 align-middle">
                                      <button
                                        type="button"
                                        title="Delete row"
                                        className="opacity-0 group-hover/row:opacity-100 p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                        onClick={() => {
                                          const cells = (block.tableCells ?? []).filter((_, ri) => ri !== rowIndex);
                                          if (cells.length === 0) return;
                                          commitBlocks(
                                            mapBlockById(blocks, block.id, (b) => ({ ...b, tableCells: cells })),
                                            'table delete row'
                                          );
                                        }}
                                      >
                                        <MinusCircle className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {block.type === 'columnList' && (
                          <div className="grid grid-cols-2 gap-3">
                            {(block.children ?? []).map((column) => (
                              <div key={column.id} className="rounded-xl border border-zinc-200 p-2 min-h-[80px]">
                                {(column.children ?? []).map((child) => (
                                  <p key={child.id} className="text-sm text-zinc-700">
                                    {child.content}
                                  </p>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}

                        {block.type === 'bullet' && (
                          <div className="flex items-start gap-2.5">
                            <span className="text-indigo-600 font-bold select-none mt-0.5">•</span>
                            <NoteField
                              fieldKey={block.id}
                              value={block.content}
                              pin={pinnedChat}
                              resolveField={resolveField}
                              className="min-w-0 flex-1"
                            >
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="List item"
                                singleLine
                                className="w-full bg-transparent text-sm text-zinc-700 focus:outline-none"
                              />
                            </NoteField>
                          </div>
                        )}

                        {block.type === 'todo' && (
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => handleToggleTodo(block.id)}
                              className="mt-0.5 text-indigo-600 hover:text-indigo-500 cursor-pointer shrink-0"
                            >
                              {block.checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4 text-zinc-400" />
                              )}
                            </button>
                            <NoteField
                              fieldKey={block.id}
                              value={block.content}
                              pin={pinnedChat}
                              resolveField={resolveField}
                              className="min-w-0 flex-1"
                            >
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="To-do"
                                singleLine
                                className={`w-full bg-transparent text-sm focus:outline-none ${
                                  block.checked ? 'line-through text-zinc-400' : 'text-zinc-800'
                                }`}
                              />
                            </NoteField>
                          </div>
                        )}

                        {block.type === 'callout' && (
                          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200/80">
                            <span className="text-lg select-none">{block.calloutIcon || '💡'}</span>
                            <NoteField
                              fieldKey={block.id}
                              value={block.content}
                              pin={pinnedChat}
                              resolveField={resolveField}
                              className="min-w-0 flex-1"
                            >
                              <RichTextField
                                ref={bindRichField(block).ref}
                                value={block.content}
                                onChange={bindRichField(block).onChange}
                                onFocus={bindRichField(block).onFocus}
                                onBlur={bindRichField(block).onBlur}
                                onKeyDown={bindRichField(block).onKeyDown}
                                placeholder="Callout"
                                className="w-full bg-transparent text-sm text-indigo-950 leading-relaxed"
                              />
                            </NoteField>
                          </div>
                        )}

                        {block.type === 'paperCard' && (
                          <article className="rounded-xl border border-zinc-200 bg-gradient-to-br from-zinc-50 to-white p-4 shadow-2xs space-y-3">
                            <div className="space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-teal-800/80">
                                Paper
                              </div>
                              <h3 className="text-base font-semibold text-zinc-900 leading-snug">
                                {block.paperTitle || 'Untitled source'}
                              </h3>
                              <p className="text-[11px] text-zinc-500">
                                {block.paperAuthors || '—'}
                                {block.paperYear ? ` · ${block.paperYear}` : ''}
                                {block.paperUrl && block.paperUrl.startsWith('http') ? (
                                  <>
                                    {' · '}
                                    <a
                                      href={block.paperUrl}
                                      className="text-indigo-700 hover:underline"
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Link
                                    </a>
                                  </>
                                ) : null}
                              </p>
                            </div>
                            <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                              <textarea
                                ref={(el) => {
                                  inputRefs.current[block.id] = el;
                                }}
                                rows={Math.max(3, Math.ceil(block.content.length / 72))}
                                value={block.content}
                                onChange={(e) => handleBlockChange(block.id, e.target.value)}
                                onFocus={() => handleBlockFocus(block.id)}
                                onBlur={() => handleBlockBlur(block.id)}
                                placeholder="How this paper relates to your research question…"
                                className="w-full bg-white/80 text-sm text-zinc-800 leading-relaxed resize-none rounded-lg border border-zinc-200/90 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-teal-500/30"
                              />
                            </NoteField>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => onChatWithPaper?.(file.id, block)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                                Chat with paper
                              </button>
                              <button
                                type="button"
                                onClick={() => onSaveClaimFromPaper?.(file.id, block)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                Save claim to References
                              </button>
                            </div>
                          </article>
                        )}

                        {block.type === 'pageLink' && (
                          <button
                            type="button"
                            onClick={() =>
                              block.linkTargetId &&
                              onOpenLinkedFile?.(block.linkTargetId, block.linkKind ?? 'note')
                            }
                            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          >
                            {block.linkKind === 'chat' ? (
                              <MessageSquare className="h-3.5 w-3.5" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                            {linkedLabel(block)}
                          </button>
                        )}

                        {block.type === 'referencesTable' && (
                          <ReferencesTable
                            records={block.records ?? []}
                            onChange={(next: ReferenceRecord[], detail) => {
                              const updated = blocks.map((b) =>
                                b.id === block.id ? { ...b, records: next } : b
                              );
                              commitBlocks(updated, detail);
                            }}
                          />
                        )}

                        {block.type === 'code' && (
                          <div className="rounded-xl bg-zinc-50 border border-zinc-200/90 p-3 font-mono text-xs shadow-2xs">
                            <div className="flex items-center justify-between text-[10px] text-zinc-500 pb-1.5 mb-1.5 border-b border-zinc-200">
                              <span className="font-semibold text-zinc-600">{block.language || 'json'}</span>
                              <span>BlockNote Code Block</span>
                            </div>
                            <NoteField fieldKey={block.id} value={block.content} pin={pinnedChat} resolveField={resolveField}>
                              <textarea
                                {...bindField(block)}
                                data-grow="true"
                                rows={2}
                                spellCheck={false}
                                className="w-full min-h-[calc(2*1.625*1em)] bg-transparent text-emerald-800 focus:outline-none resize-none overflow-hidden leading-relaxed"
                              />
                            </NoteField>
                          </div>
                        )}
                      </div>
                    </div>
                    {block.children?.length &&
                    (block.type !== 'toggle' || block.toggleOpen !== false) ? (
                      <div className="ml-5 space-y-1.5 border-l border-zinc-100 pl-2">
                        {renderBlockList(block.children)}
                      </div>
                    ) : null}
                  </React.Fragment>
                  );
    });
  }

  const titleHoverAction = `inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer ${
    iconPickerOpen
      ? 'pointer-events-auto opacity-100'
      : 'pointer-events-none opacity-0 group-hover/title:pointer-events-auto group-hover/title:opacity-100'
  }`;
  const showAddCover = !embedded && !file.cover && !!onUpdateCover;
  const typedTitle = titleDraft.replace(/\s+/g, ' ').trim();
  const breadcrumbCurrentTitle =
    typedTitle && !isGeneratedNoteTitle(typedTitle) ? typedTitle : noteDisplayTitle(file);

  return (
    <div
      ref={editorRootRef}
      data-note-editor="true"
      className="relative flex flex-col h-full bg-white text-zinc-900 select-text"
    >
      {!embedded && (
        <div className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-transparent px-3 py-1.5">
          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 flex-1 items-center text-sm leading-5 text-zinc-700"
          >
            {breadcrumbNotes.map((crumb, index) => (
              <React.Fragment key={crumb.id}>
                {index > 0 ? (
                  <span className="mx-1.5 shrink-0 select-none text-zinc-300" aria-hidden>
                    /
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => onOpenBreadcrumb?.(crumb.id)}
                  title={noteDisplayTitle(crumb)}
                  className="inline-flex min-w-0 max-w-[min(100%,14rem)] items-center gap-1.5 rounded-md py-0.5 hover:bg-zinc-100 cursor-pointer"
                >
                  <BreadcrumbIcon icon={crumb.icon} />
                  <span className="truncate">{noteDisplayTitle(crumb)}</span>
                </button>
              </React.Fragment>
            ))}
            {breadcrumbNotes.length > 0 ? (
              <span className="mx-1.5 shrink-0 select-none text-zinc-300" aria-hidden>
                /
              </span>
            ) : null}
            <span
              className="inline-flex min-w-0 items-center gap-1.5 truncate font-normal text-zinc-900"
              aria-current="page"
            >
              <BreadcrumbIcon icon={file.icon} />
              <span className="truncate">{breadcrumbCurrentTitle}</span>
            </span>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5">
            {file.updatedAt ? (
              <span className="min-w-0 truncate text-[11px] text-zinc-400">Edited {file.updatedAt}</span>
            ) : null}
            {onToggleFavorite ? (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                className="inline-flex shrink-0 items-center rounded-md p-1 text-zinc-400 hover:bg-zinc-100 cursor-pointer"
              >
                <Star
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'}`}
                />
              </button>
            ) : null}
          </div>
        </div>
      )}
      {/* Editor Body */}
      <div
        data-note-scroll="true"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes(CHAT_DROP_MIME)) event.preventDefault();
        }}
        onDrop={(event) => {
          const raw =
            event.dataTransfer.getData(CHAT_DROP_MIME) ||
            event.dataTransfer.getData('text/plain');
          const payload = parseChatDropPayload(raw);
          if (!payload) return;
          event.preventDefault();
          const linkBlock: NoteBlock = {
            id: createBlockId(),
            type: 'pageLink',
            content: payload.name,
            linkKind: payload.kind,
            linkTargetId: payload.id,
          };
          commitBlocks([...blocks, linkBlock], `Linked ${payload.kind} ${payload.name}`);
        }}
      >
        <div className="flex w-full flex-1 flex-col">
        <div className="mx-auto w-full min-w-0 max-w-2xl px-8 pt-7">
              {!embedded && file.cover && (
                <NoteCoverBanner cover={file.cover} onUpdateCover={onUpdateCover} />
              )}
              {/* Document Header */}
              <div ref={iconAnchorRef} className="group/title relative mb-8">
                <div className="relative">
                  {(!file.icon || showAddCover) && (
                    <div className={`flex flex-wrap items-center gap-1 ${file.icon ? 'mb-1' : 'mb-2'}`}>
                      {!file.icon && (
                        <button
                          type="button"
                          onClick={() => setIconPickerOpen(true)}
                          aria-label="Add icon"
                          aria-expanded={iconPickerOpen}
                          className={titleHoverAction}
                        >
                          <Smile className="h-4 w-4" />
                          Add icon
                        </button>
                      )}
                      {showAddCover && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCover?.('gradient:linear-gradient(135deg,#e0e7ff,#fce7f3)');
                          }}
                          aria-label="Add cover"
                          className={titleHoverAction}
                        >
                          <ImageIcon className="h-4 w-4" />
                          Add cover
                        </button>
                      )}
                    </div>
                  )}
                  {file.icon ? (
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen((open) => !open)}
                      aria-label="Change icon"
                      aria-expanded={iconPickerOpen}
                      title="Change icon"
                      className={`mb-3 block rounded-xl px-1 text-[68px] leading-none cursor-pointer ${
                        iconPickerOpen ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                      }`}
                    >
                      {file.icon}
                    </button>
                  ) : null}
                  {iconPickerOpen && (
                    <EmojiPicker
                      current={file.icon}
                      recent={recentIcons}
                      onSelect={handleSelectIcon}
                      onRemove={
                        file.icon
                          ? () => {
                              onUpdateIcon(file.id, '');
                              setIconPickerOpen(false);
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
                <NoteField fieldKey="title" value={titleDraft} pin={pinnedChat} resolveField={resolveField}>
                  <textarea
                    ref={titleRef}
                    rows={1}
                    data-grow="true"
                    value={titleDraft}
                    autoFocus={autoFocusTitle && !titleEnterFocusId}
                    onChange={(e) => {
                      noteHistory('coalesce', 'type:title');
                      setTitleDraft(singleLineTitle(e.target.value));
                      if (pinnedChatRef.current?.fieldKey === 'title') setPinnedChat(null);
                    }}
                    onBlur={() => commitTitle(titleDraftRef.current)}
                    onKeyDown={handleTitleKeyDown}
                    className="block w-full min-w-0 resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent text-[40px] font-bold leading-[1.2] tracking-tight text-zinc-900 focus:outline-none placeholder:text-zinc-300"
                    placeholder="New note"
                  />
                </NoteField>
              </div>

              <NoteBlockNoteCanvas
                fileId={file.id}
                parentFileId={file.id}
                blocks={blocks}
                caretBlockId={titleEnterFocusId || titleEnterBlockRef.current}
                caretRequest={bodyCaretRequest}
                onCaretPlaced={releaseTitleEnterCaret}
                onUpdateBlocks={onUpdateBlocks}
                onChatWithPaper={
                  onChatWithPaper ? (block) => onChatWithPaper(file.id, block) : undefined
                }
                onSaveClaimFromPaper={
                  onSaveClaimFromPaper
                    ? (block) => onSaveClaimFromPaper(file.id, block)
                    : undefined
                }
                onOpenLinkedFile={onOpenLinkedFile}
                onCreateChildPage={onCreateChildPage}
                vaultNotes={vaultNotes}
              />
        </div>
        <div className="min-h-[12vh] flex-1" aria-hidden="true" />
        </div>
      </div>
      {textMenu && (
        <SelectionToolbar
          anchor={{ left: textMenu.left, top: textMenu.top, bottom: textMenu.bottom }}
          actions={[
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
                if (!url) return;
                wrapSelectionWith('[', `](${url})`);
              },
            },
          ]}
        />
      )}
    </div>
  );
};

function NoteImageBlock({
  block,
  onResize,
  onAlign,
}: {
  block: NoteBlock;
  onResize: (width: number) => void;
  onAlign: (align: 'left' | 'center' | 'full') => void;
}) {
  const width = block.imageWidth ?? undefined;
  const align = block.imageAlign ?? 'left';
  const wrap =
    align === 'full'
      ? 'w-full'
      : align === 'center'
        ? 'mx-auto block'
        : 'block';
  return (
    <div className="relative">
      <div className="mb-1 flex gap-1 opacity-0 group-hover/image:opacity-100">
        <button type="button" className="rounded p-1 hover:bg-zinc-200 cursor-pointer" onClick={() => onAlign('left')}>
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button type="button" className="rounded p-1 hover:bg-zinc-200 cursor-pointer" onClick={() => onAlign('center')}>
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button type="button" className="rounded p-1 hover:bg-zinc-200 cursor-pointer" onClick={() => onAlign('full')}>
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className={`relative inline-block max-w-full ${wrap}`} style={width ? { width } : undefined}>
        {block.assetPath ? <AssetImage assetPath={block.assetPath} alt={block.content || 'image'} /> : null}
        <button
          type="button"
          aria-label="Resize image"
          className="absolute bottom-1 right-1 h-4 w-4 cursor-ew-resize rounded bg-white/80 border border-zinc-200 opacity-0 group-hover/image:opacity-100"
          onMouseDown={(event) => {
            event.preventDefault();
            const startX = event.clientX;
            const startW = width ?? 320;
            const onMove = (move: MouseEvent) => onResize(Math.max(120, startW + (move.clientX - startX)));
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
        />
      </div>
    </div>
  );
}

function NoteCoverBanner({
  cover,
  onUpdateCover,
}: {
  cover: string;
  onUpdateCover?: (cover: string) => void;
}) {
  const isGradient = cover.startsWith('gradient:');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (isGradient) {
      setImageUrl(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      if (!window.daedalus?.readAsset) return;
      try {
        const bytes = (await window.daedalus.readAsset(cover)) as Uint8Array;
        const blob = new Blob([bytes]);
        const url = URL.createObjectURL(blob);
        if (!cancelled) setImageUrl(url);
      } catch {
        if (!cancelled) setImageUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cover, isGradient]);
  useEffect(
    () => () => {
      if (imageUrl && imageUrl.startsWith('blob:')) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl]
  );
  const backgroundImage = isGradient
    ? cover.replace(/^gradient:/, '')
    : imageUrl
      ? `url("${imageUrl}")`
      : undefined;
  return (
    <div
      className="relative -mx-8 mb-6 h-44 w-[calc(100%+4rem)] overflow-hidden rounded-xl bg-cover bg-center bg-zinc-100"
      style={backgroundImage ? { backgroundImage } : undefined}
    >
      {onUpdateCover && (
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateCover('')}
            className="rounded-md bg-black/40 px-2 py-1 text-xs text-white hover:bg-black/55 cursor-pointer"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!window.daedalus) return;
              const rel = (await window.daedalus.copyAsset()) as string | null;
              if (rel) onUpdateCover(rel);
            }}
            className="rounded-md bg-black/40 px-2 py-1 text-xs text-white hover:bg-black/55 cursor-pointer"
          >
            Upload Image
          </button>
        </div>
      )}
    </div>
  );
}

function AssetImage({ assetPath, alt }: { assetPath: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!window.daedalus?.readAsset) return;
      try {
        const bytes = (await window.daedalus.readAsset(assetPath)) as Uint8Array;
        const blob = new Blob([bytes]);
        const url = URL.createObjectURL(blob);
        if (!cancelled) setSrc(url);
      } catch {
        if (!cancelled) setSrc(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assetPath]);
  if (!src) return <div className="text-xs text-zinc-400 p-4">Loading image…</div>;
  return <img src={src} alt={alt} className="max-h-80 w-full object-contain" />;
}
