import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dices, Search, X } from 'lucide-react';
import { EMOJI_CATEGORIES, EmojiEntry, randomEmoji } from '../emojiCatalog';

interface EmojiPickerProps {
  current?: string;
  recent?: string[];
  onSelect: (emoji: string, keepOpen?: boolean) => void;
  onRemove?: () => void;
}

function EmojiButton({
  emoji,
  label,
  active,
  onSelect,
}: {
  emoji: string;
  label: string;
  active: boolean;
  onSelect: (emoji: string) => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => onSelect(emoji)}
      className={`flex h-8 w-8 items-center justify-center rounded-md text-xl leading-none cursor-pointer ${
        active ? 'bg-zinc-200 ring-1 ring-zinc-300' : 'hover:bg-zinc-100'
      }`}
    >
      {emoji}
    </button>
  );
}

function EmojiGrid({
  emojis,
  current,
  onSelect,
}: {
  emojis: EmojiEntry[];
  current?: string;
  onSelect: (emoji: string) => void;
}) {
  return (
    <div className="grid grid-cols-8 gap-0.5">
      {emojis.map((item) => (
        <EmojiButton
          key={`${item.name}-${item.emoji}`}
          emoji={item.emoji}
          label={item.name}
          active={item.emoji === current}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

export function EmojiPicker({ current, recent = [], onSelect, onRemove }: EmojiPickerProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(EMOJI_CATEGORIES[0]?.id ?? 'smileys');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const normalized = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!normalized) return [];
    const seen = new Set<string>();
    return EMOJI_CATEGORIES.flatMap((category) => category.emojis).filter((item) => {
      if (seen.has(item.emoji)) return false;
      if (!item.keywords.includes(normalized) && !item.emoji.includes(normalized)) return false;
      seen.add(item.emoji);
      return true;
    });
  }, [normalized]);

  const recentEntries = useMemo(() => {
    const byEmoji = new Map(
      EMOJI_CATEGORIES.flatMap((category) => category.emojis).map((item) => [item.emoji, item])
    );
    return recent
      .map((emoji) => byEmoji.get(emoji) ?? { emoji, name: emoji, keywords: emoji })
      .filter((item, index, list) => list.findIndex((other) => other.emoji === item.emoji) === index);
  }, [recent]);

  const scrollToCategory = (id: string) => {
    setActiveCategory(id);
    const root = listRef.current;
    const section = sectionRefs.current[id];
    if (!root || !section) return;
    const top =
      section.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
    root.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <div
      role="dialog"
      aria-label="Choose an icon"
      className="absolute left-0 top-full z-50 mt-1 w-[332px] rounded-xl border border-zinc-200 bg-white shadow-xl"
    >
      <div className="border-b border-zinc-100 p-2">
        <div className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter emoji…"
            className="h-8 w-full bg-transparent text-sm text-zinc-800 outline-none placeholder:text-zinc-400"
          />
        </div>
      </div>

      {!normalized && (
        <div className="flex items-center gap-0.5 overflow-x-auto border-b border-zinc-100 px-1.5 py-1 no-scrollbar">
          {EMOJI_CATEGORIES.map((category) => {
            const glyph = category.emojis[0]?.emoji ?? '•';
            const active = category.id === activeCategory;
            return (
              <button
                key={category.id}
                type="button"
                title={category.label}
                aria-label={category.label}
                onClick={() => scrollToCategory(category.id)}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base cursor-pointer ${
                  active ? 'bg-zinc-200' : 'hover:bg-zinc-100'
                }`}
              >
                {glyph}
              </button>
            );
          })}
        </div>
      )}

      <div ref={listRef} className="max-h-64 overflow-y-auto px-2 py-2">
        {normalized ? (
          results.length > 0 ? (
            <EmojiGrid emojis={results} current={current} onSelect={(emoji) => onSelect(emoji)} />
          ) : (
            <p className="px-1 py-6 text-center text-xs text-zinc-400">No emoji found</p>
          )
        ) : (
          <div className="space-y-3">
            {recentEntries.length > 0 && (
              <section>
                <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Recent
                </p>
                <EmojiGrid
                  emojis={recentEntries}
                  current={current}
                  onSelect={(emoji) => onSelect(emoji)}
                />
              </section>
            )}
            {EMOJI_CATEGORIES.map((category) => (
              <section
                key={category.id}
                ref={(node) => {
                  sectionRefs.current[category.id] = node as HTMLDivElement | null;
                }}
              >
                <p className="sticky top-0 z-10 bg-white px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {category.label}
                </p>
                <EmojiGrid
                  emojis={category.emojis}
                  current={current}
                  onSelect={(emoji) => onSelect(emoji)}
                />
              </section>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-zinc-100 px-2 py-1.5">
        <button
          type="button"
          onClick={() => onSelect(randomEmoji(current), true)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer"
        >
          <Dices className="h-3.5 w-3.5" />
          Random
        </button>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

/** Emoji picker pinned to an anchor, so it can open from clipped dialogs. */
export function AnchoredEmojiPicker({
  anchor,
  onClose,
  ...pickerProps
}: EmojiPickerProps & {
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const picker = hostRef.current?.querySelector('[role="dialog"]') as HTMLElement | null;
      const width = picker?.offsetWidth || 332;
      const height = picker?.offsetHeight || 380;
      let left = rect.left;
      if (left + width > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - width - 8);
      }
      let top = rect.bottom + 6;
      if (top + height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - height - 6);
      }
      setBox({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchor?.contains(target)) return;
      if (hostRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={hostRef}
      style={{
        position: 'fixed',
        top: box?.top ?? -9999,
        left: box?.left ?? 0,
        zIndex: 120,
        visibility: box ? 'visible' : 'hidden',
      }}
      className="[&>[role=dialog]]:!static [&>[role=dialog]]:!m-0"
      onMouseDown={(event) => event.stopPropagation()}
    >
      <EmojiPicker {...pickerProps} />
    </div>,
    document.body
  );
}
