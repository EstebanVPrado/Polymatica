import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, ChevronRight, FileText, ListChecks, Plus } from 'lucide-react';
import type {
  ChatAttachment,
  ChatMode,
  ChatQuote,
  DocumentSources,
  WorkspaceFile,
} from '@shared/types';
import { groupModelsByProvider, type ModelOption } from '@shared/models';
import { PdfPageIcon } from './PdfPageIcon';
import { MENU_ITEM_CLASS, MENU_PANEL_CLASS } from './solidChrome';
import { CHAT_MODE_OPTIONS, composerPlaceholder, modeOption } from './chat/chatModes';
import { AttachmentRow, QuoteList } from './chat/composerQuotes';
import { ComposerInput } from './chat/composerInput';
import { DocumentSourcesPanel, SourceMenu } from './chat/documentSources';

export {
  AttachmentRow,
  InlineQuoteText,
  matchesComposerSource,
  QuoteList,
} from './chat/composerQuotes';
export {
  ComposerInput,
  composerCaretOffset,
  placeComposerCaret,
  serializeComposer,
} from './chat/composerInput';
export { DocumentSourcesPanel } from './chat/documentSources';

export interface ChatComposerProps {
  fileId: string;
  input: string;
  onInputChange: (value: string) => void;
  inputRef: React.MutableRefObject<HTMLDivElement | null>;
  onCaret?: (offset: number) => void;
  cursor?: { nonce: number; offset: number } | null;
  autoFocus?: boolean;
  onSubmit: () => void;
  canSend: boolean;
  attachments: ChatAttachment[];
  highlightedAttachmentId?: string | null;
  highlightNonce?: number;
  onRemoveAttachment: (id: string) => void;
  quotes: ChatQuote[];
  onRemoveQuote: (id: string) => void;
  notes: WorkspaceFile[];
  pdfs: WorkspaceFile[];
  onToggleSource: (source: WorkspaceFile, kind: 'note' | 'file') => void;
  models: ModelOption[];
  /** Menu id saved on the chat. May be a legacy id outside `models`. */
  activeModelId: string;
  /** Display label for the saved id, including legacy ids. */
  activeModelLabel: string;
  /** Effective workspace default, or null when no models are active. */
  defaultModelId: string | null;
  onChangeModel: (modelId: string) => void;
  onChooseModels: () => void;
  /** Agent, or Document Search. Shown on the chip in the bottom row. */
  chatMode: ChatMode;
  onChangeChatMode: (mode: ChatMode) => void;
  /** Sources saved on this chat. The panel under the bar checks them. */
  documentSources: DocumentSources;
  onChangeDocumentSources: (sources: DocumentSources) => void;
  /** False once the reader hides the Sources card. Lost height goes to the thread. */
  showDocumentSources: boolean;
  onToggleDocumentSources: () => void;
  /** False with no Brave or Tavily key: Internet Search cannot be checked. */
  internetSearchAvailable: boolean;
  onOpenSearchSettings: () => void;
  popoverDirection?: 'up' | 'down';
  keyWarning: string | null;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  fileId,
  input,
  onInputChange,
  inputRef,
  onCaret,
  cursor,
  autoFocus = false,
  onSubmit,
  canSend,
  attachments,
  highlightedAttachmentId,
  highlightNonce,
  onRemoveAttachment,
  quotes,
  onRemoveQuote,
  notes,
  pdfs,
  onToggleSource,
  models,
  activeModelId,
  activeModelLabel,
  defaultModelId,
  onChangeModel,
  onChooseModels,
  chatMode,
  onChangeChatMode,
  documentSources,
  onChangeDocumentSources,
  showDocumentSources,
  onToggleDocumentSources,
  internetSearchAvailable,
  onOpenSearchSettings,
  popoverDirection = 'up',
  keyWarning,
}) => {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [addPanel, setAddPanel] = useState<'note' | 'pdf' | null>(null);
  const [sourceQuery, setSourceQuery] = useState('');
  const [submenuSide, setSubmenuSide] = useState<'left' | 'right'>('right');
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const addPanelRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const sourceFilterRef = useRef<HTMLInputElement>(null);
  /** Ties the Sources toggle to the card it opens, so a screen reader reads both. */
  const sourcesPanelId = useId();

  const popoverPositionClass = popoverDirection === 'down' ? 'top-11' : 'bottom-11';
  const modelGroups = groupModelsByProvider(models);
  const mode = modeOption(chatMode);
  const ModeIcon = mode.icon;

  const closeAddMenu = () => {
    setAddMenuOpen(false);
    setAddPanel(null);
    setSourceQuery('');
  };

  useEffect(() => {
    closeAddMenu();
    setShowModelDropdown(false);
    setShowModeDropdown(false);
  }, [fileId]);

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

  useEffect(() => {
    if (!addMenuOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && addMenuRef.current?.contains(target)) return;
      closeAddMenu();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAddMenu();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [addMenuOpen]);

  useLayoutEffect(() => {
    if (!addMenuOpen || !addPanel) return;
    const panel = addPanelRef.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const submenuWidth = 264;
    const overflowRight = rect.right + submenuWidth > window.innerWidth - 8;
    setSubmenuSide(overflowRight && rect.left - submenuWidth > 8 ? 'left' : 'right');
    sourceFilterRef.current?.focus();
  }, [addMenuOpen, addPanel, popoverDirection]);

  const closeMenus = () => {
    closeAddMenu();
    setShowModelDropdown(false);
    setShowModeDropdown(false);
  };

  const openAddPanel = (panel: 'note' | 'pdf') => {
    setAddPanel((current) => (current === panel ? null : panel));
    setSourceQuery('');
  };

  const submit = () => {
    if (!canSend) return;
    closeMenus();
    onSubmit();
  };

  /**
   * The sources panel never reflows the composer, so switching modes cannot move
   * the prompt field (§3.4.1). A thread's composer is pinned to the bottom of the
   * window, so the panel goes above the bar there and takes the thread's space. A
   * new chat's composer floats in the middle of the canvas, so the panel hangs
   * below the bar as an overlay and the bar keeps its exact place. The reader can
   * hide the panel beside the mode chip; the checks stay as they are (§3.4.1).
   */
  const sourcesPanel =
    chatMode === 'document-search' && showDocumentSources ? (
      <DocumentSourcesPanel
        sources={documentSources}
        internetSearchAvailable={internetSearchAvailable}
        onChange={onChangeDocumentSources}
        onOpenSearchSettings={onOpenSearchSettings}
      />
    ) : null;

  return (
    <div className="relative w-full max-w-2xl mx-auto">
      {popoverDirection === 'up' && sourcesPanel && (
        <div id={sourcesPanelId} className="mb-1.5">
          {sourcesPanel}
        </div>
      )}
      {keyWarning && (
        <div
          role="alert"
          className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
        >
          {keyWarning}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="liquid-glass-control relative @container overflow-visible rounded-2xl"
      >
        {(attachments.length > 0 || quotes.some((quote) => !quote.mention)) && (
          <div className="space-y-2 px-3 pt-3">
            {attachments.length > 0 && (
              <AttachmentRow
                attachments={attachments}
                onRemove={onRemoveAttachment}
                highlightedId={highlightedAttachmentId}
                highlightNonce={highlightNonce}
              />
            )}
            <QuoteList quotes={quotes} onRemove={onRemoveQuote} />
          </div>
        )}
        <ComposerInput
          value={input}
          quotes={quotes}
          onChange={onInputChange}
          onRemoveQuote={onRemoveQuote}
          onCaret={onCaret}
          onSubmit={submit}
          placeholder={composerPlaceholder(chatMode)}
          inputRef={inputRef}
          cursor={cursor}
          autoFocus={autoFocus}
        />

        <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-0.5">
          <div className="relative shrink-0" ref={addMenuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={addMenuOpen}
              aria-label="Add"
              title="Add"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (addMenuOpen) closeAddMenu();
                else setAddMenuOpen(true);
                setShowModelDropdown(false);
                setShowModeDropdown(false);
              }}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                addMenuOpen
                  ? 'bg-white/80 text-zinc-900'
                  : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-900'
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>

            {addMenuOpen && (
              <div
                ref={addPanelRef}
                role="menu"
                aria-label="Add"
                className={`absolute ${popoverPositionClass} left-0 z-30 w-52 ${MENU_PANEL_CLASS}`}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Add
                </div>
                {(
                  [
                    { id: 'note' as const, label: 'Note', Icon: FileText },
                    { id: 'pdf' as const, label: 'PDF', Icon: null },
                  ]
                ).map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    role="menuitem"
                    aria-expanded={addPanel === row.id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => openAddPanel(row.id)}
                    className={`${MENU_ITEM_CLASS} justify-between ${
                      addPanel === row.id ? 'bg-zinc-100' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {row.Icon ? (
                        <row.Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      ) : (
                        <PdfPageIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                      )}
                      <span>{row.label}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  </button>
                ))}
                {addPanel && (
                  <div
                    role="menu"
                    aria-label={addPanel === 'note' ? 'Notes' : 'PDFs'}
                    className={`absolute ${
                      submenuSide === 'left' ? 'right-full mr-1' : 'left-full ml-1'
                    } ${popoverDirection === 'down' ? 'top-0' : 'bottom-0'} z-30 w-64 ${MENU_PANEL_CLASS}`}
                  >
                    <SourceMenu
                      kind={addPanel === 'note' ? 'note' : 'file'}
                      files={addPanel === 'note' ? notes : pdfs}
                      attachments={attachments}
                      query={sourceQuery}
                      onQueryChange={setSourceQuery}
                      onToggle={(file) =>
                        onToggleSource(file, addPanel === 'note' ? 'note' : 'file')
                      }
                      filterRef={sourceFilterRef}
                    />
                  </div>
                )}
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
                closeAddMenu();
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
                className={`absolute ${popoverPositionClass} left-0 z-30 w-64 ${MENU_PANEL_CLASS}`}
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
                        onChangeChatMode(option.id);
                        setShowModeDropdown(false);
                      }}
                      className={`${MENU_ITEM_CLASS} justify-between`}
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

          {chatMode === 'document-search' && (
            <button
              type="button"
              aria-expanded={showDocumentSources}
              aria-controls={sourcesPanelId}
              aria-label={showDocumentSources ? 'Hide sources' : 'Show sources'}
              title={showDocumentSources ? 'Hide sources' : 'Show sources'}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onToggleDocumentSources}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/70 px-2 text-[13px] font-medium leading-none transition ${
                showDocumentSources
                  ? 'bg-white/80 text-zinc-900 hover:bg-white'
                  : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-900'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="hidden whitespace-nowrap @min-[34rem]:inline">Sources</span>
              {showDocumentSources ? (
                <ChevronDown className="h-3 w-3 shrink-0 opacity-80" strokeWidth={2.25} />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 opacity-80" strokeWidth={2.25} />
              )}
            </button>
          )}

          <div className="flex-1 min-w-2" />

          <div className="relative min-w-0">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={showModelDropdown}
              onClick={() => {
                setShowModelDropdown((open) => !open);
                closeAddMenu();
                setShowModeDropdown(false);
              }}
              className="inline-flex w-full min-w-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 transition hover:bg-white/70"
              title="Models"
            >
              <span className="truncate max-w-[140px]">{activeModelLabel || 'No models'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </button>

            {showModelDropdown && (
              <div
                role="listbox"
                aria-label="Models"
                className={`absolute ${popoverPositionClass} right-0 z-30 w-72 ${MENU_PANEL_CLASS}`}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Models
                </div>
                {modelGroups.length === 0 ? (
                  <div className="px-2.5 py-2 text-xs text-zinc-400">No models active.</div>
                ) : (
                  <>
                    {activeModelId &&
                      activeModelLabel &&
                      !models.some((model) => model.id === activeModelId) && (
                        <div>
                          <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            In this chat
                          </div>
                          <button
                            type="button"
                            role="option"
                            aria-selected
                            onClick={() => setShowModelDropdown(false)}
                            className={`${MENU_ITEM_CLASS} justify-between bg-indigo-50/70`}
                          >
                            <span className="min-w-0 truncate font-medium text-zinc-800">
                              {activeModelLabel}
                            </span>
                            <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-medium text-indigo-700">
                              In this chat
                            </span>
                          </button>
                        </div>
                      )}
                    {modelGroups.map((group) => (
                      <div key={group.providerId}>
                        <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          {group.providerLabel}
                        </div>
                        {group.models.map((model) => {
                          const isSelected = model.id === activeModelId;
                          const isDefault = model.id === defaultModelId;
                          return (
                            <button
                              key={model.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                onChangeModel(model.id);
                                setShowModelDropdown(false);
                              }}
                              className={`${MENU_ITEM_CLASS} justify-between`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-zinc-800">{model.name}</span>
                                  {model.badge && (
                                    <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
                                      {model.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-zinc-400">
                                  {model.contextWindow}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {isDefault && (
                                  <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-600">
                                    Default
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-medium text-indigo-700">
                                    In this chat
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </>
                )}
                <div className="mt-1 border-t border-zinc-200 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModelDropdown(false);
                      onChooseModels();
                    }}
                    className={MENU_ITEM_CLASS}
                  >
                    Choose models…
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSend}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              canSend
                ? 'cursor-pointer text-zinc-600 hover:bg-white/70 hover:text-zinc-900'
                : 'cursor-default text-zinc-400'
            }`}
            title="Send"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </form>
      {popoverDirection === 'down' && sourcesPanel && (
        <div id={sourcesPanelId} className="absolute inset-x-0 top-full mt-2 z-10">
          {sourcesPanel}
        </div>
      )}
    </div>
  );
};

