/**
 * 2026-12-25 — SCORE-INFORMED ALIGNMENT OF A TAKE (documentation/CANTORIUM.md §2.2): which sung material belongs to which written
 * note, with its vowel onset, pre-onset, end, stable part and a confidence.
 *
 *   1. a coarse DTW of the pitch track against the voice's written line (`align/dtw.ts`) gives the expected sung time of every
 *      written time (rubato, a late entry, a slower phrase);
 *   2. a left-to-right Viterbi over note and gap states (`align/viterbi.ts`) finds each note's frames around its expected place —
 *      or decides it was not sung (`missing`);
 *   3. what a note took in that is clearly another note (an off-target part behind a consonant or a pitch step) and voiced
 *      material in the gaps become extra notes (`x<n>`, target null);
 *   4. the times are placed on the evidence (`align/place.ts`): vowel onset, consonant before it, legato boundaries, ends;
 *   5. unpitched written notes (vocal percussion) are matched to the take's hits instead (`align/hits.ts`).
 *
 * Every time is take-relative (seconds from the take's first sample): the caller shifts the written times by the take's offset in
 * the session first (`pipeline.ts` does). Method `dtw` stops after step 1 and places each note where the map puts it (a fallback
 * and a cross-check). Ids: `t<index>` for a written note (its `TargetNote.index`), `x<n>` extra, `h<n>` a hit without score
 * percussion. Pure (works in a worker and in Node).
 */

import type { Alignment, F0Track, Features, SungNote, TargetNote } from './types';
import type { VpHit } from './vpHits';
import { observe, medianIn, median, pitchDistance, runsOf } from './align/obs';
import type { Obs } from './align/obs';
import { coarseTimeMap } from './align/dtw';
import type { TimeMap } from './align/dtw';
import { searchNotes } from './align/viterbi';
import type { SearchNote } from './align/viterbi';
import { segmentNotes, vibratoOf } from './align/segment';
import { placeNotes, stableOf } from './align/place';
import type { Span } from './align/place';
import { alignHits } from './align/hits';

interface AlignOptions {
  /** `hmm` (default): DTW, then the note-level Viterbi; `dtw`: the DTW map alone. */
  readonly method?: 'hmm' | 'dtw';
  /** The hits of the take, for unpitched written notes (vocal percussion). */
  readonly hits?: readonly VpHit[];
  /** Below this confidence a note is marked for review (default 0.6). */
  readonly review?: number;
}

/** A pitched written note in the search: its index among the targets and where the map expects it. */
interface Want {
  readonly k: number;
  readonly cents: number;
  readonly on: number;
  readonly off: number;
}

/** A span with what it stands for. */
interface Item extends Span {
  readonly target: number | null;
  readonly want: Want | null;
}

/** Off-target parts a written note took in (behind a consonant or a pitch step) become extra spans. */
function splitOffTarget(obs: Obs, span: Item, vibrato: number): Item[] {
  if (span.b - span.a < 40 || span.want === null) return [span];
  const segs = segmentNotes(obs, span.a, span.b, vibrato);
  if (segs.length < 2) return [span];
  const target = span.want.cents;
  const on = segs.map(([a, b]) => pitchDistance(medianIn(obs.cents, a, b), target) <= 60);
  const firstOn = on.indexOf(true), lastOn = on.lastIndexOf(true);
  if (firstOn < 0) return [span];
  const out: Item[] = [];
  const offPart = (a: number, b: number): boolean => {
    if (b - a < 16) return false;
    if (pitchDistance(medianIn(obs.cents, a, b), target) < 90) return false;
    /* A fall or a glide is a transition of the note, not a note of its own. */
    let lo = Infinity, hi = -Infinity;
    for (let t = a; t < b; t += 1) if (obs.pitched[t] === 1) { lo = Math.min(lo, obs.cents[t]!); hi = Math.max(hi, obs.cents[t]!); }
    const first = medianIn(obs.cents, a, a + 4), last = medianIn(obs.cents, b - 4, b);
    return !(hi - lo >= 60 && Math.abs(last - first) >= 0.6 * (hi - lo));
  };
  let a = span.a, b = span.b;
  for (let i = 0; i < firstOn; i += 1) {
    const [sa, sb] = segs[i]!;
    if (offPart(sa, sb)) { out.push({ a: sa, b: sb, cents: NaN, target: null, want: null }); a = segs[i + 1]![0]; }
  }
  const tail: Item[] = [];
  for (let i = segs.length - 1; i > lastOn; i -= 1) {
    const [sa, sb] = segs[i]!;
    if (offPart(sa, sb)) { tail.unshift({ a: sa, b: sb, cents: NaN, target: null, want: null }); b = segs[i - 1]![1]; }
    else break;
  }
  out.push({ ...span, a, b }, ...tail);
  return out;
}

