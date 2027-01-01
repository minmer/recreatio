/**
 * MAY THIS BE TRANSLATED HERE? — the answer of the rights for `versions/rightsSlot.ts`. Only what is free or my own, and only when EVERYTHING the words
 * were taken from is. Nobody knows: no. Holy Scripture: no; its translations are the matter of the Church, whatever the years of its translators say.
 *
 * Pure but for `translateHere` — `scripts/app-rights-check.mjs`.
 */

import { t } from '../../core/i18n';
import { ids, itemsOf, str, type LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import type { Translatable } from '../versions/rightsSlot';
import type { Version } from '../versions/version';
import { targetOf } from '../versions/types';
import { decide, mayHave } from './decide';
import { knownFrom, type Known } from './known';
import { strictest, UNCLEAR, type Rights } from './rights';

/** Texts of the Liturgia that are taken from Scripture. */
const SCRIPTURE: ReadonlySet<string> = new Set(['psalm', 'canticle', 'reading']);

/** Is this Scripture, or was it taken from it? Followed through everything it names. */
export function isScripture(id: string, get: (id: string) => LibEntry | undefined, seen: ReadonlySet<string> = new Set()): boolean {
  const key = id.toLowerCase(), e = get(id);
  if (e === undefined || seen.has(key)) return false;
  const next = new Set([...seen, key]), any = (list: readonly string[]): boolean => list.some((x) => isScripture(x, get, next));
  switch (e.kind) {
    case 'work': return str(e.data, 'workType') === 'bible' || str(e.data, 'scheme') === 'bible' || any([...ids(e.data, 'editionOf'), ...ids(e.data, 'container')]);
    case 'lit_text': return SCRIPTURE.has(str(e.data, 'resource_type'));
    case 'quote': case 'sourcetext': return any(ids(e.data, 'work'));
    case 'textwork': return any(ids(e.data, 'of'));
    case 'wording': {
      const from = e.data.from as { work?: unknown; entry?: unknown } | undefined, name = [from?.work, from?.entry].filter((x): x is string => typeof x === 'string');
      return any([...name, ...ids(e.data, 'translates'), ...ids(e.data, 'of'), ...itemsOf(e.data, 'places').flatMap((p) => ids(p, 'work'))]);
    }
    default: return false;
  }
}

export type Refused = 'scripture' | 'protected' | 'unclear' | 'notFor';
export function translatable(version: Version, books: readonly LibEntry[], known: Known, get: (id: string) => LibEntry | undefined): { readonly yes: boolean; readonly why: Refused | null } {
  const named = [...books.map((b) => b.id), ...version.places.map((p) => p.work), ...version.of, ...(version.entry === undefined ? [] : [version.entry.id]),
    ...[version.from, version.carrier].flatMap((c) => (c == null ? [] : [targetOf(c)]))];
  if (named.some((id) => isScripture(id, get))) return { yes: false, why: 'scripture' };
  const said: Rights[] = [];
  if (version.entry !== undefined) said.push(known.of(version.entry.id) ?? UNCLEAR);
  if (version.carrier !== null && targetOf(version.carrier) !== version.entry?.id) said.push(known.carried(version.carrier));
  if (version.from !== undefined) said.push(known.carried(version.from));
  for (const p of version.places) if (p.role !== 'quoted') said.push(known.place(p.work, p.part ?? ''));
  const thing = strictest(said) ?? UNCLEAR;
  if (decide({ thing, reader: 'me', use: 'translate' }).step === 1) return { yes: true, why: null };
  const { why } = mayHave(thing, 'me', 'translate');
  return { yes: false, why: why === 'unclear' ? 'unclear' : why === 'notFor' ? 'notFor' : 'protected' };
}

export function translateHere(version: Version, books: readonly LibEntry[]): Translatable {
  const entries = loadedStores().flatMap((s) => s.all()), at = new Map(entries.map((e) => [e.id.toLowerCase(), e]));
  const { yes, why } = translatable(version, books, knownFrom({ entries }), (id) => at.get(id.toLowerCase()));
  return { yes, why: why === null ? '' : t(`rights.translate.${why}`) };
}
