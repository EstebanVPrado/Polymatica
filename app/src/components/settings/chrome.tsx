import type { ReactNode } from 'react';
import { Box, Eye, EyeOff, FileText, MessageSquare, Search, Smile, Trash2 } from 'lucide-react';
import type { SearchKeySettings, SettingsSection } from './types';

export const SECTIONS: {
  id: SettingsSection;
  label: string;
  icon: typeof Box;
}[] = [
  { id: 'general', label: 'General', icon: Smile },
  { id: 'models', label: 'Models', icon: Box },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

export const SEARCH_KEY_FIELDS: {
  id: keyof SearchKeySettings;
  name: string;
  hint: string;
  placeholder: string;
}[] = [
  {
    id: 'brave',
    name: 'Brave Search',
    hint: 'Searches the web for documents beyond Internet Archive.',
    placeholder: 'BSA...',
  },
  {
    id: 'tavily',
    name: 'Tavily',
    hint: 'A second web search for documents beyond Internet Archive.',
    placeholder: 'tvly-...',
  },
  {
    id: 'openalex',
    name: 'OpenAlex',
    hint: 'Optional. Raises the daily budget for open-access papers.',
    placeholder: 'YOUR_KEY',
  },
];

export const fieldClass =
  'w-full rounded-md bg-white border border-zinc-200 focus:border-zinc-400 px-2.5 py-1.5 text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none';

export const nameFieldClass =
  'w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none';

export function SettingsHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1 className="text-base font-semibold text-zinc-900">{title}</h1>
      <p className="mt-1 text-sm text-zinc-500">{children}</p>
    </>
  );
}

/** Label on the left, control on the right. Zinc borders stay: Settings is a solid dialog. */
export function SettingsRow({
  label,
  hint,
  htmlFor,
  divided = true,
  children,
}: {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-2 ${
        divided ? 'border-b border-zinc-200 py-3' : ''
      }`}
    >
      <div className="min-w-0 flex-1 basis-52">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm text-zinc-900">
            {label}
          </label>
        ) : (
          <div className="text-sm text-zinc-900">{label}</div>
        )}
        {hint ? <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{hint}</p> : null}
      </div>
      <div className="flex w-full min-w-0 items-center gap-3 @2xl:w-96 @2xl:shrink-0">{children}</div>
    </div>
  );
}

/** Masked key: Configured, the eye, and trash. The caller saves the value. */
export function SecretKeyField({
  id,
  ariaLabel,
  value,
  placeholder,
  revealed,
  configured,
  onToggleReveal,
  onChange,
  onClear,
}: {
  id: string;
  ariaLabel: string;
  value: string;
  placeholder: string;
  revealed: boolean;
  configured: boolean;
  onToggleReveal: () => void;
  onChange: (value: string) => void;
  onClear: () => void;
}) {
  return (
    <>
      <span className="w-16 shrink-0 text-right text-[11px] text-zinc-400">
        {configured ? 'Configured' : ''}
      </span>
      <div className="relative min-w-0 flex-1">
        <input
          id={id}
          aria-label={ariaLabel}
          type={revealed ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className={`${fieldClass} pr-16`}
        />
        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
          <button
            type="button"
            onClick={onToggleReveal}
            className="cursor-pointer rounded p-1 text-zinc-400 hover:text-zinc-700"
            title={revealed ? 'Hide API key' : 'Show API key'}
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
          {value ? (
            <button
              type="button"
              onClick={onClear}
              className="cursor-pointer rounded p-1 text-zinc-400 hover:text-rose-600"
              title="Clear API key"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}

export function DetailRow({
  id,
  label,
  hint,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <SettingsRow label={label} hint={hint} htmlFor={id}>
      <span className="w-16 shrink-0" aria-hidden="true" />
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        className={`${fieldClass} min-w-0 flex-1`}
      />
    </SettingsRow>
  );
}
