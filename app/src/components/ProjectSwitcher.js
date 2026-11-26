import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { Check, ChevronDown, Folder, GripVertical, Plus } from 'lucide-react';
export const ProjectSwitcher = ({ projects, order, active, onSelect, onReorder, onCreate, onOpenHome }) => {
    const [open, setOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [draftName, setDraftName] = useState('');
    const [draftEmoji, setDraftEmoji] = useState('');
    const [dragging, setDragging] = useState(null);
    const [dragOver, setDragOver] = useState(null);
    const rootRef = useRef(null);
    const byFolder = new Map(projects.map((project) => [project.folder, project]));
    const ordered = order
        .map((folder) => byFolder.get(folder))
        .filter((project) => Boolean(project));
    for (const project of projects) {
        if (!order.includes(project.folder))
            ordered.push(project);
    }
    const activeProject = active ? byFolder.get(active) : null;
    const label = activeProject?.name ?? 'All';
    const mark = activeProject ? (_jsx(ProjectMark, { emoji: activeProject.emoji })) : (_jsx(AllMark, {}));
    const close = () => {
        setOpen(false);
        setCreating(false);
        setDraftName('');
        setDraftEmoji('');
    };
    const submitCreate = async (event) => {
        event?.preventDefault();
        const name = draftName.trim();
        if (!name)
            return;
        const created = await onCreate(name, draftEmoji.trim() || undefined);
        if (!created)
            return;
        onSelect(created.folder);
        onOpenHome(created.folder);
        close();
    };
    const reorder = (from, to) => {
        if (from === to)
            return;
        const next = [...order];
        for (const folder of projects.map((p) => p.folder)) {
            if (!next.includes(folder))
                next.push(folder);
        }
        const fromIndex = next.indexOf(from);
        const toIndex = next.indexOf(to);
        if (fromIndex < 0 || toIndex < 0)
            return;
        next.splice(fromIndex, 1);
        next.splice(toIndex, 0, from);
        onReorder(next);
    };
    return (_jsxs("div", { ref: rootRef, className: "relative px-2.5 pb-1.5", children: [_jsxs("button", { type: "button", onClick: () => setOpen((value) => !value), className: "group flex w-full items-center gap-2 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-left shadow-[0_2px_6px_-1px_rgba(0,0,0,0.07)] hover:border-zinc-300/90 transition-all", children: [mark, _jsx("span", { className: "min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-800", onDoubleClick: (event) => {
                            event.stopPropagation();
                            if (active)
                                onOpenHome(active);
                        }, children: label }), _jsx(ChevronDown, { className: `w-3.5 h-3.5 text-zinc-400 shrink-0 transition ${open ? 'rotate-180' : ''}` })] }), open && (_jsxs("div", { className: "absolute left-2.5 right-2.5 top-full z-40 mt-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg text-[11px]", children: [_jsxs("button", { type: "button", onClick: () => {
                            onSelect(null);
                            close();
                        }, className: "w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-100 text-left", children: [_jsx(AllMark, {}), _jsx("span", { className: "flex-1 truncate", children: "All" }), active === null && _jsx(Check, { className: "w-3 h-3 text-zinc-500" })] }), ordered.map((project) => {
                        const selected = project.folder === active;
                        const isDrop = dragOver === project.folder;
                        return (_jsxs("div", { onDragOver: (event) => {
                                event.preventDefault();
                                setDragOver(project.folder);
                            }, onDrop: (event) => {
                                event.preventDefault();
                                const from = dragging ?? event.dataTransfer.getData('text/plain');
                                if (from)
                                    reorder(from, project.folder);
                                setDragging(null);
                                setDragOver(null);
                            }, className: `flex items-center gap-1 rounded-md ${isDrop ? 'bg-indigo-50' : ''}`, children: [_jsx("button", { type: "button", draggable: true, onDragStart: () => setDragging(project.folder), onDragEnd: () => {
                                        setDragging(null);
                                        setDragOver(null);
                                    }, className: "p-1 text-zinc-300 hover:text-zinc-500 cursor-grab", "aria-label": "Drag to reorder", children: _jsx(GripVertical, { className: "w-3 h-3" }) }), _jsxs("button", { type: "button", onClick: () => {
                                        onSelect(project.folder);
                                        onOpenHome(project.folder);
                                        close();
                                    }, className: "flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 rounded-md hover:bg-zinc-100 text-left", children: [_jsx(ProjectMark, { emoji: project.emoji }), _jsx("span", { className: "flex-1 truncate", children: project.name }), selected && _jsx(Check, { className: "w-3 h-3 text-zinc-500" })] })] }, project.folder));
                    }), _jsx("div", { className: "my-1 border-t border-zinc-100" }), creating ? (_jsxs("form", { onSubmit: (event) => void submitCreate(event), className: "space-y-1.5 p-1", children: [_jsxs(CreateFormRow, { className: "flex items-center gap-2", children: [_jsx("input", { value: draftEmoji, onChange: (event) => setDraftEmoji(event.target.value), placeholder: "\uD83D\uDCC1", maxLength: 4, className: "w-10 rounded-md border border-zinc-200 px-1 py-1 text-center text-[13px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20", "aria-label": "Emoji" }), _jsx("input", { autoFocus: true, value: draftName, onChange: (event) => setDraftName(event.target.value), placeholder: "Project name", className: "min-w-0 flex-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20" })] }), _jsxs("div", { className: "flex gap-1", children: [_jsx("button", { type: "submit", className: "flex-1 rounded-md bg-zinc-900 px-2 py-1 text-[10px] font-medium text-white", children: "Create" }), _jsx("button", { type: "button", onClick: () => setCreating(false), className: "rounded-md px-2 py-1 text-[10px] text-zinc-500 hover:bg-zinc-100", children: "Cancel" })] })] })) : (_jsxs("button", { type: "button", onClick: () => setCreating(true), className: "w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-100 text-left text-zinc-700", children: [_jsx(Plus, { className: "w-3 h-3 text-zinc-500" }), _jsx("span", { children: "New project" })] }))] })), open && (_jsx("button", { type: "button", "aria-label": "Close menu", className: "fixed inset-0 z-30 cursor-default", onClick: close }))] }));
};
function CreateFormRow({ className, children }) {
    return _jsx("div", { className: className, children: children });
}
function AllMark() {
    return (_jsx("span", { className: "flex h-4 w-4 shrink-0 items-center justify-center text-[13px] leading-none", "aria-hidden": true, children: "\u221E" }));
}
function ProjectMark({ emoji }) {
    const glyph = emoji?.trim();
    if (glyph) {
        return (_jsx("span", { className: "flex h-4 w-4 shrink-0 items-center justify-center text-[15px] leading-none", "aria-hidden": true, children: glyph }));
    }
    return (_jsx("span", { className: "flex h-4 w-4 shrink-0 items-center justify-center", "aria-hidden": true, children: _jsx(Folder, { className: "h-3.5 w-3.5 text-indigo-500" }) }));
}
