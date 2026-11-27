import React from 'react';
import type { NoteBlock, WorkspaceFile } from '@shared/types';
import { isGeneratedNoteTitle, noteDisplayTitle } from '@shared/notePages';
import { ReferencesTable } from '../components/ReferencesTable';
import { Minus, ChevronRight, FileText, ExternalLink } from 'lucide-react';

const VaultNotesContext = React.createContext<WorkspaceFile[] | null>(null);

/** Live notes for subpage links, so the emoji and title follow the note. */
export function VaultNotesProvider({
  notes,
  children,
}: {
  notes: WorkspaceFile[];
  children: React.ReactNode;
}) {
  return <VaultNotesContext.Provider value={notes}>{children}</VaultNotesContext.Provider>;
}

function useVaultNotes(fallback?: WorkspaceFile[]): WorkspaceFile[] {
  return React.useContext(VaultNotesContext) ?? fallback ?? [];
}

export type LegacyBlockActions = {
  onChatWithPaper?: (block: NoteBlock) => void;
  onSaveClaimFromPaper?: (block: NoteBlock) => void;
  onOpenLinkedFile?: (targetId: string, kind: 'note' | 'chat' | 'file') => void;
  onCreateChildPage?: (title: string) => Promise<string | null>;
  vaultNotes?: WorkspaceFile[];
  onPayloadChange?: (blockId: string, next: NoteBlock) => void;
};

