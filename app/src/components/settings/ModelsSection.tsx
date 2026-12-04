import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { providerIsConfigured, type LLMProviderConfig } from '@shared/types';
import {
  groupModelsByProvider,
  modelsForProvider,
  type ModelOption,
} from '@shared/models';
import { DetailRow, SecretKeyField, SettingsHeading, SettingsRow } from './chrome';
import { MENU_ITEM_CLASS, MENU_PANEL_CLASS } from '../solidChrome';
import type { WorkspaceSettings } from './types';

export function ModelsSection({
  settings,
  onUpdateSettings,
  editingProviderId,
  setEditingProviderId,
  revealedKeyId,
  setRevealedKeyId,
  activeIdsForEditing,
  patchProvider,
  toggleModel,
  defaultMenuRef,
  defaultMenuOpen,
  setDefaultMenuOpen,
  activeModels,
  selectedDefaultModel,
  defaultMenuGroups,
  storedDefaultIsUsable,
  resetDefaultModel,
}: {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings, logDetail?: string) => void;
  editingProviderId: string | null;
  setEditingProviderId: Dispatch<SetStateAction<string | null>>;
  revealedKeyId: string | null;
  setRevealedKeyId: Dispatch<SetStateAction<string | null>>;
  activeIdsForEditing: string[];
  patchProvider: (
    provider: LLMProviderConfig,
    patch: Partial<LLMProviderConfig>,
    logDetail: string
  ) => void;
  toggleModel: (modelId: string, checked: boolean) => void;
  defaultMenuRef: RefObject<HTMLDivElement>;
  defaultMenuOpen: boolean;
  setDefaultMenuOpen: Dispatch<SetStateAction<boolean>>;
  activeModels: ModelOption[];
  selectedDefaultModel: ModelOption | null;
  defaultMenuGroups: ReturnType<typeof groupModelsByProvider>;
  storedDefaultIsUsable: boolean;
  resetDefaultModel: () => void;
}) {
  return (
    <>
      <SettingsHeading title="Models">Keys are stored with this workspace.</SettingsHeading>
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
              <SettingsRow label={provider.name} hint={provider.description} htmlFor={`llm-key-${provider.id}`}>
                <SecretKeyField
                  id={`llm-key-${provider.id}`}
                  ariaLabel={`${provider.name} API key`}
                  value={provider.apiKey}
                  placeholder={provider.placeholder}
                  revealed={revealedKeyId === provider.id}
                  configured={configured}
                  onToggleReveal={() =>
                    setRevealedKeyId((current) =>
                      current === provider.id ? null : provider.id
                    )
                  }
                  onChange={(apiKey) =>
                    patchProvider(
                      provider,
                      { apiKey },
                      `Updated API key for ${provider.name}`
                    )
                  }
                  onClear={() =>
                    patchProvider(
                      provider,
                      { apiKey: '' },
                      `Cleared API key for ${provider.name}`
                    )
                  }
                />
              </SettingsRow>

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
        <SettingsRow
          divided={false}
          label="Default model"
          hint="New chats start with this model. Without a default, the first active model is used."
        >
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
                  className={`absolute right-0 bottom-full z-30 mb-1 w-72 ${MENU_PANEL_CLASS}`}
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
                            className={`${MENU_ITEM_CLASS} justify-between`}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-zinc-800">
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
        </SettingsRow>
      </div>
    </>
  );
}
