import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  File,
  FileText,
  ListChecks,
  MessageSquare,
  Plus,
  ArrowUp,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  composerIsBlank,
  composerParts,
  quoteChipLabel,
  quoteMentionParts,
  quoteToken,
  removeQuoteToken,
  type ChatAttachment,
  type ChatMode,
  type ChatQuote,
  type DocumentSources,
  type WorkspaceFile,
} from '@shared/types';
import { groupModelsByProvider, type ModelOption } from '@shared/models';
import { noteDisplayTitle } from '@shared/notePages';

/**
 * The two modes the chip switches between. Agent is the default; Document Search
 * runs one search over the checked sources before the model answers (§3.4).
 */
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
    label: 'Agent',
    detail: 'Ask the model, with its tools',
    icon: MessageSquare,
    textClass: 'text-emerald-900',
    chipClass: 'bg-emerald-200 text-emerald-900 hover:bg-emerald-300',
  },
  {
    id: 'document-search',
    label: 'Document Search',
    detail: 'Search sources, then answer',
    icon: Search,
    textClass: 'text-indigo-900',
    chipClass: 'bg-indigo-200 text-indigo-900 hover:bg-indigo-300',
  },
];

function modeOption(mode: ChatMode) {
  return CHAT_MODE_OPTIONS.find((option) => option.id === mode) ?? CHAT_MODE_OPTIONS[0];
}

function composerPlaceholder(mode: ChatMode): string {
  return mode === 'document-search' ? 'Search for documents…' : 'How can I help you today?';
}

/** A PDF card, not a single-page chip. This card sends the whole file. */
function isPdfCard(attachment: ChatAttachment): boolean {
  return (
    attachment.kind === 'file' &&
    Boolean(attachment.fileId) &&
    attachment.name.toLowerCase().endsWith('.pdf') &&
    !attachment.id.includes(':page:')
  );
}

function PdfCardIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
      />
      <path fill="#fff" fillOpacity="0.45" d="M14 2.4V8h5.6" />
      <path fill="#fff" d="M7 13.6h10v1.5H7zm0 3h6.5v1.5H7z" />
    </svg>
  );
}

function AttachmentGlyph({ attachment }: { attachment: ChatAttachment }) {
  if (attachment.previewUrl) {
    return (
      <img
        src={attachment.previewUrl}
        alt=""
        className="h-9 w-9 shrink-0 rounded-lg border border-white/70 object-cover"
      />
    );
  }
  const Icon =
    attachment.kind === 'chat' ? MessageSquare : attachment.kind === 'note' ? FileText : File;
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/70 bg-white/60 text-zinc-600 shrink-0">
      {attachment.icon ? (
        <span className="text-base leading-none">{attachment.icon}</span>
      ) : isPdfCard(attachment) ? (
        <PdfCardIcon className="h-4 w-4 text-rose-600" />
      ) : (
        <Icon className="w-4 h-4" />
      )}
    </span>
  );
}

