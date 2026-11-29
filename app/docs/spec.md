This document is the requirements specification documentation for the minimal viable product (MVP) of Polymatica.

# 1. Product

The MVP is a product with a small set of functional features, not a product with a lot of half baked features.

What?
Polymatica is an app that I am building for myself to do research in theoretical physics and philosophy of physics, as well as for business and coding. 

For whom?
People like myself who do research. Academics, scientists, engineers, investigative journalists, business people, etc.

# 2. App Shell

## 2.1 Welcome Screen

- [x] A workspace that was open last time reopens on launch. While it opens, the window shows the plain app background, not the welcome screen, so the welcome screen never flashes before the main screen. The welcome screen appears only when no workspace comes back.

## 2.2 Main Screen

The main screen consists of two main components a Side Bar and a Canvas

### 2.2.1 Side bar

### 2.2.2 Canvas

## 2.3 Name

The product and the desktop app are named **Polymatica**. The app shipped earlier as “Polymatica AI”; the name is now shortened, and everything the user sees reads **Polymatica**.

- [x] The window title, the macOS app menu, and the process name read **Polymatica**.
- [x] The welcome screen reads **Polymatica**.
- [x] The page title reads **Polymatica — Local AI Workspace**.
- [x] The macOS app bundle is `Polymatica.app`: the development clone that `electron/run-daedalus.sh` launches, and the packaged build, both carry the display name and bundle name **Polymatica**. An earlier `Polymatica AI.app` clone is removed.
- [x] The packaged build uses `productName` **Polymatica**. Identifiers that are not the display name stay as they are: the bundle id is `com.polymatica.ai`, the npm package is `polymatica-ai`, and a workspace keeps its `.daedalus/` folder.
- [x] The chat system prompt calls the assistant **Polymatica**: `You are Polymatica. …`.
- [x] The feedback mail goes to `devs@polymatica.com` with the subject **Polymatica feedback**. See §3.0.
- [x] A message that sends the user to the desktop window says **Open the Polymatica window…**, and the PDF viewer says **Restart Polymatica to open this PDF.**
- [x] The app’s data folder is `~/Library/Application Support/Polymatica`. Electron creates it empty before the main process runs. On the first launch under the new name, the entries of the former `Polymatica AI` folder move into it once, so the remembered workspaces, the session, and the renderer’s `localStorage` are kept. An entry already present under the new name is not overwritten.

# 3. Product Behavior

## 3.0 Side Bar

The sidebar is compact and Notion-like. It holds search, the project switcher, four modules, and a footer. It does not show a logo or the product name.

General Behavior:

- [x] Drag the right edge to resize the sidebar. Double-click that edge to reset the width. The open state and width are stored on the workspace session in `.daedalus/workspace.json`.

Search:

- [x] Search sits in an elevated field at the top. Its behavior is in §3.2.

Project Switcher:

- [x] The project switcher sits under the search field. Its behavior is in §3.1.

Side Bar Modules:

- [x] Four modules: Favorites, Notes, Chat, and Files.
- [x] Default order: (`favorites`, `notes`, `chat`, `files`). A saved order with no Favorites entry gains it in that place.
- [x] Drag a section title to reorder the modules. The order is saved under `sidebar.moduleOrder`.
- [x] Each module collapses with a chevron. The chevron keeps a pointer cursor. Which modules are collapsed is stored per workspace.
- [x] Hovering a chat, note, folder, or file shows a `…` menu. The menu floats over the sidebar so the row below does not cover it.

Favorites:

- [x] **Favorites** is its own module, in the same style as Notes, Chat, and Files. It is not a heading inside Notes.
- [x] It lists favorite notes, chats, files, and folders, in one list. A row shows the item’s icon, its label, and a filled star. When **All** is selected and the item belongs to a project, the project name is small type beside the label, as in §3.1.
- [x] Drag the **Favorites** title to move it among the other modules. The order is saved under `sidebar.moduleOrder`.
- [x] Clicking a row opens that note, chat, file, or folder.
- [x] On the `…` menu of a chat, file, or folder, **Add to favorites** or **Remove from favorites** adds that item or takes it out. A note uses those same commands on its `…` menu and on its header star.
- [x] With a project selected, Favorites lists the favorites in that project. **All** lists every favorite.

Side Bar Footer:

- [x] The footer has three buttons: a profile button, a send feedback button and a settings button. 
- [x] The profile button: a button showing the open workspace’s emoji, or its initial, and its name. Clicking it opens a menu above that row. The menu lists workspaces, **New workspace**, and **Log out**. It does not show the workspace path or a plan line.
  - [x] **New workspace** asks whether to open a folder that already exists or to create one. Create asks for a name, an optional emoji, and a parent folder, then scaffolds `.daedalus/` and opens it. Open uses the native folder picker and remembers the folder.
  - [x] **Log out** closes the active workspace and returns to the welcome screen.
- [x] **Send feedback** is the mail button in the footer, beside Settings. It opens the mail app to devs@polymatica.com with the subject “Polymatica feedback”.
- [x] Settings is the gear in the footer (⌘,). It is a dialog over the app. Its behavior is in §3.6.

## 3.1 Projects

A workspace holds many projects. A project groups the notes, chats, and files that belong to one line of work. Those items stay in the workspace library.

Project Switcher:

- [x] The switcher is the button under the search field and above the modules. It shows the active project. 
- [x] The button shows the selected project’s emoji and name. With no project selected it shows ∞ and **All**.
- [x] Clicking the switcher opens the project menu.

Project Menu:

