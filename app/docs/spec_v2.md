This document is the requirements specification documentation for the minimal viable product (MVP) of Polymatica AI.

# 1. Product
The MVP is a product with a small set of functional features, not a product with a lot of half baked features.

What?
Polymatica AI is an app that I am building for myself to do research in theoretical physics and philosophy of physics, as well as for business and coding. 

For whom?
People like myself who do research. Academics, scientists, engineers, investigative journalists, business people, etc.

# 2. App Shell

## 2.1 Welcome Screen

## 2.2 Main Screen

The main screen consists of two main components a Side Bar and a Canvas

### 2.2.1 Side bar

### 2.2.2 Canvas

# 3. Product Behavior

## 3.0 Side Bar
The sidebar is compact and Notion-like. It holds search, the project switcher, four modules, and a footer. It does not show a logo or the product name.

General Behavior:
- [x] Drag the right edge to resize the sidebar. Double-click that edge to reset the width. The open state and width are stored on the workspace session in `.daedalus/workspace.json`.

Search:
- [x] Search sits in an elevated field at the top. Its behavior is in §3.6.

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
- [x] **Send feedback** is the mail button in the footer, beside Settings. It opens the mail app to devs@polymatica.com with the subject “Polymatica AI feedback”.
- [x] Settings is the gear in the footer (⌘,). It is a dialog over the app. Its behavior is in §3.5.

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
- [x] A new file, new folder, added file, added folder, or added PDF does the same.
- [x] With **All** selected, a note written from a chat that belongs to a project joins that chat’s project. Saving again, changing the chat’s mode, editing the note, or duplicating the note or the chat keeps the membership it already has.
- [x] A note written from a chat takes that chat’s project when the switcher is a different project. That covers Add to Chat, Chat with paper, and notes the model writes, including literature review notes.
- [x] A new subpage under a note that stores a project joins that project.
- [x] A new subpage under a note that belongs to none, including through any page above it, follows the switcher.
- [x] A project stored only on a page above the parent does not count. The subpage follows the switcher in that case.
- [x] A new file or folder inside a folder copies the project stored on that folder. When the folder has none, the new item follows the switcher. A project on a folder above that one does not count.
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

## 3.2 Notes
Polymatica has a Note editor.

### Side Bar: note tree

#### UI:
- [x] The note tree shows one row per note. It has no **Favorites** heading and no **Notes** heading under the module title.
- [x] A row shows a chevron, an icon, a label, a project name, a star, `+`, and `…`.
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
- [x] New note position: A new note, including a subpage, is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → General. See §3.5.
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
Breadcrumb bar:
- [x] When a note is open, a bar spans the top of the canvas, above the note column. It stays put when the note scrolls. The breadcrumbs sit on the left. The favorite star and **Edited …** sit on the right.
- [x] The bar’s background is white, the same as the canvas. Its bottom border is transparent.

- [x] Header corner: When a note is open, at the top right, outside the column, the favorite star and the **Edited …** line together, with **Edited …** immediately to the left of the star.
- [x] Favorite star: In the note header, a star. Hovering it says “Add to favorites” or “Remove from favorites”. The note header has no **Add to Chat** control.
- [x] Breadcrumbs: When a note is open, on the left of the header bar with the favorite star, the note’s breadcrumb trail. Each ancestor shows its icon then its name, with `/` between ancestors. After the last ancestor, `/`, then the open note’s icon and title. An ancestor opens that note. The open note’s title follows the title field; with no real title yet, it reads **New note**. A note with no page above it shows only its own icon and title.

Add icon or cover:
- [x] Add icon button: When a note has no icon and the title is hovered, on top of the title, show an "Add icon" button.
- [x] Add cover button: When a note has no cover and the title is hovered, on the title, show a "Add cover" button, beside the "Add icon" button.

Note Title and Body:
- [x] Title field: When a note is open, at the top of the note column, a growing field at 40px, bold, with line height 1.2. A long title wraps inside the column.
- [x] Heading and text size: When a note is open, in the body, a heading 1 is 30px, a heading 2 is 24px, and a heading 3 is 20px. Headings are semibold, with line height 1.3. Heading 1 has 1.08em above it, heading 2 has 1.1em, and heading 3 has 1em. A text block is 16px, regular, with line height 1.5.
- [x] Note body: When a new note opens, under the title, one empty paragraph, with no heading and no starter sentence.
- [x] Title and body alignment: When a note is open, the left edge of the title text lines up with the left edge of the body text. The `+` and the drag handle sit to the left of the body, and they do not push the body text to the right of the title.
- [x] Block controls: When the user hovers a block, on that block, `+` and a drag handle.
- [x] Active block: When the block holds the caret, on that block, a light gray background, with `+` and the handle visible.
- [x] Block height: When a paragraph, callout, or code block wraps, on that block, a height equal to the lines it wraps to. One-line blocks keep the same gap. The height is not estimated from a character count.
- [x] Space below the note: Below the last block, a clickable area filling the space under the note. When the note is scrolled to the end, it stays below the last block.
- [x] Slash menu: When the slash menu is open, at the caret, commands for Text, headings, lists, to-do, callout, code, numbered list, toggle, quote, divider, subpage, image, bookmark, table, and columns.
- [x] Selection toolbar: When text in a text block is selected, beside the selection, bold, italic, code, strike, links, Cut, Copy, and **Add to Chat**.

