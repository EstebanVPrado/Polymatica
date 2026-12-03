# PDF Viewer

The shared viewer shell — the tab, the scroll memory, pinch zoom, and the **Add to chat** pill — is owned by [Files](../008-files/product.md#canvas-file-viewer); this feature covers the PDF reader itself.

## UI

- [x] The PDF reader header shows the file name. At the right, the favorite star sits immediately left of the **Add to chat** button. A toolbar under the header holds, left to right: **Previous page**, `{page} / {pages}`, **Next page**, a divider, **Zoom out**, the zoom percentage, and **Zoom in**.

- [x] PDF reader:
  - [x] A `.pdf` opens the PDF reader; every other library file opens the file preview.
  - [x] The PDF pages sit in one continuous, scrollable stack on a gray background, with a small gap between pages and a thin frame around each page. The gray overlays the canvas glass at 75% opacity, so the glass shows through the reading pane but never through a page.
  - [x] While a PDF loads, the reader says **Opening PDF…**. A PDF that cannot be read says **Restart Polymatica to open this PDF.** or **Could not open this PDF.**

## UX

- [x] PDF zoom: at 100% the page fits the pane width. **Zoom out** and **Zoom in** change the zoom by 25 percentage points, between 50% and 300%. Clicking the percentage resets it to 100%.

- [x] PDF reader:
  - [x] The page counter follows the scroll. **Previous page** and **Next page** move the reader one page at a time.
  - [x] A PDF opened in a tab starts at fit width; zoom is not remembered.
  - [x] Selecting PDF text shows **Add to chat** with ⌘L, which sends the selection to the side chat. With the PDF focused and nothing selected, ⌘L attaches the whole PDF as a file card in a new chat. [AI Chat](../007-ai-chat/product.md#ai-chat) owns the chat side, the card, and the pill.
