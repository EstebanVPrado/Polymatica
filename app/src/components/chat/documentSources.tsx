import type { Ref } from 'react';
import { Check, FileText } from 'lucide-react';
import { noteDisplayTitle } from '@shared/notePages';
import type { ChatAttachment, DocumentSources, WorkspaceFile } from '@shared/types';
import { PdfPageIcon } from '../PdfPageIcon';
import { MENU_ITEM_CLASS } from '../solidChrome';
import { matchesComposerSource } from './composerQuotes';

const SOURCE_FILTER_MIN = 8;


function sourceLabel(file: WorkspaceFile, kind: 'note' | 'file'): string {
  if (kind === 'note') return noteDisplayTitle(file);
  return file.name;
}

export function SourceMenu({
  kind,
  files,
  attachments,
  query,
  onQueryChange,
  onToggle,
  filterRef,
}: {
  kind: 'note' | 'file';
  files: WorkspaceFile[];
  attachments: ChatAttachment[];
  query: string;
  onQueryChange: (value: string) => void;
  onToggle: (file: WorkspaceFile) => void;
  filterRef: Ref<HTMLInputElement>;
}) {
  const heading = kind === 'note' ? 'Notes' : 'PDFs';
  const empty =
    kind === 'note' ? 'No notes in this workspace' : 'No PDFs in this workspace';
  const needle = query.trim().toLowerCase();
  const sorted = [...files].sort((a, b) =>
    sourceLabel(a, kind).localeCompare(sourceLabel(b, kind), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );
  const visible = needle
    ? sorted.filter((file) => sourceLabel(file, kind).toLowerCase().includes(needle))
    : sorted;
  const Icon = kind === 'note' ? FileText : null;

  return (
    <>
      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        {heading}
      </div>
      {files.length > SOURCE_FILTER_MIN && (
        <div className="px-1.5 pb-1">
          <input
            ref={filterRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            placeholder={kind === 'note' ? 'Filter notes' : 'Filter PDFs'}
            autoComplete="off"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-300"
          />
        </div>
      )}
      <div className="max-h-64 overflow-y-auto">
        {files.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-zinc-400">{empty}</div>
        ) : visible.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-zinc-400">No matches</div>
        ) : (
          visible.map((file) => {
            const active = attachments.some((item) =>
              matchesComposerSource(item, file.id, kind)
            );
            const name = sourceLabel(file, kind);
            return (
              <button
                key={file.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onToggle(file)}
                className={`${MENU_ITEM_CLASS} justify-between`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {file.icon ? (
                    <span className="w-4 shrink-0 text-center text-sm leading-none">{file.icon}</span>
                  ) : Icon ? (
                    <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  ) : (
                    <PdfPageIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  )}
                  <span className="truncate">{name}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}

/**
 * One check row in the Document Search source panel. The whole row is the click
 * target, the same as the model rows in Settings → Models.
 */
function SourceRow({
  label,
  detail,
  checked,
  disabled = false,
  onToggle,
}: {
  label: string;
  detail: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onToggle}
      className={`flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1 text-left transition ${
        disabled ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-white'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-zinc-800">{label}</span>
        <span className="block text-[10px] text-zinc-400">{detail}</span>
      </span>
      <span
        aria-hidden
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
          checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-zinc-300 bg-white'
        }`}
      >
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
    </button>
  );
}

/**
 * The sources Document Search may search. It belongs to the composer and only
 * shows in Document Search mode (§3.4.1). Internet Search needs a Brave or Tavily
 * key, so without one its row cannot be checked and the panel says where to add
 * one. Scientific Papers needs no key: OpenAlex answers without one, and a key
 * only raises its daily budget. The panel never resizes the composer: the caller
 * places it (§3.4.1).
 */
export function DocumentSourcesPanel({
  sources,
  internetSearchAvailable,
  onChange,
  onOpenSearchSettings,
  className = '',
}: {
  sources: DocumentSources;
  internetSearchAvailable: boolean;
  onChange: (sources: DocumentSources) => void;
  onOpenSearchSettings: () => void;
  /** Placement and spacing, set by the composer for its view. */
  className?: string;
}) {
  return (
    <div className={`liquid-glass-control rounded-xl px-2.5 py-2 ${className}`}>
      <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        Sources
      </div>
      <div className="mt-1 space-y-0.5">
        <SourceRow
          label="Internet Archive"
          detail="Public-domain PDFs."
          checked={sources.internetArchive}
          onToggle={() => onChange({ ...sources, internetArchive: !sources.internetArchive })}
        />
        <SourceRow
          label="Internet Search"
          detail="PDFs across the web, by Brave or Tavily."
          checked={sources.internetSearch && internetSearchAvailable}
          disabled={!internetSearchAvailable}
          onToggle={() => onChange({ ...sources, internetSearch: !sources.internetSearch })}
        />
        <SourceRow
          label="Scientific Papers"
          detail="Open-access papers, by OpenAlex."
          checked={sources.scientificPapers}
          onToggle={() => onChange({ ...sources, scientificPapers: !sources.scientificPapers })}
        />
      </div>
      {!internetSearchAvailable && (
        <p className="mt-1.5 px-1.5 text-[11px] leading-4 text-zinc-500">
          Add a Brave or Tavily API key to use Internet Search.{' '}
          <button
            type="button"
            onClick={onOpenSearchSettings}
            className="font-medium text-indigo-700 underline-offset-2 hover:underline cursor-pointer"
          >
            Open Settings → Search
          </button>
        </p>
      )}
    </div>
  );
}
