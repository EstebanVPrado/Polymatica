---

Created on: 2026.11.22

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
- Login page.
- File Explorer: A file explorer in the side bar to explore files in the workspace - the folder that contains `.daedalus/`.
- Notes: 
  - Note explorer: Side bar section to explore workspace files. 
  - Notes are Notion like notes. Implementation with the open source BlockNote library. Notes are `.md` files. 
  - There are custom note blocks: 
    1. References: (table component to store citations like Mendeley) compiled from `.bib` to BlockNote component.
    2. Paper Cards: custom BlockNote component showing {paper citation, notes, chat with paper button, add to bibliography button}
- Chats: The user can chat with a chatbot which has two toggle modes: Agent and Literature Review. The chats ares stored in `.json` files. 
- Settings: API keys live in `.daedalus/.env` and are entered from Settings (same source of truth).

## UI for the MVP
Inside the app, the sidebar and the workstation are the main components.

!!! Copy the UI of the components from the ux-playground !!! 

### Workstation

In the UI, the work station is the main working section, located to the right of the side bar. Use the style from the ux-playground.

These are the main features of the workstation:
- Tabs: 
  - Tabs live in the top bar, in the same place as Notion's tabs.
  - Tabs open notes, chats, and project files (`.env`, `.settings`, `workspace.json`).
- Split screen: 
  - Styled like Cursor. 
  - A split control in the tab bar opens a second pane. 
  - Single pane is the default. Each pane has its own tab strip at the same vertical position, with its own tab navigator. Tabs can be dragged between panes. Closing every tab in one pane leaves the other pane as the workstation.

### Sidebar

Compact, resizable, Notion-like. Implementation based in ux-playground.

Features of sidebar:
- Search bar: sits in an elevated field. No logo or product name above it.
- Three side bar modules: File explorer, Notes, and AI Chat. 
  - All modules collapsible with chevron. The chevron keeps a pointer cursor.
  - Hovering a chat, note, folder, or file shows a `…` menu.
  - Drag a section title to reorder. 
  - Folders start collapsed.
- Profile under the sidebar: emoji, username, divider, workspace list, Log out. Settings opens only from that menu. The menu does not show the project path or a plan line.
- Settings is a Notion-style dialog over the app. One section: Models (provider API keys and Azure connection fields).

Modules in sidebar:

### Notes sidebar module
- `+` button: New Note, New Folder. Note labels omit `.md`.
- User can drag and drop notes from sidebar to a chat context window

### AI Chat sidebar module
- `+` button: new chat. Chat labels omit `.json`.
- User can drag and drop chats/notes from sidebar to a note as a custom note block with a hyperlink button to open the referenced chat/note.

### File explorer sidebar module

The workspace file explorer lives inside the sidebar. Analogous to the Cursor Workspace in its sidebar and how it currently is in mocked in the ux-playground. 

Features:
- The `+` button: New File/Folder, Add File/Folder. The file tree shows real extensions and treats notes and chats as normal files.
- Each folder with a .deadalus/ folder in it defines a workspace, the workspace metadata is stored in .deadalus/. Use the style from the ux-playground. Here is an example of the tree structure of the file explorer:
  ```
  <project>/
    .daedalus/
      .env
      workspace.json
      chats/
      notes/
      refs/
  ```

  - `.env`: provider API keys (and Azure endpoint, deployment, API version).
  - `workspace.json`: workspace metadata and settings.
  - `chats/`: the folder that contains the chats with the chatbot, save as `.json`.
  - `notes/`: the folder where notes are saved as `.md`
  - `refs/`: the folder where bibliograpies are are saved as `.bib`. 


MVP Workspace Seed Data:
- `.env`, `workspace.json`
- 2-3 chats (adapt examples from ux-playground)
- 2-3 notes (adapt examples from ux-playground)

## Login Page

Login is a full-screen page. Copy the style from the ux-playground.

## Main Workstation Tabs

### Note editor 

The note editor in the workstation is a Notion-like block editor implmemented with BlockNote. 

! Use the style from the ux-playground !

Features of Note editor:
- Blocks: 
  - Inside the note editor, with an open note, hovering a block shows a `+` and a drag handle on the left. Like in ux-playground.
  - Blocks are created and changed from the keyboard: `/` at the start of a block, or after a space, opens the command menu. Characters after the slash filter it. Arrow keys move the highlight. Enter or Tab applies the command and deletes the slash query. Esc closes the menu and leaves the typed text. Commands: Text, Heading 1, Heading 2, Heading 3, Bulleted list, To-do list, Callout, and Code. Typing inside a code block does not open the menu.
  - Enter splits the block at the cursor. A heading, paragraph, or callout continues as a new text block. A bullet or to-do continues as the same kind of item. Enter on an empty bullet or to-do turns it back into text. Shift+Enter inserts a line break in a paragraph, callout, or code block. Inside a code block, Enter inserts a newline. Enter on an empty code block turns it into text.
  - Backspace at the start of a heading, list, or callout turns it into text. Backspace on an empty text block removes that block.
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
- **Save claim** — appends a row to `.daedalus/notes/references.md`.

