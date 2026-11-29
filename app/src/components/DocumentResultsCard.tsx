import React from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { documentSubtitle, type FoundDocument } from '@shared/documents';

/**
 * PDFs the assistant found online, one row per document.
 *
 * The card is centered in the thread under the reply. Each row is a link to the
 * file itself; the window opens external links in the browser, so clicking a row
 * leaves the note or chat in place.
 */
export const DocumentResultsCard: React.FC<{ documents: FoundDocument[] }> = ({ documents }) => {
  if (documents.length === 0) return null;
  const count = documents.length;
  return (
    <div
      data-document-card="true"
      className="mx-auto w-full max-w-md overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50"
    >
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-3 py-2">
        <span className="text-xs font-medium text-zinc-700">
          {count} {count === 1 ? 'PDF' : 'PDFs'} found online
        </span>
        <span className="shrink-0 text-[11px] text-zinc-400">Opens in your browser</span>
      </div>
      <ul className="divide-y divide-zinc-200">
        {documents.map((doc) => (
          <li key={doc.id} className="list-none">
            <a
              href={doc.url}
              target="_blank"
              rel="noreferrer"
              title={doc.url}
              className="group flex items-start gap-3 px-3 py-2.5 no-underline hover:bg-white"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white">
                <FileText className="h-4 w-4 text-indigo-600" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900 group-hover:text-indigo-700">
                  {doc.title}
                </span>
                <span className="block truncate text-[11px] text-zinc-500">
                  {documentSubtitle(doc)}
                </span>
                {doc.description ? (
                  <span className="mt-1 line-clamp-2 block text-[11px] leading-snug text-zinc-500">
                    {doc.description}
                  </span>
                ) : null}
              </span>
              <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-zinc-300 group-hover:text-indigo-600" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};
