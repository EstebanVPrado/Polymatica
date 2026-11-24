/** Spec-aligned note editor (slash menu, paper cards, references table). Persisted as Markdown via the main process. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { noteBlocksMatch } from '@shared/markdown';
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
} from 'lucide-react';
import { BlockType, NoteBlock, ReferenceRecord, WorkspaceFile } from '@shared/types';
import { ReferencesTable } from './ReferencesTable';
import { EmojiPicker } from './EmojiPicker';

interface BlockNoteEditorProps {
  file: WorkspaceFile;
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  onUpdateTitle: (fileId: string, newTitle: string) => void;
  onUpdateIcon: (fileId: string, icon: string) => void;
  onChatWithPaper?: (noteFileId: string, block: NoteBlock) => void;
  onSaveClaimFromPaper?: (noteFileId: string, block: NoteBlock) => void;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat') => void;
  /** Drop the highlighted passage into the chat beside this note. */
  onSendToChat?: (text: string) => void;
  /** Place the caret in the title. Set for a note the user just created. */
  autoFocusTitle?: boolean;
  onAutoFocusTitle?: () => void;
  /** Block created by Enter in the title. Survives the rename that saves a new note. */
  titleEnterFocusId?: string | null;
  onTitleEnterFocus?: (fileId: string, blockId: string) => void;
  onTitleEnterFocusConsumed?: () => void;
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
    type === 'code'
  );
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

function textRows(content: string, charsPerLine: number) {
  if (!content) return 1;
  return content.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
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
          <div className="px-2.5 py-3 text-xs text-zinc-500">No matching commands</div>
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
  x: number;
  y: number;
  text: string;
  start: number;
  end: number;
};

function commandPrefix() {
  const mac =
    window.daedalus?.platform === 'darwin' || /Mac|iPhone|iPad/.test(navigator.platform);
  return mac ? '⌘' : 'Ctrl+';
}

function selectedFieldText(target: HTMLInputElement | HTMLTextAreaElement) {
  const start = target.selectionStart ?? 0;
  const end = target.selectionEnd ?? 0;
  if (start === end) return '';
  return target.value.slice(Math.min(start, end), Math.max(start, end));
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

function TextMenuItem({
  label,
  shortcut,
  onClick,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-[5px] px-2.5 py-[6px] text-left text-[13px] text-white hover:bg-white/15"
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut ? (
        <span className="shrink-0 text-[12px] tracking-wide text-white/45">{shortcut}</span>
      ) : null}
    </button>
  );
}

function TextSelectionMenu({
  x,
  y,
  onCut,
  onCopy,
  onSendToChat,
}: {
  x: number;
  y: number;
  onCut: () => void;
  onCopy: () => void;
  onSendToChat?: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: y, left: x });
  const mod = commandPrefix();

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    const edge = 8;
    const left = Math.max(edge, Math.min(x, window.innerWidth - rect.width - edge));
    const top = Math.max(edge, Math.min(y, window.innerHeight - rect.height - edge));
    setPos((prev) => (prev.top === top && prev.left === left ? prev : { top, left }));
  }, [x, y]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      data-text-menu="true"
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onContextMenu={(event) => event.preventDefault()}
      style={{ top: pos.top, left: pos.left }}
      className="fixed z-[80] w-max min-w-[220px] max-w-[320px] rounded-[10px] border border-white/10 bg-[#2c2c2e]/95 p-1 text-white shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
    >
      <TextMenuItem label="Cut" shortcut={`${mod}X`} onClick={onCut} />
      <TextMenuItem label="Copy" shortcut={`${mod}C`} onClick={onCopy} />
      {onSendToChat ? (
        <>
          <div className="mx-2 my-1 h-px bg-white/15" />
          <TextMenuItem label="Send to chat" onClick={onSendToChat} />
        </>
      ) : null}
    </div>,
    document.body
  );
}

/** Fresh notes keep a generated filename so the title field can stay empty. */
function isPlaceholderNoteName(name: string): boolean {
  return /^New note( \d+)?$/.test(name.replace(/\.md$/, ''));
}

