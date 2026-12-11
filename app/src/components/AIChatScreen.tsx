import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  MessageSquare,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import {
  attachmentDetail,
  chatModeFrom,
  documentSourcesFrom,
  effectiveDocumentSources,
  expandQuoteTokens,
  nextChatMode,
  type ChatAttachment,
  type ChatMessage,
  type ChatMode,
  type ChatQuote,
  type ChatSelectionRef,
  type DocumentSources,
  type SourceChip,
  quoteToken,
  type WorkspaceFile,
} from '@shared/types';
import { modelById, type ModelOption } from '@shared/models';
import type { FoundDocument } from '@shared/documents';
import {
  conversationCostTotals,
  conversationHasBillingData,
  formatConversationCostLine,
  readShowConversationCost,
  subscribeShowConversationCost,
} from '@shared/conversationCost';
import {
  readShowDocumentSources,
  subscribeShowDocumentSources,
  writeShowDocumentSources,
} from '@shared/documentSourcesPanel';
import { DocumentResultsCard } from './DocumentResultsCard';
import {
  AttachmentRow,
  ChatComposer,
  ComposerInput,
  InlineQuoteText,
  matchesComposerSource,
  QuoteList,
} from './ChatComposer';
import { modShortcut, SelectionToolbar } from './SelectionToolbar';
import { CanvasHeaderActions } from './canvasHeaderActions';
import { PRIMARY_BUTTON_CLASS } from './solidChrome';
import { AssistantMarkdown } from './chat/AssistantMarkdown';
import { attachmentsFromTransfer, isAttachDrag } from './chat/chatDrop';
import {
  clipboardText,
  hasPassageCard,
  legacyModelInfo,
  quotesFromInjection,
  shownQuotes,
  withMentions,
  type ChatComposeDraft,
  type ChatComposeInjection,
  type ChatLaunch,
} from './chat/chatCompose';
import { chatTextSelection, type ChatSelectionMenu } from './chat/chatSelection';

export type { ChatComposeDraft, ChatComposeInjection, ChatLaunch } from './chat/chatCompose';
export { AssistantMarkdown } from './chat/AssistantMarkdown';

interface AIChatScreenProps {
  file: WorkspaceFile;
  allNotes: WorkspaceFile[];
  pdfs: WorkspaceFile[];
  /** The whole library, for the document card's folder picker. */
  files?: WorkspaceFile[];
  /** Saves a PDF a reply found into a folder in the Files library. */
  onDownloadDocument?: (document: FoundDocument, folder: string) => Promise<WorkspaceFile>;
  /** Opens a PDF a reply found in the reader from a temp folder. */
  onOpenDocument?: (document: FoundDocument) => Promise<void>;
  onCreateFolder?: (name: string, parent: string) => Promise<string | null>;
  onSendMessage: (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    urlSourceChips?: SourceChip[],
    attachments?: ChatAttachment[],
    rewindBeforeMessageId?: string,
    quotes?: ChatQuote[]
  ) => void | Promise<void>;
  onChangeModel: (chatFileId: string, modelId: string) => void;
  /** Agent, or Document Search (§3.4). */
  onChangeChatMode: (chatFileId: string, mode: ChatMode) => void;
  /** The source checks in the Document Search panel. */
  onChangeDocumentSources: (chatFileId: string, sources: DocumentSources) => void;
  /** False with no Brave or Tavily key: Internet Search cannot be checked. */
  internetSearchAvailable: boolean;
  onOpenSearchSettings: () => void;
  onToggleCreatedFile: (noteId: string) => void;
  openBesideNoteId?: string;
  availableModels: ModelOption[];
  configuredProviders: string[];
  /** Effective workspace default, or null when no models are active. */
  defaultModelId: string | null;
  onChooseModels: () => void;
  streamBuffer?: string;
  /** What the running reply is doing, such as a web search. */
  streamStatus?: string;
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
  /** Attach this whole chat to a new chat opened beside it (§3.4). */
  onAddChatToChat?: () => void;
  /** Whether this stored chat is a favorite (§3.0). */
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  /** Canvas keeps the centered home screen; the AI sidebar pins the composer at the top until the first send. */
  placement?: 'canvas' | 'sidebar';
}

