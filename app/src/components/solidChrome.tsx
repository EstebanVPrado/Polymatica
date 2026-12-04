import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Solid menu shared by sidebar rows, the project switcher, and the composer. */
export const MENU_PANEL_CLASS =
  'rounded-lg border border-zinc-200 bg-white p-1 text-[11px] font-normal shadow-lg';

export const MENU_ITEM_CLASS =
  'flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-zinc-700 hover:bg-zinc-100';

/** Destructive row in a solid menu. Same size as MENU_ITEM_CLASS. */
export const MENU_DANGER_CLASS =
  'flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-rose-600 hover:bg-rose-50';

export const DIALOG_SHADOW =
  'shadow-[0_24px_80px_rgba(0,0,0,0.32),0_0_0_1px_rgba(0,0,0,0.08)]';

/** Confirmation button on solid dialogs, Welcome, and the chat prompt. */
export const PRIMARY_BUTTON_CLASS =
  'cursor-pointer rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-default disabled:opacity-40';

/** Quiet text button on a solid dialog. */
export const QUIET_BUTTON_CLASS =
  'cursor-pointer rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 disabled:cursor-default disabled:opacity-40';

export const ERROR_BANNER_CLASS =
  'rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700';

/**
 * Solid dialog frame: dimmed backdrop, white card, shared shadow.
 * Settings passes its own card size. Menus stay outside this frame.
 */
export function SolidDialog({
  onClose,
  closeLabel,
  label,
  labelledBy,
  zClass = 'z-[90]',
  frameClassName = '',
  alignClassName = 'p-6',
  cardClassName = 'w-full max-w-md p-5',
  children,
}: {
  onClose: () => void;
  closeLabel: string;
  label?: string;
  labelledBy?: string;
  zClass?: string;
  frameClassName?: string;
  alignClassName?: string;
  cardClassName?: string;
  children: ReactNode;
}) {
  return createPortal(
    <div className={`app-no-drag fixed inset-0 ${zClass} ${frameClassName}`}>
      <button
        type="button"
        aria-label={closeLabel}
        className="absolute inset-0 cursor-default bg-black/45"
        onClick={onClose}
      />
      <div
        className={`pointer-events-none relative flex h-full items-center justify-center ${alignClassName}`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label}
          aria-labelledby={labelledBy}
          className={`pointer-events-auto rounded-xl bg-white focus:outline-none ${DIALOG_SHADOW} ${cardClassName}`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** The 16px remove control on an attachment chip and a quote card. */
export function ChipRemoveButton({
  label,
  title = 'Remove',
  onClick,
  className = '',
}: {
  label: string;
  title?: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      className={`flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-700 text-white shadow-sm ${className}`}
    >
      <X className="h-2.5 w-2.5" />
    </button>
  );
}