/** Voiced material no note explains: pitched stretches outside every placed note, as extra spans. */
function gapExtras(obs: Obs, covered: Uint8Array, noteLevel: number, vibrato: number): Item[] {
  const free = new Uint8Array(obs.n);
  for (let t = 0; t < obs.n; t += 1) free[t] = obs.pitched[t] === 1 && covered[t] === 0 ? 1 : 0;
  const out: Item[] = [];
  for (const [a, b] of runsOf(free)) {
    if (b - a < 16) continue;
    if (medianIn(obs.level, a, b) < noteLevel - 20) continue;
    for (const [sa, sb] of segmentNotes(obs, a, b, vibrato)) if (sb - sa >= 16) out.push({ a: sa, b: sb, cents: NaN, target: null, want: null });
  }
  return out;
}

/** The confidence of a written note's placement: pitch fit, voicing, timing against the map's expectation. */
function confidenceOf(obs: Obs, start: number, end: number, want: Want): number {
  const a = Math.max(0, Math.round(start / obs.hop)), b = Math.min(obs.n, Math.max(a + 1, Math.round(end / obs.hop)));
  let pitched = 0, near = 0;
  for (let t = a; t < b; t += 1) {
    if (obs.pitched[t] !== 1) continue;
    pitched += 1;
    if (pitchDistance(obs.cents[t]!, want.cents) <= 100) near += 1;
  }
  const pf = pitched > 0 ? near / pitched : 0;
  const vf = pitched / (b - a);
  const dt = (start - want.on) / 0.12;
  const tf = Math.exp(-0.5 * dt * dt);
  return Math.max(0, Math.min(1, 0.5 * pf + 0.25 * vf + 0.25 * tf));
}

/** Least notes that can say in which octave a take lies, and the share of them that must agree. */
const OCTAVE_NOTES = 3;
const OCTAVE_SHARE = 0.6;
/** So near the written pitch class (cents) a note must be to have a say. */
const OCTAVE_NEAR = 200;

/**
 * THE OCTAVE OF THE WHOLE TAKE against the written notes: what most notes say, 0 without agreement. A soprano line sung by a man lies
 * an octave lower from end to end; that is where the take is, not an error of every note. One note that jumps an octave stays an error.
 */
function octaveOf(obs: Obs, wants: readonly Want[]): number {
  const votes = new Map<number, number>();
  let all = 0;
  for (const w of wants) {
    const c = medianIn(obs.cents, Math.round(w.on / obs.hop), Math.round(w.off / obs.hop));
    if (Number.isNaN(c)) continue;
    all += 1;
    const k = Math.round((c - w.cents) / 1200);
    if (Math.abs(c - w.cents - 1200 * k) <= OCTAVE_NEAR) votes.set(k, (votes.get(k) ?? 0) + 1);
  }
  const top = [...votes].sort((a, b) => b[1] - a[1])[0];
  return top === undefined || all < OCTAVE_NOTES || top[1] < OCTAVE_SHARE * all ? 0 : top[0] + 0;
}

/** The expected places of the pitched written notes (monotonic). */
function wantsOf(targets: readonly TargetNote[], pitched: readonly number[], map: TimeMap): Want[] {
  const wants: Want[] = [];
  let lastOn = -Infinity;
  for (const k of pitched) {
    const t = targets[k]!;
    const on = Math.max(lastOn, map(t.start));
    const off = Math.max(on + 0.02, map(t.end));
    wants.push({ k, cents: t.midi * 100, on, off });
    lastOn = on;
  }
  return wants;
}

/** Where the DTW map alone puts each note: the frames of its expected place, missing when hardly anything is pitched there. */
function byMap(obs: Obs, wants: readonly Want[]): ({ a: number; b: number } | null)[] {
  return wants.map((w, i) => {
    const a = Math.max(0, Math.round(w.on / obs.hop));
    const next = wants[i + 1];
    const b = Math.min(obs.n, Math.round(Math.min(w.off, next === undefined ? Infinity : next.on) / obs.hop));
    let p = 0;
    for (let t = a; t < b; t += 1) p += obs.pitched[t]!;
    return b > a && p >= 0.2 * (b - a) ? { a, b } : null;
  });
}

/**
 * Align a take to the written notes of its voice. `targets` are take-relative (`start`/`end` in seconds from the take's first
 * sample), in time order. Every written note gets a `SungNote` (`t<index>`) or goes into `missing` (its `index`).
 */
