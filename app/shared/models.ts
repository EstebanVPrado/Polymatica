export interface ModelOption {
  id: string
  name: string
  providerId: string
  providerLabel: string
  contextWindow: string
  badge?: string
  /** Upstream model label, for models a provider serves under another name. */
  servedBy?: string
}

/**
 * Shipped default. It is the menu id for new chats until the workspace
 * writes `DEFAULT_MODEL` to `.daedalus/.env`.
 */
export const DEFAULT_MODEL_ID = 'anthropic/claude-sonnet-5-5'

/**
 * Anthropic API id the literature review uses. Chat calls use the text after
 * `anthropic/` on the chat's own menu id instead.
 */
export const ANTHROPIC_API_MODEL = 'claude-sonnet-5-5'

export const STATIC_MODELS: ModelOption[] = [
  {
    id: DEFAULT_MODEL_ID,
    name: 'Claude Sonnet 5.5',
    providerId: 'anthropic',
    providerLabel: 'Anthropic',
    contextWindow: '1M tokens',
    badge: 'Recommended',
  },
  {
    id: 'anthropic/claude-opus-5-5',
    name: 'Claude Opus 5.5',
    providerId: 'anthropic',
    providerLabel: 'Anthropic',
    contextWindow: '1M tokens',
  },
  {
    id: 'anthropic/claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    providerId: 'anthropic',
    providerLabel: 'Anthropic',
    contextWindow: '1M tokens',
  },
  {
    id: 'anthropic/claude-fable-5-2',
    name: 'Claude Fable 5.2',
    providerId: 'anthropic',
    providerLabel: 'Anthropic',
    contextWindow: '1M tokens',
  },
  {
    id: 'deepseek-flash',
    name: 'DeepSeek Flash',
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    contextWindow: '1M tokens',
    servedBy: 'DeepSeek-V4.1-Flash-1017',
  },
  {
    id: 'deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    contextWindow: '1M tokens',
    servedBy: 'DeepSeek-V4-Pro-0813',
  },
]

export interface WorkspaceModelSettings {
  /** Null when `.env` has no `ACTIVE_MODELS` line, which means every model. */
  activeModelIds: string[] | null
  /** Null when `.env` has no usable `DEFAULT_MODEL` line. */
  defaultModelId: string | null
}

export interface ModelGroup {
  providerId: string
  providerLabel: string
  models: ModelOption[]
}

export function catalogModelIds(): string[] {
  return STATIC_MODELS.map((model) => model.id)
}

export function modelsForProvider(providerId: string): ModelOption[] {
  return STATIC_MODELS.filter((model) => model.providerId === providerId)
}

/** Catalog metadata for a saved id, even when the model is not active right now. */
export function modelById(modelId: string): ModelOption | null {
  return STATIC_MODELS.find((model) => model.id === modelId) ?? null
}

/**
 * The one filter every chat surface shares. A provider left without a key is
 * omitted even when its models are checked, and an empty active list stays
 * empty instead of falling back to the catalog.
 */
export function modelsForWorkspace(
  configuredProviderIds: string[],
  activeModelIds: string[] | null
): ModelOption[] {
  const configured = new Set(configuredProviderIds)
  const active = activeModelIds === null ? null : new Set(activeModelIds)
  return STATIC_MODELS.filter(
    (model) =>
      configured.has(model.providerId) && (active === null || active.has(model.id))
  )
}

export function defaultModelIdFor(
  models: ModelOption[],
  storedDefaultModelId: string | null
): string | null {
  if (models.length === 0) return null
  if (storedDefaultModelId && models.some((model) => model.id === storedDefaultModelId)) {
    return storedDefaultModelId
  }
  return models[0].id
}

export function groupModelsByProvider(models: ModelOption[]): ModelGroup[] {
  const groups: ModelGroup[] = []
  for (const model of models) {
    let group = groups.find((entry) => entry.providerId === model.providerId)
    if (!group) {
      group = {
        providerId: model.providerId,
        providerLabel: model.providerLabel,
        models: [],
      }
      groups.push(group)
    }
    group.models.push(model)
  }
  return groups
}

/** Absent line means null (all models). A present empty line means no models. */
export function parseActiveModelIds(value: string | undefined | null): string[] | null {
  if (value === undefined || value === null) return null
  return value
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
}

export function parseDefaultModelId(value: string | undefined | null): string | null {
  const id = value?.trim()
  return id ? id : null
}

export function modelSettingsFromEnv(
  values: Record<string, string | undefined>
): WorkspaceModelSettings {
  return {
    activeModelIds: parseActiveModelIds(values.ACTIVE_MODELS),
    defaultModelId: parseDefaultModelId(values.DEFAULT_MODEL),
  }
}

/** USD per million tokens (input / output), published list prices. */
export interface ModelPricing {
  inputPerM: number
  outputPerM: number
}

const MODEL_PRICING: Record<string, ModelPricing> = {
  'claude-sonnet-5-5': { inputPerM: 3, outputPerM: 15 },
  'claude-opus-5-5': { inputPerM: 15, outputPerM: 75 },
  'claude-haiku-5-5': { inputPerM: 1, outputPerM: 5 },
  'claude-fable-5-2': { inputPerM: 3, outputPerM: 15 },
  'deepseek-flash': { inputPerM: 0.3, outputPerM: 1.2 },
  'deepseek-v4-pro': { inputPerM: 0.6, outputPerM: 2.2 },
  // Chats saved before the catalog change still show their estimate.
  'claude-sonnet-4-6': { inputPerM: 3, outputPerM: 15 },
}

/** Retired menu ids still resolve for chats that saved them. */
const LEGACY_BILLING_IDS: Record<string, string> = {
  'anthropic/claude-sonnet-4-6': 'claude-sonnet-4-6',
  'deepseek-chat': 'deepseek-flash',
}

/** Map composer menu id to the API model id used for billing. */
export function resolveBillingModelId(menuModelId: string): string | null {
  const legacy = LEGACY_BILLING_IDS[menuModelId]
  if (legacy) return MODEL_PRICING[legacy] ? legacy : null
  const apiModelId = menuModelId.startsWith('anthropic/')
    ? menuModelId.slice('anthropic/'.length)
    : menuModelId
  return MODEL_PRICING[apiModelId] ? apiModelId : null
}

export function estimateCostUsd(
  menuModelId: string,
  promptTokens: number,
  completionTokens: number
): number | undefined {
  const billingId = resolveBillingModelId(menuModelId)
  if (!billingId) return undefined
  const rates = MODEL_PRICING[billingId]
  if (!rates) return undefined
  return (promptTokens * rates.inputPerM + completionTokens * rates.outputPerM) / 1_000_000
}

export function formatCostUsd(costUsd: number): string {
  if (costUsd < 0.01) return `$${costUsd.toFixed(4)}`
  return `$${costUsd.toFixed(2)}`
}