# Notes

Polymatica has a Note editor. The editor features show in the side bar and the canvas.

The feature is split into three sub-features:

- [Side Bar Note Module](./006-01-sidebar-note-module/product.md) — the note tree in the side bar: creating, opening, renaming, nesting and un-nesting, reordering, favoriting, duplicating, and deleting notes, and attaching them to chats and projects.
- [Canvas Note Editor](./006-02-canvas-note-editor/product.md) — the note header bar, title, body, icon and cover, typing, spell check, undo and redo, custom blocks (callout, toggle, divider, subpage), and adding note text to chat.
- [Suggestion](./006-03-suggestion/product.md) — the note editor's **Edit** and **Suggest** modes.

## Shared Behavior

- [x] Sync sidebar, tabs, and note editor: Creating, renaming, nesting or un-nesting, reordering, favoriting, duplicating, or deleting a note updates the tree and any open tab together ([Tabs](../003-canvas/product.md#tab-strip)).

## Implementation

How the note file model is built is in [Notes Implementation](./tech.md#note-model). Each sub-feature has its own implementation notes:

- [Side Bar Note Module Implementation](./006-01-sidebar-note-module/tech.md)
- [Canvas Note Editor Implementation](./006-02-canvas-note-editor/tech.md)
- [Suggestion Implementation](./006-03-suggestion/tech.md)
