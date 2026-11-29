import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { modShortcut, SelectionToolbar } from './SelectionToolbar';
import { AddToChatButton } from './AddToChatButton';
import { FavoriteButton } from './FavoriteButton';
import { rememberFileViewPosition, savedFileViewPosition } from '../fileViewScroll';
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ChatSelectionRef, WorkspaceFile } from '@shared/types';

GlobalWorkerOptions.workerSrc = workerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
/** How long the fingers must rest before a pinch is drawn at its new scale. */
const PINCH_COMMIT_MS = 160;

export type PdfChatScope = {
  scope: 'page' | 'document';
  pageNumber: number;
  pageCount: number;
  text: string;
  truncated: boolean;
};

function cleanPdfText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readPageText(pdf: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  let raw = '';
  for (const item of content.items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    raw += item.str;
    raw += 'hasEOL' in item && item.hasEOL ? '\n' : ' ';
  }
  return cleanPdfText(raw);
}

function pdfScopeHeader(name: string, pageNumber: number, pageCount: number): string {
  return `From ${name}, page ${pageNumber} of ${pageCount}:`;
}

async function readPdfForChat(
  pdf: PDFDocumentProxy,
  name: string,
  scope: 'page' | 'document',
  pageNumber: number
): Promise<PdfChatScope> {
  const pageCount = pdf.numPages;
  const page = Math.min(Math.max(pageNumber, 1), pageCount);
  if (scope === 'document') {
    return {
      scope,
      pageNumber: page,
      pageCount,
      truncated: false,
      text: '',
    };
  }

  const body = await readPageText(pdf, page);
  return {
    scope,
    pageNumber: page,
    pageCount,
    truncated: false,
    text: `${pdfScopeHeader(name, page, pageCount)}\n\n${
      body || '(No selectable text on this page.)'
    }`,
  };
}

