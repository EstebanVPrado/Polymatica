import type { Dispatch, SetStateAction } from 'react';
import { SEARCH_KEY_FIELDS, SecretKeyField, SettingsHeading, SettingsRow } from './chrome';
import type { SearchKeySettings, WorkspaceSettings } from './types';

export function SearchSection({
  settings,
  revealedKeyId,
  setRevealedKeyId,
  patchSearchKey,
}: {
  settings: WorkspaceSettings;
  revealedKeyId: string | null;
  setRevealedKeyId: Dispatch<SetStateAction<string | null>>;
  patchSearchKey: (key: keyof SearchKeySettings, name: string, value: string) => void;
}) {
  return (
    <>
      <SettingsHeading title="Search">
        Search keys, stored in .polymatica/.env. Brave or Tavily adds a web search
        beyond Internet Archive, and an OpenAlex key raises the daily budget for
        open-access papers.
      </SettingsHeading>
      <div className="mt-4">
        {SEARCH_KEY_FIELDS.map((field) => {
          const inputId = `search-key-${field.id}`;
          const value = settings.searchKeys[field.id];
          const revealed = revealedKeyId === inputId;

          return (
            <SettingsRow key={field.id} label={field.name} hint={field.hint} htmlFor={inputId}>
              <SecretKeyField
                id={inputId}
                ariaLabel={`${field.name} API key`}
                value={value}
                placeholder={field.placeholder}
                revealed={revealed}
                configured={value.trim().length > 0}
                onToggleReveal={() =>
                  setRevealedKeyId((current) => (current === inputId ? null : inputId))
                }
                onChange={(next) => patchSearchKey(field.id, field.name, next)}
                onClear={() => patchSearchKey(field.id, field.name, '')}
              />
            </SettingsRow>
          );
        })}
      </div>
    </>
  );
}
