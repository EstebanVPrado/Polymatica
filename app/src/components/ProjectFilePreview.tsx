import React, { useEffect, useState } from 'react';
import type { FilePreview, WorkspaceFile } from '@shared/types';

export const ProjectFilePreview: React.FC<{ file: WorkspaceFile }> = ({ file }) => {
  const [preview, setPreview] = useState<FilePreview | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    void window.daedalus.previewFile(file.id).then((next) => {
      if (!cancelled) setPreview(next);
    });
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-6 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-900">{file.name}</div>
          <div className="truncate text-[11px] text-zinc-400" title={file.localPath}>
            {file.localPath}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void window.daedalus.revealFile(file.id)}
          className="shrink-0 rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] text-zinc-700 hover:bg-zinc-50 cursor-pointer"
        >
          Show in Finder
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-6 py-5">
        {preview?.kind === 'image' && preview.dataUrl && (
          <img
            src={preview.dataUrl}
            alt={file.name}
            className="max-w-full rounded-lg border border-zinc-200"
          />
        )}
        {preview?.kind === 'text' && (
          <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-zinc-800">
            {preview.text}
          </pre>
        )}
        {preview?.kind === 'none' && (
          <p className="text-sm text-zinc-500">
            This file is stored in the project folder. Open it in Finder to view it with another app.
          </p>
        )}
      </div>
    </div>
  );
};
