# Spec Review — Repetitions and Incompatibilities

This document reviews `spec.md` for two structural problems:

- **Repetitions** — the same requirement (or its single source of truth) is stated in more than one place. Requirements should live in exactly one canonical location; elsewhere they should be *cross-referenced* (`§…`), not re-stated.
- **Incompatibilities** — two statements that cannot both be true at once.

Line numbers refer to `spec.md`.

---

## 1. Repetitions (single source of truth violations)

These are grouped by topic. For each, there is a clear canonical home and one or more duplicate statements that should become a `§` pointer instead of a re-statement.

### 1.1 File naming / collision-suffix rules

The "`{name} 2`, `{name} 3` on collision" rule is re-stated per entity instead of defined once.

| Location | Statement |
|---|---|
| §3.1 L143 | a project name already used is saved with the next numeric suffix |
| §3.3 L264 | duplicate note → `{name} copy`, `{name} copy 2` |
| §3.4.2 L483 | chat file collision → `{name} 2.json`, `{name} 3.json` |
| §3.4.2 L517 | downloaded PDF collision → `Book.pdf`, `Book 2.pdf` |
| §3.5 L566 | new folder → `New Folder 1`, `New Folder 2` |
| §3.5 L569 | added file/folder collision → `{name} 2.ext` / `{name} 2` |
| §3.5 L571 | renamed file collision → `{name} 2.ext` |
| §3.5 L572 | renamed folder collision → `{name} 2` |
| §4.1 L739 | note collision → `{name} 2.md`, `{name} 3.md` |
| §4.3 L771 | import collision → ` 2`, ` 3` before the extension |

These should collapse to one rule (likely in a new naming/tech section, or in §4), with behavior sections referencing it. Note the subtlety that the suffix placement differs between "before extension" (files) and "after name" (folders/notes), which also makes each re-statement a drift risk.

### 1.2 Project membership of an item

The core membership model is defined in §3.1 **Membership** (L148–164), but the same rule is re-derived in several later sections:

- §3.4.2 L482 / L509 — "the note takes the chat's project" (already covered by §3.1 L152–155).
- §3.5 L576 — "a new folder or added item joins the project stored on the folder… else follows the switcher" — this *re-states* §3.1 L159 almost verbatim.
- §3.5 L542 — "Files and folders … can belong to a project (§3.1)" — this one correctly cross-references, a good exemplar.
- §3.4.2 L517 — "the PDF joins the project stored on that folder, or the switcher" — another re-derivation of §3.1 L159.

### 1.3 Default-model / "first active model" fallback

The "new chat starts on the default model, else the first active model" behavior appears at least four times:

- §3.4.2 L493 — "A new chat starts on the workspace default model, or the first active model…"
- §3.6 L656 — "A new chat uses the default model when the workspace sets one, and the first active model in the menu otherwise."
- §3.6 L660 — "Without a pick, the chat … starts on the first active model."
- §3.6 L665 / L668 — "**First active model**" no-default and unusable-default cases.
- §4.2 L757 — "the first active model is Sonnet 5.5, so a new chat starts there."

§3.6 **Default model** should be the single source of truth; §3.4.2 and §4.2 should reference it.

### 1.4 "A chat keeps its model" / "In this chat"

The "a chat with messages keeps the model it last used, listed under **In this chat**" statement is duplicated in three places:

- §3.4.2 L493
- §3.6 L656
- §3.6 L670

This belongs once (in §3.6 **Default model** or §3.4.2); the other two should cross-reference.

### 1.5 PDF text budget (`1M-token` → `1,333,333` chars)

The PDF prompt budget and its derivation are stated nearly in full three times:

- §3.4.2 L503 — "1M-token window … 1,333,333 characters … a third … four characters per token".
- §3.6 L684 — "The window also sets how much of a PDF a prompt may carry … 1,333,333 characters … a third of 1M tokens at four characters per token".
- §4.2 L763 — "a third of the window at four characters per token".
- §4.5 L803 — the full canonical definition.

