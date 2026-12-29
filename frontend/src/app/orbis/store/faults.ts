/**
 * ORBIS STORE — WHAT CAN BE WRONG, by name. Reading never throws for content: what is broken is left out and named here, so that a
 * screen can say it and an author can repair it. Words: `locales/<lang>/orbisStore.json`.
 */

import { t as say, type T } from '../../core/i18n';
import { Unreachable } from '../../core/session';

export type FaultCode =
  /** This browser may not read the layer (or it is gone). */
  | 'noAccess'
  /** The sign-in is not valid any more; what lies here stays. */
  | 'signedOut'
  /** The service cannot be reached and this device has no copy. */
  | 'offline'
  /** The service refused for another reason; `detail` says which. */
  | 'refused'
  /** A layer without its `orbis-world` entry: its creation was interrupted. */
  | 'noWorld'
  | 'twoWorlds'
  /** The service shows less than this device has seen already (a restored database, say). */
  | 'olderState'
  /** An entry that belongs to another collection. */
  | 'otherLayer'
  /** No key fits the seal. */
  | 'locked'
  /** The entry opens, but does not say what it has to. */
  | 'broken'
  /** Written by a newer version of the app. */
  | 'newer'
  /** Two entries for the same region; the later one is left out. */
  | 'twice'
  /** A part of an entry or a file was left out (`detail`: which). */
  | 'part'
  | 'fileMissing'
  /** The content is not what the index says: never used. */
  | 'fileHash'
  | 'fileLocked'
  | 'fileBroken'
  | 'baseCircle'
  | 'baseTooDeep';

export interface Fault {
  readonly code: FaultCode;
  /** The layer it is about. */
  readonly library: string;
  readonly entry?: string;
  readonly kind?: string;
  readonly file?: string;
  readonly detail?: string;
}

export const faultText = (fault: Fault, t: T | typeof say = say): string =>
  t(`orbisStore.fault.${fault.code}`, { detail: fault.detail ?? '' });

/** The service has said no, about this very thing. Everything else may pass (signed out, a fault of the service, no network). */
export const isNo = (error: unknown): boolean => [403, 404, 410].includes((error as { status?: number } | null)?.status ?? 0);
/** May the same succeed later without anybody changing something in the world? */
export const passes = (f: Pick<Fault, 'code'>): boolean => f.code === 'offline' || f.code === 'refused' || f.code === 'signedOut';

/** A refusal or a missing network as a fault. Everything else is a bug and goes on. */
export function faultOf(error: unknown, library: string): Fault {
  if (error instanceof Unreachable) return { code: 'offline', library };
  const status = (error as { status?: unknown } | null)?.status;
  if (isNo(error)) return { code: 'noAccess', library };
  if (status === 401) return { code: 'signedOut', library };
  return { code: 'refused', library, detail: error instanceof Error ? error.message : '' };
}

/** `work` for every item, at most `width` at once, the results in order. The first failure stops what has not begun. */
export async function several<A, B>(items: readonly A[], width: number, work: (item: A, at: number) => Promise<B>): Promise<B[]> {
  const out = new Array<B>(items.length);
  let next = 0;
  let stopped = false;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length && !stopped) {
      const at = next++;
      try { out[at] = await work(items[at]!, at); } catch (e) { stopped = true; throw e; }
    }
  }));
  return out;
}
