/** VERSIONS — from marked words in the reader to the page of these words. Loaded with the first tap on its button. */
import type { Lookup } from '../libraryKinds';
import { openPart } from '../sourceFind';
import { readStoredWords } from '../words';
import { carrierPath } from './address';
import { groundOf } from './load';
import { carrierFor, type Marked, type PartHere } from './make';
import type { Carrier } from './types';

export async function passageAt(marked: Marked, here: PartHere, look: Lookup, partId?: string): Promise<string | null> {
  const got = await carrierAt(marked, here, look, partId);
  return got === null ? null : carrierPath(got);
}
/** Where the marked words stand; `null`: they are no running text. */
export async function carrierAt(marked: Marked, here: PartHere, look: Lookup, partId?: string): Promise<Carrier | null> {
  const entry = partId === undefined ? null : await openPart(look, partId);
  const got = await carrierFor(marked, entry === null ? here : { ...here, words: readStoredWords(entry.data.words) }, groundOf(look));
  return got?.carrier ?? null;
}
