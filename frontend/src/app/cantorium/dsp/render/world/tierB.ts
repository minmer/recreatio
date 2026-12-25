/**
 * 2026-12-25 — TIER B, THE WORLD VOCODER as a tier renderer (order §5.2): a segment is analysed with the original f0 (CheapTrick
 * envelope every 5 ms frame, D4C aperiodicity with LoveTrain every second frame, interpolated between — it halves the analysis;
 * the interpolated bands differ from computed ones by 0.6–1.7 dB on average, within D4C's own frame-to-frame scatter) and
 * resynthesised with the target f0, so the formants stay where they were; a formant shift warps the envelope's frequency axis by
 * 2^(st/12). The full D4C is used (with LoveTrain), not the older Platinum estimate.
 *
 * Only voiced frames are processed: frames without a pitch, frames LoveTrain finds aperiodic and voiced runs shorter than 20 ms
 * are the input sample by sample (consonants and breaths untouched), with a raised-cosine crossfade of 6 ms inside each voiced run
 * at its boundaries (none at the segment's own edges — the render frame splices there). The pulse train of every run is
 * phase-aligned to the input over its first 30 ms, so the crossfade into it and the splice before it meet a waveform in step, and
 * its level follows the input's (power smoothed over 160 ms, ±6 dB at most): CheapTrick lifts sharp formant peaks by 1–3 dB, which
 * would otherwise be a level jump at the splice.
 *
 * WORLD: M. Morise, F. Yokomori, K. Ozawa (IEICE 2016); reference implementation mmorise/World, modified BSD licence, copyright
 * Masanori Morise. Pure; workers and Node (`documentation/CANTORIUM.md`, tier B).
 */

import { F0_MIN, centsToHz } from '../../types';
import type { TierRenderer } from '../render';
import { CHEAPTRICK_F0_FLOOR, CheapTrick, cheapTrickFftSize } from './cheaptrick';
import { Randn, SAFEGUARD } from './common';
import { D4C, D4C_THRESHOLD, aperiodicityBins } from './d4c';
import { MinimumPhase } from './realFft';
import { Synthesizer, type VoicedRun } from './synthesis';

interface TierBStats {
  analysisMs: number;
  synthesisMs: number;
  /** Frames analysed and resynthesised. */
  frames: number;
  runs: number;
  pulses: number;
  /** The FFT size of the envelope (CheapTrick). */
  fftSize: number;
}

interface TierBOptions {
  /** The crossfade between the input and the resynthesis at voicing boundaries, ms (default 6). */
  readonly fadeMs?: number;
  /** Keep the vocoder's own level instead of following the input's (default false; for measuring the vocoder alone). */
  readonly ownLevel?: boolean;
  /** Filled with what the call did (benchmarks). */
  readonly stats?: TierBStats;
}

/** A voiced run shorter than this many frames is copied (a pitch blip of the tracker, nothing to correct). */
const MIN_RUN = 4;
/** The highest f0 resynthesised (Hz); above it frames are copied. */
const MAX_HZ = 2000;
const PROBE_S = 0.03;
/** Level following: two box filters of this length on the power (a 160 ms triangle), gain within ±6 dB. */
const LEVEL_BOX_S = 0.08;
const LEVEL_MIN = 0.5;
const LEVEL_MAX = 2;

interface Engine {
  readonly rand: Randn;
  readonly cheapTrick: CheapTrick;
  readonly d4c: D4C;
  readonly minPhase: MinimumPhase;
  readonly synth: Synthesizer;
}

const engines = new Map<string, Engine>();

function engineFor(sr: number, n: number): Engine {
  const key = `${sr}:${n}`;
  let e = engines.get(key);
  if (e === undefined) {
    const rand = new Randn();
    e = { rand, cheapTrick: new CheapTrick(sr, n, rand), d4c: new D4C(sr, rand), minPhase: new MinimumPhase(n), synth: new Synthesizer(sr, n, rand) };
    engines.set(key, e);
  }
  return e;
}

/** env(f) → env(f/α) on bins 0..bins−1 (linear on the power), in place. */
function warpEnvelope(env: Float64Array, alpha: number, bins: number, tmp: Float64Array): void {
  const last = bins - 1;
  for (let k = 0; k < bins; k += 1) {
    const p = k / alpha;
    if (p >= last) { tmp[k] = env[last]!; continue; }
    const lo = Math.floor(p);
    const w = p - lo;
    tmp[k] = env[lo]! * (1 - w) + env[lo + 1]! * w;
  }
  for (let k = 0; k < bins; k += 1) env[k] = tmp[k]!;
}

/**
 * The lag (samples, in −period/2 … period/2) at which the input best matches a probe of the resynthesis starting at `from`:
 * the input is that much later than the probe.
 */
