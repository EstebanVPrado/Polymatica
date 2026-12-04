import React from 'react';
import { Star } from 'lucide-react';

/**
 * The favorite star in a note, chat, file, or PDF header.
 * It sits immediately left of the "Add to chat" control (§3.3–§3.5).
 */
export const FavoriteButton: React.FC<{
  isFavorite: boolean;
  onToggle: () => void;
  /** Zinc hover on the note’s white page. White hover on glass chrome. */
  surface?: 'page' | 'glass';
}> = ({ isFavorite, onToggle, surface = 'page' }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
    title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
    className={`inline-flex shrink-0 cursor-pointer items-center rounded-md p-1 text-zinc-400 ${
      surface === 'glass' ? 'hover:bg-white/60' : 'hover:bg-zinc-100'
    }`}
  >
    <Star
      className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'}`}
    />
  </button>
);
