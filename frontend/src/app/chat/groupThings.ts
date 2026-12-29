/**
 * §9 Gruppenfenster, Dinge — DIE ROZMOWY DIESER GRUPPE: die Chats des Bereichs, die der Betrachter selbst hat,
 * betitelt wie in seiner Liste. 2026-12-29: for an account, an access link or a seat, with the last message for the entrance.
 */

import { t } from '../core/i18n';
import type { AccountCaller, Caller, LinkCaller, SeatCaller } from '../groupspace/caller';
import { markSeen, seenAt } from '../groupspace/seen';
import { linkChats, loadLinkChat, loadLinkMessages, personFor } from '../links/linkPerson';
import { registerGroupThings, THING_ORDER, type ChatThing, type ThingLine } from '../people/things';
import { viewPath } from '../routes';
import { loadSeatChats, loadSeatMessages, seatChatKeys, seatIdentity } from '../seats/seatChat';
import { areaKeysFor, chatKeysOf, lastMessages, loadChat, loadChats, openMessage, openNames, type SealedMessage } from './chat';
import { authorText, messageAuthor, speakersOf } from './chatAuthor';
import { chatTitles } from './chatShared';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const LINE = 220;

/** The newest message that says something, as one line. Never throws: a list stands without it. */
async function lastOf(
  messages: readonly SealedMessage[], keys: ReadonlyMap<number, Uint8Array>,
  look: Parameters<typeof messageAuthor>[2]
): Promise<ChatThing['last']> {
  const newest = messages.filter((m) => m.deletedAt === null && m.bodySealed !== null).reduce<SealedMessage | null>((a, m) => (a === null || m.createdAt > a.createdAt ? m : a), null);
  if (newest === null) return null;
  const opened = await openMessage(keys, newest);
  if (opened === null) return null;
  const text = opened.text.replace(/\s+/g, ' ').trim();
  const files = opened.attachments?.length ?? 0;
  if (text === '' && files === 0) return null;
  return { who: authorText(messageAuthor(newest, opened, look)), text: text !== '' ? text.slice(0, LINE) : t('groupHome.chat.files', { count: files }), at: newest.createdAt };
}

const quietly = <T>(work: Promise<T | null>): Promise<T | null> => work.catch(() => null);

async function byAccount(caller: AccountCaller, areaId: string, whole: boolean): Promise<ThingLine[]> {
  const { me } = caller;
  const rows = (await loadChats()).chats.filter((c) => same(c.areaId, areaId)).sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
  const titles = await chatTitles(me, rows, caller.areas);
  return Promise.all(rows.map(async (row, at): Promise<ThingLine> => {
    let last: ChatThing['last'] = null;
    let speaks = true;
    if (whole && at < 2) {
      const [found, detail] = await Promise.all([
        quietly((async () => {
          const { messages } = await lastMessages(row.chatId);
          const keys = await areaKeysFor(me.ring, row.areaId, [...messages.map((m) => m.epoch), ...row.names.map((n) => n.epoch)]);
          const names = await openNames(keys, row.areaId, row.names);
          return lastOf(messages, await chatKeysOf(row.chatId, keys), { name: (id) => names.get(id) ?? me.names.get(id) });
        })()),
        quietly(loadChat(row.chatId))
      ]);
      last = found;
      /* Whoever came through a link belongs by a role they cannot sign for: they read along (2026-12-29). */
      if (detail !== null) speaks = speakersOf(detail.writers, caller.graph, (id) => me.ring.maySign(id)).length > 0;
    }
    return {
      key: `chat:${row.chatId}`, kind: 'chat', icon: 'chat', label: titles.get(row.chatId) ?? row.areaName, href: viewPath('chat', row.chatId),
      note: t(`people.chats.kind.${row.kind}`),
      chat: { chatId: row.chatId, kind: row.kind === 'channel' ? 'channel' : row.kind === 'seat' ? 'seat' : row.kind === 'area' ? 'area' : 'group', unread: row.unread, last, said: row.lastMessageAt !== null, speaks }
    };
  }));
}

async function byLink(caller: LinkCaller, areaId: string, whole: boolean): Promise<ThingLine[]> {
  const seen = new Set<string>();
  const rows = (await linkChats()).filter((c) => same(c.areaId, areaId) && !seen.has(c.chatId) && seen.add(c.chatId));
  return Promise.all(rows.map(async (row): Promise<ThingLine> => {
    const person = await quietly(personFor(row.chatId));
    let unread = 0;
    let said = false;
    const last = whole ? await quietly((async () => {
      const [{ messages }, detail] = await Promise.all([loadLinkMessages(row.chatId), loadLinkChat(row.chatId)]);
      said = messages.length > 0;
      const since = seenAt(areaId);
      if (since === null) markSeen(areaId);
      else unread = messages.filter((m) => m.deletedAt === null && m.createdAt > since).length;
      const keys = caller.held.areaKeys.get(row.areaId) ?? new Map<number, Uint8Array>();
      const names = detail === null ? new Map<string, string>() : await openNames(keys, row.areaId, detail.names);
      return lastOf(messages, await chatKeysOf(row.chatId, keys), { name: (id) => names.get(id), seat: (id) => detail?.seats.find((s) => s.seatId === id) });
    })()) : null;
    return {
      key: `chat:${row.chatId}`, kind: 'chat', icon: 'chat', label: row.kind === 'channel' ? t('chat.title.channel', { name: row.areaName }) : row.areaName, href: null,
      note: t(`people.chats.kind.${row.kind}`),
      chat: { chatId: row.chatId, kind: row.kind, unread, last, said, speaks: person !== null, introduce: person === null && row.joinable }
    };
  }));
}

async function bySeat(caller: SeatCaller, areaId: string, whole: boolean): Promise<ThingLine[]> {
  const found = await loadSeatChats(caller.token);
  const rows = found.chats.filter((c) => same(c.areaId, areaId));
  return Promise.all(rows.map(async (row): Promise<ThingLine> => {
    /* Without an identity there is no key yet; making one is for opening the conversation, not for looking at a list. */
    const last = whole && found.identity !== null ? await quietly((async () => {
      const [{ messages }, me] = await Promise.all([loadSeatMessages(caller.token, row.chatId), seatIdentity(caller.token, caller.seatId, caller.seatKey, found.identity)]);
      return lastOf(messages, await seatChatKeys(me, caller.seatId, row), { name: () => null, seat: (id) => (id === caller.seatId ? { name: caller.name } : undefined) });
    })()) : null;
    const kind = row.kind ?? 'area';
    return {
      key: `chat:${row.chatId}`, kind: 'chat', icon: 'chat', label: kind === 'channel' ? t('chat.title.channel', { name: row.areaName }) : row.areaName, href: null,
      note: t(`people.chats.kind.${kind}`),
      chat: { chatId: row.chatId, kind, unread: row.unread ?? 0, last, said: row.lastMessageAt != null, speaks: kind !== 'channel' }
    };
  }));
}

const load = (areaId: string, caller: Caller, whole: boolean): Promise<ThingLine[]> =>
  caller.kind === 'account' ? byAccount(caller, areaId, whole) : caller.kind === 'link' ? byLink(caller, areaId, whole) : bySeat(caller, areaId, whole);

registerGroupThings({ id: 'chats', order: THING_ORDER.chats, load: (areaId, { caller, whole }) => load(areaId, caller, whole) });
