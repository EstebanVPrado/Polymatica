This document is the specification documentation for the minimal viable product (MVP) of Polymatica AI.

# 1. Product

The MVP is a product with a small set of functional features, not a product with a lot of half baked features.

What?
Polymatica AI is an app that I am building for myself to do research in theoretical physics and philosophy of physics, as well as for business and coding. 

For whom?
People like myself who do research. Academics, scientists, engineers, investigative journalists, business people, etc.

# 2. App Shell

## 2.1 Welcome Screen

## 2.2 Main Screen

### 2.2.1 Side Bar

### 2.2.2 Canvas

# 3. Product Behavior

## 3.0 Side Bar

The sidebar is compact and Notion-like. It holds search, the project switcher, three modules, and a footer. It does not show a logo or the product name.

General Behavior:
- [x] Drag the right edge to resize the sidebar. Double-click that edge to reset the width. The open state and width are stored on the workspace session in `.daedalus/workspace.json`.

Search:
- [x] Search sits in an elevated field at the top. Its behavior is in §3.6.

Project Switcher:
- [x] The project switcher sits under the search field. Its behavior is in §3.1.

Side Bar Modules:
- [x] Three modules: Files, Notes, and Chat.
- [ ] Default order: (`notes`, `chat`, `files`).
- [x] Drag a section title to reorder the modules. The order is saved under `sidebar.moduleOrder`. 
- [x] Each module collapses with a chevron. The chevron keeps a pointer cursor. Which modules are collapsed is stored per workspace.
- [x] Hovering a chat, note, folder, or file shows a `…` menu. The menu floats over the sidebar so the row below does not cover it.

Side Bar Footer:
- [x] The footer has three buttons: a profile button, a send feedback button and a settings button. 
- [x] The profile button: a button showing the open workspace’s emoji, or its initial, and its name. Clicking it opens a menu above that row. The menu lists workspaces, **New workspace**, and **Log out**. It does not show the workspace path or a plan line.
  - [x] **New workspace** asks whether to open a folder that already exists or to create one. Create asks for a name, an optional emoji, and a parent folder, then scaffolds `.daedalus/` and opens it. Open uses the native folder picker and remembers the folder.
  - [x] **Log out** closes the active workspace and returns to the welcome screen.
- [x] **Send feedback** is the mail button in the footer, beside Settings. It opens the mail app to devs@polymatica.com with the subject “Polymatica AI feedback”.
- [x] Settings is the gear in the footer (⌘,). It is a dialog over the app. Its behavior is in §3.5.

## 3.1 Projects

A workspace holds many projects. A project groups the notes, chats, and files that belong to one line of work. Those items stay in the workspace library.

Switcher:
- [x] The switcher is the button under the search field and above Notes, Chat, and Files. It shows the active project. 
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
- [ ] A note written from a chat takes that chat’s project when the switcher is a different project. That covers Add to Chat, Chat with paper, and notes the model writes, including literature review notes.
- [x] A new subpage under a note that stores a project joins that project.
- [x] A new subpage under a note that belongs to none, including through any page above it, follows the switcher.
- [ ] A project stored only on a page above the parent does not count. The subpage follows the switcher in that case.
- [ ] A new file or folder inside a folder copies the project stored on that folder. When the folder has none, the new item follows the switcher. A project on a folder above that one does not count.
- [x] Moving a note out from under another note leaves the project it already has.
- [ ] Dragging a note onto another note leaves the project it already has.
- [x] **Add to project**, on the `…` menu of a note, chat, file, or folder, lists the projects. The project the item already belongs to is checked and cannot be chosen again. With no projects, the menu says **No projects yet**. **Remove from project** appears when the item belongs to one.
- [x] **Remove from project** clears the project on a chat, a file, or a folder. A file inside a folder does not take that folder’s project after it is removed.
- [ ] **Remove from project** on a note clears that note’s project. The note does not take a project from a page above it.

### What each view shows

