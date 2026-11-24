# Changelog

Changes to Polymatica AI (`app/`) made in chat after the app was first generated on 23 November 2026 (`add mvp`). The UX playground that the app was copied from is not listed. Dates are local.

The app was generated from the MVP spec as a local Electron workspace: welcome screen, sidebar (files, notes, chats), BlockNote notes, streamed chat, literature review through OpenAlex, and Settings writing API keys to `.daedalus/.env`.

## 23–24 November 2026 — committed through `checkpoint`

These landed in git before the 24 November checkpoint (`2ce9c247`).

- **Note typing.** The caret stayed in the block while typing. A save or a reload of the same Markdown no longer replaces the blocks under the caret. Empty paragraphs survive a round trip. The behavior is written into the spec so the bug is not reintroduced.
- **Click below the note.** Clicking the empty space under the last block appends a paragraph, or moves the caret into a trailing empty paragraph.
- **New note.** The file is `New note.md` (then `New note 2.md`). The title field starts empty, with the placeholder “New note”. There is no starter heading and no “Start typing here…” line. There is no icon until the user adds one.
- **Enter highlight.** After Enter, the new block is the highlighted one, including while the pointer is still over the previous block.
- **Rename and duplicate.** The `…` menu on a note and on a chat renames in place and duplicates in the same folder (`{name} copy`, then a numeric suffix). Front matter or the chat `file` field follows the new name. An open tab follows the file. Delete was already there.
- **Dock name and icon.** The development Dock tile says the product name, via an ad-hoc signed clone of `Electron.app`, and uses the white wing icon. At this point the name was still Daedalus.
- **Folders start collapsed**, including `.daedalus`.
- **Chat with Claude.** A missing key is a warning in the composer and does not blank the thread. Provider errors are saved as the assistant message instead of an empty reply. The Anthropic row is Claude Sonnet 4.6. Claude 3.7 is gone, and Claude Sonnet 5.5 is not called, because this app always sends a temperature that model rejects.
- **Assistant replies** are plain text on the canvas, with no sparkle icon. Each message can be copied. A user message can be edited or retried, which drops that turn and everything after it and runs again.
- **Seed.** The Atman literature-review chat and its note card were recreated in `daedalus_mvp_folder`. The stray Assets folder in the sample workspace was removed.
- **Spec.** The note-editor rules, the dock-name mechanism, and rename/duplicate were written into the spec (then `app/docs/20261123_spec_v2.md`).

## 24 November 2026 — after the checkpoint

This is the working tree since `checkpoint`. It is not in a commit yet. The spec that tracks it is `app/docs/live_spec.md` (renamed from `20261123_spec_v2.md`; the original spec is `app/docs/og_spec.md`).

### Name

The product is Polymatica AI everywhere the user sees it: window, menus, Dock clone (`Polymatica AI.app`), bundle id `com.polymatica.ai`, welcome screen, and the spec. The on-disk workspace folder is still `.daedalus/`.

### Home, composer, and chat modes

- A newly scaffolded workspace opens on a home chat (`homePending` in `workspace.json`). Nothing is written to `chats/` until the user sends. The first send creates `AI Thread N.json` and clears the flag. Opening a file or creating a note or chat also clears it.
- Chat, home, and Add to Chat share one composer. The field stays white with a zinc border. The send button is a gray circle.
- The mode control is a colored chip (Chat, Literature Review, Polymath) instead of a two-way toggle. Shift+Tab cycles the three modes while focus is inside the chat.
- Polymath is a normal thread with a harness: name each claim’s field, compare agreement, conflict, and assumptions, and offer a higher view only when the comparison supports it. The prompt lives in `app/electron/polymath.ts`.
- Assistant replies render Markdown, including headings, lists, fenced code, and GitHub-style tables (`react-markdown`, `remark-gfm`).
- A new chat focuses the composer. A new note focuses the title.

### Literature fields

Literature Review has a Fields control under the composer. The user picks field and subfield pairs from the catalog in `app/shared/literatureFields.ts`, or types a custom pair. The scopes are stored on the chat, appended to the OpenAlex query, and named in the prompt that writes each paper card.

### Projects, sidebar, and workspaces

- Projects are folders inside the open workspace (`projects/<slug>/`), not the workspace itself. Notes, chats, and files can be moved into a project. The project can hold nested folders, new notes, new chats, and files or folders imported from disk.
- Dragging a sidebar section title saves the order in `workspace.json` (`sidebar.moduleOrder`).
- Settings has General (workspace name and emoji), Models (API keys), and Sidebar. Sidebar has **Show file system**, stored as `sidebar.showFileSystem`.
- The welcome screen says workspace. A row shows the workspace emoji, or a folder icon when there is none. The remove control drops the row from the catalog and does not delete the folder.
- **+ New workspace** in the profile menu can open an existing folder or create one (name, optional emoji, parent folder).

### Notes

- Enter in the title inserts an empty paragraph at the top and moves the caret there. The save that renames the file does not remount the editor or flash the highlight.
- Delete or Backspace while the block grip menu is open deletes that block.
- Right-click on a selection opens Cut, Copy, and Send to chat, and replaces the system menu (no Look Up, no Search with Google). ⌘C, ⌘X, ⌘Z, and ⌘⇧Z work in the note’s fields.

### PDF

A `.pdf` opens in a viewer (`pdfjs-dist`) with page navigation and zoom. Highlighted text can be sent with **Add to Chat** or ⌘L. The chat opens beside the PDF. The selection is a quote card (source name, two-line clamp, click to expand) plus a file chip. It is not prefixed with `>`.

### Window and shortcuts

- ⌘N new note, ⌘⇧N new chat, ⌘T new note tab, ⌘W close tab, ⌘, Settings, ⌘\ split. The File menu uses the same accelerators.
- Double-clicking empty space in the tab bar toggles maximize. The path bar under the tabs is gone.

### Asked and not in the app

These came up in chat after the checkpoint and are not part of the current build:

- A floating pixel avatar per chat mode, with a Settings toggle.
- Creating a note or chat in memory and writing the file only after the first edit. New notes and chats are still written when the user creates them. The home chat is the exception: it is not a file until the first send.
