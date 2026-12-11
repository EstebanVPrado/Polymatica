import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Loader2, Minus, Plus } from 'lucide-react';
import { modShortcut, SelectionToolbar } from './SelectionToolbar';
import { CanvasHeaderActions } from './canvasHeaderActions';
import { FolderPickerDialog } from './FolderPickerDialog';
import { rememberFileViewPosition, savedFileViewPosition } from '../fileViewScroll';
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ChatSelectionRef, PdfComment, PdfCommentAnchor, WorkspaceFile } from '@shared/types';
import { isTemporaryFileId } from '@shared/types';

GlobalWorkerOptions.workerSrc = workerUrl;
import { PdfPage } from './pdf/PdfPage';
import {
  selectionPayload,
  selectionTarget,
  rectInScroller,
  sendShortcutLabel,
  typingOutside,
} from './pdf/pdfSelection';
import { readPdfForChat, type PdfChatScope } from './pdf/pdfText';
import { pdfCommentAnchorFromSelection } from './pdf/pdfCommentAnchors';
import { PdfCommentsOverlay, type PdfCommentComposerState } from './pdf/PdfComments';
import {
  clampZoom,
  MAX_ZOOM,
  MIN_ZOOM,
  pagePointAt,
  PINCH_COMMIT_MS,
  restorePagePoint,
  restoreScrollAnchor,
  scrollAnchor,
  type PendingPagePoint,
  type PinchZoom,
} from './pdf/pdfViewport';

export type { PdfChatScope } from './pdf/pdfText';

/** Stable empty list, so a PDF without comments does not churn the overlay. */
const EMPTY_PDF_COMMENTS: PdfComment[] = [];

