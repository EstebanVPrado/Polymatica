# Canvas Note Editor Implementation

How the note editor on the canvas is built. Behavior is in [Requirements](./product.md); the note file model shared with the side bar is in [Notes Implementation](../tech.md#note-model); the note tree is in [Side Bar Note Module Implementation](../006-01-sidebar-note-module/tech.md).

## Editor

- [x] The editor is the BlockNote library. The note canvas uses `@blocknote/core`, `@blocknote/react`, and `@blocknote/mantine` with a Polymatica adapter to the on-disk `NoteBlock` model.
- [x] Undo and redo keep snapshot stacks of the title, blocks, and caret for the title, custom fields, and the BlockNote canvas. A run of typing in one field is one step; paste, cut, and block changes are each their own step. A new edit clears the redo stack, and the undo stack keeps the last 100 steps.
- [x] ⌘Z and ⌘⇧Z run that history while the caret is in the note editor. ⌘Y also redoes. When the caret is outside a text field, ⌘Z and ⌘⇧Z restore and remove deleted notes and blocks.
- [x] The save that runs when the user presses Enter in the title field does not remount the editor.
- [x] When a save runs, or the same Markdown reloads, the caret does not move or drop.
- [x] With the block menu open, Delete or Backspace deletes the block before the grip’s focus timeout has run.
- [x] Paragraph spacing is set on the BlockNote paragraph content in `.note-blocknote-canvas .bn-block-content[data-content-type="paragraph"]`: 8px block padding replaces BlockNote's 3px default, so consecutive paragraphs sit 16px apart while headings, lists, and custom blocks keep their own spacing.
- [x] **Add to Chat** inserts a chip (`title:12-18`) at the caret in the prompt. The file card is what is sent.
- [x] Toggle blocks start closed. `handleNoteBlockKey` in [`noteBlockKeys.ts`](../../../../../src/noteEditor/noteBlockKeys.ts) turns Enter on a closed toggle into a new closed toggle below, and Shift+Enter into opening the toggle with the caret in its first nested block (inserting one when it has none).
