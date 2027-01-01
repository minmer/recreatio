/**
 * FORMS — MAY THIS READER SEE THIS PASSAGE HERE, AND WHAT INSTEAD? The answer belongs to `rights/` (`decide`), not to this folder; whoever joins the two
 * puts one function in here. The steps are the same as there:
 *
 *   1 the whole text · 2 the short quotation · 3 fetched on this device from its website · 4 the link, to find it in one's own copy · 5 what the source is
 *
 * As long as nobody has: what can be read here is shown, as everywhere today, and of the rest the form says what it is. A form never has an empty box.
 */
import type { LibEntry } from '../libraryKinds';
import type { Carrier } from '../versions/types';

export type Step = 1 | 2 | 3 | 4 | 5;
export interface Decision { readonly step: Step; readonly why: string; readonly link?: string }
export interface Asked {
  readonly from: Carrier;
  /** What carries the words, and the source it stands in, as far as this reader sees them. */
  readonly entry?: LibEntry; readonly source?: LibEntry;
  /** The words arrived. */
  readonly there: boolean;
  /** For looking at it, on paper, or for a screen others look at. */
  readonly use: 'read' | 'print' | 'live';
}
type Decide = (q: Asked) => Decision;
let asked: Decide | null = null;
export const setDecide = (fn: Decide | null): void => { asked = fn; };
export const decideHere = (q: Asked): Decision => asked?.(q) ?? (q.there ? { step: 1, why: 'today' } : { step: 5, why: 'absent' });
