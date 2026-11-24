# Features

Polymatica AI is a local-first macOS workstation for notes and AI chat. The prototype mocks every backend call. The app name is Polymatica AI. The signed-in user is Esteban's Polymatica AI, in a single workspace named Esteban Inc.

- Tabs show the UI screens below. Tabs live in the top bar, in the same place as Notion's tabs.
- Split screen, styled like Cursor. Single pane is the default. A split control in the tab bar opens a second pane. Each pane has its own tab strip, at the same vertical position, with its own tab navigator. Tabs can be dragged from one pane to the other. Closing every tab in one pane leaves the other pane as the workstation.
- Clicking the literature-review note card in a chat opens that note in the other pane and leaves the chat scroll position where it was.
- Opening a chat tab scrolls that conversation to the bottom.
- Notes, chats, and files can be dragged into a chat, the same way a file is sent in Claude.
- Notes can have an emoji, the same way a Notion page does.
- Login is a full-screen page in the TensorWave style, with a Greek or Roman image of Daedalus, dimmed slightly. A dev button signs in a test user. Log out lives in the profile menu.

# Backend

AI conversations and notes are stored locally. The vault root is `~/Documents/DaedalusVault`. App data lives in `.daedalus`:

```
.daedalus/
  .env
  .settings
  workspace.json
  chats/
  notes/
    references.md
```

- Chats are `.json` files in `.daedalus/chats`.
- Notes are `.md` files in `.daedalus/notes`.
- `chats` and `notes` are ordinary folders inside `.daedalus`. They were moved there from vault-root `.chats` and `.notes`, and the leading dots were dropped.
- `.env` holds provider API keys. `.settings` holds workspace settings. `workspace.json` holds workspace metadata (`daedalus.workspace.v1`) and lists only Esteban Inc. The file tree does not give `workspace.json` a special emoji. Plan and member-count text is not stored.
- LLM calls are mocked. Keys are entered in Settings and kept with the workspace. Settings providers are Anthropic, OpenAI, OpenAI (Azure), Google Gemini, and DeepSeek. OpenRouter and Anthropic-on-Azure were removed from Settings. The original router choice was OpenRouter; that route is deferred.
- The activity log (filesystem, IPC, model calls) is a mock console, not a control in the main chrome.

# Frontend

Local Electron app for Mac. The UX playground is React, Vite, and Tailwind. The window is frameless, with the native hidden-inset title bar, traffic lights, and the macOS menu. The app icon is a simplified wing: white wing, black background, sized like other Mac app icons.

The UI is light. The sidebar is compact, resizable, and styled like Notion's sidebar.

- Search sits in an elevated field. There is no logo or product name above it.
- Three modules are stacked and each can collapse: File System, Notes, and AI Chat. Drag a section title to reorder it. The chevron keeps a pointer cursor. Folders start collapsed.
- Notes gets a `+` with New Note and New Folder. AI Chat gets a `+` that starts a new chat. Chat rows have no emoji. The chat label omits `.json`. The file tree shows real extensions and treats notes and chats as normal files.
- Hovering a chat, note, folder, or file shows a `…` menu.
- The profile sits under the sidebar: emoji, username, a divider, the workspace list, and Log out. Settings opens only from that menu. The menu does not show the vault path or a plan line.
- Settings hovers over the app as a dialog, in the Notion style. It has one section, Models, for provider API keys.

Chrome that was removed: the Electron-mockup chip, pane labels, the vault-sync bar, the Local chip, the file-count line, the path-bar extension chips, the Saved-locally check, the raw `.md` / `.json` view toggles, the editor hint line, Generate Blocks with AI, the per-block AI Expand and Shorten actions, the per-block up, down, and delete hover controls, the Add Paragraph, Add To-Do, Add Callout, and Add Code buttons under the note, Ask AI in Split, the top-right `…` menu, the separate agent sidebar, and its feature toggle. Split panes stay available without a feature toggle.

# UI Screens

1. Notion-like note editor (BlockNote). Hovering a block shows a `+` and a drag handle on the left, like Notion, and nothing on the right. Literature-review notes include `paperCard` blocks. The references note includes a `referencesTable` block.
2. AI chatbot. The composer is a Gemini-style rounded bar: `+`, the prompt, and a model menu. An empty chat shows a title and that field, centered, on a flat background. The mode switch sits in the composer: **chat** | **literature review**. A thread is reusable.
3. File system sidebar, rooted at `.daedalus` (`chats`, `notes`, `.env`, `.settings`, `workspace.json`).
4. **References** note — `.daedalus/notes/references.md` is a normal note with a references table block.

## Note editor

Blocks are created and changed from the keyboard, the same way as a Notion page.

- `/` at the start of a block, or after a space, opens the command menu. Characters after the slash filter it. Arrow keys move the highlight. Enter or Tab applies the command and deletes the slash query. Esc closes the menu and leaves the typed text.
- Commands: Text, Heading 1, Heading 2, Heading 3, Bulleted list, To-do list, Callout, and Code. Typing inside a code block does not open the menu.
- The `+` inserts an empty text block below. The handle opens Turn into, with the same commands plus Delete.
- Enter splits the block at the cursor. A heading, paragraph, or callout continues as a new text block. A bullet or to-do continues as the same kind of item. Enter on an empty bullet or to-do turns it back into text. Shift+Enter inserts a line break in a paragraph, callout, or code block. Inside a code block, Enter inserts a newline. Enter on an empty code block turns it into text.
- Backspace at the start of a heading, list, or callout turns it into text. Backspace on an empty text block removes that block.
- A paper card keeps Enter inside its own text. The references table is unchanged.

## Literature Research (chat mode)

Literature research is a mode of the chatbot. It is not its own sidebar module.

- The user asks a question in the thread.
- If the user did not attach sources, the assistant replies with suggested sources as a message and waits for approval. Suggestions are mocked.
- The user accepts a subset in a normal message. There is no Paste URL or DOI field.
- The assistant runs a mocked search, then replies with text and a card for the new review note, in the Claude file-card style.
- The review note is a normal BlockNote note in `.daedalus/notes/`. It opens in the split pane beside the chat. It holds a short overview and one `paperCard` per source: title, how the paper relates to the question, and two actions — Chat with paper (opens a new chat) and Save claim (writes a row on the references note).
- Worked example, stored as a chat and a note: "According to Advaita Vedanta, why is the Atman Self numerically one and not many?" The script is a user question, ten suggested sources, the user accepting four, then the assistant's reply and the literature-review card.

## References (note)

References are a normal note, on the same idea as a Notion page that contains a database. There is no References module and no `.references` folder.

- Path: `.daedalus/notes/references.md`
- The note has a title, prose, and one `referencesTable` block.
- The block is an editable spreadsheet. On disk it is a Markdown table inside the note.
- Columns: claim, paper_title, authors, year, url, doi, venue, quote, tags, lit_review_note_id, created_at.
- Save claim on a paper card appends a row to this note. The data in the prototype is mocked.
