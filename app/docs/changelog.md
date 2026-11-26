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

- Paragraph, callout, and code blocks are as tall as the lines they wrap to. A character-count row estimate was leaving a blank line under some one-line sentences, so the gap before the next block was larger.
- Enter in the title inserts an empty paragraph at the top and moves the caret there. The save that renames the file does not remount the editor or flash the highlight.
- Delete or Backspace while the block grip menu is open deletes that block.
- Right-click on a selection opens Cut, Copy, and Send to chat, and replaces the system menu (no Look Up, no Search with Google). ⌘C, ⌘X, ⌘Z, and ⌘⇧Z work in the note’s fields.
- Send to chat leaves that passage highlighted in the note after the chat pane opens. The highlight stays until the note is clicked or that passage is edited.

### PDF

A `.pdf` opens in a viewer (`pdfjs-dist`) with page navigation and zoom. Highlighted text can be sent with **Add to Chat** or ⌘L. The chat opens beside the PDF. The selection is one quote card (source name, two-line clamp, click to expand). It is not also a file chip, and it is not prefixed with `>`.

### Window and shortcuts

- ⌘N new note, ⌘⇧N new chat, ⌘T new tab launcher, ⌘W close tab, ⌘, Settings, ⌘\ split. The File menu uses the same accelerators.
- Double-clicking empty space in the tab bar toggles maximize. The path bar under the tabs is gone.

### 25 November 2026 — Notion refugee editing

- **One rich surface** — headings, lists, quotes, callouts, and toggles use the same rich text field as paragraphs; nested list children render as an editable tree.
- **Tab / Shift+Tab** — nest and unnest via `children` on disk (indented markdown round-trip), not margin-only depth.
- **Selection toolbar** — bold, italic, strike, code, and link on rich-field selections; same pipeline as plain fields for cut/copy/send.
- **Tables & images** — GFM tables with add/remove rows and columns; images with caption, align, resize, and clipboard paste via `writeAsset`.
- **Subpages** — expand inline with a compact nested editor; **Open in tab** stays on the row.

### 25 November 2026 — Notion-style notes

This chat compared the Notes sidebar and note editor to Notion, wrote a gap doc, then closed the **local-app** portion of that list. The custom block editor in `app/src/components/BlockNoteEditor.tsx` was kept (paper cards, references table, Send to chat, caret rules). Share and page comments were left out on purpose.

#### Documentation

- **`app/docs/notion-notes-diff.md`** — gap tables for sidebar vs editor; priority order; status note that Share/comments stay out of scope.
- **`app/docs/live_spec.md`** — Notes module as a page tree, nest/reorder, cover and favorites, expanded slash and markdown-as-you-type rules, subpages on disk.

#### Disk and workspace

- **Companion-folder nesting** — `notes/Parent.md` with children under `notes/Parent/*.md` (same idea under project folders). Rename, delete, duplicate, and move take the companion folder with the parent file.
- **Note front matter** — `cover`, `color`, and `order` round-trip with the existing `title`, `icon`, and `path` fields.
- **`workspace.json`** — `notes.favorites` and `notes.expanded` (workspace-relative paths) for the sidebar.
- **Assets** — covers and note images copy into `.daedalus/assets/`; the main process serves bytes back to the renderer.

#### Shared and IPC

- **`app/shared/notePages.ts`** — tree helpers (breadcrumbs, companion paths, forest build).
- **`isSidebarNote`** in `app/shared/types.ts` — includes nested paths under `notes/` and inside projects.
- New channels in `app/shared/ipc.ts` and `app/electron/project.ts`: `nestNote`, `setNoteOrder`, `copyAsset`, `readAsset` (plus preload bindings).

#### Notes sidebar

- **`app/src/components/NotesTree.tsx`** — chevrons, Favorites band, hover `+` for a subpage, drag onto a row to nest, **⌥ (Alt)+drag** to reorder among siblings, chat-drag unchanged for attaching to a chat.
- **`…` menu** on notes — Favorite, Copy path, Open in new tab (split pane), row color; Rename, Duplicate, Delete, and Add to project unchanged.