export const AIChatScreen: React.FC<AIChatScreenProps> = ({
  file,
  allNotes,
  pdfs,
  files,
  onDownloadDocument,
  onOpenDocument,
  onCreateFolder,
  onSendMessage,
  onChangeModel,
  onChangeChatMode,
  onChangeDocumentSources,
  internetSearchAvailable,
  onOpenSearchSettings,
  onToggleCreatedFile,
  openBesideNoteId,
  availableModels,
  configuredProviders,
  defaultModelId,
  onChooseModels,
  streamBuffer,
  streamStatus,
  autoFocusInput = false,
  onAutoFocusInput,
  onCompose,
  launch,
  injection,
  onConsumeInjection,
  onConsumeLaunch,
  onLaunchSettled,
  onAddChatToChat,
  isFavorite = false,
  onToggleFavorite,
  placement = 'canvas',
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
  /** A send asked for its own user turn to be placed at the top of the thread. */
  const anchorPromptRef = useRef(false);
  /** Scroll offset of the turn put at the top; any other offset means the user scrolled. */
  const pinnedPromptTopRef = useRef<number | null>(null);
  attachmentsRef.current = attachments;

  /** Agent, or Document Search. A saved chat with no mode is an Agent chat. */
  const chatMode = chatModeFrom(file.chatMode);
  const documentSources = documentSourcesFrom(file.documentSources);
  const chatModeRef = useRef(chatMode);
  chatModeRef.current = chatMode;
  const changeModeRef = useRef(onChangeChatMode);
  changeModeRef.current = onChangeChatMode;

  /** Shift+Tab switches the mode while the chat screen has focus (§3.4.1). */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.repeat) return;
      const root = screenRef.current;
      const target = event.target;
      if (!root || !(target instanceof Node) || !root.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      changeModeRef.current(file.id, nextChatMode(chatModeRef.current));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [file.id]);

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

  const activeModelId =
    file.selectedModel || defaultModelId || availableModels[0]?.id || '';
  const activeModel =
    availableModels.find((model) => model.id === activeModelId) ?? modelById(activeModelId);
  const activeModelLabel =
    activeModel?.name ?? legacyModelInfo(activeModelId)?.name ?? activeModelId;
  const messages = file.messages || [];
  const [showConversationCost, setShowConversationCost] = useState(readShowConversationCost);
  useEffect(() => subscribeShowConversationCost(setShowConversationCost), []);
  /** Document Search sources card. One choice for the app on this machine (§3.4.1). */
  const [showDocumentSources, setShowDocumentSources] = useState(readShowDocumentSources);
  useEffect(() => subscribeShowDocumentSources(setShowDocumentSources), []);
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
    !showLaunchBubble;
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
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-white/70 hover:text-zinc-800 cursor-pointer"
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
    anchorPromptRef.current = false;
    pinnedPromptTopRef.current = null;
  }, [file.id]);

  useLayoutEffect(() => {
    const current = launchRef.current;
    if (!current || current.chatId !== file.id) return;
    if (!consumeLaunchRef.current?.(file.id)) return;
    anchorPromptRef.current = true;
    followBottomRef.current = false;
    pinnedPromptTopRef.current = null;
    void Promise.resolve(
      sendRef.current(
        file.id,
        current.text,
        current.modelId,
        current.noteIds,
        undefined,
        current.attachments,
        undefined,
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

  /**
   * A mode change, or hiding or showing the sources card, adds or removes that
   * panel, which takes or returns thread space without moving the composer. A
   * reader who is following the bottom stays at the bottom through it (§3.4.1).
   */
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
  }, [file.id, isNewChat, shownMessages.length, isStreaming, streamBuffer, showPending, chatMode, showDocumentSources]);

  /**
   * A send puts its own user turn at the top of the thread. Runs after that
   * turn is on screen, so its height is final; the reply then grows below it
   * and follow-the-bottom stays off until the user scrolls (§3.3.2).
   */
  useLayoutEffect(() => {
    if (!anchorPromptRef.current) return;
    const scroller = threadRef.current;
    if (!scroller) return;
    const turns = scroller.querySelectorAll<HTMLElement>('[data-chat-user-turn]');
    const turn = turns[turns.length - 1];
    if (!turn) return;
    anchorPromptRef.current = false;
    followBottomRef.current = false;
    const top =
      turn.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scrollingProgrammatically.current = true;
    scroller.scrollTop = top;
    scrollingProgrammatically.current = false;
    pinnedPromptTopRef.current = scroller.scrollTop;
  }, [file.id, shownMessages.length, showPending, showLaunchBubble, isStreaming, streamBuffer]);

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
      composing
    ) {
      return;
    }

    const warning = missingKeyWarning(activeModelId);
    if (warning) {
      setKeyWarning(warning);
      return;
    }
    const sendingSources = effectiveDocumentSources(documentSources, internetSearchAvailable);
    if (chatMode === 'document-search') {
      if (!text) {
        setKeyWarning('Write what to search for.');
        return;
      }
      if (
        !sendingSources.internetArchive &&
        !sendingSources.scientificPapers &&
        !sendingSources.internetSearch
      ) {
        setKeyWarning('Choose a source for Document Search.');
        return;
      }
    }
    setKeyWarning(null);

    anchorPromptRef.current = true;
    followBottomRef.current = false;
    pinnedPromptTopRef.current = null;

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
          noteIds,
          attachments: sending,
          quotes: sendingQuotes,
          chatMode,
          documentSources: sendingSources,
        })
      )
        .then(() => {
          setInput('');
          setAttachments([]);
          setQuotes([]);
        })
        .catch((error: unknown) => {
          anchorPromptRef.current = false;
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
    if ((!trimmed && messageQuotes.length === 0) || isStreaming) return;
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

  const renderComposer = (popoverDirection: 'up' | 'down' = 'up') => {
    const canSend =
      (chatMode === 'document-search' ? input.trim().length > 0 : input.trim().length > 0 || attachments.length > 0 || quotes.length > 0) &&
      !isStreaming &&
      !composing;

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
        models={availableModels}
        activeModelId={activeModelId}
        activeModelLabel={activeModelLabel}
        defaultModelId={defaultModelId}
        onChangeModel={(modelId) => onChangeModel(file.id, modelId)}
        onChooseModels={onChooseModels}
        chatMode={chatMode}
        onChangeChatMode={(mode) => onChangeChatMode(file.id, mode)}
        documentSources={documentSources}
        onChangeDocumentSources={(sources) => onChangeDocumentSources(file.id, sources)}
        showDocumentSources={showDocumentSources}
        onToggleDocumentSources={() => writeShowDocumentSources(!showDocumentSources)}
        internetSearchAvailable={internetSearchAvailable}
        onOpenSearchSettings={onOpenSearchSettings}
        popoverDirection={popoverDirection}
        keyWarning={keyWarning}
      />
    );
  };

  return (
    <div
      ref={screenRef}
      tabIndex={-1}
      data-chat-drop
      className="relative flex h-full min-h-0 flex-col bg-transparent text-zinc-900 outline-none"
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
      {!isNewChat && onAddChatToChat && placement !== 'sidebar' ? (
        <div className="liquid-glass-chrome flex shrink-0 items-center justify-between gap-3 px-4 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5 text-sm text-zinc-700">
            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span className="truncate">{file.name.replace(/\.json$/i, '')}</span>
          </div>
          <CanvasHeaderActions
            favorite={
              onToggleFavorite
                ? { isFavorite, onToggle: onToggleFavorite, surface: 'glass' }
                : undefined
            }
            addToChat={{ onClick: onAddChatToChat }}
          />
        </div>
      ) : null}
      {isNewChat && placement === 'sidebar' ? (
        <div className="flex flex-1 flex-col px-3 pt-3">
          {renderComposer('down')}
        </div>
      ) : isNewChat ? (
        /* Centered New Chat Screen: Title + Vertically & Horizontally Centered User Input */
        <div className="flex flex-1 flex-col items-center justify-center px-6">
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
              const pinnedTop = pinnedPromptTopRef.current;
              if (pinnedTop != null) {
                if (Math.abs(scroller.scrollTop - pinnedTop) <= 2) return;
                pinnedPromptTopRef.current = null;
              }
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
                const isEditing = editingId === msg.id;
                const copyValue = clipboardText(msg.content, isUser ? shownQuotes(msg.quotes) : undefined);
                const canCopy = Boolean(copyValue) && !isEditing && (isUser || msg.role === 'assistant');
                const showPromptActions =
                  isUser &&
                  !isEditing &&
                  Boolean(copyValue) &&
                  !isStreaming;
                return (
                  <div
                    key={msg.id}
                    data-chat-user-turn={isUser ? 'true' : undefined}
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
                            className="liquid-glass-control rounded-2xl focus-within:border-indigo-400"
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
                              className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-white/70 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={!editDraft.trim() && !(msg.quotes && msg.quotes.length > 0)}
                              className={`${PRIMARY_BUTTON_CLASS} disabled:pointer-events-none`}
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
                        className={`select-text cursor-text space-y-2 rounded-3xl rounded-tr-md liquid-glass-control px-5 py-3 text-sm text-zinc-900 leading-relaxed ${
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
                                  className="inline-flex items-center gap-1 rounded-full border border-white/70 bg-white/80 px-2 py-0.5 font-mono text-[11px] text-indigo-700"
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
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-white/70 hover:text-zinc-800 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Retry"
                            aria-label="Retry prompt"
                            onClick={() => resubmitPrompt(msg, msg.content)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-white/70 hover:text-zinc-800 cursor-pointer"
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

                          {msg.documents && msg.documents.length > 0 && (
                            <DocumentResultsCard
                              documents={msg.documents}
                              files={files}
                              onDownloadDocument={onDownloadDocument}
                              onOpenDocument={onOpenDocument}
                              onCreateFolder={onCreateFolder}
                            />
                          )}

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
                                  className={`liquid-glass-control flex w-full max-w-sm cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/90 ${
                                    isOpen ? 'ring-2 ring-indigo-400' : ''
                                  }`}
                                >
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/70 bg-white/80">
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
                <div data-chat-user-turn="true" className="flex flex-col items-end">
                  <div
                    data-chat-text="true"
                    data-quote-source="You"
                    className={`select-text cursor-text space-y-2 rounded-3xl rounded-tr-md liquid-glass-control px-5 py-3 text-sm text-zinc-900 leading-relaxed ${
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

              {(isStreaming || showLaunchBubble) && (
                <div className="flex items-center gap-3 text-xs text-zinc-500 px-2 py-2">
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span className="chat-loading-dot h-1.5 w-1.5 rounded-full bg-zinc-500" />
                    <span
                      className="chat-loading-dot h-1.5 w-1.5 rounded-full bg-zinc-500"
                      style={{ animationDelay: '160ms' }}
                    />
                    <span
                      className="chat-loading-dot h-1.5 w-1.5 rounded-full bg-zinc-500"
                      style={{ animationDelay: '320ms' }}
                    />
                  </span>
                  <span>
                    {streamStatus || `Generating response (${activeModelLabel || 'model'})…`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Gemini-Style Rounded Pill Input Bar Footer */}
          <div className="shrink-0 px-5 pt-2 pb-4">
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

