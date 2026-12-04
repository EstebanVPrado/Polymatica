import { BlockNoteSchema, defaultBlockSpecs, defaultStyleSpecs, type Block } from '@blocknote/core';
import { createReactBlockSpec } from '@blocknote/react';
import { ChevronRight, ExternalLink } from 'lucide-react';
import {
  PolymaticaLegacyBlock,
  SubpageGlyph,
  subpageTitle,
  useVaultNotes,
  type LegacyBlockActions,
} from './PolymaticaLegacyBlock';
import { suggestionDeleteStyle, suggestionInsertStyle } from './suggestionStyles';

let legacyActions: LegacyBlockActions = {};

export function setPolymaticaLegacyActions(actions: LegacyBlockActions) {
  legacyActions = actions;
}

const polymaticaLegacySpec = createReactBlockSpec(
  {
    type: 'polymaticaLegacy',
    propSchema: {
      payload: { default: '{}' },
    },
    content: 'none',
  },
  {
    render: ({ block, editor }) => {
      const onPayloadChange = (blockId: string, next: import('@shared/types').NoteBlock) => {
        editor.updateBlock(blockId, {
          type: 'polymaticaLegacy',
          props: { payload: JSON.stringify(next) },
        });
      };
      return (
        <PolymaticaLegacyBlock
          blockId={block.id}
          payload={String(block.props.payload ?? '{}')}
          actions={{ ...legacyActions, onPayloadChange }}
        />
      );
    },
  }
);

/** A callout: an emoji and inline text on an amber panel. Enter keeps writing in it. */
const calloutSpec = createReactBlockSpec(
  {
    type: 'callout',
    propSchema: {
      icon: { default: '💡' },
    },
    content: 'inline',
  },
  {
    render: ({ block, contentRef }) => (
      <div className="my-2 flex w-full items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[16px] leading-[1.5] text-zinc-800">
        <span className="select-none text-[16px] leading-[1.5]" contentEditable={false}>
          {block.props.icon || '💡'}
        </span>
        <div
          ref={contentRef}
          data-node-view-content=""
          className="min-w-0 flex-1 whitespace-pre-wrap outline-none"
        />
      </div>
    ),
  }
);

/** A toggle: a chevron, a title, and the nested blocks under it. */
const toggleSpec = createReactBlockSpec(
  {
    type: 'toggle',
    propSchema: {
      toggleOpen: { default: true },
    },
    content: 'inline',
    hardBreakShortcut: 'none',
  },
  {
    render: ({ block, editor, contentRef }) => {
      const open = block.props.toggleOpen !== false;
      return (
        <div className="my-1 flex w-full items-start gap-1.5">
          <button
            type="button"
            aria-label={open ? 'Collapse toggle' : 'Expand toggle'}
            aria-expanded={open}
            title={open ? 'Collapse' : 'Expand'}
            contentEditable={false}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              editor.updateBlock(block, {
                type: 'toggle',
                props: { toggleOpen: !open },
              })
            }
            className="mt-[2px] flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <ChevronRight className={`h-4 w-4 transition-transform ${open ? 'rotate-90' : ''}`} />
          </button>
          <div
            ref={contentRef}
            data-node-view-content=""
            className="min-w-0 flex-1 text-[16px] font-medium leading-[1.5] text-zinc-900 outline-none"
          />
        </div>
      );
    },
  }
);

/** A divider: a horizontal line in the note column. */
const dividerSpec = createReactBlockSpec(
  {
    type: 'divider',
    propSchema: {},
    content: 'none',
  },
  {
    render: () => (
      <div className="w-full py-2">
        <hr className="my-0 border-zinc-200" />
      </div>
    ),
  }
);

/** A subpage: the child note's emoji and title, with a control to open it in a tab. */
const subpageSpec = createReactBlockSpec(
  {
    type: 'subpage',
    propSchema: {
      noteId: { default: '' },
      label: { default: '' },
    },
    content: 'none',
  },
  {
    render: ({ block }) => {
      const vaultNotes = useVaultNotes(legacyActions.vaultNotes);
      const noteId = String(block.props.noteId ?? '');
      const label = String(block.props.label ?? '');
      const note = noteId ? vaultNotes.find((item) => item.id === noteId) : undefined;
      const title = subpageTitle({ id: block.id, type: 'page', content: label }, note);
      const open = () => {
        if (noteId) legacyActions.onOpenLinkedFile?.(noteId, 'note');
      };
      return (
        <div className="my-1 flex w-full items-center gap-1">
          <button
            type="button"
            data-subpage-link=""
            onClick={open}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-left text-[16px] leading-[1.5] text-zinc-900 outline-none hover:bg-zinc-100 focus-visible:bg-zinc-100"
          >
            <SubpageGlyph icon={note?.icon.trim() ?? ''} />
            <span className="min-w-0 truncate underline">{title}</span>
          </button>
          <button
            type="button"
            title="Open in tab"
            aria-label="Open in tab"
            onClick={open}
            className="inline-flex shrink-0 cursor-pointer items-center rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    },
  }
);

export const polymaticaBlockNoteSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    callout: calloutSpec,
    toggle: toggleSpec,
    divider: dividerSpec,
    subpage: subpageSpec,
    polymaticaLegacy: polymaticaLegacySpec,
  },
  styleSpecs: {
    ...defaultStyleSpecs,
    suggestionInsert: suggestionInsertStyle,
    suggestionDelete: suggestionDeleteStyle,
  },
});

export type PolymaticaBlockNoteSchema = typeof polymaticaBlockNoteSchema;
/** A block of this note editor's schema, with the custom block props typed. */
export type PolymaticaBlock = Block<
  PolymaticaBlockNoteSchema['blockSchema'],
  PolymaticaBlockNoteSchema['inlineContentSchema'],
  PolymaticaBlockNoteSchema['styleSchema']
>;