- [x] The project menu shows a list. It lists: **All**, then one row per project, in the saved order.
- [x] The current active project has a check. Drag a project row to reorder the menu. The selected project and the order are remembered for this workspace.
- [x] A project with no emoji shows a folder icon on the button and in its menu row. **All** keeps ∞ in both places. A blank emoji counts as none.
- [x] **New project** asks for a name and an optional emoji. 
  - [x] **Create** adds the project, selects it. 
  - [x] A blank name is ignored. `/` and `\` are dropped. A name already used by another project is saved with the next numeric suffix, and that suffix is the name the switcher shows.
  - [x] **Cancel** returns to the menu. 
- [x] Choosing a project filters Notes, Chat, and Files to that project and opens its home in the left pane. A home already open on the left is selected. Double-click the project name on the switcher button to open that home again.
- [x] Choosing **All** shows every note, chat, and file again. An open project home stays open until its tab is closed.

### Membership

A project is a property of each note, chat, file, and folder. An item has one project, or none. Creating the item sets it. After that, only **Add to project** and **Remove from project** change it. Nesting a note does not, and neither does the folder a file sits in.

- [x] A new note or chat from the sidebar, a shortcut, New Tab, or the first send on home joins the project selected in the switcher. With **All** selected, it belongs to none.
- [x] A new folder, an added file, an added folder, or an added PDF does the same.
- [x] With **All** selected, a note written from a chat that belongs to a project joins that chat’s project. Saving again, changing the chat’s mode, editing the note, or duplicating the note or the chat keeps the membership it already has.
- [x] A note written from a chat takes that chat’s project when the switcher is a different project. That covers Add to Chat and notes the model writes, including literature review notes.
- [x] A new subpage under a note that stores a project joins that project.
- [x] A new subpage under a note that belongs to none, including through any page above it, follows the switcher.
- [x] A project stored only on a page above the parent does not count. The subpage follows the switcher in that case.
- [x] A new folder, or an added file or folder, inside a folder copies the project stored on that folder. When the folder has none, the new item follows the switcher. A project on a folder above that one does not count.
- [x] Moving a note out from under another note leaves the project it already has.
- [x] Dragging a note onto another note leaves the project it already has.
- [x] **Add to project**, on the `…` menu of a note, chat, file, or folder, lists the projects. The project the item already belongs to is checked and cannot be chosen again. With no projects, the menu says **No projects yet**. **Remove from project** appears when the item belongs to one.
- [x] **Remove from project** clears the project on a chat, a file, or a folder. A file inside a folder does not take that folder’s project after it is removed.
- [x] **Remove from project** on a note clears that note’s project. The note does not take a project from a page above it.

### What each view shows

- [x] With a project selected, Chat lists the chats in that project.
- [x] With a project selected, Notes, in the sidebar and on the project home, lists the notes whose own project is that one. A child page is not included only because a parent belongs. A parent note stays in the list when a note inside it belongs and the parent does not, so that note can be reached.
- [x] With a project selected, Files keeps a folder in the list when something inside it belongs to the project.
- [x] A file or folder is listed for its own project, in the sidebar and on the project home. It is not listed only because a folder above it belongs. The project home keeps a folder in the list when something inside it belongs, the same way Files does.
- [x] In **All**,
  - [x] A chat that belongs to a project shows that project’s name in small type beside its title.
  - [x] A note that belongs to a project shows that project’s name in small type beside its title.
  - [x] The name on a note is the project stored on that note. A project on a page above it is not shown.
  - [x] A file or folder does the same. One inside a folder that already belongs to that same project shows no extra label.

### Project home

The home is a tab titled with the project name.

- [x] UI page description: The page shows the emoji, the name, the description, three lists, and a delete button. 

Behavior:

- [x] Click the emoji to change it. Clearing it removes the emoji and the folder icon returns. 
- [x] Click the name to rename it. Enter saves. Escape cancels. A blank name is ignored. 
- [x] Click the description to edit it. Enter saves. Escape cancels. Leaving the field saves. A blank description is cleared. With none, the line reads **Add a short description…**.
- [x] **Delete project** asks `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.` Confirming drops the membership on every note, chat, and file that belonged to it, closes the home tab, and, when that project was selected, returns the switcher to **All**. The notes, chats, and files remain.

Lists:

- [x] Three lists follow: notes, chats, and files in the project. An empty list says so. Clicking a note, chat, or file opens it.
- [x] **New note** and **New chat** join this project.
- [x] **Add file** and **Add folder** import into the library and add the import to this project.

## 3.2 Search
The field at the top of the sidebar filters Favorites, Notes, Chat, and Files in place. Typing narrows those four lists. The project switcher, the open canvas, and Settings stay as they are.

### Field
- [x] ⌘K focuses the field from anywhere in the app. Clicking the field does the same. The query stays until it is cleared. An empty field shows the modules as they are, including which rows are collapsed.

### What it matches
- [x] The query is a case-insensitive substring of the name shown in the sidebar. A note matches on its title, without `.md`. A chat matches on its title. A file or folder matches on its name.
- [x] The body of a note, the messages of a chat, and the contents of a file are not searched.
- [x] The project selected in the switcher still applies. With a project selected, search looks through the notes, chats, and files in that project. **All** searches the library. See §3.1.

### Notes
- [x] A matching note stays in its place in the tree. A parent stays, and that branch opens, when a child title matches.
- [x] A note that does not match, and has no matching child, is hidden. The open note stays in the editor.
- [x] With nothing to show, Notes says **No notes found**.

### Chat
- [x] Chat lists the chats whose title matches. A chat that does not match is hidden.
- [x] With nothing to show, Chat says **No chats found**.

### Files
- [x] Files lists the files and folders whose name matches. A folder stays when something inside it matches. A folder that does not match, and has nothing inside it that matches, is hidden.
- [x] A folder opens when its own name does not match and something inside it does.
- [x] A folder whose own name matches stays in the list and opens, even when it holds no matching item. It reads **Empty folder**.
- [x] With nothing to show, Files says **No files found**

### Favorites
- [x] Favorites lists the favorite notes, chats, files, and folders whose name matches. One that does not match is hidden.
- [x] With nothing to show, Favorites says **No favorites found**.

### Opening a result
- [x] Clicking a note, chat, or file opens it. The query stays, so the lists stay filtered. Clearing the field restores the lists and the stored collapse state.
- [x] A collapsed module stays collapsed. Its rows are filtered when the module is open.

## 3.3 Notes

Polymatica has a Note editor.

### Side Bar: note tree

#### UI:

- [x] The note tree shows one row per note. A row shows a chevron, an icon, a label, a project name, a star, `+`, and `…`.
  - [x] The chevron sits on a note that has children. It points right when the branch is collapsed and down when it is open. A note with no children leaves that gap empty. A child row is indented under its parent.
  - [x] The icon is the note’s emoji, or a page icon when the note has none.
  - [x] If the note has a name, the label is the note's name. If the note doesn't have a name, the label is "New note".
  - [x] The project name is small type beside the label when **All** is selected and the note belongs to a project. See §3.1.
  - [x] A filled star sits on the row when the note is a favorite.
  - [x] `+` and `…` appear when the row is hovered. `+` is **New subpage**. The open note’s row is filled. The `…` button stays filled while its menu is open.
  - [x] The `…` menu is **Rename**, **Duplicate**, **Add to favorites** or **Remove from favorites**, **Copy path**, **Open in new split pane**, **Add to project**, **Remove from project**, and **Delete**. There is no color list. The menu floats over the sidebar.
  - [x] **Rename** replaces the label with a text field. The name is selected and shown without `.md`. The icon stays beside the field.

#### UX:

- [x] Create a note: In the Notes module, `+` or ⌘N creates a note. The row appears immediately, before the note is saved.
- [x] Create a subpage: On a note row, hover `+` creates a subpage under that note. The subpage appears at once, before it is saved.
- [x] New note position: A new note, including a subpage, is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → Notes. See §3.6.
- [x] Open a note:
  - [x] Open note by clicking a note row: opens the note editor for that row.
  - [x] In the `…` menu, **Open in new split pane**: opens the note in the split pane.
- [x] Duplicate a note: In the `…` menu, **Duplicate** copies the note in the same folder as `{name} copy`, then `{name} copy 2`. The copy keeps the content, icon, and subpages. The copy opens in the workstation.
- [x] Delete a note: In the `…` menu, **Delete** removes the note and closes any tab that had that note or a child open.

- [x] Expand or collapse a note: On a note row, the chevron expands or collapses that branch.
- [x] Nest a note: Drag a note row onto another note. The note nests under that note.
- [x] Reorder notes: Hold ⌥ (Alt) and drag a note row. The note reorders among its siblings.

- [x] Attach a note to a chat: Drop a note row on a chat. The note attaches as a chip, and nothing is sent.
  - [x] Drag a favorite: A favorite note row, including one in the Favorites module, uses the same drag as a note, so it can be dropped on a chat.
- [x] Link a note: Drop a note row on an open note. The drop inserts a link to that note.

- [x] Rename a note: In the rename field, Enter or leaving the field renames the note. A blank name is ignored. `/` and `\` are dropped.
  - [x] The row, an open tab, and the editor follows the rename.
  - [x] The user can give notes the same name. (Backend handling in §4.1.)
  - [x] Cancel a rename: In the rename field, Escape cancels.

### Canvas: note editor

#### UI:

Notes header bar:
- [x] When a note is open, a bar spans the top of the canvas, above the note column. 
  - [x] The bar’s background is white, the same as the canvas. Its bottom border is transparent.
  - [x] It stays put when the note scrolls.
- [x] Breadcrumbs: The note’s breadcrumb trail is in the left of the header bar. 
  - [x]Each ancestor shows its icon then its name, with `/` between ancestors. After the last ancestor, `/`, then the open note’s icon and title. An ancestor opens that note. The open note’s title follows the title field; with no real title yet, it reads "New note". A note with no page above it shows only its own icon and title.
- [x] The right of the header contains, in this order:
    - [x] The favorite star button. Hovering it says “Add to favorites” or “Remove from favorites”.
    - [x] "Edited …" text
    - [x] "Add to chat" button. It opens a chat in the right split pane and attaches this note. ⌘⇧L does the same while the note is focused.

Add icon or cover:
- [x] Add icon button: If a note has no icon and the title is hovered, on top of the title, show an "Add icon" button.
  - [x] [to-do: describe what happens, the user flow, when the user clicks this add icon button]
- [x] Add cover button: If a note has no cover and the title is hovered, on the title, show a "Add cover" button, beside the "Add icon" button.
  - [x] [to-do: describe what happens, the user flow, when the user clicks this add cover button]

Note Title:
- [x] Title field: When a note is open, at the top of the note column, a growing field at 40px, bold, with line height 1.2. 
  - [x] A long title wraps inside the column.

Note Body: 
- [x] Heading and text size: When a note is open, in the body, a heading 1 is 30px, a heading 2 is 24px, and a heading 3 is 20px. Headings are semibold, with line height 1.3. Heading 1 has 1.08em above it, heading 2 has 1.1em, and heading 3 has 1em. A text block is 16px, regular, with line height 1.5.
- [x] Note body: When a new note opens, under the title, one empty paragraph, with no heading and no starter sentence.
- [x] Title and body alignment: When a note is open, the left edge of the title text lines up with the left edge of the body text. The `+` and the drag handle sit to the left of the body, and they do not push the body text to the right of the title.

Block Controls:
- [x] Block controls: When the user hovers a block, on that block, `+` and a drag handle.
  - [x] Style the `+` and drag handle like in "/docs/block_controls.png".
- [x] Active block: When the block holds the caret, on that block, a light gray background, with `+` and the handle visible.

Tables:
- [x] Table: In the note column, a table whose cell text wraps inside the borders, whose row grows to fit, and whose columns take width from their content.

#### UX:

--- Note Icon and Cover UX: ---
- [x] Store an icon: When the user clicks the "Add icon" button, an icon menu appears and the user can select an icon. The icon is shown on the note and in the sidebar.
- [x] Add Cover: When a user clicks "Add cover" add gradient preset cover. 
  - [x] If the page has a cover, show the options: "Remove", "Upload Image".
    - [x] If the user clicks "Remove": remove the cover.
    - [x] If the user clicks "Upload Image": open the file picker and place the uploaded image as the cover.
- [x] Close a blank note: When the title is still **New note** and the body is only empty paragraphs, and the user closes the tab, then the note drops from the sidebar.

--- Note Title UX: ---
- [x] New note title: When a new note is created by any means, then the sidebar, the tab, and the breadcrumb show **New note**, the note has no icon, and the title field is empty with the placeholder **New note**.
- [x] Rename from the title: When the user presses Enter in the title field, or leaves the title field, then the note is renamed from the typed title.
  - [x] Same names: When the user gives a note the same name as another note, then the name is kept.
- [x] Enter in the title: When the user presses Enter in the title field, the title text stays. The save does not flash the block highlight or move the caret back to the title. Enter does not insert a line break in the title.
- [x] Enter moves the caret to the body: When the user presses Enter in the title field, the user caret is navigated to a new block in the first position of block list.

--- Typing UX in the note editor: ---
- [x] Markdown shortcuts: When the user types `#` , `##` , `###` , `-` , `1.` , `[]` , `>` , or ````` at the start of a block, then the block converts.
- [x] Keep the caret stable: When the user is typing in a block, then the caret stays in that block.
- [x] Use the slash menu:
  - [x] When the user types `/` at the start of a block, or after a space, then the slash menu opens.
  - [x] Slash menu options: BlockNote Defaults + custom blocks: callout, toggle, divider, and subpage.
  - [x] The menu stays closed when `/` is typed in the middle of a word.
  - [x] When the menu is open, and the user types characters after the slash, then those characters filter it.
  - [x] Typing inside the following blocks does not open the menu:
    - [x] code

