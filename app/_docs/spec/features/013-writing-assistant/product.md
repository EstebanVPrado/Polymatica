# Writing Assistant

A note can be sent to chat and revised. The model proposes a revised version of the note and the user reviews every change in **Review** before anything is written. The note is not modified until the user finishes review. Each change can be accepted or kept as the original, and **Accept all**, **Reject all**, and **Done** finish the pass.

## UI

### Entry Points

- [ ] A note attached to a chat is the subject of the revision. The note card carries the note's full body, up to the note budget in [Sending a Note for Revision](#sending-a-note-for-revision), and its note id, so the model can target it ([AI Chat](../007-ai-chat/product.md#attachments-and-passages)).
- [ ] With a note attached and the composer empty, the chat shows a row of quick actions above the prompt field: **Improve clarity**, **Make concise**, **Fix grammar**, **Rewrite formally**, and **Restructure**. Clicking one writes that intent into the prompt and focuses the field; it does not send.
- [ ] The note header has a **Revise** action, beside **Add to chat**. It opens a side chat beside the note with the note attached and the composer focused, and sends nothing. ⌘⇧R does the same while the note is focused.
- [ ] The note row's `…` menu in the Notes sidebar also has **Revise in chat**, for a narrow note pane where the header control is hidden or for a note that is not open.
- [ ] Revision is an Agent tool, not a new chat mode. The mode chip still shows only **Agent** and **Document Search** ([AI Chat](../007-ai-chat/product.md#mode-chip)).

### Chat Reply

- [ ] When the user asks to revise, edit, rewrite, shorten, clarify, proofread, or improve an attached note, the model calls `propose_note_revision`. The reply above the card is a short confirmation, such as "I suggested six edits to **Attention and Metaphor**." It does not paste the note or the diff into the thread.
- [ ] The reply carries a **Suggested edits** card under it. The card shows the note title, the model's one-line summary, the app's own `+insertions −deletions` count and change count, then **Review changes** and **Discard**.
- [ ] The counts are computed by the app from the diff, not by the model. The card's title is the note's current title.
- [ ] **Review changes** opens the note beside the chat if it is not already open there, and enters Review. If the note is already open in the other pane, Review takes over that pane. The chat stays in its pane.
- [ ] **Discard** resolves the proposal without touching the note. The card reads **Suggestions discarded**, and a later **Review changes** is not offered.
- [ ] When the model finds nothing worth changing, the reply says so plainly and no review card is shown.
- [ ] The card and its state are stored with the assistant message in the chat file. Reopening the chat shows the same card: **Review changes** while the proposal is pending, **Continue review** while Review is open, **Applied** when done, **Suggestions discarded** when discarded, or **Changes undone** after an Undo.
- [ ] The card never shows the whole revised note. The thread stays scannable, and the note is read in the note pane.

### Review Mode

- [ ] Review replaces the note editor in the note pane. The note tab stays open and keeps its title and icon. The note header is replaced by the review bar.
- [ ] The review bar reads **Reviewing {N} suggested edits · {note title}** on the left. In the center it shows **{current} of {N}** and a compact `+{insertions} −{deletions}`. On the right are **Reject all**, **Accept all**, and **Done**.
- [ ] **Done** writes the accepted changes and exits. It is available once every change is resolved. If the user rejects every change, **Done** discards the proposal and leaves the note as it was.
- [ ] **Accept all** accepts every unresolved change, applies them, and exits, with the same Undo toast as **Done**.
- [ ] **Reject all** rejects every change, including provisional accepts, and exits without writing. If the user accepted some changes already, it asks **Reject all changes, including accepted ones?** before discarding them.
- [ ] Inline diffs are shown on the note's white page:
  - [ ] An insertion is green text with a green underline and a `+` in the left gutter.
  - [ ] A deletion is red, struck-through text with a `−` in the left gutter.
  - [ ] A replaced block shows its deletions and insertions inline, in reading order.
  - [ ] A whole inserted block or deleted block carries the tint and the `+` or `−` marker on the block.
  - [ ] Unchanged text and unchanged blocks look exactly as they do in the normal editor.
- [ ] The right gutter holds the **review rail**. Each unresolved change has one card, in document order, with:
  - [ ] its position, such as **2 of 6 · Paragraph**;
  - [ ] a short before/after excerpt of the change;
  - [ ] **Accept change** and **Keep original**.
- [ ] Clicking a rail card scrolls its hunk into view and highlights it. The card stays highlighted while its hunk is focused.
- [ ] A resolved card stays in the rail, muted, and reads **Accepted** or **Kept original**. The hunk in the note updates at once: an accepted change shows the revised text, and a kept change shows the original text.
- [ ] The rail is the only place with accept/reject controls. The note text itself is read-only during Review.
- [ ] When the pane is narrow, the rail becomes a bottom sheet with one change card at a time, or a floating card over the note. The inline diff stays visible in the note.
- [ ] While a note is in Review, every editor for that note is read-only, including a copy open in the other split pane. A banner in the other pane reads **Finish reviewing suggestions to edit this note.**
- [ ] Entering Review focuses the first unresolved change card. Leaving Review returns focus to the note editor, or to the chat card when Review was opened from chat.
- [ ] **Escape** exits Review. With unresolved changes, it asks **Discard the remaining suggestions?** and leaves Review only on confirmation.
- [ ] Closing the note tab, or switching its pane to another tab, while Review is open asks the same question. The note stays as it was unless the user confirms.
- [ ] The review bar and rail follow the [Design System](../../foundation/design-system.md): controls sit on the note page, the rail reads as a margin card, and green and red are diff colors only. They are not the accent color.

### Completion

- [ ] **Done** writes the accepted working copy to the note in one save. The note's title, front matter, links, and identity do not change.
- [ ] After the save, a toast reads **{N} changes applied · Undo** for about ten seconds. **Undo** restores the note to its pre-review blocks and saves them.
- [ ] The chat card updates to **{N} accepted · {M} kept · Changes applied**. A resolved card keeps its history for the session, so the user can see what was accepted and what was kept.
- [ ] If the user chooses **Undo**, the card reads **Changes undone**, and the note returns to its pre-review blocks. While the note still matches the proposal's signature, the card offers **Review again**.
- [ ] **Ask for another pass** on an applied card focuses the chat composer with the updated note attached. It sends nothing.
- [ ] If the user leaves Review before **Done**, the provisional decisions are discarded after the discard confirmation, and the note stays as it was. The chat card returns to **Review changes**.

## UX

### Sending a Note for Revision

- [ ] A note attached to a chat sends its full body to the model, up to the note budget. The six-block excerpt is retired for note attachments. The note id and title are sent with it, so the model can name the target note.
- [ ] The note body is sent without front matter and without an added title heading. The model returns the note body in the same shape. The title and front matter are never part of the revision.
- [ ] A draft note that has not been written to disk cannot be revised. The chat asks the user to save the note first, or the note is saved before the side chat opens.
- [ ] One proposal revises one note. With several notes attached and no clear target, the model asks which note to revise.
- [ ] If the user asks to revise a note that is not attached, the assistant asks them to attach it or use **Revise** on the note. The model never guesses a note from its title.
- [ ] A note longer than the note budget is not revised in one pass. The reply says the note is too long for a whole-note revision and suggests revising a section instead. The app never truncates the note the model sees.
- [ ] The model is told to make the smallest change that satisfies the request, keep the author's voice, and preserve every block that is not in scope, including images, links, tables, callouts, subpages, and nested lists.
- [ ] The full note being sent is a cost and privacy change from the present note card. The reply keeps the normal model/token/cost line, and the user sees the same cost controls as any other chat ([AI Chat](../007-ai-chat/product.md#cost-and-focus)).
- [ ] The model writes a short summary of the intent, not a list of every word. The app's counts are the source of truth for the card.

### Change Model

- [ ] A **change** is one changed block, usually a paragraph, heading, or list item. Word-level deletions and insertions inside that block are shown inline, but the block is accepted or kept as one unit.
- [ ] Adjacent unchanged blocks between two changes are not part of either change. A change never includes the whole note unless the whole note was rewritten.
- [ ] A completely rewritten block, below a similarity threshold, is shown as its original text struck through, then its new text underlined. It is not shown as word-by-word confetti.
- [ ] A whole new block is an **insert** change. A removed block is a **delete** change. A block whose text changed is a **replace** change.
- [ ] Nested blocks, such as list items, toggle children, and callout children, are addressed by their block path, so a change inside a nested list stays inside that list.
- [ ] A table change is one whole-block change in this version. Cell-level accept/reject is not offered.
- [ ] Images, subpages, dividers, bookmarks, column layouts, file cards, reference tables, and other non-text blocks are preserved automatically. If the model's revised Markdown drops or changes one, the app ignores that structural change and notes **Some structural changes were not applied.** The note is never silently stripped of a non-text block.
- [ ] A revision that changes nothing produces no changes and no review. The model is told not to call the tool in that case.
- [ ] The title and front matter are out of scope. The tool ignores a proposed title change, and the note keeps its title and file name.

### Accepting and Rejecting

- [ ] Accepting a change updates a provisional working copy in memory; it does not write the note. Keeping the original restores that block's original text in the working copy.
- [ ] **Accept all** applies to every unresolved change. **Reject all** clears every change, including one already accepted provisionally, after the confirmation in [Review Mode](#review-mode); a rejected change keeps the original text.
- [ ] **Done** writes the working copy once. If the user accepted nothing, **Done** writes nothing and discards the proposal.
- [ ] Keyboard while Review is focused:
  - [ ] `⌥↓` or `J` moves to the next change; `⌥↑` or `K` moves to the previous one.
  - [ ] `⌘⏎` accepts the focused change.
  - [ ] `⌘⌫` keeps the original for the focused change.
  - [ ] `⌘⏎` with no focused change accepts all and finishes.
  - [ ] `Escape` exits with the discard confirmation when changes are unresolved.
- [ ] The controls say **Accept change** and **Keep original**, not **Yes** and **No**, so a deletion is unambiguous.
- [ ] A resolved card is not removed. It stays in the rail, muted, so the user can audit the pass before **Done**.

### Stale Proposals

- [ ] The proposal records a signature of the note it was made from, using the same stable block signature the editor uses to detect an unchanged note.
- [ ] When the user opens Review, the app compares the current note signature with the proposal's signature.
- [ ] If they differ, the card is **stale**: **This note changed after the suggestion was made.** It offers **Review against latest** and **Discard suggestions**.
- [ ] **Review against latest** recomputes the diff between the current note and the proposed revised body, then opens Review with the new changes. It never applies the old ranges to the new note.
- [ ] **Discard suggestions** marks the proposal discarded and leaves the note as it is.
- [ ] A note deleted, renamed, or moved after the proposal is stale. The app does not recreate, rename, or guess the note.
- [ ] An external edit caught by the workspace file watcher also marks the proposal stale on the next review action.

### Multiple Proposals and Chats

- [ ] Only one Review can be active for a note at a time. A second proposal for the same note stays **pending**, and its card reads **Another review is open for this note.** It becomes reviewable when the first finishes.
- [ ] A note open in two panes is read-only in both panes during Review.
- [ ] A proposal belongs to the assistant message and the chat file. Reopening the chat after a restart restores the card and its state.
- [ ] Deleting the chat removes the proposal with it. The note is untouched. If the chat is deleted while Review is open, Review closes and the note stays as it was.
- [ ] The note file never stores review metadata. Its Markdown and front matter stay clean.

### Accessibility and Copy

- [ ] Diff state is not conveyed by color alone. Insertions have an underline and a `+`; deletions have a strikethrough and a `−`; the rail states **Inserted**, **Deleted**, or **Replaced**.
- [ ] A screen reader announces each change as a labeled group: **Change 2 of 6, paragraph. Deleted: “quick brown”. Inserted: “agile”.** The rail controls are reachable by Tab and have accessible names.
- [ ] Focus starts on the first unresolved change. Tab moves through the review bar and rail in document order, and the chat pane stays reachable. When Review closes, focus returns to the note editor or the chat card.
- [ ] The rail and the review bar reflow at narrow widths without pushing the note text off the pane.
- [ ] Unchanged note text remains selectable and copyable during Review. The rail's excerpt can be copied from its card.

## Later

- [ ] Selection-scoped revision: highlight text, choose **Revise selection**, and review changes only inside that range.
- [ ] Per-change rationale from the model, shown on the rail card.
- [ ] A **Light edit** / **Rewrite** intensity control in the composer.
- [ ] Structural changes: table cell edits, reordering, splitting and merging blocks.
- [ ] In-editor review with native undo, so `⌘Z` covers an applied revision without the toast.
- [ ] A dedicated **Writing** mode, with style presets and a remembered voice.
