import type { FoundDocument } from './documents';

export type BlockType =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'paragraph'
  | 'bullet'
  | 'numbered'
  | 'todo'
  | 'toggle'
  | 'quote'
  | 'callout'
  | 'code'
  | 'divider'
  | 'image'
  | 'file'
  | 'bookmark'
  | 'table'
  | 'columnList'
  | 'column'
  | 'referencesTable'
  | 'pageLink'
  | 'page';

export type SourceKind = 'local' | 'url' | 'web';

export interface NoteBlock {
  id: string;
  type: BlockType;
  content: string;
  checked?: boolean;
  language?: string;
  calloutIcon?: string;
  records?: ReferenceRecord[];
  linkKind?: 'note' | 'chat' | 'file';
  linkTargetId?: string;
  /** Nested blocks (lists, toggles, columns). */
  children?: NoteBlock[];
  /** Toggle list expanded state. */
  toggleOpen?: boolean;
  /** Block background / text tint token. */
  color?: string;
  /** Workspace-relative asset path or URL for image/file blocks. */
  assetPath?: string;
  /** Display width in pixels for image blocks. */
  imageWidth?: number;
  /** Horizontal alignment for image blocks. */
  imageAlign?: 'left' | 'center' | 'full';
  /** Simple table cells row-major. */
  tableCells?: string[][];
  /** Column width fraction for column blocks. */
  widthFraction?: number;
  /** 1-based index for numbered list items. */
  listIndex?: number;
  /** Nesting depth for flat block lists (0 = root). */
  depth?: number;
}

/** Where a note comment is anchored in the note body. */
export interface CommentAnchor {
  /** The highlighted text. */
  quote: string;
  /** Zero-based occurrence of `quote` in the note body, used to tell duplicates apart. */
  occurrence: number;
  /** Index of the text block in the note’s flat block list. */
  blockIndex: number;
  /** Character offset of the quote inside that block. */
  start: number;
}

/** One comment on a passage in a note. */
export interface NoteComment extends CommentAnchor {
  id: string;
  author: string;
  text: string;
  /** Milliseconds since epoch. */
  createdAt: number;
  resolved?: boolean;
  reactions?: string[];
}

/** Where a PDF comment is anchored on a page. */
export interface PdfCommentAnchor {
  /** One-based page number. */
  page: number;
  /** The highlighted text. */
  quote: string;
  /** Zero-based occurrence of `quote` on that page, used to tell duplicates apart. */
  occurrence: number;
  /** Character offset of the quote in the page’s text. */
  start: number;
}

/** One comment on a passage in a PDF page. */
export interface PdfComment extends PdfCommentAnchor {
  id: string;
  author: string;
  text: string;
  /** Milliseconds since epoch. */
  createdAt: number;
  resolved?: boolean;
  reactions?: string[];
}

/**
 * What a chat does with the prompt. Agent is the default: the model answers and
 * may call its tools. Document Search searches the chosen sources first, and the
 * model then answers from what that one search returned.
 */
export type ChatMode = 'agent' | 'document-search';

/** Shift+Tab walks this list. */
export const CHAT_MODES: ChatMode[] = ['agent', 'document-search'];

export function nextChatMode(mode: ChatMode): ChatMode {
  const index = CHAT_MODES.indexOf(mode);
  return CHAT_MODES[(index + 1) % CHAT_MODES.length];
}

/** A chat file with no mode, or one this version does not know, is an Agent chat. */
export function chatModeFrom(value: unknown): ChatMode {
  return value === 'document-search' ? 'document-search' : 'agent';
}

/** Which repositories a Document Search prompt searches. */
export interface DocumentSources {
  /** Internet Archive. Needs no key. */
  internetArchive: boolean;
  /** Open-access papers, by OpenAlex. Needs no key. */
  scientificPapers: boolean;
  /** Brave or Tavily, whichever the workspace has a key for. */
  internetSearch: boolean;
}

export const DEFAULT_DOCUMENT_SOURCES: DocumentSources = {
  internetArchive: true,
  scientificPapers: true,
  internetSearch: true,
};

/** Reads the sources stored on a chat file. A missing field takes the default. */
export function documentSourcesFrom(value: unknown): DocumentSources {
  if (!value || typeof value !== 'object') return { ...DEFAULT_DOCUMENT_SOURCES };
  const raw = value as Record<string, unknown>;
  return {
    internetArchive:
      typeof raw.internetArchive === 'boolean'
        ? raw.internetArchive
        : DEFAULT_DOCUMENT_SOURCES.internetArchive,
    scientificPapers:
      typeof raw.scientificPapers === 'boolean'
        ? raw.scientificPapers
        : DEFAULT_DOCUMENT_SOURCES.scientificPapers,
    internetSearch:
      typeof raw.internetSearch === 'boolean'
        ? raw.internetSearch
        : DEFAULT_DOCUMENT_SOURCES.internetSearch,
  };
}

/**
 * The sources a send really searches. Internet Search cannot run without a Brave
 * or Tavily key, so it is off until one is set (§3.6). Scientific Papers runs
 * with no key: an OpenAlex key only raises its daily budget.
 */
export function effectiveDocumentSources(
  sources: DocumentSources,
  internetSearchAvailable: boolean
): DocumentSources {
  return {
    internetArchive: sources.internetArchive,
    scientificPapers: sources.scientificPapers,
    internetSearch: sources.internetSearch && internetSearchAvailable,
  };
}

export interface SourceChip {
  id: string;
  kind: SourceKind;
  label: string;
  url?: string;
  localFileId?: string;
}

/** Drag payload for dropping a vault note, chat, or file onto a chat. */
export const CHAT_DROP_MIME = 'application/x-polymatica-item';
export const CHAT_DROP_TEXT_PREFIX = 'polymatica-item:';

export type ChatAttachmentKind = 'note' | 'chat' | 'file';

export interface ChatAttachment {
  id: string;
  kind: ChatAttachmentKind;
  name: string;
  /** Short type label, e.g. "Note", "Chat", "PNG". */
  detail: string;
  /** Vault file id when the attachment came from the sidebar. */
  fileId?: string;
  icon?: string;
  /** Object URL for an image dropped from the computer. */
  previewUrl?: string;
}

/** A passage pinned to a prompt. The model receives it as labeled context. */
export interface ChatQuote {
  id: string;
  text: string;
  sourceName: string;
  fileId?: string;
  /** Document text represented by an attachment chip, not a quote card. */
  fileContext?: boolean;
  /** Highlight shown as an @ pill instead of a quote card. */
  mention?: boolean;
  /** 1-based line in the note body, or on the PDF page. */
  startLine?: number;
  endLine?: number;
  /** PDF page the highlight starts on. */
  page?: number;
  /** PDF page the highlight ends on, when it crosses a page. */
  endPage?: number;
}

