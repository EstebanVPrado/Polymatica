import React, { useState } from 'react';
import { BookOpen, Check, Download, ExternalLink, Link2, Loader2, TriangleAlert } from 'lucide-react';
import { PdfPageIcon } from './PdfPageIcon';
import { documentSubtitle, type FoundDocument } from '@shared/documents';
import { FILES_FOLDER, type WorkspaceFile } from '@shared/types';
import { FolderPickerDialog } from './FolderPickerDialog';

type RowStatus = 'downloading' | 'saved' | 'failed';
type OpenStatus = 'opening' | 'failed';

/** A batch saves a few at a time; a dozen parallel archive downloads stall. */
const DOWNLOAD_CONCURRENCY = 3;

/** The row's open, copy, and download controls share one 28 px button box. */
const ROW_ACTION_CLASS =
  'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white hover:text-indigo-600 focus-visible:bg-white focus-visible:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 disabled:cursor-default';

/** "Files" or the folder under it, for the status line. */
function folderLabel(folder: string): string {
  if (folder === FILES_FOLDER) return 'Files';
  return folder.startsWith(`${FILES_FOLDER}/`) ? folder.slice(FILES_FOLDER.length + 1) : folder;
}

/** Copy text, with the same hidden-textarea fallback the reply actions use. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(area);
    return copied;
  }
}

/**
 * PDFs the assistant found online, one row per document.
 *
 * The card is centered in the thread under the reply. Clicking a row, or its
 * open control, fetches the PDF into the OS temp folder and opens it in the PDF
 * reader. Without that handler the row stays a link the window opens in the
 * browser. Each row can copy its link, and when the app passes
 * `onDownloadDocument`, every row also saves the PDF into a folder the user
 * picks in the Files tree, and the header offers the same for the whole card.
 *
 * Hover and keyboard focus tint the row and underline the title. Type color
 * stays put, the same as the note card the model creates, so a passing pointer
 * does not recolor the card. The row is a named group (`group/row`) on purpose:
 * a chat message is itself a `group`, so a plain `group-hover` would light every
 * row whenever the pointer is anywhere over the reply.
 */
