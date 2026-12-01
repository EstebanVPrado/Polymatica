This document is the requirements specification documentation for the minimal viable product (MVP) of Polymatica.

# 1. Product

The MVP is a product with a small set of functional features, not a product with a lot of half baked features.

What?
Polymatica is an app that I am building for myself to do research in theoretical physics and philosophy of physics, as well as for business and coding. 

For whom?
People like myself who do research. Academics, scientists, engineers, investigative journalists, business people, etc.

# 2. App Shell

## 2.1 Welcome Screen

- [x] A workspace that was open last time reopens on launch. While it opens, the window shows the plain app wallpaper (§2.4), not the welcome screen, so the welcome screen never flashes before the main screen. The welcome screen appears only when no workspace comes back.
- [x] The welcome screen is the same glass as the shell (§2.4): the identity panel holds the fresco, the readable panel holds the form, and both sit in the 8px gutter over the app wallpaper. Its fields, buttons, and workspace rows use the control tint, white hairlines, and a white hover; the drag band is the readable panel's first row. The workspace list scrolls inside a fixed-height well, so filtering never moves the form.

## 2.2 Main Screen

The main screen consists of two main components, a Side Bar and a Canvas. Both are liquid glass surfaces that float over the app wallpaper (§2.4).

### 2.2.1 Side bar

The side bar is the compact, resizable glass panel on the left (§3.1). It holds search, the project switcher, the four modules, and the footer.

### 2.2.2 Canvas

The canvas is the glass panel on the right. Its first row is the tab strip, then the tab’s content: notes, chats, the project home, the library file preview, the PDF reader, and the new-tab launcher. §3.8 owns where an opened item lands.

## 2.3 App Name

The product and the desktop app are named **Polymatica**.

- [x] The window title, the macOS app menu, and the process name read **Polymatica**.
- [x] The welcome screen reads **Polymatica**.
- [x] The page title reads **Polymatica — Local AI Workspace**.
- [x] The macOS app bundle is `Polymatica.app`: the development clone that `electron/run-daedalus.sh` launches, and the packaged build, both carry the display name and bundle name **Polymatica**. An earlier `Polymatica AI.app` clone is removed.
- [x] The packaged build uses `productName` **Polymatica**. Identifiers that are not the display name stay as they are: the bundle id is `com.polymatica.ai`, the npm package is `polymatica-ai`, and a workspace keeps its `.daedalus/` folder.
- [x] The chat system prompt calls the assistant **Polymatica**: `You are Polymatica. …`.
- [x] The feedback mail goes to `devs@polymatica.com` with the subject **Polymatica feedback**. See §3.1.
- [x] A message that sends the user to the desktop window says **Open the Polymatica window…**, and the PDF viewer says **Restart Polymatica to open this PDF.**
- [x] The app’s data folder is `~/Library/Application Support/Polymatica`. Electron creates it empty before the main process runs. On the first launch under the new name, the entries of the former `Polymatica AI` folder move into it once, so the remembered workspaces, the session, and the renderer’s `localStorage` are kept. An entry already present under the new name is not overwritten.

## 2.4 Liquid Glass

The app shell is liquid glass. The window rests on a light wallpaper, and the shell is a set of translucent panels that float above it: the side bar panel at the top-left, with the window controls in its first row, and the canvas on the right, with the tab strip as its first row. The canvas chrome — the note header, a chat’s top bar, and the file and PDF headers — is glass too. The material is one recipe, held in `src/index.css`, so every surface matches.

### 2.4.1 Material

- [x] The window rests on the app wallpaper: a light desk color with four soft color fields (indigo, pink, teal, amber) for the glass to refract. It is one fixed layer behind the shell, takes no pointer events, and never scrolls. The loading window in §2.1 shows the same wallpaper, and the window and page backgrounds use its desk color so the first paint is not white.
- [x] A glass rect is a translucent white tint over one `backdrop-filter` blur of 26px with a 180% saturation lift, a 1px specular highlight on its top inner edge, a 1px hairline on its bottom inner edge, a 1px white edge border, and a soft drop shadow. The tint, blur, edge, and shadow read from `--glass-*` custom properties, so the shell has one material, not one per component.
- [x] A surface that holds content adds the readable modifier: a stronger white tint (78%) that keeps long-form text at full contrast. Chat, project-home, launcher, `.env`, and library-file text sits on that sheet. A note is the exception: its page is opaque white.
- [x] A note page is opaque white, not glass. Its header and its body sit on one white sheet that fills the tab, so the title, the gutters, and the text share one background. BlockNote paints its own white body, so a translucent page around it would step between the title and the text; the white sheet removes that step and gives typing one even surface.
- [x] A control that is raised off a surface uses the control tint (78% white) with a top inner highlight and a close shadow: the search field, the project switcher, the chat composer, and the active tab.
- [x] A bar inside a panel uses the chrome tint (50% white) and a hairline only. It never adds a second `backdrop-filter`, so a scrolled canvas never runs two blurs over the same pixels.

### 2.4.2 Surfaces

- [x] The window controls — the traffic lights, the sidebar toggle, **New Note**, and **New Chat** — sit in the first row of the side bar panel, inside its rounded top corners. There is no separate bar above the side bar: the controls are drawn on the panel’s own glass, and the panel keeps 46px clear at its top so the row never covers the search field. The panel’s right edge carries the side bar resize handle.
- [x] The tab strip belongs to the canvas panel, not to a window-wide bar. It is the canvas panel’s first row, inside its rounded top corners, on a glass chrome band; **Split Editor Right** sits at its right end. The empty parts of that band drag the window. Tabs are rounded capsules: the active tab is a raised glass pill, an inactive tab is clear until hovered, and the tab strip has no per-tab borders.
- [x] When the side bar is closed, the window controls have no bar of their own: the same floating controls sit over the canvas panel’s tab band, which leaves 176px clear at its left so the traffic lights and buttons never cover a tab. That 176px reserve is not a drag region — the draggable part of the band starts after it — so a click on the sidebar toggle, **New Note**, or **New Chat** toggles or creates instead of starting a window drag.
- [x] The side bar is a rounded glass panel (24px radius) in the 8px gutter, at its resized width, starting at the same top edge as the canvas. Its search field, project switcher, module rows, and footer are clear or raised glass; the hover tint is white, not gray.
- [x] The canvas is a rounded glass panel with the readable tint, the same 8px gutter, and an 8px gap from the side bar. The wallpaper shows in the gap and in the roundings, so both panels read as one sheet of glass over the desk.
- [x] A note’s header bar, a chat’s top bar, the file preview header, the PDF header, and the `.env` header use the chrome tint with a hairline bottom edge. A note’s header draws that chrome on the note’s white page, so it reads white with the hairline; the header of a chat, a file, a PDF, or a `.env` draws it on the canvas glass.
- [x] The split divider and the tab-strip divider are white hairlines, not zinc borders.
- [x] A control or small card raised off a glass sheet uses the control tint instead of an opaque white fill: the **Add to chat** pill, the new-tab cards, the project home’s emoji tile, a user message bubble, the note card the model creates, and a document-results card. They keep a white hover tint.
- [x] Cards and lists inside the canvas glass draw white hairlines instead of zinc borders: the project-home lists, the document card’s header, rows, and footer, an attachment chip, and a quote card.
- [x] The PDF’s page toolbar is a chrome bar like its header, with a white hairline and white hover tints, so the reading pane sits under one continuous band of glass.
- [x] The tab band’s back, forward, and close controls use a white hover, like the tab capsules. An icon button that also sits on the note’s white page — the favorite star — keeps a neutral zinc hover, so it stays visible on white.

### 2.4.3 Accessibility and fallbacks

- [x] With **Reduce Transparency** on, the wallpaper drops its color fields and every glass surface turns opaque (`#f8fafc`, canvases `#fff`), so no text is read over a moving or colored backdrop. A note header stays white, so the note page is white from the tab strip to its last line.
- [x] With **Increase Contrast** on, every glass surface is white with a 35% zinc border, no shadow, and no blur.
- [x] With no `backdrop-filter` support, glass surfaces fall back to an opaque light tint and the shell stays legible.
- [x] Menus, dialogs, and the emoji picker stay solid surfaces, so the glass tint never shows through them. The Settings dialog, the folder picker, the selection toolbar, and the emoji picker are portaled to the document body. A menu drawn inside a panel — the chat composer’s menus, a sidebar row’s menu, the project switcher’s menu — is opaque on the glass.
- [x] System Reduce Motion is unaffected: the shell adds no animation beyond the existing dialog and hover transitions.

# 3. Product Behavior

## 3.1 Side Bar

The sidebar is compact and Notion-like. It holds search, the project switcher, four modules, and a footer. It does not show a logo or the product name. It is one liquid glass panel over the app wallpaper (§2.4); its rows and controls use white hover and active tints.

General Behavior:

- [x] Drag the right edge to resize the sidebar. Double-click that edge to reset the width. The open state and width are stored on the workspace session in `.daedalus/workspace.json`.
- [x] Hovering a row in the side bar — a note, a chat, a file, a folder, a favorite, a project in the switcher menu, or a module title — shows a pointing-hand cursor, not a grab cursor. The grab cursor never signals that a row can be dragged: a row that can be dragged keeps the pointer on hover, and only the row being carried mid-drag shows the grabbing cursor. A row or control that cannot be opened keeps the default cursor, and the side bar resize handle keeps its column-resize cursor.

