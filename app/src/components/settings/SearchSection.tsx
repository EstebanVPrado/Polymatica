import type { Dispatch, SetStateAction } from 'react';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { fieldClass, SEARCH_KEY_FIELDS } from './chrome';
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
      <h1 className="text-base font-semibold text-zinc-900">Search</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Search keys, stored in .polymatica/.env. Brave or Tavily adds a web search
        beyond Internet Archive, and an OpenAlex key raises the daily budget for
        open-access papers.
      </p>
      <div className="mt-4">
        {SEARCH_KEY_FIELDS.map((field) => {
          const inputId = `search-key-${field.id}`;
          const value = settings.searchKeys[field.id];
          const configured = value.trim().length > 0;
          const revealed = revealedKeyId === inputId;

          return (
            <div
              key={field.id}
              className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3"
            >
              <div className="min-w-0 flex-1 basis-52">
                <label htmlFor={inputId} className="text-sm text-zinc-900">
                  {field.name}
                </label>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                  {field.hint}
                </p>
              </div>
              <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
                <span className="w-16 shrink-0 text-right text-[11px] text-zinc-400">
                  {configured ? 'Configured' : ''}
                </span>
                <div className="relative min-w-0 flex-1">
                  <input
                    id={inputId}
                    aria-label={`${field.name} API key`}
                    type={revealed ? 'text' : 'password'}
                    value={value}
                    onChange={(e) =>
                      patchSearchKey(field.id, field.name, e.target.value)
                    }
                    placeholder={field.placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    className={`${fieldClass} pr-16`}
                  />
                  <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedKeyId((current) =>
                          current === inputId ? null : inputId
                        )
                      }
                      className="cursor-pointer rounded p-1 text-zinc-400 hover:text-zinc-700"
                      title={revealed ? 'Hide API key' : 'Show API key'}
                    >
                      {revealed ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {value && (
                      <button
                        type="button"
                        onClick={() => patchSearchKey(field.id, field.name, '')}
                        className="cursor-pointer rounded p-1 text-zinc-400 hover:text-rose-600"
                        title="Clear API key"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
