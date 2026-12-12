# Suggestion

The note editor's **Edit** and **Suggest** modes. The note editor is in [Canvas Note Editor](../006-02-canvas-note-editor/product.md). At the user's request or permission, the AI chat makes suggestions through these modes ([AI Sidebar](../../013-ai-sidebar/product.md#ux)).

## Mode Menu

### UI

- [x] Note canvas has a dropdown menu with note editor mode.
  - [x] Dropdown options: **Edit** and **Suggest**.
  - [x] Each mode has an icon.

### UX

- [x] In **Edit** mode, the user edits a note normally.
- [x] In **Suggest** mode, new text is highlighted in green, and removed text is struck through and highlighted in red.

## Suggestion Card

### UI

- [ ] One card per suggestion: Each suggestion has its own card.
  - [ ] Annotation rail: Suggestion cards and comment cards share one rail in the right gutter of the note pane.
  - [ ] Wide pane: The card floats to the right of the note column at the same height as the suggestion's text, like a comment card ([Comments](../006-02-canvas-note-editor/product.md#comments)). Cards in the rail stack in vertical order, so no card covers another.
  - [ ] Narrow pane (for example, while the AI sidebar is open): Each suggestion collapses to a compact marker with a suggestion icon and the number of suggestions it represents. Hovering or clicking the marker opens the suggestion card as a popover.
  - [ ] Opening or closing the AI sidebar reflows the rail; the note text stays in place. When the pane becomes narrow, cards collapse to markers, and they expand back when it widens.
  - [ ] Only suggestions whose text is in view show a card or marker. When the visible cards do not fit, a **+N more** control lists the rest, and choosing one scrolls the note to it.
  - [ ] The comment composer stays a full card, not a marker, while it is open.
  - [ ] The card shows who made the suggestion: an avatar and a name. For a user suggestion, the avatar initial and the user name from Settings ([Settings → General](../../010-settings/product.md#general)), or **You** when the name is empty. For an AI suggestion, an AI icon and **AI**.
  - [ ] The card describes the change:
    - [ ] **Delete: "…"**: the removed text, struck through in red.
    - [ ] **Replace "…" with "…"**: the removed text struck through in red, then the added text in green.
    - [ ] **Add: "…"**: the added text in green.
  - [ ] The card has **Accept** and **Reject** buttons.

### UX

- [ ] Suggestion: A suggestion is a run of suggested text with no unchanged text inside it, made by one author within one block. Unchanged text, a block boundary, or a different author ends the suggestion.
- [ ] Suggestion kind:
  - [ ] Added text only is **Add**.
  - [ ] Removed text only is **Delete**.
  - [ ] Added and removed text together is **Replace**. The removed text is the old text, and the added text is the new text.
- [ ] Show the suggestion: In a wide pane, each suggestion in view shows its card in both **Edit** and **Suggest** modes. In a narrow pane, it shows its marker. Accepting or rejecting a suggestion removes its card or marker.
- [ ] Accept a suggestion:
  - [ ] **Add**: the added text stays and is no longer marked as a suggestion.
  - [ ] **Delete**: the removed text is deleted.
  - [ ] **Replace**: the added text stays, and the removed text is deleted.
- [ ] Reject a suggestion:
  - [ ] **Add**: the added text is deleted.
  - [ ] **Delete**: the removed text stays and is no longer marked as a suggestion.
  - [ ] **Replace**: the added text is deleted, and the removed text stays and is no longer marked as a suggestion.
- [ ] Accepting or rejecting a suggestion does not create a new suggestion or change another suggestion.
