# Files

The Files module is the workspace library. It holds the files and folders under `files/`, whatever their extension, and those items stay in the workspace library. A file opens in a viewer: a PDF in the PDF reader, every other file in the file preview. Files and folders can be favorites and can belong to a project ([Projects](../005-projects/product.md#projects)). Notes and chats are not created here.

## Side Bar: File Tree

### UI

- [x] The Files module shows the library tree under `files/`. Its top-level rows are the files and folders directly inside `files/`, and a folder opens into its own children, to any depth. It shows the library only: not `notes/`, `chats/`, `projects/`, `.polymatica/`, or the workspace root.
- [x] Every file and folder under `files/` is listed, whatever its extension, except for names that start with `.`.
- [x] The tree follows the shared module sort ([Module Options](../002-sidebar/product.md#module-options)): **Last Edited** sorts each level newest first, and **Manual** keeps the order set by ⌥-dragging rows among their siblings. Folders are not forced before files.
- [x] A folder row shows a chevron (right when collapsed, down when open), a closed or open folder icon, its name, a hover `+`, and a hover `…`.
- [x] A file row shows an empty gap where a folder chevron would sit, an icon, its whole name with the extension, and a hover `…`. A `.pdf` and every other file use their icons from the [Design System](../../design-system.md#components).
- [x] When **All** is selected, any file or folder that belongs to a project shows the project name beside its own name ([Design System](../../design-system.md#typography)). A file inside a folder that belongs to the same project shows no extra name, as in [What Each View Shows](../005-projects/product.md#what-each-view-shows).
- [x] The open file’s row shows the active row state from the [Design System](../../design-system.md#accent-and-interactive-states), and keeps it while its `…` menu is open. A row being dragged shows the drag state from the same section.
- [x] While a file or folder row is dragged, an empty strip appears below the rows. Dragging over a folder row highlights that folder; dragging over the strip or the module's other empty space highlights the library root with the inset ring ([Design System](../../design-system.md#components)).
- [x] An expanded folder with nothing inside shows an italic **Empty folder** row.
- [x] An empty library shows **No files yet**. The search empty state stays **No files found** ([Search](../004-search/product.md#search)).
- [ ] The Files module header has a hover `+` whose menu is **New folder**, a divider, **Add file**, and **Add folder**. The same menu opens on a folder row’s `+` and applies to that folder. There is no **New file**, and no note or chat command.
- [x] The Files module header has a vertical `…` (module options) button at its right end, after `+`. Its Sort, Show, and View all behavior is shared with the other modules ([Module Options](../002-sidebar/product.md#module-options), [Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all)).
- [x] A favorited file or folder row shows a star after its name ([Favorites](../002-sidebar/product.md#favorites)). A row that is not a favorite shows no star.

Row Menu (`…`):
- [x] The row `…` menu has
  - [x] **Rename**
  - [x] **Add to favorites** or **Remove from favorites**; see [Favorites](../002-sidebar/product.md#favorites)
  - [x] **Add to project** or **Remove from project**
  - [x] **Copy path**
  - [x] **Delete**
  - [x] **Reveal in Finder**
  - [x] There is no Duplicate and no color list.
- [x] Right-clicking a file or folder row in the side bar opens the row menu.

### UX

- [x] Open a file: clicking a file row opens it in a viewer tab ([Tabs](../003-canvas/product.md#tab-strip)). A file already open is selected in its existing tab. Clicking a folder row, or its chevron, expands or collapses it. A folder never opens a tab.
- [x] Folders start collapsed. Folders left open come back open when the workspace opens again.
- [x] Create a folder: **New folder**, from the module header or a folder row, creates a folder at that location. The parent folder expands, and the new folder’s name sits in the rename field with the text selected.
- [ ] Add from Finder: dragging one or more files or folders from Finder over the Files module highlights the target folder, or the library root when the pointer is not over a folder row. Dropping copies them there.
- [x] **Add file** opens the native picker, allows more than one file, and copies the selection into the module root or the chosen folder. **Add folder** copies a folder and everything inside it. Adding a file or folder never opens it.
- [x] Rename: the field shows the whole name, extension included, with the text selected. Enter or leaving the field saves; Escape cancels; a blank name is ignored. The row, any open tab, and the stored favorite stay in step ([Tabs](../003-canvas/product.md#tab-strip)).
- [x] Naming Rules:
  - [x] A new folder is `New Folder 1`, then `New Folder 2`.
  - [x] An added file or folder whose name is already used in that folder gets the next numeric suffix: `{name} 2.ext` or `{name} 2`.
  - [x] A file renamed to a used name becomes `{name} 2.ext`.
  - [ ] A folder renamed to a used name becomes `{name} 2`. A dot in a folder name is not an extension, so `v1.2` becomes `v1.2 2`.
- [ ] Delete asks first. A file asks `Delete “{name}”? This removes the file from your workspace.` A folder asks `Delete “{name}”? This removes the folder and everything inside it.` **Delete** removes it; **Cancel** keeps it. Deleting a folder closes every open tab on it or anything inside it and drops its favorite and project entries.
- [x] **Add to favorites** / **Remove from favorites** works on a file and on a folder. **Copy path** copies the workspace-relative path (`files/…`).
- [x] **Add to project** lists the projects, checks the current one, and says **No projects yet** when there are none. **Remove from project** appears when the item belongs to one.
- [x] A new folder or an added item takes its project from [Projects](../005-projects/product.md#projects).
- [x] Drag a file row into a chat to attach it as a chip, or onto an open note to insert a link. A folder row does not do that.
- [x] Move into a folder: drag a file or folder row in the Files module onto a folder row to move it into that folder. Dropping on the module’s empty space moves it into the library root. This is a plain drag; ⌥-drag keeps its manual-reorder meaning.
  - [x] A drop on a file row, or on the folder that already holds the item, changes nothing.
  - [x] A folder cannot be moved into itself or into one of its own descendants; such a drop changes nothing.
  - [x] A move changes the item’s location on disk.
  - [x] The destination folder expands so the moved item is shown.
  - [x] A moved item keeps its name unless the destination folder already uses that name; then it takes the next numeric suffix from Naming Rules above.
  - [x] A moved item keeps its project membership and favorite ([Favorites](../002-sidebar/product.md#favorites), [Projects](../005-projects/product.md#membership)).
  - [x] Any open tab on a moved item follows it to the new path, and a note link to it still resolves ([Tabs](../003-canvas/product.md#tab-strip)).
- [x] With the Files module sorted by **Manual**, ⌥-drag a file or folder row to reorder it among its siblings. While sorted by **Last Edited**, a drag cannot change the order; choose **Manual** first ([Module Options](../002-sidebar/product.md#module-options)).
- [x] A PDF saved from a chat’s document card lands in the chosen folder under `files/` and appears in the tree without a reload; it opens in the PDF reader like any other library PDF ([AI Chat UX](../007-ai-chat/product.md#ux)).
- [x] Search and the project switcher filter the tree itself; [Search](../004-search/product.md#search) and [Projects](../005-projects/product.md#projects) own those rules.

## Canvas: File Viewer

### UI

- [x] A library file opens in a tab labeled with its whole name, extension included. 

- [x] File preview header:
  - [x] The preview and the PDF reader sit on the canvas, and each header is a top bar under the tab strip ([Design System](../../design-system.md#surfaces)).
  - [x] The file preview header shows the file name, then its full local path. At the right, a favorite star sits immediately left of the **Add to chat** pill ([Design System](../../design-system.md#surfaces)). The star adds the file to favorites or removes it; hovering it says **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/product.md#favorites)).
  - [x] **Add to chat** is the same pill as on a note header ([Notes](../006-notes/product.md#notes)). It attaches this file to the [AI sidebar](../013-ai-sidebar/product.md) chat as a file card ([AI Chat UI](../007-ai-chat/product.md#ui)); a PDF attaches the whole PDF, the same as ⌘L with nothing selected. The button is disabled in the PDF reader until the PDF has loaded.

- [x] File preview body:
  - [x] The preview is read-only.
  - [x] An image shows inline, scaled to the pane width. 
  - [x] A text file, including Markdown and JSON, shows as raw monospace text with no rendering: line breaks and indentation are kept, and a long line wraps inside the pane instead of scrolling sideways.
  - [x] The type comes from the file’s extension, matched without case. [Files Implementation](./tech.md#files-implementation) owns the extension lists and the size ceilings.
  - [x] A file the preview does not support — an unsupported type, or an image or text file over its size ceiling ([Files Implementation](./tech.md#files-implementation)) — shows no content and reads **This file is stored in the project folder. Open it in Finder to view it with another app.**

### UX

- [x] Scrolling:
  - [x] A file tab keeps its own scroll position. When the user scrolls a file in a tab (a PDF, or another preview with a scroll container), opens another item, and comes back, the viewer restores the offset it had. A PDF restores its page anchor (the page and the offset within that page), so a zoom change or a pane resize keeps the reader in the same place. Each open tab keeps its own position, so the same file open in the left and right panes can sit at two places at once.
  - [x] The last active offset is remembered per file: closing the tab keeps it, and opening that file again returns the viewer to that offset.

- [x] Zoom in and out:
  - [x] Pinch to zoom: pinching with two fingers on a Mac trackpad over an open file zooms the viewer continuously with the gesture; the toolbar buttons are not involved.
  - [x] A zoom never flashes: the toolbar buttons and a pinch both keep the current page stretched on screen until the page drawn at the new scale replaces it, so the reader never sees a blank or white page. A selection made just after a zoom matches what is on screen.