--- Custom Blocks ---
Custom Blocks are: Callout, toggle, divider, and subpage are custom blocks.

Callout:
- [x] Implement callout based on image '/docs/callout.png'.
- [x] Callout block keystroke behavior:
  - [x] When the user presses Shift+Enter in a callout, then a line break is inserted.
  - [x] When the user presses Enter inside a callout:
    - [x] If the line is empty: go to next block.
    - [x] If the line is not empty: insert line break.
  - [x] Backspace to text: When the caret is at the start of a callout, and the user presses Backspace, then the block turns into text.

Toggle: Based on Notion toggles.
- [x] A toggle has a chevron and a title. Nested blocks sit under the title. The chevron shows or hides the nested blocks. A new toggle starts open.
- [x] Toggle keyboard behavior:
  - [x] Enter:
    - [x] If the toggle-chevron is collapsed:
      - [x] If the toggle is empty: navigate to next empty block bellow.
      - [x] If the toggle is not empty: create a new toggle bellow.
    - [x] If the toggle-chevron is expanded: navigate caret to the respective nested block.
  - [x] Backspace to text: When the caret is at the start of a toggle, and the user presses Backspace, then the block turns into text.

Divider:
- [x] The `/` menu shows a "Divider" block: a horizontal line.

Subpage:
- [x] Create a subpage: When the user runs `/page`, or chooses Turn into → Subpage, then the child page is created and the sidebar tree stays in sync.
- [x] Subpage row: In the parent note, the child note, with an open-in-tab control on the row.
- [x] Subpage link: Inside a block, a subpage hyperlink shows the note’s emoji, then the note’s title. The title is underlined. A note with no emoji shows the page icon. A note with no name shows **New note**.
- [x] Delete a subpage: When the user deletes the subpage block, then the child note and its children are deleted, including from the sidebar. When the user presses ⌘Z, then the child comes back in the editor and in the sidebar. When the user presses ⌘⇧Z, then the child is deleted again.
- [x] Open the same subpage: When the user opens a subpage from the tree, then it opens in the editor. When the user opens it from the subpage block, then it opens inline, with a control to open it in a tab.
- [x] Undo deleting a subpage: When the user deletes a subpage block, then that note is removed from the tree. When the user presses ⌘Z, then it is restored in the editor and in the tree. When the user presses ⌘⇧Z, then it is removed again.
- [x] Delete a nested note. Note B is a subpage of note A.
  - [x] When the user deletes B from the sidebar, then the subpage block for B is removed from A.
  - [x] When the user deletes the subpage block for B in A, then B is removed from the sidebar, and so is every note nested under B.
  - [x] When the user deletes A, from the sidebar or from anywhere else, then B is deleted too, and so is every note nested under B.