function bestLag(x: Float32Array, from: number, probe: Float64Array, period: number): number {
  const reach = Math.max(1, Math.round(period / 2));
  const len = probe.length;
  let best = 0, bestValue = 0;
  const values = new Float64Array(2 * reach + 1);
  for (let lag = -reach; lag <= reach; lag += 1) {
    let acc = 0;
    const lo = Math.max(0, -(from + lag)), hi = Math.min(len, x.length - from - lag);
    for (let i = lo; i < hi; i += 1) acc += x[from + lag + i]! * probe[i]!;
    values[lag + reach] = acc;
    if (acc > bestValue) { bestValue = acc; best = lag; }
  }
  if (bestValue <= 0) return 0;
  const i = best + reach;
  if (i <= 0 || i >= values.length - 1) return best;
  const y0 = values[i - 1]!, y1 = values[i]!, y2 = values[i + 1]!;
  const den = y0 - 2 * y1 + y2;
  return den < 0 ? best + Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : best;
}

/** Twice a centred moving average of `width` samples (prefix sums): a triangle of twice the width. In place. */
function smoothTwice(v: Float64Array, width: number, prefix: Float64Array): void {
  const n = v.length, h = width >> 1;
  for (let pass = 0; pass < 2; pass += 1) {
    prefix[0] = 0;
    for (let i = 0; i < n; i += 1) prefix[i + 1] = prefix[i]! + v[i]!;
    for (let i = 0; i < n; i += 1) {
      const lo = Math.max(0, i - h), hi = Math.min(n, i + h + 1);
      v[i] = (prefix[hi]! - prefix[lo]!) / (hi - lo);
    }
  }
}

/** Scale the resynthesis `y` (samples `from`… of the input) so its smoothed power follows the input's. */
function followLevel(x: Float32Array, from: number, y: Float64Array, width: number): void {
  const n = y.length;
  const px = new Float64Array(n), py = new Float64Array(n), prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) { const a = x[from + i]!; px[i] = a * a; py[i] = y[i]! * y[i]!; }
  smoothTwice(px, width, prefix);
  smoothTwice(py, width, prefix);
  for (let i = 0; i < n; i += 1) {
    const g = Math.sqrt((px[i]! + 1e-14) / (py[i]! + 1e-14));
    y[i] = y[i]! * (g < LEVEL_MIN ? LEVEL_MIN : g > LEVEL_MAX ? LEVEL_MAX : g);
  }
}

/**
 * Render a segment with tier B. `cents` is the original pitch per `hop` (seconds) frame from the segment's first sample (NaN
 * unvoiced), `target` the wanted pitch (NaN: unchanged), `formantSemitones` a formant shift, `a4` the tuning of the cents
 * (6900 = A4 = `a4` Hz). The output has the segment's length and timing. The same input always gives the same output.
 */
