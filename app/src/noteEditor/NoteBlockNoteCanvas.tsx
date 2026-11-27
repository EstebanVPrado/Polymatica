import React, { useEffect, useMemo, useRef } from 'react';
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
};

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
}: NoteBlockNoteCanvasProps) {
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const syncingRef = useRef(false);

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

  useEffect(() => {
    const fromEditor = partialBlocksToNoteBlocks(editor.document as import('./noteBlockAdapter').BnPartialBlock[]);
    if (noteBlocksMatch(blocks, fromEditor)) return;
    syncingRef.current = true;
    editor.replaceBlocks(editor.document, noteBlocksToPartialBlocks(blocks));
    syncingRef.current = false;
  }, [blocks, editor]);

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
      <BlockNoteView editor={editor} theme="light" sideMenu={true} formattingToolbar={true} slashMenu={true} />
    </div>
  );
}