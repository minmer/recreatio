/**
 * 2026-12-25 — LOUDNESS AND TRUE PEAK to ITU-R BS.1770-4 / EBU R128 (documentation/CANTORIUM.md §6.1, item 11):
 *
 *   K-weighting   the two stages of BS.1770 (the head's high shelf, then the RLB high-pass). At 48 kHz the coefficients of the
 *                 recommendation's table; at other rates the same analog prototypes through the bilinear transform
 *                 (f0 1681.97 Hz, G 4.0 dB, Q 0.7072; f0 38.14 Hz, Q 0.5003);
 *   integrated    400 ms blocks every 100 ms (75 % overlap), absolute gate −70 LUFS, relative gate −10 LU below the loudness of
 *                 the blocks above the absolute gate; channel weights 1 (mono and stereo);
 *   momentary /   the largest 400 ms and 3 s loudness; the loudness range (EBU Tech 3342: 3 s windows every 100 ms, gates −70 LUFS
 *   short-term    and −20 LU, 10th to 95th percentile);
 *   true peak     4× oversampling with a Kaiser-windowed sinc interpolator (16 taps per phase; phase 0 is the sample itself, so
 *                 the true peak is never below the sample peak). A crest lies within a sample of a local maximum of |x|, so only
 *                 the intervals next to local maxima that could reach the running maximum are looked at, first through a cubic
 *                 estimate (1.5 dB margin), then exactly. Exact for content up to ~13 kHz at 48 kHz; a signal whose crests are
 *                 made by content above that (rare in voices) can read a little low.
 *
 * Checked against EBU Tech 3341 test signals in `scripts/cantorium/mix.mjs`. Pure.
 */

import type { Biquad } from './filters';

/* -- K-weighting ------------------------------------------------------------------------------------------------------- */

/** The two K-weighting sections at `sr`. */
export function kWeighting(sr: number): readonly [Biquad, Biquad] {
  if (sr === 48000) {
    return [
      { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 },
      { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 }
    ];
  }
  /* Stage 1: the high shelf. */
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  const K = Math.tan((Math.PI * f0) / sr);
  const Vh = 10 ** (G / 20);
  const Vb = Vh ** 0.4996667741545416;
  const a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0
  };
  /* Stage 2: the RLB high-pass. */
  const f1 = 38.13547087602444, Q1 = 0.5003270373238773;
  const K1 = Math.tan((Math.PI * f1) / sr);
  const d = 1 + K1 / Q1 + K1 * K1;
  const hp: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K1 * K1 - 1)) / d, a2: (1 - K1 / Q1 + K1 * K1) / d };
  return [shelf, hp];
}

/**
 * The K-weighted energy of every 100 ms step of the channels, summed over channels (weight 1 each): `step[j]` = Σ_c Σ_i z². A
 * trailing part shorter than a step is left out (BS.1770 drops incomplete blocks).
 */