/** Highlighted text sent from a PDF or a note, with where it sits in the file. */
export interface ChatSelectionRef {
  text: string;
  startLine?: number;
  endLine?: number;
  page?: number;
  endPage?: number;
  /** Full note body, when the highlight comes from a note. Lines are counted in this text. */
  documentText?: string;
}

function quoteWhere(quote: ChatQuote): string {
  const where: string[] = [];
  if (quote.page) {
    where.push(
      quote.endPage && quote.endPage !== quote.page
        ? `pages ${quote.page}–${quote.endPage}`
        : `page ${quote.page}`
    );
  }
  if (quote.startLine) {
    where.push(
      quote.endLine && quote.endLine !== quote.startLine
        ? `lines ${quote.startLine}–${quote.endLine}`
        : `line ${quote.startLine}`
    );
  }
  return where.join(', ');
}

const QUOTE_TOKEN_EDGE = '\uE000';
const QUOTE_TOKEN_RE = /\uE000([^\uE000]+)\uE000/g;

/** Hidden marker that holds a quote chip inside composer text. */
export function quoteToken(id: string): string {
  return `${QUOTE_TOKEN_EDGE}${id}${QUOTE_TOKEN_EDGE}`;
}

export function composerParts(
  value: string
): Array<{ type: 'text'; text: string } | { type: 'quote'; id: string }> {
  const parts: Array<{ type: 'text'; text: string } | { type: 'quote'; id: string }> = [];
  const re = new RegExp(QUOTE_TOKEN_RE.source, 'g');
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(value))) {
    if (match.index > last) parts.push({ type: 'text', text: value.slice(last, match.index) });
    parts.push({ type: 'quote', id: match[1] });
    last = match.index + match[0].length;
  }
  if (last < value.length) parts.push({ type: 'text', text: value.slice(last) });
  return parts;
}

/** Drop a quote chip into the composer text and leave the caret after it. */
export function insertQuoteToken(
  value: string,
  id: string,
  caret: number
): { value: string; caret: number } {
  const token = quoteToken(id);
  const existing = value.indexOf(token);
  if (existing >= 0) return { value, caret: existing + token.length };
  const at = Math.max(0, Math.min(caret, value.length));
  const before = value.slice(0, at);
  const after = value.slice(at);
  const padBefore = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
  const padAfter = after.length === 0 || !/^\s/.test(after) ? ' ' : '';
  const next = before + padBefore + token + padAfter + after;
  return {
    value: next,
    caret: before.length + padBefore.length + token.length + padAfter.length,
  };
}

export function removeQuoteToken(value: string, id: string): string {
  return value.replace(quoteToken(id), '');
}

export function composerIsBlank(value: string): boolean {
  return !value.includes(QUOTE_TOKEN_EDGE) && value.trim().length === 0;
}

/** `@name:12-18` or `@name:p2:12-18`, the label on a composer mention pill. */
export function quoteMentionParts(quote: ChatQuote): { name: string; location: string } {
  const name = quote.sourceName.replace(/\.md$/i, '').trim() || 'File';
  const line =
    quote.startLine == null
      ? ''
      : quote.endLine && quote.endLine !== quote.startLine
        ? `${quote.startLine}-${quote.endLine}`
        : `${quote.startLine}`;
  let location = line;
  if (quote.page) {
    const page =
      quote.endPage && quote.endPage !== quote.page
        ? `p${quote.page}-p${quote.endPage}`
        : `p${quote.page}`;
    location = line ? `${page}:${line}` : page;
  }
  return { name, location };
}

export function quoteChipLabel(quote: ChatQuote): string {
  const { name, location } = quoteMentionParts(quote);
  return location ? `${name}:${location}` : name;
}

/** Turn inline quote markers into `@file:lines` for the model and the clipboard. */
export function expandQuoteTokens(content: string, quotes?: ChatQuote[]): string {
  const byId = new Map((quotes ?? []).map((quote) => [quote.id, quote]));
  return content.replace(new RegExp(QUOTE_TOKEN_RE.source, 'g'), (_match, id: string) => {
    const quote = byId.get(id);
    return quote ? `@${quoteChipLabel(quote)}` : '';
  });
}

/** User words plus any pinned passages, in the form the model should read. */
export function promptTextForModel(content: string, quotes?: ChatQuote[]): string {
  const blocks = (quotes ?? [])
    .map((quote) => {
      const body = quote.text.trim();
      if (!body) return '';
      if (quote.fileContext) return body;
      const source = quote.sourceName.trim() || 'a document';
      const where = quoteWhere(quote);
      if (!where) return `Quoted from ${source}:\n${body}`;
      const scope = quote.page || !quote.startLine ? '' : ' of the note';
      return `Quoted from ${source}, ${where}${scope}:\n${body}`;
    })
    .filter(Boolean);
  const question = expandQuoteTokens(content, quotes).trim();
  if (blocks.length === 0) return question;
  if (!question) return blocks.join('\n\n');
  return `${blocks.join('\n\n')}\n\n${question}`;
}

export interface ChatDropPayload {
  id: string;
  kind: ChatAttachmentKind;
  name: string;
  icon?: string;
}

export function attachmentDetail(kind: ChatAttachmentKind, name: string): string {
  if (kind === 'note') return 'Note';
  if (kind === 'chat') return 'Chat';
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1) : '';
  if (!ext || ext.length > 8) return 'File';
  return ext.toUpperCase();
}

export function serializeChatDrop(item: ChatDropPayload): string {
  return JSON.stringify(item);
}

export function parseChatDropPayload(raw: string): ChatDropPayload | null {
  const json = raw.startsWith(CHAT_DROP_TEXT_PREFIX)
    ? raw.slice(CHAT_DROP_TEXT_PREFIX.length)
    : raw;
  try {
    const data = JSON.parse(json) as Partial<ChatDropPayload>;
    if (data.kind !== 'note' && data.kind !== 'chat' && data.kind !== 'file') return null;
    if (typeof data.id !== 'string' || !data.id) return null;
    if (typeof data.name !== 'string' || !data.name.trim()) return null;
    return {
      id: data.id,
      kind: data.kind,
      name: data.name,
      icon: typeof data.icon === 'string' && data.icon ? data.icon : undefined,
    };
  } catch {
    return null;
  }
}

