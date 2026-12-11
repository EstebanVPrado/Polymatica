import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Columns2,
  PanelLeft,
  PanelRight,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  MessageSquarePlus,
  SquarePen,
  FileText,
  Folder,
} from 'lucide-react';
import {
  attachmentDetail,
  ChatAttachment,
  ChatMode,
  ChatQuote,
  ChatSelectionRef,
  composerParts,
  chatModeFrom,
  documentSourcesFrom,
  effectiveDocumentSources,
  DEFAULT_DOCUMENT_SOURCES,
  DocumentSources,
  CHATS_FOLDER,
  CHAT_SCHEMA,
  POLYMATICA_FOLDER,
  INITIAL_LLM_PROVIDERS,
  NOTES_FOLDER,
  REFS_FOLDER,
  WORKSTATION_LAUNCHER,
  NoteBlock,
  SourceChip,
  normalizeSidebarConfig,
  parseWorkspaceMetadata,
  rewriteFavoriteRel,
  serializeWorkspaceMetadata,
  sidebarFavoritePaths,
  type WorkspaceMetadata,
  workspaceStoresSidebarOrder,
  PROJECT_MARKER,
  FILES_FOLDER,
  PROJECTS_FOLDER,
  idsAfterFolderRename,
  relativePathOf,
  userProjects,
  projectsUiConfigOf,
  type ProjectsUiConfig,
  isUserProjectTab,
  isDraftFileId,
  isTemporaryFileId,
  isSidebarChat,
  compareChatsNewestFirst,
  matchesProjectFilter,
  AI_SIDEBAR_WIDTH_DEFAULT,
  AI_SIDEBAR_WIDTH_MIN,
  AI_SIDEBAR_WIDTH_MAX,
  parseUserProjectTabId,
  userProjectTabId,
  isSidebarViewAllTab,
  parseSidebarViewAllTabId,
  sidebarViewAllTabId,
  ProjectState,
  ProjectSummary,
  WorkspaceFile,
  type PdfComment,
  type SidebarConfig,
  type WorkstationPaneState,
  type WorkstationState,
} from '@shared/types';
import {
  defaultModelIdFor,
  modelsForWorkspace,
  type ModelOption,
} from '@shared/models';
import type { FoundDocument } from '@shared/documents';
import { noteBlocksMatch, noteChatDocument, noteHasUserContent, serializeBlocksToMarkdown } from '@shared/markdown';
import { suggestableNotesForChat } from '@shared/suggestionEdits';
import {
  companionFolderForParent,
  isGeneratedNoteTitle,
  noteBreadcrumbs,
  noteDisplayTitle,
  noteRelPath,
  noteSiblings,
  noteStem,
  parentNoteRel,
} from '@shared/notePages';
import { orderForNewSibling, readNewNotePosition } from '@shared/notePosition';
import {
  FileSidebar,
  SidebarViewAll,
  defaultCollapsedModules,
  readLegacyCollapsedModules,
  readLegacySidebarModuleOrder,
  type SidebarModule,
} from './components/FileSidebar';
import { MODULE_META } from './components/sidebar/sidebarState';
import { ProjectHome } from './components/ProjectHome';
import { BlockNoteEditor } from './components/BlockNoteEditor';
import { EnvFileEditor } from './components/EnvFileEditor';
import {
  AIChatScreen,
  type ChatComposeDraft,
  type ChatComposeInjection,
  type ChatLaunch,
} from './components/AIChatScreen';
import { ProjectFilePreview } from './components/ProjectFilePreview';
import { PdfViewer, type PdfChatScope } from './components/PdfViewer';
import { fileViewTabKey, retainFileViewPositions } from './fileViewScroll';
import { NewTabLauncher } from './components/NewTabLauncher';
import { SettingsPage, WorkspaceSettings, type SettingsSection } from './components/SettingsPage';
import { WelcomeScreen } from './components/WelcomeScreen';
import { PdfPageIcon } from './components/PdfPageIcon';
import { AiSidebar } from './components/AiSidebar';

const HOME_CHAT_ID = '__home__';
const NEW_TAB_PREFIX = '__new__:';

function isNewTab(tabId: string | null | undefined): boolean {
  return typeof tabId === 'string' && tabId.startsWith(NEW_TAB_PREFIX);
}

let newTabSerial = 0;
function nextNewTabId(): string {
  newTabSerial += 1;
  return `${NEW_TAB_PREFIX}${newTabSerial}`;
}

function isWorkspacePdf(file: WorkspaceFile): boolean {
  return (
    file.type === 'file' &&
    (file.extension?.toLowerCase() === '.pdf' || file.name.toLowerCase().endsWith('.pdf'))
  );
}

function workspaceIsNew(fileList: WorkspaceFile[]): boolean {
  const raw = fileList.find((file) => file.type === 'workspace')?.textContent;
  return parseWorkspaceMetadata(raw).homePending === true;
}

const DEFAULT_SIDEBAR_WIDTH = 240;
const DEFAULT_SPLIT_LEFT_RATIO = 0.52;
const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 440;
/** §2.4: the shell gutter on each side of the glass panels, and the gap between them. */
const SHELL_GUTTER = 8;
const SHELL_GAP = 8;
type PaneKey = 'main' | 'split';

interface EditorPane {
  tabs: string[];
  activeTabId: string;
}

interface WorkspaceLayout {
  /** Left pane, and the only pane when the workspace is not split. */
  main: EditorPane;
  /** Right pane. Null while the workstation is a single pane. */
  split: EditorPane | null;
  focused: PaneKey;
}

function replaceFileId(layout: WorkspaceLayout, fromId: string, toId: string): WorkspaceLayout {
  if (fromId === toId) return layout;
  const swap = (pane: EditorPane): EditorPane => ({
    tabs: pane.tabs.map((id) => (id === fromId ? toId : id)),
    activeTabId: pane.activeTabId === fromId ? toId : pane.activeTabId,
  });
  return {
    ...layout,
    main: swap(layout.main),
    split: layout.split ? swap(layout.split) : null,
  };
}

function replaceFileIdInPane(pane: EditorPane, fromId: string, toId: string): EditorPane {
  if (fromId === toId) return pane;
  return {
    tabs: pane.tabs.map((id) => (id === fromId ? toId : id)),
    activeTabId: pane.activeTabId === fromId ? toId : pane.activeTabId,
  };
}

function closeTabInPane(pane: EditorPane, tabId: string): EditorPane {
  const tabs = pane.tabs.filter((id) => id !== tabId);
  if (tabs.length === 0) return { tabs: [], activeTabId: '' };
  let activeTabId = pane.activeTabId;
  if (activeTabId === tabId) {
    const index = pane.tabs.indexOf(tabId);
    activeTabId = tabs[Math.min(index, tabs.length - 1)] ?? tabs[tabs.length - 1];
  }
  return { tabs, activeTabId };
}

function paneWithChatTab(pane: EditorPane, chatId: string): EditorPane {
  if (pane.tabs.includes(chatId)) return { ...pane, activeTabId: chatId };
  return { tabs: [...pane.tabs, chatId], activeTabId: chatId };
}

function chatOnlyPane(pane: EditorPane, workspaceFiles: WorkspaceFile[]): EditorPane {
  const tabs = pane.tabs.filter((id) =>
    workspaceFiles.some((file) => file.id === id && file.type === 'chat')
  );
  if (tabs.length === 0) return { tabs: [], activeTabId: '' };
  const activeTabId = tabs.includes(pane.activeTabId) ? pane.activeTabId : tabs[tabs.length - 1];
  return { tabs, activeTabId };
}

function aiSidebarPaneFromSession(
  session: WorkstationPaneState | undefined,
  workspaceFiles: WorkspaceFile[]
): EditorPane {
  if (!session) return { tabs: [], activeTabId: '' };
  const restored = sessionPaneToEditor(session, workspaceFiles);
  return restored ? chatOnlyPane(restored, workspaceFiles) : { tabs: [], activeTabId: '' };
}

function uniqueSiblingName(
  files: WorkspaceFile[],
  folder: string,
  desiredName: string,
  currentId?: string
): string {
  const used = new Set(
    files.filter((file) => file.folder === folder && file.id !== currentId).map((file) => file.name)
  );
  if (!used.has(desiredName)) return desiredName;
  const dot = desiredName.lastIndexOf('.');
  const ext = dot > 0 ? desiredName.slice(dot) : '';
  const stem = ext ? desiredName.slice(0, -ext.length) : desiredName;
  let n = 2;
  let candidate = `${stem} ${n}${ext}`;
  while (used.has(candidate)) {
    n += 1;
    candidate = `${stem} ${n}${ext}`;
  }
  return candidate;
}

function nextNoteName(files: WorkspaceFile[], folder: string): string {
  return uniqueSiblingName(files, folder, 'New note.md');
}

/** A generated filename, so the title field can stay empty without counting as a rename. */
function isPlaceholderNoteName(name: string): boolean {
  return /^New note( \d+)?$/.test(name.replace(/\.md$/i, ''));
}

function noteIsWorthStoring(file: WorkspaceFile): boolean {
  const titled = file.title?.trim();
  if (titled && !isPlaceholderNoteName(titled)) return true;
  const stem = file.name.replace(/\.md$/i, '').trim();
  if (stem && !isPlaceholderNoteName(stem)) return true;
  return noteHasUserContent(file.blocks);
}

/** The typed title is already what the row shows, and the file name does not need to change. */
function noteTitleUnchanged(file: WorkspaceFile, display: string): boolean {
  const shown = isGeneratedNoteTitle(display) ? 'New note' : display;
  if (noteDisplayTitle(file) !== shown) return false;
  const stored = file.title?.replace(/[\\/]/g, '').trim();
  if (stored === display) return true;
  const stem = noteStem(file.name).trim();
  if (!stored && stem === display) return true;
  if (!stored && isGeneratedNoteTitle(display) && isGeneratedNoteTitle(stem)) return true;
  return false;
}

let draftSerial = 0;

function nextDraftId(kind: 'note' | 'chat'): string {
  draftSerial += 1;
  return `__draft__:${kind}:${draftSerial}`;
}

function makeDraftNote(
  library: WorkspaceFile[],
  folder: string,
  project: string | null,
  desiredName?: string
): WorkspaceFile {
  const name = desiredName
    ? uniqueSiblingName(library, folder, desiredName.toLowerCase().endsWith('.md') ? desiredName : `${desiredName}.md`)
    : nextNoteName(library, folder);
  const id = nextDraftId('note');
  return {
    id,
    name,
    folder,
    type: 'note',
    extension: '.md',
    icon: '',
    updatedAt: 'Just now',
    updatedAtMs: Date.now(),
    localPath: '',
    project: project ?? undefined,
    blocks: [{ id: `${id}-b`, type: 'paragraph', content: '\u200b' }],
  };
}

function makeDraftChat(
  library: WorkspaceFile[],
  project: string | null,
  desiredName?: string,
  defaultModelId = ''
): WorkspaceFile {
  const count = library.filter((file) => file.type === 'chat' && !isDraftFileId(file.id)).length + 1;
  const name = uniqueSiblingName(library, CHATS_FOLDER, desiredName ?? `AI Thread ${count}.json`);
  return {
    id: nextDraftId('chat'),
    name,
    folder: CHATS_FOLDER,
    type: 'chat',
    extension: '.json',
    icon: '',
    updatedAt: 'Just now',
    updatedAtMs: Date.now(),
    localPath: '',
    project: project ?? undefined,
    messages: [],
    selectedModel: defaultModelId || undefined,
  };
}

function collectDraftLinks(blocks: NoteBlock[] | undefined, into: Set<string>) {
  for (const block of blocks ?? []) {
    if (block.linkTargetId && isDraftFileId(block.linkTargetId)) into.add(block.linkTargetId);
    if (block.children?.length) collectDraftLinks(block.children, into);
  }
}

function walkNoteBlocks(blocks: NoteBlock[] | undefined, visit: (block: NoteBlock) => void) {
  for (const block of blocks ?? []) {
    visit(block);
    if (block.children?.length) walkNoteBlocks(block.children, visit);
  }
}

function pageNoteIds(blocks: NoteBlock[] | undefined): Set<string> {
  const ids = new Set<string>();
  walkNoteBlocks(blocks, (block) => {
    if (block.type === 'page' && block.linkTargetId) ids.add(block.linkTargetId);
  });
  return ids;
}

/** Subpage notes whose block was removed, not ones merely turned into another block. */
function removedSubpageIds(before: NoteBlock[] | undefined, after: NoteBlock[] | undefined): string[] {
  const afterIds = new Set<string>();
  walkNoteBlocks(after, (block) => afterIds.add(block.id));
  const stillLinked = pageNoteIds(after);
  const removed: string[] = [];
  walkNoteBlocks(before, (block) => {
    if (block.type !== 'page' || !block.linkTargetId) return;
    if (afterIds.has(block.id)) return;
    if (stillLinked.has(block.linkTargetId)) return;
    removed.push(block.linkTargetId);
  });
  return removed;
}

/** Subpage notes whose block came back, as on undo. */
function returnedSubpageIds(before: NoteBlock[] | undefined, after: NoteBlock[] | undefined): string[] {
  const beforeLinks = pageNoteIds(before);
  const returned: string[] = [];
  const seen = new Set<string>();
  walkNoteBlocks(after, (block) => {
    if (block.type !== 'page' || !block.linkTargetId) return;
    if (beforeLinks.has(block.linkTargetId) || seen.has(block.linkTargetId)) return;
    seen.add(block.linkTargetId);
    returned.push(block.linkTargetId);
  });
  return returned;
}

function noteHasChildNotes(library: WorkspaceFile[], note: WorkspaceFile): boolean {
  const prefix = `${companionFolderForParent(note)}/`;
  return library.some(
    (file) => file.type === 'note' && file.id !== note.id && noteRelPath(file).startsWith(prefix)
  );
}

function cloneNoteBlocks(blocks: NoteBlock[]): NoteBlock[] {
  return blocks.map((block) => ({
    ...block,
    id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    children: block.children ? cloneNoteBlocks(block.children) : undefined,
  }));
}

function composeHasSend(draft: { text: string; attachments: unknown[]; quotes?: unknown[] }): boolean {
  return (
    draft.text.trim().length > 0 ||
    draft.attachments.length > 0 ||
    (draft.quotes?.length ?? 0) > 0
  );
}

function noteTreeIds(library: WorkspaceFile[], rootId: string): string[] {
  const root = library.find((file) => file.id === rootId);
  if (!root || root.type !== 'note') return [];
  const prefix = `${companionFolderForParent(root)}/`;
  const ids = [root.id];
  for (const file of library) {
    if (file.type !== 'note' || file.id === root.id) continue;
    if (noteRelPath(file).startsWith(prefix)) ids.push(file.id);
  }
  return ids;
}

/** Drop subpage cards that point at notes which are being deleted. */
function stripSubpageBlocks(
  blocks: NoteBlock[] | undefined,
  drop: ReadonlySet<string>
): NoteBlock[] | undefined {
  if (!blocks || drop.size === 0) return blocks;
  let changed = false;
  const next: NoteBlock[] = [];
  for (const block of blocks) {
    if (block.type === 'page' && block.linkTargetId && drop.has(block.linkTargetId)) {
      changed = true;
      continue;
    }
    const children = stripSubpageBlocks(block.children, drop);
    if (children !== block.children) {
      changed = true;
      next.push({ ...block, children });
    } else {
      next.push(block);
    }
  }
  return changed ? next : blocks;
}

function notesWithoutSubpageCards(
  files: WorkspaceFile[],
  drop: ReadonlySet<string>,
  onChanged?: (id: string) => void
): WorkspaceFile[] {
  if (drop.size === 0) return files;
  return files.map((file) => {
    if (file.type !== 'note' || !file.blocks || drop.has(file.id)) return file;
    const blocks = stripSubpageBlocks(file.blocks, drop);
    if (blocks === file.blocks) return file;
    onChanged?.(file.id);
    return { ...file, blocks, updatedAt: 'Just now', updatedAtMs: Date.now() };
  });
}

/** Real notes in a delete set whose parent note is not also being deleted. */
function realNoteDeleteRoots(library: WorkspaceFile[], doomed: ReadonlySet<string>): string[] {
  const notes = library.filter(
    (file) => doomed.has(file.id) && file.type === 'note' && !isDraftFileId(file.id)
  );
  const rels = new Set(notes.map((file) => noteRelPath(file)));
  const roots = notes
    .filter((file) => {
      const parent = parentNoteRel(noteRelPath(file));
      return !parent || !rels.has(parent);
    })
    .map((file) => file.id);
  for (const id of doomed) {
    if (isDraftFileId(id) || roots.includes(id) || notes.some((file) => file.id === id)) continue;
    roots.push(id);
  }
  return roots;
}

function draftIdsReferencedBy(library: WorkspaceFile[]): Set<string> {
  const ids = new Set<string>();
  for (const file of library) {
    if (file.type === 'note') collectDraftLinks(file.blocks, ids);
  }
  return ids;
}

function rewriteDraftLinks(blocks: NoteBlock[], ids: Map<string, string>): NoteBlock[] {
  let changed = false;
  const next = blocks.map((block) => {
    const children = block.children ? rewriteDraftLinks(block.children, ids) : block.children;
    const link =
      block.linkTargetId && ids.has(block.linkTargetId) ? ids.get(block.linkTargetId) : undefined;
    if (link || children !== block.children) {
      changed = true;
      return { ...block, linkTargetId: link ?? block.linkTargetId, children };
    }
    return block;
  });
  return changed ? next : blocks;
}

function chatNameForSource(fileName: string): string {
  const stem = fileName.replace(/\.(pdf|md|json)$/i, '').replace(/[\\/]/g, ' ').trim() || 'Chat';
  const clipped = stem.length > 48 ? stem.slice(0, 48).trim() : stem;
  return `Chat — ${clipped}.json`;
}

const CHAT_NAME_MAX_WORDS = 6;
const CHAT_NAME_MAX_CHARS = 48;

/** First few words of a prompt, flattened to one line, for the chat display name. */
function chatNameFromText(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const words: string[] = [];
  let length = 0;
  for (const word of flat.split(' ')) {
    if (words.length >= CHAT_NAME_MAX_WORDS) break;
    const nextLength = words.length === 0 ? word.length : length + 1 + word.length;
    if (nextLength > CHAT_NAME_MAX_CHARS) {
      if (words.length === 0) words.push(word.slice(0, CHAT_NAME_MAX_CHARS));
      break;
    }
    words.push(word);
    length = nextLength;
  }
  // Slashes cannot sit in a file name, and a leading dot would hide the row.
  return words
    .join(' ')
    .replace(/[\\/]/g, '')
    .replace(/^\.+/, '')
    .trim();
}

/** File extensions dropped when a chat is named after an attached file. */
const ATTACHMENT_NAME_EXT_RE =
  /\.(md|markdown|pdf|json|txt|text|csv|tsv|docx?|xlsx?|pptx?|png|jpe?g|gif|webp|heic|svg|zip|epub|rtf|html?)$/i;

/** File name for the chat the first send stores: the first message's first words. */
function chatNameForFirstMessage(
  composed: ChatComposeDraft,
  library: WorkspaceFile[],
  folder: string,
  fallbackName: string,
  ignoreId?: string
): string {
  const sourceName =
    composed.attachments[0]?.name ??
    composed.quotes?.find((quote) => quote.sourceName.trim())?.sourceName ??
    '';
  const typed = composerParts(composed.text)
    .map((part) => (part.type === 'text' ? part.text : ' '))
    .join('');
  const base =
    chatNameFromText(typed) ||
    chatNameFromText(sourceName.replace(ATTACHMENT_NAME_EXT_RE, '')) ||
    fallbackName.replace(/\.json$/i, '').trim() ||
    'Chat';
  return uniqueSiblingName(library, folder, `${base}.json`, ignoreId);
}

/** Tab label for a chat. One that has not been sent yet reads as a new chat. */
function chatTabLabel(file: WorkspaceFile): string {
  const label = file.name.replace(/\.(md|json)$/i, '');
  if (file.type !== 'chat' || !isDraftFileId(file.id)) return label;
  return label.startsWith('Chat — ') ? label : 'New chat';
}

/** Join PDF line wraps, and keep blank lines as paragraph breaks. */
function plainSelection(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

/** The file and, when it is a folder, everything stored inside it. */
function idsInside(files: WorkspaceFile[], target: WorkspaceFile): string[] {
  if (target.type !== 'folder') return [target.id];
  const prefix = relativePathOf(target);
  return files
    .filter((file) => {
      const rel = relativePathOf(file);
      return rel === prefix || rel.startsWith(`${prefix}/`);
    })
    .map((file) => file.id);
}

function paneWithFile(pane: EditorPane, fileId: string): EditorPane {
  return {
    tabs: pane.tabs.includes(fileId) ? pane.tabs : [...pane.tabs, fileId],
    activeTabId: fileId,
  };
}

function paneWithoutFile(pane: EditorPane, fileId: string): EditorPane | null {
  const index = pane.tabs.indexOf(fileId);
  if (index < 0) return pane;
  const tabs = pane.tabs.filter((id) => id !== fileId);
  if (tabs.length === 0) return null;
  return {
    tabs,
    activeTabId:
      pane.activeTabId === fileId ? tabs[Math.min(index, tabs.length - 1)] : pane.activeTabId,
  };
}

/**
 * §3.7: opening an item takes over the active tab instead of adding a new one.
 * The tab keeps its place in the strip, so the file it replaced closes. A file
 * already open in the pane comes back to its own tab.
 */
function paneOpeningFile(pane: EditorPane, fileId: string): EditorPane {
  if (pane.tabs.includes(fileId)) return { ...pane, activeTabId: fileId };
  const active = pane.tabs.indexOf(pane.activeTabId);
  // An empty pane, or a stale active id, has no tab to take over: the pane fills up.
  if (active < 0) return { tabs: [...pane.tabs, fileId], activeTabId: fileId };
  const tabs = [...pane.tabs];
  tabs[active] = fileId;
  return { tabs, activeTabId: fileId };
}

/** Focus a pane and show a file in it, taking that pane's active tab (§3.7). */
function showFileInPane(
  layout: WorkspaceLayout,
  paneKey: PaneKey,
  fileId: string
): WorkspaceLayout {
  if (paneKey === 'split' && layout.split) {
    return { ...layout, split: paneOpeningFile(layout.split, fileId), focused: 'split' };
  }
  return { ...layout, main: paneOpeningFile(layout.main, fileId), focused: 'main' };
}

function focusedEditor(layout: WorkspaceLayout): EditorPane {
  return layout.focused === 'split' && layout.split ? layout.split : layout.main;
}

/** Opens the active editor in a new group on the right. Stops at two panes. */
/** Open a note as its own tab in the right pane. The left pane stays as it is. */
function openNoteInSplitLayout(layout: WorkspaceLayout, fileId: string): WorkspaceLayout {
  if (!layout.split) {
    if (layout.main.tabs.length === 0) {
      return { ...layout, main: paneWithFile(layout.main, fileId), focused: 'main' };
    }
    return {
      ...layout,
      split: { tabs: [fileId], activeTabId: fileId },
      focused: 'split',
    };
  }
  return { ...layout, split: paneWithFile(layout.split, fileId), focused: 'split' };
}

function splitEditorLayout(layout: WorkspaceLayout): WorkspaceLayout {
  if (layout.split) return layout;
  const activeId = layout.main.activeTabId;
  if (!activeId) return layout;
  const splitId = isNewTab(activeId) ? nextNewTabId() : activeId;
  return {
    main: layout.main,
    split: { tabs: [splitId], activeTabId: splitId },
    focused: 'split',
  };
}

/** A launcher tab in the pane. It is not a file. */
function openNewTab(layout: WorkspaceLayout, paneKey: PaneKey): WorkspaceLayout {
  const id = nextNewTabId();
  if (paneKey === 'split' && layout.split) {
    return { ...layout, split: paneWithFile(layout.split, id), focused: 'split' };
  }
  return { ...layout, main: paneWithFile(layout.main, id), focused: 'main' };
}

/** Open a file in place of the launcher tab that asked for it. */
function replaceLauncher(
  layout: WorkspaceLayout,
  launcherId: string,
  fileId: string,
  fallbackPane: PaneKey
): WorkspaceLayout {
  const pane: PaneKey = layout.split?.tabs.includes(launcherId)
    ? 'split'
    : layout.main.tabs.includes(launcherId)
      ? 'main'
      : fallbackPane;
  const opened = openFileInLayout(layout, fileId, pane);
  const closePane: PaneKey | null = opened.split?.tabs.includes(launcherId)
    ? 'split'
    : opened.main.tabs.includes(launcherId)
      ? 'main'
      : null;
  return closePane ? closeFileInLayout(opened, closePane, launcherId) : opened;
}

/**
 * Where an opened item lands (§3.7). A named pane still wins: the launcher that
 * asked for it, or a control that opens in that pane. An item already open comes
 * back to its tab, in the focused pane's own pane first. Anything else takes the
 * active tab of the focused pane.
 */
function openFileInLayout(
  layout: WorkspaceLayout,
  fileId: string,
  pane?: PaneKey
): WorkspaceLayout {
  if (pane === 'main') return showFileInPane(layout, 'main', fileId);
  if (pane === 'split' && layout.split) return showFileInPane(layout, 'split', fileId);
  const focused: PaneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
  if (focused === 'split' && layout.split?.tabs.includes(fileId)) {
    return showFileInPane(layout, 'split', fileId);
  }
  if (layout.main.tabs.includes(fileId)) return showFileInPane(layout, 'main', fileId);
  if (layout.split?.tabs.includes(fileId)) return showFileInPane(layout, 'split', fileId);
  return showFileInPane(layout, focused, fileId);
}

const SPLIT_EDGE_PX = 144;

type TabDrag = {
  fileId: string;
  fromPane: PaneKey;
  fromIndex: number;
};

type TabDropTarget =
  | { type: 'tab'; pane: PaneKey; index: number }
  | { type: 'pane'; pane: PaneKey }
  | { type: 'split' };

function sameTabDrop(a: TabDropTarget | null, b: TabDropTarget | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'split') return true;
  if (a.type === 'pane' && b.type === 'pane') return a.pane === b.pane;
  return a.type === 'tab' && b.type === 'tab' && a.pane === b.pane && a.index === b.index;
}

