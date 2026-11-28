import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FileText,
  ArrowLeftToLine,
  Check,
  Loader2,
  Pencil,
  RefreshCw,
  Copy,
} from 'lucide-react';
import {
  attachmentDetail,
  expandQuoteTokens,
  insertQuoteToken,
  quoteToken,
  ChatAttachment,
  ChatMessage,
  ChatQuote,
  ChatSelectionRef,
  ChatMode,
  nextChatMode,
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  LiteratureScope,
  NoteBlock,
  parseChatDropPayload,
  SourceChip,
  WorkspaceFile,
} from '@shared/types';
import { modelById, type ModelOption } from '@shared/models';
import {
  conversationCostTotals,
  conversationHasBillingData,
  formatConversationCostLine,
  readShowConversationCost,
  subscribeShowConversationCost,
} from '@shared/conversationCost';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AttachmentRow,
  ChatComposer,
  ComposerInput,
  InlineQuoteText,
  matchesComposerSource,
  QuoteList,
} from './ChatComposer';
import { modShortcut, rangeAnchor, SelectionToolbar } from './SelectionToolbar';

function AssistantMarkdown({ text, source }: { text: string; source?: string }) {
  return (
    <div
      data-chat-text={source ? 'true' : undefined}
      data-quote-source={source}
      className="max-w-full select-text cursor-text space-y-3 text-sm leading-relaxed text-zinc-800 [&_a]:text-indigo-700 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-600 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em] [&_h1]:text-lg [&_h1]:font-semibold [&_h1]:text-zinc-900 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-zinc-900 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-zinc-900 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-100 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_td]:border [&_td]:border-zinc-200 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-zinc-200 [&_th]:bg-zinc-50 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_ul]:list-disc [&_ul]:pl-5"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  const mb = size / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

function isAttachDrag(data: DataTransfer | null): boolean {
  if (!data) return false;
  const types = Array.from(data.types);
  return types.includes(CHAT_DROP_MIME) || types.includes('Files');
}

function attachmentsFromTransfer(data: DataTransfer): ChatAttachment[] {
  const custom = data.getData(CHAT_DROP_MIME);
  const plain = data.getData('text/plain');
  const payload =
    (custom ? parseChatDropPayload(custom) : null) ||
    (plain.startsWith(CHAT_DROP_TEXT_PREFIX) ? parseChatDropPayload(plain) : null);
  if (payload) {
    return [
      {
        id: `vault:${payload.id}`,
        kind: payload.kind,
        name: payload.name,
        detail: attachmentDetail(payload.kind, payload.name),
        fileId: payload.id,
        icon: payload.icon,
      },
    ];
  }

  const files: File[] = [];
  const items = Array.from(data.items ?? []);
  if (items.length > 0) {
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry?.isDirectory) continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  } else {
    files.push(...Array.from(data.files));
  }

  return files.map((file) => {
    const base = attachmentDetail('file', file.name || 'File');
    const size = formatBytes(file.size);
    return {
      id: `os:${file.name}:${file.size}:${file.lastModified}`,
      kind: 'file' as const,
      name: file.name || 'File',
      detail: size ? `${base} · ${size}` : base,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    };
  });
}

export interface ChatComposeDraft {
  text: string;
  modelId: string;
  mode: ChatMode;
  noteIds: string[];
  attachments: ChatAttachment[];
  scopes?: LiteratureScope[];
  quotes?: ChatQuote[];
}

/** A home-screen prompt that should start as soon as its chat file is on screen. */
export interface ChatLaunch {
  chatId: string;
  text: string;
  modelId: string;
  noteIds: string[];
  attachments: ChatAttachment[];
  scopes?: LiteratureScope[];
  quotes?: ChatQuote[];
}

/** A PDF or note placed in the composer from Add to Chat. */
export interface ChatComposeInjection {
  token: number;
  chatId: string;
  attachment: ChatAttachment;
  /** Whole file or page. Shown as the file card, and sent with the message. */
  fileText?: string;
  /** Highlight. Shown as an @ pill, and sent with the file. */
  selection?: ChatSelectionRef;
}

function quotesFromInjection(injection: ChatComposeInjection): ChatQuote[] {
  const quotes: ChatQuote[] = [];
  const fileText = injection.fileText?.trim() ?? '';
  if (fileText) {
    quotes.push({
      id: injection.attachment.id,
      text: fileText,
      sourceName: injection.attachment.name,
      fileId: injection.attachment.fileId,
      fileContext: true,
    });
  }
  const selection = injection.selection;
  const text = selection?.text.trim() ?? '';
  if (text) {
    quotes.push({
      id: `quote-${injection.token}`,
      text,
      sourceName: injection.attachment.name,
      fileId: injection.attachment.fileId,
      mention: true,
      startLine: selection?.startLine,
      endLine: selection?.endLine,
      page: selection?.page,
      endPage: selection?.endPage,
    });
  }
  return quotes;
}

function shownQuotes(quotes?: ChatQuote[]): ChatQuote[] {
  return (quotes ?? []).filter((quote) => !quote.fileContext);
}

function hasPassageCard(quotes?: ChatQuote[]): boolean {
  return shownQuotes(quotes).some((quote) => !quote.mention);
}

type ChatSelectionMenu = {
  left: number;
  top: number;
  bottom: number;
  text: string;
  sourceName: string;
};

function cleanChatSelection(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function chatTextSelection(root: HTMLElement): ChatSelectionMenu | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus)) return null;
  const anchorHost = anchor instanceof Element ? anchor : anchor.parentElement;
  const focusHost = focus instanceof Element ? focus : focus.parentElement;
  if (!anchorHost || !focusHost) return null;
  if (anchorHost.closest('input, textarea, button, [data-selection-toolbar]')) return null;
  if (focusHost.closest('input, textarea, button, [data-selection-toolbar]')) return null;
  const block = anchorHost.closest('[data-chat-text]');
  const focusBlock = focusHost.closest('[data-chat-text]');
  if (!block || !focusBlock) return null;
  const text = cleanChatSelection(selection.toString());
  if (!text) return null;
  const box = rangeAnchor(selection.getRangeAt(0));
  if (!box) return null;
  const bounds = root.getBoundingClientRect();
  const visible =
    box.bottom > bounds.top + 2 &&
    box.top < bounds.bottom - 2 &&
    box.left < bounds.right &&
    box.left > bounds.left - 8;
  if (!visible) return null;
  return {
    ...box,
    text,
    sourceName: block.getAttribute('data-quote-source') || 'Chat',
  };
}