export interface ChatMessageUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  model?: string;
  tokens?: number;
  cost?: string;
  usage?: ChatMessageUsage;
  contextRefs?: string[]; // IDs of files referenced with @
  attachments?: ChatAttachment[];
  /** Passages pinned from a document. Displayed as cards, separate from content. */
  quotes?: ChatQuote[];
  sourceChips?: SourceChip[];
  createdFileId?: string;
  /** PDFs the assistant found online. Rendered as a card under the reply. */
  documents?: FoundDocument[];
}

export interface WorkspaceFile {
  id: string;
  name: string; // e.g., "Product Roadmap.md" or "Brainstorm Session.chat.json"
  /** Note title as typed. The sidebar, tab, and editor show this. The file name stays unique. */
  title?: string;
  folder: string; // e.g., "notes", "chats", "refs", ".polymatica", or a custom folder path
  type: 'note' | 'chat' | 'env' | 'workspace' | 'file' | 'folder';
  extension: string;
  icon: string;
  /** Label shown for the last write, e.g. `Today` or `Just now`. */
  updatedAt: string;
  /** Last write in milliseconds since epoch. Sorts lists chronologically. */
  updatedAtMs?: number;
  localPath: string;
  // For notes (.md)
  blocks?: NoteBlock[];
  cover?: string;
  /** Row tint in sidebar / page chrome. */
  color?: string;
  /** Sibling sort order in the Notes tree. */
  order?: number;
  /** Workspace-relative project folder, e.g. `projects/field_notes`. */
  project?: string;
  // For chats (.json)
  messages?: ChatMessage[];
  selectedModel?: string;
  /** Agent, or Document Search (§3.4). A missing field is `agent`. */
  chatMode?: ChatMode;
  /** Document Search sources saved on this chat. */
  documentSources?: DocumentSources;
  /** Comments anchored to passages in the note. */
  comments?: NoteComment[];
  /** Comments anchored to passages in a library PDF. */
  pdfComments?: PdfComment[];
  /** Plain text for .polymatica/.env and .polymatica/workspace.json */
  textContent?: string;
}

export interface FilePreview {
  kind: 'image' | 'text' | 'none';
  text?: string;
  dataUrl?: string;
  bytes: number;
}

/** One PDF from a chat's document card, queued to be saved into the library. */
export interface DocumentDownloadRequest {
  url: string;
  /** Card title. The main process turns it into a file name. */
  name?: string;
}

/** Reply to one download. A failure carries a sentence the card can show. */
export type DocumentDownloadResponse =
  | { ok: true; file: WorkspaceFile }
  | { ok: false; error: string };

/** One PDF from a chat's document card, opened in the reader from a temp folder. */
export interface DocumentOpenRequest {
  url: string;
  /** Card title. The main process turns it into a file name. */
  name?: string;
}

/** The transient file entry the reader opens. It is not written to the library. */
export type DocumentOpenResponse =
  | { ok: true; file: WorkspaceFile }
  | { ok: false; error: string };

/** One temp PDF from the reader, queued to be saved into the library. */
export interface DocumentSaveRequest {
  /** The `__temp__:` id of the open document. */
  fileId: string;
  /** A workspace-relative `files/…` folder. */
  folder: string;
  project?: string | null;
}

/** Reply to one temp-file save. */
export type DocumentSaveResponse =
  | { ok: true; file: WorkspaceFile }
  | { ok: false; error: string };

export const POLYMATICA_FOLDER = '.polymatica';
/** Metadata folder used before the Polymatica rename. Read once, then moved into POLYMATICA_FOLDER. */
export const LEGACY_POLYMATICA_FOLDER = '.daedalus';
export const NOTES_FOLDER = 'notes';
export const CHATS_FOLDER = 'chats';
export const REFS_FOLDER = 'refs';
/** User folders and imported files. Notes and chats stay in their own folders. */
export const FILES_FOLDER = 'files';
/** Tag map for the Files library, stored at `.polymatica/files.json`. */
export const FILES_INDEX = 'files.json';
export const FILES_INDEX_SCHEMA = 'polymatica.files.v1';
/** Comment map for library PDFs, stored at `.polymatica/pdf-comments.json`. */
export const PDF_COMMENTS_INDEX = 'pdf-comments.json';
export const PDF_COMMENTS_INDEX_SCHEMA = 'polymatica.pdfComments.v1';
/** Every user project lives under this folder, as `projects/<slug>`. */
export const PROJECTS_FOLDER = 'projects';

/** Tab id prefix for an in-workspace project home tab (`project:projects/<slug>`). */
export const USER_PROJECT_TAB_PREFIX = 'project:';

export function userProjectTabId(projectFolder: string): string {
  return `${USER_PROJECT_TAB_PREFIX}${projectFolder}`;
}

export function isUserProjectTab(tabId: string | null | undefined): boolean {
  return (
    typeof tabId === 'string' &&
    tabId.startsWith(USER_PROJECT_TAB_PREFIX) &&
    tabId.length > USER_PROJECT_TAB_PREFIX.length
  );
}

export function parseUserProjectTabId(tabId: string): string | null {
  if (!isUserProjectTab(tabId)) return null;
  return tabId.slice(USER_PROJECT_TAB_PREFIX.length);
}

/** Hidden marker inside a user project folder. Its `name` is the label shown in the sidebar. */
export const PROJECT_MARKER = '.project.json';
export const PROJECT_MARKER_SCHEMA = 'polymatica.project.v1';

/** In-memory note or chat. It is not a file until the user writes or sends. */
export const DRAFT_FILE_PREFIX = '__draft__:';

/** A PDF opened from a chat card out of the temp folder. It is not in the workspace. */
export const TEMP_FILE_PREFIX = '__temp__:';

export function isDraftFileId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(DRAFT_FILE_PREFIX);
}

export function isTemporaryFileId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(TEMP_FILE_PREFIX);
}

