import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Folder, FolderOpen, LogOut, Plus, Smile } from 'lucide-react';
import {
  parseWorkspaceMetadata,
  type ProjectSummary,
  type WorkspaceMetadata,
} from '@shared/types';
import { AnchoredEmojiPicker } from '../EmojiPicker';
import {
  ERROR_BANNER_CLASS,
  PRIMARY_BUTTON_CLASS,
  QUIET_BUTTON_CLASS,
  SolidDialog,
} from '../solidChrome';
import { projectAsWorkspace, WorkspaceMark } from './sidebarActions';

type WorkspaceAddMode = 'choose' | 'open' | 'create';

export const UserNameDropdown: React.FC<{
  onLogout?: () => void;
  metadataJson?: string;
  onUpdateMetadata?: (json: string) => void;
  onCommitMetadata?: (metadata: WorkspaceMetadata) => void;
}> = ({ onLogout, metadataJson }) => {
  const [open, setOpen] = useState(false);
  const [addMode, setAddMode] = useState<WorkspaceAddMode | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('');
  const [draftDirectory, setDraftDirectory] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [knownProjects, setKnownProjects] = useState<ProjectSummary[]>([]);
  const [activeRoot, setActiveRoot] = useState('');
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const emojiAnchorRef = useRef<HTMLButtonElement | null>(null);
  const metadata = parseWorkspaceMetadata(metadataJson);
  const active =
    metadata.workspaces.find((workspace) => workspace.id === metadata.activeId) ??
    metadata.workspaces[0];
  const activeProject =
    knownProjects.find((project) => project.root === activeRoot) ?? null;
  const buttonWorkspace = activeProject ? projectAsWorkspace(activeProject) : active;

  React.useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  React.useEffect(() => {
    if (!window.polymatica) return;
    let cancelled = false;
    void window.polymatica.projectState().then((state) => {
      if (cancelled) return;
      setKnownProjects(state.projects);
      setActiveRoot(state.active?.root ?? '');
    }).catch(() => {});
    const unsubscribe = window.polymatica.onProjectChanged((state) => {
      setKnownProjects(state.projects);
      setActiveRoot(state.active?.root ?? '');
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const chooseProject = (root: string) => {
    setOpen(false);
    if (!window.polymatica || !root || root === activeRoot) return;
    void window.polymatica.openProject(root).catch(() => {});
  };

  const closeAdd = () => {
    setEmojiOpen(false);
    setAddError(null);
    setAddPending(false);
    setDraftDirectory('');
    setAddMode(null);
  };

  const beginAdd = () => {
    setDraftName('');
    setDraftEmoji('');
    setDraftDirectory('');
    setEmojiOpen(false);
    setAddError(null);
    setAddPending(false);
    setAddMode('choose');
    setOpen(false);
  };

  React.useEffect(() => {
    if (!addMode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || emojiOpen) return;
      if (addMode === 'choose') closeAdd();
      else {
        setAddError(null);
        setAddMode('choose');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [addMode, emojiOpen]);

  React.useEffect(() => {
    if (addMode !== 'open' && addMode !== 'create') return;
    let cancelled = false;
    if (addMode === 'open') {
      setProjectsLoading(true);
      setAddError(null);
    }
    void (async () => {
      if (!window.polymatica) {
        if (!cancelled) {
          setKnownProjects([]);
          setActiveRoot('');
          if (addMode === 'open') {
            setAddError('Open the Polymatica window to choose a folder.');
          }
          setProjectsLoading(false);
        }
        return;
      }
      try {
        const state = await window.polymatica.projectState();
        if (cancelled) return;
        setKnownProjects(state.projects);
        setActiveRoot(state.active?.root ?? '');
        setDraftDirectory((current) => current || state.defaultDirectory);
      } catch (error) {
        if (!cancelled && addMode === 'open') {
          setAddError(error instanceof Error ? error.message : 'Could not load workspaces');
        }
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addMode]);

  const openExisting = async (root: string) => {
    if (!window.polymatica) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    if (root === activeRoot) {
      closeAdd();
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      await window.polymatica.openProject(root);
      closeAdd();
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not open that workspace');
      setAddPending(false);
    }
  };

  const pickExisting = async () => {
    if (!window.polymatica) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      const opened = await window.polymatica.pickProject();
      if (opened) closeAdd();
      else setAddPending(false);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not open that workspace');
      setAddPending(false);
    }
  };

  const chooseCreateDirectory = async () => {
    if (!window.polymatica) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    setAddError(null);
    try {
      const next = await window.polymatica.chooseDirectory();
      if (next) setDraftDirectory(next);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not choose a folder');
    }
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (!window.polymatica) {
      setAddError('Open the Polymatica window to choose a folder.');
      return;
    }
    if (!draftDirectory) {
      setAddError('Choose a folder for the workspace');
      return;
    }
    setAddError(null);
    setAddPending(true);
    try {
      await window.polymatica.createProject(
        trimmed,
        draftDirectory,
        draftEmoji || undefined
      );
      closeAdd();
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Could not create that workspace');
      setAddPending(false);
    }
  };

  const orderedProjects = [...knownProjects].sort((a, b) => {
    if (a.root === activeRoot) return -1;
    if (b.root === activeRoot) return 1;
    return a.name.localeCompare(b.name);
  });
  const menuProjects: ProjectSummary[] =
    knownProjects.length > 0
      ? knownProjects
      : [
          {
            id: active.id,
            name: active.name,
            root: activeRoot,
            emoji: active.emoji,
            displayPath: '',
            guest: active.guest,
          },
        ];

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={buttonWorkspace.name}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg transition cursor-pointer ${
          open
            ? 'bg-white/75 text-zinc-900'
            : 'hover:bg-white/60 text-zinc-700'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <WorkspaceMark workspace={buttonWorkspace} size="sm" />
          <div className="min-w-0 text-left">
            <div className="text-[11px] font-medium text-zinc-800 truncate leading-tight">
              {buttonWorkspace.name}
            </div>
          </div>
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 mb-1.5 w-[280px] rounded-xl bg-white border border-zinc-200 shadow-xl z-50 overflow-hidden text-[13px]"
        >
          <div className="p-1">
            <div className="max-h-64 overflow-y-auto">
            {menuProjects.map((project) => {
              const selected = Boolean(activeRoot) && project.root === activeRoot;
              return (
                <button
                  key={project.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => chooseProject(project.root)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-zinc-900 hover:bg-zinc-100"
                >
                  <WorkspaceMark workspace={projectAsWorkspace(project)} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{project.name}</span>
                  {project.guest && (
                    <span className="shrink-0 rounded bg-[#f3e4c4] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#8a6424]">
                      Guest
                    </span>
                  )}
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-zinc-700" />
                  )}
                </button>
              );
            })}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={beginAdd}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-blue-600 hover:bg-zinc-100 text-left cursor-pointer"
            >
              <span className="flex h-5 w-5 items-center justify-center shrink-0">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <span>New workspace</span>
            </button>
          </div>

          {onLogout && (
            <>
              <div className="border-t border-zinc-200" />
              <div className="p-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center shrink-0">
                    <LogOut className="w-3 h-3 text-rose-500" />
                  </span>
                  <span>Log out</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {addMode && (
        <SolidDialog
          onClose={closeAdd}
          closeLabel="Close workspace dialog"
          label={
            addMode === 'choose'
              ? 'New workspace'
              : addMode === 'open'
                ? 'Open an existing workspace'
                : 'Create a new workspace'
          }
          zClass="z-[90]"
        >
              {addMode === 'choose' && (
                <>
                  <h2 className="text-base font-semibold text-zinc-900">New workspace</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Open a workspace folder on this Mac, or create a new one.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        setAddError(null);
                        setProjectsLoading(true);
                        setAddMode('open');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm font-medium text-zinc-900 hover:bg-zinc-50"
                    >
                      <FolderOpen className="h-4 w-4 shrink-0 text-zinc-500" />
                      Open an existing workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddError(null);
                        setDraftName('');
                        setDraftEmoji('');
                        setEmojiOpen(false);
                        setAddMode('create');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm font-medium text-zinc-900 hover:bg-zinc-50"
                    >
                      <Plus className="h-4 w-4 shrink-0 text-zinc-500" />
                      Create a new workspace
                    </button>
                  </div>
                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={closeAdd}
                      className={QUIET_BUTTON_CLASS}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}

              {addMode === 'open' && (
                <>
                  <h2 className="text-base font-semibold text-zinc-900">
                    Open an existing workspace
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Choose one you have opened before, or pick a folder.
                  </p>
                  {addError && (
                    <p
                      role="alert"
                      className={`mt-3 ${ERROR_BANNER_CLASS}`}
                    >
                      {addError}
                    </p>
                  )}
                  <div className="mt-3 max-h-64 overflow-y-auto">
                    {projectsLoading ? (
                      <p className="px-1 py-2 text-sm text-zinc-500">Loading workspaces…</p>
                    ) : orderedProjects.length === 0 ? (
                      <p className="px-1 py-2 text-sm text-zinc-500">No workspaces yet.</p>
                    ) : (
                      <ul>
                        {orderedProjects.map((project) => {
                          const selected = project.root === activeRoot;
                          return (
                            <li key={project.id}>
                              <button
                                type="button"
                                disabled={addPending}
                                onClick={() => void openExisting(project.root)}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-zinc-100 disabled:cursor-default disabled:opacity-50"
                              >
                                {project.emoji ? (
                                  <span
                                    className="flex h-5 w-5 shrink-0 items-center justify-center text-[15px] leading-none"
                                    aria-hidden
                                  >
                                    {project.emoji}
                                  </span>
                                ) : (
                                  <Folder className="h-4 w-4 shrink-0 text-zinc-400" />
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm text-zinc-900">
                                    {project.name}
                                  </span>
                                  <span className="block truncate text-[11px] text-zinc-500">
                                    {project.displayPath}
                                  </span>
                                </span>
                                {selected && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={addPending}
                    onClick={() => void pickExisting()}
                    className={`${PRIMARY_BUTTON_CLASS} mt-3 flex w-full items-center justify-center gap-2 py-2`}
                  >
                    <FolderOpen className="h-4 w-4 shrink-0" />
                    {addPending ? 'Opening…' : 'Choose a folder…'}
                  </button>
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={addPending}
                      onClick={() => {
                        setAddError(null);
                        setAddMode('choose');
                      }}
                      className={QUIET_BUTTON_CLASS}
                    >
                      Back
                    </button>
                  </div>
                </>
              )}

              {addMode === 'create' && (
                <form onSubmit={(event) => void submitCreate(event)}>
                  <h2 className="text-base font-semibold text-zinc-900">Create a new workspace</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    A new folder is created on this Mac. You can open it again from this menu.
                  </p>
                  {addError && (
                    <p
                      role="alert"
                      className={`mt-3 ${ERROR_BANNER_CLASS}`}
                    >
                      {addError}
                    </p>
                  )}
                  <div className="mt-4 flex items-center gap-3">
                    <button
                      ref={emojiAnchorRef}
                      type="button"
                      aria-label="Choose workspace icon"
                      aria-expanded={emojiOpen}
                      disabled={addPending}
                      onClick={() => setEmojiOpen((open) => !open)}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:cursor-default disabled:opacity-40"
                    >
                      {draftEmoji ? (
                        <span className="text-xl leading-none">{draftEmoji}</span>
                      ) : (
                        <Smile className="h-4 w-4 text-zinc-400" />
                      )}
                    </button>
                    <input
                      autoFocus
                      aria-label="Workspace name"
                      value={draftName}
                      onChange={(event) => setDraftName(event.target.value)}
                      placeholder="Workspace name"
                      spellCheck={false}
                      autoComplete="off"
                      disabled={addPending}
                      className="h-10 min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  <div className="mt-3">
                    <span className="text-xs font-medium text-zinc-500">Location</span>
                    <div className="mt-1 flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 px-2.5 py-2 text-xs text-zinc-600">
                        {draftDirectory || 'Choose a folder'}
                      </p>
                      <button
                        type="button"
                        disabled={addPending}
                        onClick={() => void chooseCreateDirectory()}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-default disabled:opacity-40"
                      >
                        Choose
                      </button>
                    </div>
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={addPending}
                      onClick={() => {
                        setEmojiOpen(false);
                        setAddError(null);
                        setAddMode('choose');
                      }}
                      className={QUIET_BUTTON_CLASS}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={addPending || !draftName.trim() || !draftDirectory}
                      className={PRIMARY_BUTTON_CLASS}
                    >
                      {addPending ? 'Creating…' : 'Create'}
                    </button>
                  </div>
                </form>
              )}
            {addMode === 'create' && emojiOpen && (
              <AnchoredEmojiPicker
                anchor={emojiAnchorRef.current}
                current={draftEmoji || undefined}
                onClose={() => setEmojiOpen(false)}
                onSelect={(emoji, keepOpen) => {
                  setDraftEmoji(emoji);
                  if (!keepOpen) setEmojiOpen(false);
                }}
                onRemove={
                  draftEmoji
                    ? () => {
                        setDraftEmoji('');
                        setEmojiOpen(false);
                      }
                    : undefined
                }
              />
            )}
        </SolidDialog>
      )}
    </div>
  );
};
