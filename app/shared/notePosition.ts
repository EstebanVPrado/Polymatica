export type NewNotePosition = 'top' | 'bottom'

export const NEW_NOTE_POSITION_KEY = 'polymatica.newNotePosition'

/**
 * Notes with no stored order sort after notes that have one, then by title.
 * A new note at the bottom uses a rank past this so it stays last.
 */
export const UNORDERED_NOTE_RANK = 1_000_000_000

const listeners = new Set<(position: NewNotePosition) => void>()

export function readNewNotePosition(): NewNotePosition {
  if (typeof localStorage === 'undefined') return 'top'
  return localStorage.getItem(NEW_NOTE_POSITION_KEY) === 'bottom' ? 'bottom' : 'top'
}

export function writeNewNotePosition(position: NewNotePosition): void {
  if (typeof localStorage === 'undefined') return
  if (position === 'bottom') localStorage.setItem(NEW_NOTE_POSITION_KEY, 'bottom')
  else localStorage.removeItem(NEW_NOTE_POSITION_KEY)
  for (const listener of listeners) listener(position)
}

export function subscribeNewNotePosition(listener: (position: NewNotePosition) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function noteSiblingRank(order: number | undefined): number {
  return typeof order === 'number' && Number.isFinite(order) ? order : UNORDERED_NOTE_RANK
}

/** Order that places a new note at the top or bottom of this sibling list. */
export function orderForNewSibling(
  siblings: Array<{ order?: number }>,
  position: NewNotePosition
): number {
  if (siblings.length === 0) return 0
  const ranks = siblings.map((sibling) => noteSiblingRank(sibling.order))
  return position === 'top' ? Math.min(...ranks) - 1 : Math.max(...ranks) + 1
}