export function alignToScore(track: F0Track, features: Features, targets: readonly TargetNote[], options: AlignOptions = {}): Alignment {
  const method = options.method ?? 'hmm';
  const reviewBelow = options.review ?? 0.6;
  const obs = observe(track, features);
  const pitched: number[] = [], unpitched: TargetNote[] = [];
  targets.forEach((t, k) => { if (t.unpitched === true || !Number.isFinite(t.midi)) unpitched.push(t); else pitched.push(k); });
  const notes: SungNote[] = [];
  const missing: number[] = [];
  let octave = 0;

  if (pitched.length > 0) {
    const first = pitched.map((k) => targets[k]!);
    let map = coarseTimeMap(obs, first);
    let wants = wantsOf(targets, pitched, map);
    octave = octaveOf(obs, wants);
    if (octave !== 0) {
      /* Everything below looks for the notes where they were sung: the same judgement as for the written octave. */
      map = coarseTimeMap(obs, first.map((n) => ({ ...n, midi: n.midi + 12 * octave })));
      wants = wantsOf(targets, pitched, map).map((w) => ({ ...w, cents: w.cents + 1200 * octave }));
    }
    const search: SearchNote[] = wants.map((w) => ({ cents: w.cents, on: w.on, off: w.off }));
    const found = method === 'dtw' ? byMap(obs, wants) : searchNotes(obs, search);
    const vibrato = vibratoOf(obs);
    let items: Item[] = [];
    found.forEach((f, i) => {
      const w = wants[i]!;
      if (f === null) { missing.push(targets[w.k]!.index); return; }
      const item: Item = { a: f.a, b: f.b, cents: w.cents, target: w.k, want: w };
      items.push(...(method === 'dtw' ? [item] : splitOffTarget(obs, item, vibrato)));
    });
    items.sort((x, y) => x.a - y.a);
    let placed = placeNotes(obs, items);
    /* Voiced material outside every note becomes extra notes (placed on their own). */
    const covered = new Uint8Array(obs.n);
    placed.forEach((p) => {
      for (let t = Math.max(0, Math.floor(p.pre / obs.hop)); t < Math.min(obs.n, Math.ceil(p.end / obs.hop)); t += 1) covered[t] = 1;
    });
    const levels = placed.map((p) => medianIn(obs.level, Math.round(p.start / obs.hop), Math.round(p.end / obs.hop)));
    const noteLevel = median(levels);
    const extras = Number.isNaN(noteLevel) ? [] : gapExtras(obs, covered, noteLevel, vibrato);
    if (extras.length > 0) {
      items = [...items, ...extras];
      placed = [...placed, ...placeNotes(obs, extras)];
    }
    items.forEach((it, i) => {
      const p = placed[i]!;
      const id = it.target === null ? 'x' : `t${targets[it.target]!.index}`;
      const stable = stableOf(track, id, p.pre, p.start, p.end);
      if (it.want === null) {
        const a = Math.round(p.start / obs.hop), b = Math.max(a + 1, Math.round(p.end / obs.hop));
        let v = 0;
        for (let t = a; t < Math.min(obs.n, b); t += 1) v += obs.pitched[t]!;
        notes.push({ id, target: null, pre: p.pre, start: p.start, end: p.end, stable, confidence: 0.5 + 0.5 * (v / (b - a)) * 0.8, review: true });
        return;
      }
      const tn = targets[it.target!]!;
      const confidence = confidenceOf(obs, p.start, p.end, it.want);
      notes.push({
        id, target: tn.index, pre: p.pre, start: p.start, end: p.end, stable, confidence,
        ...(tn.lyric !== undefined ? { syllable: tn.lyric } : {}),
        ...(confidence < reviewBelow ? { review: true } : {})
      });
    });
  }

  if (unpitched.length > 0 || (pitched.length === 0 && options.hits !== undefined)) {
    const got = alignHits(options.hits ?? [], unpitched);
    notes.push(...got.notes);
    missing.push(...got.missing);
  }

  notes.sort((a, b) => a.start - b.start);
  /* Extra notes numbered in time order. */
  let x = 0;
  const final = notes.map((nt) => (nt.id === 'x' ? { ...nt, id: `x${x++}` } : nt));
  missing.sort((a, b) => a - b);
  const written = final.filter((nt) => nt.target !== null);
  const meanConf = written.length === 0 ? 0 : written.reduce((s, nt) => s + nt.confidence, 0) / written.length;
  const share = targets.length === 0 ? 1 : 1 - missing.length / targets.length;
  return { notes: final, missing, confidence: meanConf * (0.5 + 0.5 * share), method, ...(octave === 0 ? {} : { octave }) };
}
