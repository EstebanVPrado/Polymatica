import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GAP = 6;

export type SelectionAnchor = {
  left: number;
  top: number;
  bottom: number;
};

export type SelectionAction =
  | {
      label: string;
      shortcut?: string;
      onClick: () => void;
    }
  | { separator: true };

export function modShortcut(key: string): string {
  const platform = window.polymatica?.platform ?? navigator.platform;
  return /mac|darwin/i.test(platform) ? `⌘${key}` : `Ctrl+${key}`;
}

/** First line of a DOM selection, in viewport coordinates. */
export function rangeAnchor(range: Range): SelectionAnchor | null {
  const rects = range.getClientRects();
  let rect: DOMRect | null = null;
  for (let index = 0; index < rects.length; index += 1) {
    const candidate = rects.item(index);
    if (candidate && (candidate.width > 0 || candidate.height > 0)) {
      rect = candidate;
      break;
    }
  }
  const bounds = range.getBoundingClientRect();
  if (!rect) {
    if (bounds.width === 0 && bounds.height === 0) return null;
    rect = bounds;
  }
  return {
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    bottom: Math.round(bounds.bottom),
  };
}

/**
 * Selection menu shared by the PDF viewer, notes, and chat.
 * Sits just above the highlight, or just below it when there is no room.
 */
export function SelectionToolbar({
  anchor,
  actions,
  leading = [],
  placement = 'above',
  variant = 'dark',
}: {
  anchor: SelectionAnchor;
  actions: SelectionAction[];
  /** Actions above a divider, such as spelling suggestions. */
  leading?: SelectionAction[];
  /** Open below the pointer, as a context menu does, instead of above it. */
  placement?: 'above' | 'below';
  /** Use the app's solid white menu surface instead of the dark selection palette. */
  variant?: 'dark' | 'solid';
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.left, top: -9999 });
  const solid = variant === 'solid';

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    let top = placement === 'below' ? anchor.bottom + GAP : anchor.top - rect.height - GAP;
    if (placement === 'below') {
      if (top + rect.height > window.innerHeight - 8 && anchor.top - rect.height - GAP >= 8) {
        top = anchor.top - rect.height - GAP;
      }
    } else if (top < 8) {
      top = anchor.bottom + GAP;
    }
    let left = anchor.left;
    left = Math.max(8, Math.min(left, window.innerWidth - rect.width - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - rect.height - 8));
    const next = { left: Math.round(left), top: Math.round(top) };
    setPos((current) => (current.left === next.left && current.top === next.top ? current : next));
  }, [anchor.left, anchor.top, anchor.bottom, actions, leading, placement]);

  if (actions.length === 0 && leading.length === 0) return null;

  const items: SelectionAction[] = [
    ...leading,
    ...(leading.length > 0 && actions.length > 0 ? ([{ separator: true }] as const) : []),
    ...actions,
  ];

  const renderAction = (action: Exclude<SelectionAction, { separator: true }>, key: string) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      className={`flex w-full items-center gap-6 rounded-[12px] px-2.5 py-[7px] text-left text-[14px] font-medium cursor-pointer ${
        solid ? 'text-zinc-700 hover:bg-zinc-100' : 'text-white hover:bg-white/10'
      }`}
      onClick={action.onClick}
    >
      <span className="min-w-0 flex-1 whitespace-nowrap">{action.label}</span>
      {action.shortcut ? (
        <span
          className={`shrink-0 text-[12px] font-medium tracking-wide ${
            solid ? 'text-zinc-400' : 'text-white/40'
          }`}
        >
          {action.shortcut}
        </span>
      ) : null}
    </button>
  );

  return createPortal(
    <div
      ref={menuRef}
      data-selection-toolbar="true"
      role="menu"
      className={`fixed z-[80] w-max min-w-[196px] rounded-[18px] border p-1 ${
        solid
          ? 'border-zinc-200 bg-white text-zinc-700 shadow-lg'
          : 'border-white/15 bg-[#2c2c2e]/95 text-white shadow-[0_16px_48px_rgba(0,0,0,0.45)] backdrop-blur-xl'
      }`}
      style={{ left: pos.left, top: pos.top }}
      onMouseDown={(event) => event.preventDefault()}
    >
      {items.map((action, index) =>
        'separator' in action ? (
          <div
            key={`separator-${index}`}
            role="separator"
            className={`mx-2 my-1 h-px ${solid ? 'bg-zinc-200' : 'bg-white/10'}`}
          />
        ) : (
          renderAction(action, `item-${index}-${action.label}`)
        )
      )}
    </div>,
    document.body
  );
}
