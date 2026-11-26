import type { ChatMessage, ChatMessageUsage } from './types'
import { estimateCostUsd, formatCostUsd } from './models'

export const SHOW_CONVERSATION_COST_KEY = 'polymatica.showConversationCost'

const showConversationCostListeners = new Set<(on: boolean) => void>()

export function readShowConversationCost(): boolean {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(SHOW_CONVERSATION_COST_KEY) === '1'
}

export function writeShowConversationCost(on: boolean): void {
  if (typeof localStorage === 'undefined') return
  if (on) localStorage.setItem(SHOW_CONVERSATION_COST_KEY, '1')
  else localStorage.removeItem(SHOW_CONVERSATION_COST_KEY)
  for (const listener of showConversationCostListeners) listener(on)
}

export function subscribeShowConversationCost(listener: (on: boolean) => void): () => void {
  showConversationCostListeners.add(listener)
  return () => {
    showConversationCostListeners.delete(listener)
  }
}

function parseLegacyCostUsd(cost?: string): number | undefined {
  if (!cost?.startsWith('$')) return undefined
  const n = Number.parseFloat(cost.slice(1))
  return Number.isFinite(n) ? n : undefined
}

export function messageBillingTokens(msg: ChatMessage): number {
  if (msg.usage?.totalTokens) return msg.usage.totalTokens
  if (typeof msg.tokens === 'number') return msg.tokens
  return 0
}

export function messageBillingCostUsd(msg: ChatMessage): number | undefined {
  if (typeof msg.usage?.costUsd === 'number') return msg.usage.costUsd
  return parseLegacyCostUsd(msg.cost)
}

export function conversationHasBillingData(messages: ChatMessage[]): boolean {
  return messages.some(
    (m) =>
      m.role === 'assistant' &&
      (messageBillingTokens(m) > 0 || messageBillingCostUsd(m) !== undefined)
  )
}

export function conversationCostTotals(messages: ChatMessage[]): {
  totalTokens: number
  totalCostUsd?: number
} {
  let totalTokens = 0
  let totalCostUsd = 0
  let costCount = 0
  let omitConversationCost = false

  for (const msg of messages) {
    if (msg.role !== 'assistant') continue
    const tok = messageBillingTokens(msg)
    if (tok > 0) {
      totalTokens += tok
      if (messageBillingCostUsd(msg) === undefined) omitConversationCost = true
    }
    const c = messageBillingCostUsd(msg)
    if (c !== undefined) {
      totalCostUsd += c
      costCount++
    }
  }

  return {
    totalTokens,
    totalCostUsd:
      !omitConversationCost && costCount > 0 ? totalCostUsd : undefined,
  }
}

export function formatTokenCount(n: number): string {
  if (n >= 1000) {
    const k = n / 1000
    const text = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '')
    return `${text}k tokens`
  }
  return `${n} tokens`
}

export function formatConversationCostLine(totalTokens: number, totalCostUsd?: number): string {
  const parts = ['This chat']
  if (totalCostUsd !== undefined) parts.push(formatCostUsd(totalCostUsd))
  if (totalTokens > 0) parts.push(formatTokenCount(totalTokens))
  return parts.join(' · ')
}

export function usageBillingFields(
  menuModelId: string,
  promptTokens: number,
  completionTokens: number,
  totalTokens?: number
): Pick<ChatMessage, 'usage' | 'tokens' | 'cost'> | null {
  const total = totalTokens ?? promptTokens + completionTokens
  if (total <= 0) return null
  const costUsd = estimateCostUsd(menuModelId, promptTokens, completionTokens)
  const usage: ChatMessageUsage = {
    promptTokens,
    completionTokens,
    totalTokens: total,
    ...(costUsd !== undefined ? { costUsd } : {}),
  }
  return {
    usage,
    tokens: total,
    ...(costUsd !== undefined ? { cost: formatCostUsd(costUsd) } : {}),
  }
}

export function mergeUsageTotals(parts: ChatMessageUsage[]): ChatMessageUsage | null {
  if (parts.length === 0) return null
  let promptTokens = 0
  let completionTokens = 0
  let totalTokens = 0
  let costUsd = 0
  let hasCost = true
  for (const part of parts) {
    promptTokens += part.promptTokens
    completionTokens += part.completionTokens
    totalTokens += part.totalTokens
    if (typeof part.costUsd === 'number') costUsd += part.costUsd
    else hasCost = false
  }
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    ...(hasCost ? { costUsd } : {}),
  }
}