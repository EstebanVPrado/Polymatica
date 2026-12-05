# Projects

A workspace holds many projects. A project groups the notes, chats, and files that belong to one line of work. Those items stay in the workspace library.

## Project Switcher

- [x] The switcher is a button under the search field and above the modules. 
- [x] The button shows the selected project’s emoji and name; with no project selected it shows **All**. A project with no emoji (blank counts as none) shows a folder icon on the button and in its menu row, and **All** keeps ∞ in both places.
- [x] Clicking the switcher opens the project menu.

## Project Menu

- [x] The project menu shows a list. It lists: **All**, then one row per project, in the saved order.
- [x] The current active project has a check.
- [x] Drag a project row to reorder the menu. The selected project and the order are remembered for this workspace.
- [x] **New project** asks for a name and an optional emoji. 
  - [x] **Create** adds the project, selects it. 
  - [x] **Cancel** returns to the menu. 
- [x] Naming rules:
  - [x] A name keeps any text, but a blank name is ignored. 
  - [x] `/` and `\` are dropped. 
  - [x] A name already used by another project is saved with the next numeric suffix (for example, `Work 2`), and the switcher shows that suffixed name. 

Choosing a project:
- [x] Choosing a project opens its project home in the active tab.
  - [x] A project home already open is selected.
  - [x] Double-click the project name on the switcher button to open that home project again.
- [x] Choosing **All** shows every note, chat, and file again. The current active tab remains active.

## Membership

A project is a property of each note, chat, file, and folder. An item has one project, or none. Creating the item sets it. After that, only **Add to project** and **Remove from project** change it.

New items:
- [x] A new note, chat, folder, or file joins the project selected in the switcher. With **All** selected, it belongs to none.
- [x] A note written from a chat joins that chat’s project, whatever the switcher shows. That covers Add to Chat and notes the model writes.

Add to / Remove from Project:
- [x] **Add to project** button: on the side bar, in the `…` menu of a side bar module item (note, chat, file, or folder) is the **Add to project** button, which lists the projects. 
  - [x] The project the item already belongs to is checked and cannot be chosen again.
  - [x] With no projects, the menu says **No projects yet**.
- [x] **Remove from project**: on the side bar, in the `…` menu of a side bar module item (note, chat, file, or folder), if the item belongs to a project, is the **Remove from project** button, which clears the item’s project.

Project Inheritance:
- [x]  A new subpage copies the project stored on its parent note.
- [x] A new folder or file copies the project stored on the folder that holds it. 
- [x] Only the immediate parent note/folder counts: a project stored further up (on a page above the parent note, or on a folder above the parent folder) does not count.
- [x] Moving a note out from under another note, or dragging a note onto another note, leaves the project it already has.

## What Each View Shows

- [x] With a project selected, the side bar module lists items (notes, chats, files, folders, etc.) in that project.
- [x] Right-clicking a side bar row (note, chat, file, or folder) opens that row’s `…` menu.
- [x] With no project selected (**All**), the side bar module item (chat, note, file, or folder) that belongs to a project shows that project’s name beside its label ([Design System](../../design-system.md#typography)).
  - [x] A file or folder inside a folder that already belongs to the same project shows no extra label.

## Project Home

The home is a tab titled with the project name.

### Behavior

- [x] Click the emoji to change it. Clearing it removes the emoji. 
- [x] Click the name to rename it. Enter saves. Escape cancels. 
- [x] Click the description to edit it. Enter saves. Escape cancels. Leaving the field saves. A blank description is cleared. With none, the line reads **Add a short description…**.
- [x] **Delete project** asks `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.` Confirming drops the membership on every note, chat, and file that belonged to it, closes the home tab, and, when that project was selected, returns the switcher to **All**. The notes, chats, and files remain.

### Lists

- [x] Three lists follow: notes, chats, and files in the project. An empty list says so. Clicking a note, chat, or file opens it. Each list follows that module’s Sort choice in the side bar ([Module Options](../002-sidebar/product.md#module-options)), and shows every matching item rather than only the rows inside the side bar’s Show limit.
- [x] **New note**, **New chat**, **Add file**, and **Add folder** are available on the home; imports go into the library.
