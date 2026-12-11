# PDF Viewer Implementation

- [x] The PDF reader uses `pdfjs-dist` and builds its text layer with the page, so a selection made just after a zoom matches what is on screen.
- [x] The Download control renders only when `isTemporaryFileId(file.id)`. It reuses `FolderPickerDialog`, and `App.tsx` sends the chosen `files/…` folder and the active project to the main process.
- [x] `file:saveOpenDocument` resolves the `__temp__:` id from the main process’s opened-documents map and calls `ProjectStore.addDownloadedFile` with the temp path and suggested name, so name collisions and the project tag follow [Files Implementation](../008-files/tech.md#files-implementation).
- [x] On success the renderer retargets the open tab from the temp id to the saved library id with `retargetOpenFile`, so favorites and **Add to chat** operate on the stored copy.

## Comments

- [x] PDF comments are stored in `.polymatica/pdf-comments.json`, keyed by workspace-relative path, the way [Files Implementation](../008-files/tech.md) stores project tags in `files.json`; renaming or moving the PDF retargets its entry.
- [x] A comment stores its text, author, timestamp, resolved and reaction state, plus an anchor: the page index, the quoted text, and the character offset, so the highlight survives scroll, zoom, and reopening.
- [x] The reader reuses the note comment surface — the floating cards and composer from [`NoteComments.tsx`](../../../../src/noteEditor/NoteComments.tsx) and the card and menu behavior in [Canvas Note Editor Implementation](../006-notes/006-02-canvas-note-editor/tech.md#comments) — anchored to the PDF text layer instead of the BlockNote body.
