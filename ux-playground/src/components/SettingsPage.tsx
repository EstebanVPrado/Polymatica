import React, { useState } from 'react';
import { Box, Eye, EyeOff, Trash2, X } from 'lucide-react';
import { LLMProviderConfig, providerIsConfigured } from '../mockData';

export interface WorkspaceSettings {
  vaultPath: string;
  providers: LLMProviderConfig[];
}

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings, logDetail?: string) => void;
  onCloseSettings?: () => void;
}

type SettingsSection = 'models';

const SECTIONS: {
  id: SettingsSection;
  label: string;
  icon: typeof Box;
}[] = [{ id: 'models', label: 'Models', icon: Box }];

const fieldClass =
  'w-full rounded-md bg-white border border-zinc-200 focus:border-zinc-400 px-2.5 py-1.5 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onCloseSettings,
}) => {
  const [section, setSection] = useState<SettingsSection>('models');
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [revealedKeyId, setRevealedKeyId] = useState<string | null>(null);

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
