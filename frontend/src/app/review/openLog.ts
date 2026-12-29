/**
 * REVIEW LOG — ONE COLLECTION OPENED FOR THE SCREEN: its row, the keys, the records and reservations, and (it takes longest, so on its own)
 * what can be checked with its fingerprints.
 */

import { areaKeys, loadAreaNames, openNames } from '../chat/chat';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import { loadLibraries, orbisRows, type LibraryRow } from '../library/library';
import { allHolds, loadReview, openNotes, reviewFeature, reviewKeys, slotOf, type HoldRow, type OpenNote, type ReviewKeys } from './reviewKeys';

export interface OpenedLog {
  readonly areaId: string;
  readonly keys: ReviewKeys;
  readonly writes: boolean;
  readonly leads: boolean;
  /** The names of people by their role, as the area knows them. A name in a record is only what its writer put there, so none is taken from it. */
  readonly names: ReadonlyMap<string, string>;
  readonly now: number;
  readonly holds: readonly HoldRow[];
  readonly notes: readonly OpenNote[];
  /** Records of an epoch whose key I do not have, or that are none. */
  readonly closed: number;
  /** There are older records than those read. */
  readonly more: boolean;
}
/** `off`: the service does not know the log yet. `gone`: no such collection here. `locked`: nobody who writes has begun it, or its keys are not mine. */
export type LogOpened = { readonly log: OpenedLog } | { readonly why: 'off' | 'gone' | 'locked'; /** Locked, and I lead the area: I may begin anew (`restartKey`). */ readonly areaId?: string };

/** As many as the service reads for an assistant (`AiMcp.ReviewLog.cs`). */
const NOTES = 5000;
const PAGE = 500;

export async function rowOf(library: string): Promise<LibraryRow | undefined> {
  const listed = (await loadLibraries()).libraries;
  return [...listed, ...orbisRows()].find((r) => r.libraryId.toLowerCase() === library.toLowerCase());
}

/** `most`: how many records at most. */
export async function openLog(ring: Ring, library: string, most = NOTES): Promise<LogOpened> {
  const row = await rowOf(library);
  if (row === undefined) return { why: 'gone' };
  let page;
  try { page = await loadReview(row.libraryId, undefined, Math.min(PAGE, most)); } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === 'migration') return { why: 'off' };
    if (e instanceof WorkspaceError && !(await reviewFeature())) return { why: 'off' };
    throw e;
  }
  const keys = await reviewKeys(ring, row.areaId, row.libraryId, page);
  if (keys === null) return { why: 'locked', ...(page.leads === true ? { areaId: row.areaId } : {}) };
  const rows = [...page.notes];
  let next = page.next;
  while (next !== null && rows.length < most) { const more = await loadReview(row.libraryId, next, PAGE); rows.push(...more.notes); next = more.next; }
  const [{ notes, closed }, holds, names] = await Promise.all([
    openNotes(keys, row.libraryId, rows), allHolds(row.libraryId, page),
    Promise.all([areaKeys(ring, row.areaId), loadAreaNames(row.areaId)]).then(([held, sealed]) => openNames(held, row.areaId, sealed.names)).catch(() => new Map<string, string>())
  ]);
  return { log: { areaId: row.areaId, keys, writes: page.writes, leads: page.leads === true, names, now: Date.parse(page.now), holds, notes, closed, more: next !== null } };
}

export const slotsOf = async (keys: ReviewKeys, ids: readonly string[]): Promise<string[]> => Promise.all(ids.map((id) => slotOf(keys.slotKey, id)));
