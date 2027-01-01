/**
 * HOW MUCH OF A PASSAGE ITS PAGE DRAWS — the answer of the rights for `passage/see.ts`: the page of an address, also when it is opened from a QR code, with
 * an account or without one. Step 1 of the ladder shows the words, step 4 only what helps to find them in one's own copy: at most a handful of words.
 *
 * It protects nothing: a text that is here has already arrived. That is the matter of the service. Here a page that goes from hand to hand does not show
 * more than one may, also where a library does not keep rights yet.
 *
 * Pure but for `seeHere` — `scripts/app-rights-check.mjs`.
 */

import { str } from '../libraryKinds';
import type { Seen, SeeAsk } from '../passage/see';
import { loadedStores } from '../libraryStore';
import { decide, type ReaderKind } from './decide';
import { strictest, UNCLEAR, type Rights } from './rights';
import { knownFrom, type Known } from './known';
import { mayWrite } from './work';

export interface Who { readonly reader: ReaderKind; /** The library keeps rights: what came to this reader came because somebody said so. */ readonly passed: boolean }

export function seenOf(ask: SeeAsk, known: Known, who: Who): Seen {
  const { work, chapters = [] } = ask;
  /* My own words go wherever the group goes in which I put them. Words of somebody else that only stand there do not. */
  if (work.kind === 'text' || work.kind === 'delivery') {
    const strange = str(work.data, 'origin') === 'quoted' || known.records.about(work.id) !== null;
    if (!strange) return 'text';
  }
  const said = chapters.map((key) => known.place(work.id, key)), thing: Rights | null = said.length > 0 ? strictest(said) : known.of(work.id) ?? UNCLEAR;
  if (who.passed) return 'text';
  const url = str(work.data, 'url').trim();
  const { step } = decide({ thing, reader: who.reader, there: ask.opened, find: { hints: true, ...(/^https?:\/\//i.test(url) ? { link: url } : {}) } });
  return step === 1 ? 'text' : 'hints';
}

export function seeHere(ask: SeeAsk): Seen {
  const stores = [...new Set([...(ask.homes ?? []), ...loadedStores()])], home = ask.homes?.[0];
  const known = knownFrom({ entries: stores.flatMap((s) => s.all()) });
  return seenOf(ask, known, { reader: ask.visitor ? 'everybody' : home !== undefined && mayWrite(home.libraryId) ? 'me' : 'members', passed: ask.opened && ask.quotation !== true && home?.keepsRights === true });
}
