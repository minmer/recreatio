/**
 * FORMS — WHAT IS MISSING IN AN HOUR AND COULD BE READ ELSEWHERE. A place without its text says exactly what it is and asks whoever can fetch it
 * (`OfficeFetch.tsx`, put in here by the page of the breviary). That one draws the link, the button and, once fetched, the words; it gives nothing back to
 * the form. Without it the place says only that the text is not here. An arrangement has no such place: its passages are fetched on the page of the passage.
 */
import type { ComponentType } from 'react';
import type { Office } from './address';

export interface MissingPiece {
  readonly date: string; readonly hour: Office;
  /** The place in the hour ("psalmody.2"), and all places of the hour that are shown. */
  readonly place: string; readonly places: readonly string[];
  readonly language: string;
  /** The psalms of the hour, to know the same prayer again; `null`: one of them is not known. */
  readonly psalms: readonly number[] | null;
  /** The first missing place of its hour: what is said once stands there. */
  readonly first: boolean;
  /** One and the same for all places of this hour on the page: they share one question. */
  readonly hold: object;
}
type Fetcher = ComponentType<{ readonly piece: MissingPiece }>;
let fetcher: Fetcher | null = null;
export const setFetcher = (one: Fetcher | null): void => { fetcher = one; };
export const fetcherHere = (): Fetcher | null => fetcher;
