# Side Bar Implementation

How the side bar is built. Behavior is in [Requirements](./product.md); the shell frame that sizes and toggles it is in [App Shell](../001-app-shell/tech.md); glass values are in [Design System](../../design-system.md#implementation). Search and project behavior live in their own notes ([Search](../004-search/tech.md), [Projects](../005-projects/tech.md)).

## Component Map

- [x] `FileSidebar` (`src/components/FileSidebar.tsx`) renders the whole `<aside>`: search field, project switcher, module list, and footer. It also owns transient UI state — open row menu, module options menu, inline rename, drag/drop, and add-menu position — and reads each module’s Sort and Show from `sidebar.moduleOptions`.
- [x] `SidebarViewAll` (new) renders a `view:<moduleId>` canvas tab. It reuses the module’s row renderers and receives the full project- and search-filtered list, without the Show limit.
- [x] `ModuleOptionsMenu` (new) renders the header `…` menu: a Sort submenu and a Show submenu with the current value checked. It commits `sidebar.moduleOptions` through `onUpdateSidebar`.
- [x] `NotesTree` (`src/components/NotesTree.tsx`) renders the note hierarchy inside the Notes module, including nesting and note drag/drop.
- [x] `ProjectSwitcher` (`src/components/ProjectSwitcher.tsx`) renders the All/project selector under search.
- [x] `UserNameDropdown`, `WorkspaceMark`, `FloatingRowMenu`, `InlineRenameInput`, and `AnchoredEmojiPicker` are local to `FileSidebar.tsx`.
- [x] `App` (`src/App.tsx`) owns shell state: `sidebarOpen`, `sidebarWidth`, `modulesCollapsed`, `expandedFolders`, and `searchQuery`. It passes them down as controlled props and handles resize, file opening, favorites, and metadata commits.
- [x] Shared sidebar types and normalization live in `shared/types.ts` (`SidebarConfig`, `SidebarModuleId`, `WorkstationState`, `normalizeSidebarConfig`, `mergeModuleOrder`, `sidebarFavoritePaths`).

## Persistence

- [x] **Module order** is stored as `sidebar.moduleOrder` in `.polymatica/workspace.json`. `FileSidebar` commits through `onUpdateSidebar`, which calls `App`'s `updateSidebarConfig` and `commitWorkspaceMetadata`.
- [x] **Favorites** are workspace-relative paths stored as `sidebar.favorites`. `sidebarFavoritePaths` merges that list with the legacy `notes.favorites` list, so older note favorites still render. Toggling writes both lists through `normalizeSidebarConfig`.
- [x] **Module Sort and Show** are stored as `sidebar.moduleOptions`, keyed by module: `{ sort: 'lastEdited' | 'manual'; show: number }`. A missing entry defaults to `{ sort: 'lastEdited', show: 10 }`; `normalizeSidebarConfig` drops an unknown module, sort, or show value and fills the default.
- [x] **Manual order** uses existing storage where it exists: notes use front-matter `order`, and Favorites use the order of `sidebar.favorites`. Chat and Files store workspace-relative path order in `sidebar.manualOrder.chat` and `sidebar.manualOrder.files`. A stored path that no longer matches a live row is ignored when sorting.
- [x] **View-all tabs** use the token `view:<moduleId>` and persist through the same workstation tab tokens as `project:<folder>`.
- [x] Opening a workspace guarantees `.polymatica/workspace.json` exists. `ProjectStore.openProject` writes it from the legacy `.daedalus/workspace.json` when present, or from `defaultWorkspaceMetadata()`; without that file, favorites and the other sidebar commits have nowhere to persist.
- [x] **Open state, width, collapsed modules, and expanded folders** are part of `WorkstationState` (`sidebarOpen`, `sidebarWidth`, `modulesCollapsed`, `expandedFolders`), not `sidebar.*`. `App` captures them into the session and sends them via `window.polymatica.rememberWorkstation`, so the open state and width are stored on the workspace session in `.polymatica/workspace.json`.
- [x] The Electron main process keeps the latest session in `rememberedWorkstation`, debounces writes to `.polymatica/workspace.json` by 400 ms, and flushes before a workspace switch, window close, or quit. It also merges the session into renderer metadata writes so a metadata save cannot drop it.
- [x] `normalizeSidebarConfig` and `mergeModuleOrder` guarantee each of the four modules appears exactly once. An unknown or missing id is inserted at its default position; a saved order missing Favorites gains it in place.
- [x] Earlier installs kept order and collapse state in `localStorage` (`notchai.sidebar.moduleOrder`, `notchai.sidebar.moduleCollapsed`). `FileSidebar` reads those keys once when `workspace.json` has no module order, then seeds the workspace file and lets it win.

## Rendering and Data Flow

- [x] The panel is a `liquid-glass-panel` `<aside>` with `width` and `paddingTop: contentTopInset` (`46` from `App`, reserving space for the floating window controls). Its layout is search, `ProjectSwitcher`, a `flex-1 overflow-y-auto no-scrollbar` module list, and a fixed footer. `no-scrollbar` (`index.css`) sets `scrollbar-width: none` and hides the WebKit scrollbar, so the list still scrolls but the side bar never draws a scroll bar.
- [x] `MODULE_META` holds the label, icon, one-line description, and section heading (`allLabel`) for `favorites`, `notes`, `chat`, and `files`. Default order is `['favorites', 'notes', 'chat', 'files']`.
- [x] Each module renders a header from `renderModuleHeader` and conditionally its rows when not collapsed. The content branches are `entriesIn(FILES_FOLDER)` for Files, `favoriteItems` for Favorites, `NotesTree` for Notes, and `chatFiles` for Chat.
- [x] Row data comes from the `files` prop. `isSidebarNote` and `isSidebarChat` select eligible rows; `matchesProjectFilter` applies the active project.
- [x] A row shows a star after its label when the item is favorited: `NotesTree` for Notes, `renderModuleItemRow` for Chat, and `renderProjectEntry` for Files (the last two in `sidebarRows.tsx`). `renderFavoriteRow` does not, because every row in Favorites is already a favorite. The view-all pane reuses these renderers, so it shows the star too.
- [x] For each module, `FileSidebar` builds the full project- and search-filtered set, sorts each level, then slices top-level rows to the Show limit. Expanded children render under a shown row and do not count. The **View all** row is appended when the full top-level count is greater than the limit.
- [x] Sorting is per module: Notes, Files, and the expanded children inside Favorites sort siblings at each level; Chat and Favorites’ top-level favorite rows sort as one list. **Last Edited** compares `updatedAtMs` newest first, then the label. **Manual** uses the stored order; a favorite’s expanded children use their own module’s manual order.
- [x] The view-all pane receives the full sorted set and renders it without the Show limit, under a module header and item count that mirror the project home. It shares the module’s row renderers, nesting, row menus, project filter, and search filter; each row renderer switches to a roomier `viewAll` presentation (40 px rows, larger glyphs, no inset rounding). The header stays fixed and the list card gets its own `overflow-y-auto` scroll region so only the items scroll.
- [x] Search is a controlled input bound to `App`'s `searchQuery`. Chat and note rows filter by case-insensitive name match; Files matches folder names and descendants; Favorites matches the displayed label. `⌘K` focuses the field.
- [x] A favorite path resolves to a live file through `projectPathOf`. Missing or ineligible paths are dropped from the rendered list. Clicking a favorite folder expands the Files module and reveals that folder.
- [x] Favorites rows show an expand chevron. Folder rows toggle through `expandedFolders`, note rows through `notesExpanded`/`onToggleNoteExpanded`, so the same expansion state is shared with the Files and Notes modules. A note with subpages renders its children from a `buildNoteForest(noteFiles)` index; a folder renders `entriesIn(path)`. Rows without children keep an invisible chevron for aligned indentation. Nested rows indent by `8 + depth * 14` px (`12 + depth * 16` in view-all), matching `NotesTree`.
- [x] The footer renders the workspace/profile menu, **Send feedback**, and Settings. The profile menu lists workspaces, **New workspace**, and **Log out**, and commits workspace metadata through `onCommitMetadata`.

## Interactions

- [x] **Collapse:** clicking a module header toggles `collapsedModules`; the chevron follows the state. `App` restores saved values with `collapsedFromSession`, falling back to the legacy `localStorage` value on first run.
- [x] **Module reorder:** each header is an HTML5 draggable operating on `text/plain`. `dropEdgeForPointer` chooses before/after from the pointer's half of the target section. `ArrowUp`/`ArrowDown` on the focused handle performs the same reorder for keyboard users. `reorderVisibleModules` keeps a hidden Files module in its saved slot.
- [x] **Resize:** `App` clamps the width to 200–440 px while dragging and resets to 240 px on double-click. Both the floating header and the `<aside>` render a `cursor-col-resize` handle, and both call the same `onResizeStart`/`onResizeReset`.
- [x] **Row menus:** hovering a row reveals `…`. Right-clicking a note, chat, file, or folder row — including that same row in Favorites — opens that `…` menu (`rowContextMenu` in [`sidebarActions.tsx`](../../../src/components/sidebar/sidebarActions.tsx), anchored on the row’s `[data-row-actions]` button). A rename field keeps the native text menu. The menu is a `FloatingRowMenu` portaled to `document.body` with `position: fixed` and `z-index: 80`, so it floats over following rows. It closes on outside click, Escape, scroll, or resize. File and folder rows in the Files module use the inline menu on the row.
- [x] **Row actions:** menu items include Rename, Duplicate, favorite/unfavorite, Copy path, Open in new split pane, Add to project, and Delete. Folder and project menus add their own create/import actions. Renaming uses an inline input; notes and chats hide their file extension.
- [x] **Item drag:** note, chat, and file rows are draggable into the canvas. `beginItemDrag` serializes a chat attachment payload into `CHAT_DROP_MIME` and a `text/plain` fallback; the `…` button is excluded so it can still open the menu. ⌥ is reserved for manual reorder.
- [x] **Files move drag:** a Files row also carries a library-move payload (`LIBRARY_MOVE_MIME`, the item id), and a Files folder row accepts it in `onDragOver`/`onDrop` and calls `onMoveFile(fileId, folderPath)` ([Files Implementation](../008-files/tech.md#files-implementation)). Folder rows are draggable for that move even when Files sorts by **Last Edited**.
- [x] **Module options:** the header `…` opens a menu anchored to the button. **Sort** and **Show** open submenus with a check on the current value; choosing one commits `sidebar.moduleOptions` through `onUpdateSidebar` and closes the menu. It closes on outside click, Escape, scroll, or resize.
- [x] **Manual reorder:** ⌥-drag on a row in a **Manual** module inserts it before or after the drop target among its siblings and writes that module’s manual order. It is inert under **Last Edited**. Plain drag still nests notes and attaches chat, file, and favorite rows to the canvas or a chat.
- [x] **Files move drop:** a plain drag over a Files folder row takes priority over the canvas attachment, so dropping there moves the item into that folder instead of attaching it. ⌥-drag keeps its manual-reorder meaning.
- [x] **View all:** the **View all** row calls `onOpenViewAll(moduleId)`; `App` opens or focuses the `view:<moduleId>` token in the active pane. The pane header offers the module’s primary add action and reflects the active project and search.
- [x] **Add menu:** the Files header's `+` opens a portaled add menu (`New file`, `New folder`, `Add file`, `Add folder`), positioned to stay inside the viewport and closed on outside click, Escape, resize, or list scroll.
- [x] **Active row:** `activeFileId` highlights the open note/chat/file. Draft rows scroll into view when the active id changes.

## Verification

- `npm --prefix app run build` type-checks the renderer and shared types and emits the Vite bundle.
- `npm --prefix app run electron:dev` opens a window where collapsing, reordering, resizing, searching, opening rows, and toggling favorites persist across a workspace switch and app restart.
- In the same window, set each module to **Manual** and **Last Edited**, change Show, change row order under Manual, confirm Last Edited blocks reordering, and open **View all** for each module to check the full list, project filter, and search.
- There is no automated sidebar test suite; verify the interactions above manually in the Electron window.