function AttachmentChip({
  attachment,
  onRemove,
  highlighted,
}: {
  attachment: ChatAttachment;
  onRemove?: () => void;
  highlighted?: boolean;
}) {
  return (
    <div
      className={`relative flex items-center gap-2 max-w-[220px] rounded-xl border border-white/70 bg-white/70 px-1.5 py-1.5 ${
        highlighted ? 'attach-flash' : ''
      }`}
    >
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

function mentionTitle(quote: ChatQuote): string {
  const { location } = quoteMentionParts(quote);
  const where = location ? location.replace(/^p(\d+)/, 'page $1').replace('-p', '–page ') : '';
  const preview = quote.text.replace(/\s+/g, ' ').trim();
  const clipped = preview.length > 180 ? `${preview.slice(0, 180)}…` : preview;
  return [where, clipped].filter(Boolean).join('\n');
}

const CHIP_CLASS =
  'mx-0.5 inline-flex max-w-[16rem] translate-y-[-1px] items-center gap-1 align-middle rounded-md bg-blue-100 px-1.5 text-[13px] font-medium leading-5 text-blue-800';

function QuoteChip({ quote }: { quote: ChatQuote }) {
  const Icon = quote.sourceName.toLowerCase().endsWith('.pdf') ? File : FileText;
  return (
    <span
      contentEditable={false}
      data-quote-id={quote.id}
      title={mentionTitle(quote)}
      className={CHIP_CLASS}
    >
      <Icon className="h-3 w-3 shrink-0" strokeWidth={2.25} />
      <span className="truncate">{quoteChipLabel(quote)}</span>
    </span>
  );
}

export function InlineQuoteText({
  content,
  quotes,
}: {
  content: string;
  quotes?: ChatQuote[];
}) {
  const byId = new Map((quotes ?? []).map((quote) => [quote.id, quote]));
  let value = content;
  for (const quote of quotes ?? []) {
    if (!quote.mention) continue;
    const token = quoteToken(quote.id);
    if (!value.includes(token)) value = value ? `${token} ${value}` : `${token} `;
  }
  const parts = composerParts(value).filter((part) => part.type === 'text' || byId.has(part.id));
  if (parts.length === 0 || (parts.length === 1 && parts[0].type === 'text' && parts[0].text === '')) {
    return null;
  }
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part, index) =>
        part.type === 'text' ? (
          <span key={index}>{part.text}</span>
        ) : (
          <QuoteChip key={part.id} quote={byId.get(part.id)!} />
        )
      )}
    </span>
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
    <div className="flex w-full min-w-0 max-w-full items-stretch gap-2.5 rounded-xl border border-white/70 bg-white/70 py-2 pl-2.5 pr-1.5">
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
  const cards = quotes.filter((quote) => !quote.mention);
  if (cards.length === 0) return null;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {cards.map((quote) => (
        <QuoteCard
          key={quote.id}
          quote={quote}
          onRemove={onRemove ? () => onRemove(quote.id) : undefined}
        />
      ))}
    </div>
  );
}

const SOURCE_FILTER_MIN = 8;

/** A note or whole PDF chosen from Add. A PDF page chip from the viewer is separate. */
export function matchesComposerSource(
  attachment: ChatAttachment,
  fileId: string,
  kind: 'note' | 'file'
): boolean {
  if (attachment.fileId !== fileId || attachment.kind !== kind) return false;
  if (kind === 'file' && attachment.id.includes(':page:')) return false;
  return true;
}

function sourceLabel(file: WorkspaceFile, kind: 'note' | 'file'): string {
  if (kind === 'note') return noteDisplayTitle(file);
  return file.name;
}

