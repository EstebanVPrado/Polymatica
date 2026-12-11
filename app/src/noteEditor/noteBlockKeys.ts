import type { Block } from '@blocknote/core';
import type { NoteSlashEditor } from './noteSlashMenu';

type NoteBlock = Block<
  NoteSlashEditor['schema']['blockSchema'],
  NoteSlashEditor['schema']['inlineContentSchema'],
  NoteSlashEditor['schema']['styleSchema']
>;

type CalloutBlock = Extract<NoteBlock, { type: 'callout' }>;
type ToggleBlock = Extract<NoteBlock, { type: 'toggle' }>;

type CaretSlices = { before: string; after: string };

/** Inline text on each side of an empty caret, a `\n` for each hard break. */
function caretSlices(editor: NoteSlashEditor): CaretSlices | null {
  const view = editor.prosemirrorView;
  if (!view) return null;
  const { from, empty } = view.state.selection;
  if (!empty) return null;
  const $from = view.state.doc.resolve(from);
  const parent = $from.parent;
  return {
    before: parent.textBetween(0, $from.parentOffset, '\n', () => '\n'),
    after: parent.textBetween($from.parentOffset, parent.content.size, '\n', () => '\n'),
  };
}

function lineAround(slices: CaretSlices) {
  return {
    lineBefore: slices.before.slice(slices.before.lastIndexOf('\n') + 1),
    lineAfter: slices.after.split('\n')[0] ?? '',
  };
}

function firstTextBlock(blocks: NoteBlock[]): NoteBlock | null {
  for (const block of blocks) {
    if (block.content !== undefined) return block;
  }
  return null;
}

/** Add a paragraph under a block, as its first nested block. */
function insertNestedParagraph(editor: NoteSlashEditor, blockId: string): NoteBlock | null {
  const inserted = editor.insertBlocks([{ type: 'paragraph' }], blockId, 'after')[0];
  if (!inserted) return null;
  editor.setTextCursorPosition(inserted, 'start');
  if (editor.canNestBlock()) editor.nestBlock();
  return inserted;
}

/** Put the caret at the start of the block after `block`, adding a paragraph when needed. */
function focusBlockBelow(editor: NoteSlashEditor, block: NoteBlock) {
  editor.setTextCursorPosition(block, 'start');
  const next = editor.getTextCursorPosition().nextBlock;
  if (next) {
    editor.setTextCursorPosition(next, 'start');
    editor.focus();
    return;
  }
  const inserted = editor.insertBlocks([{ type: 'paragraph' }], block, 'after')[0];
  if (!inserted) return;
  editor.setTextCursorPosition(inserted, 'start');
  editor.focus();
}

/** Put the caret in a toggle's first nested block, adding one when it has none. */
function focusToggleBody(editor: NoteSlashEditor, block: ToggleBlock) {
  const nested = firstTextBlock(block.children ?? []);
  if (nested) {
    editor.setTextCursorPosition(nested, 'start');
    editor.focus();
    return;
  }
  const inserted = insertNestedParagraph(editor, block.id);
  if (!inserted) return;
  editor.setTextCursorPosition(inserted, 'start');
  editor.focus();
}

/** A callout keeps Enter inside it unless the caret sits on an empty line. */
function handleCalloutKey(
  event: KeyboardEvent,
  editor: NoteSlashEditor,
  block: CalloutBlock
): boolean {
  if (event.key === 'Enter') {
    // Shift+Enter is BlockNote's hard break.
    if (event.shiftKey) return false;
    const slices = caretSlices(editor);
    if (!slices) return false;
    const { lineBefore, lineAfter } = lineAround(slices);
    event.preventDefault();
    event.stopPropagation();
    if (lineBefore.length === 0 && lineAfter.length === 0) focusBlockBelow(editor, block);
    else editor.insertInlineContent([{ type: 'text', text: '\n', styles: {} }]);
    return true;
  }
  if (event.key !== 'Backspace') return false;
  const slices = caretSlices(editor);
  if (!slices || slices.before.length > 0) return false;
  event.preventDefault();
  event.stopPropagation();
  editor.updateBlock(block.id, { type: 'paragraph' });
  editor.focus();
  return true;
}

/** A closed toggle opens on Shift+Enter; Enter creates a sibling toggle. */
function handleToggleKey(
  event: KeyboardEvent,
  editor: NoteSlashEditor,
  block: ToggleBlock
): boolean {
  if (event.key === 'Enter') {
    const open = block.props?.toggleOpen === true;
    if (event.shiftKey) {
      if (open) return false;
      event.preventDefault();
      event.stopPropagation();
      editor.updateBlock(block.id, { type: 'toggle', props: { toggleOpen: true } });
      focusToggleBody(editor, block);
      return true;
    }
    event.preventDefault();
    event.stopPropagation();
    if (open) {
      focusToggleBody(editor, block);
      return true;
    }
    const inserted = editor.insertBlocks([{ type: 'toggle' }], block, 'after')[0];
    if (!inserted) return true;
    editor.setTextCursorPosition(inserted, 'start');
    editor.focus();
    return true;
  }
  if (event.key !== 'Backspace') return false;
  const slices = caretSlices(editor);
  if (!slices || slices.before.length > 0) return false;
  event.preventDefault();
  event.stopPropagation();
  editor.updateBlock(block.id, { type: 'paragraph' });
  editor.focus();
  return true;
}

/** The block type at the caret, or null when the caret cannot sit in a text block. */
export function noteBlockTypeAtCaret(editor: NoteSlashEditor): string | null {
  try {
    return editor.getTextCursorPosition().block.type;
  } catch {
    return null;
  }
}

/**
 * Enter and Backspace behavior for the callout and toggle blocks. Returns true
 * when the key was handled and must not reach ProseMirror.
 */
export function handleNoteBlockKey(event: KeyboardEvent, editor: NoteSlashEditor): boolean {
  if (event.isComposing || event.defaultPrevented) return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  if (event.key !== 'Enter' && event.key !== 'Backspace') return false;
  if (!editor.prosemirrorView) return false;
  let block: NoteBlock;
  try {
    block = editor.getTextCursorPosition().block as NoteBlock;
  } catch {
    return false;
  }
  if (block.type === 'callout') return handleCalloutKey(event, editor, block);
  if (block.type === 'toggle') return handleToggleKey(event, editor, block);
  return false;
}
