# Notes Implementation

How notes are stored and edited. Behavior is in [Requirements](./product.md). The side bar module and the editor have their own implementation notes ([Side Bar Note Module Implementation](./006-01-sidebar-note-module/tech.md), [Canvas Note Editor Implementation](./006-02-canvas-note-editor/tech.md)); this file covers the note file model they share.

## Note Model

- [x] A note is a `.md` file under `notes/`, or a legacy `.md` file at the workspace root. Labels omit `.md`.
- [x] Ordinary prose serializes as Markdown: headings, paragraphs, lists, to-dos, callouts, quotes, toggles, code fences, dividers, tables, images, bookmarks, columns, subpages, and link chips.
- [x] A nested list item is a real child block, up to five levels.
- [x] Front matter holds `title`, `icon`, `updated`, and `path`, and, when set, `cover`, `color`, `order`, `project`, and `comments`. Block ids live in the editor session and are not written to the file.
- [x] Choosing an icon writes it to front matter `icon`.
- [x] Child pages live in a companion folder beside the parent (`notes/Parent.md` → `notes/Parent/Child.md`). Sibling order under **Manual** is `order` in front matter. A subpage created from the note tree and one created from a subpage block are the same child file. `/page` and Turn into → Subpage create that child `.md` in the parent companion folder.
- [x] A `referencesTable` serializes as a Markdown table in the note.
- [x] A table parses from and saves as a GFM pipe table.
- [x] Covers and note images are copied into `.polymatica/assets/`. An image pasted from the clipboard is stored there. The main process serves the bytes back to the editor.

## Where the Rest Lives

- [Side Bar Note Module Implementation](./006-01-sidebar-note-module/tech.md) — creation and empty notes, subpages, sibling sort, expanded paths, favorites, naming rules, duplication, and deletion.
- [Canvas Note Editor Implementation](./006-02-canvas-note-editor/tech.md) — the BlockNote adapter, spell check, undo and redo, save and caret stability, the block menu, Add to Chat, and paragraph spacing.
- [Suggestion Implementation](./006-03-suggestion/tech.md) — the Suggest-mode marks, their author, and the suggestion card.
