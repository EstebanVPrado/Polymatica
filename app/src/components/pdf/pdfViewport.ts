export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
/** How long the fingers must rest before a pinch is drawn at its new scale. */
export const PINCH_COMMIT_MS = 160;

export function scrollAnchor(scroller: HTMLElement): { page: number; ratio: number } | null {
  const pages = scroller.querySelectorAll<HTMLElement>('[data-pdf-page]');
  if (pages.length === 0) return null;
  const scrollTop = scroller.scrollTop;
  let pageEl = pages[0];
  pages.forEach((el) => {
    if (el.offsetTop <= scrollTop + 1) pageEl = el;
  });
  const height = pageEl.offsetHeight || 1;
  return {
    page: Number(pageEl.dataset.pdfPage) || 1,
    ratio: Math.min(1, Math.max(0, (scrollTop - pageEl.offsetTop) / height)),
  };
}

export function restoreScrollAnchor(
  scroller: HTMLElement,
  anchor: { page: number; ratio: number }
) {
  const pageEl = scroller.querySelector<HTMLElement>(`[data-pdf-page="${anchor.page}"]`);
  if (!pageEl) return;
  const top = pageEl.offsetTop + anchor.ratio * pageEl.offsetHeight;
  if (Math.abs(scroller.scrollTop - top) < 1) return;
  scroller.scrollTop = top;
}

/** Keeps a zoom in the range the toolbar buttons obey. */
export function clampZoom(zoom: number): number {
  const bounded = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  return Math.round(bounded * 1000) / 1000;
}

/** A point inside one page, in page fractions, so it survives a zoom. */
export type PdfPagePoint = { page: number; xRatio: number; yRatio: number };

/** That page point, with where the fingers sat on the scroller. */
export type PendingPagePoint = PdfPagePoint & { offsetX: number; offsetY: number };

/** The page point under the fingers. Read before a pinch scales anything. */
export function pagePointAt(
  scroller: HTMLElement,
  clientX: number,
  clientY: number
): PdfPagePoint | null {
  const pages = scroller.querySelectorAll<HTMLElement>('[data-pdf-page]');
  for (const pageEl of pages) {
    const rect = pageEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      continue;
    }
    return {
      page: Number(pageEl.dataset.pdfPage) || 1,
      xRatio: rect.width > 0 ? (clientX - rect.left) / rect.width : 0,
      yRatio: rect.height > 0 ? (clientY - rect.top) / rect.height : 0,
    };
  }
  return null;
}

/** §3.4: put that page point back under the fingers once the zoom is drawn. */
export function restorePagePoint(
  scroller: HTMLElement,
  point: PendingPagePoint
): boolean {
  const pageEl = scroller.querySelector<HTMLElement>(`[data-pdf-page="${point.page}"]`);
  if (!pageEl) return false;
  scroller.scrollLeft = Math.max(
    0,
    pageEl.offsetLeft + point.xRatio * pageEl.offsetWidth - point.offsetX
  );
  scroller.scrollTop = Math.max(
    0,
    pageEl.offsetTop + point.yRatio * pageEl.offsetHeight - point.offsetY
  );
  return true;
}

/** One pinch gesture, from the first wheel event to the rest that ends it. */
export type PinchZoom = {
  startZoom: number;
  /** How far this gesture has scaled the reader, from 1 at its start. */
  ratio: number;
  /** The fingers, in the page stack's own coordinates: the scale origin. */
  originX: number;
  originY: number;
  /** The fingers, in the scroller's coordinates, to restore the page point. */
  offsetX: number;
  offsetY: number;
  point: PdfPagePoint | null;
  frame: number;
  commitTimer: number;
};
