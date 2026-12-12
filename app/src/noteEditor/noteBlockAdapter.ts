import type { NoteBlock } from '@shared/types';
import { createBlockId } from '@shared/noteBlockTree';
import {
  parseSuggestionRuns,
  serializeSuggestionRuns,
  type SuggestionAuthor,
  type SuggestionKind,
} from '@shared/suggestionText';

/** Loose BlockNote block shape for schema-agnostic adapters. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type BnPartialBlock = Record<string, any>;

const NATIVE_TYPES = new Set([
  'paragraph',
  'h1',
  'h2',
  'h3',
  'bullet',
  'numbered',
  'todo',
  'quote',
  'code',
  'image',
  'callout',
  'toggle',
  'divider',
  'page',
]);

type SuggestionMark = { kind: SuggestionKind; author: SuggestionAuthor };

function suggestionOf(styles: unknown): SuggestionMark | undefined {
  if (!styles || typeof styles !== 'object') return undefined;
  const record = styles as { suggestionDelete?: unknown; suggestionInsert?: unknown };
  const author = (value: unknown): SuggestionAuthor => (value === 'ai' ? 'ai' : 'user');
  if (record.suggestionDelete === true || typeof record.suggestionDelete === 'string') {
    return { kind: 'delete', author: author(record.suggestionDelete) };
  }
  if (record.suggestionInsert === true || typeof record.suggestionInsert === 'string') {
    return { kind: 'insert', author: author(record.suggestionInsert) };
  }
  return undefined;
}

/** ProseMirror rejects empty text nodes. An empty block is content omitted, not `{ text: "" }`. */
function textToInline(text: string | undefined | null) {
  if (!text) return undefined;
  const runs = parseSuggestionRuns(text).filter((run) => run.text.length > 0);
  if (!runs.length) return undefined;
  return runs.map((run) => ({
    type: 'text',
    text: run.text,
    styles:
      run.suggestion === 'insert'
        ? { suggestionInsert: run.author === 'ai' ? 'ai' : 'user' }
        : run.suggestion === 'delete'
          ? { suggestionDelete: run.author === 'ai' ? 'ai' : 'user' }
          : {},
  }));
}

function inlineToText(content: unknown): string {
  if (!content) return '';
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return serializeSuggestionRuns(
    content.map((item) => {
      if (typeof item === 'string') return { text: item };
      if (item && typeof item === 'object' && 'text' in item) {
        const text = (item as { text?: string }).text;
        const suggestion = suggestionOf((item as { styles?: unknown }).styles);
        return {
          text: typeof text === 'string' ? text : '',
          suggestion: suggestion?.kind,
          author: suggestion?.author,
        };
      }
      return { text: '' };
    })
  );
}

function noteBlockToPartial(block: NoteBlock): BnPartialBlock {
  const children = block.children?.map(noteBlockToPartial);
  const id = block.id;

  if (!NATIVE_TYPES.has(block.type)) {
    return {
      id,
      type: 'polymaticaLegacy',
      props: { payload: JSON.stringify(block) },
    };
  }

  switch (block.type) {
    case 'h1':
    case 'h2':
    case 'h3':
      return {
        id,
        type: 'heading',
        props: { level: block.type === 'h1' ? 1 : block.type === 'h2' ? 2 : 3 },
        content: textToInline(block.content),
        children,
      };
    case 'bullet':
      return {
        id,
        type: 'bulletListItem',
        content: textToInline(block.content),
        children,
      };
    case 'numbered':
      return {
        id,
        type: 'numberedListItem',
        content: textToInline(block.content),
        children,
      };
    case 'todo':
      return {
        id,
        type: 'checkListItem',
        props: { checked: Boolean(block.checked) },
        content: textToInline(block.content),
        children,
      };
    case 'quote':
      return {
        id,
        type: 'quote',
        content: textToInline(block.content),
        children,
      };
    case 'code':
      return {
        id,
        type: 'codeBlock',
        props: { language: block.language || 'text' },
        content: textToInline(block.content),
      };
    case 'image':
      return {
        id,
        type: 'image',
        props: {
          url: block.assetPath || '',
          caption: block.content || '',
          previewWidth: block.imageWidth ?? 512,
          textAlignment:
            block.imageAlign === 'center' ? 'center' : block.imageAlign === 'full' ? 'justify' : 'left',
        },
      };
    case 'callout':
      return {
        id,
        type: 'callout',
        props: { icon: block.calloutIcon || '💡' },
        content: textToInline(block.content),
        children,
      };
    case 'toggle':
      return {
        id,
        type: 'toggle',
        props: { toggleOpen: block.toggleOpen === true },
        content: textToInline(block.content),
        children,
      };
    case 'divider':
      return { id, type: 'divider' };
    case 'page':
      return {
        id,
        type: 'subpage',
        props: { noteId: block.linkTargetId || '', label: block.content || '' },
      };
    default:
      return {
        id,
        type: 'paragraph',
        content: textToInline(block.content),
        children,
      };
  }
}

function partialToNoteBlock(block: BnPartialBlock): NoteBlock {
  if (block.type === 'polymaticaLegacy') {
    const payload = block.props?.payload;
    if (typeof payload === 'string') {
      try {
        const parsed = JSON.parse(payload) as NoteBlock;
        if (parsed.id && parsed.type) return parsed;
      } catch {
        /* fall through */
      }
    }
    return { id: block.id ?? createBlockId(), type: 'paragraph', content: '' };
  }

  const children = Array.isArray(block.children) && block.children.length
    ? block.children.map(partialToNoteBlock)
    : undefined;
  const id = block.id ?? createBlockId();
  const content = inlineToText(block.content);

  switch (block.type) {
    case 'heading': {
      const level = block.props?.level ?? 1;
      const type = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
      return { id, type, content, children };
    }
    case 'bulletListItem':
      return { id, type: 'bullet', content, children };
    case 'numberedListItem':
      return { id, type: 'numbered', content, children };
    case 'checkListItem':
      return {
        id,
        type: 'todo',
        content,
        checked: Boolean(block.props?.checked),
        children,
      };
    case 'quote':
      return { id, type: 'quote', content, children };
    case 'codeBlock':
      return {
        id,
        type: 'code',
        content,
        language: String(block.props?.language || 'text'),
      };
    case 'image': {
      const props = block.props ?? {};
      const align =
        props.textAlignment === 'center'
          ? 'center'
          : props.textAlignment === 'justify'
            ? 'full'
            : 'left';
      return {
        id,
        type: 'image',
        content: String(props.caption || ''),
        assetPath: String(props.url || ''),
        imageWidth: props.previewWidth,
        imageAlign: align,
      };
    }
    case 'callout':
      return {
        id,
        type: 'callout',
        content,
        calloutIcon: String(block.props?.icon || '💡'),
        children,
      };
    case 'toggle':
      return {
        id,
        type: 'toggle',
        content,
        toggleOpen: block.props?.toggleOpen === true,
        children,
      };
    case 'divider':
      return { id, type: 'divider', content: '' };
    case 'subpage':
      return {
        id,
        type: 'page',
        content: String(block.props?.label ?? ''),
        linkTargetId: String(block.props?.noteId ?? ''),
      };
    default:
      return { id, type: 'paragraph', content, children };
  }
}

export function noteBlocksToPartialBlocks(blocks: NoteBlock[]): BnPartialBlock[] {
  if (!blocks.length) {
    return [{ type: 'paragraph' }];
  }
  return blocks.map(noteBlockToPartial);
}

export function partialBlocksToNoteBlocks(blocks: BnPartialBlock[]): NoteBlock[] {
  return blocks.map(partialToNoteBlock);
}