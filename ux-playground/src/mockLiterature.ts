import {
  LiteratureSource,
  NoteBlock,
  SourceChip,
  SourceKind,
  WorkspaceFile,
} from './mockData';

const MOCK_CATALOG: Omit<LiteratureSource, 'id' | 'selected'>[] = [
  {
    title: 'Attention Is All You Need',
    url: 'https://arxiv.org/abs/1706.03762',
    kind: 'web',
    authors: 'Vaswani et al.',
    year: '2017',
    abstract: 'Introduces the Transformer architecture for sequence modeling.',
  },
  {
    title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
    url: 'https://arxiv.org/abs/2005.11401',
    kind: 'web',
    authors: 'Lewis et al.',
    year: '2020',
    abstract: 'Combines parametric and non-parametric memory for grounded generation.',
  },
  {
    title: 'Lost in the Middle: How Language Models Use Long Contexts',
    url: 'https://arxiv.org/abs/2307.03172',
    kind: 'web',
    authors: 'Liu et al.',
    year: '2023',
    abstract: 'Performance degrades when relevant information sits in the middle of long prompts.',
  },
  {
    title: 'A Survey on Large Language Model based Autonomous Agents',
    url: 'https://arxiv.org/abs/2309.11455',
    kind: 'web',
    authors: 'Wang et al.',
    year: '2023',
    abstract: 'Frames planning, memory, and tool use for LLM agents.',
  },
  {
    title: 'CRAG — Comprehensive RAG Benchmark',
    url: 'https://arxiv.org/abs/2401.15117',
    kind: 'web',
    authors: 'Yang et al.',
    year: '2024',
    abstract: 'Benchmarks retrieval quality for production RAG stacks.',
  },
];

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function mockSuggestSources(researchQuestion: string): LiteratureSource[] {
  const keywords = researchQuestion.toLowerCase();
  const ranked = [...MOCK_CATALOG].sort((a, b) => {
    const score = (item: (typeof MOCK_CATALOG)[0]) => {
      const hay = `${item.title} ${item.abstract}`.toLowerCase();
      let s = 0;
      for (const token of keywords.split(/\s+/).filter((w) => w.length > 3)) {
        if (hay.includes(token)) s += 1;
      }
      return s;
    };
    return score(b) - score(a);
  });

  return ranked.slice(0, 4).map((item, i) => ({
    ...item,
    id: uid('src'),
    selected: i < 3,
  }));
}

export function chipsToLiteratureSources(
  chips: SourceChip[],
  files: WorkspaceFile[]
): LiteratureSource[] {
  return chips.map((chip) => {
    if (chip.kind === 'local' && chip.localFileId) {
      const file = files.find((f) => f.id === chip.localFileId);
      return {
        id: chip.id,
        title: file?.name.replace(/\.md$/, '') || chip.label,
        localFileId: chip.localFileId,
        kind: 'local' as SourceKind,
        selected: true,
        url: file?.localPath,
      };
    }
    const isDoi = chip.url?.includes('doi.org');
    return {
      id: chip.id,
      title: chip.label,
      url: chip.url,
      kind: (chip.kind === 'url' ? (isDoi ? 'url' : 'web') : chip.kind) as SourceKind,
      selected: true,
      authors: 'Unknown',
      year: 'n.d.',
    };
  });
}

function relationText(question: string, source: LiteratureSource): string {
  const snippet = source.abstract || source.title;
  return `In the context of “${question.slice(0, 120)}${question.length > 120 ? '…' : ''}”, this source is relevant because it discusses ${snippet?.slice(0, 140)}…`;
}

export function buildLiteratureReviewNote(
  researchQuestion: string,
  sources: LiteratureSource[]
): { title: string; blocks: NoteBlock[] } {
  const shortQ =
    researchQuestion.length > 48 ? `${researchQuestion.slice(0, 45)}…` : researchQuestion;
  const title = `Literature Review — ${shortQ}.md`;

  const blocks: NoteBlock[] = [
    {
      id: uid('b'),
      type: 'h1',
      content: 'Literature overview',
    },
    {
      id: uid('b'),
      type: 'paragraph',
      content: `Research question: ${researchQuestion}`,
    },
    {
      id: uid('b'),
      type: 'paragraph',
      content: `Synthesized from ${sources.length} approved source${sources.length === 1 ? '' : 's'} (mock retrieval). Each card below explains how the work relates to your question.`,
    },
    {
      id: uid('b'),
      type: 'h2',
      content: 'Sources',
    },
    ...sources.map((source) => ({
      id: uid('pc'),
      type: 'paperCard' as const,
      content: relationText(researchQuestion, source),
      paperTitle: source.title,
      paperUrl: source.url || (source.localFileId ? `local://${source.localFileId}` : ''),
      paperAuthors: source.authors || '—',
      paperYear: source.year || '—',
      paperAbstract: source.abstract,
      sourceKind: source.kind,
      sourceId: source.id,
    })),
  ];

  return { title, blocks };
}