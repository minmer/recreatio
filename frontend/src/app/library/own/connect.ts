/**
 * QUOTATIONS IN MY OWN TEXTS THAT COULD BE CONNECTED — which words of mine also stand in a source? The words themselves say it, not a title:
 * five words in a row that are the same are a seed, and from there it is followed in both directions, over a single word that is different.
 * Capital letters, signs, accents and a note number at a word do not count (as everywhere in `versions/`).
 *
 * My texts are read once into numbers; every source is then run past them once, so a shelf of books needs one passage and hardly any memory.
 * It only finds. What a person confirms is a version beside the text (`connection`), never a change in the text.
 */
import { ids, str, type LibEntry } from '../libraryKinds';
import type { SaveInput } from '../libraryStore';
import { newId } from '../../core/ids';
import { forgetOnLeaving } from '../../core/leaving';
import { plainText } from '../libraryMarkup';
import { wordSpans } from '../words';
import { endOf, takeWords, type Piece } from '../versions/carrier';
import { looseForm, markOf, tidy } from '../versions/revision';
import { entryFor, joined, withPlace } from '../versions/save';
import { readCarrier, type Carrier, type OwnField, type WordRange } from '../versions/types';
import { asWording, ownPieces, readPlaces, wordFieldsOf, WORDING_KIND, type VPlace } from '../versions/version';
import type { Reach } from './editions';

/** Words in a row that must be the same, words a find must have, and how few are enough between quotation marks. */
export const SEED = 5;
const LEAST = 8, LEAST_QUOTED = 5, SAME = 0.8;
/** A run that stands in very many places is a way of speaking: only so many places are followed. */
const FOLLOW = 48;

export interface OwnText { readonly entry: LibEntry; readonly field: OwnField; readonly pieces: readonly Piece[]; readonly count: number; readonly cites: readonly { readonly at: number; readonly key: string }[] }

/** A library says the same words again and again. */
let forms = new Map<string, string>();
const loose = (word: string): string => { const had = forms.get(word); if (had !== undefined) return had; if (forms.size > 300_000) forms = new Map(); const made = looseForm(word); forms.set(word, made); return made; };
/* They are words out of somebody's own texts. */
forgetOnLeaving(() => {
  forms = new Map();
});
export const looseOfPieces = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => p.spans.map(([a, b]) => loose(p.raw.slice(a, b))));

const OPEN = '\uE012', SHUT = '\uE013';
/** Where the text already names a source: behind which word, and which one. */
export function citesIn(markup: string): { at: number; key: string }[] {
  const keys: string[] = [], marked = tidy(plainText(markup.replace(/!?\[@([^\],;\s]+)[^\]]*\]/g, (_, key: string) => ` ${OPEN}${keys.push(key) - 1}${SHUT} `), true, 'plain', true)); // i18n-ignore
  const out: { at: number; key: string }[] = [];
  let before = 0, from = 0;
  for (const m of marked.matchAll(new RegExp(`${OPEN}(\\d+)${SHUT}`, 'g'))) {
    before += wordSpans(marked.slice(from, m.index)).length;
    from = m.index! + m[0].length;
    out.push({ at: before, key: keys[Number(m[1])]! });
  }
  return out;
}
export function ownText(entry: LibEntry): OwnText | null {
  const field = wordFieldsOf(entry)[0];
  if (field === undefined || (entry.kind !== 'text' && entry.kind !== 'delivery') || str(entry.data, 'origin') === 'quoted') return null;
  const pieces = ownPieces(entry.data, field), count = pieces.reduce((n, p) => n + p.spans.length, 0);
  return count < SEED ? null : { entry, field, pieces, count, cites: field === 'body' ? citesIn(str(entry.data, 'body')) : [] };
}

/* -- The seeds ------------------------------------------------------------------------------------------------------------------------------ */

