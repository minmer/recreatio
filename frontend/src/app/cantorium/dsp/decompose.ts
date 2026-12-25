/**
 * 2026-12-25 — TAKING A NOTE'S PITCH CURVE APART (documentation/CANTORIUM.md §2.4), the heart of natural correction:
 *
 *   center      the perceived pitch: the mean over whole vibrato cycles of the stable part (no vibrato: its median);
 *   drift       the slow wandering below 3 Hz (zero-phase 4th-order low-pass), around the center;
 *   vibrato     the 3–10 Hz band: rate (autocorrelation), extent (√2·RMS), regularity, onset;
 *   fine        what is above 10 Hz — left alone, it is life;
 *   transitions scoop, fall, glide, preparation and overshoot at the two ends, from the drift curve.
 *
 * `decompose` gives the summary per note (`NoteShape`); `noteComponents` gives the curves themselves, which the renderer scales
 * (`render/curve.ts`): a correction adds an offset or scales a component, it never replaces the curve. Pure.
 */

import type { F0Track, Features, NoteShape, SungNote, Transition, Vibrato } from './types';

/* -- Zero-phase filters ------------------------------------------------------------------------------------------------- */

interface Biquad { readonly b0: number; readonly b1: number; readonly b2: number; readonly a1: number; readonly a2: number }

/** The two sections of a 4th-order Butterworth low-pass at `fc` for a signal sampled at `rate`. */
function butter4(fc: number, rate: number): Biquad[] {
  const k = Math.tan((Math.PI * Math.min(fc, rate * 0.45)) / rate);
  return [1.8477591, 0.7653669].map((q2) => {
    /* q2 = 1/Q of the two pole pairs of a 4th-order Butterworth: 2·cos(π/8), 2·cos(3π/8). */
    const norm = 1 / (1 + q2 * k + k * k);
    const b0 = k * k * norm;
    return { b0, b1: 2 * b0, b2: b0, a1: 2 * (k * k - 1) * norm, a2: (1 - q2 * k + k * k) * norm };
  });
}

function runBiquad(x: Float64Array, f: Biquad): void {
  let x1 = x[0]!, x2 = x[0]!, y1 = x[0]!, y2 = x[0]!;
  for (let i = 0; i < x.length; i += 1) {
    const x0 = x[i]!;
    const y = f.b0 * x0 + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y;
    x[i] = y;
  }
}

/**
 * Zero-phase low-pass of a frame curve (forward and backward through a 4th-order Butterworth), padded at both ends with the
 * mirrored curve so a short note keeps its ends. `rate` = frames per second.
 */
export function zeroPhaseLowpass(x: ArrayLike<number>, fc: number, rate: number): Float64Array {
  const n = x.length;
  if (n === 0) return new Float64Array(0);
  const pad = Math.min(n - 1, Math.round(rate * 0.4));
  const y = new Float64Array(n + 2 * pad);
  for (let i = 0; i < pad; i += 1) y[i] = 2 * x[0]! - x[pad - i]!;
  for (let i = 0; i < n; i += 1) y[pad + i] = x[i]!;
  for (let i = 0; i < pad; i += 1) y[pad + n + i] = 2 * x[n - 1]! - x[n - 2 - i]!;
  const sections = butter4(fc, rate);
  for (const f of sections) runBiquad(y, f);
  y.reverse();
  for (const f of sections) runBiquad(y, f);
  y.reverse();
  return y.slice(pad, pad + n);
}

/* -- The curve of one note -------------------------------------------------------------------------------------------- */

/** The curves of one note, frame by frame from `from` (frame index of the take) — what the renderer scales. */
export interface NoteComponents {
  readonly from: number;
  readonly to: number;
  readonly center: number;
  /** The measured pitch with short gaps filled (cents). */
  readonly raw: Float64Array;
  /** Slow part (< 3 Hz) minus the center. */
  readonly drift: Float64Array;
  /** The 3–10 Hz band (vibrato), its envelope and unwrapped phase. */
  readonly vib: Float64Array;
  readonly vibAmp: Float64Array;
  readonly vibPhase: Float64Array;
  /** Above 10 Hz. */
  readonly fine: Float64Array;
  /** What the transitions add (scoop, glide, overshoot, preparation, fall): raw − center − drift outside the stable part, 0 inside. */
  readonly trans: Float64Array;
  /** 1 where the curve belongs to a transition (into or out of the note), 0 in the stable part. */
  readonly inTransition: Float32Array;
}

