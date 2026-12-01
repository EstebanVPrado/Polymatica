import React, { useRef, useState } from 'react';
import { Check, ChevronDown, Folder, GripVertical, Plus } from 'lucide-react';
import type { UserProject } from '@shared/types';

export const ProjectSwitcher: React.FC<{
  projects: UserProject[];
  order: string[];
  active: string | null;
  onSelect: (folder: string | null) => void;
  onReorder: (order: string[]) => void;
  onCreate: (name: string, emoji?: string) => Promise<UserProject | null>;
  onOpenHome: (folder: string) => void;
}> = ({ projects, order, active, onSelect, onReorder, onCreate, onOpenHome }) => {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('');
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const byFolder = new Map(projects.map((project) => [project.folder, project]));
  const ordered = order
    .map((folder) => byFolder.get(folder))
    .filter((project): project is UserProject => Boolean(project));
  for (const project of projects) {
    if (!order.includes(project.folder)) ordered.push(project);
  }

  const activeProject = active ? byFolder.get(active) : null;
  const label = activeProject?.name ?? 'All';
  const mark = activeProject ? (
    <ProjectMark emoji={activeProject.emoji} />
  ) : (
    <AllMark />
  );

  const close = () => {
    setOpen(false);
    setCreating(false);
    setDraftName('');
    setDraftEmoji('');
  };

  const submitCreate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    const created = await onCreate(name, draftEmoji.trim() || undefined);
    if (!created) return;
    onSelect(created.folder);
    onOpenHome(created.folder);
    close();
  };

  const reorder = (from: string, to: string) => {
    if (from === to) return;
    const next = [...order];
    for (const folder of projects.map((p) => p.folder)) {
      if (!next.includes(folder)) next.push(folder);
    }
    const fromIndex = next.indexOf(from);
    const toIndex = next.indexOf(to);
    if (fromIndex < 0 || toIndex < 0) return;
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, from);
    onReorder(next);
  };

  return (
    <div ref={rootRef} className="relative px-2.5 pb-1.5">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="liquid-glass-control group flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-all hover:bg-white/90"
      >
        {mark}
        <span
          className="min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-800"
          onDoubleClick={(event) => {
            event.stopPropagation();
            if (active) onOpenHome(active);
          }}
        >
          {label}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-2.5 right-2.5 top-full z-40 mt-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg text-[11px]">
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              close();
            }}
            className="w-full flex cursor-pointer items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-100 text-left"
          >
            <AllMark />
            <span className="flex-1 truncate">All</span>
            {active === null && <Check className="w-3 h-3 text-zinc-500" />}
          </button>
          {ordered.map((project) => {
            const selected = project.folder === active;
            const isDrop = dragOver === project.folder;
            return (
              <div
                key={project.folder}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(project.folder);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = dragging ?? event.dataTransfer.getData('text/plain');
                  if (from) reorder(from, project.folder);
                  setDragging(null);
                  setDragOver(null);
                }}
                className={`flex items-center gap-1 rounded-md ${isDrop ? 'bg-indigo-50' : ''}`}
              >
                <button
                  type="button"
                  draggable
                  onDragStart={() => setDragging(project.folder)}
                  onDragEnd={() => {
                    setDragging(null);
                    setDragOver(null);
                  }}
                  className="p-1 text-zinc-300 hover:text-zinc-500 cursor-pointer active:cursor-grabbing"
                  aria-label="Drag to reorder"
                >
                  <GripVertical className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(project.folder);
                    onOpenHome(project.folder);
                    close();
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-1 py-1.5 rounded-md hover:bg-zinc-100 text-left"
                >
                  <ProjectMark emoji={project.emoji} />
                  <span className="flex-1 truncate">{project.name}</span>
                  {selected && <Check className="w-3 h-3 text-zinc-500" />}
                </button>
              </div>
            );
          })}
          <div className="my-1 border-t border-zinc-100" />
          {creating ? (
            <form onSubmit={(event) => void submitCreate(event)} className="space-y-1.5 p-1">
              <CreateFormRow className="flex items-center gap-2">
                <input
                  value={draftEmoji}
                  onChange={(event) => setDraftEmoji(event.target.value)}
                  placeholder="📁"
                  maxLength={4}
                  className="w-10 rounded-md border border-zinc-200 px-1 py-1 text-center text-[13px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  aria-label="Emoji"
                />
                <input
                  autoFocus
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  placeholder="Project name"
                  className="min-w-0 flex-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </CreateFormRow>
              <div className="flex gap-1">
                <button
                  type="submit"
                  className="flex-1 rounded-md bg-zinc-900 px-2 py-1 text-[10px] font-medium text-white cursor-pointer"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-md px-2 py-1 text-[10px] text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full flex cursor-pointer items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-100 text-left text-zinc-700"
            >
              <Plus className="w-3 h-3 text-zinc-500" />
              <span>New project</span>
            </button>
          )}
        </div>
      )}
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 cursor-default"
          onClick={close}
        />
      )}
    </div>
  );
};

function CreateFormRow({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}

/** ∞ on the switcher button and on the All row. */
function AllMark() {
  return (
    <span
      className="flex h-4 w-4 shrink-0 items-center justify-center text-[13px] leading-none"
      aria-hidden
    >
      ∞
    </span>
  );
}

/** Emoji, or a folder when the project has none. A blank emoji counts as none. */
function ProjectMark({ emoji }: { emoji?: string }) {
  const glyph = emoji?.trim();
  if (glyph) {
    return (
      <span
        className="flex h-4 w-4 shrink-0 items-center justify-center text-[15px] leading-none"
        aria-hidden
      >
        {glyph}
      </span>
    );
  }
  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden>
      <Folder className="h-3.5 w-3.5 text-indigo-500" />
    </span>
  );
}