function SourceMenu({
  kind,
  files,
  attachments,
  query,
  onQueryChange,
  onToggle,
  filterRef,
}: {
  kind: 'note' | 'file';
  files: WorkspaceFile[];
  attachments: ChatAttachment[];
  query: string;
  onQueryChange: (value: string) => void;
  onToggle: (file: WorkspaceFile) => void;
  filterRef: React.Ref<HTMLInputElement>;
}) {
  const heading = kind === 'note' ? 'Notes' : 'PDFs';
  const empty =
    kind === 'note' ? 'No notes in this workspace' : 'No PDFs in this workspace';
  const needle = query.trim().toLowerCase();
  const sorted = [...files].sort((a, b) =>
    sourceLabel(a, kind).localeCompare(sourceLabel(b, kind), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );
  const visible = needle
    ? sorted.filter((file) => sourceLabel(file, kind).toLowerCase().includes(needle))
    : sorted;
  const Icon = kind === 'note' ? FileText : null;

  return (
    <>
      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        {heading}
      </div>
      {files.length > SOURCE_FILTER_MIN && (
        <div className="px-1.5 pb-1">
          <input
            ref={filterRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            placeholder={kind === 'note' ? 'Filter notes' : 'Filter PDFs'}
            autoComplete="off"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-300"
          />
        </div>
      )}
      <div className="max-h-64 overflow-y-auto">
        {files.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-zinc-400">{empty}</div>
        ) : visible.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-zinc-400">No matches</div>
        ) : (
          visible.map((file) => {
            const active = attachments.some((item) =>
              matchesComposerSource(item, file.id, kind)
            );
            const name = sourceLabel(file, kind);
            return (
              <button
                key={file.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onToggle(file)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {file.icon ? (
                    <span className="w-4 shrink-0 text-center text-sm leading-none">{file.icon}</span>
                  ) : Icon ? (
                    <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  ) : (
                    <PdfCardIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  )}
                  <span className="truncate">{name}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}

export function AttachmentRow({
  attachments,
  onRemove,
  highlightedId,
  highlightNonce,
}: {
  attachments: ChatAttachment[];
  onRemove?: (id: string) => void;
  highlightedId?: string | null;
  highlightNonce?: number;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((attachment) => {
        const highlighted = highlightedId === attachment.id;
        return (
          <AttachmentChip
            key={highlighted ? `${attachment.id}:${highlightNonce ?? 0}` : attachment.id}
            attachment={attachment}
            highlighted={highlighted}
            onRemove={onRemove ? () => onRemove(attachment.id) : undefined}
          />
        );
      })}
    </div>
  );
}

/**
 * A text node that ends with a newline gives its last line no line box, so the
 * caret after Shift+Enter sits on a line that is not painted. This break holds
 * that empty line open. It is not part of the value: the serializer, the caret
 * offset, and the caret placement all skip it.
 */
const COMPOSER_FILLER_ATTR = 'data-composer-filler';

function composerFiller(): HTMLElement {
  const br = document.createElement('br');
  br.setAttribute(COMPOSER_FILLER_ATTR, 'true');
  return br;
}

function isComposerFiller(node: Node | null): boolean {
  return (
    node instanceof HTMLElement &&
    node.nodeName === 'BR' &&
    node.hasAttribute(COMPOSER_FILLER_ATTR)
  );
}

/** Keep the filler break in step with a value that ends on a new line. */
function syncComposerFiller(root: HTMLElement, value: string) {
  const filler = Array.from(root.childNodes).find(isComposerFiller) ?? null;
  if (value.endsWith('\n')) {
    if (!filler) root.append(composerFiller());
  } else if (filler) {
    filler.remove();
  }
}

function nodeSpan(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent?.length ?? 0;
  if (node instanceof HTMLElement && node.dataset.quoteId) return quoteToken(node.dataset.quoteId).length;
  if (node.nodeName === 'BR') return isComposerFiller(node) ? 0 : 1;
  let length = 0;
  node.childNodes.forEach((child) => {
    length += nodeSpan(child);
  });
  return length;
}

export function serializeComposer(root: HTMLElement): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? '';
      return;
    }
    if (node instanceof HTMLElement && node.dataset.quoteId) {
      out += quoteToken(node.dataset.quoteId);
      return;
    }
    if (node.nodeName === 'BR') {
      if (!isComposerFiller(node)) out += '\n';
      return;
    }
    const block = node !== root && (node.nodeName === 'DIV' || node.nodeName === 'P');
    if (block && out.length > 0 && !out.endsWith('\n')) out += '\n';
    node.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  return out.replace(/\u00a0/g, ' ');
}

export function composerCaretOffset(root: HTMLElement): number {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return serializeComposer(root).length;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.endContainer)) return serializeComposer(root).length;
  return offsetWithin(root, range.endContainer, range.endOffset);
}

function offsetWithin(root: Node, target: Node, targetOffset: number): number {
  let seen = 0;
  const walk = (node: Node): boolean => {
    if (node === target) {
      if (node.nodeType === Node.TEXT_NODE) {
        seen += targetOffset;
        return true;
      }
      for (let index = 0; index < targetOffset && index < node.childNodes.length; index += 1) {
        seen += nodeSpan(node.childNodes[index]);
      }
      return true;
    }
    if (node.nodeType === Node.TEXT_NODE || node.nodeName === 'BR' || (node instanceof HTMLElement && node.dataset.quoteId)) {
      seen += nodeSpan(node);
      return false;
    }
    for (const child of node.childNodes) {
      if (walk(child)) return true;
    }
    return false;
  };
  walk(root);
  return seen;
}

export function placeComposerCaret(root: HTMLElement, offset: number) {
  const selection = window.getSelection();
  if (!selection) return;
  let left = Math.max(0, offset);
  const walk = (node: Node): { node: Node; offset: number } | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      const length = node.textContent?.length ?? 0;
      if (left <= length) return { node, offset: left };
      left -= length;
      return null;
    }
    if (node instanceof HTMLElement && node.dataset.quoteId) {
      const length = quoteToken(node.dataset.quoteId).length;
      if (left <= 0) {
        const parent = node.parentNode;
        if (!parent) return null;
        return { node: parent, offset: [...parent.childNodes].indexOf(node) };
      }
      if (left <= length) {
        const parent = node.parentNode;
        if (!parent) return null;
        return { node: parent, offset: [...parent.childNodes].indexOf(node) + 1 };
      }
      left -= length;
      return null;
    }
    if (node.nodeName === 'BR') {
      const parent = node.parentNode;
      if (!parent) return null;
      const index = [...parent.childNodes].indexOf(node as ChildNode);
      if (isComposerFiller(node)) return left <= 0 ? { node: parent, offset: index } : null;
      if (left <= 0) return { node: parent, offset: index };
      left -= 1;
      if (left === 0) return { node: parent, offset: index + 1 };
      return null;
    }
    for (const child of node.childNodes) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };
  const hit = walk(root) ?? { node: root, offset: root.childNodes.length };
  const range = document.createRange();
  range.setStart(hit.node, Math.min(hit.offset, hit.node.childNodes.length || (hit.node.textContent?.length ?? 0)));
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

const FILE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>';

function chipElement(quote: ChatQuote | undefined, id: string): HTMLElement {
  const span = document.createElement('span');
  span.contentEditable = 'false';
  span.dataset.quoteId = id;
  span.className = CHIP_CLASS;
  const label = quote ? quoteChipLabel(quote) : 'File';
  span.title = quote ? mentionTitle(quote) : label;
  const icon = document.createElement('span');
  icon.className = 'inline-flex shrink-0';
  icon.innerHTML = FILE_ICON;
  const text = document.createElement('span');
  text.className = 'truncate';
  text.textContent = label;
  span.append(icon, text);
  return span;
}

function appendComposerText(root: HTMLElement, text: string) {
  text.split('\n').forEach((line, index) => {
    if (index > 0) root.append(document.createElement('br'));
    if (line) root.append(document.createTextNode(line));
  });
}

function renderComposerDom(root: HTMLElement, value: string, quotes: ChatQuote[]) {
  const byId = new Map(quotes.map((quote) => [quote.id, quote]));
  root.replaceChildren();
  const parts = composerParts(value);
  for (const part of parts) {
    if (part.type === 'text') appendComposerText(root, part.text);
    else root.append(chipElement(byId.get(part.id), part.id));
  }
  syncComposerFiller(root, value);
}

function chipBesideCaret(root: HTMLElement, direction: 'back' | 'forward'): string | null {
  const selection = window.getSelection();
  if (!selection || !selection.isCollapsed || !selection.anchorNode || !root.contains(selection.anchorNode)) {
    return null;
  }
  const node = selection.anchorNode;
  const offset = selection.anchorOffset;
  const sibling = (current: Node | null) =>
    current instanceof HTMLElement && current.dataset.quoteId ? current.dataset.quoteId : null;
  if (direction === 'back') {
    if (node.nodeType === Node.TEXT_NODE && offset === 0) return sibling(node.previousSibling);
    if (node === root && offset > 0) return sibling(root.childNodes[offset - 1]);
    return null;
  }
  if (node.nodeType === Node.TEXT_NODE && offset === (node.textContent?.length ?? 0)) {
    return sibling(node.nextSibling);
  }
  if (node === root) return sibling(root.childNodes[offset]);
  return null;
}

export function ComposerInput({
  value,
  quotes,
  onChange,
  onRemoveQuote,
  onCaret,
  onSubmit,
  placeholder,
  inputRef,
  cursor,
  autoFocus = false,
  newlineOnEnter = false,
  onCommandEnter,
}: {
  value: string;
  quotes: ChatQuote[];
  onChange: (value: string) => void;
  onRemoveQuote?: (id: string) => void;
  onCaret?: (offset: number) => void;
  onSubmit?: () => void;
  placeholder?: string;
  inputRef: React.MutableRefObject<HTMLDivElement | null>;
  cursor?: { nonce: number; offset: number } | null;
  autoFocus?: boolean;
  newlineOnEnter?: boolean;
  onCommandEnter?: () => void;
}) {
  const appliedCursor = useRef(0);
  const pendingCaret = useRef<number | null>(null);
  const caretRef = useRef(0);
  const didAutoFocus = useRef(false);
  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;

  const publishCaret = () => {
    const el = inputRef.current;
    if (!el) return;
    onCaret?.(composerCaretOffset(el));
  };

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const dom = serializeComposer(el);
    const place = cursor && cursor.nonce !== appliedCursor.current ? cursor : null;
    const pending = pendingCaret.current;
    pendingCaret.current = null;
    const focusOnMount = autoFocus && !didAutoFocus.current;
    if (dom === value && !place && !focusOnMount) {
      syncComposerFiller(el, value);
      return;
    }
    const caret = place?.offset ?? pending ?? caretRef.current;
    if (dom !== value) {
      renderComposerDom(el, value, quotesRef.current);
      placeComposerCaret(el, caret);
      caretRef.current = caret;
    } else {
      syncComposerFiller(el, value);
    }
    if (place || focusOnMount) {
      if (place) appliedCursor.current = place.nonce;
      if (focusOnMount) didAutoFocus.current = true;
      el.focus({ preventScroll: true });
      placeComposerCaret(el, caret);
      caretRef.current = caret;
      onCaret?.(caret);
    }
  }, [value, quotes, cursor, autoFocus, inputRef, onCaret]);

  return (
    <div
      ref={(node) => {
        inputRef.current = node;
      }}
      role="textbox"
      aria-multiline="true"
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      data-empty={composerIsBlank(value) ? 'true' : undefined}
      onInput={() => {
        const el = inputRef.current;
        if (!el) return;
        const next = serializeComposer(el);
        syncComposerFiller(el, next);
        const offset = composerCaretOffset(el);
        caretRef.current = offset;
        onCaret?.(offset);
        if (next !== value) onChange(next);
      }}
      onKeyUp={publishCaret}
      onMouseUp={publishCaret}
      onPaste={(event) => {
        event.preventDefault();
        const el = inputRef.current;
        if (!el) return;
        const text = event.clipboardData.getData('text/plain');
        const caret = composerCaretOffset(el);
        pendingCaret.current = caret + text.length;
        caretRef.current = caret + text.length;
        onChange(value.slice(0, caret) + text + value.slice(caret));
        onCaret?.(caret + text.length);
      }}
      onKeyDown={(event) => {
        const el = inputRef.current;
        if (!el) return;
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Backspace' || event.key === 'Delete') {
          const id = chipBesideCaret(el, event.key === 'Backspace' ? 'back' : 'forward');
          if (id) {
            event.preventDefault();
            const token = quoteToken(id);
            const at = value.indexOf(token);
            const nextCaret = at >= 0 && event.key === 'Backspace' ? at : composerCaretOffset(el);
            pendingCaret.current = nextCaret;
            caretRef.current = nextCaret;
            onRemoveQuote?.(id);
            onChange(removeQuoteToken(value, id));
            onCaret?.(nextCaret);
            return;
          }
        }
        if (event.key !== 'Enter') return;
        if ((event.metaKey || event.ctrlKey) && onCommandEnter) {
          event.preventDefault();
          onCommandEnter();
          return;
        }
        if (newlineOnEnter || event.shiftKey) {
          event.preventDefault();
          const caret = composerCaretOffset(el);
          pendingCaret.current = caret + 1;
          caretRef.current = caret + 1;
          onChange(value.slice(0, caret) + '\n' + value.slice(caret));
          onCaret?.(caret + 1);
          return;
        }
        event.preventDefault();
        onSubmit?.();
      }}
      className="composer-input w-full max-h-44 min-h-9 overflow-y-auto whitespace-pre-wrap break-words bg-transparent px-4 pt-3.5 pb-2 text-sm leading-5 text-zinc-900 focus:outline-none"
    />
  );
}

