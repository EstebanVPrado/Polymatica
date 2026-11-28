import { createAnthropic } from '@ai-sdk/anthropic'

/**
 * Claude 5 rejects a `temperature` field, but @ai-sdk/anthropic@1.2.12 sends
 * one even when the caller never set it. Strip it from the request body for
 * those models only. Claude 4.6 still accepts it.
 */
const CLAUDE_5_MODEL = /^claude-(sonnet|opus|haiku|fable)-5(?:-|$)/

type AnthropicFetch = NonNullable<NonNullable<Parameters<typeof createAnthropic>[0]>['fetch']>

const passThrough = (globalThis as unknown as { fetch: AnthropicFetch }).fetch

const withoutClaude5Temperature: AnthropicFetch = async (input, init) => {
  if (typeof init?.body !== 'string') return passThrough(input, init)
  let parsed: unknown
  try {
    parsed = JSON.parse(init.body)
  } catch {
    return passThrough(input, init)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return passThrough(input, init)
  }
  const request = parsed as Record<string, unknown>
  if (typeof request.model !== 'string' || !CLAUDE_5_MODEL.test(request.model)) {
    return passThrough(input, init)
  }
  delete request.temperature
  return passThrough(input, { ...init, body: JSON.stringify(request) })
}

/** A client for the Anthropic model this chat chose. */
export function anthropicModel(apiKey: string, apiModel: string) {
  const provider = createAnthropic({
    apiKey,
    ...(CLAUDE_5_MODEL.test(apiModel) ? { fetch: withoutClaude5Temperature } : {}),
  })
  return provider(apiModel)
}