- [x] Undo and redo of a deleted subpage apply when the caret is not in a text field.

### Interactions between note editor and chat
- [x] Add to note chat: When the user clicks the "Add to chat" button or presses command-Shift-L, a chat in right split pane and attach note to chat.
- [x] Add highlighted text to chat:
  - [x] When the user highlights a text, alongside the text-editing options, a button "Add to chat" shows.
  - [x] If the user clicks this button, or presses the command-L hotkey, then a chat pane opens in the right pane of the split pane: The chat composer has:
    - [x] The `.md` file of the note attached,
    - [x] As well as an in-line chip with the specific link to the highlighted text (`title:12-18`). This is the same behavior as in Cursor's feature of text highlighting -> "Add to chat".

### Others: 
- [x] Sync sidebar, tabs, and note editor: When the user creates, renames, nests, reorders, favorites, duplicates, or deletes a note, then the side bar note tree and any open tab update together.

## 3.4 AI Chat

One chat screen serves Home, every chat tab, and the side chat opened beside a note or a PDF. A chat is a reusable thread saved as a `.json` file under `chats/`. A prompt can carry notes, chats, files, PDFs, and quoted passages. Replies stream in as Markdown and can be edited, retried, or copied; the model can also write new notes into the library. The composer runs three modes, **Chat**, **Literature Review**, and **Polymath**, on a model chosen from the active models in Settings.

### 3.4.1 UI

Chat and its place in the app:

- [x] A chat is a tab. With no tabs open, the canvas is the Home chat. A chat with no messages, Home included, shows **Where should we start?** with the composer centered under it. A chat with messages shows the thread in a centered column, with the composer pinned at the bottom.
- [x] A new chat that has not been sent is a tab only. It has no row in the Chat module until the first send stores it (§3.4.2).
- [x] A side chat opens in the right pane beside the note or PDF that sent it, named **Chat — {file name}** until its first send (§3.4.2). The file stays in the left pane.
- [x] The chat canvas has no header. The tab and the sidebar row carry the chat name without `.json`. The row shows the chat icon and, in **All**, its project name. Its `…` menu is Rename, Duplicate, Add to favorites or Remove from favorites, Add to project or Remove from project, and Delete (§3.0, §3.1).
- [x] A chat tab shows the same icon as a chat row in the Chat module: the indigo chat icon, not a file icon. The tab and the row keep their own sizes for it.

Thread:

- [x] A user prompt is a soft gray bubble on the right. Its attachment chips, quote cards, and inline highlight pills sit above the prompt text.
- [x] An assistant reply is open text on the white canvas, with no bubble, avatar, or icon. It renders Markdown: headings, lists, tables, quotes, links, and fenced code.
- [x] A reply renders LaTeX math inside its Markdown: an expression wrapped in `$…$` is typeset inline within the surrounding text, and one wrapped in `$$…$$` on its own lines, or alone in a paragraph, or written as a `\begin{…}` … `\end{…}` environment, is typeset as a display block. A display block is horizontally centered in the thread; one wider than the thread keeps its left edge in view and scrolls sideways. The delimiters are not shown. The inline form needs its `$` against the expression on both sides, and a closing `$` may not run into a digit, so a pair of amounts in prose — “costs $5 and $12” — stays text. An expression that does not parse is drawn as its raw TeX in red instead of breaking the reply.
- [x] Under a reply, small type shows the model, the token count, and the estimated price, then the timestamp. The model, tokens, and price appear only with **Show chat cost** on (§3.6); the timestamp always shows. With billing data and **Show chat cost** on, the top right of the thread shows **This chat** with the estimated total price and tokens.
- [x] Each user prompt and each assistant reply has Copy, which confirms with a check for a moment. The latest turn keeps its actions visible; older turns show them on hover. A user prompt also has Edit and Retry.
- [x] A reply that made a note shows a note card with a file icon, the note title, and **Document · MD**. Clicking it opens that note in the other pane. The card stays pressed while the note is open.
- [x] Selecting text in the thread opens a floating toolbar with **Reply** (⌘L) and **Copy**.
- [x] While a reply runs, a spinner row reads **Generating response ({model})…**. Literature shows **Searching approved sources and drafting literature review…**.

Composer:

- [x] The composer is one rounded bar with a zinc border on the white canvas. Attachment chips and quote cards sit above a growing prompt field. The bottom row holds `+`, the mode chip, the model button, and a circular up-arrow send control.
- [x] A chip shows the item’s icon, name, and short type detail, with an X to remove it. A quote card shows the source and a two-line preview; it expands when the text is longer. An inline highlight is a blue pill in the prompt.
- [x] The mode chip is green **Chat**, orange **Literature Review**, or violet **Polymath**. Its menu lists all three with a one-line description: “A normal conversation”, “Search papers and draft a review”, “Compare claims across fields”. Placeholders follow the mode: **How can I help you today?**, **Ask a research question…**, **Compare claims across fields…**.
- [x] `+` **Add** has **Note** and **PDF** rows. Each opens a list of workspace notes or PDFs; a list of more than eight has a filter. A check marks an item already on the prompt, and choosing a checked row removes it. Sending a whole PDF to a chat that already holds it from Add to Chat flashes the existing chip instead of adding a second one.
- [x] The model button shows the active model’s name. Its **Models** menu groups models under their provider, leaves out a provider with no key, shows each context window, and marks **Recommended** and **Default**. The model this chat uses carries **In this chat**; a saved model that is no longer listed gets its own **In this chat** row. **Choose models…** opens Settings → Models. With no active model, the menu says **No models active.**
- [x] In Literature Review, **Advanced settings** sits under the composer. It lists field and subfield filters, shows the active filters with remove controls, and accepts typed custom fields and subfields.
- [x] Send is available when the prompt has text, an attachment, or a quote, and no reply or literature search is running.
- [x] A warning above the composer reads **The API key for {provider} is missing.** or **No models active. Choose models in Settings.**
- [x] Dragging a note, chat, file, or PDF over the chat shows a dashed **Add to chat** overlay with **Drop notes, chats, or files**.

