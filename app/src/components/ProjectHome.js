import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { FileText, Folder, MessageSquare, Pencil, Plus, Trash2, } from 'lucide-react';
import { effectiveFileProject, FILES_FOLDER, sidebarChatLabel } from '@shared/types';
export const ProjectHome = ({ projectFolder, project, files, onOpenFile, onCreateNote, onCreateChat, onImportFile, onImportFolder, onRename, onUpdateDescription, onUpdateEmoji, onDelete, }) => {
    const notes = files.filter((file) => file.type === 'note' &&
        effectiveFileProject(file, files) === projectFolder &&
        !file.name.startsWith('.'));
    const chats = files.filter((file) => file.type === 'chat' &&
        effectiveFileProject(file, files) === projectFolder);
    const projectFiles = files.filter((file) => {
        if (file.type !== 'file' && file.type !== 'folder')
            return false;
        if (!file.name || file.name.startsWith('.'))
            return false;
        const rel = file.folder ? `${file.folder}/${file.name}` : file.name;
        if (!rel.startsWith(`${FILES_FOLDER}/`))
            return false;
        return file.project === projectFolder;
    });
    const [editingName, setEditingName] = useState(false);
    const [nameDraft, setNameDraft] = useState(project.name);
    const [editingDescription, setEditingDescription] = useState(false);
    const [descriptionDraft, setDescriptionDraft] = useState(project.description ?? '');
    const commitName = () => {
        const next = nameDraft.trim();
        if (next && next !== project.name)
            onRename(next);
        setEditingName(false);
    };
    const commitDescription = () => {
        onUpdateDescription(descriptionDraft.trim());
        setEditingDescription(false);
    };
    return (_jsx("div", { className: "flex h-full min-h-0 flex-col overflow-y-auto bg-white", children: _jsxs("div", { className: "mx-auto w-full max-w-2xl px-8 py-10", children: [_jsxs(ProjectHomeHeader, { className: "mb-8", children: [_jsx("button", { type: "button", onClick: () => {
                                const next = window.prompt('Project emoji', project.emoji ?? '');
                                if (next !== null)
                                    onUpdateEmoji(next.trim());
                            }, className: "mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-[32px] hover:bg-zinc-200/80 transition", title: "Change emoji", children: project.emoji || _jsx(Folder, { className: "w-7 h-7 text-indigo-500" }) }), editingName ? (_jsx("input", { autoFocus: true, value: nameDraft, onChange: (event) => setNameDraft(event.target.value), onBlur: commitName, onKeyDown: (event) => {
                                if (event.key === 'Enter')
                                    commitName();
                                if (event.key === 'Escape')
                                    setEditingName(false);
                            }, className: "w-full text-3xl font-semibold text-zinc-900 border-b border-zinc-200 focus:outline-none focus:border-indigo-400 pb-1" })) : (_jsxs("button", { type: "button", onClick: () => {
                                setNameDraft(project.name);
                                setEditingName(true);
                            }, className: "group flex items-center gap-2 text-left", children: [_jsx("h1", { className: "text-3xl font-semibold text-zinc-900", children: project.name }), _jsx(Pencil, { className: "w-4 h-4 text-zinc-300 opacity-0 group-hover:opacity-100 transition" })] })), editingDescription ? (_jsx("textarea", { autoFocus: true, value: descriptionDraft, onChange: (event) => setDescriptionDraft(event.target.value), onBlur: commitDescription, placeholder: "What is this project about?", className: "mt-3 w-full min-h-[72px] rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/15" })) : (_jsx("button", { type: "button", onClick: () => {
                                setDescriptionDraft(project.description ?? '');
                                setEditingDescription(true);
                            }, className: "mt-2 block w-full text-left text-sm text-zinc-500 hover:text-zinc-700", children: project.description?.trim() || 'Add a short description…' }))] }), _jsx(Section, { title: "Notes", action: _jsx(GhostButton, { onClick: onCreateNote, icon: _jsx(Plus, { className: "w-3.5 h-3.5" }), children: "New note" }), children: notes.length === 0 ? (_jsx(EmptyRow, { children: "No notes in this project yet." })) : (notes.map((file) => (_jsx(RowButton, { icon: file.icon ? (_jsx("span", { className: "text-base", children: file.icon })) : (_jsx(FileText, { className: "w-4 h-4 text-zinc-400" })), label: file.name.replace(/\.md$/i, ''), onClick: () => onOpenFile(file.id) }, file.id)))) }), _jsx(Section, { title: "Chats", action: _jsx(GhostButton, { onClick: onCreateChat, icon: _jsx(Plus, { className: "w-3.5 h-3.5" }), children: "New chat" }), children: chats.length === 0 ? (_jsx(EmptyRow, { children: "No chats in this project yet." })) : (chats.map((file) => (_jsx(RowButton, { icon: _jsx(MessageSquare, { className: "w-4 h-4 text-indigo-600" }), label: sidebarChatLabel(file), onClick: () => onOpenFile(file.id) }, file.id)))) }), _jsx(Section, { title: "Files", action: _jsxs("div", { className: "flex gap-1", children: [_jsx(GhostButton, { onClick: onImportFile, icon: _jsx(Plus, { className: "w-3.5 h-3.5" }), children: "Add file" }), _jsx(GhostButton, { onClick: onImportFolder, icon: _jsx(Plus, { className: "w-3.5 h-3.5" }), children: "Add folder" })] }), children: projectFiles.length === 0 ? (_jsx(EmptyRow, { children: "No files in this project yet." })) : (projectFiles.map((file) => (_jsx(RowButton, { icon: file.type === 'folder' ? (_jsx(Folder, { className: "w-4 h-4 text-indigo-500" })) : (_jsx(FileText, { className: "w-4 h-4 text-zinc-400" })), label: file.name, onClick: () => {
                            if (file.type !== 'folder')
                                onOpenFile(file.id);
                        } }, file.id)))) }), _jsxs("button", { type: "button", onClick: onDelete, className: "mt-10 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-rose-600 hover:bg-rose-50", children: [_jsx(Trash2, { className: "w-4 h-4" }), "Delete project"] })] }) }));
};
function Section({ title, action, children, }) {
    return (_jsxs("section", { className: "mb-8", children: [_jsxs("div", { className: "mb-2 flex items-center justify-between gap-2", children: [_jsx("h2", { className: "text-[11px] font-semibold uppercase tracking-wide text-zinc-400", children: title }), action] }), _jsx("div", { className: "rounded-xl border border-zinc-200/80 divide-y divide-zinc-100", children: children })] }));
}
function RowButton({ icon, label, onClick, }) {
    return (_jsxs("button", { type: "button", onClick: onClick, className: "flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-zinc-700 hover:bg-zinc-50", children: [icon, _jsx("span", { className: "truncate", children: label })] }));
}
function GhostButton({ children, onClick, icon, }) {
    return (_jsxs("button", { type: "button", onClick: onClick, className: "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100", children: [icon, children] }));
}
function EmptyRow({ children }) {
    return _jsx("p", { className: "px-3 py-3 text-sm italic text-zinc-400", children: children });
}
function ProjectHomeHeader({ className, children, }) {
    return _jsx("header", { className: className, children: children });
}
