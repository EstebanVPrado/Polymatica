---

Created on: 2026.11.23
Updated: 2026.11.24

---

This document is the specification documentation for the minimal viable product (MVP) of Polymatica AI.

The MVP is a product with a small set of functional features. The MVP in my definition, is not a product with a lot of half baked features, it is a product with only half, but functional features.

Build the MVP inside the `/app` folder.

# Polymatica AI — Spec

# 1. Product

Polymatica AI is an app that I am building for myself to do research in theoretical physics and philosophy of physics, as well as for business and coding. 

## Main Features

Below is an overview of the main features. They will be described in detail in later sections.

Main Features: 
- Basic UI: Side Bar, and Workstation.
- Welcome screen: full-screen entry with the Polymatica AI name over a Roman fresco; project selection on the right (no sign-in gate in MVP).
- File Explorer: A file explorer in the side bar to explore files in the workspace - the folder that contains `.daedalus/`.
- Notes: 
  - Note explorer: Side bar section to explore workspace files. 
  - Notes are Notion like notes. Implementation with the open source BlockNote library. Notes are `.md` files. 
  - There are custom note blocks: 
    1. References: (table component to store citations like Mendeley) compiled from `.bib` to BlockNote component.
    2. Paper Cards: custom BlockNote component showing {paper citation, notes, chat with paper button, add to bibliography button}
- Chats: The user can chat with a chatbot. The composer has three modes: Chat, Literature Review, and Polymath. The chats are stored in `.json` files.
- PDF: A `.pdf` in the workspace opens in a viewer. Highlighted text can be sent to a chat beside the file.
- Settings: API keys live in `.daedalus/.env` and are entered from Settings (same source of truth). Sidebar layout for the open workspace is stored in `workspace.json`.

## UI for the MVP
Inside the app, the sidebar and the workstation are the main components.

!!! Copy the UI of the components from the ux-playground !!! 

### Workstation

In the UI, the work station is the main working section, located to the right of the side bar. Use the style from the ux-playground.

These are the main features of the workstation:
- Tabs: 
  - Tabs live in the top bar, in the same place as Notion's tabs.
  - Tabs open notes, chats, PDFs, and project files (`.env`, `workspace.json`).
  - The bar under the tabs does not show the file path.
  - Double-clicking empty space in the tab bar toggles the window between its current size and the full screen. A double-click on a tab, button, or field does not.
  - The `+` on a tab strip creates a note in that pane. Closing a tab is the `×` on the tab, the middle mouse button, or ⌘W.
- Split screen: 
  - Styled like Cursor. 
  - A split control in the tab bar opens a second pane. ⌘\ does the same.
  - Single pane is the default. Each pane has its own tab strip at the same vertical position, with its own tab navigator. Tabs can be dragged between panes. Closing every tab in one pane leaves the other pane as the workstation. Closing the last tab in the only pane shows the home chat (see Home).

Keyboard shortcuts, also in the File menu:

- ⌘N creates a note. ⌘⇧N creates a chat. ⌘T creates a note in the focused pane.
- ⌘W closes the focused tab.
- ⌘, opens Settings.
- A new note puts the caret in the title. A new chat puts the caret in the composer.

### Sidebar

Compact, resizable, Notion-like. Implementation based in ux-playground.

Features of sidebar:
- Search bar: sits in an elevated field. No logo or product name above it.
- Four side bar modules: Projects, File explorer, Notes, and AI Chat. Projects sits under the search field. 
  - All modules collapsible with chevron. The chevron keeps a pointer cursor.
  - Hovering a chat, note, folder, or file shows a `…` menu.
  - Drag a section title to reorder. The order is saved in `.daedalus/workspace.json` under `sidebar.moduleOrder` (`projects`, `files`, `notes`, `chat`). A missing module is inserted where it sits in that default order.
  - Folders start collapsed.
