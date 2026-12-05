# Search

The field at the top of the sidebar filters side bar module items (Favorites, Notes, Chat, and Files) in place. The project switcher, the open canvas, and Settings stay as they are.

## Field

- [x] Hotkey: ⌘K focuses the field from anywhere in the app. Clicking the field does the same. The query stays until it is cleared. An empty field shows the modules as they are, including which rows are collapsed.

## What It Matches

- [x] The query is a case-insensitive substring of the name shown in the sidebar. A note matches on its title, without `.md`. A chat matches on its title. A file or folder matches on its name.
- [x] The body of a note, the messages of a chat, and the contents of a file are not searched.
- [x] The project selected in the switcher still applies. With a project selected, search looks through the notes, chats, and files in that project. **All** searches the library. See [Projects](../005-projects/product.md#projects).
- [x] The module’s Sort and Show settings still apply to the matching rows; **View all** opens the full matching list ([Module Options](../002-sidebar/product.md#module-options), [Show Limit and View All](../002-sidebar/product.md#show-limit-and-view-all)).

## Notes

- [x] A matching note stays in its place in the tree. A parent stays, and that branch opens, when a child title matches.
- [x] A note that does not match, and has no matching child, is hidden. The open note stays in the editor.
- [x] With nothing to show, Notes says **No notes found**.

## Chat

- [x] Chat lists the chats whose title matches. A chat that does not match is hidden.
- [x] With nothing to show, Chat says **No chats found**.

## Files

- [x] Files lists the files and folders whose name matches. A folder stays when something inside it matches. A folder that does not match, and has nothing inside it that matches, is hidden.
- [x] A folder opens when its own name does not match and something inside it does.
- [x] A folder whose own name matches stays in the list and opens, even when it holds no matching item. It reads **Empty folder**.
- [x] With nothing to show, Files says **No files found**

## Favorites

- [x] Favorites lists the favorite notes, chats, files, and folders whose name matches. One that does not match is hidden.
- [x] With nothing to show, Favorites says **No favorites found**.

## Opening a Result

- [x] Clicking a note, chat, or file opens it. The query stays, so the lists stay filtered. Clearing the field restores the lists and the stored collapse state.
- [x] A collapsed module stays collapsed. Its rows are filtered when the module is open.