function stepEnergies(channels: readonly Float32Array[], sr: number): { readonly steps: Float64Array; readonly len: number } {
  const len = Math.round(sr * 0.1);
  const n = channels.reduce((m, c) => Math.max(m, c.length), 0);
  const count = Math.floor(n / len);
  const steps = new Float64Array(count);
  const [s1, s2] = kWeighting(sr);
  const b0 = s1.b0, b1 = s1.b1, b2 = s1.b2, a1 = s1.a1, a2 = s1.a2, c1 = s2.a1, c2 = s2.a2;
  const whole = count * len;
  let ch = 0;
  /* Two full-length channels at once: the two recursions are independent, so they run side by side (twice the speed). */
  for (; ch + 1 < channels.length; ch += 2) {
    const x = channels[ch]!, z = channels[ch + 1]!;
    if (x.length < whole || z.length < whole) break;
    let p1 = 0, p2 = 0, q1 = 0, q2 = 0, r1 = 0, r2 = 0, t1 = 0, t2 = 0;
    for (let j = 0, i = 0; j < count; j += 1) {
      let acc = 0;
      const end = (j + 1) * len;
      for (; i < end; i += 1) {
        const xi = x[i]!, zi = z[i]!;
        const u = b0 * xi + p1, v = b0 * zi + r1;
        p1 = b1 * xi - a1 * u + p2;
        r1 = b1 * zi - a1 * v + r2;
        p2 = b2 * xi - a2 * u;
        r2 = b2 * zi - a2 * v;
        const y = u + q1, w = v + t1;
        q1 = -2 * u - c1 * y + q2;
        t1 = -2 * v - c1 * w + t2;
        q2 = u - c2 * y;
        t2 = v - c2 * w;
        acc += y * y + w * w;
      }
      steps[j] = steps[j]! + acc;
      if (Math.abs(p1) < 1e-25) p1 = 0;
      if (Math.abs(p2) < 1e-25) p2 = 0;
      if (Math.abs(q1) < 1e-25) q1 = 0;
      if (Math.abs(q2) < 1e-25) q2 = 0;
      if (Math.abs(r1) < 1e-25) r1 = 0;
      if (Math.abs(r2) < 1e-25) r2 = 0;
      if (Math.abs(t1) < 1e-25) t1 = 0;
      if (Math.abs(t2) < 1e-25) t2 = 0;
    }
  }
  for (; ch < channels.length; ch += 1) {
    const x = channels[ch]!;
    let p1 = 0, p2 = 0, q1 = 0, q2 = 0;
    const limit = Math.min(x.length, whole);
    for (let j = 0, i = 0; j < count; j += 1) {
      let acc = 0;
      const end = Math.min(limit, (j + 1) * len);
      for (; i < end; i += 1) {
        const xi = x[i]!;
        const u = b0 * xi + p1;
        p1 = b1 * xi - a1 * u + p2;
        p2 = b2 * xi - a2 * u;
        const y = u + q1;
        q1 = -2 * u - c1 * y + q2;
        q2 = u - c2 * y;
        acc += y * y;
      }
      /* A channel shorter than the others is silent from its end: its filters ring out into the next steps. */
      if (end < (j + 1) * len) {
        for (let k = end; k < (j + 1) * len; k += 1) {
          const u = p1;
          p1 = -a1 * u + p2;
          p2 = -a2 * u;
          const y = u + q1;
          q1 = -2 * u - c1 * y + q2;
          q2 = u - c2 * y;
          acc += y * y;
        }
      }
      steps[j] = steps[j]! + acc;
      if (Math.abs(p1) < 1e-25) p1 = 0;
      if (Math.abs(p2) < 1e-25) p2 = 0;
      if (Math.abs(q1) < 1e-25) q1 = 0;
      if (Math.abs(q2) < 1e-25) q2 = 0;
    }
  }
  return { steps, len };
}

/** Mean-square loudness of windows of `w` steps every step (w = 4: 400 ms blocks; 30: 3 s). */
function windows(steps: Float64Array, len: number, w: number): Float64Array {
  const count = steps.length - w + 1;
  if (count <= 0) return new Float64Array(0);
  const out = new Float64Array(count);
  let acc = 0;
  for (let j = 0; j < w; j += 1) acc += steps[j]!;
  for (let j = 0; j < count; j += 1) {
    if (j > 0) acc += steps[j + w - 1]! - steps[j - 1]!;
    out[j] = Math.max(0, acc) / (w * len);
  }
  return out;
}

const lufsOf = (ms: number): number => (ms <= 0 ? -Infinity : -0.691 + 10 * Math.log10(ms));

/** Gated mean of block powers: blocks above the absolute gate, then above (that mean − `relative` LU). */
function gatedLufs(blocks: Float64Array, relative: number): number {
  const absGate = 10 ** ((-70 + 0.691) / 10);
  let sum = 0, count = 0;
  for (let j = 0; j < blocks.length; j += 1) if (blocks[j]! > absGate) { sum += blocks[j]!; count += 1; }
  if (count === 0) return -Infinity;
  const relGate = (sum / count) * 10 ** (-relative / 10);
  let s2 = 0, c2 = 0;
  for (let j = 0; j < blocks.length; j += 1) if (blocks[j]! > absGate && blocks[j]! > relGate) { s2 += blocks[j]!; c2 += 1; }
  return c2 === 0 ? -Infinity : lufsOf(s2 / c2);
}