Literature Review card:

- [x] A source-suggestion reply shows **Suggested sources — select what to include**: a checklist of titles with authors, year, and URL, and **Approve & run search**, disabled until at least one source is checked.

### 3.4.2 UX

Starting and saving:

- [x] `+` in the Chat module or ⌘⇧N creates a Chat-mode chat. A New Tab card (**Chat**, **Literature Review**, **Polymath**) creates a chat in that mode. The chat opens in a tab, in the project selected in the switcher, with the caret in the composer. Nothing is written under `chats/` until the first send. Closing it before that drops it.
- [x] A new chat is not stored or shown in the sidebar until the user sends the first message. Before that send the Chat module has no row for it, so it cannot be searched, renamed, favorited, tagged with a project, duplicated, or deleted from the sidebar, and the tab reads **New chat** — or **Chat — {file name}** for a side chat.
- [x] The first send writes the chat file and keeps the prompt, mode, model, attachments, and quoted passages. Each later send saves the thread again. On Home, that send creates the chat, opens it, and clears `homePending` in `.daedalus/workspace.json`.
- [x] The first send names the chat after the first user message. The stored file name, the sidebar row, and the tab read the first few words of that message: its text flattened to one line, then cut at a word boundary to at most six words or 48 characters, whichever is shorter. `/`, `\`, and a leading `.` are dropped, so the chat is never a hidden file. The row and the tab leave out `.json`. A later message does not rename the chat, and Rename still sets any name the user types. When `chats/{name}.json` is already taken, the file is `{name} 2.json`, then `{name} 3.json`, and the row and the tab follow the file name.
- [x] When the first message has no text, only attachments or quoted passages, the chat is named from the first attachment or quote source without its extension. With neither, it keeps the name it had before the first send: **AI Thread N**, with N the next chat number, or **Chat — {file name}** for a side chat.
- [x] Opening a chat shows its thread even when no API key is set. The chat reopens with the model it last used, its mode, literature state, and project.
- [x] The row’s `…` menu holds Rename, Duplicate as `{name} copy.json`, Add to favorites or Remove from favorites, Add to project or Remove from project, and Delete. Duplicate opens the copy. Rename, duplicate, and delete keep the sidebar, the chat file, and any open tab in step.

Sending and replies:

- [x] In the composer, Enter sends and Shift+Enter inserts a newline. Send, Edit, and Retry are unavailable until a running reply finishes.
- [ ] **New prompt at the top of the thread**: When the user sends a message, the thread scrolls so the new user turn — its attachment chips, quote cards, and highlight pills, then the prompt bubble — starts at the top of the visible thread instead of jumping to the bottom, in a thread with existing messages as well as a new one, whatever its scroll position at the time of the send. The scroll uses the rendered turn, so the prompt lands at its final position, and the reply then streams in below it without moving it off the top; when the content below the prompt is shorter than the viewport, the thread scrolls to its maximum offset and no spacer is added, so the prompt sits as high as the content allows.
- [x] A reply streams into the thread. The thread follows the bottom while the user is at the bottom; scrolling up stops it, and scrolling back within 80 px resumes it.
- [x] A new chat starts on the workspace default model, or the first active model when there is no default. A chat that already has messages keeps the model it used; the menu lists that model under **In this chat** until the user picks another. Choosing a model sets it for the next turn.
- [x] A missing provider key shows the warning and runs no completion; the draft stays in the composer. A provider error becomes the assistant reply, and a run never saves an empty reply.
- [x] **Edit** opens the prompt in place. **Save** or Cmd/Ctrl+Enter sends the revision; **Cancel** or Escape leaves the thread unchanged. **Retry** sends the same prompt again.
- [x] Edit and Retry drop that prompt, its reply, and every later turn, then run the prompt again. Attachments and quoted passages stay. In Literature Review the question starts again.

Attachments and passages:

- [x] Dragging a note, chat, file, or PDF row from the sidebar, or dragging a file from the computer, adds a chip; nothing is sent. **Add** does the same for a workspace note or PDF. An item can be attached once. Removing its chip removes it from the next message. Backspace or Delete beside an inline highlight pill removes that pill.
- [x] **Add to chat** on a note header (⌘⇧L) opens a new side chat with the whole note attached as a note card. Highlighting text and choosing **Add to Chat** (⌘L) in a note or PDF uses the side chat already open beside that file, or opens one; it attaches the file card and puts a highlight pill at the caret. The pill for a note reads `title:12-18`; a PDF pill carries its page and line range.
- [x] A note card sends the note as context with the message. A PDF card is the PDF itself to Claude; with another provider, or for a PDF named in the prompt with no card, the app sends its text and may cut a very long PDF. A chat or other file card names the item to the model.
- [x] Dropping a chat on another chat attaches it as a chip. Dropping a note, chat, or file on an open note inserts a link instead. A favorite row drags the same way as its item.
- [x] A highlighted passage in the thread can be sent back as a quote card with **Reply** or ⌘L. Removing the card or deleting its pill removes the passage from the next message.

Modes:

- [x] **Chat** is a normal conversation. When the user asks for a note, page, or table, the model calls `create_note`. The note is written under `notes/`, takes the chat’s project (§3.1), opens beside the chat, and appears as a card. The reply carries a short confirmation, not the note body. Chat does not edit an existing note.
- [x] **Polymath** runs the same thread and note tool under a harness. The model names the field of each claim, sets claims beside each other (agreement, conflict, assumptions), offers a higher view only when the comparison supports it, and does not invent citations. Attached notes and files are the sources.
- [x] **Literature Review** is a state machine and does not call `create_note`:
  - [x] The user asks a question. The question, plus any field and subfield filters, goes to OpenAlex.
  - [x] The assistant returns up to ten candidate sources as a message and a checklist. The first four are checked. The user adjusts the list and approves.
  - [x] Approval runs the search. Claude Sonnet 5.5 writes two or three sentences on each source’s relation to the question; without an Anthropic key, a short template stands in. The app writes `Literature Review — {question}.md` under `notes/`, takes the chat’s project (§3.1), and fills the note with an overview, the question, the filters, and, per source, a heading, citation, URL, and relation text.
  - [x] The review note opens beside the chat. The reply finishes with **I saved the literature review in {title}.** and its note card.
- [x] Field filters are saved on the chat. They are appended to the OpenAlex query and named in the relation prompt; with none, the search is unscoped.
- [x] Shift+Tab, or the mode menu, changes the mode. The thread, model, attachments, and project stay. Switching to Literature Review initializes its state when the chat has none, and the mode is saved to the chat file.
- [x] The first message after a completed review searches again for candidate sources and waits for approval.

Cost and focus:

- [x] **Show chat cost** is off until turned on in Settings → Chat. On, each reply shows its model, tokens, and estimated price, and the thread shows **This chat**. Prices are estimates from token counts and published list prices, not a provider invoice.
- [x] The price under a reply uses the model that answered that turn, so a later model change does not rewrite earlier prices.
- [x] A new chat, Home, and a side chat put the caret in the composer when they open.

## 3.5 Files

The Files module is the workspace library. It holds the files and folders under `files/`, whatever their extension, and those items stay in the workspace library. A file opens in a viewer: a PDF in the PDF reader, every other file in the file preview. Files and folders can be favorites and can belong to a project (§3.1). Notes and chats are not created here.

### Side bar: file tree

UI:

- [x] The Files module shows the library tree under `files/`. Its top-level rows are the files and folders directly inside `files/`, and a folder opens into its own children, to any depth. It shows the library only: not `notes/`, `chats/`, `projects/`, `.daedalus/`, or the workspace root.
- [ ] Every file and folder under `files/` is listed, whatever its extension.
- [x] A name that starts with `.` is not listed.
- [x] At every level, folders come first, then files, each sorted by name.
- [x] A folder row shows a chevron (right when collapsed, down when open), a closed or open folder icon, its name, a hover `+`, and a hover `…`.
- [x] A file row shows an empty gap where a folder chevron would sit, an icon, its whole name with the extension, and a hover `…`. A `.pdf` uses a filled page icon; every other file uses the page icon.
- [x] When **All** is selected and the file or folder belongs to a project, the project name sits in small type beside its name. A file inside a folder that already carries that same project shows no extra name, as in §3.1.
- [x] The open file’s row is filled. A row stays filled while its `…` menu is open. A row being dragged is at 40% opacity.
- [x] An expanded folder with nothing inside shows an italic **Empty folder** row.
- [ ] An empty library shows **No files yet**. The search empty state stays **No files found** (§3.2).
- [ ] The Files module header has a hover `+` whose menu is **New folder**, a divider, **Add file**, and **Add folder**. There is no **New file**.
- [ ] A folder row’s `+` opens the same three commands for that folder. It offers no note or chat commands.
- [x] The row `…` menu is **Rename**, **Add to favorites** or **Remove from favorites**, **Add to project** (with its project list, or **No projects yet**) or **Remove from project**, **Copy path**, and **Delete**. There is no Duplicate and no color list.
- [x] Files rows show no star. A favorite file or folder is marked in the Favorites module (§3.0).

UX:
- [x] Open a file: clicking a file row opens it in a viewer tab. A file already open is selected in its existing tab. Clicking a folder row, or its chevron, expands or collapses it. A folder never opens a tab.
- [x] Folders start collapsed. Folders left open come back open when the workspace opens again.
- [x] Create a folder: **New folder**, from the module header or a folder row, creates `New Folder 1`, then `New Folder 2`, in that place. The parent opens, and the new folder’s name sits in the rename field with the text selected.
- [ ] Add from Finder: dragging one or more files or folders from Finder over the Files module highlights the target folder, or the library root when the pointer is not over a folder row. Dropping copies them there. A dropped item takes the project rule in §3.1, and nothing opens.
- [x] **Add file** opens the native picker, allows more than one file, and copies the selection into the module root or the chosen folder. **Add folder** copies a folder and everything inside it. Neither opens a tab.
- [x] An added file or folder whose name is already used in that folder is saved with the next numeric suffix: `{name} 2.ext` or `{name} 2`.
- [x] Rename: the field shows the whole name, extension included, with the text selected. Enter or leaving the field saves; Escape cancels; a blank name is ignored. The row, an open tab, and a stored favorite follow the rename.
- [x] A file renamed to a name already used in its folder becomes `{name} 2.ext`.
- [ ] A folder renamed to a name already used in its folder becomes `{name} 2`. A dot in a folder name is not treated as an extension, so `v1.2` becomes `v1.2 2`.
- [ ] Delete asks first. A file asks `Delete “{name}”? This removes the file from your workspace.` A folder asks `Delete “{name}”? This removes the folder and everything inside it.` **Delete** removes it; **Cancel** keeps it. A deleted folder goes with all its contents, every open tab on the item or anything inside it closes, and its favorite and project entries are dropped.
- [x] **Add to favorites** / **Remove from favorites** works on a file and on a folder. **Copy path** copies the workspace-relative path (`files/…`).
- [x] **Add to project** lists the projects, checks the current one, and says **No projects yet** when there are none. **Remove from project** appears when the item belongs to one.
- [x] A new folder or an added item joins the project stored on the folder it goes into; when that folder has none, it follows the project selected in the switcher (§3.1).
- [x] Drag a file row into a chat to attach it as a chip, or onto an open note to insert a link. Folder rows do not drag. A file or folder cannot be moved to another folder by dragging.
- [x] Search and the project switcher filter the tree in place; §3.2 and §3.1 own those rules.

### Canvas: file viewer

UI:

- [x] A library file opens in a tab labeled with its whole name, extension included. 
- [x] File preview header:
  - [x] The file preview header shows the file name, then its full local path.
  - [x] The PDF reader header shows the file name. A toolbar under it holds, left to right: **Previous page**, `{page} / {pages}`, **Next page**, a divider, **Zoom out**, the zoom percentage, and **Zoom in**.

- [x] File preview body:
  - [x] The preview is read-only. Nothing in it can be edited.
  - [x] An image shows inline, scaled to the pane width. 
  - [x] A text file shows as raw monospace text: line breaks and indentation are kept, and a long line wraps inside the pane instead of scrolling sideways. 
  - [x] Markdown and JSON are not rendered.
  - [x] The type comes from the file’s extension, matched without case. §4.3 owns the extension lists and the size ceilings.
  - [x] A file the preview does not cover — another type, or an image or text file over its ceiling (8 MB, 1 MB) — shows no content and reads **This file is stored in the project folder. Open it in Finder to view it with another app.**

- [x] PDF file viewer:
  - [x] A `.pdf` opens the PDF reader; every other library file opens the file preview.
  - [x] The PDF pages sit in one continuous, scrollable stack on a gray background, each page framed with a small gap between pages.
  - [x] While a PDF loads, the reader says **Opening PDF…**. A PDF that cannot be read says **Restart Polymatica to open this PDF.** or **Could not open this PDF.**

UX:
- [x] Scrolling:
  - [x] A file tab keeps its own scroll position. When the user scrolls a file in a tab — a PDF, or another preview with a scroll container — opens another tab, and comes back, the viewer restores the scroll offset it had. Each open tab keeps its own position, so the same file open in the left and right panes can sit at two places at once. A PDF restores its page anchor (the page and the offset within that page), so a zoom change or a pane resize keeps the reader in the same place. 
  - [x] The last active scroll offset is remembered per file: closing the tab keeps it, and opening that file again, in a new tab, returns the viewer to that offset.

- [x] Zoom in and out:
  - [x] Pinch to zoom: When the user pinches with two fingers on a Mac trackpad over an open file in the file viewer, the viewer zooms out and in continuously with the gesture, without the toolbar buttons.
  - [x] A zoom does not flash: the toolbar buttons and a pinch both keep the page already on screen, stretched to the new size, until the page drawn at that scale replaces it. The reader never sees a blank or white page between the two, and a selection made just after a zoom matches what is on screen.
  - [x] PDF zoom: the page is fitted to the pane width at 100%. **Zoom out** and **Zoom in** step by 25% within 50% and 300%. Clicking the percentage resets it to 100%.

- [x] PDF viewer:
  - [x] PDF navigation: the page counter follows the scroll, and **Previous page** and **Next page** move the reader one page and update the counter.
  - [x] A new tab on a PDF starts at fit width; zoom is not remembered. Scroll position and the PDF page anchor are remembered, as above.
  - [x] Selecting PDF text shows **Add to Chat** with ⌘L. ⌘L sends the selection to the side chat. With nothing selected and the PDF focused, ⌘L attaches the whole PDF as a file card in a new chat. §3.4 owns the chat side, the card, and the pill.

## 3.6 Settings

The gear in the footer and ⌘, open this dialog over the app. It is not a tab. The X, the dimmed backdrop, and Escape close it. ⌘, and the gear close it when it is already open. 
- [x] The left rail is labeled Workspace and lists:
  - General
  - Models
  - Notes
  - Chat

### General

- [x] **General** edits the workspace name and emoji, written to `workspace.json`.
- [x] **Name** is the name on the sidebar profile button. Enter, leaving the field, or closing the dialog writes the trimmed name onto the active workspace in `.daedalus/workspace.json`. A blank name is ignored and the field returns to the stored name. The first letter is stored as the initial.
- [x] **Icon** shows the workspace emoji, or that initial when there is no emoji. The button opens the emoji picker. A choice is written at once. **Remove** clears the emoji. **Random** picks one and leaves the picker open. Escape, or a click outside the picker, closes the picker and leaves the dialog open.

### Models

- [x] **Models** holds the provider API keys, written to `.daedalus/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`) and DeepSeek (`DEEPSEEK_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] Each change is written to `.daedalus/.env` as it is made. That file is what the chat uses to decide which providers have a key.

