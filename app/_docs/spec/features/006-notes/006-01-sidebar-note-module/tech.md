# Side Bar Note Module Implementation

How the side bar note tree is built. Behavior is in [Requirements](./product.md); the note file model shared with the editor is in [Notes Implementation](../tech.md#note-model); the editor is in [Canvas Note Editor Implementation](../006-02-canvas-note-editor/tech.md).

## Note Tree

- [x] A note created from the sidebar is placed at `notes/` and written at once, even while its title and body are empty. Until the user types a real title, the file uses the next generated `New note.md` name (`New note 2.md` when that name is taken) and a generated front matter `title` of `New note`, so every list labels it **New note**. Closing its tab leaves the file in place.
- [x] Clearing the title and the body leaves the note saved as an empty note; only **Delete** removes the file.
- [x] When the file still has a generated `New note` name, clearing the title leaves that file name as it is.
- [x] A subpage is written at once, even while empty, as a child `.md` in the parent companion folder.
- [x] Under **Last Edited**, note siblings sort by `updatedAtMs` newest first, then title ([Side Bar Implementation](../../002-sidebar/tech.md#rendering-and-data-flow)).
- [x] Expanded paths are stored under `notes.expanded`.
- [x] Favorites are notes, chats, files, and folders, stored under `sidebar.favorites`. A note path already stored under `notes.favorites` stays a favorite note.
- [x] Dropping a note row on an open note inserts a `pageLink`.
- [x] Dropping a subpage row on the Notes module body outside a note row calls `onNest(childId, null)`; `ProjectStore.nestNote` moves the note file and its companion folder to the notes root, using an unused name when the name is taken. The body reuses the Files root-drop ring (`ROOT_DROP_RING_CLASS`), and a 32px empty strip appears below the rows while a subpage is dragged so the target is reachable; the drop is accepted only for a subpage. Under **Manual**, the drop also writes the note's `order` after the last top-level note (`setNoteOrder`); under **Last Edited**, the saved `updatedAtMs` places it.
- [x] Renaming a note renames the file. The body is not rewritten. The companion folder moves with the file.
- [x] Notes may share a title. Front matter `title` is the name shown in the sidebar, the tab, and the editor, and it is stored as typed. The file path is unique in that folder. Front matter `path` is that file. The companion folder uses the file name. A link to the note uses the path.
- [x] Naming Rules:
  - [x] Front matter `title` is stored as typed, so two notes can share a title; it is not suffixed.
  - [x] The file path is unique in its folder. When `{name}.md` is already there, the file is `{name} 2.md`, then `{name} 3.md`.
  - [x] **Duplicate** copies the note as `{name} copy.md`, then `{name} copy 2.md`, with `title` and `path` matching the new file.
- [x] Duplicating a note copies it in the same folder as `{name} copy.md`, then `{name} copy 2.md`. The copy keeps the body, icon, blocks, and companion folder. Front matter `title` and `path` match the new file.
- [x] Deleting a note removes the `.md` file and its companion folder.
- [x] Deleting a nested note removes its subpage block from the parent file. Deleting a note deletes every note nested under it.
- [x] The sidebar row, stored favorite, and open tabs follow each rename, duplicate, and delete ([Tabs](../../003-canvas/product.md#tab-strip)); the bullets above describe the file operations behind them.
