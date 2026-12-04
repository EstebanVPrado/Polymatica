import { writeShowConversationCost } from '@shared/conversationCost';

export function ChatSection({ showChatCost }: { showChatCost: boolean }) {
  return (
    <>
      <h1 className="text-base font-semibold text-zinc-900">Chat</h1>
      <p className="mt-1 text-sm text-zinc-500">How chats are displayed in this workspace.</p>
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-zinc-200 py-3">
          <div className="min-w-0 flex-1 basis-52">
            <div className="text-sm text-zinc-900">Show chat cost</div>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Estimated price and token counts on each chat. Remembered on this machine.
            </p>
          </div>
          <div className="flex w-full items-center @2xl:w-96 @2xl:shrink-0">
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
          </div>
        </div>
      </div>
    </>
  );
}
