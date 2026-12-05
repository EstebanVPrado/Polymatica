# Side Bar

The sidebar is compact and Notion-like. It holds search, the project switcher, four modules, and a footer. It does not show a logo or the product name.

## Style
The side bar’s panel, rows, and controls follow the [Design System](../../design-system.md#surfaces).

## Window Controls

- [x] Window controls sit in the first row of the side bar panel, they include:
  - [x] The traffic lights, 
  - [x] the sidebar toggle, 
  - [x] a **New Note** button, 
  - [x] and a **New Chat** button.
  - [x] **New Note** responds to ⌘N (`CmdOrCtrl+N` on Windows and Linux).
  - [x] **New Chat** responds to ⌘⇧N (`CmdOrCtrl+Shift+N` on Windows and Linux).
- [x] When the side bar is closed, the above listed window controls sit over the canvas’ tab band, which reserves left padding so the window controls never cover a tab. 
  - [x] That padding is not part of the tab band’s draggable region—the band’s draggable area starts after it—and the controls themselves are individually non-draggable, so a click on the sidebar toggle, New Note, or New Chat toggles or creates instead of starting a window drag.

## General Behavior

- [x] The side bar’s right edge carries the side bar resize handle. Drag it to resize the sidebar; double-click it to reset the width.
- [x] The side bar shows no scroll bar: its content still scrolls when it overflows, but the scroll bar itself is hidden.

## Search

- [x] Search sits at the top in the search field described in the [Design System](../../design-system.md#surfaces). Its behavior is in [Search](../004-search/product.md#search).

## Project Switcher

- [x] The project switcher sits under the search field. Its behavior is in [Projects](../005-projects/product.md#projects).

## Side Bar Modules

- [x] Four modules: Favorites, Notes, Chat, and Files.
- [x] Default order: (`favorites`, `notes`, `chat`, `files`). A saved order with no Favorites entry gains it in that place.
- [x] Drag a section title to reorder the modules. 
- [x] Each module collapses with a chevron. The chevron keeps a pointer cursor. Which modules are collapsed is stored per workspace.
- [x] Hovering a chat, note, folder, or file shows a `…` menu. The menu floats over the sidebar so the row below does not cover it.

### Module Options

- [x] Every module header has a vertical `…` (module options) button at its right end, after the `+` when the module has one. Favorites has no `+`, so the `…` is its only header control.
- [x] The `…` appears on header hover, like `+`, and stays visible while its menu is open.
- [x] The `…` opens a menu with **Sort** and **Show**. The menu floats over the side bar so the rows below do not cover it.
  - [x] **Sort** offers **Manual** and **Last Edited**.
  - [x] **Show** offers **5**, **10**, **15**, **20**, **50**, and **100** items.
  - [x] The current choice is checked.
  - [x] Choosing an option applies it at once and closes the menu.
- [x] Sort and Show are set per module and remembered per workspace.
- [x] Sort defaults to **Last Edited**; Show defaults to **10** items.
- [x] **Last Edited** sorts each level of a module newest first by the item’s last write. A folder uses its own last write. Items with the same time sort by name.
- [x] **Manual** keeps each level in the order the user sets by ⌥-dragging a row among its siblings. A module with no manual order yet starts from the order it shows when **Manual** is first chosen.
- [x] While a module sorts by **Last Edited**, dragging cannot change the order of its rows. Choosing **Manual** makes them reorderable again.
- [x] The Show limit counts top-level rows. Children of a shown row do not use up the limit.
- [x] Search and the project filter run over every item first; the module then sorts, then applies the Show limit.
- [x] Changing Sort or Show does not collapse or expand the module.

### Show Limit and View All

- [x] When a module has more top-level rows than its Show limit, a **View all** row sits after the last shown row and is not counted in the limit.
- [x] A collapsed module shows no **View all** row.
- [x] Clicking **View all** opens a canvas tab for that module ([Tabs](../003-canvas/product.md#tab-strip)).
- [x] The tab opens, focuses, and reuses an existing tab by the same rules as any other canvas tab.
- [x] The tab is labeled with the module name and lists every item in that module, in the module’s sort order.
- [x] The tab mirrors the project home: a centered canvas with the module icon, name, and a one-line description, followed by the full list in a bordered card that scrolls independently below the fixed header.
- [x] The list header shows the item count and the module’s primary add action (**New note**, **New chat**, or **Add file**/**Add folder**).
- [x] The tab uses the same rows, nesting, row menus, and empty states as the module, presented with roomier rows.
- [x] The tab follows the active project and the side bar search.
- [x] The tab stays open and reopens with the workspace like any other canvas tab.

## Favorites

Favorites is a side bar module, in the same style as Notes, Chat, and Files. Its Sort, Show, and View all behavior is shared with the other modules ([Module Options](#module-options), [Show Limit and View All](#show-limit-and-view-all)).

- [x] A favorited note, chat, file, or folder shows a star after its name in its own module, as a note row does.
  - [x] In **All**, the star sits after the project name.
  - [x] The module’s View all tab shows the star.
- [x] The Favorites module does not repeat the star, because every row there is already a favorite.
- [x] The Favorites module lists favorite notes, chats, files, and folders, in one list.
  - [x] A row shows the item’s icon and its label.
  - [x] Expandable items (folders, notes with subpages, and similar) show a chevron; clicking the chevron expands or collapses its sub-items, just like in the Notes and Files modules.
  - [x] Items that are not expandable show a transparent chevron in the same spot, so every row shares the same indentation.
- [x] Clicking a row opens that note, chat, file, folder, etc.
- [x] With a project selected, Favorites lists the favorites in that project; **All** lists every favorite and each row also shows the item’s project name ([What Each View Shows](../005-projects/product.md#what-each-view-shows)).

## Side Bar Footer

The footer has three buttons: a profile button, a send feedback button and a settings button.

- [x] The profile button: a button showing the open workspace’s emoji, or its initial, and its name. Clicking it opens a menu above that row. The menu lists workspaces, **New workspace**, and **Log out**. It does not show the workspace path or a plan line.
  - [x] **New workspace** asks whether to open a folder that already exists or to create one. 
    - [x] Create asks for a name, an optional emoji, and a parent folder and opens it. 
    - [x] Open uses the native folder picker and remembers the folder.
  - [x] **Log out** closes the active workspace and returns to the [welcome screen](../012-welcome-screen/product.md#welcome-screen).
- [x] Send feedback button: the button is a mail icon in the footer, beside Settings. Its behavior is in [Feedback](../011-feedback/product.md#feedback).
- [x] Settings button: the button is a gear icon in the footer. Its behavior is in [Settings](../010-settings/product.md#settings).
