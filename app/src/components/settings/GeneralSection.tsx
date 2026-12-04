import type { Dispatch, RefObject, SetStateAction } from 'react';
import { AnchoredEmojiPicker } from '../EmojiPicker';
import { nameFieldClass } from './chrome';

export function GeneralSection({
  nameDraft,
  setNameDraft,
  commitName,
  workspaceName,
  workspaceEmoji,
  onUpdateWorkspace,
  emojiOpen,
  setEmojiOpen,
  emojiAnchorRef,
}: {
  nameDraft: string;
  setNameDraft: Dispatch<SetStateAction<string>>;
  commitName: () => void;
  workspaceName: string;
  workspaceEmoji?: string;
  onUpdateWorkspace: (patch: { name?: string; emoji?: string }) => void;
  emojiOpen: boolean;
  setEmojiOpen: Dispatch<SetStateAction<boolean>>;
  emojiAnchorRef: RefObject<HTMLButtonElement>;
}) {
  return (
    <>
      <h1 className="text-base font-semibold text-zinc-900">General</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Name and icon for this workspace. Stored in workspace.json.
      </p>
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
          <div className="min-w-0 flex-1 basis-52">
            <label htmlFor="workspace-name" className="text-sm text-zinc-900">
              Name
            </label>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Shown on the sidebar profile button.
            </p>
          </div>
          <div className="w-full @2xl:w-96 @2xl:shrink-0">
            <input
              id="workspace-name"
              aria-label="Workspace name"
              type="text"
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitName();
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  commitName();
                }
              }}
              placeholder="Workspace name"
              spellCheck={false}
              autoComplete="off"
              className={nameFieldClass}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
          <div className="min-w-0 flex-1 basis-52">
            <div className="text-sm text-zinc-900">Icon</div>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Emoji shown next to the workspace name.
            </p>
          </div>
          <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
            <button
              ref={emojiAnchorRef}
              type="button"
              aria-label="Choose workspace icon"
              aria-expanded={emojiOpen}
              onClick={() => setEmojiOpen((open) => !open)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50"
            >
              {workspaceEmoji ? (
                <span className="text-xl leading-none">{workspaceEmoji}</span>
              ) : (
                <span className="text-sm font-semibold text-zinc-700">
                  {workspaceName.charAt(0).toUpperCase() || '•'}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
      {emojiOpen && (
        <AnchoredEmojiPicker
          anchor={emojiAnchorRef.current}
          current={workspaceEmoji}
          onClose={() => setEmojiOpen(false)}
          onSelect={(emoji, keepOpen) => {
            onUpdateWorkspace({ emoji });
            if (!keepOpen) setEmojiOpen(false);
          }}
          onRemove={
            workspaceEmoji
              ? () => {
                  onUpdateWorkspace({ emoji: '' });
                  setEmojiOpen(false);
                }
              : undefined
          }
        />
      )}
    </>
  );
}
