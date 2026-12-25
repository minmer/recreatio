/**
 * 2026-12-25 — THE RENDER FRAME (documentation/CANTORIUM.md §5, §0.1): applies an edit list to a take, never changing the take.
 *
 *   1. An edit list that changes nothing gives the take back bit for bit (the null test).
 *   2. The wanted pitch (`curve.ts`), the formant curve and ONE time map (`timemap.ts`: a double's warp + the note timing edits) are
 *      built; the spans that change are planned (`plan.ts`) — only edited notes are rendered.
 *   3. Each span is rendered by its tier: A (TD-PSOLA, `psola.ts`) always — and everywhere in `preview`; in `final` the note's
 *      tier (`NoteEdit.tier`, else `track.tier`, else by size: large shifts or long exposed notes → B), when that tier is loaded.
 *      Tiers B and C (`TierRenderer`: WORLD, a neural vocoder) render the pitch on the take's time line; the frame gives the
 *      unvoiced frames back to the original and applies the time map after them with tier A's time scaling.
 *   4. The quality gates (`gates.ts`) measure every rendered note; in `final` a note that fails on tier A is rendered again with
 *      the next tier present (B, then C) and the result says so (`fallbacks`). In `preview` the gates are only reported.
 *   5. The spans are spliced into the untouched take with short crossfades (`splice.ts`), then the gains, breath levels and
 *      de-essing of the edit list are applied (`gain.ts`).
 *
 * Unvoiced frames (consonants, breaths, silence) and vocal percussion are never pitch-processed, only moved in time. Pure: runs
 * in a worker and in Node.
 */

import { centsToHz, hzToCents, VOICED, type Alignment, type EditList, type F0Track, type Features, type NoteShape, type SungNote, type Tier } from '../types';
import { curveAt, editChangesPitch, editChangesTime, formantCurve, nonZero, pitchCurves, type PitchCurves } from './curve';
import { applyGains, applySibilance } from './gain';
import { noteGates, spliceGates, type GateInput } from './gates';
import { voicedRuns, type VoicedRun } from './marks';
import { FADE, planSpans, type SpanPlan } from './plan';
import { renderPiece, type GrainControl } from './psola';
import { spliceInto } from './splice';
import { buildTimeMap, mapForward, mapInverse, warpIsIdentity, type TimeMap } from './timemap';

/**
 * A segment rendered by one tier: `cents` the original pitch per hop (frame i at `i·hop` from the segment's first sample; NaN =
 * unvoiced, leave it), `target` the wanted pitch per hop, `formantSemitones` a formant shift, `a4` the tuning of the cents
 * (6900 = A4 = `a4` Hz). Returns audio of the segment's length, time-aligned with it.
 */
export type TierRenderer = (segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number, a4?: number) => Float32Array;
/** Tier C (a neural vocoder through ONNX Runtime) answers later. */
export type AsyncTierRenderer = (segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number, a4?: number) => Promise<Float32Array>;

export interface RenderJob {
  readonly audio: Float32Array;
  readonly sr: number;
  readonly f0: F0Track;
  readonly features: Features;
  /** The notes with the edit list's splits and merges already applied (`dsp/editList.ts`); `shapes` decomposed on them. */
  readonly align: Alignment;
  readonly shapes: readonly NoteShape[];
  readonly edits: EditList;
  /** `preview`: tier A everywhere (instant); `final`: the chosen tier per note. */
  readonly quality: 'preview' | 'final';
  /** Tiers B and C, when loaded. */
  readonly tiers?: Partial<Record<Tier, TierRenderer>>;
  /** The score's pitch per note id (cents at the track's a4), for the robot effect; without it the corrected center is held. */
  readonly targets?: Readonly<Record<string, number>>;
}

export interface GateResult { readonly note: string; readonly gate: 'splice' | 'level' | 'phasiness' | 'formant'; readonly value: number; readonly ok: boolean }

/** A note that failed a gate on one tier and was rendered again with the next. */
export interface TierFallback { readonly note: string; readonly from: Tier; readonly to: Tier; readonly gate: GateResult['gate'] }

interface RenderResult {
  readonly audio: Float32Array;
  /** What was rendered, seconds of the rendered time line; `note` when the span holds one edited note. */
  readonly spans: readonly { readonly from: number; readonly to: number; readonly note: string | null; readonly tier: Tier }[];
  readonly gates: readonly GateResult[];
  /** Final quality: the notes rendered again with a higher tier after failing a gate. */
  readonly fallbacks?: readonly TierFallback[];
}

