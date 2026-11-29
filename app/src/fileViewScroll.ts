/**
 * Where a file viewer sat when its tab went away (§3.4).
 *
 * A tab keeps its own position, so the same file open in the left and right
 * panes can rest at two places at once. The last position of a file is kept
 * too: a new tab on that file starts where the viewer last was.
 *
 * Positions live in memory for the session. A PDF stores a page anchor (the
 * page and the offset within it), so a zoom change or a pane resize keeps the
 * reader in the same place. Any other preview stores a pixel offset.
 */

export type FileViewPosition =
  | { kind: 'offset'; top: number }
  | { kind: 'page'; page: number; ratio: number };

/** One tab: the pane matters, because both panes can hold the same file. */
export type FileViewTabKey = string;

const tabPositions = new Map<FileViewTabKey, FileViewPosition>();
const filePositions = new Map<string, FileViewPosition>();
/** Enough for a long session without keeping every file never looked at again. */
const FILE_POSITION_LIMIT = 300;

export function fileViewTabKey(pane: string, fileId: string): FileViewTabKey {
  return `${pane}:${fileId}`;
}

/** The tab's own position, or the file's last one when the tab is new. */
export function savedFileViewPosition(
  tabKey: FileViewTabKey,
  fileId: string
): FileViewPosition | null {
  return tabPositions.get(tabKey) ?? filePositions.get(fileId) ?? null;
}

export function rememberFileViewPosition(
  tabKey: FileViewTabKey,
  fileId: string,
  position: FileViewPosition
): void {
  tabPositions.set(tabKey, position);
  filePositions.delete(fileId);
  filePositions.set(fileId, position);
  while (filePositions.size > FILE_POSITION_LIMIT) {
    const oldest = filePositions.keys().next();
    if (oldest.done) break;
    filePositions.delete(oldest.value);
  }
}

/** Drop the positions of closed tabs. The file keeps its last offset. */
export function retainFileViewPositions(openTabs: Iterable<FileViewTabKey>): void {
  const keep = new Set(openTabs);
  for (const tabKey of [...tabPositions.keys()]) {
    if (!keep.has(tabKey)) tabPositions.delete(tabKey);
  }
}