export interface Seeds { readonly texts: readonly OwnText[]; readonly starts: Int32Array; readonly words: Int32Array; readonly ids: ReadonlyMap<string, number>; readonly head: Int32Array; readonly next: Int32Array; readonly mask: number }
const hashAt = (words: Int32Array, i: number): number => { let h = 17; for (let k = 0; k < SEED; k += 1) h = Math.imul(h ^ words[i + k]!, 0x5bd1e995) + (h >>> 13); return (h ^ (h >>> 15)) >>> 0; };
export function seedsOf(texts: readonly OwnText[]): Seeds {
  const total = texts.reduce((n, t) => n + t.count + 1, 0), words = new Int32Array(total).fill(-1), starts = new Int32Array(texts.length), known = new Map<string, number>();
  let at = 0;
  texts.forEach((t, i) => {
    starts[i] = at;
    for (const w of looseOfPieces(t.pieces)) { let id = known.get(w); if (id === undefined) { id = known.size; known.set(w, id); } words[at] = id; at += 1; }
    at += 1;
  });
  let size = 1024;
  while (size < total * 2) size *= 2;
  const head = new Int32Array(size).fill(-1), next = new Int32Array(total).fill(-1), mask = size - 1;
  for (let i = total - SEED; i >= 0; i -= 1) {
    let whole = true;
    for (let k = 0; k < SEED; k += 1) if (words[i + k]! < 0) { whole = false; break; }
    if (!whole) continue;
    const h = hashAt(words, i) & mask;
    next[i] = head[h]!; head[h] = i;
  }
  return { texts, starts, words, ids: known, head, next, mask };
}

export interface Found { readonly text: number; /** Numbers of words, counted from 1, in my text and in what was run past. */ readonly mine: WordRange; readonly there: WordRange; readonly same: number }
/** What of my texts stands in these words. */
export function runPast(seeds: Seeds, source: readonly string[]): Found[] {
  const { words, starts, head, next, mask } = seeds, there = new Int32Array(source.length);
  for (let i = 0; i < source.length; i += 1) there[i] = seeds.ids.get(source[i]!) ?? -1;
  const found: { text: number; a: number; b: number; c: number; d: number; same: number }[] = [];
  const textAt = (pos: number): number => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid]! <= pos) lo = mid; else hi = mid - 1; } return lo; };
  const like = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < words.length && j < there.length && words[i]! >= 0 && words[i] === there[j];
  /** On from an equal pair: one word may be different, left out or put in, as long as two equal ones follow. */
  const follow = (i: number, j: number, step: 1 | -1): { i: number; j: number; same: number } => {
    let same = 0;
    for (;;) {
      if (like(i + step, j + step)) { i += step; j += step; same += 1; continue; }
      const over = ([[2, 2], [2, 1], [1, 2]] as const).find(([x, y]) => like(i + x * step, j + y * step) && like(i + (x + 1) * step, j + (y + 1) * step) && (x === 1 || words[i + step]! >= 0));
      if (over === undefined) return { i, j, same };
      i += over[0] * step; j += over[1] * step; same += 1;
    }
  };
  for (let j = 0; j + SEED <= there.length; j += 1) {
    let whole = true;
    for (let k = 0; k < SEED; k += 1) if (there[j + k]! < 0) { whole = false; break; }
    if (!whole) continue;
    let n = 0;
    for (let i = head[hashAt(there, j) & mask]!; i >= 0 && n < FOLLOW; i = next[i]!) {
      let same = true;
      for (let k = 0; k < SEED; k += 1) if (words[i + k] !== there[j + k]) { same = false; break; }
      if (!same) continue;
      n += 1;
      if (found.some((f) => f.a <= i && i <= f.b && f.c <= j && j <= f.d)) continue;
      const on = follow(i + SEED - 1, j + SEED - 1, 1), back = follow(i, j, -1);
      found.push({ text: textAt(i), a: back.i, b: on.i, c: back.j, d: on.j, same: SEED + on.same + back.same });
    }
  }
  return found.map((f) => ({ text: f.text, mine: [f.a - starts[f.text]! + 1, f.b - starts[f.text]! + 1] as const, there: [f.c + 1, f.d + 1] as const, same: f.same }));
}

