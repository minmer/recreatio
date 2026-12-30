/**
 * 2026-12-20 (owner: „a lightweight copy of the overall structure, and for example the first conversation") — WHAT THIS DEVICE KEEPS OF
 * THE SERVICE'S ANSWERS. The app opened by asking one question after the other: who am I, my roles, the areas, the conversations, the
 * keys of the area, the messages. The answers are almost always those of last time — so they are kept, sealed, and shown at once; the
 * service is asked at the same moment, and what it says replaces what was shown.
 * <code>
 *   kept        every answer of a path in `KEPT` (nothing else), after it arrived — at the one way to the service (`session.ts` `call`)
 *   early       a view that shows a list asks twice at once: `keptFirst(load, show)` — `load('kept')`, then `load('service')`
 *   offline     no network: `call` itself answers with the copy; without one it fails as before
 * </code>
 * <b>Who decides.</b> `call` never hands out a copy while the service can be reached. Only a view that says `'kept'` gets one — and then
 * gets the service's answer too. Whoever writes asks the service (a key to write under is never taken from a copy, `areas/area.ts`).
 *
 * <b>After a change</b> a copy from before it is not shown early (`wrote`): nobody sees his own deletion come back for a moment.
 *
 * <b>Sealed under the device AND the account</b>, like the copies for learning offline (`cogita/offline.ts`): the key follows from this
 * device's key (in the app: Android Keystore) and from the account's master key — neither opens them alone. What the service sends is
 * already sealed where it matters (names, messages, entries); this seals the rest too: who talks to whom, what areas are called.
 * Only where the key may stay (`kept`); in the strict mode (`tab`), and after signing out, nothing is here. An answer "no longer yours"
 * (403, 404) removes its copy.
 *
 * <b>New paths</b> are one line in `KEPT` — only for answers that may be shown a little old: lists, keys (they never change per epoch),
 * the last messages. Never for what someone edits as a whole: an old copy would overwrite the newer one.
 */

import { awayKeyOf } from './away';
import { aad, derive, Field, KEY_SIZE, openText, sealText } from './crypto';
import { idbDelete, idbGet, idbKeys, idbPut } from './idb';
import { device } from './kept';
import { native } from './platform';
import { call, carryCopies, keepsKey, type Who } from './session';

const ID = '[0-9a-fA-F-]{36}';

/** Which answers stay on this device. */
export const KEPT: readonly RegExp[] = [
  /* who I am, and what belongs to me */
  /^\/workspace$/,
  /^\/workspace\/(roles|areas|libraries|modules|calendars|state|notifications|chats|resources|registers)$/,
  new RegExp(`^/workspace/person/${ID}/values$`),
  new RegExp(`^/workspace/area/${ID}/(keys|members|names|import-keys)$`),
  new RegExp(`^/area/${ID}/key(\\?epoch=\\d+)?$`),
  /* who sees what of me in a group (0170): also without a network */
  new RegExp(`^/area/${ID}/entry$`),
  /* the newest messages of every conversation in one answer (`chat/chatAhead.ts`) */
  /^\/workspace\/chats\/latest\?take=\d+$/,
  /* the conversations: who takes part, the last page, topics, what one may do there */
  new RegExp(`^/workspace/chat/${ID}(/(messages|topics|features|marks))?$`),
  /* the calendar and the tasks of the days that were shown — whole days: „from this very second" is asked once and never again */
  /^\/workspace\/(agenda(\/bookings)?|tasks)\?from=[^&]*%3A(00|15|30|45)%3A00\.000Z(&|$)/,
  /* learning: where answers go, what is due, what the service can do */
  new RegExp(`^/intake/${ID}$`),
  /^\/workspace\/learn\/(due|features)$/,
  /^\/workspace\/cogita\/sessions(\?.*)?$/
];

export const isKept = (path: string): boolean => KEPT.some((one) => one.test(path));

