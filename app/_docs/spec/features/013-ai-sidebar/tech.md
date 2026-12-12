# AI Sidebar Implementation

How the right-hand AI chat panel is built. Behavior is in [Requirements](./product.md); the canvas tab model stays in [Tabs](../003-canvas/tech.md); chat threads and the composer are in [AI Chat](../007-ai-chat/tech.md).

## Component Map

- [x] `AiSidebar` ([`src/components/AiSidebar.tsx`](../../../src/components/AiSidebar.tsx)) is the floating glass panel: chat-only tab strip, **+**, history popover, and the active chat body slot. It sets `data-ai-sidebar` for focus scoping.
- [x] `App` ([`src/App.tsx`](../../../src/App.tsx)) owns `aiSidebarOpen`, `aiSidebarWidth`, and `aiSidebarPane` (`EditorPane`: `tabs` + `activeTabId`). It renders the toggle on the canvas tab bar, wires **Add to chat** into the sidebar, and persists the pane in `WorkstationState`.
- [x] `AIChatScreen` with `placement="sidebar"` reuses `ChatComposer` and modes unchanged; composer placement differs from the canvas home layout ([Composer placement](#composer-placement)).

## Floating Panel

- [x] The AI sidebar is its own panel in the shell row, a sibling of the library sidebar and the canvas, separated by `SHELL_GAP` (8px) so the wallpaper shows between them. `AiSidebar` is a `liquid-glass-panel liquid-glass-panel--readable` `<aside>` with `rounded-2xl`, the same sheet as the canvas. The canvas glass holds only its tab chrome and `renderMainWorkspace`. The tab strip is an `.app-drag-region`; double-clicking empty chrome toggles maximize, same as the canvas tab band. Chat content is clipped by an inner `overflow-hidden` so the resize handle can sit on the left edge without being cut off.
- [x] **Toggle:** `PanelRight` at the far right of the canvas tab chrome (after split controls), in the shared tab-band icon-button box (`h-8 w-8 rounded-lg`, [Design System](../../foundation/design-system.md#surfaces)). Open state uses `liquid-glass-control`; closed uses the same hover treatment as the left library sidebar toggle.
- [x] **Resize:** A handle on the panel's left edge, the mirror of the library sidebar's right-edge handle. Drag clamps width to 300–520 px (`AI_SIDEBAR_WIDTH_*` in [`shared/types.ts`](../../../shared/types.ts)); double-click resets to 380 px. Default closed so the home canvas is full width until the user opens the panel or **Add to chat** opens it. The canvas split drag subtracts the open AI panel and the gap, so the divider tracks the canvas width.
- [x] Library chats opened as canvas tabs are unchanged; only **Add to chat** and sidebar **+** / history target this pane.

## Tab Strip and History

- [x] Tabs show the chat icon and `chatTabLabel` (drafts read **New chat** until the first send). Close control on each tab; closing a draft before the first send drops it from memory like a canvas draft. Only the tab row scrolls horizontally.
- [x] **+** and **History** (clock) sit in a fixed strip on the right of the header (like [cursor_sidebar.png](./cursor_sidebar.png)); they do not scroll with tabs. **+** calls `openNewAiSidebarChat`; **History** lists saved chats from the library, newest first (`isSidebarChat`, `matchesProjectFilter`, and `compareChatsNewestFirst`, same data as the Chat module). The menu is portaled to `document.body` so it is not clipped by the tab chrome `overflow-hidden`. Picking a row focuses an open tab or appends the chat file id.
- [x] Closing the last tab (`closeAiSidebarTab`, including ⌘W) closes the sidebar. Opening the panel with no chat tab still starts a draft immediately, so an open panel never shows an empty placeholder.

## Composer Placement

- [x] `placement="sidebar"` and an empty thread: composer at the top of the panel, `popoverDirection` **down** (sources overlay hangs under the bar, same as centered canvas home).
- [x] After the first message: thread scrolls in the middle, composer pinned at the bottom with `popoverDirection` **up** and in-flow sources panel behavior from [AI Chat Implementation](../007-ai-chat/tech.md#chat-modes).
- [x] Canvas `placement="canvas"` keeps **Where should we start?** and the centered home composer. The chat top bar (**Add to chat**, favorites) is hidden in the sidebar so attachments come from canvas chrome only.

## Add to Chat

- [x] `injectIntoSourceChat` no longer calls split-pane helpers (`openChatBesideLayout`, `placeSourceLeftAndChatRight`, `sideChatId`). It opens the sidebar, attaches to the active chat tab when one exists, or creates a draft tab when the strip is empty. Payload still flows through `chatInjection` into `AIChatScreen`.
- [x] **Add to chat** on a chat’s top bar passes `newChat: true` so the source chat opens in a new sidebar tab with a chat card attached. Other surfaces reuse the active tab when present.
- [x] `retargetOpenFile` and `closeTabs` update `aiSidebarPane` when a chat is renamed, deleted, or promoted from draft so sidebar tabs stay aligned with file ids.

## Hotkeys

- [x] While focus is inside `data-ai-sidebar`, ⌘T opens a new sidebar chat tab, ⌘W closes the active tab, ⌘R closes the active tab and opens a new one. The canvas keeps ⌘T / ⌘W for editor tabs when focus is outside the sidebar.
- [x] A `pointerdown` listener (capture) arms shortcuts when the target is inside `data-ai-sidebar` or the portaled `data-ai-sidebar-history` menu; a click elsewhere disarms. That calls `setAiSidebarShortcuts`, which sets `aiSidebarShortcutWanted` in [`electron/main.ts`](../../../electron/main.ts) and runs `syncAiSidebarMenu()` so macOS does not steal ⌘T, ⌘W, or ⌘R from the File and View menus while the AI sidebar is armed. `before-input-event` then `preventDefault`s and sends `IPC.aiSidebarShortcut`; the renderer handles that message (the page never sees the key). The capture `keydown` listener in `App` is the fallback when not in Electron.

## Session

- [x] `WorkstationState` carries `aiSidebarOpen`, `aiSidebarWidth`, and optional `aiSidebar` (`WorkstationPaneState`, workspace-relative chat paths only; drafts omitted via `tabToken`). Parsed in `parseWorkstationState`; written in `captureWorkstation` with the rest of the workstation snapshot ([App Shell](../001-app-shell/tech.md#session-continuity)).
- [x] Restore uses `aiSidebarPaneFromSession`, which resolves paths and filters non-chat tabs.

## Note suggestions

- [x] When the user asks for edits, or allows them, and a note is attached to the chat or open on the canvas, the model can call `suggest_note_edits`. The tool is not offered when no such note exists, and a question that does not ask for edits is refused. `suggestableNotesForChat` in [`shared/suggestionEdits.ts`](../../../shared/suggestionEdits.ts) builds that list from the thread and the canvas tab. The note text in the prompt is the same text the edit is matched against: each block’s words, with a blank line between blocks.
- [x] Each edit is a passage copied from that text and the suggested wording. An empty wording suggests a removal. `applySuggestionEdits` writes the old words with the deletion mark and the new words with the insertion mark (`<del>` and `<ins>`), the marks [Suggestion mode](../006-notes/006-03-suggestion/product.md) already stores. A passage that appears more than once, or that already has a suggestion, is not applied. A new paragraph is a new block whose text is an insertion.
- [x] `applySuggestionEdits` writes those marks with the `ai` author, stored as `data-author="ai"` on the `<del>` and `<ins>` tags. The author is carried by the mark’s string value, the same slot a user suggestion fills with `user` ([Suggestion Implementation](../006-notes/006-03-suggestion/tech.md#suggestion-marks)).
- [x] The main process writes the note, except a draft, which the renderer saves. The renderer then replaces that note’s blocks, including when the note is open, so the editor reloads the marks. Removed words show struck through in red, new words in green, and the note’s suggestion card reviews them, showing **AI** as the author ([Suggestion Card](../006-notes/006-03-suggestion/product.md#suggestion-card)). The note opens on the canvas when it was not already showing. Accepting a suggestion is still the user’s action. The chat does not change the note outright.

## Verification

- `npm --prefix app run build` compiles main, preload, renderer, and shared types.
- Asking the sidebar to revise an open or attached note writes suggestion marks into that note. A question that does not ask for edits leaves the note unchanged. Accept and reject use the note’s suggestion card, which shows **AI** as the author.
- `npm --prefix app run electron:dev`: toggle and resize persist across restart; **Add to chat** from a note opens the sidebar without splitting the canvas; empty vs threaded composer placement; ⌘T / ⌘W / ⌘R only while the sidebar is focused; canvas ⌘T / ⌘W still work when the editor is focused.