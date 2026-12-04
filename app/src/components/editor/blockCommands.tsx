import {
  AlertCircle,
  Bookmark,
  CheckSquare,
  ChevronRight,
  Code,
  Columns2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { BlockType } from '@shared/types';

export type BlockCommand = {
  type: BlockType;
  label: string;
  desc: string;
  keywords: string[];
  icon: ReactNode;
};

export const BLOCK_COMMANDS: BlockCommand[] = [
  { type: 'paragraph', label: 'Text', desc: 'Plain text', keywords: ['paragraph', 'text', 'plain'], icon: <Type className="w-4 h-4" /> },
  { type: 'h1', label: 'Heading 1', desc: 'Large heading', keywords: ['h1', 'heading', 'title', 'large'], icon: <Heading1 className="w-4 h-4" /> },
  { type: 'h2', label: 'Heading 2', desc: 'Medium heading', keywords: ['h2', 'heading', 'subtitle'], icon: <Heading2 className="w-4 h-4" /> },
  { type: 'h3', label: 'Heading 3', desc: 'Small heading', keywords: ['h3', 'heading', 'small'], icon: <Heading3 className="w-4 h-4" /> },
  { type: 'bullet', label: 'Bulleted list', desc: 'A simple bulleted list', keywords: ['bullet', 'list', 'ul'], icon: <List className="w-4 h-4" /> },
  { type: 'todo', label: 'To-do list', desc: 'Track tasks with a checkbox', keywords: ['todo', 'task', 'check', 'checkbox'], icon: <CheckSquare className="w-4 h-4" /> },
  { type: 'callout', label: 'Callout', desc: 'Highlight an important note', keywords: ['callout', 'note', 'alert'], icon: <AlertCircle className="w-4 h-4" /> },
  { type: 'code', label: 'Code', desc: 'A snippet of code', keywords: ['code', 'snippet'], icon: <Code className="w-4 h-4" /> },
  { type: 'numbered', label: 'Numbered list', desc: 'A numbered list', keywords: ['numbered', 'ol', 'ordered'], icon: <ListOrdered className="w-4 h-4" /> },
  { type: 'toggle', label: 'Toggle list', desc: 'Toggles hide nested blocks', keywords: ['toggle', 'accordion'], icon: <ChevronRight className="w-4 h-4" /> },
  { type: 'quote', label: 'Quote', desc: 'Capture a quote', keywords: ['quote', 'blockquote'], icon: <Quote className="w-4 h-4" /> },
  { type: 'divider', label: 'Divider', desc: 'Visual divider', keywords: ['divider', 'hr', 'line'], icon: <Minus className="w-4 h-4" /> },
  { type: 'page', label: 'Subpage', desc: 'Create a child page', keywords: ['page', 'subpage', 'child'], icon: <FileText className="w-4 h-4" /> },
  { type: 'image', label: 'Image', desc: 'Upload an image', keywords: ['image', 'photo', 'picture'], icon: <ImageIcon className="w-4 h-4" /> },
  { type: 'bookmark', label: 'Bookmark', desc: 'Save a link preview', keywords: ['bookmark', 'embed', 'url'], icon: <Bookmark className="w-4 h-4" /> },
  { type: 'table', label: 'Table', desc: 'Simple table', keywords: ['table'], icon: <Table className="w-4 h-4" /> },
  { type: 'columnList', label: 'Columns', desc: '2-column layout', keywords: ['column', 'columns'], icon: <Columns2 className="w-4 h-4" /> },
];

export type OpenMenu = {
  blockId: string;
  query: string;
  fromButton: boolean;
  options: BlockCommand[];
};

export function createBlockId() {
  return `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isTextBlock(type: BlockType) {
  return (
    type === 'paragraph' ||
    type === 'h1' ||
    type === 'h2' ||
    type === 'h3' ||
    type === 'bullet' ||
    type === 'todo' ||
    type === 'callout' ||
    type === 'code' ||
    type === 'numbered' ||
    type === 'quote' ||
    type === 'toggle'
  );
}

export function applyMarkdownShortcut(value: string): { content: string; type?: BlockType } | null {
  if (value === '# ') return { content: '', type: 'h1' };
  if (value === '## ') return { content: '', type: 'h2' };
  if (value === '### ') return { content: '', type: 'h3' };
  if (value === '- ') return { content: '', type: 'bullet' };
  if (value === '1. ') return { content: '', type: 'numbered' };
  if (value === '[] ') return { content: '', type: 'todo' };
  if (value === '> ') return { content: '', type: 'quote' };
  if (value === '```') return { content: '', type: 'code' };
  return null;
}

export function acceptsSlashMenu(type: BlockType) {
  return isTextBlock(type) && type !== 'code';
}

export function getSlashCommand(content: string): { query: string; start: number } | null {
  const match = /(?:^|\s)\/([^\s]*)$/.exec(content);
  if (!match) return null;
  return { query: match[1], start: content.length - match[1].length - 1 };
}

export function filterBlockCommands(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return BLOCK_COMMANDS;
  const ranked = BLOCK_COMMANDS.map((item, index) => {
    const fields = [item.label, item.type, ...item.keywords].map((field) => field.toLowerCase());
    const starts = fields.some(
      (field) => field.startsWith(q) || field.split(/\s+/).some((word) => word.startsWith(q))
    );
    const includes = fields.some((field) => field.includes(q));
    return { item, index, rank: starts ? 0 : includes ? 1 : 2 };
  }).filter((row) => row.rank < 2);
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((row) => row.item);
}

