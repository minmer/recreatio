/**
 * 2026-12-20 (owner: „the only thing that is done is to check whether there are new progresses that are saved") — THE LEARNER'S PROGRESS
 * ON THIS DEVICE. Until now every opening of a world fetched and opened every batch of answers there ever was. Now the opened progress
 * lies here (sealed under the device and the account, `core/copies.ts`), with the moment up to which the service was read: opening a
 * world takes the copy and asks only for what came since — from this device or another.
 * <code>
 *   what the copy is      a cache of the service's batches — never the only place of an answer: what has not gone out yet waits in the
 *                         outbox, as before (`learn.ts`)
 *   since                 a few minutes earlier than the last reading: batches written at the same moment are read again (each has its id)
 *   every two weeks       the whole progress once more, in idle time (`stale`)
 * </code>
 * Only for an account (not for a seat, not without an account: that progress lies in this browser anyway), only where copies may be kept.
 */

import { dropText, keepText, keptText } from '../core/copies';
import { step } from '../core/steps';

/** What is kept, as `learn.ts` writes it. */
export interface LearnerCopy<K> {
  readonly v: 1;
  /** The service's time of the last complete reading. */
  readonly since: string;
  /** When the whole progress was last read (ms). */
  readonly wholeAt: number;
  /** The newest batch of the kinds of which the service keeps only the newest (ms). */
  readonly latest: Readonly<Record<string, number>>;
  readonly kept: K;
}

/** Read again from this long before the last reading. */
const MARGIN_MS = 5 * 60_000;
const WHOLE_MS = 14 * 86_400_000;

const nameOf = (libraryId: string, holder: string): string => `learner:${libraryId}:${holder}`;

export async function openLearnerCopy<K>(libraryId: string, holder: string): Promise<LearnerCopy<K> | null> {
  const text = await keptText(nameOf(libraryId, holder));
  if (text === null) return null;
  try {
    const raw = step('learner-copy', () => JSON.parse(text) as Partial<LearnerCopy<K>>);
    if (raw.v !== 1 || typeof raw.since !== 'string' || !Number.isFinite(Date.parse(raw.since)) || typeof raw.kept !== 'object' || raw.kept === null) return null;
    return { v: 1, since: raw.since, wholeAt: typeof raw.wholeAt === 'number' ? raw.wholeAt : 0, latest: raw.latest ?? {}, kept: raw.kept };
  } catch {
    return null;
  }
}

export const keepLearnerCopy = <K>(libraryId: string, holder: string, copy: LearnerCopy<K>): Promise<void> => keepText(nameOf(libraryId, holder), JSON.stringify(copy));
export const dropLearnerCopy = (libraryId: string, holder: string): Promise<void> => dropText(nameOf(libraryId, holder));

/** From when to ask the service again. */
export const askSince = (copy: Pick<LearnerCopy<unknown>, 'since'>): string => new Date(Date.parse(copy.since) - MARGIN_MS).toISOString();
/** Time for the whole progress once more. */
export const stale = (copy: Pick<LearnerCopy<unknown>, 'wholeAt'>, now = Date.now()): boolean => now - copy.wholeAt > WHOLE_MS;