### AI chat

! Use the style from the ux-playground !

Composer is a Gemini-style rounded bar: `+`, the prompt, and a model menu. An empty chat shows a title and that field, centered, on a flat background. Mode switch in the composer: **chat** | **literature review**. A thread is reusable.

- The model menu is a short static list per configured provider. Only providers with a key in `.env` appear. No live "list models" call in v1. Llama / OpenRouter-only rows from the playground do not ship.
- Completions stream into the thread.

#### Literature research (chat mode)

Build a harness with the following flow:
1. The user asks a question in the thread.
2. If the user did not attach sources, the assistant replies with suggested sources (from OpenAlex) as a message and waits for approval. There is no Paste URL or DOI field.
3. The user accepts a subset in a normal message.
4. The assistant runs the OpenAlex-backed search, then the selected model writes relation text for each approved source. The reply includes text and a Claude-style file card for the new review note.
5. The review note is a normal note in `.daedalus/notes/`. It opens in the split pane beside the chat. It holds a short overview and one `paperCard` per source.

See worked example in ux-playground: "According to Advaita Vedanta, why is the Atman Self numerically one and not many?".

# MVP Seed Data

These files are not mocked anymore.

Seed the app database/files with 
- New real files based in the example notes and chats of the UX playground.
- Single workspace: Esteban Inc (only entry in `workspace.json`)


# 2. Tech

Local Electron app for macOS. React renderer, Vite, Tailwind. No Next.js. No component library beyond what the ux-playground already uses (e.g. Lucide icons).

Process model: the Electron **main process** owns the open project folder, provider calls, and literature HTTP. A preload bridge exposes a typed API to the renderer. The renderer sends intents and receives streams and file events. No local HTTP sidecar. Context isolation on; Node integration off in the renderer.

Window: frameless, native `hiddenInset` title bar, traffic lights, macOS application menu. App icon: simplified white wing on black, sized like other Mac app icons.

## 2.1. Frontend

| Area | Choice |
| --- | --- |
| Shell | Electron (macOS) |
| UI | React 18, Vite, TypeScript, Tailwind CSS 4 |
| Icons | Lucide |
| Note editor | [@blocknote/core](https://www.blocknotejs.org/) + React bindings |
| Custom blocks | `paperCard` (BlockNote custom block); `referencesTable` as an atom/embedded React view with its own Markdown-table serializer |
| Layout state | Tabs, split panes, sidebar modules — client state in the renderer (same shapes as the playground) |
| Auth UI | Existing login screen; session flag only |

### Editor responsibilities

- Re-check playground Enter / Backspace / slash-menu rules against BlockNote defaults; product rules in §1 win when they conflict.
- Load and save notes through main-process IPC: Markdown on disk ↔ BlockNote document, including `paper` fences and the references Markdown table.
- Do not hold long-lived API keys or open file explorer handles in the renderer. Keys may appear only while Settings or the `.env` tab is open, and write back through the bridge.

### Chat UI responsibilities

- Render threads from chat `.json` loaded via IPC.
- Stream assistant tokens as the main process pushes chunks.
- Literature mode is a state machine in the chat (idle → awaiting approval → searching → complete), matching the playground phases; v1 is not a free tool-calling agent.
- Drag-and-drop attachments (notes, chats, files) use the same payload contract as the playground (`application/x-daedalus-item`).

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
| Session | Local flag only (e.g. persisted preference / session key); no password database |

### Main-process modules (shape)

1. **Project** — open/remember a project folder; ensure `.daedalus` tree; list/create/rename/delete notes and chats; watch for external changes if needed; read/write `.settings` and `workspace.json`.
2. **Env / settings** — parse and write `.env`; map Settings UI fields to env vars (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AZURE_OPENAI_*`, `GOOGLE_API_KEY`, `DEEPSEEK_API_KEY`).
3. **Chat completion** — build provider client from AI SDK + configured key; stream into the requesting chat; persist messages to the chat `.json` file.
4. **Literature** — query OpenAlex for suggestions and approved-source enrichment; call the selected model to write card relation text; write the review `.md` (overview + `paper` fences); return a file card payload for the chat UI.
5. **IPC surface** — typed channels for project CRUD, chat send/stream, literature steps, settings/env updates, session. Renderer never imports Node `fs` or provider SDKs directly.

### Chat file shape

Chat `.json` holds messages, selected model id, `chatMode` (`agent` | `literature`), and literature session state (phase, research question, pending/approved sources, linked review note id). Align field names with the playground `WorkspaceFile` / `ChatMessage` types unless a migration note is added later.

### Note serialization

- BlockNote Markdown export/import for standard blocks.
- Custom serializer/parser for ```` ```paper ```` fences ↔ `paperCard`.
- References table ↔ Markdown table rows with the column set in §1.

### OpenAlex usage

- Search by the user's research question; map results to title, authors, year, DOI/URL, abstract.
- Suggestions and post-approval enrichment both use OpenAlex.
- "Chat with paper" context = metadata + abstract from that result. Full-text PDF is out of scope for v1.
