# Writing Assistant Implementation

How suggested edits are built. Behavior is in [Requirements](./product.md); the note model, Markdown serializer, and editor history are in [Notes](../006-notes/tech.md); chat sending, tools, and the assistant message are in [AI Chat](../007-ai-chat/tech.md); the split-pane helpers are in [Tabs](../003-canvas/tech.md).

## Prerequisites

- [ ] **Full note context.** `handleSendMessage` in `src/App.tsx` resolves each attached note from `liveFiles`, serializes its full body with `noteChatDocument` or a body-only helper, and sends `attachedNotes: { id, title, markdown, signature }[]` in the `chatSend` payload. `electron/main.ts` forwards it to `runAgentCompletion`. The main process uses this snapshot; it does not read a disk copy that may lag the editor. Exclude those notes from the six-block `contextSummary`, so the model sees each note once. The six-block excerpt is retired for note attachments: a note card carries its whole body, up to the budget, whether the user asks for a revision or a question.
- [ ] **Attached note catalog.** `runAgentCompletion` receives `attachedNotes` from the `chatSend` payload. Only notes in this list can be revised in the turn. The list is built from the user message's `contextRefs` and note attachments, so a note the user did not attach cannot be targeted by a stray tool call.
- [ ] **IPC payload.** Extend the `IPC.chatSend` payload and `runAgentCompletion` options with `attachedNotes`. `src/App.tsx` builds it; `electron/main.ts` forwards it. No new IPC channel is needed for the proposal itself.
- [ ] **Base signature.** Compute `noteBlocksSignature(blocks)` from `shared/markdown.ts` when the payload is built. The signature already ignores block ids, which are session-only ([Notes](../006-notes/tech.md#note-model)). The tool uses the attached snapshot; the app compares the live note with this signature when Review opens.
- [ ] **Note budget.** Reuse `MAX_NOTE_CHAT_CHARS` (80,000) from `shared/markdown.ts`. Build the attached note with a helper that reports whether the body was cut. A cut note is not revised in one pass: the tool is not offered, and the assistant says the note is too long and suggests a section. Do not append the omission marker to a note the model is asked to rewrite, because a truncated revision would delete the tail if accepted.
- [ ] **Draft notes.** A draft note has no file under `notes/` and no stable file id to write back to. In V1 the note must be saved before it can be revised. `App` can save the draft first, or the chat can ask the user to give the note a title or body and save it.
- [ ] **Body only.** The prompt carries the note body without front matter and without an added title heading. `propose_note_revision.revisedMarkdown` is the same shape. Title, `icon`, `cover`, `color`, `order`, `project`, and the file path are never part of the revision.

## Model Contract

- [ ] Add `propose_note_revision` in `electron/chat.ts`, beside `create_note`. It is offered in Agent mode when `attachedNotes` is non-empty, and in Document Search mode for a turn that also attaches a note.
- [ ] Its parameters:

```ts
type ProposeNoteRevisionArgs = {
  noteId: string
  revisedMarkdown: string
  summary: string
}
```

- [ ] The tool description tells the model:
  - Call it only when the user asks to revise, edit, rewrite, shorten, clarify, proofread, or improve an attached note.
  - Do not call it for a question *about* a note.
  - Return the complete revised note body, not a diff, and not a fragment.
  - Make the smallest change that satisfies the request; keep the author's voice and every block not in scope.
  - Preserve images, links, tables, callouts, subpages, nested lists, and other structures.
  - Do not change the title or front matter.
  - Do not apply anything; the app shows the user a review.
  - If nothing should change, do not call the tool.
- [ ] Add `REVISE_NOTE_INSTRUCTIONS` in `electron/chat.ts` and include it in the system prompt in both Agent and Document Search, beside `CREATE_NOTE_INSTRUCTIONS`. Update `DOCUMENT_SEARCH_INSTRUCTIONS` so it still allows `propose_note_revision` when a note is attached.
- [ ] `noteId` is restricted to the ids in `attachedNotes`. Use a JSON-schema `enum` when the list is small, and validate again in `execute`.
- [ ] If `revisedMarkdown` starts with an H1 that matches the note title, strip it before parsing, so the model cannot introduce a duplicate title block. The note title lives in front matter, not in the body.
- [ ] `execute`:
  1. Resolve `noteId` in `attachedNotes`; reject an id that is not attached.
  2. Use the attached snapshot as the base. Do not re-read the note file during the turn; the Review stale check compares the live note with `baseSignature`.
  3. Reject a blank `revisedMarkdown` or one over 120,000 characters.
  4. Parse it with `noteBlocksFromMarkdown` from `shared/chatNote.ts`; an empty block list is an error.
  5. Compute changes with `diffNoteBlocks` from `shared/noteDiff.ts`.
  6. If `changes.length === 0`, return `{ proposed: false, reason: 'no-changes' }`.
  7. Store the assembled `NoteRevision` in `proposedRevision.current`, the same way `createdNote.current` is used.
  8. Return `{ proposed: true, changeCount: changes.length }` to the model, not the diff itself.
- [ ] The tool never writes the note. It only produces the revision object.
- [ ] At most one proposal per turn. If `proposedRevision.current` is already set, a second `propose_note_revision` call returns `{ proposed: false, error: 'A proposal already exists for this turn.' }` rather than silently replacing the first.
- [ ] Trim `summary` to one line and cap it at about 140 characters before storing it. The card shows one line, and the app counts are the source of truth.
- [ ] At the end of `runAgentCompletion`, attach `revision` to the `assistantMsg` beside `createdFileId` and `documents`, then `saveChat` writes it with the thread. No new stream channel is needed: `chat:send` already returns the refreshed `files` list, and the renderer adopts the saved chat.
- [ ] Keep the assistant text short. Add `assistantTextForRevision(full, summary, changeCount)` to `shared/chatNote.ts`, mirroring `assistantTextForCreatedNote`, so a model that pastes the revised note into the reply is trimmed to a confirmation.
- [ ] There is no plain-text fallback in V1. If the model forgets the tool, the turn is an ordinary reply and no card appears. Silence is better than guessing at a document-shaped reply.

## Diff Engine

- [ ] Add `shared/noteDiff.ts`, a pure module with no React or Electron imports. It exports `diffNoteBlocks(base: NoteBlock[], revised: NoteBlock[]): NoteChange[]`.
- [ ] **Block alignment.** Compare block keys built from `type`, `content`, `checked`, `language`, `tableCells`, and the block's other own properties, but never `id` and never `children`. Use a longest-common-subsequence over those keys, or an equivalent `diffArrays` pass, to find unchanged blocks. Unchanged blocks produce no change, then each matched pair has its children aligned recursively.
- [ ] **Changed regions.** For a region where both sides have blocks, pair them by position. If both are text-bearing and their content differs, produce a `replace` change with a word diff. A revised-only block is `insert`; a base-only block is `delete`.
- [ ] **Word diff.** Tokenize on word boundaries and whitespace and compute an LCS, or use `diff`/`jsdiff`'s `diffWordsWithSpace` after adding it to `package.json`. Each segment is `{ kind: 'same' | 'insert' | 'delete', text }`. Preserve whitespace and punctuation so the annotated document reads normally.
- [ ] **Wholesale rewrite.** If the similarity between the paired blocks is below a threshold (start at 0.35), emit one `delete` segment for the original text followed by one `insert` segment for the revised text. This avoids word-level confetti on a rewritten paragraph.
- [ ] **Block paths.** Address each change with `blockPath: number[]`, the path through `children`, so a change inside a toggle or a nested list stays anchored there. Top-level changes use `[index]`.
- [ ] **Nested blocks.** Compare a block's own text and properties separately from its children. A change inside a toggle, callout, or list item is emitted at the child's `blockPath`, not as a replace of the parent. The parent is a replace only when its own content or properties changed.
- [ ] **Labels.** Build a human label from the block type and its position among siblings: **Paragraph 3**, **Heading 2**, **Bullet 2**, **Table 1**. The rail uses it.
- [ ] **Grouping.** One change per changed block in V1. Do not merge separate blocks into one hunk. Adjacent list items stay separate, so each can be accepted independently.
- [ ] **Non-text blocks.** A block whose type is not text-bearing — `image`, `file`, `bookmark`, `divider`, `columnList`, `column`, `referencesTable`, `page`, `pageLink` — is an immutable anchor in V1. It is copied from the base note unchanged. If the revised list omits or changes one, do not emit a `delete` or `replace` change; add a line to `revision.ignoredStructuralChanges` and show **Some structural changes were not applied.** in the review bar. A `table` is handled separately as a whole-block replace.
- [ ] **Tables.** A changed table is one `replace` change with `segments: []`, `original`, and `revised`. The canvas draws the revised table with a block-level `+` tint, or the original with a `−` tint when the table was deleted, and the rail shows a short before/after row preview. Do not attempt cell-level hunks in V1.
- [ ] **Stable change ids.** Use `change-1`, `change-2`, … in document order. The id is stable for the life of the revision and is what the rail and the working copy key on.
- [ ] **No-op.** Identical block lists return `[]`.

## Data Model

- [ ] Add the revision types to `shared/types.ts`:

```ts
type DiffSegmentKind = 'same' | 'insert' | 'delete';

interface DiffSegment {
  kind: DiffSegmentKind;
  text: string;
}

type NoteChangeKind = 'insert' | 'delete' | 'replace';

interface NoteChange {
  id: string;
  kind: NoteChangeKind;
  blockPath: number[];
  label: string;
  original?: NoteBlock;
  revised?: NoteBlock;
  segments: DiffSegment[];
  resolved?: 'accepted' | 'rejected';
}

type NoteRevisionStatus =
  | 'pending'
  // `reviewing` is in memory only; a reloaded chat treats it as `pending`.
  | 'reviewing'
  | 'applied'
  | 'discarded'
  | 'stale'
  | 'undone';

interface NoteRevision {
  id: string;
  noteId: string;
  noteTitle: string;
  baseSignature: string;
  summary: string;
  revisedMarkdown: string;
  changes: NoteChange[];
  ignoredStructuralChanges?: string[];
  status: NoteRevisionStatus;
  acceptedCount?: number;
  keptCount?: number;
  createdAt: string;
}

interface ReviewResult {
  accepted: number;
  kept: number;
}
```

- [ ] Add `revision?: NoteRevision` to `ChatMessage`. `serializeChatToJson` already serializes the whole `messages` array, so the revision is saved without a schema change.
- [ ] `baseSignature` is `noteBlocksSignature(baseBlocks)`. It is enough to detect a stale note; do not hash the Markdown string, because a reformat that changes no block should not make the proposal stale.
- [ ] `revisedMarkdown` is kept so **Review against latest** can re-diff the current note against the same proposed body. Without it, a stale proposal can only be discarded.
- [ ] `NoteChange.resolved` is in-memory while Review is open. It is not written with each accept/reject; `updateChatRevision` writes only the final status and counts. A reloaded `reviewing` revision therefore starts with every change unresolved.
- [ ] Start with `revisedMarkdown` inline in V1. If a chat file grows too large, move the body to `.polymatica/revisions/{revisionId}.md` and add a path field to `NoteRevision` at that time. The review reads the inline body or the sidecar, never both.
- [ ] Add `chatUpdateRevision` to `shared/ipc.ts`: `'chat:updateRevision'`. It takes `{ fileId, messageId, status, acceptedCount, keptCount, revision? }`, reads the chat bundle, finds the assistant message, updates only its `revision` fields, calls `projectStore.expectOwnWrite`, and writes the bundle back. The optional `revision` replaces the payload after **Review against latest**. It must not rewrite the thread, mirroring `chatWriteMode` in `electron/main.ts`.
- [ ] Expose it in `electron/preload.ts` as `updateChatRevision(fileId, payload): Promise<WorkspaceFile[]>`, and handle it in `electron/main.ts` beside `chatWriteMode`.

## Review Surface

- [ ] Add `src/components/review/NoteReview.tsx`, with the rail card in `src/components/review/ReviewRail.tsx` and the annotated document builder in `src/components/review/reviewDocument.ts`. The chat card is `src/components/chat/SuggestedEditsCard.tsx`.
- [ ] `NoteReview` props: `note: WorkspaceFile`, `revision: NoteRevision`, `onDone(blocks: NoteBlock[], result: ReviewResult)`, `onDiscard()`, `onExit()`. It owns the provisional accepted/kept state and the focused change id.
- [ ] **Annotated document.** Build a read-only BlockNote document from the base `note.blocks` plus `revision.changes`. Apply each change at its `blockPath`, keeping the parent block's other children in place:
  - Unchanged blocks convert through `noteBlocksToPartialBlocks` from `noteBlockAdapter.ts`.
  - A `replace` block becomes its revised block, with its inline content replaced by `segments`: `same` as plain text, `delete` with `strike` and a red text style, `insert` with `underline` and a green text style.
  - An `insert` block becomes the revised block with all content marked as insert.
  - A `delete` block becomes the original block with all content marked as delete.
  - Give annotated blocks stable ids derived from the change id, such as `review-${change.id}`, so the rail can scroll to them.
  - Use the installed BlockNote style schema for `strike`, `underline`, and text color. If the version in `package.json` does not expose the exact colors, add the smallest custom style in `polymaticaBlockNoteSchema.tsx` or use a CSS class on a custom inline content type. Do not fork the editor.
- [ ] The annotated document is rendered with `editable: false`. It is never passed to `onUpdateBlocks` or written to disk.
- [ ] **Rail.** Sort the unresolved changes by document order. Each card shows `{position} of {N}`, `label`, a short excerpt built from `segments`, and **Accept change** / **Keep original**. A resolved card is muted and reads **Accepted** or **Kept original**.
- [ ] Clicking a card scrolls the annotated block into view with `scrollIntoView({ block: 'center' })` and focuses the card. The focused hunk gets a subtle outline in the note; the outline is not the only state indicator, because the card is also focused.
- [ ] Resolving a change re-renders its block: an accepted block shows the revised text without diff marks; a kept block shows the original text without diff marks. Unresolved blocks keep their marks. The rail card stays.
- [ ] **Top bar.** `Reviewing {N} suggested edits · {note.title}`, the progress, the `+ / −` count, **Reject all**, **Accept all**, and **Done**. Reuse the note header's chrome and the design system's control tint.
- [ ] **Narrow pane.** Below the breakpoint used by the note column, the rail renders as a bottom sheet with one change card. The top bar's actions stay reachable. The inline diff is unchanged.
- [ ] **Working copy.** Maintain `workingBlocks: NoteBlock[]`, cloned from `note.blocks`. Accepting a change applies its `revised` block at `blockPath`; keeping applies its `original` block, or leaves the base block in place. Resolving an already-resolved change flips it.
- [ ] **Done.** Build the final blocks by applying every accepted change to a fresh clone of `note.blocks`, leaving rejected and unresolved changes at their original blocks. Call `onDone(blocks, { accepted, kept })`. If `accepted === 0`, `onDone` writes nothing and reports a discard.
- [ ] **Keyboard.** Attach the shortcuts from the product spec at the `NoteReview` root. The note is read-only, so they do not collide with BlockNote. Keep `Escape` behind the discard confirmation when unresolved changes remain.
- [ ] **No live editor mutation.** Do not apply accepted changes to the real `BlockNoteEditor` while Review is open. The editor is unmounted in this pane, and the working copy lives in `NoteReview`.

## App Wiring

- [ ] `App` holds `activeReview: { chatId: string; messageId: string; noteId: string } | null`.
- [ ] `handleReviewRevision(chatId, message)`:
  - find the note in `filesRef.current` by `message.revision.noteId`;
  - compare `noteBlocksSignature(note.blocks)` with `revision.baseSignature`;
  - if different, call `updateChatRevision` with `status: 'stale'` and show the stale state on the card;
  - otherwise set `activeReview`, open the note beside the chat if needed, and let `renderPaneContent` pick the review surface.
- [ ] Opening the note uses the existing split-pane helpers: `openNoteBesideLayout` or `handleOpenCreatedNoteFromChat` in `App.tsx`. The note opens in the pane opposite the chat, the same way a created note does.
- [ ] `renderPaneContent`'s `paneFile.type === 'note'` branch checks `activeReview?.noteId === paneFile.id` and renders `<NoteReview>` instead of `<BlockNoteEditor>`. The note tab, breadcrumbs, and favorite state stay.
- [ ] **Lock.** `noteIsLockedForReview(noteId)` is true in every pane while `activeReview` matches. The other pane's editor is replaced with a read-only note view, or receives a `readOnly`/`reviewLocked` prop and shows **Finish reviewing suggestions to edit this note.** No editor for that note accepts input.
- [ ] `handleApplyRevision(noteId, blocks, result)`:
  - capture `preReviewBlocks` for the toast;
  - write the note with `persistNote`/`api.writeNote`, keeping the title, front matter, and id;
  - `commitFiles` with the new blocks;
  - call `updateChatRevision` with `status: 'applied'`, `acceptedCount`, and `keptCount`;
  - clear `activeReview`;
  - show **{N} changes applied · Undo** for about ten seconds.
- [ ] The toast's **Undo** writes `preReviewBlocks` back through the same path and calls `updateChatRevision` with `status: 'undone'`, so the chat card reads **Changes undone**. The toast is the V1 undo; it does not push a BlockNote history step.
- [ ] The note write is the source of truth. If `updateChatRevision` fails after an apply, the note still stands and the card shows the applied state for the session; the next chat save writes the revision status.
- [ ] `handleDiscardRevision` calls `updateChatRevision` with `status: 'discarded'` and clears `activeReview`. The note is not written.
- [ ] `handleStaleRevision` calls `updateChatRevision` with `status: 'stale'`. **Review against latest** recomputes `diffNoteBlocks(currentBlocks, noteBlocksFromMarkdown(revision.revisedMarkdown))`, replaces `changes`, resets resolution state, updates `baseSignature` and `noteTitle`, writes the replacement `revision`, and then opens Review.
- [ ] `AIChatScreen` receives `reviewingMessageId` from `App` and renders `<SuggestedEditsCard message={message} reviewing={reviewingMessageId === message.id} onReview={...} onDiscard={...} />` under the assistant reply. The card reads `message.revision.status`; **Review changes** calls `onReviewRevision`; **Discard** calls `onDiscardRevision`. The card shows **Continue review** from `reviewing`, not from a persisted `reviewing` status: `activeReview` is in memory, and a reload treats the stored revision as `pending`. The card's counts come from `revision.changes` and its `+ / −` totals from summing the segments.
- [ ] An undone card offers **Review again** while the note still matches `revision.baseSignature`; it calls the same `onReviewRevision` handler.
- [ ] `ChatComposer` shows the quick-action row when a note is attached and the input is empty. A click calls `onInputChange` with the intent text and focuses the field; it does not submit. The actions are plain prompt text, not a new tool mode.
- [ ] `BlockNoteEditor` gets a **Revise** control in the note header, beside **Add to chat**. The note row's `…` menu in `NotesTree`/`FileSidebar` gets **Revise in chat**. Both call the same `onReviseInChat(note)` handler in `App`, which opens the side chat beside the note with the note attached, focuses the composer, and sends nothing. This can reuse the `handleAddNoteToChat` / `injectIntoSourceChat` path with an empty prompt.
- [ ] The `⌘⇧R` accelerator is registered with the other note shortcuts in `BlockNoteEditor`, and only while the note is focused.
- [ ] No change to `CHAT_MODES` or `nextChatMode`. Revision is an Agent tool, not a mode.

## Apply, Undo, and Safety

- [ ] The note is written once, on **Done** or **Accept all**. Provisional accept/reject decisions never write.
- [ ] Before the write, keep `preReviewBlocks` in `App` state for the toast. Optionally write `.polymatica/backups/{noteStem}-{timestamp}.md` before the first apply in a review and prune to the last ten. The backup is a safety net, not a feature surface; it is never listed in the sidebar.
- [ ] The apply path keeps the note's `title`, `path`, `icon`, `cover`, `color`, `order`, and `project` untouched. Only `blocks` change.
- [ ] After **Done**, the note editor mounts again from the updated `file.blocks`. Because Review unmounts the editor, there is no stale ProseMirror state to reconcile. The editor's own `undoStack` starts fresh; the toast is the undo for this pass.
- [ ] A deleted note during Review closes Review and discards the revision. A renamed or moved note has a new file id; the revision is stale rather than silently following the old id. The app does not recreate or rename a note from a proposal.
- [ ] An external edit caught by the workspace watcher changes the signature. The next Review action marks the proposal stale before any diff is applied.
- [ ] The note file never stores `NoteRevision` data. A proposal lives only in the chat JSON.

## Edge Cases

- [ ] **No changes:** the tool returns `{ proposed: false, reason: 'no-changes' }`; the assistant says the note already reads well, and no review bar opens.
- [ ] **Empty note:** `noteBlocksFromMarkdown` may produce a full set of blocks; the review works like any insert-only proposal. A proposal that returns only an empty paragraph is treated as no change.
- [ ] **Note over budget:** the tool is not offered, or returns a clear error; the reply says the note is too long for a whole-note revision and suggests a section.
- [ ] **Multiple notes attached:** the tool's `noteId` must name one. If the user's request does not name a note, the model asks which one; it does not choose silently.
- [ ] **Note not attached:** the tool is not offered when `attachedNotes` is empty; the assistant asks the user to attach the note or use **Revise**.
- [ ] **Note deleted or renamed:** `handleReviewRevision` cannot resolve `revision.noteId`; mark the card stale and offer **Discard suggestions**. Do not recreate the note or follow a rename by guesswork.
- [ ] **Two chats propose to the same note:** `activeReview` allows one. A second card stays `pending` and reads **Another review is open for this note.**
- [ ] **Note open in two panes:** both are locked while Review is active. The pane showing Review is the only interactive one.
- [ ] **Table change:** one whole-block change. Accepting replaces the table; rejecting keeps the original table. No cell-level hunks.
- [ ] **Non-text blocks:** images, file cards, subpages, dividers, bookmarks, column layouts, and reference tables are preserved. A proposed structural change is ignored and listed in `ignoredStructuralChanges`.
- [ ] **Title change:** ignored. The note's title and file name stay as they are.
- [ ] **Draft note:** the chat asks the user to save it first; no tool call is made.
- [ ] **Chat deleted while Review is open:** Review closes, the note is untouched, and the card disappears with the chat. If the chat file is missing when `updateChatRevision` runs, the main process returns the current file list instead of throwing, so a finished note write is not reported as an error.
- [ ] **Chat reopened after restart:** the card returns from `chats/{name}.json` with its status. A `reviewing` status from a previous session is treated as `pending` on load, because provisional decisions are not persisted.

## Verification

- [ ] Run `npm --prefix app run build`: the main process, renderer, and shared types compile.
- [ ] Run `npm --prefix app run electron:dev` and verify the core loop: attach a note, ask **Make concise**, see the Suggested edits card, open Review, accept some changes, keep others, press **Done**, and confirm the note file contains exactly the accepted text.
- [ ] Verify **Accept all**, **Reject all**, and a mixed pass. Verify that rejecting every change writes nothing.
- [ ] Verify the inline diff for a paragraph rewrite, a whole-paragraph insertion, a whole-paragraph deletion, a nested bullet change, and a table replacement.
- [ ] Verify the note lock: open the note in both split panes, start Review, and confirm both panes refuse edits; finish Review and confirm both unlock.
- [ ] Verify staleness: start a proposal, edit the note in the other pane or in an external editor, then open Review; confirm the stale card, then **Review against latest** and **Discard suggestions**.
- [ ] Verify the Undo toast restores the pre-review blocks and updates the chat card.
- [ ] Verify the card survives closing and reopening the chat, and that `chat:updateRevision` does not rewrite the thread.
- [ ] Verify the narrow-pane rail and the keyboard shortcuts.
- [ ] Verify a note over 80,000 characters is refused rather than truncated.
- [ ] Diff checks: unchanged blocks, one word changed, one paragraph inserted, one paragraph deleted, wholesale rewrite, nested list, table replace, and no-op. There is no automated test runner in the app today; add `shared/noteDiff.test.ts` if one is introduced, otherwise run these cases through a small `node` script against the compiled shared module and through the review surface.
