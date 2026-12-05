import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  SIDEBAR_MODULE_SORTS,
  SIDEBAR_SHOW_OPTIONS,
  type SidebarModuleOptions,
  type SidebarModuleSort,
  type SidebarShowOption,
} from '@shared/types';
import { MENU_ITEM_CLASS } from '../solidChrome';
import { FloatingRowMenu } from './sidebarMenus';

const SORT_LABELS: Record<SidebarModuleSort, string> = {
  manual: 'Manual',
  lastEdited: 'Last Edited',
};

type MenuView = 'root' | 'sort' | 'show';

export function ModuleOptionsMenu({
  anchor,
  options,
  onClose,
  onSortChange,
  onShowChange,
}: {
  anchor: HTMLElement;
  options: SidebarModuleOptions;
  onClose: () => void;
  onSortChange: (sort: SidebarModuleSort) => void;
  onShowChange: (show: SidebarShowOption) => void;
}) {
  const [view, setView] = useState<MenuView>('root');

  useEffect(() => {
    setView('root');
  }, [anchor]);

  return (
    <FloatingRowMenu anchor={anchor} onClose={onClose}>
      {view === 'root' ? (
        <>
          <button type="button" onClick={() => setView('sort')} className={MENU_ITEM_CLASS}>
            <span className="flex-1">Sort</span>
            <span className="shrink-0 text-[10px] text-zinc-400">
              {SORT_LABELS[options.sort]}
            </span>
            <ChevronRight className="h-3 w-3 shrink-0 text-zinc-400" />
          </button>
          <button type="button" onClick={() => setView('show')} className={MENU_ITEM_CLASS}>
            <span className="flex-1">Show</span>
            <span className="shrink-0 text-[10px] text-zinc-400">
              {options.show} items
            </span>
            <ChevronRight className="h-3 w-3 shrink-0 text-zinc-400" />
          </button>
        </>
      ) : (
        <>
          <button type="button" onClick={() => setView('root')} className={MENU_ITEM_CLASS}>
            <ChevronLeft className="h-3 w-3 shrink-0 text-zinc-400" />
            <span className="flex-1">{view === 'sort' ? 'Sort' : 'Show'}</span>
          </button>
          <div className="my-1 border-t border-zinc-100" />
          {view === 'sort'
            ? SIDEBAR_MODULE_SORTS.map((sort) => (
                <button
                  key={sort}
                  type="button"
                  onClick={() => {
                    onSortChange(sort);
                    onClose();
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  <span className="flex-1">{SORT_LABELS[sort]}</span>
                  {options.sort === sort && (
                    <Check className="h-3 w-3 shrink-0 text-indigo-500" />
                  )}
                </button>
              ))
            : SIDEBAR_SHOW_OPTIONS.map((show) => (
                <button
                  key={show}
                  type="button"
                  onClick={() => {
                    onShowChange(show);
                    onClose();
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  <span className="flex-1">{show} items</span>
                  {options.show === show && (
                    <Check className="h-3 w-3 shrink-0 text-indigo-500" />
                  )}
                </button>
              ))}
        </>
      )}
    </FloatingRowMenu>
  );
}
