# Side Bar

The sidebar is compact and Notion-like. It holds search, the project switcher, four modules, and a footer. It does not show a logo or the product name. It is one liquid glass panel over the app wallpaper ([App Style](../../design-system.md#app-style)); its rows and controls use white hover and active tints.

## Window Controls

- [x] The traffic lights, the sidebar toggle, **New Note**, and **New Chat** sit in the first row of the side bar panel.
- [x] When the side bar is closed, the window controls have no bar of their own: the same floating controls sit over the canvas panel’s tab band, which reserves 176px of left padding so the traffic lights and buttons never cover a tab. That padding is not part of the band’s draggable region—the band’s draggable area starts after it—and the controls themselves are individually non-draggable, so a click on the sidebar toggle, New Note, or New Chat toggles or creates instead of starting a window drag.

## General Behavior

- [x] The panel’s right edge carries the side bar resize handle. Drag it to resize the sidebar; double-click it to reset the width. The open state and width are stored on the workspace session in `.polymatica/workspace.json`.
- [x] Hovering a row in the side bar — a note, a chat, a file, a folder, a favorite, a project in the switcher menu, or a module title — shows a pointing-hand cursor, not a grab cursor. The grab cursor never signals that a row can be dragged: a row that can be dragged keeps the pointer on hover, and only the row being carried mid-drag shows the grabbing cursor. A row or control that cannot be opened keeps the default cursor, and the side bar resize handle keeps its column-resize cursor.

## Search

- [x] Search sits in an elevated field at the top. Its behavior is in [Search](../004-search/requirements.md#search).

## Project Switcher

- [x] The project switcher sits under the search field. Its behavior is in [Projects](../005-projects/requirements.md#projects).

## Side Bar Modules

- [x] Four modules: Favorites, Notes, Chat, and Files.
- [x] Default order: (`favorites`, `notes`, `chat`, `files`). A saved order with no Favorites entry gains it in that place.
- [x] Drag a section title to reorder the modules. The order is saved under `sidebar.moduleOrder`.
- [x] Each module collapses with a chevron. The chevron keeps a pointer cursor. Which modules are collapsed is stored per workspace.
- [x] Hovering a chat, note, folder, or file shows a `…` menu. The menu floats over the sidebar so the row below does not cover it.

## Favorites

- [x] **Favorites** is its own module, in the same style as Notes, Chat, and Files. It is not a heading inside Notes.
- [x] It lists favorite notes, chats, files, and folders, in one list. A row shows the item’s icon, its label, and a filled star. When **All** is selected and the item belongs to a project, the project name is small type beside the label, as in [What Each View Shows](../005-projects/requirements.md#what-each-view-shows).
- [x] Drag the **Favorites** title to move it among the other modules. The order is saved under `sidebar.moduleOrder`.
- [x] Clicking a row opens that note, chat, file, or folder.
- [x] On the `…` menu of a chat, file, or folder, **Add to favorites** or **Remove from favorites** adds that item or takes it out. A note uses those same commands on its `…` menu. The star beside **Add to chat** in the note header, a chat’s top bar, and the file viewer header adds or removes that note, chat, or file.
- [x] With a project selected, Favorites lists the favorites in that project. **All** lists every favorite.

## Side Bar Footer

- [x] The footer has three buttons: a profile button, a **Send feedback** button and a settings button. 
- [x] The profile button: a button showing the open workspace’s emoji, or its initial, and its name. Clicking it opens a menu above that row. The menu lists workspaces, **New workspace**, and **Log out**. It does not show the workspace path or a plan line.
  - [x] **New workspace** asks whether to open a folder that already exists or to create one. Create asks for a name, an optional emoji, and a parent folder, then scaffolds `.polymatica/` and opens it. Open uses the native folder picker and remembers the folder.
  - [x] **Log out** closes the active workspace and returns to the [welcome screen](../012-welcome-screen/requirements.md#welcome-screen).
- [x] Settings is the gear in the footer (⌘,). It is a dialog over the app. Its behavior is in [Settings](../010-settings/requirements.md#settings).
