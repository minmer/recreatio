/**
 * 2026-12-25 — THE REVERB SEND: procedurally generated impulse responses and FFT convolution (documentation/CANTORIUM.md §6.1,
 * item 10). No recorded impulse response is bundled, so no IR licence question arises: every IR is made here, from a seed.
 *
 * `makeIr(kind, sr, seconds, seed)` builds a stereo IR as a real room would sound in outline:
 *
 *   early reflections  room and hall: a dozen discrete reflections (4–35 ms in a room, 12–80 ms in a hall), thinning in level
 *                      with distance, at slightly different times and signs in the two ears, softened by a wall low-pass;
 *                      the plate has none (a plate is dense from the first millisecond);
 *   late tail          Gaussian noise shaped frame by frame in the frequency domain (STFT synthesis, 21 ms Hann frames at 75 %
 *                      overlap): every bin decays exponentially with its own RT60 (interpolated in log frequency between
 *                      anchors per kind — highs die sooner in rooms and halls, a plate stays bright), fades in after the early
 *                      part, and is cut below ~120 Hz (vocal reverbs are never muddy). The ears get independent noise, blended
 *                      toward each other below ~300 Hz (low frequencies are coherent in real rooms);
 *   level              normalised so that left and right energy sum to 1: a send at 0 dB returns as much power as it sent.
 *
 *   kind    RT60 125 Hz / 500 Hz / 2 kHz / 8 kHz / 16 kHz      early part     default length
 *   room    0.8 / 0.7 / 0.6 / 0.35 / 0.2 s                    4–35 ms, 35 %  1.0 s
 *   plate   1.3 / 1.8 / 1.9 / 1.6 / 1.0 s                     none           2.0 s
 *   hall    2.6 / 2.3 / 2.0 / 1.1 / 0.5 s                     12–80 ms, 20 % 2.8 s
 *
 * The convolution is overlap-add with one FFT block as long as the IR fits: two input blocks share one complex forward FFT and
 * each ear needs one inverse (1.5 FFTs per block), with the spectra kept in bit-reversed order (`fft4.ts`), so neither end
 * pays a permutation. IRs and their spectra are cached. Pure.
 */

import { fftScrambled, ifftScrambled, fft4 } from './fft4';

/** mulberry32: a small seeded generator, so the same seed always makes the same room. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type IrKind = 'room' | 'plate' | 'hall';

interface StereoIr {
  readonly kind: IrKind;
  readonly sr: number;
  readonly left: Float32Array;
  readonly right: Float32Array;
}

interface IrDesign {
  readonly rt: readonly (readonly [number, number])[];
  readonly early: { readonly count: number; readonly from: number; readonly to: number; readonly share: number } | null;
  readonly tailStart: number;
  readonly fadeIn: number;
  readonly lowCut: number;
  readonly seconds: number;
}

const DESIGNS: Readonly<Record<IrKind, IrDesign>> = {
  room: { rt: [[125, 0.8], [500, 0.7], [2000, 0.6], [8000, 0.35], [16000, 0.2]], early: { count: 14, from: 0.004, to: 0.035, share: 0.35 }, tailStart: 0.006, fadeIn: 0.014, lowCut: 120, seconds: 1.0 },
  plate: { rt: [[125, 1.3], [500, 1.8], [2000, 1.9], [8000, 1.6], [16000, 1.0]], early: null, tailStart: 0, fadeIn: 0.002, lowCut: 160, seconds: 2.0 },
  hall: { rt: [[125, 2.6], [500, 2.3], [2000, 2.0], [8000, 1.1], [16000, 0.5]], early: { count: 12, from: 0.012, to: 0.08, share: 0.2 }, tailStart: 0.018, fadeIn: 0.04, lowCut: 100, seconds: 2.8 }
};

/** RT60 at `hz` for a design: linear in log frequency between its anchors, held beyond them. */
function rtAt(d: IrDesign, hz: number): number {
  const pts = d.rt;
  if (hz <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i += 1) {
    const [f1, r1] = pts[i]!;
    if (hz <= f1) {
      const [f0, r0] = pts[i - 1]!;
      const t = Math.log(hz / f0) / Math.log(f1 / f0);
      return r0 + (r1 - r0) * t;
    }
  }
  return pts[pts.length - 1]![1];
}

const gaussOf = (r: () => number): number => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());