/** Same-pane drops onto the tab itself, or the gap immediately after it, do not move it. */
function dropIndexForMove(
  drag: { fromPane: PaneKey; fromIndex: number },
  toPane: PaneKey,
  rawIndex: number
): number | null {
  if (drag.fromPane === toPane && (rawIndex === drag.fromIndex || rawIndex === drag.fromIndex + 1)) {
    return null;
  }
  return rawIndex;
}

function placeTab(tabs: string[], fileId: string, toIndex: number): string[] {
  const fromIndex = tabs.indexOf(fileId);
  const next = tabs.filter((id) => id !== fileId);
  const insertAt = Math.max(
    0,
    Math.min(fromIndex >= 0 && toIndex > fromIndex ? toIndex - 1 : toIndex, next.length)
  );
  next.splice(insertAt, 0, fileId);
  return next;
}

/** Move a tab within its pane or into the other pane. An emptied pane collapses. */
function moveTabInLayout(
  layout: WorkspaceLayout,
  fileId: string,
  fromPane: PaneKey,
  toPane: PaneKey,
  toIndex: number
): WorkspaceLayout {
  if (fromPane === toPane) {
    const pane = fromPane === 'split' ? layout.split : layout.main;
    if (!pane?.tabs.includes(fileId)) return layout;
    const tabs = placeTab(pane.tabs, fileId, toIndex);
    if (tabs.every((id, index) => id === pane.tabs[index])) return layout;
    const next: EditorPane = { tabs, activeTabId: fileId };
    return fromPane === 'split'
      ? { ...layout, split: next, focused: 'split' }
      : { ...layout, main: next, focused: 'main' };
  }

  const source = fromPane === 'split' ? layout.split : layout.main;
  const target = toPane === 'split' ? layout.split : layout.main;
  if (!source?.tabs.includes(fileId) || !target) return layout;

  const sourceNext = paneWithoutFile(source, fileId);
  const targetNext: EditorPane = {
    tabs: placeTab(target.tabs, fileId, toIndex),
    activeTabId: fileId,
  };

  if (!sourceNext) return { main: targetNext, split: null, focused: 'main' };
  if (fromPane === 'main') {
    return { ...layout, main: sourceNext, split: targetNext, focused: 'split' };
  }
  return { ...layout, main: targetNext, split: sourceNext, focused: 'main' };
}

/** Pull one tab out of the single pane and open it on the right. */
function splitOffTab(layout: WorkspaceLayout, fileId: string): WorkspaceLayout {
  if (layout.split || layout.main.tabs.length < 2 || !layout.main.tabs.includes(fileId)) {
    return layout;
  }
  const main = paneWithoutFile(layout.main, fileId);
  if (!main) return layout;
  return {
    main,
    split: { tabs: [fileId], activeTabId: fileId },
    focused: 'split',
  };
}

function locateTabDrop(
  x: number,
  y: number,
  drag: { fromPane: PaneKey; fromIndex: number },
  from?: EventTarget | null
): TabDropTarget | null {
  const el =
    (from instanceof Element ? from : null) ?? document.elementFromPoint(x, y);
  const tab = el?.closest('[data-tab-id]') as HTMLElement | null;
  if (tab?.dataset.tabPane === 'main' || tab?.dataset.tabPane === 'split') {
    const pane = tab.dataset.tabPane as PaneKey;
    const index = Number(tab.dataset.tabIndex);
    if (Number.isNaN(index)) return null;
    const rect = tab.getBoundingClientRect();
    const rawIndex = index + (x > rect.left + rect.width / 2 ? 1 : 0);
    const resolved = dropIndexForMove(drag, pane, rawIndex);
    return resolved == null ? null : { type: 'tab', pane, index: resolved };
  }

  const strip = el?.closest('[data-tab-strip]') as HTMLElement | null;
  if (strip?.dataset.tabStrip === 'main' || strip?.dataset.tabStrip === 'split') {
    const pane = strip.dataset.tabStrip as PaneKey;
    const count = Number(strip.dataset.tabCount);
    if (!Number.isNaN(count)) {
      const resolved = dropIndexForMove(drag, pane, count);
      if (resolved != null) return { type: 'tab', pane, index: resolved };
    }
  }

  const splitMounted = document.querySelector('[data-pane="split"]');
  if (!splitMounted) {
    const surface = document.querySelector('[data-editor-surface]');
    const mainCount = Number(
      (document.querySelector('[data-tab-strip="main"]') as HTMLElement | null)?.dataset.tabCount
    );
    if (surface && mainCount > 1) {
      const rect = surface.getBoundingClientRect();
      if (x >= rect.right - SPLIT_EDGE_PX && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return { type: 'split' };
      }
    }
  }

  const zone = el?.closest('[data-tab-drop-zone]') as HTMLElement | null;
  const zoneName = zone?.dataset.tabDropZone;
  if (zoneName === 'new-pane') return { type: 'split' };
  if ((zoneName === 'main' || zoneName === 'split') && zoneName !== drag.fromPane) {
    return { type: 'pane', pane: zoneName };
  }
  return null;
}

/** Same as the + on the focused pane's tab bar: a launcher tab, not a file. */
function openFocusedLauncher(layout: WorkspaceLayout): WorkspaceLayout {
  const paneKey: PaneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
  return openNewTab(layout, paneKey);
}

/** Close the tab that is active in the focused pane. */
function closeFocusedTab(layout: WorkspaceLayout): WorkspaceLayout {
  const paneKey: PaneKey = layout.focused === 'split' && layout.split ? 'split' : 'main';
  const pane = paneKey === 'split' ? layout.split : layout.main;
  const fileId = pane?.activeTabId;
  if (!fileId || !pane?.tabs.includes(fileId)) return layout;
  return closeFileInLayout(layout, paneKey, fileId);
}

/** Closing the last tab in a split pane leaves the other pane as the workstation. */
function closeFileInLayout(
  layout: WorkspaceLayout,
  paneKey: PaneKey,
  fileId: string
): WorkspaceLayout {
  if (paneKey === 'split') {
    if (!layout.split) return layout;
    const next = paneWithoutFile(layout.split, fileId);
    if (next) return { ...layout, split: next };
    return { ...layout, split: null, focused: 'main' };
  }
  const next = paneWithoutFile(layout.main, fileId);
  if (next) return { ...layout, main: next };
  if (layout.split) return { main: layout.split, split: null, focused: 'main' };
  return { main: { tabs: [], activeTabId: '' }, split: null, focused: 'main' };
}

/** Conversation stays in the left pane. The note opens in the right pane's own tabs. */
function openNoteBesideLayout(
  layout: WorkspaceLayout,
  chatId: string,
  noteId: string
): WorkspaceLayout {
  const chatInSplit = layout.split?.tabs.includes(chatId) ?? false;
  const leftBase =
    layout.main.tabs.includes(chatId) || !chatInSplit ? layout.main : layout.split!;
  const rightBase =
    layout.split == null ? null : leftBase === layout.main ? layout.split : layout.main;
  const leftWithoutNote = paneWithoutFile(leftBase, noteId);
  const leftTabs = leftWithoutNote?.tabs ?? [];
  const rightWithoutNote = rightBase ? paneWithoutFile(rightBase, noteId) : null;
  return {
    main: {
      tabs: leftTabs.includes(chatId) ? leftTabs : [...leftTabs, chatId],
      activeTabId: chatId,
    },
    split: {
      tabs: [...(rightWithoutNote?.tabs ?? []), noteId],
      activeTabId: noteId,
    },
    focused: 'split',
  };
}

/** Page links that still point at an unsaved note stay in memory, not in the file. */
function withoutUnstoredDraftLinks(blocks: NoteBlock[]): NoteBlock[] {
  let changed = false;
  const next: NoteBlock[] = [];
  for (const block of blocks) {
    const pendingLink =
      (block.type === 'page' || block.type === 'pageLink') && isDraftFileId(block.linkTargetId);
    if (pendingLink) {
      changed = true;
      continue;
    }
    const children = block.children ? withoutUnstoredDraftLinks(block.children) : block.children;
    if (children !== block.children) {
      changed = true;
      next.push({ ...block, children });
    } else {
      next.push(block);
    }
  }
  return changed ? next : blocks;
}

function mergeDiskFiles(
  prev: WorkspaceFile[],
  incoming: WorkspaceFile[],
  editPending: (fileId: string) => boolean
): WorkspaceFile[] {
  const prevById = new Map(prev.map((file) => [file.id, file]));
  const merged = incoming.map((file) => {
    const local = prevById.get(file.id);
    if (!local || file.type !== 'note' || local.type !== 'note') return file;
    const pending = editPending(file.id);
    const blocksDiffer = !noteBlocksMatch(local.blocks, file.blocks);
    const onlyDraftLinks =
      blocksDiffer &&
      noteBlocksMatch(
        withoutUnstoredDraftLinks(local.blocks ?? []),
        withoutUnstoredDraftLinks(file.blocks ?? [])
      );
    if (!pending && blocksDiffer && !onlyDraftLinks) return file;
    return {
      ...file,
      blocks: local.blocks,
      icon: pending ? local.icon : file.icon,
      cover: pending ? local.cover : file.cover,
      title: pending ? local.title ?? file.title : file.title,
    };
  });
  const stored = new Set(merged.map((file) => file.id));
  const carried = prev.filter(
    (file) =>
      !stored.has(file.id) && (isDraftFileId(file.id) || isTemporaryFileId(file.id))
  );
  return carried.length > 0 ? [...merged, ...carried] : merged;
}

function noteBesideChat(
  layout: WorkspaceLayout,
  chatId: string,
  workspaceFiles: WorkspaceFile[]
): string | undefined {
  if (!layout.split) return undefined;
  const chatOnLeft = layout.main.tabs.includes(chatId);
  const chatOnRight = layout.split.tabs.includes(chatId);
  if (!chatOnLeft && !chatOnRight) return undefined;
  const other = chatOnLeft ? layout.split : layout.main;
  const active = workspaceFiles.find((file) => file.id === other.activeTabId);
  return active?.type === 'note' ? active.id : undefined;
}

type SidebarModuleFlags = Record<SidebarModule, boolean>;

function defaultExpandedFolders(): Record<string, boolean> {
  return {
    [POLYMATICA_FOLDER]: false,
    [CHATS_FOLDER]: false,
    [NOTES_FOLDER]: false,
    [REFS_FOLDER]: false,
  };
}

function expandedFoldersFromSession(paths: string[] | undefined): Record<string, boolean> {
  const next = defaultExpandedFolders();
  for (const folder of paths ?? []) next[folder] = true;
  return next;
}

function expandedFolderPaths(record: Record<string, boolean>): string[] {
  return Object.entries(record)
    .filter(([, open]) => open)
    .map(([folder]) => folder)
    .sort();
}

function collapsedFromSession(
  saved: WorkstationState['modulesCollapsed'] | undefined
): SidebarModuleFlags {
  const base = saved ? defaultCollapsedModules() : readLegacyCollapsedModules();
  return {
    favorites: saved?.favorites ?? base.favorites,
    files: saved?.files ?? base.files,
    notes: saved?.notes ?? base.notes,
    chat: saved?.chat ?? base.chat,
  };
}

function tabToken(id: string, workspaceFiles: WorkspaceFile[]): string | null {
  if (isDraftFileId(id) || isTemporaryFileId(id)) return null;
  if (isNewTab(id)) return WORKSTATION_LAUNCHER;
  if (isSidebarViewAllTab(id)) return id;
  if (isUserProjectTab(id)) {
    const folder = parseUserProjectTabId(id);
    if (!folder || folder.split('/').some((part) => part === '' || part === '..')) return null;
    return id;
  }
  const file = workspaceFiles.find((item) => item.id === id);
  if (!file || file.type === 'folder') return null;
  return relativePathOf(file);
}

function paneToSession(pane: EditorPane, workspaceFiles: WorkspaceFile[]): WorkstationPaneState {
  const tabs: string[] = [];
  let activeIndex = -1;
  for (const id of pane.tabs) {
    const token = tabToken(id, workspaceFiles);
    if (!token) continue;
    if (id === pane.activeTabId) activeIndex = tabs.length;
    tabs.push(token);
  }
  if (activeIndex < 0) activeIndex = tabs.length > 0 ? tabs.length - 1 : 0;
  return { tabs, activeIndex };
}

function resolveSessionToken(token: string, workspaceFiles: WorkspaceFile[]): string | null {
  if (token === WORKSTATION_LAUNCHER) return nextNewTabId();
  if (isSidebarViewAllTab(token)) {
    return parseSidebarViewAllTabId(token) ? token : null;
  }
  if (isUserProjectTab(token)) {
    const folder = parseUserProjectTabId(token);
    if (!folder) return null;
    const exists = workspaceFiles.some(
      (file) => file.folder === folder && file.name === PROJECT_MARKER
    );
    return exists ? token : null;
  }
  const file = workspaceFiles.find(
    (item) => item.type !== 'folder' && relativePathOf(item) === token
  );
  return file?.id ?? null;
}

function sessionPaneToEditor(
  pane: WorkstationPaneState,
  workspaceFiles: WorkspaceFile[]
): EditorPane | null {
  const tabs: string[] = [];
  let activeIndex = -1;
  pane.tabs.forEach((token, index) => {
    const id = resolveSessionToken(token, workspaceFiles);
    if (!id) return;
    if (index === pane.activeIndex) activeIndex = tabs.length;
    tabs.push(id);
  });
  if (tabs.length === 0) return null;
  if (activeIndex < 0) activeIndex = tabs.length - 1;
  return { tabs, activeTabId: tabs[activeIndex] };
}

function emptyEditorLayout(): WorkspaceLayout {
  return { main: { tabs: [], activeTabId: '' }, split: null, focused: 'main' };
}

function legacyOpenLayout(workspaceFiles: WorkspaceFile[]): WorkspaceLayout {
  const welcome =
    workspaceFiles.find((file) => file.type === 'note' && file.name === 'Welcome.md') ??
    workspaceFiles.find((file) => file.type === 'note');
  const openedFile = welcome ?? workspaceFiles.find((file) => file.type === 'chat');
  if (!openedFile) return emptyEditorLayout();
  return {
    main: { tabs: [openedFile.id], activeTabId: openedFile.id },
    split: null,
    focused: 'main',
  };
}

/** Null when every saved tab is gone, so the caller can fall back to the welcome note. */
function layoutFromSession(
  session: WorkstationState,
  workspaceFiles: WorkspaceFile[]
): WorkspaceLayout | null {
  const main = sessionPaneToEditor(session.main, workspaceFiles);
  const split = session.split ? sessionPaneToEditor(session.split, workspaceFiles) : null;
  const savedWasHome =
    session.main.tabs.length === 0 && (!session.split || session.split.tabs.length === 0);
  if (!main && !split) return savedWasHome ? emptyEditorLayout() : null;
  if (!main && split) return { main: split, split: null, focused: 'main' };
  return {
    main: main as EditorPane,
    split,
    focused: session.focused === 'split' && split ? 'split' : 'main',
  };
}

function captureWorkstation(input: {
  layout: WorkspaceLayout;
  files: WorkspaceFile[];
  sidebarOpen: boolean;
  sidebarWidth: number;
  splitRatio: number;
  modulesCollapsed: SidebarModuleFlags;
  expandedFolders: Record<string, boolean>;
  aiSidebarOpen: boolean;
  aiSidebarWidth: number;
  aiSidebarPane: EditorPane;
}): WorkstationState {
  const split = input.layout.split ? paneToSession(input.layout.split, input.files) : null;
  const expanded = expandedFolderPaths(input.expandedFolders);
  const aiChatPane = chatOnlyPane(input.aiSidebarPane, input.files);
  const aiSidebar =
    aiChatPane.tabs.length > 0 ? paneToSession(aiChatPane, input.files) : undefined;
  return {
    sidebarOpen: input.sidebarOpen,
    sidebarWidth: Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, input.sidebarWidth)),
    splitRatio: Math.min(0.72, Math.max(0.28, input.splitRatio)),
    focused: input.layout.focused === 'split' && input.layout.split ? 'split' : 'main',
    main: paneToSession(input.layout.main, input.files),
    split: split && split.tabs.length > 0 ? split : null,
    modulesCollapsed: input.modulesCollapsed,
    ...(expanded.length > 0 ? { expandedFolders: expanded } : {}),
    aiSidebarOpen: input.aiSidebarOpen,
    aiSidebarWidth: Math.min(
      AI_SIDEBAR_WIDTH_MAX,
      Math.max(AI_SIDEBAR_WIDTH_MIN, input.aiSidebarWidth)
    ),
    ...(aiSidebar ? { aiSidebar } : {}),
  };
}

function ShortcutTip({ label }: { label: string }) {
  return (
    <span
      data-shortcut-tip=""
      className="app-no-drag pointer-events-none absolute left-1/2 top-full z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-1.5 py-1 text-[10px] font-medium leading-none text-white opacity-0 shadow-md group-hover/tip:opacity-100"
    >
      {label}
    </span>
  );
}