Search:

- [x] Search sits in an elevated field at the top. Its behavior is in §3.3.

Project Switcher:

- [x] The project switcher sits under the search field. Its behavior is in §3.2.

Side Bar Modules:

- [x] Four modules: Favorites, Notes, Chat, and Files.
- [x] Default order: (`favorites`, `notes`, `chat`, `files`). A saved order with no Favorites entry gains it in that place.
- [x] Drag a section title to reorder the modules. The order is saved under `sidebar.moduleOrder`.
- [x] Each module collapses with a chevron. The chevron keeps a pointer cursor. Which modules are collapsed is stored per workspace.
- [x] Hovering a chat, note, folder, or file shows a `…` menu. The menu floats over the sidebar so the row below does not cover it.

Favorites:

- [x] **Favorites** is its own module, in the same style as Notes, Chat, and Files. It is not a heading inside Notes.
- [x] It lists favorite notes, chats, files, and folders, in one list. A row shows the item’s icon, its label, and a filled star. When **All** is selected and the item belongs to a project, the project name is small type beside the label, as in §3.2.
- [x] Drag the **Favorites** title to move it among the other modules. The order is saved under `sidebar.moduleOrder`.
- [x] Clicking a row opens that note, chat, file, or folder.
- [x] On the `…` menu of a chat, file, or folder, **Add to favorites** or **Remove from favorites** adds that item or takes it out. A note uses those same commands on its `…` menu. The star beside **Add to chat** in the note header, a chat’s top bar, and the file viewer header adds or removes that note, chat, or file.
- [x] With a project selected, Favorites lists the favorites in that project. **All** lists every favorite.

Side Bar Footer:

- [x] The footer has three buttons: a profile button, a **Send feedback** button and a settings button. 
- [x] The profile button: a button showing the open workspace’s emoji, or its initial, and its name. Clicking it opens a menu above that row. The menu lists workspaces, **New workspace**, and **Log out**. It does not show the workspace path or a plan line.
  - [x] **New workspace** asks whether to open a folder that already exists or to create one. Create asks for a name, an optional emoji, and a parent folder, then scaffolds `.daedalus/` and opens it. Open uses the native folder picker and remembers the folder.
  - [x] **Log out** closes the active workspace and returns to the welcome screen.
- [x] **Send feedback** is the button in the footer, beside Settings. It opens the mail app to devs@polymatica.com with the subject “Polymatica feedback”.
- [x] Settings is the gear in the footer (⌘,). It is a dialog over the app. Its behavior is in §3.7.

## 3.2 Projects

A workspace holds many projects. A project groups the notes, chats, and files that belong to one line of work. Those items stay in the workspace library.

Project Switcher:

