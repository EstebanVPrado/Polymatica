# Suggested fixes

One fix per row in [audit.md](./audit.md). Wording, menu order, and behavior stay as the product specs describe them. This pass only shares the shell.

## 1. Settings section chrome

Add `SettingsHeading` and `SettingsRow` in `settings/chrome.tsx` and use them from General, Models, Search, Notes, and Chat.

- Heading: `text-base font-semibold text-zinc-900`, description `mt-1 text-sm text-zinc-500`.
- Row: the existing `flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3`, with the label column `min-w-0 flex-1 basis-52` and the control column `w-full @2xl:w-96`.
- Rebuild `DetailRow` on `SettingsRow` and drop its extra `pl-4`, so Azure endpoint and version fields line up with the provider rows.

Zinc borders stay. Settings is a solid dialog.

## 2. Secret key field

Add `SecretKeyField` and use it for provider keys and for Brave, Tavily, and OpenAlex.

Keep the current behavior from Settings: the value stays masked until the eye reveals it, trash clears it, and a non-empty value shows **Configured** in the 11px status slot. Search and Models keep their own save handlers.

## 3. Delete menu item

Add `MENU_DANGER_CLASS` beside `MENU_ITEM_CLASS` in `solidChrome.tsx`: same size and padding as a menu item, rose label, `hover:bg-rose-50`. Use it for every **Delete** row in the sidebar menus. Leave the label and the icon as they are.

## 4. Rename menu item

Add a `RenameMenuItem` that renders the pencil, the label **Rename**, and the mouse-down guard that keeps the field from blurring. Point the module, project, folder, and project-tree menus at it.

## 5. Files add menu

Replace the inlined buttons in the Files header portal with `LibraryAddActions`. Keep the portal and its position. The folder `+` already uses that component, so both menus stay one list.

The Files spec describes that menu as **New folder**, a divider, **Add file**, and **Add folder**, with no **New file**. Both menus currently include **New file**. This fix does not change that list. Dropping **New file** would be a product change, separate from the refactor.

## 6. Row more button

Use `rowIconButtonClass` for the `…` button in the project tree, the favorite rows, the file rows, and `NotesTree`. Notes keeps its own `+` (that one is a square, not this circle).

## 7. One solid menu

Point the workspace menu and the default-model menu at `MENU_PANEL_CLASS` and `MENU_ITEM_CLASS`.

- Workspace menu still lists workspaces, **New workspace**, and **Log out**, still opens upward from the footer, and still uses the solid white surface.
- Default-model menu keeps provider groups, the check on the chosen model, and **Reset** on the row. Its rows match the chat model menu’s item, instead of a larger `rounded-xl` row inside a `rounded-2xl` panel.

## 8. Project-tree guide

Change the open-folder guide from `border-zinc-300/60` to `border-white/50`, the same hairline as the sidebar footer. Indent and spacing stay.

## 9. One drop line

Use the module reorder line (`h-0.5 rounded-full bg-zinc-400`) for note reorder as well. Leave indigo for the chat icon, **Add to chat**, and document-row actions.

## 10. One empty row

Use one class for sidebar empties: `px-2.5 py-2 text-[11px] text-zinc-400 italic`. Apply it to **Empty folder**, **No projects yet**, and the module empties (**No notes found**, and the chat and files empties). Keep each string the spec already sets.

## 11. Delete project on glass

Keep the rose label and the trash icon. Change the hover from `bg-rose-50` to `hover:bg-white/60`, matching the other rows on the project home glass.

## 12. Canvas header actions

Add a small cluster component: `flex shrink-0 items-center gap-1.5`, rendering the favorite star and then **Add to chat** when each is provided. Use it in the note header, the chat top bar, the PDF header, and the file preview header. The note header keeps **Edited …** in front of the buttons. The PDF pill stays disabled until the file has loaded. The chrome bar (`liquid-glass-chrome`, `px-4 py-1.5`) stays as it is.