§4.5 is the canonical home. The §3.4.2 and §3.6 re-statements should be trimmed to a pointer (`See §4.5`). The number is also repeated inside §4.5 itself (L803 repeats L801's explanation), which is internal duplication.

### 1.6 Rename / duplicate / delete keeping everything "in step"

The phrase "rename/duplicate/delete keep the sidebar, chat file, and open tab in step" (or an equivalent) is repeated for each entity:

- §3.3 L376 / L407 — notes ("sync sidebar, tabs, and note editor").
- §3.4.2 L486 — chats.
- §3.5 L570 — files ("row, open tab, stored favorite follow the rename").
- §4.1 L738 / L739 / L741 / L773 / L774 — backend equivalents.

This is more a recurring *theme* than a violation, but the "single source of truth for sync-on-mutation" could be stated once in §3.7 (Tabs) or a general rule, with entity sections referencing it.

### 1.7 Add-to-Chat control description

"The **Add to chat** raised glass pill / ⌘⇧L opens a chat in the right split pane and attaches the note" appears for each surface:

- §2.4 L56 / L68 (styling of the pill).
- §3.3 L294 / L399 (note editor).
- §3.4.1 L419 (chat top bar → §3.4.2).
- §3.4.2 L501 / L502 (chat side).
- §3.5 L588–590 (file/PDF header).

The *interaction* (what "Add to chat" does with the item type) is inherently entity-specific, but the shared "opens a side chat in the right split pane" skeleton is a candidate for one definition.

### 1.8 "Open it in Finder" messaging

- §3.5 L598 — "**This file is stored in the project folder. Open it in Finder to view it with another app.**"
- §4.3 L776 — references "the **Open it in Finder** message in §3.5".

This one is already correctly cross-referenced in one direction; §3.5 is the source of truth. OK.

### 1.9 Settings → Search key behavior

The Brave/Tavily/OpenAlex keys and their effect on document search are described in both:

- §3.6 L686–691 (Settings behavior)
- §3.4.2 L519 + §4.4 L795–797 (chat behavior + backend)

Much of §3.4.2 L519 re-derives what "with both keys both answer; with neither, Internet Archive and Scientific Papers answer alone" (§3.6 L690). One source should own the "which sources answer given which keys" rule.

### 1.10 "Add to favorites / Remove from favorites" menu items

The favorite toggling is listed identically across the note, chat, and file `…` menus:

- §3.0 L114 (Favorites module description)
- §3.3 L253 (note menu)
- §3.4.2 L486 (chat menu)
- §3.5 L559 (file/folder menu)

Each entity menu is its own scope, and each is legitimately cross-referenced. The *concept* (favorites = notes, chats, files, folders) is stated once in §4.1 L736 and referenced elsewhere. Acceptable, but the note/chat/file menus all enumerate the full command list redundantly.

### 1.11 Chat modes / default sources

The `document-search` defaults and per-source availability are stated both in the UX layer and the tech layer:

- §3.4.1 L457–464 (UI behavior)
- §4.4 L785, L793 (backend `documentSourcesFrom`, defaults)

The *defaults* (Internet Archive / Scientific Papers always available, Internet Search default-on but gated on a key) are a single source of truth in §4.4, but re-derived in §3.4.1.

### 1.12 File preview ceilings (8 MB / 1 MB) and extension lists

- §3.5 L598 — "over its ceiling (8 MB, 1 MB)".
- §3.5 L597 — "§4.3 owns the extension lists and the size ceilings."
- §4.3 L776 — "images up to 8 MB, text up to 1 MB" + the actual extension lists.

The §4.3 list is the source of truth, and §3.5 correctly points there (`§4.3 owns the extension lists and the size ceilings`). Good — the only issue is that §3.5 L598 repeats the "8 MB, 1 MB" numbers rather than purely referencing.

---

## 2. Incompatibilities (contradictions)

These are statements that cannot both be satisfied as written.

### 2.1 "Every file is listed" vs "hidden files are not listed" (unresolved checkboxes)

- §3.5 L548 — `[ ]` "Every file and folder under `files/` is listed, whatever its extension."
- §3.5 L549 — `[x]` "A name that starts with `.` is not listed."

As written these contradict: a leading-dot file is "every file … whatever its extension" but is *not* listed. The intended reading is almost certainly "every non-hidden file", and L548 should be reworded to carve out hidden files, or L549 should be folded into L548's condition. Currently the two are separate bullets and one is un-checked, so the contradiction is at least acknowledged — but the text still reads as contradictory.

### 2.2 Profile button 3 buttons vs "mail button / gear" wording

- §3.0 L119 — footer "has three buttons: a profile button, a send feedback button and a settings button."
- §3.0 L123 — "**Send feedback** is the mail button in the footer, beside Settings."

Not strictly contradictory, but "send feedback button" vs "mail button" is the same control under two names. Minor terminology drift: pick one name (recommend **Send feedback**).

### 2.3 Chat-icon naming for a chat's `…` menu

- §3.4.1 L420 — the chat `…` menu is "Rename, Duplicate, Add to favorites or Remove from favorites, **Add to project or Remove from project**, and Delete."
- §3.4.2 L486 — the chat row `…` menu is "Rename, Duplicate as `{name} copy.json`, Add to favorites or Remove from favorites, Add to project or Remove from project, and Delete."

These agree on content, but the "Duplicate" label differs ("Duplicate" vs "Duplicate as `{name} copy.json`"). This is a repetition (1.7) that already shows drift — the two should be one statement.

### 2.4 "Sources panel is attached to the bar without moving it" vs "in a new chat the panel is an overlay … space under the bar just empties"

- §3.4.1 L438 — "In **Document Search** the sources panel is attached to the bar without moving it".
- §3.4.1 L465 — "In a new chat the panel is an overlay, so the bar and the title keep their place and the space under the bar just empties."

These are consistent (overlay below the bar in centered layout vs. in-flow above in a bottom-pinned thread), but the *word* "attached" in L438 vs "overlay, not attached" in L465 is confusing without the layout distinction spelled out up front. Consider a single leading sentence that the panel is an **overlay** under a centered composer and **in-flow above** a bottom-pinned composer, then reference it. This overlaps with repetitions 1.11 (L464–473, the "Composer stays in place" block), which restates the same placement rules multiple times.

### 2.5 First-send chat naming: "first few words" cut-at-48 vs "six words"

- §3.4.2 L483 — "cut at a word boundary to at most six words or 48 characters, whichever is shorter."

This is internally precise (both a word cap *and* a char cap). Not a contradiction in itself, but it is the same rule that §3.4.2 L484 then refines for "no text" cases. These should be one bullet rather than two adjacent bullets, to avoid appearing to conflict about when the name is derived from the message vs. the attachment.

### 2.6 "Nothing is written under `chats/` until the first send" vs "first send … clears `homePending`"

- §3.4.2 L480 — "Nothing is written under `chats/` until the first send."
- §3.4.2 L482 — "On Home, that send creates the chat, opens it, and clears `homePending` in `.daedalus/workspace.json`."

Consistent (the write is to `workspace.json`, not `chats/`), but a reader could misread "first send writes the chat file" (L482 first sentence) as writing under `chats/` before a real title exists. Clarify that the `chats/` write and the `workspace.json` `homePending` clear happen together.

### 2.7 Note editor favicon-hover: "neutral zinc hover" vs "white hover" on the note page

- §2.4 L71 — "An icon button that also sits on the note's white page — the favorite star — keeps a neutral zinc hover, so it stays visible on white."
- §3.3 L293 — the favorite star "immediately left of **Add to chat**", with no hover color given; the surrounding text (§3.3 L294, §2.4 L68) describes white hovers for controls.

Not a hard contradiction, but §2.4 specifies a *zinc* hover for the note-page favorite star, while other adjacent controls use white hover. If §3.3 is read as "white hover like everything else," it conflicts. The single source of truth (zinc hover for note-page star) should be referenced from §3.3.

### 2.8 "The card writes no bytes" vs "only a download the user starts reaches the workspace"

- §3.4.2 L518 — "The card writes no bytes on its own: only a download the user starts reaches the workspace."

This is internally consistent and unambiguous; flagged only as a candidate for consolidation with §4.3 L779–781 (the download path). No contradiction, but the "reaches the workspace" phrasing duplicates §3.5 L578.

### 2.9 Note membership: "A project on a folder above that one does not count" appears twice with different subjects

- §3.1 L159 — for folders/files: "A project on a folder above that one does not count."
- §3.1 L158 — for subpages: "A project stored only on a page above the parent does not count."

These are parallel rules for two entity families (page hierarchy vs folder hierarchy) — consistent, but worth one shared statement to avoid seeming duplicated.

---

## 3. Minor / structural notes

- **Heading numbering**: §3.4.1 and §3.4.2 use explicit numeric sub-headings, while every other subsection (§3.1 “Membership”, etc.) uses named headings without numbers. Consider making the numbering style consistent (either number all sub-sections at the same depth, or drop the numbers on 3.4.1/3.4.2).
- **Unresolved TODOs** (repetitions in spirit — an incomplete requirement stated twice as a stub):
  - §3.3 L299 — `[to-do: … add icon button]` (UI) vs §3.3 L329 "Store an icon" (UX). The UI button's click flow is a stub while the UX already describes the outcome. The two should be reconciled so the UI stub points at or merges with the UX rule.
  - §3.3 L301 — `[to-do: … add cover button]` (UI) vs §3.3 L330–333 "Add Cover" (UX). Same issue.
- **Un-checked items that overlap checked items** (worth reconciling, since an un-checked box next to a checked contradictory box signals an unresolved decision):
  - §3.5 L548 vs L549 (see 2.1).
  - §3.5 L556 (`[ ]` empty-library state) vs §3.5 L579 ("Search … filter in place" `[x]`) — the empty-search state is already defined; the library-empty state is separate and un-checked.
  - §4.3 L770 / L771 un-checked vs their re-statements checked elsewhere (repetitions 1.1/1.12 in the tech layer).

---

## Summary of recommended actions

1. **Define once, reference elsewhere.** Pick a canonical home for each cross-cutting rule (naming/collision suffixes, project membership, default model, PDF text budget, document-source availability, favorites), then replace every other statement with a `§` pointer.
2. **Fix the hard contradiction** in §3.5 L548 vs L549 (hidden-file listing).
3. **Reconcile the two TODO stubs** in §3.3 (Add icon / Add cover) with their UX counterparts.
4. **Standardize terminology** for the composer panel ("attached" vs "overlay") and the footer button ("send feedback" vs "mail").
5. **Make heading-numbering style consistent.**