type AnyTier = TierRenderer | AsyncTierRenderer;
type CommonJob = Omit<RenderJob, 'tiers'>;

/** Whether an edit list changes any sample (anything else — tiers, `byHand`, splits — does not). */
function isNoop(e: EditList): boolean {
  for (const id of Object.keys(e.notes)) {
    const n = e.notes[id]!;
    if (editChangesPitch(n) || editChangesTime(n) || nonZero(n.formantSemitones) || nonZero(n.gainDb)) return false;
  }
  for (const r of e.regions) if (nonZero(r.gainDb) || nonZero(r.sibilanceDb) || nonZero(r.breathDb) || nonZero(r.formantSemitones)) return false;
  const t = e.track;
  if (t !== undefined && (nonZero(t.gainDb) || nonZero(t.formantSemitones) || t.hard === true)) return false;
  return warpIsIdentity(e.warp);
}

interface Context {
  readonly job: CommonJob;
  readonly x: Float32Array;
  readonly sr: number;
  readonly hop: number;
  readonly spf: number;
  readonly a4: number;
  readonly notes: readonly SungNote[];
  readonly curves: PitchCurves;
  readonly formant: Float32Array | null;
  readonly map: TimeMap | null;
  readonly warped: boolean;
  readonly voiced: Uint8Array;
  readonly runs: readonly VoicedRun[];
  readonly spans: readonly SpanPlan[];
  readonly outLen: number;
  readonly hzOf: (sample: number) => number;
  readonly control: GrainControl;
}

function prepare(job: CommonJob): Context {
  const { audio: x, sr, f0, features, edits } = job;
  const hop = f0.hop, spf = hop * sr, a4 = f0.a4, frames = f0.cents.length;
  const notes = [...job.align.notes].sort((a, b) => a.start - b.start);
  const duration = x.length / sr;
  const map = buildTimeMap(notes, edits, duration);
  const warped = !warpIsIdentity(edits.warp);
  const outLen = map === null ? x.length : Math.max(1, Math.round(mapForward(map, duration) * sr));
  /* Pitch-processable frames: a pitch, voiced, classed VOICED, not a percussion hit. */
  const hit = new Uint8Array(frames);
  for (const n of notes) {
    if (n.hit === undefined) continue;
    for (let f = Math.max(0, Math.floor(n.pre / hop)); f <= Math.min(frames - 1, Math.ceil(n.end / hop)); f += 1) hit[f] = 1;
  }
  const voiced = new Uint8Array(frames);
  for (let f = 0; f < frames; f += 1) {
    const cls = features.cls[f];
    if (Number.isFinite(f0.cents[f]!) && (f0.voiced[f] ?? 1) >= 0.5 && (cls === undefined || cls === VOICED) && hit[f] === 0) voiced[f] = 1;
  }
  const runs = voicedRuns(voiced, spf, 0, x.length);
  const curves = pitchCurves(f0, notes, job.shapes, edits, job.targets);
  const formant = formantCurve(frames, hop, notes, edits);
  const edited = new Set<string>(curves.changed);
  const pitched = notes.filter((n) => n.hit === undefined);
  for (const n of notes) if (editChangesTime(edits.notes[n.id]) || nonZero(edits.notes[n.id]?.formantSemitones)) edited.add(n.id);
  if (warped || nonZero(edits.track?.formantSemitones)) for (const n of pitched) edited.add(n.id);
  for (const r of edits.regions) if (nonZero(r.formantSemitones)) for (const n of pitched) if (n.end > r.from && n.pre < r.to) edited.add(n.id);
  const spans = planSpans({
    notes, edited, hop, delta: curves.delta, formant, map, warped, runs, sr, duration, voiced, rmsDb: features.rmsDb
  });
  const hzOf = (s: number) => {
    const c = curveAt(f0.cents, s / spf);
    return Number.isFinite(c) ? centsToHz(c, a4) : 200;
  };
  const control: GrainControl = { sr, map, spf, frame0: 0, delta: curves.delta, hardHz: curves.hardHz, formant };
  return { job, x, sr, hop, spf, a4, notes, curves, formant, map, warped, voiced, runs, spans, outLen, hzOf, control };
}

/** Where a span's piece sits on the rendered time line, in samples, and its fades. */
interface Geometry { readonly from: number; readonly len: number; readonly fadeIn: number; readonly fadeOut: number }

