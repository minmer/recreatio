/**
 * VERSIONS — ARE THESE WORDS HERE ALREADY? Looked up over everything that is open in this tab: versions, quotations, texts of Liturgia, songs and
 * own texts.
 *   same      the same words: one version, and the new place is a second place of it
 *   nearly    the same but for accents, stress marks or a note number glued to a word
 *   close     a word or two different: another version of the same text
 *   like      a passage somewhere that uses mostly the same words: a sentence quoted from memory, another translation of the same sentence
 * It only finds; the page proposes and the person decides. Import log entries hold whole texts again and are never looked at. Nothing is stored:
 * each entry is read once and forgotten when it changes.
 */
import type { LibEntry } from '../libraryKinds';
import { str } from '../libraryKinds';
import { forgetOnLeaving } from '../../core/leaving';
import { countWords, takeWords, type Piece } from './carrier';
import { diffWords, likeness } from './diff';
import { formsOf, keyOfForms, looseForm, looseFormsOf } from './revision';
import { readCarrier, type WordRange } from './types';

interface Words { readonly entry: LibEntry; readonly key: string; readonly loose: string; readonly count: number; readonly forms: readonly string[]; readonly anchors: readonly string[]; readonly stems: ReadonlySet<string> }
const EDGE = 4;
/** The first and the last words: whoever changes one word in a text of eight or more leaves one of them whole. */
const anchorsOf = (loose: readonly string[]): string[] => (loose.length < EDGE ? [] : [...new Set([`a ${loose.slice(0, EDGE).join(' ')}`, `z ${loose.slice(-EDGE).join(' ')}`])]);
/** The beginning of a word: Polish and Latin change the ends. Short words say nothing about a text. */
const stem = (loose: string): string => (loose.length < 4 ? '' : loose.slice(0, 5));

/** Where an entry has its words. Own texts are only looked through for passages: as a whole they are no version of a sentence. */
const FIELD: Readonly<Record<string, string>> = { wording: 'text', quote: 'text', lit_text: 'text', work: 'lyrics', text: 'body', delivery: 'transcript' };
const PASSAGES_ONLY = new Set(['text', 'delivery']);

/** A library says the same words again and again: each is brought into its loose form once while an index is built. */
let known = new Map<string, string>();
const looseOf = (form: string): string => { const had = known.get(form); if (had !== undefined) return had; if (known.size > 300_000) known = new Map(); const made = looseForm(form); known.set(form, made); return made; };
forgetOnLeaving(() => {
  known = new Map();
});

const read = new WeakMap<object, Words | null>();
function wordsIn(entry: LibEntry): Words | null {
  const had = read.get(entry.data);
  if (had !== undefined) return had;
  const text = str(entry.data, FIELD[entry.kind]!);
  const from = entry.kind === 'wording' && text === '' ? readCarrier(entry.data.from) : null;
  let made: Words | null = null;
  if (from?.key !== undefined) made = { entry, key: from.key, loose: '', count: 0, forms: [], anchors: [], stems: new Set() };
  else if (text !== '') {
    const forms = formsOf(text), loose = forms.map(looseOf), whole = !PASSAGES_ONLY.has(entry.kind);
    if (forms.length > 0) made = { entry, key: whole ? keyOfForms(forms) : '', loose: whole ? keyOfForms(loose) : '', count: forms.length, forms: whole ? loose : [], anchors: whole ? anchorsOf(loose) : [], stems: new Set(loose.map(stem).filter((s) => s !== '')) };
  }
  read.set(entry.data, made);
  return made;
}

export interface EqualIndex {
  readonly keys: ReadonlyMap<string, readonly LibEntry[]>;
  readonly loose: ReadonlyMap<string, readonly LibEntry[]>;
  readonly anchors: ReadonlyMap<string, readonly Words[]>;
  readonly stems: ReadonlyMap<string, readonly Words[]>;
  readonly count: number;
}
/** Everything that carries words, in short slices so that the page stays awake. */
export async function equalIndex(entries: Iterable<LibEntry>, pause: () => Promise<void> = () => new Promise((done) => { setTimeout(done, 0); }), stopped: () => boolean = () => false): Promise<EqualIndex> {
  const keys = new Map<string, LibEntry[]>(), loose = new Map<string, LibEntry[]>(), anchors = new Map<string, Words[]>(), stems = new Map<string, Words[]>();
  let since = Date.now(), count = 0;
  const put = <X>(map: Map<string, X[]>, key: string, value: X) => { const list = map.get(key); if (list === undefined) map.set(key, [value]); else list.push(value); };
  for (const entry of entries) {
    if (FIELD[entry.kind] === undefined) continue;
    if (Date.now() - since > 8) { await pause(); if (stopped()) break; since = Date.now(); }
    const words = wordsIn(entry);
    if (words === null) continue;
    count += 1;
    if (words.key !== '') put(keys, words.key, entry);
    if (words.loose !== '') put(loose, words.loose, entry);
    for (const a of words.anchors) put(anchors, a, words);
    for (const s of words.stems) put(stems, s, words);
  }
  return { keys, loose, anchors, stems, count };
}

