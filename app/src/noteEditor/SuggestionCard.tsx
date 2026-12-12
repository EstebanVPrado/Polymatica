import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GitCompare, Sparkles, Check, X } from 'lucide-react'
import type { BlockNoteEditor } from '@blocknote/core'
import type { Node as ProseNode, MarkType } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { useEditorChange } from '@blocknote/react'
import { resolveSuggestionRun } from './suggestionModePlugin'
import type { SuggestionAuthor, SuggestionKind } from '@shared/suggestionText'
import type { AnnotationItem } from './AnnotationRail'

type SuggestionView = {
  dom: HTMLElement
  state: {
    doc: ProseNode
    schema: { marks: Record<string, MarkType | undefined> }
    tr: Transaction
  }
  coordsAtPos: (pos: number, assoc?: number) => { top: number; bottom: number }
  dispatch: (tr: Transaction) => void
}

type SuggestionItem = {
  id: string
  from: number
  to: number
  author: SuggestionAuthor
  kind: 'add' | 'delete' | 'replace'
  added: string
  removed: string
}

function markAuthor(mark: { attrs: Record<string, unknown> }): SuggestionAuthor {
  return mark.attrs.stringValue === 'ai' ? 'ai' : 'user'
}

function suggestionMarkOf(node: ProseNode): { kind: SuggestionKind; author: SuggestionAuthor } | null {
  const insert = node.marks.find((mark) => mark.type.name === 'suggestionInsert')
  if (insert) return { kind: 'insert', author: markAuthor(insert) }
  const remove = node.marks.find((mark) => mark.type.name === 'suggestionDelete')
  if (remove) return { kind: 'delete', author: markAuthor(remove) }
  return null
}

/** One suggestion per run of neighboring suggestion marks from the same author in one block. */
function collectSuggestions(doc: ProseNode): SuggestionItem[] {
  const items: SuggestionItem[] = []
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true
    let run: {
      author: SuggestionAuthor
      from: number
      to: number
      added: string
      removed: string
    } | null = null
    const flush = () => {
      if (!run) return
      const kind = run.added && run.removed ? 'replace' : run.added ? 'add' : run.removed ? 'delete' : null
      if (kind) {
        items.push({
          id: `${run.from}:${run.to}:${run.author}`,
          from: run.from,
          to: run.to,
          author: run.author,
          kind,
          added: run.added,
          removed: run.removed,
        })
      }
      run = null
    }
    block.content.forEach((child, offset) => {
      const childPos = pos + 1 + offset
      const mark = child.isText ? suggestionMarkOf(child) : null
      if (!mark) {
        flush()
        return
      }
      if (!run || run.author !== mark.author) {
        flush()
        run = {
          author: mark.author,
          from: childPos,
          to: childPos + child.nodeSize,
          added: '',
          removed: '',
        }
      }
      run.to = childPos + child.nodeSize
      const text = child.text ?? ''
      if (mark.kind === 'insert') run.added += text
      else run.removed += text
    })
    flush()
    return false
  })
  return items
}

function authorLabel(item: SuggestionItem, userName: string): string {
  return item.author === 'ai' ? 'AI' : userName.trim() || 'You'
}

function suggestionLabel(item: SuggestionItem, userName: string): string {
  const what = item.kind === 'replace' ? 'Replace' : item.kind === 'add' ? 'Add' : 'Delete'
  return `${what} suggestion by ${authorLabel(item, userName)}`
}

function SuggestionSummary({ item }: { item: SuggestionItem }) {
  if (item.kind === 'delete') {
    return (
      <>
        <span className="font-medium text-zinc-900">Delete:</span>{' '}
        <span className="text-rose-700 line-through">{item.removed}</span>
      </>
    )
  }
  if (item.kind === 'add') {
    return (
      <>
        <span className="font-medium text-zinc-900">Add:</span>{' '}
        <span className="text-green-800">{item.added}</span>
      </>
    )
  }
  return (
    <>
      <span className="font-medium text-zinc-900">Replace</span>{' '}
      <span className="text-rose-700 line-through">{item.removed}</span>{' '}
      <span className="text-zinc-500">with</span>{' '}
      <span className="text-green-800">{item.added}</span>
    </>
  )
}

