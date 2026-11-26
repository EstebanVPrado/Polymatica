import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Box, Eye, EyeOff, Smile, Trash2, X } from 'lucide-react';
import { providerIsConfigured } from '@shared/types';
import { AnchoredEmojiPicker } from './EmojiPicker';
const SECTIONS = [
    { id: 'general', label: 'General', icon: Smile },
    { id: 'models', label: 'Models', icon: Box },
];
const fieldClass = 'w-full rounded-md bg-white border border-zinc-200 focus:border-zinc-400 px-2.5 py-1.5 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none';
const nameFieldClass = 'w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none';
export const SettingsPage = ({ settings, onUpdateSettings, workspaceName, workspaceEmoji, onUpdateWorkspace, onCloseSettings, }) => {
    const [section, setSection] = useState('general');
    const [editingProviderId, setEditingProviderId] = useState(null);
    const [revealedKeyId, setRevealedKeyId] = useState(null);
    const [nameDraft, setNameDraft] = useState(workspaceName);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const emojiAnchorRef = useRef(null);
    const nameDraftRef = useRef(nameDraft);
    const workspaceNameRef = useRef(workspaceName);
    const onUpdateWorkspaceRef = useRef(onUpdateWorkspace);
    nameDraftRef.current = nameDraft;
    workspaceNameRef.current = workspaceName;
    onUpdateWorkspaceRef.current = onUpdateWorkspace;
    useEffect(() => {
        if (document.activeElement?.id === 'workspace-name')
            return;
        setNameDraft(workspaceName);
    }, [workspaceName]);
    const commitName = () => {
        const trimmed = nameDraftRef.current.trim();
        if (!trimmed || trimmed === workspaceNameRef.current) {
            setNameDraft(workspaceNameRef.current);
            return;
        }
        onUpdateWorkspaceRef.current({ name: trimmed });
    };
    useEffect(() => {
        return () => {
            const trimmed = nameDraftRef.current.trim();
            if (trimmed && trimmed !== workspaceNameRef.current) {
                onUpdateWorkspaceRef.current({ name: trimmed });
            }
        };
    }, []);
    const patchProvider = (provider, patch, logDetail) => {
        const nextProviders = settings.providers.map((p) => {
            if (p.id !== provider.id)
                return p;
            const next = { ...p, ...patch };
            return { ...next, enabled: providerIsConfigured(next) };
        });
        onUpdateSettings({ ...settings, providers: nextProviders }, logDetail);
    };
    return (_jsxs("div", { className: "app-no-drag fixed inset-0 z-[80]", children: [_jsx("button", { type: "button", "aria-label": "Close settings", className: "absolute inset-0 cursor-default bg-black/45", onClick: onCloseSettings }), _jsx("div", { className: "pointer-events-none relative flex h-full items-center justify-center p-6 sm:p-8", children: _jsxs("div", { role: "dialog", "aria-modal": "true", "aria-label": "Settings", className: "settings-dialog pointer-events-auto relative flex h-full max-h-[900px] w-full max-w-[1080px] overflow-hidden rounded-xl bg-white shadow-[0_24px_80px_rgba(0,0,0,0.32),0_0_0_1px_rgba(0,0,0,0.08)]", children: [_jsxs("aside", { className: "flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-100", children: [_jsx("div", { className: "px-4 pt-4 pb-1 text-[11px] font-medium tracking-wide text-zinc-400", children: "Workspace" }), _jsx("nav", { className: "flex flex-col gap-0.5 px-2 py-1", children: SECTIONS.map((item) => {
                                        const Icon = item.icon;
                                        const active = section === item.id;
                                        return (_jsxs("button", { type: "button", onClick: () => setSection(item.id), className: `flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${active
                                                ? 'bg-white font-medium text-zinc-900 shadow-sm'
                                                : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'}`, children: [_jsx(Icon, { className: "h-3.5 w-3.5 shrink-0" }), item.label] }, item.id));
                                    }) })] }), _jsxs("div", { className: "relative min-w-0 flex-1 bg-white", children: [_jsx("button", { type: "button", onClick: onCloseSettings, "aria-label": "Close", className: "absolute top-3 right-3 z-10 cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800", children: _jsx(X, { className: "h-4 w-4" }) }), _jsx("div", { className: "@container h-full overflow-y-auto", children: _jsxs("div", { className: "mx-auto max-w-3xl px-8 py-10 pr-12 sm:px-10", children: [section === 'general' && (_jsxs(_Fragment, { children: [_jsx("h1", { className: "text-base font-semibold text-zinc-900", children: "General" }), _jsx("p", { className: "mt-1 text-sm text-zinc-500", children: "Name and icon for this workspace. Stored in workspace.json." }), _jsxs("div", { className: "mt-4", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3", children: [_jsxs("div", { className: "min-w-0 flex-1 basis-52", children: [_jsx("label", { htmlFor: "workspace-name", className: "text-sm text-zinc-900", children: "Name" }), _jsx("p", { className: "mt-0.5 text-xs leading-relaxed text-zinc-500", children: "Shown on the sidebar profile button." })] }), _jsx("div", { className: "w-full @2xl:w-96 @2xl:shrink-0", children: _jsx("input", { id: "workspace-name", "aria-label": "Workspace name", type: "text", value: nameDraft, onChange: (event) => setNameDraft(event.target.value), onBlur: commitName, onKeyDown: (event) => {
                                                                                if (event.key === 'Enter') {
                                                                                    event.preventDefault();
                                                                                    commitName();
                                                                                    event.currentTarget.blur();
                                                                                }
                                                                                else if (event.key === 'Escape') {
                                                                                    commitName();
                                                                                }
                                                                            }, placeholder: "Workspace name", spellCheck: false, autoComplete: "off", className: nameFieldClass }) })] }), _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3", children: [_jsxs("div", { className: "min-w-0 flex-1 basis-52", children: [_jsx("div", { className: "text-sm text-zinc-900", children: "Icon" }), _jsx("p", { className: "mt-0.5 text-xs leading-relaxed text-zinc-500", children: "Emoji shown next to the workspace name." })] }), _jsx("div", { className: "flex w-full items-center @2xl:w-96 @2xl:shrink-0", children: _jsx("button", { ref: emojiAnchorRef, type: "button", "aria-label": "Choose workspace icon", "aria-expanded": emojiOpen, onClick: () => setEmojiOpen((open) => !open), className: "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50", children: workspaceEmoji ? (_jsx("span", { className: "text-xl leading-none", children: workspaceEmoji })) : (_jsx("span", { className: "text-sm font-semibold text-zinc-700", children: workspaceName.charAt(0).toUpperCase() || '•' })) }) })] })] }), emojiOpen && (_jsx(AnchoredEmojiPicker, { anchor: emojiAnchorRef.current, current: workspaceEmoji, onClose: () => setEmojiOpen(false), onSelect: (emoji, keepOpen) => {
                                                            onUpdateWorkspace({ emoji });
                                                            if (!keepOpen)
                                                                setEmojiOpen(false);
                                                        }, onRemove: workspaceEmoji
                                                            ? () => {
                                                                onUpdateWorkspace({ emoji: '' });
                                                                setEmojiOpen(false);
                                                            }
                                                            : undefined }))] })), section === 'models' && (_jsxs(_Fragment, { children: [_jsx("h1", { className: "text-base font-semibold text-zinc-900", children: "Models" }), _jsx("p", { className: "mt-1 text-sm text-zinc-500", children: "Keys are stored with this workspace." }), _jsx("div", { className: "mt-4", children: settings.providers.map((provider) => {
                                                            const configured = providerIsConfigured(provider);
                                                            const editing = editingProviderId === provider.id;
                                                            const showAzureDetails = editing && provider.kind === 'azure';
                                                            return (_jsxs("div", { onClick: () => setEditingProviderId(provider.id), onFocus: () => setEditingProviderId(provider.id), children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3", children: [_jsxs("div", { className: "min-w-0 flex-1 basis-52", children: [_jsx("div", { className: "text-sm text-zinc-900", children: provider.name }), _jsx("p", { className: "mt-0.5 text-xs leading-relaxed text-zinc-500", children: provider.description })] }), _jsxs("div", { className: "flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0", children: [_jsx("span", { className: "w-16 shrink-0 text-right text-[11px] text-zinc-400", children: configured ? 'Configured' : '' }), _jsxs("div", { className: "relative min-w-0 flex-1", children: [_jsx("input", { id: `llm-key-${provider.id}`, "aria-label": `${provider.name} API key`, type: revealedKeyId === provider.id ? 'text' : 'password', value: provider.apiKey, onChange: (e) => patchProvider(provider, { apiKey: e.target.value }, `Updated API key for ${provider.name}`), placeholder: provider.placeholder, spellCheck: false, autoComplete: "off", className: `${fieldClass} pr-16` }), _jsxs("div", { className: "absolute top-1/2 right-1 flex -translate-y-1/2 items-center", children: [_jsx("button", { type: "button", onClick: () => setRevealedKeyId((current) => current === provider.id ? null : provider.id), className: "cursor-pointer rounded p-1 text-zinc-400 hover:text-zinc-700", title: revealedKeyId === provider.id
                                                                                                            ? 'Hide API key'
                                                                                                            : 'Show API key', children: revealedKeyId === provider.id ? (_jsx(EyeOff, { className: "h-3.5 w-3.5" })) : (_jsx(Eye, { className: "h-3.5 w-3.5" })) }), provider.apiKey && (_jsx("button", { type: "button", onClick: () => patchProvider(provider, { apiKey: '' }, `Cleared API key for ${provider.name}`), className: "cursor-pointer rounded p-1 text-zinc-400 hover:text-rose-600", title: "Clear API key", children: _jsx(Trash2, { className: "h-3.5 w-3.5" }) }))] })] })] })] }), showAzureDetails && (_jsxs(_Fragment, { children: [_jsx(DetailRow, { id: `llm-endpoint-${provider.id}`, label: "Endpoint", hint: "Azure resource URL.", value: provider.endpoint ?? '', placeholder: provider.endpointPlaceholder, onChange: (endpoint) => patchProvider(provider, { endpoint }, `Updated Azure endpoint for ${provider.name}`) }), _jsx(DetailRow, { id: `llm-deployment-${provider.id}`, label: "Deployment", hint: "Model deployment name.", value: provider.deployment ?? '', placeholder: provider.deploymentPlaceholder, onChange: (deployment) => patchProvider(provider, { deployment }, `Updated deployment for ${provider.name}`) }), provider.apiVersionEnvVar && (_jsx(DetailRow, { id: `llm-api-version-${provider.id}`, label: "API version", hint: "REST API version.", value: provider.apiVersion ?? '', placeholder: "2024-10-21", onChange: (apiVersion) => patchProvider(provider, { apiVersion }, `Updated API version for ${provider.name}`) }))] }))] }, provider.id));
                                                        }) })] }))] }) })] })] }) })] }));
};
function DetailRow({ id, label, hint, value, placeholder, onChange, }) {
    return (_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3 pl-4", children: [_jsxs("div", { className: "min-w-0 flex-1 basis-52", children: [_jsx("label", { htmlFor: id, className: "text-sm text-zinc-900", children: label }), _jsx("p", { className: "mt-0.5 text-xs text-zinc-500", children: hint })] }), _jsxs("div", { className: "flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0", children: [_jsx("span", { className: "w-16 shrink-0", "aria-hidden": "true" }), _jsx("input", { id: id, type: "text", value: value, onChange: (e) => onChange(e.target.value), placeholder: placeholder, spellCheck: false, autoComplete: "off", className: `${fieldClass} min-w-0 flex-1` })] })] }));
}
