import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { providerIsConfigured, type LLMProviderConfig } from '@shared/types';
import {
  catalogModelIds,
  groupModelsByProvider,
  modelsForWorkspace,
} from '@shared/models';
import {
  readShowConversationCost,
  subscribeShowConversationCost,
} from '@shared/conversationCost';
import {
  readNewNotePosition,
  subscribeNewNotePosition,
  type NewNotePosition,
} from '@shared/notePosition';
import { SolidDialog } from './solidChrome';
import { SECTIONS } from './settings/chrome';
import { ChatSection } from './settings/ChatSection';
import { GeneralSection } from './settings/GeneralSection';
import { ModelsSection } from './settings/ModelsSection';
import { NotesSection } from './settings/NotesSection';
import { SearchSection } from './settings/SearchSection';
import type { SearchKeySettings, SettingsSection, WorkspaceSettings } from './settings/types';

export type { SearchKeySettings, SettingsSection, WorkspaceSettings } from './settings/types';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings, logDetail?: string) => void;
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  workspaceName: string;
  workspaceEmoji?: string;
  userName: string;
  onUpdateWorkspace: (patch: { name?: string; emoji?: string }) => void;
  onUpdateUserName: (name: string) => void;
  onCloseSettings?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  section,
  onSectionChange,
  workspaceName,
  workspaceEmoji,
  userName,
  onUpdateWorkspace,
  onUpdateUserName,
  onCloseSettings,
}) => {
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [revealedKeyId, setRevealedKeyId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState(workspaceName);
  const [userNameDraft, setUserNameDraft] = useState(userName);
  const [showChatCost, setShowChatCost] = useState(readShowConversationCost);
  const [notePosition, setNotePosition] = useState<NewNotePosition>(readNewNotePosition);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [defaultMenuOpen, setDefaultMenuOpen] = useState(false);
  const emojiAnchorRef = useRef<HTMLButtonElement>(null);
  const defaultMenuRef = useRef<HTMLDivElement>(null);
  const nameDraftRef = useRef(nameDraft);
  const workspaceNameRef = useRef(workspaceName);
  const onUpdateWorkspaceRef = useRef(onUpdateWorkspace);
  const userNameDraftRef = useRef(userNameDraft);
  const userNameRef = useRef(userName);
  const onUpdateUserNameRef = useRef(onUpdateUserName);
  nameDraftRef.current = nameDraft;
  workspaceNameRef.current = workspaceName;
  onUpdateWorkspaceRef.current = onUpdateWorkspace;
  userNameDraftRef.current = userNameDraft;
  userNameRef.current = userName;
  onUpdateUserNameRef.current = onUpdateUserName;

  useEffect(() => {
    if (document.activeElement?.id === 'workspace-name') return;
    setNameDraft(workspaceName);
  }, [workspaceName]);

  useEffect(() => {
    if (document.activeElement?.id === 'user-name') return;
    setUserNameDraft(userName);
  }, [userName]);

  useEffect(() => subscribeShowConversationCost(setShowChatCost), []);
  useEffect(() => subscribeNewNotePosition(setNotePosition), []);

  useEffect(() => {
    if (!defaultMenuOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && defaultMenuRef.current?.contains(target)) return;
      setDefaultMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDefaultMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [defaultMenuOpen]);

  useEffect(() => {
    setDefaultMenuOpen(false);
  }, [section]);

  useEffect(() => {
    if (section !== 'models') return;
    setEditingProviderId((current) =>
      current && settings.providers.some((provider) => provider.id === current)
        ? current
        : settings.providers[0]?.id ?? null
    );
  }, [section, settings.providers]);

  const commitName = () => {
    const trimmed = nameDraftRef.current.trim();
    if (!trimmed || trimmed === workspaceNameRef.current) {
      setNameDraft(workspaceNameRef.current);
      return;
    }
    onUpdateWorkspaceRef.current({ name: trimmed });
  };

  const commitUserName = () => {
    const trimmed = userNameDraftRef.current.trim();
    if (!trimmed || trimmed === userNameRef.current) {
      setUserNameDraft(userNameRef.current);
      return;
    }
    onUpdateUserNameRef.current(trimmed);
  };

  useEffect(() => {
    return () => {
      const trimmed = nameDraftRef.current.trim();
      if (trimmed && trimmed !== workspaceNameRef.current) {
        onUpdateWorkspaceRef.current({ name: trimmed });
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      const trimmed = userNameDraftRef.current.trim();
      if (trimmed && trimmed !== userNameRef.current) {
        onUpdateUserNameRef.current(trimmed);
      }
    };
  }, []);

  const patchProvider = (
    provider: LLMProviderConfig,
    patch: Partial<LLMProviderConfig>,
    logDetail: string
  ) => {
    const nextProviders = settings.providers.map((p) => {
      if (p.id !== provider.id) return p;
      const next = { ...p, ...patch };
      return { ...next, enabled: providerIsConfigured(next) };
    });
    onUpdateSettings({ ...settings, providers: nextProviders }, logDetail);
  };

  const patchSearchKey = (key: keyof SearchKeySettings, name: string, value: string) => {
    onUpdateSettings(
      { ...settings, searchKeys: { ...settings.searchKeys, [key]: value } },
      value.trim() ? `Updated ${name} API key` : `Cleared ${name} API key`
    );
  };

  const configuredProviderIds = settings.providers
    .filter(providerIsConfigured)
    .map((provider) => provider.id);
  const activeIdsForEditing = settings.activeModelIds ?? catalogModelIds();
  const activeModels = modelsForWorkspace(configuredProviderIds, settings.activeModelIds);
  const storedDefaultIsUsable =
    settings.defaultModelId !== null &&
    activeModels.some((model) => model.id === settings.defaultModelId);
  const selectedDefaultModel = storedDefaultIsUsable
    ? activeModels.find((model) => model.id === settings.defaultModelId) ?? null
    : null;
  const defaultMenuGroups = groupModelsByProvider(activeModels);

  useEffect(() => {
    if (activeModels.length === 0) setDefaultMenuOpen(false);
  }, [activeModels.length]);

  const toggleModel = (modelId: string, checked: boolean) => {
    const nextIds = checked
      ? [...new Set([...activeIdsForEditing, modelId])]
      : activeIdsForEditing.filter((id) => id !== modelId);
    onUpdateSettings(
      { ...settings, activeModelIds: nextIds },
      checked ? `Enabled model ${modelId}` : `Disabled model ${modelId}`
    );
  };

  const resetDefaultModel = () => {
    onUpdateSettings(
      { ...settings, defaultModelId: null },
      'Default model follows the first active model'
    );
  };

  return (
    <SolidDialog
      onClose={() => onCloseSettings?.()}
      closeLabel="Close settings"
      label="Settings"
      zClass="z-[80]"
      frameClassName="text-zinc-900 select-none"
      alignClassName="p-6 sm:p-8"
      cardClassName="settings-dialog relative flex h-full max-h-[900px] w-full max-w-[1080px] overflow-hidden"
    >
          <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-100">
            <div className="px-4 pt-4 pb-1 text-[11px] font-medium tracking-wide text-zinc-400">
              Workspace
            </div>
            <nav className="flex flex-col gap-0.5 px-2 py-1">
              {SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSectionChange(item.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                      active
                        ? 'bg-white font-medium text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="relative min-w-0 flex-1 bg-white">
            <button
              type="button"
              onClick={onCloseSettings}
              aria-label="Close"
              className="absolute top-3 right-3 z-10 cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="@container h-full overflow-y-auto">
              <div className="mx-auto max-w-3xl px-8 py-10 pr-12 sm:px-10">
                {section === 'general' && (
                  <GeneralSection
                    nameDraft={nameDraft}
                    setNameDraft={setNameDraft}
                    commitName={commitName}
                    workspaceName={workspaceName}
                    workspaceEmoji={workspaceEmoji}
                    userNameDraft={userNameDraft}
                    setUserNameDraft={setUserNameDraft}
                    commitUserName={commitUserName}
                    onUpdateWorkspace={onUpdateWorkspace}
                    emojiOpen={emojiOpen}
                    setEmojiOpen={setEmojiOpen}
                    emojiAnchorRef={emojiAnchorRef}
                  />
                )}

                {section === 'models' && (
                  <ModelsSection
                    settings={settings}
                    onUpdateSettings={onUpdateSettings}
                    editingProviderId={editingProviderId}
                    setEditingProviderId={setEditingProviderId}
                    revealedKeyId={revealedKeyId}
                    setRevealedKeyId={setRevealedKeyId}
                    activeIdsForEditing={activeIdsForEditing}
                    patchProvider={patchProvider}
                    toggleModel={toggleModel}
                    defaultMenuRef={defaultMenuRef}
                    defaultMenuOpen={defaultMenuOpen}
                    setDefaultMenuOpen={setDefaultMenuOpen}
                    activeModels={activeModels}
                    selectedDefaultModel={selectedDefaultModel}
                    defaultMenuGroups={defaultMenuGroups}
                    storedDefaultIsUsable={storedDefaultIsUsable}
                    resetDefaultModel={resetDefaultModel}
                  />
                )}

                {section === 'search' && (
                  <SearchSection
                    settings={settings}
                    revealedKeyId={revealedKeyId}
                    setRevealedKeyId={setRevealedKeyId}
                    patchSearchKey={patchSearchKey}
                  />
                )}

                {section === 'notes' && <NotesSection notePosition={notePosition} />}

                {section === 'chat' && <ChatSection showChatCost={showChatCost} />}
              </div>
            </div>
          </div>
    </SolidDialog>
  );
};
