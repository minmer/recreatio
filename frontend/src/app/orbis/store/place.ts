/**
 * ORBIS STORE — WHERE WHAT A LEARNER DOES LIES ON THIS DEVICE: in the lasting storage of the browser, or, for a visit without an account and without
 * a link, only in this tab (`core/visit.ts`, DECISIONS D92). Everything that writes for a learner asks here, so nothing of a visit can lie elsewhere.
 */

import type { Holder } from '../../cogita/learn';
import { idbDelete, idbGet, idbKeys, idbPut, idbUpdate } from '../../core/idb';
import { VISIT_SIGN, visitId, visitStore } from '../../core/visit';

export interface Place {
  readonly get: <T>(key: string) => Promise<T | null>;
  readonly put: (key: string, value: unknown) => Promise<boolean>;
  readonly update: (key: string, change: (had: unknown) => unknown) => Promise<boolean>;
  readonly remove: (key: string) => Promise<void>;
  readonly keys: (prefix?: string) => Promise<string[]>;
}
export const DEVICE: Place = {
  get: (key) => idbGet('progress', key), put: (key, value) => idbPut('progress', key, value), update: (key, change) => idbUpdate('progress', key, change),
  remove: (key) => idbDelete('progress', key), keys: (prefix) => idbKeys('progress', prefix)
};
export const VISIT: Place = visitStore;

/** Whoever learns in a public world without an account, a link or a place. */
export const visitor = (): Holder => ({ kind: 'local', id: visitId() });
export const isVisit = (holder: Holder): boolean => holder.kind === 'local' && holder.id.startsWith(VISIT_SIGN);
export const placeOf = (holder: Holder): Place => (isVisit(holder) ? VISIT : DEVICE);