#### Active models

Each provider offers more than one model. The user turns on the models the chat menu should list.

- [x] **Models** block: Under the key field of the selected provider row, a block lists that provider’s models. It appears when that row is selected. It sits full width, indented under the row, on a light panel.
- [x] Model row: A row shows the model name, then its context window in small type, then a check control.
- [x] Check control: The control is a checkbox, not a switch. The whole row is one click target: the name, the meta line, and the box all toggle the model. Space and Enter toggle it when the row has focus.
- [x] Where the choice is stored: Every check and uncheck is written at once to `.daedalus/.env` as `ACTIVE_MODELS`, a comma-separated list of model ids.
- [x] Default: A workspace with no `ACTIVE_MODELS` line treats every model of a configured provider as active.
- [x] Clearing a key: Clearing a provider’s key leaves its model choices as they are. The block stays, its rows are disabled, and a hint reads **Add a key to choose models.**
- [x] No active model: With every model of a provider unchecked, the block says **No models active.** and that provider does not appear in the chat model menu.
- [x] Chat model menu: The menu groups models under their provider name and hides a provider with no active model. With nothing active, the menu says **No models active** and offers **Choose models**, which opens Settings on Models.
- [x] Which model a chat uses: A new chat uses the default model when the workspace sets one, and the first active model in the menu otherwise. A chat that already has messages keeps the model it used, and the menu lists that model under **In this chat** until the user picks another. See **Default model**.

