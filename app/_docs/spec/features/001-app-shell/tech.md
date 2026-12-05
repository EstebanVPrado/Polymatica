# App Shell Implementation

How the Electron frame is built. Behavior is in [Requirements](./product.md), the stack in [Architecture](../../architecture.md), identifiers in [App Identity](../../app-identity.md), and surface parameters in [Design System](../../design-system.md#implementation). The side bar and the tabs have their own implementation notes ([Side Bar](../002-sidebar/tech.md), [Tabs](../003-canvas/tech.md)); this file covers startup, window chrome, screen gating, and packaging only.

## Process and Window

- [x] One Electron main process (`electron/main.ts`) creates one `BrowserWindow` from `app.whenReady()`, after `app.setName('Polymatica')` and `createMenu()` have run.
- [x] The default window is 1360×860 with a 920×600 minimum, `titleBarStyle: 'hiddenInset'`, `trafficLightPosition: { x: 21, y: 21 }`, `backgroundColor: '#e4e9f4'`, and `title: 'Polymatica'`. Stored bounds replace the default size and position ([Window State](#window-state)).
- [x] `webPreferences` use the compiled `dist-electron/electron/preload.js`, `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: false`. The renderer reaches disk, dialogs, and the network only through `window.polymatica`.
- [x] `isDev` is true only when the app is unpackaged and `ELECTRON_START_URL` is set. In dev the window loads that URL; otherwise it loads `dist/index.html` resolved from `__dirname/../../dist/index.html`.
- [x] `setWindowOpenHandler` sends a target to `shell.openExternal` and denies opening a second in-app window.
- [x] macOS recreates the window on `activate` when none is open; `window-all-closed` quits on every platform except macOS; `will-quit` flushes and drops the remembered workstation and unregisters global shortcuts.
- [x] In dev the Dock icon is `build/icon.png` set with `app.dock.setIcon`; a packaged build takes its icon from electron-builder `mac.icon`.

## Window State

- [x] `electron/windowState.ts` stores the window bounds in `app.getPath('userData')/polymatica-window.json` as `{ x, y, width, height, maximized }`, beside the project catalog, so the state is machine-local and not written to a workspace.
- [x] On launch, the stored bounds are applied and a size below the 920×600 minimum is raised to the minimum. A window that is partly off-screen is moved into the nearest display’s work area without resizing; a window whose bounds do not intersect any display’s work area falls back to 1360×860 centered on the primary display.
- [x] `maximized` is written when the window maximizes or unmaximizes and read after the normal bounds are applied, so a maximized window reopens maximized. The normal bounds are kept while maximized, so unmaximizing returns to them. Fullscreen is not stored.
- [x] Bounds and `maximized` are written when the window moves, resizes, maximizes, or unmaximizes (debounced) and when it closes, so the latest window state survives a quit.
- [x] The macOS `activate` recreation and the first launch read the same file, so reopening the window after every window is closed restores the same size, position, and maximized state.

## Identity

- [x] `app.setName('Polymatica')` supplies the process name and the macOS application-menu label (`app.name`); the packaged name comes from `productName` ([App Identity](../../app-identity.md)).
- [x] The menu template has the macOS app menu (about, services, hide, quit), File (New Tab `CmdOrCtrl+T`, New Note `CmdOrCtrl+N`, New Chat `CmdOrCtrl+Shift+N`, Open Project `CmdOrCtrl+O`, Close Project, Close Tab `CmdOrCtrl+W`), Edit roles, View reload/devtools, and Window minimize/zoom.
- [x] File items that act on the renderer send `new-tab`, `new-file`, or `close-tab` over IPC; Open Project and Close Project call `pickProject` and `closeActiveProject` in the main process.
- [x] The Dock label is the `.app` bundle name, which `app.setName` cannot change for an unbundled Electron. `electron/run-polymatica.sh` therefore execs the binary inside a `Polymatica.app` clone built by `electron/ensure-dock-name.cjs`, which patches `CFBundleDisplayName`, `CFBundleName`, `CFBundleIdentifier` (`com.polymatica.ai`), and the localized strings, ad-hoc codesigns the clone, and rebuilds it when `PATCH_REV` or the Electron binary changes.
- [x] `index.html` sets the page title to **Polymatica — Local AI Workspace**, so the browser tab and the Electron window title both begin with Polymatica; the `BrowserWindow` title is the pre-load fallback.

## Renderer Boot and Screen Gate

- [x] `src/main.tsx` mounts `App` inside React `StrictMode` on `#root`; `src/index.css` carries Tailwind and the glass tokens; `index.html` sets the body to `#e4e9f4` with `overflow-hidden`.
- [x] `App` holds `gate: 'loading' | 'projects' | 'workspace'`. It starts at `loading`; boot calls `window.polymatica.projectState()`, opens a remembered workspace when `state.active` is set, and otherwise settles on `projects`.
- [x] `loading` renders only the wallpaper and an empty top drag strip, so the welcome screen never flashes before a remembered workspace replaces it.
- [x] `projects` renders `WelcomeScreen`; opening or creating a workspace enters `workspace`; closing the active project returns to `projects`.
- [x] `workspace` renders the main screen: wallpaper layer, floating header, side bar panel, canvas panel, and, when open, the AI sidebar panel ([AI Sidebar](../013-ai-sidebar/tech.md#floating-panel)). The shell owns only this frame; the panels delegate to `FileSidebar`, the canvas components, and `AiSidebar`.

## Main Screen Frame

- [x] Layout constants live in `App.tsx`: `SHELL_GUTTER = 8` (outer inset), `SHELL_GAP = 8` (side bar to canvas), sidebar default 240 with a 200–440 range, and split default ratio 0.52 clamped to 0.28–0.72.
- [x] The root is a full-viewport flex column over a fixed, pointer-inert `.app-wallpaper` layer. The main row is `min-h-0 flex-1` with 8px padding and an 8px gap, so a panel scrolls internally and the window itself never scrolls.
- [x] The header floats at `left-2 top-2`, 40px tall, `z-50`, and is an `.app-drag-region`; every control inside it is `.app-no-drag`, so empty header space moves the window while a click on a control does not.
- [x] In Electron the traffic lights occupy the header's first 56px; outside Electron the same row draws three mock dots, so the browser layout matches the desktop one.
- [x] With the side bar open, the header takes the sidebar width and carries the resize handle on its right edge. With it closed, the tab band reserves `pl-44` for the floating controls, and that reserve is not a drag region.
- [x] The side bar is a `liquid-glass-panel`; the canvas is `liquid-glass-panel liquid-glass-panel--readable` with a 40px `liquid-glass-chrome` top bar that holds the tab strip and split divider. The material values themselves are in [Design System](../../design-system.md#implementation).
- [x] Double-clicking the tab band, but not a button, input, or `[data-no-window-zoom]` element, toggles maximize through `window.polymatica.toggleMaximize()`.
- [x] Dropping files anywhere on the window is prevented from navigating the renderer; only explicit import or drop targets handle the files.

## Session Continuity

- [x] The main process keeps the latest `WorkstationState` for the open workspace in `rememberedWorkstation`. `rememberWorkstation` schedules a 400 ms write into `.polymatica/workspace.json` under `workstation`; `flushWorkstationNow` writes immediately before a workspace switch, a window close, and quit.
- [x] While a session is held, `withRememberedWorkstation` merges it into any renderer rewrite of `workspace.json`, so saving workspace metadata cannot drop the live session.
- [x] The shell owns when a session is read, captured, and written. What the session contains (tabs, active tab, split, sidebar width, collapsed modules, expanded folders) is defined by [Tabs](../003-canvas/tech.md) and [Side Bar](../002-sidebar/tech.md).

## Build and Packaging

- [x] `npm run build` runs `tsc -p tsconfig.electron.json`, `tsc -b`, and `vite build`: the main and preload compile to CommonJS in `dist-electron/`, the renderer and `shared/` type-check with `noEmit`, and Vite emits `dist/`. `package.json` `main` is `dist-electron/electron/main.js`.
- [x] `vite.config.ts` uses `base: './'` so the packaged app can load assets over `file://`, a strict dev port of 5174, an `@shared` alias, and a resolver order that prefers `.ts` sources over the compiled `.js` twins.
- [x] `npm run electron:dev` compiles the main process, starts Vite on 5174, waits for it, and launches through `electron/run-polymatica.sh` with `ELECTRON_START_URL`. `electron:start` builds both sides first; `electron:pack` adds `electron-builder --mac --dir`.
- [x] electron-builder uses `appId: com.polymatica.ai`, `productName: Polymatica`, and packages `dist/`, `dist-electron/`, `ensure-dock-name.cjs`, and `build/icon.png`; the macOS target is `dir` and `dmg` with category `public.app-category.productivity`.

## Verification

- Run `npm run build`: the main, preload, renderer, and shared types compile and Vite emits the bundle.
- Run `npm run electron:dev`: one window opens with the Dock, process name, and app menu reading **Polymatica**; a remembered workspace opens without a welcome flash; closing the project returns to the welcome screen.
- In the Electron window, an external link opens in the system browser, the empty header area drags the window, the sidebar resizes only between 200 and 440, and the split ratio stays between 0.28 and 0.72.
- In the browser (`npm run dev`), the tab title contains Polymatica and the header draws mock traffic lights, so the layout is reviewable without Electron.

## Not in This File

- Side bar content, modules, search, and project switcher: [Side Bar](../002-sidebar/tech.md).
- Tab strip, panes, history, and canvas content: [Tabs](../003-canvas/tech.md).
- Welcome-screen content and project creation UI: [Welcome Screen](../012-welcome-screen/tech.md) and [Projects](../005-projects/tech.md).
- Glass values, surfaces, and accessibility fallbacks: [Design System](../../design-system.md#implementation).
