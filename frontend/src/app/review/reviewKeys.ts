/**
 * REVIEW LOG — THE WAY TO THE SERVICE AND THE KEYS (`backend/Api/Library/Library.Review.cs`). R seals the records of one epoch of the area,
 * R0 gives the slots of all; both lie in every key row, sealed with the area key of its epoch.
 */

import { areaKeys } from '../chat/chat';
import { fromBase64Url, hmacSha256, KEY_SIZE, seal, toBase64Url } from '../core/crypto';
import { newId } from '../core/ids';
import type { Ring } from '../core/keys';
import { call } from '../core/session';
import { keyAad, openKeyRow, openRecord, sealRecord, type ReviewRecord } from './reviewRecord';

export type HoldState = 'taken' | 'waiting' | 'imported' | 'free';
export type HoldAction = 'take' | 'prolong' | 'giveBack' | 'waiting' | 'imported' | 'free';
export interface HoldRow {
  readonly slot: string; readonly id: string; readonly actor: 'human' | 'ai'; readonly roleId: string | null; readonly client: string | null;
  readonly state: HoldState; readonly until: string | null; readonly createdAt: string; readonly changedAt: string; readonly mine: boolean;
}
export interface NoteRow { readonly id: string; readonly epoch: number; readonly actor: 'human' | 'ai'; readonly roleId: string | null; readonly client?: string | null; readonly sealed: string; readonly createdAt: string; readonly mine: boolean }
export interface KeyRow { readonly epoch: number; readonly sealed: string }
export interface ReviewPage {
  readonly now: string; readonly epoch: number; readonly writes: boolean; readonly leads?: boolean;
  readonly keys: readonly KeyRow[]; readonly holds: readonly HoldRow[]; readonly holdsNext?: string | null; readonly notes: readonly NoteRow[]; readonly next: number | null;
}
export interface HoldResult { readonly slot: string; readonly ok: boolean; readonly verdict: 'taken' | 'tooMany' | 'notYours' | null; readonly hold: HoldRow | null }

const path = (library: string): string => `/workspace/library/${encodeURIComponent(library)}/review`;
export const loadReview = (library: string, before?: number, limit = 200): Promise<ReviewPage> => call(`${path(library)}?limit=${limit}${before === undefined ? '' : `&before=${before}`}`);
/** All reservations: the first page came with the log, the others are fetched. */
export async function allHolds(library: string, page: Pick<ReviewPage, 'holds' | 'holdsNext'>): Promise<HoldRow[]> {
  const holds = [...page.holds];
  for (let after = page.holdsNext; after !== undefined && after !== null;) {
    const more: ReviewPage = await call(`${path(library)}?holdsAfter=${encodeURIComponent(after)}`);
    holds.push(...more.holds);
    after = more.holdsNext;
  }
  return holds;
}
const putKey = (library: string, epoch: number, sealed: string, replaces?: string): Promise<{ readonly created: boolean; readonly epoch: number; readonly sealed: string }> =>
  call(`${path(library)}/key`, { method: 'PUT', body: JSON.stringify({ epoch, sealed, ...(replaces === undefined ? {} : { replaces }) }) });
/** The service takes 100 slots in one request. */
const SLOTS = 100;
export async function changeHolds(library: string, action: HoldAction, slots: readonly string[]): Promise<HoldResult[]> {
  const out: HoldResult[] = [];
  for (let at = 0; at < slots.length; at += SLOTS) {
    out.push(...(await call<{ results: readonly HoldResult[] }>(`${path(library)}/holds`, { method: 'POST', body: JSON.stringify({ action, slots: slots.slice(at, at + SLOTS) }) })).results);
  }
  return out;
}

/** Does this service know the review log (0168)? */
export async function reviewFeature(): Promise<boolean> {
  try { return (await call<{ readonly review?: boolean }>('/workspace/library/features')).review === true; } catch { return false; }
}

export interface ReviewKeys {
  /** The epochs this person holds. */
  readonly byEpoch: ReadonlyMap<number, Uint8Array>;
  readonly slotKey: Uint8Array;
  readonly epoch: number;
  /** The key for new records; `null`: nobody who writes has made it yet, and I cannot. */
  readonly now: Uint8Array | null;
}

