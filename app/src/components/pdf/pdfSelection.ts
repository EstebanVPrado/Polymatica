import type { ChatSelectionRef } from '@shared/types';
import { modShortcut } from '../SelectionToolbar';

export function typingOutside(root: HTMLElement | null): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !root || root.contains(active)) return false;
  return (
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLInputElement ||
    active.isContentEditable
  );
}

export function sendShortcutLabel(): string {
  return modShortcut('L');
}

function cleanSelection(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function selectionTarget(
  root: HTMLElement | null
): { text: string; rect: DOMRect; bounds: DOMRect } | null {
  if (!root) return null;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus)) return null;
  const anchorHost = anchor instanceof Element ? anchor : anchor.parentElement;
  const focusHost = focus instanceof Element ? focus : focus.parentElement;
  if (!anchorHost?.closest('.textLayer') || !focusHost?.closest('.textLayer')) return null;
  const text = cleanSelection(selection.toString());
  if (!text) return null;
  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  let rect: DOMRect | null = null;
  for (let index = 0; index < rects.length; index += 1) {
    const candidate = rects.item(index);
    if (candidate && (candidate.width > 0 || candidate.height > 0)) {
      rect = candidate;
      break;
    }
  }
  const bounds = range.getBoundingClientRect();
  if (!rect) {
    if (bounds.width === 0 && bounds.height === 0) return null;
    rect = bounds;
  }
  return { text, rect, bounds };
}

function pageElement(node: Node | null): HTMLElement | null {
  const el = node instanceof Element ? node : node?.parentElement ?? null;
  return el?.closest<HTMLElement>('[data-pdf-page]') ?? null;
}

function pageNumberOf(page: HTMLElement): number {
  return Number(page.dataset.pdfPage) || 1;
}

function rangeHits(range: Range, node: Node): boolean {
  try {
    return range.intersectsNode(node);
  } catch {
    return false;
  }
}

/** Visual lines in the PDF text layer, top to bottom. */
function textLines(page: HTMLElement): HTMLElement[][] {
  const layer = page.querySelector('.textLayer');
  if (!layer) return [];
  const spans = [...layer.querySelectorAll('span')].filter(
    (span) => (span.textContent ?? '').length > 0
  );
  const lines: { top: number; spans: HTMLElement[] }[] = [];
  for (const span of spans) {
    const box = span.getBoundingClientRect();
    const top = box.top;
    const slack = Math.max(2, box.height * 0.6);
    const line = lines.find((entry) => Math.abs(entry.top - top) <= slack);
    if (line) line.spans.push(span);
    else lines.push({ top, spans: [span] });
  }
  lines.sort((a, b) => a.top - b.top);
  return lines.map((line) => line.spans);
}

function lineRangeOnPage(page: HTMLElement, range: Range): { start: number; end: number } | null {
  const lines = textLines(page);
  let start = -1;
  let end = -1;
  lines.forEach((spans, index) => {
    if (spans.some((span) => rangeHits(range, span))) {
      if (start < 0) start = index;
      end = index;
    }
  });
  if (start < 0) return null;
  return { start: start + 1, end: end + 1 };
}

export function selectionPayload(root: HTMLElement | null): ChatSelectionRef | null {
  const hit = selectionTarget(root);
  if (!hit) return null;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return { text: hit.text };
  const range = selection.getRangeAt(0);
  const startPage = pageElement(range.startContainer);
  const endPage = pageElement(range.endContainer);
  const pages = [startPage, endPage].filter((page): page is HTMLElement => page != null);
  pages.sort((a, b) => pageNumberOf(a) - pageNumberOf(b));
  const first = pages[0];
  const last = pages[pages.length - 1];
  const startLines = first ? lineRangeOnPage(first, range) : null;
  const endLines = last && last !== first ? lineRangeOnPage(last, range) : startLines;
  return {
    text: hit.text,
    page: first ? pageNumberOf(first) : undefined,
    endPage: last && first && last !== first ? pageNumberOf(last) : undefined,
    startLine: startLines?.start,
    endLine: endLines?.end ?? startLines?.end,
  };
}

export function rectInScroller(rect: DOMRect, scroller: HTMLElement): boolean {
  const bounds = scroller.getBoundingClientRect();
  return (
    rect.bottom > bounds.top + 2 &&
    rect.top < bounds.bottom - 2 &&
    rect.right > bounds.left &&
    rect.left < bounds.right
  );
}

export function isBenignPdfError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'RenderingCancelledException' || error.name === 'AbortException')
  );
}
