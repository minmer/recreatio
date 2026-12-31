/**
 * ORBIS STORE — BY WHICH WAY THIS BROWSER READS A LAYER. The same ways as every other collection (`library/libraryOpen.ts`):
 *
 *   member    the list of the account names it                      `/workspace/library/{id}/…`
 *   visitor   the area is public                                    `/library/{id}/open`, the disclosed keys
 *   link      nobody is signed in, a held link reads the area       `/workspace/library/{id}/…` with its proofs
 *   seat      a held seat of a form reads it                        `/seat/{token}/library/{id}/…`
 *
 * Only a member whose row says `writes` can write; the service takes saves from accounts only.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { areaKeysFor } from '../../chat/chat';
import { fetchSealed } from '../../cogita/files';
import { fromBase64Url } from '../../core/crypto';
import type { Ring } from '../../core/keys';
import { API, carryLinks, Unreachable, whoIsThere } from '../../core/session';
import { pageKey } from '../../library/libraryOpen';
import {
  loadEntries, loadLibraries, loadOpen, loadPublicKeyAt, loadSeatEntries, loadSeatLibrary, newest, ORBIS_KIND, orbisRows, type LibraryRow, type SealedEntry
} from '../../library/library';
import { heldProofs } from '../../links/linkAccess';
import { heldLinks } from '../../links/linkKeep';
import { notAnswered, seatsToTry, unlockSeat } from '../../seats/seatUnlock';
import { isNo } from './faults';

export type Door = 'member' | 'visitor' | 'link' | 'seat';
export interface EntriesRead { readonly now: string; readonly entries: readonly SealedEntry[] }
export interface SealedFile { readonly bytes: Uint8Array; readonly epoch: number | null }

export interface Access {
  readonly library: string;
  readonly areaId: string;
  readonly door: Door;
  readonly writes: boolean;
  /** The sealed name of the collection and its epoch. */
  readonly nameSealed: string;
  readonly nameEpoch: number;
  readonly entries: (since: string | null, ids?: readonly string[]) => Promise<EntriesRead>;
  /** The key of one epoch — `undefined`: this browser does not hold it. */
  readonly key: (epoch: number) => Promise<Uint8Array | undefined>;
  /** The key to write with, always asked from the service. Only where `writes`. */
  readonly newest: () => Promise<{ readonly epoch: number; readonly key: Uint8Array }>;
  /** The sealed bytes of a file, or the status of the refusal. Throws without a network. */
  readonly file: (fileId: string) => Promise<SealedFile | number>;
  /** After a save went well (`save.ts`): what copies this collection for the AI link is refreshed. Returns at once, fails silently. */
  readonly wrote?: () => void;
}

const noWriting = (): Promise<never> => Promise.reject(new Error('This layer can only be read.'));
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** `fetch` throws a bare `TypeError` when nobody answers: here it is `Unreachable`, like everywhere else. */
const reaching = async <X>(ask: () => Promise<X>): Promise<X> => {
  try { return await ask(); } catch (e) { throw e instanceof TypeError ? new Unreachable() : e; }
};

/** The disclosed keys that were found; a failure is not remembered. */
const disclosed = new Map<string, Uint8Array>();
async function openKey(areaId: string, epoch: number): Promise<Uint8Array | undefined> {
  const at = `${areaId}:${epoch}`;
  const had = disclosed.get(at);
  if (had !== undefined) return had;
  const said = await loadPublicKeyAt(areaId, epoch).catch(() => null);
  if (said === null || said.epoch !== epoch) return pageKey(areaId, epoch);
  const key = fromBase64Url(said.key);
  disclosed.set(at, key);
  return key;
}