/**
 * One check row in the Document Search source panel. The whole row is the click
 * target, the same as the model rows in Settings → Models.
 */
function SourceRow({
  label,
  detail,
  checked,
  disabled = false,
  onToggle,
}: {
  label: string;
  detail: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onToggle}
      className={`flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1 text-left transition ${
        disabled ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-white'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-zinc-800">{label}</span>
        <span className="block text-[10px] text-zinc-400">{detail}</span>
      </span>
      <span
        aria-hidden
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
          checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-zinc-300 bg-white'
        }`}
      >
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
    </button>
  );
}

/**
 * The sources Document Search may search. It belongs to the composer and only
 * shows in Document Search mode (§3.4.1). Internet Search needs a Brave or Tavily
 * key, so without one its row cannot be checked and the panel says where to add
 * one. Scientific Papers needs no key: OpenAlex answers without one, and a key
 * only raises its daily budget. The panel never resizes the composer: the caller
 * places it (§3.4.1).
 */
export function DocumentSourcesPanel({
  sources,
  internetSearchAvailable,
  onChange,
  onOpenSearchSettings,
  className = '',
}: {
  sources: DocumentSources;
  internetSearchAvailable: boolean;
  onChange: (sources: DocumentSources) => void;
  onOpenSearchSettings: () => void;
  /** Placement and spacing, set by the composer for its view. */
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 ${className}`}>
      <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        Sources
      </div>
      <div className="mt-1 space-y-0.5">
        <SourceRow
          label="Internet Archive"
          detail="Public-domain PDFs."
          checked={sources.internetArchive}
          onToggle={() => onChange({ ...sources, internetArchive: !sources.internetArchive })}
        />
        <SourceRow
          label="Internet Search"
          detail="PDFs across the web, by Brave or Tavily."
          checked={sources.internetSearch && internetSearchAvailable}
          disabled={!internetSearchAvailable}
          onToggle={() => onChange({ ...sources, internetSearch: !sources.internetSearch })}
        />
        <SourceRow
          label="Scientific Papers"
          detail="Open-access papers, by OpenAlex."
          checked={sources.scientificPapers}
          onToggle={() => onChange({ ...sources, scientificPapers: !sources.scientificPapers })}
        />
      </div>
      {!internetSearchAvailable && (
        <p className="mt-1.5 px-1.5 text-[11px] leading-4 text-zinc-500">
          Add a Brave or Tavily API key to use Internet Search.{' '}
          <button
            type="button"
            onClick={onOpenSearchSettings}
            className="font-medium text-indigo-700 underline-offset-2 hover:underline cursor-pointer"
          >
            Open Settings → Search
          </button>
        </p>
      )}
    </div>
  );
}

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
  /** Internet Search reads as checked only when a key can run it. */
  const webChecked = documentSources.internetSearch && internetSearchAvailable;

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
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                addMenuOpen
                  ? 'bg-zinc-200/80 text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900'
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>

            {addMenuOpen && (
              <div
                ref={addPanelRef}
                role="menu"
                aria-label="Add"
                className={`absolute ${popoverPositionClass} left-0 w-52 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`}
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
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs text-zinc-800 cursor-pointer ${
                      addPanel === row.id ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {row.Icon ? (
                        <row.Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      ) : (
                        <PdfCardIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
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
                    } ${popoverDirection === 'down' ? 'top-0' : 'bottom-0'} w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`}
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

          {chatMode === 'document-search' && (
            <button
              type="button"
              aria-expanded={showDocumentSources}
              aria-controls={sourcesPanelId}
              aria-label={showDocumentSources ? 'Hide sources' : 'Show sources'}
              title={showDocumentSources ? 'Hide sources' : 'Show sources'}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onToggleDocumentSources}
              className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-zinc-200 px-2 text-[13px] font-medium leading-none transition cursor-pointer ${
                showDocumentSources
                  ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                  : 'bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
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
              className="inline-flex w-full min-w-0 items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-200/60 transition cursor-pointer"
              title="Models"
            >
              <span className="truncate max-w-[140px]">{activeModelLabel || 'No models'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </button>

            {showModelDropdown && (
              <div
                role="listbox"
                aria-label="Models"
                className={`absolute ${popoverPositionClass} right-0 w-72 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`}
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
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs bg-indigo-50/70 text-left cursor-pointer"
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
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs hover:bg-zinc-100 text-left cursor-pointer"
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
                    className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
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
      {popoverDirection === 'down' && sourcesPanel && (
        <div id={sourcesPanelId} className="absolute inset-x-0 top-full mt-2 z-10">
          {sourcesPanel}
        </div>
      )}
    </div>
  );
};