- [x] Table: In the note column, a table whose cell text wraps inside the borders, whose row grows to fit, and whose columns take width from their content.
- [x] Subpage row: In the parent note, the child note, with an open-in-tab control on the row.
- [x] Subpage link: Inside a block, a subpage hyperlink shows the note’s emoji, then the note’s title. The title is underlined. A note with no emoji shows the page icon. A note with no name shows **New note**.

#### UX:
- [x] New note title: When a new note is created by any means, then the sidebar, the tab, and the breadcrumb show **New note**, the note has no icon, and the title field is empty with the placeholder **New note**.

- [x] Clear back to a draft: When the note has no child pages, and the user clears the title and the body, then the note stays in the sidebar as an unsaved draft.

Note Icon and Cover UX:
- [x] Store an icon: When the user clicks the "Add icon" button, an icon menu appears and the user can select an icon. The icon is shown on the note and in the sidebar.
- [x] Add Cover: When a user clicks "Add cover" add gradient preset cover. 
  - [x] If the page has a cover, show the options: "Remove", "Upload Image".
    - [x] If the user clicks "Remove": remove the cover.
    - [x] If the user clicks "Upload Image": open the file picker and place the uploaded image as the cover.
- [x] Close a blank note: When the title is still **New note** and the body is only empty paragraphs, and the user closes the tab, then the note drops from the sidebar.

Note Title UX:
- [x] Rename from the title: When the user presses Enter in the title field, or leaves the title field, then the note is renamed from the typed title.
  - [x] Same names: When the user gives a note the same name as another note, then the name is kept.
- [x] Enter in the title: When the user presses Enter in the title field, the title text stays. The save does not flash the block highlight or move the caret back to the title. Enter does not insert a line break in the title.
- [x] Enter moves the caret to the body: When the user presses Enter in the title field, the user caret is navigated to a new block in the first position of block list.

Blocks / Note Editing UX:

