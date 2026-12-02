# Design System

## App Style

Polymatica is built on a liquid glass style. The window rests on a light wallpaper, and the shell is a set of translucent panels that float above it: the side bar and the canvas. Every surface shares one material, so the shell reads as a single sheet of glass rather than a set of separately styled components. Content sits on a readable tint that keeps long-form text at full contrast, while controls, bars, and cards step forward through tint and elevation instead of borders. Notes are the exception: their page is opaque white, so the title and the body share one even surface.

The style follows three principles. First, one material with a small set of tints — clear glass, chrome, and raised control — so hierarchy comes from elevation, not decoration. Second, hairlines and white hover tints in place of zinc borders, so edges stay quiet over a colored backdrop. Third, the design degrades cleanly: Reduce Transparency, Increase Contrast, and a missing `backdrop-filter` each replace the glass with an opaque, legible surface, and menus and dialogs stay solid so the tint never shows through them. The implementation parameters and per-surface details are in [Implementation](#implementation).

## Implementation

The design principles are in [App Style](#app-style). These are the implementation parameters and per-surface details behind them.

### Material

- [x] The window rests on the app wallpaper: a light desk color with four soft color fields (indigo, pink, teal, amber) for the glass to refract. It is one fixed layer behind the shell, takes no pointer events, and never scrolls. The loading window in [App Shell](features/001-app-shell/requirements.md#app-shell) shows the same wallpaper, and the window and page backgrounds use its desk color so the first paint is not white.
- [x] A glass rect is a translucent white tint over one `backdrop-filter` blur of 26px with a 180% saturation lift, a 1px specular highlight on its top inner edge, a 1px hairline on its bottom inner edge, a 1px white edge border, and a soft drop shadow. The tint, blur, edge, and shadow read from `--glass-*` custom properties, so the shell has one material, not one per component.
- [x] A surface that holds content adds the readable modifier: a stronger white tint (78%) that keeps long-form text at full contrast. Chat, project-home, launcher, `.env`, and library-file text sits on that sheet. A note is the exception: its page is opaque white.
- [x] A note page is opaque white, not glass. Its header and its body sit on one white sheet that fills the tab, so the title, the gutters, and the text share one background. BlockNote paints its own white body, so a translucent page around it would step between the title and the text; the white sheet removes that step and gives typing one even surface.
- [x] A control that is raised off a surface uses the control tint (78% white) with a top inner highlight and a close shadow: the search field, the project switcher, the chat composer, and the active tab.
- [x] A bar inside a panel uses the chrome tint (50% white) and a hairline only. It never adds a second `backdrop-filter`, so a scrolled canvas never runs two blurs over the same pixels.

### Surfaces

- [x] A note’s header bar, a chat’s top bar, the file preview header, the PDF header, and the `.env` header use the chrome tint with a hairline bottom edge. A note’s header draws that chrome on the note’s white page, so it reads white with the hairline; the header of a chat, a file, a PDF, or a `.env` draws it on the canvas glass.
- [x] The split divider and the tab-strip divider are white hairlines, not zinc borders.
- [x] A control or small card raised off a glass sheet uses the control tint instead of an opaque white fill: the **Add to chat** pill, the new-tab cards, the project home’s emoji tile, a user message bubble, the note card the model creates, and a document-results card. They keep a white hover tint.
- [x] Cards and lists inside the canvas glass draw white hairlines instead of zinc borders: the project-home lists, the document card’s header, rows, and footer, an attachment chip, and a quote card.
- [x] The PDF’s page toolbar is a chrome bar like its header, with a white hairline and white hover tints, so the reading pane sits under one continuous band of glass.
- [x] Tabs are rounded capsules: the active tab is a raised glass pill, an inactive tab is clear until hovered, and the tab strip has no per-tab borders.
- [x] The tab band’s back, forward, and close controls use a white hover, like the tab capsules. An icon button that also sits on the note’s white page — the favorite star — keeps a neutral zinc hover, so it stays visible on white.
- [x] The side bar’s search field, project switcher, module rows, and footer are clear or raised glass; the hover tint is white, not gray.

### Accessibility and Fallbacks

- [x] With **Reduce Transparency** on, the wallpaper drops its color fields and every glass surface turns opaque (`#f8fafc`, canvases `#fff`), so no text is read over a moving or colored backdrop. A note header stays white, so the note page is white from the tab strip to its last line.
- [x] With **Increase Contrast** on, every glass surface is white with a 35% zinc border, no shadow, and no blur.
- [x] With no `backdrop-filter` support, glass surfaces fall back to an opaque light tint and the shell stays legible.
- [x] Menus, dialogs, and the emoji picker stay solid surfaces, so the glass tint never shows through them. The Settings dialog, the folder picker, the selection toolbar, and the emoji picker are portaled to the document body. A menu drawn inside a panel — the chat composer’s menus, a sidebar row’s menu, the project switcher’s menu — is opaque on the glass.
- [x] System Reduce Motion is unaffected: the shell adds no animation beyond the existing dialog and hover transitions.
