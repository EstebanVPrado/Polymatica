import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  MessageSquare,
  Search,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { LLMProviderConfig, providerIsConfigured } from '@shared/types';
import {
  catalogModelIds,
  groupModelsByProvider,
  modelsForProvider,
  modelsForWorkspace,
} from '@shared/models';
import {
  readShowConversationCost,
  subscribeShowConversationCost,
  writeShowConversationCost,
} from '@shared/conversationCost';
import {
  readNewNotePosition,
  subscribeNewNotePosition,
  writeNewNotePosition,
  type NewNotePosition,
} from '@shared/notePosition';
import { AnchoredEmojiPicker } from './EmojiPicker';

export interface SearchKeySettings {
  /** `BRAVE_SEARCH_API_KEY` in `.polymatica/.env`. */
  brave: string;
  /** `TAVILY_API_KEY` in `.polymatica/.env`. */
  tavily: string;
  /** Optional `OPENALEX_API_KEY` in `.polymatica/.env`. Raises the papers budget. */
  openalex: string;
}

export interface WorkspaceSettings {
  vaultPath: string;
  providers: LLMProviderConfig[];
  /** Web search keys. Either one widens the chat's document search. */
  searchKeys: SearchKeySettings;
  /** Null when `.env` has no `ACTIVE_MODELS` line: every model is active. */
  activeModelIds: string[] | null;
  /** Null when `.env` has no `DEFAULT_MODEL` line. */
  defaultModelId: string | null;
}

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings, logDetail?: string) => void;
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  workspaceName: string;
  workspaceEmoji?: string;
  onUpdateWorkspace: (patch: { name?: string; emoji?: string }) => void;
  onCloseSettings?: () => void;
}

export type SettingsSection = 'general' | 'models' | 'search' | 'notes' | 'chat';