- [x] Markdown shortcuts: When the user types `# `, `## `, `### `, `- `, `1. `, `[] `, `> `, or `` ``` `` at the start of a block, then the block converts.
- [x] Change image layout: When the user changes an image’s width, alignment, or size, then the image updates.
- [x] Paste an image: When the user pastes an image from the clipboard, then the image is placed in the note.
- [x] Delete a subpage: When the user deletes the subpage block, then the child note and its children are deleted, including from the sidebar. When the user presses ⌘Z, then the child comes back in the editor and in the sidebar. When the user presses ⌘⇧Z, then the child is deleted again.
- [x] Keep the caret stable: When the user is typing in a block, then the caret stays in that block.
- [x] Chat with paper: When the user chooses **Chat with paper** on a paper card, then a new chat opens for that paper.

- [ ] ['PARTLY_OPEN'] Use the slash menu:
  - [x] When the user types `/` at the start of a block, or after a space, then the slash menu opens.
  - [x] Typing inside a code block does not open the menu.
  - [x] When the menu is open, and the user types characters after the slash, then those characters filter it.
  - [x] When the user presses the arrow keys, then the highlight moves.
  - [x] When the user presses Enter, then the command is applied and the slash query is deleted.
  - [x] When the user presses Esc, then the menu closes and the typed text stays.
  - [ ] ['STILL_OPEN'] The menu stays closed when `/` is typed in the middle of a word.
  - [ ] ['STILL_OPEN'] When the user presses Tab, then the command is applied and the slash query is deleted.
  - [ ] ['STILL_OPEN'] The menu offers callout, toggle, divider, subpage, bookmark, and columns.

- [ ] ['PARTLY_OPEN'] Nest a list:
  - [x] When the caret is in a list block, and the user presses Tab or Shift+Tab, then the block nests or unnests.
  - [x] When the user drags the grip, then the block reorders.
  - [ ] ['STILL_OPEN'] Nesting stops at five levels.
  - [ ] ['STILL_OPEN'] When the user clicks the grip, then Turn into opens.
- [ ] ['PARTLY_OPEN'] Insert a line break:
  - [x] When the user presses Shift+Enter in a paragraph, then a line break is inserted.
  - [x] When the caret is inside a code block and the user presses Enter, then a newline is inserted.
  - [ ] ['STILL_OPEN'] When the user presses Shift+Enter in a callout, then a line break is inserted.
  - [ ] ['STILL_OPEN'] When the user presses Shift+Enter in a code block, then a line break is inserted.
  - [ ] ['STILL_OPEN'] When the user presses Enter on an empty code block, then the block turns into text.
- [ ] ['PARTLY_OPEN'] Backspace to text:
  - [x] When the caret is at the start of a heading or a list, and the user presses Backspace, then the block turns into text.
  - [x] When the user presses Backspace on an empty text block, then that block is removed.
  - [ ] ['STILL_OPEN'] When the caret is at the start of a callout, and the user presses Backspace, then the block turns into text.
  - [ ] ['STILL_OPEN'] When the caret is at the start of a nested list item and the user presses Backspace, then the item unnests.
- [ ] ['PARTLY_OPEN'] Split a block:
  - [x] When the user presses Enter in a heading or a paragraph, then the block splits at the caret and continues as a new text block.
  - [x] When the user presses Enter in a bullet or a to-do, then the block continues as the same kind of item.
  - [x] When the user presses Enter on an empty bullet or to-do, then the block turns back into text.
  - [ ] ['STILL_OPEN'] When the user presses Enter in a block, then the new block below is highlighted.
  - [ ] ['STILL_OPEN'] When the user presses Enter in a callout, then the block continues as a new text block.
- [ ] ['PARTLY_OPEN'] Open the block menu:
  - [x] When the user clicks a block’s grip, then the block menu opens.
  - [ ] ['STILL_OPEN'] When that menu is open and the user presses Delete or Backspace, then the block is deleted.




- [ ] ['STILL_OPEN'] Format text: When text in a text block is selected, and the user uses the selection toolbar or presses ⌘B, ⌘I, or ⌘K, then bold, italic, code, strike, and links work, beside Cut, Copy, and **Add to Chat**.
- [ ] ['STILL_OPEN'] Open the selection menu: When text is highlighted, and the user right-clicks that text, then the selection menu opens. The menu currently follows the text selection.
- [ ] ['STILL_OPEN'] Edit a table: When the user adds or removes a row or a column, then the table updates.
- [ ] ['STILL_OPEN'] Create a subpage: When the user runs `/page`, or chooses Turn into → Subpage, then the child page is created and the sidebar tree stays in sync.
- [ ] ['STILL_OPEN'] Open a subpage: When the user clicks the subpage row, then the child opens inline.
- [ ] ['STILL_OPEN'] Add to Chat: When a chat is already open beside the note, and the user chooses **Add to Chat** on a passage, then the passage is added as a chip in the prompt at the caret. The chip’s tooltip is the passage. The highlight stays in the note after the chat pane takes focus, until the user clicks the note or edits that passage. When the user presses ⌘Z or ⌘⇧Z, then edits undo and redo in the note’s own fields.
- [ ] ['STILL_OPEN'] Paper card keys: When the caret is in a paper card and the user presses Enter, then the key stays inside that card’s text. The references table is unchanged by those keyboard rules.

### Interactions between note tree and editor

UX:
- [x] Update the tree and the tab: When the user creates, renames, nests, reorders, favorites, duplicates, or deletes a note, then the tree and any open tab update together. The open note’s row is the active row.
- [x] Open the same subpage: When the user opens a subpage from the tree, then it opens in the editor. When the user opens it from the subpage block, then it opens inline, with a control to open it in a tab.
- [x] Undo deleting a subpage: When the user deletes a subpage block, then that note is removed from the tree. When the user presses ⌘Z, then it is restored in the editor and in the tree. When the user presses ⌘⇧Z, then it is removed again.
- [x] Delete a nested note. Note B is a subpage of note A.
  - [x] When the user deletes B from the sidebar, then the subpage block for B is removed from A.
  - [x] When the user deletes the subpage block for B in A, then B is removed from the sidebar, and so is every note nested under B.
  - [x] When the user deletes A, from the sidebar or from anywhere else, then B is deleted too, and so is every note nested under B.
- [x] Drop a note or a chat: When the user drops a sidebar note or chat onto an open note, then a link chip is inserted. When the user drops a note onto a chat, then it attaches as a chip in that composer. Nothing is sent by the drop.
- [x] Search with a note open: When the user searches, and a note is open, then the tree is filtered and that note stays in the editor.

## 3.3 AI Chat

## 3.4 Files

Side bar: file tree
- [x] Folders start collapsed.

## 3.5 Settings

The gear in the footer and ⌘, open this dialog over the app. It is not a tab. The X, the dimmed backdrop, and Escape close it. ⌘, and the gear close it when it is already open. The left rail is labeled Workspace and lists **General** and **Models**. The dialog opens on **General**.

### General

- [x] **General** edits the workspace name and emoji, written to `workspace.json`. **Show chat cost** is a switch on this machine (`localStorage`). Off hides the thread total and the model, token, and price line under each reply. On shows them. There is no Cost button in the chat.
- [x] **Name** is the name on the sidebar profile button. Enter, leaving the field, or closing the dialog writes the trimmed name onto the active workspace in `.daedalus/workspace.json`. A blank name is ignored and the field returns to the stored name. The first letter is stored as the initial.
- [x] **Icon** shows the workspace emoji, or that initial when there is no emoji. The button opens the emoji picker. A choice is written at once. **Remove** clears the emoji. **Random** picks one and leaves the picker open. Escape, or a click outside the picker, closes the picker and leaves the dialog open.
- [x] **Show chat cost** is off until it is turned on. The choice is `polymatica.showConversationCost` in `localStorage` on this machine, not in the workspace. On, a thread that has billing data shows **This chat** with the estimated price and token total, and each assistant reply shows its model, token count, and price. The price is estimated from token counts and published list prices. The time under a reply stays either way.
- [x] **New note position** is a choice of **Top** or **Bottom**. **Top** is the default. **Top** inserts a new note at the top of its siblings. **Bottom** inserts it at the bottom. The choice is `polymatica.newNotePosition` in `localStorage` on this machine. Missing, or anything other than `bottom`, is **Top**. See §3.2.

### Models

- [x] **Models** holds provider API keys and Azure connection fields, written to `.daedalus/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`), OpenAI (`OPENAI_API_KEY`), OpenAI (Azure) (`AZURE_OPENAI_API_KEY`), Google Gemini (`GOOGLE_API_KEY`), and DeepSeek (`DEEPSEEK_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] OpenAI (Azure) also stores an endpoint (`AZURE_OPENAI_ENDPOINT`), a deployment (`AZURE_OPENAI_DEPLOYMENT`), and an API version (`AZURE_OPENAI_API_VERSION`, default `2024-10-21`). Those fields appear when that row is selected. Azure is **Configured** only when the key, the endpoint, and the deployment are set.
- [x] Each change is written to `.daedalus/.env` as it is made. That file is what the chat uses to decide which providers have a key.

