# Settings

The gear in the footer and ⌘, open this dialog over the app. It is not a tab. The X, the dimmed backdrop, and Escape close it. ⌘, and the gear close it when it is already open. It is one solid white sheet on a dimmed backdrop, not glass ([App Style](../../design-system.md#app-style)): the rail, the light model panels, the fields, the toggles, and the emoji picker keep their zinc surfaces, and the dialog is portaled to the document body so it never sits inside a glass panel.
- [x] The left rail is labeled Workspace and lists:
  - General
  - Models
  - Search
  - Notes
  - Chat

## General

- [x] **General** edits the workspace name and emoji, written to `workspace.json`.
- [x] **Name** is the name on the sidebar profile button. Enter, leaving the field, or closing the dialog writes the trimmed name onto the active workspace in `.polymatica/workspace.json`. A blank name is ignored and the field returns to the stored name. The first letter is stored as the initial.
- [x] **Icon** shows the workspace emoji, or that initial when there is no emoji. The button opens the emoji picker. A choice is written at once. **Remove** clears the emoji. **Random** picks one and leaves the picker open. Escape, or a click outside the picker, closes the picker and leaves the dialog open.

## Models

- [x] **Models** holds the provider API keys, written to `.polymatica/.env`.
- [x] The rows are Anthropic (`ANTHROPIC_API_KEY`) and DeepSeek (`DEEPSEEK_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] Each change is written to `.polymatica/.env` as it is made. That file is what the chat uses to decide which providers have a key.
- [x] The optional web search keys live in **[Search](#search)**, not here.

### Active Models

Each provider offers more than one model. The user turns on the models the chat menu should list.

- [x] **Models** block: Under the key field of the selected provider row, a block lists that provider’s models. It appears when that row is selected. It sits full width, indented under the row, on a light panel.
- [x] Model row: A row shows the model name, then its context window in small type, then a check control.
- [x] Check control: The control is a checkbox, not a switch. The whole row is one click target: the name, the meta line, and the box all toggle the model. Space and Enter toggle it when the row has focus.
- [x] Where the choice is stored: Every check and uncheck is written at once to `.polymatica/.env` as `ACTIVE_MODELS`, a comma-separated list of model ids.
- [x] Default: A workspace with no `ACTIVE_MODELS` line treats every model of a configured provider as active.
- [x] Clearing a key: Clearing a provider’s key leaves its model choices as they are. The block stays, its rows are disabled, and a hint reads **Add a key to choose models.**
- [x] No active model: With every model of a provider unchecked, the block says **No models active.** and that provider does not appear in the chat model menu.
- [x] Chat model menu: The menu groups models under their provider name and hides a provider with no active model. With nothing active, the menu says **No models active** and offers **Choose models**, which opens Settings on Models.
- [x] Which model a chat uses is set in **[Default model](#default-model)** below.

### Default Model

The user picks the model that a new chat starts on. Without a pick, a new chat starts on the first active model in the chat menu.

- [x] **Default model** row: A full-width row under the provider rows reads **Default model**, then the chosen model’s name, then a menu. It sits on the same light panel as the models blocks.
- [x] Picker: The menu groups the active models under their provider name, the same as the chat model menu, and leaves out a provider with no key. The chosen model carries a check.
- [x] Choosing: Clicking a model writes its id at once to `.polymatica/.env` as `DEFAULT_MODEL`, and the row shows that model’s name and provider.
- [x] No default: With no `DEFAULT_MODEL` line, the row reads **First active model** and new chats start on the first active model in the chat menu.
- [x] Clearing: **Reset** removes `DEFAULT_MODEL` from `.polymatica/.env`, and the row returns to **First active model**.
- [x] No choices: With no active model, the row is disabled and reads **No models active.**
- [x] Unusable default: When `DEFAULT_MODEL` names a model that is unchecked, belongs to a provider with no key, or is not in the catalog, the app ignores it and starts new chats on the first active model. The stored id is left as it is until the user picks again.
- [x] Mark in the chat menu: The default model carries **Default** beside its name in the composer’s model menu.
- [x] Existing chats: The default only sets the model of a new chat. A chat that already has messages keeps the model it used, and the menu lists that model under **In this chat** until the user picks another.

### Model Catalog

The ids and context windows are the ones the providers publish in November 2026. Prices are not shown.

- [x] Anthropic lists four models. A menu id keeps the `anthropic/` prefix; the text after the prefix is the string the Anthropic client sends.
  - [x] Claude Sonnet 5.5 (`anthropic/claude-sonnet-5-5`), 1M tokens.
  - [x] Claude Opus 5.5 (`anthropic/claude-opus-5-5`), 1M tokens.
  - [x] Claude Haiku 5.5 (`anthropic/claude-haiku-5-5`), 1M tokens.
  - [x] Claude Fable 5.2 (`anthropic/claude-fable-5-2`), 1M tokens.
- [x] DeepSeek lists two models. The menu id is the string the DeepSeek client sends.
  - [x] DeepSeek Flash (`deepseek-flash`), 1M tokens. It is served by DeepSeek-V4.1-Flash-1017.
  - [x] DeepSeek V4 Pro (`deepseek-v4-pro`), 1M tokens. It is served by DeepSeek-V4-Pro-0813.
- [x] The window also sets how much of a PDF a prompt may carry ([Chat Documents](../007-ai-chat/implementation.md#chat-documents)).

## Search

- [x] **Search** holds the optional search keys the chat uses to find documents and papers online, written to `.polymatica/.env`.
- [x] The rows are Brave Search (`BRAVE_SEARCH_API_KEY`), Tavily (`TAVILY_API_KEY`), and OpenAlex (`OPENALEX_API_KEY`). A key is masked. The eye shows it. The trash control clears it. A row with a key says **Configured**.
- [x] Each change is written to `.polymatica/.env` as it is made. These keys decide which sources answer the chat’s document search ([AI Chat UX](../007-ai-chat/requirements.md#ux)): Internet Archive and Scientific Papers always answer; Brave or Tavily adds a web search, and with both, both answer; OpenAlex needs no key, and its key only raises that source’s free daily budget.
- [x] A key is also what lets **Internet Search** be checked in the composer’s Document Search panel ([Document Search Sources](../007-ai-chat/requirements.md#document-search-sources)). With neither key that row is disabled and says to add one here. The source choice itself is made in the composer, not in this panel.

## Notes

- [x] **Notes** holds the note settings, stored on this machine.
- [x] **New note position** is a choice of **Top** or **Bottom**. **Top** is the default. **Top** inserts a new note at the top of its siblings. **Bottom** inserts it at the bottom. The choice is `polymatica.newNotePosition` in `localStorage` on this machine. Missing, or anything other than `bottom`, is **Top**. See [Notes](../006-notes/requirements.md#notes).

## Chat

- [x] **Chat** holds the chat display settings, stored on this machine.
- [x] **Show chat cost** is off until it is turned on. The choice is `polymatica.showConversationCost` in `localStorage` on this machine, not in the workspace. On, a thread that has billing data shows **This chat** with the estimated price and token total, and each assistant reply shows its model, token count, and price. The price is estimated from token counts and published list prices. The time under a reply stays either way. There is no Cost button in the chat.
