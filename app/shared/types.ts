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
  | 'paperCard'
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
  paperTitle?: string;
  paperUrl?: string;
  paperAuthors?: string;
  paperYear?: string;
  paperAbstract?: string;
  sourceKind?: SourceKind;
  sourceId?: string;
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

export type ChatMode = 'agent' | 'literature' | 'polymath';

export const CHAT_MODES: ChatMode[] = ['agent', 'literature', 'polymath'];

export function nextChatMode(mode: ChatMode): ChatMode {
  const index = CHAT_MODES.indexOf(mode);
  const next = index < 0 ? 0 : index + 1;
  return CHAT_MODES[next % CHAT_MODES.length];
}

export type LiteraturePhase = 'idle' | 'awaiting_approval' | 'searching' | 'complete';

export interface LiteratureSource {
  id: string;
  title: string;
  url?: string;
  localFileId?: string;
  kind: SourceKind;
  authors?: string;
  year?: string;
  abstract?: string;
  selected: boolean;
}

/** One chosen field and subfield for a literature-review search. */
export interface LiteratureScope {
  fieldId: string;
  subfieldId: string;
  /** Set when the field was typed and is not in the built-in list. */
  fieldLabel?: string;
  /** Set when the subfield was typed and is not in the built-in list. */
  subfieldLabel?: string;
}

export interface LiteratureSessionState {
  phase: LiteraturePhase;
  researchQuestion: string;
  pendingSources: LiteratureSource[];
  approvedSources: LiteratureSource[];
  linkedReviewNoteId?: string;
  scopes?: LiteratureScope[];
}

export interface SourceChip {
  id: string;
  kind: SourceKind;
  label: string;
  url?: string;
  localFileId?: string;
}

/** Drag payload for dropping a vault note, chat, or file onto a chat. */
export const CHAT_DROP_MIME = 'application/x-daedalus-item';
export const CHAT_DROP_TEXT_PREFIX = 'daedalus-item:';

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

export type LiteratureMessageKind = 'source_suggestions' | 'searching' | 'literature_complete';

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
  suggestedBlocks?: NoteBlock[]; // Optional blocks user can insert into active note
  literatureKind?: LiteratureMessageKind;
  sourceChips?: SourceChip[];
  createdFileId?: string;
}

export interface WorkspaceFile {
  id: string;
  name: string; // e.g., "Product Roadmap.md" or "Brainstorm Session.chat.json"
  /** Note title as typed. The sidebar, tab, and editor show this. The file name stays unique. */
  title?: string;
  folder: string; // e.g., "notes", "chats", "refs", ".daedalus", or a custom folder path
  type: 'note' | 'chat' | 'env' | 'workspace' | 'file' | 'folder';
  extension: string;
  icon: string;
  updatedAt: string;
  localPath: string;
  // For notes (.md)
  blocks?: NoteBlock[];
  cover?: string;
  /** Row tint in sidebar / page chrome. */
  color?: string;
  /** Sibling sort order in the Notes tree. */
  order?: number;
  /** Workspace-relative project folder, e.g. `projects/literature_review`. */
  project?: string;
  // For chats (.json)
  messages?: ChatMessage[];
  selectedModel?: string;
  chatMode?: ChatMode;
  literature?: LiteratureSessionState;
  // Plain text for .daedalus/.env and .daedalus/workspace.json
  textContent?: string;
}

export interface FilePreview {
  kind: 'image' | 'text' | 'none';
  text?: string;
  dataUrl?: string;
  bytes: number;
}

export const DAEDALUS_FOLDER = '.daedalus';
export const NOTES_FOLDER = 'notes';
export const CHATS_FOLDER = 'chats';
export const REFS_FOLDER = 'refs';
/** User folders and imported files. Notes and chats stay in their own folders. */
export const FILES_FOLDER = 'files';
/** Tag map for the Files library, stored at `.daedalus/files.json`. */
export const FILES_INDEX = 'files.json';
export const FILES_INDEX_SCHEMA = 'daedalus.files.v1';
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
export const PROJECT_MARKER_SCHEMA = 'daedalus.project.v1';

/** In-memory note or chat. It is not a file until the user writes or sends. */
export const DRAFT_FILE_PREFIX = '__draft__:';

export function isDraftFileId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(DRAFT_FILE_PREFIX);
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

/**
 * Project folder for a library path.
 * A tag on a folder applies to everything inside it.
 * An empty-string tag means that path is explicitly untagged.
 */
export function libraryProjectForPath(
  rel: string,
  tags: Record<string, string>
): string | null {
  let current = rel.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  while (current.startsWith(`${FILES_FOLDER}/`)) {
    if (Object.prototype.hasOwnProperty.call(tags, current)) {
      const value = tags[current];
      return value ? value : null;
    }
    const slash = current.lastIndexOf('/');
    if (slash < 0) break;
    current = current.slice(0, slash);
  }
  return null;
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
  if (top === DAEDALUS_FOLDER || top === PROJECTS_FOLDER) return false;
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
  if (folder === DAEDALUS_FOLDER || folder.startsWith(`${DAEDALUS_FOLDER}/`)) return false;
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
  return file.folder === CHATS_FOLDER || file.folder === '';
}

