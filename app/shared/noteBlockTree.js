const MAX_NEST_DEPTH = 5;
export function createBlockId() {
    return `b-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
export function flattenBlocks(blocks) {
    const out = [];
    const walk = (list) => {
        for (const block of list) {
            out.push(block);
            if (block.children?.length)
                walk(block.children);
        }
    };
    walk(blocks);
    return out;
}
export function findBlockById(blocks, id) {
    for (const block of blocks) {
        if (block.id === id)
            return block;
        if (block.children?.length) {
            const found = findBlockById(block.children, id);
            if (found)
                return found;
        }
    }
    return null;
}
export function findBlockPath(blocks, id) {
    const search = (list, prefix) => {
        for (let i = 0; i < list.length; i += 1) {
            const path = [...prefix, i];
            if (list[i].id === id)
                return path;
            const kids = list[i].children;
            if (kids?.length) {
                const found = search(kids, path);
                if (found)
                    return found;
            }
        }
        return null;
    };
    return search(blocks, []);
}
export function getBlockAt(blocks, path) {
    let list = blocks;
    let node = null;
    for (const index of path) {
        node = list[index] ?? null;
        if (!node)
            return null;
        list = node.children ?? [];
    }
    return node;
}
export function getParentList(blocks, path) {
    if (path.length === 0)
        return blocks;
    let list = blocks;
    for (let d = 0; d < path.length - 1; d += 1) {
        list = list[path[d]]?.children ?? [];
    }
    return list;
}
export function updateBlockAt(blocks, path, updater) {
    const clone = structuredClone(blocks);
    const walk = (list, depth) => {
        if (depth === path.length - 1) {
            const i = path[depth];
            if (list[i])
                list[i] = updater(list[i]);
            return true;
        }
        const i = path[depth];
        if (!list[i])
            return false;
        if (!list[i].children)
            list[i].children = [];
        return walk(list[i].children, depth + 1);
    };
    walk(clone, 0);
    return clone;
}
export function insertSiblingAfter(blocks, path, newBlock) {
    const clone = structuredClone(blocks);
    const insertAt = (list, depth) => {
        const i = path[depth];
        if (depth === path.length - 1) {
            list.splice(i + 1, 0, newBlock);
            return;
        }
        insertAt(list[i].children ?? (list[i].children = []), depth + 1);
    };
    insertAt(clone, 0);
    return clone;
}
export function removeBlockAt(blocks, path) {
    const clone = structuredClone(blocks);
    const remove = (list, depth) => {
        if (depth === path.length - 1) {
            list.splice(path[depth], 1);
            return;
        }
        const i = path[depth];
        if (list[i]?.children)
            remove(list[i].children, depth + 1);
    };
    remove(clone, 0);
    return clone;
}
export function indentBlock(blocks, path) {
    if (path.length === 0 || path[path.length - 1] === 0)
        return blocks;
    if (path.length >= MAX_NEST_DEPTH + 1)
        return blocks;
    const clone = structuredClone(blocks);
    let extracted = null;
    const cut = (list, depth) => {
        if (depth === path.length - 1) {
            const i = path[depth];
            [extracted] = list.splice(i, 1);
            return;
        }
        cut(list[path[depth]].children ?? (list[path[depth]].children = []), depth + 1);
    };
    cut(clone, 0);
    if (!extracted)
        return blocks;
    const parentIdx = path[path.length - 1] - 1;
    const parentPath = path.slice(0, -1);
    const attach = (list, depth) => {
        if (depth === parentPath.length) {
            const parent = list[parentIdx];
            if (!parent)
                return;
            if (!parent.children)
                parent.children = [];
            parent.children.push(extracted);
            return;
        }
        attach(list[parentPath[depth]].children ?? [], depth + 1);
    };
    attach(clone, 0);
    return renumberNumberedLists(clone);
}
export function outdentBlock(blocks, path) {
    if (path.length < 2)
        return blocks;
    const clone = structuredClone(blocks);
    let extracted = null;
    const cut = (list, depth) => {
        if (depth === path.length - 1) {
            ;
            [extracted] = list.splice(path[depth], 1);
            return;
        }
        const item = list[path[depth]];
        if (item?.children)
            cut(item.children, depth + 1);
    };
    cut(clone, 0);
    if (!extracted)
        return blocks;
    const insertAfterParent = (list, depth) => {
        if (depth === path.length - 2) {
            list.splice(path[depth] + 1, 0, extracted);
            return;
        }
        const item = list[path[depth]];
        if (item?.children)
            insertAfterParent(item.children, depth + 1);
    };
    if (path.length === 2)
        clone.splice(path[0] + 1, 0, extracted);
    else
        insertAfterParent(clone, 0);
    return renumberNumberedLists(clone);
}
/** Fold legacy flat depth into children when loading old notes. */
export function normalizeLegacyDepth(blocks) {
    const result = [];
    const stack = [];
    for (const raw of blocks) {
        const depth = raw.depth ?? 0;
        const block = { ...raw, depth: undefined, children: raw.children ? [...raw.children] : undefined };
        while (stack.length > 0 && stack[stack.length - 1].depth >= depth)
            stack.pop();
        if (stack.length === 0) {
            result.push(block);
        }
        else {
            const parent = stack[stack.length - 1].block;
            if (!parent.children)
                parent.children = [];
            parent.children.push(block);
        }
        if (depth > 0 || isNestable(block.type))
            stack.push({ depth, block });
    }
    return renumberNumberedLists(result);
}
function isNestable(type) {
    return type === 'bullet' || type === 'todo' || type === 'numbered' || type === 'toggle';
}
export function renumberNumberedLists(blocks) {
    const walk = (list) => {
        let num = 1;
        for (const block of list) {
            if (block.type === 'numbered') {
                block.listIndex = num;
                num += 1;
            }
            else if (block.type !== 'bullet' && block.type !== 'todo') {
                num = 1;
            }
            if (block.children?.length)
                walk(block.children);
        }
    };
    const clone = structuredClone(blocks);
    walk(clone);
    return clone;
}
export function moveRootBlock(blocks, blockId, targetIndex) {
    const from = blocks.findIndex((b) => b.id === blockId);
    if (from < 0)
        return blocks;
    const clone = [...blocks];
    const [item] = clone.splice(from, 1);
    const index = targetIndex > from ? targetIndex - 1 : targetIndex;
    clone.splice(index, 0, item);
    return renumberNumberedLists(clone);
}
export function adjacentTextBlockInTree(blocks, path, direction) {
    const flat = [];
    const walk = (list, prefix) => {
        for (let i = 0; i < list.length; i += 1) {
            const p = [...prefix, i];
            const b = list[i];
            if (b.type === 'paragraph' ||
                b.type === 'h1' ||
                b.type === 'h2' ||
                b.type === 'h3' ||
                b.type === 'bullet' ||
                b.type === 'todo' ||
                b.type === 'callout' ||
                b.type === 'code' ||
                b.type === 'numbered' ||
                b.type === 'quote' ||
                b.type === 'toggle') {
                flat.push({ block: b, path: p });
            }
            if (b.children?.length)
                walk(b.children, p);
        }
    };
    walk(blocks, []);
    const idx = flat.findIndex((row) => pathEqual(row.path, path));
    if (idx < 0)
        return null;
    const next = flat[idx + direction];
    return next ?? null;
}
function pathEqual(a, b) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}
export function mapBlockById(blocks, id, updater) {
    return blocks.map((block) => {
        if (block.id === id)
            return updater(block);
        if (block.children?.length) {
            return { ...block, children: mapBlockById(block.children, id, updater) };
        }
        return block;
    });
}
export function insertAfterBlock(blocks, afterId, newBlock) {
    const path = findBlockPath(blocks, afterId);
    if (!path)
        return renumberNumberedLists([...blocks, newBlock]);
    return renumberNumberedLists(insertSiblingAfter(blocks, path, newBlock));
}
export function deleteBlockById(blocks, blockId) {
    const path = findBlockPath(blocks, blockId);
    if (!path)
        return blocks;
    return renumberNumberedLists(removeBlockAt(blocks, path));
}
