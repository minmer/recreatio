/**
 * 2026-12-20 (owner: „on the app there should be a huge concept of temporary files that are usable") — THE FILES THIS DEVICE KEEPS:
 * pictures, voice messages, films and documents of the conversations, the pictures and sounds of questions. A file never changes under
 * its id, so one that was fetched once is never fetched again while it lies here — it opens at once, and without a network.
 * <code>
 *   what      the bytes exactly as the service holds them: SEALED, under a key that is somewhere else (in the sealed message, in the
 *             area's keys). Nothing open ever lies here (`idb.ts`).
 *   where     the store `files`, with a small note per file beside the copies of answers (`copyIndex`)
 *   how much  in the app up to 1 GB, in the browser 200 MB — and never more than a quarter of what the device offers; the longest unused
 *             goes first
 *   when not  in the strict mode, before the copies are open, after signing out (`copies.ts` `forgetCopies` empties both)
 * </code>
 * A file may be PINNED (`pin`: what for, e.g. a world that this device keeps, `cogita/worldOffline.ts`): it stays until it is unpinned,
 * and does not count towards the room of the others.
 * Long sound and film of a base have their own place, piece by piece (`cogita/media/mediaOffline.ts`).
 */

import { copiesOf } from './copies';
import { idbDelete, idbGet, idbKeys, idbPut } from './idb';
import { native } from './platform';

const MB = 1024 * 1024;
/** The largest single file. */
export const FILE_MAX = (native ? 50 : 25) * MB;
const BUDGET = (native ? 1024 : 200) * MB;
const UNUSED_DAYS = 120;

/** The mark of a file among the notes (`copies.ts` `tidyCopies` leaves them to this file). */
export const FILE_MARK = '~file:';

interface Row { readonly bytes: Uint8Array; readonly epoch: number | null }
interface Note { readonly at: number; readonly used: number; readonly size: number; readonly pins?: readonly string[] }

const slotOf = (accountId: string, id: string): string => `${accountId}:${id}`;
const noteOf = (accountId: string, id: string): string => `${accountId}:${FILE_MARK}${id}`;

const used = new Set<string>();
let written = 0;

/** The sealed bytes of a file, if this device has them. */
export async function keptFile(id: string): Promise<Row | null> {
  const by = copiesOf();
  if (by === null) return null;
  const row = await idbGet<Row>('files', slotOf(by.accountId, id));
  if (row === null || !(row.bytes instanceof Uint8Array)) return null;
  const note = noteOf(by.accountId, id);
  if (!used.has(note)) {
    used.add(note);
    void idbGet<Note>('copyIndex', note).then((had) => {
      const now = Date.now();
      return idbPut('copyIndex', note, { ...had, at: had?.at ?? now, used: now, size: row.bytes.length } satisfies Note);
    }).catch(() => undefined);
  }
  return row;
}

/** Keep the sealed bytes of a file (`epoch`: the key they lie under, where the service says it). `false`: it cannot lie here. */
export async function keepFile(id: string, bytes: Uint8Array, epoch: number | null = null, pin?: string): Promise<boolean> {
  const by = copiesOf();
  if (by === null || bytes.length === 0 || (pin === undefined && bytes.length > FILE_MAX)) return false;
  /* The note first: a file without one would never be tidied away. */
  const now = Date.now();
  const note = noteOf(by.accountId, id);
  if (!await idbPut('copyIndex', note, { at: now, used: now, size: bytes.length, ...(pin === undefined ? {} : { pins: [pin] }) } satisfies Note)) return false;
  used.add(note);
  if (!await idbPut('files', slotOf(by.accountId, id), { bytes, epoch } satisfies Row)) { await idbDelete('copyIndex', note); return false; }
  written += bytes.length;
  if (written > 32 * MB) { written = 0; void tidyFiles().catch(() => undefined); }
  return true;
}

/** Pin a file that lies here already: its size — `null`: it does not lie here (then it has to be fetched). */
export async function pinFile(id: string, pin: string): Promise<number | null> {
  const by = copiesOf();
  if (by === null) return null;
  const note = noteOf(by.accountId, id);
  const had = await idbGet<Note>('copyIndex', note);
  if (had === null || (await idbKeys('files', slotOf(by.accountId, id))).length === 0) return null;
  if (had.pins?.includes(pin) !== true) await idbPut('copyIndex', note, { ...had, pins: [...(had.pins ?? []), pin] } satisfies Note);
  return had.size;
}

/** What was pinned for this is pinned no longer, except `keep`: it stays as a temporary file like the others. */
export async function unpinFiles(pin: string, keep: ReadonlySet<string> = new Set()): Promise<void> {
  const by = copiesOf();
  if (by === null) return;
  const head = noteOf(by.accountId, '');
  for (const note of await idbKeys('copyIndex', head)) {
    if (keep.has(note.slice(head.length))) continue;
    const had = await idbGet<Note>('copyIndex', note);
    if (had?.pins?.includes(pin) !== true) continue;
    const { pins, ...rest } = had;
    const left = pins.filter((one) => one !== pin);
    await idbPut('copyIndex', note, { ...rest, ...(left.length === 0 ? {} : { pins: left }) } satisfies Note);
  }
}

/** A file that does not open, or is no longer ours. */
export async function dropFile(id: string): Promise<void> {
  const by = copiesOf();
  if (by === null) return;
  await idbDelete('files', slotOf(by.accountId, id));
  await idbDelete('copyIndex', noteOf(by.accountId, id));
}

/** How much the files may take: never more than a quarter of what the device offers. */
async function room(): Promise<number> {
  try {
    const { quota } = await navigator.storage.estimate();
    return quota === undefined ? BUDGET : Math.min(BUDGET, quota / 4);
  } catch {
    return BUDGET;
  }
}

/** What nobody opened for a long time goes; beyond the room the longest unused first. */
export async function tidyFiles(now = Date.now(), budget?: number): Promise<number> {
  const limit = budget ?? await room();
  const rows: { note: string; used: number; size: number }[] = [];
  for (const note of await idbKeys('copyIndex')) {
    if (!note.includes(`:${FILE_MARK}`)) continue;
    const one = await idbGet<Note>('copyIndex', note);
    if (one !== null && (one.pins ?? []).length === 0) rows.push({ note, used: one.used, size: one.size });
  }
  rows.sort((a, b) => b.used - a.used);
  let sum = 0, gone = 0;
  for (const row of rows) {
    sum += row.size;
    if (sum <= limit && now - row.used < UNUSED_DAYS * 86_400_000) continue;
    await idbDelete('files', row.note.replace(`:${FILE_MARK}`, ':'));
    await idbDelete('copyIndex', row.note);
    gone += 1;
  }
  return gone;
}