export const DocumentResultsCard: React.FC<{
  documents: FoundDocument[];
  /** The library, used by the folder picker. */
  files?: WorkspaceFile[];
  /** Saves one PDF into a `files/…` folder. Rejects with a message on failure. */
  onDownloadDocument?: (document: FoundDocument, folder: string) => Promise<WorkspaceFile>;
  /** Opens one PDF in the reader from a temp folder. Rejects with a message on failure. */
  onOpenDocument?: (document: FoundDocument) => Promise<void>;
  onCreateFolder?: (name: string, parent: string) => Promise<string | null>;
}> = ({ documents, files = [], onDownloadDocument, onOpenDocument, onCreateFolder }) => {
  const [picker, setPicker] = useState<FoundDocument[] | null>(null);
  const [status, setStatus] = useState<Record<string, RowStatus>>({});
  const [savedNames, setSavedNames] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openStatus, setOpenStatus] = useState<Record<string, OpenStatus>>({});
  const [openErrors, setOpenErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);

  if (documents.length === 0) return null;
  const count = documents.length;
  const busy = Object.values(status).some((value) => value === 'downloading');

  const saveBatch = async (batch: FoundDocument[], folder: string) => {
    if (!onDownloadDocument || batch.length === 0) return;
    setSummary(null);
    setErrors((prev) => {
      const next = { ...prev };
      for (const doc of batch) delete next[doc.url];
      return next;
    });
    setStatus((prev) => {
      const next = { ...prev };
      for (const doc of batch) next[doc.url] = 'downloading';
      return next;
    });

    const queue = [...batch];
    let saved = 0;
    let failed = 0;
    const worker = async () => {
      for (let doc = queue.shift(); doc; doc = queue.shift()) {
        try {
          const file = await onDownloadDocument(doc, folder);
          saved += 1;
          setSavedNames((prev) => ({ ...prev, [doc.url]: file.name }));
          setStatus((prev) => ({ ...prev, [doc.url]: 'saved' }));
        } catch (error) {
          failed += 1;
          setErrors((prev) => ({
            ...prev,
            [doc.url]: error instanceof Error ? error.message : 'The download failed.',
          }));
          setStatus((prev) => ({ ...prev, [doc.url]: 'failed' }));
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, batch.length) }, () => worker())
    );

    const where = folderLabel(folder);
    if (failed === 0) {
      setSummary(`${saved} ${saved === 1 ? 'PDF' : 'PDFs'} saved to ${where}.`);
    } else if (saved === 0) {
      setSummary(
        `${
          failed === 1 ? 'That PDF could not be' : `Those ${failed} PDFs could not be`
        } downloaded. The rows can still be opened.`
      );
    } else {
      setSummary(`${saved} saved to ${where}; ${failed} could not be downloaded.`);
    }
  };

  const chooseFolder = (folder: string) => {
    const batch = picker;
    setPicker(null);
    if (!batch || batch.length === 0) return;
    void saveBatch(batch, folder);
  };

  /** The card saves the rows that are not in the library yet. */
  const openDownloadAll = () => {
    const pending = documents.filter((doc) => status[doc.url] !== 'saved');
    if (pending.length === 0) {
      setSummary('Those PDFs are already saved.');
      return;
    }
    setPicker(pending);
  };

  const openDocument = async (doc: FoundDocument) => {
    if (!onOpenDocument || openStatus[doc.url] === 'opening') return;
    setOpenStatus((prev) => ({ ...prev, [doc.url]: 'opening' }));
    setOpenErrors((prev) => {
      const next = { ...prev };
      delete next[doc.url];
      return next;
    });
    try {
      await onOpenDocument(doc);
      setOpenStatus((prev) => {
        const next = { ...prev };
        delete next[doc.url];
        return next;
      });
    } catch (error) {
      setOpenStatus((prev) => ({ ...prev, [doc.url]: 'failed' }));
      setOpenErrors((prev) => ({
        ...prev,
        [doc.url]: error instanceof Error ? error.message : 'The document could not be opened.',
      }));
    }
  };

  const copyLink = async (doc: FoundDocument) => {
    const copied = await copyText(doc.url);
    setSummary(copied ? 'Link copied.' : 'The link could not be copied.');
  };

  const copyAction = (doc: FoundDocument) => (
    <button
      type="button"
      onClick={() => void copyLink(doc)}
      title="Copy link"
      aria-label={`Copy link for ${doc.title}`}
      className={ROW_ACTION_CLASS}
    >
      <Link2 className="h-3.5 w-3.5" />
    </button>
  );

  const openAction = (doc: FoundDocument) => {
    if (!onOpenDocument) {
      return (
        <a
          href={doc.url}
          target="_blank"
          rel="noreferrer"
          title="Open in your browser"
          aria-label={`Open ${doc.title} in your browser`}
          className={`${ROW_ACTION_CLASS} no-underline`}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      );
    }
    const state = openStatus[doc.url];
    return (
      <button
        type="button"
        disabled={state === 'opening'}
        onClick={() => void openDocument(doc)}
        title={
          state === 'failed'
            ? `Open failed. ${openErrors[doc.url] ?? ''}`
            : 'Open in Polymatica'
        }
        aria-label={`Open ${doc.title} in Polymatica`}
        className={ROW_ACTION_CLASS}
      >
        {state === 'opening' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
        ) : state === 'failed' ? (
          <TriangleAlert className="h-3.5 w-3.5 text-rose-600" />
        ) : (
          <BookOpen className="h-3.5 w-3.5" />
        )}
      </button>
    );
  };

  const rowAction = (doc: FoundDocument) => {
    if (!onDownloadDocument) return null;
    const state = status[doc.url];
    const label =
      state === 'downloading'
        ? `Downloading ${doc.title}`
        : state === 'saved'
          ? `Download ${doc.title} again`
          : state === 'failed'
            ? `Try downloading ${doc.title} again`
            : `Download ${doc.title}`;
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setPicker([doc])}
        title={
          state === 'saved'
            ? `Saved as ${savedNames[doc.url] ?? 'a PDF'}`
            : state === 'failed'
              ? `Download failed. ${errors[doc.url] ?? ''}`
              : 'Download to Files'
        }
        aria-label={label}
        className={ROW_ACTION_CLASS}
      >
        {state === 'downloading' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
        ) : state === 'saved' ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : state === 'failed' ? (
          <TriangleAlert className="h-3.5 w-3.5 text-rose-600" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
      </button>
    );
  };

  return (
    <div
      data-document-card="true"
      className="mx-auto w-full max-w-md overflow-hidden liquid-glass-control rounded-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/60 px-3 py-2">
        <span className="text-xs font-medium text-zinc-700">
          {count} {count === 1 ? 'PDF' : 'PDFs'} found online
        </span>
        {onDownloadDocument ? (
          <button
            type="button"
            disabled={busy}
            onClick={openDownloadAll}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-white/70 hover:text-zinc-900 disabled:cursor-default disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
            ) : (
              <Download className="h-3 w-3" />
            )}
            {busy ? 'Downloading…' : 'Download all'}
          </button>
        ) : (
          <span className="shrink-0 text-[11px] text-zinc-400">
            {onOpenDocument ? 'Opens in Polymatica' : 'Opens in your browser'}
          </span>
        )}
      </div>
      <ul className="divide-y divide-white/50">
        {documents.map((doc) => {
          const state = status[doc.url];
          const opening = openStatus[doc.url] === 'opening';
          const body = (
            <>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/70 bg-white/80">
                <PdfPageIcon className="h-4 w-4 text-rose-600" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900 decoration-zinc-400 underline-offset-2 group-hover/row:underline group-focus-within/row:underline">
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
                {state === 'failed' && errors[doc.url] ? (
                  <span className="mt-1 block text-[11px] leading-snug text-rose-600">
                    {errors[doc.url]}
                  </span>
                ) : null}
                {openStatus[doc.url] === 'failed' && openErrors[doc.url] ? (
                  <span className="mt-1 block text-[11px] leading-snug text-rose-600">
                    {openErrors[doc.url]}
                  </span>
                ) : null}
              </span>
            </>
          );
          return (
            <li key={doc.id} className="list-none">
              <div className="group/row flex items-start gap-2 px-3 py-2.5 transition-colors hover:bg-white/70">
                {onOpenDocument ? (
                  <button
                    type="button"
                    disabled={opening}
                    onClick={() => void openDocument(doc)}
                    title={doc.url}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded p-0 text-left no-underline focus-visible:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 disabled:cursor-default"
                  >
                    {body}
                  </button>
                ) : (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    title={doc.url}
                    className="flex min-w-0 flex-1 items-start gap-3 rounded no-underline focus-visible:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400"
                  >
                    {body}
                  </a>
                )}
                <div className="mt-0.5 flex shrink-0 items-center gap-0.5">
                  {openAction(doc)}
                  {copyAction(doc)}
                  {rowAction(doc)}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p
        role="status"
        aria-live="polite"
        className={
          summary
            ? 'border-t border-white/60 px-3 py-1.5 text-[11px] text-zinc-500'
            : 'sr-only'
        }
      >
        {summary ?? ''}
      </p>
      {picker && onDownloadDocument ? (
        <FolderPickerDialog
          title={picker.length === 1 ? 'Download PDF' : `Download ${picker.length} PDFs`}
          files={files}
          confirmLabel="Download"
          onCancel={() => setPicker(null)}
          onChoose={chooseFolder}
          onCreateFolder={onCreateFolder}
        />
      ) : null}
    </div>
  );
};