const MARKS_IN = /[„“”"«»‚‘’]/u; // i18n-ignore
/** The words before and after a passage, and whether I put it between quotation marks. */
export function around(pieces: readonly Piece[], [a, b]: WordRange, more = 6): { readonly before: string; readonly after: string; readonly quoted: boolean } {
  let n = 0;
  for (const p of pieces) {
    const here = p.spans.length;
    if (a <= n + here) {
      const first = a - n - 1, last = Math.min(b - n - 1, here - 1), from = p.spans[first]![0], to = p.spans[last]![1];
      return { before: p.raw.slice(p.spans[Math.max(0, first - more)]![0], from), after: b > n + here ? '' : p.raw.slice(endOf(p.raw, from, to), p.spans[Math.min(here - 1, last + more)]![1]), quoted: MARKS_IN.test(p.raw.slice(Math.max(0, from - 2), from)) && (b > n + here || MARKS_IN.test(p.raw.slice(to, to + 3))) };
    }
    n += here;
  }
  return { before: '', after: '', quoted: false };
}
/** Enough to be shown: long enough, mostly the same, and with words that say something. */
export function worth(found: Found, text: OwnText): boolean {
  const size = found.mine[1] - found.mine[0] + 1, other = found.there[1] - found.there[0] + 1;
  if (found.same / Math.max(size, other) < SAME) return false;
  if (size < LEAST && !(size >= LEAST_QUOTED && around(text.pieces, found.mine).quoted)) return false;
  const said = takeWords(text.pieces, found.mine);
  return said !== null && new Set(wordSpans(said.text).map(([a, b]) => loose(said.text.slice(a, b))).filter((w) => w.length >= 4)).size >= 3;
}

/* -- One proposal --------------------------------------------------------------------------------------------------------------------------- */

export interface Hit {
  /** A quotation, a text of Liturgia, a version, a song; or the book. */
  readonly entry: LibEntry;
  readonly there: WordRange;
  /** All of the thing's words, not only some. */
  readonly whole: boolean;
  readonly words: string;
  /** In a book: where it stands. */
  readonly place?: Extract<Carrier, { in: 'source' }>;
}
export interface Proposal { readonly id: string; readonly text: OwnText; readonly mine: WordRange; readonly words: string; readonly hits: readonly Hit[] }
const overlap = (a: WordRange, b: WordRange): number => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) + 1;
/** Another source for the same words of mine stands with them, not as a second proposal. */
export function addTo(all: readonly Proposal[], text: OwnText, mine: WordRange, hit: Hit): Proposal[] {
  const size = (r: WordRange): number => r[1] - r[0] + 1, at = all.findIndex((p) => p.text.entry.id === text.entry.id && overlap(p.mine, mine) >= 0.6 * Math.max(size(p.mine), size(mine)));
  const make = (range: WordRange, hits: readonly Hit[]): Proposal => ({ id: `${text.entry.id}/${range.join('-')}`, text, mine: range, words: takeWords(text.pieces, range)?.text ?? '', hits });
  if (at < 0) return [...all, make(mine, [hit])];
  const had = all[at]!;
  if (had.hits.some((h) => h.entry.id === hit.entry.id && (h.place === undefined || (h.place.locator === hit.place?.locator && h.place.part === hit.place.part)))) return [...all];
  /* what is shown keeps its place on the page */
  return all.map((p, i) => (i === at ? { ...had, hits: [...had.hits, hit] } : p));
}

