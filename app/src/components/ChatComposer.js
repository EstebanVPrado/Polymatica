import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronRight, File, FileText, MessageSquare, Orbit, Plus, ArrowUp, X, } from 'lucide-react';
import { LiteratureFieldPicker } from './LiteratureFieldPicker';
const CHAT_MODE_OPTIONS = [
    {
        id: 'agent',
        label: 'Chat',
        detail: 'A normal conversation',
        icon: MessageSquare,
        textClass: 'text-emerald-900',
        chipClass: 'bg-emerald-200 text-emerald-900 hover:bg-emerald-300',
    },
    {
        id: 'literature',
        label: 'Literature Review',
        detail: 'Search papers and draft a review',
        icon: BookOpen,
        textClass: 'text-orange-900',
        chipClass: 'bg-orange-200 text-orange-900 hover:bg-orange-300',
    },
    {
        id: 'polymath',
        label: 'Polymath',
        detail: 'Compare claims across fields',
        icon: Orbit,
        textClass: 'text-violet-900',
        chipClass: 'bg-violet-200 text-violet-900 hover:bg-violet-300',
    },
];
function modeOption(mode) {
    return CHAT_MODE_OPTIONS.find((option) => option.id === mode) ?? CHAT_MODE_OPTIONS[0];
}
function composerPlaceholder(mode) {
    if (mode === 'literature')
        return 'Ask a research question…';
    if (mode === 'polymath')
        return 'Compare claims across fields…';
    return 'How can I help you today?';
}
function AttachmentGlyph({ attachment }) {
    if (attachment.previewUrl) {
        return (_jsx("img", { src: attachment.previewUrl, alt: "", className: "h-9 w-9 rounded-lg object-cover border border-zinc-200 shrink-0" }));
    }
    const Icon = attachment.kind === 'chat' ? MessageSquare : attachment.kind === 'note' ? FileText : File;
    return (_jsx("span", { className: "flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-600 shrink-0", children: attachment.icon ? (_jsx("span", { className: "text-base leading-none", children: attachment.icon })) : (_jsx(Icon, { className: "w-4 h-4" })) }));
}
function AttachmentChip({ attachment, onRemove, highlighted, }) {
    return (_jsxs("div", { className: `relative flex items-center gap-2 max-w-[220px] rounded-xl border border-zinc-200 bg-white px-1.5 py-1.5 ${highlighted ? 'attach-flash' : ''}`, children: [_jsx(AttachmentGlyph, { attachment: attachment }), _jsxs("span", { className: "min-w-0 pr-0.5", children: [_jsx("span", { className: "block truncate text-xs font-medium text-zinc-800", children: attachment.name }), _jsx("span", { className: "block truncate text-[10px] text-zinc-400", children: attachment.detail })] }), onRemove && (_jsx("button", { type: "button", onClick: onRemove, className: "absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-zinc-700 text-white shadow-sm cursor-pointer", title: "Remove", "aria-label": `Remove ${attachment.name}`, children: _jsx(X, { className: "w-2.5 h-2.5" }) }))] }));
}
function QuoteCard({ quote, onRemove, }) {
    const textRef = useRef(null);
    const [expanded, setExpanded] = useState(false);
    const [overflows, setOverflows] = useState(false);
    const interactive = overflows || expanded;
    useLayoutEffect(() => {
        const el = textRef.current;
        if (!el || expanded)
            return;
        setOverflows(el.scrollHeight > el.clientHeight + 1);
    }, [quote.text, expanded]);
    return (_jsxs("div", { className: "flex w-full min-w-0 max-w-full items-stretch gap-2.5 rounded-xl border border-zinc-200 bg-white py-2 pl-2.5 pr-1.5", children: [_jsx("span", { "aria-hidden": true, className: "w-0.5 shrink-0 rounded-full bg-zinc-300" }), _jsxs("div", { role: interactive ? 'button' : undefined, tabIndex: interactive ? 0 : undefined, "aria-expanded": interactive ? expanded : undefined, onClick: () => {
                    if (interactive)
                        setExpanded((open) => !open);
                }, onKeyDown: (event) => {
                    if (!interactive)
                        return;
                    if (event.key !== 'Enter' && event.key !== ' ')
                        return;
                    event.preventDefault();
                    setExpanded((open) => !open);
                }, className: `min-w-0 flex-1 text-left ${interactive ? 'cursor-pointer' : ''}`, title: interactive ? (expanded ? 'Show less' : 'Show full quote') : undefined, children: [_jsx("span", { className: "block truncate text-[10px] font-medium text-zinc-400", children: quote.sourceName }), _jsx("p", { ref: textRef, className: `mt-0.5 break-words text-[13px] leading-5 text-zinc-800 ${expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`, children: quote.text })] }), onRemove && (_jsx("button", { type: "button", onClick: onRemove, className: "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-white shadow-sm cursor-pointer", title: "Remove quote", "aria-label": `Remove quote from ${quote.sourceName}`, children: _jsx(X, { className: "w-2.5 h-2.5" }) }))] }));
}
export function QuoteList({ quotes, onRemove, }) {
    if (quotes.length === 0)
        return null;
    return (_jsx("div", { className: "flex w-full min-w-0 flex-col gap-2", children: quotes.map((quote) => (_jsx(QuoteCard, { quote: quote, onRemove: onRemove ? () => onRemove(quote.id) : undefined }, quote.id))) }));
}
const SOURCE_FILTER_MIN = 8;
/** A note or whole PDF chosen from Add. A PDF page chip from the viewer is separate. */
export function matchesComposerSource(attachment, fileId, kind) {
    if (attachment.fileId !== fileId || attachment.kind !== kind)
        return false;
    if (kind === 'file' && attachment.id.includes(':page:'))
        return false;
    return true;
}
function sourceLabel(file, kind) {
    if (kind === 'note')
        return file.name.replace(/\.md$/i, '');
    return file.name;
}
function SourceMenu({ kind, files, attachments, query, onQueryChange, onToggle, filterRef, }) {
    const heading = kind === 'note' ? 'Notes' : 'PDFs';
    const empty = kind === 'note' ? 'No notes in this workspace' : 'No PDFs in this workspace';
    const needle = query.trim().toLowerCase();
    const sorted = [...files].sort((a, b) => sourceLabel(a, kind).localeCompare(sourceLabel(b, kind), undefined, { sensitivity: 'base' }));
    const visible = needle
        ? sorted.filter((file) => sourceLabel(file, kind).toLowerCase().includes(needle))
        : sorted;
    const Icon = kind === 'note' ? FileText : File;
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: heading }), files.length > SOURCE_FILTER_MIN && (_jsx("div", { className: "px-1.5 pb-1", children: _jsx("input", { ref: filterRef, value: query, onChange: (event) => onQueryChange(event.target.value), onKeyDown: (event) => {
                        if (event.key === 'Enter')
                            event.preventDefault();
                    }, placeholder: kind === 'note' ? 'Filter notes' : 'Filter PDFs', autoComplete: "off", className: "w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-300" }) })), _jsx("div", { className: "max-h-64 overflow-y-auto", children: files.length === 0 ? (_jsx("div", { className: "px-2.5 py-2 text-xs text-zinc-400", children: empty })) : visible.length === 0 ? (_jsx("div", { className: "px-2.5 py-2 text-xs text-zinc-400", children: "No matches" })) : (visible.map((file) => {
                    const active = attachments.some((item) => matchesComposerSource(item, file.id, kind));
                    const name = sourceLabel(file, kind);
                    return (_jsxs("button", { type: "button", role: "menuitemcheckbox", "aria-checked": active, onMouseDown: (event) => event.preventDefault(), onClick: () => onToggle(file), className: "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-zinc-700 hover:bg-zinc-100 text-left cursor-pointer", children: [_jsxs("span", { className: "flex min-w-0 items-center gap-2", children: [file.icon ? (_jsx("span", { className: "w-4 shrink-0 text-center text-sm leading-none", children: file.icon })) : (_jsx(Icon, { className: "h-3.5 w-3.5 shrink-0 text-zinc-500" })), _jsx("span", { className: "truncate", children: name })] }), active && _jsx(Check, { className: "w-3.5 h-3.5 text-indigo-600 shrink-0" })] }, file.id));
                })) })] }));
}
export function AttachmentRow({ attachments, onRemove, highlightedId, highlightNonce, }) {
    if (attachments.length === 0)
        return null;
    return (_jsx("div", { className: "flex flex-wrap gap-2", children: attachments.map((attachment) => {
            const highlighted = highlightedId === attachment.id;
            return (_jsx(AttachmentChip, { attachment: attachment, highlighted: highlighted, onRemove: onRemove ? () => onRemove(attachment.id) : undefined }, highlighted ? `${attachment.id}:${highlightNonce ?? 0}` : attachment.id));
        }) }));
}
export const ChatComposer = ({ fileId, input, onInputChange, inputRef, autoFocus = false, onSubmit, canSend, attachments, highlightedAttachmentId, highlightNonce, onRemoveAttachment, quotes, onRemoveQuote, notes, pdfs, onToggleSource, chatMode, onChangeChatMode, models, activeModel, onChangeModel, popoverDirection = 'up', literatureScopes, onChangeLiteratureScopes, keyWarning, }) => {
    const [addMenuOpen, setAddMenuOpen] = useState(false);
    const [addPanel, setAddPanel] = useState(null);
    const [sourceQuery, setSourceQuery] = useState('');
    const [submenuSide, setSubmenuSide] = useState('right');
    const [showModelDropdown, setShowModelDropdown] = useState(false);
    const [showModeDropdown, setShowModeDropdown] = useState(false);
    const [showFieldPicker, setShowFieldPicker] = useState(false);
    const modeMenuRef = useRef(null);
    const addMenuRef = useRef(null);
    const addPanelRef = useRef(null);
    const sourceFilterRef = useRef(null);
    const popoverPositionClass = popoverDirection === 'down' ? 'top-11' : 'bottom-11';
    const mode = modeOption(chatMode);
    const ModeIcon = mode.icon;
    const isLiterature = chatMode === 'literature';
    const closeAddMenu = () => {
        setAddMenuOpen(false);
        setAddPanel(null);
        setSourceQuery('');
    };
    useEffect(() => {
        closeAddMenu();
        setShowModelDropdown(false);
        setShowModeDropdown(false);
        setShowFieldPicker(false);
    }, [fileId]);
    useEffect(() => {
        setShowModeDropdown(false);
        setShowModelDropdown(false);
        closeAddMenu();
        if (chatMode !== 'literature')
            setShowFieldPicker(false);
    }, [chatMode]);
    useEffect(() => {
        if (!showModeDropdown)
            return;
        const onPointer = (event) => {
            const target = event.target;
            if (target instanceof Node && modeMenuRef.current?.contains(target))
                return;
            setShowModeDropdown(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape')
                setShowModeDropdown(false);
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [showModeDropdown]);
    useEffect(() => {
        if (!addMenuOpen)
            return;
        const onPointer = (event) => {
            const target = event.target;
            if (target instanceof Node && addMenuRef.current?.contains(target))
                return;
            closeAddMenu();
        };
        const onKey = (event) => {
            if (event.key === 'Escape')
                closeAddMenu();
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [addMenuOpen]);
    useLayoutEffect(() => {
        if (!addMenuOpen || !addPanel)
            return;
        const panel = addPanelRef.current;
        if (!panel)
            return;
        const rect = panel.getBoundingClientRect();
        const submenuWidth = 264;
        const overflowRight = rect.right + submenuWidth > window.innerWidth - 8;
        setSubmenuSide(overflowRight && rect.left - submenuWidth > 8 ? 'left' : 'right');
        sourceFilterRef.current?.focus();
    }, [addMenuOpen, addPanel, popoverDirection]);
    const closeMenus = () => {
        closeAddMenu();
        setShowModelDropdown(false);
        setShowModeDropdown(false);
        setShowFieldPicker(false);
    };
    const openAddPanel = (panel) => {
        setAddPanel((current) => (current === panel ? null : panel));
        setSourceQuery('');
    };
    const submit = () => {
        if (!canSend)
            return;
        closeMenus();
        onSubmit();
    };
    return (_jsxs("div", { className: "w-full max-w-2xl mx-auto", children: [keyWarning && (_jsx("div", { role: "alert", className: "mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950", children: keyWarning })), _jsxs("form", { onSubmit: (event) => {
                    event.preventDefault();
                    submit();
                }, className: "relative rounded-2xl border border-zinc-300 bg-white shadow-md overflow-visible", children: [(attachments.length > 0 || quotes.length > 0) && (_jsxs("div", { className: "space-y-2 px-3 pt-3", children: [attachments.length > 0 && (_jsx(AttachmentRow, { attachments: attachments, onRemove: onRemoveAttachment, highlightedId: highlightedAttachmentId, highlightNonce: highlightNonce })), _jsx(QuoteList, { quotes: quotes, onRemove: onRemoveQuote })] })), _jsx("textarea", { ref: inputRef, rows: 1, value: input, autoFocus: autoFocus, onChange: (event) => onInputChange(event.target.value), onKeyDown: (event) => {
                            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing)
                                return;
                            event.preventDefault();
                            submit();
                        }, placeholder: composerPlaceholder(chatMode), className: "w-full resize-none bg-transparent text-sm leading-5 text-zinc-900 placeholder:text-zinc-500 focus:outline-none px-4 pt-3.5 pb-2" }), _jsxs("div", { className: "flex items-center gap-2 px-2.5 pb-2.5 pt-0.5", children: [_jsxs("div", { className: "relative shrink-0", ref: addMenuRef, children: [_jsx("button", { type: "button", "aria-haspopup": "menu", "aria-expanded": addMenuOpen, "aria-label": "Add", title: "Add", onMouseDown: (event) => event.preventDefault(), onClick: () => {
                                            if (addMenuOpen)
                                                closeAddMenu();
                                            else
                                                setAddMenuOpen(true);
                                            setShowModelDropdown(false);
                                            setShowModeDropdown(false);
                                            setShowFieldPicker(false);
                                        }, className: `w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${addMenuOpen
                                            ? 'bg-zinc-200/80 text-zinc-900'
                                            : 'text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900'}`, children: _jsx(Plus, { className: "w-4 h-4" }) }), addMenuOpen && (_jsxs("div", { ref: addPanelRef, role: "menu", "aria-label": "Add", className: `absolute ${popoverPositionClass} left-0 w-52 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`, children: [_jsx("div", { className: "px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: "Add" }), ([
                                                { id: 'note', label: 'Note', Icon: FileText },
                                                { id: 'pdf', label: 'PDF', Icon: File },
                                            ]).map((row) => (_jsxs("button", { type: "button", role: "menuitem", "aria-expanded": addPanel === row.id, onMouseDown: (event) => event.preventDefault(), onClick: () => openAddPanel(row.id), className: `w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs text-zinc-800 cursor-pointer ${addPanel === row.id ? 'bg-zinc-100' : 'hover:bg-zinc-100'}`, children: [_jsxs("span", { className: "flex min-w-0 items-center gap-2", children: [_jsx(row.Icon, { className: "h-3.5 w-3.5 shrink-0 text-zinc-500" }), _jsx("span", { children: row.label })] }), _jsx(ChevronRight, { className: "h-3.5 w-3.5 shrink-0 text-zinc-400" })] }, row.id))), addPanel && (_jsx("div", { role: "menu", "aria-label": addPanel === 'note' ? 'Notes' : 'PDFs', className: `absolute ${submenuSide === 'left' ? 'right-full mr-1' : 'left-full ml-1'} ${popoverDirection === 'down' ? 'top-0' : 'bottom-0'} w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`, children: _jsx(SourceMenu, { kind: addPanel === 'note' ? 'note' : 'file', files: addPanel === 'note' ? notes : pdfs, attachments: attachments, query: sourceQuery, onQueryChange: setSourceQuery, onToggle: (file) => onToggleSource(file, addPanel === 'note' ? 'note' : 'file'), filterRef: sourceFilterRef }) }))] }))] }), _jsxs("div", { className: "relative shrink-0", ref: modeMenuRef, children: [_jsxs("button", { type: "button", "aria-haspopup": "listbox", "aria-expanded": showModeDropdown, "aria-label": "Chat mode", title: "Chat mode (Shift+Tab)", onMouseDown: (event) => event.preventDefault(), onClick: () => {
                                            setShowModeDropdown((open) => !open);
                                            setShowModelDropdown(false);
                                            closeAddMenu();
                                            setShowFieldPicker(false);
                                        }, className: `inline-flex h-7 items-center gap-1.5 rounded-full pl-2.5 pr-2 text-[13px] font-medium leading-none transition cursor-pointer ${mode.chipClass}`, children: [_jsx(ModeIcon, { className: "h-3.5 w-3.5 shrink-0", strokeWidth: 2 }), _jsx("span", { className: "whitespace-nowrap", children: mode.label }), _jsx(ChevronDown, { className: "h-3 w-3 shrink-0 opacity-80", strokeWidth: 2.25 })] }), showModeDropdown && (_jsxs("div", { role: "listbox", "aria-label": "Chat mode", className: `absolute ${popoverPositionClass} left-0 w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`, children: [_jsx("div", { className: "px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: "Chat mode" }), CHAT_MODE_OPTIONS.map((option) => {
                                                const selected = option.id === chatMode;
                                                const OptionIcon = option.icon;
                                                return (_jsxs("button", { type: "button", role: "option", "aria-selected": selected, onMouseDown: (event) => event.preventDefault(), onClick: () => {
                                                        if (option.id !== 'literature')
                                                            setShowFieldPicker(false);
                                                        onChangeChatMode(option.id);
                                                        setShowModeDropdown(false);
                                                    }, className: "w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left hover:bg-zinc-100 cursor-pointer", children: [_jsxs("span", { className: "flex min-w-0 items-center gap-2", children: [_jsx(OptionIcon, { className: `h-3.5 w-3.5 shrink-0 ${option.textClass}`, strokeWidth: 2 }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: `block text-xs font-medium ${option.textClass}`, children: option.label }), _jsx("span", { className: "block text-[10px] text-zinc-400", children: option.detail })] })] }), selected && _jsx(Check, { className: `w-3.5 h-3.5 shrink-0 ${option.textClass}` })] }, option.id));
                                            }), _jsx("div", { className: "px-2.5 pt-1 pb-0.5 text-[10px] text-zinc-400", children: "Shift+Tab to switch" })] }))] }), _jsx("div", { className: "flex-1 min-w-2" }), _jsxs("div", { className: "relative shrink-0", children: [_jsxs("button", { type: "button", onClick: () => {
                                            setShowModelDropdown((open) => !open);
                                            closeAddMenu();
                                            setShowModeDropdown(false);
                                            setShowFieldPicker(false);
                                        }, className: "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-200/60 transition cursor-pointer", title: "Select OpenRouter Model", children: [_jsx("span", { className: "truncate max-w-[140px]", children: activeModel.name }), _jsx(ChevronDown, { className: "w-3.5 h-3.5 text-zinc-500 shrink-0" })] }), showModelDropdown && (_jsxs("div", { className: `absolute ${popoverPositionClass} right-0 w-64 rounded-2xl bg-white border border-zinc-200 shadow-xl p-1.5 z-30`, children: [_jsx("div", { className: "px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400", children: "OpenRouter Models" }), models.map((model) => {
                                                const isSelected = model.id === activeModel.id;
                                                return (_jsxs("button", { type: "button", onClick: () => {
                                                        onChangeModel(model.id);
                                                        setShowModelDropdown(false);
                                                    }, className: "w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs hover:bg-zinc-100 text-left cursor-pointer", children: [_jsxs("div", { children: [_jsx("div", { className: "font-medium text-zinc-800", children: model.name }), _jsxs("div", { className: "text-[10px] text-zinc-400", children: [model.providerLabel, " \u2022 ", model.contextWindow] })] }), isSelected && _jsx(Check, { className: "w-3.5 h-3.5 text-indigo-600 shrink-0" })] }, model.id));
                                            })] }))] }), _jsx("button", { type: "submit", disabled: !canSend, className: `w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 ${canSend
                                    ? 'bg-zinc-200/80 text-zinc-500 hover:bg-zinc-300 hover:text-zinc-800 cursor-pointer'
                                    : 'bg-zinc-200/80 text-zinc-400 cursor-default'}`, title: "Send", children: _jsx(ArrowUp, { className: "w-4 h-4" }) })] })] }), _jsx("div", { className: "mt-1.5 flex h-8 items-center px-1", children: isLiterature && (_jsx(LiteratureFieldPicker, { open: showFieldPicker, onOpenChange: (next) => {
                        setShowFieldPicker(next);
                        if (next) {
                            closeAddMenu();
                            setShowModelDropdown(false);
                            setShowModeDropdown(false);
                        }
                    }, scopes: literatureScopes, onChange: onChangeLiteratureScopes, popoverClassName: "bottom-11" })) })] }));
};