export interface Loudness {
  /** Integrated loudness, LUFS (−∞ when everything is gated). */
  readonly integrated: number;
  /** Largest momentary (400 ms) loudness, LUFS. */
  readonly momentaryMax: number;
  /** Largest short-term (3 s) loudness, LUFS. */
  readonly shortTermMax: number;
  /** Loudness range (EBU Tech 3342), LU. */
  readonly range: number;
}

/** Integrated loudness of the channels (mono: one, stereo: two), LUFS. */
export function integratedLufs(channels: readonly Float32Array[], sr: number): number {
  const { steps, len } = stepEnergies(channels, sr);
  return gatedLufs(windows(steps, len, 4), 10);
}

/** Integrated loudness, the momentary and short-term maxima and the loudness range in one pass over the K-weighted signal. */
export function measureLoudness(channels: readonly Float32Array[], sr: number): Loudness {
  const { steps, len } = stepEnergies(channels, sr);
  const blocks = windows(steps, len, 4);
  const short = windows(steps, len, 30);
  let mMax = 0, sMax = 0;
  for (let j = 0; j < blocks.length; j += 1) mMax = Math.max(mMax, blocks[j]!);
  for (let j = 0; j < short.length; j += 1) sMax = Math.max(sMax, short[j]!);
  /* LRA: short-term values above −70 LUFS and above (their mean − 20 LU); 95th minus 10th percentile. */
  const absGate = 10 ** ((-70 + 0.691) / 10);
  let sum = 0, count = 0;
  for (let j = 0; j < short.length; j += 1) if (short[j]! > absGate) { sum += short[j]!; count += 1; }
  let range = 0;
  if (count > 0) {
    const rel = (sum / count) * 10 ** (-20 / 10);
    const kept: number[] = [];
    for (let j = 0; j < short.length; j += 1) if (short[j]! > absGate && short[j]! > rel) kept.push(lufsOf(short[j]!));
    kept.sort((a, b) => a - b);
    if (kept.length > 1) {
      const at = (p: number): number => kept[Math.min(kept.length - 1, Math.max(0, Math.round(p * (kept.length - 1))))]!;
      range = at(0.95) - at(0.1);
    }
  }
  return { integrated: gatedLufs(blocks, 10), momentaryMax: lufsOf(mMax), shortTermMax: lufsOf(sMax), range };
}

/* -- True peak --------------------------------------------------------------------------------------------------------- */

/** Taps per phase of the 4× interpolator; tap t of phase p weighs x[n − HALF + 1 + t] for the point n + p/4. */
const TAPS = 16;
const HALF = TAPS / 2;

function besselI0(x: number): number {
  let sum = 1, term = 1;
  for (let k = 1; k < 40; k += 1) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < 1e-14 * sum) break;
  }
  return sum;
}

/** The three fractional phases (1/4, 2/4, 3/4) of the interpolator, each normalised to unit gain at DC. */
function makeInterpolator(): readonly Float64Array[] {
  const beta = 6;
  const i0b = besselI0(beta);
  const phases: Float64Array[] = [];
  for (let p = 1; p < 4; p += 1) {
    const frac = p / 4;
    const h = new Float64Array(TAPS);
    let dc = 0;
    for (let t = 0; t < TAPS; t += 1) {
      /* Distance from the point n + frac to the sample n − HALF + 1 + t. */
      const d = t - (HALF - 1) - frac;
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
      const r = d / (HALF + 0.5);
      const w = Math.abs(r) >= 1 ? 0 : besselI0(beta * Math.sqrt(1 - r * r)) / i0b;
      h[t] = sinc * w;
      dc += h[t]!;
    }
    for (let t = 0; t < TAPS; t += 1) h[t] = h[t]! / dc;
    phases.push(h);
  }
  return phases;
}

const PHASES = makeInterpolator();