function scrollAnchor(scroller: HTMLElement): { page: number; ratio: number } | null {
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

function restoreScrollAnchor(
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
function clampZoom(zoom: number): number {
  const bounded = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  return Math.round(bounded * 1000) / 1000;
}

/** A point inside one page, in page fractions, so it survives a zoom. */
type PdfPagePoint = { page: number; xRatio: number; yRatio: number };

/** That page point, with where the fingers sat on the scroller. */
type PendingPagePoint = PdfPagePoint & { offsetX: number; offsetY: number };

/** The page point under the fingers. Read before a pinch scales anything. */
function pagePointAt(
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
function restorePagePoint(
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
type PinchZoom = {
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

function typingOutside(root: HTMLElement | null): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !root || root.contains(active)) return false;
  return (
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLInputElement ||
    active.isContentEditable
  );
}

function sendShortcutLabel(): string {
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

function selectionTarget(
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

function selectionPayload(root: HTMLElement | null): ChatSelectionRef | null {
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

function rectInScroller(rect: DOMRect, scroller: HTMLElement): boolean {
  const bounds = scroller.getBoundingClientRect();
  return (
    rect.bottom > bounds.top + 2 &&
    rect.top < bounds.bottom - 2 &&
    rect.right > bounds.left &&
    rect.left < bounds.right
  );
}

function isBenignPdfError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'RenderingCancelledException' || error.name === 'AbortException')
  );
}

function PdfPageCanvas({
  pdf,
  pageNumber,
  scale,
  width,
  height,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  width: number;
  height: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  /**
   * A zoom lands as a new page box before the bitmap at that scale is drawn.
   * Stretch the page that is on screen to the new box before this frame
   * paints, so the reader sees the old page grow or shrink rather than the
   * white sheet under it.
   */
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const textLayerEl = textRef.current;
    if (!canvas || !textLayerEl) return;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    textLayerEl.style.width = `${width}px`;
    textLayerEl.style.height = `${height}px`;
  }, [width, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const textLayerEl = textRef.current;
    if (!canvas || !textLayerEl) return;

    let cancelled = false;
    const taskHolder: { current: { cancel: () => void } | null } = { current: null };
    const textHolder: { current: TextLayer | null } = { current: null };

    void (async () => {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      const pixelRatio = window.devicePixelRatio || 1;

      // Draw the new scale into a private canvas. The page keeps the bitmap it
      // already shows (stretched by the layout effect above) until this one is
      // finished, so a zoom never blinks through a blank sheet on the way.
      const pending = document.createElement('canvas');
      pending.width = Math.floor(viewport.width * pixelRatio);
      pending.height = Math.floor(viewport.height * pixelRatio);
      if (!pending.width || !pending.height) return;
      const pendingContext = pending.getContext('2d');
      if (!pendingContext) return;

      const task = page.render({
        canvasContext: pendingContext,
        viewport,
        transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
      });
      taskHolder.current = task;
      try {
        await task.promise;
      } catch (error) {
        if (!cancelled && !isBenignPdfError(error)) throw error;
        return;
      }
      if (cancelled) return;

      // Sizing a canvas clears it, so the new size and its bitmap land in one
      // task: the browser paints the finished page, never the cleared canvas.
      canvas.width = pending.width;
      canvas.height = pending.height;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(pending, 0, 0);
      // A page at a high zoom is a large bitmap, so drop the second one now
      // rather than wait for it to be collected.
      pending.width = 0;
      pending.height = 0;

      // The text layer is invisible, but a selection made mid-zoom wants spans
      // that match the page. Build them aside and swap them in when ready.
      const layerHost = document.createElement('div');
      const textLayer = new TextLayer({
        textContentSource: page.streamTextContent({
          includeMarkedContent: true,
          disableNormalization: true,
        }),
        container: layerHost,
        viewport,
      });
      textHolder.current = textLayer;
      await textLayer.render();
      if (cancelled) return;
      textLayerEl.replaceChildren(...layerHost.childNodes);
    })().catch((error: unknown) => {
      if (cancelled || isBenignPdfError(error)) return;
    });

    return () => {
      cancelled = true;
      taskHolder.current?.cancel();
      textHolder.current?.cancel();
    };
  }, [pdf, pageNumber, scale]);

  return (
    <>
      <canvas ref={canvasRef} />
      <div ref={textRef} className="textLayer" />
    </>
  );
}

function PdfPage({
  pdf,
  pageNumber,
  scale,
  width,
  height,
  scroller,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  width: number;
  height: number;
  scroller: HTMLDivElement | null;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(pageNumber <= 2);

  useEffect(() => {
    const el = holderRef.current;
    if (!el || !scroller) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { root: scroller, rootMargin: '900px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [scroller, pageNumber, scale, width, height]);

  return (
    <div
      ref={holderRef}
      data-pdf-page={pageNumber}
      className="pdf-page relative mx-auto bg-white shadow-[0_1px_4px_rgba(0,0,0,0.14)]"
      style={{ width, height, ['--scale-factor' as string]: String(scale) }}
    >
      {visible ? (
        <PdfPageCanvas
          pdf={pdf}
          pageNumber={pageNumber}
          scale={scale}
          width={width}
          height={height}
        />
      ) : null}
    </div>
  );
}

export function PdfViewer({
  file,
  viewKey,
  onSendSelection,
  onSendPdf,
  isFavorite = false,
  onToggleFavorite,
}: {
  file: WorkspaceFile;
  /** Tab identity, so the left and right panes can hold this file apart. */
  viewKey: string;
  onSendSelection: (selection: ChatSelectionRef, options?: { newChat?: boolean }) => void;
  onSendPdf: (payload: PdfChatScope) => void;
  /** Whether this library PDF is a favorite (§3.0). */
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef(onSendSelection);
  const sendPdfRef = useRef(onSendPdf);
  sendRef.current = onSendSelection;
  sendPdfRef.current = onSendPdf;

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const setScrollerEl = useCallback((el: HTMLDivElement | null) => {
    scrollerRef.current = el;
    setScroller(el);
  }, []);
  /** The stack of pages. A pinch scales it until the new zoom is drawn. */
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const pinchRef = useRef<PinchZoom | null>(null);
  /** True while the stack still carries a committed pinch's temporary scale. */
  const pinchScaleRef = useRef(false);
  /** Where the fingers were, so that page point stays under them. */
  const pendingPointRef = useRef<PendingPagePoint | null>(null);

  /** Draw the live gesture's scale on the page stack, or drop it when it ended. */
  const paintPinchScale = useCallback(() => {
    const stack = pagesRef.current;
    if (!stack) return;
    const pinch = pinchRef.current;
    if (!pinch) {
      stack.style.transform = '';
      stack.style.transformOrigin = '';
      return;
    }
    stack.style.transformOrigin = `${pinch.originX}px ${pinch.originY}px`;
    stack.style.transform = `scale(${pinch.ratio})`;
  }, []);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [pageLayout, setPageLayout] = useState<{
    scale: number;
    boxes: Array<{ width: number; height: number }>;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [menu, setMenu] = useState<{
    left: number;
    top: number;
    bottom: number;
    text: string;
    selection: ChatSelectionRef;
  } | null>(null);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menu != null;
  const selectingRef = useRef(false);
  const engagedRef = useRef(false);
  const busyRef = useRef(false);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  pdfRef.current = pdf;
  const pageRef = useRef(currentPage);
  pageRef.current = currentPage;
  const sendScopeRef = useRef<(scope: 'page' | 'document') => void>(() => {});
  const scrollAnchorRef = useRef<{ page: number; ratio: number } | null>(null);

  const shortcut = sendShortcutLabel();
  const scale = fitScale == null ? 0 : fitScale * zoom;

  const sendScope = (scope: 'page' | 'document') => {
    const doc = pdfRef.current;
    if (!doc || busyRef.current) return;
    if (scroller) {
      const anchor = scrollAnchor(scroller);
      if (anchor) scrollAnchorRef.current = anchor;
    }
    busyRef.current = true;
    const pageNumber = pageRef.current;
    const name = file.name;
    void readPdfForChat(doc, name, scope, pageNumber)
      .then((payload) => {
        if (!pdfRef.current) return;
        sendPdfRef.current(payload);
      })
      .catch(() => {})
      .finally(() => {
        busyRef.current = false;
      });
  };
  sendScopeRef.current = sendScope;

  /**
   * §3.4: this tab starts where it left off, or where the file last was. The
   * anchor is stored again when the tab goes away, so opening the file in a
   * new tab returns to that page.
   */
  useLayoutEffect(() => {
    const saved = savedFileViewPosition(viewKey, file.id);
    scrollAnchorRef.current =
      saved?.kind === 'page' ? { page: saved.page, ratio: saved.ratio } : null;
    return () => {
      const el = scrollerRef.current;
      const anchor = (el ? scrollAnchor(el) : null) ?? scrollAnchorRef.current;
      if (anchor) {
        rememberFileViewPosition(viewKey, file.id, {
          kind: 'page',
          page: anchor.page,
          ratio: anchor.ratio,
        });
      }
    };
  }, [viewKey, file.id]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    setPdf(null);
    setError(null);
    setFitScale(null);
    setPageLayout(null);
    setCurrentPage(1);
    setMenu(null);

    if (!window.daedalus?.readFileBytes) {
      setError('Restart Polymatica to open this PDF.');
      return;
    }

    void (async () => {
      try {
        const raw = await window.daedalus.readFileBytes(file.id);
        if (cancelled) return;
        const data = raw instanceof Uint8Array ? new Uint8Array(raw) : new Uint8Array(raw);
        const task = getDocument({ data, useSystemFonts: true });
        loadingTask = task;
        const doc = await task.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        setPdf(doc);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'PasswordException') {
          setError('This PDF is password protected.');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not open this PDF.');
      }
    })();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [file.id]);

  useEffect(() => {
    if (!pdf || !scroller) return;
    let cancelled = false;
    const measure = () => {
      void pdf.getPage(1).then((page) => {
        if (cancelled) return;
        const width = page.getViewport({ scale: 1 }).width || 1;
        const available = Math.max(scroller.clientWidth - 48, 240);
        const next = Math.round((available / width) * 1000) / 1000;
        const anchor = scrollAnchor(scroller);
        if (anchor) scrollAnchorRef.current = anchor;
        setFitScale((prev) => (prev !== null && Math.abs(prev - next) < 0.01 ? prev : next));
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [pdf, scroller]);

  useEffect(() => {
    if (!pdf || scale <= 0) return;
    let cancelled = false;
    void (async () => {
      const next: Array<{ width: number; height: number }> = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        next.push({ width: viewport.width, height: viewport.height });
      }
      if (!cancelled) setPageLayout({ scale, boxes: next });
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, scale]);

  useEffect(() => {
    if (!scroller) return;
    const updatePage = () => {
      const pages = scroller.querySelectorAll<HTMLElement>('[data-pdf-page]');
      const edge = scroller.scrollTop + 64;
      let page = 1;
      pages.forEach((el) => {
        if (el.offsetTop <= edge) page = Number(el.dataset.pdfPage) || page;
      });
      setCurrentPage(page);
    };
    const onScroll = (event: Event) => {
      if (event.isTrusted) {
        const anchor = scrollAnchor(scroller);
        if (anchor) {
          scrollAnchorRef.current = anchor;
          rememberFileViewPosition(viewKey, file.id, {
            kind: 'page',
            page: anchor.page,
            ratio: anchor.ratio,
          });
        }
      }
      updatePage();
    };
    updatePage();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [scroller, pageLayout, viewKey, file.id]);

  /**
   * §3.4: two fingers on the trackpad zoom the open PDF. Chromium reports a
   * pinch as a wheel event with ctrlKey set. The page stack is scaled where it
   * is while the fingers move, so the zoom follows the gesture without drawing
   * every page again on each frame; the new zoom is committed, and the pages
   * drawn at it, once the fingers rest.
   */
  useEffect(() => {
    if (!scroller) return;

    const commitPinch = () => {
      const pinch = pinchRef.current;
      if (!pinch) return;
      pinchRef.current = null;
      if (pinch.frame) cancelAnimationFrame(pinch.frame);
      const nextZoom = clampZoom(pinch.startZoom * pinch.ratio);
      const anchor = scrollAnchor(scroller);
      if (anchor) {
        scrollAnchorRef.current = anchor;
        rememberFileViewPosition(viewKey, file.id, {
          kind: 'page',
          page: anchor.page,
          ratio: anchor.ratio,
        });
      }
      if (Math.abs(nextZoom - pinch.startZoom) < 0.001) {
        pendingPointRef.current = null;
        paintPinchScale();
        return;
      }
      // The stack keeps this scale until the pages are laid out at the new
      // zoom, so the reader never snaps back for a frame on its way there.
      pinchScaleRef.current = true;
      pendingPointRef.current = pinch.point
        ? { ...pinch.point, offsetX: pinch.offsetX, offsetY: pinch.offsetY }
        : null;
      setZoom(nextZoom);
    };

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16;
      if (!delta) return;
      // Keep Chromium's own page zoom out of it; this pinch zooms the file.
      event.preventDefault();
      const stack = pagesRef.current;
      if (!stack) return;

      let pinch = pinchRef.current;
      if (!pinch) {
        if (pinchScaleRef.current) {
          pinchScaleRef.current = false;
          paintPinchScale();
        }
        const stackRect = stack.getBoundingClientRect();
        const bounds = scroller.getBoundingClientRect();
        pinch = {
          startZoom: zoomRef.current,
          ratio: 1,
          originX: event.clientX - stackRect.left,
          originY: event.clientY - stackRect.top,
          offsetX: event.clientX - bounds.left,
          offsetY: event.clientY - bounds.top,
          point: pagePointAt(scroller, event.clientX, event.clientY),
          frame: 0,
          commitTimer: 0,
        };
        pinchRef.current = pinch;
      }
      const lowest = MIN_ZOOM / pinch.startZoom;
      const highest = MAX_ZOOM / pinch.startZoom;
      pinch.ratio = Math.min(
        highest,
        Math.max(lowest, pinch.ratio * Math.exp(-delta * 0.01))
      );
      if (!pinch.frame) {
        pinch.frame = requestAnimationFrame(() => {
          const live = pinchRef.current;
          if (live) live.frame = 0;
          paintPinchScale();
        });
      }
      window.clearTimeout(pinch.commitTimer);
      pinch.commitTimer = window.setTimeout(commitPinch, PINCH_COMMIT_MS);
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      scroller.removeEventListener('wheel', onWheel);
      const pinch = pinchRef.current;
      if (!pinch) return;
      window.clearTimeout(pinch.commitTimer);
      if (pinch.frame) cancelAnimationFrame(pinch.frame);
      pinchRef.current = null;
    };
  }, [scroller, viewKey, file.id, paintPinchScale]);

  useLayoutEffect(() => {
    if (!scroller || !pageLayout) return;
    // A committed pinch is drawn at its new scale: drop the temporary one
    // before this frame paints, so the zoom does not bounce on the way.
    if (pinchScaleRef.current) {
      pinchScaleRef.current = false;
      paintPinchScale();
    }
    const pendingPoint = pendingPointRef.current;
    if (pendingPoint) {
      pendingPointRef.current = null;
      if (restorePagePoint(scroller, pendingPoint)) {
        const anchor = scrollAnchor(scroller);
        if (anchor) {
          scrollAnchorRef.current = anchor;
          rememberFileViewPosition(viewKey, file.id, {
            kind: 'page',
            page: anchor.page,
            ratio: anchor.ratio,
          });
        }
        return;
      }
    }
    const anchor = scrollAnchorRef.current;
    if (!anchor) return;
    restoreScrollAnchor(scroller, anchor);
  }, [scroller, pageLayout, paintPinchScale, viewKey, file.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.shiftKey || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      const selection = selectionPayload(rootRef.current);
      if (selection) {
        event.preventDefault();
        event.stopImmediatePropagation();
        window.getSelection()?.removeAllRanges();
        setMenu(null);
        sendRef.current(selection, { newChat: true });
        return;
      }
      if (!engagedRef.current || typingOutside(rootRef.current) || busyRef.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      sendScopeRef.current('document');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const showFromSelection = () => {
      const hit = selectionTarget(root);
      const selection = hit ? selectionPayload(root) : null;
      const next =
        hit && selection && scroller && rectInScroller(hit.rect, scroller)
          ? {
              left: Math.round(hit.rect.left),
              top: Math.round(hit.rect.top),
              bottom: Math.round(hit.bounds.bottom),
              text: hit.text,
              selection,
            }
          : null;
      setMenu((current) => {
        if (!next && !current) return current;
        if (
          next &&
          current &&
          next.left === current.left &&
          next.top === current.top &&
          next.bottom === current.bottom &&
          next.text === current.text
        ) {
          return current;
        }
        return next;
      });
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const root = rootRef.current;
      engagedRef.current = Boolean(root && root.contains(target));
      if (target instanceof Element && target.closest('[data-selection-toolbar]')) return;
      const host = target instanceof Element ? target : target.parentElement;
      const inText = Boolean(host?.closest('.textLayer') && root?.contains(host));
      if (inText) {
        selectingRef.current = true;
        setMenu(null);
        return;
      }
      selectingRef.current = false;
      setMenu(null);
    };

    const onPointerUp = () => {
      if (!selectingRef.current) return;
      selectingRef.current = false;
      requestAnimationFrame(showFromSelection);
    };

    const onSelectionChange = () => {
      if (selectingRef.current) return;
      showFromSelection();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!menuOpenRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      window.getSelection()?.removeAllRanges();
      setMenu(null);
    };

    const onScroll = () => {
      if (selectingRef.current) return;
      showFromSelection();
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      scroller?.removeEventListener('scroll', onScroll);
    };
  }, [scroller]);

  const scrollToPage = (pageNumber: number) => {
    if (!scroller) return;
    const el = scroller.querySelector<HTMLElement>(`[data-pdf-page="${pageNumber}"]`);
    if (!el) return;
    // The page buttons move the reader without a trusted scroll, so the spot
    // is recorded here, for this tab and for the file (§3.4).
    scrollAnchorRef.current = { page: pageNumber, ratio: 0 };
    rememberFileViewPosition(viewKey, file.id, { kind: 'page', page: pageNumber, ratio: 0 });
    scroller.scrollTo({ top: Math.max(0, el.offsetTop - 16) });
  };

  const pageCount = pdf?.numPages ?? 0;

  return (
    <div ref={rootRef} className="pdf-viewer flex h-full min-h-0 flex-col bg-white select-text">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-6 py-3">
        <div className="truncate text-sm font-medium text-zinc-900">{file.name}</div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleFavorite ? (
            <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
          ) : null}
          <AddToChatButton onClick={() => sendScopeRef.current('document')} disabled={!pdf} />
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-zinc-200 px-3 py-1.5">
        <button
          type="button"
          aria-label="Previous page"
          disabled={currentPage <= 1}
          onClick={() => scrollToPage(currentPage - 1)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <div className="min-w-[4.5rem] text-center text-[12px] tabular-nums text-zinc-600">
          {pageCount > 0 ? `${currentPage} / ${pageCount}` : '—'}
        </div>
        <button
          type="button"
          aria-label="Next page"
          disabled={pageCount === 0 || currentPage >= pageCount}
          onClick={() => scrollToPage(currentPage + 1)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <ChevronDown className="h-4 w-4" />
        </button>

        <div className="mx-1 h-4 w-px bg-zinc-200" />

        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => setZoom((value) => Math.max(MIN_ZOOM, Math.round((value - 0.25) * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="min-w-[3.25rem] rounded-md px-1.5 py-1 text-center text-[12px] tabular-nums text-zinc-600 hover:bg-zinc-100 cursor-pointer"
          title="Fit width"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoom((value) => Math.min(MAX_ZOOM, Math.round((value + 0.25) * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div ref={setScrollerEl} className="relative min-h-0 flex-1 overflow-auto bg-zinc-100">
        {error && <p className="px-6 py-8 text-sm text-zinc-500">{error}</p>}
        {!error && !pdf && <p className="px-6 py-8 text-sm text-zinc-400">Opening PDF…</p>}
        {pdf && pageLayout && pageLayout.boxes.length === pdf.numPages && (
          <div ref={pagesRef} className="flex flex-col gap-4 px-6 py-5">
            {pageLayout.boxes.map((box, index) => (
              <PdfPage
                key={`${file.id}-${index + 1}`}
                pdf={pdf}
                pageNumber={index + 1}
                scale={pageLayout.scale}
                width={box.width}
                height={box.height}
                scroller={scroller}
              />
            ))}
          </div>
        )}
      </div>

      {menu && (
        <SelectionToolbar
          anchor={{ left: menu.left, top: menu.top, bottom: menu.bottom }}
          actions={[
            {
              label: 'Add to Chat',
              shortcut,
              onClick: () => {
                const selection = menu.selection;
                window.getSelection()?.removeAllRanges();
                setMenu(null);
                sendRef.current(selection);
              },
            },
          ]}
        />
      )}
    </div>
  );
}
