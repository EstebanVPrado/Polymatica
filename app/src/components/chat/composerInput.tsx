import { useLayoutEffect, useRef, type MutableRefObject } from 'react';
import {
  composerIsBlank,
  composerParts,
  quoteChipLabel,
  quoteToken,
  removeQuoteToken,
  type ChatQuote,
} from '@shared/types';
import { CHIP_CLASS, mentionTitle } from './composerQuotes';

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
  inputRef: MutableRefObject<HTMLDivElement | null>;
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
