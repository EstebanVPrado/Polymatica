import { rangeAnchor } from '../SelectionToolbar';

export type ChatSelectionMenu = {
  left: number;
  top: number;
  bottom: number;
  text: string;
  sourceName: string;
};

function cleanChatSelection(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function chatTextSelection(root: HTMLElement): ChatSelectionMenu | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus)) return null;
  const anchorHost = anchor instanceof Element ? anchor : anchor.parentElement;
  const focusHost = focus instanceof Element ? focus : focus.parentElement;
  if (!anchorHost || !focusHost) return null;
  if (anchorHost.closest('input, textarea, button, [data-selection-toolbar]')) return null;
  if (focusHost.closest('input, textarea, button, [data-selection-toolbar]')) return null;
  const block = anchorHost.closest('[data-chat-text]');
  const focusBlock = focusHost.closest('[data-chat-text]');
  if (!block || !focusBlock) return null;
  const text = cleanChatSelection(selection.toString());
  if (!text) return null;
  const box = rangeAnchor(selection.getRangeAt(0));
  if (!box) return null;
  const bounds = root.getBoundingClientRect();
  const visible =
    box.bottom > bounds.top + 2 &&
    box.top < bounds.bottom - 2 &&
    box.left < bounds.right &&
    box.left > bounds.left - 8;
  if (!visible) return null;
  return {
    ...box,
    text,
    sourceName: block.getAttribute('data-quote-source') || 'Chat',
  };
}
