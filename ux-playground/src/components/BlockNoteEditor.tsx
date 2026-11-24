import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { BlockType, NoteBlock, ReferenceRecord, WorkspaceFile } from '../mockData';
import { ReferencesTable } from './ReferencesTable';
import { EmojiPicker } from './EmojiPicker';

interface BlockNoteEditorProps {
  file: WorkspaceFile;
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  onUpdateTitle: (fileId: string, newTitle: string) => void;
  onUpdateIcon: (fileId: string, icon: string) => void;
  onChatWithPaper?: (noteFileId: string, block: NoteBlock) => void;
  onSaveClaimFromPaper?: (noteFileId: string, block: NoteBlock) => void;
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
  deleteDisabled,
  onHighlight,
  onSelect,
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  menuRef: { current: HTMLDivElement | null };
  entries: MenuEntry[];
  highlighted: number;
  title: string;
  deleteDisabled: boolean;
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
            disabled={deleteDisabled}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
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
        ↑↓ navigate · Enter select · Esc close
      </div>
    </div>,
    document.body
  );
}

export const BlockNoteEditor: React.FC<BlockNoteEditorProps> = ({
  file,
  onUpdateBlocks,
  onUpdateTitle,
  onUpdateIcon,
  onChatWithPaper,
  onSaveClaimFromPaper,
}) => {
  const [turnIntoBlockId, setTurnIntoBlockId] = useState<string | null>(null);
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [slashSuppressed, setSlashSuppressed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [recentIcons, setRecentIcons] = useState<string[]>([]);
  const iconAnchorRef = useRef<HTMLDivElement>(null);
  const menuAnchorRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openingMenuForRef = useRef<string | null>(null);
  const focusedBlockIdRef = useRef<string | null>(null);
  const menuKeyRef = useRef('');
  const blocks = file.blocks || [];
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const inputRefs = useRef<Record<string, HTMLTextAreaElement | HTMLInputElement | null>>({});

  const focusBlock = (id: string, caret: number) => {
    const apply = (attempt: number) => {
      const el = inputRefs.current[id];
      if (!el) {
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      el.focus();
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
    if (focusedBlockIdRef.current !== id) {
      setSlashSuppressed(false);
      if (openingMenuForRef.current !== id) setTurnIntoBlockId(null);
    }
    openingMenuForRef.current = null;
    focusedBlockIdRef.current = id;
    setFocusedBlockId(id);
  };

  const suppressSlash = (blockId: string | null) => {
    const block = blocksRef.current.find((item) => item.id === blockId);
    if (block && getSlashCommand(block.content)) setSlashSuppressed(true);
  };

  const handleBlockBlur = (id: string) => {
    window.setTimeout(() => {
      if (focusedBlockIdRef.current === id) setTurnIntoBlockId(null);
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
    onUpdateBlocks(file.id, next, `fs.writeFile("${file.localPath}")`);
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
    onUpdateBlocks(file.id, next, `BlockNote changeBlockType -> ${newType}`);
    const updated = next.find((block) => block.id === blockId);
    focusBlock(blockId, updated?.content.length ?? 0);
  };

  const convertToParagraph = (blockId: string) => {
    const next = blocksRef.current.map((block) =>
      block.id === blockId
        ? { ...block, type: 'paragraph' as const, checked: undefined, calloutIcon: undefined }
        : block
    );
    onUpdateBlocks(file.id, next, 'BlockNote changeBlockType -> paragraph');
    focusBlock(blockId, 0);
  };

  const handleToggleTodo = (blockId: string) => {
    const next = blocksRef.current.map((b) => (b.id === blockId ? { ...b, checked: !b.checked } : b));
    onUpdateBlocks(file.id, next, `fs.writeFile("${file.localPath}") [toggle checkbox]`);
  };

  const insertBlockAfter = (afterId: string, block: NoteBlock, caret = 0) => {
    const current = blocksRef.current;
    const idx = current.findIndex((item) => item.id === afterId);
    const next = [...current];
    next.splice(idx + 1, 0, block);
    onUpdateBlocks(file.id, next, `BlockNote insertBlock after ${afterId}`);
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

  const handleDeleteBlock = (blockId: string) => {
    const current = blocksRef.current;
    if (current.length <= 1) return;
    const idx = current.findIndex((block) => block.id === blockId);
    const next = current.filter((block) => block.id !== blockId);
    setTurnIntoBlockId(null);
    onUpdateBlocks(file.id, next, `BlockNote deleteBlock(${blockId})`);
    const neighbor = nearestTextBlock(next, Math.max(0, idx - 1));
    if (neighbor) focusBlock(neighbor.id, neighbor.content.length);
  };

  const mergeWithPrevious = (block: NoteBlock) => {
    const current = blocksRef.current;
    const idx = current.findIndex((item) => item.id === block.id);
    if (idx < 0) return false;
    if (idx === 0) {
      if (block.content.length === 0 && current.length > 1) {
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
    onUpdateBlocks(file.id, next, `BlockNote mergeBlock(${block.id})`);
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
      onUpdateBlocks(file.id, next, `BlockNote insertBlock after ${block.id}`);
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

  useEffect(() => {
    setIconPickerOpen(false);
    setTurnIntoBlockId(null);
    setSlashSuppressed(false);
    setFocusedBlockId(null);
    focusedBlockIdRef.current = null;
  }, [file.id]);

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

  const cleanTitle = file.name.replace(/\.md$/, '');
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
    <div className="flex flex-col h-full bg-white text-zinc-900 select-text">
      {/* Subheader / Local File Meta Bar */}
      <div className="flex items-center px-5 py-2 border-b border-zinc-200/80 bg-zinc-50/70 text-xs">
        <span className="text-zinc-500 font-mono truncate" title={file.localPath}>
          {file.localPath}
        </span>
      </div>

      {/* Editor Body */}
      <div className="flex-1 overflow-y-auto px-8 py-7 bg-white">
        <div className="max-w-2xl mx-auto">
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
                  type="text"
                  value={cleanTitle}
                  onChange={(e) => {
                    onUpdateTitle(file.id, `${e.target.value || 'Untitled'}.md`);
                  }}
                  className="w-full bg-transparent text-3xl font-bold tracking-tight text-zinc-900 focus:outline-none placeholder:text-zinc-300"
                  placeholder="Untitled"
                />
              </div>

              {/* Blocks List */}
              <div className="space-y-1.5">
                {blocks.map((block) => {
                  return (
                    <div
                      key={block.id}
                      ref={menu?.blockId === block.id ? menuAnchorRef : undefined}
                      data-block-id={block.id}
                      data-block-type={block.type}
                      className={`group relative rounded-lg transition-all ${
                        block.type === 'paperCard' ? '' : 'hover:bg-zinc-100/70'
                      } ${menu?.blockId === block.id ? 'z-20' : ''}`}
                    >
                      {block.type !== 'paperCard' && block.type !== 'referencesTable' && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 absolute -left-14 top-1.5 text-zinc-400">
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
                            placeholder="Type '/' for commands"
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

                        {block.type === 'referencesTable' && (
                          <ReferencesTable
                            records={block.records ?? []}
                            onChange={(next: ReferenceRecord[], detail) => {
                              const updated = blocks.map((b) =>
                                b.id === block.id ? { ...b, records: next } : b
                              );
                              onUpdateBlocks(file.id, updated, detail);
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
                    deleteDisabled={blocks.length <= 1}
                    onHighlight={setSlashIndex}
                    onSelect={(index) => activateMenuEntry(menuBlock, menu, index)}
                  />
                )}
              </div>
        </div>
      </div>
    </div>
  );
};
