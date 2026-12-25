/**
 * 2026-12-25 — A TRACK OF THE MIX ON THE SESSION'S TIME LINE (documentation/CANTORIUM.md "Mix"): what goes into a track's chain and
 * what the mixer needs around it, made from the takes. Pure: runs in the mix worker (`analysis/mix.worker.ts`) and in Node.
 *
 *   pieces     a take's samples placed at its session time `at`; with a comp, each segment cuts its take to [from, to) of session
 *              time with an equal-power crossfade of `fadeMs` centred on the cut (sin/cos: the powers of both sides sum to one);
 *              a take at another rate is resampled to the mix rate first (`dsp/resample.ts`); stereo is folded to mono;
 *   context    the breaths, the corrected pitch (for the bass voice's sub-octave layer) and the vocal-percussion hits of the takes,
 *              moved from take time to session time and cut to the same windows as the audio;
 *   chains     the chain splits in two: the pre-fader part (`preChain`: every stage, at unity gain, centred) — expensive, run again
 *              only when one of its stages changes (`preKey`) — and the fader part (`faderChain`: every stage off, the fader, the
 *              pan, the sends, mute and solo), cheap, run on every mix. `processTrack` of `dsp/mix/chain.ts` does both: with all
 *              stages off it only applies the fader, the pan law and the sends, so nothing of the chain is written twice. The
 *              pre-fader signal comes back as the reverb send at 0 dB (gain 1 × send 1 = the signal itself, bit for bit);
 *   meters     the peak per block of 1024 samples (≈ 21 ms at 48 kHz), so a strip's meter can follow the playhead.
 */

import { resample } from '../../dsp/resample';
import { breathsOf } from '../../dsp/mix/breath';
import type { TrackChain } from '../../dsp/mix/types';
import type { VpHit } from '../../dsp/vpHits';
import type { F0Track, TakeAnalysis } from '../../dsp/types';
import { HOP } from '../../dsp/types';

/** The rate of the mix and of every export (order §7.3: 48 kHz). */
export const MIX_RATE = 48000;
/** Samples per meter block. */
const METER_BLOCK = 1024;
/** A send at or below this is off (`chain.ts`). */
const OFF_DB = -120;

/** One take's audio on the session time line; `from`/`to` cut it to a comp segment (session seconds). */
export interface TrackPiece {
  readonly audio: Float32Array;
  readonly sr: number;
  /** Session time of `audio[0]`, seconds. */
  readonly at: number;
  readonly from?: number;
  readonly to?: number;
  /** Equal-power crossfade at `from` and `to`, ms. */
  readonly fadeMs?: number;
}

/** Channels folded to one (the first when there is one). */
export function monoOf(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0];
  if (first === undefined) return new Float32Array(0);
  if (channels.length === 1) return first;
  const out = new Float32Array(first.length);
  const k = 1 / channels.length;
  for (const c of channels) for (let i = 0; i < out.length; i += 1) out[i] = out[i]! + (c[i] ?? 0) * k;
  return out;
}

/** The window of session time a piece sounds in (fades included), seconds. */
function windowOf(p: TrackPiece, length: number): readonly [number, number] {
  const half = (p.fadeMs ?? 0) / 2000;
  const start = p.from === undefined ? p.at : Math.max(p.at, p.from - half);
  const end = p.to === undefined ? p.at + length : Math.min(p.at + length, p.to + half);
  return [start, end];
}

/** The equal-power gain of a piece at session time `t` (1 inside, sin/cos across a fade). */
function pieceGain(p: TrackPiece, t: number): number {
  const half = (p.fadeMs ?? 0) / 2000;
  let g = 1;
  if (p.from !== undefined && half > 0 && t < p.from + half) g *= Math.sin((Math.PI / 4) * Math.max(0, Math.min(2, (t - (p.from - half)) / half)));
  if (p.to !== undefined && half > 0 && t > p.to - half) g *= Math.cos((Math.PI / 4) * Math.max(0, Math.min(2, (t - (p.to - half)) / half)));
  return g;
}

/**
 * THE TRACK'S INPUT: every piece resampled to `sr`, placed at its session time, cut and crossfaded; as long as the last piece
 * reaches. A piece before session time 0 is cut there.
 */
