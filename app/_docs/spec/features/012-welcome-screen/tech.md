# Welcome Screen Implementation

How the workspace chooser is built. Behavior is in [Requirements](./product.md); the shell that gates the screen and restores a workspace is in [App Shell](../001-app-shell/tech.md); the main-screen workspaces catalog lives in `electron/catalog.ts`, and feedback is in [Feedback](../011-feedback/tech.md).

## Screen Gate

- [x] `App` holds `gate: 'loading' | 'projects' | 'workspace'`. `loading` renders only the wallpaper and an empty top drag strip, so the welcome screen never flashes while a remembered workspace is being opened.
- [x] On boot `App` registers the main-process listeners and calls `window.polymatica.projectState()`. When `state.active` is set it calls `enterProject(state.active.root)`; otherwise it settles on `projects` and renders `WelcomeScreen`.
- [x] `onProjectChanged` also drives the gate. A state with no active project clears `files`, resets the layout, closes Settings, and returns to `projects`; a state with an active root enters that workspace unless it is already open.
- [x] **Log out** in the sidebar calls `handleLogout`, which calls `window.polymatica.closeProject()`. The main process clears the catalog's `activeRoot` and closes the `ProjectStore`; the broadcast then returns the renderer to `projects`.
- [x] `projectError` is passed to `WelcomeScreen` as `error` and rendered in its alert row. Opening or creating clears it first, and a failed `enterProject` or boot sets it.

## Workspace Catalog

- [x] `electron/catalog.ts` stores the remembered workspaces in `app.getPath('userData')/polymatica-projects.json` as `{ activeRoot, projects, hidden }`. `projects` is a list of absolute roots capped at the last 20; `hidden` holds roots the user removed from the list.
- [x] `projectSnapshot()` returns `{ active, projects, defaultDirectory }`. It resolves `activeRoot` when the folder still exists (clearing it when it does not), builds `ProjectSummary` rows, filters hidden and duplicate entries, and defaults the directory to `~/Documents`.
- [x] `describeProject` reads the workspace's `.polymatica/workspace.json` (or the legacy folder) to take the active workspace's `name` and `emoji`; `displayPath` shortens a path under the home directory to `~`.
- [x] `rememberProject(root)` adds a root to the list when it is new, sets `activeRoot`, and un-hides it. `forgetProject(root)` hides it, drops it from the list, and clears `activeRoot` when it was active.
- [x] `defaultDirectory` is always `~/Documents`; the create form starts there and keeps a directory the user picks during the session.

## Welcome Screen Component

- [x] `WelcomeScreen` (`src/components/WelcomeScreen.tsx`) is a two-column layout on the shell wallpaper. The left identity panel uses `src/assets/daedalus-roman-fresco.jpg` behind a glass edge and shows **Polymatica** with the tagline; it is hidden below `lg` and the form repeats the name at the top on narrow widths.
- [x] The right panel is a readable glass panel whose first row is the drag band. The form is centered in a maximum-width column, with the **Send feedback** link pinned at the bottom.
- [x] The component owns only view state: `mode` (`actions` or `create`), `query`, `name`, `directory`, `localError`, and `pending`. `loading` from `App` combines with `pending` into `busy`, which disables every control.
- [x] The filter runs over `name` and `displayPath` with a case-insensitive substring. The refresh button calls `onRefresh`, which re-runs `projectState` and replaces the list and default directory.
- [x] The list is fixed-height (`h-[11rem]`, scrollable) so filtering does not re-center the column. `ProjectList` shows each workspace's emoji or folder glyph and name; a hover **X** calls `onRemoveProject`.
- [x] The empty list distinguishes **No workspaces yet.** from **No matching workspaces.** using the unfiltered total.

## Opening and Creating

- [x] **Open an existing workspace** calls `onPickFolder`. `App` calls `window.polymatica.pickProject()`, which opens a directory dialog and, on a choice, runs `openAndRemember(root)`: resolve and validate the folder, flush any previous workspace session, open the `ProjectStore`, remember the project, broadcast the new state, and return the file list. Cancelling the dialog returns null and changes nothing.
- [x] **Create a new workspace** switches to the create form. **Name** is required and **Location** starts at `defaultDirectory`; **Choose** calls `onChooseDirectory` (`chooseDirectory` dialog) and keeps the current value when cancelled. **Back** returns to the two actions without creating anything.
- [x] Submitting calls `onCreateProject(name, directory)`, which `App` forwards to `window.polymatica.createProject`. The main process validates the name with `projectFolderName` (rejects blank, `.`, `..`, a path separator, and anything containing `..`; turns `:` into `-`), creates `<directory>/<name>` recursively, and runs `openAndRemember`.
- [x] The form reports a missing name or location locally (`Name this workspace`, `Choose a folder for the workspace`); any thrown error from open or create is caught by `run` and shown in the alert row. A successful create opens the workspace on the main screen.
- [x] `openAndRemember` makes the opened root the active project, so the workspace joins **Your workspaces** and reopens on the next launch.
- [x] Removing a row calls `onRemoveProject`, which calls `window.polymatica.forgetProject(root)` and replaces the list and default directory with the returned snapshot. If the removed root was active, the store closes; the welcome screen itself is unaffected because it is already showing.
- [x] **Send feedback** calls `openFeedback()` from `src/feedback.ts`, which opens `mailto:devs@polymatica.com?subject=Polymatica%20feedback`.

## Startup Restoration

- [x] A workspace that was open last time reopens because the catalog's `activeRoot` is set by `rememberProject` and read by `projectSnapshot` at boot. `enterProject` then opens its folder, reads provider keys and model settings, restores the workstation layout, sidebar, and expanded folders, and flips the gate to `workspace`.
- [x] If the remembered folder is missing, `projectSnapshot` clears `activeRoot` and the app stays on the welcome screen instead of failing.
- [x] The welcome screen is only the `gate === 'projects'` branch of `App`; it owns no workspace state and mounts fresh each time the gate returns to `projects`.

## Verification

- Run `npm --prefix app run build`: the renderer, main process, and shared types compile.
- Run `npm --prefix app run electron:dev`: on first launch the welcome screen appears with no flash; opening a folder enters the workspace and adds it to the list; creating a workspace writes the folder and enters it; cancelling the folder dialog leaves the screen unchanged; reopening the app returns to the last workspace; removing a row and logging out return to the welcome screen.
- Inspect `~/Library/Application Support/Polymatica/polymatica-projects.json` (the Electron `userData` directory) to confirm `activeRoot`, `projects`, and `hidden`.
- There is no automated welcome-screen test; verify the actions manually.
