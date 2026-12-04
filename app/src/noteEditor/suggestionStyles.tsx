import { createReactStyleSpec } from '@blocknote/react'
import type { Mark } from '@tiptap/core'

function SuggestionInsert({
  contentRef,
}: {
  contentRef: (el: HTMLElement | null) => void
}) {
  return <span ref={contentRef} className="note-suggestion-insert" />
}

function SuggestionDelete({
  contentRef,
}: {
  contentRef: (el: HTMLElement | null) => void
}) {
  return <span ref={contentRef} className="note-suggestion-delete" />
}

function tuneMark(
  spec: ReturnType<typeof createReactStyleSpec>,
  options: { inclusive: boolean; excludes: string }
) {
  const mark = spec.implementation.mark as Mark
  mark.config.inclusive = options.inclusive
  mark.config.excludes = options.excludes
  return spec
}

/** New text typed in Suggest mode. Inclusive, so the next character stays green. */
export const suggestionInsertStyle = tuneMark(
  createReactStyleSpec(
    { type: 'suggestionInsert', propSchema: 'boolean' },
    { render: SuggestionInsert }
  ),
  { inclusive: true, excludes: 'suggestionDelete' }
)

/** Text removed in Suggest mode. Exclusive, so typing beside it starts a new insertion. */
export const suggestionDeleteStyle = tuneMark(
  createReactStyleSpec(
    { type: 'suggestionDelete', propSchema: 'boolean' },
    { render: SuggestionDelete }
  ),
  { inclusive: false, excludes: 'suggestionInsert' }
)
