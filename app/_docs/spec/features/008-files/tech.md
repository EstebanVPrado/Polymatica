# Files Implementation

- [x] The library is the `files/` folder at the workspace root. Every entry below it is a library file or folder. A new folder or an import is refused unless its parent is `files/` or a folder inside it.
- [x] Library siblings follow the Files module sort: **Last Edited** by `updatedAtMs` then name, **Manual** by `sidebar.manualOrder.files` ([Side Bar Implementation](../002-sidebar/tech.md#rendering-and-data-flow)).

- [x] Naming Rules:

  - [x] An imported file or folder whose name is already present gets ` 2`, ` 3`, … before the extension, not after it.
  - [x] A PDF download saved through `ProjectStore.addDownloadedFile` uses `unusedName` collision handling the same way, so a name already used becomes `{name} 2.ext`.

- [x] Library project membership is stored in `.polymatica/files.json`, with schema `polymatica.files.v1` and a `projects` object keyed by workspace-relative path (`files/…`). A tag on a folder applies to every entry inside it; a child with its own tag wins, and an empty string marks a child as explicitly untagged.
- [x] Renaming or deleting a library item retargets or drops its `.polymatica/files.json` entry, its stored favorite ([Favorites](../002-sidebar/product.md#favorites)), and any note link that points at it.
- [x] Deleting a folder removes it recursively, drops every favorite and project entry under it, and closes the open tabs of every item inside it.
- [x] Which Files folders are open is stored in the workspace session (`expandedFolders` in `.polymatica/workspace.json`) and restored with the workspace.
- [x] The file preview is served by the main process: images up to 8 MB, text up to 1 MB, and no bytes for any other type. It reads `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` as images and `.csv`, `.txt`, `.md`, `.json`, `.bib`, `.log` as text. A file over its ceiling is served like an unsupported type, so the preview shows the **Open it in Finder** message in [Files](./product.md#files).
- [x] `file:reveal` resolves the item through `ProjectStore.resolve` in the main process and calls `shell.showItemInFolder`, so the row menu’s **Reveal in Finder** never takes a renderer-built filesystem path.
- [x] `file:download` saves one PDF for the document card. Its arguments are the link, the card title, a workspace-relative `files/…` folder, and the active project. The renderer sends a link and a library-relative folder path, never a filesystem path: the main process resolves the destination through `libraryParent` and `assertInside`, so a folder outside `files/` is refused.
- [x] The main process fetches the link with Node `fetch`, follows redirects, and sends a browser-like `User-Agent`, because archive hosts and CDNs answer one more often than a bare Node client. It streams the body to a temp file under the OS temp folder and enforces a 250 MB ceiling and a three-minute timeout. A body whose `Content-Type` is HTML, or whose first 1024 bytes lack `%PDF-`, is refused, so a sign-in page or a JSON error never reaches the library.
- [x] `ProjectStore.addDownloadedFile` copies the temp file into the chosen folder with `unusedName` collision handling and assigns the project tag through `.polymatica/files.json`. It does not suppress the file watcher, so `files:changed` sends the new list and the sidebar shows the PDF. The temp file is removed on success and on failure.
- [x] The card runs its downloads three at a time and reports each row on its own. The IPC reply is `{ ok: true, file }` or `{ ok: false, error }`, so the row shows the main process’s sentence without Electron’s invoke prefix, and a failure leaves no partial file behind.
