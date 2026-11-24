import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  File,
  FileText,
  MessageSquare,
  Orbit,
  Plus,
  ArrowUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ChatAttachment, ChatMode, ChatQuote, LiteratureScope, WorkspaceFile } from '@shared/types';
import type { ModelOption } from '@shared/models';
import { LiteratureFieldPicker } from './LiteratureFieldPicker';

const CHAT_MODE_OPTIONS: {
  id: ChatMode;
  label: string;
  detail: string;
  icon: LucideIcon;
  textClass: string;
  chipClass: string;
}[] = [
  {
    id: 'agent',
    label: 'Chat',
    detail: 'A normal conversation',
    icon: MessageSquare,
    textClass: 'text-emerald-900',
    chipClass: 'bg-emerald-200 text-emerald-900 hover:bg-emerald-300',
  },
  {
    id: 'literature',
    label: 'Literature Review',
    detail: 'Search papers and draft a review',
    icon: BookOpen,
    textClass: 'text-orange-900',
    chipClass: 'bg-orange-200 text-orange-900 hover:bg-orange-300',
  },
  {
    id: 'polymath',
    label: 'Polymath',
    detail: 'Compare claims across fields',
    icon: Orbit,
    textClass: 'text-violet-900',
    chipClass: 'bg-violet-200 text-violet-900 hover:bg-violet-300',
  },
];

function modeOption(mode: ChatMode) {
  return CHAT_MODE_OPTIONS.find((option) => option.id === mode) ?? CHAT_MODE_OPTIONS[0];
}

function composerPlaceholder(mode: ChatMode): string {
  if (mode === 'literature') return 'Ask a research question…';
  if (mode === 'polymath') return 'Compare claims across fields…';
  return 'How can I help you today?';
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

function QuoteCard({
  quote,
  onRemove,
}: {
  quote: ChatQuote;
  onRemove?: () => void;
}) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const interactive = overflows || expanded;

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || expanded) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [quote.text, expanded]);

  return (
    <div className="flex w-full min-w-0 max-w-full items-stretch gap-2.5 rounded-xl border border-zinc-200 bg-white py-2 pl-2.5 pr-1.5">
      <span aria-hidden className="w-0.5 shrink-0 rounded-full bg-zinc-300" />
      <div
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-expanded={interactive ? expanded : undefined}
        onClick={() => {
          if (interactive) setExpanded((open) => !open);
        }}
        onKeyDown={(event) => {
          if (!interactive) return;
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          setExpanded((open) => !open);
        }}
        className={`min-w-0 flex-1 text-left ${interactive ? 'cursor-pointer' : ''}`}
        title={interactive ? (expanded ? 'Show less' : 'Show full quote') : undefined}
      >
        <span className="block truncate text-[10px] font-medium text-zinc-400">{quote.sourceName}</span>
        <p
          ref={textRef}
          className={`mt-0.5 break-words text-[13px] leading-5 text-zinc-800 ${
            expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'
          }`}
        >
          {quote.text}
        </p>
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-white shadow-sm cursor-pointer"
          title="Remove quote"
          aria-label={`Remove quote from ${quote.sourceName}`}
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
}

export function QuoteList({
  quotes,
  onRemove,
}: {
  quotes: ChatQuote[];
  onRemove?: (id: string) => void;
}) {
  if (quotes.length === 0) return null;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {quotes.map((quote) => (
        <QuoteCard
          key={quote.id}
          quote={quote}
          onRemove={onRemove ? () => onRemove(quote.id) : undefined}
        />
      ))}
    </div>
  );
}

