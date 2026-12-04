import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FilePreview, WorkspaceFile } from '@shared/types';
import { rememberFileViewPosition, savedFileViewPosition } from '../fileViewScroll';
import { AddToChatButton } from './AddToChatButton';
import { FavoriteButton } from './FavoriteButton';

export const ProjectFilePreview: React.FC<{
  file: WorkspaceFile;
  viewKey: string;
  /** Opens a new chat beside this file with the file attached (§3.5). */
  onAddToChat?: () => void;
  /** Whether this library file is a favorite (§3.0). */
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}> = ({ file, viewKey, onAddToChat, isFavorite = false, onToggleFavorite }) => {
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  /** The offset this tab must return to, until the content is tall enough. */
  const restoreRef = useRef<number | null>(null);
  const restoringRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    void window.polymatica.previewFile(file.id).then((next) => {
      if (!cancelled) setPreview(next);
    });
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  function applyRestore() {
    const el = scrollerRef.current;
    const top = restoreRef.current;
    if (!el || top == null) return;
    // An image adds its height only once it loads. Wait until there is room.
    if (top > 0 && el.scrollHeight - el.clientHeight < top - 1) return;
    restoreRef.current = null;
    if (Math.abs(el.scrollTop - top) < 1) return;
    restoringRef.current = true;
    el.scrollTop = top;
    requestAnimationFrame(() => {
      restoringRef.current = false;
    });
  }

  /** §3.4: this tab starts where it left off, or where the file last was. */
  useLayoutEffect(() => {
    const saved = savedFileViewPosition(viewKey, file.id);
    restoreRef.current = saved?.kind === 'offset' ? saved.top : null;
    applyRestore();
    return () => {
      const el = scrollerRef.current;
      if (el) rememberFileViewPosition(viewKey, file.id, { kind: 'offset', top: el.scrollTop });
    };
  }, [viewKey, file.id]);

  // Preview content changes the scroll height, so restore after it renders.
  useLayoutEffect(() => {
    applyRestore();
  }, [preview]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || restoringRef.current) return;
    restoreRef.current = null;
    rememberFileViewPosition(viewKey, file.id, { kind: 'offset', top: el.scrollTop });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-transparent">
      <div className="liquid-glass-chrome flex items-center justify-between gap-3 px-4 py-1.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-900">{file.name}</div>
          <div className="truncate text-[11px] text-zinc-400" title={file.localPath}>
            {file.localPath}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleFavorite ? (
            <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} surface="glass" />
          ) : null}
          {onAddToChat ? <AddToChatButton onClick={onAddToChat} /> : null}
        </div>
      </div>
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-auto px-6 py-5"
      >
        {preview?.kind === 'image' && preview.dataUrl && (
          <img
            src={preview.dataUrl}
            alt={file.name}
            onLoad={applyRestore}
            className="max-w-full rounded-lg border border-white/70"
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