- Profile under the sidebar: emoji, username, divider, workspace list, Log out (closes the active workspace and returns to the welcome screen). Settings opens only from that menu. The menu does not show the workspace path or a plan line.
- **+ New workspace** in that menu asks whether to open a folder that already exists or to create one. Create asks for a name, an optional emoji, and a parent folder, then scaffolds `.daedalus/` and opens it. Open uses the native folder picker and remembers the folder in the catalog.
- Settings is a Notion-style dialog over the app. Three sections:
  - **General** — workspace name and emoji, written to `workspace.json`.
  - **Models** — provider API keys and Azure connection fields, written to `.env`.
  - **Sidebar** — **Show file system**. Off hides the File System module. The choice is `sidebar.showFileSystem` in `workspace.json`. Default is on.

Modules in sidebar:

### Notes sidebar module
- `+` button: New Note, New Folder. Note labels omit `.md`. A new note is `New note` (see Note editor).
- `…` menu on a note: **Rename**, **Duplicate**, **Delete**. The menu floats over the sidebar so the row below it does not cover the items.
  - **Rename** replaces the label with a text field. The field shows the file name without `.md`, and the name is selected. Enter, or leaving the field, renames the `.md` file in place. Escape cancels and leaves the file as it was. A blank name is ignored. `/` and `\` are dropped. If that name is already used in the same folder, the file becomes `{name} 2.md`, then `{name} 3.md`, and so on. The note body is not rewritten. Front matter `title` and `path` are updated to the new file. An open tab follows the renamed file, and the note title in the editor follows the new file name.
  - **Duplicate** copies the note in the same folder. The copy is `{name} copy.md`. If that name exists, it is `{name} copy 2.md`, then `{name} copy 3.md`. The copy keeps the body, icon, and blocks. Its front matter `title` and `path` match the new file. The copy opens in the workstation.
  - **Delete** removes the `.md` file and closes any tab that had it open.
- User can drag and drop notes from sidebar to a chat context window

### AI Chat sidebar module
- `+` button: new chat. Chat labels omit `.json`.
- `…` menu on a chat: **Rename**, **Duplicate**, **Delete**. The menu behaves like the note menu.
  - **Rename** edits the label in the row, without `.json`. Enter, or leaving the field, renames the `.json` file. Escape cancels. A blank name is ignored. A name already used in that folder gets the next numeric suffix. The chat's `file` field is updated to the new filename. An open tab follows the renamed file.
  - **Duplicate** copies the chat in the same folder as `{name} copy.json`, then `{name} copy 2.json`. The copy keeps the messages, the selected model, the mode, and the literature state. It opens in the workstation.
  - **Delete** removes the `.json` file and closes any tab that had it open.
- User can drag and drop chats/notes from sidebar to a note as a custom note block with a hyperlink button to open the referenced chat/note.

### Projects sidebar module

Projects group notes, chats, and files inside the open workspace. They are not the workspace itself.

- `+` creates a project named `New project` (then `New project 2`, and so on) and selects the name so it can be renamed immediately.
- Creating a project creates `projects/<slug>/`. The slug is the name in lowercase, with spaces and punctuation turned into underscores: `New project` is stored at `projects/new_project`. A taken slug gets `_2`, `_3`, and so on. A hidden `.project.json` in the folder stores the label shown in the sidebar. The folder is also visible in the file explorer. The `projects` folder itself is not a project and cannot be renamed or deleted.
- `…` on a project: **New note**, **New chat**, **Rename**, **Delete**. Rename changes the label and moves the folder to the new slug. Delete removes that project folder and everything stored in it, after a confirmation, and closes tabs that had those files open.
- `+` on a project, and `+` on a folder inside it, offers **New note**, **New chat**, **New folder**, **Add file from system…**, and **Add folder from system…**. A new folder is `New Folder 1`, then `New Folder 2`. Its name is selected so it can be renamed immediately. Folders nest. Notes and chats created here are stored in that folder, and they still appear in the Notes and Chat modules.
- A project row lists the notes, chats, folders, and files stored in its folder. Drag a note, chat, or file onto the row to move it into the project.
- `…` on a note, chat, or file: **Add to project** lists projects and moves that item into the chosen folder. **Remove from project** sends a note back to `notes/`, a chat back to `chats/`, a bibliography back to `refs/`, and any other file to the workspace root. An open tab follows the move.
- Notes and chats stored in a project still appear in the Notes and Chat modules. The row shows the project name.

### File explorer sidebar module

The workspace file explorer lives inside the sidebar. Analogous to the Cursor Workspace in its sidebar and how it currently is in mocked in the ux-playground. 

Features:
- The `+` button: New File/Folder, Add File/Folder. The file tree shows real extensions and treats notes and chats as normal files.
- `…` on a file, or on a folder you created: **Rename** and **Delete**. Rename edits the name in the row. Enter, or leaving the field, renames it on disk. Escape cancels. A blank name is ignored. A taken name gets the next numeric suffix. There is no Duplicate action in the file explorer. The `notes`, `chats`, `refs`, and `.daedalus` rows are section labels; renaming one of those changes the label in the sidebar only.
- Every folder starts collapsed, including `.daedalus`, `chats`, `notes`, `refs`, and project folders. Click a folder to expand it.
- Each folder with a .deadalus/ folder in it defines a workspace, the workspace metadata is stored in .deadalus/. Use the style from the ux-playground. Here is an example of the tree structure of the file explorer:
  ```
  <project>/
    .daedalus/
      .env
      workspace.json
    chats/
    notes/
    refs/
    projects/
      new_project/
  ```

  - `.env`: provider API keys (and Azure endpoint, deployment, API version).
  - `workspace.json`: workspace metadata and preferences (name, emoji, contact email, sidebar module order, whether the file system is shown). A new workspace also has `homePending: true` until the user leaves the home chat.
  - `chats/`: the folder that contains the chats with the chatbot, save as `.json`.
  - `notes/`: the folder where notes are saved as `.md`
  - `refs/`: the folder where bibliograpies are are saved as `.bib`.


MVP Workspace Seed Data:
- App files live under repo-root `daedalus_mvp_folder/.daedalus/` (`.env`, `workspace.json`). Notes, chats, and refs live beside that folder.
- 2–3 chats and 2–3 notes adapted from the UX playground (including Welcome, references, and a literature-review example).
- Single workspace entry in `workspace.json`: **Esteban Inc.**, with the contact email folded into that file.

## Welcome screen (workspace selection)

The app opens on a welcome screen modeled on the UX playground login layout (fresco on the left, the Polymatica AI name over it). There is **no login or account step** in the MVP; the user picks a workspace folder first. The screen says workspace, not project. A project is a folder inside an open workspace (see Projects).

Right column (top to bottom):

1. **Create a new workspace** — inline form for name and parent folder; creates `<parent>/<name>/` and scaffolds `.daedalus/`.
2. **Open an existing workspace** — native macOS folder picker (`openDirectory`); opens the chosen folder and remembers it in the app catalog.
3. Filter field and refresh control.
4. **Your workspaces** — recent and bundled workspaces; click a row to open. A workspace with an emoji shows that emoji. One without an emoji shows the folder icon. Each row has a remove control that drops the workspace from the list **without deleting files on disk** (catalog + optional hide list in `daedalus-projects.json` under app userData).

On launch, if a workspace was last active and still exists, the workstation opens directly. Otherwise the welcome screen is shown.

A workspace that was just scaffolded opens on the home chat, not on a note. `homePending` in `workspace.json` records that. Sending a message from home, creating a note or chat, or opening a file clears the flag. The next launch of that workspace opens the welcome note, or the first chat if there is no welcome note.

Bundled MVP sample: `daedalus_mvp_folder` appears in the list when present beside the app; removing it only hides it from the list until the user opens it again via the folder picker.

## Main Workstation Tabs

### Note editor 

The note editor in the workstation is a Notion-like block editor implmemented with BlockNote. 

! Use the style from the ux-playground !

New note:
- The file is `New note.md` in the target folder. If that name exists, use `New note 2.md`, then `New note 3.md`, and so on.
- The title field is empty. Its placeholder is **New note**. The sidebar and the tab show that file name without `.md`.
- There is no icon. Hovering the title shows **Add icon**. An icon the user picks is stored in the note front matter and shown on the note and in the sidebar. Notes that already have an icon keep it.
- The body is one empty paragraph. No heading, and no starter sentence such as “Untitled Note” or “Start typing here…”.
- Enter, or leaving the title field, renames the file to the typed title. A title that is already taken gets the next numeric suffix. Clearing the title on a note that still has a generated `New note` name leaves that file name as it is.
- Enter while the caret is in the title inserts one empty paragraph at the top of the note and puts the caret there. The title text stays. The filename save may still run, but it must not remount the editor, flash the block highlight, or move the caret back to the title.

Features of Note editor:
- Blocks: 
  - Inside the note editor, with an open note, hovering a block shows a `+` and a drag handle on the left. Like in ux-playground.
  - The block that holds the caret is highlighted: a light gray background, with its `+` and drag handle visible. Enter moves that highlight to the new block below, including while the pointer is still resting on the previous block. After the pointer moves, hover highlights the block under it again. When the caret leaves the note, the highlight clears.
  - Clicking the empty space below the last block appends a paragraph and places the caret in it. If the note already ends on an empty paragraph, the click only moves the caret there. The clickable area fills the space under the note and remains below the last block when the note is scrolled to the end.
  - Blocks are created and changed from the keyboard: `/` at the start of a block, or after a space, opens the command menu. Characters after the slash filter it. Arrow keys move the highlight. Enter or Tab applies the command and deletes the slash query. Esc closes the menu and leaves the typed text. Commands: Text, Heading 1, Heading 2, Heading 3, Bulleted list, To-do list, Callout, and Code. Typing inside a code block does not open the menu.
  - Enter splits the block at the cursor and puts the caret in the new block below. That new block is the highlighted one. A heading, paragraph, or callout continues as a new text block. A bullet or to-do continues as the same kind of item. Enter on an empty bullet or to-do turns it back into text. Shift+Enter inserts a line break in a paragraph, callout, or code block. Inside a code block, Enter inserts a newline. Enter on an empty code block turns it into text.
  - Backspace at the start of a heading, list, or callout turns it into text. Backspace on an empty text block removes that block.
  - Typing stays in the same block. A save, or a reload of identical Markdown, must not move or drop the caret.
  - The grip (the six-dot handle) opens the block menu. Delete or Backspace while that menu is open deletes the block. The key is handled even if the grip's focus timeout has not run yet.
  - A right-click on highlighted text opens the editor menu: **Cut** (⌘X), **Copy** (⌘C), and **Send to chat**. ⌘Z undoes and ⌘⇧Z redoes edits in the note's own fields.
- Custome Blocks:
  - Paper card blocks: Notes may include `paperCard` blocks. (See "Literature Review — Atman is one" note example in ux playground.)
    - A paper card keeps Enter inside its own text. The references table is unchanged by those keyboard rules.
  - Reference table blocks: Notes may includes a `referencesTable` block. (See "references" note example in ux playground).

Note on-disk format:
- Ordinary prose blocks serialize as Markdown (headings, paragraphs, lists, to-dos, callouts, code fences).
- A `paperCard` serializes as a fenced `paper` block with YAML front matter and a body for the relation text:
  ```paper
  title: Attention Is All You Need
  authors: Vaswani et al.
  year: "2017"
  url: https://arxiv.org/abs/1706.03762
  sourceId: src-1
  ---
  How this paper relates to the question.
  ```
  Fields include title, authors, year, url (or DOI-derived URL), abstract when available, and `sourceId`. The note must round-trip through the editor with card actions intact.
- A `referencesTable` serializes as a Markdown table inside the note.

Paper card actions:
- **Chat with paper** — opens a new chat whose context is that paper's metadata and abstract (not a PDF).
- **Save claim** — appends a row to `notes/references.md`.

### AI chat

! Use the style from the ux-playground !

One composer component is used on the home screen, in an open chat, and after Add to Chat. It is a rounded bar on a white field with a zinc border. It keeps that look when the caret is outside the field. The send control is a gray circle with an up arrow. The bar holds `+`, the prompt, a mode chip, and a model menu. An empty chat shows a title and that field, centered, on a flat background. A thread is reusable.

The mode control is a colored chip with an icon, the mode name, and a chevron: green **Chat**, orange **Literature Review**, violet **Polymath**. The menu lists the three modes and their one-line descriptions. Shift+Tab, while focus is inside the chat, cycles Chat → Literature Review → Polymath → Chat. Placeholders: "How can I help you today?", "Ask a research question…", and "Compare claims across fields…".

- **Chat** is a normal thread.
- **Polymath** uses the same thread. The main process prepends a harness: the model is an academic polymath who names the field of each claim, sets claims beside each other (agreement, conflict, assumptions), and offers a higher view only when the comparison supports it. Attached notes and files are the sources. The harness tells the model not to invent citations.
- **Literature Review** is the state machine below. In that mode a **Fields** control sits on its own row under the composer. The user picks one or more field and subfield pairs from a fixed academic catalog (philosophy, theology, physics, and the other fields in `shared/literatureFields.ts`), or types a custom pair. The chosen scopes are stored on the chat's literature state. They are appended to the OpenAlex query and named in the prompt that writes each paper card. No scopes means an unscoped search.

- Opening a chat always shows the thread, including when `.env` has no API keys. Missing keys must not blank the workstation.
- The model menu is a short static list. No live "list models" call in v1. Llama / OpenRouter-only rows from the playground do not ship. When at least one provider has a key in `.env`, only those providers appear. When none do, the menu lists every static model so the user can pick which provider they mean. The label still shows the chat's saved model.
- Sending a message, or approving a literature search, requires a key for the selected model's provider. If that key is missing, the composer shows **The API key for {provider} is missing.** The draft stays in the field, and no completion runs.
- Completions stream into the thread. If the provider returns an error, that error is the assistant message. The thread must not save an empty reply.
- An assistant reply is open text on the canvas, including while it is still streaming. There is no circle, sparkle, or other icon beside it. The reply is rendered as Markdown, including GitHub-style tables, headings, lists, and fenced code. A user prompt stays in the rounded bubble on the right.
- The Anthropic row is **Claude Sonnet 4.6** (`anthropic/claude-sonnet-4-6`, API id `claude-sonnet-4-6`). Claude 3.7 is retired. Claude Sonnet 5.5 rejects the temperature this app's AI SDK always sends, so v1 does not call it. A saved model id that starts with `anthropic/` still uses Sonnet 4.6.
- Each user prompt and each assistant reply has **Copy**. The latest message keeps the control visible; earlier messages show it on hover. After a copy, the icon confirms briefly.
- Each user prompt also has **Edit** and **Retry**, in that same row.
  - **Edit** opens the prompt in place. **Save** sends the revised text. **Cancel** or Escape leaves the thread unchanged. Cmd/Ctrl+Enter saves.
  - **Retry** sends the same prompt again.
  - Both drop that prompt, its reply, and every later turn, then run the completion again. Earlier turns stay. Notes attached to the prompt stay attached. In literature mode, the session returns to idle and the question runs again.

### Home

A workspace with `homePending: true` opens with no tabs. The workstation is the same chat screen, centered, and nothing is written to `chats/` yet. The first send creates `AI Thread N.json`, copies the draft (text, model, mode, attachments, literature scopes), starts the completion, opens that chat, and clears `homePending`.

### PDF viewer

A file whose extension is `.pdf` opens in the workstation, not as a download. The viewer shows the pages, the current page, and a zoom control. If the PDF has no selectable text, the toolbar says so.

Highlighting text shows an **Add to Chat** button at the pointer. ⌘L sends the same selection. The app opens a chat in the pane beside the PDF, creating `Chat — {file name}` in `chats/` when that PDF does not already have one. The selection is a quote card on the composer: a short rule, the source file name, and the text clamped to two lines (click to expand). The source file is an attachment chip next to it. The composer field stays empty. Both can be removed before send.

### Literature research (chat mode)

Build a harness with the following flow:
1. The user asks a question in the thread. Any selected fields and subfields travel with that question.
2. If the user did not attach sources, the assistant replies with suggested sources (from OpenAlex) as a message and waits for approval. There is no Paste URL or DOI field. The OpenAlex query is the question plus the chosen field and subfield names.
3. The user accepts a subset in a normal message.
4. The assistant runs the OpenAlex-backed search, then the selected model writes relation text for each approved source. The reply includes text and a Claude-style file card for the new review note.
5. The review note is a normal note in `notes/`. It opens in the split pane beside the chat. It holds a short overview and one `paperCard` per source.

See worked example in ux-playground: "According to Advaita Vedanta, why is the Atman Self numerically one and not many?".

# MVP Seed Data

These files are not mocked anymore.

Seed content is committed in `daedalus_mvp_folder`: notes, chats, and refs at the project root, and a single workspace **Esteban Inc.** in `.daedalus/workspace.json`.


# 2. Tech

Local Electron app for macOS. React renderer, Vite, Tailwind. No Next.js. No component library beyond what the ux-playground already uses (e.g. Lucide icons).

Process model: the Electron **main process** owns the open project folder, provider calls, and literature HTTP. A preload bridge exposes a typed API to the renderer. The renderer sends intents and receives streams and file events. No local HTTP sidecar. Context isolation on; Node integration off in the renderer.

Window: frameless, native `hiddenInset` title bar, traffic lights, macOS application menu.

App icon: the same simplified white wing on black as the UX playground (`ux-playground/build/icon.png`, 1024×1024), stored at `app/build/icon.png`. Development runs the Electron bundle in `node_modules`. On macOS, before the window opens, the main process calls `app.dock.setIcon` with that PNG so the Dock shows the wing. Packaged builds use the same file as electron-builder `mac.icon`.

Dock name: the macOS Dock tile says **Polymatica AI**, including in development. `app.setName('Polymatica AI')` only sets the process and menu-bar name. The Dock label is the name of the `.app` bundle. `electron .` launches `node_modules/electron/dist/Electron.app`, so the tile says Electron even if `CFBundleDisplayName` is changed. `electron:dev` and `electron:start` call `electron/run-daedalus.sh`, which runs `electron/ensure-dock-name.cjs`. That script keeps an APFS clone at `node_modules/electron/dist/Polymatica AI.app` (rebuilt when the Electron binary changes), sets `CFBundleName` and `CFBundleDisplayName` to Polymatica AI, sets `CFBundleIdentifier` to `com.polymatica.ai`, writes the same name into every `Contents/Resources/*.lproj/InfoPlist.strings`, and ad-hoc signs the clone. The shell script launches that clone. The tile shows Polymatica AI on the next launch. Packaged builds take the name from electron-builder `productName` (`Polymatica AI`), so the bundle is already `Polymatica AI.app`.

## 2.1. Frontend

| Area | Choice |
| --- | --- |
| Shell | Electron (macOS) |
| UI | React 18, Vite, TypeScript, Tailwind CSS 4 |
| Icons | Lucide |
| Note editor | [@blocknote/core](https://www.blocknotejs.org/) + React bindings |
| Chat Markdown | `react-markdown` and `remark-gfm` for assistant replies |
| PDF | `pdfjs-dist` in the renderer |
| Custom blocks | `paperCard` (BlockNote custom block); `referencesTable` as an atom/embedded React view with its own Markdown-table serializer |
| Layout state | Tabs, split panes, sidebar modules — client state in the renderer (same shapes as the playground) |
| Entry UI | Welcome screen (`WelcomeScreen` in `LoginScreen.tsx`); project catalog in Electron main |

### Editor responsibilities

- Re-check playground Enter / Backspace / slash-menu rules against BlockNote defaults; product rules in §1 win when they conflict.
- Load and save notes through main-process IPC: Markdown on disk ↔ BlockNote document, including `paper` fences and the references Markdown table.
- Block ids live in the editor session. They are not part of the file, so reparsing the same note must not replace the blocks the user is editing.
- Do not hold long-lived API keys or open file explorer handles in the renderer. Keys may appear only while Settings or the `.env` tab is open, and write back through the bridge.

### Chat UI responsibilities

- Render threads from chat `.json` loaded via IPC, including when no provider key is configured.
- Before a send or a literature approval, if the selected model's provider has no key, show the missing-key warning and do not call the main process.
- Stream assistant tokens as the main process pushes chunks. Surface a provider error as the assistant message.
- Copy copies that message's text. Edit and Retry rewind the thread at that user message, then send again through the same chat channel.
- Literature mode is a state machine in the chat (idle → awaiting approval → searching → complete), matching the playground phases; v1 is not a free tool-calling agent. Polymath mode is a normal completion with the harness above.
- Drag-and-drop attachments (notes, chats, files) use the same payload contract as the playground (`application/x-daedalus-item`). A PDF or note selection sent to chat is a `ChatQuote` plus a file attachment, not a `>` prefix in the prompt.

## 2.2. Backend

"Backend" means the Electron main process and the open project folder on disk. There is no hosted API for accounts or workspace data.

| Area | Choice |
| --- | --- |
| Process | Electron main + preload IPC |
| Project I/O | Node `fs` under the user-opened project folder |
| LLM | [Vercel AI SDK](https://sdk.vercel.ai/) in main; official provider packages for Anthropic, Azure OpenAI, DeepSeek |
| Models | Static allowlist per provider; stream with AI SDK; no OpenRouter in v1 |
| Literature index | [OpenAlex](https://openalex.org/) HTTP API (no API key; polite-pool contact email on requests) |
| Secrets | `.daedalus/.env` is the source of truth; main process reads it for provider calls |
| Project catalog | `userData/daedalus-projects.json`: `projects[]`, `activeRoot`, `hidden[]` (removed-from-list paths); legacy `daedalus-project.json` migrated on read |

### Main-process modules (shape)

1. **Project** — welcome flow; open/remember/forget/close project folders; `ensureProjectScaffold`; macOS folder dialogs; list/create/rename/duplicate/delete notes and chats; watch for external changes; read/write `workspace.json`. Preload runs with `sandbox: false` so the bridge can load shared IPC modules.
2. **Env / settings** — parse and write `.env`; map Settings UI fields to env vars (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AZURE_OPENAI_*`, `GOOGLE_API_KEY`, `DEEPSEEK_API_KEY`).
3. **Chat completion** — build provider client from AI SDK + configured key; stream into the requesting chat; persist messages to the chat `.json` file. Anthropic calls use `claude-sonnet-4-6`. Read error parts from the stream and persist that text instead of an empty assistant message. A send may include `rewindBeforeMessageId`: drop that message and everything after it before appending the new user turn. In literature mode, that rewind also resets the session to idle.
4. **Literature** — query OpenAlex for suggestions and approved-source enrichment; call the selected model to write card relation text; write the review `.md` (overview + `paper` fences); return a file card payload for the chat UI. Field scopes are normalized in `shared/literatureFields.ts` and appended to the search string.
5. **Chat modes** — `electron/polymath.ts` holds the polymath harness. Agent and polymath share the completion path; literature does not.
6. **IPC surface** — typed channels for project open/create/pick/close/forget, file create/rename/duplicate/delete, nested project folders, chat send/stream, literature steps, settings/env updates, clipboard read/write for the note menu, and window maximize. Rename and duplicate run in the main process. Duplicate is a byte copy in the same folder; the main process then rewrites a note's front matter `title` and `path`, or a chat's `file` field, so they match the new filename. The renderer never imports Node `fs` or provider SDKs, and it does not use `window.prompt` (Electron does not implement it). The File menu accelerators mirror ⌘N, ⌘⇧N, ⌘T, and ⌘W.

### Chat file shape

Chat `.json` holds messages, selected model id, `chatMode` (`agent` | `literature` | `polymath`), and literature session state (phase, research question, pending/approved sources, linked review note id, `scopes`). A scope is `{ fieldId, subfieldId, fieldLabel, subfieldLabel }`. Align field names with the playground `WorkspaceFile` / `ChatMessage` types unless a migration note is added later.

### Note serialization

- BlockNote Markdown export/import for standard blocks.
- Custom serializer/parser for ```` ```paper ```` fences ↔ `paperCard`.
- References table ↔ Markdown table rows with the column set in §1.

### OpenAlex usage

- Search by the user's research question; map results to title, authors, year, DOI/URL, abstract.
- Suggestions and post-approval enrichment both use OpenAlex.
- "Chat with paper" context = metadata + abstract from that result. A PDF the user opened as a file is read in the viewer; that viewer does not replace the OpenAlex abstract used by Chat with paper.
