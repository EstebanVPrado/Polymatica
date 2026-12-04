import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, MessageSquare, Plus, X } from 'lucide-react';
import { isDraftFileId, type WorkspaceFile } from '@shared/types';

function chatTabLabel(file: WorkspaceFile): string {
  const label = file.name.replace(/\.(md|json)$/i, '');
  if (file.type !== 'chat' || !isDraftFileId(file.id)) return label;
  return label.startsWith('Chat — ') ? label : 'New chat';
}

export interface AiSidebarPane {
  tabs: string[];
  activeTabId: string;
}

interface AiSidebarProps {
  width: number;
  isResizing?: boolean;
  onResizeStart?: (event: React.MouseEvent) => void;
  onResizeReset?: () => void;
  onChromeDoubleClick?: (event: React.MouseEvent<HTMLElement>) => void;
  pane: AiSidebarPane;
  files: WorkspaceFile[];
  historyChats: WorkspaceFile[];
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onOpenHistoryChat: (fileId: string) => void;
  onFocusScopeChange: (focused: boolean) => void;
  children: React.ReactNode;
}

export function AiSidebar({
  width,
  isResizing = false,
  onResizeStart,
  onResizeReset,
  onChromeDoubleClick,
  pane,
  files,
  historyChats,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onOpenHistoryChat,
  onFocusScopeChange,
  children,
}: AiSidebarProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyButtonRef = useRef<HTMLButtonElement | null>(null);
  const historyMenuRef = useRef<HTMLDivElement | null>(null);
  const [historyPos, setHistoryPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!historyOpen || !historyButtonRef.current) return;
    const place = () => {
      const rect = historyButtonRef.current!.getBoundingClientRect();
      const menu = historyMenuRef.current;
      const menuWidth = menu?.offsetWidth || 256;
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
      setHistoryPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [historyOpen, historyChats.length]);

  useEffect(() => {
    if (!historyOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (historyMenuRef.current?.contains(target)) return;
      if (historyButtonRef.current?.contains(target)) return;
      setHistoryOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [historyOpen]);

  const activeId = pane.activeTabId;
  const chromeActionClass =
    'app-no-drag m-0.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/60 hover:text-zinc-800';

  return (
    <aside
      data-ai-sidebar
      style={{ width }}
      className="liquid-glass-panel liquid-glass-panel--readable relative z-20 flex h-full min-h-0 shrink-0 flex-col rounded-2xl"
      onMouseDown={() => onFocusScopeChange(true)}
      onFocusCapture={() => onFocusScopeChange(true)}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        onFocusScopeChange(false);
      }}
    >
      {onResizeStart && (
        <div
          onMouseDown={onResizeStart}
          onDoubleClick={onResizeReset}
          title="Drag to resize AI sidebar (double-click to reset)"
          className="app-no-drag group/resizer absolute top-0 -left-1 bottom-0 z-30 flex w-2 cursor-col-resize justify-center"
        >
          <div
            className={`h-full w-[2px] transition-colors ${
              isResizing ? 'bg-indigo-500' : 'bg-transparent group-hover/resizer:bg-indigo-400/70'
            }`}
          />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
        <div
          className="app-drag-region liquid-glass-chrome flex h-10 shrink-0 items-stretch overflow-hidden"
          onDoubleClick={onChromeDoubleClick}
        >
        <div
          role="tablist"
          aria-label="AI sidebar chats"
          className="flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto px-1 no-scrollbar"
        >
          {pane.tabs.map((tabId) => {
            const file = files.find((item) => item.id === tabId && item.type === 'chat');
            if (!file) return null;
            const active = tabId === activeId;
            return (
              <div
                key={tabId}
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(tabId)}
                className={`app-no-drag group relative my-0.5 inline-flex h-8 shrink-0 max-w-[160px] items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors cursor-pointer ${
                  active
                    ? 'liquid-glass-control font-medium text-zinc-900'
                    : 'text-zinc-600 hover:bg-white/50 hover:text-zinc-900'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span className="truncate">{chatTabLabel(file)}</span>
                <button
                  type="button"
                  draggable={false}
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseTab(tabId);
                  }}
                  className={`shrink-0 rounded p-0.5 transition hover:bg-white/70 hover:text-rose-600 ${
                    active ? 'opacity-60 group-hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Close Tab (⌘W)"
                  aria-label="Close tab"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="app-no-drag flex shrink-0 items-stretch gap-0.5 border-l border-white/45 px-1">
          <button
            type="button"
            onClick={onNewTab}
            className={chromeActionClass}
            title="New chat (⌘T)"
            aria-label="New chat"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            ref={historyButtonRef}
            type="button"
            onClick={() => setHistoryOpen((open) => !open)}
            className={`${chromeActionClass} ${
              historyOpen ? 'liquid-glass-control text-zinc-800' : ''
            }`}
            title="Chat history"
            aria-label="Chat history"
            aria-expanded={historyOpen}
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {historyOpen &&
        historyPos &&
        createPortal(
          <div
            ref={historyMenuRef}
            data-ai-sidebar-history
            className="fixed z-[80] max-h-72 w-64 overflow-y-auto rounded-xl border border-white/70 bg-white/95 p-1 shadow-lg backdrop-blur-md"
            style={{ top: historyPos.top, left: historyPos.left }}
          >
            {historyChats.length === 0 ? (
              <div className="px-3 py-2 text-xs text-zinc-500">No saved chats yet.</div>
            ) : (
              historyChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    onOpenHistoryChat(chat.id);
                    setHistoryOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-800 hover:bg-indigo-50/80"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  <span className="truncate">{chat.name.replace(/\.json$/i, '')}</span>
                </button>
              ))
            )}
          </div>,
          document.body
        )}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </aside>
  );
}