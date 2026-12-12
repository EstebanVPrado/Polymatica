# Settings

The gear in the footer and ⌘, open this dialog over the app. It is not a tab. The X, the dimmed backdrop, and Escape close it. Pressing ⌘, again or clicking the gear also closes it. The dialog is a solid surface on a dimmed backdrop ([Design System](../../design-system.md#accessibility-and-fallbacks)); its rail, model panels, fields, toggles, and emoji picker follow the same system. It is portaled to the document body, so it never sits inside a shell panel.
- [x] The left rail is headed **Workspace** and lists General, Appearance, Models, Search, Notes, and Chat.

## General

- [x] **General** edits the workspace name, user name, and emoji, stored in `.polymatica/workspace.json`.
- [x] **Workspace Name** is the name on the sidebar profile button. Pressing Enter, leaving the field, or closing the dialog saves the trimmed name to `.polymatica/workspace.json`. A blank name is ignored, and the field returns to the stored name. The workspace name’s first letter is stored as the initial.
- [x] **User Name** is the person’s name, stored in `.polymatica/workspace.json` and shown as the author of note comments and suggestions ([Comments](../006-notes/006-02-canvas-note-editor/product.md#comments), [Suggestion](../006-notes/006-03-suggestion/product.md#suggestion-card)). Pressing Enter, leaving the field, or closing the dialog saves the trimmed name; a blank name is ignored, and the field returns to the stored name. The field may stay empty and shows the placeholder **User name**.
- [x] **Icon** shows the workspace emoji, or the workspace name’s initial when there is no emoji. The button opens the emoji picker. A choice is written to the workspace at once. **Remove** clears the emoji. **Random** picks one and leaves the picker open. Escape, or a click outside the picker, closes the picker and leaves the dialog open.

## Appearance

- [ ] **Appearance** chooses the UI Mode for this machine: **Glass** (default), **Light**, or **Dark**.
- [ ] **UI Mode** is stored as `polymatica.uiMode` in `localStorage` on this machine, not in the workspace; a missing or unrecognized value means **Glass**.
- [ ] **Glass** is the liquid glass shell: the colored wallpaper shows through translucent panels ([Design System](../../foundation/design-system.md#ui-modes)).
- [ ] **Light** replaces the glass with opaque light surfaces, with no wallpaper and no blur.
- [ ] **Dark** is an opaque dark shell with light text and dark hairlines, with no wallpaper and no blur; the accent colors stay.
- [ ] A chosen mode applies at once to the shell, dialogs, menus, fields, notes, and file previews, without restarting the app. A PDF page keeps its white paper.

## Models

- [x] **Models** holds the provider API keys, written to `.polymatica/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`) and DeepSeek (`DEEPSEEK_API_KEY`). Each row masks its key; an eye icon reveals it, a trash control clears it, and a row with a key reads **Configured**.
- [x] Each change is written to `.polymatica/.env` as it is made. That file is what the chat uses to decide which providers have a key.
- [x] The optional search keys — Brave, Tavily, and OpenAlex — live in **[Search](#search)**, not here.

### Active Models

Each provider offers more than one model. The user turns on the models the chat menu should list.

- [x] **Models** block: Under the key field of the selected provider row, a full-width panel lists that provider’s models, indented under the row ([Design System](../../design-system.md#surfaces)).
- [x] Model row: A row shows the model name, then its context window ([Design System](../../design-system.md#typography)), then a check control.
- [x] Check control: The control is a checkbox, not a switch. The whole row is one click target — name, context-window line, and box — and Space or Enter toggles it when the row has focus.
- [x] **Storage:** Each check or uncheck immediately rewrites `ACTIVE_MODELS` in `.polymatica/.env` as a comma-separated list of model ids.
- [x] Default: A workspace with no `ACTIVE_MODELS` line treats every model of a provider that has a key as active.
- [x] Clearing a key: When a provider’s key is cleared, its model choices are kept. The block remains visible but disabled, with the hint **Add a key to choose models.**
- [x] No active model: When the user unchecks every model of a provider, the block says **No models active.**
- [x] Chat model menu: The menu groups models under their provider name and hides a provider with no active model. With no model active anywhere, it says **No models active** and offers **Choose models**, which opens Settings on Models.
- [x] Which model a new chat starts on is set in **[Default model](#default-model)** below.

### Default Model

The user picks the model that a new chat starts on. Without a pick, a new chat starts on the first active model in the chat menu.

- [x] **Default model** row: A full-width row under the provider rows shows **Default model**, then the chosen model’s name and provider, then a menu. It sits on the same panel as the models blocks.
- [x] Picker: The menu groups the active models under their provider name, the same as the chat model menu, and leaves out a provider with no key. The chosen model carries a check.
- [x] Choosing: Clicking a model writes its id at once to `.polymatica/.env` as `DEFAULT_MODEL`, and the row shows that model.
- [x] No default: With no `DEFAULT_MODEL` line, the row reads **First active model** and new chats start on the first active model in the chat menu.
- [x] Clearing: **Reset** removes `DEFAULT_MODEL` from `.polymatica/.env`, and the row returns to **First active model**.
- [x] No choices: When no model is active at all, the row is disabled and reads **No models active.**
- [x] Unusable default: When `DEFAULT_MODEL` names a model that is unchecked, belongs to a provider with no key, or is not in the catalog, the app ignores it and starts new chats on the first active model. The stored id is left as it is until the user picks again.
- [x] Mark in the chat menu: The default model carries **Default** beside its name in the composer’s model menu.
- [x] Existing chats: The default only sets the model of a new chat. A chat that already has messages keeps the model it used, and the composer’s model menu lists that model under **In this chat** until the user picks another model.

### Model Catalog

The ids and context windows are the ones the providers publish in November 2026. Prices are not shown.

- [x] Anthropic lists four models. A menu id is `anthropic/<model>`, where `<model>` is the string the Anthropic client sends.
  - [x] Claude Sonnet 5.5 (`anthropic/claude-sonnet-5-5`), 1M tokens.
  - [x] Claude Opus 5.5 (`anthropic/claude-opus-5-5`), 1M tokens.
  - [x] Claude Haiku 5.5 (`anthropic/claude-haiku-5-5`), 1M tokens.
  - [x] Claude Fable 5.2 (`anthropic/claude-fable-5-2`), 1M tokens.
- [x] DeepSeek lists two models. The menu id is the string the DeepSeek client sends.
  - [x] DeepSeek Flash (`deepseek-flash`), 1M tokens. It is served by DeepSeek-V4.1-Flash-1017.
  - [x] DeepSeek V4 Pro (`deepseek-v4-pro`), 1M tokens. It is served by DeepSeek-V4-Pro-0813.
- [x] The window also sets how much of a PDF a prompt may carry ([Chat Documents](../007-ai-chat/tech.md#chat-documents)).

## Search

- [x] **Search** holds the optional search keys the chat uses to find documents and papers online, written to `.polymatica/.env`.
- [x] The rows are Brave Search (`BRAVE_SEARCH_API_KEY`), Tavily (`TAVILY_API_KEY`), and OpenAlex (`OPENALEX_API_KEY`). Each row behaves like the Models key rows: masked, revealed by the eye, cleared by the trash control, and marked **Configured** when a key is set.
- [x] Each change is written to `.polymatica/.env` as it is made. These keys decide which sources answer the chat’s document search ([AI Chat UX](../007-ai-chat/product.md#ux)). Internet Archive and Scientific Papers always answer; Brave or Tavily adds a web search, and with both keys, both answer. OpenAlex needs no key, and its key only raises that source’s free daily budget.
- [x] A Brave or Tavily key is also what lets **Internet Search** be checked in the composer’s Document Search panel ([Document Search Sources](../007-ai-chat/product.md#document-search-sources)). Without either key, that row is disabled and says to add one here. The source choice itself is made in the composer, not in this panel.

## Notes

- [x] **Notes** holds the note settings, stored on this machine.
- [x] **New note position** is **Top** (default) or **Bottom**, stored as `polymatica.newNotePosition` in `localStorage` on this machine. **Top** inserts a new note above its siblings and **Bottom** below; any missing or unrecognized value means **Top**. See [Notes](../006-notes/product.md#notes).

## Chat

- [x] **Chat** holds the chat display settings, stored on this machine.
- [x] **Show chat cost** is off by default. The choice is `polymatica.showConversationCost` in `localStorage` on this machine, not in the workspace. When on, a thread with billing data shows **This chat** with the estimated price and token total, and each assistant reply shows its model, token count, and price, estimated from token counts and published list prices. The time under a reply is unchanged. There is no Cost button in the chat.
