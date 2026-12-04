import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { NoteBlock } from '@shared/types';
import { NoteBlockNoteCanvas } from './src/noteEditor/NoteBlockNoteCanvas';

const initial: NoteBlock[] = [
  { id: 'b1', type: 'paragraph', content: 'alpha beta gamma' },
  { id: 'b2', type: 'paragraph', content: 'second block text' },
  { id: 'b3', type: 'paragraph', content: 'third block text' },
];

declare global {
  interface Window {
    __updates: number;
    __blocks: NoteBlock[];
  }
}

window.__updates = 0;
window.__blocks = initial;

function Probe() {
  const [blocks, setBlocks] = useState(initial);
  return (
    <div style={{ padding: 24 }}>
      <NoteBlockNoteCanvas
        fileId="probe"
        parentFileId="probe"
        blocks={blocks}
        onUpdateBlocks={(_id, next) => {
          window.__updates += 1;
          window.__blocks = next;
          setBlocks(next);
        }}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Probe />);
