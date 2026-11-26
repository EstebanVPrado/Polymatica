import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Folder, FolderOpen, FolderPlus, Plus, RefreshCw, Search, X } from 'lucide-react';
import daedalusFresco from '../assets/daedalus-roman-fresco.jpg';
import { openFeedback } from '../feedback';
import type { ProjectSummary } from '@shared/types';

const fieldClassName =
  'h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50';

const primaryActionClassName =
  'flex min-h-10 w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-transparent bg-action px-2.5 text-sm font-medium text-action-foreground transition-colors hover:bg-action/80 disabled:opacity-50';

const outlineActionClassName =
  'flex min-h-10 w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50';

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
    <div className="auth-screen flex h-svh overflow-hidden bg-background text-foreground antialiased">
      <div className="app-drag-region absolute inset-x-0 top-0 z-30 h-10" />

      <aside className="app-drag-region relative hidden min-h-0 w-[60%] shrink-0 lg:block">
        <img
          src={daedalusFresco}
          alt="Daedalus fashioning wings in his workshop, in the manner of a Roman fresco"
          className="absolute inset-0 h-full w-full origin-center scale-110 object-cover object-[center_42%] brightness-[0.6]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-background/25" />

        <div className="absolute top-12 right-12 left-20 z-10 max-w-xl text-white xl:top-14">
          <p className="text-5xl font-semibold tracking-[-0.03em] text-balance drop-shadow-sm xl:text-6xl">
            Polymatica AI
          </p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 xl:text-base">
            Local-first workspace for notes, research, and AI
          </p>
        </div>

        <p className="absolute right-12 bottom-6 left-20 text-xs text-white/65">
          Daedalus fashioning the wings — Roman fresco
        </p>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="pt-12 pr-6 pl-20 sm:pr-8 lg:hidden">
          <p className="text-3xl font-semibold tracking-[-0.03em]">Polymatica AI</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Local-first workspace for notes, research, and AI
          </p>
        </div>
        <main className="app-no-drag flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="flex w-full max-w-sm max-h-[min(640px,calc(100svh-8rem))] flex-col">
            <div className="mb-6">
              <h1 className="text-xl font-normal tracking-tight">Open or create a workspace</h1>
            </div>

            {message ? (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {message}
              </p>
            ) : null}

            {mode === 'actions' ? (
              <div className="flex min-h-0 flex-1 flex-col gap-4">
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
                    className={outlineActionClassName}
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

                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Filter your workspaces"
                      className={`${fieldClassName} pl-8`}
                      disabled={busy}
                    />
                  </div>
                  <button
                    type="button"
                    title="Refresh"
                    disabled={busy}
                    onClick={() => void run(onRefresh)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  <h2 className="text-sm font-semibold text-foreground">Your workspaces</h2>
                  <ProjectList
                    projects={filtered}
                    total={projects.length}
                    busy={busy}
                    onOpen={(root) => void run(() => onOpenProject(root))}
                    onRemove={(root) => void run(() => onRemoveProject(root))}
                  />
                </div>
              </div>
            ) : (
              <form onSubmit={onCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="project-name" className="text-sm font-medium">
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
                  <span className="text-sm font-medium">Location</span>
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate rounded-md border border-input px-3 py-2 font-mono text-xs text-muted-foreground">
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
                      className="inline-flex h-9 shrink-0 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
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
                  className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Back
                </button>
              </form>
            )}
          </div>
        </main>
        <div className="app-no-drag flex shrink-0 justify-center px-6 pb-6">
          <button
            type="button"
            onClick={() => openFeedback()}
            className="cursor-pointer text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            Send feedback
          </button>
        </div>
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
      <p className="mt-1 px-1 py-2 text-sm text-muted-foreground">
        {total === 0 ? 'No workspaces yet.' : 'No matching workspaces.'}
      </p>
    );
  }
  return (
    <ul className="mt-1">
      {projects.map((project) => (
        <li key={project.id} className="group flex items-center gap-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(project.root)}
            className="app-no-drag flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50"
          >
            {project.emoji ? (
              <span
                className="flex h-4 w-4 shrink-0 items-center justify-center text-[15px] leading-none"
                aria-hidden
              >
                {project.emoji}
              </span>
            ) : (
              <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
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
            className="app-no-drag relative z-10 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-transparent transition-colors hover:bg-muted hover:text-foreground group-hover:text-muted-foreground group-focus-within:text-muted-foreground focus-visible:text-foreground disabled:opacity-50"
          >
            <X className="pointer-events-none h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}