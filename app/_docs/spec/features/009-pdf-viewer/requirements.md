# PDF Viewer

A `.pdf` opens the PDF reader; every other library file opens the [file preview](../008-files/requirements.md#canvas-file-viewer). The shared viewer shell — the tab, the scroll memory, pinch zoom, and the **Add to chat** pill — is owned by [Files](../008-files/requirements.md#canvas-file-viewer); this feature covers the PDF reader itself.

## UI

- [x] The PDF reader header shows the file name and the favorite star immediately left of the **Add to chat** button at the right. A toolbar under it holds, left to right: **Previous page**, `{page} / {pages}`, **Next page**, a divider, **Zoom out**, the zoom percentage, and **Zoom in**.

- [x] PDF file viewer:
  - [x] A `.pdf` opens the PDF reader; every other library file opens the file preview.
  - [x] The PDF pages sit in one continuous, scrollable stack on a gray background, each page framed with a small gap between pages. The gray covers the canvas glass at 75% opacity, so the glass shows through the reading pane but never through a page.
  - [x] While a PDF loads, the reader says **Opening PDF…**. A PDF that cannot be read says **Restart Polymatica to open this PDF.** or **Could not open this PDF.**

## UX

- [x] PDF zoom: the page is fitted to the pane width at 100%. **Zoom out** and **Zoom in** step by 25% within 50% and 300%. Clicking the percentage resets it to 100%.

- [x] PDF viewer:
  - [x] PDF navigation: the page counter follows the scroll, and **Previous page** and **Next page** move the reader one page and update the counter.
  - [x] A PDF opened in a tab starts at fit width; zoom is not remembered. Scroll position and the PDF page anchor are remembered, as above.
  - [x] Selecting PDF text shows **Add to Chat** with ⌘L. ⌘L sends the selection to the side chat. With nothing selected and the PDF focused, ⌘L attaches the whole PDF as a file card in a new chat. [AI Chat](../007-ai-chat/requirements.md#ai-chat) owns the chat side, the card, and the pill.
