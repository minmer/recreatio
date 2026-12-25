/**
 * 2026-12-25 — BIQUAD FILTERS for the Cantorium's mix chain (documentation/CANTORIUM.md §6): the second-order sections of Robert
 * Bristow-Johnson's "Audio EQ Cookbook" (low/high-pass, band-pass, peak, low/high shelf), Butterworth high-passes of order 2 and 4
 * (the high-pass by role), and the one-pole time constants every detector uses. Sections run in transposed direct form II with
 * double-precision state; tiny states are flushed to zero so long digital silence never falls into slow denormals. Pure.
 */

type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'peak' | 'lowshelf' | 'highshelf';

/** A normalised second-order section: y = b0·x + b1·x[−1] + b2·x[−2] − a1·y[−1] − a2·y[−2]. */
export interface Biquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

/**
 * The cookbook section of `type` at `hz` (clamped below Nyquist). `q` is the section's Q (for the shelves the cookbook's Q form of
 * the slope; 1/√2 is the classic shelf); `db` is the gain of peak and shelf sections. The band-pass has 0 dB at its center.
 */
export function biquad(type: FilterType, hz: number, sr: number, q = Math.SQRT1_2, db = 0): Biquad {
  const f = Math.min(Math.max(hz, 1), sr * 0.49);
  const w0 = (2 * Math.PI * f) / sr;
  const cw = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.max(q, 1e-3));
  const A = 10 ** (db / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (type) {
    case 'lowpass':
      b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
      break;
    case 'highpass':
      b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
      break;
    case 'bandpass':
      b0 = alpha; b1 = 0; b2 = -alpha;
      a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
      break;
    case 'peak':
      b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
      break;
    case 'lowshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cw + s); b1 = 2 * A * ((A - 1) - (A + 1) * cw); b2 = A * ((A + 1) - (A - 1) * cw - s);
      a0 = (A + 1) + (A - 1) * cw + s; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - s;
      break;
    }
    case 'highshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cw + s); b1 = -2 * A * ((A - 1) + (A + 1) * cw); b2 = A * ((A + 1) + (A - 1) * cw - s);
      a0 = (A + 1) - (A - 1) * cw + s; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - s;
      break;
    }
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/** The Q of the pole pairs of an even-order Butterworth filter (order 2: 1/√2; order 4: 0.5412, 1.3066). */
function butterworthQs(order: 2 | 4): readonly number[] {
  if (order === 2) return [Math.SQRT1_2];
  return [1 / (2 * Math.cos(Math.PI / 8)), 1 / (2 * Math.cos((3 * Math.PI) / 8))];
}

/** A Butterworth high-pass (order 2 = 12 dB/oct, 4 = 24 dB/oct) as sections. */
export function highpassSections(hz: number, sr: number, order: 2 | 4 = 4): Biquad[] {
  return butterworthQs(order).map((q) => biquad('highpass', hz, sr, q));
}

/** A Butterworth low-pass as sections. */
export function lowpassSections(hz: number, sr: number, order: 2 | 4 = 4): Biquad[] {
  return butterworthQs(order).map((q) => biquad('lowpass', hz, sr, q));
}

const FLUSH = 1e-25;

/** Run one section over `x` into `out` (may be `x` itself: in place). Returns `out`. */
export function runBiquad(x: Float32Array, f: Biquad, out: Float32Array = x): Float32Array {
  const { b0, b1, b2, a1, a2 } = f;
  let z1 = 0, z2 = 0;
  const n = x.length;
  for (let start = 0; start < n; start += 1024) {
    const end = Math.min(n, start + 1024);
    for (let i = start; i < end; i += 1) {
      const xi = x[i]!;
      const y = b0 * xi + z1;
      z1 = b1 * xi - a1 * y + z2;
      z2 = b2 * xi - a2 * y;
      out[i] = y;
    }
    if (z1 < FLUSH && z1 > -FLUSH) z1 = 0;
    if (z2 < FLUSH && z2 > -FLUSH) z2 = 0;
  }
  return out;
}

/**
 * Run two sections in one pass (a 4th-order filter): the two recursions interleave, which is faster than two passes and keeps
 * one memory sweep. `out` may be `x`.
 */
