# Notes

Polymatica has a Note editor. The editor features show in the side bar and the canvas.

## Side Bar Note Tree

### UI

This section describes the UI of the Note Tree, the side bar note module.

Note tree header: title, chevron, a `+` button, and a vertical `…` button
- [x] Header title: "Notes"
- [x] Chevron to the right of the title to collapse the whole note tree
- [x] `+` button
- [x] Vertical `…` (module options) button at the right end of the header.

The header’s `…`, Sort, Show, and View all behavior is shared with the other modules ([Module Options](../002-sidebar/product.md#module-options), [Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all)).

Notes tree:

The note tree shows one row per note. A row shows a chevron, an icon, a label, a project name, a star that marks whether the note is favorited, `+`, and `…`.

- [x] The chevron appears only on notes with children. It points right when the branch is collapsed and down when it is open. Clicking it expands or collapses that branch. Notes without children leave the chevron space empty. Child rows are indented under their parent.
- [x] The icon is the note’s emoji, or a page icon when the note has none. This rule applies wherever the note’s icon appears, including the tree and inline links.
- [x] The label is the note's name, or **New note** if it has no name. This fallback applies wherever a note's name appears: the tree, the Notes view-all tab, project lists, tab, breadcrumb, and inline links ([Note Title](#note-title), [Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all), [What Each View Shows](../005-projects/product.md#what-each-view-shows)).
- [x] On hover, the row shows `+` (new subpage) and `…` (menu). The open note’s row shows the active row state from the [Design System](../../design-system.md#accent-and-interactive-states), and `…` keeps it while its menu is open.
- [x] Right-clicking a note row in the side bar opens that row’s `…` menu.
- [x] The `…` menu is **Rename**, **Duplicate**, **Add to favorites** or **Remove from favorites**, **Copy path**, **Open in new split pane**, **Add to project**, **Remove from project**, and **Delete**. 
  - [x] The menu floats over the sidebar.
  - [x] **Rename** replaces the label with a text field: the name is preselected, shown without `.md`, with the icon beside the field.

Projects: 

See [What Each View Shows](../005-projects/product.md#what-each-view-shows).

### UX

- [x] Create a note or subpage: In the Notes side bar module, `+` or ⌘N creates a note.
- [x] For a subpage under a note, use the row's `+`.
- [x] A new note or subpage is saved as soon as it is created, even while it is empty.
- [x] A new note or subpage appears immediately in the Notes side bar module, the Notes view-all tab, and every project list that includes it ([Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all), [What Each View Shows](../005-projects/product.md#what-each-view-shows)).
  - [x] While the note is empty, its label in those lists is **New note** ([Note Title](#note-title)).
  - [x] Closing its tab leaves the note saved and listed, like any other note.
- [x] New note position: A new note or subpage is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → Notes. See [Settings → Notes](../010-settings/product.md#notes).
- [x] While the Notes module sorts by **Last Edited**, a new note or subpage takes its place by that sort; **New note position** applies while the module sorts by **Manual** ([Module Options](../002-sidebar/product.md#module-options)).
- [x] Open a note:
  - [x] Clicking a note row opens that note in the active tab. 
  - [x] **Open in new split pane** in the `…` menu opens the note in a new split pane.
- [x] Duplicate a note: In the `…` menu, **Duplicate** copies the note into the same folder, named `{name} copy`, then `{name} copy 2` for further copies. The copy keeps the content, icon, and subpages, and opens in the active tab.
- [x] Delete a note: In the `…` menu, **Delete** removes the note and every note nested under it from the tree. It also removes the note's subpage block from its parent, and deleting a subpage block deletes its note and descendants.
  - [x] When the caret is not in a text field, ⌘Z restores the deleted notes and blocks, and ⌘⇧Z deletes them again.
- [x] Favorite a note: In the `…` menu, **Add to favorites** or **Remove from favorites** toggles the note's favorite state. The note header's favorite star button does the same.
- [x] Nest a note: Drag a note row onto another note to nest it under that note.
- [x] Reorder a note: With the Notes module sorted by **Manual**, ⌥-drag a note row to reorder it among its siblings. While sorted by **Last Edited**, a drag cannot change the order; choose **Manual** first ([Module Options](../002-sidebar/product.md#module-options)).

- [x] Attach or link a note by dragging it: Drag any note row, including a favorite from the Favorites module, onto a chat to attach it as a chip without sending. Drag a note row onto an open note to insert a link to that note, displayed as in **Subpage link** below.

- [x] Rename a note: Press Enter or leave the rename field to apply the new name. The title field follows **Enter in the title**. A blank name is ignored, and `/` and `\` are removed.
  - [x] The user can give notes the same name. (Backend handling in [Notes Implementation](./tech.md#notes-implementation).)
  - [x] Cancel a rename: In the rename field, Escape cancels.

## Canvas: Note Editor

### UI

Notes header bar:

- [x] When a note is open, a bar spans the top of the note pane, under the canvas tab strip and above the note column. 
  - [x] It stays put when the note scrolls.

- [x] Breadcrumbs: The note’s breadcrumb trail is on the left of the header bar.
  - [x] The trail lists each ancestor as its icon and name, separated by `/`, then the open note’s icon and title. The title matches the title field. A top-level note shows only its own icon and title.
  - [x] Clicking an ancestor in the breadcrumb opens that ancestor.

- [x] The right side of the header has, in this order:
  - [x] "Edited …" text
  - [x] The favorite star button, immediately left of **Add to chat**. Hovering it says “Add to favorites” or “Remove from favorites”. It sits on the note page ([Design System](../../design-system.md#surfaces)).
  - [x] "Add to chat" button. It is a control with the chat icon and label, the primary action of the header ([Design System](../../design-system.md#surfaces)), and it uses the accent on hover ([Design System](../../design-system.md#accent-and-interactive-states)). It attaches this note to the [AI sidebar](../013-ai-sidebar/product.md) chat ([AI Chat UI](../007-ai-chat/product.md#ui)). ⌘⇧L does the same while the note is focused.

Note Title:

- [x] Title field: a text field at the top of the note column that grows with the title. A long title wraps inside the column ([Design System](../../design-system.md#typography)).

Note Body:

- [x] Page: When a note is open, everything below the header sits on the note page ([Design System](../../design-system.md#material)), edge to edge and top to bottom. The title, body, and side gutters share this background.
- [x] Heading and text size: Headings and body text follow [Typography](../../design-system.md#typography).
- [x] Paragraph spacing: Consecutive paragraphs in the note body have more space between them than the lines inside one paragraph ([Typography](../../foundation/design-system.md#typography)).
- [x] Note body: A new note opens with one empty paragraph under the title, with no heading and no starter text. A note is empty while its title is **New note** and its body contains only empty paragraphs, and it stays saved and listed.
- [x] Title and body alignment: When a note is open, the title and body text share the same left edge.

Tables:

- [x] Table: In the note column, cell text wraps inside the borders, rows grow to fit their content, and columns size to their content.

### UX

#### Note Icon and Cover

- [x] Add an icon: When a note has no icon, hovering the title shows an **Add icon** button over the title. Clicking it opens a menu for choosing an icon.
- [x] Add cover: When a note has no cover, hovering the title shows an **Add cover** button beside **Add icon**. Clicking it adds a gradient preset cover.
  - [x] If the note has a cover, show **Remove** and **Upload Image**.
    - [x] **Remove** removes the cover.
    - [x] **Upload Image** opens the file picker and uses the chosen image as the cover.

#### Note Title

- [x] New note title: A new note has no icon, and its title field is empty with the placeholder **New note**.
- [x] Rename from the title: See **Rename a note** ([Side Bar: Note Tree](#side-bar-note-tree)) for the commit and naming rules.
- [x] Enter in the title: Enter keeps the title text and does not insert a line break or flash the block highlight. The caret moves to a new block at the start of the body.

#### Typing in the Note Editor

- [x] Markdown shortcuts: Typing `#`, `##`, `###`, `-`, `1.`, `[]`, `>`, or three backticks at the start of a block converts it.
- [x] Keep the caret stable: The caret stays in the block while the user types.
- [x] Block controls: Hovering a block shows `+` and a drag handle. They sit left of the body, so the body text stays aligned with the title. While the block holds the caret, it shows the active block state from the [Design System](../../design-system.md#accent-and-interactive-states) and keeps `+` and the handle visible.
- [x] Use the slash menu:
  - [x] Typing `/` at the start of a block or after a space opens the slash menu.
  - [x] Options: BlockNote defaults plus the custom blocks ([Custom Blocks](#custom-blocks)).
  - [x] The menu stays closed when `/` is typed in the middle of a word.
  - [x] Typing after the slash filters the menu.
  - [x] Typing inside a code block does not open the menu.

#### Undo and Redo

- [ ] Undo: In the note editor, ⌘Z undoes the last change to the title or body, and the caret returns to that change.
- [ ] Redo: ⌘⇧Z reapplies the last undone change.
- [ ] A run of typing is one undo step, so one ⌘Z removes the whole run.
- [ ] Making a new change after undoing clears the redo history.
- [ ] With the caret outside a text field, ⌘Z and ⌘⇧Z follow **Delete a note** ([Side Bar: Note Tree](#side-bar-note-tree)).

#### Custom Blocks

- [x] Backspace to text: At the start of a callout or toggle, Backspace turns the block into text.

##### Callout

- [x] Implement the callout to match `/docs/callout.png`.
- [x] Callout block keystroke behavior:
  - [x] Shift+Enter always inserts a line break. Enter inserts a line break on a non-empty line; on an empty line, it moves the caret to the next block.

##### Toggle

Toggle (modeled on Notion):

- [x] A toggle has a chevron, a title, and nested blocks underneath. The chevron shows or hides the nested blocks. New toggles start open.
- [x] Toggle keyboard behavior:
  - [x] Enter:
    - [x] Collapsed and empty: move the caret to the next empty block below.
    - [x] Collapsed with content: create a new toggle below.
    - [x] Expanded: move the caret to the first nested block.

##### Divider

- [x] A divider is a horizontal line.

##### Subpage

- [x] Subpage row: A subpage row in the parent note shows the child note and an open-in-tab control ([Tabs](../003-canvas/product.md#tab-strip)). Clicking the row opens the child note inline; the open-in-tab control opens it in a tab.
- [x] Subpage link: Any link to a note shows the note’s emoji followed by its underlined title, including links inside a block.

## Interactions Between Note Editor and Chat

- [x] Add highlighted text to chat:
  - [x] When the user selects text, an **Add to chat** button appears with the text-editing options.
  - [x] Clicking it or pressing ⌘L opens a chat pane in the right split pane. The composer has the note's `.md` file attached and an inline chip linking the highlighted text (`title:12-18`), matching Cursor's highlight → **Add to chat** behavior.

## Others

- [x] Sync sidebar, tabs, and note editor: Creating, renaming, nesting, reordering, favoriting, duplicating, or deleting a note updates the tree and any open tab together ([Tabs](../003-canvas/product.md#tab-strip)).
