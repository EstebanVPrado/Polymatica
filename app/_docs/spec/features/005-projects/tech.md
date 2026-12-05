# Projects Implementation

How workspace projects, the switcher, membership, and the project home are built. Behavior is in [Requirements](./product.md); the switcher lives in the [Side Bar](../002-sidebar/tech.md); the home opens as a tab through [Tabs](../003-canvas/tech.md); catalog-level workspace behavior is in [App Shell](../001-app-shell/tech.md).

## Data Model

- [x] `UserProject` in `shared/types.ts` is `{ id, name, folder, emoji?, description? }`. `folder` is the workspace-relative project folder, `projects/<slug>`; `id` is the folder's file id.
- [x] A project is a folder under `projects/` containing a hidden `.project.json` marker (`PROJECT_MARKER`) with schema `polymatica.project.v1` (`PROJECT_MARKER_SCHEMA`). The marker holds `name`, `emoji`, and `description`; `parseProjectMarker` validates it and falls back to the folder slug as the label.
- [x] `userProjects(files)` builds the list from folders directly under `projects/` that contain a marker, parses each marker, and sorts by name with a case-insensitive comparison. The sidebar, project home, filters, and tab resolution all use it.
- [x] Membership is stored per item, not by folder containment. A note keeps `project` in its markdown front matter, a chat keeps `project` in its JSON, and a library file or folder keeps its tag in `.polymatica/files-index.json` (`FILES_INDEX`, `FILES_INDEX_SCHEMA`) under `projects`. `ProjectStore` applies these tags when it lists files.
- [x] The selected project and menu order are `WorkspaceMetadata.projects`, typed `ProjectsUiConfig { active: string | null; order: string[] }`. `projectsUiConfigOf` normalizes it against the current project folders, so a removed folder drops out and a new one is appended.
- [x] A project home tab id is `project:<folder>` (`userProjectTabId`, `parseUserProjectTabId`, `isUserProjectTab`). It is a tab token, not a file id; tab persistence stores the same token.

## Project Switcher

- [x] `ProjectSwitcher` (`src/components/ProjectSwitcher.tsx`) renders the raised glass button and its menu. The button shows the active project's emoji (folder glyph when blank) and name, or **∞ All** when `active` is null.
- [x] The menu lists **All** first, then projects in `order`. A project missing from `order` is appended. The active row carries a check.
- [x] Reordering uses an HTML5 drag on the grip button. The drop handler calls `onReorder(next)`, which `FileSidebar` forwards to `App`'s `onReorderProjects`; `App` writes `projects.order` through `updateProjectsConfig`.
- [x] Choosing **All** calls `onSelect(null)`, choosing a project calls `onSelect(folder)`, and both commit `projects.active`. Choosing a project also calls `onOpenHome(folder)`; double-clicking the name label calls `onOpenHome(active)` again.
- [x] **New project** switches the menu to an inline form with an emoji field and a name field. `submitCreate` ignores a blank name, calls `onCreate(name, emoji)`, selects the created folder, opens its home, and closes the menu.
- [x] `App`'s `handleCreateProject` calls `window.polymatica.createTaggedProject`, adopts the returned file list, and writes `projects.order` with the new folder appended and `projects.active` set to it. A failure surfaces through `window.alert`.

## Creating, Renaming, and Deleting