/** Stable id for a workspace-relative path. Slashes become hyphens. */
export function fileIdForRelative(rel: string): string {
  return (
    'file-' +
    rel
      .replace(/^\.\//, '')
      .replace(/\\/g, '/')
      .replace(/\//g, '-')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
  );
}

export function relativePathOf(file: { folder: string; name: string }): string {
  return file.folder ? `${file.folder}/${file.name}` : file.name;
}

/** A path inside the Files library, such as `files/papers/notes.pdf`. */
export function isLibraryRel(rel: string): boolean {
  const normalized = rel.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  return normalized === FILES_FOLDER || normalized.startsWith(`${FILES_FOLDER}/`);
}

/** Old id → new id after a folder path changes. Includes the folder itself. */
export function idsAfterFolderRename(
  files: Array<{ id: string; folder: string; name: string }>,
  fromFolder: string,
  toFolder: string
): Array<[string, string]> {
  if (!fromFolder || fromFolder === toFolder) return [];
  const pairs: Array<[string, string]> = [];
  for (const file of files) {
    const rel = relativePathOf(file);
    if (rel !== fromFolder && !rel.startsWith(`${fromFolder}/`)) continue;
    const nextRel = toFolder + rel.slice(fromFolder.length);
    const nextId = fileIdForRelative(nextRel);
    if (nextId !== file.id) pairs.push([file.id, nextId]);
  }
  return pairs;
}

export interface ProjectMarkerData {
  schema: string;
  name: string;
  emoji?: string;
  description?: string;
}

export interface UserProject {
  id: string;
  /** Label shown in the sidebar, such as "New project". */
  name: string;
  /** Workspace-relative folder, such as "projects/new_project". */
  folder: string;
  emoji?: string;
  description?: string;
}

/** A project label, or null when it cannot be used. */
export function sanitizeProjectName(raw: string): string | null {
  const name = raw.replace(/[\\/]/g, '').trim();
  if (!name || name === '.' || name === '..' || name.startsWith('.')) return null;
  return name;
}

/** Folder slug for a project label. "New project" becomes "new_project". */
export function projectSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'project';
}

export function parseProjectMarker(raw: string | undefined): Partial<ProjectMarkerData> {
  if (!raw?.trim()) return {};
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<ProjectMarkerData> = {};
    if (typeof data.schema === 'string') out.schema = data.schema;
    if (typeof data.name === 'string' && data.name.trim()) out.name = data.name.trim();
    if (typeof data.emoji === 'string' && data.emoji.trim()) out.emoji = data.emoji.trim();
    if (typeof data.description === 'string') out.description = data.description;
    return out;
  } catch {
    return {};
  }
}

function projectDisplayName(marker: WorkspaceFile, slug: string): string {
  const data = parseProjectMarker(marker.textContent);
  if (data.name) return data.name;
  return slug;
}

/** Folders under `projects/` that contain the project marker. */
export function userProjects(files: WorkspaceFile[]): UserProject[] {
  const folders = new Map(
    files
      .filter((file) => file.type === 'folder' && file.folder === PROJECTS_FOLDER)
      .map((file) => [file.name, file])
  );
  const projects: UserProject[] = [];
  for (const file of files) {
    if (file.name !== PROJECT_MARKER) continue;
    const parts = file.folder.split('/');
    if (parts.length !== 2 || parts[0] !== PROJECTS_FOLDER || !parts[1]) continue;
    const folder = folders.get(parts[1]);
    if (!folder) continue;
    const marker = parseProjectMarker(file.textContent);
    projects.push({
      id: folder.id,
      name: projectDisplayName(file, parts[1]),
      folder: file.folder,
      emoji: marker.emoji,
      description: marker.description,
    });
  }
  projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return projects;
}

/** Project folder that contains this file, such as `projects/new_project`. */
export function containingProject(
  file: WorkspaceFile,
  projectFolders: ReadonlySet<string>
): string | null {
  if (!file.folder) return null;
  let match: string | null = null;
  for (const folder of projectFolders) {
    if (file.folder !== folder && !file.folder.startsWith(`${folder}/`)) continue;
    if (!match || folder.length > match.length) match = folder;
  }
  return match;
}

/** Where a file goes when it is removed from a project. */
export function defaultFolderFor(file: WorkspaceFile): string {
  if (file.type === 'note') return NOTES_FOLDER;
  if (file.type === 'chat') return CHATS_FOLDER;
  if (file.extension === '.bib') return REFS_FOLDER;
  return '';
}

/** Notes, chats, and Files-library items can belong to a project. Workspace metadata cannot. */
export function canTagToProject(file: WorkspaceFile): boolean {
  if (file.type === 'env' || file.type === 'workspace') return false;
  if (!file.name || file.name.startsWith('.')) return false;
  const rel = relativePathOf(file);
  if (file.type === 'folder') return rel.startsWith(`${FILES_FOLDER}/`);
  const top = file.folder ? file.folder.split('/')[0] : '';
  if (top === POLYMATICA_FOLDER || top === PROJECTS_FOLDER) return false;
  return true;
}

/** Notes listed in the sidebar Notes module (under `notes/` or legacy workspace root). */
export function isSidebarNote(
  file: WorkspaceFile,
  _projectFolders: ReadonlySet<string> = new Set()
): boolean {
  void _projectFolders;
  if (file.type !== 'note' || file.name.startsWith('.')) return false;
  const folder = file.folder.replace(/\\/g, '/');
  if (folder === POLYMATICA_FOLDER || folder.startsWith(`${POLYMATICA_FOLDER}/`)) return false;
  if (folder.includes('/_assets') || folder.endsWith('_assets')) return false;
  if (folder === NOTES_FOLDER || folder.startsWith(`${NOTES_FOLDER}/`)) return true;
  if (folder === '' && file.name.toLowerCase().endsWith('.md')) return true;
  return false;
}

/** Chats listed in the sidebar Chat module (under `chats/` or legacy workspace root). */
export function isSidebarChat(
  file: WorkspaceFile,
  _projectFolders: ReadonlySet<string> = new Set()
): boolean {
  void _projectFolders;
  if (file.type !== 'chat' || file.name.startsWith('.')) return false;
  // A chat that has not been sent yet has no file on disk, so it has no row.
  if (isDraftFileId(file.id)) return false;
  return file.folder === CHATS_FOLDER || file.folder === '';
}

/**
 * Chat list order: newest first, by the chat file's last write. A file with no
 * timestamp sorts last, and the name breaks a tie so the order stays stable.
 */
