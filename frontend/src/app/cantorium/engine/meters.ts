/**
 * 2026-12-25 — THE RECORDER'S METERS (documentation/CANTORIUM.md "Recording engine", order §1.5): sample peak, RMS over a sliding
 * window, true peak by 4× oversampling (a 48-tap polyphase interpolator, 12 taps per phase, as ITU-R BS.1770-4 Annex 2 describes),
 * a held clip warning, and the gain advice — aim for peaks around −12 dBFS. The writer worker runs one `Meter` over every block
 * it stores; `levelsOf` measures a finished (or recovered) take. Pure; no allocation per block.
 */

/** Below this a level is "silence" (dBFS). */
export const FLOOR_DB = -120;
/** A sample at or above this (linear) counts as clipped (−0.1 dBFS: converters clip a hair below full scale). */
export const CLIP_LEVEL = 0.989;
/** Where the advice wants the peaks of the loudest phrase. */
export const TARGET_PEAK_DB = -12;

export const dbOf = (linear: number): number => (linear > 0 ? Math.max(FLOOR_DB, 20 * Math.log10(linear)) : FLOOR_DB);
export const gainOf = (db: number): number => 10 ** (db / 20);

/* -- the 4× interpolator ------------------------------------------------------------------------------------------------------ */

const PHASES = 4;
const TAPS = 12;

/** Windowed-sinc lowpass at the original Nyquist, split into 4 phases of 12 taps; each phase sums to 1 (DC passes unchanged). */
function designPhases(): Float64Array[] {
  const len = PHASES * TAPS;
  const centre = (len - 1) / 2;
  const h = new Float64Array(len);
  for (let n = 0; n < len; n += 1) {
    const x = (n - centre) / PHASES;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    /* Blackman window: about −74 dB side lobes, enough for a meter. */
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * n) / (len - 1)) + 0.08 * Math.cos((4 * Math.PI * n) / (len - 1));
    h[n] = sinc * w;
  }
  const phases: Float64Array[] = [];
  for (let p = 0; p < PHASES; p += 1) {
    const ph = new Float64Array(TAPS);
    let sum = 0;
    for (let k = 0; k < TAPS; k += 1) { ph[k] = h[k * PHASES + p]!; sum += ph[k]!; }
    for (let k = 0; k < TAPS; k += 1) ph[k] = ph[k]! / sum;
    phases.push(ph);
  }
  return phases;
}

const PHASE_TAPS = designPhases();

/**
 * Streaming true peak of one channel: keeps the last 12 samples; `push` returns the largest |value| of the 4× oversampled
 * signal over the samples given (`x[offset + i * stride]`, `count` samples).
 */
export class TruePeak {
  private readonly hist = new Float64Array(TAPS * 2);
  private pos = 0;

  push(x: ArrayLike<number>, count: number, offset = 0, stride = 1): number {
    let max = 0;
    const hist = this.hist;
    for (let i = 0; i < count; i += 1) {
      const v = x[offset + i * stride]!;
      /* A doubled history: the window is always hist[pos .. pos + TAPS) without wrapping. */
      this.pos = (this.pos + TAPS - 1) % TAPS;
      hist[this.pos] = v;
      hist[this.pos + TAPS] = v;
      const base = this.pos;
      for (let p = 0; p < PHASES; p += 1) {
        const ph = PHASE_TAPS[p]!;
        let acc = 0;
        for (let k = 0; k < TAPS; k += 1) acc += ph[k]! * hist[base + k]!;
        const a = acc < 0 ? -acc : acc;
        if (a > max) max = a;
      }
    }
    return max;
  }

  reset(): void {
    this.hist.fill(0);
    this.pos = 0;
  }
}

/** True peak (linear) of a whole signal. */
export function truePeakOf(x: Float32Array): number {
  const tp = new TruePeak();
  let max = tp.push(x, x.length);
  /* Let the interpolator ring out the last samples. */
  const tail = new Float32Array(TAPS);
  max = Math.max(max, tp.push(tail, TAPS));
  return max;
}

/* -- the running meter -------------------------------------------------------------------------------------------------------- */

export interface MeterReading {
  /** Sample peak since the last reading, dBFS (the loudest channel). */
  readonly peakDb: number;
  /** RMS over the window, dBFS. */
  readonly rmsDb: number;
  /** True peak since the last reading, dBFS (`FLOOR_DB` when the meter runs without it). */
  readonly truePeakDb: number;
  /** The highest peak of the last `holdS` seconds (the hold line), dBFS. */
  readonly holdDb: number;
  /** A clip happened and is still held (until `resetClip`). */
  readonly clip: boolean;
  /** Frames metered in total. */
  readonly frames: number;
}

export interface TakeLevels {
  readonly peakDb: number;
  readonly truePeakDb: number;
  readonly rmsDb: number;
  readonly clipped: boolean;
  /** Clipped samples (all channels). */
  readonly clips: number;
}

export interface MeterOptions {
  readonly rmsWindowS?: number;
  readonly holdS?: number;
  /** Measure the true peak (48 multiplications per sample); off for the idle meter. */
  readonly truePeak?: boolean;
}

/** A meter over interleaved blocks of `channels` channels. */
export class Meter {
  private readonly tps: TruePeak[];
  private readonly window: Float64Array;
  private wpos = 0;
  private wsum = 0;
  private readonly sub: number;
  private subFill = 0;
  private subAcc = 0;
  private peak = 0;
  private tpeak = 0;
  private hold = 0;
  private holdLeft = 0;
  private clipHeld = false;
  private total = 0;
  /* Whole take. */
  private takePeak = 0;
  private takeTp = 0;
  private takeSum = 0;
  private clips = 0;
  private readonly holdFrames: number;

