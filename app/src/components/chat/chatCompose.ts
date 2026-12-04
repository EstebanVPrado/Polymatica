import {
  expandQuoteTokens,
  insertQuoteToken,
  type ChatAttachment,
  type ChatMode,
  type ChatQuote,
  type ChatSelectionRef,
  type DocumentSources,
} from '@shared/types';

export interface ChatComposeDraft {
  text: string;
  modelId: string;
  noteIds: string[];
  attachments: ChatAttachment[];
  quotes?: ChatQuote[];
  /** The mode the composer was in, carried to the chat this draft creates. */
  chatMode?: ChatMode;
  documentSources?: DocumentSources;
}

/** A home-screen prompt that should start as soon as its chat file is on screen. */
export interface ChatLaunch {
  chatId: string;
  text: string;
  modelId: string;
  noteIds: string[];
  attachments: ChatAttachment[];
  quotes?: ChatQuote[];
}

/** A PDF or note placed in the composer from Add to Chat. */
export interface ChatComposeInjection {
  token: number;
  chatId: string;
  attachment: ChatAttachment;
  /** Whole file or page. Shown as the file card, and sent with the message. */
  fileText?: string;
  /** Highlight. Shown as an @ pill, and sent with the file. */
  selection?: ChatSelectionRef;
}

export function quotesFromInjection(injection: ChatComposeInjection): ChatQuote[] {
  const quotes: ChatQuote[] = [];
  const fileText = injection.fileText?.trim() ?? '';
  if (fileText) {
    quotes.push({
      id: injection.attachment.id,
      text: fileText,
      sourceName: injection.attachment.name,
      fileId: injection.attachment.fileId,
      fileContext: true,
    });
  }
  const selection = injection.selection;
  const text = selection?.text.trim() ?? '';
  if (text) {
    quotes.push({
      id: `quote-${injection.token}`,
      text,
      sourceName: injection.attachment.name,
      fileId: injection.attachment.fileId,
      mention: true,
      startLine: selection?.startLine,
      endLine: selection?.endLine,
      page: selection?.page,
      endPage: selection?.endPage,
    });
  }
  return quotes;
}

export function shownQuotes(quotes?: ChatQuote[]): ChatQuote[] {
  return (quotes ?? []).filter((quote) => !quote.fileContext);
}

export function hasPassageCard(quotes?: ChatQuote[]): boolean {
  return shownQuotes(quotes).some((quote) => !quote.mention);
}

export function clipboardText(content: string, quotes?: ChatQuote[]): string {
  const passage = (quotes ?? []).filter((quote) => !quote.mention).map((quote) => quote.text.trim()).filter(Boolean);
  const body = expandQuoteTokens(content, quotes).trim();
  return [...passage, body].filter(Boolean).join('\n\n');
}

export function withMentions(
  base: string,
  quotes: ChatQuote[],
  caret: number
): { value: string; caret: number } {
  let value = base;
  let at = Math.max(0, Math.min(caret, base.length));
  for (const quote of quotes) {
    if (!quote.mention) continue;
    const next = insertQuoteToken(value, quote.id, at);
    value = next.value;
    at = next.caret;
  }
  return { value, caret: at };
}

/** Chats saved before the six-model catalog still show a readable menu label. */
export function legacyModelInfo(
  modelId: string
): { name: string; providerId: string; providerLabel: string } | null {
  if (modelId === 'anthropic/claude-sonnet-4-6') {
    return { name: 'Claude Sonnet 4.6', providerId: 'anthropic', providerLabel: 'Anthropic' };
  }
  if (modelId === 'deepseek-chat') {
    return { name: 'DeepSeek Chat', providerId: 'deepseek', providerLabel: 'DeepSeek' };
  }
  return null;
}
