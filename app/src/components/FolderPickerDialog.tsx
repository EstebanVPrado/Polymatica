import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus } from 'lucide-react';
import { FILES_FOLDER, relativePathOf, type WorkspaceFile } from '@shared/types';

interface FolderNode {
  rel: string;
  name: string;
  children: FolderNode[];
}

/** The Files library as a forest. Notes, chats, and files are left out. */
function buildFolderForest(files: WorkspaceFile[]): FolderNode[] {
  const folders = files.filter(
    (file) => file.type === 'folder' && relativePathOf(file).startsWith(`${FILES_FOLDER}/`)
  );
  const byParent = new Map<string, WorkspaceFile[]>();
  for (const folder of folders) {
    const siblings = byParent.get(folder.folder) ?? [];
    siblings.push(folder);
    byParent.set(folder.folder, siblings);
  }
  const toNode = (file: WorkspaceFile): FolderNode => ({
    rel: relativePathOf(file),
    name: file.name,
    children: (byParent.get(relativePathOf(file)) ?? [])
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
      .map(toNode),
  });
  return (byParent.get(FILES_FOLDER) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    .map(toNode);
}

/** "New Folder 1", then "New Folder 2", the same names the sidebar uses. */
function nextFolderName(files: WorkspaceFile[], parent: string): string {
  const taken = new Set(files.filter((file) => file.folder === parent).map((file) => file.name));
  let index = 1;
  let name = `New Folder ${index}`;
  while (taken.has(name)) {
    index += 1;
    name = `New Folder ${index}`;
  }
  return name;
}

/**
 * Choose a folder in the Files library.
 *
 * The dialog is the tree the document card needs without the sidebar's menus,
 * drag handles, and rename fields: chevrons open a branch, a row picks the
 * folder, and **New folder** makes one under the current pick. Only folders
 * under `files/` are offered; the main process checks the same rule again.
 */
export const FolderPickerDialog: React.FC<{
  title: string;
  description?: string;
  files: WorkspaceFile[];
  confirmLabel: string;
  onCancel: () => void;
  onChoose: (folder: string) => void;
  onCreateFolder?: (name: string, parent: string) => Promise<string | null>;
}> = ({ title, description, files, confirmLabel, onCancel, onChoose, onCreateFolder }) => {
  const forest = useMemo(() => buildFolderForest(files), [files]);
  const [selected, setSelected] = useState<string>(FILES_FOLDER);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [creatingBusy, setCreatingBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const toggle = (rel: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      return next;
    });
  };

  const beginNewFolder = () => {
    setDraftName(nextFolderName(files, selected));
    setError(null);
    setCreating(true);
  };

  const createFolder = async () => {
    if (!onCreateFolder || creatingBusy) return;
    const parent = selected;
    const name = draftName.trim() || nextFolderName(files, parent);
    setCreatingBusy(true);
    setError(null);
    try {
      const id = await onCreateFolder(name, parent);
      if (id) {
        setSelected(`${parent}/${name}`);
        setExpanded((current) => new Set(current).add(parent));
        setCreating(false);
      } else {
        setError('Could not create that folder.');
      }
    } finally {
      setCreatingBusy(false);
    }
  };

  const renderNode = (node: FolderNode, depth: number): React.ReactNode => {
    const open = expanded.has(node.rel);
    const isSelected = selected === node.rel;
    return (
      <div key={node.rel}>
        <div
          className={`flex items-center gap-0.5 rounded-md pr-1 text-[13px] ${
            isSelected ? 'bg-indigo-50 text-indigo-900 ring-1 ring-indigo-300' : 'text-zinc-700'
          }`}
          style={{ paddingLeft: `${4 + depth * 14}px` }}
        >
          {node.children.length > 0 ? (
            <button
              type="button"
              onClick={() => toggle(node.rel)}
              aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
              className="flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-zinc-700"
            >
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <button
            type="button"
            onClick={() => setSelected(node.rel)}
            aria-pressed={isSelected}
            className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
          >
            {open ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            )}
            <span className="truncate">{node.name}</span>
            {isSelected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-indigo-600" />}
          </button>
        </div>
        {open && node.children.length > 0 && (
          <div className="space-y-px">{node.children.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  return createPortal(
    <div className="app-no-drag fixed inset-0 z-[95]">
      <button
        type="button"
        aria-label="Close the folder picker"
        className="absolute inset-0 cursor-default bg-black/45"
        onClick={onCancel}
      />
      <div className="pointer-events-none relative flex h-full items-center justify-center p-6">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="folder-picker-title"
          tabIndex={-1}
          autoFocus
          className="pointer-events-auto w-full max-w-md rounded-xl bg-white p-5 shadow-[0_24px_80px_rgba(0,0,0,0.32),0_0_0_1px_rgba(0,0,0,0.08)] focus:outline-none"
        >
          <h2 id="folder-picker-title" className="text-base font-semibold text-zinc-900">
            {title}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {description ?? 'Choose a folder in Files. The PDF is saved there.'}
          </p>

          <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-zinc-200 p-1">
            <div
              className={`flex items-center gap-1.5 rounded-md px-2 text-[13px] ${
                selected === FILES_FOLDER
                  ? 'bg-indigo-50 text-indigo-900 ring-1 ring-indigo-300'
                  : 'text-zinc-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelected(FILES_FOLDER)}
                aria-pressed={selected === FILES_FOLDER}
                className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <span className="truncate">Files</span>
                {selected === FILES_FOLDER && (
                  <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-indigo-600" />
                )}
              </button>
            </div>
            <div className="space-y-px">{forest.map((node) => renderNode(node, 1))}</div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[11px] text-zinc-500" title={selected}>
              Saves to <span className="font-mono">{selected}/</span>
            </span>
            {onCreateFolder && !creating && (
              <button
                type="button"
                onClick={beginNewFolder}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
              >
                <FolderPlus className="h-3 w-3 text-indigo-600" />
                New folder
              </button>
            )}
          </div>

          {creating && (
            <div className="mt-2 flex items-center gap-2">
              <input
                autoFocus
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void createFolder();
                  } else if (event.key === 'Escape') {
                    event.stopPropagation();
                    setCreating(false);
                  }
                }}
                aria-label="New folder name"
                spellCheck={false}
                autoComplete="off"
                className="h-9 min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={creatingBusy}
                onClick={() => void createFolder()}
                className="h-9 shrink-0 cursor-pointer rounded-md bg-zinc-900 px-3 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40"
              >
                {creatingBusy ? 'Creating…' : 'Create'}
              </button>
              <button
                type="button"
                disabled={creatingBusy}
                onClick={() => setCreating(false)}
                className="h-9 shrink-0 cursor-pointer rounded-md px-2 text-sm text-zinc-600 hover:bg-zinc-100 disabled:cursor-default disabled:opacity-40"
              >
                Cancel
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-2 text-[11px] text-rose-600">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => onChoose(selected)}
              className="cursor-pointer rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