  constructor(readonly sr: number, readonly channels: number, options: MeterOptions = {}) {
    const tp = options.truePeak ?? true;
    this.tps = tp ? Array.from({ length: channels }, () => new TruePeak()) : [];
    /* The RMS window is kept in sub-blocks of 10 ms (a running sum without per-sample state). */
    this.sub = Math.max(1, Math.round(sr * 0.01));
    const slots = Math.max(1, Math.round((options.rmsWindowS ?? 0.3) / 0.01));
    this.window = new Float64Array(slots);
    this.holdFrames = Math.round((options.holdS ?? 2) * sr);
  }

  /** Meter `frames` interleaved frames of `x` (from `offset` frames in). */
  push(x: Float32Array, frames: number, offset = 0): void {
    const ch = this.channels;
    let peak = this.peak;
    let takeSum = this.takeSum;
    let clips = this.clips;
    for (let i = 0; i < frames; i += 1) {
      let e = 0;
      const at = (offset + i) * ch;
      for (let c = 0; c < ch; c += 1) {
        const v = x[at + c]!;
        const a = v < 0 ? -v : v;
        if (a > peak) peak = a;
        if (a >= CLIP_LEVEL) clips += 1;
        e += v * v;
      }
      e /= ch;
      takeSum += e;
      this.subAcc += e;
      this.subFill += 1;
      if (this.subFill === this.sub) {
        const mean = this.subAcc / this.sub;
        this.wsum += mean - this.window[this.wpos]!;
        this.window[this.wpos] = mean;
        this.wpos = (this.wpos + 1) % this.window.length;
        this.subFill = 0;
        this.subAcc = 0;
      }
    }
    for (let c = 0; c < this.tps.length; c += 1) {
      const m = this.tps[c]!.push(x, frames, offset * ch + c, ch);
      if (m > this.tpeak) this.tpeak = m;
    }
    if (clips > this.clips) this.clipHeld = true;
    this.peak = peak;
    this.takeSum = takeSum;
    this.clips = clips;
    this.total += frames;
    if (peak >= this.hold) { this.hold = peak; this.holdLeft = this.holdFrames; } else {
      this.holdLeft -= frames;
      if (this.holdLeft <= 0) { this.hold = peak; this.holdLeft = this.holdFrames; }
    }
    if (peak > this.takePeak) this.takePeak = peak;
    if (this.tpeak > this.takeTp) this.takeTp = this.tpeak;
  }

  /** The current values; the peaks start again from here. */
  reading(): MeterReading {
    const rms = Math.sqrt(Math.max(0, this.wsum) / this.window.length);
    const r: MeterReading = {
      peakDb: dbOf(this.peak), rmsDb: dbOf(rms), truePeakDb: this.tps.length > 0 ? dbOf(Math.max(this.tpeak, this.peak)) : FLOOR_DB,
      holdDb: dbOf(this.hold), clip: this.clipHeld, frames: this.total
    };
    this.peak = 0;
    this.tpeak = 0;
    return r;
  }

  /** Levels of everything metered so far. */
  take(): TakeLevels {
    return {
      peakDb: dbOf(this.takePeak), truePeakDb: dbOf(Math.max(this.takeTp, this.takePeak)),
      rmsDb: dbOf(Math.sqrt(this.takeSum / Math.max(1, this.total))), clipped: this.clips > 0, clips: this.clips
    };
  }

  resetClip(): void {
    this.clipHeld = false;
  }
}

/** Levels of finished planar channels (a take, a recovered take). */
export function levelsOf(channels: readonly Float32Array[]): TakeLevels {
  let peak = 0, tp = 0, sum = 0, clips = 0, n = 0;
  for (const x of channels) {
    for (let i = 0; i < x.length; i += 1) {
      const v = x[i]!;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      if (a >= CLIP_LEVEL) clips += 1;
      sum += v * v;
    }
    n += x.length;
    tp = Math.max(tp, truePeakOf(x));
  }
  return { peakDb: dbOf(peak), truePeakDb: dbOf(Math.max(tp, peak)), rmsDb: dbOf(Math.sqrt(sum / Math.max(1, n))), clipped: clips > 0, clips };
}

/* -- gain advice -------------------------------------------------------------------------------------------------------------- */

export type GainState = 'none' | 'veryLow' | 'low' | 'good' | 'hot' | 'clip';

export interface GainAdvice {
  readonly state: GainState;
  /** Suggested change of the input gain, dB (negative = turn down), rounded to whole dB; 0 when good. */
  readonly changeDb: number;
  /** i18n key (`cantoriumEngine.gain.*`) and its values. */
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
}

/**
 * Advice from the peaks of the loudest phrase: clip or true peak above −1 dBFS → down; above −6 → down; −18 … −6 → good;
 * −30 … −18 → up; below → up a lot (and check the channel); below −70 → no signal.
 */
export function gainAdvice(peakDb: number, clipped = false, truePeakDb = peakDb): GainAdvice {
  const top = Math.max(peakDb, truePeakDb);
  const change = Math.round(TARGET_PEAK_DB - top);
  const of = (state: GainState, changeDb: number): GainAdvice =>
    ({ state, changeDb, key: `cantoriumEngine.gain.${state}`, values: { db: Math.abs(changeDb), peak: Math.round(top * 10) / 10 } });
  if (top < -70) return of('none', 0);
  if (clipped || top >= -1) return of('clip', Math.min(-6, change));
  if (top > -6) return of('hot', change);
  if (top >= -18) return of('good', 0);
  if (top >= -30) return of('low', change);
  return of('veryLow', change);
}
