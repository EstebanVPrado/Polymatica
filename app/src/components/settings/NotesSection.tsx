import { writeNewNotePosition, type NewNotePosition } from '@shared/notePosition';

export function NotesSection({ notePosition }: { notePosition: NewNotePosition }) {
  return (
    <>
      <h1 className="text-base font-semibold text-zinc-900">Notes</h1>
      <p className="mt-1 text-sm text-zinc-500">How notes are created in this workspace.</p>
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
          <div className="min-w-0 flex-1 basis-52">
            <div className="text-sm text-zinc-900">New note position</div>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Where a new note is inserted among its siblings. Remembered on this machine.
            </p>
          </div>
          <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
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
          </div>
        </div>
      </div>
    </>
  );
}
