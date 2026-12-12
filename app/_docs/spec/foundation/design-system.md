# Design System

## App Style

In the default **Glass** UI Mode, Polymatica is built on a liquid glass style. The window rests on a light wallpaper, and the shell is a set of translucent panels that float above it: the side bar and the canvas. Every surface shares one material, so the shell reads as a single sheet of glass rather than a set of separately styled components. Content sits on a readable tint that keeps long-form text at full contrast, while controls, bars, and cards step forward through tint and elevation instead of borders. Notes are the exception: their page is opaque, so the title and the body share one even surface.

## UI Modes

Polymatica has three UI Modes, chosen in [Settings → Appearance](../features/010-settings/product.md#appearance) and remembered on this machine. **Glass** is the default and the style this page describes. **Light** and **Dark** hide the wallpaper and paint opaque surfaces, so the shell reads as one solid sheet instead of glass. The layout, sizes, typography, and accent colors are the same in every mode; only surface fills, borders, and text colors change.

- [ ] **Glass** is the liquid glass shell: the colored wallpaper refracted through translucent panels, as specified in [Implementation](#implementation).
- [ ] **Light** is the same light palette on opaque surfaces: `#f8fafc` for the shell and bars, `#fff` for canvases and controls, zinc hairlines, and no blur or wallpaper.
- [ ] **Dark** is an opaque dark shell: `zinc-950` for the shell, `zinc-900` for canvases, bars, and controls, `zinc-100` text, dark hairlines, and the same accent colors.
- [ ] A note page and a PDF’s surrounding chrome follow the mode; a PDF page keeps its white paper. Menus and dialogs stay solid in every mode.
- [ ] Reduce Transparency, Increase Contrast, and the no-`backdrop-filter` fallback apply to **Glass**; Light and Dark are already opaque.

## Design Principles

The style follows three principles:
  1. One material with a small set of tints — clear glass, chrome, and raised control — so hierarchy comes from elevation, not decoration. 
  2. Hairlines and white hover tints in place of zinc borders, so edges stay quiet over a colored backdrop. 
  3. The design degrades cleanly: Reduce Transparency, Increase Contrast, and a missing `backdrop-filter` each replace the glass with an opaque, legible surface, and menus and dialogs stay solid so the tint never shows through them. The implementation parameters and per-surface details are in [Implementation](#implementation).

## Implementation

The requirements below describe **Glass** mode. In Light and Dark the wallpaper is hidden and every glass surface is opaque, with the fills and text colors in [UI Modes](#ui-modes); layout, sizes, and accents are unchanged.

### Material

- [x] The window rests on the app wallpaper: a light desk color with four soft color fields (indigo, pink, teal, amber) for the glass to refract. It is one fixed layer behind the shell, takes no pointer events, and never scrolls. The loading window in [App Shell](features/001-app-shell/product.md#app-shell) shows the same wallpaper, and the window and page backgrounds use its desk color so the first paint is not white.
- [x] A glass rect is a translucent white tint over one `backdrop-filter` blur of 26px with a 180% saturation lift, a 1px specular highlight on its top inner edge, a 1px hairline on its bottom inner edge, a 1px white edge border, and a soft drop shadow. The tint, blur, edge, and shadow read from `--glass-*` custom properties, so the shell has one material, not one per component.
- [x] A surface that holds content adds the readable modifier: a stronger white tint (78%) that keeps long-form text at full contrast. Chat, project-home, launcher, `.env`, and library-file text sits on that sheet. A note is the exception: its page is opaque, not the readable tint.
- [x] A note page is opaque, not glass: white in Glass and Light, dark in Dark. Its header and its body sit on one sheet that fills the tab, so the title, the gutters, and the text share one background. BlockNote paints its own body, so a translucent page around it would step between the title and the text; the opaque sheet removes that step and gives typing one even surface.
- [x] A control that is raised off a surface uses the control tint (78% white) with a top inner highlight and a close shadow: the search field, the project switcher, the chat composer, and the active tab.
- [x] A bar inside a panel uses the chrome tint (50% white) and a hairline only. It never adds a second `backdrop-filter`, so a scrolled canvas never runs two blurs over the same pixels.

### Typography

- [x] A note’s title field is bold and grows with the title; a long title wraps inside the note column.
- [x] In a note body, heading 1 is 30px, heading 2 is 24px, and heading 3 is 20px. Headings are semibold with line height 1.3. Heading 1 has 1.08em above it, heading 2 has 1.1em, and heading 3 has 1em.
- [x] Note body text is 16px regular with line height 1.5.
- [x] A note paragraph has 8px of space above and below its text, so consecutive paragraphs are separated by 16px, while the lines inside one paragraph keep the 1.5 line height.
- [x] A secondary label — a project name in an **All** row, or a model’s context window in Settings — uses small type.

### Surfaces

- [x] A note’s header bar, a chat’s top bar, the file preview header, the PDF header, and the `.env` header use the chrome tint with a hairline bottom edge. A note’s header draws that chrome on the note’s white page, so it reads white with the hairline; the header of a chat, a file, a PDF, or a `.env` draws it on the canvas glass.
- [x] The split divider and the tab-strip divider are white hairlines, not zinc borders.
- [x] A control or small card raised off a glass sheet uses the control tint instead of an opaque white fill: the **Add to chat** pill, the new-tab cards, the project home’s emoji tile, a user message bubble, the note card the model creates, and a document-results card. They keep a white hover tint.
- [x] Cards and lists inside the canvas glass draw white hairlines instead of zinc borders: the project-home lists, the document card’s header, rows, and footer, an attachment chip, and a quote card.
- [x] The PDF’s page toolbar is a chrome bar like its header, with a white hairline and white hover tints, so the reading pane sits under one continuous band of glass.
- [x] Tabs are rounded capsules: the active tab is a raised glass pill, an inactive tab is clear until hovered, and the tab strip has no per-tab borders.
- [x] The tab band’s back, forward, and close controls use a white hover, like the tab capsules. An icon button that also sits on the note’s white page — the favorite star — keeps a neutral zinc hover, so it stays visible on white.
- [x] The tab band’s action buttons — **New Tab**, **Split Editor**, and the AI sidebar toggle — share one icon-button box: a 32 px square (`h-8 w-8`), `rounded-lg`, a centered icon, and `m-0.5` spacing. They are top-aligned in the 40 px band by that `m-0.5`, so all three boxes share one top edge and one vertical center. They use the same white hover as the history arrows, so the action buttons read as one row of peers, with the AI sidebar toggle at the far right.
- [x] The side bar’s search field, project switcher, module rows, and footer are clear or raised glass; the hover tint is white, not gray.

### Accent and Interactive States

- [x] Indigo is the accent for chat and document actions: the chat icon wherever it marks a chat, the **Add to chat** pill on hover, and the arrow and download control of a document-results row.
- [x] An inline text highlight is a blue pill inside the prompt field.
- [x] The mode chip reads **Agent** in green with a chat icon and **Document Search** in indigo with a search icon.
- [x] The block that holds the caret in a note gets a light gray background.
- [ ] The chat loading row shows an animated three-dot indicator, and its dots and text are secondary gray (`text-zinc-500`), so the row recedes beside the reply ([AI Chat](features/007-ai-chat/product.md#thread)).
- [x] An expression in a reply that does not parse is drawn as its raw TeX in the error red.
- [x] The row of the open note or file has a filled background, and the fill stays while its `…` menu is open. A row being dragged is at 40% opacity.

### Components

- [x] A document-results card is horizontally centered in the thread and at most 28rem wide. Hovering a row tints it `white/45` → `white/70` and underlines the title. Keyboard focus draws the same tint and ring inside the row. Each row action keeps its neutral color until that control itself is hovered or focused; then it takes a white background, indigo text, and an indigo ring.
- [x] A document-results row’s **Copy link** control uses the same 28 px button box, indigo hover, and white focus ring as its open and download controls.
- [x] The PDF reading pane sits on a gray background that overlays the canvas glass at 75% opacity, so the glass shows through the reading pane but never through a page. Pages keep a small gap between them and a thin frame around each one.
- [x] A `.pdf` uses a filled page icon; every other file uses the page icon.
- [x] A saved document row shows a green check; a failed link shows a red warning.
- [x] A drag-over drop overlay is dashed.

### Accessibility and Fallbacks

- [x] With **Reduce Transparency** on, the wallpaper drops its color fields and every glass surface turns opaque (`#f8fafc`, canvases `#fff`), so no text is read over a moving or colored backdrop. A note header stays white, so the note page is white from the tab strip to its last line.
- [x] With **Increase Contrast** on, every glass surface is white with a 35% zinc border, no shadow, and no blur.
- [x] With no `backdrop-filter` support, glass surfaces fall back to an opaque light tint and the shell stays legible.
- [x] Menus, dialogs, and the emoji picker stay solid surfaces, so the glass tint never shows through them. The Settings dialog, the folder picker, the selection toolbar, and the emoji picker are portaled to the document body. A menu drawn inside a panel — the chat composer’s menus, a sidebar row’s menu, the project switcher’s menu — is opaque on the glass.
- [x] System Reduce Motion is unaffected: the shell adds no animation beyond the existing dialog and hover transitions.