/** How alike two wordings are to be called versions of one text, and how much of a sentence a passage must have to be proposed. */
const ALIKE = 0.8, SHARED = 0.55;
const LOOK_AT = 200, PROPOSED = 12;
export interface Like { readonly entry: LibEntry; readonly like: number }
export interface Equals { readonly same: readonly LibEntry[]; readonly nearly: readonly LibEntry[]; readonly close: readonly Like[]; readonly like: readonly Like[] }

export function findEqual(index: EqualIndex, text: string, except: ReadonlySet<string> = new Set()): Equals {
  const forms = formsOf(text);
  if (forms.length === 0) return { same: [], nearly: [], close: [], like: [] };
  const loose = forms.map(looseForm), seen = new Set<string>(except), fresh = (e: LibEntry): boolean => { if (seen.has(e.id)) return false; seen.add(e.id); return true; };
  const same = (index.keys.get(keyOfForms(forms)) ?? []).filter(fresh), nearly = (index.loose.get(keyOfForms(loose)) ?? []).filter(fresh);
  const close: Like[] = [];
  for (const a of anchorsOf(loose)) for (const w of (index.anchors.get(a) ?? []).slice(0, LOOK_AT)) {
    if (seen.has(w.entry.id) || Math.min(w.count, forms.length) / Math.max(w.count, forms.length) < ALIKE / 1.25) continue;
    const like = likeness(w.forms, loose);
    if (like >= ALIKE && fresh(w.entry)) close.push({ entry: w.entry, like });
  }
  /* A sentence: the rarer a word, the more it says. A long text has a bit of everything, so only sentences are asked for this way. */
  const wanted = [...new Set(loose.map(stem).filter((s) => s !== ''))], like: Like[] = [];
  if (wanted.length >= 3 && wanted.length <= 60) {
    const weight = (s: string): number => Math.log(1 + index.count / (1 + (index.stems.get(s)?.length ?? 0))), all = wanted.reduce((n, s) => n + weight(s), 0);
    const points = new Map<Words, number>();
    for (const s of wanted) { const list = index.stems.get(s) ?? [], w = weight(s); for (const one of list) points.set(one, (points.get(one) ?? 0) + w); }
    for (const [w, n] of points) {
      if (all === 0 || seen.has(w.entry.id)) continue;
      /* the other one may be the shorter: a few verses of what is asked for */
      const back = n / all < SHARED && n / all > SHARED / 3 && w.stems.size >= 4 && w.stems.size < wanted.length ? n / [...w.stems].reduce((sum, s) => sum + weight(s), 0) : 0, share = Math.max(n / all, back);
      if (share >= SHARED) like.push({ entry: w.entry, like: share });
    }
  }
  return { same, nearly, close: close.sort((a, b) => b.like - a.like), like: like.sort((a, b) => b.like - a.like).slice(0, PROPOSED) };
}

/** The passage in a longer text that uses the words of a sentence, as numbers of words; `null`: they stand apart, there is no such passage. */
export function passageLike(pieces: readonly Piece[], text: string): WordRange | null {
  const all = pieces.flatMap((p) => p.spans.map(([a, b]) => stem(looseForm(p.raw.slice(a, b))))), want = looseFormsOf(text), stems = new Set(want.map(stem).filter((s) => s !== ''));
  const size = want.length, total = countWords(pieces);
  if (stems.size === 0 || total === 0) return null;
  /* the window of about this length with the most different words of the sentence, then without what does not belong to it at its edges */
  const width = Math.min(total, Math.ceil(size * 1.3) + 1), held = new Map<string, number>();
  let best = 0, at = 0;
  const add = (s: string, n: number) => { if (!stems.has(s)) return; const now = (held.get(s) ?? 0) + n; if (now === 0) held.delete(s); else held.set(s, now); };
  for (let i = 0; i < total; i += 1) {
    add(all[i]!, 1);
    if (i >= width) add(all[i - width]!, -1);
    if (held.size > best) { best = held.size; at = Math.max(0, i - width + 1); }
  }
  const there = total <= width ? new Set(all.filter((s) => s !== '')).size : Infinity;
  if (best / stems.size < SHARED - 0.1) return best / there < SHARED - 0.1 ? null : [1, total];
  let from = at, to = Math.min(total, at + width) - 1;
  while (from < to && !stems.has(all[from]!)) from += 1;
  while (to > from && !stems.has(all[to]!)) to -= 1;
  /* short words at the edges that the sentence has too ("i", "w") */
  const forms = pieces.flatMap((p) => p.spans.map(([a, b]) => looseForm(p.raw.slice(a, b)))), short = new Set(want);
  while (from > 0 && forms[from - 1]!.length < 4 && short.has(forms[from - 1]!)) from -= 1;
  while (to < total - 1 && forms[to + 1]!.length < 4 && short.has(forms[to + 1]!)) to += 1;
  return takeWords(pieces, [from + 1, to + 1]) === null ? null : [from + 1, to + 1];
}

/** How many words two wordings do not have in common; for "one word is different". */
export const wordsApart = (a: string, b: string): number => diffWords(looseFormsOf(a), looseFormsOf(b)).reduce((n, s) => n + (s.same ? 0 : Math.max(s.a[1] - s.a[0], s.b[1] - s.b[0])), 0);