#### Default model

The user picks the model that a new chat starts on. Without a pick, the chat keeps the behavior above and starts on the first active model.

- [x] **Default model** row: A full-width row under the provider rows reads **Default model**, then the chosen model’s name, then a menu. It sits on the same light panel as the models blocks.
- [x] Picker: The menu groups the active models under their provider name, the same as the chat model menu, and leaves out a provider with no key. The chosen model carries a check.
- [x] Choosing: Clicking a model writes its id at once to `.daedalus/.env` as `DEFAULT_MODEL`, and the row shows that model’s name and provider.
- [x] No default: With no `DEFAULT_MODEL` line, the row reads **First active model** and new chats start on the first active model in the chat menu.
- [x] Clearing: **Reset** removes `DEFAULT_MODEL` from `.daedalus/.env`, and the row returns to **First active model**.
- [x] No choices: With no active model, the row is disabled and reads **No models active.**
- [x] Unusable default: When `DEFAULT_MODEL` names a model that is unchecked, belongs to a provider with no key, or is not in the catalog, the app ignores it and starts new chats on the first active model. The stored id is left as it is until the user picks again.
- [x] Mark in the chat menu: The default model carries **Default** beside its name in the composer’s model menu.
- [x] Existing chats: The default only sets the model of a new chat. A chat that already has messages keeps the model it used, and the menu lists that model under **In this chat** until the user picks another.

#### Model catalog

The ids and context windows are the ones the providers publish in November 2026. Prices are not shown.

- [x] Anthropic lists four models. A menu id keeps the `anthropic/` prefix; the text after the prefix is the string the Anthropic client sends.
  - [x] Claude Sonnet 5.5 (`anthropic/claude-sonnet-5-5`), 1M tokens.
  - [x] Claude Opus 5.5 (`anthropic/claude-opus-5-5`), 1M tokens.
  - [x] Claude Haiku 5.5 (`anthropic/claude-haiku-5-5`), 1M tokens.
  - [x] Claude Fable 5.2 (`anthropic/claude-fable-5-2`), 1M tokens.
- [x] DeepSeek lists two models. The menu id is the string the DeepSeek client sends.
  - [x] DeepSeek Flash (`deepseek-flash`), 1M tokens. It is served by DeepSeek-V4.1-Flash-1017.
  - [x] DeepSeek V4 Pro (`deepseek-v4-pro`), 1M tokens. It is served by DeepSeek-V4-Pro-0813.

### Notes

- [x] **Notes** holds the note settings, stored on this machine.
- [x] **New note position** is a choice of **Top** or **Bottom**. **Top** is the default. **Top** inserts a new note at the top of its siblings. **Bottom** inserts it at the bottom. The choice is `polymatica.newNotePosition` in `localStorage` on this machine. Missing, or anything other than `bottom`, is **Top**. See §3.3.

### Chat

- [x] **Chat** holds the chat display settings, stored on this machine.
- [x] **Show chat cost** is off until it is turned on. The choice is `polymatica.showConversationCost` in `localStorage` on this machine, not in the workspace. On, a thread that has billing data shows **This chat** with the estimated price and token total, and each assistant reply shows its model, token count, and price. The price is estimated from token counts and published list prices. The time under a reply stays either way. There is no Cost button in the chat.

# 4. Tech

## 4.1 Notes

