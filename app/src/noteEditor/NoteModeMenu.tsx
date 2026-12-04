import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, GitCompare, Pencil, type LucideIcon } from 'lucide-react'
import { MENU_ITEM_CLASS, MENU_PANEL_CLASS } from '../components/solidChrome'

export type NoteCanvasMode = 'edit' | 'suggest'

const OPTIONS: { id: NoteCanvasMode; label: string; icon: LucideIcon }[] = [
  { id: 'edit', label: 'Edit', icon: Pencil },
  { id: 'suggest', label: 'Suggest', icon: GitCompare },
]

/** Mode menu on the note canvas: Edit, or Suggest. */
export function NoteModeMenu({
  mode,
  onChange,
}: {
  mode: NoteCanvasMode
  onChange: (mode: NoteCanvasMode) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const current = OPTIONS.find((option) => option.id === mode) ?? OPTIONS[0]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Mode"
        title="Mode"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        className={`liquid-glass-control inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-zinc-700 ${
          open ? 'bg-white/90' : ''
        }`}
      >
        <current.icon
          className={`h-3.5 w-3.5 ${mode === 'suggest' ? 'text-green-800' : 'text-zinc-500'}`}
          strokeWidth={2}
        />
        <span className="text-zinc-400">Mode</span>
        <span className={mode === 'suggest' ? 'text-green-800' : 'text-zinc-800'}>
          {current.label}
        </span>
        <ChevronDown className="h-3 w-3 text-zinc-400" strokeWidth={2.25} />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Mode"
          className={`absolute right-0 top-full z-30 mt-1 w-36 ${MENU_PANEL_CLASS}`}
        >
          {OPTIONS.map((option) => {
            const selected = option.id === mode
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option.id)
                  setOpen(false)
                }}
                className={`${MENU_ITEM_CLASS} justify-between`}
              >
                <span
                  className={`flex min-w-0 items-center gap-1.5 ${
                    option.id === 'suggest' ? 'text-green-800' : ''
                  }`}
                >
                  <option.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  {option.label}
                </span>
                {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-zinc-500" /> : null}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
