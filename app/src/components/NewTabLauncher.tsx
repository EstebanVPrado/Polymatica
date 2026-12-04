import { useRef, useState } from 'react';
import { ChevronLeft, File, FileText, MessageSquare } from 'lucide-react';
import type { WorkspaceFile } from '@shared/types';
import { PdfPageIcon } from './PdfPageIcon';

type CardId = 'note' | 'chat' | 'pdf';

const CARDS: { id: CardId; label: string; title: string; icon: typeof FileText }[] = [
  { id: 'note', label: 'Note', title: 'New note', icon: FileText },
  { id: 'chat', label: 'Chat', title: 'New chat', icon: MessageSquare },
  { id: 'pdf', label: 'PDF', title: 'Open a PDF from this workspace', icon: File },
];

export function NewTabLauncher({
  pdfs,
  onCreateNote,
  onCreateChat,
  onOpenPdf,
  onAddPdf,
}: {
  pdfs: WorkspaceFile[];
  onCreateNote: () => Promise<void>;
  onCreateChat: () => Promise<void>;
  onOpenPdf: (file: WorkspaceFile) => Promise<void>;
  onAddPdf: () => Promise<void>;
}) {
  const [pickingPdf, setPickingPdf] = useState(false);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);

  const run = (task: () => Promise<void>) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    void task().finally(() => {
      pendingRef.current = false;
      setPending(false);
    });
  };

  const openPdfCard = () => {
    if (pdfs.length === 1) {
      run(() => onOpenPdf(pdfs[0]));
      return;
    }
    setPickingPdf(true);
  };

  return (
    <div className="flex h-full min-h-0 items-center justify-center bg-transparent px-6">
      {pickingPdf ? (
        <div className="flex max-h-[70%] w-full max-w-md flex-col gap-3">
          <button
            type="button"
            onClick={() => setPickingPdf(false)}
            className="flex w-fit cursor-pointer items-center gap-1 rounded-md px-1 py-1 text-[13px] text-zinc-500 transition hover:bg-white/60 hover:text-zinc-800"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            New tab
          </button>
          {pdfs.length === 0 ? (
            <p className="px-1 text-sm text-zinc-500">No PDFs in this workspace.</p>
          ) : (
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
              {pdfs.map((pdf) => (
                <button
                  key={pdf.id}
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => onOpenPdf(pdf))}
                  className="liquid-glass-control flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-left text-[13px] text-zinc-800 transition enabled:hover:bg-white/90 disabled:cursor-default disabled:opacity-60"
                >
                  <PdfPageIcon className="h-4 w-4 shrink-0 text-rose-600" />
                  <span className="truncate">{pdf.name}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => run(onAddPdf)}
            className="cursor-pointer rounded-xl border border-dashed border-white/70 px-4 py-3 text-left text-[13px] text-zinc-600 transition enabled:hover:border-white enabled:hover:bg-white/60 disabled:cursor-default disabled:opacity-60"
          >
            Add PDF…
          </button>
        </div>
      ) : (
        <div
          role="group"
          aria-label="New tab"
          className={`grid w-full max-w-[31rem] grid-cols-3 gap-3 sm:gap-4 ${
            pending ? 'pointer-events-none opacity-60' : ''
          }`}
        >
          {CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                title={card.title}
                disabled={pending}
                onClick={() => {
                  if (card.id === 'pdf') {
                    openPdfCard();
                    return;
                  }
                  if (card.id === 'note') {
                    run(onCreateNote);
                    return;
                  }
                  run(onCreateChat);
                }}
                className="liquid-glass-control flex h-28 min-w-0 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl text-zinc-800 transition enabled:hover:bg-white/90"
              >
                <Icon className="h-5 w-5 text-zinc-600" strokeWidth={1.75} />
                <span className="px-2 text-center text-[13px] leading-tight">{card.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
