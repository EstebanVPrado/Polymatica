import type { LLMProviderConfig } from '@shared/types';

export interface SearchKeySettings {
  /** `BRAVE_SEARCH_API_KEY` in `.polymatica/.env`. */
  brave: string;
  /** `TAVILY_API_KEY` in `.polymatica/.env`. */
  tavily: string;
  /** Optional `OPENALEX_API_KEY` in `.polymatica/.env`. Raises the papers budget. */
  openalex: string;
}

export interface WorkspaceSettings {
  vaultPath: string;
  providers: LLMProviderConfig[];
  /** Web search keys. Either one widens the chat's document search. */
  searchKeys: SearchKeySettings;
  /** Null when `.env` has no `ACTIVE_MODELS` line: every model is active. */
  activeModelIds: string[] | null;
  /** Null when `.env` has no `DEFAULT_MODEL` line. */
  defaultModelId: string | null;
}

export type SettingsSection = 'general' | 'models' | 'search' | 'notes' | 'chat';
