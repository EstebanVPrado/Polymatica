# Canvas

The canvas is the main container on the right of the [Main Screen](../001-app-shell/product.md#main-screen) and the only surface where the user works on items. It holds open items as tabs — notes, chats, files, project homes, side bar module view-all lists, and the **New Tab** launcher — each tab showing the content of one item, with the tab strip along the top of the panel and the active tab’s surface filling the rest of it.

The canvas is divided into panes: `main` on the left and an optional split pane on the right, so the user can work on two items side by side. Each pane has its own tab strip, its own set of tabs, and its own active tab, and one pane holds the focus at a time. When `main` has no tabs and there is no split, the canvas shows the workspace home in place of a tab. The rules for where an item opens live in [Tab Strip](#tab-strip).

## Tab Strip

The tab strip belongs to the canvas panel, not to a window-wide bar. It is the canvas panel’s first row, on the bar described in the [Design System](../../foundation/design-system.md#surfaces).

The tab strip shows
- [x] The history arrows, the tabs of the open items, and the **New Tab** button.
- [x] The active tab is the tab active in the focused pane.
- [x] The **Split Editor** button at the right end, while the canvas is not split; once a split exists, the two pane strips replace it.
- [x] The **AI sidebar** toggle at the far right, in every state.
- [x] The **New Tab**, **Split Editor**, and **AI sidebar** buttons share one icon-button box, sit on one top edge at `m-0.5` from the band, and align with each other, following the tab-band action-button rule in the [Design System](../../foundation/design-system.md#surfaces).

Behavior:
- [x] The empty parts of the tab strip drag the window.
- [x] When the user opens a note, chat, folder, etc., the item replaces the current active tab instead of opening in a new tab. In a pane with no active tab it becomes that pane's first tab.
- [x] An item already open comes back to its own tab, in whichever pane holds it, and that pane takes the focus. No other tab is taken over.
- [x] A mutation keeps every UI component that shows the item in sync:
  - [x] A rename changes the sidebar row and the tab label and retargets the stored favorite.
  - [x] A delete closes every tab on the item and drops the stored favorite.
  - [x] A duplicate adds its own sidebar row and opens its own tab.