export function assembleTrack(pieces: readonly TrackPiece[], sr: number = MIX_RATE): Float32Array {
  const ready = pieces.map((p) => ({ p, x: p.sr === sr ? p.audio : resample(p.audio, p.sr, sr) }));
  let end = 0;
  for (const { p, x } of ready) end = Math.max(end, windowOf(p, x.length / sr)[1]);
  const out = new Float32Array(Math.max(0, Math.ceil(end * sr)));
  for (const { p, x } of ready) {
    const [w0, w1] = windowOf(p, x.length / sr);
    const i0 = Math.max(0, Math.round(w0 * sr));
    const i1 = Math.min(out.length, Math.round(w1 * sr));
    const offset = Math.round(p.at * sr);
    const half = (p.fadeMs ?? 0) / 2000;
    const fadeIn = p.from === undefined || half <= 0 ? -1 : Math.round((p.from + half) * sr);
    const fadeOut = p.to === undefined || half <= 0 ? Number.POSITIVE_INFINITY : Math.round((p.to - half) * sr);
    for (let i = i0; i < i1; i += 1) {
      const j = i - offset;
      if (j < 0 || j >= x.length) continue;
      const g = i < fadeIn || i > fadeOut ? pieceGain(p, i / sr) : 1;
      out[i] = out[i]! + x[j]! * g;
    }
  }
  return out;
}

/* -- The context of the chain, in session time --------------------------------------------------------------------------------- */

/** One take's analysis placed like its audio: `at` and the comp window. `offsets` are corrections of the pitch (take seconds). */
export interface PlacedAnalysis {
  readonly analysis: Pick<TakeAnalysis, 'f0' | 'features' | 'align'>;
  readonly at: number;
  readonly from?: number;
  readonly to?: number;
  readonly offsets?: readonly { readonly from: number; readonly to: number; readonly cents: number }[];
}

const inWindow = (p: PlacedAnalysis, t: number): boolean => (p.from === undefined || t >= p.from) && (p.to === undefined || t < p.to);