export function memberAccess(ring: Ring, row: LibraryRow): Access {
  return {
    library: row.libraryId, areaId: row.areaId, door: 'member', writes: row.writes, nameSealed: row.nameSealed, nameEpoch: row.epoch,
    entries: (since, ids) => loadEntries(row.libraryId, since, ids),
    key: async (epoch) => (await areaKeysFor(ring, row.areaId, [epoch])).get(epoch),
    newest: row.writes ? () => newest(ring, row.areaId) : noWriting,
    file: (fileId) => reaching(() => fetchSealed(row.libraryId, fileId)),
    /* As every other collection does (`library/libraryStore.ts`, `written`). */
    ...(row.writes ? { wrote: () => { void import('../../aiAccess/aiAccess').then((m) => m.libraryWritten(ring, row.areaId, row.libraryId)).catch(() => undefined); } } : {})
  };
}

const rowAccess = (row: LibraryRow, door: 'link' | 'seat', token?: string): Access => ({
  library: row.libraryId, areaId: row.areaId, door, writes: false, nameSealed: row.nameSealed, nameEpoch: row.epoch,
  entries: (since, ids) => (token === undefined ? loadEntries(row.libraryId, since, ids) : loadSeatEntries(token, row.libraryId, since, ids)),
  key: (epoch) => pageKey(row.areaId, epoch),
  newest: noWriting,
  file: (fileId) => reaching(() => fetchSealed(row.libraryId, fileId, token))
});

export interface VisitorPlace { readonly areaId: string; readonly nameSealed: string; readonly nameEpoch: number }
/** `first`: an answer that is there already serves the first reading. */
export function visitorAccess(library: string, place: VisitorPlace, first: { readonly since: string | null; readonly read: EntriesRead } | null = null): Access {
  let waiting = first;
  return {
    library, ...place, door: 'visitor', writes: false,
    entries: (since, ids) => {
      const had = waiting;
      waiting = null;
      return had !== null && ids === undefined && had.since === since ? Promise.resolve(had.read) : loadOpen(library, since, ids);
    },
    key: (epoch) => openKey(place.areaId, epoch),
    newest: noWriting,
    file: (fileId) => reaching(async () => {
      const said = await fetch(`${API}/library/${encodeURIComponent(library)}/file/${encodeURIComponent(fileId)}/sealed`);
      if (!said.ok) return said.status;
      const epoch = said.headers.get('X-Epoch');
      return { bytes: new Uint8Array(await said.arrayBuffer()), epoch: epoch === null ? null : Number(epoch) };
    })
  };
}

/**
 * The way to a layer — `null`: this browser has none, the service said so (403, 404, 410) at every one. `since`: from when a visitor's
 * first question asks (a copy lies here). Throws `Unreachable` when nobody can be asked, and any other refusal: it may pass.
 */
export async function accessTo(ring: Ring | null, library: string, since: string | null = null): Promise<Access | null> {
  const passing: unknown[] = [];
  const quiet = (e: unknown): null => { if (!isNo(e)) passing.push(e); return null; };
  const listed = async (): Promise<LibraryRow | undefined> => { await loadLibraries(); return orbisRows().find((r) => same(r.libraryId, library)); };

  if (ring !== null) {
    const row = await listed().catch(quiet);
    if (row != null) return memberAccess(ring, row);
  }
  const open = await loadOpen(library, since).catch(quiet);
  if (open !== null) return visitorAccess(library, { areaId: open.areaId, nameSealed: open.nameSealed, nameEpoch: open.nameEpoch }, { since, read: open });
  if (ring === null && heldLinks().length > 0 && await whoIsThere() === null) {
    carryLinks(heldProofs);
    const row = await listed().catch(quiet);
    if (row != null) return rowAccess(row, 'link');
  }
  for (const token of seatsToTry().slice(0, 6)) {
    if (!(await unlockSeat(token))) { if (notAnswered(token)) passing.push(new Unreachable()); continue; }
    const row = await loadSeatLibrary(token, library).catch(quiet);
    if (row !== null && (row.kind as string | undefined) === ORBIS_KIND) return rowAccess(row, 'seat', token);
  }
  if (passing.length > 0) throw passing.find((e) => e instanceof Unreachable) ?? passing[0];
  return null;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  disclosed.clear();
});
