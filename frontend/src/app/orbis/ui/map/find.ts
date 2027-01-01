/**
 * ORBIS MAP — FINDING BY NAME (pure): towers and regions of a world, every typed word somewhere in the title. Titles are folded once for an
 * index and its language, and lie already in the order of equal rank, so that a search only walks through them once.
 */

import { folded } from '../../../forms/entryDesk';
import type { Words } from '../../content/content';
import type { RegionId, TowerId } from '../../core/types';
import type { MapIndex } from './model';

export interface FoundThing {
  readonly kind: 'tower' | 'region';
  readonly id: string;
  readonly title: string;
  /** The regions around it, outermost first. */
  readonly path: string;
}

interface Entry { readonly kind: 'tower' | 'region'; readonly id: string; readonly title: string; /** Folded, with a space before each word. */ readonly hay: string }

type WordsOf = (w: Words | undefined) => string;

const prepared = new WeakMap<MapIndex, WeakMap<WordsOf, readonly Entry[]>>();

/** Case, accents, ł and ß do not count; punctuation only parts words. */
const plain = (text: string): string => folded(text).replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function entries(index: MapIndex, words: WordsOf): readonly Entry[] {
  let byWords = prepared.get(index);
  if (byWords === undefined) prepared.set(index, byWords = new WeakMap());
  const had = byWords.get(words);
  if (had !== undefined) return had;
  const out: Entry[] = [];
  const put = (kind: Entry['kind'], id: string, title: string) => out.push({ kind, id, title, hay: ` ${plain(title)}` });
  for (const id of index.regions.keys()) { const r = index.world.regions.get(id)!; put('region', id, words(r.title) || r.name); }
  for (const t of index.world.towers.values()) put('tower', t.id, words(t.title) || t.name);
  /* Regions before towers, then the shorter title; equal ones keep the order of the world. */
  out.sort((a, b) => (a.kind === b.kind ? a.title.length - b.title.length : a.kind === 'region' ? -1 : 1));
  byWords.set(words, out);
  return out;
}

function pathOf(index: MapIndex, thing: Entry, words: WordsOf): string {
  const names: string[] = [];
  let at: RegionId | null = thing.kind === 'tower' ? index.world.towers.get(thing.id as TowerId)?.region ?? null : index.regions.get(thing.id as RegionId)?.parent ?? null;
  const seen = new Set<RegionId>();
  while (at !== null && !seen.has(at)) {
    seen.add(at);
    const region = index.world.regions.get(at);
    if (region === undefined) break;
    names.unshift(words(region.title) || region.name);
    at = region.parent;
  }
  return names.join(' › ');
}

/**
 * The first `most` hits and how many there are. Rank: the title begins with what was typed, every word begins a word of it, it merely
 * contains them. `there` leaves out towers that are not shown.
 */
export function findThings(index: MapIndex, query: string, words: WordsOf, there?: (id: TowerId) => boolean, most = 12): { readonly found: readonly FoundThing[]; readonly total: number } {
  const whole = plain(query);
  if (whole === '') return { found: [], total: 0 };
  const wanted = whole.split(' ');
  const begun = wanted.map((w) => ` ${w}`);
  const start = ` ${whole}`;
  const ranks: Entry[][] = [[], [], []];
  let total = 0;
  for (const one of entries(index, words)) {
    const { hay } = one;
    if (!wanted.every((w) => hay.includes(w))) continue;
    if (one.kind === 'tower' && there !== undefined && !there(one.id as TowerId)) continue;
    total += 1;
    const list = ranks[hay.startsWith(start) ? 0 : begun.every((w) => hay.includes(w)) ? 1 : 2]!;
    if (list.length < most) list.push(one);
  }
  const found = ranks.flat().slice(0, most).map((one) => ({ kind: one.kind, id: one.id, title: one.title, path: pathOf(index, one, words) }));
  return { found, total };
}
