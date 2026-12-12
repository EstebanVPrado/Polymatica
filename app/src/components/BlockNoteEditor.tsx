/** Spec-aligned note editor (slash menu, references table). Persisted as Markdown via the main process. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { noteBlocksMatch, noteChatDocument } from '@shared/markdown';
import {
  deleteBlockById,
  findBlockPath,
  flattenBlocks,
  insertAfterBlock,
  mapBlockById,
  normalizeLegacyDepth,
  renumberNumberedLists,
} from '@shared/noteBlockTree';
import { CHAT_DROP_MIME, parseChatDropPayload } from '@shared/types';
import { Image as ImageIcon, Smile } from 'lucide-react';
import {
  companionDirRel,
  isGeneratedNoteTitle,
  noteDisplayTitle,
  noteEditorTitle,
  noteRelPath,
} from '@shared/notePages';
import { RichTextFieldHandle } from './richTextSelection';
import {
  fieldSelection,
  fieldValue,
  focusField,
  isEditableField,
  isRichField,
  setFieldSelection,
  type EditableField,
} from './noteEditorFields';
import type { ChatSelectionRef, CommentAnchor, NoteBlock, NoteComment, WorkspaceFile } from '@shared/types';
import { EmojiPicker } from './EmojiPicker';
import { modShortcut, SelectionToolbar, type SelectionAction } from './SelectionToolbar';
import { CanvasHeaderActions } from './canvasHeaderActions';
import { NoteBlockNoteCanvas, type NoteBlockNoteCanvasHandle } from '../noteEditor/NoteBlockNoteCanvas';
import {
  acceptsSlashMenu,
  applyMarkdownShortcut,
  BLOCK_COMMANDS,
  createBlockId,
  filterBlockCommands,
  getSlashCommand,
  isTextBlock,
  type OpenMenu,
} from './editor/blockCommands';
import {
  anchorInView,
  editorHost,
  fieldMenuAnchor,
  fitGrowingTextareas,
  inBlockNoteCanvas,
  NoteField,
  plainInserted,
  readClipboard,
  richFieldMenuAnchor,
  selectedFieldTextFromTarget,
  selectionRef,
  singleLineTitle,
  visibleNoteTitle,
  withResolvedLinks,
  writeClipboard,
  type Caret,
  type EditorSnapshot,
  type PinnedChatSelection,
  type TextSelectionMenuState,
} from './editor/editorSelection';
import { BreadcrumbIcon, NoteCoverBanner } from './editor/noteChrome';
import { NoteModeMenu, type NoteCanvasMode } from '../noteEditor/NoteModeMenu';
import { useCommentAnnotations, type CommentComposerState } from '../noteEditor/NoteComments';
import { AnnotationRail, type AnnotationItem } from '../noteEditor/AnnotationRail';

interface BlockNoteEditorProps {
  file: WorkspaceFile;
  /** Stable id for the BlockNote editor across a draft note's save. */
  editorKey?: string;
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  onUpdateTitle: (fileId: string, newTitle: string) => void;
  onUpdateIcon: (fileId: string, icon: string) => void;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat' | 'file') => void;
  /** Drop the highlighted passage into the chat beside this note. */
  onSendToChat?: (selection: ChatSelectionRef, options?: { newChat?: boolean }) => void;
  /** Attach this note from the keyboard shortcut. */
  onAddNoteToChat?: (payload: { text: string; title: string }) => void;
  /** Save the note’s comments after the user adds, edits, or removes one. */
  onUpdateComments?: (fileId: string, comments: NoteComment[]) => void;
  /** The user name from Settings, used as a new comment’s author. */
  userName?: string;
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

/** Stable empty list, so a note without comments does not churn the highlight plugin. */
const EMPTY_COMMENTS: NoteComment[] = [];

/** The note whose block edits Command-Z should undo when focus is not in a text field. */
let noteHistoryOwner = '';

