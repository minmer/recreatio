/**
 * ORBIS STORE — EVERY ANSWER LIES ON THIS DEVICE AT ONCE, long before it is sent: one small write each, under a key of its own, so that
 * neither a crash nor another tab can take it away. Sending stays bundled (`learner.ts`); what is laid down in a batch leaves here only then.
 * A note that is left over (the tab died) is found by the next one that opens the world. Twice sent does no harm: answers are united by id.
 *
 * Sealed for the learner; without an account open, as everything of a browser without an account (DECISIONS D79).
 */

import { holderKey, openForHolder, sealForHolder, type Holder } from '../../cogita/learn';
import { isObject } from '../../core/jsonKit';
import type { LayerId } from '../core/types';
import { DEVICE, placeOf as storeOf, type Place } from './place';

const NOTES = 'orbis-now:';
const placeOf = (library: LayerId, holder: Holder): string => `${NOTES}${library}:${holderKey(holder)}:`;

export interface Notes { readonly answers: readonly unknown[]; readonly wins: readonly unknown[]; readonly carried: readonly unknown[]; readonly scope: readonly unknown[] }

export class Journal {
  /** On their way to the device: nothing is taken away before it has arrived. */
  private readonly going = new Map<string, Promise<unknown>>();

  constructor(private readonly holder: Holder) {}

  note(library: LayerId, kind: keyof Notes, one: { readonly id: string }): void {
    const key = `${placeOf(library, this.holder)}${one.id}`;
    const run = sealForHolder(this.holder, library, JSON.stringify({ [kind]: [one] })).then((text) => storeOf(this.holder).put(key, text)).catch(() => false).finally(() => { this.going.delete(key); });
    this.going.set(key, run);
  }

  async drop(library: LayerId, ids: Iterable<string>): Promise<void> {
    for (const id of ids) {
      const key = `${placeOf(library, this.holder)}${id}`;
      await this.going.get(key);
      await storeOf(this.holder).remove(key);
    }
  }

  /** These are where they belong: a note that was left over (the tab died between laying a batch down and taking the note away) goes. */
  async arrived(library: LayerId, ids: ReadonlySet<string>): Promise<void> {
    const start = placeOf(library, this.holder);
    if (ids.size > 0) await this.drop(library, (await storeOf(this.holder).keys(start)).map((key) => key.slice(start.length)).filter((id) => ids.has(id)));
  }

  /** Everything noted for this learner and collection, by whatever tab. */
  async read(library: LayerId): Promise<Notes> {
    const answers: unknown[] = [], wins: unknown[] = [], carried: unknown[] = [], scope: unknown[] = [];
    for (const key of await storeOf(this.holder).keys(placeOf(library, this.holder))) {
      const text = await storeOf(this.holder).get<string>(key);
      const plain = typeof text === 'string' ? await openForHolder(this.holder, library, text) : null;
      if (plain === null) continue;
      try {
        const one = JSON.parse(plain) as unknown;
        if (!isObject(one)) continue;
        if (Array.isArray(one.answers)) answers.push(...one.answers);
        if (Array.isArray(one.wins)) wins.push(...one.wins);
        if (Array.isArray(one.carried)) carried.push(...one.carried);
        if (Array.isArray(one.scope)) scope.push(...one.scope);
      } catch { /* damaged */ }
    }
    return { answers, wins, carried, scope };
  }
}

/** The collections of which notes of this learner lie here. */
export async function notedOf(holder: Holder): Promise<LayerId[]> {
  const whose = `:${holderKey(holder)}:`;
  return [...new Set((await storeOf(holder).keys(NOTES)).filter((key) => key.includes(whose)).map((key) => key.split(':')[1] ?? ''))].filter((id) => id !== '');
}

/** Collections and browser learners (without an account) of whom notes lie here. */
export async function notedHere(place: Place = DEVICE): Promise<{ readonly library: LayerId; readonly id: string }[]> {
  const out = new Map<string, { library: LayerId; id: string }>();
  for (const key of await place.keys(NOTES)) {
    const [, library, sort, id] = key.split(':');
    if (sort === 'l' && library !== undefined && id !== undefined) out.set(`${library}:${id}`, { library, id });
  }
  return [...out.values()];
}
