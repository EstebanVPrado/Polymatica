import {
  SideMenu,
  useBlockNoteEditor,
  useComponentsContext,
  type SideMenuProps,
} from '@blocknote/react';
import { FileText } from 'lucide-react';
import {
  polymaticaBlockNoteSchema,
  type PolymaticaBlock,
  type PolymaticaBlockNoteSchema,
} from './polymaticaBlockNoteSchema';

type NoteSchema = PolymaticaBlockNoteSchema['blockSchema'];
type NoteInlineSchema = PolymaticaBlockNoteSchema['inlineContentSchema'];
type NoteStyleSchema = PolymaticaBlockNoteSchema['styleSchema'];

export type NoteSideMenuProps = SideMenuProps<NoteSchema, NoteInlineSchema, NoteStyleSchema>;

/** Turn the dragged block into a subpage, creating the child note first. */
export type TurnIntoSubpage = (blockId: string) => void | Promise<void>;

type TurnTarget =
  | { kind: 'block'; type: 'paragraph' }
  | { kind: 'block'; type: 'heading'; level: 1 | 2 | 3 }
  | { kind: 'block'; type: 'bulletListItem' }
  | { kind: 'block'; type: 'numberedListItem' }
  | { kind: 'block'; type: 'checkListItem' }
  | { kind: 'block'; type: 'quote' }
  | { kind: 'block'; type: 'codeBlock' }
  | { kind: 'block'; type: 'callout' }
  | { kind: 'block'; type: 'toggle' }
  | { kind: 'block'; type: 'divider' }
  | { kind: 'subpage' };

const TURN_TARGETS: Array<{ label: string; target: TurnTarget }> = [
  { label: 'Text', target: { kind: 'block', type: 'paragraph' } },
  { label: 'Heading 1', target: { kind: 'block', type: 'heading', level: 1 } },
  { label: 'Heading 2', target: { kind: 'block', type: 'heading', level: 2 } },
  { label: 'Heading 3', target: { kind: 'block', type: 'heading', level: 3 } },
  { label: 'Bulleted list', target: { kind: 'block', type: 'bulletListItem' } },
  { label: 'Numbered list', target: { kind: 'block', type: 'numberedListItem' } },
  { label: 'To-do list', target: { kind: 'block', type: 'checkListItem' } },
  { label: 'Quote', target: { kind: 'block', type: 'quote' } },
  { label: 'Code', target: { kind: 'block', type: 'codeBlock' } },
  { label: 'Callout', target: { kind: 'block', type: 'callout' } },
  { label: 'Toggle list', target: { kind: 'block', type: 'toggle' } },
  { label: 'Divider', target: { kind: 'block', type: 'divider' } },
  { label: 'Subpage', target: { kind: 'subpage' } },
];

/** The drag handle menu: **Turn into** for every note block, then Delete. */
export function NoteDragHandleMenu({
  block,
  onTurnIntoSubpage,
}: {
  block: PolymaticaBlock;
  onTurnIntoSubpage: TurnIntoSubpage;
}) {
  const Components = useComponentsContext();
  const editor = useBlockNoteEditor(polymaticaBlockNoteSchema);
  if (!Components) return null;

  const turnInto = (target: TurnTarget) => {
    if (target.kind === 'subpage') {
      void onTurnIntoSubpage(block.id);
      return;
    }
    if (target.type === 'heading') {
      editor.updateBlock(block.id, { type: 'heading', props: { level: target.level } });
      return;
    }
    editor.updateBlock(block.id, { type: target.type });
  };

  return (
    <Components.Generic.Menu.Dropdown className="bn-menu-dropdown bn-drag-handle-menu">
      <Components.Generic.Menu.Root sub position="right">
        <Components.Generic.Menu.Trigger sub>
          <Components.Generic.Menu.Item subTrigger>Turn into</Components.Generic.Menu.Item>
        </Components.Generic.Menu.Trigger>
        <Components.Generic.Menu.Dropdown sub>
          {TURN_TARGETS.map(({ label, target }) => (
            <Components.Generic.Menu.Item key={label} onClick={() => turnInto(target)}>
              {target.kind === 'subpage' ? (
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  {label}
                </span>
              ) : (
                label
              )}
            </Components.Generic.Menu.Item>
          ))}
        </Components.Generic.Menu.Dropdown>
      </Components.Generic.Menu.Root>
      <Components.Generic.Menu.Divider />
      <Components.Generic.Menu.Item onClick={() => editor.removeBlocks([block.id])}>
        Delete
      </Components.Generic.Menu.Item>
    </Components.Generic.Menu.Dropdown>
  );
}

/** The block controls: `+` and the drag handle, with the note editor's drag menu. */
export function NoteSideMenu(props: NoteSideMenuProps & { onTurnIntoSubpage: TurnIntoSubpage }) {
  const { onTurnIntoSubpage, ...sideMenuProps } = props;
  return (
    <SideMenu
      {...sideMenuProps}
      dragHandleMenu={({ block }) => (
        <NoteDragHandleMenu block={block as PolymaticaBlock} onTurnIntoSubpage={onTurnIntoSubpage} />
      )}
    />
  );
}