/** The late tail of both ears by STFT synthesis, added into `left` and `right`. */
function tail(d: IrDesign, sr: number, left: Float32Array, right: Float32Array, r: () => number): void {
  const n = 2 ** Math.round(Math.log2(sr * 0.0213));
  const hop = n / 4;
  const len = left.length;
  const bins = n / 2 + 1;
  const decay = new Float64Array(bins), shape = new Float64Array(bins), coh = new Float64Array(bins);
  for (let k = 0; k < bins; k += 1) {
    const hz = Math.max(1, (k * sr) / n);
    decay[k] = (3 * Math.LN10) / rtAt(d, hz);
    shape[k] = k === 0 ? 0 : 1 / (1 + (d.lowCut / hz) ** 2);
    /* Coherence of the ears: 0.7 at low frequencies, gone above ~600 Hz. */
    coh[k] = 0.7 / (1 + (hz / 300) ** 3);
  }
  const reL = new Float64Array(n), imL = new Float64Array(n), reR = new Float64Array(n), imR = new Float64Array(n);
  const win = new Float64Array(n);
  for (let i = 0; i < n; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  const start = Math.round(d.tailStart * sr);
  for (let s = start - n / 2; s < len; s += hop) {
    const t = Math.max(0, (s + n / 2 - start) / sr);
    const fade = d.fadeIn <= 0 ? 1 : Math.min(1, t / d.fadeIn);
    reL.fill(0); imL.fill(0); reR.fill(0); imR.fill(0);
    for (let k = 1; k < n / 2; k += 1) {
      const a = shape[k]! * Math.exp(-decay[k]! * t) * fade;
      if (a < 1e-7) continue;
      const lr = gaussOf(r), li = gaussOf(r), nr = gaussOf(r), ni = gaussOf(r);
      const c = coh[k]!, o = Math.sqrt(1 - c * c);
      reL[k] = a * lr; imL[k] = a * li;
      reR[k] = a * (c * lr + o * nr); imR[k] = a * (c * li + o * ni);
      reL[n - k] = reL[k]!; imL[n - k] = -imL[k]!;
      reR[n - k] = reR[k]!; imR[n - k] = -imR[k]!;
    }
    fft4(reL, imL, true);
    fft4(reR, imR, true);
    for (let i = 0; i < n; i += 1) {
      const at = s + i;
      if (at < start || at >= len) continue;
      left[at] = left[at]! + reL[i]! * win[i]!;
      right[at] = right[at]! + reR[i]! * win[i]!;
    }
  }
}

/** A fractional impulse (8-tap Hann-windowed sinc) of `gain` at `t` seconds. */
function impulse(x: Float32Array, sr: number, t: number, gain: number): void {
  const pos = t * sr;
  const base = Math.floor(pos);
  for (let k = -3; k <= 4; k += 1) {
    const i = base + k;
    if (i < 0 || i >= x.length) continue;
    const d = i - pos;
    const sinc = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
    const w = 0.5 + 0.5 * Math.cos((Math.PI * d) / 4.5);
    x[i] = x[i]! + gain * sinc * w;
  }
}

/** The early reflections of both ears into fresh arrays, wall-filtered. */
function early(d: IrDesign, sr: number, len: number, r: () => number): [Float32Array, Float32Array] {
  const left = new Float32Array(len), right = new Float32Array(len);
  const e = d.early;
  if (e === null) return [left, right];
  for (let i = 0; i < e.count; i += 1) {
    /* Denser towards the end of the early part, as image sources multiply. */
    const u = Math.sqrt((i + r()) / e.count);
    const t = e.from + (e.to - e.from) * u;
    const g = (e.from / t) ** 0.8 * (0.7 + 0.3 * r());
    impulse(left, sr, t + (r() - 0.5) * 0.0012, g * (r() < 0.5 ? -1 : 1));
    impulse(right, sr, t + (r() - 0.5) * 0.0012, g * (0.8 + 0.4 * r()) * (r() < 0.5 ? -1 : 1));
  }
  /* The walls absorb the highs: a one-pole low-pass at 7 kHz. */
  const a = Math.exp((-2 * Math.PI * 7000) / sr);
  for (const x of [left, right]) {
    let y = 0;
    for (let i = 0; i < len; i += 1) { y = (1 - a) * x[i]! + a * y; x[i] = y; }
  }
  return [left, right];
}

const energy = (x: Float32Array): number => { let s = 0; for (let i = 0; i < x.length; i += 1) s += x[i]! * x[i]!; return s; };

/** A stereo impulse response of `kind`, `seconds` long (0: the kind's default), from `seed`. */
export function makeIr(kind: IrKind, sr: number, seconds = 0, seed = 1): StereoIr {
  const d = DESIGNS[kind];
  const len = Math.max(16, Math.round((seconds > 0 ? seconds : d.seconds) * sr));
  const r = seeded(seed * 7919 + (kind === 'room' ? 1 : kind === 'plate' ? 2 : 3));
  const left = new Float32Array(len), right = new Float32Array(len);
  tail(d, sr, left, right, r);
  if (d.early !== null) {
    const [el, er] = early(d, sr, len, r);
    const et = energy(left) + energy(right), ee = energy(el) + energy(er);
    if (ee > 0 && et > 0) {
      /* Scale the early part to its share of the whole. */
      const k = Math.sqrt(((d.early.share / (1 - d.early.share)) * et) / ee);
      for (let i = 0; i < len; i += 1) { left[i] = left[i]! + k * el[i]!; right[i] = right[i]! + k * er[i]!; }
    }
  }
  /* A 50 ms fade at the end: no step where the IR is cut. */
  const fade = Math.min(len, Math.round(0.05 * sr));
  for (let i = 0; i < fade; i += 1) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    left[len - 1 - i] = left[len - 1 - i]! * g;
    right[len - 1 - i] = right[len - 1 - i]! * g;
  }
  const total = energy(left) + energy(right);
  const norm = total > 0 ? 1 / Math.sqrt(total) : 0;
  for (let i = 0; i < len; i += 1) { left[i] = left[i]! * norm; right[i] = right[i]! * norm; }
  return { kind, sr, left, right };
}

