# UX Playground — Polymatica AI (macOS Electron App)

Interactive React + Vite + Tailwind CSS + **Electron** desktop prototype for **Polymatica AI** (a local-first macOS note-taking and AI workstation).

## Features Included in Prototype

- **Native macOS Electron Window**: Frameless `hiddenInset` titlebar with native macOS traffic light window controls, window dragging, and native macOS application menu.
- **BlockNote-style Note Editor (`.md`)**: Slash command menu (`/`), block types (headings, paragraphs, checklists, callouts, code blocks), and raw Markdown preview toggle.
- **AI Chatbot Screen (`.json`)**: Simulated OpenRouter model selector, `@note` context attachment, and one-click block insertion into open notes.
- **File System Sidebar**: Local vault tree view for `.md` notes and `.json` AI chat threads, search filter, and quick file creation.
- **Tabbed & Split-Screen Workstation**: Single-pane or side-by-side split view with independent tab bars.
- **Literature Research chat mode**: Agent vs Literature Research toggle; mock source suggestions, approval flow, and split note + chat after search.
- **References note**: `/.notes/references.md` is a normal note that contains a references table (claims, papers, URLs, metadata).
- **Mock Electron IPC & OpenRouter Console**: Toggleable activity drawer (via the `...` menu in the top-right tab bar) and settings modal.

## Prerequisites

- **macOS**
- **Node.js** (v18+ recommended)
- **npm**

## Run Instructions

1. **Navigate to the playground directory:**

   ```bash
   cd ux-playground
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Run as a macOS Electron Desktop App (with hot reload):**

   ```bash
   npm run electron:dev
   ```

   Or build and launch the production Electron window directly:

   ```bash
   npm run electron:start
   ```

## Packaging a macOS `.app` / `.dmg`

- **Build unpacked macOS `.app` bundle (`dist_electron/mac*/Polymatica AI.app`):**
  ```bash
  npm run electron:pack
  ```
- **Build macOS `.dmg` installer:**
  ```bash
  npm run electron:dist
  ```

## Running in Web Browser Only

If you want to preview the UI in a standard browser instead of Electron:

```bash
npm run dev
```

Then visit `http://localhost:5173`.