- [x] With a project selected, Chat lists the chats in that project.
- [ ] With a project selected, Notes, in the sidebar and on the project home, lists the notes whose own project is that one. A child page is not included only because a parent belongs. A parent note stays in the list when a note inside it belongs and the parent does not, so that note can be reached.
- [x] With a project selected, Files keeps a folder in the list when something inside it belongs to the project.
- [ ] A file or folder is listed for its own project, in the sidebar and on the project home. It is not listed only because a folder above it belongs. The project home keeps a folder in the list when something inside it belongs, the same way Files does.
- [x] In **All**,
  - [x] A chat that belongs to a project shows that project’s name in small type beside its title.
  - [x] A note that belongs to a project shows that project’s name in small type beside its title.
  - [ ] The name on a note is the project stored on that note. A project on a page above it is not shown.
  - [x] A file or folder does the same. One inside a folder that already belongs to that same project shows no extra label.

### Project home

The home is a tab titled with the project name.

- [x] The page shows the emoji, the name, and the description. 
  - [x] Click the emoji to change it. Clearing it removes the emoji and the folder icon returns. 
  - [x] Click the name to rename it. Enter saves. Escape cancels. A blank name is ignored. 
  - [x] Click the description to edit it. Enter saves. Escape cancels. Leaving the field saves. A blank description is cleared. With none, the line reads **Add a short description…**.
- [x] Three lists follow: notes, chats, and files in the project. An empty list says so. Clicking a note, chat, or file opens it.
- [ ] **New note** and **New chat** join this project.
- [x] **Add file** and **Add folder** import into the library and add the import to this project.
- [x] **Delete project** asks `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.` Confirming drops the membership on every note, chat, and file that belonged to it, closes the home tab, and, when that project was selected, returns the switcher to **All**. The notes, chats, and files remain.

## 3.2 Notes

### Note model

- [x] A note is a `.md` file under `notes/`, or a legacy `.md` file at the workspace root. Labels omit `.md`.
- [x] Ordinary prose serializes as Markdown: headings, paragraphs, lists, to-dos, callouts, quotes, toggles, code fences, dividers, tables, images, bookmarks, columns, subpages, and link chips.
- [x] Front matter holds `title`, `icon`, `updated`, and `path`, and, when set, `cover`, `color`, `order`, and `project`. Block ids live in the editor session and are not written to the file.
- [x] Child pages live in a companion folder beside the parent (`notes/Parent.md` → `notes/Parent/Child.md`). Sibling order is `order` in front matter.
- [x] A `paperCard` serializes as a fenced `paper` block. YAML fields are title, authors, year, url or DOI-derived URL, abstract when available, and `sourceId`. The body is the relation text. The note round-trips with the card actions intact.
- [x] A `referencesTable` serializes as a Markdown table in the note.
- [x] Covers and note images are copied into `.daedalus/assets/`. The main process serves the bytes back to the editor.
- [ ] The editor is the BlockNote library. The canvas is a custom block editor. `@blocknote/core` is installed and unused.

### Side Bar: note tree