/** Effective project membership for a note (child pages inherit from the root page). */
export function effectiveNoteProject(
  file: WorkspaceFile,
  notes: WorkspaceFile[]
): string | null {
  if (file.project) return file.project;
  const rel = relativePathOf(file);
  let current = rel;
  for (;;) {
    const parentRel = parentNoteRelFromPath(current);
    if (!parentRel) return null;
    const parent = notes.find((n) => n.type === 'note' && relativePathOf(n) === parentRel);
    if (!parent) return null;
    if (parent.project) return parent.project;
    current = parentRel;
  }
}

function parentNoteRelFromPath(childRel: string): string | null {
  const normalized = childRel.replace(/\\/g, '/');
  if (!normalized.toLowerCase().endsWith('.md')) return null;
  const dir = normalized.includes('/') ? normalized.slice(0, normalized.lastIndexOf('/')) : '';
  if (!dir) return null;
  return `${dir}.md`;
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

export function effectiveFileProject(
  file: WorkspaceFile,
  notes: WorkspaceFile[]
): string | null {
  if (file.type === 'note') return effectiveNoteProject(file, notes);
  if (file.type === 'chat') return file.project ?? null;
  return containingProject(file, new Set()) ?? file.project ?? null;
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

export const REFERENCES_FILE_ID = 'note-references';
export const REFERENCES_MD_PATH = `~/Documents/DaedalusVault/${NOTES_FOLDER}/references.md`;

export const DAEDALUS_ENV_FILE_ID = 'env-daedalus';
export const DAEDALUS_ENV_PATH = '~/Documents/DaedalusVault/.daedalus/.env';

export const DAEDALUS_ENV_TEMPLATE = [
  'ANTHROPIC_API_KEY=',
  'OPENAI_API_KEY=',
  'AZURE_OPENAI_API_KEY=',
  'AZURE_OPENAI_ENDPOINT=',
  'AZURE_OPENAI_DEPLOYMENT=',
  'AZURE_OPENAI_API_VERSION=2024-10-21',
  'GOOGLE_API_KEY=',
  'DEEPSEEK_API_KEY=',
].join('\n') + '\n';

export function createDaedalusEnvFile(): WorkspaceFile {
  return {
    id: DAEDALUS_ENV_FILE_ID,
    name: '.env',
    folder: DAEDALUS_FOLDER,
    type: 'env',
    extension: '.env',
    icon: '',
    updatedAt: 'Just now',
    localPath: DAEDALUS_ENV_PATH,
    textContent: DAEDALUS_ENV_TEMPLATE,
  };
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

/** Sidebar layout stored in `.daedalus/workspace.json`. */
export interface SidebarConfig {
  moduleOrder: SidebarModuleId[];
  /** Workspace-relative paths of favorite notes, chats, files, and folders. */
  favorites?: string[];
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
export const SPLIT_RATIO_DEFAULT = 0.52;
export const SPLIT_RATIO_MIN = 0.28;
export const SPLIT_RATIO_MAX = 0.72;

/** One editor pane, stored by path so it still resolves after a restart. */
export interface WorkstationPaneState {
  /**
   * Workspace-relative file paths, `project:<folder>` home tabs, or `__launcher__`.
   * Order is the tab strip order.
   */
  tabs: string[];
  activeIndex: number;
}

/**
 * Workstation session stored in `.daedalus/workspace.json`.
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
}

export interface WorkspaceMetadata {
  schema: 'daedalus.workspace.v1';
  activeId: string;
  workspaces: AccountWorkspace[];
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
  return {
    moduleOrder:
      moduleOrder.length === DEFAULT_SIDEBAR_MODULE_ORDER.length
        ? moduleOrder
        : [...DEFAULT_SIDEBAR_MODULE_ORDER],
    ...(favorites !== undefined ? { favorites } : {}),
  };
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

export const DAEDALUS_WORKSPACE_FILE_ID = 'workspace-daedalus';
export const DAEDALUS_WORKSPACE_PATH =
  '~/Documents/DaedalusVault/.daedalus/workspace.json';

export const ESTEBAN_WORKSPACE: AccountWorkspace = {
  id: 'esteban-inc',
  name: 'Esteban Inc.',
  emoji: '🚀',
};

export function defaultWorkspaceMetadata(): WorkspaceMetadata {
  return {
    schema: 'daedalus.workspace.v1',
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
      schema: 'daedalus.workspace.v1',
      activeId,
      workspaces,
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

export function createDaedalusWorkspaceFile(): WorkspaceFile {
  return {
    id: DAEDALUS_WORKSPACE_FILE_ID,
    name: 'workspace.json',
    folder: DAEDALUS_FOLDER,
    type: 'workspace',
    extension: '.json',
    icon: '',
    updatedAt: 'Just now',
    localPath: DAEDALUS_WORKSPACE_PATH,
    textContent: serializeWorkspaceMetadata(defaultWorkspaceMetadata()),
  };
}

export const INITIAL_REFERENCES: ReferenceRecord[] = [
  {
    id: 'ref-1',
    claim: 'Local-first editors reduce context-switching when AI summaries live beside notes.',
    url: 'https://arxiv.org/abs/2305.14241',
    paper_title: 'Generative Agents: Interactive Simulacra of Human Behavior',
    authors: 'Park et al.',
    year: '2023',
    venue: 'arXiv',
    tags: ['local-first', 'prototype'],
    lit_review_note_id: undefined,
    created_at: '2025-11-01',
  },
];

export function createReferencesNote(
  records: ReferenceRecord[] = INITIAL_REFERENCES
): WorkspaceFile {
  return {
    id: REFERENCES_FILE_ID,
    name: 'references.md',
    folder: NOTES_FOLDER,
    type: 'note',
    extension: '.md',
    icon: '🔖',
    updatedAt: 'Just now',
    localPath: REFERENCES_MD_PATH,
    blocks: [
      { id: 'b-refs-title', type: 'h1', content: 'References' },
      {
        id: 'b-refs-intro',
        type: 'paragraph',
        content:
          'Claims saved from literature reviews. Edit the table, or write notes around it.',
      },
      {
        id: 'b-refs-table',
        type: 'referencesTable',
        content: '',
        records,
      },
    ],
  };
}

export function withClaimOnReferencesNote(
  file: WorkspaceFile,
  row: ReferenceRecord
): WorkspaceFile {
  const blocks = file.blocks ?? [];
  const tableIndex = blocks.findIndex((b) => b.type === 'referencesTable');
  if (tableIndex === -1) {
    return {
      ...file,
      updatedAt: 'Just now',
      blocks: [
        ...blocks,
        {
          id: `b-refs-table-${Date.now()}`,
          type: 'referencesTable',
          content: '',
          records: [row],
        },
      ],
    };
  }
  return {
    ...file,
    updatedAt: 'Just now',
    blocks: blocks.map((b, i) =>
      i === tableIndex ? { ...b, records: [row, ...(b.records ?? [])] } : b
    ),
  };
}

export interface OpenRouterModel {
  id: string;
  name: string;
  provider: string;
  contextWindow: string;
  pricing: string;
  badge?: string;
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

function envApiKey(value: string | undefined): string {
  return (value ?? '').trim();
}

export const LLM_PROVIDER_SEED: LLMProviderConfig[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude Sonnet.',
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
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4o, o3-mini, and GPT-4.5.',
    baseUrl: 'https://api.openai.com/v1',
    envVar: 'OPENAI_API_KEY',
    apiKey: '',
    keyPrefix: 'sk-proj-',
    placeholder: 'sk-proj-...',
    docsUrl: 'https://platform.openai.com/api-keys',
    enabled: false,
    badge: 'Direct API',
  },
  {
    id: 'azure-openai',
    name: 'OpenAI (Azure)',
    description: 'GPT models on Azure.',
    baseUrl: 'https://your-resource.openai.azure.com',
    envVar: 'AZURE_OPENAI_API_KEY',
    apiKey: '',
    keyPrefix: '',
    placeholder: 'Azure API key',
    docsUrl: 'https://learn.microsoft.com/azure/ai-services/openai/',
    enabled: false,
    badge: 'Azure',
    kind: 'azure',
    endpoint: '',
    endpointEnvVar: 'AZURE_OPENAI_ENDPOINT',
    endpointPlaceholder: 'https://your-resource.openai.azure.com',
    deployment: '',
    deploymentEnvVar: 'AZURE_OPENAI_DEPLOYMENT',
    deploymentPlaceholder: 'gpt-4o',
    apiVersion: '2024-10-21',
    apiVersionEnvVar: 'AZURE_OPENAI_API_VERSION',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    description: 'Gemini 2.5 Pro and Flash.',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    envVar: 'GOOGLE_API_KEY',
    apiKey: '',
    keyPrefix: 'AIzaSy',
    placeholder: 'AIzaSy...',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    enabled: false,
    badge: 'Direct API',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek R1 and V3.',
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

export interface BackendLog {
  id: string;
  timestamp: string;
  service: 'fs.local' | 'openrouter.api' | 'electron.ipc';
  action: string;
  detail: string;
  status: 'ok' | 'streaming';
}

export const OPENROUTER_MODELS: OpenRouterModel[] = [
  {
    id: 'anthropic/claude-3.7-sonnet',
    name: 'Claude 3.7 Sonnet',
    provider: 'Anthropic',
    contextWindow: '200K',
    pricing: '$3 / $15',
    badge: 'Recommended',
  },
  {
    id: 'openai/gpt-4o',
    name: 'GPT-4o',
    provider: 'OpenAI',
    contextWindow: '128K',
    pricing: '$2.5 / $10',
    badge: 'Fast',
  },
  {
    id: 'deepseek/deepseek-r1',
    name: 'DeepSeek R1',
    provider: 'DeepSeek',
    contextWindow: '128K',
    pricing: '$0.55 / $2.19',
    badge: 'Reasoning',
  },
  {
    id: 'google/gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    provider: 'Google',
    contextWindow: '1M',
    pricing: '$1.25 / $5',
    badge: 'Long Context',
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    name: 'Llama 3.3 70B',
    provider: 'Meta',
    contextWindow: '128K',
    pricing: '$0.12 / $0.30',
    badge: 'Economy',
  },
];

export const INITIAL_FILES: WorkspaceFile[] = [
  {
    id: 'note-lit-atman',
    name: 'Literature Review — Atman is one.md',
    folder: NOTES_FOLDER,
    type: 'note',
    extension: '.md',
    icon: '📚',
    updatedAt: 'Today',
    localPath: '~/Documents/DaedalusVault/notes/Literature Review — Atman is one.md',
    blocks: [
      {
        id: 'atman-h1',
        type: 'h1',
        content: 'Literature overview',
      },
      {
        id: 'atman-q',
        type: 'paragraph',
        content:
          'Research question: According to Advaita Vedanta, why is the Atman Self numerically one and not many?',
      },
      {
        id: 'atman-syn',
        type: 'paragraph',
        content:
          'Advaita does not count many selves and then add them up to one. The Self is one because it is partless consciousness. Bodies, names, and minds are limiting adjuncts (upādhi), like pots that seem to divide one space. Each card below is one claim tied to a source. Use Save claim to References to write that claim into /notes/references.md.',
      },
      {
        id: 'atman-h2',
        type: 'h2',
        content: 'Claims',
      },
      {
        id: 'atman-pc-gaudapada',
        type: 'paperCard',
        content:
          'The Ātman is numerically one. Many jīvas are that one consciousness enclosed by limiting adjuncts, as one space seems many inside many pots. Destroying the pot does not leave a second space behind, and differences of form, function, and name do not divide the Self.',
        paperTitle: 'Māṇḍūkya Kārikā 3.3–3.6',
        paperUrl:
          'https://www.wisdomlib.org/hinduism/book/mandukya-upanishad-karika-bhashya/d/doc143676.html',
        paperAuthors: 'Gauḍapāda',
        paperYear: 'c. 6th century CE',
        paperAbstract:
          'Though form, function and name are different here and there yet this does not imply any difference in the Ākāśa (which is one). The same is the conclusion with regard to the Jīvas. (Kārikā 3.6)',
        sourceKind: 'web',
        sourceId: 'src-atman-gaudapada',
      },
      {
        id: 'atman-pc-bs',
        type: 'paperCard',
        content:
          'The Self is not many because it has no parts. Śaṅkara reads the sūtra’s “part” (aṃśa) as a part as it were: a partless reality cannot be split into countable souls. Scriptural difference and scriptural identity are held together by that figure, not by a real plurality of selves.',
        paperTitle: 'Brahma-sūtra-bhāṣya II.3.43',
        paperUrl: 'https://www.wisdomlib.org/hinduism/book/brahma-sutras-thibaut/d/doc63940.html',
        paperAuthors: 'Śaṅkara',
        paperYear: 'c. 8th century CE',
        paperAbstract:
          'By “part” we mean “a part as it were,” since a being not composed of parts cannot have parts in the literal sense.',
        sourceKind: 'web',
        sourceId: 'src-atman-bs243',
      },
      {
        id: 'atman-pc-chu',
        type: 'paperCard',
        content:
          'Being is one only, without a second. “One only” (ekam eva) excludes another of the same kind, so there are not many Selves. “Without a second” (advitīyam) excludes a rival of a different kind standing beside it. What looks like many persons is name and form, as many pots are one clay.',
        paperTitle: 'Chāndogya Upaniṣad 6.2.1, with Śaṅkara’s bhāṣya',
        paperUrl:
          'https://www.wisdomlib.org/hinduism/book/chandogya-upanishad-english/d/doc239260.html',
        paperAuthors: 'Chāndogya Upaniṣad; Śaṅkara (bhāṣya)',
        paperYear: 'c. 7th–6th century BCE',
        paperAbstract:
          'Somya, before this world was manifest there was only existence, one without a second.',
        sourceKind: 'web',
        sourceId: 'src-atman-chu621',
      },
      {
        id: 'atman-pc-bu',
        type: 'paperCard',
        content:
          'A second self could be counted only where duality is real. Where everything has become the Self alone, there is no other to see, hear, or know. The Self is the one knower of all this, and that knower is not itself one member of a crowd of knowers.',
        paperTitle: 'Bṛhadāraṇyaka Upaniṣad 4.5.15',
        paperUrl: 'https://upanishads.org.in/u/brihadaranyaka/p/4.5.15',
        paperAuthors: 'Bṛhadāraṇyaka Upaniṣad (Yājñavalkya)',
        paperYear: 'c. 8th–7th century BCE',
        paperAbstract:
          'When the Self only is all this, how should he see another? How should he know Him by whom he knows all this?',
        sourceKind: 'web',
        sourceId: 'src-atman-bu4515',
      },
    ],
  },
  {
    id: 'note-welcome',
    name: 'Local AI Workspace Spec.md',
    folder: NOTES_FOLDER,
    type: 'note',
    extension: '.md',
    icon: '📐',
    updatedAt: 'Just now',
    localPath: '~/Documents/DaedalusVault/notes/Local AI Workspace Spec.md',
    blocks: [
      {
        id: 'b-1',
        type: 'callout',
        calloutIcon: '⚡',
        content: 'Local-first Electron workspace for macOS. Every note is saved in /notes as clean Markdown (.md) and every AI conversation in /chats as structured JSON (.json) directly on your disk.',
      },
      {
        id: 'b-2',
        type: 'h1',
        content: 'Architecture & Core UX',
      },
      {
        id: 'b-3',
        type: 'paragraph',
        content: 'Welcome to the interactive UX playground! Type "/" inside any block to open the BlockNote slash menu.',
      },
      {
        id: 'b-4',
        type: 'h2',
        content: 'Key Features Implemented in Mockup',
      },
      {
        id: 'b-5',
        type: 'todo',
        checked: true,
        content: 'BlockNote-style rich block editor with slash commands (/), block type switching, and inline AI actions',
      },
      {
        id: 'b-6',
        type: 'todo',
        checked: true,
        content: 'Multi-tab workspace & side-by-side Split Screen (Note + AI Chat or Note + Note)',
      },
      {
        id: 'b-7',
        type: 'todo',
        checked: true,
        content: 'OpenRouter LLM switcher with model routing, token cost telemetry, and @file context mentions',
      },
      {
        id: 'b-8',
        type: 'todo',
        checked: false,
        content: 'Try clicking "Insert into Active Note" on any AI response in the right pane!',
      },
      {
        id: 'b-9',
        type: 'h2',
        content: 'Local Storage Schema',
      },
      {
        id: 'b-10',
        type: 'code',
        language: 'json',
        content: `{\n  "vaultPath": "~/Documents/DaedalusVault",\n  "defaultFolders": [".daedalus"],\n  "notesFormat": "CommonMark (.md in /notes)",\n  "chatsFormat": "OpenRouter Transcript (.json in /chats)",\n  "secrets": ".env in /.daedalus",\n  "workspace": "workspace.json in /.daedalus",\n  "router": "https://openrouter.ai/api/v1/chat/completions"\n}`,
      },
    ],
  },
  {
    id: 'note-roadmap',
    name: 'Q4 Product Roadmap.md',
    folder: NOTES_FOLDER,
    type: 'note',
    extension: '.md',
    icon: '🚀',
    updatedAt: '12m ago',
    localPath: '~/Documents/DaedalusVault/notes/Q4 Product Roadmap.md',
    blocks: [
      {
        id: 'r-1',
        type: 'h1',
        content: 'Q4 Product Roadmap — macOS Release',
      },
      {
        id: 'r-2',
        type: 'paragraph',
        content: 'Our focus for Q4 is shipping a blazingly fast local Electron shell with zero cloud lock-in and seamless OpenRouter integration.',
      },
      {
        id: 'r-3',
        type: 'h2',
        content: 'Milestone 1: File System Watcher',
      },
      {
        id: 'r-4',
        type: 'bullet',
        content: 'Two-way chokidar sync with ~/Documents/DaedalusVault so external edits in Cursor or Obsidian appear immediately',
      },
      {
        id: 'r-5',
        type: 'bullet',
        content: 'Automatic frontmatter generation for tags and timestamps',
      },
      {
        id: 'r-6',
        type: 'h2',
        content: 'Milestone 2: OpenRouter Multi-Model Threads',
      },
      {
        id: 'r-7',
        type: 'callout',
        calloutIcon: '🧠',
        content: 'Allow switching models mid-conversation (e.g. DeepSeek R1 for planning, Claude 3.7 Sonnet for prose editing).',
      },
    ],
  },
  {
    id: 'note-meeting',
    name: 'User Research Synthesis.md',
    folder: NOTES_FOLDER,
    type: 'note',
    extension: '.md',
    icon: '🔬',
    updatedAt: '2h ago',
    localPath: '~/Documents/DaedalusVault/notes/User Research Synthesis.md',
    blocks: [
      {
        id: 'm-1',
        type: 'h1',
        content: 'User Research Synthesis (14 Interviews)',
      },
      {
        id: 'm-2',
        type: 'paragraph',
        content: 'Power users love Notion’s block editor ergonomics but hate waiting for cloud spinners and paying per-seat AI add-on fees when they already have OpenRouter API keys.',
      },
      {
        id: 'm-3',
        type: 'bullet',
        content: '85% want side-by-side split view with their note on the left and an AI assistant on the right',
      },
      {
        id: 'm-4',
        type: 'bullet',
        content: '100% want plain .md and .json files stored in a local folder they can back up with Git or iCloud',
      },
    ],
  },
  {
    id: 'chat-lit-atman',
    name: 'Atman is numerically one.json',
    folder: CHATS_FOLDER,
    type: 'chat',
    extension: '.json',
    icon: '',
    updatedAt: 'Today',
    localPath: '~/Documents/DaedalusVault/chats/Atman is numerically one.json',
    selectedModel: 'anthropic/claude-3.7-sonnet',
    chatMode: 'literature',
    literature: {
      phase: 'complete',
      researchQuestion:
        'According to Advaita Vedanta, why is the Atman Self numerically one and not many?',
      pendingSources: [
        {
          id: 'src-atman-gaudapada',
          title: 'Māṇḍūkya Kārikā 3.3–3.6',
          url: 'https://www.wisdomlib.org/hinduism/book/mandukya-upanishad-karika-bhashya/d/doc143676.html',
          kind: 'web',
          authors: 'Gauḍapāda',
          year: 'c. 6th century CE',
          abstract:
            'Many jīvas are one Ātman delimited by adjuncts, as pots seem to divide one space.',
          selected: true,
        },
        {
          id: 'src-atman-bs243',
          title: 'Brahma-sūtra-bhāṣya II.3.43',
          url: 'https://www.wisdomlib.org/hinduism/book/brahma-sutras-thibaut/d/doc63940.html',
          kind: 'web',
          authors: 'Śaṅkara',
          year: 'c. 8th century CE',
          abstract:
            'The jīva is a part only as it were, because a partless Self cannot be numerically many.',
          selected: true,
        },
        {
          id: 'src-atman-chu621',
          title: 'Chāndogya Upaniṣad 6.2.1, with Śaṅkara’s bhāṣya',
          url: 'https://www.wisdomlib.org/hinduism/book/chandogya-upanishad-english/d/doc239260.html',
          kind: 'web',
          authors: 'Chāndogya Upaniṣad; Śaṅkara (bhāṣya)',
          year: 'c. 7th–6th century BCE',
          abstract:
            'Ekam eva denies another of the same kind; advitīyam denies a second of a different kind.',
          selected: true,
        },
        {
          id: 'src-atman-bu4515',
          title: 'Bṛhadāraṇyaka Upaniṣad 4.5.15',
          url: 'https://upanishads.org.in/u/brihadaranyaka/p/4.5.15',
          kind: 'web',
          authors: 'Bṛhadāraṇyaka Upaniṣad (Yājñavalkya)',
          year: 'c. 8th–7th century BCE',
          abstract:
            'Where all is the Self alone, there is no second who could be counted as another self.',
          selected: true,
        },
        {
          id: 'src-atman-bu1410',
          title: 'Bṛhadāraṇyaka Upaniṣad 1.4.10',
          kind: 'web',
          authors: 'Bṛhadāraṇyaka Upaniṣad',
          year: 'c. 8th–7th century BCE',
          abstract: 'In the beginning this was Brahman alone; aham brahmāsmi.',
          selected: false,
        },
        {
          id: 'src-atman-mand7',
          title: 'Māṇḍūkya Upaniṣad 7',
          kind: 'web',
          authors: 'Māṇḍūkya Upaniṣad',
          year: 'c. 6th–1st century BCE',
          abstract: 'Turīya, the non-dual fourth, is not one among many states.',
          selected: false,
        },
        {
          id: 'src-atman-chu614',
          title: 'Chāndogya Upaniṣad 6.1.4',
          kind: 'web',
          authors: 'Chāndogya Upaniṣad',
          year: 'c. 7th–6th century BCE',
          abstract: 'By one lump of clay every clay thing is known; modification is only a name.',
          selected: false,
        },
        {
          id: 'src-atman-gita132',
          title: 'Bhagavad Gītā 13.2, with Śaṅkara’s bhāṣya',
          kind: 'web',
          authors: 'Bhagavad Gītā; Śaṅkara (bhāṣya)',
          year: 'c. 8th century CE',
          abstract: 'The knower of the field in all fields is one.',
          selected: false,
        },
        {
          id: 'src-atman-ait111',
          title: 'Aitareya Upaniṣad 1.1.1',
          kind: 'web',
          authors: 'Aitareya Upaniṣad',
          year: 'c. 8th–6th century BCE',
          abstract: 'In the beginning this was the Self, one only.',
          selected: false,
        },
        {
          id: 'src-atman-katha',
          title: 'Kaṭha Upaniṣad 2.2.12',
          kind: 'web',
          authors: 'Kaṭha Upaniṣad',
          year: 'c. 5th century BCE',
          abstract: 'One controller, the inner self of all beings.',
          selected: false,
        },
      ],
      approvedSources: [
        {
          id: 'src-atman-gaudapada',
          title: 'Māṇḍūkya Kārikā 3.3–3.6',
          url: 'https://www.wisdomlib.org/hinduism/book/mandukya-upanishad-karika-bhashya/d/doc143676.html',
          kind: 'web',
          authors: 'Gauḍapāda',
          year: 'c. 6th century CE',
          abstract:
            'Many jīvas are one Ātman delimited by adjuncts, as pots seem to divide one space.',
          selected: true,
        },
        {
          id: 'src-atman-bs243',
          title: 'Brahma-sūtra-bhāṣya II.3.43',
          url: 'https://www.wisdomlib.org/hinduism/book/brahma-sutras-thibaut/d/doc63940.html',
          kind: 'web',
          authors: 'Śaṅkara',
          year: 'c. 8th century CE',
          abstract:
            'The jīva is a part only as it were, because a partless Self cannot be numerically many.',
          selected: true,
        },
        {
          id: 'src-atman-chu621',
          title: 'Chāndogya Upaniṣad 6.2.1, with Śaṅkara’s bhāṣya',
          url: 'https://www.wisdomlib.org/hinduism/book/chandogya-upanishad-english/d/doc239260.html',
          kind: 'web',
          authors: 'Chāndogya Upaniṣad; Śaṅkara (bhāṣya)',
          year: 'c. 7th–6th century BCE',
          abstract:
            'Ekam eva denies another of the same kind; advitīyam denies a second of a different kind.',
          selected: true,
        },
        {
          id: 'src-atman-bu4515',
          title: 'Bṛhadāraṇyaka Upaniṣad 4.5.15',
          url: 'https://upanishads.org.in/u/brihadaranyaka/p/4.5.15',
          kind: 'web',
          authors: 'Bṛhadāraṇyaka Upaniṣad (Yājñavalkya)',
          year: 'c. 8th–7th century BCE',
          abstract:
            'Where all is the Self alone, there is no second who could be counted as another self.',
          selected: true,
        },
      ],
      linkedReviewNoteId: 'note-lit-atman',
    },
    messages: [
      {
        id: 'atman-msg-user',
        role: 'user',
        content:
          'According to Advaita Vedanta, why is the Atman Self numerically one and not many?',
        timestamp: 'Today',
      },
      {
        id: 'atman-msg-sources',
        role: 'assistant',
        model: 'anthropic/claude-3.7-sonnet',
        timestamp: 'Today',
        tokens: 420,
        cost: '$0.0018',
        content:
          'Here are ten sources that speak to numerical oneness of the Self. Tell me which to keep.\n\n1. Gauḍapāda, Māṇḍūkya Kārikā 3.3–3.6 — many jīvas are one Ātman, as pots seem to divide one space\n2. Śaṅkara, Brahma-sūtra-bhāṣya II.3.43 — the jīva is a “part” only as it were, because a partless Self cannot be many\n3. Chāndogya Upaniṣad 6.2.1, with Śaṅkara — ekam eva advitīyam, one only, without a second\n4. Bṛhadāraṇyaka Upaniṣad 4.5.15 — where all is the Self, there is no second who could be counted\n5. Bṛhadāraṇyaka Upaniṣad 1.4.10 — in the beginning this was Brahman alone\n6. Māṇḍūkya Upaniṣad 7 — turīya, the non-dual fourth, is not one state among many\n7. Chāndogya Upaniṣad 6.1.4 — by one lump of clay every clay thing is known; difference is only a name\n8. Bhagavad Gītā 13.2, with Śaṅkara — the knower of the field in all fields is one\n9. Aitareya Upaniṣad 1.1.1 — in the beginning this was the Self, one only\n10. Kaṭha Upaniṣad 2.2.12 — one controller, the inner self of all beings',
      },
      {
        id: 'atman-msg-accept',
        role: 'user',
        content:
          'Use only these four:\n\n1. Gauḍapāda, Māṇḍūkya Kārikā 3.3–3.6\n2. Śaṅkara, Brahma-sūtra-bhāṣya II.3.43\n3. Chāndogya Upaniṣad 6.2.1, with Śaṅkara\n4. Bṛhadāraṇyaka Upaniṣad 4.5.15',
        timestamp: 'Today',
      },
      {
        id: 'atman-msg-done',
        role: 'assistant',
        model: 'anthropic/claude-3.7-sonnet',
        timestamp: 'Today',
        tokens: 186,
        cost: '$0.0009',
        literatureKind: 'literature_complete',
        createdFileId: 'note-lit-atman',
        content:
          'I saved the literature review from those four sources in Literature Review — Atman is one.md.',
      },
    ],
  },
  {
    id: 'chat-architecture',
    name: 'Brainstorm BlockNote Sync.json',
    folder: CHATS_FOLDER,
    type: 'chat',
    extension: '.json',
    icon: '',
    updatedAt: 'Just now',
    localPath: '~/Documents/DaedalusVault/chats/Brainstorm BlockNote Sync.json',
    selectedModel: 'anthropic/claude-3.7-sonnet',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'How should we structure local persistence between BlockNote blocks and plain .md files in our Electron app?',
        timestamp: '1:42 PM',
        contextRefs: ['note-welcome'],
      },
      {
        id: 'msg-2',
        role: 'assistant',
        model: 'anthropic/claude-3.7-sonnet',
        timestamp: '1:42 PM',
        tokens: 318,
        cost: '$0.0014',
        content: `Based on **@Local AI Workspace Spec.md**, the cleanest pattern for a local-first macOS Electron app is:\n\n1. **Canonical Markdown on Disk (\`.md\`)**: Serialize BlockNote's document tree to lossless Markdown on every debounced keystroke (250ms) via Electron IPC \`fs.writeFile\`.\n2. **Block ID Preservation**: Keep lightweight HTML comments or frontmatter metadata only when custom block attributes are needed.\n3. **JSON Chat Transcripts (\`.json\`)**: Store AI threads with OpenRouter model metadata, token usage, and linked note references so every chat is inspectable and portable.`,
        suggestedBlocks: [
          {
            id: 'sb-1',
            type: 'h2',
            content: 'Persistence Pipeline (Drafted by AI)',
          },
          {
            id: 'sb-2',
            type: 'bullet',
            content: 'Debounce BlockNote editor state changes by 250ms and write UTF-8 .md via Electron IPC',
          },
          {
            id: 'sb-3',
            type: 'bullet',
            content: 'Watch local folder with chokidar to hot-reload external file edits without losing cursor position',
          },
        ],
      },
    ],
  },
  {
    id: 'chat-prompts',
    name: 'OpenRouter Prompt Routing.json',
    folder: CHATS_FOLDER,
    type: 'chat',
    extension: '.json',
    icon: '',
    updatedAt: 'Yesterday',
    localPath: '~/Documents/DaedalusVault/chats/OpenRouter Prompt Routing.json',
    selectedModel: 'deepseek/deepseek-r1',
    messages: [
      {
        id: 'msg-10',
        role: 'user',
        content: 'Compare using DeepSeek R1 vs Claude 3.7 Sonnet via OpenRouter for summarizing long research notes.',
        timestamp: 'Yesterday',
        contextRefs: ['note-meeting'],
      },
      {
        id: 'msg-11',
        role: 'assistant',
        model: 'deepseek/deepseek-r1',
        timestamp: 'Yesterday',
        tokens: 412,
        cost: '$0.0008',
        content: `When routing through **OpenRouter**:\n\n- **DeepSeek R1** excels at synthesizing contradictions across multiple interviews in **@User Research Synthesis.md** at ~1/6th the token cost.\n- **Claude 3.7 Sonnet** produces cleaner, ready-to-paste BlockNote prose and structured action items.\n\nYou can switch between models per message right from the composer header!`,
        suggestedBlocks: [
          {
            id: 'sb-10',
            type: 'callout',
            calloutIcon: '💡',
            content: 'Tip: Route synthesis tasks to DeepSeek R1 and final document polishing to Claude 3.7 Sonnet via OpenRouter.',
          },
        ],
      },
    ],
  },
  createReferencesNote(),
  createDaedalusEnvFile(),
  createDaedalusWorkspaceFile(),
];

export function serializeBlocksToMarkdown(file: WorkspaceFile): string {
  const header = `---\ntitle: "${file.name.replace(/\.md$/, '')}"\nicon: "${file.icon}"\nupdated: "${file.updatedAt}"\npath: "${file.localPath}"\n---\n\n`;
  const body = (file.blocks || [])
    .map((b) => {
      switch (b.type) {
        case 'h1':
          return `# ${b.content}`;
        case 'h2':
          return `## ${b.content}`;
        case 'h3':
          return `### ${b.content}`;
        case 'bullet':
          return `- ${b.content}`;
        case 'todo':
          return `- [${b.checked ? 'x' : ' '}] ${b.content}`;
        case 'callout':
          return `> ${b.calloutIcon || '💡'} **Note:** ${b.content}`;
        case 'code':
          return `\`\`\`${b.language || 'text'}\n${b.content}\n\`\`\``;
        case 'divider':
          return `---`;
        case 'referencesTable':
          return serializeReferencesToMarkdown(b.records ?? []).trimEnd();
        case 'paperCard': {
          const meta = [
            `title="${(b.paperTitle || '').replace(/"/g, '\\"')}"`,
            b.paperUrl ? `url="${b.paperUrl}"` : null,
            b.paperAuthors ? `authors="${b.paperAuthors}"` : null,
            b.paperYear ? `year="${b.paperYear}"` : null,
            b.sourceKind ? `kind="${b.sourceKind}"` : null,
            b.sourceId ? `sourceId="${b.sourceId}"` : null,
          ]
            .filter(Boolean)
            .join(' ');
          return `::: paperCard ${meta}\n${b.content}\n:::`;
        }
        default:
          return b.content;
      }
    })
    .join('\n\n');
  return header + body + '\n';
}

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

export function parseReferencesMarkdown(md: string): ReferenceRecord[] {
  const lines = md.split('\n');
  const tableStart = lines.findIndex((l) => l.trim().startsWith('| claim |'));
  if (tableStart === -1) return [];

  const headerCells = lines[tableStart]
    .split('|')
    .map((c) => c.trim())
    .filter(Boolean);
  const bodyLines = lines.slice(tableStart + 2).filter((l) => l.trim().startsWith('|'));

  return bodyLines.map((line, idx) => {
    const cells = line
      .split('|')
      .map((c) => c.trim())
      .filter((_, i, arr) => i > 0 && i < arr.length - 1);
    const row: Record<string, string> = {};
    headerCells.forEach((key, i) => {
      row[key] = cells[i] ?? '';
    });
    return {
      id: `ref-parsed-${idx}`,
      claim: row.claim ?? '',
      paper_title: row.paper_title ?? '',
      authors: row.authors ?? '',
      year: row.year ?? '',
      url: row.url ?? '',
      doi: row.doi || undefined,
      venue: row.venue || undefined,
      quote: row.quote || undefined,
      tags: row.tags ? row.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      lit_review_note_id: row.lit_review_note_id || undefined,
      created_at: row.created_at || new Date().toISOString().slice(0, 10),
    };
  });
}

export function serializeChatToJson(file: WorkspaceFile): string {
  const payload: Record<string, unknown> = {
    schema: 'daedalus.chat.v1',
    file: file.name,
    localPath: file.localPath,
    updatedAt: file.updatedAt,
    openRouterConfig: {
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      activeModel: file.selectedModel || 'anthropic/claude-3.7-sonnet',
      temperature: 0.7,
    },
    chatMode: file.chatMode || 'agent',
    literature: file.literature,
    messages: file.messages || [],
  };
  if (file.project) payload.project = file.project;
  return JSON.stringify(payload, null, 2);
}

export function defaultProjectsUiConfig(): ProjectsUiConfig {
  return { active: null, order: [] };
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
