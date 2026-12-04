# Frontend audit

Compared the canvas, sidebar, settings, welcome, and chat UI with the [Design System](../design-system.md). Solid dialogs and menus are allowed to keep zinc borders. Glass surfaces are supposed to use one material, white hairlines, and white hover tints.

| Item # | Refractor Reason | Every screen it touches |
| --- | --- | --- |
| 1 | Duplicate UI code. General, Models, Search, Notes, and Chat each paint the same section title and the same label-and-control row. `DetailRow` is a third copy and indents Azure fields with an extra `pl-4`, so those rows do not line up with the provider rows above them. | Settings: General, Models, Search, Notes, Chat |
| 2 | Duplicate UI code. The masked key field — **Configured**, the password input, the eye, and the trash control — is written twice. Search is specified to behave like the Models key rows. | Settings: Models, Search |
| 3 | Duplicate UI code. The rose **Delete** row is copied in the module menu, the project menu, the folder menu, and the project-tree row menu, instead of sitting next to the shared menu item class. | Sidebar: Notes, Chat, and Files row menus; project tree; folder menus |
| 4 | Duplicate UI code. **Rename** (pencil, the same mouse-down guard, the same item class) is copied in those same menus. | Sidebar: Notes, Chat, and Files row menus; project tree; folder menus |
| 5 | Duplicate UI code. The Files header `+` menu is a portal that repeats **New file**, **New folder**, the divider, **Add file**, and **Add folder**. A folder’s `+` already renders that list through `LibraryAddActions`. | Sidebar: Files |
| 6 | Duplicate UI code. The hover `…` button is the same 20px white circle in four places. `rowIconButtonClass` already describes it, and three call sites still paste the class string. | Sidebar: Favorites, Notes, project tree, Files |
| 7 | Inconsistent UI (components that should match). Row menus and the chat model menu share one solid panel (`rounded-lg`, 11px, `shadow-lg`). The workspace menu is `rounded-xl`, 13px, taller rows, `shadow-xl`. The default-model menu is `rounded-2xl` with `rounded-xl` rows and does not use the shared menu item. Settings says that menu groups models the same way the chat model menu does. | Sidebar footer (workspace menu); Settings: Models; Chat composer |
| 8 | Inconsistent UI (color). An open folder in the project tree draws a zinc left border on the glass sidebar. The design system uses white hairlines on glass, and the sidebar footer already does (`border-white/50`). | Sidebar: project tree |
| 9 | Inconsistent UI (color). Reordering a module draws a zinc line. Reordering a note draws an indigo line. Same gesture, two colors. Indigo is reserved for chat and document actions. | Sidebar: module reorder; Notes tree |
| 10 | Inconsistent UI (type, spacing). Empty copy does not share one size. Module and note empties are 11px with `px-2.5 py-2`. **Empty folder** is 10px with almost no padding. **No projects yet** has no set size. | Sidebar: Notes, Chat, Files, Favorites search, project folders; Add to project menu |
| 11 | Inconsistent UI (color). **Delete project** hovers with an opaque rose fill on the canvas glass. Glass rows elsewhere hover with a white tint. The rose fill belongs on solid menus. | Project home |
| 12 | Duplicate UI code. The note, chat, PDF, and file headers each hand-build the same right-hand cluster: favorite star, then the **Add to chat** pill, in a `gap-1.5` row on the shared chrome bar. | Note editor, Chat, PDF viewer, File preview |
