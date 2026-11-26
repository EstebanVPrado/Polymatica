import { estimateCostUsd, formatCostUsd } from './models';
export const SHOW_CONVERSATION_COST_KEY = 'polymatica.showConversationCost';
export function readShowConversationCost() {
    if (typeof localStorage === 'undefined')
        return false;
    return localStorage.getItem(SHOW_CONVERSATION_COST_KEY) === '1';
}
export function writeShowConversationCost(on) {
    if (typeof localStorage === 'undefined')
        return;
    if (on)
        localStorage.setItem(SHOW_CONVERSATION_COST_KEY, '1');
    else
        localStorage.removeItem(SHOW_CONVERSATION_COST_KEY);
}
function parseLegacyCostUsd(cost) {
    if (!cost?.startsWith('$'))
        return undefined;
    const n = Number.parseFloat(cost.slice(1));
    return Number.isFinite(n) ? n : undefined;
}
export function messageBillingTokens(msg) {
    if (msg.usage?.totalTokens)
        return msg.usage.totalTokens;
    if (typeof msg.tokens === 'number')
        return msg.tokens;
    return 0;
}
export function messageBillingCostUsd(msg) {
    if (typeof msg.usage?.costUsd === 'number')
        return msg.usage.costUsd;
    return parseLegacyCostUsd(msg.cost);
}
export function conversationHasBillingData(messages) {
    return messages.some((m) => m.role === 'assistant' &&
        (messageBillingTokens(m) > 0 || messageBillingCostUsd(m) !== undefined));
}
export function conversationCostTotals(messages) {
    let totalTokens = 0;
    let totalCostUsd = 0;
    let costCount = 0;
    let omitConversationCost = false;
    for (const msg of messages) {
        if (msg.role !== 'assistant')
            continue;
        const tok = messageBillingTokens(msg);
        if (tok > 0) {
            totalTokens += tok;
            if (messageBillingCostUsd(msg) === undefined)
                omitConversationCost = true;
        }
        const c = messageBillingCostUsd(msg);
        if (c !== undefined) {
            totalCostUsd += c;
            costCount++;
        }
    }
    return {
        totalTokens,
        totalCostUsd: !omitConversationCost && costCount > 0 ? totalCostUsd : undefined,
    };
}
export function formatTokenCount(n) {
    if (n >= 1000) {
        const k = n / 1000;
        const text = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
        return `${text}k tokens`;
    }
    return `${n} tokens`;
}
export function formatConversationCostLine(totalTokens, totalCostUsd) {
    const parts = ['This chat'];
    if (totalCostUsd !== undefined)
        parts.push(formatCostUsd(totalCostUsd));
    if (totalTokens > 0)
        parts.push(formatTokenCount(totalTokens));
    return parts.join(' · ');
}
export function usageBillingFields(menuModelId, promptTokens, completionTokens, totalTokens) {
    const total = totalTokens ?? promptTokens + completionTokens;
    if (total <= 0)
        return null;
    const costUsd = estimateCostUsd(menuModelId, promptTokens, completionTokens);
    const usage = {
        promptTokens,
        completionTokens,
        totalTokens: total,
        ...(costUsd !== undefined ? { costUsd } : {}),
    };
    return {
        usage,
        tokens: total,
        ...(costUsd !== undefined ? { cost: formatCostUsd(costUsd) } : {}),
    };
}
export function mergeUsageTotals(parts) {
    if (parts.length === 0)
        return null;
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    let costUsd = 0;
    let hasCost = true;
    for (const part of parts) {
        promptTokens += part.promptTokens;
        completionTokens += part.completionTokens;
        totalTokens += part.totalTokens;
        if (typeof part.costUsd === 'number')
            costUsd += part.costUsd;
        else
            hasCost = false;
    }
    return {
        promptTokens,
        completionTokens,
        totalTokens,
        ...(hasCost ? { costUsd } : {}),
    };
}
