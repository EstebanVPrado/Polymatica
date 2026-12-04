import { useLayoutEffect, useRef, useState } from 'react';
import { File, FileText, MessageSquare } from 'lucide-react';
import {
  composerParts,
  quoteChipLabel,
  quoteMentionParts,
  quoteToken,
  type ChatAttachment,
  type ChatQuote,
} from '@shared/types';
import { PdfPageIcon } from '../PdfPageIcon';
import { ChipRemoveButton } from '../solidChrome';

/** A PDF card, not a single-page chip. This card sends the whole file. */
function isPdfCard(attachment: ChatAttachment): boolean {
  return (
    attachment.kind === 'file' &&
    Boolean(attachment.fileId) &&
    attachment.name.toLowerCase().endsWith('.pdf') &&
    !attachment.id.includes(':page:')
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
        <PdfPageIcon className="h-4 w-4 text-rose-600" />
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
        <ChipRemoveButton
          label={`Remove ${attachment.name}`}
          onClick={onRemove}
          className="absolute -right-1.5 -top-1.5"
        />
      )}
    </div>
  );
}

export function mentionTitle(quote: ChatQuote): string {
  const { location } = quoteMentionParts(quote);
  const where = location ? location.replace(/^p(\d+)/, 'page $1').replace('-p', '–page ') : '';
  const preview = quote.text.replace(/\s+/g, ' ').trim();
  const clipped = preview.length > 180 ? `${preview.slice(0, 180)}…` : preview;
  return [where, clipped].filter(Boolean).join('\n');
}

export const CHIP_CLASS =
  'mx-0.5 inline-flex max-w-[16rem] translate-y-[-1px] items-center gap-1 align-middle rounded-md bg-blue-100 px-1.5 text-[13px] font-medium leading-5 text-blue-800';

function QuoteChip({ quote }: { quote: ChatQuote }) {
  const pdf = quote.sourceName.toLowerCase().endsWith('.pdf');
  return (
    <span
      contentEditable={false}
      data-quote-id={quote.id}
      title={mentionTitle(quote)}
      className={CHIP_CLASS}
    >
      {pdf ? (
        <PdfPageIcon className="h-3 w-3 shrink-0 text-rose-600" />
      ) : (
        <FileText className="h-3 w-3 shrink-0" strokeWidth={2.25} />
      )}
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
        <ChipRemoveButton
          label={`Remove quote from ${quote.sourceName}`}
          title="Remove quote"
          onClick={onRemove}
          className="mt-0.5"
        />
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

export function matchesComposerSource(
  attachment: ChatAttachment,
  fileId: string,
  kind: 'note' | 'file'
): boolean {
  if (attachment.fileId !== fileId || attachment.kind !== kind) return false;
  if (kind === 'file' && attachment.id.includes(':page:')) return false;
  return true;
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