#### Note editor

- **Page chrome** — cover (gradient preset or uploaded image), breadcrumbs, favorite star, last edited.
- **Blocks** — Tab / Shift+Tab indent (depth), grip drag to reorder (click grip for Turn into), expanded `/` menu (numbered, toggle, quote, divider, subpage, image, table, columns, bookmark), markdown-as-you-type on space where supported.
- **Subpages** — `page` blocks vs `pageLink` (drop or link elsewhere); `/page` creates a child file and syncs missing companion-folder children into `page` blocks on load.
- **Rich text** — `app/src/components/RichTextField.tsx` on paragraphs; selection menu adds Bold, Italic, and Link (⌘B, ⌘I, ⌘K) beside Cut, Copy, and Send to chat. Headings, lists, quotes, callouts, and toggles use that same field (see Notion refugee editing).
- **Page title wraps.** The title is a growing field at Notion’s page-title size (40px, bold, line height 1.2). A long title breaks onto new lines inside the column instead of running past it. Enter still opens the page body and does not insert a line break, so the filename stays one line.

#### Notion parity — still missing in the editor

Useful for testers; not a promise to match Notion line for line. Rich text in every text block, real nested lists, inline subpages, and the table and image controls are in the app (see Notion refugee editing, above).

- One field per block. There is no multi-block selection.
- There are no `@` mentions. Paste from the web is limited.
- Columns stay shallow compared with Notion.

### 25 November 2026 — Send feedback

Users can write the developers without leaving the app. One click opens the mail app to `devs@polymatica.com` with the subject “Polymatica AI feedback”. Nothing is sent until the user sends it from their own mail app.

- **Welcome screen.** **Send feedback** sits at the bottom of the workspace list.
- **Workspace.** A mail icon in the sidebar footer, immediately left of Settings. The tooltip is “Send feedback”.
- Both call `openFeedback` in `app/src/feedback.ts`. That opens `mailto:devs@polymatica.com?subject=Polymatica%20AI%20feedback` in a new window, which the existing Electron handler hands to the system mail app.
- The same behavior is in `app/docs/live_spec.md` under the sidebar.

### 25 November 2026 — New tab

The `+` on a tab strip opens a **New Tab** in that pane instead of creating a note. The tab is a launcher, not a file. Closing it writes nothing. ⌘T opens that same launcher in the focused pane. The header buttons are unchanged.

The launcher is a grid of five cards:

- **Note** creates a note and puts the caret in the title.
- **Chat** creates a chat in Chat mode and focuses the composer.
- **Literature Review** creates a chat already in Literature Review mode, with the Fields row ready.
- **Polymath** creates a chat already in Polymath mode.
- **PDF** opens a PDF from the workspace in the viewer. One PDF opens immediately. Several PDFs show a list in the same tab, with a way back to the cards. No PDFs says so and offers **Add PDF…**, which uses the same system file picker as importing a file. Adding exactly one PDF opens it.

Each pane can have its own New Tab. Splitting while a New Tab is active gives the new pane its own launcher. Choosing a card replaces that launcher tab with the note, chat, or PDF.

### 25 November 2026 — Project as current context

The sidebar **Projects** module is gone. A project is a filter and a home surface inside one workspace, not a second copy of Notes and Chat.

- **Project switcher** sits under search. **All** shows every note and chat; picking a project filters the Notes and Chat modules to that context. The menu supports drag reorder, **New project** (name and optional emoji before the folder exists), and double‑click or choose to open the project home tab.
- **Membership, not moves** — notes stay in `notes/` and chats in `chats/`. Tagging uses `project: "projects/<slug>"` in note front matter or chat JSON. **Add to project** and **Remove from project** on notes and chats only change that metadata. PDFs and imported folders still live on disk under `projects/<slug>/`.
- **Switcher state** is saved in `workspace.json` as `projects.active` (folder path, or null for **All**) and `projects.order`. Default sidebar module order is `files`, `notes`, `chat`; legacy `projects` entries in `sidebar.moduleOrder` are dropped.
- **Under the switcher**, when a project is selected, the sidebar lists that project’s imported folders and files only (not duplicate note/chat rows). In **All**, note and chat rows still show a small project label when tagged.
- **Project home tab** (`project:projects/<slug>`) shows emoji, name, description, grouped notes/chats/files, create and import actions, and delete. Delete clears membership on library notes and chats, removes the project folder and its imported files, and keeps tagged notes/chats on disk; the confirmation says so.
- **Opening a workspace** migrates any notes or chats still stored inside `projects/<slug>/` back to `notes/` or `chats/` and assigns project membership automatically. `.project.json` can store `emoji` and `description` as well as the display name.

