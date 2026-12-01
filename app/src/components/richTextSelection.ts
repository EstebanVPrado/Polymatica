export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof HTMLElement)) return '';
    const children = [...node.childNodes].map(walk).join('');
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'strong' || tag === 'b') return `**${children}**`;
    if (tag === 'em' || tag === 'i') return `*${children}*`;
    if (tag === 's' || tag === 'strike') return `~~${children}~~`;
    if (tag === 'code') return `\`${children}\``;
    if (tag === 'a') {
      const href = node.getAttribute('href') ?? '';
      return `[${children}](${href})`;
    }
    if (tag === 'div' || tag === 'p') return children;
    return children;
  };
  return walk(doc.body.firstChild ?? doc.body).replace(/\u00a0/g, ' ');
}

function offsetBeforeNode(root: HTMLElement, target: Node, offsetInNode: number): number {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(target, offsetInNode);
  const fragment = range.cloneContents();
  const wrap = document.createElement('div');
  wrap.appendChild(fragment);
  return htmlToMarkdown(wrap.innerHTML).length;
}

export function getRichSelectionOffsets(root: HTMLElement): { start: number; end: number; text: string } {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return { start: 0, end: 0, text: '' };
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return { start: 0, end: 0, text: '' };
  const start = offsetBeforeNode(root, range.startContainer, range.startOffset);
  const end = offsetBeforeNode(root, range.endContainer, range.endOffset);
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  const md = htmlToMarkdown(root.innerHTML);
  return { start: from, end: to, text: md.slice(from, to) };
}

export type RichTextFieldHandle = {
  focus: () => void;
  setSelection: (start: number, end: number) => void;
  selectionStart: () => number;
  selectionEnd: () => number;
  value: () => string;
  element: HTMLDivElement | null;
};
