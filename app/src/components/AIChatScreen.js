import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FileText, ArrowLeftToLine, Check, Loader2, Pencil, RefreshCw, Copy, } from 'lucide-react';
import { attachmentDetail, nextChatMode, CHAT_DROP_MIME, CHAT_DROP_TEXT_PREFIX, parseChatDropPayload, } from '@shared/types';
import { STATIC_MODELS } from '@shared/models';
import { conversationCostTotals, conversationHasBillingData, formatConversationCostLine, readShowConversationCost, writeShowConversationCost, } from '@shared/conversationCost';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AttachmentRow, ChatComposer, matchesComposerSource, QuoteList } from './ChatComposer';
import { modShortcut, rangeAnchor, SelectionToolbar } from './SelectionToolbar';
function AssistantMarkdown({ text, source }) {
    return (_jsx("div", { "data-chat-text": source ? 'true' : undefined, "data-quote-source": source, className: "max-w-full select-text cursor-text space-y-3 text-sm leading-relaxed text-zinc-800 [&_a]:text-indigo-700 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-600 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em] [&_h1]:text-lg [&_h1]:font-semibold [&_h1]:text-zinc-900 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-zinc-900 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-zinc-900 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-100 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_td]:border [&_td]:border-zinc-200 [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-zinc-200 [&_th]:bg-zinc-50 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_ul]:list-disc [&_ul]:pl-5", children: _jsx(ReactMarkdown, { remarkPlugins: [remarkGfm], components: {
                a: ({ href, children }) => (_jsx("a", { href: href, target: "_blank", rel: "noreferrer", children: children })),
                table: ({ children }) => (_jsx("div", { className: "overflow-x-auto", children: _jsx("table", { className: "w-full border-collapse text-xs", children: children }) })),
            }, children: text }) }));
}
function formatBytes(size) {
    if (!Number.isFinite(size) || size <= 0)
        return '';
    if (size < 1024)
        return `${size} B`;
    if (size < 1024 * 1024)
        return `${Math.round(size / 1024)} KB`;
    const mb = size / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}
