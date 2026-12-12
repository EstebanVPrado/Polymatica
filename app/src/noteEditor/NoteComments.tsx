import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowUp, Check, MessageSquareText, MoreHorizontal, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import type { CommentAnchor, NoteComment } from '@shared/types';
import {
  MENU_DANGER_CLASS,
  MENU_ITEM_CLASS,
  MENU_PANEL_CLASS,
} from '../components/solidChrome';
import { DRAFT_COMMENT_ID } from './commentHighlightPlugin';
import type { AnnotationItem } from './AnnotationRail';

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

function CommentMarker({ count }: { count: number }) {
  return (
    <span className="flex items-center gap-1 text-zinc-500">
      <MessageSquareText className="h-4 w-4" strokeWidth={2} />
      <span className="text-[12px] font-medium leading-none">{count}</span>
    </span>
  );
}

/**
 * Turns note comments and the open composer into annotation rail items. Their
 * positions come from the comment highlight DOM, so cards follow the note.
 */
export function useCommentAnnotations({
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
}): AnnotationItem[] {
  const now = useNow();
  const composerTargetId = composer
    ? composer.mode === 'edit'
      ? composer.comment.id
      : DRAFT_COMMENT_ID
    : null;

  const elementOf = (id: string | null) => {
    if (!id) return null;
    const root = rootRef.current;
    if (!root) return null;
    return root.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(id)}"]`);
  };
  const rectOf = (id: string | null) => {
    const rect = elementOf(id)?.getBoundingClientRect();
    return rect ? { top: rect.top, bottom: rect.bottom } : null;
  };
  const reveal = (id: string | null) => {
    elementOf(id)?.scrollIntoView({ block: 'center' });
  };

  const items: AnnotationItem[] = [];
  const groups = new Map<string, NoteComment[]>();
  for (const comment of comments) {
    const key = `${comment.blockIndex}:${comment.start}:${comment.occurrence}:${comment.quote}`;
    const group = groups.get(key) ?? [];
    group.push(comment);
    groups.set(key, group);
  }
  for (const [key, group] of groups) {
    const first = group[0];
    items.push({
      id: `comment-group:${key}`,
      kind: 'comment',
      label: group.length === 1 ? `Comment by ${first.author}` : `${group.length} comments`,
      memberIds: group.map((comment) => comment.id),
      anchorRect: () => rectOf(first.id),
      reveal: () => reveal(first.id),
      card: (
        <div className="flex flex-col gap-2">
          {group.map((comment) => (
            <CommentCard
              key={comment.id}
              comment={comment}
              now={now}
              focused={focusedId === comment.id}
              onEdit={() => onEdit(comment)}
              onDelete={() => onDelete(comment)}
              onToggleResolved={() => onToggleResolved(comment)}
              onReact={(emoji) => onReact(comment, emoji)}
            />
          ))}
        </div>
      ),
      marker: <CommentMarker count={group.length} />,
    });
  }

  if (composer) {
    items.push({
      id: COMPOSER_KEY,
      kind: 'composer',
      label: composer.mode === 'edit' ? 'Edit comment' : 'Write a comment',
      alwaysOpen: true,
      anchorRect: () => rectOf(composerTargetId),
      reveal: () => reveal(composerTargetId),
      card: (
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
      ),
      marker: null,
    });
  }

  return items;
}
