/**
 * DOES THIS SENTENCE STAND HERE? (2026-12-26, documentation/SCRIPTORIUM.md „Check a sentence") — the mode „a sentence" of the one search
 * (`home/homeModel.ts`, `searchSentence` beside `searchArchive`). Pure; everything happens in the browser, nothing typed leaves it.
 *
 * <code>
 *   compared     stretches of words, in order, across the paragraphs of a transcript and in the prepared text; only words, no meaning
 *   not looked at  case, punctuation, accents, filler words („uh", „no", „halt")
 *   the same     the same word · another ending („trust / trusted") · one or two letters misheard
 *   the answer   here     the words stand here, up to one or two that are missing or misheard
 *                similar  only parts stand here, words stand between them, or a word was changed that turns the sentence around
 *                none     nothing of it
 *   cut out      parts of ONE recording or text in their order; what stands between them is counted and shown (`Find.cuts`)
 *   two places   halves from two sermons are two finds — a find never joins two texts
 * </code>
 *
 * A word that turns a sentence around (not, never, only …) must stand on both sides; a word replaced by a quite different one is never „here".
 * The words of an entry are read once and kept with it (as `searchText` in `room.ts` does); long work is cut into slices, so the page never stops.
 *
 * `scripts/app-sentence-check.mjs`.
 */

import { str, type LibEntry } from '../../../library/libraryKinds';
import { plainText } from '../../../library/libraryMarkup';
import { fold, segmentsOf, transcriptFrom } from '../transcript';

/* -- Words ------------------------------------------------------------------------------------------------------------------------ */

/** Words that only fill a pause: they never count, on either side. */
const FILLERS: ReadonlySet<string> = new Set(['uh', 'uhm', 'um', 'umm', 'hm', 'hmm', 'mhm', 'eh', 'ehm', 'ah', 'yyy', 'yy', 'eee', 'ee', 'jakby', 'aha', 'halt', 'ahm', 'mm', 'mmm', 'well', 'eben']); // i18n-ignore
/** Words that turn a sentence around: the same on both sides, or it is another sentence. „no" is one in English only; in Polish it fills a pause. */
const TURNS: ReadonlySet<string> = new Set(['nie', 'nigdy', 'ani', 'bez', 'tylko', 'zaden', 'zadna', 'zadne', 'zadnego', 'zadnej', 'nic', 'nikt', 'nicht', 'nichts', 'niemand', 'niemals', 'nur', 'ohne', 'weder', 'kein', 'keine', 'keinen', 'keiner', 'keinem', 'keines', // i18n-ignore
  'not', 'never', 't', 'without', 'only', 'nor', 'neither', 'cannot', 'nobody', 'nothing', 'none']);

/** One of these: the sentence is English. */
const ENGLISH: ReadonlySet<string> = new Set(['the', 'is', 'of', 'and', 'are', 'was', 'you', 'have', 'that', 'there', 'has', 'with', 'for']); // i18n-ignore

/** What a character counts as: 0 not known yet, 1 between words, 2 nothing (an accent of its own), 3 „ß", else its folded letter. */
const codes = new Uint16Array(65536);
function codeOf(c: number): number {
  let k = codes[c]!;
  if (k !== 0) return k;
  const ch = String.fromCharCode(c);
  if (c >= 0x300 && c <= 0x36f) k = 2;
  else if (c === 0xdf || c === 0x1e9e) k = 3;
  else { const f = fold(ch); k = f === '' ? 1 : f.charCodeAt(0); }
  codes[c] = k;
  return k;
}

const vocabulary = new Map<string, number>();
const forms: string[] = [];
const idOf = (word: string): number => {
  let id = vocabulary.get(word);
  if (id === undefined) { id = forms.length; forms.push(word); vocabulary.set(word, id); }
  return id;
};

/** Every word of `text` with its place; a filler has the id -1. */
function eachWord(text: string, on: (id: number, from: number, to: number) => void): void {
  let word = '';
  let from = 0;
  const end = (at: number) => { if (word !== '') { on(FILLERS.has(word) ? -1 : idOf(word), from, at); word = ''; } };
  for (let i = 0; i < text.length; i += 1) {
    const k = codeOf(text.charCodeAt(i));
    if (k === 1) end(i);
    else if (k !== 2) { if (word === '') from = i; word += k === 3 ? 'ss' : String.fromCharCode(k); }
  }
  end(text.length);
}

const weightOf = (word: string): number => (word.length <= 3 ? 1 : word.length === 4 ? 2 : 3);

/** Letters to change to get from one word to the other; stops at `most`. */
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j += 1) {
      const v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      row.push(v);
      if (v < low) low = v;
    }
    if (low > most) return most + 1;
    prev = row;
  }
  return prev[b.length]!;
}