export function AttachmentRow({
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

export interface ChatComposerProps {
  fileId: string;
  input: string;
  onInputChange: (value: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  autoFocus?: boolean;
  onSubmit: () => void;
  canSend: boolean;
  attachments: ChatAttachment[];
  onRemoveAttachment: (id: string) => void;
  quotes: ChatQuote[];
  onRemoveQuote: (id: string) => void;
  notes: WorkspaceFile[];
  selectedNoteIds: string[];
  onToggleNote: (noteId: string) => void;
  chatMode: ChatMode;
  onChangeChatMode: (mode: ChatMode) => void;
  models: ModelOption[];
  activeModel: ModelOption;
  onChangeModel: (modelId: string) => void;
  popoverDirection?: 'up' | 'down';
  literatureScopes: LiteratureScope[];
  onChangeLiteratureScopes: (scopes: LiteratureScope[]) => void;
  keyWarning: string | null;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  fileId,
  input,
  onInputChange,
  inputRef,
  autoFocus = false,
  onSubmit,
  canSend,
  attachments,
  onRemoveAttachment,
  quotes,
  onRemoveQuote,
  notes,
  selectedNoteIds,
  onToggleNote,
  chatMode,
  onChangeChatMode,
  models,
  activeModel,
  onChangeModel,
  popoverDirection = 'up',
  literatureScopes,
  onChangeLiteratureScopes,
  keyWarning,
}) => {
  const [showRefPicker, setShowRefPicker] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [showFieldPicker, setShowFieldPicker] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement>(null);

  const popoverPositionClass = popoverDirection === 'down' ? 'top-11' : 'bottom-11';
  const mode = modeOption(chatMode);
  const ModeIcon = mode.icon;
  const isLiterature = chatMode === 'literature';

  useEffect(() => {
    setShowRefPicker(false);
    setShowModelDropdown(false);
    setShowModeDropdown(false);
    setShowFieldPicker(false);
  }, [fileId]);

  useEffect(() => {
    setShowModeDropdown(false);
    setShowModelDropdown(false);
    setShowRefPicker(false);
    if (chatMode !== 'literature') setShowFieldPicker(false);
  }, [chatMode]);

  useEffect(() => {
    if (!showModeDropdown) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && modeMenuRef.current?.contains(target)) return;
      setShowModeDropdown(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowModeDropdown(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [showModeDropdown]);

  const closeMenus = () => {
    setShowRefPicker(false);
    setShowModelDropdown(false);
    setShowModeDropdown(false);
    setShowFieldPicker(false);
  };

  const submit = () => {
    if (!canSend) return;
    closeMenus();
    onSubmit();
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      {keyWarning && (
        <div
          role="alert"
          className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
        >
          {keyWarning}
        </div>
      )}
      {selectedNoteIds.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap mb-2 px-2">
          {selectedNoteIds.map((refId) => {
            const note = notes.find((n) => n.id === refId);
            if (!note) return null;
            return (
              <span
                key={refId}
                onClick={() => onToggleNote(refId)}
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
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="relative rounded-2xl border border-zinc-300 bg-white shadow-md overflow-visible"
      >
        {(attachments.length > 0 || quotes.length > 0) && (
          <div className="space-y-2 px-3 pt-3">
            {attachments.length > 0 && (
              <AttachmentRow attachments={attachments} onRemove={onRemoveAttachment} />
            )}
            <QuoteList quotes={quotes} onRemove={onRemoveQuote} />
          </div>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          autoFocus={autoFocus}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
          placeholder={composerPlaceholder(chatMode)}
          className="w-full resize-none bg-transparent text-sm leading-5 text-zinc-900 placeholder:text-zinc-500 focus:outline-none px-4 pt-3.5 pb-2"
        />

        <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-0.5">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowRefPicker((open) => !open);
                setShowModelDropdown(false);
                setShowModeDropdown(false);
                setShowFieldPicker(false);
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
                {notes.map((note) => {
                  const active = selectedNoteIds.includes(note.id);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onToggleNote(note.id)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
                    >
                      <span className="truncate">
                        {note.icon || '📄'} {note.name}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="relative shrink-0" ref={modeMenuRef}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={showModeDropdown}
              aria-label="Chat mode"
              title="Chat mode (Shift+Tab)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setShowModeDropdown((open) => !open);
                setShowModelDropdown(false);
                setShowRefPicker(false);
                setShowFieldPicker(false);
              }}
              className={`inline-flex h-7 items-center gap-1.5 rounded-full pl-2.5 pr-2 text-[13px] font-medium leading-none transition cursor-pointer ${mode.chipClass}`}
            >
              <ModeIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="whitespace-nowrap">{mode.label}</span>
              <ChevronDown className="h-3 w-3 shrink-0 opacity-80" strokeWidth={2.25} />
            </button>

            {showModeDropdown && (
              <div
                role="listbox"
                aria-label="Chat mode"
                className={`absolute ${popoverPositionClass} left-0 w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Chat mode
                </div>
                {CHAT_MODE_OPTIONS.map((option) => {
                  const selected = option.id === chatMode;
                  const OptionIcon = option.icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (option.id !== 'literature') setShowFieldPicker(false);
                        onChangeChatMode(option.id);
                        setShowModeDropdown(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left hover:bg-zinc-100 cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <OptionIcon className={`h-3.5 w-3.5 shrink-0 ${option.textClass}`} strokeWidth={2} />
                        <span className="min-w-0">
                          <span className={`block text-xs font-medium ${option.textClass}`}>
                            {option.label}
                          </span>
                          <span className="block text-[10px] text-zinc-400">{option.detail}</span>
                        </span>
                      </span>
                      {selected && <Check className={`w-3.5 h-3.5 shrink-0 ${option.textClass}`} />}
                    </button>
                  );
                })}
                <div className="px-2.5 pt-1 pb-0.5 text-[10px] text-zinc-400">Shift+Tab to switch</div>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-2" />

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowModelDropdown((open) => !open);
                setShowRefPicker(false);
                setShowModeDropdown(false);
                setShowFieldPicker(false);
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
                {models.map((model) => {
                  const isSelected = model.id === activeModel.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => {
                        onChangeModel(model.id);
                        setShowModelDropdown(false);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs hover:bg-zinc-100 text-left cursor-pointer"
                    >
                      <div>
                        <div className="font-medium text-zinc-800">{model.name}</div>
                        <div className="text-[10px] text-zinc-400">
                          {model.providerLabel} • {model.contextWindow}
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
            className={`w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 ${
              canSend
                ? 'bg-zinc-200/80 text-zinc-500 hover:bg-zinc-300 hover:text-zinc-800 cursor-pointer'
                : 'bg-zinc-200/80 text-zinc-400 cursor-default'
            }`}
            title="Send"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </form>
      <div className="mt-1.5 flex h-8 items-center px-1">
        {isLiterature && (
          <LiteratureFieldPicker
            open={showFieldPicker}
            onOpenChange={(next) => {
              setShowFieldPicker(next);
              if (next) {
                setShowRefPicker(false);
                setShowModelDropdown(false);
                setShowModeDropdown(false);
              }
            }}
            scopes={literatureScopes}
            onChange={onChangeLiteratureScopes}
            popoverClassName="bottom-11"
          />
        )}
      </div>
    </div>
  );
};