function newCommentId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `comment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Longest name shown in the header breadcrumb before the trail adds `...`. */
const BREADCRUMB_NAME_MAX = 30;

function breadcrumbLabel(name: string): string {
  const chars = Array.from(name);
  return chars.length > BREADCRUMB_NAME_MAX
    ? `${chars.slice(0, BREADCRUMB_NAME_MAX).join('')}...`
    : name;
}

export const BlockNoteEditor: React.FC<BlockNoteEditorProps> = ({
  file,
  editorKey,
  onUpdateBlocks,
  onUpdateTitle,
  onUpdateIcon,
  onOpenLinkedFile,
  onSendToChat,
  onAddNoteToChat,
  onUpdateComments,
  userName = '',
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
  const [slashIndex, setSlashIndex] = useState(0);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [textMenu, setTextMenu] = useState<TextSelectionMenuState | null>(null);
  const [pinnedChat, setPinnedChat] = useState<PinnedChatSelection | null>(null);
  const [slashSuppressed, setSlashSuppressed] = useState(false);
  const [recentIcons, setRecentIcons] = useState<string[]>([]);
  const comments = file.comments ?? EMPTY_COMMENTS;
  const [commentComposer, setCommentComposer] = useState<CommentComposerState>(null);
  const [focusedCommentId, setFocusedCommentId] = useState<string | null>(null);
  const [suggestionItems, setSuggestionItems] = useState<AnnotationItem[]>([]);
  const noteSessionKey = editorKey ?? file.id;
  const [modeSessionKey, setModeSessionKey] = useState(noteSessionKey);
  const [noteMode, setNoteMode] = useState<NoteCanvasMode>('edit');
  if (modeSessionKey !== noteSessionKey) {
    setModeSessionKey(noteSessionKey);
    if (noteMode !== 'edit') setNoteMode('edit');
  }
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
  const [historyRevision, setHistoryRevision] = useState(0);
  const onAutoFocusTitleRef = useRef(onAutoFocusTitle);
  onAutoFocusTitleRef.current = onAutoFocusTitle;
  const menuAnchorRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openingMenuForRef = useRef<string | null>(null);
  const focusedBlockIdRef = useRef<string | null>(null);
  const menuKeyRef = useRef('');
  const blocksRef = useRef<NoteBlock[]>(file.blocks || []);
  const blocksFileIdRef = useRef<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLTextAreaElement | HTMLInputElement | null>>({});
  const richRefs = useRef<Record<string, RichTextFieldHandle | null>>({});
  const editorRootRef = useRef<HTMLDivElement>(null);
  const canvasHandleRef = useRef<NoteBlockNoteCanvasHandle | null>(null);
  const historyCaretRef = useRef<{ id: string; offset?: number; placement?: 'start' | 'end' } | null>(null);
  const engagedRef = useRef(false);
  const onAddNoteToChatRef = useRef(onAddNoteToChat);
  onAddNoteToChatRef.current = onAddNoteToChat;
  const addWholeNoteRef = useRef<() => void>(() => {});
  const menuTargetRef = useRef<EditableField | null>(null);
  const menuRichRef = useRef<RichTextFieldHandle | null>(null);
  const selectingRef = useRef(false);
  const textMenuStateRef = useRef<TextSelectionMenuState | null>(null);
  textMenuStateRef.current = textMenu;
  const spellcheckPendingRef = useRef(false);
  const spellcheckOpenRef = useRef(false);
  /** Pointer of the right-click waiting for Electron's misspelled word. */
  const spellcheckPointerRef = useRef<{ left: number; top: number } | null>(null);
  const spellcheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spellcheckLastRef = useRef<{ word: string; suggestions: string[]; at: number } | null>(null);
  const clearSpellcheckTimer = () => {
    if (spellcheckTimerRef.current) clearTimeout(spellcheckTimerRef.current);
    spellcheckTimerRef.current = null;
  };

  useEffect(() => {
    const subscribe = window.polymatica?.onSpellcheckSuggestions;
    if (!subscribe) return;
    const off = subscribe((data) => {
      spellcheckLastRef.current = { ...data, at: Date.now() };
      spellcheckPendingRef.current = false;
      clearSpellcheckTimer();
      const pointer = spellcheckPointerRef.current;
      spellcheckPointerRef.current = null;
      if (!pointer) return;
      spellcheckOpenRef.current = true;
      // Open the spelling menu at the right-click even when that click selected
      // the word, which is what the native menu does.
      setTextMenu({
        left: pointer.left,
        top: pointer.top,
        bottom: pointer.top + 18,
        text: '',
        start: 0,
        end: 0,
        word: data.word,
        suggestions: data.suggestions,
      });
    });
    return () => {
      off();
      clearSpellcheckTimer();
    };
  }, []);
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

  const rememberFocusedBlock = (id: string) => {
    if (focusedBlockIdRef.current !== id) {
      setSlashSuppressed(false);
      if (openingMenuForRef.current !== id) setTurnIntoBlockId(null);
    }
    openingMenuForRef.current = null;
    focusedBlockIdRef.current = id;
    setFocusedBlockId(id);
  };

  const focusBlock = (id: string, caret: number, preventScroll = false) => {
    rememberFocusedBlock(id);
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
    if (editorRootRef.current && editorHost(active) === editorRootRef.current) {
      const caret = canvasHandleRef.current?.activeCaret();
      if (caret) return { kind: 'canvas', id: caret.id, offset: caret.offset };
    }
    return null;
  };

  const takeSnapshot = (caret: Caret | null = currentCaret()): EditorSnapshot => ({
    blocks: structuredClone(blocksRef.current),
    title: titleDraftRef.current,
    caret,
  });

  const rememberUndo = (coalesceKey: string | null, caret?: Caret | null) => {
    if (historyLock.current) return;
    const now = Date.now();
    const mark = typingMark.current;
    if (coalesceKey && mark?.key === coalesceKey && now - mark.at < 800) {
      mark.at = now;
      redoStack.current = [];
      return;
    }
    undoStack.current.push(caret === undefined ? takeSnapshot() : takeSnapshot(caret));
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
      if (caret.kind === 'canvas') {
        const handle = canvasHandleRef.current;
        const restored =
          caret.offset != null
            ? handle?.focusBlockAt(caret.id, caret.offset)
            : handle?.focusBlock(caret.id, caret.placement);
        if (restored) return;
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      const field =
        caret.kind === 'title'
          ? titleRef.current
          : richRefs.current[caret.id]?.element ?? inputRefs.current[caret.id];
      if (!field) {
        if (attempt < 6) window.setTimeout(() => apply(attempt + 1), 20);
        return;
      }
      if (caret.kind === 'block') rememberFocusedBlock(caret.id);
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
    spellcheckOpenRef.current = false;
    setTextMenu(null);
    setPinnedChat(null);
    blocksRef.current = structuredClone(snapshot.blocks);
    setTitleDraft(snapshot.title);
    setHistoryRevision((value) => value + 1);
    onUpdateBlocks(file.id, blocksRef.current, 'history');
    if (snapshot.caret?.kind === 'canvas') {
      historyCaretRef.current = {
        id: snapshot.caret.id,
        offset: snapshot.caret.offset,
        placement: snapshot.caret.placement,
      };
    } else {
      historyCaretRef.current = null;
      if (snapshot.caret) placeCaret(snapshot.caret);
    }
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

  const closeTextMenu = () => {
    spellcheckOpenRef.current = false;
    setTextMenu(null);
  };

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
    const target = event.target;
    const inCanvas = inBlockNoteCanvas(target);
    const historyInput = event.inputType === 'historyUndo' || event.inputType === 'historyRedo';
    if (historyInput && (inCanvas || (isEditableField(target) && isOurField(target)))) {
      event.preventDefault();
      if (historyFromKey.current) {
        historyFromKey.current = false;
        return;
      }
      if (inCanvas) noteHistoryOwner = file.id;
      if (event.inputType === 'historyUndo') undoEdit();
      else redoEdit();
      return;
    }
    if (inCanvas) return;
    if (!isEditableField(target) || !isOurField(target)) return;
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

  const nativeCut = () => {
    void window.polymatica?.editCut?.();
    closeTextMenu();
  };

  const nativeCopy = () => {
    void window.polymatica?.editCopy?.();
    closeTextMenu();
  };

  const nativePaste = () => {
    void window.polymatica?.editPaste?.();
    closeTextMenu();
  };

  const disableSpellCheck = () => {
    void window.polymatica?.spellcheckDisable?.();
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

  const updateComments = (next: NoteComment[]) => {
    onUpdateComments?.(file.id, next);
  };

  const patchComment = (id: string, patch: Partial<NoteComment>) => {
    updateComments(comments.map((comment) => (comment.id === id ? { ...comment, ...patch } : comment)));
  };

  const startComment = (anchor: CommentAnchor) => {
    setFocusedCommentId(null);
    setCommentComposer({ mode: 'create', anchor });
  };

  const submitComment = (text: string) => {
    const value = text.trim();
    if (!value || !commentComposer) return;
    if (commentComposer.mode === 'edit') {
      patchComment(commentComposer.comment.id, { text: value });
    } else {
      const comment: NoteComment = {
        id: newCommentId(),
        author: userName.trim() || 'You',
        text: value,
        createdAt: Date.now(),
        ...commentComposer.anchor,
      };
      updateComments([...comments, comment]);
    }
    setCommentComposer(null);
  };

  const deleteComment = (comment: NoteComment) => {
    updateComments(comments.filter((item) => item.id !== comment.id));
    if (commentComposer?.mode === 'edit' && commentComposer.comment.id === comment.id) {
      setCommentComposer(null);
    }
  };

  const toggleReaction = (comment: NoteComment, emoji: string) => {
    const current = comment.reactions ?? [];
    const next = current.includes(emoji)
      ? current.filter((item) => item !== emoji)
      : [...current, emoji];
    patchComment(comment.id, { reactions: next });
  };

  const commentAnnotations = useCommentAnnotations({
    rootRef: editorRootRef,
    comments,
    composer: commentComposer,
    focusedId: focusedCommentId,
    onSubmit: submitComment,
    onCancel: () => setCommentComposer(null),
    onEdit: (comment) => setCommentComposer({ mode: 'edit', comment }),
    onDelete: deleteComment,
    onToggleResolved: (comment) => patchComment(comment.id, { resolved: !comment.resolved }),
    onReact: toggleReaction,
  });
  const annotationItems = [...suggestionItems, ...commentAnnotations];


  useEffect(() => {
    if (!focusedCommentId) return;
    const card = editorRootRef.current?.querySelector(
      `[data-comment-card="${CSS.escape(focusedCommentId)}"]`
    );
    card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const timer = window.setTimeout(() => setFocusedCommentId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [focusedCommentId]);

  const suppressSlash = (blockId: string | null) => {
    const block = blocksRef.current.find((item) => item.id === blockId);
    if (block && getSlashCommand(block.content)) setSlashSuppressed(true);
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
  }, [file.id]);

  useEffect(() => {
    undoStack.current = [];
    redoStack.current = [];
    typingMark.current = null;
    undoArmed.current = false;
    selectingRef.current = false;
    spellcheckOpenRef.current = false;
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
    if (!root || !window.polymatica?.writeAsset) return;
    const onPaste = (event: ClipboardEvent) => {
      // The BlockNote canvas inserts pasted images itself, through its own
      // uploadFile. Handling the same paste here would add the picture twice.
      // BlockNote can re-render the canvas before this handler runs, which
      // detaches the event target; the dispatch path still names the canvas.
      const fromCanvas =
        inBlockNoteCanvas(event.target) ||
        event
          .composedPath()
          .some(
            (node) => node instanceof Element && node.hasAttribute('data-polymatica-blocknote')
          );
      if (fromCanvas) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (!item.type.startsWith('image/')) continue;
        event.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        void file.arrayBuffer().then((buf) => {
          const ext = file.type.split('/')[1] || 'png';
          void window.polymatica!.writeAsset(`paste.${ext}`, new Uint8Array(buf)).then((rel) => {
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
    const hideMenu = () => {
      spellcheckPendingRef.current = false;
      spellcheckOpenRef.current = false;
      spellcheckPointerRef.current = null;
      clearSpellcheckTimer();
      setTextMenu((current) => (current ? null : current));
    };
    const showFromField = () => {
      if (spellcheckOpenRef.current) return;
      const scroller = root.querySelector<HTMLElement>('[data-note-scroll]');
      const active = document.activeElement;
      if (!ownsField(active)) {
        if (spellcheckPendingRef.current || textMenuStateRef.current?.word) return;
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
        if (spellcheckPendingRef.current || textMenuStateRef.current?.word) return;
        hideMenu();
        return;
      }
      spellcheckPendingRef.current = false;
      clearSpellcheckTimer();
      menuTargetRef.current = active as EditableField;
      menuRichRef.current = active instanceof HTMLDivElement ? richForTarget(active) : null;
      setTextMenu((current) => {
        if (
          current &&
          current.word === undefined &&
          current.left === next.left &&
          current.top === next.top &&
          current.bottom === next.bottom &&
          current.text === next.text &&
          current.start === next.start &&
          current.end === next.end
        ) {
          return current;
        }
        return { ...next };
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      spellcheckPendingRef.current = false;
      spellcheckOpenRef.current = false;
      spellcheckPointerRef.current = null;
      clearSpellcheckTimer();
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
      if (target instanceof Element && target.closest('[data-polymatica-blocknote]')) {
        if (!(target instanceof Element) || !target.closest('[contenteditable="true"]')) return;
        const top = Math.round(event.clientY);
        const left = Math.round(event.clientX);
        menuTargetRef.current = null;
        menuRichRef.current = null;
        spellcheckPointerRef.current = { left, top };
        clearSpellcheckTimer();
        const recent = spellcheckLastRef.current;
        const fresh = recent && Date.now() - recent.at < 250 ? recent : null;
        const selection = window.getSelection();
        const hasSelection = Boolean(
          selection && !selection.isCollapsed && selection.toString().trim()
        );
        if (hasSelection && !fresh) {
          // Right-clicking a misspelled word selects it on macOS. Keep the
          // normal selection menu while Electron reports the word, then let
          // the suggestion payload replace it with the spelling menu.
          spellcheckPendingRef.current = false;
          spellcheckTimerRef.current = setTimeout(() => {
            spellcheckPointerRef.current = null;
          }, 1000);
          requestAnimationFrame(showFromField);
          return;
        }
        spellcheckPendingRef.current = true;
        spellcheckTimerRef.current = setTimeout(() => {
          spellcheckPendingRef.current = false;
          spellcheckPointerRef.current = null;
          setTextMenu((current) =>
            current && !current.word && !current.text.trim() ? null : current
          );
        }, 800);
        setTextMenu({
          left,
          top,
          bottom: top + 18,
          text: '',
          start: 0,
          end: 0,
          ...(fresh ? { word: fresh.word, suggestions: fresh.suggestions } : {}),
        });
        return;
      }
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
      const top = Math.round(event.clientY);
      const left = Math.round(event.clientX);
      menuTargetRef.current = field;
      menuRichRef.current = field instanceof HTMLDivElement ? richForTarget(field) : null;
      spellcheckPointerRef.current = { left, top };
      clearSpellcheckTimer();
      if (next) {
        // Right-clicking a misspelled word selects it. Keep the selection menu
        // open while Electron reports the word, and do not preventDefault so
        // the native context-menu event still fires.
        spellcheckPendingRef.current = true;
        spellcheckTimerRef.current = setTimeout(() => {
          spellcheckPendingRef.current = false;
          spellcheckPointerRef.current = null;
          setTextMenu((current) =>
            current && !current.word && !current.text.trim() ? null : current
          );
          requestAnimationFrame(showFromField);
        }, 800);
        setTextMenu({ ...next });
        return;
      }
      // No selection: keep the menu at the click so spelling suggestions can
      // fill it. Do not preventDefault: Electron reads the misspelled word from
      // the native context-menu event, which preventDefault would suppress.
      spellcheckPendingRef.current = true;
      spellcheckTimerRef.current = setTimeout(() => {
        spellcheckPendingRef.current = false;
        spellcheckPointerRef.current = null;
        setTextMenu((current) =>
          current && !current.word && !current.text.trim() ? null : current
        );
      }, 800);
      const recent = spellcheckLastRef.current;
      const fresh = recent && Date.now() - recent.at < 250 ? recent : null;
      setTextMenu({
        left,
        top,
        bottom: top + 18,
        text: '',
        start: 0,
        end: 0,
        ...(fresh ? { word: fresh.word, suggestions: fresh.suggestions } : {}),
      });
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
      spellcheckOpenRef.current = false;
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
      if (event.repeat || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      // Plain Command-L belongs to the highlight path, handled by the field and
      // block editors. This listener only attaches the whole note.
      if (!event.shiftKey) return;
      const root = editorRootRef.current;
      if (!root || !onAddNoteToChatRef.current) return;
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
  const menuKey = menu ? `${menu.blockId}:${menu.query}:${menu.fromButton}` : '';
  if (menuKeyRef.current !== menuKey) {
    menuKeyRef.current = menuKey;
    if (slashIndex !== 0) setSlashIndex(0);
  }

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

  const titleHoverAction = `inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer ${
    iconPickerOpen
      ? 'pointer-events-auto opacity-100'
      : 'pointer-events-none opacity-0 group-hover/title:pointer-events-auto group-hover/title:opacity-100'
  }`;
  const showAddCover = !embedded && !file.cover && !!onUpdateCover;
  const typedTitle = titleDraft.replace(/\s+/g, ' ').trim();
  const breadcrumbCurrentTitle =
    typedTitle && !isGeneratedNoteTitle(typedTitle) ? typedTitle : noteDisplayTitle(file);

  const misspelledWord = textMenu?.word ?? '';
  const spellingSuggestions = textMenu?.suggestions ?? [];
  const spellingSuggestedActions: SelectionAction[] = misspelledWord
    ? spellingSuggestions.map((suggestion) => ({
        label: suggestion,
        onClick: () => {
          void window.polymatica?.spellcheckReplace?.(suggestion);
          closeTextMenu();
        },
      }))
    : [];
  const spellingActions: SelectionAction[] = misspelledWord
    ? [
        {
          label: 'Add to dictionary',
          onClick: () => {
            void window.polymatica?.spellcheckAddWord?.(misspelledWord);
            closeTextMenu();
          },
        },
        { label: 'Disable spell check', onClick: disableSpellCheck },
        { separator: true },
        { label: 'Cut', shortcut: modShortcut('X'), onClick: nativeCut },
        { label: 'Copy', shortcut: modShortcut('C'), onClick: nativeCopy },
        { label: 'Paste', shortcut: modShortcut('V'), onClick: nativePaste },
      ]
    : [];
  const selectionActions = textMenu && textMenu.text.trim()
    ? [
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
      ]
    : [];

  // §2.4: the note is the one tab that keeps an opaque white sheet. BlockNote
  // paints its own white body, so a translucent page around it would step
  // between the title and the text. An embedded subpage keeps the parent's
  // sheet instead of stacking a second one.
  return (
    <div
      ref={editorRootRef}
      data-note-editor="true"
      className={`relative flex h-full flex-col text-zinc-900 select-text ${
        embedded ? 'bg-transparent' : 'bg-white'
      }`}
    >
      {!embedded && (
        <div className="liquid-glass-chrome relative z-20 flex shrink-0 items-center justify-between gap-3 px-4 py-1.5">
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
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md py-0.5 hover:bg-zinc-100 cursor-pointer"
                >
                  <BreadcrumbIcon icon={crumb.icon} />
                  <span className="whitespace-nowrap">{breadcrumbLabel(noteDisplayTitle(crumb))}</span>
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
              <span className="truncate">{breadcrumbLabel(breadcrumbCurrentTitle)}</span>
            </span>
          </nav>
          <CanvasHeaderActions
            leading={
              <>
                <NoteModeMenu mode={noteMode} onChange={setNoteMode} />
                {file.updatedAt ? (
                  <span className="min-w-0 truncate text-[11px] text-zinc-400">
                    Edited {file.updatedAt}
                  </span>
                ) : null}
              </>
            }
            favorite={
              onToggleFavorite
                ? { isFavorite, onToggle: onToggleFavorite }
                : undefined
            }
            addToChat={
              onAddNoteToChat
                ? { onClick: () => addWholeNoteRef.current(), shortcut: '⇧L' }
                : undefined
            }
          />
        </div>
      )}
      {/* Editor Body */}
      <div
        data-note-scroll="true"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent"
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
                    spellCheck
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
                editorKey={editorKey}
                mode={noteMode}
                parentFileId={file.id}
                userName={userName}
                onSuggestionsChange={setSuggestionItems}
                blocks={blocks}
                caretBlockId={titleEnterFocusId || titleEnterBlockRef.current}
                caretRequest={bodyCaretRequest}
                historyRevision={historyRevision}
                historyCaretRef={historyCaretRef}
                onCaretPlaced={releaseTitleEnterCaret}
                onUpdateBlocks={onUpdateBlocks}
                canvasHandleRef={canvasHandleRef}
                onHistory={(coalesceKey, caret) => {
                  if (historyLock.current) return;
                  undoArmed.current = false;
                  noteHistoryOwner = file.id;
                  rememberUndo(
                    coalesceKey,
                    caret ? { kind: 'canvas', id: caret.id, offset: caret.offset } : null
                  );
                }}
                onOpenLinkedFile={onOpenLinkedFile}
                onCreateChildPage={onCreateChildPage}
                onAddSelectionToChat={
                  onSendToChat
                    ? ({ text, blocks: latest }) =>
                        onSendToChat(
                          selectionRef(
                            latest,
                            null,
                            text,
                            visibleNoteTitle(titleDraftRef.current, file)
                          )
                        )
                    : undefined
                }
                comments={comments}
                draftComment={commentComposer?.mode === 'create' ? commentComposer.anchor : null}
                onStartComment={startComment}
                onOpenComment={setFocusedCommentId}
                vaultNotes={vaultNotes}
              />
        </div>
        <div className="min-h-[12vh] flex-1" aria-hidden="true" />
        </div>
      </div>
      <AnnotationRail
        rootRef={editorRootRef}
        items={annotationItems}
        requestedOpenId={focusedCommentId}
      />
      {textMenu && (
        <SelectionToolbar
          anchor={{ left: textMenu.left, top: textMenu.top, bottom: textMenu.bottom }}
          leading={spellingSuggestedActions}
          actions={spellingActions.length > 0 ? spellingActions : selectionActions}
          placement={misspelledWord ? 'below' : 'above'}
          variant={misspelledWord ? 'solid' : 'dark'}
        />
      )}
    </div>
  );
};