function parsePayload(payload: string): NoteBlock | null {
  try {
    const parsed = JSON.parse(payload) as NoteBlock;
    if (parsed?.type) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function PolymaticaLegacyBlock({
  blockId,
  payload,
  actions,
}: {
  blockId: string;
  payload: string;
  actions: LegacyBlockActions;
}) {
  const block = parsePayload(payload);
  const vaultNotes = useVaultNotes(actions.vaultNotes);
  if (!block) return null;

  const update = (patch: Partial<NoteBlock>) => {
    actions.onPayloadChange?.(blockId, { ...block, ...patch });
  };

  switch (block.type) {
    case 'divider':
      return <hr className="my-4 border-zinc-200" />;
    case 'callout':
      return (
        <div className="my-2 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-zinc-800">
          <span>{block.calloutIcon || '💡'}</span>
          <div
            className="min-w-0 flex-1 outline-none"
            contentEditable
            suppressContentEditableWarning
            onBlur={(e) => update({ content: e.currentTarget.textContent || '' })}
          >
            {block.content}
          </div>
        </div>
      );
    case 'toggle':
      return (
        <div className="my-2">
          <button
            type="button"
            className="flex items-center gap-1 text-sm font-medium text-zinc-800"
            onClick={() => update({ toggleOpen: !block.toggleOpen })}
          >
            <ChevronRight
              className={`h-4 w-4 transition ${block.toggleOpen ? 'rotate-90' : ''}`}
            />
            {block.content || 'Toggle'}
          </button>
          {block.toggleOpen && block.children?.length ? (
            <div className="ml-5 mt-1 space-y-1 border-l border-zinc-200 pl-3">
              {block.children.map((child) => (
                <PolymaticaLegacyBlock
                  key={child.id}
                  blockId={child.id}
                  payload={JSON.stringify(child)}
                  actions={actions}
                />
              ))}
            </div>
          ) : null}
        </div>
      );
    case 'bookmark':
      return (
        <a
          href={block.content}
          target="_blank"
          rel="noreferrer"
          className="my-2 flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          <span className="truncate">{block.content || 'Bookmark'}</span>
        </a>
      );
    case 'page':
    case 'pageLink': {
      const target = block.linkTargetId;
      const kind = block.type === 'pageLink' ? block.linkKind || 'note' : 'note';
      const open = () => {
        if (target) actions.onOpenLinkedFile?.(target, kind);
      };
      if (kind === 'note') {
        return <SubpageLink block={block} notes={vaultNotes} onOpen={open} />;
      }
      const title = block.content || 'Open linked page';
      return (
        <button
          type="button"
          className="my-1 flex w-full items-center gap-2 rounded-md border border-zinc-200 px-3 py-2 text-left text-sm hover:bg-zinc-50"
          onClick={open}
        >
          <FileText className="h-4 w-4 text-zinc-500" />
          <span>{title}</span>
        </button>
      );
    }
    case 'paperCard':
      return (
        <div className="my-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm">
          <LegacyBold>{block.paperTitle || 'Paper'}</LegacyBold>
          {block.paperAuthors ? (
            <p className="mt-1 text-zinc-500">{block.paperAuthors}</p>
          ) : null}
          {block.paperAbstract ? (
            <p className="mt-2 text-zinc-600 line-clamp-4">{block.paperAbstract}</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.onChatWithPaper ? (
              <button
                type="button"
                className="rounded-md bg-zinc-900 px-2 py-1 text-xs text-white"
                onClick={() => actions.onChatWithPaper?.(block)}
              >
                Chat with paper
              </button>
            ) : null}
            {actions.onSaveClaimFromPaper ? (
              <button
                type="button"
                className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                onClick={() => actions.onSaveClaimFromPaper?.(block)}
              >
                Save claim
              </button>
            ) : null}
          </div>
          <div
            className="mt-2 outline-none text-zinc-700"
            contentEditable
            suppressContentEditableWarning
            onBlur={(e) => update({ content: e.currentTarget.textContent || '' })}
          >
            {block.content}
          </div>
        </div>
      );
    case 'referencesTable':
      return (
        <div className="my-3">
          <ReferencesTable
            records={block.records ?? []}
            onChange={(records, _detail) => update({ records })}
          />
        </div>
      );
    case 'columnList':
    case 'column':
      return (
        <div className="my-2 rounded border border-dashed border-zinc-300 p-2 text-xs text-zinc-500">
          Columns ({block.type})
        </div>
      );
    case 'table':
      return (
        <div className="my-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {(block.tableCells ?? []).map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="border border-zinc-200 px-2 py-1">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return (
        <LegacyHint className="my-1 text-xs text-zinc-500">
          <Minus className="inline h-3 w-3" /> {block.type}
        </LegacyHint>
      );
  }
}

function isImageIcon(icon: string): boolean {
  return /^(https?:|data:image\/)/i.test(icon) || /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(icon);
}

function subpageTitle(block: NoteBlock, note: WorkspaceFile | undefined): string {
  if (note) return noteDisplayTitle(note);
  const stored = block.content.trim();
  if (
    !stored ||
    isGeneratedNoteTitle(stored) ||
    stored === 'Untitled' ||
    stored === 'Untitled subpage' ||
    stored === 'Open linked page'
  ) {
    return 'New note';
  }
  return stored;
}

/** Emoji, or the page icon, then the underlined note title. */
function SubpageLink({
  block,
  notes,
  onOpen,
}: {
  block: NoteBlock;
  notes: WorkspaceFile[];
  onOpen: () => void;
}) {
  const note = block.linkTargetId
    ? notes.find((item) => item.id === block.linkTargetId)
    : undefined;
  const icon = note?.icon.trim() ?? '';
  const title = subpageTitle(block, note);
  return (
    <button
      type="button"
      data-subpage-link=""
      onClick={onOpen}
      className="inline-flex max-w-full items-center gap-1.5 rounded-sm text-left text-[16px] leading-[1.5] text-zinc-900 outline-none hover:bg-zinc-100 focus-visible:bg-zinc-100 cursor-pointer"
    >
      <SubpageGlyph icon={icon} />
      <span className="min-w-0 truncate underline">{title}</span>
    </button>
  );
}

function SubpageGlyph({ icon }: { icon: string }) {
  if (icon && isImageIcon(icon)) {
    return <img src={icon} alt="" className="h-4 w-4 shrink-0 rounded-[3px] object-contain" />;
  }
  if (icon) {
    return (
      <span className="shrink-0 text-[16px] leading-none" aria-hidden>
        {icon}
      </span>
    );
  }
  return <FileText className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />;
}

function LegacyBold({ children }: { children: React.ReactNode }) {
  return <p className="font-semibold text-zinc-900">{children}</p>;
}

function LegacyHint({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={className}>{children}</div>;
}