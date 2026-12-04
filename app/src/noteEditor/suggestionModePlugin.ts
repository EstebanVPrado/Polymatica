import { Fragment, type MarkType, type Node as ProseNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state'
import { ReplaceStep } from '@tiptap/pm/transform'

const suggestionPluginKey = new PluginKey('polymatica-suggestion')
const SUGGESTION_META = 'polymatica-suggestion'

export type SuggestionKind = 'insert' | 'delete'
export type SuggestionAction = 'accept' | 'reject'

type SuggestionDispatch = {
  state: {
    readonly doc: ProseNode
    readonly schema: { marks: Record<string, MarkType | undefined> }
    readonly tr: Transaction
  }
  dispatch: (tr: Transaction) => void
}

/** The whole run of one suggestion mark that contains `pos`. */
export function suggestionRange(
  doc: ProseNode,
  pos: number,
  markType: MarkType
): { from: number; to: number } | null {
  const $pos = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)))
  const after = $pos.nodeAfter
  const before = $pos.nodeBefore
  let from = pos
  let to = pos
  if (after?.isText && markType.isInSet(after.marks)) to = pos + after.nodeSize
  else if (before?.isText && markType.isInSet(before.marks)) from = pos - before.nodeSize
  else return null
  while (from > 0) {
    const $from = doc.resolve(from)
    if (!$from.nodeBefore?.isText || !markType.isInSet($from.nodeBefore.marks)) break
    from -= $from.nodeBefore.nodeSize
  }
  while (to < doc.content.size) {
    const $to = doc.resolve(to)
    if (!$to.nodeAfter?.isText || !markType.isInSet($to.nodeAfter.marks)) break
    to += $to.nodeAfter.nodeSize
  }
  return from < to ? { from, to } : null
}

/**
 * Accept keeps an insertion and drops a deletion. Reject drops an insertion
 * and restores a deletion. The transaction is not tracked as a new suggestion.
 */
export function resolveSuggestion(
  view: SuggestionDispatch,
  from: number,
  to: number,
  kind: SuggestionKind,
  action: SuggestionAction
) {
  const drop =
    (kind === 'insert' && action === 'reject') || (kind === 'delete' && action === 'accept')
  const markName = kind === 'insert' ? 'suggestionInsert' : 'suggestionDelete'
  const mark = view.state.schema.marks[markName]
  const tr = view.state.tr
  if (drop) tr.delete(from, to)
  else if (mark) tr.removeMark(from, to, mark)
  tr.setMeta(SUGGESTION_META, true)
  view.dispatch(tr)
}

type SuggestionChange = {
  /** Start of this edit in the document after the user's transaction. */
  from: number
  insertedSize: number
  restore: Fragment
}

function skipTransaction(tr: Transaction): boolean {
  return Boolean(
    tr.getMeta(SUGGESTION_META) || tr.getMeta('history$') || tr.getMeta('preventUpdate')
  )
}

/** Positions after `stepIndex`, then through every later transaction, land in the final doc. */
function mapToFinal(
  transactions: readonly Transaction[],
  txIndex: number,
  stepIndex: number,
  pos: number,
  assoc: number
): number {
  let mapped = transactions[txIndex].mapping.slice(stepIndex).map(pos, assoc)
  for (let later = txIndex + 1; later < transactions.length; later += 1) {
    mapped = transactions[later].mapping.map(mapped, assoc)
  }
  return mapped
}

/**
 * Text the step removed, minus characters the user had just inserted. Those
 * disappear for real. Everything else comes back with the deletion mark.
 */
function deletedText(
  doc: ProseNode,
  from: number,
  to: number,
  insertType: MarkType,
  deleteType: MarkType
): Fragment {
  const parts: ProseNode[] = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return
    const start = Math.max(from, pos)
    const end = Math.min(to, pos + node.nodeSize)
    const text = node.text.slice(start - pos, end - pos)
    if (!text) return
    if (insertType.isInSet(node.marks)) return
    const marks = node.marks.filter((mark) => mark.type !== insertType)
    parts.push(
      doc.type.schema.text(text, deleteType.isInSet(marks) ? marks : [...marks, deleteType.create()])
    )
  })
  return Fragment.from(parts)
}

/**
 * Where the caret should sit after a suggestion is recorded. A pure deletion
 * leaves it in front of the struck text, so the next backspace reaches the
 * previous character. Typed text leaves it after the new characters.
 */
function caretAfter(head: number, changes: SuggestionChange[]): number {
  let caret = head
  for (const change of changes) {
    if (change.restore.size === 0 || caret < change.from) continue
    if (caret === change.from && change.insertedSize === 0) continue
    caret += change.restore.size
  }
  return caret
}

/**
 * In Suggest mode, typed text gains the insertion mark and removed text stays
 * in the document with the deletion mark. Edits the schema cannot mark, such
 * as code, go through unchanged.
 */
export function createSuggestionModePlugin(enabled: () => boolean): Plugin {
  return new Plugin({
    key: suggestionPluginKey,
    appendTransaction(transactions, _oldState, newState) {
      if (!enabled() || transactions.some(skipTransaction)) return null
      if (!transactions.some((tr) => tr.docChanged)) return null

      const insertType = newState.schema.marks.suggestionInsert
      const deleteType = newState.schema.marks.suggestionDelete
      if (!insertType || !deleteType) return null

      const changes: SuggestionChange[] = []
      transactions.forEach((transaction, txIndex) => {
        if (!transaction.docChanged || skipTransaction(transaction)) return
        transaction.steps.forEach((step, stepIndex) => {
          if (!(step instanceof ReplaceStep)) return
          const docBefore = transaction.docs[stepIndex]
          if (!docBefore) return
          const $from = docBefore.resolve(step.from)
          const $to = docBefore.resolve(step.to)
          if (!$from.parent.isTextblock || !$from.parent.type.allowsMarkType(insertType)) return
          if (step.from !== step.to && !$from.sameParent($to)) return

          const from = mapToFinal(transactions, txIndex, stepIndex + 1, step.from, 1)
          const insertedEnd = mapToFinal(
            transactions,
            txIndex,
            stepIndex + 1,
            step.from + step.slice.size,
            -1
          )
          changes.push({
            from,
            insertedSize: Math.max(0, insertedEnd - from),
            restore:
              step.from === step.to
                ? Fragment.empty
                : deletedText(docBefore, step.from, step.to, insertType, deleteType),
          })
        })
      })

      if (!changes.length) return null
      const tr = newState.tr
      // Higher positions first, so an insert does not shift a range we have not applied yet.
      const ordered = [...changes].sort((left, right) => right.from - left.from)
      for (const change of ordered) {
        if (change.restore.size > 0) tr.insert(change.from, change.restore)
        const insertFrom = change.from + change.restore.size
        const insertTo = insertFrom + change.insertedSize
        if (insertTo > insertFrom) {
          tr.removeMark(insertFrom, insertTo, deleteType)
          tr.addMark(insertFrom, insertTo, insertType.create())
        }
      }
      if (changes.some((change) => change.restore.size > 0)) {
        const caret = caretAfter(newState.selection.head, changes)
        const pos = Math.max(0, Math.min(caret, tr.doc.content.size))
        tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
      }
      if (!tr.docChanged && tr.selection.eq(newState.selection)) return null
      tr.setMeta(SUGGESTION_META, true)
      return tr
    },
  })
}