/**
 * THE KEYS OF A COLLECTION, the one of the present epoch made if it is missing and I write. A browser that can open none of the rows
 * that are there makes none: it does not know R0, and a second one would split the slots — two people would get the same target.
 */
export async function reviewKeys(ring: Ring, areaId: string, library: string, page: Pick<ReviewPage, 'keys' | 'epoch' | 'writes'>): Promise<ReviewKeys | null> {
  const areas = new Map(await areaKeys(ring, areaId));
  if ([page.epoch, ...page.keys.map((k) => k.epoch)].some((e) => !areas.has(e))) for (const [e, k] of await areaKeys(ring, areaId, true)) areas.set(e, k);
  const byEpoch = new Map<number, Uint8Array>();
  let slotKey: Uint8Array | null = null;
  const take = async (row: KeyRow): Promise<void> => {
    const area = areas.get(row.epoch);
    const both = area === undefined ? null : await openKeyRow(area, library, row.epoch, fromBase64Url(row.sealed));
    if (both === null) return;
    byEpoch.set(row.epoch, both.key);
    slotKey ??= both.slotKey;
  };
  for (const row of page.keys) await take(row);
  const area = areas.get(page.epoch);
  if (page.writes && area !== undefined && !page.keys.some((k) => k.epoch === page.epoch) && (page.keys.length === 0 || slotKey !== null)) {
    const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
    const both = new Uint8Array(KEY_SIZE * 2);
    both.set(key);
    both.set(slotKey ?? key, KEY_SIZE);
    /* Another browser may have been first: then its key comes back and holds. */
    await take(await putKey(library, page.epoch, toBase64Url(await seal(area, keyAad(library, page.epoch), both))));
  }
  return slotKey === null ? null : { byEpoch, slotKey, epoch: page.epoch, now: byEpoch.get(page.epoch) ?? null };
}

/**
 * A NEW BEGINNING, only by who leads the area and only on their word: the key of the present epoch opens for nobody (made by a browser that is
 * gone, or damaged), so nothing could ever be written again. What was sealed with the lost key stays closed. `false`: I have no area key here,
 * or somebody was faster.
 */
export async function restartKey(ring: Ring, areaId: string, library: string): Promise<boolean> {
  const page = await loadReview(library, undefined, 1);
  const areas = await areaKeys(ring, areaId, true);
  const area = areas.get(page.epoch);
  if (area === undefined || page.leads !== true) return false;
  let slotKey: Uint8Array | null = null;
  for (const row of page.keys) {
    const old = areas.get(row.epoch);
    const both = old === undefined ? null : await openKeyRow(old, library, row.epoch, fromBase64Url(row.sealed));
    if (both !== null && row.epoch === page.epoch) return true;
    slotKey ??= both?.slotKey ?? null;
  }
  const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const both = new Uint8Array(KEY_SIZE * 2);
  both.set(key);
  both.set(slotKey ?? key, KEY_SIZE);
  return (await putKey(library, page.epoch, toBase64Url(await seal(area, keyAad(library, page.epoch), both)), page.keys.find((k) => k.epoch === page.epoch)?.sealed)).created;
}

const utf8 = new TextEncoder();
/** The slot of a target: HMAC-SHA-256(R0, id). The service grants it without knowing what it stands for. */
export const slotOf = async (slotKey: Uint8Array, target: string): Promise<string> => toBase64Url(await hmacSha256(slotKey, utf8.encode(target)));

export interface OpenNote { readonly row: NoteRow; readonly record: ReviewRecord }
export async function openNotes(keys: ReviewKeys, library: string, rows: readonly NoteRow[]): Promise<{ readonly notes: readonly OpenNote[]; readonly closed: number }> {
  const notes: OpenNote[] = [];
  for (const row of rows) {
    const key = keys.byEpoch.get(row.epoch);
    const record = key === undefined ? null : await openRecord(key, library, row.id, fromBase64Url(row.sealed));
    if (record !== null) notes.push({ row, record });
  }
  return { notes, closed: rows.length - notes.length };
}

export async function addNote(keys: ReviewKeys, library: string, record: ReviewRecord): Promise<void> {
  if (keys.now === null) throw new Error('noKey');
  const id = newId();
  await call(`${path(library)}/notes`, { method: 'POST', body: JSON.stringify({ id, epoch: keys.epoch, sealed: toBase64Url(await sealRecord(keys.now, library, id, record)) }) });
}

