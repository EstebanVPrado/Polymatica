# Notes vs Notion — gaps

**Status (2026-11-25):** Local-app gaps below were implemented in `app/` (companion-folder page tree, editor nesting, slash blocks, rich text, cover/favorites). Share and comments remain out of scope.

Compared: Polymatica’s **Notes sidebar module** and **note editor** against the same two surfaces in Notion. Databases, sharing, comments, and teamspaces are out of scope except where they sit on those two surfaces.

The load-bearing gap is the same in both places: **a note is not a page**. In Notion a page is a nested container. Here a note is a flat `.md` file.

---

## Already close

These exist and already look or behave like Notion:

- Collapsible Notes section in the sidebar
- Note icon (emoji) in the row and on the page
- Hover `…` with Rename, Duplicate, Delete
- `+` to create a new note (⌘N)
- Big title, hover **Add icon**, empty new-note title
- Hover `+` and six-dot handle on a block
- Caret block highlight
- `/` command menu (Text, H1–H3, bullet, to-do, callout, code)
- Enter to split a block; Backspace at start to unwrap or merge
- Click empty space below the last block to continue writing
- Drop a note or chat onto the page as a link chip

---

## Notes sidebar

| Notion | Here |
| --- | --- |
| Tree of **pages**. A page can contain child pages. Expand / collapse with a chevron. | **Flat list** of `.md` files from `notes/` and from projects. No children, no chevron. |
| Drag onto another page to **nest**. Drag between rows to **reorder**. | Drag is **attach this note to a chat**. No nest, no reorder. |
| Hover `+` on a row creates a **child page**. | Section `+` only creates a top-level note in `notes/`. Spec also calls for **New Folder**; that control is not on Notes (folders live in Projects / File System). |
| Child pages in the tree are the same objects as subpage blocks in the editor. | Project membership is a small label on the row, not a parent. A `pageLink` in the editor is a hyperlink, not a child. |
| Favorites (pinned pages at the top). | None. |
| Breadcrumb of the open page’s parents. | None. (The path bar under tabs was removed.) |
| Right-click: Move to, Copy link, Favorite, Open in new tab, color. | `…`: Rename, Duplicate, Delete (and Add to project). |

**What to build first:** notes as nested pages — sidebar tree plus in-editor child pages.

---

## Note editor

### Page chrome

| Notion | Here |
| --- | --- |
| Cover image; hover **Add cover**. | No cover. |
| Icon + title. | Icon + title. |
| Breadcrumbs, Share, Favorite, comments, last-edited. | None of these on the page. |

### Document model

| Notion | Here |
| --- | --- |
| Nested blocks. Tab / Shift+Tab indent and outdent. Lists have children. Toggle lists. | **Flat array of blocks.** Tab only confirms the slash menu. No indent, no nested lists, no toggles. |
| Six-dot handle **drags** the block (and its children) to a new place. | Handle opens **Turn into**. It does not move the block. |
| Text inside a block is **rich**: bold, italic, underline, strike, code, color, highlight, links, `@` mentions. Selection toolbar is formatting. | Each block is one `content` string in an `<input>` or `<textarea>`. Selection menu is **Cut / Copy / Send to chat**. |
| A **page is a block**. Turning a block into a page, or typing `/page`, creates a child that also appears in the sidebar. | Dropping a note/chat inserts `pageLink` — a chip that opens another file. Not a child page. |
| Empty block placeholder: “Type `/` for commands”. | Empty paragraph has no placeholder. |

### Block types and typing

Slash menu today: Text, Heading 1–3, Bulleted list, To-do, Callout, Code.

| Notion (everyday) | Here |
| --- | --- |
| Numbered list | Missing |
| Toggle list / toggle heading | Missing |
| Quote | Missing (callout is the closest) |
| Divider | Type exists on disk (`---`); not in the slash menu or UI |
| Image, file, embed | Missing |
| Table (simple) | Only the custom **references** table |
| Columns | Missing |
| Markdown-as-you-type (`# `, `- `, `1. `, `[] `, `> `, `` ``` ``) | Missing. Conversion is slash menu or Backspace unwrap only. |
| Multi-block select, block color | Missing |

Custom blocks that Notion does not have (paper card, references table) are intentional and not gaps.

---

## Priority

If the goal is “the same two components as Notion”:

1. **Nested pages** — sidebar tree + child-page blocks in the editor.
2. **Indent** (Tab / Shift+Tab) and **drag-reorder** of blocks.
3. **Inline marks** inside a block (bold, italic, link, code at minimum).

Until those exist, the UI can look like Notion while the product still behaves like a markdown file browser.
