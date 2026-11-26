import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { BookOpen, ChevronLeft, File, FileText, MessageSquare, Orbit } from 'lucide-react';
const CARDS = [
    { id: 'note', label: 'Note', title: 'New note', icon: FileText },
    { id: 'agent', label: 'Chat', title: 'New chat', icon: MessageSquare },
    {
        id: 'literature',
        label: 'Literature Review',
        title: 'Search papers and draft a review',
        icon: BookOpen,
    },
    {
        id: 'polymath',
        label: 'Polymath',
        title: 'Compare claims across fields',
        icon: Orbit,
    },
    { id: 'pdf', label: 'PDF', title: 'Open a PDF from this workspace', icon: File },
];
export function NewTabLauncher({ pdfs, onCreateNote, onCreateChat, onOpenPdf, onAddPdf, }) {
    const [pickingPdf, setPickingPdf] = useState(false);
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const run = (task) => {
        if (pendingRef.current)
            return;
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
    return (_jsx("div", { className: "flex h-full min-h-0 items-center justify-center bg-white px-6", children: pickingPdf ? (_jsxs("div", { className: "flex max-h-[70%] w-full max-w-md flex-col gap-3", children: [_jsxs("button", { type: "button", onClick: () => setPickingPdf(false), className: "flex w-fit cursor-pointer items-center gap-1 rounded-md px-1 py-1 text-[13px] text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800", children: [_jsx(ChevronLeft, { className: "h-3.5 w-3.5" }), "New tab"] }), pdfs.length === 0 ? (_jsx("p", { className: "px-1 text-sm text-zinc-500", children: "No PDFs in this workspace." })) : (_jsx("div", { className: "flex min-h-0 flex-col gap-2 overflow-y-auto", children: pdfs.map((pdf) => (_jsxs("button", { type: "button", disabled: pending, onClick: () => run(() => onOpenPdf(pdf)), className: "flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-300/80 bg-white px-4 py-3 text-left text-[13px] text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-default disabled:opacity-60", children: [_jsx(File, { className: "h-4 w-4 shrink-0 text-zinc-500" }), _jsx("span", { className: "truncate", children: pdf.name })] }, pdf.id))) })), _jsx("button", { type: "button", disabled: pending, onClick: () => run(onAddPdf), className: "cursor-pointer rounded-xl border border-dashed border-zinc-300 px-4 py-3 text-left text-[13px] text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-default disabled:opacity-60", children: "Add PDF\u2026" })] })) : (_jsx("div", { role: "group", "aria-label": "New tab", className: `grid w-full max-w-[31rem] grid-cols-3 gap-3 sm:gap-4 ${pending ? 'pointer-events-none opacity-60' : ''}`, children: CARDS.map((card) => {
                const Icon = card.icon;
                return (_jsxs("button", { type: "button", title: card.title, disabled: pending, onClick: () => {
                        if (card.id === 'pdf') {
                            openPdfCard();
                            return;
                        }
                        if (card.id === 'note') {
                            run(onCreateNote);
                            return;
                        }
                        const mode = card.id;
                        run(() => onCreateChat(mode));
                    }, className: "flex h-28 min-w-0 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-zinc-300/80 bg-white text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50", children: [_jsx(Icon, { className: "h-5 w-5 text-zinc-600", strokeWidth: 1.75 }), _jsx("span", { className: "px-2 text-center text-[13px] leading-tight", children: card.label })] }, card.id));
            }) })) }));
}