function geometry(ctx: Context, span: SpanPlan): Geometry {
  if (span.whole) return { from: 0, len: ctx.outLen, fadeIn: 0, fadeOut: 0 };
  const X = Math.max(2, Math.round(FADE * ctx.sr)), half = X >> 1;
  const a = Math.round(span.from * ctx.sr) - half, b = Math.round(span.to * ctx.sr) + half;
  const from = Math.max(0, a), to = Math.min(ctx.outLen, b);
  return { from, len: Math.max(1, to - from), fadeIn: from === a ? X : 0, fadeOut: to === b ? X : 0 };
}

const inverse = (ctx: Context, s: number): number => (ctx.map === null ? s : mapInverse(ctx.map, s / ctx.sr) * ctx.sr);

/** Tier A: the voiced runs under the piece, marked a little beyond it, PSOLA with the pitch, formant and time curves. */
function renderA(ctx: Context, geo: Geometry): Float32Array {
  const ia = inverse(ctx, geo.from), ib = inverse(ctx, geo.from + geo.len);
  const margin = 0.06 * ctx.sr;
  const runs = ctx.runs
    .filter((r) => r.to > ia - margin && r.from < ib + margin)
    .map((r) => ({ from: Math.max(r.from, Math.floor(ia - margin)), to: Math.min(r.to, Math.ceil(ib + margin)) }));
  return renderPiece(ctx.x, 0, runs, ctx.hzOf, ctx.control, geo.from, geo.len);
}

/** The wanted pitch (cents) at a frame position: the robot pitch where held, else original + delta. */
function targetAtFrame(ctx: Context, pos: number): number {
  const hz = ctx.curves.hardHz === null ? NaN : curveAt(ctx.curves.hardHz, pos);
  if (Number.isFinite(hz)) return hzToCents(hz, ctx.a4);
  return curveAt(ctx.job.f0.cents, pos) + curveAt(ctx.curves.delta, pos);
}

/** Tier B or C on the input stretch under the piece; the result is finished by `finishTier`. */
function renderWithTier(ctx: Context, geo: Geometry, tier: AnyTier): Float32Array | Promise<Float32Array> {
  const { x, sr, spf } = ctx;
  const pad = Math.round(0.02 * sr);
  const ia = Math.max(0, Math.floor(inverse(ctx, geo.from)) - pad), ib = Math.min(x.length, Math.ceil(inverse(ctx, geo.from + geo.len)) + pad);
  const seg = x.slice(ia, Math.max(ia + 1, ib));
  const nf = Math.ceil(seg.length / spf) + 1;
  const cents = new Float32Array(nf), target = new Float32Array(nf);
  let fsum = 0, fn = 0;
  for (let i = 0; i < nf; i += 1) {
    const pos = ia / spf + i;
    if (ctx.voiced[Math.round(pos)] !== 1) { cents[i] = NaN; target[i] = NaN; continue; }
    cents[i] = curveAt(ctx.job.f0.cents, pos);
    target[i] = targetAtFrame(ctx, pos);
    if (ctx.formant !== null) { fsum += curveAt(ctx.formant, pos); fn += 1; }
  }
  const res = tier(seg, sr, ctx.hop, cents, target, fn > 0 ? fsum / fn : 0, ctx.a4);
  return res instanceof Promise ? res.then((r) => finishTier(ctx, geo, ia, seg, r, cents, target)) : finishTier(ctx, geo, ia, seg, res, cents, target);
}

/**
 * A tier's answer made into the piece: the unvoiced frames back to the original (5 ms ramps inside the voiced runs), then the
 * time map with tier A's time scaling (ratio 1, marks along the target pitch).
 */