function runPair(x: Float32Array, f: Biquad, g: Biquad, out: Float32Array = x): Float32Array {
  const fb0 = f.b0, fb1 = f.b1, fb2 = f.b2, fa1 = f.a1, fa2 = f.a2;
  const gb0 = g.b0, gb1 = g.b1, gb2 = g.b2, ga1 = g.a1, ga2 = g.a2;
  let p1 = 0, p2 = 0, q1 = 0, q2 = 0;
  const n = x.length;
  for (let start = 0; start < n; start += 1024) {
    const end = Math.min(n, start + 1024);
    for (let i = start; i < end; i += 1) {
      const xi = x[i]!;
      const u = fb0 * xi + p1;
      p1 = fb1 * xi - fa1 * u + p2;
      p2 = fb2 * xi - fa2 * u;
      const y = gb0 * u + q1;
      q1 = gb1 * u - ga1 * y + q2;
      q2 = gb2 * u - ga2 * y;
      out[i] = y;
    }
    if (p1 < FLUSH && p1 > -FLUSH) p1 = 0;
    if (p2 < FLUSH && p2 > -FLUSH) p2 = 0;
    if (q1 < FLUSH && q1 > -FLUSH) q1 = 0;
    if (q2 < FLUSH && q2 > -FLUSH) q2 = 0;
  }
  return out;
}

/** `runPair` from the last sample to the first (the time-reversed pass of a zero-phase filter). In place. */
function runPairBackward(x: Float32Array, f: Biquad, g: Biquad): void {
  const fb0 = f.b0, fb1 = f.b1, fb2 = f.b2, fa1 = f.a1, fa2 = f.a2;
  const gb0 = g.b0, gb1 = g.b1, gb2 = g.b2, ga1 = g.a1, ga2 = g.a2;
  let p1 = 0, p2 = 0, q1 = 0, q2 = 0;
  for (let start = x.length - 1; start >= 0; start -= 1024) {
    const end = Math.max(-1, start - 1024);
    for (let i = start; i > end; i -= 1) {
      const xi = x[i]!;
      const u = fb0 * xi + p1;
      p1 = fb1 * xi - fa1 * u + p2;
      p2 = fb2 * xi - fa2 * u;
      const y = gb0 * u + q1;
      q1 = gb1 * u - ga1 * y + q2;
      q2 = gb2 * u - ga2 * y;
      x[i] = y;
    }
    if (p1 < FLUSH && p1 > -FLUSH) p1 = 0;
    if (p2 < FLUSH && p2 > -FLUSH) p2 = 0;
    if (q1 < FLUSH && q1 > -FLUSH) q1 = 0;
    if (q2 < FLUSH && q2 > -FLUSH) q2 = 0;
  }
}

/**
 * A pair of sections run forwards, then backwards (Gustafsson's forward–backward filtering): no phase shift at all and the
 * magnitude squared, |H|². Used where a band is subtracted from the signal it came from. `out` may be `x`.
 */
export function runZeroPhase(x: Float32Array, f: Biquad, g: Biquad, out: Float32Array = x): Float32Array {
  runPair(x, f, g, out);
  runPairBackward(out, f, g);
  return out;
}

/** Run a cascade of sections (pairs in one pass each). `out` may be `x`; with no sections `x` is copied into `out`. */
export function runSections(x: Float32Array, sections: readonly Biquad[], out: Float32Array = x): Float32Array {
  if (sections.length === 0) {
    if (out !== x) out.set(x);
    return out;
  }
  let src = x;
  let i = 0;
  while (i < sections.length) {
    if (i + 1 < sections.length) { runPair(src, sections[i]!, sections[i + 1]!, out); i += 2; }
    else { runBiquad(src, sections[i]!, out); i += 1; }
    src = out;
  }
  return out;
}

/** The magnitude response of a section at `hz`, dB (for tests and the EQ curve). */
export function responseDb(f: Biquad, hz: number, sr: number): number {
  const w = (2 * Math.PI * hz) / sr;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = f.b0 + f.b1 * c1 + f.b2 * c2, ni = -(f.b1 * s1 + f.b2 * s2);
  const dr = 1 + f.a1 * c1 + f.a2 * c2, di = -(f.a1 * s1 + f.a2 * s2);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
}

/** The coefficient of a one-pole smoother with time constant `ms` at `rate` updates per second: y += (1 − c)·(x − y). */
export const poleOf = (ms: number, rate: number): number => (ms <= 0 ? 0 : Math.exp(-1000 / (ms * rate)));