### 25 November 2026 — Files library

The sidebar **File System** module is gone. It was a browser of the whole workspace, including `.daedalus`, `notes`, `chats`, and `refs`. User files are now a library, the same kind of sidebar module as Notes and Chat. The module is labeled **Files**. The id in `sidebar.moduleOrder` is still `files`.

- **On disk** everything in Files lives under `files/`. `projects/<slug>/` keeps only `.project.json`. Notes stay in `notes/` and chats in `chats/`.
- **Create and add.** The `+` on the module, and the `+` on a folder, offers **New file** (an empty text file), **New folder**, **Add file**, and **Add folder**. Add copies from the Mac into `files/`, or into the folder that was clicked. A PDF added from the New Tab launcher lands in `files/` too.
- **Project tags, not moves.** Tagging a file or folder records which project it belongs to and does not move it. A tag on a folder covers everything inside it. An item inside a tagged folder can be untagged on its own. The map is `.daedalus/files.json` (`projects`: workspace-relative path → `projects/<slug>`, or `""` when that path is explicitly untagged). It is a separate file so a Settings save of `workspace.json` does not wipe the tags.
- **Switcher.** **All** shows the whole library, with a small project label on a tagged folder or file. A selected project shows only items tagged to that project. A folder stays visible when something inside it is tagged. The file list that used to sit under the switcher is gone.
- **Row menu.** Rename, Delete, Add to project / Remove from project, Copy path. Drag a file onto a chat to attach it. Drag a file onto a note to insert a link chip (`pageLink` with `linkKind: file`). Renaming a file rewrites those links and the tag keys.
- **Delete project** clears tags on notes, chats, and files, and removes the project folder. The files stay in `files/`. The confirmation says so.
- **Settings** no longer has a Sidebar section or **Show file system**. `sidebar.showFileSystem` is ignored. Module order is still changed by dragging section titles.
- **Opening a workspace** moves files and folders that were still inside `projects/<slug>/` (everything except `.project.json`) into `files/` and keeps the project tag. Loose files at the workspace root move into `files/` with no tag. Root notes and chats stay where they are.
- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — Note editor favorite and last edited

The favorite control and the last-edited line sit at the top right of the note editor, outside the centered column. The favorite control is the star only; the word “Favorite” is gone. Hovering the star still says “Add to favorites” or “Remove from favorites”. **Edited …** is immediately to the left of the star. Breadcrumbs stay above the title.

### 25 November 2026 — Workspace session

Closing a workspace, switching to another, or quitting the app keeps that workspace’s workstation. Opening it again brings the same tabs and sidebar back. The session is stored in `.daedalus/workspace.json` under `workstation`. It is also written while you work, so a quit does not depend on the last click landing in time.

- **Tabs.** Each pane remembers its tab strip and which tab is active, plus which pane is focused and the split ratio. A tab is the file’s workspace-relative path, a project home tab (`project:<folder>`), or a New Tab launcher. A launcher comes back as a new launcher. A tab whose file or project is gone is dropped. If every saved tab is gone, the workspace opens on the welcome note, or the first chat.
- **Sidebar.** Open or closed, width, which modules are collapsed, and which Files folders are expanded. Module collapse used to be one setting for every workspace (localStorage). It is now per workspace. The first open of a workspace that has no saved collapse still reads that old setting once, then stores it on the workspace.
- **First open.** A workspace that has never stored a session still opens the welcome note, or the first chat if there is no welcome note. A workspace with `homePending` still opens on the home chat. After that flag is cleared, the next open restores the stored session.
- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — Chat can create a note

