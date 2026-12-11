import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { noteChatDocument, noteSelectionLineRange } from '@shared/markdown';
import { isGeneratedNoteTitle, noteDisplayTitle } from '@shared/notePages';
import type { ChatSelectionRef, NoteBlock } from '@shared/types';
import { fieldSelection, fieldValue, type EditableField } from '../noteEditorFields';
import { getRichSelectionOffsets, type RichTextFieldHandle } from '../richTextSelection';
import { rangeAnchor } from '../SelectionToolbar';

/** Match the textarea to the lines it actually wraps to. A character-count guess leaves a blank row under some one-line sentences. */
function fitGrowingTextarea(el: HTMLTextAreaElement) {
  // `height: auto` falls back to the rows attribute, so scrollHeight is the wrapped content rather than the previous pixel height.
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function fitGrowingTextareas(
  fields: Record<string, HTMLTextAreaElement | HTMLInputElement | null>,
  extras: Array<HTMLTextAreaElement | null> = []
) {
  const growing = [...Object.values(fields), ...extras].filter(
    (el): el is HTMLTextAreaElement => el instanceof HTMLTextAreaElement && el.dataset.grow === 'true'
  );
  const scroller = growing[0]?.closest('[data-note-scroll]');
  const scrollTop = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
  for (const el of growing) fitGrowingTextarea(el);
  // Measuring sets height to auto for a moment. Put the note back so that collapse does not move the viewport.
  if (scroller instanceof HTMLElement && scroller.scrollTop !== scrollTop) scroller.scrollTop = scrollTop;
}

export type Caret =
  | { kind: 'title'; start: number; end: number }
  | { kind: 'block'; id: string; start: number; end: number }
  | { kind: 'canvas'; id: string; offset?: number; placement?: 'start' | 'end' };

export type EditorSnapshot = {
  blocks: NoteBlock[];
  title: string;
  caret: Caret | null;
};

export type TextSelectionMenuState = {
  left: number;
  top: number;
  bottom: number;
  text: string;
  start: number;
  end: number;
  /** The misspelled word under a right-click, when the spelling menu is showing. */
  word?: string;
  /** Corrections for `word`, shown above the text actions. */
  suggestions?: string[];
};

/** Passage kept painted after Send to Chat moves focus into the chat pane. */
export type PinnedChatSelection = {
  fieldKey: string;
  start: number;
  end: number;
  text: string;
};

const HIGHLIGHT_COPY = [
  'boxSizing',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontFamily',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
  'textIndent',
  'wordSpacing',
  'tabSize',
] as const;

/**
 * Paints a selection that stays after the field blurs.
 * Textarea and input highlights disappear once focus moves to the chat.
 */
function PinnedFieldHighlight({
  fieldKey,
  value,
  start,
  end,
  resolveField,
}: {
  fieldKey: string;
  value: string;
  start: number;
  end: number;
  resolveField: (fieldKey: string) => HTMLInputElement | HTMLTextAreaElement | HTMLDivElement | null;
}) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const resolveRef = useRef(resolveField);
  resolveRef.current = resolveField;

  useLayoutEffect(() => {
    const node = nodeRef.current;
    const field = resolveRef.current(fieldKey);
    if (!node || !field) return;

    const sync = () => {
      const computed = window.getComputedStyle(field);
      const parent = node.offsetParent as HTMLElement | null;
      if (!parent) return;
      const fieldRect = field.getBoundingClientRect();
      const parentRect = parent.getBoundingClientRect();
      const style = node.style;
      style.top = `${fieldRect.top - parentRect.top}px`;
      style.left = `${fieldRect.left - parentRect.left}px`;
      style.width = `${fieldRect.width}px`;
      style.height = `${fieldRect.height}px`;
      style.margin = '0';
      style.whiteSpace = computed.whiteSpace;
      style.wordBreak = computed.wordBreak;
      style.overflowWrap = computed.overflowWrap;
      style.borderStyle = 'solid';
      style.borderColor = 'transparent';
      style.borderRadius = computed.borderRadius;
      style.color = 'transparent';
      style.webkitTextFillColor = 'transparent';
      style.background = 'transparent';
      for (const prop of HIGHLIGHT_COPY) {
        style[prop] = computed[prop];
      }
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        node.scrollTop = field.scrollTop;
        node.scrollLeft = field.scrollLeft;
      }
      // The live selection shows while the field is focused. This layer takes over on blur.
      style.visibility = document.activeElement === field ? 'hidden' : 'visible';
    };

    const onBlur = () => {
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        const top = field.scrollTop;
        const left = field.scrollLeft;
        const caret = field.selectionEnd ?? field.value.length;
        try {
          field.setSelectionRange(caret, caret);
        } catch {
          // The field can reject a selection before its value is committed.
        }
        field.scrollTop = top;
        field.scrollLeft = left;
      }
      sync();
    };

    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(field);
    field.addEventListener('scroll', sync, { passive: true });
    field.addEventListener('focus', sync);
    field.addEventListener('blur', onBlur);
    const scroller = field.closest('[data-note-scroll]');
    scroller?.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      observer.disconnect();
      field.removeEventListener('scroll', sync);
      field.removeEventListener('focus', sync);
      field.removeEventListener('blur', onBlur);
      scroller?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [fieldKey, value, start, end]);

  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  if (from >= to) return null;
  return (
    <div
      ref={nodeRef}
      aria-hidden
      data-chat-highlight="true"
      className="pointer-events-none absolute top-0 left-0 overflow-hidden text-transparent"
    >
      {value.slice(0, from)}
      <mark className="rounded-[2px] bg-[rgba(37,99,235,0.28)] p-0 font-[inherit] leading-[inherit] tracking-[inherit] text-transparent">
        {value.slice(from, to)}
      </mark>
      {value.slice(to)}
    </div>
  );
}