export function App() {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const filesRef = useRef(files);
  filesRef.current = files;
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);
  /** Null means `.env` has no `ACTIVE_MODELS` line: every model is active. */
  const [activeModelIds, setActiveModelIds] = useState<string[] | null>(null);
  const [storedDefaultModelId, setStoredDefaultModelId] = useState<string | null>(null);
  const [chatStreams, setChatStreams] = useState<Record<string, string>>({});
  const [chatStatuses, setChatStatuses] = useState<Record<string, string>>({});
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [defaultDirectory, setDefaultDirectory] = useState('');
  const [gate, setGate] = useState<'loading' | 'projects' | 'workspace'>('loading');
  const [projectError, setProjectError] = useState<string | null>(null);
  const projectRootRef = useRef('');
  const gateRef = useRef(gate);
  gateRef.current = gate;
  const createFileRef = useRef<
    (type: 'note' | 'chat', targetFolder?: string, pane?: PaneKey) => Promise<void>
  >(async () => {});
  const [initialFocusId, setInitialFocusId] = useState<string | null>(null);
  const [titleEnterFocus, setTitleEnterFocus] = useState<{ fileId: string; blockId: string } | null>(
    null
  );
  const lastNewFileAt = useRef(0);
  const createFromShortcutRef = useRef<(type: 'note' | 'chat') => void>(() => {});
  createFromShortcutRef.current = (type) => {
    if (gateRef.current !== 'workspace') return;
    const now = Date.now();
    if (now - lastNewFileAt.current < 350) return;
    lastNewFileAt.current = now;
    void createFileRef.current(type);
  };
  const lastNewTabAt = useRef(0);
  const openLauncherRef = useRef<() => void>(() => {});
  openLauncherRef.current = () => {
    if (gateRef.current !== 'workspace') return;
    const now = Date.now();
    if (now - lastNewTabAt.current < 50) return;
    lastNewTabAt.current = now;
    setLayout((prev) => {
      const next = openFocusedLauncher(prev);
      layoutRef.current = next;
      return next;
    });
  };
  const lastCloseTabAt = useRef(0);
  const closeFocusedTabRef = useRef<() => void>(() => {});
  closeFocusedTabRef.current = () => {
    if (gateRef.current !== 'workspace') return;
    const now = Date.now();
    if (now - lastCloseTabAt.current < 50) return;
    lastCloseTabAt.current = now;
    setLayout((prev) => {
      const next = closeFocusedTab(prev);
      layoutRef.current = next;
      return next;
    });
  };
  const openAiSidebarChatRef = useRef<() => void>(() => {});
  const closeAiSidebarTabRef = useRef<() => void>(() => {});
  const replaceAiSidebarChatTabRef = useRef<() => void>(() => {});
  const enterFlight = useRef<Map<string, Promise<void>>>(new Map());
  const noteEditGen = useRef(new Map<string, number>());
  /** Deleted subpage notes, kept so Command-Z can write them back. */
  const subpageTrashRef = useRef(new Map<string, WorkspaceFile[]>());
  /** Bumped when a delete is undone, so an in-flight delete does not win. */
  const subpageDeleteGen = useRef(new Map<string, number>());
  const noteEditAck = useRef(new Map<string, number>());
  const draftPromote = useRef(new Map<string, Promise<string>>());
  const draftRealId = useRef(new Map<string, string>());
  const retiredDrafts = useRef(new Set<string>());
  /** Stable editor identity for a file whose id was retargeted while open. */
  const editorKeyByFile = useRef(new Map<string, string>());
  const duplicateFlight = useRef(false);
  const moveFlight = useRef(false);
  const layoutRef = useRef<WorkspaceLayout>({
    main: { tabs: [], activeTabId: '' },
    split: null,
    focused: 'main',
  });
  const aiSidebarPaneRef = useRef<EditorPane>({ tabs: [], activeTabId: '' });
  const aiSidebarFocusRef = useRef(false);
  const aiSidebarOpenRef = useRef(false);
  const adoptDiskFilesRef = useRef<(incoming: WorkspaceFile[]) => void>(() => {});
  adoptDiskFilesRef.current = (incoming) => {
    // Merge against the ref, not inside the state updater: the very next line of
    // the caller may read filesRef.current (a metadata write, an opened tab), and
    // a snapshot that only lands on the next render would drop the new entries.
    const prev = filesRef.current;
    const merged = mergeDiskFiles(
      prev,
      incoming,
      (fileId) =>
        (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0)
    ).filter((file) => !retiredDrafts.current.has(file.id));
    // An open note is edited in its canvas. A disk snapshot can lag behind the
    // editor, so it must not replace the blocks the user is typing into.
    const openIds = new Set([
      ...layoutRef.current.main.tabs,
      ...(layoutRef.current.split?.tabs ?? []),
    ]);
    const next = merged.map((file) => {
      if (file.type !== 'note' || !openIds.has(file.id)) return file;
      const local = prev.find((item) => item.id === file.id);
      if (!local || local.type !== 'note') return file;
      if (noteBlocksMatch(local.blocks, file.blocks)) return file;
      return { ...file, blocks: local.blocks, updatedAt: local.updatedAt };
    });
    filesRef.current = next;
    setFiles(next);
  };
  const commitFiles = (updater: (prev: WorkspaceFile[]) => WorkspaceFile[]) => {
    const next = updater(filesRef.current).filter((file) => !retiredDrafts.current.has(file.id));
    filesRef.current = next;
    setFiles(next);
  };
  const workspaceWriteRef = useRef(Promise.resolve());
  const sessionLiveRef = useRef(false);
  const workstationRef = useRef<WorkstationState | null>(null);
  const lastSentWorkstation = useRef('');
  const commitWorkspaceMetadata = useCallback((next: WorkspaceMetadata) => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    if (!workspace || !window.polymatica) return;
    const withSession = (metadata: WorkspaceMetadata): WorkspaceMetadata => {
      if (!sessionLiveRef.current || !workstationRef.current) return metadata;
      return { ...metadata, workstation: workstationRef.current };
    };
    const json = serializeWorkspaceMetadata(withSession(next));
    const optimistic = filesRef.current.map((file) =>
      file.id === workspace.id ? { ...file, textContent: json, updatedAt: 'Just now' } : file
    );
    filesRef.current = optimistic;
    setFiles(optimistic);
    const fileId = workspace.id;
    const rootAtSchedule = projectRootRef.current;
    const pending = workspaceWriteRef.current.then(async () => {
      if (projectRootRef.current !== rootAtSchedule) return;
      const latest = serializeWorkspaceMetadata(withSession(next));
      const written = (await window.polymatica!.writePlain(fileId, latest)) as WorkspaceFile[];
      if (projectRootRef.current !== rootAtSchedule) return;
      adoptDiskFilesRef.current(written);
    });
    workspaceWriteRef.current = pending.then(
      () => undefined,
      () => undefined
    );
  }, []);
  const readWorkspaceMetadata = (): WorkspaceMetadata | null => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    if (!workspace?.textContent?.trim()) return null;
    try {
      const parsed: unknown = JSON.parse(workspace.textContent);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { workspaces?: unknown }).workspaces)) {
        return null;
      }
      return parseWorkspaceMetadata(workspace.textContent);
    } catch {
      return null;
    }
  };
  const rewriteFavorites = (fromRel: string, toRel: string) => {
    if (!fromRel || fromRel === toRel) return;
    const meta = readWorkspaceMetadata();
    if (!meta) return;
    const map = (rel: string) => rewriteFavoriteRel(rel, fromRel, toRel);
    const current = sidebarFavoritePaths(meta);
    const next = current.map(map);
    const legacy = meta.notes?.favorites ?? [];
    const noteFavorites = legacy.map(map);
    const same =
      next.length === current.length &&
      next.every((rel, index) => rel === current[index]) &&
      noteFavorites.length === legacy.length &&
      noteFavorites.every((rel, index) => rel === legacy[index]);
    if (same) return;
    commitWorkspaceMetadata({
      ...meta,
      sidebar: normalizeSidebarConfig({ ...meta.sidebar, favorites: next }),
      notes: { ...meta.notes, favorites: noteFavorites },
    });
  };
  const updateProjectsConfig = useCallback((patch: Partial<ProjectsUiConfig>) => {
    const current = readWorkspaceMetadata();
    if (!current) return;
    const folders = userProjects(filesRef.current).map((project) => project.folder);
    const base = projectsUiConfigOf(current, folders);
    commitWorkspaceMetadata({ ...current, projects: { ...base, ...patch } });
  }, [commitWorkspaceMetadata]);

  const updateSidebarConfig = useCallback((patch: Partial<SidebarConfig>) => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    const current = readWorkspaceMetadata();
    if (!workspace || !current) return;
    const legacyOrder = workspaceStoresSidebarOrder(workspace.textContent)
      ? undefined
      : readLegacySidebarModuleOrder();
    const sidebar = normalizeSidebarConfig({
      ...current.sidebar,
      ...(legacyOrder ? { moduleOrder: legacyOrder } : {}),
      ...patch,
    });
    commitWorkspaceMetadata({ ...current, sidebar });
  }, [commitWorkspaceMetadata]);
  const updateActiveWorkspace = useCallback((patch: { name?: string; emoji?: string }) => {
    const current = readWorkspaceMetadata();
    if (!current) return;
    const workspaces = current.workspaces.map((item) => {
      if (item.id !== current.activeId) return item;
      const next = { ...item };
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) return item;
        next.name = name;
        next.initial = name.charAt(0).toUpperCase();
      }
      if (patch.emoji !== undefined) {
        const emoji = patch.emoji.trim();
        if (emoji) next.emoji = emoji;
        else delete next.emoji;
      }
      return next;
    });
    commitWorkspaceMetadata({ ...current, workspaces });
  }, [commitWorkspaceMetadata]);
  const updateUserName = useCallback((name: string) => {
    const current = readWorkspaceMetadata();
    if (!current) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    commitWorkspaceMetadata({ ...current, userName: trimmed });
  }, [commitWorkspaceMetadata]);
  const availableModels: ModelOption[] = modelsForWorkspace(
    configuredProviders,
    activeModelIds
  );
  const workspaceDefaultModelId = defaultModelIdFor(availableModels, storedDefaultModelId);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modulesCollapsed, setModulesCollapsed] = useState<SidebarModuleFlags>(defaultCollapsedModules);
  const [expandedFolders, setExpandedFolders] =
    useState<Record<string, boolean>>(defaultExpandedFolders);
  const [favoriteExpandedFolders, setFavoriteExpandedFolders] = useState<
    Record<string, boolean>
  >({});
  const [favoriteExpandedNotes, setFavoriteExpandedNotes] = useState<Record<string, boolean>>(
    {}
  );
  const [splitLeftRatio, setSplitLeftRatio] = useState(DEFAULT_SPLIT_LEFT_RATIO);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [aiSidebarOpen, setAiSidebarOpen] = useState(false);
  const [aiSidebarWidth, setAiSidebarWidth] = useState(AI_SIDEBAR_WIDTH_DEFAULT);
  const [isResizingAiSidebar, setIsResizingAiSidebar] = useState(false);
  const [aiSidebarPane, setAiSidebarPane] = useState<EditorPane>({ tabs: [], activeTabId: '' });
  const seenAiSidebarPane = useRef(aiSidebarPane);
  if (aiSidebarPane !== seenAiSidebarPane.current) {
    seenAiSidebarPane.current = aiSidebarPane;
    aiSidebarPaneRef.current = aiSidebarPane;
  }
  aiSidebarOpenRef.current = aiSidebarOpen;

  const handleStartResizeSidebar = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingSidebar(true);
  };

  const handleResetSidebarWidth = () => {
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
  };

  const handleStartResizeAiSidebar = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingAiSidebar(true);
  };

  const handleResetAiSidebarWidth = () => {
    setAiSidebarWidth(AI_SIDEBAR_WIDTH_DEFAULT);
  };

  const handleTabBarDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('button, a, input, textarea, select, [data-no-window-zoom]')) return;
    void window.polymatica?.toggleMaximize();
  };

  React.useEffect(() => {
    if (!isResizingSidebar) return;

    const handleMouseMove = (e: MouseEvent) => {
      const clamped = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, e.clientX - SHELL_GUTTER)
      );
      setSidebarWidth(clamped);
    };

    const handleMouseUp = () => {
      setIsResizingSidebar(false);
    };

    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingSidebar]);

  React.useEffect(() => {
    if (!isResizingSplit) return;

    const handleMouseMove = (e: MouseEvent) => {
      // The canvas starts after the gutter, the library sidebar, and the gap,
      // and ends before the AI sidebar when that panel is open.
      const mainStart = sidebarOpen ? SHELL_GUTTER + sidebarWidth + SHELL_GAP : SHELL_GUTTER;
      const aiSpan = aiSidebarOpen ? SHELL_GAP + aiSidebarWidth : 0;
      const workspace = window.innerWidth - mainStart - aiSpan - SHELL_GUTTER;
      const relativeX = e.clientX - mainStart;
      const ratio = Math.min(0.72, Math.max(0.28, relativeX / workspace));
      setSplitLeftRatio(ratio);
    };

    const handleMouseUp = () => setIsResizingSplit(false);

    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingSplit, sidebarOpen, sidebarWidth, aiSidebarOpen, aiSidebarWidth]);

  React.useEffect(() => {
    if (!isResizingAiSidebar) return;
    const handleMouseMove = (e: MouseEvent) => {
      const width = Math.min(
        AI_SIDEBAR_WIDTH_MAX,
        Math.max(AI_SIDEBAR_WIDTH_MIN, window.innerWidth - SHELL_GUTTER - e.clientX)
      );
      setAiSidebarWidth(width);
    };
    const handleMouseUp = () => setIsResizingAiSidebar(false);
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingAiSidebar]);

  const [layout, setLayout] = useState<WorkspaceLayout>({
    main: { tabs: [], activeTabId: '' },
    split: null,
    focused: 'main',
  });
  const seenLayout = useRef(layout);
  if (layout !== seenLayout.current) {
    seenLayout.current = layout;
    layoutRef.current = layout;
  }
  // §3.4: a closed tab drops its own spot. The file keeps its last one, so the
  // next tab opened on it starts where the reader was.
  useEffect(() => {
    retainFileViewPositions([
      ...layout.main.tabs.map((tabId) => fileViewTabKey('main', tabId)),
      ...(layout.split?.tabs ?? []).map((tabId) => fileViewTabKey('split', tabId)),
    ]);
  }, [layout]);
  const workstationSnapshot: WorkstationState | null =
    sessionLiveRef.current && gate === 'workspace'
      ? captureWorkstation({
          layout,
          files,
          sidebarOpen,
          sidebarWidth,
          splitRatio: splitLeftRatio,
          modulesCollapsed,
          expandedFolders,
          aiSidebarOpen,
          aiSidebarWidth,
          aiSidebarPane,
        })
      : null;
  if (workstationSnapshot) workstationRef.current = workstationSnapshot;

  useLayoutEffect(() => {
    if (!workstationSnapshot) return;
    const json = JSON.stringify(workstationSnapshot);
    if (json === lastSentWorkstation.current) return;
    lastSentWorkstation.current = json;
    window.polymatica?.rememberWorkstation?.(workstationSnapshot);
  }, [workstationSnapshot]);

  useEffect(() => {
    setFiles((prev) => {
      // Read the sidebar ref inside the update. A new draft tab is recorded there
      // before this render, and a stale pane would otherwise retire that draft.
      const open = new Set([
        ...layout.main.tabs,
        ...(layout.split?.tabs ?? []),
        ...aiSidebarPane.tabs,
        ...aiSidebarPaneRef.current.tabs,
      ]);
      const stillOpen = prev.filter((file) => !isDraftFileId(file.id) || open.has(file.id));
      const linked = draftIdsReferencedBy(stillOpen);
      const next = prev.filter(
        (file) => !isDraftFileId(file.id) || open.has(file.id) || linked.has(file.id)
      );
      if (next.length === prev.length) return prev;
      for (const file of prev) {
        if (isDraftFileId(file.id) && !next.includes(file)) retiredDrafts.current.add(file.id);
      }
      filesRef.current = next;
      return next;
    });
  }, [layout, aiSidebarPane]);
  const [homeModelId, setHomeModelId] = useState('');
  const [homeChatMode, setHomeChatMode] = useState<ChatMode>('agent');
  const [homeDocumentSources, setHomeDocumentSources] =
    useState<DocumentSources>(DEFAULT_DOCUMENT_SOURCES);
  React.useEffect(() => {
    if (homeModelId && availableModels.some((model) => model.id === homeModelId)) return;
    setHomeModelId(workspaceDefaultModelId ?? '');
  }, [homeModelId, workspaceDefaultModelId, availableModels]);
  const [chatLaunch, setChatLaunch] = useState<ChatLaunch | null>(null);
  const [chatInjection, setChatInjection] = useState<ChatComposeInjection | null>(null);
  const injectionSeq = useRef(0);
  const launchOnce = useRef(new Set<string>());
  const activeTabId = focusedEditor(layout).activeTabId;
  const tabDragRef = useRef<TabDrag | null>(null);
  const tabDropRef = useRef<TabDropTarget | null>(null);
  const suppressTabClickRef = useRef(false);
  const stopTabPointerRef = useRef<(() => void) | null>(null);
  const [tabDrag, setTabDrag] = useState<TabDrag | null>(null);
  const [tabDrop, setTabDrop] = useState<TabDropTarget | null>(null);

  useEffect(() => () => stopTabPointerRef.current?.(), []);

  useEffect(() => {
    const preventFileNavigation = (event: DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? []);
      if (!types.includes('Files')) return;
      event.preventDefault();
    };
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
    };
  }, []);

  const [settings, setSettings] = useState<WorkspaceSettings>({
    vaultPath: '~/Documents/PolymaticaVault',
    providers: INITIAL_LLM_PROVIDERS,
    searchKeys: { brave: '', tavily: '', openalex: '' },
    activeModelIds: null,
    defaultModelId: null,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general');
  /** Brave or Tavily answers only when the workspace has a key (§3.6). */
  const internetSearchAvailable = Boolean(
    settings.searchKeys.brave.trim() || settings.searchKeys.tavily.trim()
  );

  const enterProject = useCallback(async (root: string) => {
    if (!window.polymatica) return;
    if (
      projectRootRef.current === root &&
      gateRef.current === 'workspace' &&
      !enterFlight.current.has(root)
    ) {
      return;
    }
    const existing = enterFlight.current.get(root);
    if (existing) return existing;

    const api = window.polymatica;
    const run = (async () => {
      sessionLiveRef.current = false;
      projectRootRef.current = root;
      gateRef.current = 'workspace';
      const opened = await api.openProject(root);
      if (projectRootRef.current !== root) return;
      noteEditGen.current.clear();
      noteEditAck.current.clear();
      draftPromote.current.clear();
      draftRealId.current.clear();
      retiredDrafts.current.clear();
      editorKeyByFile.current.clear();
      const configured = await api.providerStatus();
      if (projectRootRef.current !== root) return;
      const env = await api.readEnvFull();
      if (projectRootRef.current !== root) return;
      setFiles(opened.files);
      setConfiguredProviders(configured);
      setActiveModelIds(env.activeModelIds);
      setStoredDefaultModelId(env.defaultModelId);
      setSettings((current) => ({
        ...current,
        vaultPath: opened.root,
        providers: env.providers,
        searchKeys: {
          brave: env.text?.BRAVE_SEARCH_API_KEY ?? '',
          tavily: env.text?.TAVILY_API_KEY ?? '',
          openalex: env.text?.OPENALEX_API_KEY ?? '',
        },
        activeModelIds: env.activeModelIds,
        defaultModelId: env.defaultModelId,
      }));
      setChatLaunch(null);
      setHomeModelId(
        defaultModelIdFor(
          modelsForWorkspace(configured, env.activeModelIds),
          env.defaultModelId
        ) ?? ''
      );
      setHomeChatMode('agent');
      setHomeDocumentSources(DEFAULT_DOCUMENT_SOURCES);
      setSearchQuery('');
      const meta = parseWorkspaceMetadata(
        opened.files.find((file) => file.type === 'workspace')?.textContent
      );
      const saved = meta.workstation;
      const nextLayout = meta.homePending
        ? emptyEditorLayout()
        : (saved && layoutFromSession(saved, opened.files)) || legacyOpenLayout(opened.files);
      setSidebarOpen(saved?.sidebarOpen ?? true);
      setSidebarWidth(
        Math.min(
          MAX_SIDEBAR_WIDTH,
          Math.max(MIN_SIDEBAR_WIDTH, saved?.sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH)
        )
      );
      setSplitLeftRatio(
        Math.min(0.72, Math.max(0.28, saved?.splitRatio ?? DEFAULT_SPLIT_LEFT_RATIO))
      );
      setAiSidebarOpen(saved?.aiSidebarOpen ?? false);
      setAiSidebarWidth(
        Math.min(
          AI_SIDEBAR_WIDTH_MAX,
          Math.max(AI_SIDEBAR_WIDTH_MIN, saved?.aiSidebarWidth ?? AI_SIDEBAR_WIDTH_DEFAULT)
        )
      );
      setAiSidebarPane(aiSidebarPaneFromSession(saved?.aiSidebar, opened.files));
      setModulesCollapsed(collapsedFromSession(saved?.modulesCollapsed));
      setExpandedFolders(expandedFoldersFromSession(saved?.expandedFolders));
      lastSentWorkstation.current = '';
      sessionLiveRef.current = true;
      setLayout(nextLayout);
      setProjectError(null);
      setGate('workspace');
    })().catch((error: unknown) => {
      if (projectRootRef.current === root) {
        projectRootRef.current = '';
        gateRef.current = 'projects';
        setGate('projects');
      }
      throw error;
    });

    enterFlight.current.set(root, run);
    try {
      await run;
    } finally {
      enterFlight.current.delete(root);
    }
  }, []);

  useEffect(() => {
    if (!window.polymatica) {
      gateRef.current = 'projects';
      setGate('projects');
      return;
    }
    const api = window.polymatica;
    let offFiles: (() => void) | undefined;
    let offStream: (() => void) | undefined;
    let offProject: (() => void) | undefined;

    const boot = async () => {
      offProject = api.onProjectChanged((state: ProjectState) => {
        setProjects(state.projects);
        setDefaultDirectory(state.defaultDirectory);
        if (!state.active) {
          sessionLiveRef.current = false;
          projectRootRef.current = '';
          gateRef.current = 'projects';
          setFiles([]);
          setLayout(emptyEditorLayout());
          setChatLaunch(null);
          setSettingsOpen(false);
          setGate('projects');
          return;
        }
        if (projectRootRef.current === state.active.root && gateRef.current === 'workspace') {
          return;
        }
        void enterProject(state.active.root).catch((error: unknown) => {
          setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
        });
      });
      offFiles = api.onFilesChanged((next) => adoptDiskFilesRef.current(next as WorkspaceFile[]));
      offStream = api.onChatStream((raw) => {
        const data = raw as { chatId: string; chunk: string; done?: boolean; status?: string };
        if (data.status !== undefined) {
          setChatStatuses((prev) => {
            if (!data.status) {
              if (!(data.chatId in prev)) return prev;
              const { [data.chatId]: _, ...rest } = prev;
              return rest;
            }
            return { ...prev, [data.chatId]: data.status };
          });
        }
        if (data.done) {
          void api.listFiles().then((next) => {
            adoptDiskFilesRef.current(next as WorkspaceFile[]);
            setChatStreams((prev) => {
              const { [data.chatId]: _, ...rest } = prev;
              return rest;
            });
            setChatStatuses((prev) => {
              if (!(data.chatId in prev)) return prev;
              const { [data.chatId]: _, ...rest } = prev;
              return rest;
            });
          });
          return;
        }
        if (data.chunk) {
          setChatStreams((prev) => ({
            ...prev,
            [data.chatId]: (prev[data.chatId] ?? '') + data.chunk,
          }));
        }
      });

      const state = await api.projectState();
      setProjects(state.projects);
      setDefaultDirectory(state.defaultDirectory);
      if (state.active) {
        try {
          await enterProject(state.active.root);
        } catch (error) {
          setProjectError(error instanceof Error ? error.message : 'Could not open that workspace');
        }
      } else {
        gateRef.current = 'projects';
        setGate('projects');
      }
    };

    void boot().catch((error: unknown) => {
      gateRef.current = 'projects';
      setGate('projects');
      setProjectError(error instanceof Error ? error.message : 'Could not load workspaces');
    });
    return () => {
      offFiles?.();
      offStream?.();
      offProject?.();
    };
  }, [enterProject]);

  // Settings used to be a tab. Drop that tab if a live session still has it.
  const openIds = [...layout.main.tabs, ...(layout.split?.tabs ?? [])];
  if (openIds.includes('__settings__')) {
    const strip = (pane: EditorPane): EditorPane | null => {
      const tabs = pane.tabs.filter((id) => id !== '__settings__');
      if (tabs.length === 0) return null;
      return {
        tabs,
        activeTabId: pane.activeTabId === '__settings__' ? tabs[tabs.length - 1] : pane.activeTabId,
      };
    };
    const main = strip(layout.main) ?? {
      tabs: ['note-welcome'],
      activeTabId: 'note-welcome',
    };
    setLayout({
      main,
      split: layout.split ? strip(layout.split) : null,
      focused: 'main',
    });
    if (activeTabId === '__settings__') {
      setSettingsSection('general');
      setSettingsOpen(true);
    }
  }

  const handleOpenSettings = () => {
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    setSettingsSection('general');
    setSettingsOpen(true);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && settingsOpen) {
        e.preventDefault();
        setSettingsOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        handleOpenSettings();
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === '\\' &&
        !e.shiftKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setLayout((prev) => splitEditorLayout(prev));
      }
    };
    const onCapture = (e: KeyboardEvent) => {
      if (gateRef.current !== 'workspace') return;
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat) return;
      const key = e.key.toLowerCase();
      const inAiSidebar =
        aiSidebarFocusRef.current ||
        (document.activeElement instanceof Element &&
          document.activeElement.closest('[data-ai-sidebar]') != null);
      if (inAiSidebar) {
        if (key === 't' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          openAiSidebarChatRef.current();
          return;
        }
        if (key === 'w' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          closeAiSidebarTabRef.current();
          return;
        }
        if (key === 'r' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          replaceAiSidebarChatTabRef.current();
          return;
        }
        return;
      }
      if (key === 'n') {
        e.preventDefault();
        e.stopPropagation();
        createFromShortcutRef.current(e.shiftKey ? 'chat' : 'note');
        return;
      }
      if (key === 't' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        openLauncherRef.current();
        return;
      }
      if (key === 'w' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        closeFocusedTabRef.current();
      }
    };
    window.addEventListener('keydown', onCapture, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', onCapture, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  useEffect(() => {
    const subscribe = window.polymatica?.onNewFile;
    if (!subscribe) return;
    const unsubscribe = subscribe((type) => {
      createFromShortcutRef.current(type);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const subscribe = window.polymatica?.onNewTab;
    if (!subscribe) return;
    const unsubscribe = subscribe(() => {
      openLauncherRef.current();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const subscribe = window.polymatica?.onCloseTab;
    if (!subscribe) return;
    const unsubscribe = subscribe(() => {
      closeFocusedTabRef.current();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const pushLog = () => {};

  const clearHomePending = async (current: WorkspaceFile[]): Promise<WorkspaceFile[] | null> => {
    const workspace = current.find((file) => file.type === 'workspace');
    if (!workspace?.textContent || !window.polymatica) return null;
    if (!parseWorkspaceMetadata(workspace.textContent).homePending) return null;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(workspace.textContent) as Record<string, unknown>;
    } catch {
      return null;
    }
    delete parsed.homePending;
    if (sessionLiveRef.current && workstationRef.current) {
      parsed.workstation = workstationRef.current;
    }
    const text = JSON.stringify(parsed, null, 2) + '\n';
    return (await window.polymatica.writePlain(workspace.id, text)) as WorkspaceFile[];
  };

  const settleHome = () => {
    const current = filesRef.current;
    if (!workspaceIsNew(current)) return;
    void clearHomePending(current).then((next) => {
      if (next) adoptDiskFilesRef.current(next);
    });
  };

  const handleOpenFile = (fileId: string, pane?: PaneKey) => {
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;
    setLayout((prev) => openFileInLayout(prev, fileId, pane));
    settleHome();
    pushLog();
  };

  const handleOpenCreatedNoteFromChat = (noteId: string, chatFileId: string) => {
    const note = files.find((f) => f.id === noteId);
    const chat = files.find((f) => f.id === chatFileId);
    if (!note || !chat) return;

    setLayout((prev) => openNoteBesideLayout(prev, chatFileId, noteId));
    pushLog();
  };

  const handleCloseTab = (paneKey: PaneKey, fileId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLayout((prev) => {
      const next = closeFileInLayout(prev, paneKey, fileId);
      layoutRef.current = next;
      return next;
    });
  };

  const revealDraftInSidebar = (draft: WorkspaceFile) => {
    setSidebarOpen(true);
    const moduleId = draft.type === 'chat' ? 'chat' : 'notes';
    setModulesCollapsed((prev) => (prev[moduleId] ? { ...prev, [moduleId]: false } : prev));
  };

  const ensureNoteExpanded = (rel: string) => {
    const workspace = filesRef.current.find((file) => file.type === 'workspace');
    const meta = parseWorkspaceMetadata(workspace?.textContent);
    const expanded = new Set(meta.notes?.expanded ?? []);
    if (expanded.has(rel)) return;
    expanded.add(rel);
    commitWorkspaceMetadata({
      ...meta,
      notes: { ...meta.notes, expanded: [...expanded] },
    });
  };

  const openDraftFile = (draft: WorkspaceFile, pane?: PaneKey, launcherId?: string) => {
    commitFiles((prev) => (prev.some((file) => file.id === draft.id) ? prev : [...prev, draft]));
    // An unsent chat has no sidebar row, so opening it leaves the sidebar alone.
    if (draft.type !== 'chat') revealDraftInSidebar(draft);
    setInitialFocusId(draft.id);
    setLayout((prev) => {
      const opened = launcherId
        ? replaceLauncher(prev, launcherId, draft.id, pane ?? 'main')
        : openFileInLayout(prev, draft.id, pane);
      layoutRef.current = opened;
      return opened;
    });
    settleHome();
  };

  /** Saves a new note on disk at once, so an empty note is still a real file. */
  const createNoteFile = async (
    folder: string,
    project: string | null,
    desiredName?: string
  ): Promise<WorkspaceFile> => {
    const api = window.polymatica;
    if (!api) throw new Error('Open the Polymatica window to create a note.');
    const name = desiredName
      ? uniqueSiblingName(
          filesRef.current,
          folder,
          desiredName.toLowerCase().endsWith('.md') ? desiredName : `${desiredName}.md`
        )
      : nextNoteName(filesRef.current, folder);
    const created = (await api.createFile('note', name, folder, project)) as WorkspaceFile;
    const order = orderForNewSibling(
      noteSiblings(filesRef.current, folder, created.name),
      readNewNotePosition()
    );
    try {
      const next = (await api.setNoteOrder(created.id, order)) as WorkspaceFile[];
      return next.find((file) => file.id === created.id) ?? { ...created, order };
    } catch {
      return { ...created, order };
    }
  };

  const adoptCreatedNote = (created: WorkspaceFile) => {
    commitFiles((prev) =>
      prev.some((file) => file.id === created.id)
        ? prev.map((file) => (file.id === created.id ? { ...file, ...created } : file))
        : [...prev, created]
    );
  };

  const openCreatedNote = (created: WorkspaceFile, pane?: PaneKey, launcherId?: string) => {
    adoptCreatedNote(created);
    revealDraftInSidebar(created);
    setInitialFocusId(created.id);
    setLayout((prev) => {
      const opened = launcherId
        ? replaceLauncher(prev, launcherId, created.id, pane ?? 'main')
        : openFileInLayout(prev, created.id, pane);
      layoutRef.current = opened;
      return opened;
    });
    settleHome();
  };

  const handleCreateFile = async (
    type: 'note' | 'chat',
    targetFolder?: string,
    pane?: PaneKey,
    projectFolder?: string | null
  ) => {
    if (!window.polymatica) return;
    const folder = targetFolder ?? (type === 'note' ? NOTES_FOLDER : CHATS_FOLDER);
    const project = projectFolder === undefined ? activeLibraryProject() : projectFolder;
    if (type === 'note') {
      try {
        openCreatedNote(await createNoteFile(folder, project), pane);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Could not create that note');
      }
      return;
    }
    const draft = makeDraftChat(
      filesRef.current,
      project,
      undefined,
      workspaceDefaultModelId ?? ''
    );
    openDraftFile(draft, pane);
  };
  createFileRef.current = handleCreateFile;

  const revealCreatedFile = (launcherId: string, fileId: string, pane: PaneKey) => {
    setInitialFocusId(fileId);
    setLayout((prev) => {
      const next = replaceLauncher(prev, launcherId, fileId, pane);
      layoutRef.current = next;
      return next;
    });
  };

  const handleLauncherNote = async (pane: PaneKey, launcherId: string) => {
    if (!window.polymatica) return;
    try {
      const created = await createNoteFile(NOTES_FOLDER, activeLibraryProject());
      openCreatedNote(created, pane, launcherId);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that note');
    }
  };

  const handleLauncherChat = async (pane: PaneKey, launcherId: string) => {
    if (!window.polymatica) return;
    const draft = makeDraftChat(
      filesRef.current,
      activeLibraryProject(),
      undefined,
      workspaceDefaultModelId ?? ''
    );
    openDraftFile(draft, pane, launcherId);
  };

  const handleLauncherOpenPdf = async (pane: PaneKey, launcherId: string, fileId: string) => {
    const current = filesRef.current;
    const cleared = await clearHomePending(current);
    if (cleared) adoptDiskFilesRef.current(cleared);
    revealCreatedFile(launcherId, fileId, pane);
  };

  const handleLauncherAddPdf = async (pane: PaneKey, launcherId: string) => {
    if (!window.polymatica) return;
    const before = new Set(filesRef.current.filter(isWorkspacePdf).map((file) => file.id));
    try {
      let next = (await window.polymatica.importFiles(
        'file',
        FILES_FOLDER,
        activeLibraryProject()
      )) as WorkspaceFile[];
      const added = next.filter((file) => isWorkspacePdf(file) && !before.has(file.id));
      if (added.length === 1) {
        const cleared = await clearHomePending(next);
        if (cleared) next = cleared;
        adoptDiskFilesRef.current(next);
        revealCreatedFile(launcherId, added[0].id, pane);
        return;
      }
      adoptDiskFilesRef.current(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not add that PDF');
    }
  };

  const openNewAiSidebarChat = (name?: string) => {
    const draft = makeDraftChat(
      filesRef.current,
      activeLibraryProject(),
      name,
      workspaceDefaultModelId ?? ''
    );
    const nextPane = paneWithChatTab(
      chatOnlyPane(aiSidebarPaneRef.current, filesRef.current),
      draft.id
    );
    aiSidebarPaneRef.current = nextPane;
    setAiSidebarPane(nextPane);
    commitFiles((prev) => (prev.some((file) => file.id === draft.id) ? prev : [...prev, draft]));
    setAiSidebarOpen(true);
    setInitialFocusId(draft.id);
    return draft.id;
  };

  openAiSidebarChatRef.current = () => openNewAiSidebarChat();

  const closeAiSidebarTab = (tabId: string) => {
    if (isDraftFileId(tabId)) {
      retiredDrafts.current.add(tabId);
      commitFiles((prev) => prev.filter((file) => file.id !== tabId));
    }
    const next = closeTabInPane(aiSidebarPaneRef.current, tabId);
    aiSidebarPaneRef.current = next;
    setAiSidebarPane(next);
    if (next.tabs.length === 0) setAiSidebarOpen(false);
  };

  closeAiSidebarTabRef.current = () => {
    const tabId = aiSidebarPaneRef.current.activeTabId;
    if (tabId) closeAiSidebarTab(tabId);
  };

  replaceAiSidebarChatTabRef.current = () => {
    const tabId = aiSidebarPaneRef.current.activeTabId;
    const draft = makeDraftChat(
      filesRef.current,
      activeLibraryProject(),
      undefined,
      workspaceDefaultModelId ?? ''
    );
    if (tabId && isDraftFileId(tabId)) retiredDrafts.current.add(tabId);
    commitFiles((prev) => {
      const withDraft = [...prev, draft];
      return tabId && isDraftFileId(tabId)
        ? withDraft.filter((file) => file.id !== tabId)
        : withDraft;
    });
    setAiSidebarPane((prev) => {
      const without = tabId ? closeTabInPane(prev, tabId) : prev;
      const next = paneWithChatTab(without, draft.id);
      aiSidebarPaneRef.current = next;
      return next;
    });
    setAiSidebarOpen(true);
    setInitialFocusId(draft.id);
  };

  const openHistoryChatInAiSidebar = (fileId: string) => {
    setAiSidebarPane((prev) => {
      const next = paneWithChatTab(prev, fileId);
      aiSidebarPaneRef.current = next;
      return next;
    });
    setAiSidebarOpen(true);
    setInitialFocusId(fileId);
  };

  const setAiSidebarShortcutArmed = (armed: boolean) => {
    aiSidebarFocusRef.current = armed;
    window.polymatica?.setAiSidebarShortcuts?.(armed);
  };

  const handleAiSidebarFocusScope = (focused: boolean) => {
    setAiSidebarShortcutArmed(focused);
  };

  const handleToggleAiSidebar = () => {
    if (aiSidebarOpenRef.current) {
      setAiSidebarOpen(false);
      return;
    }
    const resolved = chatOnlyPane(aiSidebarPaneRef.current, filesRef.current);
    if (resolved.tabs.length === 0) {
      openNewAiSidebarChat();
      return;
    }
    if (
      resolved.tabs.length !== aiSidebarPaneRef.current.tabs.length ||
      resolved.activeTabId !== aiSidebarPaneRef.current.activeTabId
    ) {
      aiSidebarPaneRef.current = resolved;
      setAiSidebarPane(resolved);
    }
    setAiSidebarOpen(true);
  };

  useEffect(() => {
    if (!aiSidebarOpen) {
      setAiSidebarShortcutArmed(false);
      return;
    }
    const isAiSidebarTarget = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false;
      if (document.querySelector('[data-ai-sidebar]')?.contains(target)) return true;
      return Boolean(document.querySelector('[data-ai-sidebar-history]')?.contains(target));
    };
    const onPointerDown = (event: PointerEvent) => {
      setAiSidebarShortcutArmed(isAiSidebarTarget(event.target));
    };
    const onFocusIn = (event: FocusEvent) => {
      if (isAiSidebarTarget(event.target)) setAiSidebarShortcutArmed(true);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('focusin', onFocusIn, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('focusin', onFocusIn, true);
    };
  }, [aiSidebarOpen]);

  const aiSidebarHasChat = aiSidebarPane.tabs.some((id) =>
    files.some((file) => file.id === id && file.type === 'chat')
  );
  const aiSidebarDraftPending = useRef(false);

  useEffect(() => {
    if (gate !== 'workspace' || !aiSidebarOpen || aiSidebarHasChat) {
      aiSidebarDraftPending.current = false;
      return;
    }
    if (aiSidebarDraftPending.current) return;
    aiSidebarDraftPending.current = true;
    openNewAiSidebarChat();
  }, [gate, aiSidebarOpen, aiSidebarHasChat]);

  useEffect(() => {
    const subscribe = window.polymatica?.onAiSidebarShortcut;
    if (!subscribe) return;
    return subscribe((key) => {
      if (!aiSidebarOpenRef.current || !aiSidebarFocusRef.current) return;
      if (key === 't') openAiSidebarChatRef.current();
      else if (key === 'w') closeAiSidebarTabRef.current();
      else if (key === 'r') replaceAiSidebarChatTabRef.current();
    });
  }, []);

  const injectIntoSourceChat = async (
    source: WorkspaceFile,
    payload: {
      attachment: ChatAttachment;
      fileText?: string;
      selection?: ChatSelectionRef;
    },
    options?: { newChat?: boolean }
  ) => {
    if (!window.polymatica) return;
    setAiSidebarOpen(true);
    let chatId: string | null = null;
    if (!options?.newChat) {
      const activeId = aiSidebarPaneRef.current.activeTabId;
      if (
        activeId &&
        filesRef.current.some((file) => file.id === activeId && file.type === 'chat')
      ) {
        chatId = activeId;
      }
    }
    if (!chatId) {
      const name = uniqueSiblingName(filesRef.current, CHATS_FOLDER, chatNameForSource(source.name));
      chatId = openNewAiSidebarChat(name);
      settleHome();
    } else {
      setAiSidebarPane((prev) => {
        const next = paneWithChatTab(prev, chatId!);
        aiSidebarPaneRef.current = next;
        return next;
      });
    }
    const targetId = chatId;
    injectionSeq.current += 1;
    setChatInjection({
      token: injectionSeq.current,
      chatId: targetId,
      attachment: payload.attachment,
      fileText: payload.fileText,
      selection: payload.selection,
    });
  };

  const handleSendSelectionToChat = async (
    source: WorkspaceFile,
    selection: ChatSelectionRef,
    options?: { newChat?: boolean }
  ) => {
    const quote = plainSelection(selection.text);
    if (!quote) return;
    const isNote = source.type === 'note';
    const name = isNote ? source.name.replace(/\.md$/i, '').trim() || 'Untitled' : source.name;
    await injectIntoSourceChat(
      source,
      {
        fileText: isNote
          ? selection.documentText || noteChatDocument(source.blocks, name)
          : undefined,
        selection: {
          text: quote,
          startLine: selection.startLine,
          endLine: selection.endLine,
          page: selection.page,
          endPage: selection.endPage,
        },
        attachment: {
          id: isNote ? `vault:${source.id}:note` : `vault:${source.id}`,
          kind: isNote ? 'note' : 'file',
          name,
          detail: attachmentDetail(isNote ? 'note' : 'file', source.name),
          fileId: source.id,
          icon: isNote ? source.icon || undefined : undefined,
        },
      },
      options
    );
  };

  const handleAddNoteToChat = async (
    source: WorkspaceFile,
    payload: { text: string; title: string }
  ) => {
    const text = payload.text.trim();
    if (!text) return;
    const name = payload.title.trim() || source.name.replace(/\.md$/i, '').trim() || 'Untitled';
    await injectIntoSourceChat(
      source,
      {
        fileText: text,
        attachment: {
          id: `vault:${source.id}:note`,
          kind: 'note',
          name,
          detail: attachmentDetail('note', name),
          fileId: source.id,
          icon: source.icon || undefined,
        },
      },

    );
  };

  const handleSendPdfToChat = async (source: WorkspaceFile, payload: PdfChatScope) => {
    const pagesLabel = payload.pageCount === 1 ? '1 page' : `${payload.pageCount} pages`;
    const page = payload.scope === 'page';
    const detail = page ? `PDF · page ${payload.pageNumber}` : `PDF · ${pagesLabel}`;
    const id = page
      ? `vault:${source.id}:page:${payload.pageNumber}`
      : `vault:${source.id}:pdf`;
    await injectIntoSourceChat(
      source,
      {
        fileText: page ? payload.text : undefined,
        attachment: {
          id,
          kind: 'file',
          name: source.name,
          detail,
          fileId: source.id,
        },
      },

    );
  };

  /** §3.5: the file viewer attaches the open library file to a new chat. */
  const handleAddFileToChat = async (source: WorkspaceFile) => {
    await injectIntoSourceChat(
      source,
      {
        attachment: {
          id: `vault:${source.id}`,
          kind: 'file',
          name: source.name,
          detail: attachmentDetail('file', source.name),
          fileId: source.id,
          icon: source.icon || undefined,
        },
      },

    );
  };

  /** §3.4: a chat attaches to a new chat as a chat card. */
  const handleAddChatToChat = async (source: WorkspaceFile) => {
    const name = source.name.replace(/\.json$/i, '').trim() || 'Chat';
    await injectIntoSourceChat(
      source,
      {
        attachment: {
          id: `vault:${source.id}`,
          kind: 'chat',
          name,
          detail: attachmentDetail('chat', name),
          fileId: source.id,
          icon: source.icon || undefined,
        },
      },
      { newChat: true }
    );
  };

  const handleUpdatePlainFile = async (fileId: string, textContent: string) => {
    if (!window.polymatica) return;
    const next = (await window.polymatica.writePlain(fileId, textContent)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
  };

  const retargetOpenFile = (fromId: string, toId: string) => {
    if (!toId || toId === fromId) return;
    // The open editor keeps its identity across the id change, so a save that
    // renames or promotes the note does not rebuild it and drop the caret.
    const editorKey = editorKeyByFile.current.get(fromId) ?? fromId;
    editorKeyByFile.current.delete(fromId);
    editorKeyByFile.current.set(toId, editorKey);
    setLayout((prev) => {
      const next = replaceFileId(prev, fromId, toId);
      layoutRef.current = next;
      return next;
    });
    setAiSidebarPane((prev) => {
      const next = replaceFileIdInPane(prev, fromId, toId);
      aiSidebarPaneRef.current = next;
      return next;
    });
    setChatStreams((prev) => {
      if (!(fromId in prev)) return prev;
      const next = { ...prev, [toId]: prev[fromId] };
      delete next[fromId];
      return next;
    });
    setInitialFocusId((current) => (current === fromId ? toId : current));
    setTitleEnterFocus((current) =>
      current?.fileId === fromId ? { fileId: toId, blockId: current.blockId } : current
    );
    const gen = noteEditGen.current.get(fromId);
    const ack = noteEditAck.current.get(fromId);
    if (gen !== undefined) noteEditGen.current.set(toId, gen);
    if (ack !== undefined) noteEditAck.current.set(toId, ack);
    noteEditGen.current.delete(fromId);
    noteEditAck.current.delete(fromId);
  };

  const rememberNoteWrite = (fileId: string) => {
    const gen = (noteEditGen.current.get(fileId) ?? 0) + 1;
    noteEditGen.current.set(fileId, gen);
    return () => {
      const acked = noteEditAck.current.get(fileId) ?? 0;
      if (gen > acked) noteEditAck.current.set(fileId, gen);
    };
  };

  const draftIdForReal = (realId: string): string | null => {
    for (const [draftId, id] of draftRealId.current) {
      if (id === realId) return draftId;
    }
    return null;
  };

  const discardCreatedNote = async (created: WorkspaceFile) => {
    const api = window.polymatica;
    if (!api) return;
    if (noteHasChildNotes(filesRef.current, created)) return;
    try {
      await api.deleteFile(created.id);
    } catch {
      // The empty file was already removed.
    }
  };

  const promoteDraftNote = (draftId: string, force = false): Promise<string> => {
    const inflight = draftPromote.current.get(draftId);
    if (inflight) return inflight;
    const api = window.polymatica;
    const draft = filesRef.current.find((file) => file.id === draftId);
    if (!api || !draft || draft.type !== 'note' || !isDraftFileId(draftId)) return Promise.resolve(draftId);
    if (!force && !noteIsWorthStoring(draft)) return Promise.resolve(draftId);
    const nameAtStart = draft.name;
    const run = (async () => {
      let createdFile: WorkspaceFile | null = null;
      try {
        const created = (await api.createFile(
          'note',
          nameAtStart,
          draft.folder,
          draft.project ?? null
        )) as WorkspaceFile;
        createdFile = created;
        const latest = filesRef.current.find((file) => file.id === draftId) ?? draft;
        if (!force && !noteIsWorthStoring(latest)) {
          await discardCreatedNote(created);
          draftPromote.current.delete(draftId);
          return draftId;
        }
        let stored = created;
        if (latest.name !== nameAtStart && latest.name !== created.name) {
          try {
            stored = (await api.renameFile(created.id, latest.name, latest.title)) as WorkspaceFile;
            createdFile = stored;
          } catch {
            stored = created;
          }
        }
        const saved: WorkspaceFile = {
          ...stored,
          blocks: latest.blocks ?? draft.blocks,
          icon: latest.icon,
          cover: latest.cover,
          color: latest.color,
          order: latest.order,
          title: latest.title?.trim() ? latest.title : stored.title,
          project: latest.project ?? stored.project,
        };
        const ack = rememberNoteWrite(saved.id);
        try {
          await api.writeNote(saved.id, {
            ...saved,
            blocks: withoutUnstoredDraftLinks(saved.blocks ?? []),
          });
        } finally {
          ack();
        }
        const after = filesRef.current.find((file) => file.id === draftId) ?? latest;
        if (!force && !noteIsWorthStoring(after)) {
          await discardCreatedNote(saved);
          draftPromote.current.delete(draftId);
          return draftId;
        }
        if (
          after.blocks !== saved.blocks ||
          after.name !== saved.name ||
          after.icon !== saved.icon ||
          after.title !== saved.title
        ) {
          const ackAgain = rememberNoteWrite(saved.id);
          try {
            await api.writeNote(saved.id, {
              ...saved,
              name: after.name,
              title: after.title?.trim() ? after.title : saved.title,
              blocks: withoutUnstoredDraftLinks(after.blocks ?? []),
              icon: after.icon,
              cover: after.cover,
              color: after.color,
              order: after.order,
              project: after.project ?? saved.project,
            });
          } finally {
            ackAgain();
          }
        }
        const kept: WorkspaceFile = {
          ...saved,
          blocks: after.blocks ?? saved.blocks,
          name: after.name,
          title: after.title?.trim() ? after.title : saved.title,
          icon: after.icon,
          cover: after.cover,
          color: after.color,
          order: after.order,
          project: after.project ?? saved.project,
        };
        retiredDrafts.current.add(draftId);
        draftRealId.current.set(draftId, kept.id);
        const parentsToSave: string[] = [];
        const linkMap = new Map([[draftId, kept.id]]);
        commitFiles((prev) =>
          prev
            .filter((file) => file.id !== draftId && file.id !== kept.id)
            .map((file) => {
              if (file.type !== 'note' || !file.blocks) return file;
              const blocks = rewriteDraftLinks(file.blocks, linkMap);
              if (blocks === file.blocks) return file;
              if (!isDraftFileId(file.id)) parentsToSave.push(file.id);
              return { ...file, blocks };
            })
            .concat(kept)
        );
        retargetOpenFile(draftId, kept.id);
        for (const parentId of parentsToSave) {
          const parent = filesRef.current.find((file) => file.id === parentId);
          if (parent) void persistNote(parentId, parent);
        }
        return kept.id;
      } catch (error) {
        if (createdFile) await discardCreatedNote(createdFile);
        draftPromote.current.delete(draftId);
        throw error;
      }
    })();
    draftPromote.current.set(draftId, run);
    return run;
  };

  const demotePromotedNote = async (realId: string) => {
    const draftId = draftIdForReal(realId);
    const api = window.polymatica;
    if (!draftId || !api) return;
    const current = filesRef.current.find((file) => file.id === realId);
    if (!current || current.type !== 'note' || noteIsWorthStoring(current)) return;
    if (noteHasChildNotes(filesRef.current, current)) return;
    retiredDrafts.current.delete(draftId);
    draftRealId.current.delete(draftId);
    draftPromote.current.delete(draftId);
    const restored: WorkspaceFile = { ...current, id: draftId, localPath: '' };
    const linkMap = new Map([[realId, draftId]]);
    commitFiles((prev) =>
      [
        ...prev
          .filter((file) => file.id !== realId && file.id !== draftId)
          .map((file) => {
            if (file.type !== 'note' || !file.blocks) return file;
            const blocks = rewriteDraftLinks(file.blocks, linkMap);
            return blocks === file.blocks ? file : { ...file, blocks };
          }),
        restored,
      ]
    );
    retargetOpenFile(realId, draftId);
    await discardCreatedNote(current);
  };

  const resolveDraftLinks = async (blocks: NoteBlock[]): Promise<NoteBlock[]> => {
    const targets = new Set<string>();
    collectDraftLinks(blocks, targets);
    if (targets.size === 0) return blocks;
    const ids = new Map<string, string>();
    for (const id of targets) {
      const realId = await promoteDraftNote(id);
      if (!isDraftFileId(realId)) ids.set(id, realId);
    }
    return rewriteDraftLinks(blocks, ids);
  };

  const persistNote = async (fileId: string, snapshot: WorkspaceFile) => {
    if (!window.polymatica) return;
    let realId = fileId;
    if (isDraftFileId(fileId)) {
      try {
        realId = await promoteDraftNote(fileId);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Could not save that note');
        return;
      }
      if (isDraftFileId(realId)) return;
    }
    const latest = filesRef.current.find((file) => file.id === realId) ?? { ...snapshot, id: realId };
    const ack = rememberNoteWrite(realId);
    try {
      if (latest.type === 'note') {
        const targets = new Set<string>();
        collectDraftLinks(latest.blocks, targets);
        if (targets.size > 0) {
          const folder = companionFolderForParent(latest);
          commitFiles((prev) =>
            prev.map((file) => (targets.has(file.id) ? { ...file, folder } : file))
          );
        }
      }
      const current = filesRef.current.find((file) => file.id === realId) ?? latest;
      const blocks = await resolveDraftLinks(current.blocks ?? snapshot.blocks ?? []);
      const toWrite = { ...current, blocks: withoutUnstoredDraftLinks(blocks) };
      if (blocks !== current.blocks) {
        commitFiles((prev) => prev.map((file) => (file.id === realId ? { ...file, blocks } : file)));
      }
      await window.polymatica.writeNote(realId, toWrite);
    } finally {
      ack();
    }
  };

  const closeTabs = (ids: ReadonlySet<string>) => {
    if (ids.size === 0) return;
    setLayout((prev) => {
      let layoutNext = prev;
      for (const id of ids) {
        if (layoutNext.split?.tabs.includes(id)) {
          layoutNext = closeFileInLayout(layoutNext, 'split', id);
        }
        if (layoutNext.main.tabs.includes(id)) {
          layoutNext = closeFileInLayout(layoutNext, 'main', id);
        }
      }
      layoutRef.current = layoutNext;
      return layoutNext;
    });
    setAiSidebarPane((prev) => {
      let next = prev;
      for (const id of ids) next = closeTabInPane(next, id);
      aiSidebarPaneRef.current = next;
      return next;
    });
  };

  const editPending = (fileId: string) =>
    (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);

  const rememberSubpageTrash = (linkedId: string, root: WorkspaceFile, library: WorkspaceFile[]) => {
    const files = noteTreeIds(library, root.id)
      .map((id) => library.find((file) => file.id === id))
      .filter((file): file is WorkspaceFile => Boolean(file))
      .map((file) => structuredClone(file));
    if (files.length === 0) return;
    subpageTrashRef.current.set(root.id, files);
    subpageTrashRef.current.set(linkedId, files);
    const real = draftRealId.current.get(linkedId);
    if (real) subpageTrashRef.current.set(real, files);
  };

  /** Write a trashed subpage back to disk and into the sidebar. */
  const materializeSubpage = async (linkedId: string) => {
    const saved = subpageTrashRef.current.get(linkedId);
    if (!saved || saved.length === 0 || !window.polymatica) return;
    const rootId = saved[0]?.id ?? linkedId;
    const gen = (subpageDeleteGen.current.get(rootId) ?? 0) + 1;
    subpageDeleteGen.current.set(rootId, gen);
    const still = () => subpageDeleteGen.current.get(rootId) === gen;
    commitFiles((prev) => {
      const byId = new Map(prev.map((file) => [file.id, file]));
      for (const file of saved) byId.set(file.id, file);
      return [...byId.values()];
    });
    const real = saved.filter((file) => !isDraftFileId(file.id));
    if (real.length === 0) return;
    const acks = real.map((file) => rememberNoteWrite(file.id));
    try {
      let listed = (await window.polymatica.listFiles()) as WorkspaceFile[];
      if (!still()) return;
      let present = new Set(listed.map((file) => file.id));
      for (const file of real) {
        if (!still()) return;
        if (present.has(file.id)) continue;
        listed = (await window.polymatica.writePlain(
          noteRelPath(file),
          serializeBlocksToMarkdown(file)
        )) as WorkspaceFile[];
        present = new Set(listed.map((item) => item.id));
      }
      if (!still()) return;
      const keep = new Set(saved.map((file) => file.id));
      commitFiles((prev) => {
        const merged = mergeDiskFiles(prev, listed, (fileId) => keep.has(fileId) || editPending(fileId));
        const byId = new Map(merged.map((file) => [file.id, file]));
        for (const file of saved) {
          if (!byId.has(file.id)) byId.set(file.id, file);
        }
        return [...byId.values()];
      });
    } finally {
      for (const ack of acks) ack();
    }
  };

  /** The note, every note nested under it, and the draft id it was promoted from. */
  const collectDeletedNoteIds = (library: WorkspaceFile[], rootIds: string[]): Set<string> => {
    const ids = new Set<string>();
    const pending = [...rootIds];
    while (pending.length > 0) {
      const id = pending.pop();
      if (!id || ids.has(id)) continue;
      ids.add(id);
      for (const treeId of noteTreeIds(library, id)) {
        if (!ids.has(treeId)) pending.push(treeId);
      }
      const real = draftRealId.current.get(id);
      if (real && !ids.has(real)) pending.push(real);
      const draft = draftIdForReal(id);
      if (draft && !ids.has(draft)) pending.push(draft);
    }
    return ids;
  };

  /** A removed subpage block deletes that child note, including from the sidebar. */
  const forgetRemovedSubpages = async (parentId: string, linkedIds: string[]) => {
    if (!window.polymatica || linkedIds.length === 0) return;
    const parent = filesRef.current.find((file) => file.id === parentId);
    if (!parent || parent.type !== 'note') return;
    const live = pageNoteIds(parent.blocks);
    const prefix = `${companionFolderForParent(parent)}/`;
    const library = filesRef.current;
    const roots = linkedIds
      .map((id) => ({ linkedId: id, fileId: draftRealId.current.get(id) ?? id }))
      .filter((item) => !live.has(item.fileId) && !live.has(item.linkedId))
      .map((item) => ({ ...item, file: library.find((file) => file.id === item.fileId) }))
      .filter((item): item is { linkedId: string; fileId: string; file: WorkspaceFile } => {
        if (!item.file || item.file.type !== 'note') return false;
        return noteRelPath(item.file).startsWith(prefix);
      });
    if (roots.length === 0) return;

    const doomed = new Set<string>();
    const gens = new Map<string, number>();
    for (const root of roots) {
      rememberSubpageTrash(root.linkedId, root.file, library);
      const gen = (subpageDeleteGen.current.get(root.file.id) ?? 0) + 1;
      subpageDeleteGen.current.set(root.file.id, gen);
      gens.set(root.file.id, gen);
      for (const id of noteTreeIds(library, root.file.id)) doomed.add(id);
    }
    for (const id of linkedIds) {
      const real = draftRealId.current.get(id);
      if (real && doomed.has(real)) doomed.add(id);
    }
    for (const root of roots) {
      const saved = subpageTrashRef.current.get(root.file.id);
      if (!saved) continue;
      for (const id of doomed) {
        if (saved.some((file) => file.id === id)) subpageTrashRef.current.set(id, saved);
      }
    }

    commitFiles((prev) => prev.filter((file) => !doomed.has(file.id)));
    closeTabs(doomed);

    const diskIds = [...doomed].filter((id) => !isDraftFileId(id));
    const topLevel = roots
      .map((root) => root.file.id)
      .filter((id) => diskIds.includes(id));

    let latest: WorkspaceFile[] | null = null;
    const undone = new Set<string>();
    for (const id of topLevel) {
      const cancelled = () => subpageDeleteGen.current.get(id) !== gens.get(id);
      const parentNow = filesRef.current.find((file) => file.id === parentId);
      if (cancelled() || (parentNow && pageNoteIds(parentNow.blocks).has(id))) {
        undone.add(id);
        continue;
      }
      try {
        latest = (await window.polymatica.deleteFile(id)) as WorkspaceFile[];
      } catch {
        try {
          latest = (await window.polymatica.listFiles()) as WorkspaceFile[];
        } catch {
          latest = null;
        }
      }
      if (cancelled()) undone.add(id);
    }
    const dropped = new Set<string>();
    for (const id of topLevel) {
      if (undone.has(id)) continue;
      for (const file of subpageTrashRef.current.get(id) ?? []) dropped.add(file.id);
    }
    if (latest && dropped.size > 0) {
      const disk = latest;
      commitFiles((prev) =>
        notesWithoutSubpageCards(
          mergeDiskFiles(
            prev,
            disk,
            (fileId) => fileId === parentId || editPending(fileId)
          ).filter((file) => !dropped.has(file.id) && !doomed.has(file.id)),
          doomed
        )
      );
    }
    for (const id of undone) await materializeSubpage(id);
  };

  const handleUpdateBlocks = (fileId: string, blocks: NoteBlock[], _reason: string) => {
    if (!window.polymatica) return;
    const resolved = draftRealId.current.get(fileId) ?? fileId;
    const existing = filesRef.current.find((file) => file.id === resolved);
    if (!existing || existing.type !== 'note') return;
    const removed = removedSubpageIds(existing.blocks, blocks);
    const returned = returnedSubpageIds(existing.blocks, blocks);
    const doomed = removed.length > 0 ? collectDeletedNoteIds(filesRef.current, removed) : new Set<string>();
    const nextBlocks = stripSubpageBlocks(blocks, doomed) ?? blocks;
    const updated = {
      ...existing,
      blocks: nextBlocks,
      updatedAt: 'Just now',
      updatedAtMs: Date.now(),
    };
    const changedOthers: string[] = [];
    commitFiles((prev) =>
      notesWithoutSubpageCards(
        prev.map((file) =>
          file.id === resolved
            ? { ...file, blocks: nextBlocks, updatedAt: 'Just now', updatedAtMs: Date.now() }
            : file
        ),
        doomed,
        (id) => {
          if (id !== resolved) changedOthers.push(id);
        }
      )
    );
    const persistStrippedNotes = () => {
      for (const id of changedOthers) {
        const note = filesRef.current.find((file) => file.id === id);
        if (!note || note.type !== 'note') continue;
        if (isDraftFileId(note.id) && !noteIsWorthStoring(note)) continue;
        void persistNote(id, note);
      }
    };
    const restoreReturned = () => {
      for (const id of returned) {
        if (subpageTrashRef.current.has(id)) void materializeSubpage(id);
      }
    };
    const worth = noteIsWorthStoring(updated);
    const syncedOntoBlank = _reason === 'sync subpages' && !noteIsWorthStoring(existing);
    if (isDraftFileId(resolved) && (!worth || syncedOntoBlank)) {
      persistStrippedNotes();
      if (removed.length > 0) void forgetRemovedSubpages(resolved, removed);
      restoreReturned();
      return;
    }
    if (!worth && draftIdForReal(resolved)) {
      persistStrippedNotes();
      void demotePromotedNote(resolved);
      if (removed.length > 0) void forgetRemovedSubpages(resolved, removed);
      restoreReturned();
      return;
    }
    if (!(isDraftFileId(resolved) && !worth)) void persistNote(resolved, updated);
    persistStrippedNotes();
    if (removed.length > 0) void forgetRemovedSubpages(resolved, removed);
    restoreReturned();
  };

  const handleUpdateTitle = async (fileId: string, newName: string) => {
    if (!window.polymatica) return;
    const mapped = draftRealId.current.get(fileId);
    if (mapped && mapped !== fileId) return handleUpdateTitle(mapped, newName);
    const existing =
      filesRef.current.find((file) => file.id === fileId) ?? files.find((file) => file.id === fileId);
    if (!existing) return;
    if (existing.type === 'note') {
      const display = newName.replace(/\.md$/i, '').replace(/[\\/]/g, '').trim();
      if (!display || display === '.' || display === '..') return;
      if (noteTitleUnchanged(existing, display)) return;
      const unique = uniqueSiblingName(filesRef.current, existing.folder, `${display}.md`, fileId);
      const renamedNote: WorkspaceFile = { ...existing, name: unique, title: display };
      if (
        !isDraftFileId(fileId) &&
        draftIdForReal(fileId) &&
        !noteIsWorthStoring(renamedNote) &&
        !noteHasChildNotes(filesRef.current, existing)
      ) {
        commitFiles((prev) => prev.map((file) => (file.id === fileId ? renamedNote : file)));
        void demotePromotedNote(fileId);
        return;
      }
      if (isDraftFileId(fileId)) {
        const oldFolder = companionFolderForParent(existing);
        const newFolder = companionFolderForParent(renamedNote);
        commitFiles((prev) =>
          prev.map((file) => {
            if (file.id === fileId) return renamedNote;
            if (oldFolder !== newFolder && isDraftFileId(file.id) && file.folder === oldFolder) {
              return { ...file, folder: newFolder };
            }
            return file;
          })
        );
        if (noteIsWorthStoring(renamedNote)) void persistNote(fileId, renamedNote);
        return;
      }
      commitFiles((prev) =>
        prev.map((file) => (file.id === fileId ? { ...file, title: display } : file))
      );
      if (unique === existing.name) {
        const current = filesRef.current.find((file) => file.id === fileId) ?? renamedNote;
        void persistNote(fileId, { ...current, title: display });
        return;
      }
      try {
        const pending =
          (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
        if (pending) {
          const latest = filesRef.current.find((file) => file.id === fileId) ?? renamedNote;
          await window.polymatica.writeNote(fileId, { ...latest, name: unique, title: display });
        }
        const renamed = (await window.polymatica.renameFile(fileId, unique, display)) as WorkspaceFile;
        const carriedBlocks =
          filesRef.current.find((file) => file.id === fileId)?.blocks ?? existing.blocks;
        if (renamed?.id && renamed.id !== fileId) {
          setFiles((prev) => {
            const next = prev.map((file) =>
              file.id === fileId
                ? { ...renamed, blocks: carriedBlocks, icon: file.icon, title: display }
                : file
            );
            filesRef.current = next;
            return next;
          });
          retargetOpenFile(fileId, renamed.id);
        }
        const oldFolder = companionFolderForParent(existing);
        const newFolder = companionFolderForParent({ ...existing, name: unique });
        if (oldFolder !== newFolder) {
          commitFiles((prev) =>
            prev.map((file) =>
              isDraftFileId(file.id) && file.folder === oldFolder ? { ...file, folder: newFolder } : file
            )
          );
        }
        const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
        const carried =
          renamed?.id
            ? next.map((file) =>
                file.id === renamed.id
                  ? { ...file, blocks: carriedBlocks ?? file.blocks, title: file.title?.trim() ? file.title : display }
                  : file
              )
            : next;
        adoptDiskFilesRef.current(carried);
        const toRel = renamed?.name ? relativePathOf(renamed) : `${existing.folder}/${unique}`;
        rewriteFavorites(relativePathOf(existing), toRel);
      } catch (error) {
        commitFiles((prev) =>
          prev.map((file) => (file.id === fileId ? { ...file, title: existing.title } : file))
        );
        window.alert(error instanceof Error ? error.message : 'Could not rename that file');
      }
      return;
    }
    if (isDraftFileId(fileId) && existing.type === 'chat') {
      const unique = uniqueSiblingName(filesRef.current, existing.folder, newName, fileId);
      if (unique === existing.name) return;
      commitFiles((prev) => prev.map((file) => (file.id === fileId ? { ...file, name: unique } : file)));
      return;
    }
    const tagged = userProjects(files).find((project) => project.id === fileId);
    if (tagged) {
      const nextName = newName.replace(/[\\/]/g, '').trim();
      if (!nextName || nextName === tagged.name) return;
      try {
        const renamed = (await window.polymatica.renameTaggedProject(fileId, nextName)) as WorkspaceFile;
        const pairs = idsAfterFolderRename(files, tagged.folder, relativePathOf(renamed));
        for (const [fromId, toId] of pairs) retargetOpenFile(fromId, toId);
        const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
        adoptDiskFilesRef.current(next);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Could not rename that project');
      }
      return;
    }
    const unique = uniqueSiblingName(files, existing.folder, newName, fileId);
    if (unique === existing.name) return;
    try {
      const renamed = (await window.polymatica.renameFile(fileId, unique)) as WorkspaceFile;
      if (existing.type === 'folder') {
        const pairs = idsAfterFolderRename(files, relativePathOf(existing), relativePathOf(renamed));
        for (const [fromId, toId] of pairs) retargetOpenFile(fromId, toId);
      } else if (renamed?.id) {
        retargetOpenFile(fileId, renamed.id);
      }
      const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      if (renamed?.name) rewriteFavorites(relativePathOf(existing), relativePathOf(renamed));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not rename that file');
    }
  };

  const handleCreateProject = async (
    name: string,
    emoji?: string
  ): Promise<{ id: string; name: string; folder: string } | null> => {
    if (!window.polymatica) return null;
    try {
      const created = (await window.polymatica.createTaggedProject(name, emoji)) as {
        folder: WorkspaceFile;
        name: string;
        files: WorkspaceFile[];
      };
      adoptDiskFilesRef.current(created.files);
      const folders = userProjects(created.files).map((project) => project.folder);
      const meta = parseWorkspaceMetadata(
        created.files.find((file) => file.type === 'workspace')?.textContent
      );
      const prior = projectsUiConfigOf(meta, folders);
      // `created.folder.folder` is only the parent (`projects`); the project itself
      // is `projects/<slug>`, which is the key every tab, order, and filter uses.
      const projectFolder = relativePathOf(created.folder);
      updateProjectsConfig({
        order: [...prior.order.filter((item) => item !== projectFolder), projectFolder],
        active: projectFolder,
      });
      return { id: created.folder.id, name: created.name, folder: projectFolder };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that project');
      return null;
    }
  };

  const handleOpenProjectTab = useCallback((projectFolder: string) => {
    const tabId = userProjectTabId(projectFolder);
    setLayout((prev) => {
      const opened = openFileInLayout(prev, tabId);
      layoutRef.current = opened;
      return opened;
    });
  }, []);

  const handleOpenViewAll = useCallback((moduleId: SidebarModule) => {
    const tabId = sidebarViewAllTabId(moduleId);
    setLayout((prev) => {
      const opened = openFileInLayout(prev, tabId);
      layoutRef.current = opened;
      return opened;
    });
  }, []);

  const activeLibraryProject = (): string | null => {
    const meta = readWorkspaceMetadata();
    if (!meta) return null;
    const folders = userProjects(filesRef.current).map((project) => project.folder);
    return projectsUiConfigOf(meta, folders).active;
  };

  const handleTagFile = async (fileId: string, destFolder: string) => {
    if (!window.polymatica) return;
    const existing = files.find((file) => file.id === fileId);
    if (!existing) return;
    if (isDraftFileId(fileId)) {
      const addingToProject =
        destFolder.startsWith(`${PROJECTS_FOLDER}/`) && destFolder.split('/').length === 2;
      commitFiles((prev) =>
        prev.map((file) =>
          file.id === fileId ? { ...file, project: addingToProject ? destFolder : undefined } : file
        )
      );
      return;
    }
    try {
      const editPending =
        (noteEditGen.current.get(fileId) ?? 0) !== (noteEditAck.current.get(fileId) ?? 0);
      if (existing.type === 'note' && editPending) {
        await window.polymatica.writeNote(fileId, existing);
      }
      const inLibrary = relativePathOf(existing).startsWith(`${FILES_FOLDER}/`);
      const isNoteOrChat = existing.type === 'note' || existing.type === 'chat';
      if (isNoteOrChat || inLibrary) {
        const addingToProject =
          destFolder.startsWith(`${PROJECTS_FOLDER}/`) && destFolder.split('/').length === 2;
        const updated = (await window.polymatica.setFileProject(
          fileId,
          addingToProject ? destFolder : null
        )) as WorkspaceFile;
        const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
        adoptDiskFilesRef.current(
          next.map((file) => (file.id === updated.id ? { ...file, project: updated.project } : file))
        );
        return;
      }
      const moved = (await window.polymatica.moveFile(fileId, destFolder)) as WorkspaceFile;
      if (moved?.id) retargetOpenFile(fileId, moved.id);
      const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      if (moved?.name) rewriteFavorites(relativePathOf(existing), relativePathOf(moved));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not move that file');
    }
  };

  const handleMoveFile = async (fileId: string, destFolder: string) => {
    if (!window.polymatica || moveFlight.current) return;
    const existing = filesRef.current.find((file) => file.id === fileId);
    if (!existing || isDraftFileId(fileId)) return;
    const fromRel = relativePathOf(existing);
    if (!fromRel.startsWith(`${FILES_FOLDER}/`)) return;
    moveFlight.current = true;
    try {
      const moved = (await window.polymatica.moveFile(fileId, destFolder)) as WorkspaceFile;
      if (!moved?.id) return;
      if (existing.type === 'folder') {
        const pairs = idsAfterFolderRename(filesRef.current, fromRel, relativePathOf(moved));
        for (const [fromId, toId] of pairs) retargetOpenFile(fromId, toId);
      } else {
        retargetOpenFile(fileId, moved.id);
      }
      const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      rewriteFavorites(fromRel, relativePathOf(moved));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not move that item');
    } finally {
      moveFlight.current = false;
    }
  };

  const handleDuplicateFile = async (fileId: string) => {
    if (!window.polymatica || duplicateFlight.current) return;
    const existing = files.find((file) => file.id === fileId);
    if (!existing || (existing.type !== 'note' && existing.type !== 'chat')) return;
    if (isDraftFileId(fileId)) {
      const ext = existing.type === 'chat' ? '.json' : '.md';
      const stem =
        existing.type === 'note'
          ? noteDisplayTitle(existing)
          : existing.name.toLowerCase().endsWith(ext)
            ? existing.name.slice(0, -ext.length)
            : existing.name;
      const name = uniqueSiblingName(filesRef.current, existing.folder, `${stem} copy${ext}`);
      const drafted =
        existing.type === 'note'
          ? makeDraftNote(filesRef.current, existing.folder, existing.project ?? null, name)
          : null;
      const copy: WorkspaceFile =
        existing.type === 'note'
          ? {
              ...drafted!,
              title: noteStem(drafted!.name),
              blocks: cloneNoteBlocks(existing.blocks ?? []),
              icon: existing.icon,
              cover: existing.cover,
              color: existing.color,
            }
          : {
              ...makeDraftChat(
                filesRef.current,
                existing.project ?? null,
                name,
                existing.selectedModel ?? workspaceDefaultModelId ?? ''
              ),
              messages: existing.messages ? structuredClone(existing.messages) : [],
              selectedModel: existing.selectedModel,
              chatMode: existing.chatMode,
              documentSources: existing.documentSources,
            };
      openDraftFile(copy);
      return;
    }
    const ext = existing.type === 'chat' ? '.json' : '.md';
    const stem =
      existing.type === 'note'
        ? noteDisplayTitle(existing)
        : existing.name.toLowerCase().endsWith(ext)
          ? existing.name.slice(0, -ext.length)
          : existing.name;
    const desired = uniqueSiblingName(files, existing.folder, `${stem} copy${ext}`);
    duplicateFlight.current = true;
    try {
      const created = (await window.polymatica.duplicateFile(fileId, desired)) as WorkspaceFile;
      const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      if (created?.id) setLayout((prev) => openFileInLayout(prev, created.id));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not duplicate that file');
    } finally {
      duplicateFlight.current = false;
    }
  };

  const handleUpdateIcon = (fileId: string, icon: string) => {
    const resolved = draftRealId.current.get(fileId) ?? fileId;
    const existing = filesRef.current.find((f) => f.id === resolved);
    if (!existing) return;
    commitFiles((prev) =>
      prev.map((file) =>
        file.id === resolved
          ? { ...file, icon, updatedAt: 'Just now', updatedAtMs: Date.now() }
          : file
      )
    );
    handleUpdateBlocks(resolved, existing.blocks ?? [], `icon:${icon}`);
  };

  const handleUpdateNoteMeta = (
    fileId: string,
    patch: Partial<Pick<WorkspaceFile, 'cover' | 'color' | 'order' | 'comments'>>
  ) => {
    if (!window.polymatica) return;
    const resolved = draftRealId.current.get(fileId) ?? fileId;
    const existing = filesRef.current.find((f) => f.id === resolved);
    if (!existing) return;
    const updated = {
      ...existing,
      ...patch,
      updatedAt: 'Just now',
      updatedAtMs: Date.now(),
    };
    commitFiles((prev) => prev.map((f) => (f.id === resolved ? updated : f)));
    if (!noteIsWorthStoring(updated) && draftIdForReal(resolved)) {
      void demotePromotedNote(resolved);
      return;
    }
    if (isDraftFileId(resolved) && !noteIsWorthStoring(updated)) return;
    void persistNote(resolved, updated);
  };

  const handleUpdatePdfComments = (fileId: string, comments: PdfComment[]) => {
    if (!window.polymatica) return;
    const existing = filesRef.current.find((file) => file.id === fileId);
    if (!existing) return;
    const updated = {
      ...existing,
      pdfComments: comments.length > 0 ? comments : undefined,
    };
    commitFiles((prev) => prev.map((file) => (file.id === fileId ? updated : file)));
    void window.polymatica.writePdfComments(fileId, comments).catch(() => {});
  };

  const handleToggleFavorite = useCallback(
    (rel: string) => {
      const matches = filesRef.current.filter((file) => relativePathOf(file) === rel);
      if (matches.length > 0 && matches.every((file) => isDraftFileId(file.id))) return;
      const workspace = filesRef.current.find((f) => f.type === 'workspace');
      const meta = parseWorkspaceMetadata(workspace?.textContent);
      const favorites = new Set(sidebarFavoritePaths(meta));
      if (favorites.has(rel)) favorites.delete(rel);
      else favorites.add(rel);
      const next = [...favorites];
      const legacyNotes = new Set(meta.notes?.favorites ?? []);
      const noteFavorites = next.filter((path) => {
        const file = filesRef.current.find(
          (item) => !isDraftFileId(item.id) && relativePathOf(item) === path
        );
        if (file) return file.type === 'note';
        return legacyNotes.has(path);
      });
      commitWorkspaceMetadata({
        ...meta,
        sidebar: normalizeSidebarConfig({ ...meta.sidebar, favorites: next }),
        notes: { ...meta.notes, favorites: noteFavorites },
      });
    },
    [commitWorkspaceMetadata]
  );

  const handleToggleNoteExpanded = useCallback(
    (rel: string) => {
      const workspace = filesRef.current.find((f) => f.type === 'workspace');
      const meta = parseWorkspaceMetadata(workspace?.textContent);
      const expanded = new Set(meta.notes?.expanded ?? []);
      if (expanded.has(rel)) expanded.delete(rel);
      else expanded.add(rel);
      commitWorkspaceMetadata({
        ...meta,
        notes: { ...meta.notes, expanded: [...expanded] },
      });
    },
    [commitWorkspaceMetadata]
  );

  /** Project stored on the note itself, not inherited from a page above. */
  const directNoteProject = (
    note: WorkspaceFile,
    library: WorkspaceFile[] = filesRef.current
  ): string | null => {
    const project = note.project?.trim();
    if (!project) return null;
    return userProjects(library).some((item) => item.folder === project) ? project : null;
  };

  const placeDraftNote = (childId: string, folder: string, project?: string | null) => {
    const child = filesRef.current.find((file) => file.id === childId);
    if (!child || child.type !== 'note') return;
    const oldCompanion = companionFolderForParent(child);
    const moved = project ? { ...child, folder, project } : { ...child, folder };
    const newCompanion = companionFolderForParent(moved);
    commitFiles((prev) =>
      prev.map((file) => {
        if (file.id === childId) return moved;
        if (
          isDraftFileId(file.id) &&
          (file.folder === oldCompanion || file.folder.startsWith(`${oldCompanion}/`))
        ) {
          return { ...file, folder: `${newCompanion}${file.folder.slice(oldCompanion.length)}` };
        }
        return file;
      })
    );
  };

  const handleNestNote = async (childId: string, parentId: string | null) => {
    if (!window.polymatica) return;
    if (isDraftFileId(childId) || (parentId != null && isDraftFileId(parentId))) {
      if (!isDraftFileId(childId)) return;
      const child = filesRef.current.find((file) => file.id === childId);
      if (!child) return;
      if (!parentId) {
        placeDraftNote(childId, NOTES_FOLDER);
        const order = orderForNewSibling(
          noteSiblings(filesRef.current, NOTES_FOLDER, child.name),
          'bottom'
        );
        commitFiles((prev) =>
          prev.map((file) => (file.id === childId ? { ...file, order } : file))
        );
        return;
      }
      const parent = filesRef.current.find((file) => file.id === parentId);
      if (!parent) return;
      placeDraftNote(childId, companionFolderForParent(parent));
      ensureNoteExpanded(noteRelPath(parent));
      return;
    }
    try {
      const result = (await window.polymatica.nestNote(childId, parentId)) as {
        moved: WorkspaceFile;
        files: WorkspaceFile[];
      };
      const fromRel = relativePathOf(
        filesRef.current.find((file) => file.id === childId) ?? { folder: '', name: '' }
      );
      const files = result.files;
      const moved = result.moved;
      if (moved?.id && moved.id !== childId) {
        retargetOpenFile(childId, moved.id);
      }
      adoptDiskFilesRef.current(files);
      if (moved?.name) rewriteFavorites(fromRel, relativePathOf(moved));
      if (parentId === null && moved?.id) {
        // Un-nesting places the note after the last top-level note under Manual.
        try {
          const order = orderForNewSibling(
            noteSiblings(files, moved.folder, moved.name),
            'bottom'
          );
          const ordered = (await window.polymatica.setNoteOrder(moved.id, order)) as WorkspaceFile[];
          adoptDiskFilesRef.current(ordered);
        } catch {
          // The note already moved; applying the explicit order is best-effort.
        }
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not move that note');
    }
  };

  const handleNoteReorder = async (fileId: string, order: number) => {
    if (!window.polymatica) return;
    if (isDraftFileId(fileId)) {
      commitFiles((prev) => prev.map((file) => (file.id === fileId ? { ...file, order } : file)));
      return;
    }
    const next = (await window.polymatica.setNoteOrder(fileId, order)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
  };

  const handleCreateChildNote = async (parentId: string) => {
    const parent = filesRef.current.find((f) => f.id === parentId);
    if (!parent) return;
    ensureNoteExpanded(noteRelPath(parent));
    const project = directNoteProject(parent) ?? activeLibraryProject();
    try {
      const created = await createNoteFile(companionFolderForParent(parent), project);
      openCreatedNote(created);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that subpage');
    }
  };

  const handleCreateChildPage = async (parentFileId: string, title: string): Promise<string | null> => {
    const parent = filesRef.current.find((f) => f.id === parentFileId);
    if (!parent) return null;
    const folder = companionFolderForParent(parent);
    const project = directNoteProject(parent) ?? activeLibraryProject();
    try {
      const created = await createNoteFile(folder, project, `${title}.md`);
      adoptCreatedNote(created);
      ensureNoteExpanded(noteRelPath(parent));
      revealDraftInSidebar(created);
      return created.id;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that subpage');
      return null;
    }
  };

  const handleCopyNotePath = async (rel: string) => {
    if (!window.polymatica) return;
    await window.polymatica.writeClipboard(rel);
  };

  const handleRevealFile = async (fileId: string) => {
    if (!window.polymatica) return;
    await window.polymatica.revealFile(fileId).catch(() => {});
  };

  const handleOpenNoteInSplit = (fileId: string) => {
    setLayout((prev) => {
      const next = openNoteInSplitLayout(prev, fileId);
      layoutRef.current = next;
      return next;
    });
  };

  const handleCreateFolder = async (name: string, parent = FILES_FOLDER): Promise<string | null> => {
    if (!window.polymatica) return null;
    const folder = parent || FILES_FOLDER;
    try {
      const next = (await window.polymatica.createFolder(
        name,
        folder,
        activeLibraryProject()
      )) as WorkspaceFile[];
      const created = next.find(
        (file) => file.type === 'folder' && file.folder === folder && file.name === name
      );
      adoptDiskFilesRef.current(next);
      return created?.id ?? null;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that folder');
      return null;
    }
  };

  const handleCreatePlainFile = async (
    name: string,
    parent = FILES_FOLDER
  ): Promise<{ id: string; name: string } | null> => {
    if (!window.polymatica) return null;
    try {
      const created = (await window.polymatica.createPlainFile(
        name,
        parent || FILES_FOLDER,
        activeLibraryProject()
      )) as WorkspaceFile;
      let next = (await window.polymatica.listFiles()) as WorkspaceFile[];
      const cleared = await clearHomePending(next);
      if (cleared) next = cleared;
      adoptDiskFilesRef.current(next);
      setLayout((prev) => {
        const opened = openFileInLayout(prev, created.id);
        layoutRef.current = opened;
        return opened;
      });
      return { id: created.id, name: created.name };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not create that file');
      return null;
    }
  };

  const handleImport = async (
    kind: 'file' | 'folder',
    parent?: string,
    projectFolder?: string | null
  ) => {
    if (!window.polymatica) return;
    const dest =
      parent && (parent === FILES_FOLDER || parent.startsWith(`${FILES_FOLDER}/`))
        ? parent
        : FILES_FOLDER;
    try {
      const tag = projectFolder === undefined ? activeLibraryProject() : projectFolder;
      const next = (await window.polymatica.importFiles(kind, dest, tag)) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not add that');
    }
  };

  /**
   * Save a PDF from a reply's document card into the Files library.
   *
   * The card picks the destination in its own tree; this only carries the link
   * and the active project across the bridge. The main process writes the file
   * and the workspace watcher refreshes the sidebar, so no list is adopted here.
   */
  const handleDownloadDocument = async (
    document: FoundDocument,
    folder: string
  ): Promise<WorkspaceFile> => {
    if (!window.polymatica) throw new Error('Downloads need the desktop app.');
    const response = await window.polymatica.downloadDocument(
      { url: document.url, name: document.title },
      folder,
      activeLibraryProject()
    );
    if (!response.ok) throw new Error(response.error);
    return response.file;
  };

  /**
   * Open a PDF from a reply's document card in the PDF reader.
   *
   * The main process fetches the link into the OS temp folder and returns a
   * transient file entry, so the Files library and its watcher stay untouched.
   * The entry lives in this session only and is not saved with the workspace.
   */
  const handleOpenDocument = async (document: FoundDocument): Promise<void> => {
    if (!window.polymatica) throw new Error('Opening documents needs the desktop app.');
    const response = await window.polymatica.openDocument({
      url: document.url,
      name: document.title,
    });
    if (!response.ok) throw new Error(response.error);
    const opened = response.file;
    commitFiles((prev) =>
      prev.some((file) => file.id === opened.id) ? prev : [...prev, opened]
    );
    setLayout((prev) => {
      const next = openFileInLayout(prev, opened.id);
      layoutRef.current = next;
      return next;
    });
  };

  /**
   * Save a temp PDF from the reader into the Files library.
   *
   * The main process copies the open temp file, so no second download runs, and
   * the returned library entry carries the chosen folder and active project. The
   * tab is retargeted to that entry so the rest of the reader works on the copy.
   */
  const handleSaveTempDocument = async (
    tempFile: WorkspaceFile,
    folder: string
  ): Promise<WorkspaceFile> => {
    if (!window.polymatica) throw new Error('Saving needs the desktop app.');
    const response = await window.polymatica.saveOpenDocument({
      fileId: tempFile.id,
      folder,
      project: activeLibraryProject(),
    });
    if (!response.ok) throw new Error(response.error);
    const saved = response.file;
    const next = (await window.polymatica.listFiles()) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
    retargetOpenFile(tempFile.id, saved.id);
    return saved;
  };

  /** Delete a note, every note nested under it, and the subpage cards that open them. */
  const deleteNoteTree = async (target: WorkspaceFile) => {
    const library = filesRef.current;
    const doomed = collectDeletedNoteIds(library, [target.id]);
    rememberSubpageTrash(target.id, target, library);
    const saved = subpageTrashRef.current.get(target.id);
    if (saved) {
      for (const id of doomed) subpageTrashRef.current.set(id, saved);
    }
    for (const id of doomed) {
      if (isDraftFileId(id)) retiredDrafts.current.add(id);
    }
    const changed: string[] = [];
    commitFiles((prev) =>
      notesWithoutSubpageCards(
        prev.filter((file) => !doomed.has(file.id)),
        doomed,
        (id) => changed.push(id)
      )
    );
    closeTabs(doomed);
    const holds = changed.map((id) => rememberNoteWrite(id));
    const toSave = new Set(changed);
    try {
      const roots = realNoteDeleteRoots(library, doomed);
      if (roots.length > 0 && window.polymatica) {
        let listed: WorkspaceFile[] | null = null;
        for (const id of roots) {
          try {
            listed = (await window.polymatica.deleteFile(id)) as WorkspaceFile[];
          } catch {
            try {
              listed = (await window.polymatica.listFiles()) as WorkspaceFile[];
            } catch {
              listed = null;
            }
          }
        }
        if (listed) {
          const disk = listed;
          commitFiles((prev) =>
            notesWithoutSubpageCards(
              mergeDiskFiles(
                prev,
                disk,
                (fileId) => editPending(fileId) || toSave.has(fileId)
              ).filter((file) => !doomed.has(file.id) && !retiredDrafts.current.has(file.id)),
              doomed,
              (id) => toSave.add(id)
            )
          );
        }
      }
      for (const id of toSave) {
        const note = filesRef.current.find((file) => file.id === id);
        if (!note || note.type !== 'note') continue;
        if (isDraftFileId(note.id) && !noteIsWorthStoring(note)) continue;
        await persistNote(id, note);
      }
    } finally {
      for (const release of holds) release();
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!window.polymatica) return;
    const target = filesRef.current.find((file) => file.id === fileId);
    if (!target) return;
    if (target.type === 'note') {
      await deleteNoteTree(target);
      return;
    }
    if (isDraftFileId(fileId)) {
      const doomed = noteTreeIds(filesRef.current, fileId).filter((id) => isDraftFileId(id));
      if (!doomed.includes(fileId)) doomed.push(fileId);
      const drop = new Set(doomed);
      for (const id of drop) retiredDrafts.current.add(id);
      commitFiles((prev) => prev.filter((file) => !drop.has(file.id)));
      closeTabs(drop);
      return;
    }
    const remaining = files.filter((file) => file.id !== fileId);
    if (remaining.length === 0) return;
    const doomed = idsInside(files, target);
    const taggedProject = userProjects(files).find((project) => project.id === fileId);
    if (taggedProject) {
      const message = `Delete “${taggedProject.name}”? Notes, chats, and files stay in your library. Only the project is removed.`;
      if (!window.confirm(message)) return;
      const next = (await window.polymatica.deleteTaggedProject(fileId)) as WorkspaceFile[];
      adoptDiskFilesRef.current(next);
      const tabId = userProjectTabId(taggedProject.folder);
      const meta = readWorkspaceMetadata();
      if (meta) {
        const folders = userProjects(next).map((project) => project.folder);
        const prior = projectsUiConfigOf(meta, folders);
        updateProjectsConfig({
          order: prior.order.filter((item) => item !== taggedProject.folder),
          active: prior.active === taggedProject.folder ? null : prior.active,
        });
      }
      setLayout((prev) => {
        let layoutNext = prev;
        for (const id of [tabId, ...doomed]) {
          if (layoutNext.split?.tabs.includes(id)) {
            layoutNext = closeFileInLayout(layoutNext, 'split', id);
          }
          if (layoutNext.main.tabs.includes(id)) {
            layoutNext = closeFileInLayout(layoutNext, 'main', id);
          }
        }
        layoutRef.current = layoutNext;
        return layoutNext;
      });
      return;
    }
    const next = (await window.polymatica.deleteFile(fileId)) as WorkspaceFile[];
    adoptDiskFilesRef.current(next);
    const doomedSet = new Set(doomed);
    setAiSidebarPane((prev) => {
      if (!prev.tabs.some((id) => doomedSet.has(id))) return prev;
      let pane = prev;
      for (const id of doomedSet) pane = closeTabInPane(pane, id);
      aiSidebarPaneRef.current = pane;
      return pane;
    });
    setLayout((prev) => {
      let layoutNext = prev;
      for (const id of doomedSet) {
        if (layoutNext.split?.tabs.includes(id)) {
          layoutNext = closeFileInLayout(layoutNext, 'split', id);
        }
        if (layoutNext.main.tabs.includes(id)) {
          layoutNext = closeFileInLayout(layoutNext, 'main', id);
        }
      }
      return layoutNext;
    });
  };

  const handleSendMessage = async (
    chatFileId: string,
    userText: string,
    modelId: string,
    contextNoteIds: string[],
    _urlSourceChips: SourceChip[] = [],
    attachments: ChatAttachment[] = [],
    rewindBeforeMessageId?: string,
    quotes: ChatQuote[] = []
  ) => {
    if (!window.polymatica) return;
    const liveFiles = filesRef.current;
    const homeChat = chatFileId === HOME_CHAT_ID;
    const chatFile = liveFiles.find((f) => f.id === chatFileId);
    /** The mode and sources this send uses, clamped to the keys the workspace has. */
    const sendChatMode: ChatMode = homeChat ? homeChatMode : chatModeFrom(chatFile?.chatMode);
    const sendSources = effectiveDocumentSources(
      homeChat ? homeDocumentSources : documentSourcesFrom(chatFile?.documentSources),
      internetSearchAvailable
    );
    if (rewindBeforeMessageId) {
      setFiles((prev) =>
        prev.map((f) => {
          if (f.id !== chatFileId) return f;
          const thread = f.messages ?? [];
          const index = thread.findIndex((message) => message.id === rewindBeforeMessageId);
          if (index < 0) return f;
          return { ...f, messages: thread.slice(0, index) };
        })
      );
    }
    const contextSummary = contextNoteIds
      .map((id) => {
        const note = liveFiles.find((f) => f.id === id);
        if (!note?.blocks?.length) return '';
        return `${note.name}:\n${note.blocks
          .slice(0, 6)
          .map((b) => b.content)
          .join('\n')}`;
      })
      .filter(Boolean)
      .join('\n\n');
    const attachmentSummary = attachments.map((a) => `${a.kind}: ${a.name}`).join(', ');
    const layoutNow = layoutRef.current;
    const focusedPane =
      layoutNow.focused === 'split' && layoutNow.split ? layoutNow.split : layoutNow.main;
    let history = chatFile?.messages ?? [];
    if (rewindBeforeMessageId) {
      const index = history.findIndex((message) => message.id === rewindBeforeMessageId);
      if (index >= 0) history = history.slice(0, index);
    }
    const suggestableNotes = suggestableNotesForChat({
      files: liveFiles,
      messages: history,
      contextNoteIds,
      attachments,
      quotes,
      activeFileId: focusedPane.activeTabId,
    });
    const result = (await window.polymatica.chatSend({
      chatId: chatFileId,
      userText,
      modelId,
      contextSummary: [contextSummary, attachmentSummary].filter(Boolean).join('\n'),
      contextNoteIds,
      attachments,
      quotes,
      newNotePosition: readNewNotePosition(),
      rewindBeforeMessageId,
      chatMode: sendChatMode,
      documentSources: sendSources,
      suggestableNotes,
    })) as {
      files?: WorkspaceFile[];
      noteId?: string;
      suggestedNotes?: { id: string; blocks: NoteBlock[] }[];
    };
    if (result.files) adoptDiskFilesRef.current(result.files);
    const suggested = result.suggestedNotes ?? [];
    for (const note of suggested) {
      commitFiles((prev) =>
        prev.map((file) =>
          file.id === note.id
            ? { ...file, blocks: note.blocks, updatedAt: 'Just now', updatedAtMs: Date.now() }
            : file
        )
      );
    }
    let suggestedOpenId: string | null = null;
    for (const note of suggested) {
      let id = note.id;
      if (isDraftFileId(id)) {
        const current = filesRef.current.find((file) => file.id === id);
        if (current) await persistNote(id, current);
        id = draftRealId.current.get(note.id) ?? id;
      }
      suggestedOpenId = id;
    }
    if (suggestedOpenId) {
      const openId = suggestedOpenId;
      setLayout((prev) => openFileInLayout(prev, openId));
    }
    if (result.noteId) {
      setLayout((prev) => openNoteBesideLayout(prev, chatFileId, result.noteId!));
    }
  };

  const handleChangeModel = (chatFileId: string, modelId: string) => {
    if (chatFileId === HOME_CHAT_ID) {
      setHomeModelId(modelId);
      return;
    }
    setFiles((prev) =>
      prev.map((f) => (f.id === chatFileId ? { ...f, selectedModel: modelId } : f))
    );
    pushLog();
  };

  /**
   * The mode and its source checks (§3.4). Home keeps them in memory until its
   * first send creates a chat; a stored chat saves them at once, so reopening the
   * chat shows the same chip; a draft keeps them until it is written.
   */
  const persistChatMode = (chatFileId: string, mode: ChatMode, sources: DocumentSources) => {
    if (isDraftFileId(chatFileId) || !window.polymatica) return;
    void window.polymatica
      .writeChatMode(chatFileId, { chatMode: mode, documentSources: sources })
      .then((next) => adoptDiskFilesRef.current(next as WorkspaceFile[]))
      .catch(() => {
        /* The next send writes the mode again with the thread. */
      });
  };

  const handleChangeChatMode = (chatFileId: string, mode: ChatMode) => {
    const existing = filesRef.current.find((f) => f.id === chatFileId);
    const sources = documentSourcesFrom(existing?.documentSources);
    if (chatFileId === HOME_CHAT_ID) {
      setHomeChatMode(mode);
      return;
    }
    setFiles((prev) => prev.map((f) => (f.id === chatFileId ? { ...f, chatMode: mode } : f)));
    persistChatMode(chatFileId, mode, sources);
  };

  const handleChangeDocumentSources = (chatFileId: string, sources: DocumentSources) => {
    const existing = filesRef.current.find((f) => f.id === chatFileId);
    const mode = chatModeFrom(existing?.chatMode);
    if (chatFileId === HOME_CHAT_ID) {
      setHomeDocumentSources(sources);
      return;
    }
    setFiles((prev) =>
      prev.map((f) => (f.id === chatFileId ? { ...f, documentSources: sources } : f))
    );
    persistChatMode(chatFileId, mode, sources);
  };

  const handleComposeDraftChat = async (draftId: string, composed: ChatComposeDraft) => {
    if (!window.polymatica) throw new Error('Open the Polymatica window to start a chat.');
    if (!composeHasSend(composed)) {
      throw new Error('Write a message before saving the chat.');
    }
    const existing = filesRef.current.find((file) => file.id === draftId);
    if (!existing || existing.type !== 'chat') throw new Error('That chat is no longer open.');
    const project = existing.project;
    const folder = existing.folder || CHATS_FOLDER;
    const name = chatNameForFirstMessage(composed, filesRef.current, folder, existing.name, draftId);
    const created = (await window.polymatica.createFile(
      'chat',
      name,
      folder,
      project ?? null
    )) as WorkspaceFile;
    let next = (await window.polymatica.writeChat(created.id, {
      schema: CHAT_SCHEMA,
      file: created.name,
      selectedModel: composed.modelId,
      chatMode: composed.chatMode ?? 'agent',
      documentSources: composed.documentSources ?? DEFAULT_DOCUMENT_SOURCES,
      messages: [],
      ...(project ? { project } : {}),
    })) as WorkspaceFile[];
    const cleared = await clearHomePending(next);
    if (cleared) next = cleared;
    retiredDrafts.current.add(draftId);
    const stored = next.filter((file) => file.id !== draftId);
    filesRef.current = stored;
    adoptDiskFilesRef.current(stored);
    retargetOpenFile(draftId, created.id);
    setChatLaunch({
      chatId: created.id,
      text: composed.text,
      modelId: composed.modelId,
      noteIds: composed.noteIds,
      attachments: composed.attachments,
      quotes: composed.quotes,
    });
  };

  const handleBeginChatFromHome = async (draft: ChatComposeDraft) => {
    if (!window.polymatica) throw new Error('Open the Polymatica window to start a chat.');
    if (!composeHasSend(draft)) {
      throw new Error('Write a message before saving the chat.');
    }
    const count =
      filesRef.current.filter((file) => file.type === 'chat' && !isDraftFileId(file.id)).length + 1;
    const project = activeLibraryProject();
    const name = chatNameForFirstMessage(
      draft,
      filesRef.current,
      CHATS_FOLDER,
      `AI Thread ${count}.json`
    );
    const created = (await window.polymatica.createFile(
      'chat',
      name,
      CHATS_FOLDER,
      project
    )) as WorkspaceFile;
    let next = (await window.polymatica.writeChat(created.id, {
      schema: CHAT_SCHEMA,
      file: created.name,
      selectedModel: draft.modelId,
      chatMode: draft.chatMode ?? 'agent',
      documentSources: draft.documentSources ?? DEFAULT_DOCUMENT_SOURCES,
      messages: [],
      ...(project ? { project } : {}),
    })) as WorkspaceFile[];
    const cleared = await clearHomePending(next);
    if (cleared) next = cleared;
    filesRef.current = next;
    adoptDiskFilesRef.current(next);
    setChatLaunch({
      chatId: created.id,
      text: draft.text,
      modelId: draft.modelId,
      noteIds: draft.noteIds,
      attachments: draft.attachments,
      quotes: draft.quotes,
    });
    setLayout((prev) => openFileInLayout(prev, created.id));
  };

  const activeFile =
    files.find((f) => f.id === activeTabId && f.type !== 'folder') ??
    files.find((f) => f.type !== 'folder') ??
    null;
  const allNotes = files.filter((f) => f.type === 'note' && !isDraftFileId(f.id));

  const homeFile: WorkspaceFile = {
    id: HOME_CHAT_ID,
    name: 'Home',
    folder: CHATS_FOLDER,
    type: 'chat',
    extension: '.json',
    icon: '',
    updatedAt: '',
    localPath: '',
    messages: [],
    selectedModel: homeModelId,
    chatMode: homeChatMode,
    documentSources: homeDocumentSources,
  };

  const consumeLaunch = (chatId: string) => {
    if (launchOnce.current.has(chatId)) return false;
    launchOnce.current.add(chatId);
    return true;
  };

  const handleUpdateSettings = async (next: WorkspaceSettings) => {
    setSettings(next);
    if (!window.polymatica) return;
    const patch: Record<string, string | null> = {};
    for (const p of next.providers) {
      patch[p.envVar] = p.apiKey;
      if (p.endpointEnvVar && p.endpoint) patch[p.endpointEnvVar] = p.endpoint;
      if (p.deploymentEnvVar && p.deployment) patch[p.deploymentEnvVar] = p.deployment;
      if (p.apiVersionEnvVar && p.apiVersion) patch[p.apiVersionEnvVar] = p.apiVersion;
    }
    patch.ACTIVE_MODELS =
      next.activeModelIds === null ? null : next.activeModelIds.join(',');
    patch.DEFAULT_MODEL = next.defaultModelId;
    patch.BRAVE_SEARCH_API_KEY = next.searchKeys.brave.trim();
    patch.TAVILY_API_KEY = next.searchKeys.tavily.trim();
    patch.OPENALEX_API_KEY = next.searchKeys.openalex.trim();
    const result = await window.polymatica.writeEnv(patch);
    setSettings((s) => ({
      ...s,
      providers: result.providers,
      activeModelIds: result.activeModelIds,
      defaultModelId: result.defaultModelId,
    }));
    setConfiguredProviders(result.configured);
    setActiveModelIds(result.activeModelIds);
    setStoredDefaultModelId(result.defaultModelId);
  };

  const renderHome = () => (
    <AIChatScreen
      file={homeFile}
      allNotes={allNotes}
      pdfs={workspacePdfs}
      files={files}
      onDownloadDocument={handleDownloadDocument}
      onOpenDocument={handleOpenDocument}
      onCreateFolder={handleCreateFolder}
      onSendMessage={handleSendMessage}
      onChangeModel={handleChangeModel}
      onChangeChatMode={handleChangeChatMode}
      onChangeDocumentSources={handleChangeDocumentSources}
      internetSearchAvailable={internetSearchAvailable}
      onOpenSearchSettings={() => {
        setSettingsSection('search');
        setSettingsOpen(true);
      }}
      onToggleCreatedFile={() => {}}
      availableModels={availableModels}
      configuredProviders={configuredProviders}
      defaultModelId={workspaceDefaultModelId}
      onChooseModels={() => {
        setSettingsSection('models');
        setSettingsOpen(true);
      }}
      autoFocusInput
      onCompose={handleBeginChatFromHome}
    />
  );

  const renderAiSidebarChat = (paneFile: WorkspaceFile) => (
    <AIChatScreen
      placement="sidebar"
      file={paneFile}
      allNotes={allNotes}
      pdfs={workspacePdfs}
      files={files}
      onDownloadDocument={handleDownloadDocument}
      onOpenDocument={handleOpenDocument}
      onCreateFolder={handleCreateFolder}
      onSendMessage={handleSendMessage}
      onChangeModel={handleChangeModel}
      onChangeChatMode={handleChangeChatMode}
      onChangeDocumentSources={handleChangeDocumentSources}
      internetSearchAvailable={internetSearchAvailable}
      onOpenSearchSettings={() => {
        setSettingsSection('search');
        setSettingsOpen(true);
      }}
      onCompose={
        isDraftFileId(paneFile.id)
          ? (composed) => handleComposeDraftChat(paneFile.id, composed)
          : undefined
      }
      onToggleCreatedFile={(noteId) => handleOpenCreatedNoteFromChat(noteId, paneFile.id)}
      availableModels={availableModels}
      configuredProviders={configuredProviders}
      defaultModelId={workspaceDefaultModelId}
      onChooseModels={() => {
        setSettingsSection('models');
        setSettingsOpen(true);
      }}
      streamBuffer={chatStreams[paneFile.id]}
      streamStatus={chatStatuses[paneFile.id]}
      autoFocusInput={initialFocusId === paneFile.id}
      onAutoFocusInput={() =>
        setInitialFocusId((current) => (current === paneFile.id ? null : current))
      }
      launch={chatLaunch?.chatId === paneFile.id ? chatLaunch : null}
      injection={chatInjection?.chatId === paneFile.id ? chatInjection : null}
      onConsumeInjection={(token) => {
        setChatInjection((current) => (current?.token === token ? null : current));
      }}
      onConsumeLaunch={consumeLaunch}
      onLaunchSettled={() =>
        setChatLaunch((current) => (current?.chatId === paneFile.id ? null : current))
      }
      onAddChatToChat={() => handleAddChatToChat(paneFile)}
    />
  );

  const renderPaneContent = (paneFile: WorkspaceFile, paneKey: PaneKey) => {
    const viewKey = fileViewTabKey(paneKey, paneFile.id);
    if (paneFile.type === 'env' || paneFile.type === 'workspace') {
      return (
        <EnvFileEditor
          key={paneFile.id}
          file={paneFile}
          viewKey={viewKey}
          onUpdateText={handleUpdatePlainFile}
        />
      );
    }
    if (paneFile.type === 'folder') return null;
    if (paneFile.type === 'file' && paneFile.extension.toLowerCase() === '.pdf') {
      // A temp PDF is retargeted to its saved library copy after a download. A
      // stable key keeps the reader mounted, so it can report the save result.
      const pdfEditorKey = editorKeyByFile.current.get(paneFile.id) ?? paneFile.id;
      return (
        <PdfViewer
          key={pdfEditorKey}
          file={paneFile}
          viewKey={viewKey}
          files={files}
          onCreateFolder={handleCreateFolder}
          onSaveTempPdf={handleSaveTempDocument}
          onSendSelection={(text, options) => handleSendSelectionToChat(paneFile, text, options)}
          onSendPdf={(payload) => handleSendPdfToChat(paneFile, payload)}
          isFavorite={sidebarFavoritePaths(workspaceMeta).includes(relativePathOf(paneFile))}
          onToggleFavorite={() => handleToggleFavorite(relativePathOf(paneFile))}
          userName={workspaceMeta.userName ?? ''}
          onUpdateComments={handleUpdatePdfComments}
        />
      );
    }
    if (paneFile.type === 'file') {
      return (
        <ProjectFilePreview
          key={paneFile.id}
          file={paneFile}
          viewKey={viewKey}
          onAddToChat={() => handleAddFileToChat(paneFile)}
          isFavorite={sidebarFavoritePaths(workspaceMeta).includes(relativePathOf(paneFile))}
          onToggleFavorite={() => handleToggleFavorite(relativePathOf(paneFile))}
        />
      );
    }
    if (paneFile.type === 'note') {
      const noteWorkspaceMeta = parseWorkspaceMetadata(
        files.find((f) => f.type === 'workspace')?.textContent
      );
      // A note's file id changes when a draft is saved, renamed, or moved. Keep
      // the editor tied to the id it was opened under so the save does not
      // rebuild it and drop the caret mid-edit.
      const noteEditorKey = editorKeyByFile.current.get(paneFile.id) ?? paneFile.id;
      return (
        <BlockNoteEditor
          file={paneFile}
          editorKey={noteEditorKey}
          onUpdateBlocks={handleUpdateBlocks}
          onUpdateTitle={handleUpdateTitle}
          onUpdateIcon={handleUpdateIcon}
          onUpdateComments={(fileId, comments) => handleUpdateNoteMeta(fileId, { comments })}
          userName={noteWorkspaceMeta.userName ?? ''}
          onOpenLinkedFile={(targetId) => handleOpenFile(targetId)}
          onSendToChat={(text, options) => handleSendSelectionToChat(paneFile, text, options)}
          onAddNoteToChat={(payload) => handleAddNoteToChat(paneFile, payload)}
          autoFocusTitle={initialFocusId === paneFile.id}
          onAutoFocusTitle={() =>
            setInitialFocusId((current) => (current === paneFile.id ? null : current))
          }
          titleEnterFocusId={
            titleEnterFocus?.fileId === paneFile.id ? titleEnterFocus.blockId : null
          }
          onTitleEnterFocus={(fileId, blockId) => setTitleEnterFocus({ fileId, blockId })}
          onTitleEnterFocusConsumed={() => setTitleEnterFocus(null)}
          breadcrumbNotes={noteBreadcrumbs(paneFile, allNotes)}
          onOpenBreadcrumb={(id) => handleOpenFile(id)}
          isFavorite={sidebarFavoritePaths(noteWorkspaceMeta).includes(noteRelPath(paneFile))}
          onToggleFavorite={() => handleToggleFavorite(noteRelPath(paneFile))}
          onUpdateCover={(cover) => handleUpdateNoteMeta(paneFile.id, { cover })}
          onCreateChildPage={handleCreateChildPage}
          vaultNotes={allNotes}
        />
      );
    }
    return (
      <AIChatScreen
        file={paneFile}
        allNotes={allNotes}
        pdfs={workspacePdfs}
        files={files}
        onDownloadDocument={handleDownloadDocument}
        onOpenDocument={handleOpenDocument}
        onCreateFolder={handleCreateFolder}
        onSendMessage={handleSendMessage}
        onChangeModel={handleChangeModel}
        onChangeChatMode={handleChangeChatMode}
        onChangeDocumentSources={handleChangeDocumentSources}
        internetSearchAvailable={internetSearchAvailable}
        onOpenSearchSettings={() => {
          setSettingsSection('search');
          setSettingsOpen(true);
        }}
        onCompose={
          isDraftFileId(paneFile.id)
            ? (composed) => handleComposeDraftChat(paneFile.id, composed)
            : undefined
        }
        onToggleCreatedFile={(noteId) =>
          handleOpenCreatedNoteFromChat(noteId, paneFile.id)
        }
        openBesideNoteId={noteBesideChat(layout, paneFile.id, files)}
        availableModels={availableModels}
        configuredProviders={configuredProviders}
        defaultModelId={workspaceDefaultModelId}
        onChooseModels={() => {
          setSettingsSection('models');
          setSettingsOpen(true);
        }}
        streamBuffer={chatStreams[paneFile.id]}
        streamStatus={chatStatuses[paneFile.id]}
        autoFocusInput={initialFocusId === paneFile.id}
        onAutoFocusInput={() =>
          setInitialFocusId((current) => (current === paneFile.id ? null : current))
        }
        launch={chatLaunch?.chatId === paneFile.id ? chatLaunch : null}
        injection={chatInjection?.chatId === paneFile.id ? chatInjection : null}
        onConsumeInjection={(token) => {
          setChatInjection((current) => (current?.token === token ? null : current));
        }}
        onConsumeLaunch={consumeLaunch}
        onLaunchSettled={() =>
          setChatLaunch((current) => (current?.chatId === paneFile.id ? null : current))
        }
        onAddChatToChat={() => handleAddChatToChat(paneFile)}
        isFavorite={sidebarFavoritePaths(workspaceMeta).includes(relativePathOf(paneFile))}
        onToggleFavorite={() => handleToggleFavorite(relativePathOf(paneFile))}
      />
    );
  };

  const selectPaneTab = (paneKey: PaneKey, tabId: string) => {
    if (suppressTabClickRef.current) return;
    setLayout((prev) => {
      if (paneKey === 'split' && prev.split?.tabs.includes(tabId)) {
        return { ...prev, split: { ...prev.split, activeTabId: tabId }, focused: 'split' };
      }
      if (paneKey === 'main' && prev.main.tabs.includes(tabId)) {
        return { ...prev, main: { ...prev.main, activeTabId: tabId }, focused: 'main' };
      }
      return prev;
    });
  };

  const applyTabDrop = (drag: TabDrag, drop: TabDropTarget) => {
    setLayout((prev) => {
      if (drop.type === 'split') return splitOffTab(prev, drag.fileId);
      if (drop.type === 'pane') {
        const target = drop.pane === 'split' ? prev.split : prev.main;
        if (!target) return prev;
        return moveTabInLayout(prev, drag.fileId, drag.fromPane, drop.pane, target.tabs.length);
      }
      return moveTabInLayout(prev, drag.fileId, drag.fromPane, drop.pane, drop.index);
    });
  };

  const clearTabDrag = () => {
    stopTabPointerRef.current?.();
    tabDragRef.current = null;
    tabDropRef.current = null;
    document.body.style.cursor = '';
    setTabDrag(null);
    setTabDrop(null);
  };

  const onTabDragStart = (
    event: React.DragEvent<HTMLElement>,
    paneKey: PaneKey,
    fileId: string,
    fromIndex: number
  ) => {
    const origin = document.elementFromPoint(event.clientX, event.clientY);
    if (origin?.closest('[data-tab-close]')) {
      event.preventDefault();
      return;
    }
    const pane = paneKey === 'split' ? layout.split : layout.main;
    const tabCanDrag = Boolean(layout.split) || (pane?.tabs.length ?? 0) > 1;
    if (!tabCanDrag) {
      event.preventDefault();
      return;
    }

    clearTabDrag();
    const drag: TabDrag = { fileId, fromPane: paneKey, fromIndex };
    tabDragRef.current = drag;
    setTabDrag(drag);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `polymatica-tab:${fileId}`);
    event.dataTransfer.setDragImage(event.currentTarget, 24, 16);
    document.body.style.cursor = 'grabbing';

    const onOver = (ev: DragEvent) => {
      const current = tabDragRef.current;
      if (!current) return;
      const next = locateTabDrop(ev.clientX, ev.clientY, current, ev.target);
      if (next) {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      }
      if (sameTabDrop(tabDropRef.current, next)) return;
      tabDropRef.current = next;
      setTabDrop(next);
    };
    const onDrop = (ev: DragEvent) => {
      const current = tabDragRef.current;
      const drop = current ? locateTabDrop(ev.clientX, ev.clientY, current, ev.target) : null;
      if (!current || !drop) return;
      ev.preventDefault();
      suppressTabClickRef.current = true;
      window.setTimeout(() => {
        suppressTabClickRef.current = false;
      }, 0);
      applyTabDrop(current, drop);
      clearTabDrag();
    };
    const detach = () => {
      window.removeEventListener('dragover', onOver, true);
      window.removeEventListener('drop', onDrop, true);
      if (stopTabPointerRef.current === detach) stopTabPointerRef.current = null;
    };
    stopTabPointerRef.current = detach;
    window.addEventListener('dragover', onOver, true);
    window.addEventListener('drop', onDrop, true);
  };

  const renderHistoryNav = (paneKey: PaneKey) => {
    const pane = paneKey === 'split' ? layout.split : layout.main;
    if (!pane) return null;
    const index = Math.max(0, pane.tabs.indexOf(pane.activeTabId));
    const canGoBack = index > 0;
    const canGoForward = index < pane.tabs.length - 1;
    const side = layout.split ? (paneKey === 'split' ? 'right pane' : 'left pane') : '';

    return (
      <div className="flex shrink-0 items-center gap-0.5 border-r border-white/40 px-2">
        <button
          onClick={() => {
            if (canGoBack) selectPaneTab(paneKey, pane.tabs[index - 1]);
          }}
          disabled={!canGoBack}
          aria-label={side ? `Previous tab in ${side}` : 'Previous Tab'}
          className={`app-no-drag p-1 rounded-md transition ${
            canGoBack
              ? 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900 cursor-pointer'
              : 'text-zinc-300 cursor-default'
          }`}
          title="Previous Tab"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            if (canGoForward) selectPaneTab(paneKey, pane.tabs[index + 1]);
          }}
          disabled={!canGoForward}
          aria-label={side ? `Next tab in ${side}` : 'Next Tab'}
          className={`app-no-drag p-1 rounded-md transition ${
            canGoForward
              ? 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900 cursor-pointer'
              : 'text-zinc-300 cursor-default'
          }`}
          title="Next Tab"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const renderTabStrip = (paneKey: PaneKey) => {
    const pane = paneKey === 'split' ? layout.split : layout.main;
    if (!pane) return null;
    const isFocused = !layout.split || layout.focused === paneKey;
    const canClose = pane.tabs.length > 0;
    const tabCanDrag = Boolean(layout.split) || pane.tabs.length > 1;
    const markerIndex =
      tabDrop?.type === 'tab' && tabDrop.pane === paneKey
        ? tabDrop.index
        : tabDrop?.type === 'pane' && tabDrop.pane === paneKey
          ? pane.tabs.length
          : null;
    const receiving =
      tabDrag != null &&
      tabDrag.fromPane !== paneKey &&
      (markerIndex != null || (tabDrop?.type === 'pane' && tabDrop.pane === paneKey));

    return (
      <div
        role="tablist"
        aria-label={
          layout.split ? (paneKey === 'split' ? 'Right pane' : 'Left pane') : 'Open tabs'
        }
        data-tab-strip={paneKey}
        data-tab-count={pane.tabs.length}
        className={`flex h-full min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto px-1 no-scrollbar ${
          receiving ? 'bg-indigo-50/90' : ''
        }`}
      >
        {pane.tabs.map((tabId, index) => {
          const active = tabId === pane.activeTabId;
          const launcher = isNewTab(tabId);
          const projectTabFolder = parseUserProjectTabId(tabId);
          const viewAllModule = parseSidebarViewAllTabId(tabId);
          const tabFile = launcher || viewAllModule
            ? undefined
            : projectTabFolder
              ? undefined
              : files.find((f) => f.id === tabId);
          const projectTab = projectTabFolder
            ? userProjects(files).find((project) => project.folder === projectTabFolder)
            : undefined;
          const ViewAllIcon = viewAllModule ? MODULE_META[viewAllModule].icon : null;
          // A file that is gone, and a project that is not in this snapshot yet,
          // both hide their tab rather than read `.type` off nothing.
          if (!tabFile && !launcher && !projectTab && !viewAllModule) return null;
          const isChat = tabFile?.type === 'chat';
          const dragging = tabDrag?.fileId === tabId && tabDrag.fromPane === paneKey;
          const showBefore = markerIndex === index;
          const showAfter = markerIndex === pane.tabs.length && index === pane.tabs.length - 1;
          return (
            <div
              key={tabId}
              role="tab"
              aria-selected={active}
              aria-grabbed={dragging}
              data-tab-id={tabId}
              data-tab-pane={paneKey}
              data-tab-index={index}
              draggable={tabCanDrag}
              title={tabCanDrag ? 'Drag to move' : undefined}
              onClick={() => selectPaneTab(paneKey, tabId)}
              onDragStart={(e) => onTabDragStart(e, paneKey, tabId, index)}
              onDragEnd={clearTabDrag}
              onMouseDown={(e) => {
                if (e.button === 1 && canClose) {
                  handleCloseTab(paneKey, tabId, e);
                }
              }}
              className={`app-no-drag group relative my-0.5 inline-flex h-8 shrink-0 min-w-[120px] max-w-[210px] items-center justify-between gap-2.5 rounded-lg px-3 text-xs transition-colors ${
                tabCanDrag ? 'cursor-grab' : 'cursor-pointer'
              } ${dragging ? 'opacity-40' : ''} ${
                showBefore
                  ? 'shadow-[inset_2px_0_0_#6366f1]'
                  : showAfter
                    ? 'shadow-[inset_-2px_0_0_#6366f1]'
                    : ''
              } ${
                active && isFocused
                  ? 'liquid-glass-control font-medium text-zinc-900'
                  : active
                    ? 'font-medium text-zinc-700 hover:bg-white/50 hover:text-zinc-900'
                    : 'text-zinc-600 hover:bg-white/50 hover:text-zinc-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {launcher ? (
                  <Plus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                ) : projectTab ? (
                  projectTab.emoji ? (
                    <span className="shrink-0 text-sm leading-none">{projectTab.emoji}</span>
                  ) : (
                    <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  )
                ) : ViewAllIcon ? (
                  <ViewAllIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                ) : tabFile && isWorkspacePdf(tabFile) ? (
                  <PdfPageIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                ) : tabFile?.icon ? (
                  <span className="shrink-0 text-sm leading-none">{tabFile.icon}</span>
                ) : isChat ? (
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <span className="truncate">
                  {launcher
                    ? 'New Tab'
                    : projectTab
                      ? projectTab.name
                      : viewAllModule
                        ? MODULE_META[viewAllModule].label
                        : tabFile!.type === 'note'
                          ? noteDisplayTitle(tabFile!)
                          : chatTabLabel(tabFile!)}
                </span>
              </div>
              {canClose && (
                <button
                  data-tab-close
                  draggable={false}
                  onClick={(e) => handleCloseTab(paneKey, tabId, e)}
                  className={`p-0.5 rounded hover:bg-white/70 hover:text-rose-600 transition cursor-pointer shrink-0 ${
                    active
                      ? 'opacity-60 group-hover:opacity-100'
                      : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Close Tab (⌘W)"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          onClick={() =>
            setLayout((prev) => {
              const next = openNewTab(prev, paneKey);
              layoutRef.current = next;
              return next;
            })
          }
          className="app-no-drag m-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/60 hover:text-zinc-800 cursor-pointer shrink-0"
          title="New Tab (⌘T)"
          aria-label="New Tab"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const workspacePdfs = files
    .filter((file) => isWorkspacePdf(file) && !isTemporaryFileId(file.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const renderLauncher = (paneKey: PaneKey, launcherId: string) => (
    <NewTabLauncher
      pdfs={workspacePdfs}
      onCreateNote={() => handleLauncherNote(paneKey, launcherId)}
      onCreateChat={() => handleLauncherChat(paneKey, launcherId)}
      onOpenPdf={(file) => handleLauncherOpenPdf(paneKey, launcherId, file.id)}
      onAddPdf={() => handleLauncherAddPdf(paneKey, launcherId)}
    />
  );

  const renderEditorGroup = (paneKey: PaneKey, file: WorkspaceFile | undefined) => {
    const pane = paneKey === 'split' ? layout.split : layout.main;
    const launcherId = pane && isNewTab(pane.activeTabId) ? pane.activeTabId : null;
    const projectTabId =
      pane && isUserProjectTab(pane.activeTabId) ? pane.activeTabId : null;
    const viewAllModuleId = pane ? parseSidebarViewAllTabId(pane.activeTabId) : null;
    const paneDrop = tabDrop?.type === 'pane' && tabDrop.pane === paneKey;
    return (
      <div
        data-pane={paneKey}
        data-tab-drop-zone={paneKey}
        className={`flex h-full min-h-0 min-w-0 flex-1 flex-col ${
          paneDrop ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-400/80' : ''
        }`}
        onMouseDown={() =>
          setLayout((prev) => (prev.focused === paneKey ? prev : { ...prev, focused: paneKey }))
        }
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {viewAllModuleId
            ? renderViewAllPane(viewAllModuleId)
            : projectTabId
              ? renderProjectPane(projectTabId)
              : file
                ? renderPaneContent(file, paneKey)
                : launcherId
                  ? renderLauncher(paneKey, launcherId)
                  : null}
        </div>
      </div>
    );
  };

  const renderProjectPane = (tabId: string) => {
    const folder = parseUserProjectTabId(tabId);
    if (!folder) return null;
    const project = userProjects(files).find((item) => item.folder === folder);
    if (!project) return null;
    return (
      <ProjectHome
        projectFolder={folder}
        project={project}
        files={files}
        sidebarConfig={workspaceMeta.sidebar}
        onOpenFile={handleOpenFile}
        onCreateNote={() => void handleCreateFile('note', undefined, undefined, folder)}
        onCreateChat={() => void handleCreateFile('chat', undefined, undefined, folder)}
        onImportFile={() => void handleImport('file', FILES_FOLDER, folder)}
        onImportFolder={() => void handleImport('folder', FILES_FOLDER, folder)}
        onRename={(name) => {
          void window.polymatica
            ?.renameTaggedProject(project.id, name)
            .then(() => window.polymatica?.listFiles())
            .then((next) => {
              if (next) adoptDiskFilesRef.current(next as WorkspaceFile[]);
            });
        }}
        onUpdateDescription={(description) => {
          void window.polymatica
            ?.updateProjectMarker(project.id, { description })
            .then((next) => adoptDiskFilesRef.current(next));
        }}
        onUpdateEmoji={(emoji) => {
          void window.polymatica
            ?.updateProjectMarker(project.id, { emoji })
            .then((next) => adoptDiskFilesRef.current(next));
        }}
        onDelete={() => void handleDeleteFile(project.id)}
      />
    );
  };

  const renderMainWorkspace = () => {
    const showHomeScreen = layout.main.tabs.length === 0 && !layout.split;
    const leftProjectTab = parseUserProjectTabId(layout.main.activeTabId);
    const leftViewAll = parseSidebarViewAllTabId(layout.main.activeTabId);
    const leftLauncherId = isNewTab(layout.main.activeTabId) ? layout.main.activeTabId : null;
    const leftFile =
      files.find((f) => f.id === layout.main.activeTabId) ??
      (showHomeScreen || leftLauncherId || leftProjectTab || leftViewAll
        ? undefined
        : activeFile);
    const rightPane = layout.split;
    const rightLauncherId =
      rightPane && isNewTab(rightPane.activeTabId) ? rightPane.activeTabId : null;
    const rightProjectTab = rightPane ? parseUserProjectTabId(rightPane.activeTabId) : null;
    const rightViewAll = rightPane
      ? parseSidebarViewAllTabId(rightPane.activeTabId)
      : null;
    const rightFile = rightPane
      ? files.find((f) => f.id === rightPane.activeTabId)
      : undefined;

    const splitOpen = Boolean(
      layout.split && (rightFile || rightLauncherId || rightProjectTab || rightViewAll)
    );
    const canSplitOff = tabDrag != null && layout.main.tabs.length > 1 && !splitOpen;
    const mainDrop = tabDrop?.type === 'pane' && tabDrop.pane === 'main';
    const leftBody = leftLauncherId
      ? renderLauncher('main', leftLauncherId)
      : leftProjectTab
        ? renderProjectPane(layout.main.activeTabId)
        : leftViewAll
          ? renderViewAllPane(leftViewAll)
          : leftFile
            ? renderPaneContent(leftFile, 'main')
            : showHomeScreen
              ? renderHome()
              : null;

    return (
      <div data-editor-surface className="relative flex min-h-0 min-w-0 flex-1">
        <div
          data-pane="main"
          data-tab-drop-zone="main"
          style={splitOpen ? { width: `${splitLeftRatio * 100}%` } : undefined}
          className={`flex h-full min-h-0 min-w-0 flex-col ${
            splitOpen ? 'border-r border-white/45' : 'flex-1'
          } ${mainDrop ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-400/80' : ''}`}
          onMouseDown={() =>
            setLayout((prev) => (prev.focused === 'main' ? prev : { ...prev, focused: 'main' }))
          }
        >
          <div className="flex min-h-0 flex-1 flex-col">{leftBody}</div>
        </div>
        {splitOpen && (
          <div
            onMouseDown={() => setIsResizingSplit(true)}
            className="w-1 shrink-0 cursor-col-resize bg-white/50 hover:bg-indigo-400/60 transition-colors"
            title="Drag to resize split"
          />
        )}
        {splitOpen && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {renderEditorGroup('split', rightFile)}
          </div>
        )}
        {canSplitOff && (
          <div
            data-tab-drop-zone="new-pane"
            style={{ width: SPLIT_EDGE_PX }}
            className={`absolute inset-y-0 right-0 z-20 flex items-center justify-center border-l ${
              tabDrop?.type === 'split'
                ? 'border-indigo-400 bg-indigo-500/20'
                : 'border-indigo-200/70 bg-indigo-500/[0.07]'
            }`}
          >
            <span className="pointer-events-none rounded-md bg-white/95 px-2 py-1 text-[11px] font-medium text-indigo-700 shadow-sm ring-1 ring-indigo-200">
              New pane
            </span>
          </div>
        )}
      </div>
    );
  };

  const handleLogout = () => {
    setProjectError(null);
    void window.polymatica?.closeProject();
  };

  // A remembered workspace opens asynchronously at launch. Keep the window on a
  // neutral surface until boot says whether a workspace is coming back, so the
  // welcome screen does not flash before the workspace that replaces it.
  if (gate === 'loading') {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-transparent">
        <div aria-hidden className="app-wallpaper" />
        <div className="app-drag-region absolute inset-x-0 top-0 z-10 h-10" />
      </div>
    );
  }

  if (gate === 'projects') {
    return (
      <WelcomeScreen
        projects={projects}
        defaultDirectory={defaultDirectory}
        error={projectError}
        onOpenProject={async (root) => {
          setProjectError(null);
          await enterProject(root);
        }}
        onCreateProject={async (name, directory) => {
          setProjectError(null);
          if (!window.polymatica) {
            throw new Error('Open the Polymatica window to choose a folder.');
          }
          await window.polymatica.createProject(name, directory);
        }}
        onPickFolder={async () => {
          setProjectError(null);
          if (!window.polymatica) {
            throw new Error('Open the Polymatica window to choose a folder.');
          }
          await window.polymatica.pickProject();
        }}
        onChooseDirectory={async () => {
          if (!window.polymatica) {
            throw new Error('Open the Polymatica window to choose a folder.');
          }
          return window.polymatica.chooseDirectory();
        }}
        onRefresh={async () => {
          if (!window.polymatica) return;
          const state = await window.polymatica.projectState();
          setProjects(state.projects);
          setDefaultDirectory(state.defaultDirectory);
        }}
        onRemoveProject={async (root) => {
          if (!window.polymatica) {
            throw new Error('Open the Polymatica window to remove a workspace from the list.');
          }
          const state = await window.polymatica.forgetProject(root);
          setProjects(state.projects);
          setDefaultDirectory(state.defaultDirectory);
        }}
      />
    );
  }

  const workspaceMeta = parseWorkspaceMetadata(
    files.find((file) => file.type === 'workspace')?.textContent
  );
  const activeWorkspace =
    workspaceMeta.workspaces.find((item) => item.id === workspaceMeta.activeId) ??
    workspaceMeta.workspaces[0];
  const taggedProjects = userProjects(files);
  const projectsUi = projectsUiConfigOf(workspaceMeta, taggedProjects.map((project) => project.folder));
  const projectFolderSet = new Set(taggedProjects.map((project) => project.folder));
  const aiSidebarHistoryChats = files
    .filter((file) => isSidebarChat(file, projectFolderSet))
    .filter((file) => matchesProjectFilter(file, projectsUi.active, files))
    .sort(compareChatsNewestFirst);
  const aiSidebarActiveFile = files.find(
    (file) => file.id === aiSidebarPane.activeTabId && file.type === 'chat'
  );

  const sidebarCommonProps = {
    files,
    activeFileId: activeTabId,
    searchQuery,
    onSearchChange: setSearchQuery,
    onOpenFile: handleOpenFile,
    onCreateFile: handleCreateFile,
    onTagFile: handleTagFile,
    onMoveFile: handleMoveFile,
    onCreateFolder: handleCreateFolder,
    onCreatePlainFile: handleCreatePlainFile,
    onImport: handleImport,
    onOpenApiKeyModal: handleOpenSettings,
    onRenameFile: handleUpdateTitle,
    onDuplicateFile: handleDuplicateFile,
    onDeleteFile: handleDeleteFile,
    onUpdateFileText: handleUpdatePlainFile,
    onCommitMetadata: commitWorkspaceMetadata,
    onUpdateSidebar: updateSidebarConfig,
    favorites: sidebarFavoritePaths(workspaceMeta),
    notesExpanded: workspaceMeta.notes?.expanded ?? [],
    onToggleFavorite: handleToggleFavorite,
    onToggleNoteExpanded: handleToggleNoteExpanded,
    onNestNote: handleNestNote,
    onNoteReorder: handleNoteReorder,
    onCreateChildNote: handleCreateChildNote,
    onCopyNotePath: handleCopyNotePath,
    onRevealFile: handleRevealFile,
    onOpenNoteInSplit: handleOpenNoteInSplit,
    modulesCollapsed,
    onModulesCollapsedChange: setModulesCollapsed,
    expandedFolders,
    onExpandedFoldersChange: setExpandedFolders,
    favoriteExpandedFolders,
    onFavoriteExpandedFoldersChange: setFavoriteExpandedFolders,
    favoriteExpandedNotes,
    onFavoriteExpandedNotesChange: setFavoriteExpandedNotes,
    activeProject: projectsUi.active,
    onOpenViewAll: handleOpenViewAll,
  };

  const renderViewAllPane = (moduleId: SidebarModule) => (
    <SidebarViewAll {...sidebarCommonProps} moduleId={moduleId} />
  );

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-transparent text-zinc-900 select-none">
      {/* The desk behind the glass (§2.4). */}
      <div aria-hidden data-app-wallpaper className="app-wallpaper" />
      {/* Window controls float at the top-left on the side bar panel's own glass
          (§2.4). With the side bar closed they sit over the canvas tab band,
          which reserves their space at its left. */}
      <header
        style={sidebarOpen ? { width: sidebarWidth } : undefined}
        className="app-drag-region absolute left-2 top-2 z-50 flex h-10 shrink-0 items-center justify-between rounded-2xl px-3"
      >
        <div className="flex items-center gap-2.5">
          {typeof window !== 'undefined' &&
          ((window as unknown as { electronAPI?: { isElectron?: boolean } }).electronAPI
            ?.isElectron ||
            navigator.userAgent.includes('Electron')) ? (
            /* Native macOS traffic lights occupy this inset area */
            <div className="w-14 shrink-0" />
          ) : (
            /* §2.4: the lights sit 14px from the panel's left edge, the same as
               their 14px top padding, so the first row reads symmetrical. */
            <div className="flex items-center gap-2 ml-0.5 mr-1">
              <span className="w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E] inline-block" />
              <span className="w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123] inline-block" />
              <span className="w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29] inline-block" />
            </div>
          )}

          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className={`app-no-drag p-1 rounded-md text-xs transition cursor-pointer ${
              sidebarOpen
                ? 'text-zinc-700 hover:bg-white/60'
                : 'text-zinc-500 hover:bg-white/60 hover:text-zinc-800'
            }`}
            title="Toggle Sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 ml-2">
          <button
            type="button"
            onClick={() => handleCreateFile('note')}
            className="group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-white/60 hover:text-zinc-800 transition cursor-pointer"
            aria-label="New Note (⌘N)"
          >
            <SquarePen className="w-3.5 h-3.5" />
            <ShortcutTip label="New Note (⌘N)" />
          </button>
          <button
            type="button"
            onClick={() => handleCreateFile('chat')}
            className="group/tip app-no-drag relative p-1 rounded-md text-zinc-500 hover:bg-white/60 hover:text-zinc-800 transition cursor-pointer"
            aria-label="New Chat (⌘⇧N)"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <ShortcutTip label="New Chat (⌘⇧N)" />
          </button>
        </div>

        {sidebarOpen && (
          <div
            onMouseDown={handleStartResizeSidebar}
            onDoubleClick={handleResetSidebarWidth}
            title="Drag to resize sidebar (double-click to reset)"
            className="app-no-drag group/resizer absolute top-0 -right-1 bottom-0 w-2 cursor-col-resize z-30 flex justify-center"
          >
            <div
              className={`w-[2px] h-full transition-colors ${
                isResizingSidebar
                  ? 'bg-indigo-500'
                  : 'bg-transparent group-hover/resizer:bg-indigo-400/70'
              }`}
            />
          </div>
        )}
      </header>

      {/* Main Workspace Area: Unified Sidebar + Editor/Chat Body */}
      <div className="relative flex min-h-0 flex-1 gap-2 px-2 pb-2 pt-2">
        {sidebarOpen && (
          <div
            className="flex min-h-0 shrink-0 flex-col"
            style={{ width: sidebarWidth }}
          >
            <FileSidebar
              {...sidebarCommonProps}
              contentTopInset={46}
              isSettingsOpen={settingsOpen}
              onOpenSettings={handleOpenSettings}
              width={sidebarWidth}
              isResizing={isResizingSidebar}
              onResizeStart={handleStartResizeSidebar}
              onResizeReset={handleResetSidebarWidth}
              projectsOrder={projectsUi.order}
              onSelectProject={(folder) => updateProjectsConfig({ active: folder })}
              onReorderProjects={(order) => updateProjectsConfig({ order })}
              onOpenProjectTab={handleOpenProjectTab}
              onCreateProject={handleCreateProject}
              onLogout={handleLogout}
            />
          </div>
        )}

        {/* Main Content Pane. Its first row is the tab bar, inside the glass. */}
        <div className="liquid-glass-panel liquid-glass-panel--readable flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <div
            className={`liquid-glass-chrome flex h-10 shrink-0 items-stretch overflow-hidden ${
              sidebarOpen ? '' : 'pl-44'
            }`}
            onDoubleClick={handleTabBarDoubleClick}
          >
            {/* §2.4: with the side bar closed, the window controls float over this
                band's left reserve. The reserve is not a drag region and the
                draggable band starts after it, so a click on the sidebar toggle
                toggles the side bar instead of being swallowed as a window drag. */}
            <div className="app-drag-region flex min-w-0 flex-1 items-stretch">
              {layout.split ? (
                <>
                  <div
                    style={{ width: `${splitLeftRatio * 100}%` }}
                    className="flex min-w-0 items-stretch border-r border-white/45"
                  >
                    {renderHistoryNav('main')}
                    {renderTabStrip('main')}
                  </div>
                  <div
                    data-no-window-zoom
                    onMouseDown={() => setIsResizingSplit(true)}
                    className="app-no-drag w-1 shrink-0 cursor-col-resize bg-white/40 hover:bg-indigo-400/60 transition-colors"
                    title="Drag to resize split"
                  />
                  <div className="flex min-w-0 flex-1 items-stretch">
                    {renderHistoryNav('split')}
                    {renderTabStrip('split')}
                  </div>
                </>
              ) : (
                <>
                  {renderHistoryNav('main')}
                  {renderTabStrip('main')}
                  <div className="app-no-drag flex shrink-0 items-center px-1.5">
                    <button
                      type="button"
                      onClick={() => setLayout((prev) => splitEditorLayout(prev))}
                      aria-label="Split Editor"
                      title="Split Editor (⌘\)"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/60 hover:text-zinc-800"
                    >
                      <Columns2 className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleToggleAiSidebar}
              className={`app-no-drag m-0.5 mr-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition ${
                aiSidebarOpen
                  ? 'liquid-glass-control text-zinc-800'
                  : 'text-zinc-500 hover:bg-white/60 hover:text-zinc-800'
              }`}
              title="Toggle AI sidebar"
              aria-label="Toggle AI sidebar"
              aria-pressed={aiSidebarOpen}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{renderMainWorkspace()}</div>
        </div>

        {aiSidebarOpen && (
          <div className="flex min-h-0 shrink-0 flex-col" style={{ width: aiSidebarWidth }}>
            <AiSidebar
              width={aiSidebarWidth}
              isResizing={isResizingAiSidebar}
              onResizeStart={handleStartResizeAiSidebar}
              onResizeReset={handleResetAiSidebarWidth}
              onChromeDoubleClick={handleTabBarDoubleClick}
              pane={aiSidebarPane}
              files={files}
              historyChats={aiSidebarHistoryChats}
              onSelectTab={(tabId) =>
                setAiSidebarPane((prev) => {
                  const next = { ...prev, activeTabId: tabId };
                  aiSidebarPaneRef.current = next;
                  return next;
                })
              }
              onCloseTab={closeAiSidebarTab}
              onNewTab={() => openNewAiSidebarChat()}
              onOpenHistoryChat={openHistoryChatInAiSidebar}
              onFocusScopeChange={handleAiSidebarFocusScope}
            >
              {aiSidebarActiveFile ? renderAiSidebarChat(aiSidebarActiveFile) : null}
            </AiSidebar>
          </div>
        )}
      </div>

      {settingsOpen && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          section={settingsSection}
          onSectionChange={setSettingsSection}
          workspaceName={activeWorkspace.name}
          workspaceEmoji={activeWorkspace.emoji}
          userName={workspaceMeta.userName ?? ''}
          onUpdateWorkspace={updateActiveWorkspace}
          onUpdateUserName={updateUserName}
          onCloseSettings={() => setSettingsOpen(false)}
        />
      )}

    </div>
  );
}
export default App;