function titleFromFileName(name: string): string {
  const base = name.replace(/\.md$/, '');
  return isPlaceholderNoteName(base) ? '' : base;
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
  autoFocusTitle = false,
  onAutoFocusTitle,
  titleEnterFocusId = null,
  onTitleEnterFocus,
  onTitleEnterFocusConsumed,
}) => {
  const [turnIntoBlockId, setTurnIntoBlockId] = useState<string | null>(null);
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  // Enter leaves the pointer over the previous block, so CSS :hover would keep
  // that block highlighted. While locked, only the focused block is highlighted.
  const [hoverLocked, setHoverLocked] = useState(false);
  const [slashSuppressed, setSlashSuppressed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [textMenu, setTextMenu] = useState<TextSelectionMenuState | null>(null);
  const [recentIcons, setRecentIcons] = useState<string[]>([]);
  const [titleFileId, setTitleFileId] = useState(file.id);
  const [titleSourceName, setTitleSourceName] = useState(file.name);
  const [titleDraft, setTitleDraft] = useState(() => titleFromFileName(file.name));
  if (titleFileId !== file.id || titleSourceName !== file.name) {
    setTitleFileId(file.id);
    setTitleSourceName(file.name);
    setTitleDraft(titleFromFileName(file.name));
  }
  const iconAnchorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const titleEnterBlockRef = useRef<string | null>(null);
  const titleEnterOriginRef = useRef<string | null>(null);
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
  const editorRootRef = useRef<HTMLDivElement>(null);
  const menuTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const selectionGesture = useRef<{
    el: HTMLInputElement | HTMLTextAreaElement;
    start: number;
    end: number;
    text: string;
    kept: boolean;
  } | null>(null);
  const titleDraftRef = useRef(titleDraft);
  titleDraftRef.current = titleDraft;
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
  });
  const incomingBlocks = file.blocks || [];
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
  } else if (!noteBlocksMatch(blocksRef.current, incomingBlocks)) {
    blocksRef.current = incomingBlocks;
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
  const isOurField = (
    target: EventTarget | null
  ): target is HTMLInputElement | HTMLTextAreaElement => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return false;
    if (target === titleRef.current) return true;
    return Object.values(inputRefs.current).some((field) => field === target);
  };

  const fieldKey = (target: HTMLInputElement | HTMLTextAreaElement) => {
    if (target === titleRef.current) return 'type:title';
    const id = Object.entries(inputRefs.current).find(([, field]) => field === target)?.[0];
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
    if (!noteBlocksMatch(blocksRef.current, next)) noteHistory(history, key);
    else if (history === 'coalesce') undoArmed.current = false;
    blocksRef.current = next;
    onUpdateBlocks(file.id, next, reason);
  };

  const placeCaret = (caret: Caret) => {
    const apply = (attempt: number) => {
      const field = caret.kind === 'title' ? titleRef.current : inputRefs.current[caret.id];
      if (!field) {
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      if (caret.kind === 'block') rememberFocusedBlock(caret.id, true);
      if (document.activeElement !== field) field.focus();
      const start = Math.max(0, Math.min(caret.start, field.value.length));
      const end = Math.max(0, Math.min(caret.end, field.value.length));
      try {
        field.setSelectionRange(start, end);
      } catch {
        // The field can reject a selection before its value is committed.
      }
    };
    window.setTimeout(() => apply(0), 0);
  };

  const restoreSnapshot = (snapshot: EditorSnapshot) => {
    historyLock.current = true;
    typingMark.current = null;
    undoArmed.current = false;
    setTextMenu(null);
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
    const text = plainInserted(target, insert);
    const nextValue = target.value.slice(0, start) + text + target.value.slice(end);
    const caret = start + text.length;
    if (target === titleRef.current) {
      noteHistory('break');
      setTitleDraft(nextValue);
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

  const copySelection = (target: HTMLInputElement | HTMLTextAreaElement) => {
    const text = selectedFieldText(target);
    if (!text) return false;
    void writeClipboard(text);
    return true;
  };

  const cutSelection = (target: HTMLInputElement | HTMLTextAreaElement) => {
    const text = selectedFieldText(target);
    if (!text) return;
    void writeClipboard(text);
    replaceRange(target, '');
    window.setTimeout(() => {
      pasteOwned.current = false;
    }, 0);
  };

  const pasteSelection = (target: HTMLInputElement | HTMLTextAreaElement) => {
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
    const target = event.target;
    if (!isOurField(target)) return;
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

  historyApi.current.keyDown = (event) => {
    if (event.isComposing || event.altKey) return;
    if (!(event.metaKey || event.ctrlKey)) return;
    const target = event.target;
    if (!isOurField(target)) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || (key === 'y' && !event.shiftKey)) {
      event.preventDefault();
      event.stopPropagation();
      historyFromKey.current = true;
      if (key === 'y' || event.shiftKey) redoEdit();
      else undoEdit();
      window.setTimeout(() => {
        historyFromKey.current = false;
      }, 0);
      return;
    }
    if (event.shiftKey || event.repeat) return;
    if (key === 'c') {
      if (!copySelection(target)) return;
      event.preventDefault();
      return;
    }
    if (key === 'x') {
      if (!selectedFieldText(target)) return;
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

  const openTextMenu = (event: React.MouseEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (!editorRootRef.current?.contains(target)) return;
    let start = target.selectionStart ?? 0;
    let end = target.selectionEnd ?? 0;
    let text = selectedFieldText(target);
    const saved = selectionGesture.current;
    if (!text && saved?.el === target && saved.kept && saved.text) {
      start = saved.start;
      end = saved.end;
      text = saved.text;
      try {
        target.setSelectionRange(start, end);
      } catch {
        return;
      }
    }
    if (!text) return;
    event.preventDefault();
    menuTargetRef.current = target;
    setTextMenu({ x: event.clientX, y: event.clientY, text, start, end });
  };

  const rememberPointerSelection = (event: React.MouseEvent) => {
    if (event.button !== 2) {
      selectionGesture.current = null;
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      selectionGesture.current = null;
      return;
    }
    const text = selectedFieldText(target);
    if (!text) {
      selectionGesture.current = null;
      return;
    }
    selectionGesture.current = {
      el: target,
      start: target.selectionStart ?? 0,
      end: target.selectionEnd ?? 0,
      text,
      kept: true,
    };
  };

  const cutFromMenu = () => {
    const target = menuTargetRef.current;
    const menu = textMenu;
    if (!target || !menu) return;
    target.focus();
    target.setSelectionRange(menu.start, menu.end);
    void writeClipboard(menu.text);
    replaceRange(target, '');
    closeTextMenu();
  };

  const copyFromMenu = () => {
    const menu = textMenu;
    if (!menu) return;
    void writeClipboard(menu.text);
    closeTextMenu();
  };

  const sendToChatFromMenu = () => {
    const menu = textMenu;
    if (!menu) return;
    closeTextMenu();
    onSendToChat?.(menu.text);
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
    const next = blocksRef.current.map((b) => (b.id === blockId ? { ...b, content } : b));
    commitBlocks(next, `fs.writeFile("${file.localPath}")`, 'coalesce', `type:${blockId}`);
  };

  const applyBlockType = (blockId: string, newType: BlockType, stripSlash: boolean) => {
    const next = blocksRef.current.map((block) => {
      if (block.id !== blockId) return block;
      return {
        ...block,
        type: newType,
        content: stripSlash ? stripSlashCommand(block.content) : block.content,
        checked: newType === 'todo' ? block.checked ?? false : undefined,
        calloutIcon: newType === 'callout' ? block.calloutIcon || '💡' : undefined,
        language: newType === 'code' ? block.language || 'typescript' : undefined,
      };
    });
    setTurnIntoBlockId(null);
    setSlashSuppressed(false);
    commitBlocks(next, `BlockNote changeBlockType -> ${newType}`);
    const updated = next.find((block) => block.id === blockId);
    focusBlock(blockId, updated?.content.length ?? 0);
  };

  const convertToParagraph = (blockId: string) => {
    const next = blocksRef.current.map((block) =>
      block.id === blockId
        ? { ...block, type: 'paragraph' as const, checked: undefined, calloutIcon: undefined }
        : block
    );
    commitBlocks(next, 'BlockNote changeBlockType -> paragraph');
    focusBlock(blockId, 0);
  };

  const handleToggleTodo = (blockId: string) => {
    const next = blocksRef.current.map((b) => (b.id === blockId ? { ...b, checked: !b.checked } : b));
    commitBlocks(next, `fs.writeFile("${file.localPath}") [toggle checkbox]`);
  };

  const insertBlockAfter = (afterId: string, block: NoteBlock, caret = 0) => {
    const current = blocksRef.current;
    const idx = current.findIndex((item) => item.id === afterId);
    const next = [...current];
    next.splice(idx + 1, 0, block);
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
    const current = blocksRef.current;
    const idx = current.findIndex((block) => block.id === blockId);
    if (idx < 0) return;
    const next = current.filter((block) => block.id !== blockId);
    setTurnIntoBlockId(null);
    commitBlocks(next, `BlockNote deleteBlock(${blockId})`);
    const neighbor = nearestTextBlock(next, Math.max(0, idx - 1));
    if (neighbor) focusBlock(neighbor.id, neighbor.content.length);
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
      if (blocksRef.current.length <= 1) {
        convertToParagraph(block.id);
        return true;
      }
      handleDeleteBlock(block.id);
      return true;
    }

    const convertible =
      block.type === 'h1' ||
      block.type === 'h2' ||
      block.type === 'h3' ||
      block.type === 'bullet' ||
      block.type === 'todo' ||
      block.type === 'callout';
    if (convertible) {
      convertToParagraph(block.id);
      return true;
    }
    return mergeWithPrevious(block);
  };

  const adjacentTextBlock = (blockId: string, direction: -1 | 1) => {
    const current = blocksRef.current;
    const idx = current.findIndex((block) => block.id === blockId);
    if (idx < 0) return null;
    for (let index = idx + direction; index >= 0 && index < current.length; index += direction) {
      if (isTextBlock(current[index].type)) return current[index];
    }
    return null;
  };

  const resolveMenu = (block: NoteBlock, value: string): OpenMenu | null => {
    if (turnIntoBlockId === block.id && isTextBlock(block.type)) {
      return { blockId: block.id, query: '', fromButton: true, options: BLOCK_COMMANDS };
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
    applyBlockType(block.id, entry.command.type, !menu.fromButton);
  };

  const handleBlockKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    block: NoteBlock
  ) => {
    if (event.nativeEvent.isComposing) return;
    const value = event.currentTarget.value;
    const liveMenu = resolveMenu(block, value);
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

    const multiline = block.type === 'paragraph' || block.type === 'callout' || block.type === 'code';
    if (event.key === 'Enter' && !(event.shiftKey && multiline)) {
      if (block.type === 'code') {
        if (value.length === 0) {
          event.preventDefault();
          convertToParagraph(block.id);
        }
        return;
      }
      event.preventDefault();
      if ((block.type === 'bullet' || block.type === 'todo') && value.length === 0) {
        convertToParagraph(block.id);
        return;
      }
      const nextType: BlockType = block.type === 'bullet' || block.type === 'todo' ? block.type : 'paragraph';
      const start = event.currentTarget.selectionStart ?? value.length;
      const end = event.currentTarget.selectionEnd ?? start;
      const newId = createBlockId();
      const current = blocksRef.current;
      const idx = current.findIndex((item) => item.id === block.id);
      const next = current.map((item) =>
        item.id === block.id ? { ...item, content: value.slice(0, start) } : item
      );
      next.splice(idx + 1, 0, {
        id: newId,
        type: nextType,
        content: value.slice(end),
        checked: nextType === 'todo' ? false : undefined,
      });
      commitBlocks(next, `BlockNote insertBlock after ${block.id}`);
      focusBlock(newId, 0);
      return;
    }

    if (event.key === 'Backspace') {
      const start = event.currentTarget.selectionStart ?? 0;
      const end = event.currentTarget.selectionEnd ?? 0;
      if (start === 0 && end === 0 && handleBackspaceAtStart(block)) {
        event.preventDefault();
      }
      return;
    }

    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.shiftKey) {
      const el = event.currentTarget;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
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
    if (!autoFocusTitle || titleEnterBlockRef.current || titleEnterFocusId) return;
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

  useLayoutEffect(() => {
    const blockId = titleEnterFocusId || titleEnterBlockRef.current;
    if (!blockId || !blocksRef.current.some((block) => block.id === blockId)) return;
    const el = inputRefs.current[blockId];
    // The node is missing until this commit. After that, a rename must not focus it again.
    if (el && document.activeElement !== el) {
      el.focus({ preventScroll: true });
      try {
        el.setSelectionRange(0, 0);
      } catch {
        // The field can reject a selection before its value is committed.
      }
    }
    const waitingForRename =
      titleEnterOriginRef.current != null && titleEnterOriginRef.current === file.id;
    if (!waitingForRename) {
      titleEnterBlockRef.current = null;
      titleEnterOriginRef.current = null;
      onTitleEnterFocusConsumed?.();
    }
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
    selectionGesture.current = null;
    setTextMenu(null);
  }, [file.id]);

  useLayoutEffect(() => {
    historyLock.current = false;
  });

  useEffect(() => {
    const root = editorRootRef.current;
    if (!root) return;
    const onBeforeInput = (event: Event) => historyApi.current.beforeInput(event as InputEvent);
    const onKeyDown = (event: KeyboardEvent) => historyApi.current.keyDown(event);
    const onSelectionChange = () => {
      const gesture = selectionGesture.current;
      if (!gesture) return;
      if (document.activeElement !== gesture.el) {
        gesture.kept = false;
        return;
      }
      gesture.kept = selectedFieldText(gesture.el) === gesture.text;
    };
    root.addEventListener('beforeinput', onBeforeInput, true);
    root.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      root.removeEventListener('beforeinput', onBeforeInput, true);
      root.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, []);

  useEffect(() => {
    if (!textMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-text-menu]')) return;
      setTextMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTextMenu(null);
    };
    const close = () => setTextMenu(null);
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', close, true);
    };
  }, [textMenu]);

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
    const trimmed = value.trim();
    if (!trimmed && isPlaceholderNoteName(file.name)) return;
    const next = `${trimmed || 'New note'}.md`;
    if (next !== file.name) onUpdateTitle(file.id, next);
  };

  const handleTitleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    const block: NoteBlock = {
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
  const menuBlock =
    blocks.find((block) => block.id === (turnIntoBlockId ?? focusedBlockId)) ?? null;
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

  return (
    <div
      ref={editorRootRef}
      data-note-editor="true"
      className="flex flex-col h-full bg-white text-zinc-900 select-text"
      onMouseDown={rememberPointerSelection}
      onContextMenu={openTextMenu}
    >
      {/* Editor Body */}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes(CHAT_DROP_MIME)) event.preventDefault();
        }}
        onDrop={(event) => {
          const raw =
            event.dataTransfer.getData(CHAT_DROP_MIME) ||
            event.dataTransfer.getData('text/plain');
          const payload = parseChatDropPayload(raw);
          if (!payload || (payload.kind !== 'note' && payload.kind !== 'chat')) return;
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
        <div className="mx-auto w-full max-w-2xl px-8 pt-7">
              {/* Document Header */}
              <div ref={iconAnchorRef} className="group/title relative mb-8">
                <div className="relative">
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
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen(true)}
                      aria-label="Add icon"
                      aria-expanded={iconPickerOpen}
                      className={`mb-2 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer ${
                        iconPickerOpen
                          ? 'pointer-events-auto opacity-100'
                          : 'pointer-events-none opacity-0 group-hover/title:pointer-events-auto group-hover/title:opacity-100'
                      }`}
                    >
                      <Smile className="h-4 w-4" />
                      Add icon
                    </button>
                  )}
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
                <input
                  ref={titleRef}
                  type="text"
                  value={titleDraft}
                  autoFocus={autoFocusTitle && !titleEnterFocusId}
                  onChange={(e) => {
                    noteHistory('coalesce', 'type:title');
                    setTitleDraft(e.target.value);
                  }}
                  onBlur={() => commitTitle(titleDraft)}
                  onKeyDown={handleTitleKeyDown}
                  className="w-full bg-transparent text-3xl font-bold tracking-tight text-zinc-900 focus:outline-none placeholder:text-zinc-300"
                  placeholder="New note"
                />
              </div>

              {/* Blocks List */}
              <div className="space-y-1.5">
                {blocks.map((block) => {
                  const activeBlock = block.id === focusedBlockId && block.type !== 'paperCard';
                  return (
                    <div
                      key={block.id}
                      ref={menu?.blockId === block.id ? menuAnchorRef : undefined}
                      data-block-id={block.id}
                      data-block-type={block.type}
                      data-active={activeBlock ? 'true' : undefined}
                      className={`group relative rounded-lg ${
                        block.type === 'paperCard'
                          ? ''
                          : `${activeBlock ? 'bg-zinc-100/70' : ''} ${hoverLocked ? '' : 'hover:bg-zinc-100/70'}`
                      } ${menu?.blockId === block.id ? 'z-20' : ''}`}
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
                          onMouseDown={(event) => event.preventDefault()}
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
                          className="p-1 hover:text-zinc-800 hover:bg-zinc-200/70 rounded cursor-pointer"
                          title="Turn into"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      )}

                      <div className="px-2.5 py-1.5">
                        {block.type === 'h1' && (
                          <input
                            {...bindField(block)}
                            placeholder="Heading 1"
                            className="w-full bg-transparent text-xl font-bold text-zinc-900 focus:outline-none mt-2"
                          />
                        )}

                        {block.type === 'h2' && (
                          <input
                            {...bindField(block)}
                            placeholder="Heading 2"
                            className="w-full bg-transparent text-base font-semibold text-zinc-800 focus:outline-none mt-1"
                          />
                        )}

                        {block.type === 'h3' && (
                          <input
                            {...bindField(block)}
                            placeholder="Heading 3"
                            className="w-full bg-transparent text-sm font-semibold text-zinc-800 focus:outline-none"
                          />
                        )}

                        {block.type === 'paragraph' && (
                          <textarea
                            {...bindField(block)}
                            rows={textRows(block.content, 78)}
                            placeholder=""
                            className="w-full bg-transparent text-sm text-zinc-700 leading-relaxed resize-none overflow-hidden focus:outline-none"
                          />
                        )}

                        {block.type === 'bullet' && (
                          <div className="flex items-start gap-2.5">
                            <span className="text-indigo-600 font-bold select-none mt-0.5">•</span>
                            <input
                              {...bindField(block)}
                              placeholder="List item"
                              className="w-full bg-transparent text-sm text-zinc-700 focus:outline-none"
                            />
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
                            <input
                              {...bindField(block)}
                              placeholder="To-do"
                              className={`w-full bg-transparent text-sm focus:outline-none ${
                                block.checked ? 'line-through text-zinc-400' : 'text-zinc-800'
                              }`}
                            />
                          </div>
                        )}

                        {block.type === 'callout' && (
                          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200/80">
                            <span className="text-lg select-none">{block.calloutIcon || '💡'}</span>
                            <textarea
                              {...bindField(block)}
                              rows={textRows(block.content, 70)}
                              placeholder="Callout"
                              className="w-full bg-transparent text-sm text-indigo-950 leading-relaxed resize-none overflow-hidden focus:outline-none"
                            />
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
                            <textarea
                              ref={(el) => {
                                inputRefs.current[block.id] = el;
                              }}
                              rows={Math.max(3, Math.ceil(block.content.length / 72))}
                              value={block.content}
                              onChange={(e) => handleBlockChange(block.id, e.target.value)}
                              placeholder="How this paper relates to your research question…"
                              className="w-full bg-white/80 text-sm text-zinc-800 leading-relaxed resize-none rounded-lg border border-zinc-200/90 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-teal-500/30"
                            />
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
                            <MessageSquare className="h-3.5 w-3.5" />
                            {block.content || 'Open linked page'}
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
                            <textarea
                              {...bindField(block)}
                              rows={Math.max(2, textRows(block.content, 72))}
                              spellCheck={false}
                              className="w-full bg-transparent text-emerald-800 focus:outline-none resize-none overflow-hidden leading-relaxed"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                {menu && menuBlock && (
                  <SlashMenu
                    anchorRef={menuAnchorRef}
                    menuRef={menuRef}
                    entries={menuEntries}
                    highlighted={highlighted}
                    title={menu.fromButton ? 'Turn into' : menu.query ? 'Commands' : 'Basic blocks'}
                    onHighlight={setSlashIndex}
                    onSelect={(index) => activateMenuEntry(menuBlock, menu, index)}
                  />
                )}
              </div>
        </div>
        <div
          className="min-h-[30vh] flex-1 cursor-text"
          aria-hidden="true"
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            focusOrCreateTrailingBlock();
          }}
        />
        </div>
      </div>
      {textMenu && (
        <TextSelectionMenu
          x={textMenu.x}
          y={textMenu.y}
          onCut={cutFromMenu}
          onCopy={copyFromMenu}
          onSendToChat={onSendToChat ? sendToChatFromMenu : undefined}
        />
      )}
    </div>
  );
};