export function NoteField({
  fieldKey,
  value,
  pin,
  resolveField,
  className,
  children,
}: {
  fieldKey: string;
  value: string;
  pin: PinnedChatSelection | null;
  resolveField: (fieldKey: string) => HTMLInputElement | HTMLTextAreaElement | HTMLDivElement | null;
  className?: string;
  children: ReactNode;
}) {
  const active =
    pin && pin.fieldKey === fieldKey && value.slice(pin.start, pin.end) === pin.text ? pin : null;
  return (
    <div className={className ? `relative ${className}` : 'relative'}>
      {children}
      {active && (
        <PinnedFieldHighlight
          fieldKey={fieldKey}
          value={value}
          start={active.start}
          end={active.end}
          resolveField={resolveField}
        />
      )}
    </div>
  );
}

const CARET_STYLE = [
  'direction',
  'boxSizing',
  'width',
  'height',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontFamily',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
  'textIndent',
  'wordSpacing',
  'tabSize',
] as const;

/** Viewport box of the character where a field selection starts. */
function caretBox(field: HTMLInputElement | HTMLTextAreaElement, index: number) {
  const computed = window.getComputedStyle(field);
  const mirror = document.createElement('div');
  const style = mirror.style;
  style.position = 'fixed';
  style.top = '0';
  style.left = '0';
  style.visibility = 'hidden';
  style.pointerEvents = 'none';
  style.whiteSpace = field instanceof HTMLInputElement ? 'pre' : 'pre-wrap';
  style.wordWrap = 'break-word';
  style.overflow = 'hidden';
  for (const prop of CARET_STYLE) {
    style[prop] = computed[prop];
  }
  if (field instanceof HTMLInputElement) style.width = 'auto';
  mirror.textContent = field.value.slice(0, index);
  const marker = document.createElement('span');
  marker.textContent = field.value.slice(index) || '.';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  const parsedLine = parseFloat(computed.lineHeight);
  const height =
    Number.isFinite(parsedLine) && parsedLine > 0 ? parsedLine : marker.offsetHeight || 20;
  const y = field.getBoundingClientRect().top + marker.offsetTop + borderTop - field.scrollTop;
  const x = field.getBoundingClientRect().left + marker.offsetLeft + borderLeft - field.scrollLeft;
  mirror.remove();
  return {
    left: Math.round(x),
    top: Math.round(y),
    bottom: Math.round(y + height),
  };
}

export function fieldMenuAnchor(field: HTMLInputElement | HTMLTextAreaElement): TextSelectionMenuState | null {
  const start = field.selectionStart ?? 0;
  const end = field.selectionEnd ?? 0;
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to) return null;
  const text = field.value.slice(from, to);
  if (!text.trim()) return null;
  return { ...caretBox(field, from), text, start: from, end: to };
}

