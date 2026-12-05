# Notes Implementation

## Note Model

- [x] A note is a `.md` file under `notes/`, or a legacy `.md` file at the workspace root. Labels omit `.md`.
- [x] Ordinary prose serializes as Markdown: headings, paragraphs, lists, to-dos, callouts, quotes, toggles, code fences, dividers, tables, images, bookmarks, columns, subpages, and link chips.
- [x] A nested list item is a real child block, up to five levels.
- [x] Front matter holds `title`, `icon`, `updated`, and `path`, and, when set, `cover`, `color`, `order`, and `project`. Block ids live in the editor session and are not written to the file.
- [x] Choosing an icon writes it to front matter `icon`.
- [x] Child pages live in a companion folder beside the parent (`notes/Parent.md` → `notes/Parent/Child.md`). Sibling order under **Manual** is `order` in front matter. A subpage created from the note tree and one created from a subpage block are the same child file. `/page` and Turn into → Subpage create that child `.md` in the parent companion folder.
- [x] Under **Last Edited**, note siblings sort by `updatedAtMs` newest first, then title ([Side Bar Implementation](../002-sidebar/tech.md#rendering-and-data-flow)).
- [x] A `referencesTable` serializes as a Markdown table in the note.
- [x] A table parses from and saves as a GFM pipe table.
- [x] Covers and note images are copied into `.polymatica/assets/`. An image pasted from the clipboard is stored there. The main process serves the bytes back to the editor.
- [x] **Add to Chat** inserts a chip (`title:12-18`) at the caret in the prompt. The file card is what is sent.
- [x] The editor is the BlockNote library. The note canvas uses `@blocknote/core`, `@blocknote/react`, and `@blocknote/mantine` with a Polymatica adapter to the on-disk `NoteBlock` model.

## Note Tree

- [x] A note created from the sidebar is placed at `notes/` and written at once, even while its title and body are empty. Until the user types a real title, the file uses the next generated `New note.md` name (`New note 2.md` when that name is taken) and a generated front matter `title` of `New note`, so every list labels it **New note**. Closing its tab leaves the file in place.
- [x] Clearing the title and the body leaves the note saved as an empty note; only **Delete** removes the file.
- [x] When the file still has a generated `New note` name, clearing the title leaves that file name as it is.
- [x] A subpage is written at once, even while empty, as a child `.md` in the parent companion folder.
- [x] Expanded paths are stored under `notes.expanded`.
- [x] Favorites are notes, chats, files, and folders, stored under `sidebar.favorites`. A note path already stored under `notes.favorites` stays a favorite note.
- [x] Dropping a note row on an open note inserts a `pageLink`.
- [x] Renaming a note renames the file. The body is not rewritten. The companion folder moves with the file.
- [x] Notes may share a title. Front matter `title` is the name shown in the sidebar, the tab, and the editor, and it is stored as typed. The file path is unique in that folder. Front matter `path` is that file. The companion folder uses the file name. A link to the note uses the path.
- [x] Naming Rules:
  - [x] Front matter `title` is stored as typed, so two notes can share a title; it is not suffixed.
  - [x] The file path is unique in its folder. When `{name}.md` is already there, the file is `{name} 2.md`, then `{name} 3.md`.
  - [x] **Duplicate** copies the note as `{name} copy.md`, then `{name} copy 2.md`, with `title` and `path` matching the new file.
- [x] Duplicating a note copies it in the same folder as `{name} copy.md`, then `{name} copy 2.md`. The copy keeps the body, icon, blocks, and companion folder. Front matter `title` and `path` match the new file.
- [x] Deleting a note removes the `.md` file and its companion folder.
- [x] Deleting a nested note removes its subpage block from the parent file. Deleting a note deletes every note nested under it.
- [x] The sidebar row, stored favorite, and open tabs follow each rename, duplicate, and delete ([Tabs](../003-canvas/product.md#tab-strip)); the bullets above describe the file operations behind them.

## Editor

- [x] Undo and redo keep snapshot stacks of the title, blocks, and caret for the title, custom fields, and the BlockNote canvas. A run of typing in one field is one step; paste, cut, and block changes are each their own step. A new edit clears the redo stack, and the undo stack keeps the last 100 steps.
- [x] ⌘Z and ⌘⇧Z run that history while the caret is in the note editor. ⌘Y also redoes. When the caret is outside a text field, ⌘Z and ⌘⇧Z restore and remove deleted notes and blocks.
- [x] The save that runs when the user presses Enter in the title field does not remount the editor.
- [x] When a save runs, or the same Markdown reloads, the caret does not move or drop.
- [x] With the block menu open, Delete or Backspace deletes the block before the grip’s focus timeout has run.
- [x] Paragraph spacing is set on the BlockNote paragraph content in `.note-blocknote-canvas .bn-block-content[data-content-type="paragraph"]`: 8px block padding replaces BlockNote's 3px default, so consecutive paragraphs sit 16px apart while headings, lists, and custom blocks keep their own spacing.
