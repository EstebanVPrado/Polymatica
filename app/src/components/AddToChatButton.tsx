import React from 'react';
import { MessageSquare } from 'lucide-react';
import { modShortcut } from './SelectionToolbar';

/**
 * The "Add to chat" control in a note, file, PDF, or chat header.
 * It opens a new chat beside the open item with that item attached (§3.3–§3.5).
 */
export const AddToChatButton: React.FC<{
  onClick: () => void;
  /** Key hint for the tooltip, such as `⇧L` on a note. */
  shortcut?: string;
  disabled?: boolean;
}> = ({ onClick, shortcut, disabled = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label="Add to chat"
    title={shortcut ? `Add to chat (${modShortcut(shortcut)})` : 'Add to chat'}
    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-default disabled:opacity-40 disabled:hover:border-zinc-200 disabled:hover:bg-white disabled:hover:text-zinc-700"
  >
    <MessageSquare className="h-3.5 w-3.5" />
    Add to chat
  </button>
);
