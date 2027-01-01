/**
 * HOW FAR THE SERVICE LETS A TEXT OR A FILE GO — the plain mark beside the sealed record (`app.library_reach`, 0172). The service cannot read the record;
 * it gets this number and a last day with the same save, and holds to it in every way out.
 *
 * <code>  0 whoever may write here · 1 the members · 2 the classes too · 3 also with a link · 4 everybody  </code>
 *
 * A class or everybody only for what is free, my own, under a licence or permitted; `3` is never set by the app itself. An entry of which nobody said
 * anything gets no mark, and in a library that keeps rights a full text without a mark stays with whoever may write.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { closed, untilTime, type Rights } from './rights';

export type Reach = 0 | 1 | 2 | 3 | 4;
export interface Mark { readonly reach: Reach | null; readonly until: string | null; readonly assistant: boolean | null }
/** What the service is told, for one entry or one file. `again`: only said again for new words; the service never lets it go further than it goes already. */
export interface MarkRow extends Mark { readonly entryId?: string; readonly fileId?: string; readonly again?: true }
export const NO_MARK: Mark = { reach: null, until: null, assistant: null };

export function reachOf(rights: Rights): Reach {
  if (closed(rights.state)) return 0;
  return rights.uses.has('public') ? 4 : rights.uses.has('class') ? 2 : rights.uses.has('read') ? 1 : 0;
}
export const markOf = (rights: Rights | null): Mark =>
  (rights === null ? NO_MARK : { reach: reachOf(rights), until: untilTime(rights.until), assistant: rights.uses.has('assistant') });

/** One thing the service holds a mark for, as it answers (`GET …/rights`). */
export interface Held { readonly entryId?: string | null; readonly fileId?: string | null; readonly kind: string; readonly said: number | null; readonly until: string | null; readonly assistant: boolean | null; readonly reach: number }

const sameTime = (a: string | null, b: string | null): boolean => (a === null || b === null ? a === b : Date.parse(a) === Date.parse(b));

/** What has to be told the service so that its marks say what the records say. Nothing is sent for what already agrees. */
export function marksToSend(held: readonly Held[], wanted: (one: Held) => Mark): MarkRow[] {
  const out: MarkRow[] = [];
  for (const one of held) {
    const mark = wanted(one);
    if (mark.reach === one.said && sameTime(mark.until, one.until) && mark.assistant === one.assistant) continue;
    out.push({ ...(one.entryId != null ? { entryId: one.entryId } : { fileId: one.fileId! }), ...mark });
  }
  return out;
}

/**
 * Further than the members (a class, a link, everybody) lets only whoever leads the group. Somebody who writes there writes the record; until the leader has
 * looked, the service holds the thing with the members and this is what waits.
 */
export const goesFurther = (one: Held, mark: Mark): boolean => mark.reach !== null && mark.reach > 1 && mark.reach > one.reach;

/** Who would have it now and would not after: said before anything is written. `from`, `to`: how far it goes. */
export interface Shift { readonly one: Held; readonly from: number; readonly to: number }
/** `keeps`: does the library keep rights already? If not, everything goes as far as whoever may read the library. */
export function shifts(held: readonly Held[], wanted: (one: Held) => Mark, full: (kind: string) => boolean, keeps: boolean): Shift[] {
  return held.flatMap((one) => {
    const to = wanted(one).reach ?? (full(one.kind) || one.fileId != null ? 0 : 4), from = keeps ? one.reach : 4;
    return from === to ? [] : [{ one, from, to }];
  });
}
