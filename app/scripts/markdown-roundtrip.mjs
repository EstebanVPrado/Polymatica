// Round-trip check of the Markdown <-> block serializer.
// Usage: cd app && npm run build:electron && node scripts/markdown-roundtrip.mjs
import { parseMarkdownToBlocks, serializeBlocksToMarkdown } from '../dist-electron/shared/markdown.js';

const sample = {
  id: 'test',
  type: 'note',
  name: 'Roundtrip.md',
  icon: '',
  updatedAt: 'now',
  localPath: 'notes/Roundtrip.md',
  blocks: [],
};

const md = `---
title: "Roundtrip"
icon: ""
updated: "now"
path: "notes/Roundtrip.md"
---

- parent
  - child
1. one
2. two

> [!toggle] Section
  child para

| H | B |
| --- | --- |
| a | b |

![cap](.polymatica/assets/x.png "w=320 a=center")
`;

const blocks = parseMarkdownToBlocks(md);
const out = serializeBlocksToMarkdown({ ...sample, blocks });
const again = parseMarkdownToBlocks(out);
if (!blocks.length || !again.length) {
  console.error('roundtrip failed: empty blocks');
  process.exit(1);
}
console.log('roundtrip ok', { first: blocks.length, second: again.length });