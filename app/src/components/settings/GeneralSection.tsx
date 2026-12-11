import type { Dispatch, RefObject, SetStateAction } from 'react';
import { AnchoredEmojiPicker } from '../EmojiPicker';
import { nameFieldClass, SettingsHeading, SettingsRow } from './chrome';

export function GeneralSection({
  nameDraft,
  setNameDraft,
  commitName,
  workspaceName,
  workspaceEmoji,
  userNameDraft,
  setUserNameDraft,
  commitUserName,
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
  userNameDraft: string;
  setUserNameDraft: Dispatch<SetStateAction<string>>;
  commitUserName: () => void;
  onUpdateWorkspace: (patch: { name?: string; emoji?: string }) => void;
  emojiOpen: boolean;
  setEmojiOpen: Dispatch<SetStateAction<boolean>>;
  emojiAnchorRef: RefObject<HTMLButtonElement>;
}) {
  return (
    <>
      <SettingsHeading title="General">
        Workspace and user names, and the workspace icon. Stored in workspace.json.
      </SettingsHeading>
      <div className="mt-4">
        <SettingsRow
          label="Workspace Name"
          hint="Shown on the sidebar profile button."
          htmlFor="workspace-name"
        >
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
            className={`${nameFieldClass} min-w-0 flex-1`}
          />
        </SettingsRow>
        <SettingsRow
          label="User Name"
          hint="Shown as the author of your comments."
          htmlFor="user-name"
        >
          <input
            id="user-name"
            aria-label="User name"
            type="text"
            value={userNameDraft}
            onChange={(event) => setUserNameDraft(event.target.value)}
            onBlur={commitUserName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitUserName();
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                commitUserName();
              }
            }}
            placeholder="User name"
            spellCheck={false}
            autoComplete="off"
            className={`${nameFieldClass} min-w-0 flex-1`}
          />
        </SettingsRow>
        <SettingsRow label="Icon" hint="Emoji shown next to the workspace name.">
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
        </SettingsRow>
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
