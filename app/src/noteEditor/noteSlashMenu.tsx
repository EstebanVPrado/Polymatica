import {
  filterSuggestionItems,
  insertOrUpdateBlock,
  type BlockNoteEditor,
} from '@blocknote/core';
import {
  getDefaultReactSlashMenuItems,
  type DefaultReactSuggestionItem,
} from '@blocknote/react';
import { AlertCircle, ChevronRight, FileText, Minus } from 'lucide-react';
import type { PolymaticaBlockNoteSchema } from './polymaticaBlockNoteSchema';

export type NoteSlashEditor = BlockNoteEditor<
  PolymaticaBlockNoteSchema['blockSchema'],
  PolymaticaBlockNoteSchema['inlineContentSchema'],
  PolymaticaBlockNoteSchema['styleSchema']
>;

export type NoteSlashMenuActions = {
  /** Create the child note under the open note. Its id is the new subpage target. */
  onCreateSubpage?: () => Promise<string | null>;
};

/** Text between the start of the current block's inline content and the caret. */
function inlineBeforeCaret(editor: NoteSlashEditor): string | null {
  const view = editor.prosemirrorView;
  if (!view) return null;
  const { from, empty } = view.state.selection;
  if (!empty) return null;
  const $from = view.state.doc.resolve(from);
  return $from.parent.textBetween(0, $from.parentOffset, '\n', () => '\n');
}

/**
 * A slash inside a word is literal text, so the menu stays closed. `/` opens it
 * at the start of a block, after a space, or after punctuation.
 */
export function slashTypedInWord(editor: NoteSlashEditor, query: string): boolean {
  const before = inlineBeforeCaret(editor);
  if (before == null) return false;
  const slashIndex = before.length - query.length - 1;
  if (slashIndex <= 0) return false;
  return /[\p{L}\p{N}_]/u.test(before[slashIndex - 1] ?? '');
}

/** Inline text of a block, used to tell a slash-only block from one with words. */
function inlineBlockText(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object' && 'text' in item) {
        return String((item as { text?: string }).text ?? '');
      }
      return '';
    })
    .join('');
}

/** The divider replaces the slash block, with an empty paragraph under it to type on. */
function insertDivider(editor: NoteSlashEditor) {
  const current = editor.getTextCursorPosition().block;
  const slashOnly = inlineBlockText(current.content).length === 0;
  let below;
  if (slashOnly) {
    below = editor.replaceBlocks([current], [{ type: 'divider' }, { type: 'paragraph' }]).insertedBlocks[1];
  } else {
    below = editor.insertBlocks([{ type: 'divider' }, { type: 'paragraph' }], current, 'after')[1];
  }
  if (!below) return;
  editor.setTextCursorPosition(below, 'start');
  editor.focus();
}

async function insertSubpage(editor: NoteSlashEditor, actions: NoteSlashMenuActions) {
  if (!actions.onCreateSubpage) return;
  const current = editor.getTextCursorPosition().block;
  const childId = await actions.onCreateSubpage();
  if (!childId) return;
  const page = { type: 'subpage' as const, props: { noteId: childId, label: 'New note' } };
  const slashOnly = inlineBlockText(current.content).length === 0;
  let below;
  if (slashOnly) {
    below = editor.replaceBlocks([current], [page, { type: 'paragraph' }]).insertedBlocks[1];
  } else {
    below = editor.insertBlocks([page, { type: 'paragraph' }], current, 'after')[1];
  }
  if (!below) return;
  editor.setTextCursorPosition(below, 'start');
  editor.focus();
}

/** The four custom blocks this editor adds to BlockNote's own slash menu items. */
export function customSlashMenuItems(
  editor: NoteSlashEditor,
  actions: NoteSlashMenuActions
): DefaultReactSuggestionItem[] {
  const items: DefaultReactSuggestionItem[] = [];
  const blockSchema = editor.schema.blockSchema;

  if ('callout' in blockSchema) {
    items.push({
      title: 'Callout',
      subtext: 'Make writing stand out',
      aliases: ['callout', 'note', 'alert', 'highlight'],
      group: 'Basic blocks',
      icon: <AlertCircle size={18} />,
      onItemClick: () => {
        insertOrUpdateBlock(editor, { type: 'callout' });
      },
    });
  }

  if ('toggle' in blockSchema) {
    items.push({
      title: 'Toggle list',
      subtext: 'Toggles hide nested blocks',
      aliases: ['toggle', 'accordion', 'collapse'],
      group: 'Basic blocks',
      icon: <ChevronRight size={18} />,
      onItemClick: () => {
        insertOrUpdateBlock(editor, { type: 'toggle' });
      },
    });
  }

  if ('divider' in blockSchema) {
    items.push({
      title: 'Divider',
      subtext: 'Visually divide blocks',
      aliases: ['divider', 'hr', 'line', 'separator'],
      group: 'Basic blocks',
      icon: <Minus size={18} />,
      onItemClick: () => insertDivider(editor),
    });
  }

  if ('subpage' in blockSchema) {
    items.push({
      title: 'Subpage',
      subtext: 'Create a child page',
      aliases: ['page', 'subpage', 'child'],
      group: 'Basic blocks',
      icon: <FileText size={18} />,
      onItemClick: () => {
        void insertSubpage(editor, actions);
      },
    });
  }

  return items;
}

/** BlockNote's own items plus the custom blocks, filtered by what follows the `/`. */
export function noteSlashMenuItems(
  editor: NoteSlashEditor,
  actions: NoteSlashMenuActions,
  query: string
): DefaultReactSuggestionItem[] {
  if (slashTypedInWord(editor, query)) return [];
  const items = [...getDefaultReactSlashMenuItems(editor), ...customSlashMenuItems(editor, actions)];
  return filterSuggestionItems(items, query);
}
