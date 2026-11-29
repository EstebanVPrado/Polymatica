/**
 * A document the chat found on the web.
 *
 * The main process fills these in from a search provider and stores them on the
 * assistant message, so a saved chat shows the same cards again.
 */
export interface FoundDocument {
  /** Stable id derived from the URL, so a saved chat keeps its card ids. */
  id: string;
  title: string;
  url: string;
  /** Repository or site the document comes from, e.g. "Internet Archive". */
  source: string;
  author?: string;
  year?: string;
  /** File size as the repository reports it, e.g. "12 MB". */
  sizeLabel?: string;
  /** One line of context from the search result. */
  description?: string;
}

/** Upper bound on the documents one reply carries. */
export const MAX_FOUND_DOCUMENTS = 12;

/** FNV-1a. The same URL gives the same id in every run. */
export function documentIdFor(url: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < url.length; i += 1) {
    hash ^= url.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `doc-${hash.toString(36)}`;
}

/** True for a link to the PDF itself, not to a page that mentions one. */
export function isPdfUrl(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** Site name shown for a web result, e.g. "archive.org" without "www.". */
export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

/** "Internet Archive · Sankara · 1910 · 12 MB" */
export function documentSubtitle(doc: FoundDocument): string {
  return [doc.source, doc.author, doc.year, doc.sizeLabel].filter(Boolean).join(' · ');
}

/** Adds new documents after the ones already shown, one card per URL. */
export function mergeFoundDocuments(
  current: FoundDocument[],
  incoming: FoundDocument[]
): FoundDocument[] {
  const seen = new Set<string>();
  const next = current.slice(0, MAX_FOUND_DOCUMENTS);
  for (const doc of next) seen.add(doc.url);
  for (const doc of incoming) {
    if (next.length >= MAX_FOUND_DOCUMENTS) break;
    if (!doc.url || seen.has(doc.url)) continue;
    seen.add(doc.url);
    next.push(doc);
  }
  return next;
}

/** Reply used when the model found documents but wrote nothing about them. */
export function foundDocumentsReply(documents: FoundDocument[]): string {
  const count = documents.length;
  return `I found ${count} ${count === 1 ? 'document' : 'documents'} online.`;
}