function clipboardText(content: string, quotes?: ChatQuote[]): string {
  const passage = (quotes ?? []).filter((quote) => !quote.mention).map((quote) => quote.text.trim()).filter(Boolean);
  const body = expandQuoteTokens(content, quotes).trim();
  return [...passage, body].filter(Boolean).join('\n\n');
}

function withMentions(
  base: string,
  quotes: ChatQuote[],
  caret: number
): { value: string; caret: number } {
  let value = base;
  let at = Math.max(0, Math.min(caret, base.length));
  for (const quote of quotes) {
    if (!quote.mention) continue;
    const next = insertQuoteToken(value, quote.id, at);
    value = next.value;
    at = next.caret;
  }
  return { value, caret: at };
}

/** Chats saved before the six-model catalog still show a readable menu label. */
function legacyModelInfo(
  modelId: string
): { name: string; providerId: string; providerLabel: string } | null {
  if (modelId === 'anthropic/claude-sonnet-4-6') {
    return { name: 'Claude Sonnet 4.6', providerId: 'anthropic', providerLabel: 'Anthropic' };
  }
  if (modelId === 'deepseek-chat') {
    return { name: 'DeepSeek Chat', providerId: 'deepseek', providerLabel: 'DeepSeek' };
  }
  return null;
}

interface AIChatScreenProps {
  file: WorkspaceFile;
  allNotes: WorkspaceFile[];
  pdfs: WorkspaceFile[];
  activeNoteForInsert?: WorkspaceFile;
  onSendMessage: (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    urlSourceChips?: SourceChip[],
    attachments?: ChatAttachment[],
    rewindBeforeMessageId?: string,
    literatureScopes?: LiteratureScope[],
    quotes?: ChatQuote[]
  ) => void | Promise<void>;
  onChangeModel: (chatFileId: string, modelId: string) => void;
  onChangeLiteratureScopes: (chatFileId: string, scopes: LiteratureScope[]) => void;
  onInsertBlocksIntoNote: (targetNoteId: string, blocks: NoteBlock[]) => void;
  onChangeChatMode: (chatFileId: string, mode: ChatMode) => void;
  onTogglePendingSource: (chatFileId: string, sourceId: string) => void;
  onApproveLiteratureSources: (chatFileId: string) => void;
  onToggleCreatedFile: (noteId: string) => void;
  openBesideNoteId?: string;
  availableModels: ModelOption[];
  configuredProviders: string[];
  /** Effective workspace default, or null when no models are active. */
  defaultModelId: string | null;
  onChooseModels: () => void;
  streamBuffer?: string;
  /** Focus the prompt. Used on the home screen and on a chat the user just created. */
  autoFocusInput?: boolean;
  /** Called after that initial focus, so it is not repeated on later visits. */
  onAutoFocusInput?: () => void;
  /** Home submits here instead of sending on an existing chat file. */
  onCompose?: (draft: ChatComposeDraft) => void | Promise<void>;
  /** Prompt carried over from the home screen. Shown until the saved thread includes it. */
  launch?: ChatLaunch | null;
  /** PDF or note to place in the composer. Applied once per token. */
  injection?: ChatComposeInjection | null;
  /** Called after a selection has been placed, so a later visit does not add it again. */
  onConsumeInjection?: (token: number) => void;
  /** Return false when this chat's launch was already started. */
  onConsumeLaunch?: (chatId: string) => boolean;
  onLaunchSettled?: () => void;
}

