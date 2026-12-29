/**
 * 2026-12-23 (owner) — A DIRECT CHAT DELETED ONLY FOR ME (`backend/Api/Chat/ChatHidden.cs`, PEOPLE-AND-GROUPS.md §14.3;
 * decision 4: what someone gave to others stays with them, as the copy they received).
 *
 * <code>
 *   I delete          the service notes "hidden for this account until now" (`app.chat_hidden`); the other person keeps
 *                     everything. Here the chat leaves my lists, and everything written until then leaves its room —
 *                     on every device of this account (`GET /workspace/chats/hidden`, kept for offline use).
 *   they write again  the chat is back in my list, with only what came after my deletion; the earlier stays hidden
 *   all deleted       once every account that can read it has deleted it after its last message, the service deletes it
 * </code>
 *
 * The unread counts, the bell and its digest come from the service and already skip the hidden part: deleting moves my
 * read mark to that moment. What deleting does — for me only, or for everyone as before — the service says first
 * (`removalOf`), and the browser sends back what its dialog promised (`?expect=`); an older service, which knows only
 * "for everyone", answers the question with 404, and the dialog says "for everyone".
 */

import { forgetOnLeaving } from '../core/leaving';
import { copiesOf, keepText, keptText, type From } from '../core/copies';
import { call } from '../core/session';

/** What deleting a chat does: only for me, or for everyone (as before 2026-12-23). */
export type RemovalMode = 'mine' | 'all';

/** Per chat: until when it is hidden for me (ISO time from the service). */
export type HiddenMarks = ReadonlyMap<string, string>;

const NONE: HiddenMarks = new Map();
const KEEP = 'chat-hidden';
/** The list asks every 20 s and a room every 4 s; the marks change only when I delete (and then here, at once). */
const FRESH_MS = 15_000;

const time = (iso: string): number => Date.parse(iso);

/** In my lists: never deleted by me — or something came after. */
export function shownChat(chat: { readonly chatId: string; readonly lastMessageAt: string | null }, marks: HiddenMarks): boolean {
  const hidden = marks.get(chat.chatId);
  return hidden === undefined || (chat.lastMessageAt !== null && time(chat.lastMessageAt) > time(hidden));
}

/** Only what was written after I deleted the chat. */
export function shownMessages<M extends { readonly createdAt: string }>(chatId: string, messages: readonly M[], marks: HiddenMarks): readonly M[] {
  const hidden = marks.get(chatId);
  if (hidden === undefined) return messages;
  const from = time(hidden);
  return messages.filter((one) => time(one.createdAt) > from);
}

/** Topics: those begun or written in after I deleted the chat. */
export function shownTopics<T extends { readonly createdAt: string; readonly lastMessageAt: string | null }>(
  chatId: string, topics: readonly T[], marks: HiddenMarks
): readonly T[] {
  const hidden = marks.get(chatId);
  if (hidden === undefined) return topics;
  const from = time(hidden);
  return topics.filter((one) => time(one.createdAt) > from || (one.lastMessageAt !== null && time(one.lastMessageAt) > from));
}

/** The chat a `/workspace/chat/<id>…` endpoint names (a seat's endpoint names none: a seat never hides a chat). */
export function chatOfEndpoint(endpoint: string): string | null {
  const found = /^\/workspace\/chat\/([^/?]+)$/.exec(endpoint);
  return found === null ? null : decodeURIComponent(found[1]);
}

/** The service's answer, as marks. */
export function readMarks(said: { readonly hidden?: readonly { readonly chatId: string; readonly hiddenAt: string }[] } | null): HiddenMarks {
  return new Map((said?.hidden ?? []).map((one) => [one.chatId, one.hiddenAt] as const));
}

/** Asked once per 15 s — per account: another account signing in on this tab asks anew. */
let held: { readonly at: number; readonly who: string; readonly marks: Promise<HiddenMarks> } | null = null;
const who = (): string => copiesOf()?.accountId ?? '';

async function keptMarks(): Promise<HiddenMarks> {
  try {
    const text = await keptText(KEEP);
    return text === null ? NONE : new Map(JSON.parse(text) as [string, string][]);
  } catch {
    return NONE;
  }
}

const keep = (marks: HiddenMarks): void => { void keepText(KEEP, JSON.stringify([...marks])).catch(() => undefined); };

async function askMarks(): Promise<HiddenMarks> {
  try {
    const marks = readMarks(await call<{ hidden: readonly { chatId: string; hiddenAt: string }[] }>('/workspace/chats/hidden'));
    keep(marks);
    return marks;
  } catch {
    /* Without the service: what this device kept. An older service (404) never hid anything — but a device that
       saw marks before keeps hiding what its person deleted. */
    return keptMarks();
  }
}

/** My marks — from the service (asked at most every 15 s), or (`kept`) what this device kept. */
export function hiddenMarks(from: From = 'service'): Promise<HiddenMarks> {
  if (from === 'kept') return keptMarks();
  if (held !== null && held.who === who() && Date.now() - held.at < FRESH_MS) return held.marks;
  const marks = askMarks();
  held = { at: Date.now(), who: who(), marks };
  return marks;
}

/**
 * The marks this tab already has, however old — without asking: for the pages a room loads after it opened (newer,
 * earlier, changed, the export). Opening a room asks (`lastMessages` → `hiddenMarks`), so they are there by then.
 */
export function knownMarks(): Promise<HiddenMarks> {
  return held !== null && held.who === who() ? held.marks : keptMarks();
}

/** I have just deleted it for me: the lists and rooms of this tab follow at once, without asking again. */
export function noteHidden(chatId: string, hiddenAt: string): void {
  const before = held !== null && held.who === who() ? held.marks : keptMarks();
  const marks = before.catch(() => NONE).then((was) => {
    const next = new Map(was);
    next.set(chatId, hiddenAt);
    keep(next);
    return next as HiddenMarks;
  });
  held = { at: Date.now(), who: who(), marks };
}

/** What deleting this chat would do. An older service does not know the question: then it deletes for everyone. */
export async function removalOf(chatId: string): Promise<RemovalMode> {
  try {
    const said = await call<{ mode?: string }>(`/workspace/chat/${encodeURIComponent(chatId)}/removal`);
    return said.mode === 'mine' ? 'mine' : 'all';
  } catch {
    return 'all';
  }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null;
});
