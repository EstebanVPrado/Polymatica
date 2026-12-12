# Canvas Note Editor

The note editor on the canvas. The side bar note tree is in [Side Bar Note Module](../006-01-sidebar-note-module/product.md); behavior shared by both is in [Notes](../product.md).

## Canvas: Note Editor

### UI

Note editor header bar:

- [x] When a note is open, a bar spans the top of the note pane, under the canvas tab strip and above the note column. 
  - [x] It stays put when the note scrolls.

The note editor header bar, from left to right has: 
- [x] Breadcrumbs:
  - [x] The note’s breadcrumb trail is on the left of the header bar.
  - [x] The trail lists each ancestor as its icon and name (char limit of 30, followed by `...`), separated by `/`, then the open note’s icon and title.
  - [x] The title matches the title field. 
  - [x] A top-level note shows only its own icon and title.
  - [x] Clicking an ancestor in the breadcrumb opens that ancestor.
- [x] "Edited …" text
- [x] The favorite star button
  - [x] Hovering it says “Add to favorites” or “Remove from favorites”.
- [x] **Add to chat** button.
  - [x] Hotkey: ⌘⇧L.
  - [x] It attaches this note to the AI sidebar chat [AI sidebar](../../013-ai-sidebar/product.md) chat ([AI Chat UI](../../007-ai-chat/product.md#ui)). 

Note Title:

- [x] Title field: a text field at the top of the note column that grows with the title. 
- [x] A long title wraps inside the column.

Note Body:

- [x] Page: When a note is open, everything below the header sits on the note page ([Design System](../../../design-system.md#material)), edge to edge and top to bottom. The title, body, and side gutters share this background.
- [x] Heading and text size: Headings and body text follow [Typography](../../../design-system.md#typography).
- [x] Paragraph spacing: Consecutive paragraphs in the note body have more space between them than the lines inside one paragraph ([Typography](../../../foundation/design-system.md#typography)).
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
- [x] Rename from the title: See **Rename a note** ([Side Bar: Note Tree](../006-01-sidebar-note-module/product.md#side-bar-note-tree)) for the commit and naming rules.
- [x] Enter in the title: Enter keeps the title text and does not insert a line break or flash the block highlight. The caret moves to a new block at the start of the body.

#### Typing in the Note Editor

- [x] Markdown shortcuts: Typing `#`, `##`, `###`, `-`, `1.`, `[]`, `>`, or three backticks at the start of a block converts it.
- [x] Keep the caret stable: The caret stays in the block while the user types.
- [x] Block controls: Hovering a block shows `+` and a drag handle. They sit left of the body, so the body text stays aligned with the title. While the block holds the caret, it shows the active block state from the [Design System](../../../design-system.md#accent-and-interactive-states) and keeps `+` and the handle visible.
- [x] Use the slash menu:
  - [x] Typing `/` at the start of a block or after a space opens the slash menu.
  - [x] Options: BlockNote defaults plus the custom blocks ([Custom Blocks](#custom-blocks)).
  - [x] The menu stays closed when `/` is typed in the middle of a word.
  - [x] Typing after the slash filters the menu.
  - [x] Typing inside a code block does not open the menu.

#### Spell Check

- [x] Spell check: The note title and body check spelling and mark each misspelled word with a red underline.
- [x] Language: Spelling uses the operating system’s language, and English when the system reports none.
- [ ] Spelling menu: Right-clicking a misspelled word opens a menu card that lists, in order, the suggested corrections, **Add to dictionary**, **Disable spell check**, **Cut**, **Copy**, and **Paste** (see [spell-check-menu.png](./spell-check-menu.png)).
  - [ ] The menu uses the app's solid menu colors: a white card with zinc text.
  - [ ] Choosing a suggestion replaces the misspelled word.
  - [ ] **Add to dictionary** stops that word from being marked on this machine.
  - [ ] **Disable spell check** turns spell checking off until the app restarts.
  - [ ] The menu has no **Look Up** or **Search with Google** options.
- [x] Code: Code blocks and inline code are not checked and never show a misspelling underline.
- [x] Suggest mode: The editor checks spelling in both **Edit** and **Suggest** modes.

#### Undo and Redo

- [ ] Undo: In the note editor, ⌘Z undoes the last change to the title or body, and the caret returns to that change.
- [ ] Redo: ⌘⇧Z reapplies the last undone change.
- [ ] A run of typing is one undo step, so one ⌘Z removes the whole run.
- [ ] Making a new change after undoing clears the redo history.
- [ ] With the caret outside a text field, ⌘Z and ⌘⇧Z follow **Delete a note** ([Side Bar: Note Tree](../006-01-sidebar-note-module/product.md#side-bar-note-tree)).

#### Custom Blocks

- [x] Backspace to text: At the start of a callout or toggle, Backspace turns the block into text.

##### Callout

- [x] Implement the callout to match `/docs/callout.png`.
- [x] Callout block keystroke behavior:
  - [x] Shift+Enter always inserts a line break. Enter inserts a line break on a non-empty line; on an empty line, it moves the caret to the next block.

##### Toggle

Toggle (modeled on Notion):

- [x] A toggle has a chevron, a title, and nested blocks underneath. The chevron shows or hides the nested blocks.
- [x] A new toggle is closed by default.
- [x] Toggle keyboard behavior:
  - [x] Enter:
    - [x] Closed: create a new toggle below and move the caret into it.
    - [x] Expanded: move the caret to the first nested block.
  - [x] Shift+Enter:
    - [x] Closed: open the toggle and move the caret to its first nested block, creating one when it has none.

##### Divider

- [x] A divider is a horizontal line.

##### Subpage

- [x] Subpage row: A subpage row in the parent note shows the child note and an open-in-tab control ([Tabs](../../003-canvas/product.md#tab-strip)). Clicking the row opens the child note inline; the open-in-tab control opens it in a tab.
- [x] Subpage link: Any link to a note shows the note’s emoji followed by its underlined title, including links inside a block.

## Comments

- [ ] Comment button: When the user selects text in the note body, the selection menu offers **Comment** (⌘⇧M).
  - [ ] Choosing **Comment** opens the write comment card to the right of the note column (see [comment-composer.png](./comment-composer.png)).
  - [ ] The selected text stays highlighted while its comment exists.
- [ ] Write comment card: The card has a text field with the placeholder **Add a comment…** and a send button.
  - [ ] It has no attachment or mention button.
  - [ ] In a narrow note pane, the write comment card stays a full card at the bottom of the pane instead of collapsing to a marker.
- [ ] Send a comment: Sending adds the comment to the right of the note column and clears the composer.
  - [ ] An empty comment does not send.
- [ ] Comment author: A new comment shows the user name from Settings as its author.
  - [ ] When the user name is empty, the author is **You**.
- [ ] Comment card: The card shows the author’s avatar initial, the author’s name, the relative time, and the comment text (see [comment-card.png](./comment-card.png)).
  - [ ] The card floats at the same height as its highlighted text, to the right of the note column, with no vertical divider line (see [comment-card-placement.png](./comment-card-placement.png)).
  - [ ] Comment cards share the note’s annotation rail with suggestion cards ([Suggestion Card](../006-03-suggestion/product.md#suggestion-card)). They stack in vertical order, so no card covers another.
  - [ ] In a narrow note pane, comments collapse to a compact marker with a comment bubble icon and the number of comments anchored there; hovering or clicking it opens the cards as a popover.
  - [ ] Opening or closing the AI sidebar reflows the rail; the note text stays in place. When the pane becomes narrow, comment cards collapse to markers, and they expand back when it widens.
  - [ ] Hovering or focusing the card shows a reaction button, a resolve checkmark, and a three-dot menu.
  - [ ] Three-dot menu: **Edit** and **Delete** in the error red (see [comment-card-menu.png](./comment-card-menu.png)).
- [ ] The note body text stays in place when comments are shown.
- [ ] Comments are saved with the note and remain after reopening it.

## Interactions Between Note Editor and Chat

- [x] Add highlighted text to chat:
  - [x] When the user selects text, an **Add to chat** button appears with the text-editing options.
  - [x] Clicking it or pressing ⌘L opens a chat pane in the right split pane. The composer has the note's `.md` file attached and an inline chip linking the highlighted text (`title:12-18`), matching Cursor's highlight → **Add to chat** behavior.
  - [ ] The selected text stays highlighted in the note editor after it is added to the chat.
