# AI Chat

One chat screen serves Home, every chat tab, and the side chat opened beside a note or a PDF. A chat is a reusable thread saved as a `.json` file under `chats/`. A prompt can carry notes, chats, files, PDFs, and quoted passages. Replies stream in as Markdown and can be edited, retried, or copied; the model can also write new notes into the library. A model is chosen from the active models in Settings. A chip in the composer switches the chat between **Agent**, the default, and **Document Search**, which searches the sources the user checks and then answers from what that one search found ([UI](#ui)).

## UI

### Chat and Its Place in the App

- [x] A chat is a tab. With no tabs open, the canvas is the Home chat. A chat with no messages, Home included, shows **Where should we start?** with the composer centered under it. A chat with messages shows the thread in a centered column, with the composer pinned at the bottom.
- [x] A new chat that has not been sent is a tab only. It has no row in the Chat module until the first send stores it ([UX](#ux)).
- [x] A side chat opens in the right pane beside the note or PDF that sent it, named **Chat — {file name}** until its first send ([UX](#ux)). The file stays in the left pane. Every **Add to chat** — the note header, a chat's top bar, and the file and PDF headers — opens a side chat this way, beside the item that sent it, with that item attached; nothing is sent. What the attachment carries is per entity ([UX](#ux)).
- [x] A chat with messages has a slim top bar above the thread: the indigo chat icon and the chat name without `.json` on the left, and the favorite star immediately left of the raised glass **Add to chat** pill on the right ([UX](#ux)). The star adds the chat to favorites or removes it; hovering it says **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/product.md#favorites)). Home and a chat that has not been sent have no top bar. The tab and the sidebar row carry the chat name without `.json`. The row shows the chat icon and, in **All**, its project name. Its `…` menu is in [Starting and Saving](#starting-and-saving).
- [x] The Chat module lists its rows newest first: the chat file written most recently sits at the top, and each save — the first send and every later one — moves that row back to the top. A search narrows the rows but keeps that order ([Search](../004-search/product.md#search)). The project home’s chats list follows the same order ([Projects](../005-projects/product.md#projects)).
- [x] A chat tab shows the same icon as a chat row in the Chat module: the indigo chat icon, not a file icon. The tab and the row keep their own sizes for it.

### Thread

- [x] A user prompt is a raised glass bubble on the right ([App Style](../../design-system.md#app-style)). Its attachment chips, quote cards, and inline highlight pills sit above the prompt text.
- [x] An assistant reply is open text on the canvas glass ([App Style](../../design-system.md#app-style)), with no bubble, avatar, or icon. It renders Markdown: headings, lists, tables, quotes, links, and fenced code.
- [x] A reply renders LaTeX math inside its Markdown: an expression wrapped in `$…$` is typeset inline within the surrounding text, and one wrapped in `$$…$$` on its own lines, or alone in a paragraph, or written as a `\begin{…}` … `\end{…}` environment, is typeset as a display block. A display block is horizontally centered in the thread; one wider than the thread keeps its left edge in view and scrolls sideways. The delimiters are not shown. The inline form needs its `$` against the expression on both sides, and a closing `$` may not run into a digit, so a pair of amounts in prose — “costs $5 and $12” — stays text. An expression that does not parse is drawn as its raw TeX in red instead of breaking the reply.
- [x] Under a reply, small type shows the model, the token count, and the estimated price, then the timestamp. The model, tokens, and price appear only with **Show chat cost** on ([Settings → Chat](../010-settings/product.md#chat)); the timestamp always shows. With billing data and **Show chat cost** on, the top right of the thread shows **This chat** with the estimated total price and tokens.
- [x] Each user prompt and each assistant reply has Copy, which confirms with a check for a moment. The latest turn keeps its actions visible; older turns show them on hover. A user prompt also has Edit and Retry.
- [x] A reply that made a note shows a note card with a file icon, the note title, and **Document · MD**. Clicking it opens that note in the other pane. The card stays pressed while the note is open.
- [x] Selecting text in the thread opens a floating toolbar with **Reply** (⌘L) and **Copy**.
- [x] While a reply runs, a spinner row reads **Generating response ({model})…**. While the model searches the web for documents, the row reads **Searching the web for “{query}”…** instead ([UX](#ux)).
- [x] A reply that found PDFs online shows a document card under it: the count, **Download all**, and one row per document ([UX](#ux)). The card is centered in the thread, at most 28rem wide.

### Composer

- [x] The composer is one raised glass bar on the canvas ([App Style](../../design-system.md#app-style)). Attachment chips and quote cards sit above a growing prompt field. The bottom row holds `+`, the mode chip, the model button, and a circular up-arrow send control. In **Document Search** a **Sources** control beside the mode chip shows or hides the sources panel ([Document Search Sources](#document-search-sources)); the panel never moves the bar (**[Composer stays in place](#composer-stays-in-place)** below).
- [x] A chip shows the item’s icon, name, and short type detail, with an X to remove it. A quote card shows the source and a two-line preview; it expands when the text is longer. An inline highlight is a blue pill in the prompt.
- [x] `+` **Add** has **Note** and **PDF** rows. Each opens a list of workspace notes or PDFs; a list of more than eight has a filter. A check marks an item already on the prompt, and choosing a checked row removes it. Sending a whole PDF to a chat that already holds it from Add to Chat flashes the existing chip instead of adding a second one.
- [x] The model button shows the active model’s name. Its **Models** menu groups models under their provider, leaves out a provider with no key, shows each context window, and marks **Recommended** and **Default**. The model this chat uses carries **In this chat**; a saved model that is no longer listed gets its own **In this chat** row. **Choose models…** opens Settings → Models. With no active model, the menu says **No models active.**
- [x] Send is available when the prompt has text, an attachment, or a quote, and no reply is running. In **Document Search** it also needs prompt text, since the prompt is the query, and at least one source checked; with both sources unchecked, Send shows **Choose a source for Document Search.** and runs nothing.
- [x] A warning above the composer reads **The API key for {provider} is missing.** or **No models active. Choose models in Settings.**
- [x] Dragging a note, chat, file, or PDF over the chat shows a dashed **Add to chat** overlay with **Drop notes, chats, or files**.

### Mode Chip

- [x] The chip beside `+` shows the mode this chat is in: **Agent**, green with a chat icon, or **Document Search**, indigo with a search icon. The chip carries a chevron and the tooltip **Chat mode (Shift+Tab)**.
- [x] Clicking the chip opens the **Chat mode** menu. It lists **Agent** — *Ask the model, with its tools* — and **Document Search** — *Search sources, then answer* — in that order, with a check on the current mode, and a footer line **Shift+Tab to switch**. Choosing a row switches the mode and closes the menu. Escape, or a click outside, closes it and leaves the mode as it was.
- [x] Shift+Tab switches the mode to the other one while the chat screen has focus, including from the prompt field, and leaves the caret where it is. Tab alone, and Shift+Tab in another pane, do nothing.
- [x] Agent is the default: Home opens in Agent, a new chat starts in Agent, and a chat file with no saved mode reads as Agent.
- [x] The mode belongs to the chat, not the app. Two chats open side by side can sit in different modes, and reopening a chat shows the mode it was last in.

### Document Search Sources

- [x] With **Document Search** selected, a **Sources** panel appears with the composer, in the centered new-chat composer as well as in a thread, placed as **[Composer stays in place](#composer-stays-in-place)** below describes. It is shown until the reader hides it. In **Agent** the panel is not shown, and neither is the **Sources** control.
- [x] The panel holds three checks, each row one click target, with a one-line detail under its name. The defaults are in [Chat Modes](./tech.md#chat-modes):
  - **Internet Archive** — *Public-domain PDFs.*
  - **Internet Search** — *PDFs across the web, by Brave or Tavily.*
  - **Scientific Papers** — *Open-access papers, by OpenAlex.*
- [x] Without a Brave or Tavily key, **Internet Search** cannot be checked ([Chat Modes](./tech.md#chat-modes)): the row is dimmed and disabled, its box reads unchecked, and a line under the rows reads **Add a Brave or Tavily API key to use Internet Search.** followed by a control that opens Settings → Search. Adding a key makes the row available again, and a check the user had set comes back.
- [x] The panel can be hidden while the chat stays in **Document Search**. A **Sources** control sits in the bottom row, immediately right of the mode chip, and only in that mode. It shows a list-with-checks icon, the word **Sources**, and a chevron: down while the panel is open, right while it is hidden. The control is filled while the panel is open and plain while it is hidden. Clicking it hides or shows the panel; Enter or Space does the same when it has focus, and a click leaves the caret in the prompt, like the other composer controls. Its tooltip and accessible name read **Hide sources** or **Show sources**.
- [x] In a narrow pane, where the bar is under 34rem wide, the word drops and the control is the icon and the chevron alone, so the bottom row keeps the model button and Send inside the bar. The tooltip and the accessible name still say **Hide sources** or **Show sources**.
- [x] Hiding the panel keeps every check as it is: a hidden panel still searches with the checked sources, and Send still needs at least one of them, so **Choose a source for Document Search.** can appear with the panel hidden. The choice belongs to the app on this machine, stored as `polymatica.showDocumentSources`, not to a chat: it survives a restart and switching chats, and every chat open beside this one follows it. **Shown** is the default, so a workspace that never hides the panel shows it in every Document Search chat and after every restart.
- [x] In **Document Search** the prompt field reads **Search for documents…**.

### Composer Stays in Place

*The one definition of the sources panel’s placement.*

- [x] The sources panel is never part of the composer’s box: it is an **overlay** under the bar when a new chat’s composer is centered under **Where should we start?**, and **in flow above** the bar when a thread’s composer is pinned to the bottom of the window. Showing or hiding it, or changing the mode, therefore never moves the composer. A switch between **Agent** and **Document Search**, by the chip or by Shift+Tab, leaves the rounded bar, its prompt field, its bottom row, and the title above a new chat at exactly the same place on screen, at the same width and height. Nothing is re-centred or pushed. The bar’s position is the same as it was before the mode existed: the panel is extra space beside the composer, never a reason for the composer to move.
- [x] A new chat’s composer floats in the middle of the canvas, so the overlay hangs under the bar in the empty space below it. The bar and the **Where should we start?** title keep their exact place, and the panel neither reflows nor recentres them.
- [x] A thread’s composer is pinned to the bottom edge of the window, where there is no room below the bar, so there the panel sits in flow above the bar. The thread gives up that height while the panel is open and takes it back when the panel is hidden or the mode returns to **Agent**; the bar does not move either way.
- [x] With the thread following the bottom, a mode change, or hiding or showing the panel, keeps it at the bottom, so the visible messages do not shift when the panel opens or closes.

## UX

### Starting and Saving

- [x] `+` in the Chat module or ⌘⇧N creates a chat. The New Tab card **Chat** does the same. The chat opens in a tab ([Tabs](../003-canvas/product.md#tab-strip)), in the project it takes from [Projects](../005-projects/product.md#projects), with the caret in the composer. Nothing is written under `chats/` until the first sent message. Closing it before that drops it.
- [x] A new chat is not stored or shown in the sidebar until the user sends the first message. Before that send the Chat module has no row for it, so it cannot be searched, renamed, favorited, tagged with a project, duplicated, or deleted from the sidebar, and the tab reads **New chat** — or **Chat — {file name}** for a side chat.
- [x] The first send writes the chat file under `chats/` and keeps the prompt, model, attachments, and quoted passages. Each later send saves the thread again. On Home, that send creates the chat, opens it, and clears `homePending` in `.polymatica/workspace.json` in the same step, so the file under `chats/` and the cleared `homePending` land together.
- [x] The first send names the chat by **Naming Rules** below; the stored file name, the sidebar row, and the tab carry that name, and the row and the tab leave out `.json`. A later message does not rename the chat, and Rename still sets any name the user types.
- [x] Naming Rules:
  - [x] With text, the name is the first user message flattened to one line, then cut at a word boundary to at most six words or 48 characters, whichever is shorter.
  - [x] With no text, only attachments or quoted passages, the name is the first attachment or quote source without its extension. With neither, the chat keeps the name it had before the first send: **AI Thread N**, with N the next chat number, or **Chat — {file name}** for a side chat.
  - [x] `/`, `\`, and a leading `.` are dropped, so the chat is never a hidden file.
  - [x] When `chats/{name}.json` is already taken, the file is `{name} 2.json`, then `{name} 3.json`, and the row and the tab follow the file name.
- [x] Opening a chat shows its thread even when no API key is set. The chat reopens with the model it last used, its project, and its mode with its source checks.
- [x] The row’s `…` menu holds Rename, Duplicate as `{name} copy.json`, Add to favorites or Remove from favorites ([Favorites](../002-sidebar/product.md#favorites)), Add to project or Remove from project, and Delete. Duplicate opens the copy. The chat file is renamed or removed with the row; the row and any open tab follow [Tabs](../003-canvas/product.md#tab-strip).

### Sending and Replies

- [x] In the composer, Enter sends and Shift+Enter inserts a newline. Send, Edit, and Retry are unavailable until a running reply finishes.
- [ ] **New prompt at the top of the thread**: When the user sends a message, the thread scrolls so the new user turn — its attachment chips, quote cards, and highlight pills, then the prompt bubble — starts at the top of the visible thread instead of jumping to the bottom, in a thread with existing messages as well as a new one, whatever its scroll position at the time of the send. The scroll uses the rendered turn, so the prompt lands at its final position, and the reply then streams in below it without moving it off the top; when the content below the prompt is shorter than the viewport, the thread scrolls to its maximum offset and no spacer is added, so the prompt sits as high as the content allows.
- [x] A reply streams into the thread. The thread follows the bottom while the user is at the bottom; scrolling up stops it, and scrolling back within 80 px resumes it.
- [x] The model a new chat starts on, and the model a chat with messages keeps, are set in [Default Model](../010-settings/product.md#default-model). Choosing a model sets it for the next turn.
- [x] A missing provider key shows the warning and runs no completion; the draft stays in the composer. A provider error becomes the assistant reply, and a run never saves an empty reply.
- [x] **Edit** opens the prompt in place. **Save** or Cmd/Ctrl+Enter sends the revision; **Cancel** or Escape leaves the thread unchanged. **Retry** sends the same prompt again.
- [x] Edit and Retry drop that prompt, its reply, and every later turn, then run the prompt again. Attachments and quoted passages stay.

### Attachments and Passages

- [x] Dragging a note, chat, file, or PDF row from the sidebar, or dragging a file from the computer, adds a chip; nothing is sent. **Add** does the same for a workspace note or PDF. An item can be attached once. Removing its chip removes it from the next message. Backspace or Delete beside an inline highlight pill removes that pill.
- [x] **Add to chat** on a note header (⌘⇧L) opens a new side chat with the whole note attached as a note card. Highlighting text and choosing **Add to Chat** (⌘L) in a note or PDF uses the side chat already open beside that file, or opens one; it attaches the file card and puts a highlight pill at the caret. The pill for a note reads `title:12-18`; a PDF pill carries its page and line range.
- [x] **Add to chat** on a chat's top bar attaches that whole chat to a new chat. The source chat moves to the left pane, the new chat opens in the right pane, and the source chat sits in the new composer as a chat card. Nothing is sent. The control is the same raised glass pill as on a note header.
- [x] A note card sends the note as context with the message. A PDF card goes as the PDF file itself to a provider whose models accept PDF files; with a provider that takes no PDF file, or for a PDF named in the prompt with no card, the app sends the PDF's own text instead, as much of it as the budget allows ([Chat Documents](./tech.md#chat-documents)). A PDF longer than the budget is cut at the last page that fits, and its text ends with `[The rest of the PDF was omitted because it is too long.]`. A chat or other file card names the item to the model.
- [x] Dropping a chat on another chat attaches it as a chip. Dropping a note, chat, or file on an open note inserts a link instead. A favorite row drags the same way as its item.
- [x] A highlighted passage in the thread can be sent back as a quote card with **Reply** or ⌘L. Removing the card or deleting its pill removes the passage from the next message.

### Notes Written by the Model

- [x] When the user asks for a note, page, or table, the model calls `create_note`. The note is written under `notes/`, takes the chat’s project ([Projects](../005-projects/product.md#projects)), opens beside the chat, and appears as a card. The reply carries a short confirmation, not the note body. The chat does not edit an existing note.

### Documents Found Online

- [x] When the user asks to find, locate, or list documents, books, papers, or PDFs online — “Find online documents of the main advaita books” — the model calls `find_documents` with the subject, written as a catalog holds it rather than as the request was phrased. The app searches its repositories and the web and shows what it finds on a card under the reply, horizontally centered in the thread: one row per document with a PDF icon, the title, a line of detail — the repository, the author, the year, and the file size — a two-line snippet when the search sent one, and an arrow. The reply itself carries one or two short sentences and names documents in prose if it helps; it does not paste the links.
- [x] Each row is a link to the PDF itself and opens in the browser. The card is stored with the reply, so a chat reopened from `chats/` shows the same rows and the same download controls.
- [x] Every row has a download control, and the card header has **Download all**. Both open a folder picker over the app: **Files** and every folder under `files/`, with chevrons that open a branch, the chosen folder marked with a check, **New folder** under the current pick, and **Saves to `files/…`**. **Download** saves there; **Cancel**, Escape, or the dimmed backdrop closes the picker and saves nothing. The picker is the app’s own list of `files/` folders, not the macOS save dialog, because the PDF belongs in the workspace library.
- [x] **Download all** saves the rows that are not saved yet, three at a time. A row shows a spinner while its PDF is fetched, a green check when the copy is in the library, and a red warning with a short reason when the link fails. A status line under the list reads how many were saved and where, or how many failed. A saved row keeps its check, and its control downloads the PDF again as a new copy.
- [x] A saved PDF takes its name from the server’s `Content-Disposition`, else the row’s title, else the link. A name already used in that folder gets the next numeric suffix (`Book.pdf`, `Book 2.pdf`, …). The PDF appears in the Files module at once and opens in the PDF reader like any library PDF ([Files](../008-files/product.md#files)). Its project follows [Projects](../005-projects/product.md#projects).
- [x] A link that answers with an HTML page, a body that is not a PDF, an HTTP error, a body over 250 MB, or no answer within three minutes fails on that row and leaves the library untouched; the row still opens in the browser. The card writes no bytes on its own: only a download the user starts saves a PDF, through the path in [Files Implementation](../008-files/tech.md#files-implementation).
- [x] Internet Archive answers with no key: the app keeps items whose PDF is public, drops lending-library items, and links to the file. A Brave or Tavily key ([Settings → Search](../010-settings/product.md#search)) adds a web search on top, which reaches PDFs hosted outside the archive; those rows show the site as the source. OpenAlex answers with no key: a row shows the repository or journal that serves the file, the first author plus **et al.**, and the year, and a record with no PDF link is left out. An OpenAlex key ([Settings → Search](../010-settings/product.md#search)) only raises that source’s daily budget. A search that finds nothing, or whose providers all fail, says so in the reply, and the reply still saves.
- [x] The card holds at most twelve rows, one per link, even when the model searches more than once in a turn. Two documents that resolve to the same link make one row.
- [x] Hovering a row tints it `white/45` → `white/70` and underlines the title; the arrow and the download control beside it turn indigo. The title, the detail line, the snippet, and the card header keep their colors, as on the note card the model writes ([UI](#ui)), so a passing pointer does not recolor the text. The arrow and the download control are the same size, in one column at the right of the row; each gets the same white background and indigo ring when hovered or focused. Hover belongs to the row alone: pointing at the reply above the card, at the card header, or at another row leaves every other row as it is. Keyboard focus draws the same tint plus an indigo ring inside the row, and underlines the title.

### Document Search Mode

- [x] Send in **Document Search** runs one search before the model is called. The prompt is the query, trimmed the same way `find_documents` trims one, and only the checked sources answer: Internet Archive, Scientific Papers, the keyed web search, or any of them.
- [x] While that search runs, the spinner row above the reply reads **Searching Internet Archive for “{query}”…**, **Searching OpenAlex for “{query}”…**, **Searching the web for “{query}”…**, or the checked names as one list joined with commas and **and** when more than one is checked — **Searching Internet Archive, OpenAlex and the web for “{query}”…**. It clears before the reply streams.
- [x] The documents the search finds are the reply’s document card, the same card `find_documents` fills, with the same rows, download controls, and stored state. The model answers from that one list in one or two short sentences: what was found, and the documents that answer the prompt. It does not paste links, and it does not search a second time in that turn.
- [x] A checked source never crowds out another: the app takes rows from each answering source in turn, up to a fair share of the card, and fills any room left in source order. Two documents that resolve to the same link still make one row.
- [x] A search that finds nothing still answers: the reply says plainly that nothing was found, keeps the search’s own reason in the thread, and saves. A provider that fails is named the same way.
- [x] The mode changes only where the reply comes from. Attachments, quoted passages, the model menu, note creation, Edit, Retry, and Copy behave as in **Agent**.
- [x] Changing the mode or a source check saves at once on a chat already written under `chats/`, so the chat reopens in that mode. On Home and in a chat that has not been sent yet, the change is kept until the first send writes the chat file with it.

### Cost and Focus

- [x] **Show chat cost** is off until turned on in Settings → Chat. On, each reply shows its model, tokens, and estimated price, and the thread shows **This chat**. Prices are estimates from token counts and published list prices, not a provider invoice.
- [x] The price under a reply uses the model that answered that turn, so a later model change does not rewrite earlier prices.
- [x] A new chat, Home, and a side chat put the caret in the composer when they open.
