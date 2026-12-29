/**
 * WHO STILL WAITS FOR A KEY — what the hand-over in this browser could not do, and why (`notifyRich.ts` notes it, the alerts
 * say it, calmly: one line per place, no number at the bell). Held in memory only; a success takes the line away.
 */

import { forgetOnLeaving } from '../core/leaving';

export type StuckWhy = 'locked' | 'noRole' | 'noOpen' | 'failed';

export interface Stuck {
  /** `role:<form>`, `chat:<chat>` or `locked`. */
  readonly key: string;
  readonly name: string | null;
  /** How many people — `null`: not known. */
  readonly people: number | null;
  readonly why: StuckWhy;
  readonly message?: string;
  readonly href: string;
  readonly areaId: string | null;
}

const stuck = new Map<string, Stuck>();

export const stuckNow = (): readonly Stuck[] => [...stuck.values()];
export const noteStuck = (one: Stuck): void => { stuck.set(one.key, one); };
export const clearStuck = (key: string): void => { stuck.delete(key); };
/** What nobody waits for any more goes away. */
export function keepStuck(prefix: 'role:' | 'chat:', waiting: readonly string[]): void {
  for (const key of stuck.keys()) if (key.startsWith(prefix) && !waiting.includes(key.slice(prefix.length))) stuck.delete(key);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  stuck.clear();
});
