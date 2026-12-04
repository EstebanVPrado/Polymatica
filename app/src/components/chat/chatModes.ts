import { MessageSquare, Search, type LucideIcon } from 'lucide-react';
import type { ChatMode } from '@shared/types';

export const CHAT_MODE_OPTIONS: {
  id: ChatMode;
  label: string;
  detail: string;
  icon: LucideIcon;
  textClass: string;
  chipClass: string;
}[] = [
  {
    id: 'agent',
    label: 'Agent',
    detail: 'Ask the model, with its tools',
    icon: MessageSquare,
    textClass: 'text-emerald-900',
    chipClass: 'bg-emerald-200 text-emerald-900 hover:bg-emerald-300',
  },
  {
    id: 'document-search',
    label: 'Document Search',
    detail: 'Search sources, then answer',
    icon: Search,
    textClass: 'text-indigo-900',
    chipClass: 'bg-indigo-200 text-indigo-900 hover:bg-indigo-300',
  },
];

export function modeOption(mode: ChatMode) {
  return CHAT_MODE_OPTIONS.find((option) => option.id === mode) ?? CHAT_MODE_OPTIONS[0];
}

export function composerPlaceholder(mode: ChatMode): string {
  return mode === 'document-search' ? 'Search for documents…' : 'How can I help you today?';
}
