import React, { useEffect, useRef, useState } from 'react';
import { Box, Eye, EyeOff, Smile, Trash2, X } from 'lucide-react';
import { LLMProviderConfig, providerIsConfigured } from '@shared/types';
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

export interface WorkspaceSettings {
  vaultPath: string;
  providers: LLMProviderConfig[];
}

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings, logDetail?: string) => void;
  workspaceName: string;
  workspaceEmoji?: string;
  onUpdateWorkspace: (patch: { name?: string; emoji?: string }) => void;
  onCloseSettings?: () => void;
}

type SettingsSection = 'general' | 'models';

const SECTIONS: {
  id: SettingsSection;
  label: string;
  icon: typeof Box;
}[] = [
  { id: 'general', label: 'General', icon: Smile },
  { id: 'models', label: 'Models', icon: Box },
];

const fieldClass =
  'w-full rounded-md bg-white border border-zinc-200 focus:border-zinc-400 px-2.5 py-1.5 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none';

const nameFieldClass =
  'w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  workspaceName,
  workspaceEmoji,
  onUpdateWorkspace,
  onCloseSettings,
}) => {
  const [section, setSection] = useState<SettingsSection>('general');
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [revealedKeyId, setRevealedKeyId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState(workspaceName);
  const [showChatCost, setShowChatCost] = useState(readShowConversationCost);
  const [notePosition, setNotePosition] = useState<NewNotePosition>(readNewNotePosition);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiAnchorRef = useRef<HTMLButtonElement>(null);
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

  return (
    <div className="app-no-drag fixed inset-0 z-[80]">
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
                    onClick={() => setSection(item.id)}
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
                  </>
                )}

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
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