export const AIChatScreen: React.FC<AIChatScreenProps> = ({
  file,
  allNotes,
  pdfs,
  activeNoteForInsert,
  onSendMessage,
  onChangeModel,
  onChangeLiteratureScopes,
  onInsertBlocksIntoNote,
  onChangeChatMode,
  onTogglePendingSource,
  onApproveLiteratureSources,
  onToggleCreatedFile,
  openBesideNoteId,
  availableModels,
  configuredProviders,
  defaultModelId,
  onChooseModels,
  streamBuffer,
  autoFocusInput = false,
  onAutoFocusInput,
  onCompose,
  launch,
  injection,
  onConsumeInjection,
  onConsumeLaunch,
  onLaunchSettled,
}) => {
  const [input, setInput] = useState('');
  const [keyWarning, setKeyWarning] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [quotes, setQuotes] = useState<ChatQuote[]>([]);
  const [flashAttachment, setFlashAttachment] = useState<{ id: string; nonce: number } | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [pendingQuotes, setPendingQuotes] = useState<ChatQuote[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [pendingBaseline, setPendingBaseline] = useState(0);
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectionMenu, setSelectionMenu] = useState<ChatSelectionMenu | null>(null);
  const [insertedMsgIds, setInsertedMsgIds] = useState<Record<string, boolean>>({});
  const [composing, setComposing] = useState(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const [threadNode, setThreadNode] = useState<HTMLDivElement | null>(null);
  const setThreadRef = useCallback((node: HTMLDivElement | null) => {
    threadRef.current = node;
    setThreadNode((current) => (current === node ? current : node));
  }, []);
  const selectingChatRef = useRef(false);
  const selectionMenuRef = useRef<ChatSelectionMenu | null>(null);
  selectionMenuRef.current = selectionMenu;
  const inputRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLDivElement>(null);
  const inputValueRef = useRef('');
  const caretRef = useRef(0);
  const cursorNonce = useRef(0);
  const [cursor, setCursor] = useState<{ nonce: number; offset: number } | null>(null);
  const onAutoFocusInputRef = useRef(onAutoFocusInput);
  onAutoFocusInputRef.current = onAutoFocusInput;
  const placeCursor = (offset: number) => {
    cursorNonce.current += 1;
    caretRef.current = offset;
    setCursor({ nonce: cursorNonce.current, offset });
  };
  inputValueRef.current = input;
  const loadedChatId = useRef<string | null>(null);
  const appliedInjectionTokens = useRef(new Set<number>());
  const screenRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef(onSendMessage);
  const consumeLaunchRef = useRef(onConsumeLaunch);
  const launchSettledRef = useRef(onLaunchSettled);
  const launchRef = useRef(launch);
  const consumeInjectionRef = useRef(onConsumeInjection);
  sendRef.current = onSendMessage;
  consumeLaunchRef.current = onConsumeLaunch;
  launchSettledRef.current = onLaunchSettled;
  launchRef.current = launch;
  consumeInjectionRef.current = onConsumeInjection;
  const attachmentsRef = useRef<ChatAttachment[]>([]);
  const flashTimerRef = useRef<number | null>(null);
  const keepPreviewUrls = useRef(new Set<string>());
  const scrollAnchorRef = useRef<{ noteId: string; offset: number } | null>(null);
  const followBottomRef = useRef(true);
  const scrollingProgrammatically = useRef(false);
  attachmentsRef.current = attachments;

  const flashAttachmentChip = (id: string) => {
    setFlashAttachment((current) => ({ id, nonce: (current?.nonce ?? 0) + 1 }));
    if (flashTimerRef.current != null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlashAttachment(null);
    }, 1200);
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current != null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);
  const replyToSelectionRef = useRef<(text: string, sourceName: string) => void>(() => {});
  replyToSelectionRef.current = (text, sourceName) => {
    const body = text.trim();
    if (!body) return;
    setQuotes((prev) => [
      ...prev,
      {
        id: `reply-${Date.now()}-${prev.length}`,
        text: body,
        sourceName,
        fileId: file.id,
      },
    ]);
    window.getSelection()?.removeAllRanges();
    setSelectionMenu(null);
    inputRef.current?.focus();
  };

  useEffect(() => {
    const root = threadNode;
    if (!root) return;
    const show = () => {
      const next = chatTextSelection(root);
      setSelectionMenu((current) => {
        if (!next && !current) return current;
        if (
          next &&
          current &&
          next.left === current.left &&
          next.top === current.top &&
          next.bottom === current.bottom &&
          next.text === current.text &&
          next.sourceName === current.sourceName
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
      if (target instanceof Element && target.closest('[data-selection-toolbar]')) return;
      const host = target instanceof Element ? target : target.parentElement;
      if (host && root.contains(host) && host.closest('[data-chat-text]')) {
        selectingChatRef.current = true;
        setSelectionMenu((current) => (current ? null : current));
        return;
      }
      selectingChatRef.current = false;
      setSelectionMenu((current) => (current ? null : current));
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.button !== 0 || !selectingChatRef.current) return;
      selectingChatRef.current = false;
      requestAnimationFrame(show);
    };
    const onSelectionChange = () => {
      if (selectingChatRef.current) return;
      show();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectionMenuRef.current) {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
        event.preventDefault();
        window.getSelection()?.removeAllRanges();
        setSelectionMenu(null);
        return;
      }
      if (event.repeat || event.shiftKey || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const hit = chatTextSelection(root);
      if (!hit) return;
      event.preventDefault();
      event.stopPropagation();
      replyToSelectionRef.current(hit.text, hit.sourceName);
    };
    const onScroll = () => {
      if (selectingChatRef.current) return;
      show();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      selectingChatRef.current = false;
      setSelectionMenu(null);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      root.removeEventListener('scroll', onScroll);
    };
  }, [threadNode]);

  useEffect(() => {
    setDropActive(false);
    setKeyWarning(null);
    setEditingId(null);
    setEditDraft('');
    setCopiedId(null);
    setSelectionMenu(null);
    setVisibleCount(null);
    setPendingUserText(null);
    setPendingQuotes([]);
    setPendingAttachments([]);
    setFlashAttachment(null);
    return () => {
      for (const attachment of attachmentsRef.current) {
        if (!attachment.previewUrl || keepPreviewUrls.current.has(attachment.previewUrl)) continue;
        URL.revokeObjectURL(attachment.previewUrl);
      }
    };
  }, [file.id]);

  useLayoutEffect(() => {
    const switched = loadedChatId.current !== file.id;
    if (switched) loadedChatId.current = file.id;

    const incoming = injection && injection.chatId === file.id ? injection : null;
    const incomingQuotes = incoming ? quotesFromInjection(incoming) : [];
    const fresh = Boolean(
      incoming &&
        !appliedInjectionTokens.current.has(incoming.token) &&
        (incomingQuotes.length > 0 || incoming.attachment)
    );
    if (fresh && incoming) {
      appliedInjectionTokens.current.add(incoming.token);
      consumeInjectionRef.current?.(incoming.token);
    }

    const addQuotes = (prev: ChatQuote[]) => {
      const ids = new Set(prev.map((item) => item.id));
      const extra = incomingQuotes.filter((item) => !ids.has(item.id));
      return extra.length > 0 ? [...prev, ...extra] : prev;
    };

    if (switched) {
      const draft = fresh ? withMentions('', incomingQuotes, 0) : null;
      setAttachments(fresh && incoming ? [incoming.attachment] : []);
      setQuotes(fresh ? incomingQuotes : []);
      if (draft) {
        setInput(draft.value);
        placeCursor(draft.caret);
      }
    } else if (fresh && incoming) {
      const chip = incoming.attachment;
      const already = attachmentsRef.current.some((item) => item.id === chip.id);
      if (already) flashAttachmentChip(chip.id);
      else {
        setAttachments((prev) => (prev.some((item) => item.id === chip.id) ? prev : [...prev, chip]));
      }
      setQuotes(addQuotes);
      const draft = withMentions(inputValueRef.current, incomingQuotes, caretRef.current);
      setInput(draft.value);
      placeCursor(draft.caret);
    }
  }, [injection, file.id]);

  useLayoutEffect(() => {
    if (!autoFocusInput) return;
    placeCursor(inputValueRef.current.length);
    onAutoFocusInputRef.current?.();
  }, [autoFocusInput, file.id]);

  useEffect(() => {
    const clearDrop = () => setDropActive(false);
    window.addEventListener('dragend', clearDrop);
    return () => window.removeEventListener('dragend', clearDrop);
  }, []);

  const chatModeRef = useRef<ChatMode>('agent');
  const changeModeRef = useRef(onChangeChatMode);
  chatModeRef.current = file.chatMode || 'agent';
  changeModeRef.current = onChangeChatMode;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.repeat) return;
      const root = screenRef.current;
      const target = event.target;
      if (!root || !(target instanceof Node) || !root.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      const next = nextChatMode(chatModeRef.current);
      changeModeRef.current(file.id, next);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [file.id]);

  useLayoutEffect(() => {
    const scroller = threadRef.current;
    const anchor = scrollAnchorRef.current;
    if (!scroller || !anchor) return;
    const card = scroller.querySelector<HTMLElement>(
      `[data-note-card="${anchor.noteId}"]`
    );
    if (!card) return;
    const delta =
      card.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      anchor.offset;
    if (delta !== 0) scroller.scrollTop += delta;
    scrollAnchorRef.current = null;
  }, [openBesideNoteId]);

  const chatMode: ChatMode = file.chatMode || 'agent';
  const isLiterature = chatMode === 'literature';
  const literaturePhase = file.literature?.phase;
  const pendingSources = file.literature?.pendingSources ?? [];
  const isLiteratureSearching = literaturePhase === 'searching';
  const literatureScopes = file.literature?.scopes ?? [];

  const activeModelId =
    file.selectedModel || defaultModelId || availableModels[0]?.id || '';
  const activeModel =
    availableModels.find((model) => model.id === activeModelId) ?? modelById(activeModelId);
  const activeModelLabel =
    activeModel?.name ?? legacyModelInfo(activeModelId)?.name ?? activeModelId;
  const messages = file.messages || [];
  const [showConversationCost, setShowConversationCost] = useState(readShowConversationCost);
  useEffect(() => subscribeShowConversationCost(setShowConversationCost), []);
  const hasBillingData = conversationHasBillingData(messages);
  const conversationTotals = conversationCostTotals(messages);
  const shownMessages = visibleCount == null ? messages : messages.slice(0, visibleCount);
  const branching = visibleCount != null;
  const showPending = pendingUserText != null && (branching || messages.length === pendingBaseline);
  const launchHere = launch?.chatId === file.id ? launch : null;
  const showLaunchBubble = Boolean(
    launchHere &&
      !shownMessages.some((message) => message.role === 'user' && message.content === launchHere.text)
  );
  const showStream = Boolean(streamBuffer) && (branching || messages.length === pendingBaseline || showLaunchBubble);
  const isNewChat =
    shownMessages.length === 0 &&
    !isStreaming &&
    !showPending &&
    !showLaunchBubble &&
    !isLiteratureSearching;
  const lastUserMessageId = [...shownMessages].reverse().find((message) => message.role === 'user')?.id;
  const lastAssistantMessageId = [...shownMessages]
    .reverse()
    .find((message) => message.role === 'assistant')?.id;

  const copyMessage = (id: string, text: string) => {
    const value = text.trim();
    if (!value) return;
    const markCopied = () => {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1600);
    };
    void navigator.clipboard.writeText(value).then(markCopied).catch(() => {
      const area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      markCopied();
    });
  };

  const copyButton = (id: string, text: string) => {
    const copied = copiedId === id;
    return (
      <button
        type="button"
        title={copied ? 'Copied' : 'Copy'}
        aria-label={copied ? 'Copied' : 'Copy message'}
        onClick={() => copyMessage(id, text)}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    );
  };

  const actionRowClass = (latest: boolean) =>
    `mt-1 flex items-center gap-0.5 transition-opacity ${
      latest
        ? 'opacity-80 group-hover:opacity-100 group-focus-within:opacity-100'
        : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
    }`;

  useLayoutEffect(() => {
    followBottomRef.current = true;
  }, [file.id]);

  useLayoutEffect(() => {
    const current = launchRef.current;
    if (!current || current.chatId !== file.id) return;
    if (!consumeLaunchRef.current?.(file.id)) return;
    void Promise.resolve(
      sendRef.current(
        file.id,
        current.text,
        current.modelId,
        current.noteIds,
        undefined,
        current.attachments,
        undefined,
        current.scopes,
        current.quotes
      )
    )
      .catch((error: unknown) => {
        setKeyWarning(error instanceof Error ? error.message : 'The model request failed.');
      })
      .finally(() => {
        launchSettledRef.current?.();
      });
  }, [file.id, launch?.chatId, launch?.text]);

  useLayoutEffect(() => {
    if (isNewChat || scrollAnchorRef.current || !followBottomRef.current) return;

    const scrollToBottom = () => {
      const scroller = threadRef.current;
      if (!scroller || scrollAnchorRef.current || !followBottomRef.current) return;
      scrollingProgrammatically.current = true;
      scroller.scrollTop = scroller.scrollHeight;
      scrollingProgrammatically.current = false;
    };

    let innerFrame = 0;
    scrollToBottom();
    const frame = requestAnimationFrame(() => {
      scrollToBottom();
      innerFrame = requestAnimationFrame(scrollToBottom);
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(innerFrame);
    };
  }, [file.id, isNewChat, shownMessages.length, isStreaming, isLiteratureSearching, streamBuffer, showPending]);

  const addAttachments = (incoming: ChatAttachment[]) => {
    if (incoming.length === 0) return;
    setAttachments((prev) => {
      const seen = new Set(prev.map((item) => item.id));
      const next = [...prev];
      for (const item of incoming) {
        if (item.fileId === file.id || seen.has(item.id)) {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
          continue;
        }
        seen.add(item.id);
        next.push(item);
      }
      return next;
    });
  };

  const removeAttachment = (attachmentId: string) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === attachmentId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== attachmentId);
    });
    setQuotes((prev) => prev.filter((quote) => !(quote.fileContext && quote.id === attachmentId)));
  };

  const handleDragOver = (event: React.DragEvent) => {
    if (!isAttachDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    setDropActive(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDropActive(false);
  };

  const handleDrop = (event: React.DragEvent) => {
    if (!isAttachDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    setDropActive(false);
    addAttachments(attachmentsFromTransfer(event.dataTransfer));
  };

  const missingKeyWarning = (modelId: string): string | null => {
    if (!modelId) return 'No models active. Choose models in Settings.';
    const model =
      availableModels.find((entry) => entry.id === modelId) ?? modelById(modelId);
    const legacy = legacyModelInfo(modelId);
    const providerId = model?.providerId ?? legacy?.providerId ?? null;
    if (providerId && configuredProviders.includes(providerId)) return null;
    const provider = model?.providerLabel ?? legacy?.providerLabel ?? 'this provider';
    return `The API key for ${provider} is missing.`;
  };

  const handleSubmit = (e?: React.FormEvent, presetPrompt?: string) => {
    if (e) e.preventDefault();
    const text = (presetPrompt ?? input).trim();
    const sendingQuotes = quotes;
    if (
      (!text && attachments.length === 0 && sendingQuotes.length === 0) ||
      isStreaming ||
      composing ||
      isLiteratureSearching
    ) {
      return;
    }

    const warning = missingKeyWarning(activeModelId);
    if (warning) {
      setKeyWarning(warning);
      return;
    }
    setKeyWarning(null);

    const noteIds: string[] = [];
    for (const attachment of attachments) {
      if (attachment.kind === 'note' && attachment.fileId && !noteIds.includes(attachment.fileId)) {
        noteIds.push(attachment.fileId);
      }
    }
    const sending = attachments;
    if (onCompose) {
      for (const attachment of sending) {
        if (attachment.previewUrl) keepPreviewUrls.current.add(attachment.previewUrl);
      }
      setComposing(true);
      void Promise.resolve(
        onCompose({
          text,
          modelId: activeModelId,
          mode: chatMode,
          noteIds,
          attachments: sending,
          scopes: isLiterature ? literatureScopes : undefined,
          quotes: sendingQuotes,
        })
      )
        .then(() => {
          setInput('');
          setAttachments([]);
          setQuotes([]);
        })
        .catch((error: unknown) => {
          for (const attachment of sending) {
            if (attachment.previewUrl) keepPreviewUrls.current.delete(attachment.previewUrl);
          }
          setKeyWarning(error instanceof Error ? error.message : 'Could not start that chat.');
        })
        .finally(() => {
          setComposing(false);
        });
      return;
    }
    setPendingBaseline(messages.length);
    setPendingUserText(text);
    setPendingQuotes(sendingQuotes);
    setPendingAttachments(sending);
    setInput('');
    setAttachments([]);
    setQuotes([]);
    setIsStreaming(true);
    void Promise.resolve(
      onSendMessage(
        file.id,
        text,
        activeModelId,
        noteIds,
        undefined,
        sending,
        undefined,
        isLiterature ? literatureScopes : undefined,
        sendingQuotes
      )
    )
      .catch((error: unknown) => {
        setKeyWarning(error instanceof Error ? error.message : 'The model request failed.');
      })
      .finally(() => {
        setIsStreaming(false);
        setPendingUserText(null);
        setPendingQuotes([]);
        setPendingAttachments([]);
        setVisibleCount(null);
      });
  };

  const resubmitPrompt = (message: ChatMessage, text: string) => {
    const trimmed = expandQuoteTokens(text, message.quotes).trim();
    const messageQuotes = (message.quotes ?? []).filter(
      (quote) => !quote.mention || text.includes(quoteToken(quote.id))
    );
    if ((!trimmed && messageQuotes.length === 0) || isStreaming || isLiteratureSearching) return;
    const warning = missingKeyWarning(activeModelId);
    if (warning) {
      setKeyWarning(warning);
      return;
    }
    const index = messages.findIndex((entry) => entry.id === message.id);
    if (index < 0) return;
    setKeyWarning(null);
    setEditingId(null);
    setEditDraft('');
    setVisibleCount(index);
    setPendingBaseline(index);
    setPendingUserText(trimmed);
    setPendingQuotes(messageQuotes);
    setPendingAttachments(message.attachments ?? []);
    setIsStreaming(true);
    void Promise.resolve(
      onSendMessage(
        file.id,
        trimmed,
        activeModelId,
        message.contextRefs ?? [],
        undefined,
        message.attachments ?? [],
        message.id,
        isLiterature ? literatureScopes : undefined,
        messageQuotes
      )
    )
      .catch((error: unknown) => {
        setKeyWarning(error instanceof Error ? error.message : 'The model request failed.');
      })
      .finally(() => {
        setIsStreaming(false);
        setPendingUserText(null);
        setPendingQuotes([]);
        setPendingAttachments([]);
        setVisibleCount(null);
      });
  };

  const toggleVaultSource = (source: WorkspaceFile, kind: 'note' | 'file') => {
    const attached = attachmentsRef.current.filter((item) =>
      matchesComposerSource(item, source.id, kind)
    );
    if (attached.length > 0) {
      for (const item of attached) removeAttachment(item.id);
      return;
    }
    const name = kind === 'note' ? source.name.replace(/\.md$/i, '') : source.name;
    const id = `vault:${source.id}`;
    addAttachments([
      {
        id,
        kind,
        name,
        detail: attachmentDetail(kind, source.name),
        fileId: source.id,
        icon: source.icon || undefined,
      },
    ]);
    flashAttachmentChip(id);
  };

  const handleInsertClick = (msg: ChatMessage) => {
    if (!activeNoteForInsert) return;
    const blocksToInsert: NoteBlock[] =
      msg.suggestedBlocks && msg.suggestedBlocks.length > 0
        ? msg.suggestedBlocks
        : [
            {
              id: `ai-${Date.now()}`,
              type: 'callout',
              calloutIcon: '🤖',
              content: msg.content.replace(/\n+/g, ' '),
            },
          ];

    onInsertBlocksIntoNote(activeNoteForInsert.id, blocksToInsert);
    setInsertedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    setTimeout(() => {
      setInsertedMsgIds((prev) => ({ ...prev, [msg.id]: false }));
    }, 2000);
  };

  const renderComposer = (popoverDirection: 'up' | 'down' = 'up') => {
    const canSend =
      (input.trim().length > 0 || attachments.length > 0 || quotes.length > 0) &&
      !isStreaming &&
      !composing &&
      !isLiteratureSearching;

    return (
      <ChatComposer
        fileId={file.id}
        input={input}
        onInputChange={setInput}
        inputRef={inputRef}
        onCaret={(offset) => {
          caretRef.current = offset;
        }}
        cursor={cursor}
        autoFocus={autoFocusInput}
        onSubmit={() => handleSubmit()}
        canSend={canSend}
        attachments={attachments}
        highlightedAttachmentId={flashAttachment?.id}
        highlightNonce={flashAttachment?.nonce}
        onRemoveAttachment={removeAttachment}
        quotes={shownQuotes(quotes)}
        onRemoveQuote={(quoteId) => setQuotes((prev) => prev.filter((quote) => quote.id !== quoteId))}
        notes={allNotes}
        pdfs={pdfs}
        onToggleSource={toggleVaultSource}
        chatMode={chatMode}
        onChangeChatMode={(mode) => onChangeChatMode(file.id, mode)}
        models={availableModels}
        activeModelId={activeModelId}
        activeModelLabel={activeModelLabel}
        defaultModelId={defaultModelId}
        onChangeModel={(modelId) => onChangeModel(file.id, modelId)}
        onChooseModels={onChooseModels}
        popoverDirection={popoverDirection}
        literatureScopes={literatureScopes}
        onChangeLiteratureScopes={(scopes) => onChangeLiteratureScopes(file.id, scopes)}
        keyWarning={keyWarning}
      />
    );
  };

  return (
    <div
      ref={screenRef}
      tabIndex={-1}
      data-chat-drop
      className="relative flex h-full min-h-0 flex-col bg-white text-zinc-900 outline-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onMouseDown={(event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (
          target.closest(
            'input, textarea, button, a, select, [contenteditable="true"], [data-chat-text]'
          )
        ) {
          return;
        }
        screenRef.current?.focus({ preventScroll: true });
      }}
    >
      {dropActive && (
        <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-50/90">
          <div className="text-center px-6">
            <div className="text-sm font-medium text-indigo-950">Add to chat</div>
            <div className="mt-1 text-xs text-indigo-700">
              Drop notes, chats, or files
            </div>
          </div>
        </div>
      )}
      {isNewChat ? (
        /* Centered New Chat Screen: Title + Vertically & Horizontally Centered User Input */
        <div className="flex-1 flex flex-col items-center justify-center px-6 bg-white">
          <div className="w-full max-w-xl flex flex-col items-center">
            <h1 className="text-2xl sm:text-3xl font-normal tracking-tight text-zinc-800 text-center mb-7">
              Where should we start?
            </h1>
            {renderComposer('down')}
          </div>
        </div>
      ) : (
        <>
          {/* Main Gemini-Style Conversation Area */}
          <div
            ref={setThreadRef}
            onScroll={(event) => {
              if (scrollingProgrammatically.current) return;
              const scroller = event.currentTarget;
              const distanceFromBottom =
                scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
              followBottomRef.current = distanceFromBottom < 80;
            }}
            className="chat-thread min-h-0 flex-1 select-text overflow-y-auto px-6 py-6"
            style={{ overflowAnchor: 'none' }}
          >
            <div className="max-w-2xl mx-auto space-y-6">
              {hasBillingData && showConversationCost && (
                <div
                  className="text-right text-[11px] text-zinc-500"
                  title="Estimated from token counts and published list prices, not a provider invoice."
                >
                  {formatConversationCostLine(
                    conversationTotals.totalTokens,
                    conversationTotals.totalCostUsd
                  )}
                </div>
              )}
              {shownMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const wasInserted = insertedMsgIds[msg.id];
                const isEditing = editingId === msg.id;
                const copyValue = clipboardText(msg.content, isUser ? shownQuotes(msg.quotes) : undefined);
                const canCopy = Boolean(copyValue) && !isEditing && (isUser || msg.role === 'assistant');
                const showPromptActions =
                  isUser &&
                  !isEditing &&
                  Boolean(copyValue) &&
                  !isStreaming &&
                  !isLiteratureSearching;
                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    {isUser ? (
                      isEditing ? (
                        <form
                          className="w-full"
                          onSubmit={(event) => {
                            event.preventDefault();
                            resubmitPrompt(msg, editDraft);
                          }}
                        >
                          {shownQuotes(msg.quotes).length > 0 && (
                            <div className="mb-2">
                              <QuoteList quotes={shownQuotes(msg.quotes)} />
                            </div>
                          )}
                          <div
                            className="rounded-2xl border border-zinc-300 bg-white shadow-sm focus-within:border-indigo-400"
                            onKeyDown={(event) => {
                              if (event.key !== 'Escape') return;
                              event.preventDefault();
                              setEditingId(null);
                              setEditDraft('');
                            }}
                          >
                            <ComposerInput
                              value={editDraft}
                              quotes={msg.quotes ?? []}
                              onChange={setEditDraft}
                              newlineOnEnter
                              autoFocus
                              onCommandEnter={() => resubmitPrompt(msg, editDraft)}
                              inputRef={editInputRef}
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft('');
                              }}
                              className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={!editDraft.trim() && !(msg.quotes && msg.quotes.length > 0)}
                              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </form>
                      ) : (
                      <>
                      {/* Gemini-style soft rounded user bubble on the right */}
                      <div
                        data-chat-text="true"
                        data-quote-source="You"
                        className={`select-text cursor-text space-y-2 rounded-3xl rounded-tr-md bg-zinc-100 px-5 py-3 text-sm text-zinc-900 leading-relaxed ${
                          hasPassageCard(msg.quotes) ? 'w-full max-w-[85%]' : 'max-w-[85%]'
                        }`}
                      >
                        {msg.attachments && msg.attachments.length > 0 && (
                          <AttachmentRow attachments={msg.attachments} />
                        )}
                        {shownQuotes(msg.quotes).length > 0 && (
                          <QuoteList quotes={shownQuotes(msg.quotes)} />
                        )}
                        {msg.contextRefs && msg.contextRefs.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {msg.contextRefs.map((refId) => {
                              if (msg.attachments?.some((item) => item.fileId === refId)) {
                                return null;
                              }
                              const refNote = allNotes.find((n) => n.id === refId);
                              if (!refNote) return null;
                              return (
                                <span
                                  key={refId}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-mono text-indigo-700"
                                >
                                  @{refNote.name}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        {msg.content || shownQuotes(msg.quotes).some((quote) => quote.mention) ? (
                          <div>
                            <InlineQuoteText content={msg.content} quotes={shownQuotes(msg.quotes)} />
                          </div>
                        ) : null}
                      </div>
                      {(canCopy || showPromptActions) && (
                        <div className={actionRowClass(msg.id === lastUserMessageId)}>
                          {canCopy ? copyButton(msg.id, copyValue) : null}
                          {showPromptActions && (
                          <>
                          <button
                            type="button"
                            title="Edit"
                            aria-label="Edit prompt"
                            onClick={() => {
                              setEditingId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Retry"
                            aria-label="Retry prompt"
                            onClick={() => resubmitPrompt(msg, msg.content)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          </>
                          )}
                        </div>
                      )}
                      </>
                      )
                    ) : (
                      /* Gemini-style open canvas response */
                      <div className="w-full space-y-3 text-sm text-zinc-800 leading-relaxed">
                          <AssistantMarkdown text={msg.content} source={msg.model || 'Assistant'} />

                          {msg.role === 'assistant' && canCopy && (
                            <div className={actionRowClass(msg.id === lastAssistantMessageId)}>
                              {copyButton(msg.id, msg.content)}
                            </div>
                          )}

                          {msg.createdFileId &&
                            (() => {
                              const created = allNotes.find((n) => n.id === msg.createdFileId);
                              if (!created) return null;
                              const title = created.name.replace(/\.md$/, '');
                              const isOpen = openBesideNoteId === created.id;
                              return (
                                <button
                                  type="button"
                                  data-note-card={created.id}
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={(event) => {
                                    const scroller = threadRef.current;
                                    if (scroller) {
                                      scrollAnchorRef.current = {
                                        noteId: created.id,
                                        offset:
                                          event.currentTarget.getBoundingClientRect().top -
                                          scroller.getBoundingClientRect().top,
                                      };
                                    }
                                    onToggleCreatedFile(created.id);
                                  }}
                                  title="Open note in the workstation"
                                  aria-pressed={isOpen}
                                  className={`flex items-center gap-3 w-full max-w-sm text-left rounded-xl border px-3 py-2.5 cursor-pointer transition ${
                                    isOpen
                                      ? 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100/80'
                                      : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100'
                                  }`}
                                >
                                  <span className="w-8 h-8 rounded-lg bg-white border border-zinc-200 flex items-center justify-center shrink-0">
                                    <FileText className="w-4 h-4 text-indigo-600" />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-sm font-medium text-zinc-900 truncate">
                                      {title}
                                    </span>
                                    <span className="block text-[11px] text-zinc-500">
                                      Document · MD
                                    </span>
                                  </span>
                                </button>
                              );
                            })()}

                          {msg.literatureKind === 'source_suggestions' && pendingSources.length > 0 && (
                            <div className="rounded-2xl border border-teal-200/90 bg-teal-50/50 p-3.5 space-y-2">
                              <div className="text-[11px] font-semibold text-teal-900 uppercase tracking-wide">
                                Suggested sources — select what to include
                              </div>
                              <ul className="space-y-1.5">
                                {pendingSources.map((src) => (
                                  <li key={src.id}>
                                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={src.selected}
                                        onChange={() => onTogglePendingSource(file.id, src.id)}
                                        className="mt-0.5"
                                      />
                                      <span>
                                        <span className="font-medium text-zinc-900">{src.title}</span>
                                        {src.authors && (
                                          <span className="text-zinc-500"> — {src.authors}</span>
                                        )}
                                        {src.year && (
                                          <span className="text-zinc-500"> ({src.year})</span>
                                        )}
                                        {src.url && (
                                          <span className="block font-mono text-[10px] text-zinc-400 truncate">
                                            {src.url}
                                          </span>
                                        )}
                                      </span>
                                    </label>
                                  </li>
                                ))}
                              </ul>
                              <button
                                type="button"
                                onClick={() => {
                                  const warning = missingKeyWarning(activeModelId);
                                  if (warning) {
                                    setKeyWarning(warning);
                                    return;
                                  }
                                  setKeyWarning(null);
                                  onApproveLiteratureSources(file.id);
                                }}
                                disabled={!pendingSources.some((s) => s.selected)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-medium cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve &amp; run search
                              </button>
                            </div>
                          )}

                          {/* Suggested BlockNote blocks preview */}
                          {msg.suggestedBlocks && msg.suggestedBlocks.length > 0 && (
                            <div className="mt-3 rounded-2xl bg-zinc-50 border border-zinc-200/90 p-3.5">
                              <div className="flex items-center justify-between mb-2.5 gap-2 flex-wrap">
                                <span className="text-[11px] font-semibold text-zinc-500">
                                  Ready-to-insert BlockNote Blocks ({msg.suggestedBlocks.length})
                                </span>
                                {activeNoteForInsert && (
                                  <button
                                    onClick={() => handleInsertClick(msg)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                                      wasInserted
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs'
                                    }`}
                                  >
                                    {wasInserted ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        Inserted into {activeNoteForInsert.name}!
                                      </>
                                    ) : (
                                      <>
                                        <ArrowLeftToLine className="w-3.5 h-3.5" />
                                        Insert into {activeNoteForInsert.name}
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1.5 text-xs">
                                {msg.suggestedBlocks.map((sb) => (
                                  <div key={sb.id} className="flex items-start gap-2 text-zinc-700">
                                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-200/80 text-zinc-600 font-medium shrink-0">
                                      {sb.type}
                                    </span>
                                    <span>{sb.content}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                            {showConversationCost && msg.model && (
                              <span className="font-mono text-zinc-500">{msg.model}</span>
                            )}
                            {showConversationCost && msg.tokens ? (
                              <span>• {msg.tokens} tok</span>
                            ) : null}
                            {showConversationCost && msg.cost ? (
                              <span className="text-emerald-600">• {msg.cost}</span>
                            ) : null}
                            {msg.timestamp && (
                              <span>
                                {showConversationCost && (msg.model || msg.tokens || msg.cost)
                                  ? '• '
                                  : ''}
                                {msg.timestamp}
                              </span>
                            )}
                          </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {showPending || showLaunchBubble ? (
                <div className="flex flex-col items-end">
                  <div
                    data-chat-text="true"
                    data-quote-source="You"
                    className={`select-text cursor-text space-y-2 rounded-3xl rounded-tr-md bg-zinc-100 px-5 py-3 text-sm text-zinc-900 leading-relaxed ${
                      showPending && hasPassageCard(pendingQuotes) ? 'w-full max-w-[85%]' : 'max-w-[85%]'
                    }`}
                  >
                    {showPending && pendingAttachments.length > 0 && (
                      <AttachmentRow attachments={pendingAttachments} />
                    )}
                    {showPending && shownQuotes(pendingQuotes).length > 0 && (
                      <QuoteList quotes={shownQuotes(pendingQuotes)} />
                    )}
                    {!showPending && launchHere?.attachments && launchHere.attachments.length > 0 && (
                      <AttachmentRow attachments={launchHere.attachments} />
                    )}
                    {!showPending && shownQuotes(launchHere?.quotes).length > 0 && (
                      <QuoteList quotes={shownQuotes(launchHere?.quotes)} />
                    )}
                    {(showPending ? pendingUserText : launchHere?.text) ||
                    shownQuotes(showPending ? pendingQuotes : launchHere?.quotes).some((quote) => quote.mention) ? (
                      <div>
                        <InlineQuoteText
                          content={showPending ? pendingUserText || '' : launchHere?.text || ''}
                          quotes={shownQuotes(showPending ? pendingQuotes : launchHere?.quotes)}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {showStream ? (
                <AssistantMarkdown text={streamBuffer ?? ''} source={activeModelLabel || 'Assistant'} />
              ) : null}

              {(isStreaming || showLaunchBubble || isLiteratureSearching) && (
                <div className="flex items-center gap-3 text-xs text-indigo-700 px-2 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>
                    {isLiteratureSearching
                      ? 'Searching approved sources and drafting literature review…'
                      : `Generating response (${activeModelLabel || 'model'})…`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Gemini-Style Rounded Pill Input Bar Footer */}
          <div className="shrink-0 bg-white px-5 pt-2 pb-4">
            {renderComposer('up')}
          </div>
        </>
      )}
      {selectionMenu && (
        <SelectionToolbar
          anchor={{ left: selectionMenu.left, top: selectionMenu.top, bottom: selectionMenu.bottom }}
          actions={[
            {
              label: 'Reply',
              shortcut: modShortcut('L'),
              onClick: () => replyToSelectionRef.current(selectionMenu.text, selectionMenu.sourceName),
            },
            {
              label: 'Copy',
              shortcut: modShortcut('C'),
              onClick: () => {
                const value = selectionMenu.text;
                void navigator.clipboard.writeText(value).catch(() => {
                  const area = document.createElement('textarea');
                  area.value = value;
                  area.setAttribute('readonly', '');
                  area.style.position = 'fixed';
                  area.style.left = '-9999px';
                  document.body.appendChild(area);
                  area.select();
                  document.execCommand('copy');
                  area.remove();
                });
                window.getSelection()?.removeAllRanges();
                setSelectionMenu(null);
              },
            },
          ]}
        />
      )}
    </div>
  );
};
