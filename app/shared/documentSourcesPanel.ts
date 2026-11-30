/**
 * Whether the Document Search sources card is shown. It is a display choice
 * kept on this machine, beside Show chat cost (`polymatica.showConversationCost`,
 * §3.6). Shown is the default: only a stored `'0'` hides the card, so the panel
 * is there until the reader hides it (§3.4.1).
 */
export const SHOW_DOCUMENT_SOURCES_KEY = 'polymatica.showDocumentSources'

const listeners = new Set<(shown: boolean) => void>()

export function readShowDocumentSources(): boolean {
  if (typeof localStorage === 'undefined') return true
  return localStorage.getItem(SHOW_DOCUMENT_SOURCES_KEY) !== '0'
}

export function writeShowDocumentSources(shown: boolean): void {
  if (typeof localStorage === 'undefined') return
  if (shown) localStorage.removeItem(SHOW_DOCUMENT_SOURCES_KEY)
  else localStorage.setItem(SHOW_DOCUMENT_SOURCES_KEY, '0')
  for (const listener of listeners) listener(shown)
}

export function subscribeShowDocumentSources(listener: (shown: boolean) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
