import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core';
import { createReactBlockSpec } from '@blocknote/react';
import { PolymaticaLegacyBlock, type LegacyBlockActions } from './PolymaticaLegacyBlock';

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

export const polymaticaBlockNoteSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    polymaticaLegacy: polymaticaLegacySpec,
  },
});