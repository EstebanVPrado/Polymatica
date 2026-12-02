# App Shell

The app has two main screens, the [Welcome Screen](#welcome-screen) and the [Main Screen](#main-screen).

## App Name

- [x] The app name is **Polymatica** in:
  - [x] The window title in browser 
  - [x] The app menu and process name in macOS
  - [x] The packaged build
  - [x] The packaged build uses `productName`
- [x] The bundle id is `com.polymatica.ai`
- [x] The npm package is `polymatica-ai`
- [x] The macOS app bundle is `Polymatica.app`
- [x] A workspace keeps its metadata in `.polymatica/`

## Welcome Screen

The welcome screen is where the app starts for the first time. It opens or creates a workspace.

### UI

The welcome screen has two columns:

The left column: 
- [x] Has an image as background.
- [x] On the top right corner: the app name and a brand tagline.

The right column has the Workspace Selector form. It offers:
- [x] "Open an existing workspace" button
- [x] "Create a new workspace" button
- [x] Filter field and a refresh button above a fixed-height
- [x] "Your Workspaces": a scrollable list of remembered workspaces
- [x] "Send feedback" link at the bottom

### UX

- [x] A workspace that was open last time reopens on launch.
- [x] "Open an existing workspace" button: opens the folder picker. The user chooses a workspace folder, the app opens it on the main screen, and the workspace joins **Your Workspaces** on the welcome screen. Cancelling the picker leaves the user on the welcome screen with nothing opened.
- [x] "Create a new workspace" button: switches the form to a create view with **Name** and **Location**; the location starts at the folder used last, and **Choose** picks another one. **Create workspace** creates the folder on this Mac and opens the new workspace, while **Back** returns to the two buttons and creates nothing. A missing name or location shows a short message and creates nothing.

## Main Screen

The main screen consists of two main components, a Side Bar on the left and and a Canvas on the right. The side bar on the left holds the window controls, search, the project switcher, the four modules, and the footer. More details in [Side Bar](../002-sidebar/requirements.md#side-bar). The canvas has tab strip on the top row, then the tab’s content.

## App Style

App style is described in [Design System](../../design-system.md#app-style); its implementation parameters and per-surface details are in [Implementation](../../design-system.md#implementation).
