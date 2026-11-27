import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useCreateBlockNote, useEditorChange } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import '@blocknote/core/fonts/inter.css';
import type { NoteBlock, WorkspaceFile } from '@shared/types';
import { noteBlocksMatch } from '@shared/markdown';
import { renumberNumberedLists } from '@shared/noteBlockTree';
import {
  noteBlocksToPartialBlocks,
  partialBlocksToNoteBlocks,
} from './noteBlockAdapter';
import { VaultNotesProvider } from './PolymaticaLegacyBlock';
import {
  polymaticaBlockNoteSchema,
  setPolymaticaLegacyActions,
} from './polymaticaBlockNoteSchema';

export type NoteBlockNoteCanvasProps = {
  fileId: string;
  blocks: NoteBlock[];
  onUpdateBlocks: (fileId: string, blocks: NoteBlock[], reason: string) => void;
  onChatWithPaper?: (block: NoteBlock) => void;
  onSaveClaimFromPaper?: (block: NoteBlock) => void;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat' | 'file') => void;
  onCreateChildPage?: (parentFileId: string, title: string) => Promise<string | null>;
  vaultNotes?: WorkspaceFile[];
  parentFileId: string;
  /** Set when Enter in the title should move the caret. The value is the block to prefer. */
  caretBlockId?: string | null;
  /** Increments on each Enter in the title so a repeated press places the caret again. */
  caretRequest?: number;
  /** The caret is in the body. The title can stop holding this request. */
  onCaretPlaced?: () => void;
};

type CaretEditor = {
  focus: () => void;
  prosemirrorView: { dom: Element; focus: () => void; hasFocus: () => boolean } | null | undefined;
  setTextCursorPosition: (blockId: string, placement?: 'start' | 'end') => void;
  getTextCursorPosition: () => { block: { id: string } };
  forEachBlock: (callback: (block: { id: string }) => boolean) => void;
};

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
  if (!window.daedalus?.readAsset) return url;
  try {
    const bytes = (await window.daedalus.readAsset(url)) as Uint8Array;
    const blob = new Blob([bytes]);
    return URL.createObjectURL(blob);
  } catch {
    return url;
  }
}

export function NoteBlockNoteCanvas({
  fileId,
  blocks,
  onUpdateBlocks,
  onChatWithPaper,
  onSaveClaimFromPaper,
  onOpenLinkedFile,
  onCreateChildPage,
  vaultNotes,
  parentFileId,
  caretBlockId = null,
  caretRequest = 0,
  onCaretPlaced,
}: NoteBlockNoteCanvasProps) {
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const syncingRef = useRef(false);
  const placedCaretRef = useRef<string | null>(null);
  const preserveCaretOnceRef = useRef(false);
  const onCaretPlacedRef = useRef(onCaretPlaced);
  onCaretPlacedRef.current = onCaretPlaced;

  const initialContent = useMemo(() => noteBlocksToPartialBlocks(blocks), [fileId]);

  useEffect(() => {
    setPolymaticaLegacyActions({
      onChatWithPaper,
      onSaveClaimFromPaper,
      onOpenLinkedFile,
      vaultNotes,
      onCreateChildPage: onCreateChildPage
        ? (title) => onCreateChildPage(parentFileId, title)
        : undefined,
    });
  }, [
    onChatWithPaper,
    onSaveClaimFromPaper,
    onOpenLinkedFile,
  onCreateChildPage,
    vaultNotes,
    parentFileId,
  ]);

  const editor = useCreateBlockNote(
    {
      schema: polymaticaBlockNoteSchema,
      initialContent: initialContent as never,
      trailingBlock: true,
      resolveFileUrl: resolveAssetUrl,
      uploadFile: async (file) => {
        if (!window.daedalus?.writeAsset) return '';
        const buf = new Uint8Array(await file.arrayBuffer());
        const rel = (await window.daedalus.writeAsset(file.name, buf)) as string | null;
        return rel ?? '';
      },
    },
    [fileId]
  );

  const caretEditorRef = useRef(editor);
  if (caretEditorRef.current !== editor) {
    caretEditorRef.current = editor;
    placedCaretRef.current = null;
  }

  useLayoutEffect(() => {
    const fromEditor = partialBlocksToNoteBlocks(editor.document as import('./noteBlockAdapter').BnPartialBlock[]);
    const skipSync = preserveCaretOnceRef.current;
    if (skipSync) preserveCaretOnceRef.current = false;
    if (!skipSync && !noteBlocksMatch(blocks, fromEditor)) {
      syncingRef.current = true;
      editor.replaceBlocks(editor.document, noteBlocksToPartialBlocks(blocks));
      syncingRef.current = false;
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
  }, [blocks, editor, caretBlockId, caretRequest]);

  useEditorChange(() => {
    if (syncingRef.current) return;
    const next = renumberNumberedLists(
      partialBlocksToNoteBlocks(editor.document as import('./noteBlockAdapter').BnPartialBlock[])
    );
    if (noteBlocksMatch(blocksRef.current, next)) return;
    blocksRef.current = next;
    onUpdateBlocks(fileId, next, 'BlockNote canvas');
  }, editor);

  return (
    <div
      data-polymatica-blocknote="true"
      className="polymatica-blocknote bn-mantine bn-default-colors note-blocknote-canvas"
    >
      <VaultNotesProvider notes={vaultNotes ?? []}>
        <BlockNoteView editor={editor} theme="light" sideMenu={true} formattingToolbar={true} slashMenu={true} />
      </VaultNotesProvider>
    </div>
  );
}