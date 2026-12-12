import { useEffect, useLayoutEffect, useMemo, useRef, useCallback, type MutableRefObject } from 'react';
import {
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
  SideMenuController,
  SuggestionMenuController,
  useComponentsContext,
  useBlockNoteEditor,
  useCreateBlockNote,
  useEditorChange,
  type FormattingToolbarProps,
} from '@blocknote/react';
import { getBlockInfoFromSelection } from '@blocknote/core';
import { TextSelection } from 'prosemirror-state';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import '@blocknote/core/fonts/inter.css';
import type { CommentAnchor, NoteBlock, NoteComment, WorkspaceFile } from '@shared/types';
import { noteBlocksMatch, noteBlocksSignature } from '@shared/markdown';
import { renumberNumberedLists } from '@shared/noteBlockTree';
import { modShortcut } from '../components/SelectionToolbar';
import {
  noteBlocksToPartialBlocks,
  partialBlocksToNoteBlocks,
} from './noteBlockAdapter';
import { handleNoteBlockKey, noteBlockTypeAtCaret } from './noteBlockKeys';
import { NoteSideMenu, type NoteSideMenuProps } from './NoteSideMenu';
import { noteSlashMenuItems, slashTypedInWord, type NoteSlashMenuActions } from './noteSlashMenu';
import { VaultNotesProvider } from './PolymaticaLegacyBlock';
import {
  polymaticaBlockNoteSchema,
  setPolymaticaLegacyActions,
} from './polymaticaBlockNoteSchema';
import { createSuggestionModePlugin } from './suggestionModePlugin';
import { CHAT_PIN_PLUGIN_KEY, createChatPinPlugin } from './chatPinPlugin';
import {
  COMMENT_HIGHLIGHT_PLUGIN_KEY,
  DRAFT_COMMENT_ID,
  commentAnchorFromSelection,
  createCommentHighlightPlugin,
  type HighlightComment,
} from './commentHighlightPlugin';
import type { NoteCanvasMode } from './NoteModeMenu';
import { useSuggestionReview } from './SuggestionCard';
import type { AnnotationItem } from './AnnotationRail';

export type NoteBlockNoteCanvasHandle = {
  /** The caret for an undo snapshot: its block and the text offset inside it. */
  activeCaret: () => { id: string; offset: number } | null;
  /** Put the caret back after undo or redo. Returns false when the block is not there yet. */
  focusBlock: (blockId: string, placement?: 'start' | 'end') => boolean;
  /** Put the caret back at a text offset inside the block. Returns false when the block is gone. */
  focusBlockAt: (blockId: string, offset: number) => boolean;
};

export type NoteBlockNoteCanvasProps = {
  fileId: string;
  /** Stable id for this editor instance. It differs from `fileId` only while a
      draft note is saved under its real id, so the editor is not rebuilt then. */
  editorKey?: string;
  blocks: NoteBlock[];
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  /** Snapshot the note before a canvas change reaches the app. `null` starts a new step. */
  onHistory?: (coalesceKey: string | null, caret: { id: string; offset: number } | null) => void;
  /** Bumped when the app restores a snapshot, so a repeated state still reaches the canvas. */
  historyRevision?: number;
  /** Canvas caret access for the note history. */
  canvasHandleRef?: MutableRefObject<NoteBlockNoteCanvasHandle | null>;
  /** Caret to apply in the same layout pass as an undo or redo, before paint. */
  historyCaretRef?: MutableRefObject<{ id: string; offset?: number; placement?: 'start' | 'end' } | null>;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat' | 'file') => void;
  onCreateChildPage?: (parentFileId: string, title: string) => Promise<string | null>;
  /** Send the highlighted canvas text to the chat beside this note. */
  onAddSelectionToChat?: (selection: { text: string; blocks: NoteBlock[] }) => void;
  /** Comments anchored in this note. */
  comments?: NoteComment[];
  /** A comment being composed, highlighted before it is saved. */
  draftComment?: CommentAnchor | null;
  /** The user chose Comment, with the anchor of the current selection. */
  onStartComment?: (anchor: CommentAnchor) => void;
  /** The user clicked a comment highlight. */
  onOpenComment?: (commentId: string) => void;
  vaultNotes?: WorkspaceFile[];
  parentFileId: string;
  /** Set when Enter in the title should move the caret. The value is the block to prefer. */
  caretBlockId?: string | null;
  /** Increments on each Enter in the title so a repeated press places the caret again. */
  caretRequest?: number;
  /** The caret is in the body. The title can stop holding this request. */
  onCaretPlaced?: () => void;
  /** The user name from Settings, used as a suggestion's author. */
  userName?: string;
  /** Suggestion rail items for the shared annotation rail in the note editor. */
  onSuggestionsChange?: (items: AnnotationItem[]) => void;
  /** Edit writes through. Suggest marks insertions and deletions. */
  mode?: NoteCanvasMode;
};