/** What an entry stands for when one asks whether a text names it already: itself, its book, the books of its places. */
export function standsFor(entry: LibEntry): string[] {
  if (entry.kind === 'quote') return [entry.id, ...ids(entry.data, 'work')];
  if (entry.kind === WORDING_KIND) return [entry.id, ...readPlaces(entry.data).map((p) => p.work)];
  return [entry.id];
}
const NEAR = 30;
/** The last word of the paragraph in which a word stands. A place at the very beginning of the next one still belongs to it. */
const endOfParagraph = (pieces: readonly Piece[], word: number): number => { let n = 0; for (const p of pieces) { n += p.spans.length; if (word <= n) break; } return n; };
/** The versions that point at some words of a text. */
const passagesOf = (text: string, pointing: Reach['pointing']): { readonly entry: LibEntry; readonly words: WordRange; readonly rev: string }[] => pointing(text).flatMap((entry) => {
  const c = entry.kind === WORDING_KIND ? readCarrier(entry.data.from) : null;
  return c?.in === 'text' && c.entry === text && c.words !== undefined ? [{ entry, words: c.words, rev: c.rev }] : [];
});
/** My text names this source at these words, or somebody has connected them before. */
export function isConnected(p: Pick<Proposal, 'text' | 'mine'>, hit: Hit, { look, pointing }: Reach): boolean {
  const means = new Set(standsFor(hit.entry)), about = (key: string): string[] => { const e = look.get(key) ?? look.byKey(key); return e === undefined ? [key] : standsFor(e); };
  const until = Math.min(p.mine[1] + NEAR, endOfParagraph(p.text.pieces, p.mine[1]));
  if (p.text.cites.some((c) => c.at >= p.mine[0] - 1 && c.at <= until && about(c.key).some((id) => means.has(id)))) return true;
  for (const w of pointing(hit.entry.id)) if (w.kind === WORDING_KIND) for (const of of ids(w.data, 'of')) means.add(of);
  if (hit.entry.kind === 'lit_text') for (const id of ids(hit.entry.data, '_refs')) means.add(id);
  return passagesOf(p.text.entry.id, pointing).some(({ entry, words }) => overlap(words, p.mine) > 0 && [...standsFor(entry).slice(1), ...ids(entry.data, 'of')].some((id) => means.has(id)));
}

/** What a yes writes: a version that points at my words and names the place where they also stand. My text is not touched. `title`: what it is called in a list. */
export function connection(p: Proposal, hit: Hit, { look, pointing }: Reach, title: string): SaveInput[] {
  const from: Carrier = { in: 'text', entry: p.text.entry.id, field: p.text.field, words: p.mine, ...markOf(p.words) };
  const had = passagesOf(from.entry, pointing).find((w) => String(w.words) === String(p.mine) && w.rev === from.rev)?.entry;
  const input: SaveInput = had !== undefined ? { id: had.id, kind: WORDING_KIND, ...(had.key === undefined ? {} : { key: had.key }), data: had.data } : { id: newId(), kind: WORDING_KIND, data: { title, from } };
  const place = (at: Omit<VPlace, 'id' | 'role'> & { readonly role?: VPlace['role'] }): SaveInput[] => [withPlace(input, { role: 'printed', ...at, id: '' })];
  if (hit.place !== undefined) { const { in: _, key: __, ...at } = hit.place; return place(at); }
  if (hit.entry.kind === 'work') return place({ work: hit.entry.id, locator: '' });
  const thing = asWording(hit.entry, look), stands = thing?.places[0];
  if (thing === null) return [];
  /* only some of its words: which ones of that place, nobody has counted */
  if (stands !== undefined) return place({ work: stands.work, locator: stands.locator, role: stands.role, ...(hit.whole && stands.rev !== undefined ? { rev: stands.rev } : {}), ...(stands.part === undefined ? {} : { part: stands.part }), ...(hit.whole && stands.words !== undefined ? { words: stands.words } : {}) });
  /* a thing without a book: both are versions of one text */
  const own = asWording({ id: input.id!, kind: WORDING_KIND, data: input.data }, look);
  return own === null ? [] : joined({ version: own, input }, { version: thing, input: entryFor(thing, hit.entry.kind === WORDING_KIND) }, thing.title || title);
}
/** The proposal a person does not want to see again. */
export const noKey = (p: Pick<Proposal, 'text' | 'words'>, hit: Hit): string => `${p.text.entry.id}|${markOf(p.words).key}|${hit.entry.id}|${hit.place?.part ?? ''}/${hit.place?.locator ?? ''}`;
