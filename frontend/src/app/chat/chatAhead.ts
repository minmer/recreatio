/**
 * 2026-12-20, 2026-12-26 (owner: three modes) — THE CONVERSATIONS THAT WILL PROBABLY BE OPENED NEXT, kept ready on this device
 * (`core/copies.ts`), as much as is chosen here (`core/preload.ts`) and only while nobody waits (`core/ahead.ts`):
 * <code>
 *             the app opens                          the list of conversations is open
 *   off       —                                      —
 *   light     the newest message of every one        the five newest of every one      (one question to the service each time)
 *   full      the five newest of every one, and      … and of EVERY one all that opening it needs: who takes part, the last page,
 *             the six likeliest ones ready           topics, the keys; the pictures of the six likeliest
 * </code>
 * The open one loads its earlier pages to the beginning in `full` (`useRoom.ts`). Archived ones are not made ready.
 * What not anything already here and not older than the conversation's last message; nothing at all where no copies may be kept.
 *
 * Only reading: no „seen" is said (that happens when a message is really on the screen, `reportChatSeen`).
 */

import { ahead, type AheadTask } from '../core/ahead';
import { callFrom, copiesOf } from '../core/copies';
import type { Ring } from '../core/keys';
import { native } from '../core/platform';
import { preloads, type PreloadMode } from '../core/preload';
import { Unreachable, WorkspaceError } from '../core/session';
import { areaKeysFor, chatKeysOf, chatPath, lastMessages, loadChat, loadLatest, openMessage, type ChatRow, type SealedMessage } from './chat';
import { chatEndpoint } from './chatFeatures';
import { fetchAttachment, kindOf } from './Attachments';
import { loadTopics } from './chatTopics';

/** How many conversations count as „likely". */
const CHATS = 6;
/** Pictures of the newest messages, per conversation, and how large one may be. */
const PICTURES = native ? 8 : 3;
const PICTURE_MAX = (native ? 6 : 2) * 1024 * 1024;

const shownRow = (c: ChatRow): boolean => c.preferences?.archived !== true && c.lastMessageAt !== null;

/** The order in which they are likely to be opened. */
export function likelyNext(chats: readonly ChatRow[], count = CHATS): ChatRow[] {
  const last = (c: ChatRow) => c.lastMessageAt ?? '';
  return chats.filter(shownRow)
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || last(b).localeCompare(last(a)))
    .slice(0, count);
}

const newest = (messages: readonly SealedMessage[]): string => messages.reduce((at, m) => (m.createdAt > at ? m.createdAt : at), '');

async function ready(ring: Ring, chat: ChatRow, withPictures: boolean): Promise<void> {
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
  const held = await areaKeysFor(ring, chat.areaId, [found.currentEpoch, ...page.messages.map((m) => m.epoch)]);
  if (!withPictures) return;
  const keys = await chatKeysOf(chat.chatId, held);
  const pictures: AheadTask[] = [];
  for (const message of [...page.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)) {
    const opened = await openMessage(keys, message);
    for (const a of opened?.attachments ?? []) {
      if (pictures.length >= PICTURES || kindOf(a) !== 'image' || a.size > PICTURE_MAX) continue;
      pictures.push({ key: `chat-file:${a.id}`, kind: 'media', when: 'idle', least: 'full', run: () => fetchAttachment(endpoint, a) });
    }
  }
  ahead(pictures);
}

/** The newest messages of every conversation in one answer, and the keys they open with. */
async function latest(ring: Ring, chats: readonly ChatRow[], few: number): Promise<void> {
  const got = await loadLatest(few);
  const areaOf = new Map(chats.map((c) => [c.chatId, c.areaId]));
  const epochs = new Map<string, Set<number>>();
  for (const one of got.chats) {
    const area = areaOf.get(one.chatId);
    if (area === undefined) continue;
    const had = epochs.get(area) ?? new Set<number>();
    for (const m of one.messages) had.add(m.epoch);
    epochs.set(area, had);
  }
  for (const [area, wanted] of epochs) await areaKeysFor(ring, area, [...wanted]).catch(() => undefined);
}

const readyTask = (ring: Ring, chat: ChatRow, least: 'light' | 'full', pictures: boolean): AheadTask => ({
  key: `chat:${chatPath(chat.chatId)}:${chat.lastMessageAt ?? ''}`, kind: 'data', when: 'idle', least, run: () => ready(ring, chat, pictures)
});

/** What is to be made ready — pure but for `run`. A key carries the last message: a new one, and it is made ready again. */
export function chatTasks(ring: Ring, chats: readonly ChatRow[], where: 'start' | 'list', mode: PreloadMode, current?: string): AheadTask[] {
  const likely = likelyNext(chats);
  if (!preloads('light', mode) || likely.length === 0) return [];
  const full = preloads('full', mode);
  const few = where === 'list' || full ? 5 : 1;
  const at = chats.reduce((had, c) => ((c.lastMessageAt ?? '') > had ? c.lastMessageAt! : had), '');
  const first = new Set(likely.map((c) => c.chatId));
  return [
    {
      key: `chats-latest:${few}:${at}`, kind: 'data', when: 'idle',
      run: () => latest(ring, chats, few).catch((e: unknown) => {
        /* A service from before this answer: the likeliest ones, one by one. No network: later. */
        if (!(e instanceof WorkspaceError) || e instanceof Unreachable) throw e;
        ahead(likely.filter((c) => c.chatId !== current).map((c) => readyTask(ring, c, 'light', false)));
      })
    },
    ...(full ? (where === 'list' ? likelyNext(chats, chats.length) : likely) : [])
      .filter((c) => c.chatId !== current).map((c) => readyTask(ring, c, 'full', first.has(c.chatId)))
  ];
}

export function chatsAhead(ring: Ring, chats: readonly ChatRow[], where: 'start' | 'list', mode: PreloadMode, current?: string): () => void {
  if (copiesOf() === null) return () => undefined;
  return ahead(chatTasks(ring, chats, where, mode, current));
}
