# Files

The Files module is the workspace library. It holds the files and folders under `files/`, whatever their extension, and those items stay in the workspace library. A file opens in a viewer: a PDF in the PDF reader, every other file in the file preview. Files and folders can be favorites and can belong to a project ([Projects](../005-projects/product.md#projects)). Notes and chats are not created here.

## Side Bar: File Tree

### UI

- [x] The Files module shows the library tree under `files/`. Its top-level rows are the files and folders directly inside `files/`, and a folder opens into its own children, to any depth. It shows the library only: not `notes/`, `chats/`, `projects/`, `.polymatica/`, or the workspace root.
- [x] Every file and folder under `files/` is listed, whatever its extension, except for names that start with `.`.
- [x] At every level, folders come first, then files, each sorted by name.
- [x] A folder row shows a chevron (right when collapsed, down when open), a closed or open folder icon, its name, a hover `+`, and a hover `…`.
- [x] A file row shows an empty gap where a folder chevron would sit, an icon, its whole name with the extension, and a hover `…`. A `.pdf` uses a filled page icon; every other file uses the page icon.
- [x] When **All** is selected and the file or folder belongs to a project, the project name sits in small type beside its name. A file inside a folder that already carries that same project shows no extra name, as in [What Each View Shows](../005-projects/product.md#what-each-view-shows).
- [x] The open file’s row is filled. A row stays filled while its `…` menu is open. A row being dragged is at 40% opacity.
- [x] An expanded folder with nothing inside shows an italic **Empty folder** row.
- [x] An empty library shows **No files yet**. The search empty state stays **No files found** ([Search](../004-search/product.md#search)).
- [ ] The Files module header has a hover `+` whose menu is **New folder**, a divider, **Add file**, and **Add folder**. There is no **New file**.
- [ ] A folder row’s `+` opens the same three commands for that folder. It offers no note or chat commands.
- [x] The row `…` menu is **Rename**, **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/product.md#favorites)), **Add to project** (with its project list, or **No projects yet**) or **Remove from project**, **Copy path**, and **Delete**. There is no Duplicate and no color list.
- [x] Files rows show no star. A favorite file or folder is marked in the Favorites module ([Favorites](../002-sidebar/product.md#favorites)).

### UX

- [x] Open a file: clicking a file row opens it in a viewer tab ([Tabs](../003-canvas/product.md#tab-strip)). A file already open is selected in its existing tab. Clicking a folder row, or its chevron, expands or collapses it. A folder never opens a tab.
- [x] Folders start collapsed. Folders left open come back open when the workspace opens again.
- [x] Create a folder: **New folder**, from the module header or a folder row, creates `New Folder 1`, then `New Folder 2`, in that place. The parent opens, and the new folder’s name sits in the rename field with the text selected.
- [ ] Add from Finder: dragging one or more files or folders from Finder over the Files module highlights the target folder, or the library root when the pointer is not over a folder row. Dropping copies them there. A dropped item takes the project rule in [Projects](../005-projects/product.md#projects), and nothing opens.
- [x] **Add file** opens the native picker, allows more than one file, and copies the selection into the module root or the chosen folder. **Add folder** copies a folder and everything inside it. Neither opens a tab.
- [x] An added file or folder whose name is already used in that folder is saved with the next numeric suffix: `{name} 2.ext` or `{name} 2`.
- [x] Rename: the field shows the whole name, extension included, with the text selected. Enter or leaving the field saves; Escape cancels; a blank name is ignored. The row, any open tab, and the stored favorite stay in step ([Tabs](../003-canvas/product.md#tab-strip)).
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
- [x] A new folder or an added item takes its project from [Projects](../005-projects/product.md#projects).
- [x] Drag a file row into a chat to attach it as a chip, or onto an open note to insert a link. Folder rows do not drag. A file or folder cannot be moved to another folder by dragging.
- [x] A PDF saved from a chat’s document card lands in the chosen folder under `files/` and appears in the tree without a reload; it opens in the PDF reader like any other library PDF ([AI Chat UX](../007-ai-chat/product.md#ux)).
- [x] Search and the project switcher filter the tree in place; [Search](../004-search/product.md#search) and [Projects](../005-projects/product.md#projects) own those rules.

## Canvas: File Viewer

### UI

- [x] A library file opens in a tab labeled with its whole name, extension included. 

- [x] File preview header:
  - [x] The preview and the PDF reader sit on the canvas glass ([App Style](../../design-system.md#app-style)), and each header is a glass chrome bar under the tab strip.
  - [x] The file preview header shows the file name, then its full local path, then the favorite star immediately left of the raised glass **Add to chat** pill at the right. The star adds the file to favorites or removes it; hovering it says **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/product.md#favorites)).
  - [x] **Add to chat** is the same raised glass pill as on a note header ([Notes](../006-notes/product.md#notes)). It opens a side chat beside the file with this file attached as a file card ([AI Chat UI](../007-ai-chat/product.md#ui)); a PDF attaches the whole PDF, the same as ⌘L with nothing selected. The button is disabled in the PDF reader until the PDF has loaded.

- [x] File preview body:
  - [x] The preview is read-only. Nothing in it can be edited.
  - [x] An image shows inline, scaled to the pane width. 
  - [x] A text file shows as raw monospace text: line breaks and indentation are kept, and a long line wraps inside the pane instead of scrolling sideways. 
  - [x] Markdown and JSON are not rendered.
  - [x] The type comes from the file’s extension, matched without case. [Files Implementation](./tech.md#files-implementation) owns the extension lists and the size ceilings.
  - [x] A file the preview does not cover — another type, or an image or text file over its ceiling ([Files Implementation](./tech.md#files-implementation)) — shows no content and reads **This file is stored in the project folder. Open it in Finder to view it with another app.**

### UX

- [x] Scrolling:
  - [x] A file tab keeps its own scroll position. When the user scrolls a file in a tab — a PDF, or another preview with a scroll container — opens another item, and comes back, the viewer restores the scroll offset it had. Each open tab keeps its own position, so the same file open in the left and right panes can sit at two places at once. A PDF restores its page anchor (the page and the offset within that page), so a zoom change or a pane resize keeps the reader in the same place. 
  - [x] The last active scroll offset is remembered per file: closing the tab keeps it, and opening that file again returns the viewer to that offset.

- [x] Zoom in and out:
  - [x] Pinch to zoom: When the user pinches with two fingers on a Mac trackpad over an open file in the file viewer, the viewer zooms out and in continuously with the gesture, without the toolbar buttons.
  - [x] A zoom does not flash: the toolbar buttons and a pinch both keep the page already on screen, stretched to the new size, until the page drawn at that scale replaces it. The reader never sees a blank or white page between the two, and a selection made just after a zoom matches what is on screen.
