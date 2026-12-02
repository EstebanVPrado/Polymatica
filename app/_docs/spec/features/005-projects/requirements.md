# Projects

A workspace holds many projects. A project groups the notes, chats, and files that belong to one line of work. Those items stay in the workspace library.

## Project Switcher

- [x] The switcher is the raised glass button under the search field and above the modules ([App Style](../../design-system.md#app-style)). It shows the active project. 
- [x] The button shows the selected project’s emoji and name. With no project selected it shows ∞ and **All**.
- [x] Clicking the switcher opens the project menu.

## Project Menu

- [x] The project menu shows a list. It lists: **All**, then one row per project, in the saved order.
- [x] The current active project has a check. Drag a project row to reorder the menu. The selected project and the order are remembered for this workspace.
- [x] A project with no emoji shows a folder icon on the button and in its menu row. **All** keeps ∞ in both places. A blank emoji counts as none.
- [x] **New project** asks for a name and an optional emoji. 
  - [x] **Create** adds the project, selects it. 
  - [x] A blank name is ignored. `/` and `\` are dropped. A name already used by another project is saved with the next numeric suffix, and that suffix is the name the switcher shows.
  - [x] **Cancel** returns to the menu. 
- [x] Naming Rules: A project name keeps any text, but a blank name is ignored and `/` and `\` are dropped. A name already used by another project is saved with the next numeric suffix, and that suffix is the name the switcher shows.
- [x] Choosing a project filters Notes, Chat, and Files to that project and opens its home in the active tab ([Tabs](../003-canvas/requirements.md#tabs)). A home already open is selected. Double-click the project name on the switcher button to open that home again.
- [x] Choosing **All** shows every note, chat, and file again. An open project home stays open until its tab closes or another item opens in it ([Tabs](../003-canvas/requirements.md#tabs)).

## Membership

A project is a property of each note, chat, file, and folder. An item has one project, or none. Creating the item sets it. After that, only **Add to project** and **Remove from project** change it. Nesting a note does not, and neither does the folder a file sits in.

- [x] A new note or chat from the sidebar, a shortcut, New Tab, or the first send on home joins the project selected in the switcher. With **All** selected, it belongs to none.
- [x] A new folder, an added file, an added folder, or an added PDF does the same.
- [x] A note written from a chat joins that chat’s project, whatever the switcher shows. That covers Add to Chat and notes the model writes. Saving again, editing the note, or duplicating the note or the chat keeps the membership it already has.
- [x] A new subpage copies the project stored on its parent note. A new folder, or an added file or folder, copies the project stored on the folder that holds it.
- [x] Only the immediate parent counts: a project stored only above it — on a page above the parent note, or on a folder above the parent folder — does not count. When the parent stores no project, the new item follows the switcher.
- [x] Moving a note out from under another note leaves the project it already has.
- [x] Dragging a note onto another note leaves the project it already has.
- [x] **Add to project**, on the `…` menu of a note, chat, file, or folder, lists the projects. The project the item already belongs to is checked and cannot be chosen again. With no projects, the menu says **No projects yet**. **Remove from project** appears when the item belongs to one.
- [x] **Remove from project** clears the project on a chat, a file, or a folder. A file inside a folder does not take that folder’s project after it is removed.
- [x] **Remove from project** on a note clears that note’s project. The note does not take a project from a page above it.

## What Each View Shows

- [x] With a project selected, Chat lists the chats in that project.
- [x] With a project selected, Notes, in the sidebar and on the project home, lists the notes whose own project is that one. A child page is not included only because a parent belongs. A parent note stays in the list when a note inside it belongs and the parent does not, so that note can be reached.
- [x] With a project selected, Files keeps a folder in the list when something inside it belongs to the project.
- [x] A file or folder is listed for its own project, in the sidebar and on the project home. It is not listed only because a folder above it belongs. The project home keeps a folder in the list when something inside it belongs, the same way Files does.
- [x] In **All**,
  - [x] A chat that belongs to a project shows that project’s name in small type beside its title.
  - [x] A note that belongs to a project shows that project’s name in small type beside its title.
  - [x] The name on a note is the project stored on that note. A project on a page above it is not shown.
  - [x] A file or folder does the same. One inside a folder that already belongs to that same project shows no extra label.

## Project Home

The home is a tab titled with the project name.

- [x] UI page description: The page shows the emoji, the name, the description, three lists, and a delete button. 

### Behavior

- [x] Click the emoji to change it. Clearing it removes the emoji and the folder icon returns. 
- [x] Click the name to rename it. Enter saves. Escape cancels. A blank name is ignored. 
- [x] Click the description to edit it. Enter saves. Escape cancels. Leaving the field saves. A blank description is cleared. With none, the line reads **Add a short description…**.
- [x] **Delete project** asks `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.` Confirming drops the membership on every note, chat, and file that belonged to it, closes the home tab, and, when that project was selected, returns the switcher to **All**. The notes, chats, and files remain.

### Lists

- [x] Three lists follow: notes, chats, and files in the project. An empty list says so. Clicking a note, chat, or file opens it. The chats list is ordered newest first, the same as the Chat module ([AI Chat](../007-ai-chat/requirements.md#ui)).
- [x] **New note** and **New chat** join this project.
- [x] **Add file** and **Add folder** import into the library and add the import to this project.
