import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dices, Search, X } from 'lucide-react';
import { EMOJI_CATEGORIES, randomEmoji } from '../emojiCatalog';
function EmojiButton({ emoji, label, active, onSelect, }) {
    return (_jsx("button", { type: "button", title: label, "aria-label": label, onClick: () => onSelect(emoji), className: `flex h-8 w-8 items-center justify-center rounded-md text-xl leading-none cursor-pointer ${active ? 'bg-zinc-200 ring-1 ring-zinc-300' : 'hover:bg-zinc-100'}`, children: emoji }));
}
function EmojiGrid({ emojis, current, onSelect, }) {
    return (_jsx("div", { className: "grid grid-cols-8 gap-0.5", children: emojis.map((item) => (_jsx(EmojiButton, { emoji: item.emoji, label: item.name, active: item.emoji === current, onSelect: onSelect }, `${item.name}-${item.emoji}`))) }));
}
export function EmojiPicker({ current, recent = [], onSelect, onRemove }) {
    const [query, setQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState(EMOJI_CATEGORIES[0]?.id ?? 'smileys');
    const inputRef = useRef(null);
    const listRef = useRef(null);
    const sectionRefs = useRef({});
    useEffect(() => {
        inputRef.current?.focus();
    }, []);
    const normalized = query.trim().toLowerCase();
    const results = useMemo(() => {
        if (!normalized)
            return [];
        const seen = new Set();
        return EMOJI_CATEGORIES.flatMap((category) => category.emojis).filter((item) => {
            if (seen.has(item.emoji))
                return false;
            if (!item.keywords.includes(normalized) && !item.emoji.includes(normalized))
                return false;
            seen.add(item.emoji);
            return true;
        });
    }, [normalized]);
    const recentEntries = useMemo(() => {
        const byEmoji = new Map(EMOJI_CATEGORIES.flatMap((category) => category.emojis).map((item) => [item.emoji, item]));
        return recent
            .map((emoji) => byEmoji.get(emoji) ?? { emoji, name: emoji, keywords: emoji })
            .filter((item, index, list) => list.findIndex((other) => other.emoji === item.emoji) === index);
    }, [recent]);
    const scrollToCategory = (id) => {
        setActiveCategory(id);
        const root = listRef.current;
        const section = sectionRefs.current[id];
        if (!root || !section)
            return;
        const top = section.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
        root.scrollTo({ top, behavior: 'smooth' });
    };
    return (_jsxs("div", { role: "dialog", "aria-label": "Choose an icon", className: "absolute left-0 top-full z-50 mt-1 w-[332px] rounded-xl border border-zinc-200 bg-white shadow-xl", children: [_jsx("div", { className: "border-b border-zinc-100 p-2", children: _jsxs("div", { className: "flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2", children: [_jsx(Search, { className: "h-3.5 w-3.5 shrink-0 text-zinc-400" }), _jsx("input", { ref: inputRef, value: query, onChange: (event) => setQuery(event.target.value), placeholder: "Filter emoji\u2026", className: "h-8 w-full bg-transparent text-sm text-zinc-800 outline-none placeholder:text-zinc-400" })] }) }), !normalized && (_jsx("div", { className: "flex items-center gap-0.5 overflow-x-auto border-b border-zinc-100 px-1.5 py-1 no-scrollbar", children: EMOJI_CATEGORIES.map((category) => {
                    const glyph = category.emojis[0]?.emoji ?? '•';
                    const active = category.id === activeCategory;
                    return (_jsx("button", { type: "button", title: category.label, "aria-label": category.label, onClick: () => scrollToCategory(category.id), className: `flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base cursor-pointer ${active ? 'bg-zinc-200' : 'hover:bg-zinc-100'}`, children: glyph }, category.id));
                }) })), _jsx("div", { ref: listRef, className: "max-h-64 overflow-y-auto px-2 py-2", children: normalized ? (results.length > 0 ? (_jsx(EmojiGrid, { emojis: results, current: current, onSelect: (emoji) => onSelect(emoji) })) : (_jsx("p", { className: "px-1 py-6 text-center text-xs text-zinc-400", children: "No emoji found" }))) : (_jsxs("div", { className: "space-y-3", children: [recentEntries.length > 0 && (_jsxs("section", { children: [_jsx("p", { className: "px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: "Recent" }), _jsx(EmojiGrid, { emojis: recentEntries, current: current, onSelect: (emoji) => onSelect(emoji) })] })), EMOJI_CATEGORIES.map((category) => (_jsxs("section", { ref: (node) => {
                                sectionRefs.current[category.id] = node;
                            }, children: [_jsx("p", { className: "sticky top-0 z-10 bg-white px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: category.label }), _jsx(EmojiGrid, { emojis: category.emojis, current: current, onSelect: (emoji) => onSelect(emoji) })] }, category.id)))] })) }), _jsxs("div", { className: "flex items-center justify-between border-t border-zinc-100 px-2 py-1.5", children: [_jsxs("button", { type: "button", onClick: () => onSelect(randomEmoji(current), true), className: "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 cursor-pointer", children: [_jsx(Dices, { className: "h-3.5 w-3.5" }), "Random"] }), onRemove && (_jsxs("button", { type: "button", onClick: onRemove, className: "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer", children: [_jsx(X, { className: "h-3.5 w-3.5" }), "Remove"] }))] })] }));
}
/** Emoji picker pinned to an anchor, so it can open from clipped dialogs. */
export function AnchoredEmojiPicker({ anchor, onClose, ...pickerProps }) {
    const hostRef = useRef(null);
    const [box, setBox] = useState(null);
    useLayoutEffect(() => {
        if (!anchor)
            return;
        const place = () => {
            const rect = anchor.getBoundingClientRect();
            const picker = hostRef.current?.querySelector('[role="dialog"]');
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
        const onPointer = (event) => {
            const target = event.target;
            if (anchor?.contains(target))
                return;
            if (hostRef.current?.contains(target))
                return;
            onClose();
        };
        const onKey = (event) => {
            if (event.key !== 'Escape')
                return;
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
    return createPortal(_jsx("div", { ref: hostRef, style: {
            position: 'fixed',
            top: box?.top ?? -9999,
            left: box?.left ?? 0,
            zIndex: 120,
            visibility: box ? 'visible' : 'hidden',
        }, className: "[&>[role=dialog]]:!static [&>[role=dialog]]:!m-0", onMouseDown: (event) => event.stopPropagation(), children: _jsx(EmojiPicker, { ...pickerProps }) }), document.body);
}
