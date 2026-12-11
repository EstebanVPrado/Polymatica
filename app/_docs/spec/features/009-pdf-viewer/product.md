# PDF Viewer

The shared viewer shell — the tab, the scroll memory, pinch zoom, and the **Add to chat** pill — is owned by [Files](../008-files/product.md#canvas-file-viewer); this feature covers the PDF reader itself.

## UI

- [x] The PDF reader header shows the file name. At the right, the favorite star sits immediately left of the **Add to chat** button. A toolbar under the header holds, left to right: **Previous page**, `{page} / {pages}`, **Next page**, a divider, **Zoom out**, the zoom percentage, and **Zoom in**.

- [x] The PDF reader header shows a **Download** button immediately left of the favorite star:
  - [x] Only for a temp PDF opened from a document card.
  - [x] Never for a library PDF.

- [x] PDF reader:
  - [x] A `.pdf` opens the PDF reader; every other library file opens the file preview.
  - [x] The PDF pages sit in one continuous, scrollable stack on the reading-pane background ([Design System](../../design-system.md#components)).
  - [x] While a PDF loads, the reader says **Opening PDF…**. A PDF that cannot be read says **Restart Polymatica to open this PDF.** or **Could not open this PDF.**

## UX

- [x] PDF zoom: at 100% the page fits the pane width. **Zoom out** and **Zoom in** change the zoom by 25 percentage points, between 50% and 300%. Clicking the percentage resets it to 100%.
- [x] The page counter follows the scroll. **Previous page** and **Next page** move the reader one page at a time.
- [x] A PDF opened in a tab starts at fit width; zoom is not remembered.

- [x] Downloading a temp PDF:
  - [x] **Download** opens the same folder picker as the document card ([AI Chat](../007-ai-chat/product.md#documents-found-online)); the copy lands under the chosen `files/…` folder with the active project tag.
  - [x] The reader reports **Saving…** while the copy is written, then **Saved to `files/…`**. A failure reports the main process sentence and leaves the temp PDF open and unchanged.
  - [x] After saving, the tab shows the saved library copy, so favorites, **Add to chat**, and the project tag apply to it.

Interactions
- [] Selecting PDF text shows menu card with options:
  - [x] **Add to chat** (hotkey ⌘L) which sends the selection to the [AI sidebar](../013-ai-sidebar/product.md) chat. 
- [x] With the PDF focused and nothing selected, ⌘L attaches the whole PDF as a file card in the sidebar chat. [AI Chat](../007-ai-chat/product.md#ai-chat) owns the chat UI, the card, and the pill.
