/**
 * PASSAGES — WHAT MAY THIS READER SEE HERE? One slot for the answer; the rights (`library/rights/forPassages.ts`) put their function in. Without it whoever
 * can open the text sees the passage. That is safe, because a key and the service decide who opens it; this decides only how much of it the page draws.
 */
import type { LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';

/** The words with what surrounds them · a few lines · numbers and the few words that find it · only the address · nothing. */
export type Seen = 'text' | 'short' | 'hints' | 'link' | 'nothing';
export interface SeeAsk {
  readonly work: LibEntry;
  /** The text lies open to this reader. */
  readonly opened: boolean;
  /** Without an account. */
  readonly visitor: boolean;
  /** The library the text lies in, first, and the one of the address: opened without an account they are in no list of this tab. */
  readonly homes?: readonly LibraryStore[];
  /** Asked about the words of a quotation: that its source came through says nothing about how long a piece of it may be. */
  readonly quotation?: boolean;
  /** The chapters (their keys) the passage touches: a free novel may have a protected introduction. */
  readonly chapters?: readonly string[];
}
let asked: ((ask: SeeAsk) => Seen) | null = null;
export const setMaySee = (fn: ((ask: SeeAsk) => Seen) | null): void => { asked = fn; };
/** Whatever is answered, nothing is shown that could not be opened. */
export function maySee(ask: SeeAsk): Seen {
  const said = asked === null ? 'text' : asked(ask);
  return ask.opened || (said !== 'text' && said !== 'short') ? said : 'hints';
}
