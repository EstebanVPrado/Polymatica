# AI Chat

One chat screen serves Home, every canvas chat tab, and the [AI sidebar](../013-ai-sidebar/product.md) opened beside the canvas. A chat is a reusable thread saved as a `.json` file under `chats/`. A prompt can carry notes, chats, files, PDFs, and quoted passages. Replies stream in as Markdown and can be edited, retried, or copied; the model can also write new notes into the library. A model is chosen from the active models in Settings. A chip in the composer switches the chat between **Agent** and **Document Search**. In **Document Search**, the app searches the sources the user checks and the model answers only from that one search’s results ([UI](#ui)).

## UI

### Chat and Its Place in the App

- [x] A chat is a tab. With no tabs open, the canvas is the Home chat. A chat with no messages, Home included, shows **Where should we start?** with the composer centered under it. A chat with messages shows the thread in a centered column, with the composer pinned at the bottom.
- [x] The [AI sidebar](../013-ai-sidebar/product.md) opens on the right of the canvas with chat tabs only. **Add to chat** attaches to the active sidebar chat, or opens the sidebar with a new chat tab when none is open, named **Chat — {file name}** until its first send where that rule applies ([UX](#ux)). The canvas item stays in place. Every **Add to chat** — the note header, a chat's top bar, and the file and PDF headers — follows that rule; nothing is sent. What each attachment sends depends on the item type ([UX](#ux)).
- [x] A chat with messages has a slim top bar above the thread. On the left are the chat icon and the chat name without `.json`; on the right, the favorite star sits immediately left of the **Add to chat** pill ([UX](#ux)). The icon and the pill follow the [Design System](../../design-system.md#surfaces). The star adds the chat to favorites or removes it; hovering it says **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/product.md#favorites)). Home and a chat that has not been sent have no top bar. The tab and the sidebar row carry the chat's stored file name without `.json`; both show the chat icon, not a file icon, at the size used in that location. The row also shows, in **All**, its project name. Its `…` menu is in [Starting and Saving](#starting-and-saving).
- [x] A favorited chat row shows a star after its name ([Favorites](../002-sidebar/product.md#favorites)). A row that is not a favorite shows no star.
- [x] The Chat module header has a vertical `…` (module options) button at its right end, after `+`.
- [x] The Chat module follows the shared Sort, Show, and View all behavior ([Module Options](../002-sidebar/product.md#module-options), [Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all)). By default it sorts by **Last Edited**, so the chat file written most recently sits at the top, and each save — the first send and every later one — moves that row back to the top. Under **Manual**, it keeps the order set by ⌥-dragging rows. A search narrows the rows but keeps that order ([Search](../004-search/product.md#search)). The project home’s chats list follows the same order ([Projects](../005-projects/product.md#projects)).

### Thread

- [x] A user prompt is a bubble on the right ([Design System](../../design-system.md#surfaces)). In the thread, the prompt’s attachment chips, quote cards, and inline highlight pills sit above the prompt text.
- [x] An assistant reply is open text on the canvas ([Design System](../../design-system.md#material)), with no bubble, avatar, or icon. It renders Markdown: headings, lists, tables, quotes, links, and fenced code.
- [x] A reply renders LaTeX math inside its Markdown. An expression wrapped in `$…$` is typeset inline within the surrounding text. An expression is typeset as a display block when it is wrapped in `$$…$$` on its own lines, when it is alone in a paragraph, or when it is written as a `\begin{…}` … `\end{…}` environment. A display block is horizontally centered in the thread; one wider than the thread keeps its left edge in view and scrolls sideways. The delimiters are not shown. Inline math requires a `$` immediately before and after the expression, and a closing `$` may not be followed by a digit, so a pair of amounts in prose — “costs $5 and $12” — stays text. An expression that does not parse is drawn as its raw TeX in the error color ([Design System](../../design-system.md#accent-and-interactive-states)) instead of breaking the reply.
- [x] Under a reply, a secondary line shows the model, the token count, and the estimated price, then the timestamp ([Design System](../../design-system.md#typography)). The model, tokens, and price appear only with **Show chat cost** on ([Settings → Chat](../010-settings/product.md#chat)); the timestamp always shows. When billing data is available and **Show chat cost** is on, the top right of the thread shows **This chat** with the estimated total price and tokens.
- [x] Each user prompt and each assistant reply has Copy, which confirms with a check for a moment. The latest turn keeps its actions visible; older turns show them on hover. A user prompt also has Edit and Retry.
- [x] A reply that made a note shows a note card with a file icon, the note title, and **Document · MD**. Clicking it opens that note in the other pane. The card stays pressed while the note is open.
- [x] Selecting text in the thread opens a floating toolbar with **Reply** (⌘L) and **Copy**.
- [x] While a reply runs, a loading row reads **Generating response ({model})…**; while the model searches for documents, it shows the search line described in [Document Search Mode](#document-search-mode) ([UX](#ux)). The row’s indicator and color follow [Design System → Accent and Interactive States](../../design-system.md#accent-and-interactive-states).

### Composer

- [x] The composer is one bar on the canvas ([Design System](../../design-system.md#surfaces)). Attachment chips and quote cards sit above a growing prompt field. The bottom row holds `+`, the mode chip ([Mode Chip](#mode-chip)), the model button, and a circular up-arrow send control. In **Document Search**, the row also holds a **Sources** control ([Document Search Sources](#document-search-sources)); see [Composer Stays in Place](#composer-stays-in-place) for where its panel appears.
- [x] A chip shows the item’s icon, name, and short type detail, with an X to remove it. A quote card shows the source and a two-line preview; it expands when the text is longer. An inline highlight is a pill inside the prompt field ([Design System](../../design-system.md#accent-and-interactive-states)).
- [x] `+` **Add** has **Note** and **PDF** rows. Each opens a list of workspace notes or PDFs; a list of more than eight has a filter. A check marks an item already on the prompt, and choosing a checked row removes it.
- [x] The model button shows the active model’s name. Its **Models** menu groups models under their provider, leaves out a provider with no key, shows each context window, and marks **Recommended** and **Default**. The model this chat uses carries **In this chat**; a saved model that is no longer listed gets its own **In this chat** row. **Choose models…** opens Settings → Models. With no active model, the menu says **No models active.**
- [x] Send is available when the prompt has text, an attachment, or a quote. In **Document Search** it also needs prompt text and at least one checked source. With no source checked, clicking Send shows **Choose a source for Document Search.** and sends nothing.
- [x] A warning above the composer reads **The API key for {provider} is missing.** or **No models active. Choose models in Settings.**
- [x] Dragging a note, chat, file, or PDF over the chat shows the **Add to chat** drop overlay with **Drop notes, chats, or files** ([Design System](../../design-system.md#components)).

### Mode Chip

- [x] The chip beside `+` shows the mode this chat is in: **Agent** with a chat icon, or **Document Search** with a search icon ([Design System](../../design-system.md#accent-and-interactive-states)). The chip carries a chevron and the tooltip **Chat mode (Shift+Tab)**.
- [x] Clicking the chip opens the **Chat mode** menu. It lists **Agent** — *Ask the model, with its tools* — and **Document Search** — *Search sources, then answer* — in that order, with a check on the current mode, and a footer line **Shift+Tab to switch**. Choosing a row switches the mode and closes the menu. Escape, or a click outside, closes it and leaves the mode as it was.
- [x] Shift+Tab switches the mode to the other one while focus is anywhere in the chat screen, including the prompt field, and leaves the caret where it is. Tab alone, and Shift+Tab in another pane, do nothing.
- [x] Agent is the default: Home opens in Agent, a new chat starts in Agent, and a chat file with no saved mode reads as Agent.
- [x] The mode belongs to the chat, not the app. Two chats open side by side can sit in different modes, and reopening a chat shows the mode it was last in and, in **Document Search**, its source checks.

### Document Search Sources

- [x] With **Document Search** selected, a **Sources** panel appears with the composer — in both the centered new-chat composer and a thread — placed as described in [Composer Stays in Place](#composer-stays-in-place). In **Agent** the panel is not shown, and neither is the **Sources** control.
- [x] The panel holds three checks, each row one click target, with a one-line detail under its name. The defaults are in [Chat Modes](./tech.md#chat-modes):
  - **Internet Archive** — *Public-domain PDFs.*
  - **Internet Search** — *PDFs across the web, by Brave or Tavily.*
  - **Scientific Papers** — *Open-access papers, by OpenAlex.*
- [x] Without a Brave or Tavily key, **Internet Search** cannot be checked ([Chat Modes](./tech.md#chat-modes)): the row is dimmed and disabled, its box reads unchecked, and a line under the rows reads **Add a Brave or Tavily API key to use Internet Search.** followed by a control that opens Settings → Search. Adding a key makes the row available again, and a check the user had set comes back.
- [x] The panel can be hidden. A **Sources** control sits in the bottom row, immediately right of the mode chip. It shows a list-with-checks icon, the word **Sources**, and a chevron: down while the panel is open, right while it is hidden. The control shows its active state while the panel is open and its inactive state while it is hidden ([Design System](../../design-system.md#accent-and-interactive-states)). Clicking it hides or shows the panel; Enter or Space does the same when it has focus, and a click leaves the caret in the prompt, like the other composer controls. Its tooltip and accessible name read **Hide sources** or **Show sources**.
- [x] When the pane narrows so the composer bar is under 34rem wide, the word **Sources** is hidden and the control shows only the icon and chevron, so the bottom row keeps the model button and Send inside the bar. The tooltip and the accessible name still carry those labels.
- [x] Hiding the panel leaves the chat in **Document Search** and keeps every check as it is. The choice belongs to the app on this machine, stored as `polymatica.showDocumentSources`, not to a chat: it survives a restart and switching chats, and every other open chat follows it. The panel is shown by default, so it appears in every Document Search chat, including after a restart, unless the user hides it.
- [x] In **Document Search** the prompt field reads **Search for documents…**.

### Composer Stays in Place

*The one definition of the sources panel’s placement.*

- [x] The sources panel is never part of the composer’s box: it is an **overlay** under the bar when a new chat’s composer is centered under **Where should we start?**, and **in flow above** the bar when a thread’s composer is pinned to the bottom of the window. Showing or hiding it, or changing the mode, therefore never moves the bar: a switch between **Agent** and **Document Search**, by the chip or by Shift+Tab, leaves the bar, its prompt field, its bottom row, and that title above a new chat at exactly the same place, width, and height.
- [x] A new chat’s composer is centered as [Chat and Its Place](#chat-and-its-place-in-the-app) describes, so the overlay hangs under the bar in the empty space below it.
- [x] A thread’s composer is pinned to the bottom as [Chat and Its Place](#chat-and-its-place-in-the-app) describes, where there is no room below the bar, so there the panel sits in flow above the bar. The thread’s message area shrinks by the panel’s height while the panel is open and returns to full height when the panel is hidden.
- [x] With the thread following the bottom, the bar stays in place; as the message area shrinks, the thread stays scrolled to the bottom, so the last message stays in view instead of being clipped when the panel opens or closes.

## UX

### Starting and Saving

- [x] `+` in the Chat module or ⌘⇧N creates a chat. The New Tab card **Chat** does the same. The chat opens in the project assigned by [Projects](../005-projects/product.md#projects). Nothing is written under `chats/` until the first sent message. Closing it before that drops it.
- [x] A new chat is not stored or shown in the sidebar until the user sends the first message. Before that send the Chat module has no row for it, so it cannot be searched, renamed, favorited, tagged with a project, duplicated, or deleted from the sidebar, and the tab reads **New chat** — or, for an AI sidebar chat before first send, the name from [Chat and Its Place](#chat-and-its-place-in-the-app).
- [x] The first send writes the chat file under `chats/` and keeps the prompt, model, attachments, and quoted passages. Each later send saves the thread again. On Home, that send creates the chat, opens it, and clears `homePending` in `.polymatica/workspace.json`, so the chat file under `chats/` and the cleared `homePending` are written atomically: either both happen or neither does.
- [x] The first send names the chat by **Naming Rules** below. A later message does not rename the chat, and Rename still sets any name the user types.
- [x] Naming Rules:
  - [x] With text, the name is the first user message flattened to one line, then cut at a word boundary to at most six words or 48 characters, whichever is shorter.
  - [x] With no text but an attachment or quote, the name is the name of the first attached item’s source, without its extension.
  - [x] With no text and no attachment or quote, the chat keeps the name it had before the first send: **AI Thread N**, with N the next chat number, or, for an AI sidebar chat, the **Chat — {file name}** name from [Chat and Its Place](#chat-and-its-place-in-the-app).
  - [x] `/`, `\`, and a leading `.` are dropped, so the chat is never a hidden file.
  - [x] When `chats/{name}.json` is already taken, the file is `{name} 2.json`, then `{name} 3.json`.
- [x] Opening a chat shows its thread even when no API key is set. The chat reopens with the model it last used and its project.
- [x] The row’s `…` menu holds Rename, Duplicate as `{name} copy.json`, Add to favorites or Remove from favorites ([Favorites](../002-sidebar/product.md#favorites)), Add to project or Remove from project, and Delete. Duplicate opens the copy. The chat file is renamed or removed with the row; the row and any open tab update as described in [Tabs](../003-canvas/product.md#tab-strip).
- [x] Right-clicking a chat row in the side bar opens that row’s `…` menu.

### Sending and Replies

- [x] In the composer, Enter sends and Shift+Enter inserts a newline. Send, Edit, and Retry are unavailable until a running reply finishes.
- [ ] **New prompt at the top of the thread**: When the user sends a message, the thread scrolls so the new user turn, laid out as [Thread](#thread) describes, starts at the top of the visible thread instead of jumping to the bottom. This applies whether or not the thread already has messages, and whatever its scroll position at the time of the send. The app scrolls after the new turn is laid out, so the prompt lands in its final position; the reply then streams in below it without moving the prompt off the top. When the content below the prompt is shorter than the viewport, the thread scrolls to its maximum offset and adds no spacer, so the prompt sits as high as the content allows.
- [x] A reply streams into the thread. The thread follows the bottom while the user is at the bottom; scrolling up stops it, and scrolling back to within 80 px of the bottom resumes it.
- [x] The model a new chat starts on, and the model a chat with messages keeps, are set in [Default Model](../010-settings/product.md#default-model). Choosing a model sets it for the next turn.
- [x] With a missing provider key, no completion runs and the draft stays in the composer. A provider error is shown as the assistant reply, and a run never saves an empty reply.
- [x] **Edit** opens the prompt in place. **Save** or Cmd/Ctrl+Enter sends the revision; **Cancel** or Escape leaves the thread unchanged.
- [x] Saving an edit, or choosing Retry, drops that prompt, its reply, and every later turn, then runs the prompt again. Attachments and quoted passages stay.

### Attachments and Passages

- [x] Dragging a note, chat, file, or PDF row from the sidebar, or dragging a file from the computer, adds a chip; nothing is sent. **Add** does the same for a workspace note or PDF. An item can be attached once; attaching a PDF already on the prompt flashes the existing chip. Removing a chip, quote card, or inline highlight pill removes that item from the next message; Backspace or Delete beside a pill removes it.
- [x] **Add to chat** on a note header (⌘⇧L) carries the whole note as a note card. Highlighting text and choosing **Add to chat** (⌘L) in a note or PDF attaches that note or PDF as a file card and puts a highlight pill at the caret in the [AI sidebar](../013-ai-sidebar/product.md) chat described in [Chat and Its Place](#chat-and-its-place-in-the-app). The pill for a note reads `title:12-18`; a PDF pill carries its page and line range.
- [x] **Add to chat** on a chat's top bar carries that whole chat as a chat card: the source chat stays on the canvas and a new tab opens in the [AI sidebar](../013-ai-sidebar/product.md) with that chat attached in the composer, as [Chat and Its Place](#chat-and-its-place-in-the-app) describes.
- [x] A note card sends the note as context with the message. A PDF card goes as the PDF file itself to a provider whose models accept PDF files; with a provider that takes no PDF file, or for a PDF the prompt mentions by name without attaching it, the app sends the PDF's own text instead, as much text as the token budget allows ([Chat Documents](./tech.md#chat-documents)). A PDF longer than the token budget is cut at the last page that fits, and its text ends with `[The rest of the PDF was omitted because it is too long.]`. A chat or other file card tells the model which item it represents.
- [x] Dropping a chat on another chat attaches it as a chip. Dropping a note, chat, or file on an open note inserts a link instead. A favorite row can be dragged like the item it represents.
- [x] A passage selected in the thread and sent with **Reply** ([Thread](#thread)) becomes a quote card in the composer.

### Notes Written by the Model

- [x] When the user asks for a note, page, or table, the model calls `create_note`. The note is written under `notes/` and takes the chat’s project ([Projects](../005-projects/product.md#projects)). The reply shows it as described in [Thread](#thread) and carries a short confirmation, not the note body. The chat does not change an existing note on its own. When the user asks or allows it, edits are suggestions in that note ([AI Sidebar](../013-ai-sidebar/product.md)).

### Documents Found Online

- [x] When the user asks to find, locate, or list documents, books, papers, or PDFs online — “Find online documents of the main advaita books” — the model calls `find_documents` with the subject as a catalog lists it, not as the request was phrased. The app searches Internet Archive, OpenAlex, and the web, then shows what it finds on a card under the reply, horizontally centered in the thread ([Design System](../../design-system.md#components)). The card has a header with the count, then one row per document. Each row shows a PDF icon, the title, a line of detail (the repository, the author, the year, and the file size), a two-line snippet when the search provides one, and an open control. The reply itself carries one or two short sentences and names documents in prose if it helps; it does not paste the links.
- [x] Clicking a row, or its open control, fetches the PDF into the OS temp folder and opens it in the PDF reader ([PDF Viewer](../009-pdf-viewer/product.md)). The browser does not open. Opening the same row again reuses the temp copy, and the temp files are removed when the app quits. The card is stored with the reply, so a chat reopened from `chats/` shows the same rows and the same controls.
- [x] Every row has a download control, and the card header has **Download all**. Both open a folder picker over the app. It lists **Files** and every folder under `files/`; chevrons open a branch; the chosen folder has a check; **New folder** creates a folder under the current pick; and a label reads **Saves to `files/…`**. **Download** saves there; **Cancel**, Escape, or the dimmed backdrop closes the picker and saves nothing. The picker is the app’s own list of `files/` folders, not the macOS save dialog, because the PDF belongs in the workspace library.
- [x] Every row has a **Copy link** control in the same right-hand action column as the open and download controls; it copies that row’s URL.
- [x] Copying a row’s link:
  - [x] A success makes the card’s status line read **Link copied.**
  - [x] A failure reads **The link could not be copied.** and leaves the row unchanged.
- [x] **Download all** saves the rows that are not saved yet, three at a time. A row shows a spinner while its PDF is fetched, a success mark when the copy is in the library, and a warning mark with a short reason when the link fails ([Design System](../../design-system.md#components)). A status line under the list reads how many were saved and where, or how many failed. A saved row keeps its check, and its control downloads the PDF again as a new copy.
- [x] A saved PDF takes its name from the server’s `Content-Disposition`, else the row’s title, else the link. A name already used in that folder gets the next numeric suffix (`Book.pdf`, `Book 2.pdf`, …). The PDF appears in the Files module at once and opens in the PDF reader like any library PDF ([Files](../008-files/product.md#files)). Its project follows [Projects](../005-projects/product.md#projects).
- [x] A link that answers with an HTML page, a body that is not a PDF, an HTTP error, a body over 250 MB, or no answer within three minutes fails on that row and leaves the library untouched; the row’s open control reports the same reason. The card never saves anything by itself: only a download the user starts saves a PDF, through the path in [Files Implementation](../008-files/tech.md#files-implementation).
- [x] Internet Archive works without a key: the app keeps items whose PDF is public, drops lending-library items, and links to the file. A Brave or Tavily key ([Settings → Search](../010-settings/product.md#search)) adds a web search on top, which reaches PDFs hosted outside the archive; those rows show the site as the source. OpenAlex works without a key: a row shows the repository or journal that serves the file, the first author plus **et al.**, and the year, and a record with no PDF link is left out. An OpenAlex key ([Settings → Search](../010-settings/product.md#search)) only raises that source’s daily budget. A search that finds nothing, or whose providers all fail, produces the reply described in [Document Search Mode](#document-search-mode).
- [x] The card holds at most twelve rows, one per link, even when the model searches more than once in a turn. Two documents that resolve to the same link make one row.
- [x] Hovering a row highlights it and underlines the title ([Design System](../../design-system.md#components)); the title, the detail line, the snippet, and the card header keep their colors, as on the note card the model writes ([UI](#ui)), so a passing pointer does not recolor the text. The open, copy, and download controls are the same size, in one column at the right of the row. A control turns indigo and takes a white background only when that control is hovered or focused; hovering the row or another control leaves it neutral. Hover belongs to the row alone: pointing at the reply above the card, at the card header, or at another row leaves every other row as it is. Keyboard focus draws the same highlight plus a focus ring inside the row, and underlines the title.

### Document Search Mode

- [x] Send in **Document Search** runs one search before the model is called. The prompt is the query, prepared the same way `find_documents` prepares its subject (see [Chat Documents](./tech.md#chat-documents)), and only the checked sources answer ([Document Search Sources](#document-search-sources)).
- [x] While that search runs, the loading row above the reply reads **Searching {source} for “{query}”…**, where `{source}` is **Internet Archive**, **OpenAlex**, or **the web** (for **Internet Search**). When more than one source is checked, their names appear as one list joined with commas and **and** — **Searching Internet Archive, OpenAlex and the web for “{query}”…**. It clears before the reply streams.
- [x] The documents the search finds are the reply’s document card, the same card `find_documents` fills, with the same rows, download controls, and stored state. The model answers from that one list in the style described in [Documents Found Online](#documents-found-online), and it does not search a second time in that turn.
- [x] A checked source never crowds out another: the app takes rows from each answering source in rotation, up to an equal share of the card (at least two rows each when the card has room), then fills any remaining slots in the order the sources are listed.
- [x] A search that finds nothing still answers: the reply says plainly that nothing was found and includes the search’s own reason; the reply is saved. A failed provider is named in the reply in the same way.
- [x] The mode changes only how the reply is produced: from one document search instead of the model’s tools. Attachments, quoted passages, the model menu, note creation, Edit, Retry, and Copy behave as in **Agent**.
- [x] Changing the mode or a source check saves at once on a chat already written under `chats/`. On Home and in a chat that has not been sent yet, the change waits for the first send ([Starting and Saving](#starting-and-saving)).

### Cost and Focus

- [x] **Show chat cost** is off until turned on in Settings → Chat; see [Thread](#thread) for what it adds. Prices are estimates from token counts and published list prices, not a provider invoice.
- [x] The price under a reply uses the model that answered that turn, so a later model change does not rewrite earlier prices.
- [x] A new chat, Home, and an AI sidebar chat put the caret in the composer when they open.
