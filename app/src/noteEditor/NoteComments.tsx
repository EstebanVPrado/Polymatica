import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { ArrowUp, Check, MoreHorizontal, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import type { CommentAnchor, NoteComment } from '@shared/types';
import {
  MENU_DANGER_CLASS,
  MENU_ITEM_CLASS,
  MENU_PANEL_CLASS,
} from '../components/solidChrome';
import { DRAFT_COMMENT_ID } from './commentHighlightPlugin';

const REACTIONS = ['👍', '❤️', '🎉', '😄'];

/** The fields a comment card reads. Note and PDF comments both provide them. */
export type CommentView = {
  id: string;
  author: string;
  text: string;
  createdAt: number;
  resolved?: boolean;
  reactions?: string[];
};

function formatCommentTime(createdAt: number, now: number): string {
  const delta = Math.max(0, now - createdAt);
  const minutes = Math.floor(delta / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 7) return `${days}d`;
  return new Date(createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function CommentComposer({
  initialText = '',
  onSubmit,
  onCancel,
}: {
  initialText?: string;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initialText);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fieldRef.current?.focus();
  }, []);

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    onSubmit(value);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm">
      <textarea
        ref={fieldRef}
        rows={1}
        value={text}
        placeholder="Add a comment…"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onCancel();
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        className="block max-h-40 min-h-[38px] w-full resize-none bg-transparent px-1.5 py-1.5 text-sm leading-5 text-zinc-800 outline-none placeholder:text-zinc-400"
      />
      <div className="flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={onCancel}
          className="cursor-pointer rounded-md px-1.5 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim()}
          aria-label="Send comment"
          title="Send comment"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition-colors hover:bg-zinc-700 disabled:cursor-default disabled:opacity-30"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
        </button>
      </div>
    </div>
  );
}

