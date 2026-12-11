import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { PdfComment, PdfCommentAnchor } from '@shared/types';
import { CommentCard, CommentComposer, useNow } from '../../noteEditor/NoteComments';
import { rangeForAnchor } from './pdfCommentAnchors';

const COMPOSER_KEY = '__pdf_composer__';
const HIGHLIGHT = 'polymatica-pdf-comment';
const DRAFT_HIGHLIGHT = 'polymatica-pdf-comment-draft';

export type PdfCommentComposerState =
  | { mode: 'create'; anchor: PdfCommentAnchor }
  | { mode: 'edit'; comment: PdfComment }
  | null;

type HighlightApi = {
  Highlight: new (...ranges: Range[]) => object;
  highlights: {
    set(name: string, highlight: object): void;
    delete(name: string): void;
  };
};

function highlightApi(): HighlightApi | null {
  // `Highlight` is a global constructor, but the registry is `CSS.highlights`.
  const g = globalThis as unknown as {
    Highlight?: new (...ranges: Range[]) => object;
    CSS?: { highlights?: HighlightApi['highlights'] };
  };
  if (typeof g.Highlight !== 'function' || !g.CSS?.highlights) return null;
  return { Highlight: g.Highlight, highlights: g.CSS.highlights };
}

/**
 * Every mounted reader contributes its ranges here, because the highlight
 * registry is global. Two panes can show a PDF with comments at once, so one
 * instance must not replace the other's highlights.
 */
const highlightRanges = new Map<string, { comments: Range[]; draft: Range | null }>();
let highlightInstanceSeq = 0;

function syncHighlights() {
  const api = highlightApi();
  if (!api) return;
  const comments: Range[] = [];
  const drafts: Range[] = [];
  for (const entry of highlightRanges.values()) {
    comments.push(...entry.comments);
    if (entry.draft) drafts.push(entry.draft);
  }
  api.highlights.set(HIGHLIGHT, new api.Highlight(...comments));
  if (drafts.length) api.highlights.set(DRAFT_HIGHLIGHT, new api.Highlight(...drafts));
  else api.highlights.delete(DRAFT_HIGHLIGHT);
}

/**
 * Floating comment cards on the PDF. Each card sits at the height of its
 * highlighted text, on the right side of the reading pane, and takes no layout
 * width from the page.
 */
export function PdfCommentsOverlay({
  scrollerRef,
  comments,
  composer,
  onSubmit,
  onCancel,
  onEdit,
  onDelete,
  onToggleResolved,
  onReact,
}: {
  scrollerRef: RefObject<HTMLDivElement | null>;
  comments: PdfComment[];
  composer: PdfCommentComposerState;
  onSubmit: (text: string) => void;
  onCancel: () => void;
  onEdit: (comment: PdfComment) => void;
  onDelete: (comment: PdfComment) => void;
  onToggleResolved: (comment: PdfComment) => void;
  onReact: (comment: PdfComment, emoji: string) => void;
}) {
  const now = useNow();
  const overlayRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef('');
  if (!instanceRef.current) {
    highlightInstanceSeq += 1;
    instanceRef.current = `pdf-comments-${highlightInstanceSeq}`;
  }
  const composerTarget = composer
    ? composer.mode === 'edit'
      ? composer.comment
      : composer.anchor
    : null;

  const position = useCallback(() => {
    const overlay = overlayRef.current;
    const scroller = scrollerRef.current;
    if (!overlay) return;
    const rootRect = overlay.getBoundingClientRect();
    const width = Math.round(Math.min(320, Math.max(220, rootRect.width - 32)));
    const left = Math.round(rootRect.width - width - 16);
    const wrapperFor = (key: string) =>
      overlay.querySelector<HTMLDivElement>(
        `[data-pdf-comment-wrapper="${CSS.escape(key)}"]`
      );

    const place = (key: string, target: PdfComment | PdfCommentAnchor | null) => {
      const el = wrapperFor(key);
      if (!el || !target) return null;
      const rect = rangeForAnchor(scroller, target)?.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        el.style.display = 'none';
        return null;
      }
      el.style.left = `${left}px`;
      el.style.width = `${width}px`;
      const visible = rect.bottom > rootRect.top + 2 && rect.top < rootRect.bottom - 2;
      return { el, top: rect.top - rootRect.top, visible };
    };

    const items = comments
      .map((comment) => place(comment.id, comment))
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((first, second) => first.top - second.top);
    const composerItem = composer ? place(COMPOSER_KEY, composerTarget) : null;
    if (composerItem?.visible) items.push(composerItem);
    items.sort((first, second) => first.top - second.top);

    let cursor = -Infinity;
    for (const item of items) {
      if (!item.visible) {
        item.el.style.display = 'none';
        continue;
      }
      item.el.style.display = '';
      const height = item.el.offsetHeight;
      const top = Math.max(item.top, cursor);
      item.el.style.top = `${Math.round(top)}px`;
      cursor = top + height + 8;
    }

    if (composer && (!composerItem || !composerItem.visible)) {
      const el = composerItem?.el ?? wrapperFor(COMPOSER_KEY);
      if (el) {
        el.style.display = '';
        const height = el.offsetHeight;
        el.style.left = `${left}px`;
        el.style.width = `${width}px`;
        el.style.top = `${Math.round(Math.max(0, rootRect.height - height - 16))}px`;
      }
    }
  }, [comments, composer, composerTarget, scrollerRef]);

  const paint = useCallback(() => {
    const scroller = scrollerRef.current;
    const ranges: Range[] = [];
    for (const comment of comments) {
      const range = rangeForAnchor(scroller, comment);
      if (range) ranges.push(range);
    }
    const draft = composerTarget ? rangeForAnchor(scroller, composerTarget) : null;
    highlightRanges.set(instanceRef.current, { comments: ranges, draft });
    syncHighlights();
  }, [comments, composerTarget, scrollerRef]);

  useLayoutEffect(() => {
    position();
    paint();
  });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        position();
        paint();
      });
    };
    const observer = new MutationObserver(schedule);
    observer.observe(scroller, { childList: true, subtree: true, characterData: true });
    scroller.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [paint, position, scrollerRef]);

  useEffect(() => {
    const instance = instanceRef.current;
    return () => {
      highlightRanges.delete(instance);
      syncHighlights();
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      aria-label="PDF comments"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {comments.map((comment) => (
        <div
          key={comment.id}
          data-pdf-comment-wrapper={comment.id}
          className="pointer-events-auto absolute"
        >
          <CommentCard
            comment={comment}
            now={now}
            focused={false}
            onEdit={() => onEdit(comment)}
            onDelete={() => onDelete(comment)}
            onToggleResolved={() => onToggleResolved(comment)}
            onReact={(emoji) => onReact(comment, emoji)}
          />
        </div>
      ))}
      {composer ? (
        <div
          data-pdf-comment-wrapper={COMPOSER_KEY}
          className="pointer-events-auto absolute"
        >
          <CommentComposer
            key={
              composer.mode === 'edit'
                ? `edit:${composer.comment.id}`
                : `draft:${composer.anchor.page}:${composer.anchor.start}:${composer.anchor.occurrence}`
            }
            initialText={composer.mode === 'edit' ? composer.comment.text : ''}
            onSubmit={onSubmit}
            onCancel={onCancel}
          />
        </div>
      ) : null}
    </div>
  );
}
