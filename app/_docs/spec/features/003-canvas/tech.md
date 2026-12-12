# Tabs Implementation

How the canvas tab strip and the editor-pane model are built. Behavior is in [Requirements](./product.md); the frame that hosts the canvas is in [App Shell](../001-app-shell/tech.md); the entity surfaces a tab can show have their own notes ([Notes](../006-notes/tech.md), [AI Chat](../007-ai-chat/tech.md), [Files](../008-files/tech.md), [PDF Viewer](../009-pdf-viewer/tech.md), [Projects](../005-projects/tech.md)).

## Layout Model

- [x] `WorkspaceLayout` in `App.tsx` is `{ main: EditorPane; split: EditorPane | null; focused: 'main' | 'split' }`, and `EditorPane` is `{ tabs: string[]; activeTabId: string }`. Tab order in `tabs` is the strip order.
- [x] A tab id is one of four things: a workspace file id, a launcher id `__new__:<n>` (`NEW_TAB_PREFIX`), a project home id `project:<folder>` (`USER_PROJECT_TAB_PREFIX` in `shared/types.ts`), or a side bar module view-all id `view:<moduleId>`. The workspace home is not a tab; it is what the main pane renders when it has no tabs and there is no split.
- [x] A side bar module view-all tab id is `view:<moduleId>`. It lists every item in that module ([Side Bar Implementation](../002-sidebar/tech.md#rendering-and-data-flow)).
- [x] The workstation holds at most two panes. `splitEditorLayout` duplicates the active tab into a new right pane, and `Split Editor` and `⌘\` call it. Nothing creates a third pane.
- [x] `main` is the left pane and the only pane while `split` is null. `focused` is set by pressing a pane (`renderEditorGroup` and the split pane handlers call `setLayout`), and it decides which pane an unqualified open lands in.
- [x] An empty split pane collapses. `splitEditorLayout` can split even a single-tab pane by duplicating that tab; the drag-to-right-edge route and the drop zone need at least two tabs in `main` and no existing split.

## Opening an Item

- [x] `openFileInLayout(layout, fileId, pane?)` is the one placement rule. A named pane (`main` or `split`) wins. Otherwise an item already open in the focused pane comes back there; then an item open in either pane comes back to that pane. Anything else takes over the active tab of the focused pane.
- [x] `paneOpeningFile` implements the take-over: an item already in the pane only becomes active; a new item replaces the tab at the current active index, so the strip keeps its positions and the replaced file's tab closes. An empty pane, or a stale active id, appends instead.
- [x] `showFileInPane` applies `paneOpeningFile` and focuses that pane. `handleOpenFile` is the sidebar and internal-open entry point; `handleOpenProjectTab` opens `project:<folder>` through the same function.
- [x] The New Tab launcher is replaced in place: `replaceLauncher` opens the created or picked item into the pane that held the launcher, then closes the launcher tab.
- [x] Explicit split controls bypass the take-over rule and add their own tab: `openNoteInSplitLayout` (right pane), `splitOffTab` (drag to the right edge), `openNoteBesideLayout` (chat stays left, note opens right), and `openChatBesideLayout` / `placeSourceLeftAndChatRight` (source left, chat right). `splitOffTab` refuses when the single pane has fewer than two tabs.

## Tab Strip and History

- [x] `renderTabStrip(paneKey)` renders each pane's strip as `role="tablist"` with `data-tab-strip`, `data-tab-count`, and per-tab `data-tab-id`, `data-tab-pane`, and `data-tab-index` hooks.
- [x] The tab band's action buttons share one set of classes: `m-0.5 flex h-8 w-8 items-center justify-center rounded-lg` with a centered icon and the white hover. `renderTabStrip` renders **New Tab**; the shell renders **Split Editor** only while `layout.split` is null and the AI sidebar toggle at the far right ([AI Sidebar](../013-ai-sidebar/tech.md#floating-panel)). Each button sits directly in an `items-stretch` row so its `m-0.5` top margin gives all three the same top edge (2 px in the 40 px band); do not wrap one in `items-center`, which centers it 2 px lower than its peers.
- [x] A tab shows the launcher **New Tab** plus icon, a project home's emoji or folder glyph and project name, a note's `noteDisplayTitle`, a chat's `chatTabLabel`, or a file's own icon and name. A tab whose file is gone, or whose project is no longer in the snapshot, renders nothing rather than read a missing record.
- [x] A view-all tab shows the module name.
- [x] The close button is `data-tab-close`, hidden until hover unless the tab is active. Middle-click on a tab also closes it. `handleCloseTab` routes to `closeFileInLayout`.
- [x] `closeFileInLayout` removes the tab by id. Closing the last tab in the split pane drops the split and focuses `main`; closing the last tab in `main` while split remains promotes the split pane to `main`; closing the only tab leaves `main` empty, which shows the workspace home.
- [x] The **+** button and `⌘T` add a launcher tab to the focused pane (`openNewTab` / `openFocusedLauncher`). `⌘W` closes the focused pane's active tab (`closeFocusedTab`).
- [x] `renderHistoryNav` draws the previous/next arrows at the start of each strip. They move the pane's `activeTabId` by index in `tabs`; they are not a browser-style back/forward history, and they disable at the ends.
- [x] Each strip keeps its own highlight state: the focused pane's active tab renders stronger, a pane that is not focused renders its active tab muted.

## Split Pane

- [x] `renderMainWorkspace` computes `splitOpen` from whether the right pane has a resolvable file, launcher, or project tab, and sizes the left pane with `splitLeftRatio`.
- [x] The horizontal divider between panes and the matching divider in the tab band start a drag that sets `isResizingSplit`; the mousemove handler computes the ratio against the canvas area (gutter, library sidebar, the open AI sidebar, and the gaps between panels removed) and clamps it to `0.28`–`0.72`.
- [x] The ratio defaults to `0.52` (`DEFAULT_SPLIT_LEFT_RATIO`) and is saved as `splitRatio` in the workstation session.

## Tab Drag and Drop

- [x] A tab is HTML5-draggable only when a split exists or its pane has more than one tab. The drag starts on the tab row (`onTabDragStart`) and ignores the close button; it sets a `text/plain` payload and a drag image.
- [x] While a drag is live, `onTabDragStart` listens on `window` for `dragover` and `drop` in the capture phase. `locateTabDrop` resolves the pointer to a `tab` index (before/after by the tab's midpoint), a `pane` end, or the `new-pane` right-edge zone (`SPLIT_EDGE_PX = 144`).
- [x] `applyTabDrop` calls `moveTabInLayout` for a tab or pane target and `splitOffTab` for the right-edge target. `placeTab` removes and reinserts the id, `dropIndexForMove` ignores same-pane drops onto the tab or the gap after it, and `paneWithoutFile` collapses a source pane that loses its last tab.
- [x] A click that follows a drag is suppressed with `suppressTabClickRef` so a drop does not also change the active tab. Drag end or a completed drop clears the drag state, the body cursor, and the window listeners.

## Pane Content

- [x] `renderPaneContent` maps a tab to its surface: `.env` and workspace metadata to `EnvFileEditor`; `.pdf` to `PdfViewer`; any other library file to `ProjectFilePreview`; a note to `BlockNoteEditor`; a chat (and a draft chat) to `AIChatScreen`. A folder has no pane body of its own.
- [x] `renderProjectPane` resolves `project:<folder>` against `userProjects(files)` and renders `ProjectHome` with open, create-note, create-chat, import, rename, emoji, description, and delete callbacks.
- [x] `renderViewAllPane` resolves `view:<moduleId>` and renders `SidebarViewAll`, which receives the full project- and search-filtered module list without the Show limit.
- [x] `renderMainWorkspace` shows the workspace home when `main` has no tabs and there is no split. The home is an `AIChatScreen` backed by a synthetic `homeFile` (`HOME_CHAT_ID`, `__home__`) whose model, chat mode, and document sources live in `App` state; the first send creates a real chat through `handleBeginChatFromHome` and focuses it.
- [x] `NewTabLauncher` renders the Note, Chat, and PDF cards. Note creates and saves an empty note at once; Chat creates a draft; PDF opens the workspace's only PDF directly, lists the PDFs when there are several, and offers **Add PDF…**, which imports into `files/` under the active project and opens the new file. A draft or created item replaces the launcher tab.
- [x] A tab's viewer remembers where it sat. `fileViewTabKey(pane, fileId)` names the tab position; `savedFileViewPosition` prefers that tab's own position and falls back to the file's last position. PDFs store a page anchor (`{ kind: 'page', page, ratio }`) and other previews a pixel offset. `retainFileViewPositions` drops closed tabs' positions while keeping the file's last one, capped at 300 files.

## Session Restoration

- [x] `captureWorkstation` serializes both panes with `paneToSession`. A tab is stored as its workspace-relative path, `__launcher__` for a launcher, `project:<folder>` for a project home, or `view:<moduleId>` for a side bar module view-all list; a draft tab is not stored (`tabToken` returns null). `activeIndex` follows the active id, or the last remaining tab when that id was not storable.
- [x] A module view-all tab is stored as `view:<moduleId>`, like a project home token.
- [x] The snapshot also carries `sidebarOpen`, `sidebarWidth`, `splitRatio`, `focused`, `modulesCollapsed`, and `expandedFolders`. A `useLayoutEffect` sends a changed snapshot through `window.polymatica.rememberWorkstation`; the main process debounces and flushes it as described in [App Shell](../001-app-shell/tech.md#session-continuity).
- [x] `enterProject` restores the panes with `layoutFromSession`. `resolveSessionToken` maps each stored token back to a live file id (dropping files that no longer exist), and a saved empty pane means the home. If only the split pane survives, it becomes `main`. When there is no session, `legacyOpenLayout` opens the Welcome note, the first note, or the first chat. A workspace with `homePending` starts empty so the home chat shows.
- [x] `layoutRef` mirrors the latest layout for callbacks that must read it synchronously (chat injection, retargeting, shortcut handlers), and `setLayout` updates both the state and the ref.

## Renaming, Reordering, and Deletion

- [x] A rename keeps every open tab in step: `retargetOpenFile` rewrites both panes through `replaceFileId`, so the id change swaps in place and keeps the tab's position.
- [x] A delete closes every tab on the item through `closeTabs`/`closeFileInLayout`, which also collapses an emptied split. A project delete closes its home tab `project:<folder>` and every tab inside the deleted tree.
- [x] Closing a draft tab retires the draft (`retiredDrafts`) unless it is still referenced by a subpage link; `commitFiles` filters retired drafts out of the library.
- [x] A tab click selects the tab in its own pane and focuses that pane (`selectPaneTab`); it never reorders or reopens the item.

## Verification

- Run `npm --prefix app run build`: the renderer, main, preload, and shared types compile.
- Run `npm --prefix app run electron:dev`: opening an item takes over the active tab, an already-open item returns to its tab, split and drag-to-edge create a right pane, closing the last split tab collapses it, and a restart restores tabs, order, active tab, split, and the reader's PDF page.
- The tab strip has no automated test; verify the take-over, history arrows, drag reorder, split behavior, and that the tab-band action buttons share one icon-button box in the Electron window.
