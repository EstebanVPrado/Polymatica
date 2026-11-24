import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Sparkles,
  FileText,
  File,
  MessageSquare,
  ArrowLeftToLine,
  Check,
  Loader2,
  Plus,
  ChevronDown,
  ArrowUp,
  X,
} from 'lucide-react';
import {
  attachmentDetail,
  ChatAttachment,
  ChatMessage,
  ChatMode,
  CHAT_DROP_MIME,
  CHAT_DROP_TEXT_PREFIX,
  NoteBlock,
  OPENROUTER_MODELS,
  parseChatDropPayload,
  SourceChip,
  WorkspaceFile,
} from '../mockData';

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

function AttachmentGlyph({ attachment }: { attachment: ChatAttachment }) {
  if (attachment.previewUrl) {
    return (
      <img
        src={attachment.previewUrl}
        alt=""
        className="h-9 w-9 rounded-lg object-cover border border-zinc-200 shrink-0"
      />
    );
  }
  const Icon =
    attachment.kind === 'chat' ? MessageSquare : attachment.kind === 'note' ? FileText : File;
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-600 shrink-0">
      {attachment.icon ? (
        <span className="text-base leading-none">{attachment.icon}</span>
      ) : (
        <Icon className="w-4 h-4" />
      )}
    </span>
  );
}

function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: ChatAttachment;
  onRemove?: () => void;
}) {
  return (
    <div className="relative flex items-center gap-2 max-w-[220px] rounded-xl border border-zinc-200 bg-white px-1.5 py-1.5">
      <AttachmentGlyph attachment={attachment} />
      <span className="min-w-0 pr-0.5">
        <span className="block truncate text-xs font-medium text-zinc-800">{attachment.name}</span>
        <span className="block truncate text-[10px] text-zinc-400">{attachment.detail}</span>
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-zinc-700 text-white shadow-sm cursor-pointer"
          title="Remove"
          aria-label={`Remove ${attachment.name}`}
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
}

function AttachmentRow({
  attachments,
  onRemove,
}: {
  attachments: ChatAttachment[];
  onRemove?: (id: string) => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((attachment) => (
        <AttachmentChip
          key={attachment.id}
          attachment={attachment}
          onRemove={onRemove ? () => onRemove(attachment.id) : undefined}
        />
      ))}
    </div>
  );
}

interface AIChatScreenProps {
  file: WorkspaceFile;
  allNotes: WorkspaceFile[];
  activeNoteForInsert?: WorkspaceFile;
  onSendMessage: (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    urlSourceChips?: SourceChip[],
    attachments?: ChatAttachment[]
  ) => void;
  onChangeModel: (chatFileId: string, modelId: string) => void;
  onInsertBlocksIntoNote: (targetNoteId: string, blocks: NoteBlock[]) => void;
  onChangeChatMode: (chatFileId: string, mode: ChatMode) => void;
  onTogglePendingSource: (chatFileId: string, sourceId: string) => void;
  onApproveLiteratureSources: (chatFileId: string) => void;
  onToggleCreatedFile: (noteId: string) => void;
  openBesideNoteId?: string;
}

