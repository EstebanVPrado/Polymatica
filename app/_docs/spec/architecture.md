# Architecture

Polymatica is an Electron desktop app written in TypeScript. A React renderer draws the app shell, the side bar, the canvas, and the dialogs; an Electron main process owns the workspace on disk, the model clients, the document search providers, and the IPC the renderer calls.

## Tech Stack

- **Desktop shell:** Electron. The main process serves the renderer and owns the workspace (`electron/`).
- **UI:** React with TypeScript (`App.tsx`), styled with utility classes for the liquid glass system in [Design System](design-system.md).
- **Notes:** BlockNote (`@blocknote/core`, `@blocknote/react`, `@blocknote/mantine`) with a Polymatica adapter to the on-disk `NoteBlock` model. Notes are Markdown files.
- **Chat:** AI SDK provider clients — `@ai-sdk/anthropic` and the DeepSeek client — over the catalog in `shared/models.ts`.
- **PDF:** `pdfjs-dist` for the PDF reader and a text extractor (`electron/pdfText.ts`) for prompt context.
- **Storage:** a workspace folder on disk. Notes live under `notes/`, chats under `chats/`, files under `files/`, and workspace metadata under `.polymatica/`.
- **Secrets and settings:** API keys and model choices in `.polymatica/.env`; machine-local UI choices in `localStorage`.
- **Document search:** Internet Archive, OpenAlex, and optional Brave or Tavily web search (`electron/documentSearch.ts`).

Implementation details for each feature live in its `implementation.md` beside its requirements.