/** Another ending of the same word, or a letter or two misheard. */
export function nearWords(a: string, b: string): boolean {
  if (a === b) return true;
  if (TURNS.has(a) || TURNS.has(b)) return (a.startsWith('kein') && b.startsWith('kein')) || (a.startsWith('zad') && b.startsWith('zad')); // i18n-ignore
  const short = Math.min(a.length, b.length);
  if (short < 3) return false;
  let same = 0;
  while (same < short && a[same] === b[same]) same += 1;
  const [ra, rb] = [a.length - same, b.length - same];
  if (same >= 3 && (short === 3 ? ra + rb <= 2 : ra <= 3 && rb <= 3 && same >= Math.max(ra, rb) && ra + rb <= same + 1)) return true;
  return short >= 5 && apart(a, b, short >= 9 ? 2 : 1) <= (short >= 9 ? 2 : 1);
}

/** Two stretches that sound alike: „w niebie" / „nie bije". */
const soundsLike = (a: string, b: string): boolean => {
  const long = Math.max(a.length, b.length);
  return long > 0 && apart(a, b, long) / long <= 0.6;
};

/* -- What is searched --------------------------------------------------------------------------------------------------------------- */

/** One text of the archive with its deliveries, as the search sees it. */
export interface SentenceSource {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly occasion: string;
  readonly text: LibEntry;
  readonly deliveries: readonly LibEntry[];
  /** The collection it lies in, where more than one is searched. */
  readonly libraryId?: string;
}

interface Para { readonly at: number | null; readonly text: string }
interface Read { readonly paras: readonly Para[]; readonly ids: Int32Array; /** The first word of each paragraph. */ readonly starts: Int32Array }
interface Doc { readonly source: SentenceSource; readonly delivery: LibEntry | null; readonly entry: LibEntry; readonly raw: string }

