import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { WorkspaceFile } from '@shared/types';

GlobalWorkerOptions.workerSrc = workerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function sendShortcutLabel(): string {
  const platform = window.daedalus?.platform ?? navigator.platform;
  return /mac|darwin/i.test(platform) ? '⌘L' : 'Ctrl+L';
}

function cleanSelection(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const ADD_TO_CHAT_WIDTH = 188;
const ADD_TO_CHAT_HEIGHT = 36;
const ADD_TO_CHAT_GAP = 6;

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

function selectionWithin(root: HTMLElement | null): string {
  return selectionTarget(root)?.text ?? '';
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

function placeAddToChat(
  rect: DOMRect,
  bounds: DOMRect,
  text: string
): { x: number; y: number; text: string } {
  let x = rect.left;
  let y = rect.top - ADD_TO_CHAT_HEIGHT - ADD_TO_CHAT_GAP;
  if (y < 8) y = bounds.bottom + ADD_TO_CHAT_GAP;
  x = Math.round(Math.max(8, Math.min(x, window.innerWidth - ADD_TO_CHAT_WIDTH - 8)));
  y = Math.round(Math.max(8, Math.min(y, window.innerHeight - ADD_TO_CHAT_HEIGHT - 8)));
  return { x, y, text };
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
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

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
      const context = canvas.getContext('2d');
      if (!context) return;
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      textLayerEl.replaceChildren();
      textLayerEl.style.width = `${viewport.width}px`;
      textLayerEl.style.height = `${viewport.height}px`;

      const task = page.render({
        canvasContext: context,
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

      const textLayer = new TextLayer({
        textContentSource: page.streamTextContent({
          includeMarkedContent: true,
          disableNormalization: true,
        }),
        container: textLayerEl,
        viewport,
      });
      textHolder.current = textLayer;
      await textLayer.render();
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
      {visible ? <PdfPageCanvas pdf={pdf} pageNumber={pageNumber} scale={scale} /> : null}
    </div>
  );
}

export function PdfViewer({
  file,
  onSendSelection,
}: {
  file: WorkspaceFile;
  onSendSelection: (text: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef(onSendSelection);
  sendRef.current = onSendSelection;

  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pageLayout, setPageLayout] = useState<{
    scale: number;
    boxes: Array<{ width: number; height: number }>;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectable, setSelectable] = useState<boolean | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; text: string } | null>(null);
  const selectingRef = useRef(false);

  const shortcut = sendShortcutLabel();
  const scale = fitScale == null ? 0 : fitScale * zoom;

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    setPdf(null);
    setError(null);
    setFitScale(null);
    setPageLayout(null);
    setCurrentPage(1);
    setSelectable(null);
    setMenu(null);

    if (!window.daedalus?.readFileBytes) {
      setError('Restart Polymatica AI to open this PDF.');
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
    if (!pdf) return;
    let cancelled = false;
    void (async () => {
      const limit = Math.min(pdf.numPages, 12);
      for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const content = await page.getTextContent();
        if (cancelled) return;
        const found = content.items.some(
          (item) => 'str' in item && item.str.trim().length > 0
        );
        if (found) {
          setSelectable(true);
          return;
        }
      }
      if (!cancelled) setSelectable(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf]);

  useEffect(() => {
    if (!scroller) return;
    const update = () => {
      const pages = scroller.querySelectorAll<HTMLElement>('[data-pdf-page]');
      const edge = scroller.scrollTop + 64;
      let page = 1;
      pages.forEach((el) => {
        if (el.offsetTop <= edge) page = Number(el.dataset.pdfPage) || page;
      });
      setCurrentPage(page);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, [scroller, pageLayout]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.shiftKey || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      const text = selectionWithin(rootRef.current);
      if (!text) return;
      event.preventDefault();
      event.stopPropagation();
      window.getSelection()?.removeAllRanges();
      setMenu(null);
      sendRef.current(text);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const showFromSelection = () => {
      const hit = selectionTarget(root);
      const next =
        hit && scroller && rectInScroller(hit.rect, scroller)
          ? placeAddToChat(hit.rect, hit.bounds, hit.text)
          : null;
      setMenu((current) => {
        if (!next && !current) return current;
        if (
          next &&
          current &&
          next.x === current.x &&
          next.y === current.y &&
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
      if (menuRef.current?.contains(target)) return;
      const host = target instanceof Element ? target : target.parentElement;
      const inText = Boolean(host?.closest('.textLayer') && root.contains(host));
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
      if (event.key !== 'Escape' || !menuRef.current) return;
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
    scroller.scrollTo({ top: Math.max(0, el.offsetTop - 16) });
  };

  const pageCount = pdf?.numPages ?? 0;

  return (
    <div ref={rootRef} className="pdf-viewer flex h-full min-h-0 flex-col bg-white select-text">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-6 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-900">{file.name}</div>
          <div className="truncate text-[11px] text-zinc-400" title={file.localPath}>
            {file.localPath}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void window.daedalus.revealFile(file.id)}
          className="shrink-0 rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] text-zinc-700 hover:bg-zinc-50 cursor-pointer"
        >
          Show in Finder
        </button>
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

        <div className="ml-auto min-w-0 truncate pl-3 text-[11px] text-zinc-400">
          {selectable === false
            ? 'This PDF has no selectable text.'
            : `Highlight text, then Add to Chat or ${shortcut}`}
        </div>
      </div>

      <div ref={setScroller} className="relative min-h-0 flex-1 overflow-auto bg-zinc-100">
        {error && <p className="px-6 py-8 text-sm text-zinc-500">{error}</p>}
        {!error && !pdf && <p className="px-6 py-8 text-sm text-zinc-400">Opening PDF…</p>}
        {pdf && pageLayout && pageLayout.boxes.length === pdf.numPages && (
          <div className="flex flex-col gap-4 px-6 py-5">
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

      {menu &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[80]"
            style={{ left: menu.x, top: menu.y }}
          >
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2 py-1 text-[13px] font-medium text-zinc-800 shadow-[0_2px_6px_-1px_rgba(0,0,0,0.07),0_1px_2px_-1px_rgba(0,0,0,0.05)] hover:border-zinc-300 hover:bg-zinc-50 cursor-pointer"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                const text = menu.text;
                window.getSelection()?.removeAllRanges();
                setMenu(null);
                sendRef.current(text);
              }}
            >
              <span className="whitespace-nowrap">Add to Chat</span>
              <kbd className="inline-flex items-center rounded border border-zinc-200/80 bg-zinc-100 px-1 py-0.5 font-sans text-[11px] font-medium leading-none text-zinc-400">
                {shortcut}
              </kbd>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
