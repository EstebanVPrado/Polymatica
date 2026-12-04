import type { ReactNode } from 'react';
import { AddToChatButton } from './AddToChatButton';
import { FavoriteButton } from './FavoriteButton';

/**
 * Favorite star, then Add to chat, on a canvas chrome bar.
 * The note header passes the edited time as `leading`.
 */
export function CanvasHeaderActions({
  leading,
  favorite,
  addToChat,
}: {
  leading?: ReactNode;
  favorite?: {
    isFavorite: boolean;
    onToggle: () => void;
    surface?: 'page' | 'glass';
  };
  addToChat?: {
    onClick: () => void;
    shortcut?: string;
    disabled?: boolean;
  };
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {leading}
      {favorite ? (
        <FavoriteButton
          isFavorite={favorite.isFavorite}
          onToggle={favorite.onToggle}
          surface={favorite.surface}
        />
      ) : null}
      {addToChat ? (
        <AddToChatButton
          onClick={addToChat.onClick}
          shortcut={addToChat.shortcut}
          disabled={addToChat.disabled}
        />
      ) : null}
    </div>
  );
}
