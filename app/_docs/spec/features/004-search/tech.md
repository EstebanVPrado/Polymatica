# Search Implementation

How the sidebar filter is built. Behavior is in [Requirements](./product.md); the sidebar that owns the field and the four lists is in [Side Bar](../002-sidebar/tech.md); project membership is in [Projects](../005-projects/tech.md).

## State and Field

- [x] `App` owns the query as `searchQuery` (`useState('')`) and passes it to `FileSidebar` as a controlled `searchQuery` prop with `onSearchChange`. It does not persist across a workspace switch: `enterProject` calls `setSearchQuery('')` after loading the workspace and does not read it back from disk.
- [x] The field lives at the top of the sidebar panel, so it is absent while the side bar is closed. The wrapper focuses the input on click, and a `keydown` listener focuses it on `⌘K` / `Ctrl+K` and prevents the browser shortcut.
- [x] The input is controlled: its value comes from the `searchQuery` prop and typing calls `onSearchChange`, so every list re-filters from the same query. An empty query short-circuits each filter and restores the stored rows.
- [x] The placeholder is **Search or ask** and the field shows a `⌘K` badge.

## What Each Module Filters

- [x] **Chats:** `chatFiles` keeps chats that pass `isSidebarChat`, `matchesQuery` (case-insensitive substring of the file name), and `matchesProjectFilter`. A non-matching chat is dropped from the list.
- [x] **Notes:** `noteFiles` is built with `isSidebarNote` and `matchesProjectFilter`, then passed to `NotesTree`. `NotesTree.filterForest` walks the tree and keeps a note when `noteDisplayTitle` matches or any child survives; a matching parent with no matching children is kept with its children removed. A branch that matches nowhere is hidden.
- [x] **Notes while searching:** `NotesTree` force-expands every visible branch (`expanded` includes `Boolean(searchQuery)`), so a matching child under a collapsed parent is shown. Outside a search the stored `expandedPaths` and companion folder state decide.
- [x] **Files:** `entriesIn(parent)` filters with `isProjectEntry`, `libraryVisible` (project membership), and `entryMatchesSearch`. `entryMatchesSearch` keeps a folder when its own name matches or when any descendant under its path matches. `renderProjectEntry` auto-expands a folder that matched only through a descendant; a folder that matched by name but has no matching children renders **Empty folder**.
- [x] **Favorites:** `favoriteItems` resolves each stored relative path to a live file, drops drafts and ineligible records, applies `favoriteMatchesProject`, and then filters by `favoriteQuery` against `favoriteLabel` (note title, chat label, or file/folder name). Duplicate paths and missing files are skipped.
- [x] The query is matched only against the displayed name. Note bodies, chat messages, and file contents are never searched; no index or disk read is performed.
- [x] The active project still applies. `matchesProjectFilter` handles notes, chats, files, and folders; `noteMatchesProjectFilter` keeps an ancestor note when a descendant belongs to the project; `libraryVisible` keeps a folder when a tagged descendant is inside it. With **All** selected no project filter runs.
- [x] Filtering runs before the module sorts and applies its Show limit. The **View all** pane receives the full matching list, sorted the same way, without the limit.

## Empty States

- [x] The empty labels are per module: **No notes found**, **No chats found**, **No favorites found**, and **No files found**. `NotesTree` renders its own **No notes found** when the filtered forest is empty.
- [x] The Files module distinguishes an empty library from a failed search: `libraryIsEmpty` checks whether `files/` has any entry at all, and the label is **No files yet** when it does not and **No files found** when the query hides everything.
- [x] A collapsed module stays collapsed while filtering; the module header and chevron are independent of the query. Opening the module shows its filtered rows.

## Interaction

- [x] Opening a result goes through the same `onOpenFile` path as a normal row, so the query stays in the field and the lists stay filtered. Clearing the field restores the unfiltered lists and the saved collapse/expand state.
- [x] The filter is O(files) per keystroke over the in-memory `WorkspaceFile[]`; there is no debounce, worker, or persisted search history.

## Verification

- Run `npm --prefix app run build`: the renderer and shared types compile.
- In the Electron window, type a note title, a chat title, a file name, and a favorite label; confirm each module narrows in place, parent notes and folders stay when a child matches, the empty labels appear, and clearing the field restores the rows and stored collapse state.
- With Show set to 5, type a query that matches more than five rows in a module; confirm the module shows five rows plus **View all**, and the view-all tab shows every match.
- There is no automated search test; verify the four modules and `⌘K` manually.
