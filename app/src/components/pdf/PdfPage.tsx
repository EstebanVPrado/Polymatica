import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TextLayer, type PDFDocumentProxy } from 'pdfjs-dist';
import { isBenignPdfError } from './pdfSelection';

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

export function PdfPage({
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