export function compareChatsNewestFirst(a: WorkspaceFile, b: WorkspaceFile): number {
  const delta = (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
  if (delta !== 0) return delta;
  return sidebarChatLabel(a).localeCompare(sidebarChatLabel(b));
}

function companionDirFromNoteRel(noteRel: string): string {
  const normalized = noteRel.replace(/\\/g, '/');
  if (!normalized.toLowerCase().endsWith('.md')) return '';
  return normalized.slice(0, -3);
}

/** Notes module filter: own project, or an ancestor when a descendant in that project needs a path. */
export function noteMatchesProjectFilter(
  file: WorkspaceFile,
  activeProject: string,
  notes: WorkspaceFile[]
): boolean {
  if (file.type !== 'note') return false;
  if (file.project === activeProject) return true;
  const anchor = companionDirFromNoteRel(relativePathOf(file));
  if (!anchor) return false;
  const prefix = `${anchor}/`;
  return notes.some(
    (note) =>
      note.type === 'note' &&
      note.project === activeProject &&
      relativePathOf(note).startsWith(prefix)
  );
}

/** Files library row in a project: own tag, or folder that contains a tagged descendant. */
export function libraryFileMatchesProject(
  file: WorkspaceFile,
  activeProject: string,
  files: WorkspaceFile[]
): boolean {
  if (file.project === activeProject) return true;
  if (file.type !== 'folder') return false;
  const prefix = relativePathOf(file);
  return files.some((child) => {
    if (child.project !== activeProject) return false;
    const childRel = relativePathOf(child);
    return childRel.startsWith(`${prefix}/`);
  });
}

export function matchesProjectFilter(
  file: WorkspaceFile,
  activeProject: string | null,
  notes: WorkspaceFile[]
): boolean {
  if (activeProject === null) return true;
  if (file.type === 'note') return noteMatchesProjectFilter(file, activeProject, notes);
  if (file.type === 'chat') return file.project === activeProject;
  return file.project === activeProject;
}

/** Label used for a chat in the sidebar and in chat history. */
export function sidebarChatLabel(file: WorkspaceFile): string {
  return file.name.replace(/\.(md|json)$/, '');
}

export interface ReferenceRecord {
  id: string;
  claim: string;
  url: string;
  paper_title: string;
  authors: string;
  year: string;
  doi?: string;
  venue?: string;
  quote?: string;
  tags: string[];
  lit_review_note_id?: string;
  created_at: string;
}

export interface AccountWorkspace {
  id: string;
  name: string;
  emoji?: string;
  initial?: string;
  markClass?: string;
  guest?: boolean;
}

export const DEFAULT_SIDEBAR_MODULE_ORDER = ['favorites', 'notes', 'chat', 'files'] as const;

export type SidebarModuleId = (typeof DEFAULT_SIDEBAR_MODULE_ORDER)[number];

export const SIDEBAR_MODULE_SORTS = ['manual', 'lastEdited'] as const;
export type SidebarModuleSort = (typeof SIDEBAR_MODULE_SORTS)[number];

export const SIDEBAR_SHOW_OPTIONS = [5, 10, 15, 20, 50, 100] as const;
export type SidebarShowOption = (typeof SIDEBAR_SHOW_OPTIONS)[number];

export interface SidebarModuleOptions {
  sort: SidebarModuleSort;
  show: SidebarShowOption;
}

export type SidebarModuleOptionsMap = Partial<Record<SidebarModuleId, SidebarModuleOptions>>;
export type SidebarManualOrder = Partial<Record<SidebarModuleId, string[]>>;

export const DEFAULT_SIDEBAR_MODULE_OPTIONS: SidebarModuleOptions = {
  sort: 'lastEdited',
  show: 10,
};

export function isSidebarModuleSort(value: unknown): value is SidebarModuleSort {
  return (
    typeof value === 'string' &&
    (SIDEBAR_MODULE_SORTS as readonly string[]).includes(value)
  );
}

export function isSidebarShowOption(value: unknown): value is SidebarShowOption {
  return (
    typeof value === 'number' &&
    (SIDEBAR_SHOW_OPTIONS as readonly number[]).includes(value)
  );
}

/** Sidebar layout stored in `.polymatica/workspace.json`. */
export interface SidebarConfig {
  moduleOrder: SidebarModuleId[];
  /** Workspace-relative paths of favorite notes, chats, files, and folders. */
  favorites?: string[];
  /** Sort and Show choices, keyed by module. A missing entry uses the defaults. */
  moduleOptions?: SidebarModuleOptionsMap;
  /** Manual row order, keyed by module, for modules that do not store order elsewhere. */
  manualOrder?: SidebarManualOrder;
}

export interface NotesUiConfig {
  /** Workspace-relative paths of favorited notes, e.g. `notes/Welcome.md`. */
  favorites?: string[];
  /** Companion dirs or note paths kept expanded in the Notes module. */
  expanded?: string[];
}

export interface ProjectsUiConfig {
  /** Selected project folder, e.g. `projects/lit_review`. Null means **All**. */
  active: string | null;
  /** Project folder paths in switcher order. */
  order: string[];
}

/** A New Tab launcher in a saved workstation pane. It is not a file. */
export const WORKSTATION_LAUNCHER = '__launcher__';

export const SIDEBAR_WIDTH_DEFAULT = 240;
export const SIDEBAR_WIDTH_MIN = 200;
export const SIDEBAR_WIDTH_MAX = 440;
export const AI_SIDEBAR_WIDTH_DEFAULT = 380;
export const AI_SIDEBAR_WIDTH_MIN = 300;
export const AI_SIDEBAR_WIDTH_MAX = 520;
export const SPLIT_RATIO_DEFAULT = 0.52;
export const SPLIT_RATIO_MIN = 0.28;
export const SPLIT_RATIO_MAX = 0.72;

/** One editor pane, stored by path so it still resolves after a restart. */
export interface WorkstationPaneState {
  /**
   * Workspace-relative file paths, `project:<folder>` home tabs, `view:<module>`
   * view-all tabs, or `__launcher__`. Order is the tab strip order.
   */
  tabs: string[];
  activeIndex: number;
}

/**
 * Workstation session stored in `.polymatica/workspace.json`.
 * Written when the workspace closes or another one opens, and restored on the next open.
 */
export interface WorkstationState {
  sidebarOpen: boolean;
  sidebarWidth: number;
  splitRatio: number;
  focused: 'main' | 'split';
  main: WorkstationPaneState;
  split: WorkstationPaneState | null;
  modulesCollapsed?: Partial<Record<SidebarModuleId, boolean>>;
  /** Sidebar folder paths left expanded, such as `files/papers`. */
  expandedFolders?: string[];
  /** Right-hand AI chat panel beside the canvas. Absent means closed. */
  aiSidebarOpen?: boolean;
  aiSidebarWidth?: number;
  /** Chat tabs open in the AI sidebar. Omitted when empty. */
  aiSidebar?: WorkstationPaneState;
}

/** Schema ids written by the current app. Readers also accept the legacy `daedalus.*` ids. */
export const WORKSPACE_SCHEMA = 'polymatica.workspace.v1';
export const LEGACY_WORKSPACE_SCHEMA = 'daedalus.workspace.v1';
export const CHAT_SCHEMA = 'polymatica.chat.v1';
export const LEGACY_CHAT_SCHEMA = 'daedalus.chat.v1';

export function isChatSchema(value: unknown): boolean {
  return value === CHAT_SCHEMA || value === LEGACY_CHAT_SCHEMA;
}

export interface WorkspaceMetadata {
  schema: typeof WORKSPACE_SCHEMA;
  activeId: string;
  workspaces: AccountWorkspace[];
  /** The person's name. Shown as the author of comments. */
  userName?: string;
  contactEmail?: string;
  /** True until the first open of a newly scaffolded project has left the home chat. */
  homePending?: boolean;
  sidebar?: SidebarConfig;
  notes?: NotesUiConfig;
  projects?: ProjectsUiConfig;
  workstation?: WorkstationState;
}

export function isSidebarModuleId(value: unknown): value is SidebarModuleId {
  return (
    typeof value === 'string' &&
    (DEFAULT_SIDEBAR_MODULE_ORDER as readonly string[]).includes(value)
  );
}

/** Tab id prefix for a side bar module view-all tab (`view:notes`). */
export const SIDEBAR_VIEW_ALL_TAB_PREFIX = 'view:';

export function sidebarViewAllTabId(moduleId: SidebarModuleId): string {
  return `${SIDEBAR_VIEW_ALL_TAB_PREFIX}${moduleId}`;
}

export function isSidebarViewAllTab(tabId: string | null | undefined): boolean {
  return (
    typeof tabId === 'string' &&
    tabId.startsWith(SIDEBAR_VIEW_ALL_TAB_PREFIX) &&
    parseSidebarViewAllTabId(tabId) !== null
  );
}

export function parseSidebarViewAllTabId(tabId: string): SidebarModuleId | null {
  if (!tabId.startsWith(SIDEBAR_VIEW_ALL_TAB_PREFIX)) return null;
  const moduleId = tabId.slice(SIDEBAR_VIEW_ALL_TAB_PREFIX.length);
  return isSidebarModuleId(moduleId) ? moduleId : null;
}

/** Keep a saved order, and insert any new module where it sits in the default order. */
export function mergeModuleOrder(stored: SidebarModuleId[]): SidebarModuleId[] {
  const unique = stored.filter((id, index) => stored.indexOf(id) === index);
  const result = [...unique];
  for (const id of DEFAULT_SIDEBAR_MODULE_ORDER) {
    if (result.includes(id)) continue;
    const defaultIndex = DEFAULT_SIDEBAR_MODULE_ORDER.indexOf(id);
    let insertAt = result.length;
    for (let index = 0; index < result.length; index += 1) {
      if (DEFAULT_SIDEBAR_MODULE_ORDER.indexOf(result[index]) > defaultIndex) {
        insertAt = index;
        break;
      }
    }
    result.splice(insertAt, 0, id);
  }
  return result;
}

function readFavoritePaths(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const paths = value
    .filter((item): item is string => typeof item === 'string' && isSafeWorkspaceRelative(item))
    .slice(0, 500);
  return paths.filter((item, index) => paths.indexOf(item) === index);
}

function readSidebarModuleOptions(value: unknown): SidebarModuleOptionsMap | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const next: SidebarModuleOptionsMap = {};
  for (const moduleId of DEFAULT_SIDEBAR_MODULE_ORDER) {
    const entry = record[moduleId];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;
    if (!isSidebarModuleSort(item.sort) && !isSidebarShowOption(item.show)) continue;
    next[moduleId] = {
      sort: isSidebarModuleSort(item.sort)
        ? item.sort
        : DEFAULT_SIDEBAR_MODULE_OPTIONS.sort,
      show: isSidebarShowOption(item.show)
        ? item.show
        : DEFAULT_SIDEBAR_MODULE_OPTIONS.show,
    };
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function readSidebarManualOrder(value: unknown): SidebarManualOrder | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const next: SidebarManualOrder = {};
  for (const moduleId of DEFAULT_SIDEBAR_MODULE_ORDER) {
    const entry = record[moduleId];
    if (!Array.isArray(entry)) continue;
    const paths = entry
      .filter((item): item is string => typeof item === 'string' && isSafeWorkspaceRelative(item))
      .slice(0, 2000);
    const unique = paths.filter((item, index) => paths.indexOf(item) === index);
    if (unique.length > 0) next[moduleId] = unique;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export function defaultSidebarConfig(): SidebarConfig {
  return {
    moduleOrder: [...DEFAULT_SIDEBAR_MODULE_ORDER],
  };
}

/** Fill gaps so every module appears once, in a stored or default order. */
export function normalizeSidebarConfig(value: unknown): SidebarConfig {
  const record =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const parsed = Array.isArray(record.moduleOrder)
    ? record.moduleOrder.filter(isSidebarModuleId)
    : [];
  const moduleOrder = mergeModuleOrder(parsed);
  const favorites = readFavoritePaths(record.favorites);
  const moduleOptions = readSidebarModuleOptions(record.moduleOptions);
  const manualOrder = readSidebarManualOrder(record.manualOrder);
  return {
    moduleOrder:
      moduleOrder.length === DEFAULT_SIDEBAR_MODULE_ORDER.length
        ? moduleOrder
        : [...DEFAULT_SIDEBAR_MODULE_ORDER],
    ...(favorites !== undefined ? { favorites } : {}),
    ...(moduleOptions !== undefined ? { moduleOptions } : {}),
    ...(manualOrder !== undefined ? { manualOrder } : {}),
  };
}

export function sidebarModuleOptionsOf(
  config: SidebarConfig | undefined,
  moduleId: SidebarModuleId
): SidebarModuleOptions {
  return config?.moduleOptions?.[moduleId] ?? DEFAULT_SIDEBAR_MODULE_OPTIONS;
}

/**
 * Favorite paths for the sidebar module.
 * Note paths already stored under `notes.favorites` stay favorite notes.
 */
export function sidebarFavoritePaths(
  metadata: Pick<WorkspaceMetadata, 'sidebar' | 'notes'>
): string[] {
  const stored = metadata.sidebar?.favorites;
  const legacy = metadata.notes?.favorites ?? [];
  const paths = stored ? [...stored] : [];
  for (const rel of legacy) {
    if (!paths.includes(rel)) paths.push(rel);
  }
  return paths;
}

/** Rewrite a favorite path when a note, chat, file, or folder is renamed or moved. */
export function rewriteFavoriteRel(rel: string, fromRel: string, toRel: string): string {
  if (!fromRel || fromRel === toRel) return rel;
  if (rel === fromRel) return toRel;
  if (rel.startsWith(`${fromRel}/`)) return `${toRel}${rel.slice(fromRel.length)}`;
  if (fromRel.toLowerCase().endsWith('.md')) {
    const fromDir = fromRel.slice(0, -3);
    const toDir = toRel.toLowerCase().endsWith('.md') ? toRel.slice(0, -3) : toRel;
    if (rel === fromDir || rel.startsWith(`${fromDir}/`)) {
      return `${toDir}${rel.slice(fromDir.length)}`;
    }
  }
  return rel;
}

export function sidebarConfigOf(metadata: WorkspaceMetadata): SidebarConfig {
  return normalizeSidebarConfig(metadata.sidebar);
}

/** True when workspace.json already records a sidebar module order. */
export function workspaceStoresSidebarOrder(raw: string | undefined): boolean {
  if (!raw?.trim()) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    const sidebar = (parsed as { sidebar?: { moduleOrder?: unknown } }).sidebar;
    return Array.isArray(sidebar?.moduleOrder);
  } catch {
    return false;
  }
}

export interface ProjectSummary {
  id: string;
  name: string;
  root: string;
  emoji?: string;
  displayPath: string;
  guest?: boolean;
}

export interface ProjectState {
  active: ProjectSummary | null;
  projects: ProjectSummary[];
  defaultDirectory: string;
}

export const ESTEBAN_WORKSPACE: AccountWorkspace = {
  id: 'esteban-inc',
  name: 'Esteban Inc.',
  emoji: '🚀',
};

export function defaultWorkspaceMetadata(): WorkspaceMetadata {
  return {
    schema: WORKSPACE_SCHEMA,
    activeId: ESTEBAN_WORKSPACE.id,
    workspaces: [{ ...ESTEBAN_WORKSPACE }],
    sidebar: defaultSidebarConfig(),
  };
}

export function serializeWorkspaceMetadata(metadata: WorkspaceMetadata): string {
  return JSON.stringify(metadata, null, 2) + '\n';
}

function readWorkspace(value: unknown): AccountWorkspace | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id.trim()) return null;
  if (typeof record.name !== 'string' || !record.name.trim()) return null;
  return {
    id: record.id,
    name: record.name,
    emoji: typeof record.emoji === 'string' ? record.emoji : undefined,
    initial: typeof record.initial === 'string' ? record.initial : undefined,
    markClass: typeof record.markClass === 'string' ? record.markClass : undefined,
    guest: record.guest === true ? true : undefined,
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function isSafeWorkspaceRelative(value: string): boolean {
  if (!value || value.length > 500) return false;
  if (value.startsWith('/') || value.startsWith('\\')) return false;
  if (value.includes('\\') || value.includes('\0')) return false;
  const parts = value.split('/');
  return parts.every((part) => part.length > 0 && part !== '.' && part !== '..');
}

function isWorkstationTabToken(value: string): boolean {
  if (value === WORKSTATION_LAUNCHER) return true;
  if (value.startsWith(USER_PROJECT_TAB_PREFIX)) {
    return isSafeWorkspaceRelative(value.slice(USER_PROJECT_TAB_PREFIX.length));
  }
  if (value.startsWith(SIDEBAR_VIEW_ALL_TAB_PREFIX)) {
    return parseSidebarViewAllTabId(value) !== null;
  }
  return isSafeWorkspaceRelative(value);
}

function readWorkstationPane(value: unknown): WorkstationPaneState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.tabs)) return null;
  const tabs = record.tabs
    .filter((item): item is string => typeof item === 'string' && isWorkstationTabToken(item))
    .slice(0, 40);
  const requested =
    typeof record.activeIndex === 'number' && Number.isFinite(record.activeIndex)
      ? Math.floor(record.activeIndex)
      : 0;
  const activeIndex =
    tabs.length === 0 ? 0 : Math.min(Math.max(0, requested), tabs.length - 1);
  return { tabs, activeIndex };
}

