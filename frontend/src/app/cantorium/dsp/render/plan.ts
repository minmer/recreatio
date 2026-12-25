/**
 * 2026-12-25 — WHAT TO RENDER (documentation/CANTORIUM.md §5.3): the spans of a take that an edit list changes, and where their
 * crossfades go. Only what changed is rendered: a span covers an edited note from its consonant to its end (30 ms more on each
 * side), every frame whose pitch, formant or timing changes, and neighbours merged when they touch. A span that ends inside a
 * voiced run is carried on to the run's end — after a pitch change PSOLA's periods no longer line up with the take's, so the
 * splice goes into the next unvoiced or quiet frames, never into a vowel. Each edge is moved outwards (up to 50 ms) to the quietest
 * frame that is not voiced and not inside a stable vowel. A double (a warp) moves everything: one span, the whole take. Pure.
 */

import type { SungNote } from '../types';
import type { VoicedRun } from './marks';
import { changedRanges, type TimeMap } from './timemap';

/** The crossfade at each edge of a span, seconds. */
export const FADE = 0.01;
const PAD = 0.03;
const SEARCH = 0.05;

/** One stretch to render. `from`/`to` are the centres of its crossfades, seconds (the map is the identity there). */
export interface SpanPlan {
  readonly from: number;
  readonly to: number;
  /** The edited notes inside (their gates are measured). */
  readonly notes: readonly SungNote[];
  /** The whole take (a warp): no crossfades. */
  readonly whole: boolean;
}

interface PlanInput {
  /** All notes, sorted by start. */
  readonly notes: readonly SungNote[];
  /** Ids of the notes whose pitch, formant or timing an edit changes. */
  readonly edited: ReadonlySet<string>;
  readonly hop: number;
  readonly delta: Float32Array;
  readonly formant: Float32Array | null;
  readonly map: TimeMap | null;
  readonly warped: boolean;
  /** Voiced runs (input samples) and the frame data for the splice search. */
  readonly runs: readonly VoicedRun[];
  readonly sr: number;
  readonly duration: number;
  readonly voiced: Uint8Array;
  readonly rmsDb: Float32Array;
}

/** Frame ranges where a curve differs from zero by more than `eps` (and `mask` is 1, if given), as seconds with one frame of margin. */
function rangesOf(c: Float32Array, hop: number, mask: Uint8Array | null, eps: number): [number, number][] {
  const out: [number, number][] = [];
  let f = 0;
  while (f < c.length) {
    if (Math.abs(c[f]!) <= eps || (mask !== null && mask[f] !== 1)) { f += 1; continue; }
    let g = f;
    while (g + 1 < c.length && Math.abs(c[g + 1]!) > eps && (mask === null || mask[g + 1] === 1)) g += 1;
    out.push([(f - 1) * hop, (g + 1) * hop]);
    f = g + 1;
  }
  return out;
}

function merge(ranges: [number, number][], gap: number): [number, number][] {
  ranges.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last !== undefined && r[0] <= last[1] + gap) last[1] = Math.max(last[1], r[1]); else out.push([r[0], r[1]]);
  }
  return out;
}

/** The spans to render, in order, not overlapping (fades included). */
export function planSpans(p: PlanInput): SpanPlan[] {
  const editedNotes = p.notes.filter((n) => p.edited.has(n.id));
  if (p.warped) return [{ from: 0, to: p.duration, notes: editedNotes, whole: true }];
  const ranges: [number, number][] = [
    ...rangesOf(p.delta, p.hop, p.voiced, 0.005),
    ...(p.formant === null ? [] : rangesOf(p.formant, p.hop, p.voiced, 1e-4)),
    ...(p.map === null ? [] : changedRanges(p.map, p.duration).map(([a, b]): [number, number] => [a, b]))
  ];
  if (ranges.length === 0) return [];
  const changes = merge(ranges, PAD);
  const fps = 1 / p.hop;
  const frames = p.voiced.length;
  /* Stable vowels: no splice in there. */
  const stable = new Uint8Array(frames);
  for (const n of p.notes) {
    if (n.hit !== undefined) continue;
    for (let f = Math.max(0, Math.ceil((n.stable[0] + 0.02) * fps)); f < Math.min(frames, Math.floor((n.stable[1] - 0.02) * fps)); f += 1) stable[f] = 1;
  }
  const cost = (f: number) => (p.rmsDb[f] ?? -120) + (p.voiced[f] === 1 ? 25 : 0) + (stable[f] === 1 ? 50 : 0);
  const runAt = (t: number) => {
    const s = t * p.sr;
    return p.runs.find((r) => r.from <= s && s < r.to) ?? null;
  };
  const spans: { from: number; to: number; notes: SungNote[] }[] = [];
  for (const [c0, c1] of changes) {
    const inside = editedNotes.filter((n) => n.end + PAD > c0 && n.pre - PAD < c1);
    let from = c0 - FADE, to = c1 + FADE;
    for (const n of inside) { from = Math.min(from, n.pre - PAD); to = Math.max(to, n.end + PAD); }
    /* Carry the right edge to the end of the voiced run it falls into. */
    const run = runAt(to + FADE / 2);
    if (run !== null) to = run.to / p.sr + FADE / 2 + 0.002;
    /* The quietest frame outwards: on the left anything, on the right only while not voiced. */
    const fl = Math.max(0, Math.floor(from * fps));
    let best = fl, bestCost = cost(fl);
    for (let f = fl - 1; f >= Math.max(0, Math.floor((from - SEARCH) * fps)); f -= 1) {
      const c = cost(f);
      if (c < bestCost - 1) { best = f; bestCost = c; }
    }
    from = Math.min(from, best * p.hop);
    const fr = Math.min(frames - 1, Math.ceil(to * fps));
    let bestR = fr, bestCostR = cost(fr);
    for (let f = fr + 1; f <= Math.min(frames - 1, Math.ceil((to + SEARCH) * fps)); f += 1) {
      if (p.voiced[f] === 1) break;
      const c = cost(f);
      if (c < bestCostR - 1) { bestR = f; bestCostR = c; }
    }
    to = Math.max(to, bestR * p.hop);
    spans.push({ from: Math.max(0, from), to: Math.min(p.duration, to), notes: inside });
  }
  /* Merge spans whose fades would touch. */
  spans.sort((a, b) => a.from - b.from);
  const out: SpanPlan[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last !== undefined && s.from - FADE <= last.to + FADE) {
      const notes = [...last.notes, ...s.notes.filter((n) => !last.notes.includes(n))];
      out[out.length - 1] = { from: last.from, to: Math.max(last.to, s.to), notes, whole: false };
    } else out.push({ from: s.from, to: s.to, notes: s.notes, whole: false });
  }
  return out;
}
