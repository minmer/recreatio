/**
 * 2026-12-31 (0171, DECISIONS.md R35) — WHAT A PLACE LEARNED IN THE EARLIER WORLDS (knowledge bases), for the person it was linked with. The same as
 * `orbis/store/learner.ts` `adoptPlace` does for Orbis; both are begun by `orbis/store/placeAlong.ts`, after "that was me".
 */

import { ownPlace } from './holders';
import { absorb, allPages, EMPTY_PROGRESS, Learner, loadEverySeatBatch, openOwn, pending, type BatchKind, type Holder, type Progress, type StoredBatch } from './learn';

type Place = Extract<Holder, { kind: 'seat' }>;
type Person = Extract<Holder, { kind: 'role' }>;

const KINDS: readonly BatchKind[] = ['answers', 'position', 'values', 'suspend', 'run'];
const empty = (p: Progress): boolean => p.answers.size === 0 && p.runs.size === 0 && p.positions.size === 0 && p.suspended.size === 0 && Object.keys(p.values).length === 0;

/** Base → what the place has there. `complete`: read to the end. */
export async function basesAt(place: Place): Promise<{ readonly by: ReadonlyMap<string, Progress>; readonly complete: boolean }> {
  const by = new Map<string, Progress>();
  const take = async (batch: StoredBatch): Promise<void> => {
    const body = await openOwn(place, batch), library = batch.libraryId.toLowerCase();
    /* `absorb` passes over what belongs to Orbis. */
    if (body !== null) by.set(library, absorb(by.get(library) ?? EMPTY_PROGRESS, body));
  };
  const { complete } = await allPages((after) => loadEverySeatBatch(place.token, after, KINDS), async (batches) => { for (const batch of batches) await take(batch); });
  /* … and what still waits on this device. */
  for (const batch of await pending(place)) await take({ ...batch, holderRoleId: null, holderSeatId: null, key: batch.keyForHolder, createdAt: '' });
  for (const [library, had] of by) if (empty(had)) by.delete(library);
  return { by, complete };
}

/**
 * Into the private area of the person. `whole`: nothing is missing there. `kept`: bases the account may not open by itself; what was learned there is
 * not lost, it lies with the place, and the place opens with the account (`seats/accountSeats.ts`).
 */
export async function adoptBases(place: Place, person: Person, opens: (libraryId: string) => Promise<boolean>): Promise<{ readonly bases: number; readonly whole: boolean; readonly kept: number }> {
  const { by, complete } = await basesAt(place);
  let whole = complete, kept = 0;
  if (by.size === 0) return { bases: 0, whole, kept };
  const areaId = await ownPlace();
  if (areaId === null) return { bases: by.size, whole: false, kept };
  for (const [library, had] of by) {
    if (!await opens(library)) { kept += 1; continue; }
    const into = new Learner(library, person, { areaId, intake: null, own: true });
    /* What the person has is read first: only what is missing is sealed. */
    if (!await into.loadWhole() || !(await into.takeFrom(had)).whole) whole = false;
  }
  return { bases: by.size, whole, kept };
}
