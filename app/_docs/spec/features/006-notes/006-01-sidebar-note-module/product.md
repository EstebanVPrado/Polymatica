# Side Bar Note Module

The side bar note module shows the note tree. The note editor on the canvas is in [Canvas Note Editor](../006-02-canvas-note-editor/product.md); behavior shared by both is in [Notes](../product.md).

## Side Bar Note Tree

### UI

This section describes the UI of the Note Tree, the side bar note module.

Note tree header: title, chevron, a `+` button, and a vertical `…` button
- [x] Header title: "Notes"
- [x] Chevron to the right of the title to collapse the whole note tree
- [x] `+` button
- [x] Vertical `…` (module options) button at the right end of the header.

The header’s `…`, Sort, Show, and View all behavior is shared with the other modules ([Module Options](../../002-sidebar/product.md#module-options), [Show Limit and View All](../../002-sidebar/product.md#show-limit-and-view-all)).

Notes tree:

The note tree shows one row per note. A row shows a chevron, an icon, a label, a project name, a star that marks whether the note is favorited, `+`, and `…`.

- [x] The chevron appears only on notes with children. It points right when the branch is collapsed and down when it is open. Clicking it expands or collapses that branch. Notes without children leave the chevron space empty. Child rows are indented under their parent.
- [x] The icon is the note’s emoji, or a page icon when the note has none. This rule applies wherever the note’s icon appears, including the tree and inline links.
- [x] The label is the note's name, or **New note** if it has no name. This fallback applies wherever a note's name appears: the tree, the Notes view-all tab, project lists, tab, breadcrumb, and inline links ([Note Title](../006-02-canvas-note-editor/product.md#note-title), [Show Limit and View All](../../002-sidebar/product.md#show-limit-and-view-all), [What Each View Shows](../../005-projects/product.md#what-each-view-shows)).
- [x] On hover, the row shows `+` (new subpage) and `…` (menu). The open note’s row shows the active row state from the [Design System](../../../design-system.md#accent-and-interactive-states), and `…` keeps it while its menu is open.
- [x] Right-clicking a note row in the side bar opens that row’s `…` menu.
- [x] The `…` menu is **Rename**, **Duplicate**, **Add to favorites** or **Remove from favorites**, **Copy path**, **Open in new split pane**, **Add to project**, **Remove from project**, and **Delete**. 
  - [x] The menu floats over the sidebar.
  - [x] **Rename** replaces the label with a text field: the name is preselected, shown without `.md`, with the icon beside the field.

Projects: 

See [What Each View Shows](../../005-projects/product.md#what-each-view-shows).

### UX

- [x] Create a note or subpage: In the Notes side bar module, `+` or ⌘N creates a note.
- [x] For a subpage under a note, use the row's `+`.
- [x] A new note or subpage is saved as soon as it is created, even while it is empty.
- [x] A new note or subpage appears immediately in the Notes side bar module, the Notes view-all tab, and every project list that includes it ([Show Limit and View All](../../002-sidebar/product.md#show-limit-and-view-all), [What Each View Shows](../../005-projects/product.md#what-each-view-shows)).
  - [x] While the note is empty, its label in those lists is **New note** ([Note Title](../006-02-canvas-note-editor/product.md#note-title)).
  - [x] Closing its tab leaves the note saved and listed, like any other note.
- [x] New note position: A new note or subpage is inserted at the top or the bottom of its siblings. **Top** is the default. The choice is **New note position** in Settings → Notes. See [Settings → Notes](../../010-settings/product.md#notes).
- [x] While the Notes module sorts by **Last Edited**, a new note or subpage takes its place by that sort; **New note position** applies while the module sorts by **Manual** ([Module Options](../../002-sidebar/product.md#module-options)).
- [x] Open a note:
  - [x] Clicking a note row opens that note in the active tab. 
  - [x] **Open in new split pane** in the `…` menu opens the note in a new split pane.
- [x] Duplicate a note: In the `…` menu, **Duplicate** copies the note into the same folder, named `{name} copy`, then `{name} copy 2` for further copies. The copy keeps the content, icon, and subpages, and opens in the active tab.
- [x] Delete a note: In the `…` menu, **Delete** removes the note and every note nested under it from the tree. It also removes the note's subpage block from its parent, and deleting a subpage block deletes its note and descendants.
  - [x] When the caret is not in a text field, ⌘Z restores the deleted notes and blocks, and ⌘⇧Z deletes them again.
- [x] Favorite a note: In the `…` menu, **Add to favorites** or **Remove from favorites** toggles the note's favorite state. The note header's favorite star button does the same.
- [x] Nest a note: Drag a note row onto another note to nest it under that note.
- [x] Reorder a note: With the Notes module sorted by **Manual**, ⌥-drag a note row to reorder it among its siblings. While sorted by **Last Edited**, a drag cannot change the order; choose **Manual** first ([Module Options](../../002-sidebar/product.md#module-options)).
- [x] Un-nest a note: Drag a subpage row into the empty area of the Notes module—below the last row or anywhere not on a note row—to move the note and its subpages to the top level. While the subpage is dragged over it, the module body shows the same blue inset ring as the Files module ([Files](../../008-files/product.md#side-bar-file-tree)).
  - [x] Un-nesting works under **Manual** and **Last Edited**. Under **Manual**, the note is placed after the last top-level note; under **Last Edited**, it takes its place by last-edited time.

- [x] Attach or link a note by dragging it: Drag any note row, including a favorite from the Favorites module, onto a chat to attach it as a chip without sending. Drag a note row onto an open note to insert a link to that note, displayed as in **Subpage link** ([Canvas Note Editor](../006-02-canvas-note-editor/product.md#subpage)).

- [x] Rename a note: Press Enter or leave the rename field to apply the new name. The title field follows **Enter in the title**. A blank name is ignored, and `/` and `\` are removed.
  - [x] The user can give notes the same name. (Backend handling in [Side Bar Note Module Implementation](./tech.md#side-bar-note-module-implementation).)
  - [x] Cancel a rename: In the rename field, Escape cancels.
