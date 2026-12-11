import React, { useLayoutEffect, useRef } from 'react';
import { WorkspaceFile } from '@shared/types';
import { rememberFileViewPosition, savedFileViewPosition } from '../fileViewScroll';

interface EnvFileEditorProps {
  file: WorkspaceFile;
  /** Tab identity, so the left and right panes can hold this file apart. */
  viewKey: string;
  onUpdateText: (fileId: string, content: string) => void;
}

export const EnvFileEditor: React.FC<EnvFileEditorProps> = ({ file, viewKey, onUpdateText }) => {
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  /** The offset this tab must return to, until the text gives the field room. */
  const restoreRef = useRef<number | null>(null);
  const restoringRef = useRef(false);

  /** §3.4: this tab starts where it left off, or where the file last was. */
  useLayoutEffect(() => {
    const saved = savedFileViewPosition(viewKey, file.id);
    restoreRef.current = saved?.kind === 'offset' ? saved.top : null;
    return () => {
      const field = fieldRef.current;
      if (field && restoreRef.current === null) {
        rememberFileViewPosition(viewKey, file.id, { kind: 'offset', top: field.scrollTop });
      }
    };
  }, [viewKey, file.id]);

  // The text arrives with the file, so restore once the field is tall enough.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    const top = restoreRef.current;
    if (!field || top == null) return;
    if (top > 0 && field.scrollHeight - field.clientHeight < top - 1) return;
    restoreRef.current = null;
    if (Math.abs(field.scrollTop - top) < 1) return;
    restoringRef.current = true;
    field.scrollTop = top;
    requestAnimationFrame(() => {
      restoringRef.current = false;
    });
  });

  const handleScroll = () => {
    const field = fieldRef.current;
    if (!field || restoringRef.current) return;
    restoreRef.current = null;
    rememberFileViewPosition(viewKey, file.id, { kind: 'offset', top: field.scrollTop });
  };

  const description =
    file.type === 'workspace' ? (
      <>
        Workspace name, user name, emoji, and preferences. Stored in{' '}
        <span className="font-mono">.polymatica/workspace.json</span> on this machine.
      </>
    ) : (
      <>
        Secrets for this vault. Values stay in <span className="font-mono">.polymatica/.env</span> on
        this machine.
      </>
    );
  return (
    <div className="flex h-full min-h-0 flex-col bg-transparent">
      <div className="liquid-glass-chrome shrink-0 px-4 py-5">
        <div className="truncate font-mono text-[11px] text-zinc-400">{file.localPath}</div>
        <h1 className="mt-1 font-mono text-lg font-medium text-zinc-900">{file.name}</h1>
        <p className="mt-1 text-xs text-zinc-500">{description}</p>
      </div>
      <textarea
        ref={fieldRef}
        onScroll={handleScroll}
        value={file.textContent ?? ''}
        onChange={(event) => onUpdateText(file.id, event.target.value)}
        spellCheck={false}
        aria-label={`.polymatica/${file.name}`}
        className="min-h-0 flex-1 resize-none bg-transparent px-4 py-6 font-mono text-[13px] leading-6 text-zinc-800 focus:outline-none"
      />
    </div>
  );
};