- [x] The main-process `ProjectStore.createUserProject` rejects a blank name, runs `sanitizeProjectName` (drops `/` and `\`, rejects `.`, `..`, and dot-prefixed names), picks `projects/<slug>` with `uniqueProjectDir` (numeric suffix when taken), creates the folder, and writes the marker with `name`, optional `emoji`, and optional `description`.
- [x] `renameUserProject` validates the same way, writes the new marker, renames the folder to the new slug when it changed, and calls `rewriteProjectMembershipPaths(prevRel, nextRel)`: every note and chat tagged with the old folder is rewritten, and `retargetLibraryProjectFolder` moves the matching library tags to the new folder.
- [x] `updateProjectMarker` patches `emoji` and `description` in the marker and delegates a name change to `renameUserProject`. The project home calls it for inline emoji and description edits.
- [x] `deleteUserProject` clears membership on every note and chat tagged with the folder (`setFileProjectOnDisk(..., null)`), calls `clearLibraryProject(rel)` for library tags, then removes the project folder recursively. Notes, chats, and files stay in the library.
- [x] `App`'s `handleDeleteFile` recognizes a project id, confirms with `Delete “{name}”? Notes, chats, and files stay in your library. Only the project is removed.`, calls `deleteTaggedProject`, closes the home tab `project:<folder>` and every tab inside the project, drops the folder from `projects.order`, and returns `projects.active` to **All** when it pointed at the deleted project.

## Membership

- [x] New items inherit the project selected in the switcher. `App`'s `handleCreateFile` passes `activeLibraryProject()` (or an explicit folder) to `window.polymatica.createFile`; `ProjectStore.projectForNewItem` uses the explicit folder, otherwise `activeProjectFolder()`, which reads `projects.active` from `.polymatica/workspace.json`.
- [x] A note written from a chat uses the chat's project. `projectForCreatedNote(fromChat)` returns the chat folder when supplied, otherwise the switcher's project.
- [x] A new subpage or child note copies its immediate parent's own project: `handleCreateChildNote` and `handleCreateChildPage` use `directNoteProject(parent) ?? activeLibraryProject()`. A new folder or imported file uses the library handler's explicit project or the switcher.
- [x] `handleTagFile` is the **Add to project** / **Remove from project** path. For a note, chat, or library item it calls `window.polymatica.setFileProject(fileId, folder | null)`: notes and chats are rewritten on disk (`setFileProjectOnDisk`), library items are tagged in the files index. A draft is tagged in memory only. Legacy items outside the library fall back to `moveFile`.
- [x] `setFileProject` does not move an item. `canTagToProject` excludes workspace metadata, `.env`, hidden names, and top-level `projects/` or `.polymatica/` entries.
- [x] Removing a project from an item clears only that item's tag. A file inside a tagged folder does not inherit the folder's tag, and a note does not inherit an ancestor page's tag.

## Filtering and Labels

- [x] The sidebar chats and notes use `matchesProjectFilter`: a note matches when its own `project` is active or when it is an ancestor of a note that belongs (`noteMatchesProjectFilter`); chats match on their own `project`.
- [x] The Files module and the project home use `libraryFileMatchesProject`: a file matches on its own tag, and a folder matches when it is tagged or contains a tagged descendant. A folder is kept so the tagged item can be reached.
- [x] With **All** selected, the sidebar shows a project name beside a tagged row: `renderModuleItemRow` reads `file.project` for chat and note rows, `favoriteProjectName` does it for favorites (omitting a library item whose parent already carries the same project), and `NotesTree` receives `projectLabelFor` for tree rows.
- [x] Project membership does not change when a note is nested, moved, or dragged; the handlers rewrite path-based links and titles, not `project`.

## Project Home

- [x] `renderProjectPane` resolves the tab's folder through `userProjects` and renders `ProjectHome`; a missing project renders nothing, so a stale tab disappears until the record returns.
- [x] `ProjectHome` filters `files` into three lists: notes with `project === folder` and a non-hidden name; chats with `project === folder` and no draft id; and library files and folders under `files/` that pass `libraryFileMatchesProject`. Empty lists read **No notes in this project yet.**, **No chats in this project yet.**, and **No files in this project yet.**
- [x] Each list follows that module’s Sort choice from `sidebar.moduleOptions` and shows every matching item; the side bar Show limit does not apply ([Side Bar Implementation](../002-sidebar/tech.md#rendering-and-data-flow)).
- [x] The header edits the emoji through `window.prompt`, the name through an inline input (Enter saves, Escape cancels, blank is ignored), and the description through an inline input (Enter and blur save, Escape cancels). Name edits call `onRename`, which uses `renameTaggedProject` and then `listFiles`; emoji and description edits call `updateProjectMarker`.
- [x] **New note** and **New chat** call `handleCreateFile(type, undefined, undefined, folder)` so the item is created in that project. **Add file** and **Add folder** call `handleImport(kind, FILES_FOLDER, folder)` so the import lands in the library and is tagged to the project.
- [x] Clicking a note, chat, or file row calls `onOpenFile`; a folder row is not clickable in the home list.
- [x] **Delete project** calls `App`'s `handleDeleteFile(project.id)` and follows the confirm-and-cleanup path above.

## Verification

- Run `npm --prefix app run build`: the renderer, main process, and shared types compile.
- In the Electron window, create a project, reorder the menu, select it and open its home, create a note and chat from the home, add a file, rename the project, and delete it. Confirm the order and selection survive a restart, the home tab closes on delete, the switcher returns to **All**, and the items remain in the library.
- Inspect `.polymatica/workspace.json` (`projects.active`, `projects.order`), `projects/<slug>/.project.json`, note front matter, and `.polymatica/files-index.json` to confirm the stored state.
