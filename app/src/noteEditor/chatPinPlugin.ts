import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export type ChatPinRange = { from: number; to: number };

export const CHAT_PIN_PLUGIN_KEY = new PluginKey<ChatPinRange | null>('polymatica-chat-pin');

/**
 * Inline highlight over the pinned range, split so every piece stays inside one
 * text block. An inline decoration cannot span block boundaries.
 */
function pinDecorations(state: EditorState, pin: ChatPinRange): DecorationSet {
  const { doc } = state;
  const from = Math.max(0, Math.min(pin.from, pin.to));
  const to = Math.min(doc.content.size, Math.max(pin.from, pin.to));
  if (from >= to) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const start = Math.max(from, pos + 1);
    const end = Math.min(to, pos + node.content.size + 1);
    if (start < end) {
      decorations.push(Decoration.inline(start, end, { class: 'polymatica-chat-pin' }));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Paints the passage the user sent to chat. It stays painted after focus moves
 * to the sidebar, and clears on the next edit in the body. A pointer press in
 * the body clears it as well (see `NoteBlockNoteCanvas`).
 */
export function createChatPinPlugin(): Plugin<ChatPinRange | null> {
  return new Plugin<ChatPinRange | null>({
    key: CHAT_PIN_PLUGIN_KEY,
    state: {
      init: () => null,
      apply(tr, value) {
        const meta = tr.getMeta(CHAT_PIN_PLUGIN_KEY) as ChatPinRange | null | undefined;
        if (meta !== undefined) return meta;
        if (value && tr.docChanged) return null;
        return value;
      },
    },
    props: {
      decorations(state) {
        const pin = CHAT_PIN_PLUGIN_KEY.getState(state);
        return pin ? pinDecorations(state, pin) : DecorationSet.empty;
      },
    },
  });
}
