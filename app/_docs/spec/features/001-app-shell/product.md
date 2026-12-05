# App Shell

The app has two main screens, the [Welcome Screen](../012-welcome-screen/product.md#welcome-screen) and the [Main Screen](#main-screen).

## App Name

The shell shows the app name **Polymatica**. Identity and packaging identifiers are specified in [App Identity](../../app-identity.md).

- [x] The window title in browser shows **Polymatica**
- [x] The app menu and process name in macOS show **Polymatica**

## Window

The window remembers its size, position, and maximized state for the next launch. The memory is global: it belongs to this OS user on this computer, so every workspace and the welcome screen use the same window state.

- [x] Closing the app remembers the window’s current size, position, and maximized state.
- [x] Opening the app restores the remembered size, position, and maximized state.
- [x] The remembered window state is not tied to a workspace: switching, opening, or closing a workspace does not change it, and a workspace opened later uses the same window state.
- [x] With no remembered window state, the app opens at 1360×860.
- [x] The window is never restored smaller than 920×600; a smaller remembered size is raised to the minimum.
- [x] If the remembered position leaves part of the window off-screen, the app moves the window into the visible work area of the nearest display without changing its size.
- [x] If the remembered position would leave the window unreachable, for example after its display was disconnected, the app opens at 1360×860 centered on the main display instead.
- [x] A window that was maximized when the app closed opens maximized again, and unmaximizing it returns it to the size and position it had before it was maximized.
- [x] Fullscreen is not remembered: a window that was in fullscreen opens in its normal state.

## Main Screen

The main screen consists of two main components, a Side Bar on the left and and a Canvas on the right. The side bar on the left holds the window controls, search, the project switcher, the four modules, and the footer. The canvas has tab strip on the top row, then the tab’s content. More details of the side bar in [Side Bar](../002-sidebar/product.md). More details of the canvas in [Canvas](../003-canvas/product.md).

## App Style

App style is described in [Design System](../../design-system.md#app-style); its implementation parameters and per-surface details are in [Implementation](../../design-system.md#implementation).
