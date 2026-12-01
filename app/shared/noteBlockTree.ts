import type { BlockType, NoteBlock } from './types'

export type BlockPath = number[]

export function createBlockId(): string {
  return `b-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function flattenBlocks(blocks: NoteBlock[]): NoteBlock[] {
  const out: NoteBlock[] = []
  const walk = (list: NoteBlock[]) => {
    for (const block of list) {
      out.push(block)
      if (block.children?.length) walk(block.children)
    }
  }
  walk(blocks)
  return out
}

export function findBlockPath(blocks: NoteBlock[], id: string): BlockPath | null {
  const search = (list: NoteBlock[], prefix: BlockPath): BlockPath | null => {
    for (let i = 0; i < list.length; i += 1) {
      const path = [...prefix, i]
      if (list[i].id === id) return path
      const kids = list[i].children
      if (kids?.length) {
        const found = search(kids, path)
        if (found) return found
      }
    }
    return null
  }
  return search(blocks, [])
}

export function insertSiblingAfter(
  blocks: NoteBlock[],
  path: BlockPath,
  newBlock: NoteBlock
): NoteBlock[] {
  const clone = structuredClone(blocks) as NoteBlock[]
  const insertAt = (list: NoteBlock[], depth: number) => {
    const i = path[depth]
  if (depth === path.length - 1) {
      list.splice(i + 1, 0, newBlock)
      return
    }
    insertAt(list[i].children ?? (list[i].children = []), depth + 1)
  }
  insertAt(clone, 0)
  return clone
}

export function removeBlockAt(blocks: NoteBlock[], path: BlockPath): NoteBlock[] {
  const clone = structuredClone(blocks) as NoteBlock[]
  const remove = (list: NoteBlock[], depth: number) => {
    if (depth === path.length - 1) {
      list.splice(path[depth], 1)
      return
    }
    const i = path[depth]
    if (list[i]?.children) remove(list[i].children!, depth + 1)
  }
  remove(clone, 0)
  return clone
}

/** Fold legacy flat depth into children when loading old notes. */
export function normalizeLegacyDepth(blocks: NoteBlock[]): NoteBlock[] {
  const result: NoteBlock[] = []
  const stack: { depth: number; block: NoteBlock }[] = []

  for (const raw of blocks) {
    const depth = raw.depth ?? 0
    const block: NoteBlock = { ...raw, depth: undefined, children: raw.children ? [...raw.children] : undefined }

    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) stack.pop()

    if (stack.length === 0) {
      result.push(block)
    } else {
      const parent = stack[stack.length - 1].block
      if (!parent.children) parent.children = []
      parent.children.push(block)
    }
    if (depth > 0 || isNestable(block.type)) stack.push({ depth, block })
  }
  return renumberNumberedLists(result)
}

function isNestable(type: BlockType): boolean {
  return type === 'bullet' || type === 'todo' || type === 'numbered' || type === 'toggle'
}

export function renumberNumberedLists(blocks: NoteBlock[]): NoteBlock[] {
  const walk = (list: NoteBlock[]) => {
    let num = 1
    for (const block of list) {
      if (block.type === 'numbered') {
        block.listIndex = num
        num += 1
      } else if (block.type !== 'bullet' && block.type !== 'todo') {
        num = 1
      }
      if (block.children?.length) walk(block.children)
    }
  }
  const clone = structuredClone(blocks) as NoteBlock[]
  walk(clone)
  return clone
}

export function mapBlockById(
  blocks: NoteBlock[],
  id: string,
  updater: (block: NoteBlock) => NoteBlock
): NoteBlock[] {
  return blocks.map((block) => {
    if (block.id === id) return updater(block)
    if (block.children?.length) {
      return { ...block, children: mapBlockById(block.children, id, updater) }
    }
    return block
  })
}

export function insertAfterBlock(blocks: NoteBlock[], afterId: string, newBlock: NoteBlock): NoteBlock[] {
  const path = findBlockPath(blocks, afterId)
  if (!path) return renumberNumberedLists([...blocks, newBlock])
  return renumberNumberedLists(insertSiblingAfter(blocks, path, newBlock))
}

export function deleteBlockById(blocks: NoteBlock[], blockId: string): NoteBlock[] {
  const path = findBlockPath(blocks, blockId)
  if (!path) return blocks
  return renumberNumberedLists(removeBlockAt(blocks, path))
}