const irs = new Map<string, StereoIr>();

/**
 * The IR a bus names: `room`, `plate` or `hall`, optionally with a length in seconds (`hall:2.4`) and a seed (`plate:2:7`);
 * an unknown name is a plate. Cached.
 */
export function irOf(id: string, sr: number): StereoIr {
  const key = `${id}@${sr}`;
  let ir = irs.get(key);
  if (ir !== undefined) return ir;
  const [name, secs, seed] = id.split(':');
  const kind: IrKind = name === 'room' || name === 'hall' ? name : 'plate';
  ir = makeIr(kind, sr, Number(secs) || 0, Number(seed) || 1);
  irs.set(key, ir);
  return ir;
}

interface IrSpectrum {
  readonly size: number;
  readonly lr: Float64Array;
  readonly li: Float64Array;
  readonly rr: Float64Array;
  readonly ri: Float64Array;
}

const spectra = new WeakMap<StereoIr, Map<number, IrSpectrum>>();

function spectrumOf(ir: StereoIr, size: number): IrSpectrum {
  let bySize = spectra.get(ir);
  if (bySize === undefined) { bySize = new Map(); spectra.set(ir, bySize); }
  let s = bySize.get(size);
  if (s !== undefined) return s;
  const lr = new Float64Array(size), li = new Float64Array(size), rr = new Float64Array(size), ri = new Float64Array(size);
  for (let i = 0; i < ir.left.length; i += 1) { lr[i] = ir.left[i]!; rr[i] = ir.right[i]!; }
  fftScrambled(lr, li);
  fftScrambled(rr, ri);
  s = { size, lr, li, rr, ri };
  bySize.set(size, s);
  return s;
}

/**
 * Convolve the mono send `x` with the stereo IR and add the result × `gain` into `outL` / `outR`, shifted by `offset` samples
 * (the pre-delay). Whatever falls beyond the outputs' length is dropped.
 */
export function convolveInto(x: Float32Array, ir: StereoIr, outL: Float32Array, outR: Float32Array, gain: number, offset = 0): void {
  const N = x.length, L = ir.left.length;
  if (N === 0 || L === 0 || gain === 0) return;
  const whole = 2 ** Math.ceil(Math.log2(N + L - 1));
  const size = Math.min(whole, Math.max(1 << 16, Math.min(1 << 20, 2 ** Math.ceil(Math.log2(2 * L)))));
  const B = size - L + 1;
  const H = spectrumOf(ir, size);
  const re = new Float64Array(size), im = new Float64Array(size);
  const lr = new Float64Array(size), li = new Float64Array(size), rr = new Float64Array(size), ri = new Float64Array(size);
  const g = gain / size;
  const outLen = Math.min(outL.length, outR.length);
  const { lr: hlr, li: hli, rr: hrr, ri: hri } = H;
  for (let s = 0; s < N; s += 2 * B) {
    const e1 = Math.min(N, s + B), e2 = Math.min(N, s + 2 * B);
    for (let i = s; i < e1; i += 1) re[i - s] = x[i]!;
    re.fill(0, e1 - s);
    for (let i = s + B; i < e2; i += 1) im[i - s - B] = x[i]!;
    im.fill(0, Math.max(0, e2 - s - B));
    fftScrambled(re, im);
    /* Both ears from one sweep over the input's spectrum. */
    for (let k = 0; k < size; k += 1) {
      const a = re[k]!, b = im[k]!;
      const c = hlr[k]!, d = hli[k]!, e = hrr[k]!, f = hri[k]!;
      lr[k] = a * c - b * d;
      li[k] = a * d + b * c;
      rr[k] = a * e - b * f;
      ri[k] = a * f + b * e;
    }
    ifftScrambled(lr, li, false);
    ifftScrambled(rr, ri, false);
    /* Real parts: the first block convolved; imaginary parts: the second, B samples later. */
    const o1 = s + offset, o2 = s + B + offset;
    const lim1 = Math.min(size, outLen - o1), lim2 = Math.min(size, outLen - o2);
    for (let i = Math.max(0, -o1); i < lim1; i += 1) {
      outL[o1 + i] = outL[o1 + i]! + g * lr[i]!;
      outR[o1 + i] = outR[o1 + i]! + g * rr[i]!;
    }
    if (s + B < N) {
      for (let i = Math.max(0, -o2); i < lim2; i += 1) {
        outL[o2 + i] = outL[o2 + i]! + g * li[i]!;
        outR[o2 + i] = outR[o2 + i]! + g * ri[i]!;
      }
    }
  }
}
