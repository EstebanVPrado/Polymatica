# Welcome Screen

The welcome screen is where the app starts when no workspace is open. It opens or creates a workspace, and the app returns here after **Log out**.

## UI

The welcome screen has two columns:

The left column: 
- [x] Has an image as background.
- [x] On the top right corner: the app name and a brand tagline.

The right column has the Workspace Selector form. It offers:
- [x] "Open an existing workspace" button
- [x] "Create a new workspace" button
- [x] Filter field and a refresh button above a fixed-height list
- [x] "Your Workspaces": a scrollable list of remembered workspaces
- [x] "Send feedback" link at the bottom

## UX

- [x] A workspace that was open last time reopens on launch.
- [x] "Open an existing workspace" button: opens the folder picker. The user chooses a workspace folder, the app opens it on the main screen, and the workspace joins **Your Workspaces** on the welcome screen. Cancelling the picker leaves the user on the welcome screen with nothing opened.
- [x] "Create a new workspace" button: switches the form to a create view with **Name** and **Location**; the location starts at the folder used last, and **Choose** picks another one. **Create workspace** creates the folder on this Mac and opens the new workspace, while **Back** returns to the two buttons and creates nothing. A missing name or location shows a short message and creates nothing.
