# PDF Viewer Implementation

- [x] The PDF reader uses `pdfjs-dist` and builds its text layer with the page, so a selection made just after a zoom matches what is on screen.
- [x] The Download control renders only when `isTemporaryFileId(file.id)`. It reuses `FolderPickerDialog`, and `App.tsx` sends the chosen `files/…` folder and the active project to the main process.
- [x] `file:saveOpenDocument` resolves the `__temp__:` id from the main process’s opened-documents map and calls `ProjectStore.addDownloadedFile` with the temp path and suggested name, so name collisions and the project tag follow [Files Implementation](../008-files/tech.md#files-implementation).
- [x] On success the renderer retargets the open tab from the temp id to the saved library id with `retargetOpenFile`, so favorites and **Add to chat** operate on the stored copy.