export function CommentCard({
  comment,
  now,
  focused,
  onEdit,
  onDelete,
  onToggleResolved,
  onReact,
}: {
  comment: CommentView;
  now: number;
  focused: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onToggleResolved: () => void;
  onReact: (emoji: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const initial = comment.author.trim().charAt(0).toUpperCase() || '?';
  const reactions = comment.reactions ?? [];

  useEffect(() => {
    if (!menuOpen && !reactionsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
      setReactionsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      setReactionsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, reactionsOpen]);

  return (
    <article
      ref={rootRef}
      data-comment-card={comment.id}
      className={`group relative rounded-xl border bg-white p-3 shadow-sm transition-shadow ${
        comment.resolved ? 'border-emerald-200 bg-emerald-50/40' : 'border-zinc-200'
      } ${focused ? 'ring-2 ring-indigo-300' : ''}`}
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-600">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-sm font-semibold text-zinc-900">
              {comment.author}
            </span>
            <span className="shrink-0 text-xs text-zinc-400">
              {formatCommentTime(comment.createdAt, now)}
            </span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-zinc-700">
            {comment.text}
          </p>
          {reactions.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {reactions.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(emoji)}
                  title={`Remove ${emoji}`}
                  className="cursor-pointer rounded-full border border-zinc-200 bg-white px-1.5 py-0.5 text-xs hover:bg-zinc-50"
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-zinc-200 bg-white/95 p-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <button
            type="button"
            onClick={() => {
              setReactionsOpen((open) => !open);
              setMenuOpen(false);
            }}
            aria-label="Add reaction"
            title="Add reaction"
            aria-expanded={reactionsOpen}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <SmilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleResolved}
            aria-label={comment.resolved ? 'Mark unresolved' : 'Resolve'}
            title={comment.resolved ? 'Mark unresolved' : 'Resolve'}
            aria-pressed={Boolean(comment.resolved)}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-zinc-100 ${
              comment.resolved ? 'text-emerald-600' : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen((open) => !open);
              setReactionsOpen(false);
            }}
            aria-label="More"
            title="More"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {reactionsOpen ? (
        <div className="mt-2 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-sm">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onReact(emoji);
                setReactionsOpen(false);
              }}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-base hover:bg-zinc-100"
              aria-label={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
      {menuOpen ? (
        <div role="menu" className={`mt-2 ${MENU_PANEL_CLASS}`}>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM_CLASS}
            onClick={() => {
              onEdit();
              setMenuOpen(false);
            }}
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={MENU_DANGER_CLASS}
            onClick={() => {
              onDelete();
              setMenuOpen(false);
            }}
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            Delete
          </button>
        </div>
      ) : null}
    </article>
  );
}

export type CommentComposerState =
  | { mode: 'create'; anchor: CommentAnchor }
  | { mode: 'edit'; comment: NoteComment }
  | null;

const COMPOSER_KEY = '__composer__';

/** Floating comment cards, at the height of each highlight. The overlay takes no layout width. */
export function NoteCommentsOverlay({
  rootRef,
  comments,
  composer,
  focusedId,
  onSubmit,
  onCancel,
  onEdit,
  onDelete,
  onToggleResolved,
  onReact,
}: {
  rootRef: RefObject<HTMLElement>;
  comments: NoteComment[];
  composer: CommentComposerState;
  focusedId: string | null;
  onSubmit: (text: string) => void;
  onCancel: () => void;
  onEdit: (comment: NoteComment) => void;
  onDelete: (comment: NoteComment) => void;
  onToggleResolved: (comment: NoteComment) => void;
  onReact: (comment: NoteComment, emoji: string) => void;
}) {
  const now = useNow();
  const overlayRef = useRef<HTMLDivElement>(null);
  const composerTargetId = composer
    ? composer.mode === 'edit'
      ? composer.comment.id
      : DRAFT_COMMENT_ID
    : null;

  const position = useCallback(() => {
    const root = rootRef.current;
    const overlay = overlayRef.current;
    if (!root || !overlay) return;
    const cardElement = (key: string) =>
      overlay.querySelector<HTMLDivElement>(
        `[data-comment-card-wrapper="${CSS.escape(key)}"]`
      );
    const rootRect = overlay.getBoundingClientRect();
    const scroll = root.querySelector<HTMLElement>('[data-note-scroll="true"]');
    const scrollRect = scroll?.getBoundingClientRect();
    const editor = root.querySelector<HTMLElement>('.bn-editor');
    const editorRight = editor
      ? editor.getBoundingClientRect().right - rootRect.left
      : rootRect.width;
    const available = rootRect.width - editorRight - 16;
    const width = Math.round(Math.max(200, Math.min(320, available)));
    const left = Math.round(available >= 320 ? rootRect.width - width - 16 : editorRight + 12);

    const place = (element: HTMLDivElement | null, commentId: string) => {
      if (!element) return null;
      const highlight = root.querySelector<HTMLElement>(
        `[data-comment-id="${CSS.escape(commentId)}"]`
      );
      const rect = highlight?.getBoundingClientRect();
      if (!rect) {
        element.style.display = 'none';
        return null;
      }
      const visible = scrollRect
        ? rect.bottom >= scrollRect.top && rect.top <= scrollRect.bottom
        : true;
      element.style.left = `${left}px`;
      element.style.width = `${width}px`;
      return { element, top: rect.top - rootRect.top, visible };
    };

    const items = comments
      .map((comment) => place(cardElement(comment.id), comment.id))
      .filter(
        (item): item is { element: HTMLDivElement; top: number; visible: boolean } =>
          item !== null
      )
      .sort((first, second) => first.top - second.top);

    const composerItem = composerTargetId
      ? place(cardElement(COMPOSER_KEY), composerTargetId)
      : null;
    const visibleComposer = composerItem?.visible ? composerItem : null;
    if (visibleComposer) {
      const index = items.findIndex((item) => item.top > visibleComposer.top);
      items.splice(index < 0 ? items.length : index, 0, visibleComposer);
    }

    let cursor = -Infinity;
    for (const item of items) {
      if (!item.visible) {
        item.element.style.display = 'none';
        continue;
      }
      const height = item.element.offsetHeight;
      const top = Math.max(item.top, cursor);
      item.element.style.display = '';
      item.element.style.top = `${Math.round(top)}px`;
      cursor = top + height + 8;
    }

    const composerElement = cardElement(COMPOSER_KEY);
    if (composerElement && composerTargetId && !visibleComposer) {
      const height = composerElement.offsetHeight;
      const bottom = scrollRect ? scrollRect.bottom - rootRect.top : rootRect.height;
      composerElement.style.display = '';
      composerElement.style.left = `${left}px`;
      composerElement.style.width = `${width}px`;
      composerElement.style.top = `${Math.round(Math.max(0, bottom - height - 16))}px`;
    }
  }, [comments, composerTargetId, rootRef]);

  useLayoutEffect(position);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scroll = root.querySelector<HTMLElement>('[data-note-scroll="true"]');
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(position);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'data-comment-id'],
    });
    scroll?.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scroll?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [position, rootRef]);

  return (
    <div
      ref={overlayRef}
      aria-label="Comments"
      className="pointer-events-none absolute inset-0 z-10"
    >
      {comments.map((comment) => (
        <div
          key={comment.id}
          data-comment-card-wrapper={comment.id}
          className="pointer-events-auto absolute"
        >
          <CommentCard
            comment={comment}
            now={now}
            focused={focusedId === comment.id}
            onEdit={() => onEdit(comment)}
            onDelete={() => onDelete(comment)}
            onToggleResolved={() => onToggleResolved(comment)}
            onReact={(emoji) => onReact(comment, emoji)}
          />
        </div>
      ))}
      {composer ? (
        <div
          data-comment-card-wrapper={COMPOSER_KEY}
          className="pointer-events-auto absolute"
        >
          <CommentComposer
            key={
              composer.mode === 'edit'
                ? `edit:${composer.comment.id}`
                : `draft:${composer.anchor.blockIndex}:${composer.anchor.start}:${composer.anchor.occurrence}`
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