/** Accept a saved workstation session, or null when the payload is not one. */
export function parseWorkstationState(value: unknown): WorkstationState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const main = readWorkstationPane(record.main);
  if (!main) return null;
  const splitPane = record.split == null ? null : readWorkstationPane(record.split);
  const split = splitPane && splitPane.tabs.length > 0 ? splitPane : null;
  let modulesCollapsed: WorkstationState['modulesCollapsed'];
  if (record.modulesCollapsed && typeof record.modulesCollapsed === 'object') {
    const collapsed = record.modulesCollapsed as Record<string, unknown>;
    const next: Partial<Record<SidebarModuleId, boolean>> = {};
    for (const id of DEFAULT_SIDEBAR_MODULE_ORDER) {
      if (typeof collapsed[id] === 'boolean') next[id] = collapsed[id];
    }
    if (Object.keys(next).length > 0) modulesCollapsed = next;
  }
  let expandedFolders: string[] | undefined;
  if (Array.isArray(record.expandedFolders)) {
    const paths = record.expandedFolders
      .filter((item): item is string => typeof item === 'string' && isSafeWorkspaceRelative(item))
      .slice(0, 200);
    const unique = paths.filter((item, index) => paths.indexOf(item) === index);
    if (unique.length > 0) expandedFolders = unique;
  }
  const aiSidebarPane = record.aiSidebar == null ? null : readWorkstationPane(record.aiSidebar);
  const aiSidebar =
    aiSidebarPane && aiSidebarPane.tabs.length > 0 ? aiSidebarPane : null;
  return {
    sidebarOpen: record.sidebarOpen !== false,
    sidebarWidth: clampNumber(
      record.sidebarWidth,
      SIDEBAR_WIDTH_MIN,
      SIDEBAR_WIDTH_MAX,
      SIDEBAR_WIDTH_DEFAULT
    ),
    splitRatio: clampNumber(
      record.splitRatio,
      SPLIT_RATIO_MIN,
      SPLIT_RATIO_MAX,
      SPLIT_RATIO_DEFAULT
    ),
    focused: record.focused === 'split' && split ? 'split' : 'main',
    main,
    split,
    modulesCollapsed,
    expandedFolders,
    aiSidebarOpen: record.aiSidebarOpen === true,
    aiSidebarWidth: clampNumber(
      record.aiSidebarWidth,
      AI_SIDEBAR_WIDTH_MIN,
      AI_SIDEBAR_WIDTH_MAX,
      AI_SIDEBAR_WIDTH_DEFAULT
    ),
    aiSidebar: aiSidebar ?? undefined,
  };
}