- [x] `+` creates a note at `notes/` (⌘N). The label is **New note**, then **New note 2**, and so on. The row appears immediately. Nothing is written under `notes/` until the note has a real title or body.
- [x] Rows expand and collapse. Expanded paths are stored under `notes.expanded`. Hover `+` creates a subpage under that note. The subpage appears at once and is stored when it has a real title or body.
- [x] **Favorites** pin notes at the top of the module. Paths are stored under `notes.favorites`. A favorite uses the same drag, so it can be dropped on a chat.
- [x] Drag a note onto another note to nest it. Hold ⌥ (Alt) and drag to reorder it among siblings. The same drag carries a chat payload: dropping the note on a chat attaches it as a chip, and nothing is sent. Dropping it on an open note inserts a `pageLink`.
- [x] The `…` menu is **Rename**, **Duplicate**, **Favorite**, **Copy path**, **Open in new tab**, **Add to project**, **Remove from project**, and **Delete**. There is no color list. The menu floats over the sidebar.
- [x] **Rename** replaces the label with a text field. The name is selected and shown without `.md`. Enter, or leaving the field, renames the file. Escape cancels. A blank name is ignored. `/` and `\` are dropped. A taken name becomes `{name} 2.md`, then `{name} 3.md`. The body is not rewritten. Front matter `title` and `path` follow the new file. The companion folder moves with the file. An open tab follows the rename, and the editor title follows the new file name.
- [x] **Duplicate** copies the note in the same folder as `{name} copy.md`, then `{name} copy 2.md`. The copy keeps the body, icon, blocks, and companion folder. Front matter `title` and `path` match the new file. The copy opens in the workstation.
- [x] **Delete** removes the `.md` file and its companion folder, and closes any tab that had that note or a child open.
- [x] **Open in new tab** opens the note in the split pane.

### Canvas: note editor

- [x] A new note’s title field is empty. Its placeholder is **New note**. The tab and the sidebar show **New note** before the file exists. There is no icon. Hovering the title shows **Add icon**. An icon is stored in front matter when the note is stored, and shown on the note and in the sidebar.
- [x] The body is one empty paragraph. There is no heading and no starter sentence.
- [x] A title that is still **New note**, and a body that is only empty paragraphs, is not stored. Closing that tab drops the note from the sidebar and writes nothing. The first real title or body creates the file. If that title and body are cleared again before the note has child pages, the file is removed and the note stays in the sidebar as an unsaved draft.
- [x] Enter, or leaving the title field, renames the file to the typed title. A taken title gets the next numeric suffix. Clearing the title on a note that still has a generated `New note` name leaves that file name as it is.
- [x] Enter in the title inserts one empty paragraph at the top of the note and puts the caret there. The title text stays. The save does not remount the editor, flash the block highlight, or move the caret back to the title. Enter does not insert a line break in the title.
- [x] The title is a growing field at 40px, bold, line height 1.2. A long title wraps inside the column.
- [x] Hovering a block shows `+` and a drag handle. The block that holds the caret has a light gray background, with its `+` and handle visible. Enter moves that highlight to the new block, including while the pointer is still on the previous block. After the pointer moves, hover highlights the block under it. When the caret leaves the note, the highlight clears.
- [x] Clicking the empty space below the last block appends a paragraph and places the caret in it. If the note already ends on an empty paragraph, the click only moves the caret there. The clickable area fills the space under the note and stays below the last block when the note is scrolled to the end.
- [x] `/` at the start of a block, or after a space, opens the command menu. Characters after the slash filter it. Arrow keys move the highlight. Enter or Tab applies the command and deletes the slash query. Esc closes the menu and leaves the typed text. Commands are Text, headings, lists, to-do, callout, code, numbered list, toggle, quote, divider, subpage, image, bookmark, table, and columns. Typing inside a code block does not open the menu.
- [x] Markdown-as-you-type (`#` , `##` , `###` , `-` , `1.` , `[]` , `>` , `````) converts the block.
- [x] Tab and Shift+Tab nest and unnest list blocks as real children, up to five levels. The grip drags to reorder. Clicking it opens Turn into.
- [x] Breadcrumbs sit above the title, inside the column. A cover, a gradient preset or an uploaded image, sits in that column.
- [x] The favorite control is the star only. Hover says “Add to favorites” or “Remove from favorites”. There is no **Add to Chat** control in the note header.
- [ ] The favorite star and the **Edited …** line sit together at the top right, outside the column, with **Edited …** immediately to the left of the star.
- [x] Every text block supports bold, italic, code, strike, and links. The selection toolbar and ⌘B, ⌘I, and ⌘K work beside Cut, Copy, and **Add to Chat**.
- [ ] A right-click on highlighted text opens that menu. The menu currently follows the text selection.
- [x] Tables parse from and save as GFM pipe tables. Rows and columns can be added or removed. Cell text wraps inside the borders, and the row grows to fit. The table stays within the note column. Columns take width from their content.
- [x] Images support width, alignment, resize, and paste from the clipboard into `.daedalus/assets`.
- [ ] Images support a caption.
- [x] A subpage block (`/page` or Turn into → Subpage) creates a child `.md` in the parent companion folder and stays in sync with the sidebar tree. Clicking the row opens the child inline. The open-in-tab control stays on the row. Deleting the block deletes the child note and its children, including from the sidebar. ⌘Z brings it back in the editor and in the sidebar, including when the caret is not in a text field. ⌘⇧Z deletes it again.
- [x] Enter splits the block at the cursor and highlights the new block below. A heading, paragraph, or callout continues as a new text block. A bullet or to-do continues as the same kind of item. Enter on an empty bullet or to-do turns it back into text. Shift+Enter inserts a line break in a paragraph, callout, or code block. Inside a code block, Enter inserts a newline. Enter on an empty code block turns it into text.
- [x] Backspace at the start of a heading, list, or callout turns it into text. Backspace on an empty text block removes that block. Backspace at the start of a nested list item unnests it.
- [x] Typing stays in the same block. A save, or a reload of the same Markdown, does not move or drop the caret.
- [x] A paragraph, callout, or code block is as tall as the lines it wraps to. One-line blocks keep the same gap. The height is not estimated from a character count.
- [x] The grip opens the block menu. Delete or Backspace while that menu is open deletes the block, including before the grip’s focus timeout has run.
- [x] **Add to Chat** adds the passage to the chat already open beside the note, as a chip in the prompt (`title:12-18`) at the caret. The chip’s tooltip is the passage. The file card is what is sent. The highlight stays in the note after the chat pane takes focus, until the user clicks the note or edits that passage. ⌘Z undoes and ⌘⇧Z redoes edits in the note’s own fields.
- [x] A paper card keeps Enter inside its own text. **Chat with paper** opens a new chat whose context is that paper’s metadata and abstract, not a PDF. **Save claim** appends a row to `notes/references.md`. The references table is unchanged by those keyboard rules.

