import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

export type AnnotationItem = {
  id: string
  kind: 'suggestion' | 'comment' | 'composer'
  /** Read by the compact marker and the overflow list. */
  label: string
  /** The full card shown in the rail or in a marker's popover. */
  card: ReactNode
  /** The compact stand-in shown when the note pane is too narrow for cards. */
  marker: ReactNode | null
  /** The anchor's viewport rect. Null hides the annotation. */
  anchorRect: () => { top: number; bottom: number } | null
  /** Scroll the note to the anchor. Used by the overflow list. */
  reveal?: () => void
  /** Member ids for grouped annotations, such as comments on one anchor. */
  memberIds?: string[]
  /** Keep the full card open instead of collapsing to a marker (the composer). */
  alwaysOpen?: boolean
}

const CARD_MIN = 200
const CARD_MAX = 320
const CARD_GAP = 8
const MARKER_SIZE = 24
const MARKER_GAP = 4
const EDGE = 12

/**
 * One rail for note annotations. Wide panes stack full cards in the right
 * gutter; narrow panes (AI sidebar open, small window) collapse to markers
 * with a floating card. The rail never changes the note layout.
 */
export function AnnotationRail({
  rootRef,
  items,
  requestedOpenId,
}: {
  rootRef: RefObject<HTMLElement>
  items: AnnotationItem[]
  /** An anchor to open, such as a clicked comment highlight. */
  requestedOpenId?: string | null
}) {
  const [narrow, setNarrow] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [hiddenIds, setHiddenIds] = useState<string[]>([])
  const [overflowOpen, setOverflowOpen] = useState(false)

  const itemsRef = useRef(items)
  itemsRef.current = items
  const hiddenRef = useRef(hiddenIds)
  hiddenRef.current = hiddenIds
  const cardRefs = useRef(new Map<string, HTMLElement>())
  const composerRefs = useRef(new Map<string, HTMLElement>())
  const markerRefs = useRef(new Map<string, HTMLElement>())
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const overflowButtonRef = useRef<HTMLButtonElement | null>(null)
  const overflowPanelRef = useRef<HTMLDivElement | null>(null)

  const regularItems = items.filter((item) => !item.alwaysOpen)
  const composerItems = items.filter((item) => item.alwaysOpen)
  const findItem = (id: string) =>
    regularItems.find((item) => item.id === id || item.memberIds?.includes(id))
  const active = composerItems.length
    ? undefined
    : (requestedOpenId ? findItem(requestedOpenId) : undefined) ??
      (openId ? findItem(openId) : undefined)
  const activeRef = useRef<AnnotationItem | undefined>(active)
  activeRef.current = active
  const activeId = active?.id ?? null

  useEffect(() => {
    if (requestedOpenId && narrow) setOpenId(requestedOpenId)
  }, [requestedOpenId, narrow])

  useEffect(() => {
    if (composerItems.length) setOpenId(null)
  }, [composerItems.length])

  useEffect(() => {
    if (!hiddenIds.length) setOverflowOpen(false)
  }, [hiddenIds.length])

  useEffect(() => {
    if (
      openId &&
      !regularItems.some((item) => item.id === openId || item.memberIds?.includes(openId))
    ) {
      setOpenId(null)
    }
  }, [regularItems, openId])

  const measure = useCallback(() => {
    const root = rootRef.current
    if (!root) return null
    const editor = root.querySelector<HTMLElement>('.bn-editor')
    const rootRect = root.getBoundingClientRect()
    const editorRight = editor ? editor.getBoundingClientRect().right - rootRect.left : rootRect.width
    const available = rootRect.width - editorRight - 16
    const scroll = root.querySelector<HTMLElement>('[data-note-scroll="true"]')
    return {
      narrow: available < CARD_MIN,
      rootRect,
      editorRight,
      available,
      scrollRect: scroll?.getBoundingClientRect(),
    }
  }, [rootRef])

  const setHidden = useCallback((ids: string[]) => {
    const previous = hiddenRef.current
    if (previous.length === ids.length && previous.every((id, index) => id === ids[index])) return
    hiddenRef.current = ids
    setHiddenIds(ids)
  }, [])

  const position = useCallback(() => {
    if (!itemsRef.current.length) {
      setHidden([])
      return
    }
    const metrics = measure()
    if (!metrics) return
    const { rootRect, editorRight, available, scrollRect } = metrics
    const isNarrow = metrics.narrow
    setNarrow((current) => (current === isNarrow ? current : isNarrow))

    const visible: { item: AnnotationItem; top: number }[] = []
    for (const item of itemsRef.current) {
      const rect = item.anchorRect()
      if (!rect) continue
      const inView = scrollRect
        ? rect.bottom >= scrollRect.top && rect.top <= scrollRect.bottom
        : true
      if (!inView) continue
      visible.push({ item, top: rect.top - rootRect.top })
    }
    visible.sort((first, second) => first.top - second.top)

    const width = Math.round(Math.max(CARD_MIN, Math.min(CARD_MAX, available)))
    const left = Math.max(
      8,
      available >= CARD_MAX ? rootRect.width - width - 16 : editorRight + EDGE
    )
    const markerLeft = Math.max(
      8,
      Math.min(editorRight + MARKER_GAP, rootRect.width - MARKER_SIZE - 8)
    )
    const hidden: string[] = []
    const placed = new Set<string>()

    if (isNarrow) {
      let cursor = -Infinity
      for (const entry of visible) {
        if (entry.item.alwaysOpen) continue
        const element = markerRefs.current.get(entry.item.id)
        if (!element) continue
        const top = Math.round(Math.max(entry.top, cursor))
        if (top + MARKER_SIZE > rootRect.height - EDGE) {
          element.style.display = 'none'
          hidden.push(entry.item.id)
          continue
        }
        element.style.display = ''
        element.style.left = `${markerLeft}px`
        element.style.top = `${top}px`
        cursor = top + MARKER_SIZE + MARKER_GAP
      }
      // The composer keeps its full card in a stable slot at the bottom-right.
      const composerWidth = Math.round(Math.min(CARD_MAX, rootRect.width - 32))
      for (const item of itemsRef.current) {
        if (!item.alwaysOpen) continue
        const element = composerRefs.current.get(item.id)
        if (!element) continue
        element.style.display = ''
        element.style.width = `${composerWidth}px`
        element.style.left = `${Math.max(8, rootRect.width - composerWidth - 16)}px`
        element.style.top = `${Math.max(8, rootRect.height - element.offsetHeight - 16)}px`
      }
      const popover = popoverRef.current
      const open = activeRef.current
      if (popover && open) {
        const entry = visible.find((item) => item.item.id === open.id)
        const popoverWidth = Math.round(Math.min(CARD_MAX, rootRect.width - 32))
        popover.style.width = `${popoverWidth}px`
        const height = popover.offsetHeight
        const top = entry ? entry.top : rootRect.height - height - 16
        const preferLeft = markerLeft - popoverWidth - 8
        const popoverLeft =
          preferLeft >= 8
            ? preferLeft
            : Math.max(8, Math.min(markerLeft + MARKER_SIZE + 4, rootRect.width - popoverWidth - 8))
        popover.style.display = ''
        popover.style.left = `${popoverLeft}px`
        popover.style.top = `${Math.max(8, Math.min(top, rootRect.height - height - 8))}px`
      }
    } else {
      let cursor = -Infinity
      for (const entry of visible) {
        const element = entry.item.alwaysOpen
          ? composerRefs.current.get(entry.item.id)
          : cardRefs.current.get(entry.item.id)
        if (!element) continue
        const top = Math.round(Math.max(entry.top, cursor))
        element.style.display = ''
        element.style.left = `${left}px`
        element.style.width = `${width}px`
        element.style.top = `${top}px`
        const height = element.offsetHeight
        if (!entry.item.alwaysOpen && top > rootRect.height - EDGE) {
          element.style.display = 'none'
          hidden.push(entry.item.id)
          continue
        }
        placed.add(entry.item.id)
        if (entry.item.alwaysOpen && top + height > rootRect.height - EDGE) {
          // The composer stays reachable even when its anchor is near the bottom.
          const clamped = Math.max(8, rootRect.height - height - 16)
          element.style.top = `${clamped}px`
          cursor = clamped + height + CARD_GAP
        } else {
          cursor = top + height + CARD_GAP
        }
      }
      // The composer can be off-screen; keep it at the bottom of the pane.
      for (const item of itemsRef.current) {
        if (!item.alwaysOpen || placed.has(item.id)) continue
        const element = composerRefs.current.get(item.id)
        if (!element) continue
        element.style.display = ''
        element.style.left = `${left}px`
        element.style.width = `${width}px`
        element.style.top = `${Math.max(8, rootRect.height - element.offsetHeight - 16)}px`
      }
    }

    setHidden(hidden)

    // Off-screen anchors keep no card or marker; the overflow list only counts
    // in-view annotations that did not fit.
    const visibleIds = new Set(visible.map((entry) => entry.item.id))
    for (const item of itemsRef.current) {
      if (item.alwaysOpen || visibleIds.has(item.id)) continue
      const element = isNarrow
        ? markerRefs.current.get(item.id)
        : cardRefs.current.get(item.id)
      if (element) element.style.display = 'none'
    }

    const overflow = overflowButtonRef.current
    if (overflow && hidden.length) {
      const composerHeight = isNarrow
        ? Math.max(0, ...[...composerRefs.current.values()].map((element) => element.offsetHeight))
        : 0
      overflow.style.left = `${isNarrow ? Math.max(8, markerLeft - 96) : left}px`
      overflow.style.top = `${rootRect.height - composerHeight - (composerHeight ? 16 : 0) - 36}px`
      overflow.style.width = `${isNarrow ? 96 : width}px`
    }
  }, [measure, setHidden])

  useLayoutEffect(() => {
    position()
  }, [items, narrow, openId, activeId, position])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const scroll = root.querySelector<HTMLElement>('[data-note-scroll="true"]')
    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(position)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(root)
    const editor = root.querySelector<HTMLElement>('.bn-editor')
    if (editor) observer.observe(editor)
    const mutation = new MutationObserver(schedule)
    mutation.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'data-comment-id'],
    })
    scroll?.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      observer.disconnect()
      mutation.disconnect()
      scroll?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [rootRef, position])

  useEffect(() => {
    if (!openId && !overflowOpen) return
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (popoverRef.current?.contains(target)) return
      if (overflowPanelRef.current?.contains(target)) return
      if (overflowButtonRef.current?.contains(target)) return
      for (const element of markerRefs.current.values()) if (element.contains(target)) return
      for (const element of cardRefs.current.values()) if (element.contains(target)) return
      for (const element of composerRefs.current.values()) if (element.contains(target)) return
      setOpenId(null)
      setOverflowOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpenId(null)
      setOverflowOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [openId, overflowOpen])

  const hiddenItems = items.filter((item) => hiddenIds.includes(item.id))

  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-label="Annotations">
      {narrow
        ? regularItems.map((item) => (
            <button
              key={item.id}
              ref={(element) => {
                if (element) markerRefs.current.set(item.id, element)
                else markerRefs.current.delete(item.id)
              }}
              type="button"
              aria-label={item.label}
              title={item.label}
              aria-haspopup="dialog"
              aria-expanded={active?.id === item.id}
              className="pointer-events-auto absolute flex h-6 min-w-6 items-center justify-center rounded-full px-0.5 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-indigo-300"
              onPointerEnter={() => {
                setOpenId(item.id)
                setOverflowOpen(false)
              }}
              onFocus={() => setOpenId(item.id)}
              onClick={() => {
                setOpenId(item.id)
                setOverflowOpen(false)
              }}
            >
              {item.marker}
            </button>
          ))
        : regularItems.map((item) => (
            <div
              key={item.id}
              ref={(element) => {
                if (element) cardRefs.current.set(item.id, element)
                else cardRefs.current.delete(item.id)
              }}
              className="pointer-events-auto absolute"
            >
              {item.card}
            </div>
          ))}
      {composerItems.map((item) => (
        <div
          key={item.id}
          ref={(element) => {
            if (element) composerRefs.current.set(item.id, element)
            else composerRefs.current.delete(item.id)
          }}
          className="pointer-events-auto absolute"
        >
          {item.card}
        </div>
      ))}
      {narrow && active ? (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={active.label}
          className="pointer-events-auto absolute"
        >
          {active.card}
        </div>
      ) : null}
      <button
        ref={overflowButtonRef}
        type="button"
        aria-label={`Show ${hiddenIds.length} more annotations`}
        onClick={() => {
          setOverflowOpen((open) => !open)
          setOpenId(null)
        }}
        className={`pointer-events-auto absolute z-20 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 shadow-lg hover:bg-zinc-50 ${
          hiddenIds.length ? '' : 'hidden'
        }`}
      >
        +{hiddenIds.length} more
      </button>
      {overflowOpen && hiddenItems.length ? (
        <div
          ref={overflowPanelRef}
          role="dialog"
          aria-label="More annotations"
          className="pointer-events-auto absolute right-4 bottom-4 z-20 max-h-[60vh] w-72 max-w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
        >
          <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            More annotations
          </div>
          {hiddenItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.reveal?.()
                setOverflowOpen(false)
              }}
              className="block w-full truncate rounded-md px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-100"
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
