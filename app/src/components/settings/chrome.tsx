import { Box, FileText, MessageSquare, Search, Smile } from 'lucide-react';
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
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3 pl-4">
      <div className="min-w-0 flex-1 basis-52">
        <label htmlFor={id} className="text-sm text-zinc-900">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>
      </div>
      <div className="flex w-full items-center gap-3 @2xl:w-96 @2xl:shrink-0">
        <span className="w-16 shrink-0" aria-hidden="true" />
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className={`${fieldClass} min-w-0 flex-1`}
        />
      </div>
    </div>
  );
}