function finishTier(ctx: Context, geo: Geometry, ia: number, seg: Float32Array, r: Float32Array, cents: Float32Array, target: Float32Array): Float32Array {
  const { sr, spf } = ctx;
  const n = seg.length;
  const mask = new Uint8Array(cents.length);
  for (let i = 0; i < cents.length; i += 1) if (Number.isFinite(cents[i]!)) mask[i] = 1;
  const p = Float32Array.from(seg);
  const ramp = Math.max(1, Math.round(0.005 * sr));
  for (const run of voicedRuns(mask, spf, 0, n)) {
    for (let i = run.from; i < run.to; i += 1) {
      const w = Math.min(1, (i - run.from + 0.5) / ramp, (run.to - i - 0.5) / ramp);
      const v = r[i] ?? seg[i]!;
      p[i] = w * (Number.isFinite(v) ? v : seg[i]!) + (1 - w) * seg[i]!;
    }
  }
  if (ctx.map === null) {
    const out = new Float32Array(geo.len);
    for (let i = 0; i < geo.len; i += 1) {
      const j = geo.from + i - ia;
      out[i] = j >= 0 && j < n ? p[j]! : ctx.x[geo.from + i] ?? 0;
    }
    return out;
  }
  const runs = voicedRuns(mask, spf, ia, ia + n);
  const hzT = (s: number) => {
    const c = curveAt(target, (s - ia) / spf);
    return Number.isFinite(c) ? centsToHz(c, ctx.a4) : 200;
  };
  const ctl: GrainControl = { sr, map: ctx.map, spf, frame0: ia, delta: null, hardHz: null, formant: null };
  return renderPiece(p, ia, runs, hzT, ctl, geo.from, geo.len);
}

function gatesOf(ctx: Context, span: SpanPlan, geo: Geometry, piece: Float32Array): ReturnType<typeof noteGates> {
  const g: GateInput = {
    x: ctx.x, sr: ctx.sr, piece, pieceFrom: geo.from, map: ctx.map, a4: ctx.a4,
    originalAt: (t) => curveAt(ctx.job.f0.cents, t / ctx.hop),
    targetAt: (t) => targetAtFrame(ctx, t / ctx.hop),
    ...(ctx.formant === null ? {} : { formantAt: (t: number) => curveAt(ctx.formant!, t / ctx.hop) })
  };
  const out = span.notes.filter((n) => n.hit === undefined).flatMap((n) => noteGates(g, n));
  if (!span.whole) {
    const near = (t: number) => ctx.notes.reduce<SungNote | null>((best, n) => (best === null || Math.abs((n.pre + n.end) / 2 - t) < Math.abs((best.pre + best.end) / 2 - t) ? n : best), null);
    const first = span.notes[0] ?? near(span.from), last = span.notes[span.notes.length - 1] ?? near(span.to);
    if (first !== null && last !== null) out.push(...spliceGates(g, geo.fadeIn, geo.fadeOut, first.id, last.id));
  }
  return out;
}

const RANK: Readonly<Record<Tier, number>> = { A: 0, B: 1, C: 2 };

/** The tier a span asks for in final quality: the highest any of its notes asks for, by edit, track, or size. */
function wantedTier(ctx: Context, span: SpanPlan): Tier {
  const { edits } = ctx.job;
  const fps = 1 / ctx.hop;
  let want: Tier = 'A';
  for (const n of span.notes) {
    let t = edits.notes[n.id]?.tier ?? edits.track?.tier;
    if (t === undefined) {
      let peak = 0;
      for (let f = Math.max(0, Math.round(n.start * fps)); f < Math.min(ctx.curves.delta.length, Math.round(n.end * fps)); f += 1) peak = Math.max(peak, Math.abs(ctx.curves.delta[f]!));
      t = peak > 150 || (n.end - n.start > 1.2 && peak > 30) ? 'B' : 'A';
    }
    if (RANK[t] > RANK[want]) want = t;
  }
  return want;
}

/** The tier actually used: the wanted one if loaded, else the next lower one present (A always is). */
function resolveTier(want: Tier, has: (t: Tier) => boolean): Tier {
  if (want === 'C' && has('C')) return 'C';
  if (want !== 'A' && has('B')) return 'B';
  return 'A';
}

interface Piece { readonly span: SpanPlan; readonly geo: Geometry; readonly audio: Float32Array; readonly tier: Tier; readonly gates: readonly GateResult[] }

function assemble(ctx: Context, pieces: readonly Piece[], fallbacks: readonly TierFallback[]): RenderResult {
  const { x, sr, outLen, job } = ctx;
  const out = new Float32Array(outLen);
  if (!ctx.warped) out.set(x.subarray(0, Math.min(x.length, outLen)));
  for (const p of pieces) {
    if (p.span.whole) out.set(p.audio.subarray(0, outLen));
    else spliceInto(out, p.audio, p.geo.from, p.geo.fadeIn, p.geo.fadeOut);
  }
  applyGains(out, sr, ctx.notes, job.edits, ctx.map, job.features.cls, ctx.hop);
  applySibilance(out, sr, job.edits, ctx.map);
  const spans = pieces.map((p) => ({
    from: p.geo.from / sr, to: (p.geo.from + p.geo.len) / sr, note: p.span.notes.length === 1 ? p.span.notes[0]!.id : null, tier: p.tier
  }));
  const gates = pieces.flatMap((p) => p.gates);
  return fallbacks.length > 0 ? { audio: out, spans, gates, fallbacks } : { audio: out, spans, gates };
}