export function parseWorkspaceMetadata(raw: string | undefined): WorkspaceMetadata {
  const fallback = defaultWorkspaceMetadata();
  if (!raw?.trim()) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.workspaces)) return fallback;
    const workspaces = record.workspaces
      .map(readWorkspace)
      .filter((workspace): workspace is AccountWorkspace => workspace !== null);
    if (workspaces.length === 0) return fallback;
    const activeId =
      typeof record.activeId === 'string' &&
      workspaces.some((workspace) => workspace.id === record.activeId)
        ? record.activeId
        : workspaces[0].id;
    const contactEmail =
      typeof record.contactEmail === 'string' ? record.contactEmail : undefined;
    const userName =
      typeof record.userName === 'string' && record.userName.trim()
        ? record.userName.trim()
        : undefined;
    const homePending = record.homePending === true ? true : undefined;
    const sidebar =
      record.sidebar !== undefined ? normalizeSidebarConfig(record.sidebar) : undefined;
    let notes: NotesUiConfig | undefined;
    if (record.notes && typeof record.notes === 'object') {
      const notesRecord = record.notes as Record<string, unknown>;
      const favorites = Array.isArray(notesRecord.favorites)
        ? notesRecord.favorites.filter((item): item is string => typeof item === 'string')
        : undefined;
      const expanded = Array.isArray(notesRecord.expanded)
        ? notesRecord.expanded.filter((item): item is string => typeof item === 'string')
        : undefined;
      if ((favorites && favorites.length > 0) || (expanded && expanded.length > 0)) {
        notes = { favorites, expanded };
      }
    }
    let projects: ProjectsUiConfig | undefined;
    if (record.projects && typeof record.projects === 'object') {
      const projectsRecord = record.projects as Record<string, unknown>;
      const order = Array.isArray(projectsRecord.order)
        ? projectsRecord.order.filter((item): item is string => typeof item === 'string')
        : [];
      const active =
        projectsRecord.active === null
          ? null
          : typeof projectsRecord.active === 'string'
            ? projectsRecord.active
            : null;
      projects = { active, order };
    }
    const workstation = parseWorkstationState(record.workstation) ?? undefined;
    return {
      schema: WORKSPACE_SCHEMA,
      activeId,
      workspaces,
      userName,
      contactEmail,
      homePending,
      sidebar,
      notes,
      projects,
      workstation,
    };
  } catch {
    return fallback;
  }
}

