/**
 * 2026-12-25 — THE WAVEFORM OF A TAKE AT EVERY ZOOM (documentation/CANTORIUM.md "Editor"): a pyramid of minimum/maximum per bin,
 * 32 samples per bin at the finest level and four times coarser at each level above, made once in the analysis worker. The editor
 * draws a column of pixels from the coarsest level that still has at least one bin per pixel, so a 5-minute take costs the same at
 * every zoom (a few thousand bins per frame). Pure: worker, page and Node.
 */

interface PeakLevel {
  readonly samplesPerBin: number;
  readonly min: Float32Array;
  readonly max: Float32Array;
}

export interface Peaks {
  readonly sr: number;
  readonly samples: number;
  /** Finest first. */
  readonly levels: readonly PeakLevel[];
}

const BASE = 32;
const FACTOR = 4;

/** The pyramid of a take's samples. */
export function buildPeaks(x: Float32Array, sr: number): Peaks {
  const levels: PeakLevel[] = [];
  const n0 = Math.max(1, Math.ceil(x.length / BASE));
  let min = new Float32Array(n0), max = new Float32Array(n0);
  for (let b = 0; b < n0; b += 1) {
    let lo = Infinity, hi = -Infinity;
    const end = Math.min(x.length, (b + 1) * BASE);
    for (let i = b * BASE; i < end; i += 1) {
      const v = x[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[b] = lo === Infinity ? 0 : lo;
    max[b] = hi === -Infinity ? 0 : hi;
  }
  levels.push({ samplesPerBin: BASE, min, max });
  let spb = BASE;
  while (min.length > 512) {
    const n = Math.ceil(min.length / FACTOR);
    const nmin = new Float32Array(n), nmax = new Float32Array(n);
    for (let b = 0; b < n; b += 1) {
      let lo = Infinity, hi = -Infinity;
      const end = Math.min(min.length, (b + 1) * FACTOR);
      for (let i = b * FACTOR; i < end; i += 1) {
        if (min[i]! < lo) lo = min[i]!;
        if (max[i]! > hi) hi = max[i]!;
      }
      nmin[b] = lo;
      nmax[b] = hi;
    }
    spb *= FACTOR;
    min = nmin;
    max = nmax;
    levels.push({ samplesPerBin: spb, min, max });
  }
  return { sr, samples: x.length, levels };
}

/** The level to draw at `samplesPerPixel`: the coarsest one with at most that many samples per bin (the finest when zoomed in further). */
export function levelFor(peaks: Peaks, samplesPerPixel: number): PeakLevel {
  let best = peaks.levels[0]!;
  for (const l of peaks.levels) if (l.samplesPerBin <= samplesPerPixel) best = l;
  return best;
}

/** Minimum and maximum over the samples [a, b) from a level (at least one bin). */
export function rangeOf(level: PeakLevel, a: number, b: number): readonly [number, number] {
  const n = level.min.length;
  let i0 = Math.floor(a / level.samplesPerBin);
  let i1 = Math.ceil(b / level.samplesPerBin);
  if (i0 < 0) i0 = 0;
  if (i1 > n) i1 = n;
  if (i1 <= i0) {
    if (i0 >= n) return [0, 0];
    i1 = i0 + 1;
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i < i1; i += 1) {
    if (level.min[i]! < lo) lo = level.min[i]!;
    if (level.max[i]! > hi) hi = level.max[i]!;
  }
  return [lo, hi];
}
