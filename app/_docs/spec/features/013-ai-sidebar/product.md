# AI Sidebar

The AI sidebar is a panel on the right of the canvas that holds chat tabs. It replaces the split-pane side chat described in [AI Chat](../007-ai-chat/product.md).

# UI: 

- [x] Placement: 
    - [x] Sits right of canvas.
    - [x] The AI side bar is its own floating panel, like the normal side bar and the canvas.
- [x] Toggle button: Button on the right side of the tab strip that opens/closes the sidebar, in the tab-band action-button box defined in the [Design System](../../foundation/design-system.md#surfaces).

- [x] The sidebar looks like the Cursor sidebar (see screenshot, [cursor_sidebar.png](./cursor_sidebar.png))
  - [x] Tabs: Side bar has tabs. Only chat tabs!
  - [x] `+` button to start new chat
  - [x] Show chat history button
  - [x] Composer: 
    - [x] Composer position: before the first message, composer is at the top, like in [cursor_sidebar.png](./cursor_sidebar.png); after the first message, at the bottom. 
    - [x] Reuses 007's composer and modes unchanged.

# UX:

- [x] Opening the panel with no chat tab starts a new draft chat immediately.
- [x] In the canvas, the **Add to chat** button attaches the item (notes, chats, files, PDF) to the sidebar chat ([AI Chat UX](../007-ai-chat/product.md#ux)).

- [x] Tabs: When the user closes the last tab in the ai side bar, the side bar closes.

- [x] Hotkeys:
  - [x] command-w: close tab
  - [x] command-t: open new tab
  - [x] command-r: close active tab, open new tab

- [x] At the request or permission of the user, the ai chat can make suggestions using the suggestion mode of the note editor ([Suggestion mode](../006-notes/006-03-suggestion/product.md))