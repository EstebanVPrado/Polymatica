import React from 'react';
import { WorkspaceFile } from '../mockData';

interface EnvFileEditorProps {
  file: WorkspaceFile;
  onUpdateText: (fileId: string, content: string) => void;
}

export const EnvFileEditor: React.FC<EnvFileEditorProps> = ({ file, onUpdateText }) => {
  const description =
    file.type === 'settings' ? (
      <>
        Workspace preferences for this vault. Values stay in{' '}
        <span className="font-mono">.daedalus/.settings</span> on this machine.
      </>
    ) : file.type === 'workspace' ? (
      <>
        Workspace name and emoji. Stored in{' '}
        <span className="font-mono">.daedalus/workspace.json</span> on this machine.
      </>
    ) : (
      <>
        Secrets for this vault. Values stay in <span className="font-mono">.daedalus/.env</span> on
        this machine.
      </>
    );
  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="shrink-0 border-b border-zinc-200 px-8 py-5">
        <div className="truncate font-mono text-[11px] text-zinc-400">{file.localPath}</div>
        <h1 className="mt-1 font-mono text-lg font-medium text-zinc-900">{file.name}</h1>
        <p className="mt-1 text-xs text-zinc-500">{description}</p>
      </div>
      <textarea
        value={file.textContent ?? ''}
        onChange={(event) => onUpdateText(file.id, event.target.value)}
        spellCheck={false}
        aria-label={`.daedalus/${file.name}`}
        className="min-h-0 flex-1 resize-none bg-zinc-50 px-8 py-6 font-mono text-[13px] leading-6 text-zinc-800 focus:outline-none"
      />
    </div>
  );
};