Chat and Polymath can write a new note when the user asks for one. The model calls `create_note`. The note is saved under `notes/`, the reply shows the same note card as a literature review, and the note opens beside the chat. A PDF card on the message sends the whole PDF file to Claude. A workspace PDF named in the message, with no card, is still read as text. The model copies that source and translates only into a language the PDF does not already contain. An existing note is not edited. Literature Review does not use this tool.

### 25 November 2026 — PDF viewer

The path and **Show in Finder** are gone from the PDF viewer. The file name stays on its own row. Page navigation and zoom are unchanged.

**Add to Chat** is on the right of that bar.

- A click adds the page shown in the counter. The chat opens beside the PDF. The composer gets a file chip (`PDF · page 2`) and the cursor. Nothing is sent until the user sends.
- The arrow offers **This page**, **Entire PDF** (the card includes the page count and sends the whole file to Claude), and **Selection** when text is highlighted.
- Highlighted text still uses the floating **Add to Chat** and lands as a quote card. ⌘L sends the selection when there is one, and the current page when there is not.
- Adding the same page or the same whole file again flashes the chip already in the composer instead of adding a second one. Removing the chip removes that text from the message.
- A PDF with no selectable text can still be added. The model is told that page has no text.
- The PDF in the left pane stays put. Opening the chat does not reload it or jump back to the top. After the pane narrows, the viewer returns to the same place in the document.

### 25 November 2026 — Drag a note into chat

A note in the sidebar can be dragged onto a chat. It lands as a note chip in the composer, the same way a file or another chat already does. The note is included when that message is sent. Nothing is sent by the drop itself.

- **Notes tree.** Dragging a page used to carry only the nest/reorder payload, so the chat ignored the drop. The drag now carries both. Dropping on a chat attaches the note. Dropping on another note still nests it, and **⌥ (Alt)+drag** still reorders siblings.
- **Favorites.** A pinned note uses the same chat drag as the other sidebar rows, so it can be dropped on a chat too.
- **Open note.** Dropping a sidebar note on a note still inserts a link chip.

### 25 November 2026 — Table cells wrap

A note table keeps its text inside the cell borders. Each cell used to be a single line, so a long phrase ran past the border and widened the table. The text now wraps, and the row grows taller to fit. The table stays within the note column. Columns take width from their content, so a short column stays narrow and a longer one gets more room. Adding or removing a row or column is unchanged.

### 25 November 2026 — Composer Add menu

The `+` on the composer opens **Add**, with **Note** and **PDF**. Each row opens the workspace list. A list longer than eight rows has a filter. A check marks one already on the draft. Choosing it adds the same chip as a drag, and choosing it again removes that chip. A PDF page from the viewer stays its own chip. Notes from this menu are the note context on the message. The `@` pills above the composer are gone.

- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — File card and @ pill

Highlighting text in a PDF or a note and choosing **Add to Chat** attaches the file and inserts a file chip in the prompt text, at the caret (`file.pdf:p2:12-18`, `note:12-18`). The file card is what gets sent to the model: the PDF is read, and the note body goes with the message. The chip is the passage. **Add to Chat** with nothing highlighted still attaches only the file card. A quote card is still used when the highlight comes from the chat itself.

- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — New opens go to the left pane

When the workstation is split, opening or creating a file, note, or chat adds a tab in the left pane. The right pane stays as it is. A file already open on the left is selected there. A New Tab launcher still belongs to the pane whose `+` opened it. **Open in new tab** still uses the right pane. A chat opened beside a PDF, and a note opened beside its chat, still use the other pane.

- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — PDF cards send the file

A PDF card in the composer shows a rose PDF icon, the same mark as a PDF in the sidebar. That card sends the PDF file itself to Claude, not a clipped text extract. A page chip still sends only that page. A PDF named in the prompt, with no card, is still read as text and can be cut off when it is very long.

### 25 November 2026 — Empty notes and chats are not stored

