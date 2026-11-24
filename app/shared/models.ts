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