- [x] The switcher is the raised glass button under the search field and above the modules (§2.4). It shows the active project. 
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
- [x] Naming Rules: A project name keeps any text, but a blank name is ignored and `/` and `\` are dropped. A name already used by another project is saved with the next numeric suffix, and that suffix is the name the switcher shows.
- [x] Choosing a project filters Notes, Chat, and Files to that project and opens its home in the active tab (§3.8). A home already open is selected. Double-click the project name on the switcher button to open that home again.
- [x] Choosing **All** shows every note, chat, and file again. An open project home stays open until its tab closes or another item opens in it (§3.8).

### 3.2.1 Membership

A project is a property of each note, chat, file, and folder. An item has one project, or none. Creating the item sets it. After that, only **Add to project** and **Remove from project** change it. Nesting a note does not, and neither does the folder a file sits in.

- [x] A new note or chat from the sidebar, a shortcut, New Tab, or the first send on home joins the project selected in the switcher. With **All** selected, it belongs to none.
- [x] A new folder, an added file, an added folder, or an added PDF does the same.
- [x] A note written from a chat joins that chat’s project, whatever the switcher shows. That covers Add to Chat and notes the model writes. Saving again, editing the note, or duplicating the note or the chat keeps the membership it already has.
- [x] A new subpage copies the project stored on its parent note. A new folder, or an added file or folder, copies the project stored on the folder that holds it.
- [x] Only the immediate parent counts: a project stored only above it — on a page above the parent note, or on a folder above the parent folder — does not count. When the parent stores no project, the new item follows the switcher.
- [x] Moving a note out from under another note leaves the project it already has.
- [x] Dragging a note onto another note leaves the project it already has.
- [x] **Add to project**, on the `…` menu of a note, chat, file, or folder, lists the projects. The project the item already belongs to is checked and cannot be chosen again. With no projects, the menu says **No projects yet**. **Remove from project** appears when the item belongs to one.
- [x] **Remove from project** clears the project on a chat, a file, or a folder. A file inside a folder does not take that folder’s project after it is removed.
- [x] **Remove from project** on a note clears that note’s project. The note does not take a project from a page above it.

### 3.2.2 What each view shows

- [x] With a project selected, Chat lists the chats in that project.
- [x] With a project selected, Notes, in the sidebar and on the project home, lists the notes whose own project is that one. A child page is not included only because a parent belongs. A parent note stays in the list when a note inside it belongs and the parent does not, so that note can be reached.
- [x] With a project selected, Files keeps a folder in the list when something inside it belongs to the project.
- [x] A file or folder is listed for its own project, in the sidebar and on the project home. It is not listed only because a folder above it belongs. The project home keeps a folder in the list when something inside it belongs, the same way Files does.
- [x] In **All**,
  - [x] A chat that belongs to a project shows that project’s name in small type beside its title.
  - [x] A note that belongs to a project shows that project’s name in small type beside its title.
  - [x] The name on a note is the project stored on that note. A project on a page above it is not shown.
  - [x] A file or folder does the same. One inside a folder that already belongs to that same project shows no extra label.

### 3.2.3 Project home

The home is a tab titled with the project name.

- [x] UI page description: The page shows the emoji, the name, the description, three lists, and a delete button. 

Behavior:

- [x] Click the emoji to change it. Clearing it removes the emoji and the folder icon returns. 
- [x] Click the name to rename it. Enter saves. Escape cancels. A blank name is ignored. 
- [x] Click the description to edit it. Enter saves. Escape cancels. Leaving the field saves. A blank description is cleared. With none, the line reads **Add a short description…**.
- [x] **Delete project** asks `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.` Confirming drops the membership on every note, chat, and file that belonged to it, closes the home tab, and, when that project was selected, returns the switcher to **All**. The notes, chats, and files remain.

Lists:

- [x] Three lists follow: notes, chats, and files in the project. An empty list says so. Clicking a note, chat, or file opens it. The chats list is ordered newest first, the same as the Chat module (§3.5.1).
- [x] **New note** and **New chat** join this project.
- [x] **Add file** and **Add folder** import into the library and add the import to this project.

## 3.3 Search

The field at the top of the sidebar filters Favorites, Notes, Chat, and Files in place. Typing narrows those four lists. The project switcher, the open canvas, and Settings stay as they are.

### 3.3.1 Field

- [x] ⌘K focuses the field from anywhere in the app. Clicking the field does the same. The query stays until it is cleared. An empty field shows the modules as they are, including which rows are collapsed.

### 3.3.2 What it matches

- [x] The query is a case-insensitive substring of the name shown in the sidebar. A note matches on its title, without `.md`. A chat matches on its title. A file or folder matches on its name.
- [x] The body of a note, the messages of a chat, and the contents of a file are not searched.
- [x] The project selected in the switcher still applies. With a project selected, search looks through the notes, chats, and files in that project. **All** searches the library. See §3.2.

### 3.3.3 Notes

- [x] A matching note stays in its place in the tree. A parent stays, and that branch opens, when a child title matches.
- [x] A note that does not match, and has no matching child, is hidden. The open note stays in the editor.
- [x] With nothing to show, Notes says **No notes found**.

### 3.3.4 Chat
- [x] Chat lists the chats whose title matches. A chat that does not match is hidden.
- [x] With nothing to show, Chat says **No chats found**.

### 3.3.5 Files

- [x] Files lists the files and folders whose name matches. A folder stays when something inside it matches. A folder that does not match, and has nothing inside it that matches, is hidden.
- [x] A folder opens when its own name does not match and something inside it does.
- [x] A folder whose own name matches stays in the list and opens, even when it holds no matching item. It reads **Empty folder**.
- [x] With nothing to show, Files says **No files found**

### 3.3.6 Favorites

- [x] Favorites lists the favorite notes, chats, files, and folders whose name matches. One that does not match is hidden.
- [x] With nothing to show, Favorites says **No favorites found**.

### 3.3.7 Opening a result

- [x] Clicking a note, chat, or file opens it. The query stays, so the lists stay filtered. Clearing the field restores the lists and the stored collapse state.
- [x] A collapsed module stays collapsed. Its rows are filtered when the module is open.

## 3.4 Notes

Polymatica has a Note editor.

### 3.4.1 Side Bar: note tree

#### UI:

- [x] The note tree shows one row per note. A row shows a chevron, an icon, a label, a project name, a star, `+`, and `…`.
  - [x] The chevron sits on a note that has children. It points right when the branch is collapsed and down when it is open. A note with no children leaves that gap empty. A child row is indented under its parent.
  - [x] The icon is the note’s emoji, or a page icon when the note has none.
  - [x] If the note has a name, the label is the note's name. If the note doesn't have a name, the label is "New note".
  - [x] The project name is small type beside the label when **All** is selected and the note belongs to a project. See §3.2.
  - [x] A filled star sits on the row when the note is a favorite.
  - [x] `+` and `…` appear when the row is hovered. `+` is **New subpage**. The open note’s row is filled. The `…` button stays filled while its menu is open.
  - [x] The `…` menu is **Rename**, **Duplicate**, **Add to favorites** or **Remove from favorites** (§3.1), **Copy path**, **Open in new split pane**, **Add to project**, **Remove from project**, and **Delete**. There is no color list. The menu floats over the sidebar.
  - [x] **Rename** replaces the label with a text field. The name is selected and shown without `.md`. The icon stays beside the field.

#### UX:

- [x] Create a note: In the Notes module, `+` or ⌘N creates a note. The row appears immediately, before the note is saved.
- [x] Create a subpage: On a note row, hover `+` creates a subpage under that note. The subpage appears at once, before it is saved.
- [x] New note position: A new note, including a subpage, is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → Notes. See §3.7.
- [x] Open a note:
  - [x] Open note by clicking a note row: opens the note editor for that row in the active tab (§3.8).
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
  - [x] The editor follows the rename; the row and any open tab follow §3.8.
  - [x] The user can give notes the same name. (Backend handling in §4.1.)
  - [x] Cancel a rename: In the rename field, Escape cancels.

- [x] Naming Rules:
  - [x] A new note reads **New note** until it is named.
  - [x] A rename drops `/` and `\` and ignores a blank name; two notes can share a name.
  - [x] **Duplicate** names the copy `{name} copy`, then `{name} copy 2`.

### 3.4.2 Canvas: note editor

#### UI:

Notes header bar:

- [x] When a note is open, a bar spans the top of the note pane, under the canvas tab strip and above the note column. 
  - [x] The bar is a glass chrome surface (§2.4): a translucent white tint with a specular top edge and a hairline bottom edge. It sits on the note’s white page, so it reads white with the hairline, and no background of its own separates it from the note.
  - [x] It stays put when the note scrolls.
- [x] Breadcrumbs: The note’s breadcrumb trail is in the left of the header bar. 
  - [x]Each ancestor shows its icon then its name, with `/` between ancestors. After the last ancestor, `/`, then the open note’s icon and title. An ancestor opens that note. The open note’s title follows the title field; with no real title yet, it reads "New note". A note with no page above it shows only its own icon and title.
- [x] The right of the header contains, in this order:
    - [x] "Edited …" text
    - [x] The favorite star button, immediately left of **Add to chat**. Hovering it says “Add to favorites” or “Remove from favorites”. It keeps the neutral zinc hover of §2.4 **Surfaces**, because it sits on the note’s white page.
    - [x] "Add to chat" button. It is a raised glass pill with the chat icon and the label, more visible than the plain header text, and it turns indigo on hover (§2.4). It opens a side chat with this note attached (§3.5.1). ⌘⇧L does the same while the note is focused.

Add icon or cover:

- [x] Add icon button: If a note has no icon and the title is hovered, on top of the title, show an "Add icon" button. Clicking it opens the icon menu — see "Store an icon" in the UX section below.
- [x] Add cover button: If a note has no cover and the title is hovered, on the title, show a "Add cover" button, beside the "Add icon" button. Clicking it adds a gradient preset cover — see "Add Cover" in the UX section below.

Note Title:

- [x] Title field: When a note is open, at the top of the note column, a growing field at 40px, bold, with line height 1.2. 
  - [x] A long title wraps inside the column.

Note Body:

- [x] Page: When a note is open, everything below its header is one opaque white sheet, edge to edge and top to bottom, so the title, the body column, and the gutters beside it share one background while the user types. The canvas glass is behind the tab, not part of the page.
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

Toggle (Based on Notion toggles):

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
- [x] Subpage row: In the parent note, the child note, with an open-in-tab control on the row (§3.8).
- [x] Subpage link: Inside a block, a subpage hyperlink shows the note’s emoji, then the note’s title. The title is underlined. A note with no emoji shows the page icon. A note with no name shows **New note**.
- [x] Delete a subpage: When the user deletes the subpage block, then the child note and its children are deleted, including from the sidebar. When the user presses ⌘Z, then the child comes back in the editor and in the sidebar. When the user presses ⌘⇧Z, then the child is deleted again.
- [x] Open the same subpage: When the user opens a subpage from the tree, then it opens in the editor. When the user opens it from the subpage block, then it opens inline, with a control to open it in a tab.
- [x] Undo deleting a subpage: When the user deletes a subpage block, then that note is removed from the tree. When the user presses ⌘Z, then it is restored in the editor and in the tree. When the user presses ⌘⇧Z, then it is removed again.
- [x] Delete a nested note. Note B is a subpage of note A.
  - [x] When the user deletes B from the sidebar, then the subpage block for B is removed from A.
  - [x] When the user deletes the subpage block for B in A, then B is removed from the sidebar, and so is every note nested under B.
  - [x] When the user deletes A, from the sidebar or from anywhere else, then B is deleted too, and so is every note nested under B.
- [x] Undo and redo of a deleted subpage apply when the caret is not in a text field.

### 3.4.3 Interactions between note editor and chat
- [x] Add whole note to chat: **Add to chat** in the note header, or ⌘⇧L while the note is focused, opens the side chat defined in §3.5.1 with the note attached. The header button itself is in §3.4 **Canvas: note editor**; the highlight path below is this section's own.
- [x] Add highlighted text to chat:
  - [x] When the user highlights a text, alongside the text-editing options, a button "Add to chat" shows.
  - [x] If the user clicks this button, or presses the command-L hotkey, then a chat pane opens in the right pane of the split pane: The chat composer has:
    - [x] The `.md` file of the note attached,
    - [x] As well as an in-line chip with the specific link to the highlighted text (`title:12-18`). This is the same behavior as in Cursor's feature of text highlighting -> "Add to chat".

### 3.4.4 Others: 
- [x] Sync sidebar, tabs, and note editor: Creating, renaming, nesting, reordering, favoriting, duplicating, or deleting a note updates the tree and any open tab together (§3.8). The editor follows a rename, as in the rename bullet above.

## 3.5 AI Chat

One chat screen serves Home, every chat tab, and the side chat opened beside a note or a PDF. A chat is a reusable thread saved as a `.json` file under `chats/`. A prompt can carry notes, chats, files, PDFs, and quoted passages. Replies stream in as Markdown and can be edited, retried, or copied; the model can also write new notes into the library. A model is chosen from the active models in Settings. A chip in the composer switches the chat between **Agent**, the default, and **Document Search**, which searches the sources the user checks and then answers from what that one search found (§3.5.1).

### 3.5.1 UI

Chat and its place in the app:

- [x] A chat is a tab. With no tabs open, the canvas is the Home chat. A chat with no messages, Home included, shows **Where should we start?** with the composer centered under it. A chat with messages shows the thread in a centered column, with the composer pinned at the bottom.
- [x] A new chat that has not been sent is a tab only. It has no row in the Chat module until the first send stores it (§3.5.2).
- [x] A side chat opens in the right pane beside the note or PDF that sent it, named **Chat — {file name}** until its first send (§3.5.2). The file stays in the left pane. Every **Add to chat** — the note header, a chat's top bar, and the file and PDF headers — opens a side chat this way, beside the item that sent it, with that item attached; nothing is sent. What the attachment carries is per entity (§3.5.2).
- [x] A chat with messages has a slim top bar above the thread: the indigo chat icon and the chat name without `.json` on the left, and the favorite star immediately left of the raised glass **Add to chat** pill on the right (§3.5.2). Home and a chat that has not been sent have no top bar. The tab and the sidebar row carry the chat name without `.json`. The row shows the chat icon and, in **All**, its project name. Its `…` menu is in §3.5.2 **Starting and saving**.
- [x] The Chat module lists its rows newest first: the chat file written most recently sits at the top, and each save — the first send and every later one — moves that row back to the top. A search narrows the rows but keeps that order (§3.3). The project home’s chats list follows the same order (§3.2).
- [x] A chat tab shows the same icon as a chat row in the Chat module: the indigo chat icon, not a file icon. The tab and the row keep their own sizes for it.

Thread:

- [x] A user prompt is a raised glass bubble on the right (§2.4). Its attachment chips, quote cards, and inline highlight pills sit above the prompt text.
- [x] An assistant reply is open text on the canvas glass (§2.4), with no bubble, avatar, or icon. It renders Markdown: headings, lists, tables, quotes, links, and fenced code.
- [x] A reply renders LaTeX math inside its Markdown: an expression wrapped in `$…$` is typeset inline within the surrounding text, and one wrapped in `$$…$$` on its own lines, or alone in a paragraph, or written as a `\begin{…}` … `\end{…}` environment, is typeset as a display block. A display block is horizontally centered in the thread; one wider than the thread keeps its left edge in view and scrolls sideways. The delimiters are not shown. The inline form needs its `$` against the expression on both sides, and a closing `$` may not run into a digit, so a pair of amounts in prose — “costs $5 and $12” — stays text. An expression that does not parse is drawn as its raw TeX in red instead of breaking the reply.
- [x] Under a reply, small type shows the model, the token count, and the estimated price, then the timestamp. The model, tokens, and price appear only with **Show chat cost** on (§3.7); the timestamp always shows. With billing data and **Show chat cost** on, the top right of the thread shows **This chat** with the estimated total price and tokens.
- [x] Each user prompt and each assistant reply has Copy, which confirms with a check for a moment. The latest turn keeps its actions visible; older turns show them on hover. A user prompt also has Edit and Retry.
- [x] A reply that made a note shows a note card with a file icon, the note title, and **Document · MD**. Clicking it opens that note in the other pane. The card stays pressed while the note is open.
- [x] Selecting text in the thread opens a floating toolbar with **Reply** (⌘L) and **Copy**.
- [x] While a reply runs, a spinner row reads **Generating response ({model})…**. While the model searches the web for documents, the row reads **Searching the web for “{query}”…** instead (§3.5.2).
- [x] A reply that found PDFs online shows a document card under it: the count, **Download all**, and one row per document (§3.5.2). The card is centered in the thread, at most 28rem wide.

Composer:

- [x] The composer is one raised glass bar on the canvas (§2.4). Attachment chips and quote cards sit above a growing prompt field. The bottom row holds `+`, the mode chip, the model button, and a circular up-arrow send control. In **Document Search** a **Sources** control beside the mode chip shows or hides the sources panel (§3.5.1 **Document Search sources**); the panel never moves the bar (**Composer stays in place** below).
- [x] A chip shows the item’s icon, name, and short type detail, with an X to remove it. A quote card shows the source and a two-line preview; it expands when the text is longer. An inline highlight is a blue pill in the prompt.
- [x] `+` **Add** has **Note** and **PDF** rows. Each opens a list of workspace notes or PDFs; a list of more than eight has a filter. A check marks an item already on the prompt, and choosing a checked row removes it. Sending a whole PDF to a chat that already holds it from Add to Chat flashes the existing chip instead of adding a second one.
- [x] The model button shows the active model’s name. Its **Models** menu groups models under their provider, leaves out a provider with no key, shows each context window, and marks **Recommended** and **Default**. The model this chat uses carries **In this chat**; a saved model that is no longer listed gets its own **In this chat** row. **Choose models…** opens Settings → Models. With no active model, the menu says **No models active.**
- [x] Send is available when the prompt has text, an attachment, or a quote, and no reply is running. In **Document Search** it also needs prompt text, since the prompt is the query, and at least one source checked; with both sources unchecked, Send shows **Choose a source for Document Search.** and runs nothing.
- [x] A warning above the composer reads **The API key for {provider} is missing.** or **No models active. Choose models in Settings.**
- [x] Dragging a note, chat, file, or PDF over the chat shows a dashed **Add to chat** overlay with **Drop notes, chats, or files**.

Mode chip:

- [x] The chip beside `+` shows the mode this chat is in: **Agent**, green with a chat icon, or **Document Search**, indigo with a search icon. The chip carries a chevron and the tooltip **Chat mode (Shift+Tab)**.
- [x] Clicking the chip opens the **Chat mode** menu. It lists **Agent** — *Ask the model, with its tools* — and **Document Search** — *Search sources, then answer* — in that order, with a check on the current mode, and a footer line **Shift+Tab to switch**. Choosing a row switches the mode and closes the menu. Escape, or a click outside, closes it and leaves the mode as it was.
- [x] Shift+Tab switches the mode to the other one while the chat screen has focus, including from the prompt field, and leaves the caret where it is. Tab alone, and Shift+Tab in another pane, do nothing.
- [x] Agent is the default: Home opens in Agent, a new chat starts in Agent, and a chat file with no saved mode reads as Agent.
- [x] The mode belongs to the chat, not the app. Two chats open side by side can sit in different modes, and reopening a chat shows the mode it was last in.

Document Search sources:

- [x] With **Document Search** selected, a **Sources** panel appears with the composer, in the centered new-chat composer as well as in a thread, placed as **Composer stays in place** below describes. It is shown until the reader hides it. In **Agent** the panel is not shown, and neither is the **Sources** control.
- [x] The panel holds three checks, each row one click target, with a one-line detail under its name. The defaults are in §4.4 **Chat modes**:
  - **Internet Archive** — *Public-domain PDFs.*
  - **Internet Search** — *PDFs across the web, by Brave or Tavily.*
  - **Scientific Papers** — *Open-access papers, by OpenAlex.*
- [x] Without a Brave or Tavily key, **Internet Search** cannot be checked (§4.4): the row is dimmed and disabled, its box reads unchecked, and a line under the rows reads **Add a Brave or Tavily API key to use Internet Search.** followed by a control that opens Settings → Search. Adding a key makes the row available again, and a check the user had set comes back.
- [x] The panel can be hidden while the chat stays in **Document Search**. A **Sources** control sits in the bottom row, immediately right of the mode chip, and only in that mode. It shows a list-with-checks icon, the word **Sources**, and a chevron: down while the panel is open, right while it is hidden. The control is filled while the panel is open and plain while it is hidden. Clicking it hides or shows the panel; Enter or Space does the same when it has focus, and a click leaves the caret in the prompt, like the other composer controls. Its tooltip and accessible name read **Hide sources** or **Show sources**.
- [x] In a narrow pane, where the bar is under 34rem wide, the word drops and the control is the icon and the chevron alone, so the bottom row keeps the model button and Send inside the bar. The tooltip and the accessible name still say **Hide sources** or **Show sources**.
- [x] Hiding the panel keeps every check as it is: a hidden panel still searches with the checked sources, and Send still needs at least one of them, so **Choose a source for Document Search.** can appear with the panel hidden. The choice belongs to the app on this machine, stored as `polymatica.showDocumentSources`, not to a chat: it survives a restart and switching chats, and every chat open beside this one follows it. **Shown** is the default, so a workspace that never hides the panel shows it in every Document Search chat and after every restart.
- [x] In **Document Search** the prompt field reads **Search for documents…**.

Composer stays in place — the one definition of the sources panel’s placement:

- [x] The sources panel is never part of the composer’s box: it is an **overlay** under the bar when a new chat’s composer is centered under **Where should we start?**, and **in flow above** the bar when a thread’s composer is pinned to the bottom of the window. Showing or hiding it, or changing the mode, therefore never moves the composer. A switch between **Agent** and **Document Search**, by the chip or by Shift+Tab, leaves the rounded bar, its prompt field, its bottom row, and the title above a new chat at exactly the same place on screen, at the same width and height. Nothing is re-centred or pushed. The bar’s position is the same as it was before the mode existed: the panel is extra space beside the composer, never a reason for the composer to move.
- [x] A new chat’s composer floats in the middle of the canvas, so the overlay hangs under the bar in the empty space below it. The bar and the **Where should we start?** title keep their exact place, and the panel neither reflows nor recentres them.
- [x] A thread’s composer is pinned to the bottom edge of the window, where there is no room below the bar, so there the panel sits in flow above the bar. The thread gives up that height while the panel is open and takes it back when the panel is hidden or the mode returns to **Agent**; the bar does not move either way.
- [x] With the thread following the bottom, a mode change, or hiding or showing the panel, keeps it at the bottom, so the visible messages do not shift when the panel opens or closes.

### 3.5.2 UX

Starting and saving:

- [x] `+` in the Chat module or ⌘⇧N creates a chat. The New Tab card **Chat** does the same. The chat opens in a tab (§3.8), in the project it takes from §3.2, with the caret in the composer. Nothing is written under `chats/` until the first sent message. Closing it before that drops it.
- [x] A new chat is not stored or shown in the sidebar until the user sends the first message. Before that send the Chat module has no row for it, so it cannot be searched, renamed, favorited, tagged with a project, duplicated, or deleted from the sidebar, and the tab reads **New chat** — or **Chat — {file name}** for a side chat.
- [x] The first send writes the chat file under `chats/` and keeps the prompt, model, attachments, and quoted passages. Each later send saves the thread again. On Home, that send creates the chat, opens it, and clears `homePending` in `.daedalus/workspace.json` in the same step, so the file under `chats/` and the cleared `homePending` land together.
- [x] The first send names the chat by **Naming Rules** below; the stored file name, the sidebar row, and the tab carry that name, and the row and the tab leave out `.json`. A later message does not rename the chat, and Rename still sets any name the user types.
- [x] Naming Rules:
  - [x] With text, the name is the first user message flattened to one line, then cut at a word boundary to at most six words or 48 characters, whichever is shorter.
  - [x] With no text, only attachments or quoted passages, the name is the first attachment or quote source without its extension. With neither, the chat keeps the name it had before the first send: **AI Thread N**, with N the next chat number, or **Chat — {file name}** for a side chat.
  - [x] `/`, `\`, and a leading `.` are dropped, so the chat is never a hidden file.
  - [x] When `chats/{name}.json` is already taken, the file is `{name} 2.json`, then `{name} 3.json`, and the row and the tab follow the file name.
- [x] Opening a chat shows its thread even when no API key is set. The chat reopens with the model it last used, its project, and its mode with its source checks.
- [x] The row’s `…` menu holds Rename, Duplicate as `{name} copy.json`, Add to favorites or Remove from favorites (§3.1), Add to project or Remove from project, and Delete. Duplicate opens the copy. The chat file is renamed or removed with the row; the row and any open tab follow §3.8.

Sending and replies:

- [x] In the composer, Enter sends and Shift+Enter inserts a newline. Send, Edit, and Retry are unavailable until a running reply finishes.
- [ ] **New prompt at the top of the thread**: When the user sends a message, the thread scrolls so the new user turn — its attachment chips, quote cards, and highlight pills, then the prompt bubble — starts at the top of the visible thread instead of jumping to the bottom, in a thread with existing messages as well as a new one, whatever its scroll position at the time of the send. The scroll uses the rendered turn, so the prompt lands at its final position, and the reply then streams in below it without moving it off the top; when the content below the prompt is shorter than the viewport, the thread scrolls to its maximum offset and no spacer is added, so the prompt sits as high as the content allows.
- [x] A reply streams into the thread. The thread follows the bottom while the user is at the bottom; scrolling up stops it, and scrolling back within 80 px resumes it.
- [x] The model a new chat starts on, and the model a chat with messages keeps, are set in §3.7 **Default model**. Choosing a model sets it for the next turn.
- [x] A missing provider key shows the warning and runs no completion; the draft stays in the composer. A provider error becomes the assistant reply, and a run never saves an empty reply.
- [x] **Edit** opens the prompt in place. **Save** or Cmd/Ctrl+Enter sends the revision; **Cancel** or Escape leaves the thread unchanged. **Retry** sends the same prompt again.
- [x] Edit and Retry drop that prompt, its reply, and every later turn, then run the prompt again. Attachments and quoted passages stay.

Attachments and passages:

- [x] Dragging a note, chat, file, or PDF row from the sidebar, or dragging a file from the computer, adds a chip; nothing is sent. **Add** does the same for a workspace note or PDF. An item can be attached once. Removing its chip removes it from the next message. Backspace or Delete beside an inline highlight pill removes that pill.
- [x] **Add to chat** on a note header (⌘⇧L) opens a new side chat with the whole note attached as a note card. Highlighting text and choosing **Add to Chat** (⌘L) in a note or PDF uses the side chat already open beside that file, or opens one; it attaches the file card and puts a highlight pill at the caret. The pill for a note reads `title:12-18`; a PDF pill carries its page and line range.
- [x] **Add to chat** on a chat's top bar attaches that whole chat to a new chat. The source chat moves to the left pane, the new chat opens in the right pane, and the source chat sits in the new composer as a chat card. Nothing is sent. The control is the same raised glass pill as on a note header.
- [x] A note card sends the note as context with the message. A PDF card goes as the PDF file itself to a provider whose models accept PDF files; with a provider that takes no PDF file, or for a PDF named in the prompt with no card, the app sends the PDF's own text instead, as much of it as the budget allows (§4.5). A PDF longer than the budget is cut at the last page that fits, and its text ends with `[The rest of the PDF was omitted because it is too long.]`. A chat or other file card names the item to the model.
- [x] Dropping a chat on another chat attaches it as a chip. Dropping a note, chat, or file on an open note inserts a link instead. A favorite row drags the same way as its item.
- [x] A highlighted passage in the thread can be sent back as a quote card with **Reply** or ⌘L. Removing the card or deleting its pill removes the passage from the next message.

Notes written by the model:

- [x] When the user asks for a note, page, or table, the model calls `create_note`. The note is written under `notes/`, takes the chat’s project (§3.2), opens beside the chat, and appears as a card. The reply carries a short confirmation, not the note body. The chat does not edit an existing note.

Documents found online:

- [x] When the user asks to find, locate, or list documents, books, papers, or PDFs online — “Find online documents of the main advaita books” — the model calls `find_documents` with the subject, written as a catalog holds it rather than as the request was phrased. The app searches its repositories and the web and shows what it finds on a card under the reply, horizontally centered in the thread: one row per document with a PDF icon, the title, a line of detail — the repository, the author, the year, and the file size — a two-line snippet when the search sent one, and an arrow. The reply itself carries one or two short sentences and names documents in prose if it helps; it does not paste the links.
- [x] Each row is a link to the PDF itself and opens in the browser. The card is stored with the reply, so a chat reopened from `chats/` shows the same rows and the same download controls.
- [x] Every row has a download control, and the card header has **Download all**. Both open a folder picker over the app: **Files** and every folder under `files/`, with chevrons that open a branch, the chosen folder marked with a check, **New folder** under the current pick, and **Saves to `files/…`**. **Download** saves there; **Cancel**, Escape, or the dimmed backdrop closes the picker and saves nothing. The picker is the app’s own list of `files/` folders, not the macOS save dialog, because the PDF belongs in the workspace library.
- [x] **Download all** saves the rows that are not saved yet, three at a time. A row shows a spinner while its PDF is fetched, a green check when the copy is in the library, and a red warning with a short reason when the link fails. A status line under the list reads how many were saved and where, or how many failed. A saved row keeps its check, and its control downloads the PDF again as a new copy.
- [x] A saved PDF takes its name from the server’s `Content-Disposition`, else the row’s title, else the link. A name already used in that folder gets the next numeric suffix (`Book.pdf`, `Book 2.pdf`, …). The PDF appears in the Files module at once and opens in the PDF reader like any library PDF (§3.6). Its project follows §3.2.
- [x] A link that answers with an HTML page, a body that is not a PDF, an HTTP error, a body over 250 MB, or no answer within three minutes fails on that row and leaves the library untouched; the row still opens in the browser. The card writes no bytes on its own: only a download the user starts saves a PDF, through the path in §4.3 **Files**.
- [x] Internet Archive answers with no key: the app keeps items whose PDF is public, drops lending-library items, and links to the file. A Brave or Tavily key (§3.7) adds a web search on top, which reaches PDFs hosted outside the archive; those rows show the site as the source. OpenAlex answers with no key: a row shows the repository or journal that serves the file, the first author plus **et al.**, and the year, and a record with no PDF link is left out. An OpenAlex key (§3.7) only raises that source’s daily budget. A search that finds nothing, or whose providers all fail, says so in the reply, and the reply still saves.
- [x] The card holds at most twelve rows, one per link, even when the model searches more than once in a turn. Two documents that resolve to the same link make one row.
- [x] Hovering a row tints it `white/45` → `white/70` and underlines the title; the arrow and the download control beside it turn indigo. The title, the detail line, the snippet, and the card header keep their colors, as on the note card the model writes (§3.5.1), so a passing pointer does not recolor the text. The arrow and the download control are the same size, in one column at the right of the row; each gets the same white background and indigo ring when hovered or focused. Hover belongs to the row alone: pointing at the reply above the card, at the card header, or at another row leaves every other row as it is. Keyboard focus draws the same tint plus an indigo ring inside the row, and underlines the title.

Document Search mode:

- [x] Send in **Document Search** runs one search before the model is called. The prompt is the query, trimmed the same way `find_documents` trims one, and only the checked sources answer: Internet Archive, Scientific Papers, the keyed web search, or any of them.
- [x] While that search runs, the spinner row above the reply reads **Searching Internet Archive for “{query}”…**, **Searching OpenAlex for “{query}”…**, **Searching the web for “{query}”…**, or the checked names as one list joined with commas and **and** when more than one is checked — **Searching Internet Archive, OpenAlex and the web for “{query}”…**. It clears before the reply streams.
- [x] The documents the search finds are the reply’s document card, the same card `find_documents` fills, with the same rows, download controls, and stored state. The model answers from that one list in one or two short sentences: what was found, and the documents that answer the prompt. It does not paste links, and it does not search a second time in that turn.
- [x] A checked source never crowds out another: the app takes rows from each answering source in turn, up to a fair share of the card, and fills any room left in source order. Two documents that resolve to the same link still make one row.
- [x] A search that finds nothing still answers: the reply says plainly that nothing was found, keeps the search’s own reason in the thread, and saves. A provider that fails is named the same way.
- [x] The mode changes only where the reply comes from. Attachments, quoted passages, the model menu, note creation, Edit, Retry, and Copy behave as in **Agent**.
- [x] Changing the mode or a source check saves at once on a chat already written under `chats/`, so the chat reopens in that mode. On Home and in a chat that has not been sent yet, the change is kept until the first send writes the chat file with it.

Cost and focus:

- [x] **Show chat cost** is off until turned on in Settings → Chat. On, each reply shows its model, tokens, and estimated price, and the thread shows **This chat**. Prices are estimates from token counts and published list prices, not a provider invoice.
- [x] The price under a reply uses the model that answered that turn, so a later model change does not rewrite earlier prices.
- [x] A new chat, Home, and a side chat put the caret in the composer when they open.

## 3.6 Files

The Files module is the workspace library. It holds the files and folders under `files/`, whatever their extension, and those items stay in the workspace library. A file opens in a viewer: a PDF in the PDF reader, every other file in the file preview. Files and folders can be favorites and can belong to a project (§3.2). Notes and chats are not created here.

### 3.6.1 Side bar: file tree

UI:

- [x] The Files module shows the library tree under `files/`. Its top-level rows are the files and folders directly inside `files/`, and a folder opens into its own children, to any depth. It shows the library only: not `notes/`, `chats/`, `projects/`, `.daedalus/`, or the workspace root.
- [x] Every file and folder under `files/` is listed, whatever its extension, except for names that start with `.`.
- [x] At every level, folders come first, then files, each sorted by name.
- [x] A folder row shows a chevron (right when collapsed, down when open), a closed or open folder icon, its name, a hover `+`, and a hover `…`.
- [x] A file row shows an empty gap where a folder chevron would sit, an icon, its whole name with the extension, and a hover `…`. A `.pdf` uses a filled page icon; every other file uses the page icon.
- [x] When **All** is selected and the file or folder belongs to a project, the project name sits in small type beside its name. A file inside a folder that already carries that same project shows no extra name, as in §3.2.
- [x] The open file’s row is filled. A row stays filled while its `…` menu is open. A row being dragged is at 40% opacity.
- [x] An expanded folder with nothing inside shows an italic **Empty folder** row.
- [x] An empty library shows **No files yet**. The search empty state stays **No files found** (§3.3).
- [ ] The Files module header has a hover `+` whose menu is **New folder**, a divider, **Add file**, and **Add folder**. There is no **New file**.
- [ ] A folder row’s `+` opens the same three commands for that folder. It offers no note or chat commands.
- [x] The row `…` menu is **Rename**, **Add to favorites** or **Remove from favorites** (§3.1), **Add to project** (with its project list, or **No projects yet**) or **Remove from project**, **Copy path**, and **Delete**. There is no Duplicate and no color list.
- [x] Files rows show no star. A favorite file or folder is marked in the Favorites module (§3.1).

UX:

- [x] Open a file: clicking a file row opens it in a viewer tab (§3.8). A file already open is selected in its existing tab. Clicking a folder row, or its chevron, expands or collapses it. A folder never opens a tab.
- [x] Folders start collapsed. Folders left open come back open when the workspace opens again.
- [x] Create a folder: **New folder**, from the module header or a folder row, creates `New Folder 1`, then `New Folder 2`, in that place. The parent opens, and the new folder’s name sits in the rename field with the text selected.
- [ ] Add from Finder: dragging one or more files or folders from Finder over the Files module highlights the target folder, or the library root when the pointer is not over a folder row. Dropping copies them there. A dropped item takes the project rule in §3.2, and nothing opens.
- [x] **Add file** opens the native picker, allows more than one file, and copies the selection into the module root or the chosen folder. **Add folder** copies a folder and everything inside it. Neither opens a tab.
- [x] An added file or folder whose name is already used in that folder is saved with the next numeric suffix: `{name} 2.ext` or `{name} 2`.
- [x] Rename: the field shows the whole name, extension included, with the text selected. Enter or leaving the field saves; Escape cancels; a blank name is ignored. The row, any open tab, and the stored favorite stay in step (§3.8).
- [x] A file renamed to a name already used in its folder becomes `{name} 2.ext`.
- [ ] A folder renamed to a name already used in its folder becomes `{name} 2`. A dot in a folder name is not treated as an extension, so `v1.2` becomes `v1.2 2`.
- [x] Naming Rules:
  - [x] A new folder is `New Folder 1`, then `New Folder 2`.
  - [x] An added file or folder whose name is already used in that folder gets the next numeric suffix: `{name} 2.ext` or `{name} 2`.
  - [x] A file renamed to a used name becomes `{name} 2.ext`; a folder renamed to a used name becomes `{name} 2`. A dot in a folder name is not an extension, so `v1.2` becomes `v1.2 2`.
  - [x] A name that starts with `.` is hidden and not listed.
- [ ] Delete asks first. A file asks `Delete “{name}”? This removes the file from your workspace.` A folder asks `Delete “{name}”? This removes the folder and everything inside it.` **Delete** removes it; **Cancel** keeps it. A deleted folder goes with all its contents, every open tab on the item or anything inside it closes, and its favorite and project entries are dropped.
- [x] **Add to favorites** / **Remove from favorites** works on a file and on a folder. **Copy path** copies the workspace-relative path (`files/…`).
- [x] **Add to project** lists the projects, checks the current one, and says **No projects yet** when there are none. **Remove from project** appears when the item belongs to one.
- [x] A new folder or an added item takes its project from §3.2.
- [x] Drag a file row into a chat to attach it as a chip, or onto an open note to insert a link. Folder rows do not drag. A file or folder cannot be moved to another folder by dragging.
- [x] A PDF saved from a chat’s document card lands in the chosen folder under `files/` and appears in the tree without a reload; it opens in the PDF reader like any other library PDF (§3.5.2).
- [x] Search and the project switcher filter the tree in place; §3.3 and §3.2 own those rules.

### 3.6.2 Canvas: file viewer

UI:

- [x] A library file opens in a tab labeled with its whole name, extension included. 
- [x] File preview header:
  - [x] The preview and the PDF reader sit on the canvas glass (§2.4), and each header is a glass chrome bar under the tab strip.
  - [x] The file preview header shows the file name, then its full local path, then the favorite star immediately left of the raised glass **Add to chat** pill at the right.
  - [x] The PDF reader header shows the file name and the favorite star immediately left of the **Add to chat** button at the right. A toolbar under it holds, left to right: **Previous page**, `{page} / {pages}`, **Next page**, a divider, **Zoom out**, the zoom percentage, and **Zoom in**.
  - [x] **Add to chat** is the same raised glass pill as on a note header (§3.4). It opens a side chat beside the file with this file attached as a file card (§3.5.1); a PDF attaches the whole PDF, the same as ⌘L with nothing selected. The button is disabled in the PDF reader until the PDF has loaded.

- [x] File preview body:
  - [x] The preview is read-only. Nothing in it can be edited.
  - [x] An image shows inline, scaled to the pane width. 
  - [x] A text file shows as raw monospace text: line breaks and indentation are kept, and a long line wraps inside the pane instead of scrolling sideways. 
  - [x] Markdown and JSON are not rendered.
  - [x] The type comes from the file’s extension, matched without case. §4.3 owns the extension lists and the size ceilings.
  - [x] A file the preview does not cover — another type, or an image or text file over its ceiling (§4.3) — shows no content and reads **This file is stored in the project folder. Open it in Finder to view it with another app.**

- [x] PDF file viewer:
  - [x] A `.pdf` opens the PDF reader; every other library file opens the file preview.
  - [x] The PDF pages sit in one continuous, scrollable stack on a gray background, each page framed with a small gap between pages. The gray covers the canvas glass at 75% opacity, so the glass shows through the reading pane but never through a page.
  - [x] While a PDF loads, the reader says **Opening PDF…**. A PDF that cannot be read says **Restart Polymatica to open this PDF.** or **Could not open this PDF.**

UX:

- [x] Scrolling:
  - [x] A file tab keeps its own scroll position. When the user scrolls a file in a tab — a PDF, or another preview with a scroll container — opens another item, and comes back, the viewer restores the scroll offset it had. Each open tab keeps its own position, so the same file open in the left and right panes can sit at two places at once. A PDF restores its page anchor (the page and the offset within that page), so a zoom change or a pane resize keeps the reader in the same place. 
  - [x] The last active scroll offset is remembered per file: closing the tab keeps it, and opening that file again returns the viewer to that offset.

- [x] Zoom in and out:
  - [x] Pinch to zoom: When the user pinches with two fingers on a Mac trackpad over an open file in the file viewer, the viewer zooms out and in continuously with the gesture, without the toolbar buttons.
  - [x] A zoom does not flash: the toolbar buttons and a pinch both keep the page already on screen, stretched to the new size, until the page drawn at that scale replaces it. The reader never sees a blank or white page between the two, and a selection made just after a zoom matches what is on screen.
  - [x] PDF zoom: the page is fitted to the pane width at 100%. **Zoom out** and **Zoom in** step by 25% within 50% and 300%. Clicking the percentage resets it to 100%.

- [x] PDF viewer:
  - [x] PDF navigation: the page counter follows the scroll, and **Previous page** and **Next page** move the reader one page and update the counter.
  - [x] A PDF opened in a tab starts at fit width; zoom is not remembered. Scroll position and the PDF page anchor are remembered, as above.
  - [x] Selecting PDF text shows **Add to Chat** with ⌘L. ⌘L sends the selection to the side chat. With nothing selected and the PDF focused, ⌘L attaches the whole PDF as a file card in a new chat. §3.5 owns the chat side, the card, and the pill.

## 3.7 Settings

The gear in the footer and ⌘, open this dialog over the app. It is not a tab. The X, the dimmed backdrop, and Escape close it. ⌘, and the gear close it when it is already open. It is one solid white sheet on a dimmed backdrop, not glass (§2.4): the rail, the light model panels, the fields, the toggles, and the emoji picker keep their zinc surfaces, and the dialog is portaled to the document body so it never sits inside a glass panel.
- [x] The left rail is labeled Workspace and lists:
  - General
  - Models
  - Search
  - Notes
  - Chat

### 3.7.1 General

- [x] **General** edits the workspace name and emoji, written to `workspace.json`.
- [x] **Name** is the name on the sidebar profile button. Enter, leaving the field, or closing the dialog writes the trimmed name onto the active workspace in `.daedalus/workspace.json`. A blank name is ignored and the field returns to the stored name. The first letter is stored as the initial.
- [x] **Icon** shows the workspace emoji, or that initial when there is no emoji. The button opens the emoji picker. A choice is written at once. **Remove** clears the emoji. **Random** picks one and leaves the picker open. Escape, or a click outside the picker, closes the picker and leaves the dialog open.

### 3.7.2 Models

- [x] **Models** holds the provider API keys, written to `.daedalus/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`) and DeepSeek (`DEEPSEEK_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] Each change is written to `.daedalus/.env` as it is made. That file is what the chat uses to decide which providers have a key.
- [x] The optional web search keys live in **Search** (§3.7), not here.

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
- [x] Which model a chat uses is set in **Default model** below.

