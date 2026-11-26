import { jsx as _jsx } from "react/jsx-runtime";
import React, { useEffect, useRef } from 'react';
function escapeHtml(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
/** Very small markdown ↔ HTML for inline marks in note blocks. */
export function markdownToHtml(md) {
    let html = escapeHtml(md);
    html = html.replace(/`([^`]+)`/g, '<code class="rounded bg-zinc-100 px-0.5 text-[0.9em]">$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/~~([^~]+)~~/g, '<s>$1</s>');
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-indigo-700 underline">$1</a>');
    return html.replace(/\n/g, '<br>');
}
export function htmlToMarkdown(html) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE)
            return node.textContent ?? '';
        if (!(node instanceof HTMLElement))
            return '';
        const children = [...node.childNodes].map(walk).join('');
        const tag = node.tagName.toLowerCase();
        if (tag === 'br')
            return '\n';
        if (tag === 'strong' || tag === 'b')
            return `**${children}**`;
        if (tag === 'em' || tag === 'i')
            return `*${children}*`;
        if (tag === 's' || tag === 'strike')
            return `~~${children}~~`;
        if (tag === 'code')
            return `\`${children}\``;
        if (tag === 'a') {
            const href = node.getAttribute('href') ?? '';
            return `[${children}](${href})`;
        }
        if (tag === 'div' || tag === 'p')
            return children;
        return children;
    };
    return walk(doc.body.firstChild ?? doc.body).replace(/\u00a0/g, ' ');
}
function offsetBeforeNode(root, target, offsetInNode) {
    const range = document.createRange();
    range.setStart(root, 0);
    range.setEnd(target, offsetInNode);
    const fragment = range.cloneContents();
    const wrap = document.createElement('div');
    wrap.appendChild(fragment);
    return htmlToMarkdown(wrap.innerHTML).length;
}
function nodeAtMarkdownOffset(root, offset) {
    if (offset <= 0) {
        const first = root.firstChild;
        if (!first)
            return { node: root, offset: 0 };
        return { node: first, offset: 0 };
    }
    let best = { node: root, offset: 0 };
    let lo = 0;
    let hi = htmlToMarkdown(root.innerHTML).length;
    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                const len = (node.textContent ?? '').length;
                for (let o = 0; o <= len; o += 1) {
                    const off = offsetBeforeNode(root, node, o);
                    if (off >= mid)
                        return { node, offset: o };
                }
                return null;
            }
            for (const child of [...node.childNodes]) {
                const hit = walk(child);
                if (hit)
                    return hit;
            }
            return null;
        };
        const hit = walk(root);
        if (hit)
            best = hit;
        if (mid === offset)
            return hit ?? best;
        if (mid < offset)
            lo = mid + 1;
        else
            hi = mid - 1;
    }
    return best;
}
function setDomSelection(root, start, end) {
    const a = nodeAtMarkdownOffset(root, start);
    const b = nodeAtMarkdownOffset(root, end);
    const sel = window.getSelection();
    if (!sel)
        return;
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    sel.removeAllRanges();
    sel.addRange(range);
}
export function getRichSelectionOffsets(root) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0)
        return { start: 0, end: 0, text: '' };
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer))
        return { start: 0, end: 0, text: '' };
    const start = offsetBeforeNode(root, range.startContainer, range.startOffset);
    const end = offsetBeforeNode(root, range.endContainer, range.endOffset);
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    const md = htmlToMarkdown(root.innerHTML);
    return { start: from, end: to, text: md.slice(from, to) };
}
export const RichTextField = React.forwardRef(function RichTextField({ value, placeholder, className, onChange, onFocus, onBlur, onKeyDown, singleLine }, ref) {
    const divRef = useRef(null);
    const lastHtml = useRef('');
    const composing = useRef(false);
    useEffect(() => {
        const el = divRef.current;
        if (!el || document.activeElement === el || composing.current)
            return;
        const html = markdownToHtml(value);
        if (html !== lastHtml.current) {
            lastHtml.current = html;
            el.innerHTML = html || '';
        }
    }, [value]);
    React.useImperativeHandle(ref, () => ({
        focus: () => divRef.current?.focus(),
        setSelection: (start, end) => {
            const el = divRef.current;
            if (!el)
                return;
            el.focus();
            setDomSelection(el, start, end);
        },
        selectionStart: () => {
            const el = divRef.current;
            if (!el)
                return 0;
            return getRichSelectionOffsets(el).start;
        },
        selectionEnd: () => {
            const el = divRef.current;
            if (!el)
                return 0;
            return getRichSelectionOffsets(el).end;
        },
        value: () => htmlToMarkdown(divRef.current?.innerHTML ?? ''),
        element: divRef.current,
    }));
    return (_jsx("div", { ref: divRef, role: "textbox", contentEditable: true, suppressContentEditableWarning: true, "data-rich-text": "true", "data-placeholder": placeholder, className: `${className ?? ''} empty:before:content-[attr(data-placeholder)] empty:before:text-zinc-300 focus:outline-none`, onFocus: onFocus, onBlur: (event) => {
            const next = htmlToMarkdown(event.currentTarget.innerHTML);
            if (next !== value)
                onChange(next);
            onBlur?.();
        }, onInput: (event) => {
            if (composing.current)
                return;
            const next = htmlToMarkdown(event.currentTarget.innerHTML);
            lastHtml.current = event.currentTarget.innerHTML;
            onChange(next);
        }, onCompositionStart: () => {
            composing.current = true;
        }, onCompositionEnd: (event) => {
            composing.current = false;
            const next = htmlToMarkdown(event.currentTarget.innerHTML);
            onChange(next);
        }, onKeyDown: (event) => {
            if (singleLine && event.key === 'Enter') {
                event.preventDefault();
                return;
            }
            if (event.key === 'Enter') {
                event.preventDefault();
                document.execCommand('insertLineBreak');
                return;
            }
            onKeyDown?.(event);
        } }));
});
