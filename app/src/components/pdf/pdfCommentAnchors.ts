import type { PdfComment, PdfCommentAnchor } from '@shared/types';

type PdfCommentTarget = Pick<PdfCommentAnchor, 'page' | 'quote' | 'occurrence' | 'start'>;

function pageElement(node: Node | null): HTMLElement | null {
  const el = node instanceof Element ? node : node?.parentElement ?? null;
  return el?.closest<HTMLElement>('[data-pdf-page]') ?? null;
}

function pageNumberOf(page: HTMLElement): number {
  return Number(page.dataset.pdfPage) || 1;
}

function textLayerOf(page: HTMLElement): HTMLElement | null {
  return page.querySelector<HTMLElement>('.textLayer');
}

function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text && node.nodeValue) nodes.push(node);
  }
  return nodes;
}

function pageText(page: HTMLElement): { text: string; nodes: Text[] } {
  const layer = textLayerOf(page);
  const nodes = layer ? textNodes(layer) : [];
  return { text: nodes.map((node) => node.nodeValue ?? '').join(''), nodes };
}

function offsetPoint(nodes: Text[], offset: number): { node: Text; offset: number } | null {
  let remaining = offset;
  for (const node of nodes) {
    const length = node.nodeValue?.length ?? 0;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
  }
  return null;
}

function occurrenceAt(text: string, quote: string, occurrence: number): number {
  if (!quote) return -1;
  let at = -1;
  let from = 0;
  for (let index = 0; index <= occurrence; index += 1) {
    at = text.indexOf(quote, from);
    if (at < 0) return -1;
    from = at + quote.length;
  }
  return at;
}

function countOccurrences(text: string, quote: string): number {
  if (!quote) return 0;
  let count = 0;
  let from = 0;
  while ((from = text.indexOf(quote, from)) >= 0) {
    count += 1;
    from += quote.length;
  }
  return count;
}

function textOffsetIn(page: HTMLElement, container: Node, offset: number): number {
  const layer = textLayerOf(page);
  if (!layer) return -1;
  const range = document.createRange();
  range.selectNodeContents(layer);
  try {
    range.setEnd(container, offset);
  } catch {
    return -1;
  }
  return range.toString().length;
}

/**
 * The DOM range for a comment's quote. The stored offset is used while the page
 * still has that text there; otherwise the saved occurrence finds it again.
 */
export function rangeForAnchor(
  scroller: HTMLElement | null,
  anchor: PdfCommentTarget
): Range | null {
  if (!scroller) return null;
  const page = scroller.querySelector<HTMLElement>(`[data-pdf-page="${anchor.page}"]`);
  if (!page) return null;
  const { text, nodes } = pageText(page);
  if (!text || !anchor.quote) return null;
  let start = anchor.start;
  if (text.slice(start, start + anchor.quote.length) !== anchor.quote) {
    start = occurrenceAt(text, anchor.quote, anchor.occurrence);
    if (start < 0) start = text.indexOf(anchor.quote);
  }
  if (start < 0) return null;
  const length = Math.min(anchor.quote.length, text.length - start);
  const from = offsetPoint(nodes, start);
  const to = offsetPoint(nodes, start + length);
  if (!from || !to) return null;
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  return range;
}

/** The anchor for the reader selection, used when the user starts a comment. */
export function pdfCommentAnchorFromSelection(root: HTMLElement | null): PdfCommentAnchor | null {
  if (!root) return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const startPage = pageElement(range.startContainer);
  const endPage = pageElement(range.endContainer);
  if (!startPage || !endPage || startPage !== endPage) return null;
  const layer = textLayerOf(startPage);
  if (
    !layer ||
    !layer.contains(range.startContainer) ||
    !layer.contains(range.endContainer)
  ) {
    return null;
  }
  const quote = range.toString();
  if (!quote.trim()) return null;
  const { text } = pageText(startPage);
  let start = textOffsetIn(startPage, range.startContainer, range.startOffset);
  if (start < 0 || text.slice(start, start + quote.length) !== quote) {
    const found = text.indexOf(quote);
    if (found < 0) return null;
    start = found;
  }
  return {
    page: pageNumberOf(startPage),
    quote,
    occurrence: countOccurrences(text.slice(0, start), quote),
    start,
  };
}
