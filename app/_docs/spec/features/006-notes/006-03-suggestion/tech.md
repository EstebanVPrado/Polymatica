# Suggestion Implementation

How the note editor's **Edit** and **Suggest** modes are built. Behavior is in [Requirements](./product.md); the note editor is in [Canvas Note Editor Implementation](../006-02-canvas-note-editor/tech.md); the AI edits that use these modes are in [AI Sidebar Implementation](../../013-ai-sidebar/tech.md#note-suggestions).

## Suggestion Marks

- [x] Suggest mode is a ProseMirror plugin in [`suggestionModePlugin.ts`](../../../../../src/noteEditor/suggestionModePlugin.ts). It runs only while the editor is in **Suggest** mode. Typed text gets the `suggestionInsert` mark. Removed text stays in the document with the `suggestionDelete` mark.
- [x] The marks are BlockNote React style specs in [`suggestionStyles.tsx`](../../../../../src/noteEditor/suggestionStyles.tsx). `note-suggestion-insert` is green and `note-suggestion-delete` is red with a strike-through.
- [x] Accept keeps an insertion and drops a deletion; reject drops an insertion and restores a deletion. The transaction carries the suggestion plugin meta, so the plugin does not mark it again.
- [x] Each mark carries its author as a string value, `user` or `ai`. The style specs use a `string` prop schema instead of `boolean`, so the mark’s `stringValue` is the author. Suggest mode sets `user`; `applySuggestionEdits` sets `ai`.
- [x] The author is stored with the run: `<ins data-author="ai">` and `<del data-author="ai">` for an AI suggestion. A tag without `data-author` is a user suggestion, so existing notes stay valid. [`shared/suggestionText.ts`](../../../../../shared/suggestionText.ts) reads and writes the attribute, and [`noteBlockAdapter.ts`](../../../../../src/noteEditor/noteBlockAdapter.ts) maps it to the mark value.

## Suggestion Card

- [x] [`SuggestionCard.tsx`](../../../../../src/noteEditor/SuggestionCard.tsx) reads the document’s suggestion marks and returns `AnnotationItem`s for the shared rail. Each item carries its anchor rect from `coordsAtPos`, the full card, a compact marker, and accept/reject. The compact marker is a `GitCompare` icon plus the suggestion count, matching the comment marker’s icon + count. Accept and reject call `resolveSuggestionRun`.
- [x] `NoteBlockNoteCanvas` reports those items to `BlockNoteEditor` through `onSuggestionsChange`, so suggestion cards and comment cards land in one rail.
- [x] The card is built per suggestion, not per mark. A suggestion is the maximal run of adjacent insert and delete marks with the same author inside one text block. The removed text is the text in delete marks; the added text is the text in insert marks. A run with only inserts is **Add**, only deletes is **Delete**, and both is **Replace**.
- [x] [`AnnotationRail.tsx`](../../../../../src/noteEditor/AnnotationRail.tsx) is the shared rail. It reads the note column’s right edge and the scroll container. In a wide pane it stacks full suggestion and comment cards in the right gutter; in a narrow pane it places compact markers in the note’s right padding and opens the active item’s card as a popover. The rail takes no layout width, so the note body never moves.
- [x] The rail observes the note pane and `.bn-editor` with a `ResizeObserver` and repositions on scroll, mutation, and window resize, so opening or closing the AI sidebar switches cards to markers (and back) without moving the note text.
- [x] Only in-view anchors get a card or marker. Annotations that do not fit are listed behind a **+N more** control; choosing one calls the item’s `reveal`, which scrolls the note to the anchor.
- [x] The comment composer is an `alwaysOpen` rail item: a full card in the gutter, or a popover at the bottom-right of a narrow pane.
- [x] The card shows the author from the mark: the `WorkspaceMetadata.userName` from `.polymatica/workspace.json`, falling back to **You**, for `user`, and **AI** for `ai`.
- [x] Accept and reject resolve the whole run: accept deletes the text in delete marks and removes the insert marks; reject deletes the text in insert marks and removes the delete marks. The change is one transaction with the suggestion plugin meta.
- [x] Cards show in both **Edit** and **Suggest** modes, because AI suggestions are written into the note and can be reviewed without switching modes.