/** Writes that change nothing anyone reads early: marks of reading, presence, answers of learning, the device itself. */
const QUIET: readonly RegExp[] = [/\/(read|seen|typing|online|marks)$/, /\/learn\//, /^\/workspace\/(state|key|notify-devices|notifications)/, /^\/auth\//, /\/cogita\//];

/** What a write touches: a conversation only itself, everything else everything (''). */
const CHAT = new RegExp(`^/workspace/chat/${ID}`);
const scopeOf = (path: string): string => CHAT.exec(path)?.[0] ?? '';

/* -- The store ------------------------------------------------------------------------------------------------------------------- */

interface Row { readonly sealed: Uint8Array; readonly at: number }
interface Note { readonly at: number; readonly used: number; readonly size: number }

const slotOf = (accountId: string, path: string): string => `${accountId}:${path}`;
const copyAad = (accountId: string, path: string) => aad('kernel', 'device_copy', `${accountId}.${path}`, Field.DeviceCopy, 1);

/** How much may lie here — the oldest used goes first. Files have their own place (`keptFiles.ts`). */
const BUDGET = (native ? 120 : 40) * 1024 * 1024;
/** What nobody opened for this long goes too. */
const UNUSED_DAYS = 60;

let opened: { readonly accountId: string; readonly key: Uint8Array } | null = null;
let opening: { readonly accountId: string; readonly done: Promise<boolean> } | null = null;
let off = false;
let era = 0;
/** Answers that came before the key was open (the very first ones). */
let queue: { readonly path: string; readonly text: string; readonly at: number }[] = [];
/** When something was last changed from here, per scope. */
const wroteAt = new Map<string, number>();
/** The same answer again: not sealed and written a second time, only noted as of now. */
const prints = new Map<string, string>();
const checkedAt = new Map<string, number>();
const usedNow = new Set<string>();
/** Paths whose last answer was a copy because the service was not there. */
const answeredByCopy = new Set<string>();

/** A short print of a text (53 bits and its length) — to see that nothing changed, not to prove anything. */
export function printOf(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}:${4294967296 * (2097151 & b) + (a >>> 0)}`;
}

/** The key of the copies: from the device's key and the account's — its own purpose, apart from the copies of learning. */
export async function copyKeyFrom(deviceKey: Uint8Array, awayKey: Uint8Array): Promise<Uint8Array> {
  const both = new Uint8Array(deviceKey.length + awayKey.length);
  both.set(deviceKey, 0);
  both.set(awayKey, deviceKey.length);
  return derive(both, 'recreatio:v1:device-copies', KEY_SIZE);
}

/**
 * OPEN THE COPIES of this account — once per tab, as soon as its key is here (`core/ringOf.ts`). `false`: none may be kept here, or the key
 * is not there (yet): then everything goes to the service as before.
 */
export function openCopies(who: Who): Promise<boolean> {
  /* Im strengen Betrieb bleibt nichts — auch nicht, was davor hier lag. */
  if (!keepsKey(who)) { if (!off) void forgetCopies(who.accountId).catch(() => undefined); off = true; return Promise.resolve(false); }
  off = false;
  if (opening !== null && opening.accountId === who.accountId) return opening.done;
  opened = null;
  const mine = ++era;
  const done = (async () => {
    const on = await device().catch(() => null);
    const away = on === null ? null : await awayKeyOf(who);
    if (mine !== era) return false;
    if (on === null || away === null) { opening = null; return false; }
    const key = await copyKeyFrom(on.key, away);
    if (mine !== era) return false;
    opened = { accountId: who.accountId, key };
    const waiting = queue;
    queue = [];
    for (const one of waiting) void store(one.path, one.text, one.at);
    tidySoon();
    return true;
  })();
  opening = { accountId: who.accountId, done };
  return done;
}

/** The key out of the memory; what lies on the device stays (the next sign-in opens it). */
export function closeCopies(): void {
  era += 1;
  opened?.key.fill(0);
  opened = null;
  opening = null;
  queue = [];
  wroteAt.clear(); prints.clear(); checkedAt.clear(); usedNow.clear(); answeredByCopy.clear();
}

/** Whose copies are open — for the files (`keptFiles.ts`) and the learner (`cogita/learnerCopy.ts`). */
export const copiesOf = (): { readonly accountId: string; readonly key: Uint8Array } | null => opened;

/** Signing out, „only in memory", „clear": everything this account left here — answers and files. `reopen`: new ones may come again. */
export async function forgetCopies(accountId: string): Promise<void> {
  if (opened === null || opened.accountId === accountId) closeCopies();
  /* Die Medien der Welten (`cogita/media/mediaOffline.ts`): versiegelte Stücke, nach Bazy geordnet, nicht nach Konten. */
  if (typeof caches !== 'undefined') {
    for (const name of await caches.keys().catch(() => [] as string[])) if (name.startsWith('rc-media-')) await caches.delete(name).catch(() => false);
  }
  for (const storeName of ['copies', 'copyIndex', 'files'] as const) {
    for (const key of await idbKeys(storeName, `${accountId}:`)) await idbDelete(storeName, key);
  }
}

/** „Clear temporary copies": the answers go (the files are `tidyFiles(now, 0)`), the key stays open, new ones may come again. */
export async function clearCopies(accountId: string): Promise<void> {
  era += 1;
  prints.clear(); checkedAt.clear(); usedNow.clear(); answeredByCopy.clear();
  for (const key of await idbKeys('copies', `${accountId}:`)) await idbDelete('copies', key);
  for (const key of await idbKeys('copyIndex', `${accountId}:`)) if (!key.includes(':~file:')) await idbDelete('copyIndex', key);
}

/** What lies here for this account, in bytes: answers of the service, and files (`keptFiles.ts`). */
export async function copiesSize(accountId: string): Promise<{ readonly answers: number; readonly files: number }> {
  let answers = 0, files = 0;
  for (const key of await idbKeys('copyIndex', `${accountId}:`)) {
    const note = await idbGet<Note>('copyIndex', key);
    if (note === null) continue;
    if (key.includes(':~file:')) files += note.size; else answers += note.size;
  }
  return { answers, files };
}

async function store(path: string, text: string, at: number): Promise<void> {
  const by = opened;
  if (by === null) return;
  const print = printOf(text);
  if (prints.get(path) === print) { checkedAt.set(path, at); return; }
  try {
    const sealed = await sealText(by.key, copyAad(by.accountId, path), text);
    if (opened !== by) return;
    const slot = slotOf(by.accountId, path);
    if (!await idbPut('copies', slot, { sealed, at } satisfies Row)) return;
    /* Signed out while it was being written: nothing of it stays, no note either. */
    if (opened !== by) { await idbDelete('copies', slot); return; }
    prints.set(path, print);
    checkedAt.set(path, at);
    usedNow.add(path);
    await idbPut('copyIndex', slot, { at, used: Date.now(), size: sealed.length } satisfies Note);
  } catch {
    /* A copy that cannot be kept is no failure of the answer. */
  }
}

/** `about`: another path the answer speaks of — after a write there it is not shown early either. */
async function find(path: string, anyAge: boolean, about: string = path): Promise<string | null> {
  const by = opened;
  if (by === null) return null;
  const slot = slotOf(by.accountId, path);
  const row = await idbGet<Row>('copies', slot);
  if (row === null) return null;
  const at = Math.max(row.at, checkedAt.get(path) ?? 0);
  if (!anyAge && at <= Math.max(wroteAt.get('') ?? 0, wroteAt.get(scopeOf(path)) ?? 0, wroteAt.get(scopeOf(about)) ?? 0)) return null;
  try {
    const text = await openText(by.key, copyAad(by.accountId, path), row.sealed);
    if (!usedNow.has(path)) { usedNow.add(path); void idbPut('copyIndex', slot, { at: row.at, used: Date.now(), size: row.sealed.length } satisfies Note); }
    return text;
  } catch {
    void drop(path);
    return null;
  }
}

async function drop(path: string): Promise<void> {
  const by = opened;
  prints.delete(path); checkedAt.delete(path);
  if (by === null) return;
  await idbDelete('copies', slotOf(by.accountId, path));
  await idbDelete('copyIndex', slotOf(by.accountId, path));
}

/**
 * A text of this device's own (not an answer of the service): an opened state that can be fetched again at any time — the learner's
 * progress (`cogita/learnerCopy.ts`). Same sealing, same tidying, goes with the same sign-out.
 */
export const keepText = (name: string, text: string): Promise<void> => store(`~${name}`, text, Date.now());
export async function keptText(name: string): Promise<string | null> {
  if (opened === null && opening !== null) await opening.done;
  return find(`~${name}`, true);
}
export const dropText = (name: string): Promise<void> => drop(`~${name}`);

/** Conversations (or others) that are gone: their copies too. `keep`: the prefixes that stay. */
export async function dropKeptExcept(prefix: string, keep: readonly string[]): Promise<void> {
  const by = opened;
  if (by === null) return;
  const stay = new Set(keep);
  for (const slot of await idbKeys('copyIndex', slotOf(by.accountId, prefix))) {
    const path = slot.slice(by.accountId.length + 1);
    const id = path.slice(prefix.length).split(/[/?]/)[0] ?? '';
    if (!stay.has(id)) await drop(path);
  }
}

/* -- At the one way to the service (`session.ts`) ---------------------------------------------------------------------------------- */

carryCopies({
  covers: isKept,
  keep: (path, text, askedAt) => {
    answeredByCopy.delete(path);
    if (off) return;
    if (opened === null) { if (queue.length < 40) queue.push({ path, text, at: askedAt }); return; }
    void store(path, text, askedAt);
  },
  find: async (path) => {
    if (opened === null && opening !== null) await opening.done;
    const text = await find(path, true);
    if (text !== null) answeredByCopy.add(path);
    return text;
  },
  drop: (path) => { void drop(path); },
  wrote: (path) => { if (!QUIET.some((one) => one.test(path))) wroteAt.set(scopeOf(path), Date.now()); }
});

/** Was the last answer of this path a copy, because the service was not there? (Whoever writes back the whole of it must not then.) */
export const wasCopy = (path: string): boolean => answeredByCopy.has(path);

/* -- For the views ------------------------------------------------------------------------------------------------------------------ */

/** Where an answer comes from: the service (and the copy only without a network) — or this device, at once. */
export type From = 'service' | 'kept';

/** This device keeps no (current) copy of it: the view waits for the service. */
export class NotKept extends Error {}

export async function callFrom<T>(from: From, path: string, about?: string): Promise<T> {
  if (from === 'service') return call<T>(path);
  const text = await find(path, false, about);
  if (text === null) throw new NotKept(path);
  return JSON.parse(text) as T;
}

/**
 * FIRST WHAT THIS DEVICE KEPT, THEN WHAT THE SERVICE SAYS. Both set out at once — the copy never delays the service — and a copy never
 * replaces an answer of the service. The promise is the service's: it fails when the service said no (then what the copy showed is
 * no longer true, and the view says so) — without a network the service's way ends in the copies by itself.
 */
export async function keptFirst<T>(load: (from: From) => Promise<T>, show: (value: T, from: From) => void): Promise<T> {
  let answered = false;
  void load('kept').then((value) => { if (!answered) show(value, 'kept'); }, () => undefined);
  try {
    const value = await load('service');
    answered = true;
    show(value, 'service');
    return value;
  } catch (e) {
    answered = true;
    throw e;
  }
}

/* -- Tidying ------------------------------------------------------------------------------------------------------------------------- */

let tidied = false;
function tidySoon(): void {
  if (tidied || typeof setTimeout !== 'function') return;
  tidied = true;
  const timer = setTimeout(() => {
    void tidyCopies().catch(() => undefined);
    void import('./keptFiles').then((m) => m.tidyFiles()).catch(() => undefined);
  }, 30_000);
  (timer as unknown as { unref?: () => void }).unref?.();
}

/** What nobody used for a long time goes; beyond the budget the longest unused first. */
export async function tidyCopies(now = Date.now(), budget = BUDGET): Promise<number> {
  const rows: { slot: string; used: number; size: number }[] = [];
  for (const slot of await idbKeys('copyIndex')) {
    if (slot.includes(':~file:')) continue; /* files have their own room (`keptFiles.ts`) */
    const note = await idbGet<Note>('copyIndex', slot);
    if (note !== null) rows.push({ slot, used: note.used, size: note.size });
  }
  rows.sort((a, b) => b.used - a.used);
  let sum = 0, gone = 0;
  for (const row of rows) {
    sum += row.size;
    if (sum <= budget && now - row.used < UNUSED_DAYS * 86_400_000) continue;
    await idbDelete('copies', row.slot);
    await idbDelete('copyIndex', row.slot);
    gone += 1;
  }
  return gone;
}