/** The tiers to try after a failing tier A, in order. */
const nextTiers = (tier: Tier, has: (t: Tier) => boolean): Tier[] => (tier === 'A' ? (['B', 'C'] as const).filter(has) : []);

/** Record the fallback of every note that failed a gate (once per note and step). */
function noteFallbacks(gates: readonly GateResult[], from: Tier, to: Tier): TierFallback[] {
  const seen = new Set<string>();
  const out: TierFallback[] = [];
  for (const g of gates) if (!g.ok && !seen.has(g.note)) { seen.add(g.note); out.push({ note: g.note, from, to, gate: g.gate }); }
  return out;
}

const sync = (v: Float32Array | Promise<Float32Array>): Float32Array => {
  if (v instanceof Promise) throw new Error('render: a tier answered later; use renderEditsAsync');
  return v;
};

/** Apply an edit list: only edited notes are rendered and spliced into the untouched original. An empty list gives the original back exactly. */
export function renderEdits(job: RenderJob): RenderResult {
  if (isNoop(job.edits)) return { audio: job.audio.slice(), spans: [], gates: [] };
  const ctx = prepare(job);
  const tiers = job.tiers ?? {};
  const has = (t: Tier) => t !== 'A' && tiers[t] !== undefined;
  const pieces: Piece[] = [];
  const fallbacks: TierFallback[] = [];
  for (const span of ctx.spans) {
    const geo = geometry(ctx, span);
    let tier = job.quality === 'preview' ? 'A' : resolveTier(wantedTier(ctx, span), has);
    let audio = tier === 'A' ? renderA(ctx, geo) : sync(renderWithTier(ctx, geo, tiers[tier]!));
    let gates = gatesOf(ctx, span, geo, audio);
    if (job.quality === 'final') {
      for (const next of nextTiers(tier, has)) {
        if (gates.every((g) => g.ok)) break;
        fallbacks.push(...noteFallbacks(gates, tier, next));
        audio = sync(renderWithTier(ctx, geo, tiers[next]!));
        tier = next;
        gates = gatesOf(ctx, span, geo, audio);
      }
    }
    pieces.push({ span, geo, audio, tier, gates });
  }
  return assemble(ctx, pieces, fallbacks);
}

/** The same with tiers that answer later (tier C); notes whose tier is missing fall back to the next lower tier. Up to 4 spans at once. */
export async function renderEditsAsync(job: Omit<RenderJob, 'tiers'> & { readonly tiers?: Partial<Record<Tier, TierRenderer | AsyncTierRenderer>> }): Promise<RenderResult> {
  if (isNoop(job.edits)) return { audio: job.audio.slice(), spans: [], gates: [] };
  const ctx = prepare(job);
  const tiers = job.tiers ?? {};
  const has = (t: Tier) => t !== 'A' && tiers[t] !== undefined;
  const pieces: Piece[] = new Array<Piece>(ctx.spans.length);
  const fallbacks: TierFallback[][] = ctx.spans.map(() => []);
  const one = async (i: number) => {
    const span = ctx.spans[i]!;
    const geo = geometry(ctx, span);
    let tier = job.quality === 'preview' ? 'A' : resolveTier(wantedTier(ctx, span), has);
    let audio = tier === 'A' ? renderA(ctx, geo) : await renderWithTier(ctx, geo, tiers[tier]!);
    let gates = gatesOf(ctx, span, geo, audio);
    if (job.quality === 'final') {
      for (const next of nextTiers(tier, has)) {
        if (gates.every((g) => g.ok)) break;
        fallbacks[i]!.push(...noteFallbacks(gates, tier, next));
        audio = await renderWithTier(ctx, geo, tiers[next]!);
        tier = next;
        gates = gatesOf(ctx, span, geo, audio);
      }
    }
    pieces[i] = { span, geo, audio, tier, gates };
  };
  let next = 0;
  const lane = async () => {
    while (next < ctx.spans.length) {
      const i = next;
      next += 1;
      await one(i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, ctx.spans.length) }, lane));
  return assemble(ctx, pieces, fallbacks.flat());
}