### Note model
- [x] A note is a `.md` file under `notes/`, or a legacy `.md` file at the workspace root. Labels omit `.md`.
- [x] Ordinary prose serializes as Markdown: headings, paragraphs, lists, to-dos, callouts, quotes, toggles, code fences, dividers, tables, images, bookmarks, columns, subpages, and link chips.
- [x] A nested list item is a real child block, up to five levels.
- [x] Front matter holds `title`, `icon`, `updated`, and `path`, and, when set, `cover`, `color`, `order`, and `project`. Block ids live in the editor session and are not written to the file.
- [x] Choosing an icon writes it to front matter `icon`.
- [x] Child pages live in a companion folder beside the parent (`notes/Parent.md` → `notes/Parent/Child.md`). Sibling order is `order` in front matter. A subpage created from the note tree and one created from a subpage block are the same child file. `/page` and Turn into → Subpage create that child `.md` in the parent companion folder.
- [x] A `referencesTable` serializes as a Markdown table in the note.
- [x] A table parses from and saves as a GFM pipe table.
- [x] Covers and note images are copied into `.daedalus/assets/`. An image pasted from the clipboard is stored there. The main process serves the bytes back to the editor.
- [x] **Add to Chat** inserts a chip (`title:12-18`) at the caret in the prompt. The file card is what is sent.
- [x] The editor is the BlockNote library. The note canvas uses `@blocknote/core`, `@blocknote/react`, and `@blocknote/mantine` with a Polymatica adapter to the on-disk `NoteBlock` model.

### Note tree
- [x] A note created from the sidebar is placed at `notes/`. Nothing is written under `notes/` until the note has a real title or body. Typing a real title in the title field, or a real body in the note, creates the file. Closing a tab while the title is still **New note** and the body is only empty paragraphs writes nothing.
- [x] When a note has no child pages, clearing the title and the body removes the file.
- [x] When the file still has a generated `New note` name, clearing the title leaves that file name as it is.
- [x] A subpage is stored when it has a real title or body.
- [x] Expanded paths are stored under `notes.expanded`.
- [x] Favorites are notes, chats, files, and folders, stored under `sidebar.favorites`. A note path already stored under `notes.favorites` stays a favorite note.
- [x] Dropping a note row on an open note inserts a `pageLink`.
- [x] Renaming a note renames the file. The body is not rewritten. The companion folder moves with the file.
- [x] Notes may share a title. Front matter `title` is the name shown in the sidebar, the tab, and the editor, and it is stored as typed. The file path is unique in that folder. When `{name}.md` is already there, the file is `{name} 2.md`, then `{name} 3.md`. Front matter `path` is that file. The companion folder uses the file name. A link to the note uses the path.
- [x] Duplicating a note copies it in the same folder as `{name} copy.md`, then `{name} copy 2.md`. The copy keeps the body, icon, blocks, and companion folder. Front matter `title` and `path` match the new file.
- [x] Deleting a note removes the `.md` file and its companion folder.
- [x] Deleting a nested note removes its subpage block from the parent file. Deleting a note deletes every note nested under it.

### Editor
- [x] The save that runs when the user presses Enter in the title field does not remount the editor.
- [x] When a save runs, or the same Markdown reloads, the caret does not move or drop.
- [x] With the block menu open, Delete or Backspace deletes the block before the grip’s focus timeout has run.

## 4.2 Models
- [x] The catalog is `STATIC_MODELS` in `shared/models.ts`. It holds the four Anthropic models and the two DeepSeek models above, and nothing else.
- [x] Every id in the catalog is one the chat can call. `modelFromId` in `electron/chat.ts` maps each id to its provider client and to the model string that client receives: the text after `anthropic/` for Anthropic, the id itself for DeepSeek. An id it cannot map does not belong in the catalog.
- [x] The Anthropic client is built for the model the chat chose. `ANTHROPIC_API_MODEL` no longer answers for every `anthropic/` id. It stays the literature review’s Anthropic id, and becomes `claude-sonnet-5-5`.
- [x] The Claude 5 models reject `temperature`, and `@ai-sdk/anthropic@1.2.12` sends one whether or not the app passes it. The provider version, or its request options, change so `temperature` is sent only when the caller sets it. This is part of the catalog work: without it, no Claude 5 model can answer.
- [x] A chat saved on a model id that is no longer listed still resolves. `anthropic/claude-sonnet-4-6` sends `claude-sonnet-4-6`, which takes `temperature`. `deepseek-chat` is retired, so it sends `deepseek-flash`.
- [x] `DEFAULT_MODEL_ID` is `anthropic/claude-sonnet-5-5` and stays the shipped default. With no `DEFAULT_MODEL` line and no `ACTIVE_MODELS` line, the first active model is Sonnet 5.5, so a new chat starts there.
- [x] The active list filters the catalog in one place, so the composer menu, the home chat, a new chat, and a literature review all see the same models.
- [x] No path falls back to the whole catalog when the active list is empty. An empty list shows the menu’s empty state instead.
- [x] A provider with no key is left out even when its models are checked.
- [x] `ACTIVE_MODELS` and `DEFAULT_MODEL` are keys `writeEnvFile` in `electron/env.ts` writes, and `env.ts` reads them back so the chat can filter the catalog and know the starting model. When the `ACTIVE_MODELS` line is absent, its value is the full catalog, so the first key edit does not clear every model. `DEFAULT_MODEL` holds one model id, and when its line is absent a new chat starts on the first active model.
- [x] The price shown under an assistant reply still comes from the per-model rate table. `resolveBillingModelId` maps each catalog id to its own rate row, so a reply is estimated at the model that answered. No model row shows a rate.
- [x] The composer menu header reads **Models**. It no longer reads "OpenRouter Models".
- [x] Settings opens on **General**. **Choose models** in the chat menu opens it on **Models**.

## 4.3 Files
- [x] The library is the `files/` folder at the workspace root. Every entry below it is a library file or folder. A new folder or an import is refused unless its parent is `files/` or a folder inside it.
- [ ] File type follows location, not extension. A `.md` or `.json` in `files/` stays a library file: it is not read as a note or a chat. The note rule in §4.1 (`notes/` or the workspace root) and the chat rule in §3.4 (`chats/`) are unchanged.
- [ ] A file or folder dragged from Finder is copied into the target folder. The **Add file** picker allows more than one file; **Add folder** copies a directory tree. A name already present gets ` 2`, ` 3`, … before the extension.
- [x] Library project membership is stored in `.daedalus/files.json`, with schema `daedalus.files.v1` and a `projects` object keyed by workspace-relative path (`files/…`). A tag on a folder applies to every entry inside it; a child with its own tag wins, and an empty string marks a child as explicitly untagged.
- [x] Renaming or deleting a library item retargets or drops its `.daedalus/files.json` entry, its stored favorite (§4.1), and any note link that points at it.
- [x] Deleting a folder removes it recursively, drops every favorite and project entry under it, and closes the open tabs of every item inside it.
- [x] Which Files folders are open is stored in the workspace session (`expandedFolders` in `.daedalus/workspace.json`) and restored with the workspace.
- [x] The file preview is served by the main process: images up to 8 MB, text up to 1 MB, and no bytes for any other type. It reads `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` as images and `.csv`, `.txt`, `.md`, `.json`, `.bib`, `.log` as text. A file over its ceiling is served like an unsupported type, so the preview shows the **Open it in Finder** message in §3.5.
- [x] The PDF reader uses `pdfjs-dist` and builds its text layer with the page, so a selection made just after a zoom matches what is on screen.
