import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import type { MarkType, Node as ProseNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import {
  resolveSuggestion,
  suggestionRange,
  type SuggestionAction,
  type SuggestionKind,
} from './suggestionModePlugin'

type SuggestionView = {
  posAtDOM: (node: Node, offset: number) => number
  state: {
    doc: ProseNode
    schema: { marks: Record<string, MarkType | undefined> }
    tr: Transaction
  }
  dispatch: (tr: Transaction) => void
}

type OpenSuggestion = {
  kind: SuggestionKind
  from: number
  to: number
  top: number
  left: number
}

function markElement(target: EventTarget | null): HTMLElement | null {
  const element =
    target instanceof Element ? target : target instanceof Node ? target.parentElement : null
  return element?.closest<HTMLElement>('.note-suggestion-insert, .note-suggestion-delete') ?? null
}

function placeCard(rect: DOMRect): { top: number; left: number } {
  const width = 168
  const height = 36
  let left = rect.left
  let top = rect.bottom + 6
  if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8)
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6)
  return { top, left }
}

function suggestionFromTarget(view: SuggestionView, target: EventTarget | null): OpenSuggestion | null {
  const mark = markElement(target)
  if (!mark?.isConnected) return null
  const content = mark.querySelector('[data-mark-view-content]') ?? mark
  let pos: number
  try {
    pos = view.posAtDOM(content, 0)
  } catch {
    return null
  }
  const kind: SuggestionKind = mark.classList.contains('note-suggestion-delete') ? 'delete' : 'insert'
  const markType = view.state.schema.marks[kind === 'insert' ? 'suggestionInsert' : 'suggestionDelete']
  if (!markType) return null
  const range = suggestionRange(view.state.doc, pos, markType)
  if (!range) return null
  return { kind, ...range, ...placeCard(mark.getBoundingClientRect()) }
}

/**
 * Hovering or clicking a suggestion opens a card with Accept and Reject.
 * Accept keeps inserted text and drops removed text. Reject does the opposite.
 */
export function useSuggestionReview(getView: () => SuggestionView | null | undefined) {
  const [open, setOpen] = useState<OpenSuggestion | null>(null)
  const openRef = useRef(open)
  openRef.current = open
  const pinnedRef = useRef(false)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)
  const hideTimer = useRef<number | null>(null)

  const clearHide = () => {
    if (hideTimer.current != null) window.clearTimeout(hideTimer.current)
    hideTimer.current = null
  }

  const reveal = (target: EventTarget | null, pin: boolean) => {
    const view = getView()
    if (!view) return
    const next = suggestionFromTarget(view, target)
    if (!next) return
    clearHide()
    anchorRef.current = markElement(target)
    if (pin) pinnedRef.current = true
    setOpen(next)
  }

  const scheduleHide = () => {
    if (pinnedRef.current) return
    clearHide()
    hideTimer.current = window.setTimeout(() => {
      anchorRef.current = null
      setOpen(null)
    }, 220)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (event: globalThis.MouseEvent) => {
      if (cardRef.current?.contains(event.target as Node)) return
      if (markElement(event.target)) return
      pinnedRef.current = false
      anchorRef.current = null
      setOpen(null)
    }
    const onScroll = () => {
      const anchor = anchorRef.current
      if (!anchor?.isConnected) return
      const spot = placeCard(anchor.getBoundingClientRect())
      setOpen((current) => (current ? { ...current, ...spot } : current))
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  const act = (action: SuggestionAction) => {
    const view = getView()
    const current = openRef.current
    if (!view || !current) return
    resolveSuggestion(view, current.from, current.to, current.kind, action)
    pinnedRef.current = false
    anchorRef.current = null
    setOpen(null)
  }

  const card = open
    ? createPortal(
        <div
          ref={cardRef}
          role="dialog"
          aria-label="Suggestion"
          className="fixed z-50 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 text-[11px] shadow-lg"
          style={{ top: open.top, left: open.left }}
          onPointerEnter={clearHide}
          onPointerLeave={scheduleHide}
          onMouseDown={(event) => event.preventDefault()}
        >
          <button
            type="button"
            onClick={() => act('accept')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-medium text-green-800 hover:bg-green-50"
          >
            <Check className="h-3.5 w-3.5" />
            Accept
          </button>
          <button
            type="button"
            onClick={() => act('reject')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-medium text-rose-700 hover:bg-rose-50"
          >
            <X className="h-3.5 w-3.5" />
            Reject
          </button>
        </div>,
        document.body
      )
    : null

  return {
    card,
    onPointerOver: (event: PointerEvent) => reveal(event.target, false),
    onPointerOut: (event: PointerEvent) => {
      const leaving = markElement(event.target)
      const entering = markElement(event.relatedTarget)
      if (leaving && entering && leaving === entering) return
      if (cardRef.current?.contains(event.relatedTarget as Node)) return
      if (!leaving) return
      scheduleHide()
    },
    onClick: (event: MouseEvent) => reveal(event.target, true),
  }
}