type CaretEditor = {
  focus: () => void;
  prosemirrorView: { dom: Element; focus: () => void; hasFocus: () => boolean } | null | undefined;
  setTextCursorPosition: (blockId: string, placement?: 'start' | 'end') => void;
  getTextCursorPosition: () => { block: { id: string } };
  forEachBlock: (callback: (block: { id: string }) => boolean) => void;
};

const NO_COMMENTS: NoteComment[] = [];

/** Put a text caret at the start of `preferredId`, or the first block that can hold one. */
function placeCaretAtBlockStart(editor: CaretEditor, preferredId: string | null): boolean {
  const view = editor.prosemirrorView;
  if (!view) return false;
  const ids: string[] = [];
  if (preferredId && preferredId !== 'body') ids.push(preferredId);
  editor.forEachBlock((block) => {
    ids.push(block.id);
    return true;
  });
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    try {
      editor.setTextCursorPosition(id, 'start');
      if (editor.getTextCursorPosition().block.id !== id) continue;
    } catch {
      continue;
    }
    editor.focus();
    if (!view.hasFocus() && view.dom instanceof HTMLElement) {
      view.dom.focus({ preventScroll: true });
    }
    return view.hasFocus();
  }
  return false;
}

async function resolveAssetUrl(url: string): Promise<string> {
  if (!url || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) {
    return url;
  }
  if (!window.polymatica?.readAsset) return url;
  try {
    const bytes = (await window.polymatica.readAsset(url)) as Uint8Array;
    const blob = new Blob([bytes]);
    return URL.createObjectURL(blob);
  } catch {
    return url;
  }
}

/**
 * Toolbar entry that carries the current highlight into the chat beside the
 * note. It uses BlockNote's configured component set so it matches the
 * formatting buttons.
 */
function AddToChatToolbarButton({ onClick }: { onClick: () => void }) {
  const Components = useComponentsContext();
  const editor = useBlockNoteEditor();
  if (!Components || !editor.getSelectedText().trim()) return null;
  return (
    <Components.FormattingToolbar.Button
      mainTooltip={`Add to chat (${modShortcut('L')})`}
      label="Add to chat"
      onClick={onClick}
    >
      Add to chat
    </Components.FormattingToolbar.Button>
  );
}

function CommentToolbarButton({ onClick }: { onClick: () => void }) {
  const Components = useComponentsContext();
  const editor = useBlockNoteEditor();
  if (!Components || !editor.getSelectedText().trim()) return null;
  return (
    <Components.FormattingToolbar.Button
      mainTooltip={`Comment (${modShortcut('⇧M')})`}
      label="Comment"
      onClick={onClick}
    >
      Comment
    </Components.FormattingToolbar.Button>
  );
}

