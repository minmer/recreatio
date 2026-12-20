/**
 * 2026-12-20 (owner: „for example the first conversation, that it's loaded for a more fluent using, especially on the app") — THE
 * CONVERSATIONS THAT WILL PROBABLY BE OPENED NEXT, kept ready on this device (`core/copies.ts`): who takes part, the last page of
 * messages, topics, the keys — and the pictures of the newest messages (`core/keptFiles.ts`).
 * <code>
 *   which    those with something new first, then the latest ones: SIX; archived ones never
 *   when     nobody waits (`core/ahead.ts`, `idle`): after the list came, and again when a conversation got a new message
 *   what not anything already here and not older than the conversation's last message; nothing at all where no copies may be kept
 * </code>
 * Only reading: no „seen" is said (that happens when a message is really on the screen, `reportChatSeen`).
 */

import { ahead, type AheadTask } from '../core/ahead';
import { callFrom, copiesOf } from '../core/copies';
import type { Ring } from '../core/keys';
import { native } from '../core/platform';
import { areaKeysFor, chatKeysOf, chatPath, lastMessages, loadChat, openMessage, type ChatRow, type SealedMessage } from './chat';
import { chatEndpoint } from './chatFeatures';
import { fetchAttachment, kindOf } from './Attachments';
import { loadTopics } from './chatTopics';

/** How many conversations lie ready. */
const CHATS = 6;
/** Pictures of the newest messages, per conversation, and how large one may be. */
const PICTURES = native ? 8 : 3;
const PICTURE_MAX = (native ? 6 : 2) * 1024 * 1024;

/** The order in which they are likely to be opened. */
export function likelyNext(chats: readonly ChatRow[], count = CHATS): ChatRow[] {
  const last = (c: ChatRow) => c.lastMessageAt ?? '';
  return chats.filter((c) => c.preferences?.archived !== true && c.lastMessageAt !== null)
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || last(b).localeCompare(last(a)))
    .slice(0, count);
}

const newest = (messages: readonly SealedMessage[]): string => messages.reduce((at, m) => (m.createdAt > at ? m.createdAt : at), '');

async function ready(ring: Ring, chat: ChatRow): Promise<void> {
  const kept = await Promise.all([loadChat(chat.chatId, 'kept'), lastMessages(chat.chatId, 'kept')]).catch(() => null);
  const current = kept !== null && newest(kept[1].messages) >= (chat.lastMessageAt ?? '');
  const [found, page] = current ? kept : await Promise.all([loadChat(chat.chatId), lastMessages(chat.chatId)]);
  const endpoint = chatEndpoint(chat.chatId);
  if (!current) {
    await Promise.all([
      loadTopics(endpoint).catch(() => undefined),
      callFrom('service', `${endpoint}/features`).catch(() => undefined)
    ]);
  }
  const keys = await chatKeysOf(chat.chatId, await areaKeysFor(ring, chat.areaId, [found.currentEpoch, ...page.messages.map((m) => m.epoch)]));
  const pictures: AheadTask[] = [];
  for (const message of [...page.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)) {
    const opened = await openMessage(keys, message);
    for (const a of opened?.attachments ?? []) {
      if (pictures.length >= PICTURES || kindOf(a) !== 'image' || a.size > PICTURE_MAX) continue;
      pictures.push({ key: `chat-file:${a.id}`, kind: 'media', when: 'idle', run: () => fetchAttachment(endpoint, a) });
    }
  }
  ahead(pictures);
}

/** Offer the likely ones. The key carries the last message: a new one, and the conversation is made ready again. */
export function chatsAhead(ring: Ring, chats: readonly ChatRow[], current?: string): () => void {
  if (copiesOf() === null) return () => undefined;
  return ahead(likelyNext(chats).filter((c) => c.chatId !== current).map((chat) => ({
    key: `chat:${chatPath(chat.chatId)}:${chat.lastMessageAt ?? ''}`, kind: 'data', when: 'idle', run: () => ready(ring, chat)
  })));
}
