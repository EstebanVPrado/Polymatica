# Notes

Polymatica has a Note editor.

## Side Bar: Note Tree

### UI

- [x] The note tree shows one row per note. A row shows a chevron, an icon, a label, a project name, a star, `+`, and `…`.
  - [x] The chevron sits on a note that has children. It points right when the branch is collapsed and down when it is open. A note with no children leaves that gap empty. A child row is indented under its parent.
  - [x] The icon is the note’s emoji, or a page icon when the note has none.
  - [x] If the note has a name, the label is the note's name. If the note doesn't have a name, the label is "New note".
  - [x] The project name is small type beside the label when **All** is selected and the note belongs to a project. See [What Each View Shows](../005-projects/requirements.md#what-each-view-shows).
  - [x] A filled star sits on the row when the note is a favorite.
  - [x] `+` and `…` appear when the row is hovered. `+` is **New subpage**. The open note’s row is filled. The `…` button stays filled while its menu is open.
  - [x] The `…` menu is **Rename**, **Duplicate**, **Add to favorites** or **Remove from favorites** ([Favorites](../002-sidebar/requirements.md#favorites)), **Copy path**, **Open in new split pane**, **Add to project**, **Remove from project**, and **Delete**. There is no color list. The menu floats over the sidebar.
  - [x] **Rename** replaces the label with a text field. The name is selected and shown without `.md`. The icon stays beside the field.

### UX

- [x] Create a note: In the Notes module, `+` or ⌘N creates a note. The row appears immediately, before the note is saved.
- [x] Create a subpage: On a note row, hover `+` creates a subpage under that note. The subpage appears at once, before it is saved.
- [x] New note position: A new note, including a subpage, is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → Notes. See [Settings → Notes](../010-settings/requirements.md#notes).
- [x] Open a note:
  - [x] Open note by clicking a note row: opens the note editor for that row in the active tab ([Tabs](../003-canvas/requirements.md#tabs)).
  - [x] In the `…` menu, **Open in new split pane**: opens the note in the split pane.
- [x] Duplicate a note: In the `…` menu, **Duplicate** copies the note in the same folder as `{name} copy`, then `{name} copy 2`. The copy keeps the content, icon, and subpages. The copy opens in the workstation.
- [x] Delete a note: In the `…` menu, **Delete** removes the note and closes any tab that had that note or a child open.

- [x] Expand or collapse a note: On a note row, the chevron expands or collapses that branch.
- [x] Nest a note: Drag a note row onto another note. The note nests under that note.
- [x] Reorder notes: Hold ⌥ (Alt) and drag a note row. The note reorders among its siblings.

- [x] Attach a note to a chat: Drop a note row on a chat. The note attaches as a chip, and nothing is sent.
  - [x] Drag a favorite: A favorite note row, including one in the Favorites module, uses the same drag as a note, so it can be dropped on a chat.
- [x] Link a note: Drop a note row on an open note. The drop inserts a link to that note.

- [x] Rename a note: In the rename field, Enter or leaving the field renames the note. A blank name is ignored. `/` and `\` are dropped.
  - [x] The editor follows the rename; the row and any open tab follow [Tabs](../003-canvas/requirements.md#tabs).
  - [x] The user can give notes the same name. (Backend handling in [Notes Implementation](./implementation.md#notes-implementation).)
  - [x] Cancel a rename: In the rename field, Escape cancels.

- [x] Naming Rules:
  - [x] A new note reads **New note** until it is named.
  - [x] A rename drops `/` and `\` and ignores a blank name; two notes can share a name.
  - [x] **Duplicate** names the copy `{name} copy`, then `{name} copy 2`.

## Canvas: Note Editor

### UI

Notes header bar:

- [x] When a note is open, a bar spans the top of the note pane, under the canvas tab strip and above the note column. 
  - [x] The bar is a glass chrome surface ([App Style](../../design-system.md#app-style)): a translucent white tint with a specular top edge and a hairline bottom edge. It sits on the note’s white page, so it reads white with the hairline, and no background of its own separates it from the note.
  - [x] It stays put when the note scrolls.
- [x] Breadcrumbs: The note’s breadcrumb trail is in the left of the header bar. 
  - [x]Each ancestor shows its icon then its name, with `/` between ancestors. After the last ancestor, `/`, then the open note’s icon and title. An ancestor opens that note. The open note’s title follows the title field; with no real title yet, it reads "New note". A note with no page above it shows only its own icon and title.
- [x] The right of the header contains, in this order:
    - [x] "Edited …" text
    - [x] The favorite star button, immediately left of **Add to chat**. Hovering it says “Add to favorites” or “Remove from favorites”. It keeps the neutral zinc hover of [Surfaces](../../design-system.md#surfaces), because it sits on the note’s white page.
    - [x] "Add to chat" button. It is a raised glass pill with the chat icon and the label, more visible than the plain header text, and it turns indigo on hover ([App Style](../../design-system.md#app-style)). It opens a side chat with this note attached ([AI Chat UI](../007-ai-chat/requirements.md#ui)). ⌘⇧L does the same while the note is focused.

Add icon or cover:

- [x] Add icon button: If a note has no icon and the title is hovered, on top of the title, show an "Add icon" button. Clicking it opens the icon menu — see "Store an icon" in the UX section below.
- [x] Add cover button: If a note has no cover and the title is hovered, on the title, show a "Add cover" button, beside the "Add icon" button. Clicking it adds a gradient preset cover — see "Add Cover" in the UX section below.

Note Title:

- [x] Title field: When a note is open, at the top of the note column, a growing field at 40px, bold, with line height 1.2. 
  - [x] A long title wraps inside the column.

Note Body:

- [x] Page: When a note is open, everything below its header is one opaque white sheet, edge to edge and top to bottom, so the title, the body column, and the gutters beside it share one background while the user types. The canvas glass is behind the tab, not part of the page.
- [x] Heading and text size: When a note is open, in the body, a heading 1 is 30px, a heading 2 is 24px, and a heading 3 is 20px. Headings are semibold, with line height 1.3. Heading 1 has 1.08em above it, heading 2 has 1.1em, and heading 3 has 1em. A text block is 16px, regular, with line height 1.5.
- [x] Note body: When a new note opens, under the title, one empty paragraph, with no heading and no starter sentence.
- [x] Title and body alignment: When a note is open, the left edge of the title text lines up with the left edge of the body text. The `+` and the drag handle sit to the left of the body, and they do not push the body text to the right of the title.

Block Controls:

- [x] Block controls: When the user hovers a block, on that block, `+` and a drag handle.
  - [x] Style the `+` and drag handle like in "/docs/block_controls.png".
- [x] Active block: When the block holds the caret, on that block, a light gray background, with `+` and the handle visible.

Tables:

- [x] Table: In the note column, a table whose cell text wraps inside the borders, whose row grows to fit, and whose columns take width from their content.

### UX

#### Note Icon and Cover

- [x] Store an icon: When the user clicks the "Add icon" button, an icon menu appears and the user can select an icon. The icon is shown on the note and in the sidebar.
- [x] Add Cover: When a user clicks "Add cover" add gradient preset cover. 
  - [x] If the page has a cover, show the options: "Remove", "Upload Image".
    - [x] If the user clicks "Remove": remove the cover.
    - [x] If the user clicks "Upload Image": open the file picker and place the uploaded image as the cover.
- [x] Close a blank note: When the title is still **New note** and the body is only empty paragraphs, and the user closes the tab, then the note drops from the sidebar.

#### Note Title

- [x] New note title: When a new note is created by any means, then the sidebar, the tab, and the breadcrumb show **New note**, the note has no icon, and the title field is empty with the placeholder **New note**.
- [x] Rename from the title: When the user presses Enter in the title field, or leaves the title field, then the note is renamed from the typed title.
  - [x] Same names: When the user gives a note the same name as another note, then the name is kept.
- [x] Enter in the title: When the user presses Enter in the title field, the title text stays. The save does not flash the block highlight or move the caret back to the title. Enter does not insert a line break in the title.
- [x] Enter moves the caret to the body: When the user presses Enter in the title field, the user caret is navigated to a new block in the first position of block list.

#### Typing in the Note Editor

- [x] Markdown shortcuts: When the user types `#` , `##` , `###` , `-` , `1.` , `[]` , `>` , or ````` at the start of a block, then the block converts.
- [x] Keep the caret stable: When the user is typing in a block, then the caret stays in that block.
- [x] Use the slash menu:
  - [x] When the user types `/` at the start of a block, or after a space, then the slash menu opens.
  - [x] Slash menu options: BlockNote Defaults + custom blocks: callout, toggle, divider, and subpage.
  - [x] The menu stays closed when `/` is typed in the middle of a word.
  - [x] When the menu is open, and the user types characters after the slash, then those characters filter it.
  - [x] Typing inside the following blocks does not open the menu:
    - [x] code

#### Custom Blocks

Custom Blocks are: Callout, toggle, divider, and subpage are custom blocks.

##### Callout

- [x] Implement callout based on image '/docs/callout.png'.
- [x] Callout block keystroke behavior:
  - [x] When the user presses Shift+Enter in a callout, then a line break is inserted.
  - [x] When the user presses Enter inside a callout:
    - [x] If the line is empty: go to next block.
    - [x] If the line is not empty: insert line break.
  - [x] Backspace to text: When the caret is at the start of a callout, and the user presses Backspace, then the block turns into text.

##### Toggle

Toggle (Based on Notion toggles):

- [x] A toggle has a chevron and a title. Nested blocks sit under the title. The chevron shows or hides the nested blocks. A new toggle starts open.
- [x] Toggle keyboard behavior:
  - [x] Enter:
    - [x] If the toggle-chevron is collapsed:
      - [x] If the toggle is empty: navigate to next empty block bellow.
      - [x] If the toggle is not empty: create a new toggle bellow.
    - [x] If the toggle-chevron is expanded: navigate caret to the respective nested block.
  - [x] Backspace to text: When the caret is at the start of a toggle, and the user presses Backspace, then the block turns into text.

##### Divider

- [x] The `/` menu shows a "Divider" block: a horizontal line.

##### Subpage

- [x] Create a subpage: When the user runs `/page`, or chooses Turn into → Subpage, then the child page is created and the sidebar tree stays in sync.
- [x] Subpage row: In the parent note, the child note, with an open-in-tab control on the row ([Tabs](../003-canvas/requirements.md#tabs)).
- [x] Subpage link: Inside a block, a subpage hyperlink shows the note’s emoji, then the note’s title. The title is underlined. A note with no emoji shows the page icon. A note with no name shows **New note**.
- [x] Delete a subpage: When the user deletes the subpage block, then the child note and its children are deleted, including from the sidebar. When the user presses ⌘Z, then the child comes back in the editor and in the sidebar. When the user presses ⌘⇧Z, then the child is deleted again.
- [x] Open the same subpage: When the user opens a subpage from the tree, then it opens in the editor. When the user opens it from the subpage block, then it opens inline, with a control to open it in a tab.
- [x] Undo deleting a subpage: When the user deletes a subpage block, then that note is removed from the tree. When the user presses ⌘Z, then it is restored in the editor and in the tree. When the user presses ⌘⇧Z, then it is removed again.
- [x] Delete a nested note. Note B is a subpage of note A.
  - [x] When the user deletes B from the sidebar, then the subpage block for B is removed from A.
  - [x] When the user deletes the subpage block for B in A, then B is removed from the sidebar, and so is every note nested under B.
  - [x] When the user deletes A, from the sidebar or from anywhere else, then B is deleted too, and so is every note nested under B.
- [x] Undo and redo of a deleted subpage apply when the caret is not in a text field.

## Interactions Between Note Editor and Chat

- [x] Add whole note to chat: **Add to chat** in the note header, or ⌘⇧L while the note is focused, opens the side chat defined in [AI Chat UI](../007-ai-chat/requirements.md#ui) with the note attached. The header button itself is in [Canvas: Note Editor](#canvas-note-editor); the highlight path below is this section's own.
- [x] Add highlighted text to chat:
  - [x] When the user highlights a text, alongside the text-editing options, a button "Add to chat" shows.
  - [x] If the user clicks this button, or presses the command-L hotkey, then a chat pane opens in the right pane of the split pane: The chat composer has:
    - [x] The `.md` file of the note attached,
    - [x] As well as an in-line chip with the specific link to the highlighted text (`title:12-18`). This is the same behavior as in Cursor's feature of text highlighting -> "Add to chat".

## Others

- [x] Sync sidebar, tabs, and note editor: Creating, renaming, nesting, reordering, favoriting, duplicating, or deleting a note updates the tree and any open tab together ([Tabs](../003-canvas/requirements.md#tabs)). The editor follows a rename, as in the rename bullet above.
