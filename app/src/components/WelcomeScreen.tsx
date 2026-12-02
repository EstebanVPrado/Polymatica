import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Folder, FolderOpen, FolderPlus, Plus, RefreshCw, Search, X } from 'lucide-react';
import daedalusFresco from '../assets/daedalus-roman-fresco.jpg';
import { openFeedback } from '../feedback';
import type { ProjectSummary } from '@shared/types';

const fieldClassName =
  'liquid-glass-control h-9 w-full min-w-0 rounded-lg px-3 text-sm text-zinc-800 outline-none transition placeholder:text-zinc-400 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/15 disabled:opacity-50';

const primaryActionClassName =
  'flex min-h-10 w-full min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-600 px-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-default disabled:opacity-50';

const secondaryActionClassName =
  'liquid-glass-control flex min-h-10 w-full min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-white/90 disabled:cursor-default disabled:opacity-50';

const smallActionClassName =
  'liquid-glass-control inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-white/90 disabled:cursor-default disabled:opacity-50';

export function WelcomeScreen({
  projects,
  defaultDirectory,
  error,
  loading,
  onOpenProject,
  onCreateProject,
  onPickFolder,
  onChooseDirectory,
  onRefresh,
  onRemoveProject,
}: {
  projects: ProjectSummary[];
  defaultDirectory: string;
  error: string | null;
  loading?: boolean;
  onOpenProject: (root: string) => Promise<void>;
  onCreateProject: (name: string, directory: string) => Promise<void>;
  onPickFolder: () => Promise<void>;
  onChooseDirectory: () => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onRemoveProject: (root: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<'actions' | 'create'>('actions');
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [directory, setDirectory] = useState(defaultDirectory);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (defaultDirectory) setDirectory((current) => current || defaultDirectory);
  }, [defaultDirectory]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((project) =>
      `${project.name} ${project.displayPath}`.toLowerCase().includes(needle)
    );
  }, [projects, query]);

  const message = localError || error;
  const busy = pending || Boolean(loading);

  async function run(action: () => Promise<void>) {
    setLocalError(null);
    setPending(true);
    try {
      await action();
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : 'Something went wrong');
    } finally {
      setPending(false);
    }
  }

  function onCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError('Name this workspace');
      return;
    }
    if (!directory) {
      setLocalError('Choose a folder for the workspace');
      return;
    }
    void run(() => onCreateProject(trimmed, directory));
  }

  return (
    <div className="relative flex h-svh w-full overflow-hidden bg-transparent text-zinc-900 antialiased">
      {/* §2.4: the welcome screen floats on the same wallpaper, in the same glass. */}
      <div aria-hidden className="app-wallpaper" />
      <div className="app-drag-region absolute inset-x-2 top-2 z-30 h-10" />

      <div className="relative flex min-h-0 w-full gap-2 px-2 pt-2 pb-2">
        {/* Identity panel: the fresco behind one glass edge, like the side bar. */}
        <aside className="app-drag-region liquid-glass-panel relative hidden min-h-0 w-[60%] shrink-0 overflow-hidden rounded-2xl lg:block">
          <img
            src={daedalusFresco}
            alt="Daedalus fashioning wings in his workshop, in the manner of a Roman fresco"
            className="absolute inset-0 h-full w-full origin-center scale-110 object-cover object-[center_42%] brightness-[0.6]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-transparent" />
          {/* The panel's specular line paints under the image, so the edge is drawn again above it. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-white/30 ring-inset shadow-[inset_0_1px_0_var(--glass-highlight)]"
          />

          <div className="absolute top-12 right-12 left-20 z-10 max-w-xl text-white xl:top-14">
            <p className="text-5xl font-semibold tracking-[-0.03em] text-balance drop-shadow-sm xl:text-6xl">
              Polymatica
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 xl:text-base">
              Local-first workspace for notes, research, and AI
            </p>
          </div>

          <p className="absolute right-12 bottom-6 left-20 text-xs text-white/65">
            Daedalus fashioning the wings — Roman fresco
          </p>
        </aside>

        <main className="liquid-glass-panel liquid-glass-panel--readable flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          {/* First row is the drag band, like the canvas tab strip (§2.4). */}
          <div className="liquid-glass-chrome h-10 shrink-0" />

          <div className="app-no-drag flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="flex flex-1 px-5 py-8 sm:px-8">
              <div className="m-auto flex w-full max-w-sm flex-col">
                <div className="mb-6 lg:hidden">
                  <p className="text-2xl font-semibold tracking-[-0.02em]">Polymatica</p>
                  <p className="mt-1 max-w-sm text-sm leading-relaxed text-zinc-500">
                    Local-first workspace for notes, research, and AI
                  </p>
                </div>
                <h1 className="mb-6 text-xl font-semibold tracking-tight text-zinc-900">
                  Open or create a workspace
                </h1>

                {message ? (
                  <p
                    role="alert"
                    className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                  >
                    {message}
                  </p>
                ) : null}

                {mode === 'actions' ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex shrink-0 flex-col gap-2">
                      <button
                        type="button"
                        className={primaryActionClassName}
                        disabled={busy}
                        onClick={() => void run(onPickFolder)}
                      >
                        <FolderOpen className="h-4 w-4 shrink-0" />
                        Open an existing workspace
                      </button>
                      <button
                        type="button"
                        className={secondaryActionClassName}
                        disabled={busy}
                        onClick={() => {
                          setLocalError(null);
                          setDirectory((current) => current || defaultDirectory);
                          setMode('create');
                        }}
                      >
                        <Plus className="h-4 w-4 shrink-0" />
                        Create a new workspace
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                        <input
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                          placeholder="Filter your workspaces"
                          className={`${fieldClassName} pl-9`}
                          disabled={busy}
                        />
                      </div>
                      <button
                        type="button"
                        title="Refresh"
                        aria-label="Refresh workspaces"
                        disabled={busy}
                        onClick={() => void run(onRefresh)}
                        className="liquid-glass-control flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/90 hover:text-zinc-800 disabled:cursor-default disabled:opacity-50"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h2 className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
                        Your workspaces
                      </h2>
                      {/* Fixed height: filtering must not re-centre the column (see §2.1). */}
                      <div className="h-[11rem] overflow-y-auto pr-0.5">
                        <ProjectList
                          projects={filtered}
                          total={projects.length}
                          busy={busy}
                          onOpen={(root) => void run(() => onOpenProject(root))}
                          onRemove={(root) => void run(() => onRemoveProject(root))}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={onCreate} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="project-name" className="text-[13px] font-medium text-zinc-700">
                        Name
                      </label>
                      <input
                        id="project-name"
                        value={name}
                        autoFocus
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Research notes"
                        className={fieldClassName}
                        disabled={busy}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[13px] font-medium text-zinc-700">Location</span>
                      <div className="flex items-center gap-2">
                        <p className="liquid-glass-control flex h-9 min-w-0 flex-1 items-center truncate rounded-lg px-3 font-mono text-xs text-zinc-500">
                          {directory || 'Choose a folder'}
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              const next = await onChooseDirectory();
                              if (next) setDirectory(next);
                            })
                          }
                          className={smallActionClassName}
                        >
                          Choose
                        </button>
                      </div>
                    </div>

                    <button type="submit" className={primaryActionClassName} disabled={busy}>
                      <FolderPlus className="h-4 w-4 shrink-0" />
                      {pending ? 'Creating…' : 'Create workspace'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        setMode('actions');
                      }}
                      className="text-sm font-medium text-zinc-500 underline-offset-4 hover:text-zinc-800 hover:underline"
                    >
                      Back
                    </button>
                  </form>
                )}
              </div>
            </div>
            <div className="flex shrink-0 justify-center px-6 pb-5">
              <button
                type="button"
                onClick={() => openFeedback()}
                className="cursor-pointer text-sm text-zinc-500 hover:text-zinc-800 hover:underline"
              >
                Send feedback
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function ProjectList({
  projects,
  total,
  busy,
  onOpen,
  onRemove,
}: {
  projects: ProjectSummary[];
  total: number;
  busy: boolean;
  onOpen: (root: string) => void;
  onRemove: (root: string) => void;
}) {
  if (projects.length === 0) {
    return (
      <p className="rounded-xl border border-white/60 px-3 py-3 text-[13px] text-zinc-400">
        {total === 0 ? 'No workspaces yet.' : 'No matching workspaces.'}
      </p>
    );
  }

  return (
    <ul className="overflow-hidden rounded-xl border border-white/60 divide-y divide-white/50">
      {projects.map((project) => (
        <li key={project.id} className="group flex items-center gap-0.5 pr-0.5 pl-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(project.root)}
            className="app-no-drag flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] text-zinc-700 transition-colors hover:bg-white/70 disabled:cursor-default disabled:opacity-50"
          >
            {project.emoji ? (
              <span
                aria-hidden
                className="flex h-4 w-4 shrink-0 items-center justify-center text-[15px] leading-none"
              >
                {project.emoji}
              </span>
            ) : (
              <Folder className="h-4 w-4 shrink-0 text-zinc-400" />
            )}
            <span className="min-w-0 truncate font-medium">{project.name}</span>
          </button>
          <button
            type="button"
            title={`Remove ${project.name} from list`}
            aria-label={`Remove ${project.name} from list`}
            disabled={busy}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onRemove(project.root);
            }}
            className="app-no-drag relative z-10 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 opacity-0 transition-colors group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 disabled:opacity-40"
          >
            <X className="pointer-events-none h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