#### Default model

The user picks the model that a new chat starts on. Without a pick, a new chat starts on the first active model in the chat menu.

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
- [x] The window also sets how much of a PDF a prompt may carry (§4.5).

### 3.7.3 Search

- [x] **Search** holds the optional search keys the chat uses to find documents and papers online, written to `.daedalus/.env`.
- [x] The rows are Brave Search (`BRAVE_SEARCH_API_KEY`), Tavily (`TAVILY_API_KEY`), and OpenAlex (`OPENALEX_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] Each change is written to `.daedalus/.env` as it is made. These keys decide which sources answer the chat’s document search (§3.5.2): Internet Archive and Scientific Papers always answer; Brave or Tavily adds a web search, and with both, both answer; OpenAlex needs no key, and its key only raises that source’s free daily budget.
- [x] A key is also what lets **Internet Search** be checked in the composer’s Document Search panel (§3.5.1). With neither key that row is disabled and says to add one here. The source choice itself is made in the composer, not in this panel.

### 3.7.4 Notes

- [x] **Notes** holds the note settings, stored on this machine.
- [x] **New note position** is a choice of **Top** or **Bottom**. **Top** is the default. **Top** inserts a new note at the top of its siblings. **Bottom** inserts it at the bottom. The choice is `polymatica.newNotePosition` in `localStorage` on this machine. Missing, or anything other than `bottom`, is **Top**. See §3.4.

### 3.7.5 Chat

- [x] **Chat** holds the chat display settings, stored on this machine.
- [x] **Show chat cost** is off until it is turned on. The choice is `polymatica.showConversationCost` in `localStorage` on this machine, not in the workspace. On, a thread that has billing data shows **This chat** with the estimated price and token total, and each assistant reply shows its model, token count, and price. The price is estimated from token counts and published list prices. The time under a reply stays either way. There is no Cost button in the chat.

## 3.8 Tabs

The tab strip at the top of the canvas (§2.2.2) shows the items open in the canvas, and the active tab is the tab active in the focused pane. This subsection is the source of truth for which tab an item lands in when the user opens it: where another section says a note, chat, file, project home, or folder opens in a tab, that is the tab named here. A control that names its own place still opens there: **Open in new split pane** (§3.4), **Split Editor Right** (§2.4), and the new-tab launcher (§2.2.2). It is also the source of truth for keeping an item’s sidebar row, stored favorite, and open tabs in step when the item changes.

- [x] When the user opens a new note, chat, folder, etc., instead of creating a new tab, the current active tab opens it.
- [x] An item already open comes back to its own tab, in whichever pane holds it, and that pane takes the focus. No other tab is taken over.
- [x] A pane with no tab has none to take over, so the item opens as its first tab.
- [x] A mutation keeps every surface that shows the item in step. A rename changes the sidebar row and the tab label and retargets the stored favorite; a delete closes every tab on the item and drops the stored favorite; a duplicate adds its own row and opens its own tab; creating, nesting, reordering, or favoriting a note updates the tree in place. A surface that does not show the item yet — a chat before its first send (§3.5.2) — has nothing to update. Entity sections name only their own extra surface — the note editor (§3.4), the chat file (§3.5.2), and the file viewer (§3.6) — and leave the shared sync to this rule.

# 4. Tech

## 4.1 Notes

### 4.1.1 Note model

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

### 4.1.2 Note tree

- [x] A note created from the sidebar is placed at `notes/`. Nothing is written under `notes/` until the note has a real title or body. Typing a real title in the title field, or a real body in the note, creates the file. Closing a tab while the title is still **New note** and the body is only empty paragraphs writes nothing.
- [x] When a note has no child pages, clearing the title and the body removes the file.
- [x] When the file still has a generated `New note` name, clearing the title leaves that file name as it is.
- [x] A subpage is stored when it has a real title or body.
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
- [x] The sidebar row, stored favorite, and open tabs follow each rename, duplicate, and delete (§3.8); the bullets above describe the file operations behind them.

### 4.1.3 Editor

- [x] The save that runs when the user presses Enter in the title field does not remount the editor.
- [x] When a save runs, or the same Markdown reloads, the caret does not move or drop.
- [x] With the block menu open, Delete or Backspace deletes the block before the grip’s focus timeout has run.

## 4.2 Models

- [x] The catalog is `STATIC_MODELS` in `shared/models.ts`. It holds the four Anthropic models and the two DeepSeek models above, and nothing else.
- [x] Every id in the catalog is one the chat can call. `modelFromId` in `electron/chat.ts` maps each id to its provider client and to the model string that client receives: the text after `anthropic/` for Anthropic, the id itself for DeepSeek. An id it cannot map does not belong in the catalog.
- [x] The Anthropic client is built for the model the chat chose.
- [x] The Claude 5 models reject `temperature`, and `@ai-sdk/anthropic@1.2.12` sends one whether or not the app passes it. The provider version, or its request options, change so `temperature` is sent only when the caller sets it. This is part of the catalog work: without it, no Claude 5 model can answer.
- [x] A chat saved on a model id that is no longer listed still resolves. `anthropic/claude-sonnet-4-6` sends `claude-sonnet-4-6`, which takes `temperature`. `deepseek-chat` is retired, so it sends `deepseek-flash`.
- [x] `DEFAULT_MODEL_ID` is `anthropic/claude-sonnet-5-5` and stays the shipped default. With no `ACTIVE_MODELS` line the whole catalog is active, so the first active model is Sonnet 5.5. The starting model follows §3.7 **Default model**.
- [x] The active list filters the catalog in one place, so the composer menu, the home chat, and a new chat all see the same models.
- [x] No path falls back to the whole catalog when the active list is empty. An empty list shows the menu’s empty state instead.
- [x] A provider with no key is left out even when its models are checked.
- [x] `ACTIVE_MODELS` and `DEFAULT_MODEL` are keys `writeEnvFile` in `electron/env.ts` writes, and `env.ts` reads them back so the chat can filter the catalog and know the starting model. When the `ACTIVE_MODELS` line is absent, its value is the full catalog, so the first key edit does not clear every model. `DEFAULT_MODEL` holds one model id. The starting model follows §3.7 **Default model**.
- [x] The price shown under an assistant reply still comes from the per-model rate table. `resolveBillingModelId` maps each catalog id to its own rate row, so a reply is estimated at the model that answered. No model row shows a rate.
- [x] Each `ModelOption` carries `contextTokens` beside the `contextWindow` string it shows; `pdfPromptCharBudget(modelId)` in the same file turns that number into the PDF text one prompt may carry (§4.5).
- [x] The composer menu header reads **Models**. It no longer reads "OpenRouter Models".
- [x] Settings opens on **General**. **Choose models** in the chat menu opens it on **Models**.

## 4.3 Files

- [x] The library is the `files/` folder at the workspace root. Every entry below it is a library file or folder. A new folder or an import is refused unless its parent is `files/` or a folder inside it.
- [x] Naming Rules:
  - [x] An imported file or folder whose name is already present gets ` 2`, ` 3`, … before the extension, not after it.
  - [x] A PDF download saved through `ProjectStore.addDownloadedFile` uses `unusedName` collision handling the same way, so a name already used becomes `{name} 2.ext`.
- [x] Library project membership is stored in `.daedalus/files.json`, with schema `daedalus.files.v1` and a `projects` object keyed by workspace-relative path (`files/…`). A tag on a folder applies to every entry inside it; a child with its own tag wins, and an empty string marks a child as explicitly untagged.
- [x] Renaming or deleting a library item retargets or drops its `.daedalus/files.json` entry, its stored favorite (§4.1), and any note link that points at it.
- [x] Deleting a folder removes it recursively, drops every favorite and project entry under it, and closes the open tabs of every item inside it.
- [x] Which Files folders are open is stored in the workspace session (`expandedFolders` in `.daedalus/workspace.json`) and restored with the workspace.
- [x] The file preview is served by the main process: images up to 8 MB, text up to 1 MB, and no bytes for any other type. It reads `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` as images and `.csv`, `.txt`, `.md`, `.json`, `.bib`, `.log` as text. A file over its ceiling is served like an unsupported type, so the preview shows the **Open it in Finder** message in §3.6.
- [x] The PDF reader uses `pdfjs-dist` and builds its text layer with the page, so a selection made just after a zoom matches what is on screen.
- [x] `file:download` saves one PDF for the document card. Its arguments are the link, the card title, a workspace-relative `files/…` folder, and the active project. The renderer sends a link and a library-relative folder path, never a filesystem path: the main process resolves the destination through `libraryParent` and `assertInside`, so a folder outside `files/` is refused.
- [x] The main process fetches the link with Node `fetch`, follows redirects, and sends a browser-like `User-Agent`, because archive hosts and CDNs answer one more often than a bare Node client. It streams the body to a temp file under the OS temp folder and enforces a 250 MB ceiling and a three-minute timeout. A body whose `Content-Type` is HTML, or whose first 1024 bytes lack `%PDF-`, is refused, so a sign-in page or a JSON error never reaches the library.
- [x] `ProjectStore.addDownloadedFile` copies the temp file into the chosen folder with `unusedName` collision handling and assigns the project tag through `.daedalus/files.json`. It does not suppress the file watcher, so `files:changed` sends the new list and the sidebar shows the PDF. The temp file is removed on success and on failure.
- [x] The card runs its downloads three at a time and reports each row on its own. The IPC reply is `{ ok: true, file }` or `{ ok: false, error }`, so the row shows the main process’s sentence without Electron’s invoke prefix, and a failure leaves no partial file behind.

## 4.4 Chat modes

- [x] Internet Archive and Scientific Papers are checked by default and always answer; Internet Search defaults to checked but is available only with a Brave or Tavily key (§3.7), so it reads unchecked without one. `DEFAULT_DOCUMENT_SOURCES` holds these defaults.
- [x] `ChatMode` is `agent | document-search` in `shared/types.ts`. `chatModeFrom` reads a stored value and falls back to `agent`; `documentSourcesFrom` reads the three source flags and fills a missing one with its default; `effectiveDocumentSources` turns Internet Search off when the workspace has no Brave or Tavily key, so a saved check can never run a search with no key, and leaves Scientific Papers as checked because OpenAlex needs none. `CHAT_MODES` and `nextChatMode` are what Shift+Tab walks.
- [x] A chat file holds `chatMode` and `documentSources` beside `selectedModel`. `project.ts` reads them when it lists the workspace, and `serializeChatToJson` writes them back, so Rename, Add to project, and Remove from project keep them.
- [x] `chat:writeMode` saves a mode or a source check at once. It reads the stored bundle, sets the two fields, and writes it back, so the thread is never rewritten or dropped by a toggle. A draft and Home keep the choice in memory; the first send writes it with the new chat, and `chat:send` writes both fields again with every reply.
- [x] `searchOnlineDocuments` takes an optional `sources`. Absent, every repository the workspace can reach answers. `internetArchive: false` leaves Internet Archive out, `scientificPapers: false` leaves OpenAlex out, and `internetSearch: false` leaves Brave and Tavily out; with none checked, no request is sent and the outcome says no source is selected. Which keys enable which source is in §3.7 **Search**.
- [x] In Document Search the main process runs that search once, before the model call, and puts the results in the system prompt: one line per document with its title, author, year, repository, and URL, or the search’s reason when the list is empty. `find_documents` is not offered in that mode, so a turn cannot search twice; `create_note` is. The documents join the same `FoundDocument` merge `find_documents` uses, so the card and its download controls are unchanged.
- [x] `ChatComposer` places the sources panel by the `popoverDirection` it already uses for its menus. With `'down'`, the centered new-chat composer, the panel is absolute under the bar (`top-full mt-2`), so the vertically centred block keeps its height and neither the bar nor the title re-centres. With `'up'`, a composer pinned in a thread, the panel is in flow above the bar inside the bottom-anchored footer, so the bar keeps its box and only the thread loses that height. `DocumentSourcesPanel` takes the placement in `className` and has no fixed height.
- [x] The card's visibility is `polymatica.showDocumentSources` in `localStorage`, read and written by `readShowDocumentSources`, `writeShowDocumentSources`, and `subscribeShowDocumentSources` in `shared/documentSourcesPanel.ts`. A stored `'0'` hides it, and a missing key, or anything else, shows it, so the default is shown. `AIChatScreen` holds the choice and every chat screen subscribes, so two chats open side by side change together. `ChatComposer` renders the card only when the mode is `document-search` and the choice is on. The **Sources** control in the bottom row carries `aria-expanded` and `aria-controls` to the card's wrapper, and its chevron points down while the card is open and right while it is hidden. The bar is a container (`@container`), and the control's word is `hidden @min-[34rem]:inline`, so a narrow pane drops it. The model button's wrapper and the button both take `min-w-0` and the button is `w-full`, so the model name truncates inside the bar instead of pushing Send out. `AIChatScreen`'s bottom re-anchor effect lists `showDocumentSources` beside `chatMode`, so hiding the card keeps a reader who is following the bottom at the bottom.
- [x] `AIChatScreen` re-anchors a thread to the bottom when the mode changes, or the sources card is hidden or shown, and the reader was following the bottom, so opening or closing the panel does not leave the last message clipped.
- [x] `DEFAULT_DOCUMENT_SOURCES.scientificPapers` is `true`, and `documentSourcesFrom` gives a chat file saved before the source existed that default, so an older chat gains the check and keeps the other two as they were. `effectiveDocumentSources` passes the flag through unchanged.
- [x] The result mix takes one row from each answering provider in turn, up to a fair share of the limit (`max(2, ceil(limit / providers))`), then fills any room left in provider order, so a checked source cannot be crowded out by a source that answered with many rows. Two documents with the same link still make one row.
- [x] `openAlexSearch` in `electron/documentSearch.ts` asks `https://api.openalex.org/works` for `search={query}` with `filter=is_oa:true,type:article|preprint|review`, `per-page` at five times the limit (50 at most), and a `select` of the fields the card reads. The API has no filter for a PDF link, so a work is kept only when `best_oa_location.pdf_url`, `primary_location.pdf_url`, or another location carries one; `open_access.oa_url` is used only when it is an obvious file link. The row shows the repository or journal that serves the file, **{first author} et al.**, the publication year, and the head of the abstract rebuilt from `abstract_inverted_index`. `OPENALEX_API_KEY` in `.daedalus/.env` is sent as `api_key` when set; without one the shared free daily budget applies. A 429 reads **daily budget spent; add an OpenAlex key in Settings → Search** in the reply’s note.
- [x] `chat.ts` names every checked source in the running line: **Searching Internet Archive, OpenAlex and the web for “{query}”…**, with a single name when one source is checked.
- [x] **OpenAlex** joins the rows in Settings → Search (`OPENALEX_API_KEY`). It is masked, revealed, and cleared like the others, and `handleUpdateSettings` in `App.tsx` writes it with the other search keys; opening a workspace reads it back into `searchKeys`.

## 4.5 Chat documents

A prompt may carry the text of the PDFs it points at: an attached PDF card, a PDF named in the prompt, or both. The text is read from the workspace copy when the prompt is sent, page by page, and the model's own context window sets how much of it may go. A fixed cap does not serve that: 80,000 characters is about 20k tokens, under twenty pages of ordinary book text, so on a 1M-token model it sent the opening pages of a long document and left the rest out, whatever the model could have read.

- [x] `pdfPromptCharBudget(modelId)` in `shared/models.ts` returns the characters of PDF text one prompt may carry: a third of the model's `contextTokens`, counted at four characters per token. It is clamped to `MIN_PDF_PROMPT_CHARS` (80,000) and `MAX_PDF_PROMPT_CHARS` (2,000,000), so neither a narrow window nor a later, much wider one sends more than a prompt should. Every model in the catalog carries a 1M-token window, so each one takes 1,333,333 characters, about 333k tokens, or a few hundred pages of ordinary book text at roughly 4,000 characters a page. A PDF longer than the budget is still cut at the last page that fits.
- [x] An id the catalog does not list, including the retired ids in §4.2, gets `MIN_PDF_PROMPT_CHARS`. The budget therefore never depends on an id still being listed, and no saved chat sends less of a PDF than it sent before this change.
- [x] `readPdfFile(absPath, maxChars)` in `electron/pdfText.ts` takes the cap and defaults to `MIN_PDF_PROMPT_CHARS` when a caller passes none. It keeps a page while the page fits and stops at the first page that does not, so a cap never falls inside a page. The omission line counts against the cap: it is reserved before the last fitting page is kept, so a caller that trims the text to `maxChars` characters never cuts off the sentence that says pages are missing.
- [x] `documentContextForChat` in `electron/chatSources.ts` takes `maxChars` and uses it twice: as the cap it passes to `readPdfText(fileId, maxChars)` for one PDF, and as the total it shares among every PDF the prompt points at. Each PDF gets the room left after the earlier ones and after its own `From {name}:` header and the blank line between attachments, so a prompt with two attachments splits one budget instead of carrying two, and no text is trimmed after the fact. A PDF whose room cannot hold its first page is left out rather than sent as a header with nothing under it, and a tail under 400 characters is never started.
- [x] `chat.ts` asks `pdfPromptCharBudget(opts.modelId)` once per send and passes the number to `documentContextForChat`; `main.ts` forwards it to `readPdfFile`. A model switch therefore changes how much of a document reaches the prompt, and nothing else: no setting, workspace file, or chat field stores the budget.
- [x] The budget moves only the point where the text stops. Pages are still read in order, the `[page n]` markers and the omission line are unchanged, and a PDF card that a provider's client accepts as a PDF file still bypasses this path, because those bytes go as a file (§3.5.2).
- [x] Whether a prompt carries a PDF's bytes or its text is a property of the provider client, not of the app's starting model: `chat.ts` sends a whole-file PDF card as a PDF file part when that client accepts PDF files, and every other model receives the extracted text under this budget. `@ai-sdk/anthropic` accepts PDF parts, so an Anthropic model gets the file itself with no separate text; the DeepSeek client is text only, so a DeepSeek prompt gets the text described above. A provider added to the catalog later joins whichever path its client supports, and the budget assumes no particular provider.
- [x] The note card keeps its own cap of 80,000 characters in `noteChatDocument` (`shared/markdown.ts`, §4.1). This budget covers PDF text only, so a note and a PDF are capped separately.