export interface LLMProviderConfig {
  id: 'openrouter' | 'anthropic' | 'openai' | 'google' | 'deepseek' | string;
  name: string;
  description: string;
  baseUrl: string;
  envVar: string;
  apiKey: string;
  keyPrefix: string;
  placeholder: string;
  docsUrl: string;
  enabled: boolean;
  lastVerified?: string;
  badge?: string;
  /** Azure-hosted models need a resource endpoint and deployment in addition to the key. */
  kind?: 'direct' | 'azure';
  endpoint?: string;
  endpointEnvVar?: string;
  endpointPlaceholder?: string;
  deployment?: string;
  deploymentEnvVar?: string;
  deploymentPlaceholder?: string;
  apiVersion?: string;
  apiVersionEnvVar?: string;
}

export function providerIsConfigured(provider: LLMProviderConfig): boolean {
  if (!provider.apiKey.trim()) return false;
  if (provider.kind !== 'azure') return true;
  return Boolean(provider.endpoint?.trim() && provider.deployment?.trim());
}

export const LLM_PROVIDER_SEED: LLMProviderConfig[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude Sonnet, Opus, Haiku, and Fable.',
    baseUrl: 'https://api.anthropic.com/v1',
    envVar: 'ANTHROPIC_API_KEY',
    apiKey: '',
    keyPrefix: 'sk-ant-',
    placeholder: 'sk-ant-api03-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    enabled: false,
    badge: 'Direct API',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek Flash and V4 Pro.',
    baseUrl: 'https://api.deepseek.com/v1',
    envVar: 'DEEPSEEK_API_KEY',
    apiKey: '',
    keyPrefix: 'sk-',
    placeholder: 'sk-...',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    enabled: false,
    badge: 'Direct API',
  },
];

export const INITIAL_LLM_PROVIDERS: LLMProviderConfig[] = LLM_PROVIDER_SEED.map(
  (provider) => ({
    ...provider,
    enabled: providerIsConfigured(provider),
  })
);

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function serializeReferencesToMarkdown(records: ReferenceRecord[]): string {
  if (records.length === 0) {
    return '_No references yet._\n';
  }

  const cols = [
    'claim',
    'paper_title',
    'authors',
    'year',
    'url',
    'doi',
    'venue',
    'quote',
    'tags',
    'lit_review_note_id',
    'created_at',
  ] as const;

  const lines = [
    `| ${cols.join(' | ')} |`,
    `| ${cols.map(() => '---').join(' | ')} |`,
    ...records.map((r) =>
      `| ${cols.map((c) => escapeMdCell(String(r[c] ?? ''))).join(' | ')} |`
    ),
  ];

  return lines.join('\n') + '\n';
}

export function serializeChatToJson(file: WorkspaceFile): string {
  const payload: Record<string, unknown> = {
    schema: CHAT_SCHEMA,
    file: file.name,
    localPath: file.localPath,
    updatedAt: file.updatedAt,
    openRouterConfig: {
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      activeModel: file.selectedModel || 'anthropic/claude-3.7-sonnet',
      temperature: 0.7,
    },
    messages: file.messages || [],
  };
  if (file.project) payload.project = file.project;
  if (file.chatMode) payload.chatMode = file.chatMode;
  if (file.documentSources) payload.documentSources = file.documentSources;
  return JSON.stringify(payload, null, 2);
}

export function normalizeProjectsUiConfig(
  value: unknown,
  projectFolders: string[]
): ProjectsUiConfig {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const folderSet = new Set(projectFolders);
  const orderRaw = Array.isArray(record.order)
    ? record.order.filter((item): item is string => typeof item === 'string')
    : [];
  const seen = new Set<string>();
  const order: string[] = [];
  for (const folder of orderRaw) {
    if (!folderSet.has(folder) || seen.has(folder)) continue;
    seen.add(folder);
    order.push(folder);
  }
  for (const folder of projectFolders) {
    if (seen.has(folder)) continue;
    order.push(folder);
  }
  let active: string | null = null;
  if (typeof record.active === 'string' && folderSet.has(record.active)) {
    active = record.active;
  }
  return { active, order };
}

export function projectsUiConfigOf(
  metadata: WorkspaceMetadata,
  projectFolders: string[]
): ProjectsUiConfig {
  return normalizeProjectsUiConfig(metadata.projects, projectFolders);
}
