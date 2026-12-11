import type { Node as ProseNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { CommentAnchor } from '@shared/types'

export const COMMENT_HIGHLIGHT_PLUGIN_KEY = new PluginKey('polymatica-comments')

export type HighlightComment = CommentAnchor & { id: string }

type TextBlockRange = {
  contentStart: number
  contentEnd: number
  textStart: number
  textEnd: number
}

type DocTextIndex = {
  text: string
  /** ProseMirror position of each character in `text`; -1 marks a block separator. */
  positions: number[]
  /** Text blocks in document order, matching the note's flattened block list. */
  blocks: TextBlockRange[]
}

/**
 * The note body as one string, with the ProseMirror position of every
 * character. Blocks are joined by a newline so a selection that spans blocks
 * can still be found.
 */
function buildDocTextIndex(doc: ProseNode): DocTextIndex {
  const index: DocTextIndex = { text: '', positions: [], blocks: [] }
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (index.text.length > 0) {
      index.text += '\n'
      index.positions.push(-1)
    }
    const contentStart = pos + 1
    const text = node.textContent
    const textStart = index.text.length
    for (let offset = 0; offset < text.length; offset += 1) {
      index.text += text[offset]
      index.positions.push(contentStart + offset)
    }
    index.blocks.push({
      contentStart,
      contentEnd: contentStart + text.length,
      textStart,
      textEnd: textStart + text.length,
    })
    return false
  })
  return index
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0
  let count = 0
  let at = 0
  while ((at = haystack.indexOf(needle, at)) >= 0) {
    count += 1
    at += needle.length
  }
  return count
}

function occurrenceAt(
  text: string,
  needle: string,
  occurrence: number
): number {
  if (!needle) return -1
  let at = -1
  let from = 0
  for (let index = 0; index <= occurrence; index += 1) {
    at = text.indexOf(needle, from)
    if (at < 0) return -1
    from = at + needle.length
  }
  return at
}

/** The anchor for the editor selection, used when the user starts a comment. */
export function commentAnchorFromSelection(state: EditorState): CommentAnchor | null {
  const { from, to } = state.selection
  if (from === to) return null
  const quote = state.doc.textBetween(from, to, '\n')
  if (!quote.trim()) return null
  const index = buildDocTextIndex(state.doc)
  const blockIndex = index.blocks.findIndex(
    (block) => from >= block.contentStart && from <= block.contentEnd
  )
  if (blockIndex < 0) return null
  const block = index.blocks[blockIndex]
  const start = Math.max(0, from - block.contentStart)
  const textOffset = block.textStart + start
  return {
    quote,
    occurrence: countOccurrences(index.text.slice(0, textOffset), quote),
    blockIndex,
    start,
  }
}

function locateComment(
  index: DocTextIndex,
  comment: CommentAnchor
): { textStart: number; length: number } | null {
  // The stored block and offset are right until an edit moves the text.
  const block = index.blocks[comment.blockIndex]
  if (block) {
    const local = index.text.slice(block.textStart, block.textEnd)
    if (local.slice(comment.start, comment.start + comment.quote.length) === comment.quote) {
      return { textStart: block.textStart + comment.start, length: comment.quote.length }
    }
  }
  const byOccurrence = occurrenceAt(index.text, comment.quote, comment.occurrence)
  if (byOccurrence >= 0) return { textStart: byOccurrence, length: comment.quote.length }
  const first = index.text.indexOf(comment.quote)
  return first >= 0 ? { textStart: first, length: comment.quote.length } : null
}

/**
 * Paints a comment's quote without touching the document. Decorations are
 * rebuilt from the current text, so edits keep the highlight on the words.
 */
export function createCommentHighlightPlugin(
  getComments: () => HighlightComment[]
): Plugin {
  return new Plugin({
    key: COMMENT_HIGHLIGHT_PLUGIN_KEY,
    props: {
      decorations(state) {
        const comments = getComments()
        if (!comments.length) return DecorationSet.empty
        const index = buildDocTextIndex(state.doc)
        const decorations: Decoration[] = []
        for (const comment of comments) {
          const located = locateComment(index, comment)
          if (!located) continue
          const positions = index.positions.slice(
            located.textStart,
            located.textStart + located.length
          )
          // Split at block boundaries: an inline decoration cannot span blocks.
          let runStart = 0
          for (let offset = 0; offset <= positions.length; offset += 1) {
            const atBoundary = offset === positions.length || positions[offset] === -1
            if (!atBoundary) continue
            if (offset > runStart) {
              const first = positions[runStart]
              const last = positions[offset - 1]
              if (first >= 0 && last >= 0) {
                decorations.push(
                  Decoration.inline(first, last + 1, {
                    class: 'polymatica-comment-highlight',
                    'data-comment-id': comment.id,
                  })
                )
              }
            }
            runStart = offset + 1
          }
        }
        return DecorationSet.create(state.doc, decorations)
      },
    },
  })
}

/** Draft comments share the real comment shape, but never render a card. */
export const DRAFT_COMMENT_ID = '__draft__'