/** Frames of a note: from its vowel onset to its end (the consonant before the vowel is not pitched). */
const framesOf = (track: F0Track, note: SungNote): [number, number] => {
  const from = Math.max(0, Math.round(note.start / track.hop));
  const to = Math.min(track.cents.length, Math.max(from + 1, Math.round(note.end / track.hop)));
  return [from, to];
};

/** The note's pitch with gaps up to 40 ms filled linearly; longer gaps and the ends are held at the nearest value. `null`: no pitch at all. */
function filled(track: F0Track, from: number, to: number): Float64Array | null {
  const n = to - from;
  const out = new Float64Array(n).fill(NaN);
  let any = false;
  for (let i = 0; i < n; i += 1) {
    const c = track.cents[from + i]!;
    if (!Number.isNaN(c) && track.voiced[from + i]! >= 0.35) { out[i] = c; any = true; }
  }
  if (!any) return null;
  let last = -1;
  for (let i = 0; i < n; i += 1) {
    if (Number.isNaN(out[i]!)) continue;
    if (last >= 0 && i - last > 1) for (let k = last + 1; k < i; k += 1) out[k] = out[last]! + ((out[i]! - out[last]!) * (k - last)) / (i - last);
    if (last < 0) for (let k = 0; k < i; k += 1) out[k] = out[i]!;
    last = i;
  }
  for (let k = last + 1; k < n; k += 1) out[k] = out[last]!;
  return out;
}

/** The analytic signal of a short curve (FFT Hilbert transform): envelope and unwrapped phase. */
function analytic(v: Float64Array): { amp: Float64Array; phase: Float64Array } {
  const n0 = v.length;
  let n = 1;
  while (n < n0 * 2) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(v);
  fftLocal(re, im, false);
  for (let k = 1; k < n / 2; k += 1) { re[k] = re[k]! * 2; im[k] = im[k]! * 2; }
  for (let k = n / 2 + 1; k < n; k += 1) { re[k] = 0; im[k] = 0; }
  fftLocal(re, im, true);
  const amp = new Float64Array(n0), phase = new Float64Array(n0);
  let prev = 0, turn = 0;
  for (let i = 0; i < n0; i += 1) {
    amp[i] = Math.hypot(re[i]!, im[i]!);
    let p = Math.atan2(im[i]!, re[i]!);
    if (i > 0) {
      const d = p - prev;
      if (d > Math.PI) turn -= 2 * Math.PI; else if (d < -Math.PI) turn += 2 * Math.PI;
    }
    prev = p;
    p += turn;
    phase[i] = p;
  }
  return { amp, phase };
}

/* A small local FFT (the curves are short; `fft.ts` would do as well, this keeps the module free of size checks). */
function fftLocal(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]!; re[i] = re[j]!; re[j] = t; t = im[i]!; im[i] = im[j]!; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const a = i + k, b = a + len / 2;
        const xr = re[b]! * cr - im[b]! * ci, xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a] = re[a]! + xr; im[a] = im[a]! + xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i += 1) { re[i] = re[i]! / n; im[i] = im[i]! / n; }
}