function SuggestionCard({
  item,
  userName,
  onResolve,
}: {
  item: SuggestionItem
  userName: string
  onResolve: (action: 'accept' | 'reject') => void
}) {
  const isAi = item.author === 'ai'
  const name = authorLabel(item, userName)
  return (
    <article
      role="dialog"
      aria-label="Suggestion"
      onMouseDown={(event) => event.preventDefault()}
      className="rounded-xl border border-zinc-200 bg-white p-3 text-left shadow-lg"
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-600">
          {isAi ? <Sparkles className="h-3.5 w-3.5" /> : name.charAt(0).toUpperCase() || '?'}
        </span>
        <div className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-zinc-900">{name}</span>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-zinc-700">
            <SuggestionSummary item={item} />
          </p>
          <div className="mt-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => onResolve('accept')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-green-800 hover:bg-green-50"
            >
              <Check className="h-3.5 w-3.5" />
              Accept
            </button>
            <button
              type="button"
              onClick={() => onResolve('reject')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
            >
              <X className="h-3.5 w-3.5" />
              Reject
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

function SuggestionMarker({ count = 1 }: { count?: number }) {
  return (
    <span className="flex items-center gap-1 text-zinc-500">
      <GitCompare className="h-4 w-4" strokeWidth={2} />
      <span className="text-[12px] font-medium leading-none">{count}</span>
    </span>
  )
}

/**
 * Reads the note's suggestion marks and turns each one into a rail item. The
 * annotation rail decides whether to show a card or a compact marker.
 */
export function useSuggestionReview(
  editor: BlockNoteEditor<any, any, any>,
  userName: string
): AnnotationItem[] {
  const [items, setItems] = useState<SuggestionItem[]>([])
  const itemsRef = useRef(items)
  itemsRef.current = items
  const signatureRef = useRef('')
  const editorRef = useRef(editor)
  if (editorRef.current !== editor) {
    editorRef.current = editor
    signatureRef.current = ''
  }

  const refresh = useCallback(() => {
    const view = editor.prosemirrorView as SuggestionView | null | undefined
    if (!view) {
      if (signatureRef.current || itemsRef.current.length) {
        signatureRef.current = ''
        setItems([])
      }
      return
    }
    const next = collectSuggestions(view.state.doc)
    const signature = next
      .map((item) => `${item.id}:${item.kind}:${item.author}:${item.added}:${item.removed}`)
      .join('|')
    if (signature === signatureRef.current && itemsRef.current.length === next.length) return
    signatureRef.current = signature
    setItems(next)
  }, [editor])

  useEditorChange(refresh, editor)

  useLayoutEffect(() => {
    refresh()
    if (editor.prosemirrorView) return
    // BlockNote mounts its view after this component's first layout pass.
    let frame = 0
    let attempts = 0
    const tick = () => {
      if (editor.prosemirrorView) {
        refresh()
        return
      }
      attempts += 1
      if (attempts >= 60) return
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [refresh, editor])

  const rectOf = useCallback((item: SuggestionItem) => {
    const view = editor.prosemirrorView as SuggestionView | null | undefined
    if (!view) return null
    try {
      return {
        top: view.coordsAtPos(item.from).top,
        bottom: view.coordsAtPos(Math.max(item.from, item.to - 1)).bottom,
      }
    } catch {
      return null
    }
  }, [editor])

  const revealOf = useCallback((item: SuggestionItem) => {
    const view = editor.prosemirrorView as SuggestionView | null | undefined
    if (!view) return
    const scroll = view.dom.closest<HTMLElement>('[data-note-scroll="true"]')
    if (!scroll) return
    try {
      const rect = view.coordsAtPos(item.from)
      const scrollRect = scroll.getBoundingClientRect()
      scroll.scrollTop += rect.top - scrollRect.top - scrollRect.height / 3
    } catch {
      /* the anchor is not rendered */
    }
  }, [editor])

  const act = useCallback((item: SuggestionItem, action: 'accept' | 'reject') => {
    const view = editor.prosemirrorView as SuggestionView | null | undefined
    if (!view) return
    resolveSuggestionRun(view, item.from, item.to, action)
  }, [editor])

  return useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        kind: 'suggestion' as const,
        label: suggestionLabel(item, userName),
        anchorRect: () => rectOf(item),
        reveal: () => revealOf(item),
        card: (
          <SuggestionCard
            item={item}
            userName={userName}
            onResolve={(action) => act(item, action)}
          />
        ),
        marker: <SuggestionMarker />,
      })),
    [items, userName, rectOf, revealOf, act]
  )
}
