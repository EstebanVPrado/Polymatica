import React, { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MENU_PANEL_CLASS } from '../solidChrome';

export function InlineRenameInput({
  initial,
  ariaLabel,
  onCommit,
  onCancel,
}: {
  initial: string;
  ariaLabel: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);
  const [value, setValue] = useState(initial);

  React.useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== input) {
        input.focus();
        input.select();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const finish = (next: string | null) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (next == null) onCancel();
    else onCommit(inputRef.current?.value ?? next);
  };

  return (
    <input
      ref={inputRef}
      aria-label={ariaLabel}
      value={value}
      draggable={false}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          finish(value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          finish(null);
        }
      }}
      onBlur={() => finish(value)}
      className="min-w-0 flex-1 select-text rounded bg-white px-1 py-0 text-[13px] font-normal text-zinc-900 outline outline-1 outline-indigo-400"
    />
  );
}

export function FloatingRowMenu({
  anchor,
  onClose,
  children,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  React.useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const menu = menuRef.current;
      const menuWidth = menu?.offsetWidth || 144;
      const menuHeight = menu?.offsetHeight || 0;
      let left = rect.right - menuWidth;
      if (left < 8) left = 8;
      if (left + menuWidth > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - menuWidth - 8);
      }
      let top = rect.bottom + 4;
      if (menuHeight > 0 && top + menuHeight > window.innerHeight - 8) {
        const above = rect.top - menuHeight - 4;
        if (above >= 8) top = above;
      }
      setPos((prev) => {
        if (prev && Math.abs(prev.top - top) < 0.5 && Math.abs(prev.left - left) < 0.5) {
          return prev;
        }
        return { top, left };
      });
    };
    place();
  }, [anchor]);

  React.useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchor?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // A scroll outside the menu (the side bar list) or a resize detaches the
    // anchor, so close rather than leave the menu floating in place. Scrolling
    // a submenu list inside the menu keeps it open.
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={menuRef}
      data-row-menu
      onMouseDown={(event) => event.stopPropagation()}
      style={{
        position: 'fixed',
        top: pos?.top ?? -9999,
        left: pos?.left ?? 0,
        zIndex: 80,
        visibility: pos ? 'visible' : 'hidden',
      }}
      className={`w-52 ${MENU_PANEL_CLASS}`}
    >
      {children}
    </div>,
    document.body
  );
}