/** The breaths of the takes (BREATH frames), in session time, inside their windows. */
export function sessionBreaths(placed: readonly PlacedAnalysis[]): [number, number][] {
  const out: [number, number][] = [];
  for (const p of placed) {
    for (const [a, b] of breathsOf(p.analysis.features)) {
      const from = Math.max(a + p.at, p.from ?? -Infinity);
      const to = Math.min(b + p.at, p.to ?? Infinity);
      if (to > from) out.push([from, to]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}

/**
 * THE CORRECTED PITCH ON THE SESSION TIME LINE (for the sub-octave layer): every frame of `duration` takes the pitch of the take
 * whose window holds it, plus the correction of the note it lies in (`offsets`); NaN where nothing sings. Hop 5 ms.
 */
export function sessionF0(placed: readonly PlacedAnalysis[], duration: number, a4 = 440): F0Track {
  const frames = Math.max(1, Math.ceil(duration / HOP) + 1);
  const cents = new Float32Array(frames).fill(Number.NaN);
  const voiced = new Float32Array(frames);
  const conf = new Float32Array(frames);
  for (const p of placed) {
    const f = p.analysis.f0;
    const shift = p.at;
    const first = Math.max(0, Math.floor(shift / HOP));
    const last = Math.min(frames - 1, Math.ceil((shift + f.cents.length * f.hop) / HOP));
    for (let i = first; i <= last; i += 1) {
      const t = i * HOP;
      if (!inWindow(p, t)) continue;
      const k = Math.round((t - shift) / f.hop);
      if (k < 0 || k >= f.cents.length) continue;
      const c = f.cents[k]!;
      if (!Number.isFinite(c)) continue;
      let add = 0;
      const local = t - shift;
      for (const o of p.offsets ?? []) if (local >= o.from && local < o.to) { add = o.cents; break; }
      cents[i] = c + add;
      voiced[i] = f.voiced[k] ?? 1;
      conf[i] = f.conf[k] ?? 1;
    }
  }
  return { hop: HOP, a4, cents, voiced, conf, source: 'mix' };
}

/** The vocal-percussion hits of the takes (their analysed notes with a `hit`), in session time, inside their windows. */
export function sessionHits(placed: readonly PlacedAnalysis[]): VpHit[] {
  const out: VpHit[] = [];
  for (const p of placed) {
    const peak = p.analysis.features.peakDb;
    for (const n of p.analysis.align.notes) {
      if (n.hit === undefined) continue;
      const at = n.start + p.at;
      if (!inWindow(p, at)) continue;
      const frame = Math.max(0, Math.min(peak.length - 1, Math.round(n.start / p.analysis.features.hop)));
      out.push({ at, end: n.end + p.at, kind: n.hit, strength: peak[frame] ?? -20 });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/* -- Vocal percussion on the grid --------------------------------------------------------------------------------------------------- */

/** Session seconds of a position in quarter notes, between the times of whole quarters (`quarters[q]`). */
function secondsOfQuarter(quarters: Float64Array, q: number): number {
  const n = quarters.length;
  if (n === 0) return q * 0.5;
  if (n === 1) return quarters[0]! + q * 0.5;
  const i = Math.max(0, Math.min(n - 2, Math.floor(q)));
  return quarters[i]! + (q - i) * (quarters[i + 1]! - quarters[i]!);
}

/** The position in quarter notes of a session time. */
function quarterOfSeconds(quarters: Float64Array, t: number): number {
  const n = quarters.length;
  if (n < 2) return t / 0.5;
  let lo = 0, hi = n - 1;
  if (t <= quarters[0]!) return (t - quarters[0]!) / (quarters[1]! - quarters[0]!);
  if (t >= quarters[n - 1]!) return n - 1 + (t - quarters[n - 1]!) / (quarters[n - 1]! - quarters[n - 2]!);
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (quarters[mid]! <= t) lo = mid; else hi = mid; }
  return lo + (t - quarters[lo]!) / (quarters[hi]! - quarters[lo]!);
}

/** Where each hit goes: `percent` of the way to the nearest grid point (`grid` in quarter notes; 0.25 = sixteenths). */
export function gridShifts(hits: readonly VpHit[], quarters: Float64Array, grid: number, percent: number): number[] {
  const k = Math.max(0, Math.min(100, percent)) / 100;
  if (k === 0 || !(grid > 0)) return hits.map(() => 0);
  return hits.map((h) => {
    const q = quarterOfSeconds(quarters, h.at);
    const target = secondsOfQuarter(quarters, Math.round(q / grid) * grid);
    return k * (target - h.at);
  });
}

/**
 * VOCAL PERCUSSION MOVED TOWARD THE GRID (documentation/CANTORIUM.md §6.2: timing by grid percentage, no pitch processing): the take
 * is cut 3 ms before every hit and each slice is moved by its shift — no stretching, a percussive hit keeps its attack exactly. A
 * slice that now runs into the next one is cut there with a 5 ms fade; a slice that now ends early leaves a gap (VP pauses are
 * near-silent) after a 5 ms fade. Returns the moved signal (same length) and the hits where they now are.
 */
export function gridVp(x: Float32Array, sr: number, hits: readonly VpHit[], shifts: readonly number[]): { readonly audio: Float32Array; readonly hits: VpHit[] } {
  if (hits.length === 0 || shifts.every((s) => s === 0)) return { audio: x, hits: [...hits] };
  const out = new Float32Array(x.length);
  const pre = Math.round(0.003 * sr), fade = Math.max(1, Math.round(0.005 * sr));
  const starts = hits.map((h) => Math.max(0, Math.round(h.at * sr) - pre));
  const moved = starts.map((s, i) => s + Math.round(shifts[i]! * sr));
  /* Before the first hit: as it was, up to where the first slice now starts. */
  const head = Math.min(starts[0]!, Math.max(0, moved[0]!));
  for (let i = 0; i < head; i += 1) out[i] = x[i]! * (i >= head - fade ? (head - i) / fade : 1);
  for (let h = 0; h < hits.length; h += 1) {
    const s = starts[h]!;
    const e = h + 1 < hits.length ? starts[h + 1]! : x.length;
    const ns = moved[h]!;
    const limit = h + 1 < hits.length ? Math.max(ns, moved[h + 1]!) : x.length;
    const len = Math.min(e - s, limit - ns);
    for (let j = 0; j < len; j += 1) {
      const to = ns + j;
      if (to < 0 || to >= out.length) continue;
      const tail = len - j;
      const g = (j < fade && h > 0 ? j / fade : 1) * (tail <= fade ? tail / fade : 1);
      out[to] = out[to]! + x[s + j]! * g;
    }
  }
  return { audio: out, hits: hits.map((h, i) => ({ ...h, at: h.at + shifts[i]!, end: h.end + shifts[i]! })) };
}

/* -- The chain in two parts ------------------------------------------------------------------------------------------------------ */

/** The chain before the fader: every stage as set, at unity gain, centred, the reverb send at 0 dB (it carries the signal out). */
export function preChain(chain: TrackChain): TrackChain {
  return { ...chain, gainDb: 0, pan: 0, mute: false, solo: false, sends: { reverb: 0, delay: OFF_DB } };
}

/** What decides the pre-fader signal: changing anything else (fader, pan, sends, mute, solo) needs no new pass of the chain. */
export function preKey(chain: TrackChain): string {
  const { gainDb: _g, pan: _p, mute: _m, solo: _s, sends: _x, ...rest } = chain;
  void _g; void _p; void _m; void _s; void _x;
  return JSON.stringify(rest);
}

/** The fader part: every stage off (no VP shaping, no sub layer), the fader, pan, sends, mute and solo as set. */
export function faderChain(chain: TrackChain): TrackChain {
  return {
    role: chain.role, gainDb: chain.gainDb, pan: chain.pan, mute: chain.mute, solo: chain.solo,
    highpass: { ...chain.highpass, on: false }, denoise: { ...chain.denoise, on: false }, declick: { ...chain.declick, on: false },
    breath: { ...chain.breath, on: false }, deess: { ...chain.deess, on: false }, leveling: { ...chain.leveling, on: false },
    eq: { ...chain.eq, on: false }, comp: { ...chain.comp, on: false }, saturation: { ...chain.saturation, on: false },
    sends: chain.sends
  };
}

/* -- Meters --------------------------------------------------------------------------------------------------------------------- */

/** The peak of the channels per block of `block` samples. */
export function envelope(channels: readonly Float32Array[], block: number = METER_BLOCK): Float32Array {
  const n = channels.reduce((m, c) => Math.max(m, c.length), 0);
  const out = new Float32Array(Math.ceil(n / block));
  for (const c of channels) {
    for (let b = 0; b < out.length; b += 1) {
      const e = Math.min(c.length, (b + 1) * block);
      let peak = out[b]!;
      for (let i = b * block; i < e; i += 1) { const a = Math.abs(c[i]!); if (a > peak) peak = a; }
      out[b] = peak;
    }
  }
  return out;
}

/** The envelope's value at a time (the block it lies in), as dBFS (−120 for silence). */
export function envelopeDb(env: Float32Array, seconds: number, sr: number = MIX_RATE, block: number = METER_BLOCK): number {
  const v = env[Math.floor((seconds * sr) / block)] ?? 0;
  return v > 0 ? Math.max(-120, 20 * Math.log10(v)) : -120;
}

/* -- The denoise model's preview ------------------------------------------------------------------------------------------------ */

/**
 * How deep a denoiser cut INTO THE VOICE: over 20 ms frames where the input is within 20 dB of its loudest frame (the voice, not the
 * pauses), the level of the output against the input; nearly the largest drop in dB (≥ 0). A good denoiser leaves the voice near 0 dB and
 * cuts the pauses; a cut of 6 dB or more on loud frames is heard as a duller, thinner voice. (The 95th percentile of the drops.)
 */
export function voiceCutDb(input: Float32Array, output: Float32Array, sr: number = MIX_RATE): number {
  const hop = Math.max(1, Math.round(0.02 * sr));
  const n = Math.min(input.length, output.length);
  const frames: { readonly a: number; readonly b: number }[] = [];
  let loudest = 0;
  for (let s = 0; s + hop <= n; s += hop) {
    let a = 0, b = 0;
    for (let i = s; i < s + hop; i += 1) { a += input[i]! * input[i]!; b += output[i]! * output[i]!; }
    frames.push({ a, b });
    if (a > loudest) loudest = a;
  }
  if (loudest <= 0) return 0;
  const floor = loudest * 0.01;
  const cuts: number[] = [];
  for (const f of frames) if (f.a >= floor) cuts.push(10 * Math.log10(f.a / Math.max(1e-20, f.b)));
  cuts.sort((p, q) => p - q);
  /* The 95th percentile: the deep cuts of the voice, without the one frame where a word starts. */
  return Math.max(0, cuts[Math.min(cuts.length - 1, Math.floor(cuts.length * 0.95))] ?? 0);
}

/** `x` cut or padded with silence to `length` samples. */
export function fitLength(x: Float32Array, length: number): Float32Array {
  if (x.length === length) return x;
  const out = new Float32Array(length);
  out.set(x.subarray(0, Math.min(length, x.length)));
  return out;
}
