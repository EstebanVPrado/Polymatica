import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Check, ChevronDown, Eye, EyeOff, Trash2 } from 'lucide-react';
import { providerIsConfigured, type LLMProviderConfig } from '@shared/types';
import {
  groupModelsByProvider,
  modelsForProvider,
  type ModelOption,
} from '@shared/models';
import { DetailRow, fieldClass } from './chrome';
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
  );
}