A new note or chat stays in memory until there is something to keep. Closing it before that writes nothing, and it does not appear in the sidebar.

- **Notes.** The file is created on the first real title or the first body that is not an empty paragraph. A generated name such as `New note` does not count. A subpage inserted into a note that is kept is written with that note.
- **Chats.** The file is created on the first send, including a chat opened from **Add to Chat**. Mode, model, and fields can change before that without writing a file. **Chat with paper** still writes immediately, because that action sends a message.
- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — Empty notes and chats stay in the sidebar

A new note or chat shows in the sidebar as soon as it is created. It is still not written to disk until there is something to keep. Closing the tab before that removes it from the sidebar.

- **Notes.** The file is created on the first real title or the first body that is not an empty paragraph. A generated name such as `New note` does not count. Clearing that title and body again, before the note has child pages, removes the file and leaves the unsaved note in the sidebar. A subpage appears under its parent immediately and is stored when that subpage has a real title or body.
- **Chats.** The row appears immediately. The file is created on the first send. Mode, model, and fields can change before that without writing a file.
- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — ⌘L starts a chat on the right

⌘L in a note or a PDF opens a new chat tab in the right pane and attaches that note or PDF. The note or PDF is the active tab on the left. A highlight still rides along as a chip. **Add to Chat** still adds to the chat already open beside the file.

- The same behavior is in `app/docs/live_spec.md`.

### 25 November 2026 — Chat cost in Settings

The **Cost** button is gone from the chat thread. **Show chat cost** in Settings → General turns the same numbers on or off: the thread total at the top, and the model, token count, and price under each reply. The choice is remembered on this machine. It starts off.

### 25 November 2026 — Note menu colors

The note `…` menu no longer lists colors. Gray, Brown, Orange, Yellow, Green, Blue, Purple, Pink, and Red are gone. After **Open in new tab** the menu goes to **Add to project**, **Remove from project**, and **Delete**. Rename, Duplicate, Favorite, and Copy path stay.

### 25 November 2026 — Chat rows line up

Chat rows in the sidebar sit at the same indent as notes and files. Each chat row includes a hidden chevron that takes the same space as the expand chevron on a note or a file. It is not clickable and does not show, so the chat icon and title line up with the other rows.

### 25 November 2026 — New items join the active project

With a project selected in the switcher, a new note, chat, file, or folder is tagged to that project. With **All** selected, it stays untagged.

- **Notes and chats** from the sidebar, shortcuts, New Tab, the first send on home, Add to Chat, Chat with paper, and subpages.
- **Files and folders** from New file, New folder, Add file, Add folder, and Add PDF.
- **Notes the model writes**, and literature review notes. If **All** is selected, a note written from a chat that already belongs to a project keeps that chat’s project.
- A later save keeps the tag. Changing a chat’s mode, or editing a note, does not clear it.

### 25 November 2026 — Add to Chat leaves the toolbars

The **Add to Chat** button is gone from the note header and from the PDF toolbar, including the menu that offered **This page**, **Entire PDF**, and **Selection**. The PDF bar is the file name, then page navigation and zoom.

Highlighting text still shows **Add to Chat**. That button still adds to the chat already open beside the file. The passage is a chip in the prompt. ⌘L is the control from the section above: a new chat on the right, with the note or PDF on the left. With nothing highlighted, ⌘L attaches the whole note or the whole PDF. The viewer no longer makes a page-only card.

### 25 November 2026 — Deleting a nested note

Deleting a subpage block deletes that child note. The note leaves the Notes sidebar, and so do its children. **⌘Z** brings it back in the editor and in the sidebar. The shortcut works after that delete even when the caret is not in a text field. **⌘⇧Z** deletes the nested note again. A nested note removed before this change is not restored.

### Asked and not in the app

These came up in chat after the checkpoint and are not part of the current build:

- A floating pixel avatar per chat mode, with a Settings toggle.
- Pinch zoom on a PDF. Two-finger zoom on the trackpad was tried and did not land. Zoom is still the minus button, the percent (fit width), and the plus button.