export const AIChatScreen: React.FC<AIChatScreenProps> = ({
  file,
  allNotes,
  activeNoteForInsert,
  onSendMessage,
  onChangeModel,
  onInsertBlocksIntoNote,
  onChangeChatMode,
  onTogglePendingSource,
  onApproveLiteratureSources,
  onToggleCreatedFile,
  openBesideNoteId,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [dropActive, setDropActive] = useState(false);
  const [selectedRefs, setSelectedRefs] = useState<string[]>([]);
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [insertedMsgIds, setInsertedMsgIds] = useState<Record<string, boolean>>({});
  const threadRef = useRef<HTMLDivElement>(null);
  const attachmentsRef = useRef<ChatAttachment[]>([]);
  const scrollAnchorRef = useRef<{ noteId: string; offset: number } | null>(null);
  const followBottomRef = useRef(true);
  const scrollingProgrammatically = useRef(false);
  attachmentsRef.current = attachments;

  useEffect(() => {
    setDropActive(false);
    setAttachments([]);
    return () => {
      for (const attachment of attachmentsRef.current) {
        if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
      }
    };
  }, [file.id]);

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

  const chatMode: ChatMode = file.chatMode || 'agent';
  const isLiterature = chatMode === 'literature';
  const literaturePhase = file.literature?.phase;
  const pendingSources = file.literature?.pendingSources ?? [];
  const isLiteratureSearching = literaturePhase === 'searching';

  const activeModelId = file.selectedModel || OPENROUTER_MODELS[0].id;
  const activeModel =
    OPENROUTER_MODELS.find((m) => m.id === activeModelId) || OPENROUTER_MODELS[0];
  const messages = file.messages || [];
  const isNewChat = messages.length === 0 && !isStreaming && !isLiteratureSearching;

  useLayoutEffect(() => {
    followBottomRef.current = true;
  }, [file.id]);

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
  }, [file.id, isNewChat, messages.length, isStreaming, isLiteratureSearching]);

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

  const handleSubmit = (e?: React.FormEvent, presetPrompt?: string) => {
    if (e) e.preventDefault();
    const text = (presetPrompt ?? input).trim();
    if ((!text && attachments.length === 0) || isStreaming || isLiteratureSearching) return;

    const noteIds = [...selectedRefs];
    for (const attachment of attachments) {
      if (attachment.kind === 'note' && attachment.fileId && !noteIds.includes(attachment.fileId)) {
        noteIds.push(attachment.fileId);
      }
    }
    const sending = attachments;
    setInput('');
    setAttachments([]);
    setIsStreaming(true);
    onSendMessage(file.id, text, activeModelId, noteIds, undefined, sending);

    const streamMs =
      isLiterature &&
      (noteIds.length > 0 || literaturePhase === 'awaiting_approval')
        ? 1400
        : 650;

    setTimeout(() => {
      setIsStreaming(false);
    }, streamMs);
  };

  const toggleNoteRef = (noteId: string) => {
    setSelectedRefs((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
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
    const popoverPositionClass =
      popoverDirection === 'down' ? 'top-11' : 'bottom-11';
    const canSend =
      (input.trim().length > 0 || attachments.length > 0) &&
      !isStreaming &&
      !isLiteratureSearching;

    return (
      <div className="w-full max-w-2xl mx-auto">
        {/* Attached @note Context Pills above the rounded bar */}
        {selectedRefs.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap mb-2 px-2">
            {selectedRefs.map((refId) => {
              const note = allNotes.find((n) => n.id === refId);
              if (!note) return null;
              return (
                <span
                  key={refId}
                  onClick={() => toggleNoteRef(refId)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 text-[11px] font-mono cursor-pointer hover:bg-zinc-200/70"
                  title="Click to remove attached note"
                >
                  {isLiterature ? '📎' : '@'}
                  {note.name.replace(/\.md$/, '')} ×
                </span>
              );
            })}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="relative rounded-2xl bg-zinc-100/95 border border-zinc-200/90 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.06)] focus-within:border-zinc-300 focus-within:bg-white focus-within:shadow-md transition-all overflow-visible"
        >
          {attachments.length > 0 && (
            <div className="px-3 pt-3">
              <AttachmentRow attachments={attachments} onRemove={removeAttachment} />
            </div>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isLiterature
                ? 'Ask a research question…'
                : 'How can I help you today?'
            }
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none px-4 pt-3.5 pb-2"
          />

          <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-0.5">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowRefPicker((v) => !v);
                  setShowModelDropdown(false);
                }}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900 transition cursor-pointer"
                title="Attach local .md files (+)"
              >
                <Plus className="w-4 h-4" />
              </button>

              {showRefPicker && (
                <div
                  className={`absolute ${popoverPositionClass} left-0 w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-2 z-30`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-2.5 py-1">
                    {isLiterature ? 'Attach local sources' : 'Attach Local .md Note'}
                  </div>
                  {allNotes.map((n) => {
                    const active = selectedRefs.includes(n.id);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => toggleNoteRef(n.id)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                      >
                        <span className="truncate">
                          {n.icon || '📄'} {n.name}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="inline-flex rounded-lg bg-zinc-200/75 p-0.5 border border-zinc-200/90 shrink-0"
              role="tablist"
              aria-label="Chat mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isLiterature}
                onClick={() => onChangeChatMode(file.id, 'agent')}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                  !isLiterature
                    ? 'bg-white text-zinc-900 shadow-2xs border border-zinc-200/80'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isLiterature}
                onClick={() => onChangeChatMode(file.id, 'literature')}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  isLiterature
                    ? 'bg-white text-teal-900 shadow-2xs border border-zinc-200/80'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Literature Review
              </button>
            </div>

            <div className="flex-1 min-w-2" />

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowModelDropdown((v) => !v);
                  setShowRefPicker(false);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-200/60 transition cursor-pointer"
                title="Select OpenRouter Model"
              >
                <span className="truncate max-w-[140px]">{activeModel.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              </button>

              {showModelDropdown && (
                <div
                  className={`absolute ${popoverPositionClass} right-0 w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`}
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    OpenRouter Models
                  </div>
                  {OPENROUTER_MODELS.map((m) => {
                    const isSelected = m.id === activeModelId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onChangeModel(file.id, m.id);
                          setShowModelDropdown(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs hover:bg-zinc-100 text-left cursor-pointer"
                      >
                        <div>
                          <div className="font-medium text-zinc-800">{m.name}</div>
                          <div className="text-[10px] text-zinc-400">
                            {m.provider} • {m.contextWindow} • {m.pricing}
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSend}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 cursor-pointer ${
                canSend
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  : 'bg-zinc-200/80 text-zinc-400 cursor-default'
              }`}
              title="Send"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    );
  };

  return (
    <div
      data-chat-drop
      className="relative flex h-full min-h-0 flex-col bg-white text-zinc-900"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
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
      {/* Subheader: Local .json path */}
      <div className="flex items-center px-5 py-2 border-b border-zinc-200/80 bg-zinc-50/70 text-xs">
        <span className="text-zinc-500 font-mono truncate" title={file.localPath}>
          {file.localPath}
        </span>
      </div>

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
            ref={threadRef}
            onScroll={(event) => {
              if (scrollingProgrammatically.current) return;
              const scroller = event.currentTarget;
              const distanceFromBottom =
                scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
              followBottomRef.current = distanceFromBottom < 80;
            }}
            className="min-h-0 flex-1 overflow-y-auto px-6 py-6"
            style={{ overflowAnchor: 'none' }}
          >
            <div className="max-w-2xl mx-auto space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const wasInserted = insertedMsgIds[msg.id];
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    {isUser ? (
                      /* Gemini-style soft rounded user bubble on the right */
                      <div className="max-w-[85%] space-y-2 rounded-3xl rounded-tr-md bg-zinc-100 px-5 py-3 text-sm text-zinc-900 leading-relaxed">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <AttachmentRow attachments={msg.attachments} />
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
                        {msg.content ? (
                          <div className="whitespace-pre-line">{msg.content}</div>
                        ) : null}
                      </div>
                    ) : (
                      /* Gemini-style open canvas response with sparkle avatar */
                      <div className="w-full flex items-start gap-3.5">
                        <div className="w-7 h-7 rounded-full bg-indigo-50 border border-indigo-200/80 flex items-center justify-center shrink-0 mt-0.5">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-3 text-sm text-zinc-800 leading-relaxed">
                          <div className="whitespace-pre-line">{msg.content}</div>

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
                                onClick={() => onApproveLiteratureSources(file.id)}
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

                          {/* Subtle telemetry line */}
                          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                            <span className="font-mono text-zinc-500">{msg.model}</span>
                            {msg.tokens && <span>• {msg.tokens} tok</span>}
                            {msg.cost && <span className="text-emerald-600">• {msg.cost}</span>}
                            <span>• {msg.timestamp}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {(isStreaming || isLiteratureSearching) && (
                <div className="flex items-center gap-3 text-xs text-indigo-700 px-2 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>
                    {isLiteratureSearching
                      ? 'Searching approved sources and drafting literature review…'
                      : `Generating response via OpenRouter (${activeModel.name})…`}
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
    </div>
  );
};