### Interactions between note tree and editor

- [x] Creating, renaming, nesting, reordering, favoriting, duplicating, or deleting a note updates the tree and any open tab together. The open note’s row is the active row.
- [x] A subpage created from the tree or from a subpage block is the same child file. The tree opens it in the editor. The block opens it inline, with a control to open it in a tab.
- [x] Deleting a subpage block removes that note from the tree. ⌘Z restores it in the editor and in the tree. ⌘⇧Z removes it again.
- [x] Dropping a sidebar note or chat onto an open note inserts a link chip (`pageLink`). Dropping a note onto a chat attaches it as a chip in that composer. Nothing is sent by the drop.
- [x] Search filters the tree while the open note stays in the editor.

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

### Models

- [x] **Models** holds provider API keys and Azure connection fields, written to `.daedalus/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`), OpenAI (`OPENAI_API_KEY`), OpenAI (Azure) (`AZURE_OPENAI_API_KEY`), Google Gemini (`GOOGLE_API_KEY`), and DeepSeek (`DEEPSEEK_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] OpenAI (Azure) also stores an endpoint (`AZURE_OPENAI_ENDPOINT`), a deployment (`AZURE_OPENAI_DEPLOYMENT`), and an API version (`AZURE_OPENAI_API_VERSION`, default `2024-10-21`). Those fields appear when that row is selected. Azure is **Configured** only when the key, the endpoint, and the deployment are set.
- [x] Each change is written to `.daedalus/.env` as it is made. That file is what the chat uses to decide which providers have a key.

## 3.6 Search

The field at the top of the sidebar filters Notes, Chat, and Files in place. Typing narrows those three lists. The project switcher, the open canvas, and Settings stay as they are.

### Field

- [x] ⌘K focuses the field from anywhere in the app. Clicking the field does the same. The query stays until it is cleared. An empty field shows Notes, Chat, and Files as they are, including which rows are collapsed.

### What it matches

- [x] The query is a case-insensitive substring of the name shown in the sidebar. A note matches on its title, without `.md`. A chat matches on its title. A file or folder matches on its name.
- [x] The body of a note, the messages of a chat, and the contents of a file are not searched.
- [x] The project selected in the switcher still applies. With a project selected, search looks through the notes, chats, and files in that project. **All** searches the library. See §3.1.

### Notes

- [ ] A matching note stays in its place in the tree. A parent stays, and that branch opens, when a child title matches.
- [x] A note that does not match, and has no matching child, is hidden. Favorites are hidden while a query is set. The open note stays in the editor.
- [x] With nothing to show, Notes says **No notes found**.

### Chat

- [x] Chat lists the chats whose title matches. A chat that does not match is hidden.
- [x] With nothing to show, Chat says **No chats found**.

### Files

- [x] Files lists the files and folders whose name matches. A folder stays when something inside it matches. A folder that does not match, and has nothing inside it that matches, is hidden.
- [x] A folder opens when its own name does not match and something inside it does.
- [x] With nothing to show, Files says **No files found**

### Opening a result

- [x] Clicking a note, chat, or file opens it. The query stays, so the lists stay filtered. Clearing the field restores the lists and the stored collapse state.
- [x] A collapsed module stays collapsed. Its rows are filtered when the module is open.

# 4. Tech