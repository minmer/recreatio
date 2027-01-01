/**
 * 2026-12-27 (telemetry: an Android tablet stood still for up to eleven seconds, one second and more at a time) — MANY ROWS IN PIECES.
 * The sealed copy of a library lay on the device as one record; reading it made the browser build tens of thousands of objects at once,
 * and so did the service's answer to the first opening. Both are now read in pieces of about `PIECE` characters, with a pause for the
 * page in between.
 * <code>
 *   key                      the head: what it is (`meta`), how many rows and pieces, and which writing (`made`) they belong to
 *   rows|key|made|0 …        the pieces, each the JSON text of some rows (sealed as before: nothing open lies here)
 * </code>
 * The head is written last and the pieces of the writing before go after it: a page that dies while it writes leaves the old copy whole.
 */

import { idbDelete, idbGet, idbKeys, idbPut } from '../core/idb';
import { Pace } from '../core/steps';
import type { SealedEntry } from './library';

const PIECE = 400_000;
const STORE = 'library';
const pieceKey = (key: string, made: string, i: number): string => `rows|${key}|${made}|${i}`;

export interface RowsHead { readonly v: 2; readonly made: string; readonly pieces: number; readonly rows: number; readonly since: string; readonly scope?: string; /** 0172 — the library kept rights when this was written. */ readonly keeps?: boolean }

const isHead = (x: unknown): x is RowsHead => {
  const h = x as Partial<RowsHead> | null;
  return typeof h === 'object' && h !== null && h.v === 2 && typeof h.made === 'string' && typeof h.pieces === 'number' && typeof h.since === 'string';
};

/** One after the other per key: two tabs that write or read the same copy never mix (`navigator.locks`; without it only within the tab). */
const line = new Map<string, Promise<unknown>>();
function alone<T>(key: string, mode: 'shared' | 'exclusive', run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as { readonly locks?: LockManager }).locks;
  if (locks !== undefined && typeof locks.request === 'function') return locks.request(`recreatio-rows|${key}`, { mode }, run) as Promise<T>;
  const mine = (line.get(key) ?? Promise.resolve()).then(run, run);
  const end = mine.then(() => undefined, () => undefined);
  line.set(key, end);
  void end.then(() => { if (line.get(key) === end) line.delete(key); });
  return mine;
}

const dropPieces = async (key: string, but: string | null): Promise<void> => {
  const keep = but === null ? null : `rows|${key}|${but}|`;
  for (const k of await idbKeys(STORE, `rows|${key}|`)) if (keep === null || !k.startsWith(keep)) await idbDelete(STORE, k);
};

/** Keeps the rows under `key`; `false`: no room, or not wanted any more (`still`: the account signed out meanwhile) — the copy before stays. */
export function keepRows(key: string, meta: { readonly since: string; readonly scope?: string; readonly keeps?: boolean }, rows: readonly SealedEntry[], still: () => boolean = () => true): Promise<boolean> {
  return alone(key, 'exclusive', async () => {
    const made = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    let pieces = 0;
    const undo = async (): Promise<false> => { for (let i = 0; i < pieces; i += 1) await idbDelete(STORE, pieceKey(key, made, i)); return false; };
    for (let at = 0; at < rows.length;) {
      let to = at, size = 0;
      while (to < rows.length && size < PIECE) { size += (rows[to]!.sealed?.length ?? 0) + 250; to += 1; }
      if (!still() || !await idbPut(STORE, pieceKey(key, made, pieces), JSON.stringify(rows.slice(at, to)))) return undo();
      pieces += 1;
      at = to;
    }
    if (!still() || !await idbPut(STORE, key, { v: 2, made, pieces, rows: rows.length, ...meta } satisfies RowsHead)) return undo();
    await dropPieces(key, made);
    return true;
  });
}

/**
 * Reads what lies under `key` piece by piece into `take`. `fits`: whether this copy is the wanted one. `none`: nothing that fits (or not
 * all of it: nothing was taken); `broken`: a piece failed half way (what was taken is not to be used); otherwise the head, and `old` for a
 * copy in the form before (one record, taken in one go).
 */
export function readRows(key: string, fits: (head: { readonly since: string; readonly scope?: string }) => boolean, take: (rows: readonly SealedEntry[], done: number, total: number) => Promise<void>):
  Promise<'none' | 'broken' | { readonly since: string; readonly old: boolean; readonly keeps?: boolean }> {
  return alone(key, 'shared', async () => {
    const found = await idbGet<unknown>(STORE, key);
    if (!isHead(found)) {
      const was = found as { readonly v?: unknown; readonly since?: unknown; readonly rows?: unknown; readonly scope?: string } | null | undefined;
      if (was === null || was === undefined || was.v !== 1 || typeof was.since !== 'string' || !Array.isArray(was.rows) || !fits(was as { since: string })) return 'none';
      await take(was.rows as readonly SealedEntry[], 0, was.rows.length);
      return { since: was.since, old: true };
    }
    if (!fits(found)) return 'none';
    const there = new Set(await idbKeys(STORE, `rows|${key}|${found.made}|`));
    for (let i = 0; i < found.pieces; i += 1) if (!there.has(pieceKey(key, found.made, i))) return 'none';
    let done = 0;
    for (let i = 0; i < found.pieces; i += 1) {
      const text = await idbGet<string>(STORE, pieceKey(key, found.made, i));
      let rows: readonly SealedEntry[];
      try { rows = JSON.parse(text ?? '') as readonly SealedEntry[]; } catch { return 'broken'; }
      await take(rows, done, found.rows);
      done += rows.length;
    }
    return { since: found.since, old: false, keeps: found.keeps === true };
  });
}

/** The copy under `key` goes from the device. */
export const dropRows = (key: string): Promise<void> => alone(key, 'exclusive', async () => { await idbDelete(STORE, key); await dropPieces(key, null); });

/**
 * The service's answer `{"now":…,"entries":[…]}` with very many rows, read in pieces. Rows are flat and begin with their id; inside a text a
 * quotation mark is always written `\"`, so the seam cannot stand in one. Anything unexpected is read in one go as before.
 */
export async function readRowsText<R extends { readonly now: string; readonly entries: readonly SealedEntry[] }>(text: string): Promise<R> {
  const mark = '"entries":[', seam = '},{"entryId":"';
  const from = text.indexOf(mark);
  if (text.length < 2 * PIECE || from < 0 || from > 400 || !text.endsWith(']}')) return JSON.parse(text) as R;
  try {
    const head = JSON.parse(`${text.slice(0, from)}${mark}]}`) as R;
    const entries: SealedEntry[] = [];
    const end = text.length - 2;
    const pace = new Pace('entries', 40);
    for (let at = from + mark.length; at < end;) {
      const cut = text.indexOf(seam, at + PIECE);
      const to = cut < 0 ? end : cut + 1;
      for (const row of JSON.parse(`[${text.slice(at, to)}]`) as SealedEntry[]) entries.push(row);
      at = to + 1;
      if (pace.due()) await pace.rest();
    }
    pace.done();
    return { ...head, entries };
  } catch { return JSON.parse(text) as R; }
}