/** Rate (Hz) and regularity of a band-passed curve by autocorrelation over lags of 1/9 … 1/3.5 s. */
function rateOf(v: Float64Array, a: number, b: number, fps: number): { rate: number; regularity: number } {
  const n = b - a;
  if (n < fps * 0.35) return { rate: 0, regularity: 0 };
  let e0 = 0;
  for (let i = a; i < b; i += 1) e0 += v[i]! * v[i]!;
  if (e0 <= 0) return { rate: 0, regularity: 0 };
  const lo = Math.max(2, Math.floor(fps / 9)), hi = Math.min(n - 2, Math.ceil(fps / 3.5));
  let bestLag = 0, best = -Infinity;
  const r = new Float64Array(hi + 2);
  for (let lag = lo - 1; lag <= hi + 1; lag += 1) {
    let s = 0, ea = 0, eb = 0;
    for (let i = a; i + lag < b; i += 1) { s += v[i]! * v[i + lag]!; ea += v[i]! * v[i]!; eb += v[i + lag]! * v[i + lag]!; }
    r[lag] = ea > 0 && eb > 0 ? s / Math.sqrt(ea * eb) : 0;
  }
  for (let lag = lo; lag <= hi; lag += 1) if (r[lag]! > best && r[lag]! >= r[lag - 1]! && r[lag]! >= r[lag + 1]!) { best = r[lag]!; bestLag = lag; }
  if (bestLag === 0) return { rate: 0, regularity: 0 };
  /* Parabolic refinement of the lag. */
  const y0 = r[bestLag - 1]!, y1 = r[bestLag]!, y2 = r[bestLag + 1]!;
  const den = y0 - 2 * y1 + y2;
  const lag = bestLag + (den === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)));
  return { rate: fps / lag, regularity: Math.max(0, Math.min(1, best)) };
}

/** A running median over `w` frames (odd) — vibrato-free and without the ringing of a filter at a note change. */
function runningMedian(x: Float64Array, w: number): Float64Array {
  const n = x.length, half = Math.floor(w / 2), out = new Float64Array(n), buf: number[] = [];
  for (let i = 0; i < n; i += 1) {
    buf.length = 0;
    for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k += 1) buf.push(x[k]!);
    buf.sort((p, q) => p - q);
    out[i] = buf[Math.floor(buf.length / 2)]!;
  }
  return out;
}

/**
 * The components of one note; `null` when the note has no pitch at all (unvoiced, VP). The stable part is found first (where a
 * running median stays within 30 cents of the note's middle); only it is filtered, so a scoop or glide never rings into the drift.
 * In the transitions the drift is held at its edge value, vibrato and fine are 0, and the rest is `trans`.
 */
export function noteComponents(track: F0Track, note: SungNote): NoteComponents | null {
  const [from, to] = framesOf(track, note);
  const raw = filled(track, from, to);
  if (raw === null) return null;
  const fps = 1 / track.hop;
  const n = raw.length;
  const rough = runningMedian(raw, Math.max(3, Math.round(fps * 0.2) | 1));
  const s0 = Math.max(0, Math.min(n - 1, Math.round(note.stable[0] / track.hop) - from));
  const s1 = Math.max(s0 + 1, Math.min(n, Math.round(note.stable[1] / track.hop) - from));
  const mid = [...rough.slice(s0 + Math.floor((s1 - s0) * 0.2), s0 + Math.ceil((s1 - s0) * 0.8))].sort((x, y) => x - y);
  const median = mid.length === 0 ? rough[Math.floor(n / 2)]! : mid[Math.floor(mid.length / 2)]!;
  /* The into-transition ends where the curve first reaches the note's middle (plus 30 ms); the out-transition starts where it last
     leaves it. A note that starts or ends near its middle has none. */
  const guard = Math.round(fps * 0.03);
  let a = 0;
  if (Math.abs(raw[0]! - median) > 25) {
    const side = Math.sign(raw[0]! - median);
    while (a < n - 1 && Math.sign(raw[a]! - median) === side) a += 1;
    a = Math.min(n - 1, a + guard);
  }
  let b = n;
  if (Math.abs(raw[n - 1]! - median) > 25) {
    const side = Math.sign(raw[n - 1]! - median);
    while (b > a + 1 && Math.sign(raw[b - 1]! - median) === side) b -= 1;
    b = Math.max(a + 1, b - guard);
  }
  /* A transition is short: what lasts longer (a slow sag, a long approach) is drift. */
  a = Math.min(a, Math.round(fps * 0.3));
  b = Math.max(b, n - Math.round(fps * 0.2));
  if (b - a < Math.max(8, n * 0.25)) { a = 0; b = n; }

  const seg = raw.slice(a, b);
  const slowSeg = zeroPhaseLowpass(seg, 3, fps);
  const s10Seg = zeroPhaseLowpass(seg, 10, fps);
  const vibSeg = new Float64Array(seg.length);
  for (let i = 0; i < seg.length; i += 1) vibSeg[i] = s10Seg[i]! - slowSeg[i]!;

  /* Center: whole vibrato cycles of the stable part (upward zero crossings of the band), else the median of the raw curve. */
  const ups: number[] = [];
  for (let i = 1; i < vibSeg.length; i += 1) if (vibSeg[i - 1]! < 0 && vibSeg[i]! >= 0) ups.push(i);
  let center = median;
  if (ups.length >= 3) {
    let s = 0;
    for (let i = ups[0]!; i < ups[ups.length - 1]!; i += 1) s += seg[i]!;
    center = s / (ups[ups.length - 1]! - ups[0]!);
  } else {
    const sorted = [...seg].sort((x, y) => x - y);
    center = sorted[Math.floor(sorted.length / 2)]!;
  }

  const drift = new Float64Array(n), vib = new Float64Array(n), fine = new Float64Array(n), trans = new Float64Array(n);
  const inTransition = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    if (i < a || i >= b) {
      drift[i] = slowSeg[i < a ? 0 : slowSeg.length - 1]! - center;
      trans[i] = raw[i]! - center - drift[i]!;
      inTransition[i] = 1;
      continue;
    }
    drift[i] = slowSeg[i - a]! - center;
    vib[i] = vibSeg[i - a]!;
    fine[i] = seg[i - a]! - s10Seg[i - a]!;
  }
  const { amp, phase } = analytic(vib);
  return { from, to, center, raw, drift, vib, vibAmp: amp, vibPhase: phase, fine, trans, inTransition };
}