export function richFieldMenuAnchor(field: HTMLDivElement): TextSelectionMenuState | null {
  const { start, end, text } = getRichSelectionOffsets(field);
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to || !text.trim()) return null;
  const sel = window.getSelection();
  const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
  if (!range) return null;
  const anchor = rangeAnchor(range);
  if (!anchor) return null;
  return { ...anchor, text, start: from, end: to };
}

export function anchorInView(
  anchor: { left: number; top: number; bottom: number },
  field: HTMLElement,
  scroller: HTMLElement | null
) {
  const fieldRect = field.getBoundingClientRect();
  const inField =
    anchor.bottom > fieldRect.top + 1 &&
    anchor.top < fieldRect.bottom - 1 &&
    anchor.left < fieldRect.right - 1 &&
    anchor.left > fieldRect.left - 24;
  if (!inField || !scroller) return inField;
  const bounds = scroller.getBoundingClientRect();
  return anchor.bottom > bounds.top + 2 && anchor.top < bounds.bottom - 2;
}

export function selectedFieldTextFromTarget(
  target: EditableField,
  rich?: RichTextFieldHandle | null
): string {
  const { start, end } = fieldSelection(target, rich);
  if (start === end) return '';
  const value = fieldValue(target, rich);
  return value.slice(Math.min(start, end), Math.max(start, end));
}

export function plainInserted(target: HTMLInputElement | HTMLTextAreaElement, insert: string) {
  return target instanceof HTMLTextAreaElement ? insert : insert.replace(/\r?\n/g, ' ');
}

export async function writeClipboard(text: string) {
  if (window.polymatica?.writeClipboard) {
    await window.polymatica.writeClipboard(text);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

export async function readClipboard() {
  if (window.polymatica?.readClipboard) {
    const text = await window.polymatica.readClipboard();
    return typeof text === 'string' ? text : '';
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}

export function visibleNoteTitle(draft: string, file: { name: string; title?: string }): string {
  const typed = draft.replace(/\s+/g, ' ').trim();
  if (typed && !isGeneratedNoteTitle(typed)) return typed;
  const shown = noteDisplayTitle(file);
  if (shown !== 'New note') return shown;
  return typed || 'Untitled';
}

export function selectionRef(
  blocks: NoteBlock[],
  fieldKey: string | null,
  text: string,
  title: string
): ChatSelectionRef {
  const range =
    fieldKey === 'title' ? null : noteSelectionLineRange(blocks, fieldKey, text);
  return {
    text,
    startLine: range?.startLine,
    endLine: range?.endLine,
    documentText: noteChatDocument(blocks, title),
  };
}

export function editorHost(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target.closest('[data-note-editor]');
  if (target instanceof Node) return target.parentElement?.closest('[data-note-editor]') ?? null;
  return null;
}

export function inBlockNoteCanvas(target: EventTarget | null): boolean {
  if (target instanceof Element) return Boolean(target.closest('[data-polymatica-blocknote]'));
  if (target instanceof Node)
    return Boolean(target.parentElement?.closest('[data-polymatica-blocknote]'));
  return false;
}


/** Keep the text the user is typing when a save only resolves a subpage link. */
export function withResolvedLinks(current: NoteBlock[], incoming: NoteBlock[]): NoteBlock[] {
  if (current.length !== incoming.length) return current;
  let changed = false;
  const next = current.map((block, index) => {
    const from = incoming[index];
    if (!from || from.id !== block.id) return block;
    let blockChanged = false;
    let linkTargetId = block.linkTargetId;
    if (from.linkTargetId && from.linkTargetId !== block.linkTargetId) {
      linkTargetId = from.linkTargetId;
      blockChanged = true;
    }
    let children = block.children;
    if (block.children && from.children) {
      const nextChildren = withResolvedLinks(block.children, from.children);
      if (nextChildren !== block.children) {
        children = nextChildren;
        blockChanged = true;
      }
    }
    if (!blockChanged) return block;
    changed = true;
    return { ...block, linkTargetId, children };
  });
  return changed ? next : current;
}

/** The title wraps visually, but a line break would land in the filename. */
export function singleLineTitle(value: string): string {
  return value.replace(/\r?\n+/g, ' ');
}