const SECTIONS: {
  id: SettingsSection;
  label: string;
  icon: typeof Box;
}[] = [
  { id: 'general', label: 'General', icon: Smile },
  { id: 'models', label: 'Models', icon: Box },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

const SEARCH_KEY_FIELDS: {
  id: keyof SearchKeySettings;
  name: string;
  hint: string;
  placeholder: string;
}[] = [
  {
    id: 'brave',
    name: 'Brave Search',
    hint: 'Searches the web for documents beyond Internet Archive.',
    placeholder: 'BSA...',
  },
  {
    id: 'tavily',
    name: 'Tavily',
    hint: 'A second web search for documents beyond Internet Archive.',
    placeholder: 'tvly-...',
  },
  {
    id: 'openalex',
    name: 'OpenAlex',
    hint: 'Optional. Raises the daily budget for open-access papers.',
    placeholder: 'YOUR_KEY',
  },
];

const fieldClass =
  'w-full rounded-md bg-white border border-zinc-200 focus:border-zinc-400 px-2.5 py-1.5 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none';

const nameFieldClass =
  'w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  section,
  onSectionChange,
  workspaceName,
  workspaceEmoji,
  onUpdateWorkspace,
  onCloseSettings,
}) => {
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [revealedKeyId, setRevealedKeyId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState(workspaceName);
  const [showChatCost, setShowChatCost] = useState(readShowConversationCost);
  const [notePosition, setNotePosition] = useState<NewNotePosition>(readNewNotePosition);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [defaultMenuOpen, setDefaultMenuOpen] = useState(false);
  const emojiAnchorRef = useRef<HTMLButtonElement>(null);
  const defaultMenuRef = useRef<HTMLDivElement>(null);
  const nameDraftRef = useRef(nameDraft);
  const workspaceNameRef = useRef(workspaceName);
  const onUpdateWorkspaceRef = useRef(onUpdateWorkspace);
  nameDraftRef.current = nameDraft;
  workspaceNameRef.current = workspaceName;
  onUpdateWorkspaceRef.current = onUpdateWorkspace;

  useEffect(() => {
    if (document.activeElement?.id === 'workspace-name') return;
    setNameDraft(workspaceName);
  }, [workspaceName]);

  useEffect(() => subscribeShowConversationCost(setShowChatCost), []);
  useEffect(() => subscribeNewNotePosition(setNotePosition), []);

  useEffect(() => {
    if (!defaultMenuOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && defaultMenuRef.current?.contains(target)) return;
      setDefaultMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDefaultMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [defaultMenuOpen]);

  useEffect(() => {
    setDefaultMenuOpen(false);
  }, [section]);

  useEffect(() => {
    if (section !== 'models') return;
    setEditingProviderId((current) =>
      current && settings.providers.some((provider) => provider.id === current)
        ? current
        : settings.providers[0]?.id ?? null
    );
  }, [section, settings.providers]);

  const commitName = () => {
    const trimmed = nameDraftRef.current.trim();
    if (!trimmed || trimmed === workspaceNameRef.current) {
      setNameDraft(workspaceNameRef.current);
      return;
    }
    onUpdateWorkspaceRef.current({ name: trimmed });
  };

  useEffect(() => {
    return () => {
      const trimmed = nameDraftRef.current.trim();
      if (trimmed && trimmed !== workspaceNameRef.current) {
        onUpdateWorkspaceRef.current({ name: trimmed });
      }
    };
  }, []);

  const patchProvider = (
    provider: LLMProviderConfig,
    patch: Partial<LLMProviderConfig>,
    logDetail: string
  ) => {
    const nextProviders = settings.providers.map((p) => {
      if (p.id !== provider.id) return p;
      const next = { ...p, ...patch };
      return { ...next, enabled: providerIsConfigured(next) };
    });
    onUpdateSettings({ ...settings, providers: nextProviders }, logDetail);
  };

  const patchSearchKey = (key: keyof SearchKeySettings, name: string, value: string) => {
    onUpdateSettings(
      { ...settings, searchKeys: { ...settings.searchKeys, [key]: value } },
      value.trim() ? `Updated ${name} API key` : `Cleared ${name} API key`
    );
  };

  const configuredProviderIds = settings.providers
    .filter(providerIsConfigured)
    .map((provider) => provider.id);
  const activeIdsForEditing = settings.activeModelIds ?? catalogModelIds();
  const activeModels = modelsForWorkspace(configuredProviderIds, settings.activeModelIds);
  const storedDefaultIsUsable =
    settings.defaultModelId !== null &&
    activeModels.some((model) => model.id === settings.defaultModelId);
  const selectedDefaultModel = storedDefaultIsUsable
    ? activeModels.find((model) => model.id === settings.defaultModelId) ?? null
    : null;
  const defaultMenuGroups = groupModelsByProvider(activeModels);

  useEffect(() => {
    if (activeModels.length === 0) setDefaultMenuOpen(false);
  }, [activeModels.length]);

  const toggleModel = (modelId: string, checked: boolean) => {
    const nextIds = checked
      ? [...new Set([...activeIdsForEditing, modelId])]
      : activeIdsForEditing.filter((id) => id !== modelId);
    onUpdateSettings(
      { ...settings, activeModelIds: nextIds },
      checked ? `Enabled model ${modelId}` : `Disabled model ${modelId}`
    );
  };

  const resetDefaultModel = () => {
    onUpdateSettings(
      { ...settings, defaultModelId: null },
      'Default model follows the first active model'
    );
  };

  return createPortal(
    <div className="app-no-drag fixed inset-0 z-[80] text-zinc-900 select-none">
      <button
        type="button"
        aria-label="Close settings"
        className="absolute inset-0 cursor-default bg-black/45"
        onClick={onCloseSettings}
      />
      <div className="pointer-events-none relative flex h-full items-center justify-center p-6 sm:p-8">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          className="settings-dialog pointer-events-auto relative flex h-full max-h-[900px] w-full max-w-[1080px] overflow-hidden rounded-xl bg-white shadow-[0_24px_80px_rgba(0,0,0,0.32),0_0_0_1px_rgba(0,0,0,0.08)]"
        >
          <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-100">
            <div className="px-4 pt-4 pb-1 text-[11px] font-medium tracking-wide text-zinc-400">
              Workspace
            </div>
            <nav className="flex flex-col gap-0.5 px-2 py-1">
              {SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSectionChange(item.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                      active
                        ? 'bg-white font-medium text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="relative min-w-0 flex-1 bg-white">
            <button
              type="button"
              onClick={onCloseSettings}
              aria-label="Close"
              className="absolute top-3 right-3 z-10 cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="@container h-full overflow-y-auto">
              <div className="mx-auto max-w-3xl px-8 py-10 pr-12 sm:px-10">
                {section === 'general' && (
                  <>
                    <h1 className="text-base font-semibold text-zinc-900">General</h1>
                    <p className="mt-1 text-sm text-zinc-500">
                      Name and icon for this workspace. Stored in workspace.json.
                    </p>
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <label htmlFor="workspace-name" className="text-sm text-zinc-900">
                            Name
                          </label>
                          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                            Shown on the sidebar profile button.
                          </p>
                        </div>
                        <div className="w-full @2xl:w-96 @2xl:shrink-0">
                          <input
                            id="workspace-name"
                            aria-label="Workspace name"
                            type="text"
                            value={nameDraft}
                            onChange={(event) => setNameDraft(event.target.value)}
                            onBlur={commitName}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                commitName();
                                event.currentTarget.blur();
                              } else if (event.key === 'Escape') {
                                commitName();
                              }
                            }}
                            placeholder="Workspace name"
                            spellCheck={false}
                            autoComplete="off"
                            className={nameFieldClass}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <div className="text-sm text-zinc-900">Icon</div>
                          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                            Emoji shown next to the workspace name.
                          </p>
                        </div>
                        <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
                          <button
                            ref={emojiAnchorRef}
                            type="button"
                            aria-label="Choose workspace icon"
                            aria-expanded={emojiOpen}
                            onClick={() => setEmojiOpen((open) => !open)}
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50"
                          >
                            {workspaceEmoji ? (
                              <span className="text-xl leading-none">{workspaceEmoji}</span>
                            ) : (
                              <span className="text-sm font-semibold text-zinc-700">
                                {workspaceName.charAt(0).toUpperCase() || '•'}
                              </span>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                    {emojiOpen && (
                      <AnchoredEmojiPicker
                        anchor={emojiAnchorRef.current}
                        current={workspaceEmoji}
                        onClose={() => setEmojiOpen(false)}
                        onSelect={(emoji, keepOpen) => {
                          onUpdateWorkspace({ emoji });
                          if (!keepOpen) setEmojiOpen(false);
                        }}
                        onRemove={
                          workspaceEmoji
                            ? () => {
                                onUpdateWorkspace({ emoji: '' });
                                setEmojiOpen(false);
                              }
                            : undefined
                        }
                      />
                    )}
                  </>
                )}

                {section === 'models' && (
                  <>
                    <h1 className="text-base font-semibold text-zinc-900">Models</h1>
                    <p className="mt-1 text-sm text-zinc-500">
                      Keys are stored with this workspace.
                    </p>
                    <div className="mt-4">
                      {settings.providers.map((provider) => {
                        const configured = providerIsConfigured(provider);
                        const editing = editingProviderId === provider.id;
                        const showAzureDetails = editing && provider.kind === 'azure';
                        const providerModels = modelsForProvider(provider.id);
                        const activeInProvider = providerModels.filter((model) =>
                          activeIdsForEditing.includes(model.id)
                        );

                        return (
                          <div
                            key={provider.id}
                            onClick={() => setEditingProviderId(provider.id)}
                            onFocus={() => setEditingProviderId(provider.id)}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
                              <div className="min-w-0 flex-1 basis-52">
                                <div className="text-sm text-zinc-900">{provider.name}</div>
                                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                                  {provider.description}
                                </p>
                              </div>
                              <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
                                <span className="w-16 shrink-0 text-right text-[11px] text-zinc-400">
                                  {configured ? 'Configured' : ''}
                                </span>
                                <div className="relative min-w-0 flex-1">
                                  <input
                                    id={`llm-key-${provider.id}`}
                                    aria-label={`${provider.name} API key`}
                                    type={revealedKeyId === provider.id ? 'text' : 'password'}
                                    value={provider.apiKey}
                                    onChange={(e) =>
                                      patchProvider(
                                        provider,
                                        { apiKey: e.target.value },
                                        `Updated API key for ${provider.name}`
                                      )
                                    }
                                    placeholder={provider.placeholder}
                                    spellCheck={false}
                                    autoComplete="off"
                                    className={`${fieldClass} pr-16`}
                                  />
                                  <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevealedKeyId((current) =>
                                          current === provider.id ? null : provider.id
                                        )
                                      }
                                      className="cursor-pointer rounded p-1 text-zinc-400 hover:text-zinc-700"
                                      title={
                                        revealedKeyId === provider.id
                                          ? 'Hide API key'
                                          : 'Show API key'
                                      }
                                    >
                                      {revealedKeyId === provider.id ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    {provider.apiKey && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchProvider(
                                            provider,
                                            { apiKey: '' },
                                            `Cleared API key for ${provider.name}`
                                          )
                                        }
                                        className="cursor-pointer rounded p-1 text-zinc-400 hover:text-rose-600"
                                        title="Clear API key"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {editing && providerModels.length > 0 && (
                              <div className="mt-2 mb-3 rounded-lg bg-zinc-50 px-4 py-3 ring-1 ring-zinc-200/80">
                                <div className="flex flex-col gap-0.5">
                                  {providerModels.map((model) => {
                                    const checked = activeIdsForEditing.includes(model.id);
                                    return (
                                      <label
                                        key={model.id}
                                        role="checkbox"
                                        aria-checked={checked}
                                        aria-disabled={!configured}
                                        aria-label={`Use ${model.name}`}
                                        tabIndex={configured ? 0 : -1}
                                        onKeyDown={(event) => {
                                          if (!configured) return;
                                          if (event.key !== ' ' && event.key !== 'Enter') return;
                                          event.preventDefault();
                                          toggleModel(model.id, !checked);
                                        }}
                                        className={`flex items-center gap-3 rounded-md px-2 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                                          configured
                                            ? 'cursor-pointer text-zinc-900 hover:bg-white/70'
                                            : 'cursor-not-allowed text-zinc-400'
                                        }`}
                                      >
                                        <span className="min-w-0 flex-1 truncate text-sm">
                                          {model.name}
                                        </span>
                                        <span className="shrink-0 text-xs text-zinc-400">
                                          {model.contextWindow}
                                        </span>
                                        <input
                                          type="checkbox"
                                          aria-hidden="true"
                                          tabIndex={-1}
                                          checked={checked}
                                          disabled={!configured}
                                          onChange={(event) =>
                                            toggleModel(model.id, event.target.checked)
                                          }
                                          className="pointer-events-none h-4 w-4 shrink-0 accent-zinc-900"
                                        />
                                      </label>
                                    );
                                  })}
                                </div>
                                {!configured && (
                                  <p className="mt-1.5 px-2 text-xs text-zinc-400">
                                    Add a key to choose models.
                                  </p>
                                )}
                                {configured && activeInProvider.length === 0 && (
                                  <p className="mt-1.5 px-2 text-xs text-zinc-500">
                                    No models active.
                                  </p>
                                )}
                              </div>
                            )}

                            {showAzureDetails && (
                              <>
                                <DetailRow
                                  id={`llm-endpoint-${provider.id}`}
                                  label="Endpoint"
                                  hint="Azure resource URL."
                                  value={provider.endpoint ?? ''}
                                  placeholder={provider.endpointPlaceholder}
                                  onChange={(endpoint) =>
                                    patchProvider(
                                      provider,
                                      { endpoint },
                                      `Updated Azure endpoint for ${provider.name}`
                                    )
                                  }
                                />
                                <DetailRow
                                  id={`llm-deployment-${provider.id}`}
                                  label="Deployment"
                                  hint="Model deployment name."
                                  value={provider.deployment ?? ''}
                                  placeholder={provider.deploymentPlaceholder}
                                  onChange={(deployment) =>
                                    patchProvider(
                                      provider,
                                      { deployment },
                                      `Updated deployment for ${provider.name}`
                                    )
                                  }
                                />
                                {provider.apiVersionEnvVar && (
                                  <DetailRow
                                    id={`llm-api-version-${provider.id}`}
                                    label="API version"
                                    hint="REST API version."
                                    value={provider.apiVersion ?? ''}
                                    placeholder="2024-10-21"
                                    onChange={(apiVersion) =>
                                      patchProvider(
                                        provider,
                                        { apiVersion },
                                        `Updated API version for ${provider.name}`
                                      )
                                    }
                                  />
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 rounded-lg bg-zinc-50 px-4 py-3 ring-1 ring-zinc-200/80">
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
                        <div className="min-w-0 flex-1 basis-52">
                          <div className="text-sm text-zinc-900">Default model</div>
                          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                            New chats start with this model. Without a default, the first active
                            model is used.
                          </p>
                        </div>
                        <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
                          <div className="relative min-w-0 flex-1" ref={defaultMenuRef}>
                            <button
                              type="button"
                              aria-haspopup="listbox"
                              aria-expanded={defaultMenuOpen}
                              disabled={activeModels.length === 0}
                              onClick={() => setDefaultMenuOpen((open) => !open)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none disabled:cursor-default disabled:bg-zinc-50 disabled:text-zinc-400"
                            >
                              <span className="min-w-0 text-left">
                                <span className="block truncate">
                                  {activeModels.length === 0
                                    ? 'No models active.'
                                    : selectedDefaultModel?.name ?? 'First active model'}
                                </span>
                                {selectedDefaultModel && (
                                  <span className="block text-[10px] text-zinc-500">
                                    {selectedDefaultModel.providerLabel}
                                  </span>
                                )}
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                            </button>

                            {defaultMenuOpen && activeModels.length > 0 && (
                              <div
                                role="listbox"
                                aria-label="Default model"
                                className="absolute right-0 bottom-full z-30 mb-1 w-72 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl"
                              >
                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                  Default model
                                </div>
                                {defaultMenuGroups.map((group) => (
                                  <div key={group.providerId}>
                                    <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                      {group.providerLabel}
                                    </div>
                                    {group.models.map((model) => {
                                      const selected =
                                        storedDefaultIsUsable &&
                                        model.id === settings.defaultModelId;
                                      return (
                                        <button
                                          key={model.id}
                                          type="button"
                                          role="option"
                                          aria-selected={selected}
                                          onClick={() => {
                                            onUpdateSettings(
                                              { ...settings, defaultModelId: model.id },
                                              `Default model ${model.id}`
                                            );
                                            setDefaultMenuOpen(false);
                                          }}
                                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-100"
                                        >
                                          <span className="min-w-0">
                                            <span className="block truncate font-medium">
                                              {model.name}
                                            </span>
                                            <span className="block text-[10px] text-zinc-400">
                                              {model.contextWindow}
                                            </span>
                                          </span>
                                          {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          {settings.defaultModelId !== null && (
                            <button
                              type="button"
                              onClick={resetDefaultModel}
                              className="shrink-0 cursor-pointer rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-white hover:text-zinc-900"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {section === 'search' && (
                  <>
                    <h1 className="text-base font-semibold text-zinc-900">Search</h1>
                    <p className="mt-1 text-sm text-zinc-500">
                      Search keys, stored in .polymatica/.env. Brave or Tavily adds a web search
                      beyond Internet Archive, and an OpenAlex key raises the daily budget for
                      open-access papers.
                    </p>
                    <div className="mt-4">
                      {SEARCH_KEY_FIELDS.map((field) => {
                        const inputId = `search-key-${field.id}`;
                        const value = settings.searchKeys[field.id];
                        const configured = value.trim().length > 0;
                        const revealed = revealedKeyId === inputId;

                        return (
                          <div
                            key={field.id}
                            className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3"
                          >
                            <div className="min-w-0 flex-1 basis-52">
                              <label htmlFor={inputId} className="text-sm text-zinc-900">
                                {field.name}
                              </label>
                              <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                                {field.hint}
                              </p>
                            </div>
                            <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
                              <span className="w-16 shrink-0 text-right text-[11px] text-zinc-400">
                                {configured ? 'Configured' : ''}
                              </span>
                              <div className="relative min-w-0 flex-1">
                                <input
                                  id={inputId}
                                  aria-label={`${field.name} API key`}
                                  type={revealed ? 'text' : 'password'}
                                  value={value}
                                  onChange={(e) =>
                                    patchSearchKey(field.id, field.name, e.target.value)
                                  }
                                  placeholder={field.placeholder}
                                  spellCheck={false}
                                  autoComplete="off"
                                  className={`${fieldClass} pr-16`}
                                />
                                <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedKeyId((current) =>
                                        current === inputId ? null : inputId
                                      )
                                    }
                                    className="cursor-pointer rounded p-1 text-zinc-400 hover:text-zinc-700"
                                    title={revealed ? 'Hide API key' : 'Show API key'}
                                  >
                                    {revealed ? (
                                      <EyeOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  {value && (
                                    <button
                                      type="button"
                                      onClick={() => patchSearchKey(field.id, field.name, '')}
                                      className="cursor-pointer rounded p-1 text-zinc-400 hover:text-rose-600"
                                      title="Clear API key"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {section === 'notes' && (
                  <>
                    <h1 className="text-base font-semibold text-zinc-900">Notes</h1>
                    <p className="mt-1 text-sm text-zinc-500">How notes are created in this workspace.</p>
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <div className="text-sm text-zinc-900">New note position</div>
                          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                            Where a new note is inserted among its siblings. Remembered on this machine.
                          </p>
                        </div>
                        <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
                          <div
                            role="radiogroup"
                            aria-label="New note position"
                            className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5"
                          >
                            {(['top', 'bottom'] as const).map((value) => (
                              <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={notePosition === value}
                                onClick={() => writeNewNotePosition(value)}
                                className={`cursor-pointer rounded px-2.5 py-1 text-xs ${
                                  notePosition === value
                                    ? 'bg-white font-medium text-zinc-900 shadow-sm'
                                    : 'text-zinc-500 hover:text-zinc-800'
                                }`}
                              >
                                {value === 'top' ? 'Top' : 'Bottom'}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {section === 'chat' && (
                  <>
                    <h1 className="text-base font-semibold text-zinc-900">Chat</h1>
                    <p className="mt-1 text-sm text-zinc-500">How chats are displayed in this workspace.</p>
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <div className="text-sm text-zinc-900">Show chat cost</div>
                          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                            Estimated price and token counts on each chat. Remembered on this machine.
                          </p>
                        </div>
                        <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={showChatCost}
                            aria-label="Show chat cost"
                            onClick={() => writeShowConversationCost(!showChatCost)}
                            className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                              showChatCost ? 'bg-zinc-900' : 'bg-zinc-300'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                                showChatCost ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

function DetailRow({
  id,
  label,
  hint,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3 pl-4">
      <div className="min-w-0 flex-1 basis-52">
        <label htmlFor={id} className="text-sm text-zinc-900">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>
      </div>
      <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
        <span className="w-16 shrink-0" aria-hidden="true" />
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className={`${fieldClass} min-w-0 flex-1`}
        />
      </div>
    </div>
  );
}