/** Summary of one note from its components. */
function shapeOf(id: string, comp: NoteComponents, track: F0Track, features: Features | null, prev: SungNote | null, next: SungNote | null, note: SungNote): NoteShape {
  const fps = 1 / track.hop;
  const n = comp.raw.length;
  let a = 0;
  while (a < n && comp.inTransition[a] === 1) a += 1;
  let b = n;
  while (b > a && comp.inTransition[b - 1] === 1) b -= 1;
  if (b <= a) { a = 0; b = n; }

  let lo = Infinity, hi = -Infinity;
  /* The range inside the stable part, 10 % off each end (the filter's edges and the release are not wandering). */
  const da = a + Math.floor((b - a) * 0.1), db = b - Math.floor((b - a) * 0.1);
  for (let i = da; i < db; i += 1) { lo = Math.min(lo, comp.drift[i]!); hi = Math.max(hi, comp.drift[i]!); }
  const driftRange = Number.isFinite(hi - lo) ? hi - lo : 0;
  const tailFrom = a + Math.floor((b - a) * 0.85);
  let tail = 0, tn = 0, mid = 0, mn = 0;
  for (let i = tailFrom; i < b; i += 1) { tail += comp.drift[i]!; tn += 1; }
  for (let i = a + Math.floor((b - a) * 0.3); i < a + Math.floor((b - a) * 0.7); i += 1) { mid += comp.drift[i]!; mn += 1; }
  const sag = tn > 0 && mn > 0 ? tail / tn - mid / mn : 0;

  let vibrato: Vibrato | null = null;
  const { rate, regularity } = rateOf(comp.vib, a, b, fps);
  /* Extent: the median envelope of the band where it is established (at least half its largest), so a fade-in does not lower it. */
  let top = 0;
  for (let i = a; i < b; i += 1) top = Math.max(top, comp.vibAmp[i]!);
  const held: number[] = [];
  for (let i = a; i < b; i += 1) if (comp.vibAmp[i]! >= top * 0.5) held.push(comp.vibAmp[i]!);
  held.sort((x, y) => x - y);
  const extent = held.length === 0 ? 0 : held[Math.floor(held.length / 2)]!;
  if (rate >= 3.5 && rate <= 9.5 && extent >= 8 && regularity >= 0.35) {
    /* Onset: where the envelope first reaches half of the steady extent. */
    let onset = 0;
    for (let i = 0; i < n; i += 1) if (comp.vibAmp[i]! >= extent * 0.5) { onset = i / fps; break; }
    vibrato = { rate, extent, regularity, onset };
  }

  let fineE = 0;
  for (let i = a; i < b; i += 1) fineE += comp.fine[i]! * comp.fine[i]!;
  const fineRms = b > a ? Math.sqrt(fineE / (b - a)) : 0;

  const legatoIn = prev !== null && note.start - prev.end < 0.06;
  const legatoOut = next !== null && next.start - note.end < 0.06;
  const startT = note.start, endT = note.end;
  /* Into: from the previous note (glide, overshoot past the target after reaching it) or alone (scoop from below, glide from above). */
  const startDev = comp.raw[0]! - comp.center;
  let into: Transition = { kind: 'none', start: startT, end: startT + a / fps, depth: 0 };
  if (legatoIn) {
    const dir = startDev === 0 ? 1 : -Math.sign(startDev);
    let over = 0;
    const reach = Math.min(b, a + Math.round(fps * 0.15));
    for (let i = Math.max(0, a - 2); i < reach; i += 1) over = Math.max(over, (comp.drift[i]! + comp.trans[i]!) * dir);
    if (over >= 10) into = { kind: 'overshoot', start: startT, end: startT + reach / fps, depth: over * dir };
    else if (Math.abs(startDev) >= 12) into = { ...into, kind: 'glide', depth: startDev };
  } else if (startDev <= -12) into = { ...into, kind: 'scoop', depth: startDev };
  else if (startDev >= 12) into = { ...into, kind: 'glide', depth: startDev };
  /* Out: towards the next note (glide, with a preparation dip against it) or alone (fall, rise). */
  const endDev = comp.raw[n - 1]! - comp.center;
  let out: Transition = { kind: 'none', start: startT + b / fps, end: endT, depth: 0 };
  if (legatoOut) {
    const dir = endDev === 0 ? 1 : Math.sign(endDev);
    let dip = 0;
    for (let i = Math.max(a, b - Math.round(fps * 0.12)); i < n; i += 1) dip = Math.min(dip, (comp.drift[i]! + comp.trans[i]!) * dir);
    if (dip <= -10) out = { ...out, kind: 'preparation', depth: dip * dir };
    else if (Math.abs(endDev) >= 12) out = { ...out, kind: 'glide', depth: endDev };
  } else if (endDev <= -12) out = { ...out, kind: 'fall', depth: endDev };
  else if (endDev >= 12) out = { ...out, kind: 'glide', depth: endDev };

  let levelDb = -120;
  if (features !== null) {
    let s = 0, c = 0;
    for (let i = comp.from; i < comp.to && i < features.rmsDb.length; i += 1) { s += 10 ** (features.rmsDb[i]! / 10); c += 1; }
    if (c > 0 && s > 0) levelDb = 10 * Math.log10(s / c);
  }
  return { id, center: comp.center, driftRange, sag, vibrato, fineRms, into, out, levelDb };
}

/** Every note of a take taken apart, in the order of `notes`. A note without pitch gets a flat shape at NaN center. */
export function decompose(track: F0Track, features: Features | null, notes: readonly SungNote[]): NoteShape[] {
  return notes.map((note, i) => {
    const prev = i > 0 ? notes[i - 1]! : null;
    const next = i + 1 < notes.length ? notes[i + 1]! : null;
    const comp = noteComponents(track, note);
    if (comp === null) {
      const none: Transition = { kind: 'none', start: note.start, end: note.start, depth: 0 };
      return { id: note.id, center: NaN, driftRange: 0, sag: 0, vibrato: null, fineRms: 0, into: none, out: { ...none, start: note.end, end: note.end }, levelDb: -120 };
    }
    return shapeOf(note.id, comp, track, features, prev, next, note);
  });
}
