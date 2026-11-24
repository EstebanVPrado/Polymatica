import React from 'react';
import { Plus, Trash2, BookMarked } from 'lucide-react';
import { ReferenceRecord } from '@shared/types';

interface ReferencesTableProps {
  records: ReferenceRecord[];
  onChange: (next: ReferenceRecord[], logDetail: string) => void;
}

const COLUMNS: { key: keyof ReferenceRecord; label: string; wide?: boolean }[] = [
  { key: 'claim', label: 'Claim', wide: true },
  { key: 'paper_title', label: 'Paper title', wide: true },
  { key: 'authors', label: 'Authors' },
  { key: 'year', label: 'Year' },
  { key: 'url', label: 'URL', wide: true },
  { key: 'doi', label: 'DOI' },
  { key: 'venue', label: 'Venue' },
  { key: 'quote', label: 'Quote', wide: true },
  { key: 'tags', label: 'Tags' },
  { key: 'lit_review_note_id', label: 'Lit review note' },
  { key: 'created_at', label: 'Created' },
];

function tagsToString(tags: string[] | undefined): string {
  return (tags ?? []).join(', ');
}

function parseTags(raw: string): string[] {
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export const ReferencesTable: React.FC<ReferencesTableProps> = ({ records, onChange }) => {
  const updateField = (
    id: string,
    key: keyof ReferenceRecord,
    raw: string
  ) => {
    const next = records.map((r) => {
      if (r.id !== id) return r;
      if (key === 'tags') {
        return { ...r, tags: parseTags(raw) };
      }
      return { ...r, [key]: raw };
    });
    onChange(next, `Updated row ${id} (${String(key)})`);
  };

  const addRow = () => {
    const row: ReferenceRecord = {
      id: `ref-${Date.now()}`,
      claim: '',
      paper_title: '',
      authors: '',
      year: '',
      url: '',
      tags: [],
      created_at: new Date().toISOString().slice(0, 10),
    };
    onChange([row, ...records], 'Added empty reference row');
  };

  const deleteRow = (id: string) => {
    onChange(
      records.filter((r) => r.id !== id),
      `Deleted reference ${id}`
    );
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-200 bg-zinc-50/80">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-teal-800">
          <BookMarked className="w-3.5 h-3.5" />
          References
        </div>
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-medium transition cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Add row
        </button>
      </div>
      <div className="overflow-auto">
        <div className="overflow-hidden">
          <table className="min-w-[1200px] w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-100/90 text-[10px] uppercase tracking-wide text-zinc-500 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-2 w-8 border-b border-zinc-200" />
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={`px-2 py-2 border-b border-zinc-200 font-semibold ${
                      col.wide ? 'min-w-[180px]' : 'min-w-[90px]'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length + 1}
                    className="px-4 py-8 text-center text-zinc-400 italic"
                  >
                    No references yet — add a row or save a claim from a literature review card.
                  </td>
                </tr>
              )}
              {records.map((row) => (
                <tr key={row.id} className="border-b border-zinc-100 hover:bg-zinc-50/80">
                  <td className="px-1 py-1 align-top">
                    <button
                      type="button"
                      onClick={() => deleteRow(row.id)}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                  {COLUMNS.map((col) => {
                    const value =
                      col.key === 'tags'
                        ? tagsToString(row.tags)
                        : String(row[col.key] ?? '');
                    return (
                      <td key={col.key} className="px-1 py-1 align-top">
                        <input
                          type="text"
                          value={value}
                          onChange={(e) => updateField(row.id, col.key, e.target.value)}
                          className="w-full px-2 py-1.5 rounded-md border border-transparent hover:border-zinc-200 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-200 bg-transparent text-zinc-800 focus:outline-none"
                          placeholder={col.label}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};