function isAttachDrag(data) {
    if (!data)
        return false;
    const types = Array.from(data.types);
    return types.includes(CHAT_DROP_MIME) || types.includes('Files');
}
function attachmentsFromTransfer(data) {
    const custom = data.getData(CHAT_DROP_MIME);
    const plain = data.getData('text/plain');
    const payload = (custom ? parseChatDropPayload(custom) : null) ||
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
    const files = [];
    const items = Array.from(data.items ?? []);
    if (items.length > 0) {
        for (const item of items) {
            if (item.kind !== 'file')
                continue;
            const entry = item.webkitGetAsEntry?.();
            if (entry?.isDirectory)
                continue;
            const file = item.getAsFile();
            if (file)
                files.push(file);
        }
    }
    else {
        files.push(...Array.from(data.files));
    }
    return files.map((file) => {
        const base = attachmentDetail('file', file.name || 'File');
        const size = formatBytes(file.size);
        return {
            id: `os:${file.name}:${file.size}:${file.lastModified}`,
            kind: 'file',
            name: file.name || 'File',
            detail: size ? `${base} · ${size}` : base,
            previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        };
    });
}
function quoteFromInjection(injection) {
    const text = injection.text.trim();
    if (!text)
        return null;
    return {
        id: injection.fileContext ? injection.attachment.id : `quote-${injection.token}`,
        text,
        sourceName: injection.attachment.name,
        fileId: injection.attachment.fileId,
        fileContext: injection.fileContext || undefined,
    };
}
function shownQuotes(quotes) {
    return (quotes ?? []).filter((quote) => !quote.fileContext);
}
function cleanChatSelection(raw) {
    return raw
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
}
function chatTextSelection(root) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0)
        return null;
    const anchor = selection.anchorNode;
    const focus = selection.focusNode;
    if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus))
        return null;
    const anchorHost = anchor instanceof Element ? anchor : anchor.parentElement;
    const focusHost = focus instanceof Element ? focus : focus.parentElement;
    if (!anchorHost || !focusHost)
        return null;
    if (anchorHost.closest('input, textarea, button, [data-selection-toolbar]'))
        return null;
    if (focusHost.closest('input, textarea, button, [data-selection-toolbar]'))
        return null;
    const block = anchorHost.closest('[data-chat-text]');
    const focusBlock = focusHost.closest('[data-chat-text]');
    if (!block || !focusBlock)
        return null;
    const text = cleanChatSelection(selection.toString());
    if (!text)
        return null;
    const box = rangeAnchor(selection.getRangeAt(0));
    if (!box)
        return null;
    const bounds = root.getBoundingClientRect();
    const visible = box.bottom > bounds.top + 2 &&
        box.top < bounds.bottom - 2 &&
        box.left < bounds.right &&
        box.left > bounds.left - 8;
    if (!visible)
        return null;
    return {
        ...box,
        text,
        sourceName: block.getAttribute('data-quote-source') || 'Chat',
    };
}
function clipboardText(content, quotes) {
    const passage = (quotes ?? []).map((quote) => quote.text.trim()).filter(Boolean);
    const body = content.trim();
    return [...passage, body].filter(Boolean).join('\n\n');
}
export const AIChatScreen = ({ file, allNotes, pdfs, activeNoteForInsert, onSendMessage, onChangeModel, onChangeLiteratureScopes, onInsertBlocksIntoNote, onChangeChatMode, onTogglePendingSource, onApproveLiteratureSources, onToggleCreatedFile, openBesideNoteId, availableModels, configuredProviders, streamBuffer, autoFocusInput = false, onAutoFocusInput, onCompose, launch, injection, onConsumeInjection, onConsumeLaunch, onLaunchSettled, }) => {
    const [input, setInput] = useState('');
    const [keyWarning, setKeyWarning] = useState(null);
    const [attachments, setAttachments] = useState([]);
    const [quotes, setQuotes] = useState([]);
    const [flashAttachment, setFlashAttachment] = useState(null);
    const [dropActive, setDropActive] = useState(false);
    const [isStreaming, setIsStreaming] = useState(false);
    const [pendingUserText, setPendingUserText] = useState(null);
    const [pendingQuotes, setPendingQuotes] = useState([]);
    const [pendingAttachments, setPendingAttachments] = useState([]);
    const [pendingBaseline, setPendingBaseline] = useState(0);
    const [visibleCount, setVisibleCount] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [editDraft, setEditDraft] = useState('');
    const [copiedId, setCopiedId] = useState(null);
    const [selectionMenu, setSelectionMenu] = useState(null);
    const [insertedMsgIds, setInsertedMsgIds] = useState({});
    const [composing, setComposing] = useState(false);
    const threadRef = useRef(null);
    const [threadNode, setThreadNode] = useState(null);
    const setThreadRef = useCallback((node) => {
        threadRef.current = node;
        setThreadNode((current) => (current === node ? current : node));
    }, []);
    const selectingChatRef = useRef(false);
    const selectionMenuRef = useRef(null);
    selectionMenuRef.current = selectionMenu;
    const inputRef = useRef(null);
    const onAutoFocusInputRef = useRef(onAutoFocusInput);
    onAutoFocusInputRef.current = onAutoFocusInput;
    const pendingFocus = useRef(false);
    const loadedChatId = useRef(null);
    const appliedInjectionTokens = useRef(new Set());
    const screenRef = useRef(null);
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
    const attachmentsRef = useRef([]);
    const flashTimerRef = useRef(null);
    const keepPreviewUrls = useRef(new Set());
    const scrollAnchorRef = useRef(null);
    const followBottomRef = useRef(true);
    const scrollingProgrammatically = useRef(false);
    attachmentsRef.current = attachments;
    const flashAttachmentChip = (id) => {
        setFlashAttachment((current) => ({ id, nonce: (current?.nonce ?? 0) + 1 }));
        if (flashTimerRef.current != null)
            window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
            flashTimerRef.current = null;
            setFlashAttachment(null);
        }, 1200);
    };
    useEffect(() => {
        return () => {
            if (flashTimerRef.current != null)
                window.clearTimeout(flashTimerRef.current);
        };
    }, []);
    const replyToSelectionRef = useRef(() => { });
    replyToSelectionRef.current = (text, sourceName) => {
        const body = text.trim();
        if (!body)
            return;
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
        if (!root)
            return;
        const show = () => {
            const next = chatTextSelection(root);
            setSelectionMenu((current) => {
                if (!next && !current)
                    return current;
                if (next &&
                    current &&
                    next.left === current.left &&
                    next.top === current.top &&
                    next.bottom === current.bottom &&
                    next.text === current.text &&
                    next.sourceName === current.sourceName) {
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
            if (target instanceof Element && target.closest('[data-selection-toolbar]'))
                return;
            const host = target instanceof Element ? target : target.parentElement;
            if (host && root.contains(host) && host.closest('[data-chat-text]')) {
                selectingChatRef.current = true;
                setSelectionMenu((current) => (current ? null : current));
                return;
            }
            selectingChatRef.current = false;
            setSelectionMenu((current) => (current ? null : current));
        };
        const onPointerUp = (event) => {
            if (event.button !== 0 || !selectingChatRef.current)
                return;
            selectingChatRef.current = false;
            requestAnimationFrame(show);
        };
        const onSelectionChange = () => {
            if (selectingChatRef.current)
                return;
            show();
        };
        const onKey = (event) => {
            if (event.key === 'Escape' && selectionMenuRef.current) {
                if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
                    return;
                event.preventDefault();
                window.getSelection()?.removeAllRanges();
                setSelectionMenu(null);
                return;
            }
            if (event.repeat || event.shiftKey || event.altKey)
                return;
            if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l')
                return;
            const target = event.target;
            if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
                return;
            const hit = chatTextSelection(root);
            if (!hit)
                return;
            event.preventDefault();
            event.stopPropagation();
            replyToSelectionRef.current(hit.text, hit.sourceName);
        };
        const onScroll = () => {
            if (selectingChatRef.current)
                return;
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
                if (!attachment.previewUrl || keepPreviewUrls.current.has(attachment.previewUrl))
                    continue;
                URL.revokeObjectURL(attachment.previewUrl);
            }
        };
    }, [file.id]);
    useLayoutEffect(() => {
        const switched = loadedChatId.current !== file.id;
        if (switched)
            loadedChatId.current = file.id;
        const incoming = injection && injection.chatId === file.id ? injection : null;
        const quote = incoming ? quoteFromInjection(incoming) : null;
        const fileChip = incoming?.fileContext ? incoming.attachment : null;
        const fresh = Boolean(incoming && quote && !appliedInjectionTokens.current.has(incoming.token));
        if (fresh && incoming) {
            appliedInjectionTokens.current.add(incoming.token);
            consumeInjectionRef.current?.(incoming.token);
        }
        const attachFile = (chip, context) => {
            const already = attachmentsRef.current.some((item) => item.id === chip.id);
            if (already) {
                flashAttachmentChip(chip.id);
                return;
            }
            setAttachments((prev) => (prev.some((item) => item.id === chip.id) ? prev : [...prev, chip]));
            setQuotes((prev) => (prev.some((item) => item.id === context.id) ? prev : [...prev, context]));
        };
        if (switched) {
            setAttachments(fresh && fileChip ? [fileChip] : []);
            setQuotes(fresh && quote ? [quote] : []);
            if (fresh)
                setInput('');
        }
        else if (fresh && quote && fileChip) {
            attachFile(fileChip, quote);
        }
        else if (fresh && quote) {
            setQuotes((prev) => (prev.some((item) => item.id === quote.id) ? prev : [...prev, quote]));
        }
        if (fresh)
            pendingFocus.current = true;
    }, [injection, file.id]);
    useLayoutEffect(() => {
        if (!autoFocusInput)
            return;
        const el = inputRef.current;
        if (!el)
            return;
        el.focus({ preventScroll: true });
        const end = el.value.length;
        el.setSelectionRange(end, end);
        onAutoFocusInputRef.current?.();
    }, [autoFocusInput, file.id]);
    useLayoutEffect(() => {
        const el = inputRef.current;
        if (!el)
            return;
        el.style.height = 'auto';
        const next = Math.min(el.scrollHeight, 176);
        el.style.height = `${next}px`;
        el.style.overflowY = el.scrollHeight > 176 ? 'auto' : 'hidden';
        if (!pendingFocus.current)
            return;
        pendingFocus.current = false;
        el.focus({ preventScroll: true });
        const end = el.value.length;
        el.setSelectionRange(end, end);
    }, [input, quotes, attachments, flashAttachment]);
    useEffect(() => {
        const clearDrop = () => setDropActive(false);
        window.addEventListener('dragend', clearDrop);
        return () => window.removeEventListener('dragend', clearDrop);
    }, []);
    const chatModeRef = useRef('agent');
    const changeModeRef = useRef(onChangeChatMode);
    chatModeRef.current = file.chatMode || 'agent';
    changeModeRef.current = onChangeChatMode;
    useEffect(() => {
        const onKey = (event) => {
            if (event.key !== 'Tab' || !event.shiftKey || event.altKey || event.metaKey || event.ctrlKey)
                return;
            if (event.repeat)
                return;
            const root = screenRef.current;
            const target = event.target;
            if (!root || !(target instanceof Node) || !root.contains(target))
                return;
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
        if (!scroller || !anchor)
            return;
        const card = scroller.querySelector(`[data-note-card="${anchor.noteId}"]`);
        if (!card)
            return;
        const delta = card.getBoundingClientRect().top -
            scroller.getBoundingClientRect().top -
            anchor.offset;
        if (delta !== 0)
            scroller.scrollTop += delta;
        scrollAnchorRef.current = null;
    }, [openBesideNoteId]);
    const chatMode = file.chatMode || 'agent';
    const isLiterature = chatMode === 'literature';
    const literaturePhase = file.literature?.phase;
    const pendingSources = file.literature?.pendingSources ?? [];
    const isLiteratureSearching = literaturePhase === 'searching';
    const literatureScopes = file.literature?.scopes ?? [];
    const activeModelId = file.selectedModel || availableModels[0]?.id || STATIC_MODELS[0].id;
    const activeModel = STATIC_MODELS.find((model) => model.id === activeModelId) ||
        availableModels[0] ||
        STATIC_MODELS[0];
    const modelChoices = availableModels.length > 0 ? availableModels : STATIC_MODELS;
    const messages = file.messages || [];
    const [showConversationCost, setShowConversationCost] = useState(readShowConversationCost);
    const hasBillingData = conversationHasBillingData(messages);
    const conversationTotals = conversationCostTotals(messages);
    const toggleConversationCost = () => {
        setShowConversationCost((current) => {
            const next = !current;
            writeShowConversationCost(next);
            return next;
        });
    };
    const shownMessages = visibleCount == null ? messages : messages.slice(0, visibleCount);
    const branching = visibleCount != null;
    const showPending = pendingUserText != null && (branching || messages.length === pendingBaseline);
    const launchHere = launch?.chatId === file.id ? launch : null;
    const showLaunchBubble = Boolean(launchHere &&
        !shownMessages.some((message) => message.role === 'user' && message.content === launchHere.text));
    const showStream = Boolean(streamBuffer) && (branching || messages.length === pendingBaseline || showLaunchBubble);
    const isNewChat = shownMessages.length === 0 &&
        !isStreaming &&
        !showPending &&
        !showLaunchBubble &&
        !isLiteratureSearching;
    const lastUserMessageId = [...shownMessages].reverse().find((message) => message.role === 'user')?.id;
    const lastAssistantMessageId = [...shownMessages]
        .reverse()
        .find((message) => message.role === 'assistant')?.id;
    const copyMessage = (id, text) => {
        const value = text.trim();
        if (!value)
            return;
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
    const copyButton = (id, text) => {
        const copied = copiedId === id;
        return (_jsx("button", { type: "button", title: copied ? 'Copied' : 'Copy', "aria-label": copied ? 'Copied' : 'Copy message', onClick: () => copyMessage(id, text), className: "inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer", children: copied ? _jsx(Check, { className: "h-3.5 w-3.5 text-emerald-600" }) : _jsx(Copy, { className: "h-3.5 w-3.5" }) }));
    };
    const actionRowClass = (latest) => `mt-1 flex items-center gap-0.5 transition-opacity ${latest
        ? 'opacity-80 group-hover:opacity-100 group-focus-within:opacity-100'
        : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`;
    useLayoutEffect(() => {
        followBottomRef.current = true;
    }, [file.id]);
    useLayoutEffect(() => {
        const current = launchRef.current;
        if (!current || current.chatId !== file.id)
            return;
        if (!consumeLaunchRef.current?.(file.id))
            return;
        void Promise.resolve(sendRef.current(file.id, current.text, current.modelId, current.noteIds, undefined, current.attachments, undefined, current.scopes))
            .catch((error) => {
            setKeyWarning(error instanceof Error ? error.message : 'The model request failed.');
        })
            .finally(() => {
            launchSettledRef.current?.();
        });
    }, [file.id, launch?.chatId, launch?.text]);
    useLayoutEffect(() => {
        if (isNewChat || scrollAnchorRef.current || !followBottomRef.current)
            return;
        const scrollToBottom = () => {
            const scroller = threadRef.current;
            if (!scroller || scrollAnchorRef.current || !followBottomRef.current)
                return;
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
    const addAttachments = (incoming) => {
        if (incoming.length === 0)
            return;
        setAttachments((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const next = [...prev];
            for (const item of incoming) {
                if (item.fileId === file.id || seen.has(item.id)) {
                    if (item.previewUrl)
                        URL.revokeObjectURL(item.previewUrl);
                    continue;
                }
                seen.add(item.id);
                next.push(item);
            }
            return next;
        });
    };
    const removeAttachment = (attachmentId) => {
        setAttachments((prev) => {
            const target = prev.find((item) => item.id === attachmentId);
            if (target?.previewUrl)
                URL.revokeObjectURL(target.previewUrl);
            return prev.filter((item) => item.id !== attachmentId);
        });
        setQuotes((prev) => prev.filter((quote) => !(quote.fileContext && quote.id === attachmentId)));
    };
    const handleDragOver = (event) => {
        if (!isAttachDrag(event.dataTransfer))
            return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
        setDropActive(true);
    };
    const handleDragLeave = (event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next))
            return;
        setDropActive(false);
    };
    const handleDrop = (event) => {
        if (!isAttachDrag(event.dataTransfer))
            return;
        event.preventDefault();
        event.stopPropagation();
        setDropActive(false);
        addAttachments(attachmentsFromTransfer(event.dataTransfer));
    };
    const missingKeyWarning = (modelId) => {
        const model = STATIC_MODELS.find((entry) => entry.id === modelId);
        if (model && configuredProviders.includes(model.providerId))
            return null;
        const provider = model?.providerLabel ?? 'this provider';
        return `The API key for ${provider} is missing.`;
    };
    const handleSubmit = (e, presetPrompt) => {
        if (e)
            e.preventDefault();
        const text = (presetPrompt ?? input).trim();
        const sendingQuotes = quotes;
        if ((!text && attachments.length === 0 && sendingQuotes.length === 0) ||
            isStreaming ||
            composing ||
            isLiteratureSearching) {
            return;
        }
        const warning = missingKeyWarning(activeModelId);
        if (warning) {
            setKeyWarning(warning);
            return;
        }
        setKeyWarning(null);
        const noteIds = [];
        for (const attachment of attachments) {
            if (attachment.kind === 'note' && attachment.fileId && !noteIds.includes(attachment.fileId)) {
                noteIds.push(attachment.fileId);
            }
        }
        const sending = attachments;
        if (onCompose) {
            for (const attachment of sending) {
                if (attachment.previewUrl)
                    keepPreviewUrls.current.add(attachment.previewUrl);
            }
            setComposing(true);
            void Promise.resolve(onCompose({
                text,
                modelId: activeModelId,
                mode: chatMode,
                noteIds,
                attachments: sending,
                scopes: isLiterature ? literatureScopes : undefined,
            }))
                .then(() => {
                setInput('');
                setAttachments([]);
                setQuotes([]);
            })
                .catch((error) => {
                for (const attachment of sending) {
                    if (attachment.previewUrl)
                        keepPreviewUrls.current.delete(attachment.previewUrl);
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
        void Promise.resolve(onSendMessage(file.id, text, activeModelId, noteIds, undefined, sending, undefined, isLiterature ? literatureScopes : undefined, sendingQuotes))
            .catch((error) => {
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
    const resubmitPrompt = (message, text) => {
        const trimmed = text.trim();
        const messageQuotes = message.quotes ?? [];
        if ((!trimmed && messageQuotes.length === 0) || isStreaming || isLiteratureSearching)
            return;
        const warning = missingKeyWarning(activeModelId);
        if (warning) {
            setKeyWarning(warning);
            return;
        }
        const index = messages.findIndex((entry) => entry.id === message.id);
        if (index < 0)
            return;
        setKeyWarning(null);
        setEditingId(null);
        setEditDraft('');
        setVisibleCount(index);
        setPendingBaseline(index);
        setPendingUserText(trimmed);
        setPendingQuotes(messageQuotes);
        setPendingAttachments(message.attachments ?? []);
        setIsStreaming(true);
        void Promise.resolve(onSendMessage(file.id, trimmed, activeModelId, message.contextRefs ?? [], undefined, message.attachments ?? [], message.id, isLiterature ? literatureScopes : undefined, messageQuotes))
            .catch((error) => {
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
    const toggleVaultSource = (source, kind) => {
        const attached = attachmentsRef.current.filter((item) => matchesComposerSource(item, source.id, kind));
        if (attached.length > 0) {
            for (const item of attached)
                removeAttachment(item.id);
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
    const handleInsertClick = (msg) => {
        if (!activeNoteForInsert)
            return;
        const blocksToInsert = msg.suggestedBlocks && msg.suggestedBlocks.length > 0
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
    const renderComposer = (popoverDirection = 'up') => {
        const canSend = (input.trim().length > 0 || attachments.length > 0 || quotes.length > 0) &&
            !isStreaming &&
            !composing &&
            !isLiteratureSearching;
        return (_jsx(ChatComposer, { fileId: file.id, input: input, onInputChange: setInput, inputRef: inputRef, autoFocus: autoFocusInput, onSubmit: () => handleSubmit(), canSend: canSend, attachments: attachments, highlightedAttachmentId: flashAttachment?.id, highlightNonce: flashAttachment?.nonce, onRemoveAttachment: removeAttachment, quotes: shownQuotes(quotes), onRemoveQuote: (quoteId) => setQuotes((prev) => prev.filter((quote) => quote.id !== quoteId)), notes: allNotes, pdfs: pdfs, onToggleSource: toggleVaultSource, chatMode: chatMode, onChangeChatMode: (mode) => onChangeChatMode(file.id, mode), models: modelChoices, activeModel: activeModel, onChangeModel: (modelId) => onChangeModel(file.id, modelId), popoverDirection: popoverDirection, literatureScopes: literatureScopes, onChangeLiteratureScopes: (scopes) => onChangeLiteratureScopes(file.id, scopes), keyWarning: keyWarning }));
    };
    return (_jsxs("div", { ref: screenRef, tabIndex: -1, "data-chat-drop": true, className: "relative flex h-full min-h-0 flex-col bg-white text-zinc-900 outline-none", onDragOver: handleDragOver, onDragLeave: handleDragLeave, onDrop: handleDrop, onMouseDown: (event) => {
            const target = event.target;
            if (!(target instanceof Element))
                return;
            if (target.closest('input, textarea, button, a, select, [contenteditable="true"], [data-chat-text]')) {
                return;
            }
            screenRef.current?.focus({ preventScroll: true });
        }, children: [dropActive && (_jsx("div", { className: "pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-50/90", children: _jsxs("div", { className: "text-center px-6", children: [_jsx("div", { className: "text-sm font-medium text-indigo-950", children: "Add to chat" }), _jsx("div", { className: "mt-1 text-xs text-indigo-700", children: "Drop notes, chats, or files" })] }) })), isNewChat ? (
            /* Centered New Chat Screen: Title + Vertically & Horizontally Centered User Input */
            _jsx("div", { className: "flex-1 flex flex-col items-center justify-center px-6 bg-white", children: _jsxs("div", { className: "w-full max-w-xl flex flex-col items-center", children: [_jsx("h1", { className: "text-2xl sm:text-3xl font-normal tracking-tight text-zinc-800 text-center mb-7", children: "Where should we start?" }), renderComposer('down')] }) })) : (_jsxs(_Fragment, { children: [_jsx("div", { ref: setThreadRef, onScroll: (event) => {
                            if (scrollingProgrammatically.current)
                                return;
                            const scroller = event.currentTarget;
                            const distanceFromBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
                            followBottomRef.current = distanceFromBottom < 80;
                        }, className: "chat-thread min-h-0 flex-1 select-text overflow-y-auto px-6 py-6", style: { overflowAnchor: 'none' }, children: _jsxs("div", { className: "max-w-2xl mx-auto space-y-6", children: [hasBillingData && (_jsxs("div", { className: "flex flex-col items-end gap-1", children: [_jsx("button", { type: "button", onClick: toggleConversationCost, "aria-pressed": showConversationCost, className: "text-[11px] font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer", children: "Cost" }), showConversationCost && (_jsx("div", { className: "text-[11px] text-zinc-500 text-right", title: "Estimated from token counts and published list prices, not a provider invoice.", children: formatConversationCostLine(conversationTotals.totalTokens, conversationTotals.totalCostUsd) }))] })), shownMessages.map((msg) => {
                                    const isUser = msg.role === 'user';
                                    const wasInserted = insertedMsgIds[msg.id];
                                    const isEditing = editingId === msg.id;
                                    const copyValue = clipboardText(msg.content, isUser ? shownQuotes(msg.quotes) : undefined);
                                    const canCopy = Boolean(copyValue) && !isEditing && (isUser || msg.role === 'assistant');
                                    const showPromptActions = isUser &&
                                        !isEditing &&
                                        Boolean(copyValue) &&
                                        !isStreaming &&
                                        !isLiteratureSearching;
                                    return (_jsx("div", { className: `group flex flex-col ${isUser ? 'items-end' : 'items-start'}`, children: isUser ? (isEditing ? (_jsxs("form", { className: "w-full", onSubmit: (event) => {
                                                event.preventDefault();
                                                resubmitPrompt(msg, editDraft);
                                            }, children: [shownQuotes(msg.quotes).length > 0 && (_jsx("div", { className: "mb-2", children: _jsx(QuoteList, { quotes: shownQuotes(msg.quotes) }) })), _jsx("textarea", { autoFocus: true, value: editDraft, onChange: (event) => setEditDraft(event.target.value), onKeyDown: (event) => {
                                                        if (event.key === 'Escape') {
                                                            event.preventDefault();
                                                            setEditingId(null);
                                                            setEditDraft('');
                                                        }
                                                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                                                            event.preventDefault();
                                                            resubmitPrompt(msg, editDraft);
                                                        }
                                                    }, rows: Math.min(12, Math.max(3, editDraft.split('\n').length)), "aria-label": "Edit prompt", className: "w-full resize-y rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm leading-relaxed text-zinc-900 shadow-sm outline-none focus:border-indigo-400" }), _jsxs("div", { className: "mt-2 flex items-center justify-end gap-2", children: [_jsx("button", { type: "button", onClick: () => {
                                                                setEditingId(null);
                                                                setEditDraft('');
                                                            }, className: "rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer", children: "Cancel" }), _jsx("button", { type: "submit", disabled: !editDraft.trim() && !(msg.quotes && msg.quotes.length > 0), className: "rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none cursor-pointer", children: "Save" })] })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { "data-chat-text": "true", "data-quote-source": "You", className: `select-text cursor-text space-y-2 rounded-3xl rounded-tr-md bg-zinc-100 px-5 py-3 text-sm text-zinc-900 leading-relaxed ${shownQuotes(msg.quotes).length > 0 ? 'w-full max-w-[85%]' : 'max-w-[85%]'}`, children: [msg.attachments && msg.attachments.length > 0 && (_jsx(AttachmentRow, { attachments: msg.attachments })), shownQuotes(msg.quotes).length > 0 && (_jsx(QuoteList, { quotes: shownQuotes(msg.quotes) })), msg.contextRefs && msg.contextRefs.length > 0 && (_jsx("div", { className: "flex items-center gap-1.5 flex-wrap", children: msg.contextRefs.map((refId) => {
                                                                if (msg.attachments?.some((item) => item.fileId === refId)) {
                                                                    return null;
                                                                }
                                                                const refNote = allNotes.find((n) => n.id === refId);
                                                                if (!refNote)
                                                                    return null;
                                                                return (_jsxs("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-mono text-indigo-700", children: ["@", refNote.name] }, refId));
                                                            }) })), msg.content ? (_jsx("div", { className: "whitespace-pre-line", children: msg.content })) : null] }), (canCopy || showPromptActions) && (_jsxs("div", { className: actionRowClass(msg.id === lastUserMessageId), children: [canCopy ? copyButton(msg.id, copyValue) : null, showPromptActions && (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", title: "Edit", "aria-label": "Edit prompt", onClick: () => {
                                                                        setEditingId(msg.id);
                                                                        setEditDraft(msg.content);
                                                                    }, className: "inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer", children: _jsx(Pencil, { className: "h-3.5 w-3.5" }) }), _jsx("button", { type: "button", title: "Retry", "aria-label": "Retry prompt", onClick: () => resubmitPrompt(msg, msg.content), className: "inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer", children: _jsx(RefreshCw, { className: "h-3.5 w-3.5" }) })] }))] }))] }))) : (
                                        /* Gemini-style open canvas response */
                                        _jsxs("div", { className: "w-full space-y-3 text-sm text-zinc-800 leading-relaxed", children: [_jsx(AssistantMarkdown, { text: msg.content, source: msg.model || 'Assistant' }), msg.role === 'assistant' && canCopy && (_jsx("div", { className: actionRowClass(msg.id === lastAssistantMessageId), children: copyButton(msg.id, msg.content) })), msg.createdFileId &&
                                                    (() => {
                                                        const created = allNotes.find((n) => n.id === msg.createdFileId);
                                                        if (!created)
                                                            return null;
                                                        const title = created.name.replace(/\.md$/, '');
                                                        const isOpen = openBesideNoteId === created.id;
                                                        return (_jsxs("button", { type: "button", "data-note-card": created.id, onMouseDown: (event) => event.preventDefault(), onClick: (event) => {
                                                                const scroller = threadRef.current;
                                                                if (scroller) {
                                                                    scrollAnchorRef.current = {
                                                                        noteId: created.id,
                                                                        offset: event.currentTarget.getBoundingClientRect().top -
                                                                            scroller.getBoundingClientRect().top,
                                                                    };
                                                                }
                                                                onToggleCreatedFile(created.id);
                                                            }, title: "Open note in the workstation", "aria-pressed": isOpen, className: `flex items-center gap-3 w-full max-w-sm text-left rounded-xl border px-3 py-2.5 cursor-pointer transition ${isOpen
                                                                ? 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100/80'
                                                                : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100'}`, children: [_jsx("span", { className: "w-8 h-8 rounded-lg bg-white border border-zinc-200 flex items-center justify-center shrink-0", children: _jsx(FileText, { className: "w-4 h-4 text-indigo-600" }) }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block text-sm font-medium text-zinc-900 truncate", children: title }), _jsx("span", { className: "block text-[11px] text-zinc-500", children: "Document \u00B7 MD" })] })] }));
                                                    })(), msg.literatureKind === 'source_suggestions' && pendingSources.length > 0 && (_jsxs("div", { className: "rounded-2xl border border-teal-200/90 bg-teal-50/50 p-3.5 space-y-2", children: [_jsx("div", { className: "text-[11px] font-semibold text-teal-900 uppercase tracking-wide", children: "Suggested sources \u2014 select what to include" }), _jsx("ul", { className: "space-y-1.5", children: pendingSources.map((src) => (_jsx("li", { children: _jsxs("label", { className: "flex items-start gap-2 text-xs cursor-pointer", children: [_jsx("input", { type: "checkbox", checked: src.selected, onChange: () => onTogglePendingSource(file.id, src.id), className: "mt-0.5" }), _jsxs("span", { children: [_jsx("span", { className: "font-medium text-zinc-900", children: src.title }), src.authors && (_jsxs("span", { className: "text-zinc-500", children: [" \u2014 ", src.authors] })), src.year && (_jsxs("span", { className: "text-zinc-500", children: [" (", src.year, ")"] })), src.url && (_jsx("span", { className: "block font-mono text-[10px] text-zinc-400 truncate", children: src.url }))] })] }) }, src.id))) }), _jsxs("button", { type: "button", onClick: () => {
                                                                const warning = missingKeyWarning(activeModelId);
                                                                if (warning) {
                                                                    setKeyWarning(warning);
                                                                    return;
                                                                }
                                                                setKeyWarning(null);
                                                                onApproveLiteratureSources(file.id);
                                                            }, disabled: !pendingSources.some((s) => s.selected), className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-medium cursor-pointer", children: [_jsx(Check, { className: "w-3.5 h-3.5" }), "Approve & run search"] })] })), msg.suggestedBlocks && msg.suggestedBlocks.length > 0 && (_jsxs("div", { className: "mt-3 rounded-2xl bg-zinc-50 border border-zinc-200/90 p-3.5", children: [_jsxs("div", { className: "flex items-center justify-between mb-2.5 gap-2 flex-wrap", children: [_jsxs("span", { className: "text-[11px] font-semibold text-zinc-500", children: ["Ready-to-insert BlockNote Blocks (", msg.suggestedBlocks.length, ")"] }), activeNoteForInsert && (_jsx("button", { onClick: () => handleInsertClick(msg), className: `inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${wasInserted
                                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                        : 'bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs'}`, children: wasInserted ? (_jsxs(_Fragment, { children: [_jsx(Check, { className: "w-3.5 h-3.5" }), "Inserted into ", activeNoteForInsert.name, "!"] })) : (_jsxs(_Fragment, { children: [_jsx(ArrowLeftToLine, { className: "w-3.5 h-3.5" }), "Insert into ", activeNoteForInsert.name] })) }))] }), _jsx("div", { className: "space-y-1.5 text-xs", children: msg.suggestedBlocks.map((sb) => (_jsxs("div", { className: "flex items-start gap-2 text-zinc-700", children: [_jsx("span", { className: "text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-200/80 text-zinc-600 font-medium shrink-0", children: sb.type }), _jsx("span", { children: sb.content })] }, sb.id))) })] })), _jsxs("div", { className: "flex items-center gap-3 text-[11px] text-zinc-400", children: [showConversationCost && msg.model && (_jsx("span", { className: "font-mono text-zinc-500", children: msg.model })), showConversationCost && msg.tokens ? (_jsxs("span", { children: ["\u2022 ", msg.tokens, " tok"] })) : null, showConversationCost && msg.cost ? (_jsxs("span", { className: "text-emerald-600", children: ["\u2022 ", msg.cost] })) : null, msg.timestamp && (_jsxs("span", { children: [showConversationCost && (msg.model || msg.tokens || msg.cost)
                                                                    ? '• '
                                                                    : '', msg.timestamp] }))] })] })) }, msg.id));
                                }), showPending || showLaunchBubble ? (_jsx("div", { className: "flex flex-col items-end", children: _jsxs("div", { "data-chat-text": "true", "data-quote-source": "You", className: `select-text cursor-text space-y-2 rounded-3xl rounded-tr-md bg-zinc-100 px-5 py-3 text-sm text-zinc-900 leading-relaxed ${showPending && shownQuotes(pendingQuotes).length > 0
                                            ? 'w-full max-w-[85%]'
                                            : 'max-w-[85%]'}`, children: [showPending && pendingAttachments.length > 0 && (_jsx(AttachmentRow, { attachments: pendingAttachments })), showPending && shownQuotes(pendingQuotes).length > 0 && (_jsx(QuoteList, { quotes: shownQuotes(pendingQuotes) })), !showPending && launchHere?.attachments && launchHere.attachments.length > 0 && (_jsx(AttachmentRow, { attachments: launchHere.attachments })), (showPending ? pendingUserText : launchHere?.text) ? (_jsx("div", { className: "whitespace-pre-line", children: showPending ? pendingUserText : launchHere?.text })) : null] }) })) : null, showStream ? (_jsx(AssistantMarkdown, { text: streamBuffer ?? '', source: activeModel?.name ?? 'Assistant' })) : null, (isStreaming || showLaunchBubble || isLiteratureSearching) && (_jsxs("div", { className: "flex items-center gap-3 text-xs text-indigo-700 px-2 py-2", children: [_jsx(Loader2, { className: "w-4 h-4 animate-spin text-indigo-600" }), _jsx("span", { children: isLiteratureSearching
                                                ? 'Searching approved sources and drafting literature review…'
                                                : `Generating response (${activeModel?.name ?? 'model'})…` })] }))] }) }), _jsx("div", { className: "shrink-0 bg-white px-5 pt-2 pb-4", children: renderComposer('up') })] })), selectionMenu && (_jsx(SelectionToolbar, { anchor: { left: selectionMenu.left, top: selectionMenu.top, bottom: selectionMenu.bottom }, actions: [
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
                ] }))] }));
};