export function NoteBlockNoteCanvas({
  fileId,
  editorKey,
  blocks,
  onUpdateBlocks,
  onHistory,
  historyRevision = 0,
  canvasHandleRef,
  historyCaretRef,
  onOpenLinkedFile,
  onCreateChildPage,
  onAddSelectionToChat,
  comments = NO_COMMENTS,
  draftComment = null,
  onStartComment,
  onOpenComment,
  vaultNotes,
  parentFileId,
  caretBlockId = null,
  caretRequest = 0,
  onCaretPlaced,
  userName = '',
  onSuggestionsChange,
  mode = 'edit',
}: NoteBlockNoteCanvasProps) {
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const syncingRef = useRef(false);
  const suggestRef = useRef(mode === 'suggest');
  suggestRef.current = mode === 'suggest';
  /** Signatures of the block lists this canvas handed to the app. A prop that
      matches one of them came from this editor earlier, so it is older than what
      the user has typed since and must not replace the editor document. */
  const reportedBlocksRef = useRef<string[]>([]);
  const placedCaretRef = useRef<string | null>(null);
  const preserveCaretOnceRef = useRef(false);
  const onCaretPlacedRef = useRef(onCaretPlaced);
  onCaretPlacedRef.current = onCaretPlaced;
  const onAddSelectionToChatRef = useRef(onAddSelectionToChat);
  onAddSelectionToChatRef.current = onAddSelectionToChat;
  const onStartCommentRef = useRef(onStartComment);
  onStartCommentRef.current = onStartComment;
  const onOpenCommentRef = useRef(onOpenComment);
  onOpenCommentRef.current = onOpenComment;
  const commentHighlightRef = useRef<HighlightComment[]>([]);
  commentHighlightRef.current = draftComment
    ? [...comments, { ...draftComment, id: DRAFT_COMMENT_ID }]
    : comments;
  const onHistoryRef = useRef(onHistory);
  onHistoryRef.current = onHistory;
  const inputKindRef = useRef<'typing' | 'other'>('other');
  const inputCaretRef = useRef<{ id: string; offset: number } | null>(null);
  const fromHistoryRef = useRef(false);
  const historyRevisionRef = useRef(historyRevision);

  const canvasKey = editorKey ?? fileId;
  const initialContent = useMemo(() => noteBlocksToPartialBlocks(blocks), [canvasKey]);

  useEffect(() => {
    reportedBlocksRef.current = [];
  }, [canvasKey]);

  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Code is never spellchecked. BlockNote renders inline code as <code> and
  // code blocks as <pre><code>, and those elements are replaced as the user types.
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const markCode = () => {
      for (const code of node.querySelectorAll('pre, code, [data-content-type="codeBlock"]')) {
        if (code.getAttribute('spellcheck') !== 'false') code.setAttribute('spellcheck', 'false');
      }
    };
    markCode();
    const observer = new MutationObserver(markCode);
    observer.observe(node, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const createSubpageRef = useRef<(() => Promise<string | null>) | null>(null);
  createSubpageRef.current = onCreateChildPage
    ? () => onCreateChildPage(parentFileId, 'New note')
    : null;

  useEffect(() => {
    setPolymaticaLegacyActions({
      onOpenLinkedFile,
      vaultNotes,
      onCreateChildPage: onCreateChildPage
        ? (title) => onCreateChildPage(parentFileId, title)
        : undefined,
    });
  }, [onOpenLinkedFile, onCreateChildPage, vaultNotes, parentFileId]);

  const editor = useCreateBlockNote(
    {
      schema: polymaticaBlockNoteSchema,
      initialContent: initialContent as never,
      trailingBlock: true,
      domAttributes: {
        editor: {
          spellcheck: 'true',
          lang: navigator.language || 'en-US',
        },
      },
      _extensions: {
        suggestionMode: {
          plugin: createSuggestionModePlugin(
            () => suggestRef.current && !syncingRef.current
          ),
        },
        // Not `comments`: that key is BlockNote's built-in comments extension.
        // Reusing it makes BlockNoteView mount its own comment UI, which expects
        // an `onUpdate` store this plugin does not provide.
        polymaticaCommentHighlight: {
          plugin: createCommentHighlightPlugin(() => commentHighlightRef.current),
        },
        polymaticaChatPin: {
          plugin: createChatPinPlugin(),
        },
      },
      resolveFileUrl: resolveAssetUrl,
      uploadFile: async (file) => {
        if (!window.polymatica?.writeAsset) return '';
        const buf = new Uint8Array(await file.arrayBuffer());
        const rel = (await window.polymatica.writeAsset(file.name, buf)) as string | null;
        return rel ?? '';
      },
    },
    [canvasKey]
  );

  const caretEditorRef = useRef(editor);
  if (caretEditorRef.current !== editor) {
    caretEditorRef.current = editor;
    placedCaretRef.current = null;
  }

  /** Read the selection as a block id plus the text offset inside that block. */
  const readCaret = useCallback((): { id: string; offset: number } | null => {
    const view = editor.prosemirrorView;
    if (!view) return null;
    try {
      const info = getBlockInfoFromSelection(view.state);
      const id = String(info.bnBlock.node.attrs.id ?? '');
      if (!id) return null;
      // Tables and other non-text content have no character offset to restore.
      if (!info.isBlockContainer || !info.blockContent.node.isTextblock) {
        return { id, offset: 0 };
      }
      const start = info.blockContent.beforePos + 1;
      return { id, offset: Math.max(0, view.state.selection.head - start) };
    } catch {
      return null;
    }
  }, [editor]);

  useEffect(() => {
    if (!canvasHandleRef) return;
    canvasHandleRef.current = {
      activeCaret: readCaret,
      focusBlock: (blockId, placement = 'end') => {
        if (!editor.getBlock(blockId)) return false;
        editor.setTextCursorPosition(blockId, placement);
        editor.focus();
        return true;
      },
      focusBlockAt: (blockId, offset) => {
        const view = editor.prosemirrorView;
        if (!view || !editor.getBlock(blockId)) return false;
        try {
          editor.setTextCursorPosition(blockId, 'start');
          const start = view.state.selection.from;
          const end = view.state.doc.resolve(start).end();
          const pos = Math.min(start + Math.max(0, offset), end);
          if (pos !== start) {
            view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
          }
          editor.focus();
          return true;
        } catch {
          return false;
        }
      },
    };
    return () => {
      canvasHandleRef.current = null;
    };
  }, [canvasHandleRef, editor, readCaret]);

  const slashActions = useMemo<NoteSlashMenuActions>(
    () => ({
      onCreateSubpage: () => {
        const create = createSubpageRef.current;
        return create ? create() : Promise.resolve(null);
      },
    }),
    []
  );

  const getSlashItems = useMemo(
    () => async (query: string) => noteSlashMenuItems(editor, slashActions, query),
    [editor, slashActions]
  );

  const turnIntoSubpage = useMemo(
    () => async (blockId: string) => {
      const create = createSubpageRef.current;
      if (!create) return;
      const childId = await create();
      if (!childId) return;
      editor.updateBlock(blockId, {
        type: 'subpage',
        props: { noteId: childId, label: 'New note' },
      });
    },
    [editor]
  );

  const sideMenu = useMemo(
    () => (props: NoteSideMenuProps) => (
      <NoteSideMenu {...props} onTurnIntoSubpage={turnIntoSubpage} />
    ),
    [turnIntoSubpage]
  );

  // Keys that open or move inside the callout and toggle blocks run before
  // ProseMirror, so the custom block behavior wins over BlockNote's defaults.
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Enter and Backspace change the line structure without a beforeinput event,
      // so the caret has to be read here, before BlockNote applies the key.
      if (!event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
        try {
          inputCaretRef.current = readCaret();
        } catch {
          inputCaretRef.current = null;
        }
      }
      if (handleNoteBlockKey(event, editor)) return;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (noteBlockTypeAtCaret(editor) === 'codeBlock') return;
      if (!slashTypedInWord(editor, '')) return;
      event.preventDefault();
      event.stopPropagation();
      editor.insertInlineContent([{ type: 'text', text: '/', styles: {} }]);
    };
    node.addEventListener('keydown', onKeyDown, true);
    return () => node.removeEventListener('keydown', onKeyDown, true);
  }, [editor, readCaret]);

  // The input type separates a typing run from a paste, cut, or block change.
  // The caret is read before the change so undo can put it back.
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const onBeforeInput = (event: Event) => {
      const inputType = (event as InputEvent).inputType;
      inputKindRef.current =
        inputType === 'insertText' ||
        inputType === 'insertCompositionText' ||
        inputType === 'deleteContentBackward' ||
        inputType === 'deleteContentForward' ||
        inputType === 'deleteCompositionText'
          ? 'typing'
          : 'other';
      fromHistoryRef.current = inputType === 'historyUndo' || inputType === 'historyRedo';
      if (fromHistoryRef.current) {
        window.setTimeout(() => {
          fromHistoryRef.current = false;
        }, 0);
      }
      try {
        inputCaretRef.current = readCaret();
      } catch {
        inputCaretRef.current = null;
      }
    };
    node.addEventListener('beforeinput', onBeforeInput, true);
    return () => node.removeEventListener('beforeinput', onBeforeInput, true);
  }, [editor, readCaret]);

  // BlockNote serializes a copied partial selection as a block wrapper carrying a
  // `data-pm-slice` marker. Pasting that payload back through `pasteHTML` inserts
  // a fresh block below the caret instead of the copied text at the caret. For an
  // inline selection inside one text block, hand the paste path the inline HTML
  // so the text lands in place.
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const onClipboardWrite = (event: ClipboardEvent) => {
      const data = event.clipboardData;
      if (!data) return;
      const blockNoteHtml = data.getData('blocknote/html');
      if (!blockNoteHtml) return;
      const slice = /data-pm-slice="(\d+) (\d+)/.exec(blockNoteHtml);
      if (!slice) return;
      if (Number(slice[1]) === 0 || Number(slice[2]) === 0) return;
      // A selection that spans blocks keeps its block payload.
      const template = document.createElement('template');
      template.innerHTML = blockNoteHtml;
      if (template.content.querySelectorAll('.bn-block-content').length !== 1) return;
      const inline = data.getData('text/html') || data.getData('text/plain');
      if (!inline) return;
      data.setData('blocknote/html', inline);
    };
    // The listener is on the wrapper so it runs after BlockNote has written the
    // payload for this copy event. Cut carries the same payload.
    node.addEventListener('copy', onClipboardWrite);
    node.addEventListener('cut', onClipboardWrite);
    return () => {
      node.removeEventListener('copy', onClipboardWrite);
      node.removeEventListener('cut', onClipboardWrite);
    };
  }, []);

  // BlockNote's getSelectedText() concatenates block text without separators,
  // which hides line boundaries from a selection that spans list items. Join
  // blocks with newlines so the chat chip can still resolve a line range.
  const getSelectionText = () => {
    const view = editor.prosemirrorView;
    if (!view) return editor.getSelectedText();
    return view.state.doc.textBetween(view.state.selection.from, view.state.selection.to, '\n');
  };

  const sendSelectionToChat = () => {
    const send = onAddSelectionToChatRef.current;
    if (!send) return;
    const view = editor.prosemirrorView;
    const text = getSelectionText();
    if (!text.trim()) return;
    if (view && view.state.selection.from !== view.state.selection.to) {
      // Keep the passage painted after the chat takes focus.
      const { from, to } = view.state.selection;
      view.dispatch(view.state.tr.setMeta(CHAT_PIN_PLUGIN_KEY, { from, to }));
    }
    const latest = partialBlocksToNoteBlocks(
      editor.document as import('./noteBlockAdapter').BnPartialBlock[]
    );
    send({ text, blocks: latest });
  };
  const sendSelectionToChatRef = useRef(sendSelectionToChat);
  sendSelectionToChatRef.current = sendSelectionToChat;

  const startComment = () => {
    const callback = onStartCommentRef.current;
    if (!callback) return;
    const view = editor.prosemirrorView;
    if (!view) return;
    const anchor = commentAnchorFromSelection(view.state);
    if (!anchor) return;
    callback(anchor);
  };
  const startCommentRef = useRef(startComment);
  startCommentRef.current = startComment;

  // Comments are decorations, so a new comment or draft has to bump the editor
  // state before the highlight is painted. Skip the mount pass: the first
  // decorations call already reads the saved comments.
  const commentHighlightSignature = JSON.stringify({ comments, draftComment });
  const lastCommentHighlightSignatureRef = useRef(commentHighlightSignature);
  useLayoutEffect(() => {
    if (lastCommentHighlightSignatureRef.current === commentHighlightSignature) return;
    lastCommentHighlightSignatureRef.current = commentHighlightSignature;
    const view = editor.prosemirrorView;
    if (!view) return;
    view.dispatch(view.state.tr.setMeta(COMMENT_HIGHLIGHT_PLUGIN_KEY, true));
  }, [commentHighlightSignature, editor]);

  // A press in the body starts a new selection, so the sent passage no longer
  // needs its highlight. Presses on the formatting toolbar and side menu do not
  // clear it, so a pending Add to Chat click is not disturbed.
  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const clearChatPin = (event: Event) => {
      const view = editor.prosemirrorView;
      if (!view || !view.dom.contains(event.target as Node)) return;
      if (CHAT_PIN_PLUGIN_KEY.getState(view.state)) {
        view.dispatch(view.state.tr.setMeta(CHAT_PIN_PLUGIN_KEY, null));
      }
    };
    node.addEventListener('pointerdown', clearChatPin, true);
    return () => node.removeEventListener('pointerdown', clearChatPin, true);
  }, [editor]);

  const hasAddToChat = Boolean(onAddSelectionToChat);
  const hasComment = Boolean(onStartComment);
  const formattingToolbar = useMemo(
    () =>
      (props: FormattingToolbarProps) => (
        <FormattingToolbar {...props}>
          {getFormattingToolbarItems()}
          {hasAddToChat ? (
            <AddToChatToolbarButton onClick={() => sendSelectionToChatRef.current()} />
          ) : null}
          {hasComment ? (
            <CommentToolbarButton onClick={() => startCommentRef.current()} />
          ) : null}
        </FormattingToolbar>
      ),
    [hasAddToChat, hasComment]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.shiftKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l') return;
      if (!onAddSelectionToChatRef.current || !editor.isFocused()) return;
      const text = getSelectionText();
      if (!text.trim()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      sendSelectionToChatRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editor]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
      if (event.key.toLowerCase() !== 'm') return;
      if (!onStartCommentRef.current || !editor.isFocused()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      startCommentRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editor]);

  useLayoutEffect(() => {
    const fromEditor = partialBlocksToNoteBlocks(editor.document as import('./noteBlockAdapter').BnPartialBlock[]);
    const skipSync = preserveCaretOnceRef.current;
    if (skipSync) preserveCaretOnceRef.current = false;
    const restore = historyRevision !== historyRevisionRef.current;
    if (restore) historyRevisionRef.current = historyRevision;
    const reported = reportedBlocksRef.current;
    const ownStaleProp = reported.includes(noteBlocksSignature(blocks));
    if ((restore || (!skipSync && !ownStaleProp)) && !noteBlocksMatch(blocks, fromEditor)) {
      syncingRef.current = true;
      editor.replaceBlocks(editor.document, noteBlocksToPartialBlocks(blocks));
      syncingRef.current = false;
    }
    // Restoring the document maps the caret onto whatever block remains. Put it
    // back before paint so that wrong line does not flash.
    const pendingCaret = restore ? historyCaretRef?.current : null;
    if (pendingCaret && historyCaretRef) {
      const handle = canvasHandleRef?.current;
      const placed =
        pendingCaret.offset != null
          ? Boolean(handle?.focusBlockAt(pendingCaret.id, pendingCaret.offset))
          : Boolean(handle?.focusBlock(pendingCaret.id, pendingCaret.placement));
      if (placed) historyCaretRef.current = null;
    }
    if (!caretBlockId) {
      placedCaretRef.current = null;
      return;
    }
    const request = String(caretRequest);
    if (placedCaretRef.current === request) return;

    let cancelled = false;
    let frames = 0;
    const attempt = (settle: boolean) => {
      if (cancelled || placedCaretRef.current === request) return;
      const focused = placeCaretAtBlockStart(editor, caretBlockId);
      if (!settle) return;
      if (!focused && frames < 10) return;
      placedCaretRef.current = request;
      preserveCaretOnceRef.current = true;
      onCaretPlacedRef.current?.();
    };
    // Focusing during this layout pass loses to the title field, which still owns
    // the Enter key. Place the caret now, then again after paint when it can stick.
    attempt(false);
    let raf = 0;
    const tick = () => {
      if (cancelled || placedCaretRef.current === request) return;
      frames += 1;
      attempt(true);
      if (placedCaretRef.current === request || frames >= 10) return;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [blocks, editor, caretBlockId, caretRequest, historyRevision, canvasHandleRef, historyCaretRef]);

  // Canvas edits share the note history with the title and custom fields, so
  // one undo stack walks the whole editor.
  useEditorChange((_changedEditor, context) => {
    if (syncingRef.current) return;
    const next = renumberNumberedLists(
      partialBlocksToNoteBlocks(editor.document as import('./noteBlockAdapter').BnPartialBlock[])
    );
    if (noteBlocksMatch(blocksRef.current, next)) return;
    const fromHistory = fromHistoryRef.current;
    fromHistoryRef.current = false;
    const changes = context.getChanges();
    const structural = changes.some((change) => change.type !== 'update');
    const coalesceKey =
      !structural && inputKindRef.current === 'typing'
        ? `bn:${inputCaretRef.current?.id ?? 'body'}`
        : null;
    const caret = inputCaretRef.current;
    inputKindRef.current = 'other';
    inputCaretRef.current = null;
    if (!fromHistory) onHistoryRef.current?.(coalesceKey, caret);
    blocksRef.current = next;
    const signatures = reportedBlocksRef.current;
    signatures.push(noteBlocksSignature(next));
    if (signatures.length > 500) signatures.splice(0, signatures.length - 500);
    onUpdateBlocks(fileId, next, 'BlockNote canvas');
  }, editor);

  const suggestionItems = useSuggestionReview(editor, userName);
  const onSuggestionsChangeRef = useRef(onSuggestionsChange);
  onSuggestionsChangeRef.current = onSuggestionsChange;
  useLayoutEffect(() => {
    onSuggestionsChangeRef.current?.(suggestionItems);
  }, [suggestionItems]);

  return (
    <div
      ref={canvasRef}
      data-polymatica-blocknote="true"
      data-note-mode={mode}
      className="polymatica-blocknote bn-mantine bn-default-colors note-blocknote-canvas"
      onClick={(event) => {
        const highlight =
          event.target instanceof Element
            ? event.target.closest('.polymatica-comment-highlight')
            : null;
        const id = highlight?.getAttribute('data-comment-id');
        if (id && id !== DRAFT_COMMENT_ID) onOpenCommentRef.current?.(id);
      }}
    >
      <VaultNotesProvider notes={vaultNotes ?? []}>
        <BlockNoteView
          editor={editor}
          theme="light"
          sideMenu={false}
          formattingToolbar={false}
          slashMenu={false}
        >
          <SuggestionMenuController triggerCharacter="/" getItems={getSlashItems} />
          <SideMenuController sideMenu={sideMenu} />
          <FormattingToolbarController formattingToolbar={formattingToolbar} />
        </BlockNoteView>
      </VaultNotesProvider>
    </div>
  );
}