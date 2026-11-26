import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
export const ProjectFilePreview = ({ file }) => {
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        let cancelled = false;
        setPreview(null);
        void window.daedalus.previewFile(file.id).then((next) => {
            if (!cancelled)
                setPreview(next);
        });
        return () => {
            cancelled = true;
        };
    }, [file.id]);
    return (_jsxs("div", { className: "flex h-full min-h-0 flex-col bg-white", children: [_jsxs("div", { className: "flex items-center justify-between gap-3 border-b border-zinc-200 px-6 py-3", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("div", { className: "truncate text-sm font-medium text-zinc-900", children: file.name }), _jsx("div", { className: "truncate text-[11px] text-zinc-400", title: file.localPath, children: file.localPath })] }), _jsx("button", { type: "button", onClick: () => void window.daedalus.revealFile(file.id), className: "shrink-0 rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] text-zinc-700 hover:bg-zinc-50 cursor-pointer", children: "Show in Finder" })] }), _jsxs("div", { className: "min-h-0 flex-1 overflow-auto px-6 py-5", children: [preview?.kind === 'image' && preview.dataUrl && (_jsx("img", { src: preview.dataUrl, alt: file.name, className: "max-w-full rounded-lg border border-zinc-200" })), preview?.kind === 'text' && (_jsx("pre", { className: "whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-zinc-800", children: preview.text })), preview?.kind === 'none' && (_jsx("p", { className: "text-sm text-zinc-500", children: "This file is stored in the project folder. Open it in Finder to view it with another app." }))] })] }));
};