export const tierB = ((segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number,
  a4 = 440, options: TierBOptions = {}): Float32Array => {
  const t0 = performance.now();
  const out = segment.slice();
  const len = segment.length;
  const H = hop * sr;
  /* Frames whose centre lies in the segment; of those, the ones with a pitch given. */
  const segmentFrames = len === 0 ? 0 : Math.floor((len - 1) / H) + 1;
  const frames = Math.min(cents.length, segmentFrames);
  const maxHz = Math.min(MAX_HZ, sr / 4);
  const hz = new Float64Array(frames);
  const tz = new Float64Array(frames);
  let lowest = CHEAPTRICK_F0_FLOOR;
  for (let f = 0; f < frames; f += 1) {
    const c = cents[f]!;
    if (!Number.isFinite(c)) continue;
    const h = centsToHz(c, a4);
    if (h < F0_MIN || h > maxHz) continue;
    hz[f] = h;
    const wanted = f < target.length && Number.isFinite(target[f]!) ? centsToHz(target[f]!, a4) : h;
    tz[f] = Math.min(maxHz, Math.max(F0_MIN, wanted));
    if (h < lowest) lowest = h;
  }
  /* A bass below WORLD's 71 Hz floor needs a longer envelope transform (4096 at 48 kHz, down to 35 Hz). */
  const n = cheapTrickFftSize(sr, lowest);
  const bins = n / 2 + 1;
  const engine = engineFor(sr, n);
  engine.rand.reset();
  const { cheapTrick, d4c, minPhase, synth } = engine;

  /* Voicing: a pitch and LoveTrain's periodicity. */
  const voiced = new Uint8Array(frames);
  for (let f = 0; f < frames; f += 1) if (hz[f]! > 0 && d4c.loveTrain(segment, f * hop, hz[f]!) > D4C_THRESHOLD) voiced[f] = 1;
  const runs: [number, number][] = [];
  for (let f = 0; f < frames;) {
    if (voiced[f] === 0) { f += 1; continue; }
    let g = f;
    while (g + 1 < frames && voiced[g + 1] === 1) g += 1;
    if (g - f + 1 >= MIN_RUN) runs.push([f, g]);
    f = g + 1;
  }

  const alpha = 2 ** (formantSemitones / 12);
  const bands = d4c.bands;
  const envBuf = new Float64Array(bins);
  const apBuf = new Float64Array(bins);
  const tmp = new Float64Array(bins);
  const lp = new Float64Array(bins);
  const la = new Float64Array(bins);
  const re = new Float64Array(bins);
  const im = new Float64Array(bins);
  const one = new Float64Array(bands);
  const fade = Math.max(1, Math.round(((options.fadeMs ?? 6) * sr) / 1000));
  let analysisMs = performance.now() - t0, synthesisMs = 0, analysed = 0, pulses = 0;

  for (const [a, b] of runs) {
    const ta = performance.now();
    const count = b - a + 1;
    /* D4C on every second frame and the last, linearly interpolated (dB) between. */
    const coarse = new Float64Array(count * bands);
    for (let i = 0; i < count; i += 1) {
      if (i % 2 === 1 && i !== count - 1) continue;
      d4c.coarse(segment, (a + i) * hop, hz[a + i]!, one);
      coarse.set(one, i * bands);
    }
    for (let i = 1; i < count - 1; i += 2) for (let k = 0; k < bands; k += 1) coarse[i * bands + k] = 0.5 * (coarse[(i - 1) * bands + k]! + coarse[(i + 1) * bands + k]!);
    const run: VoicedRun = {
      a, b, f0: tz.slice(a, b + 1),
      hpr: new Float32Array(count * bins), hpi: new Float32Array(count * bins),
      har: new Float32Array(count * bins), hai: new Float32Array(count * bins)
    };
    for (let f = a; f <= b; f += 1) {
      cheapTrick.frame(segment, f * hop, hz[f]!, envBuf);
      if (alpha !== 1) warpEnvelope(envBuf, alpha, bins, tmp);
      aperiodicityBins(coarse.subarray((f - a) * bands, (f - a + 1) * bands), bands, sr, n, apBuf);
      for (let k = 0; k < bins; k += 1) {
        const ap2 = apBuf[k]! * apBuf[k]!;
        const e = envBuf[k]!;
        lp[k] = 0.5 * Math.log(e * (1 - ap2) + SAFEGUARD);
        la[k] = 0.5 * Math.log(e * ap2 + SAFEGUARD);
      }
      const o = (f - a) * bins;
      minPhase.run(lp, re, im);
      for (let k = 0; k < bins; k += 1) { run.hpr[o + k] = re[k]!; run.hpi[o + k] = im[k]!; }
      minPhase.run(la, re, im);
      for (let k = 0; k < bins; k += 1) { run.har[o + k] = re[k]!; run.hai[o + k] = im[k]!; }
    }
    analysed += count;
    const ts = performance.now();
    analysisMs += ts - ta;

    /* The run's span: frame a's half hop before to frame b's half hop after (to the segment's edge where it touches one). */
    const from = a === 0 ? 0 : Math.max(0, Math.round((a - 0.5) * H));
    const to = b === segmentFrames - 1 ? len : Math.min(len, Math.round((b + 0.5) * H));
    const span = to - from;
    /* Phase alignment: a probe from phase 0, its lag against the input, the pulse train shifted by it. */
    const probe = new Float64Array(Math.min(span, Math.round(PROBE_S * sr)));
    synth.run(run, H, from, from + probe.length, 0, probe, from);
    const lag = bestLag(segment, from, probe, sr / tz[a]!);
    const phase0 = ((((-tz[a]! * lag) / sr) % 1) + 1) % 1;
    const y = new Float64Array(span);
    pulses += synth.run(run, H, from, to, phase0, y, from);
    if (options.ownLevel !== true) followLevel(segment, from, y, Math.round(LEVEL_BOX_S * sr));
    /* Crossfades inside the run, none at the segment's edges. */
    const fadeIn = from > 0 ? Math.min(fade, span >> 1) : 0;
    const fadeOut = to < len ? Math.min(fade, span >> 1) : 0;
    for (let i = 0; i < span; i += 1) {
      let m = 1;
      if (i < fadeIn) m = 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / fadeIn);
      const left = span - 1 - i;
      if (left < fadeOut) m = Math.min(m, 0.5 - 0.5 * Math.cos((Math.PI * (left + 0.5)) / fadeOut));
      const s = from + i;
      out[s] = m === 1 ? y[i]! : segment[s]! * (1 - m) + y[i]! * m;
    }
    synthesisMs += performance.now() - ts;
  }

  const stats = options.stats;
  if (stats !== undefined) {
    stats.analysisMs = analysisMs;
    stats.synthesisMs = synthesisMs;
    stats.frames = analysed;
    stats.runs = runs.length;
    stats.pulses = pulses;
    stats.fftSize = n;
  }
  return out;
}) satisfies TierRenderer;
