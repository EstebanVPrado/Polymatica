# Welcome Screen

The welcome screen shows when no workspace is open. The app returns here after **Log out**.

## UI

The welcome screen has two columns.

The left column:
- [x] Has a background image.
- [x] Shows the app name and a brand tagline in its top-right corner.

The right column holds the Workspace Selector, whose default view offers:
- [x] "Open an existing workspace" button
- [x] "Create a new workspace" button
- [x] "Your Workspaces": a fixed-height, scrollable list of remembered workspaces
- [x] A filter field and a refresh button above the list; the filter narrows it, and refresh re-reads it.
- [x] "Send feedback" link at the bottom

## UX

- [x] The workspace that was open in the previous session reopens on launch.
- [x] "Open an existing workspace" button: opens the folder picker. Choosing a workspace folder opens it on the main screen and adds it to **Your Workspaces**.
- [x] Cancelling the folder picker leaves the user on the welcome screen with nothing opened.
- [x] "Create a new workspace" button: switches the form to a create view with **Name** and **Location**. The location starts at the folder used last, and **Choose** picks another one.
- [x] **Create workspace** creates the folder on this Mac and opens the new workspace. **Back** returns to the default Workspace Selector view and creates nothing. A missing name or location shows a short message and creates nothing.
