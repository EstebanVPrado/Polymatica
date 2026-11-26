export interface ModelOption {
  id: string
  name: string
  providerId: string
  providerLabel: string
  contextWindow: string
  badge?: string
}

/** Menu id for new chats. */
export const DEFAULT_MODEL_ID = 'anthropic/claude-sonnet-4-6'

/**
 * Claude API id this app's AI SDK can call.
 * Claude 3.7 is retired. Sonnet 5.5 rejects the temperature the SDK always sends.
 * Sonnet 4.6 is active and accepts that request.
 */
export const ANTHROPIC_API_MODEL = 'claude-sonnet-4-6'

export const STATIC_MODELS: ModelOption[] = [
  {
    id: DEFAULT_MODEL_ID,
    name: 'Claude Sonnet 4.6',
    providerId: 'anthropic',
    providerLabel: 'Anthropic',
    contextWindow: '200K',
    badge: 'Recommended',
  },
  {
    id: 'gpt-4o',
    name: 'GPT-4o',
    providerId: 'openai',
    providerLabel: 'OpenAI',
    contextWindow: '128K',
    badge: 'Fast',
  },
  {
    id: 'azure/deployment',
    name: 'Azure OpenAI deployment',
    providerId: 'azure-openai',
    providerLabel: 'Azure',
    contextWindow: '128K',
    badge: 'Azure',
  },
  {
    id: 'gemini-2.0-flash',
    name: 'Gemini 2.0 Flash',
    providerId: 'google',
    providerLabel: 'Google',
    contextWindow: '1M',
    badge: 'Long context',
  },
  {
    id: 'deepseek-chat',
    name: 'DeepSeek Chat',
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    contextWindow: '128K',
    badge: 'Economy',
  },
]

export function modelsForConfiguredProviders(configured: string[]): ModelOption[] {
  const set = new Set(configured)
  return STATIC_MODELS.filter((m) => set.has(m.providerId))
}

/** USD per million tokens (input / output), published list prices. */
export interface ModelPricing {
  inputPerM: number
  outputPerM: number
}

const MODEL_PRICING: Record<string, ModelPricing> = {
  [ANTHROPIC_API_MODEL]: { inputPerM: 3, outputPerM: 15 },
  'gpt-4o': { inputPerM: 2.5, outputPerM: 10 },
  'gemini-2.0-flash': { inputPerM: 0.1, outputPerM: 0.4 },
  'deepseek-chat': { inputPerM: 0.3, outputPerM: 1.2 },
}

/** Map composer menu id to the API model id used for billing. */
export function resolveBillingModelId(menuModelId: string): string | null {
  if (menuModelId.startsWith('anthropic/')) return ANTHROPIC_API_MODEL
  if (menuModelId.startsWith('azure')) return null
  if (menuModelId.startsWith('gemini')) return 'gemini-2.0-flash'
  if (menuModelId.startsWith('deepseek')) return 'deepseek-chat'
  if (menuModelId.startsWith('gpt-')) return menuModelId
  return MODEL_PRICING[menuModelId] ? menuModelId : null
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