/** The largest |value| at the three points between sample n and n + 1 of `x` (samples outside `x` count as 0). */
function interSamplePeak(x: Float32Array, n: number): number {
  const from = n - HALF + 1;
  let best = 0;
  const inside = from >= 0 && from + TAPS <= x.length;
  for (let p = 0; p < 3; p += 1) {
    const h = PHASES[p]!;
    let acc = 0;
    if (inside) {
      for (let t = 0; t < TAPS; t += 1) acc += h[t]! * x[from + t]!;
    } else {
      for (let t = 0; t < TAPS; t += 1) {
        const i = from + t;
        if (i >= 0 && i < x.length) acc += h[t]! * x[i]!;
      }
    }
    const a = Math.abs(acc);
    if (a > best) best = a;
  }
  return best;
}

/** A crest of a bandlimited signal sits within one sample of a local maximum of |x| and at most 6 dB above it (sines ≤ fs/3). */
const CREST = 2;
/** The cubic screen reads at most this low against the exact interpolator (content ≤ ~13 kHz at 48 kHz). */
const SCREEN = 10 ** (-1.5 / 20);

/** The largest |value| of the 4-point (cubic Lagrange) estimates at the three points between n and n + 1. */
function cubicPeak(x: Float32Array, n: number): number {
  const a = n > 0 ? x[n - 1]! : 0, b = x[n]!, c = n + 1 < x.length ? x[n + 1]! : 0, d = n + 2 < x.length ? x[n + 2]! : 0;
  const q1 = Math.abs(-0.0546875 * a + 0.8203125 * b + 0.2734375 * c - 0.0390625 * d);
  const q2 = Math.abs(-0.0625 * a + 0.5625 * b + 0.5625 * c - 0.0625 * d);
  const q3 = Math.abs(-0.0390625 * a + 0.2734375 * b + 0.8203125 * c - 0.0546875 * d);
  return q1 > q2 ? (q1 > q3 ? q1 : q3) : q2 > q3 ? q2 : q3;
}

/**
 * Visit the points between samples of `x` that may reach the level `level()` (read again after every visit, so a running
 * maximum can raise it): the two intervals next to every local maximum of |x| above level / 2 are screened with a cubic
 * estimate, and those within 1.5 dB of the level are interpolated exactly; `visit(m, peak)` gets interval m (between samples
 * m and m + 1) and its exact peak. On a dense mix this interpolates well under one interval in a hundred.
 */
export function scanInterSample(x: Float32Array, level: () => number, visit: (m: number, peak: number) => void): void {
  const n = x.length;
  let done = -1;
  for (let i = 0; i < n; i += 1) {
    const v = x[i]!;
    const a = v < 0 ? -v : v;
    const lvl = level();
    if (a * CREST <= lvl) continue;
    const prev = i > 0 ? Math.abs(x[i - 1]!) : 0, next = i + 1 < n ? Math.abs(x[i + 1]!) : 0;
    if (a < prev || a < next) continue;
    for (let m = Math.max(i - 1, done + 1); m <= i && m + 1 < n; m += 1) {
      done = m;
      if (cubicPeak(x, m) < lvl * SCREEN) continue;
      visit(m, interSamplePeak(x, m));
    }
  }
}

/**
 * The true peak of the channels, linear (4× oversampled; never below the sample peak). `exhaustive` evaluates the interpolator
 * between every two samples instead of only near the local maxima that can matter: the reference the screened scan is checked
 * against (about ten times slower).
 */
export function truePeak(channels: readonly Float32Array[], exhaustive = false): number {
  let best = 0;
  for (const x of channels) for (let i = 0; i < x.length; i += 1) { const a = Math.abs(x[i]!); if (a > best) best = a; }
  if (exhaustive) {
    for (const x of channels) for (let m = 0; m + 1 < x.length; m += 1) { const p = interSamplePeak(x, m); if (p > best) best = p; }
    return best;
  }
  for (const x of channels) scanInterSample(x, () => best, (_, p) => { if (p > best) best = p; });
  return best;
}

/** The true peak in dBTP. */
export function truePeakDb(channels: readonly Float32Array[]): number {
  const p = truePeak(channels);
  return p <= 0 ? -Infinity : 20 * Math.log10(p);
}
