# Canvas Note Editor Implementation

How the note editor on the canvas is built. Behavior is in [Requirements](./product.md); the note file model shared with the side bar is in [Notes Implementation](../tech.md#note-model); the note tree is in [Side Bar Note Module Implementation](../006-01-sidebar-note-module/tech.md).

## Editor

- [x] The editor is the BlockNote library. The note canvas uses `@blocknote/core`, `@blocknote/react`, and `@blocknote/mantine` with a Polymatica adapter to the on-disk `NoteBlock` model.
- [x] Undo and redo keep snapshot stacks of the title, blocks, and caret for the title, custom fields, and the BlockNote canvas. A run of typing in one field is one step; paste, cut, and block changes are each their own step. A new edit clears the redo stack, and the undo stack keeps the last 100 steps.
- [x] ⌘Z and ⌘⇧Z run that history while the caret is in the note editor. ⌘Y also redoes. When the caret is outside a text field, ⌘Z and ⌘⇧Z restore and remove deleted notes and blocks.
- [x] The save that runs when the user presses Enter in the title field does not remount the editor.
- [x] When a save runs, or the same Markdown reloads, the caret does not move or drop.
- [x] With the block menu open, Delete or Backspace deletes the block before the grip’s focus timeout has run.
- [x] Paragraph spacing is set on the BlockNote paragraph content in `.note-blocknote-canvas .bn-block-content[data-content-type="paragraph"]`: 8px block padding replaces BlockNote's 3px default, so consecutive paragraphs sit 16px apart while headings, lists, and custom blocks keep their own spacing.
- [x] **Add to Chat** inserts a chip (`title:12-18`) at the caret in the prompt. The file card is what is sent.
- [ ] The note keeps the passage highlighted after **Add to Chat** opens the chat. `createChatPinPlugin` in [`chatPinPlugin.ts`](../../../../../src/noteEditor/chatPinPlugin.ts) paints a decoration over the sent range in the BlockNote body; the title keeps its highlight through `PinnedChatSelection` and the `NoteField` overlay in [`editorSelection.tsx`](../../../../../src/components/editor/editorSelection.tsx). A press in the body or an edit clears the body highlight.
- [x] Toggle blocks start closed. `handleNoteBlockKey` in [`noteBlockKeys.ts`](../../../../../src/noteEditor/noteBlockKeys.ts) turns Enter on a closed toggle into a new closed toggle below, and Shift+Enter into opening the toggle with the caret in its first nested block (inserting one when it has none).

## Spell Check

- [x] Spell check is the native Electron spell checker. `electron/main.ts` enables it with `session.setSpellCheckerEnabled(true)` and sets the dictionary languages from `app.getLocale()`, falling back to `en-US` when the locale is unsupported.
- [x] The BlockNote editor turns checking on with `domAttributes: { editor: { spellcheck: "true", lang: navigator.language } }` in `useCreateBlockNote`, and the title `<textarea>` in `src/components/BlockNoteEditor.tsx` sets `spellCheck`. A MutationObserver in `NoteBlockNoteCanvas` sets `spellcheck="false"` on `pre`, `code`, and code block content as BlockNote replaces them.
- [x] The note text menu in `src/components/BlockNoteEditor.tsx` is the suggestion surface. A right-click leaves `contextmenu` unhandled, so Electron emits `webContents`’s `context-menu`; the main process sends `{ word, suggestions }` from `params.misspelledWord` and `params.dictionarySuggestions` when the context is editable. macOS selects the word under the right-click, so the renderer keeps the selection menu until the suggestion payload replaces it with the spelling menu.
- [x] The note body right-click opens a spelling menu at the pointer even though BlockNote has no text menu of its own; the title and custom fields use the same menu. The renderer attaches the latest suggestion payload to an open menu whether it arrives before or after the menu opens.
- [ ] The spelling menu is a `SelectionToolbar` in [`SelectionToolbar.tsx`](../../../../../src/components/SelectionToolbar.tsx) in its `solid` variant, so it uses the same white surface and zinc text as the app's other menus. It lists the suggestions, **Add to dictionary**, **Disable spell check**, and **Cut**, **Copy**, and **Paste**. Choosing a suggestion calls `webContents.replaceMisspelling`, and **Add to dictionary** calls `session.addWordToSpellCheckerDictionary`; both are exposed through `electron/preload.ts`.
- [ ] **Disable spell check** calls `session.setSpellCheckerEnabled(false)`. **Cut**, **Copy**, and **Paste** call `webContents.cut()`, `webContents.copy()`, and `webContents.paste()`, exposed through the spellcheck and edit IPC in `shared/ipc.ts`.
- [x] Checked text is not written to the note file: the underlines are the editor DOM’s native spelling marks, and saved Markdown and the `NoteBlock` model are unchanged.

## Comments

- [ ] A comment stores its text, author, timestamp, resolved and reaction state, plus an anchor: the quoted text, its occurrence in the note body, the text block index, and the character offset.
- [ ] A new comment’s author is the `userName` from `WorkspaceMetadata` in `.polymatica/workspace.json`, passed from `App.tsx` to `BlockNoteEditor`. An empty name falls back to **You**.
- [ ] Comments live in the note’s front matter as `comments`, a JSON string, so they move with the note on rename or move and survive reopening.
- [ ] The **Comment** action is added to BlockNote’s formatting toolbar in [`NoteBlockNoteCanvas.tsx`](../../../../../src/noteEditor/NoteBlockNoteCanvas.tsx) beside **Add to Chat**. ⌘⇧M runs the same action.
- [ ] [`NoteComments.tsx`](../../../../../src/noteEditor/NoteComments.tsx) exposes `useCommentAnnotations`, which turns each comment and the open composer into items for the shared [`AnnotationRail.tsx`](../../../../../src/noteEditor/AnnotationRail.tsx). Comments that share a quote, occurrence, block index, and start become one item: its card is the stacked `CommentCard`s, and its compact marker is a `MessageSquareText` icon plus the comment count. Comment cards and suggestion cards stack in one rail, so they never cover each other.
- [ ] The rail positions items from the highlight’s DOM rect and from a suggestion’s `coordsAtPos` anchor. It observes the note pane and `.bn-editor` with a `ResizeObserver`, so opening or closing the AI sidebar reflows the rail. A wide pane shows cards in the right gutter; a narrow pane shows compact markers with a popover.
- [ ] The card width fits the gap to the right of the text column (up to 320px) in a wide pane, so the card never covers the note text. The composer is an `alwaysOpen` item rendered in a stable slot across both modes, so text typed into it survives the card/marker switch; it sits at the bottom of the pane when its highlight is off-screen or the pane is narrow.
- [ ] [`commentHighlightPlugin.ts`](../../../../../src/noteEditor/commentHighlightPlugin.ts) paints the quote as a ProseMirror decoration, so highlighting the text never changes the saved document. It locates the quote by block and offset, falls back to the stored occurrence, and splits a multi-block quote at block boundaries.
