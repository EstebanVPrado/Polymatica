import { writeNewNotePosition, type NewNotePosition } from '@shared/notePosition';
import { SettingsHeading, SettingsRow } from './chrome';

export function NotesSection({ notePosition }: { notePosition: NewNotePosition }) {
  return (
    <>
      <SettingsHeading title="Notes">How notes are created in this workspace.</SettingsHeading>
      <div className="mt-4">
        <SettingsRow
          label="New note position"
          hint="Where a new note is inserted among its siblings. Remembered on this machine."
        >
          <div
            role="radiogroup"
            aria-label="New note position"
            className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5"
          >
            {(['top', 'bottom'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={notePosition === value}
                onClick={() => writeNewNotePosition(value)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs ${
                  notePosition === value
                    ? 'bg-white font-medium text-zinc-900 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {value === 'top' ? 'Top' : 'Bottom'}
              </button>
            ))}
          </div>
        </SettingsRow>
      </div>
    </>
  );
}