function newPdfCommentId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `pdf-comment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function PdfViewer({
  file,
  viewKey,
  files = [],
  onCreateFolder,
  onSaveTempPdf,
  onSendSelection,
  onSendPdf,
  isFavorite = false,
  onToggleFavorite,
  userName = '',
  onUpdateComments,
}: {
  file: WorkspaceFile;
  /** Tab identity, so the left and right panes can hold this file apart. */
  viewKey: string;
  /** The library, for the temp PDF's folder picker. */
  files?: WorkspaceFile[];
  onCreateFolder?: (name: string, parent: string) => Promise<string | null>;
  /** Saves a temp PDF into a `files/…` folder. Rejects with a message on failure. */
  onSaveTempPdf?: (file: WorkspaceFile, folder: string) => Promise<WorkspaceFile>;
  onSendSelection: (selection: ChatSelectionRef, options?: { newChat?: boolean }) => void;
  onSendPdf: (payload: PdfChatScope) => void;
  /** Whether this library PDF is a favorite (§3.0). */
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  /** The user name from Settings, used as a new comment’s author. */
  userName?: string;
  /** Save this library PDF’s comments after the user adds, edits, or removes one. */
  onUpdateComments?: (fileId: string, comments: PdfComment[]) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{
    kind: 'saving' | 'saved' | 'error';
    text: string;
  } | null>(null);
  const saving = saveStatus?.kind === 'saving';
  const comments = file.pdfComments ?? EMPTY_PDF_COMMENTS;
  const [commentComposer, setCommentComposer] = useState<PdfCommentComposerState>(null);
  const canComment = !isTemporaryFileId(file.id) && Boolean(onUpdateComments);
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

    if (!window.polymatica?.readFileBytes) {
      setError('Restart Polymatica to open this PDF.');
      return;
    }

    void (async () => {
      try {
        const raw = await window.polymatica.readFileBytes(file.id);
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
  const canDownload = isTemporaryFileId(file.id) && Boolean(onSaveTempPdf);

  const saveToFolder = (folder: string) => {
    setPickerOpen(false);
    if (!onSaveTempPdf) return;
    setSaveStatus({ kind: 'saving', text: 'Saving…' });
    void onSaveTempPdf(file, folder).then(
      () => setSaveStatus({ kind: 'saved', text: `Saved to ${folder}/` }),
      (error) =>
        setSaveStatus({
          kind: 'error',
          text: error instanceof Error ? error.message : 'The PDF could not be saved.',
        })
    );
  };

  const updateComments = (next: PdfComment[]) => {
    onUpdateComments?.(file.id, next);
  };

  const patchComment = (id: string, patch: Partial<PdfComment>) => {
    updateComments(
      comments.map((comment) => (comment.id === id ? { ...comment, ...patch } : comment))
    );
  };

  const startComment = useCallback((anchor: PdfCommentAnchor) => {
    setCommentComposer({ mode: 'create', anchor });
  }, []);

  const submitComment = (text: string) => {
    const value = text.trim();
    if (!value || !commentComposer) return;
    if (commentComposer.mode === 'edit') {
      patchComment(commentComposer.comment.id, { text: value });
    } else {
      const comment: PdfComment = {
        id: newPdfCommentId(),
        author: userName.trim() || 'You',
        text: value,
        createdAt: Date.now(),
        ...commentComposer.anchor,
      };
      updateComments([...comments, comment]);
    }
    setCommentComposer(null);
  };

  const deleteComment = (comment: PdfComment) => {
    updateComments(comments.filter((item) => item.id !== comment.id));
    if (commentComposer?.mode === 'edit' && commentComposer.comment.id === comment.id) {
      setCommentComposer(null);
    }
  };

  const toggleReaction = (comment: PdfComment, emoji: string) => {
    const current = comment.reactions ?? [];
    const next = current.includes(emoji)
      ? current.filter((item) => item !== emoji)
      : [...current, emoji];
    patchComment(comment.id, { reactions: next });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
      if (event.key.toLowerCase() !== 'm') return;
      if (!canComment || typingOutside(rootRef.current)) return;
      const anchor = pdfCommentAnchorFromSelection(rootRef.current);
      if (!anchor) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.getSelection()?.removeAllRanges();
      setMenu(null);
      startComment(anchor);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [canComment, startComment]);

  return (
    <div ref={rootRef} className="pdf-viewer flex h-full min-h-0 flex-col bg-transparent select-text">
      <div className="liquid-glass-chrome flex items-center justify-between gap-3 px-4 py-1.5">
        <div className="truncate text-sm font-medium text-zinc-900">{file.name}</div>
        <CanvasHeaderActions
          leading={
            canDownload ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                disabled={saving}
                aria-label="Download to Files"
                title="Download to Files"
                className="inline-flex shrink-0 cursor-pointer items-center rounded-md p-1 text-zinc-400 transition-colors hover:bg-white/60 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 disabled:cursor-default disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
              </button>
            ) : undefined
          }
          favorite={
            onToggleFavorite
              ? { isFavorite, onToggle: onToggleFavorite, surface: 'glass' }
              : undefined
          }
          addToChat={{
            onClick: () => sendScopeRef.current('document'),
            disabled: !pdf,
          }}
        />
      </div>

      <div className="liquid-glass-chrome flex items-center gap-2 px-3 py-1.5">
        <button
          type="button"
          aria-label="Previous page"
          disabled={currentPage <= 1}
          onClick={() => scrollToPage(currentPage - 1)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-white/60 disabled:opacity-30 cursor-pointer disabled:cursor-default"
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
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-white/60 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <ChevronDown className="h-4 w-4" />
        </button>

        <div className="mx-1 h-4 w-px bg-white/60" />

        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => setZoom((value) => Math.max(MIN_ZOOM, Math.round((value - 0.25) * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-white/60 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="min-w-[3.25rem] rounded-md px-1.5 py-1 text-center text-[12px] tabular-nums text-zinc-600 hover:bg-white/60 cursor-pointer"
          title="Fit width"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoom((value) => Math.min(MAX_ZOOM, Math.round((value + 0.25) * 100) / 100))}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-white/60 disabled:opacity-30 cursor-pointer disabled:cursor-default"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {saveStatus ? (
        <p
          role="status"
          aria-live="polite"
          className={`px-4 py-1 text-[11px] ${
            saveStatus.kind === 'error' ? 'text-rose-600' : 'text-zinc-500'
          }`}
        >
          {saveStatus.text}
        </p>
      ) : null}

      <div className="relative min-h-0 flex-1">
        <div ref={setScrollerEl} className="relative h-full overflow-auto bg-zinc-100/75">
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

        {canComment && (comments.length > 0 || commentComposer) ? (
          <PdfCommentsOverlay
            scrollerRef={scrollerRef}
            comments={comments}
            composer={commentComposer}
            onSubmit={submitComment}
            onCancel={() => setCommentComposer(null)}
            onEdit={(comment) => setCommentComposer({ mode: 'edit', comment })}
            onDelete={deleteComment}
            onToggleResolved={(comment) =>
              patchComment(comment.id, { resolved: !comment.resolved })
            }
            onReact={toggleReaction}
          />
        ) : null}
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
            ...(canComment
              ? [
                  {
                    label: 'Comment',
                    shortcut: modShortcut('⇧M'),
                    onClick: () => {
                      const anchor = pdfCommentAnchorFromSelection(rootRef.current);
                      window.getSelection()?.removeAllRanges();
                      setMenu(null);
                      if (anchor) startComment(anchor);
                    },
                  },
                ]
              : []),
          ]}
        />
      )}

      {pickerOpen && canDownload ? (
        <FolderPickerDialog
          title="Download PDF"
          files={files}
          confirmLabel="Download"
          onCancel={() => setPickerOpen(false)}
          onChoose={saveToFolder}
          onCreateFolder={onCreateFolder}
        />
      ) : null}
    </div>
  );
}

