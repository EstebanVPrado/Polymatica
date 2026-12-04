import { writeShowConversationCost } from '@shared/conversationCost';
import { SettingsHeading, SettingsRow } from './chrome';

export function ChatSection({ showChatCost }: { showChatCost: boolean }) {
  return (
    <>
      <SettingsHeading title="Chat">How chats are displayed in this workspace.</SettingsHeading>
      <div className="mt-4">
        <SettingsRow
          label="Show chat cost"
          hint="Estimated price and token counts on each chat. Remembered on this machine."
        >
          <button
            type="button"
            role="switch"
            aria-checked={showChatCost}
            aria-label="Show chat cost"
            onClick={() => writeShowConversationCost(!showChatCost)}
            className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
              showChatCost ? 'bg-zinc-900' : 'bg-zinc-300'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                showChatCost ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </SettingsRow>
      </div>
    </>
  );
}