const read = new WeakMap<LibEntry, Read>();
/** Marks of the markup; without one the words are the text as it stands. */
const MARKED = /[*_`[\]{}#$<>\\|~^=]/;
const plainPara = (text: string): string => (MARKED.test(text) ? plainText(text) : text);

function readOf(doc: Doc): Read {
  let r = read.get(doc.entry);
  if (r !== undefined) return r;
  const paras: Para[] = doc.delivery !== null ? segmentsOf(doc.raw).map((s) => ({ at: s.at, text: plainPara(s.text) }))
    : plainText(doc.raw).split('\n').filter((x) => x.trim() !== '').map((text) => ({ at: null, text }));
  const ids: number[] = [];
  const starts = new Int32Array(paras.length + 1);
  paras.forEach((p, i) => { starts[i] = ids.length; eachWord(p.text, (id) => { if (id >= 0) ids.push(id); }); });
  starts[paras.length] = ids.length;
  r = { paras, ids: Int32Array.from(ids), starts };
  read.set(doc.entry, r);
  return r;
}

function docsOf(sources: readonly SentenceSource[]): Doc[] {
  const out: Doc[] = [];
  for (const source of sources) {
    for (const d of source.deliveries) { const raw = str(d.data, 'transcript'); if (raw.trim() !== '') out.push({ source, delivery: d, entry: d, raw }); }
    const raw = str(source.text.data, 'body');
    if (raw.trim() !== '') out.push({ source, delivery: null, entry: source.text, raw });
  }
  return out;
}

/** What was looked through — said with „not found", never written into the code. */
export interface Counts {
  /** Recordings (deliveries) with a transcript. */
  readonly recordings: number;
  /** Prepared texts and articles. */
  readonly texts: number;
  /** Recordings without a transcript: nobody can look for words in them. */
  readonly silent: number;
  readonly from: string;
  readonly to: string;
}

export function countsOf(sources: readonly SentenceSource[], isRecorded: (delivery: LibEntry) => boolean): Counts {
  const seen = new Set<string>();
  let recordings = 0, texts = 0, silent = 0, from = '', to = '';
  const day = (d: string) => { if (d === '') return; if (from === '' || d < from) from = d; if (d > to) to = d; };
  for (const s of sources) {
    let any = false;
    for (const d of s.deliveries) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      if (str(d.data, 'transcript').trim() !== '') { recordings += 1; any = true; day(str(d.data, 'date') || s.date); } else if (isRecorded(d)) silent += 1;
    }
    if (!seen.has(s.id) && str(s.text.data, 'body').trim() !== '') { texts += 1; any = true; }
    seen.add(s.id);
    if (any) day(s.date);
  }
  return { recordings, texts, silent, from, to };
}

/* -- The sentence ------------------------------------------------------------------------------------------------------------------- */

/** At most this many words are compared: one sentence up to a paragraph. */
export const MOST_WORDS = 160;
export const LEAST_WORDS = 3;

interface QuoteWord { readonly id: number; readonly from: number; readonly to: number }
export interface Quote {
  readonly text: string;
  readonly words: readonly QuoteWord[];
  /** More words were given than are compared. */
  readonly cropped: boolean;
}

/** What was pasted, read: subtitles without their times and numbers, a line that rolls through them twice only once, no filler words. */
export function readQuote(raw: string): Quote {
  const text = segmentsOf(transcriptFrom(raw)).map((s) => s.text).join('\n').replace(/[ \t\u00a0]+/g, ' ').trim();
  const all: QuoteWord[] = [];
  eachWord(text, (id, from, to) => { if (id >= 0) all.push({ id, from, to }); });
  const words: QuoteWord[] = [];
  for (let i = 0; i < all.length;) {
    let again = 0;
    for (let n = Math.min(20, words.length, all.length - i); n >= 3 && again === 0; n -= 1) if (Array.from({ length: n }, (_, k) => k).every((k) => words[words.length - n + k]!.id === all[i + k]!.id)) again = n;
    if (again > 0) { i += again; continue; }
    words.push(all[i]!);
    i += 1;
  }
  return { text, words: words.slice(0, MOST_WORDS), cropped: words.length > MOST_WORDS };
}

/** „2024", „2024-05", „12.05.2024" → the beginning of a stored date; '' for anything else. */
export function readWhen(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s)) return s;
  const m = /^(?:(\d{1,2})[./]\s*)?(\d{1,2})[./]\s*(\d{4})$/.exec(s);
  return m === null ? '' : [m[3]!, m[2]!.padStart(2, '0'), ...(m[1] === undefined ? [] : [m[1].padStart(2, '0')])].join('-');
}

/* -- Comparing ---------------------------------------------------------------------------------------------------------------------- */

const [EXACT, NEAR, GAP, MIS, DROP] = [4, 3, 3, 3, 60];
/** More words than this between two found words were left out, not misheard. */
const SMALL_GAP = 2;

interface Pair { readonly q: number; readonly t: number; readonly exact: boolean }
interface Run { readonly pairs: readonly Pair[]; readonly weight: number }

interface Matcher {
  readonly m: number;
  readonly weights: readonly number[];
  readonly most: number;
  scores(word: number): Int8Array | null;
  /** The places of the quote a word may stand at. */
  places(word: number): readonly number[];
}

function matcherOf(quote: Quote): Matcher {
  const q = quote.words.map((w) => forms[w.id]!);
  const weights = q.map(weightOf);
  const known = new Map<number, Int8Array | null>();
  const at = new Map<number, readonly number[]>();
  return {
    m: q.length, weights, most: weights.reduce((n, w) => n + w * EXACT, 0),
    places: (word) => at.get(word) ?? [],
    scores(word) {
      let s = known.get(word);
      if (s !== undefined) return s;
      const form = forms[word]!;
      s = null;
      for (let j = 0; j < q.length; j += 1) {
        const v = q[j] === form ? weights[j]! * EXACT : nearWords(q[j]!, form) ? weights[j]! * NEAR : 0;
        if (v > 0) { s ??= new Int8Array(q.length); s[j] = v; }
      }
      if (s !== null) at.set(word, [...s.keys()].filter((j) => s![j]! > 0));
      known.set(word, s);
      return s;
    }
  };
}

/** The stretches of a text that hold something of the quote: where each begins and where it is best. */
function stretches(ids: Int32Array, q: Matcher, least: number): { from: number; to: number; score: number }[] {
  const { m } = q;
  /** Two words of the quote stand here side by side, one of them no small word: only there a stretch can begin. */
  const begins = (t: number, s: Int8Array): boolean => {
    const here = q.places(ids[t]!);
    for (let k = 1; k <= 2 && t + k < ids.length; k += 1) {
      const next = q.scores(ids[t + k]!);
      if (next === null) continue;
      for (const j of here) for (let d = 1; d <= 2; d += 1) if (j + d < m && next[j + d]! > 0 && s[j]! + next[j + d]! >= 12) return true;
    }
    return false;
  };
  let prev = new Int16Array(m + 1);
  let cur = new Int16Array(m + 1);
  const out: { from: number; to: number; score: number }[] = [];
  let active = false, from = 0, best = 0, bestAt = 0;
  const close = () => { if (best >= least) out.push({ from, to: bestAt, score: best }); active = false; best = 0; prev.fill(0); };
  for (let t = 0; t < ids.length; t += 1) {
    const s = q.scores(ids[t]!);
    if (!active) { if (s === null || !begins(t, s)) continue; active = true; from = t; }
    let rowBest = 0;
    cur[0] = 0;
    for (let j = 1; j <= m; j += 1) {
      const hit = s === null ? 0 : s[j - 1]!;
      let v = prev[j - 1]! + (hit > 0 ? hit : -MIS);
      const up = prev[j]! - GAP; if (up > v) v = up;
      const left = cur[j - 1]! - GAP; if (left > v) v = left;
      if (v < 0) v = 0;
      cur[j] = v;
      if (v > rowBest) rowBest = v;
    }
    [prev, cur] = [cur, prev];
    if (rowBest > best) { best = rowBest; bestAt = t; }
    if (rowBest === 0) close();
    /* the rest is read again from behind the best place: another part of the quote may begin there */
    else if (rowBest < best - DROP || (t - bestAt > 8 && best < least)) { t = bestAt; close(); }
  }
  if (active) close();
  return out;
}

/** The best way to lay the quote over one stretch: which word of it stands where. */
function lay(ids: Int32Array, q: Matcher, from: number, to: number): Pair[] {
  const { m } = q;
  const rows = to - from + 1;
  const h = new Int16Array((rows + 1) * (m + 1));
  const way = new Uint8Array((rows + 1) * (m + 1));
  let best = 0, at = 0;
  for (let i = 1; i <= rows; i += 1) {
    const s = q.scores(ids[from + i - 1]!);
    for (let j = 1; j <= m; j += 1) {
      const k = i * (m + 1) + j;
      const hit = s === null ? 0 : s[j - 1]!;
      let v = h[k - m - 2]! + (hit > 0 ? hit : -MIS), w = 1;
      const up = h[k - m - 1]! - GAP; if (up > v) { v = up; w = 2; }
      const left = h[k - 1]! - GAP; if (left > v) { v = left; w = 3; }
      if (v <= 0) { v = 0; w = 0; }
      h[k] = v;
      way[k] = w;
      if (v > best) { best = v; at = k; }
    }
  }
  const pairs: Pair[] = [];
  while (way[at] !== 0) {
    const i = Math.floor(at / (m + 1)), j = at % (m + 1);
    if (way[at] === 1) { const hit = q.scores(ids[from + i - 1]!)?.[j - 1] ?? 0; if (hit > 0) pairs.push({ q: j - 1, t: from + i - 1, exact: hit === q.weights[j - 1]! * EXACT }); at -= m + 2; }
    else at -= way[at] === 2 ? m + 1 : 1;
  }
  return pairs.reverse();
}

const runOf = (pairs: readonly Pair[], q: Matcher): Run => ({ pairs, weight: pairs.reduce((n, p) => n + q.weights[p.q]!, 0) });

/** The pairs, cut where more than a few words stand between two of them. */
function runsOf(pairs: readonly Pair[], q: Matcher): Run[] {
  const out: Pair[][] = [];
  pairs.forEach((p, i) => { const last = pairs[i - 1]; if (last === undefined || p.t - last.t > SMALL_GAP + 2 || p.q - last.q > SMALL_GAP + 2) out.push([p]); else out[out.length - 1]!.push(p); });
  return out.map((x) => runOf(x, q));
}

/** The runs of ONE text that stand in the order of the quote and hold most of it. */
function chain(runs: readonly Run[], q: Matcher): Run[] {
  const list = [...runs].sort((a, b) => a.pairs[0]!.t - b.pairs[0]!.t);
  const best: { score: number; from: number }[] = [];
  let top = -1;
  list.forEach((r, i) => {
    let score = r.weight, from = -1;
    for (let k = 0; k < i; k += 1) {
      const a = list[k]!.pairs[list[k]!.pairs.length - 1]!, b = r.pairs[0]!;
      if (a.t >= b.t || a.q >= b.q) continue;
      const v = best[k]!.score + r.weight - 1 - Math.min(2, Math.log10(b.t - a.t));
      if (v > score) { score = v; from = k; }
    }
    best.push({ score, from });
    if (top < 0 || score > best[top]!.score) top = i;
  });
  const out: Run[] = [];
  for (let i = top; i >= 0; i = best[i]!.from) out.unshift(list[i]!);
  if (out.length < 2) return out;
  /* a few common words somewhere else are no part of the sentence */
  const main = out.reduce((a, b) => (b.weight > a.weight ? b : a));
  const holds = (r: Run): boolean => r === main || (r.pairs.length >= 3 && r.weight >= 5) || (q.m <= 8 && r.pairs.length >= 2 && r.weight >= 4);
  return out.filter((r, i) => holds(r) || (r.pairs.length >= 2 && [out[i - 1], out[i + 1]].some((x) => x !== undefined && holds(x) && Math.min(Math.abs(x.pairs[0]!.t - r.pairs[r.pairs.length - 1]!.t), Math.abs(r.pairs[0]!.t - x.pairs[x.pairs.length - 1]!.t)) <= 8)));
}

/* -- What was found ------------------------------------------------------------------------------------------------------------------ */

/** `same` the same word · `near` another ending or misheard · `not` only on this side · `cut` left out between two parts · null: between words, or not part of it. */
export type WordState = 'same' | 'near' | 'not' | 'cut' | null;
export interface Piece { readonly text: string; readonly state: WordState }

export interface Cut {
  /** How many words stand between the two parts. */
  readonly words: number;
  /** The words themselves. */
  readonly text: string;
  /** Where the recording goes on after it. */
  readonly at: number | null;
}

export interface Find {
  readonly source: SentenceSource;
  readonly delivery: LibEntry | null;
  readonly answer: 'here' | 'similar';
  /** How much of the sentence stands there, 0 to 1 (long words count more). */
  readonly share: number;
  /** Which words of the sentence (their numbers). */
  readonly covers: readonly number[];
  /** Too little to be named alone — only as the other half of a sentence put together from two places. */
  readonly half: boolean;
  /** Words of the sentence: all, the same, with another ending, not there. */
  readonly words: number;
  readonly same: number;
  readonly near: number;
  readonly missing: readonly string[];
  /** Words that stand here inside the passage and not in the sentence. */
  readonly extra: readonly string[];
  readonly cuts: readonly Cut[];
  /** Words that turn the sentence around and stand on one side only. */
  readonly turned: readonly string[];
  /** The first second of the words; `sure`: a paragraph begins there, else counted between two times of the transcript. */
  readonly at: number | null;
  readonly sure: boolean;
  /** The date of the recording or text. */
  readonly date: string;
  /** The sentence, and the passage it stands in (one paragraph before and after), word by word. */
  readonly quote: readonly Piece[];
  readonly passage: readonly Shown[];
}

/** A paragraph of the passage; `skipped`: so many paragraphs that were left out altogether stand here. */
export interface Shown { readonly at: number | null; readonly inside: boolean; readonly pieces: readonly Piece[]; readonly skipped?: number }

/** The second of a word: its paragraph's time, and the share of the paragraph before it. */
function secondOf(r: Read, t: number): { at: number | null; sure: boolean; para: number } {
  let para = 0;
  while (para + 1 < r.paras.length && r.starts[para + 1]! <= t) para += 1;
  const at = r.paras[para]!.at;
  const before = t - r.starts[para]!;
  if (at === null) return { at, sure: false, para };
  if (before === 0) return { at, sure: true, para };
  const next = r.paras.slice(para + 1).find((p) => p.at !== null)?.at ?? null;
  const count = r.starts[para + 1]! - r.starts[para]!;
  const slow = before / 1.2;
  return { at: Math.floor(at + (next === null || next <= at ? before / 2.2 : Math.min(slow, (next - at) * (before / count)))), sure: false, para };
}

const placed = (text: string, states: readonly { from: number; to: number; state: WordState }[]): Piece[] => {
  const out: Piece[] = [];
  let at = 0;
  const put = (s: string, state: WordState) => {
    if (s === '') return;
    const last = out[out.length - 1];
    if (last !== undefined && last.state === state) out[out.length - 1] = { text: last.text + s, state }; else out.push({ text: s, state });
  };
  for (const w of states) {
    /* what stands between two words of the same kind belongs to them */
    const gap = text.slice(at, w.from);
    const last = out[out.length - 1];
    put(gap, last !== undefined && last.state === w.state ? w.state : null);
    put(text.slice(w.from, w.to), w.state);
    at = w.to;
  }
  put(text.slice(at), null);
  return out;
};

/** What the text says between word `t - 1` and word `t`; „." where a paragraph ends. */
function between(r: Read, t: number): string {
  const { para } = secondOf(r, t);
  if (t === r.starts[para]!) return '.';
  let n = r.starts[para]!, end = 0, found = '.';
  eachWord(r.paras[para]!.text, (id, from, to) => { if (id < 0) return; if (n === t) found = r.paras[para]!.text.slice(end, from); end = to; n += 1; });
  return found;
}
const BREAKS = /[.,;:!?…–—]/;
/** German puts its „not" behind. */
const AFTER: ReadonlySet<string> = new Set(['nicht', 'niemals']); // i18n-ignore

/** Parts of the sentence too short to be found by themselves, looked for around what was found: a cut may leave two words of a part. */
function fill(r: Read, runs: readonly Run[], q: Matcher): Run[] {
  if (runs.length === 0) return [];
  const out = [...runs];
  const has = new Set(runs.flatMap((x) => x.pairs.map((p) => p.q)));
  for (let a = 0; a < q.m; a += 1) {
    if (has.has(a)) continue;
    let b = a;
    while (b + 1 < q.m && !has.has(b + 1)) b += 1;
    const n = b - a + 1;
    if (n >= 2 && q.weights.slice(a, b + 1).reduce((x, w) => x + w, 0) >= 4) {
      const all = out.flatMap((x) => x.pairs);
      const before = all.filter((p) => p.q < a).reduce((t, p) => Math.max(t, p.t), -1);
      const after = all.filter((p) => p.q > b).reduce((t, p) => Math.min(t, p.t), r.ids.length);
      const [low, high] = [before >= 0 ? before + 1 : Math.max(0, after - 400), after < r.ids.length ? after - n : Math.min(r.ids.length - n, before + 400)];
      const near = before >= 0 ? before : after;
      let best: Pair[] | null = null;
      for (let t = low; t <= high; t += 1) {
        const pairs: Pair[] = [];
        for (let k = 0; k < n; k += 1) { const s = q.scores(r.ids[t + k]!)?.[a + k] ?? 0; if (s > 0) pairs.push({ q: a + k, t: t + k, exact: s === q.weights[a + k]! * EXACT }); }
        if (pairs.length < Math.max(2, Math.ceil(n * 0.7)) || pairs.reduce((x, p) => x + q.weights[p.q]!, 0) < 4) continue;
        if (best === null || pairs.length > best.length || (pairs.length === best.length && Math.abs(t - near) < Math.abs(best[0]!.t - near))) best = pairs;
      }
      if (best !== null) out.push(runOf(best, q));
    }
    a = b;
  }
  return out.sort((x, y) => x.pairs[0]!.t - y.pairs[0]!.t);
}

function findOf(doc: Doc, r: Read, quote: Quote, q: Matcher, runs: readonly Run[]): Find | null {
  const pairs = runs.flatMap((x) => x.pairs);
  if (pairs.length === 0) return null;
  const weight = pairs.reduce((n, p) => n + q.weights[p.q]!, 0);
  const whole = q.weights.reduce((n, w) => n + w, 0);
  const share = weight / whole;
  const longest = Math.max(...runs.map((x) => x.pairs.length));
  const { m } = q;
  const enough = m <= 5 ? pairs.length >= Math.min(m, 3) && share >= 0.7 : (share >= 0.5 && pairs.length >= 4) || (longest >= 6 && Math.max(...runs.map((x) => x.weight)) >= 12);
  const half = !enough && share >= 0.25 && longest >= 4 && Math.max(...runs.map((x) => x.weight)) >= 7;
  if (!enough && !half) return null;

  const of = new Map(pairs.map((p) => [p.q, p]));
  const there = new Map(pairs.map((p) => [p.t, p]));
  const [first, last] = [pairs[0]!, pairs[pairs.length - 1]!];
  const word = (t: number): string => forms[r.ids[t]!]!;
  const said = (i: number): string => quote.text.slice(quote.words[i]!.from, quote.words[i]!.to);
  const english = quote.words.some((w) => ENGLISH.has(forms[w.id]!));
  const turns = (w: string): boolean => TURNS.has(w) || (english && w === 'no'); // i18n-ignore
  const fills = (w: string): boolean => !english && w === 'no'; // i18n-ignore
  const missing = quote.words.map((_, i) => i).filter((i) => !of.has(i) && !fills(forms[quote.words[i]!.id]!));
  const tolerance = m < 5 ? 0 : m < 8 ? 1 : Math.max(2, Math.floor(m * 0.08));

  /* between two found words: a cut, or a small difference */
  const cutSpans: [number, number][] = [];
  const extra: number[] = [];
  let replaced = false;
  for (let i = 1; i < pairs.length; i += 1) {
    const [a, b] = [pairs[i - 1]!, pairs[i]!];
    const [dt, dq] = [b.t - a.t - 1, b.q - a.q - 1];
    if (dt === 0 && dq === 0) continue;
    if (dt > SMALL_GAP + dq) { cutSpans.push([a.t + 1, b.t - 1]); if (dq > 0) replaced = true; continue; }
    for (let t = a.t + 1; t < b.t; t += 1) if (!fills(word(t))) extra.push(t);
    if (dq > 0) {
      const theirs = quote.words.slice(a.q + 1, b.q).map((w) => forms[w.id]!);
      const ours = Array.from({ length: dt }, (_, k) => word(a.t + 1 + k));
      if (!soundsLike(theirs.join(''), ours.join('')) && theirs.some((w) => weightOf(w) > 1)) replaced = true;
    }
  }
  /* what the sentence says before the first and after the last found word */
  const edge = (from: number, to: number, near: readonly number[]) => {
    if (from > to) return;
    const theirs = quote.words.slice(from, to + 1).map((w) => forms[w.id]!);
    const ours = near.filter((t) => t >= 0 && t < r.ids.length).map(word);
    if (!soundsLike(theirs.join(''), ours.join('')) && theirs.some((w) => weightOf(w) > 1)) replaced = true;
  };
  edge(0, first.q - 1, Array.from({ length: first.q }, (_, k) => first.t - first.q + k));
  edge(last.q + 1, m - 1, Array.from({ length: m - 1 - last.q }, (_, k) => last.t + 1 + k));

  const turnedHere = missing.filter((i) => turns(forms[quote.words[i]!.id]!));
  const turnedThere = extra.filter((t) => turns(word(t)));
  /* the word that turns it around was left out right before the sentence begins, or behind its end */
  if (first.q === 0 && first.t > 0 && turns(word(first.t - 1)) && !BREAKS.test(between(r, first.t))) turnedThere.push(first.t - 1);
  if (last.q === m - 1 && last.t + 1 < r.ids.length && AFTER.has(word(last.t + 1)) && !BREAKS.test(between(r, last.t + 1))) turnedThere.push(last.t + 1);
  const outside = new Set(turnedThere.filter((t) => t < first.t || t > last.t));
  const here = m >= LEAST_WORDS && cutSpans.length === 0 && !replaced && turnedHere.length + turnedThere.length === 0 && missing.length <= tolerance && extra.length <= Math.max(tolerance, m >= 4 ? 1 : 0);

  /* the drawing */
  const start = secondOf(r, first.t);
  const end = secondOf(r, last.t);
  const cutOf = (t: number): boolean => cutSpans.some(([a, b]) => t >= a && t <= b);
  const passage: Shown[] = [];
  const cutText = cutSpans.map(() => ({ words: 0, text: '' }));
  const surface = new Map<number, string>();
  for (let i = Math.max(0, start.para - 1); i <= Math.min(r.paras.length - 1, end.para + 1); i += 1) {
    const text = r.paras[i]!.text;
    const states: { from: number; to: number; state: WordState }[] = [];
    let t = r.starts[i]!;
    const spans = cutSpans.map(() => [-1, -1] as [number, number]);
    eachWord(text, (id, from, to) => {
      /* a filler inside a cut is one of its words, elsewhere nothing */
      const k = cutSpans.findIndex(([a, b]) => (id >= 0 ? t >= a && t <= b : t > a && t <= b));
      if (k >= 0) { cutText[k]!.words += 1; if (spans[k]![0] < 0) spans[k]![0] = from; spans[k]![1] = to; }
      if (id < 0) { if (k >= 0) states.push({ from, to, state: 'cut' }); return; }
      const p = there.get(t);
      const inside = t >= first.t && t <= last.t;
      states.push({ from, to, state: p !== undefined ? (p.exact ? 'same' : 'near') : cutOf(t) ? 'cut' : inside || outside.has(t) ? 'not' : null });
      if (p === undefined && (inside || outside.has(t))) surface.set(t, text.slice(from, to));
      t += 1;
    });
    spans.forEach(([a, b], k) => { if (a >= 0) cutText[k]!.text += `${cutText[k]!.text === '' ? '' : ' '}${/[\p{L}\p{N}]/u.test(text.slice(b)) ? text.slice(a, b) : text.slice(a)}`; });
    /* a long piece that was left out: its first and last paragraph are drawn, the others counted */
    const drop = i > start.para && i < end.para && states.every((x) => x.state === 'cut') && passage[passage.length - 1]?.pieces.every((x) => x.state === 'cut' || x.text.trim() === '') === true;
    const before = passage[passage.length - 1];
    if (drop && before !== undefined) { if (before.skipped === undefined) passage.push({ at: null, inside: true, pieces: [], skipped: 1 }); else passage[passage.length - 1] = { ...before, skipped: before.skipped + 1 }; continue; }
    passage.push({ at: r.paras[i]!.at, inside: i >= start.para && i <= end.para, pieces: placed(text, states) });
  }
  const states = quote.words.map((w, i) => { const p = of.get(i); return { from: w.from, to: w.to, state: (p === undefined ? 'not' : p.exact ? 'same' : 'near') as WordState }; });
  return {
    source: doc.source, delivery: doc.delivery, answer: here ? 'here' : 'similar', share, covers: pairs.map((p) => p.q), half, words: m,
    same: pairs.filter((p) => p.exact).length, near: pairs.filter((p) => !p.exact).length, missing: missing.map(said), extra: extra.map((t) => surface.get(t) ?? word(t)),
    cuts: cutSpans.map(([, b], k) => ({ ...cutText[k]!, at: secondOf(r, b + 1).at })), turned: [...new Set([...(missing.length <= tolerance + 2 ? turnedHere : []).map(said), ...turnedThere.map((t) => surface.get(t) ?? word(t))].map((x) => x.toLowerCase()))], at: start.at, sure: start.sure,
    date: (doc.delivery === null ? '' : str(doc.delivery.data, 'date')) || doc.source.date, quote: placed(quote.text, states), passage
  };
}

function searchDoc(doc: Doc, quote: Quote, q: Matcher): Find[] {
  const r = readOf(doc);
  const least = Math.min(24, Math.floor(q.most * 0.45));
  let pool = stretches(r.ids, q, least).sort((a, b) => b.score - a.score).slice(0, 24).flatMap((s) => runsOf(lay(r.ids, q, s.from, s.to), q));
  const out: Find[] = [];
  /* the same words said twice in one sermon are two places */
  while (pool.length > 0 && out.length < 3) {
    const parts = chain(pool, q);
    const runs = parts.reduce((n, x) => n + x.weight, 0) * EXACT * 5 >= q.most ? fill(r, parts, q) : parts;
    const found = findOf(doc, r, quote, q, runs);
    if (found === null || (out.length > 0 && (found.answer !== 'here' || out[0]!.answer !== 'here'))) break;
    out.push(found);
    const next = pool.filter((x) => !parts.includes(x));
    if (next.length === pool.length) break;
    pool = next;
  }
  return out;
}

/** By how much of the sentence stands there; the recording before the prepared text; then the newer. A named date comes first. */
const order = (when: string) => (a: Find, b: Find): number =>
  (when === '' ? 0 : Number(b.date.startsWith(when)) - Number(a.date.startsWith(when)))
  || Number(b.answer === 'here') - Number(a.answer === 'here') || Math.round((b.share - a.share) * 100) || Number(b.delivery !== null) - Number(a.delivery !== null) || b.date.localeCompare(a.date);

/* -- The search ----------------------------------------------------------------------------------------------------------------------- */

export interface SentenceOptions {
  /** „2024" or „2024-05-12" (`readWhen`): finds of this day first. */
  readonly when?: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (done: number, total: number) => void;
  /** The best so far, while it still looks. */
  readonly onFinds?: (finds: readonly Find[]) => void;
}

/** Work in slices of a few milliseconds; the page draws and answers between them. */
const SLICE = 12;
const rest = (): Promise<void> => new Promise((go) => {
  if (typeof MessageChannel === 'undefined') { setTimeout(go, 0); return; }
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); go(); };
  c.port2.postMessage(null);
});

async function inSlices<T>(list: readonly T[], size: (x: T) => number, one: (x: T) => void, o: SentenceOptions): Promise<void> {
  const total = list.reduce((n, x) => n + size(x), 0);
  let done = 0, from = performance.now(), told = 0;
  for (const x of list) {
    one(x);
    done += size(x);
    const now = performance.now();
    if (now - from < SLICE) continue;
    if (now - told > 120) { told = now; o.onProgress?.(done, total); }
    await rest();
    o.signal?.throwIfAborted();
    from = performance.now();
  }
  o.onProgress?.(total, total);
}

/** Reads the words of an archive beforehand (while the visitor still types), so that the answer comes at once. */
export const prepareSentences = (sources: readonly SentenceSource[], o: SentenceOptions = {}): Promise<void> =>
  inSlices(docsOf(sources).filter((d) => !read.has(d.entry)), (d) => d.raw.length, readOf, o);

/** Every place where the sentence, or a part of it, stands — the best first. Never says more than the words given to it. */
export async function findSentence(sources: readonly SentenceSource[], quote: Quote, o: SentenceOptions = {}): Promise<Find[]> {
  if (quote.words.length < LEAST_WORDS) return [];
  const q = matcherOf(quote);
  const by = order(o.when ?? '');
  const seen = new Set<string>();
  let finds: Find[] = [];
  let halves: Find[] = [];
  const docs = docsOf(sources).filter((d) => { const k = `${d.entry.id}`; if (seen.has(k)) return false; seen.add(k); return true; });
  await inSlices(docs, (d) => d.raw.length, (d) => {
    const all = searchDoc(d, quote, q);
    halves = [...halves, ...all.filter((f) => f.half)].sort(by).slice(0, 40);
    const more = all.filter((f) => !f.half);
    if (more.length === 0) return;
    finds = [...finds, ...more].sort(by).slice(0, 40);
    o.onFinds?.(finds);
  }, o);
  if (finds[0]?.answer === 'here') return finds.filter((f) => f.answer === 'here');
  /* a sentence put together from two places: a part that says little alone is named when it fills what another one leaves open */
  const whole = q.weights.reduce((n, w) => n + w, 0);
  const together = (a: Find, b: Find): number => [...new Set([...a.covers, ...b.covers])].reduce((n, i) => n + q.weights[i]!, 0) / whole;
  const parts = [...finds, ...halves];
  return parts.filter((f) => !f.half || parts.some((x) => x !== f && x.source.id !== f.source.id && together(f, x) >= 0.8 && together(f, x) >= Math.max(f.share, x.share) + 0.2)).sort(by);
}

/** The other part of a sentence that was put together: the first find of another text that fills what `one` leaves open; `null`: none. */
export const otherPart = (finds: readonly Find[], one: Find): Find | null =>
  finds.find((x) => x.source.id !== one.source.id && x.covers.filter((i) => !one.covers.includes(i)).length >= 3) ?? null;

/** Where to begin to listen: some seconds before the words. */
export const EARLIER = 5;
export const listenFrom = (find: Pick<Find, 'at'>): number | null => (find.at === null ? null : Math.max(0, find.at - EARLIER));