## 3.6 Search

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
- [x] With nothing to show, Files says **No files found**

### Favorites

- [x] Favorites lists the favorite notes, chats, files, and folders whose name matches. One that does not match is hidden.
- [x] With nothing to show, Favorites says **No favorites found**.

### Opening a result

- [x] Clicking a note, chat, or file opens it. The query stays, so the lists stay filtered. Clearing the field restores the lists and the stored collapse state.
- [x] A collapsed module stays collapsed. Its rows are filtered when the module is open.

# 4. Tech

## 4.1 Notes

### Note model

- [x] A note is a `.md` file under `notes/`, or a legacy `.md` file at the workspace root. Labels omit `.md`.
- [x] Ordinary prose serializes as Markdown: headings, paragraphs, lists, to-dos, callouts, quotes, toggles, code fences, dividers, tables, images, bookmarks, columns, subpages, and link chips.
- [x] A nested list item is a real child block, up to five levels.
- [x] Front matter holds `title`, `icon`, `updated`, and `path`, and, when set, `cover`, `color`, `order`, and `project`. Block ids live in the editor session and are not written to the file.
- [x] Choosing an icon writes it to front matter `icon`.
- [x] Child pages live in a companion folder beside the parent (`notes/Parent.md` → `notes/Parent/Child.md`). Sibling order is `order` in front matter. A subpage created from the note tree and one created from a subpage block are the same child file. `/page` and Turn into → Subpage create that child `.md` in the parent companion folder.
- [x] A `paperCard` serializes as a fenced `paper` block. YAML fields are title, authors, year, url or DOI-derived URL, abstract when available, and `sourceId`. The body is the relation text. The note round-trips with the card actions intact.
- [x] A `referencesTable` serializes as a Markdown table in the note.
- [x] A table parses from and saves as a GFM pipe table.
- [x] Covers and note images are copied into `.daedalus/assets/`. An image pasted from the clipboard is stored there. The main process serves the bytes back to the editor.
- [x] **Add to Chat** inserts a chip (`title:12-18`) at the caret in the prompt. The file card is what is sent.
- [x] **Chat with paper** sends that paper’s metadata and abstract as the chat context. It does not send a PDF.
- [x] **Save claim** appends a row to `notes/references.md`.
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
- [x] Undo and redo of a deleted subpage apply when the caret is not in a text field.