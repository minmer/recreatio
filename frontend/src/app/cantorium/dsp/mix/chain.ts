/**
 * 2026-12-25 — THE CLEAN-UP AND MIX CHAIN (documentation/CANTORIUM.md §6): the defaults per role, one track through its chain,
 * and the bus. Non-destructive: the take's samples are copied, never changed; a stage that is off is skipped entirely, so a
 * chain with everything off gives back the input (× the pan law).
 *
 * Track order (§6.1): high-pass → clicks and plosives → denoise → breaths → de-esser → leveling → EQ → compressor 1 → 2 →
 * saturation → (VP: transient shaper, kick thump; bass: sub-octave layer) → gain → pan → sends (post-fader, mono).
 *
 *   pan law   constant power: left = cos θ, right = sin θ with θ = (pan + 1)·π/4, so the centre is −3 dB on each side
 *             (left = right = x·cos(π/4)); a voice keeps its loudness wherever it is panned;
 *   levels    compressor and glue thresholds are relative to the active level of their input, the de-esser's to the voice's
 *             typical sibilance (`dynamics.ts`), so the defaults work for a quiet and a hot take alike;
 *   sends     −120 dB or lower is off: the send comes back empty (length 0) and costs nothing on the bus;
 *   bus       sum (mute and solo honoured, solo wins) → reverb and delay returns → bus gain → glue → target:
 *             `demo` normalises to −14 LUFS integrated and limits to −1 dBTP (gain, limit, measure; one more round if the
 *             limiter moved the loudness by more than 0.2 LU); `master` does not normalise and only the limiter, when on, holds
 *             the ceiling. The result is as long as the longest track plus the reverb's and the echoes' tails. Its loudness
 *             and true peak are those the last stages measured (the limiter's final check, the loudness after limiting).
 *
 * Breath `db` is the amount breaths are lowered (its sign is ignored). Pure: runs in a worker.
 */

import type { F0Track, Features, TrackRole } from '../types';
import type { VpHit } from '../vpHits';
import type { BusChain, CompStage, TrackChain } from './types';
import { highpassSections, runSections } from './filters';
import { declick } from './declick';
import { denoise, noiseProfile, noiseProfileFromTake, type NoiseProfile } from './denoise';
import { breathsOf, lowerBreaths } from './breath';
import { activeLevelDb, compress, deess, level } from './dynamics';
import { EQ_PRESETS, applyEq } from './eq';
import { saturate } from './saturation';
import { enhanceKicks, shapeTransients } from './vp';
import { subOctave } from './sub';
import { convolveInto, irOf } from './reverb';
import { delayLine, delayTail } from './delay';
import { integratedLufs, measureLoudness, truePeakDb, type Loudness } from './loudness';
import { limit } from './limiter';

/** The demo export's loudness and ceiling. */
const DEMO_LUFS = -14;
const DEMO_CEILING = -1;
const OFF_DB = -120;

const HIGHPASS: Readonly<Record<TrackRole, number>> = { lead: 100, harmony: 100, bass: 35, vp: 30, double: 120, extra: 90 };

/** The two gentle stages: a slow leveller under the voice's level, then a faster peak catcher above it. */
const STAGES: Readonly<Record<TrackRole, readonly CompStage[]>> = {
  lead: [
    { thresholdDb: -4, ratio: 2, attackMs: 15, releaseMs: 150, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 6, ratio: 4, attackMs: 3, releaseMs: 60, kneeDb: 4, makeupDb: 0 }
  ],
  harmony: [
    { thresholdDb: -5, ratio: 2.5, attackMs: 15, releaseMs: 150, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 5, ratio: 4, attackMs: 3, releaseMs: 60, kneeDb: 4, makeupDb: 0 }
  ],
  bass: [
    { thresholdDb: -6, ratio: 3, attackMs: 20, releaseMs: 200, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 4, ratio: 5, attackMs: 5, releaseMs: 80, kneeDb: 4, makeupDb: 0 }
  ],
  vp: [
    { thresholdDb: 0, ratio: 3, attackMs: 8, releaseMs: 80, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 8, ratio: 6, attackMs: 1, releaseMs: 40, kneeDb: 3, makeupDb: 0 }
  ],
  double: [
    { thresholdDb: -6, ratio: 3, attackMs: 10, releaseMs: 120, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 4, ratio: 4, attackMs: 3, releaseMs: 60, kneeDb: 4, makeupDb: 0 }
  ],
  extra: [
    { thresholdDb: -4, ratio: 2, attackMs: 15, releaseMs: 150, kneeDb: 6, makeupDb: 0 },
    { thresholdDb: 6, ratio: 4, attackMs: 3, releaseMs: 60, kneeDb: 4, makeupDb: 0 }
  ]
};

/** A sensible chain for a track of `role`. */
export function defaultChain(role: TrackRole): TrackChain {
  const vp = role === 'vp';
  const stack = role === 'harmony' || role === 'double';
  return {
    role,
    gainDb: role === 'double' ? -6 : 0,
    pan: 0,
    mute: false,
    solo: false,
    highpass: { on: true, hz: HIGHPASS[role] },
    denoise: { on: true, maxDb: vp ? 8 : 12, mix: 1 },
    declick: { on: !vp, mix: 1 },
    breath: { on: !vp, db: role === 'lead' ? 8 : 10 },
    deess: { on: !vp, lowHz: 5000, highHz: 9000, thresholdDb: stack ? 0 : role === 'bass' ? 3 : 2, maxDb: stack ? 10 : 8 },
    leveling: { on: true, maxDb: 6, amount: vp ? 0.3 : 0.5 },
    eq: { on: true, preset: role, bands: EQ_PRESETS[role] },
    comp: { on: true, stages: STAGES[role] },
    saturation: { on: false, drive: role === 'bass' ? 0.3 : 0.2, mix: 0.5 },
    sends: {
      reverb: role === 'lead' ? -14 : role === 'bass' ? -24 : vp ? -22 : -12,
      delay: role === 'lead' ? -20 : OFF_DB
    },
    ...(vp ? { vp: { gridPercent: 0, grid: 0.25, attack: 0.3, sustain: -0.1, kick: { on: false, db: -6, hz: 55 } } } : {}),
    ...(role === 'bass' ? { sub: { on: false, db: -8 } } : {})
  };
}

/** The mix bus: a plate with a short pre-delay, a dark echo, a gentle glue, the limiter at −1 dBTP, the demo target. */
export function defaultBus(): BusChain {
  return {
    reverb: { ir: 'plate', preDelayMs: 25, returnDb: 0 },
    delay: { ms: 320, feedback: 0.25, highpassHz: 300, lowpassHz: 5000, returnDb: 0 },
    glue: { on: true, thresholdDb: 2, ratio: 2, attackMs: 30, releaseMs: 250, kneeDb: 6, makeupDb: 0 },
    limiter: { on: true, ceilingDb: -1 },
    target: 'demo',
    gainDb: 0
  };
}

export interface TrackContext {
  readonly sr: number;
  /** The session's room tone (noise profile); without it the take's quietest frames are used. */
  readonly roomTone?: Float32Array;
  /** Breaths [from, to] in seconds; without them the BREATH frames of `features`. */
  readonly breaths?: readonly (readonly [number, number])[];
  /** The pitch the track sings after correction (the bass voice's sub-octave layer follows it). */
  readonly f0?: F0Track;
  /** Vocal percussion: the hits from the analysis (`dsp/vpHits.ts`); the kick thump finds kicks itself without them. */
  readonly hits?: readonly VpHit[];
  /** The take's frame features (for the breaths when `breaths` is absent). */
  readonly features?: Features;
}

/** What the chain did to a track (for the mix view). */
export interface TrackStats {
  readonly clicks: number;
  readonly plosives: number;
  /** Where the noise profile came from; `none`: the take has no pauses to learn from; `off`: stage off. */
  readonly denoise: 'room' | 'take' | 'none' | 'off';
  readonly breaths: number;
  readonly deessDb: number;
  readonly leveling: readonly [number, number];
  /** Largest gain reduction per compressor stage, dB. */
  readonly compDb: readonly number[];
  readonly kicks: number;
}

export interface TrackOut {
  readonly left: Float32Array;
  readonly right: Float32Array;
  /** Post-fader mono sends; length 0 when the send is off. */
  readonly reverbSend: Float32Array;
  readonly delaySend: Float32Array;
  /** The chain's mute and solo, honoured by `processBus`. */
  readonly mute?: boolean;
  readonly solo?: boolean;
  readonly stats?: TrackStats;
}

/** The constant-power pan gains; the centre is exactly cos(π/4) on both sides. */
function panGains(pan: number): readonly [number, number] {
  const p = Math.max(-1, Math.min(1, pan));
  if (p === 0) return [Math.SQRT1_2, Math.SQRT1_2];
  const theta = ((p + 1) * Math.PI) / 4;
  return [Math.cos(theta), Math.sin(theta)];
}

/** A track through its chain (mono in); the processed signal panned to stereo, and its sends. `x` is not changed. */
export function processTrack(x: Float32Array, chain: TrackChain, ctx: TrackContext): TrackOut {
  const sr = ctx.sr;
  let y: Float32Array = x.slice();
  let clicks = 0, plosives = 0, breaths = 0, deessDb = 0, kicks = 0;
  let noise: TrackStats['denoise'] = 'off';
  let leveling: readonly [number, number] = [0, 0];
  const compDb: number[] = [];
  const hp = chain.highpass.on ? highpassSections(chain.highpass.hz, sr, 4) : [];
  if (hp.length > 0) runSections(y, hp);
  if (chain.declick.on) {
    const low = chain.role === 'bass' || chain.role === 'vp';
    const r = declick(y, sr, { mix: chain.declick.mix, plosives: !low, plosiveHz: Math.max(160, 1.8 * (chain.highpass.on ? chain.highpass.hz : 90)), detectFrom: x });
    clicks = r.clicks; plosives = r.plosives;
  }
  if (chain.denoise.on && chain.denoise.mix > 0) {
    let profile: NoiseProfile | null = null;
    if (ctx.roomTone !== undefined && ctx.roomTone.length > 0) {
      /* The room tone through the same high-pass, so the profile matches what the gate sees. */
      profile = noiseProfile(hp.length > 0 ? runSections(ctx.roomTone, hp, new Float32Array(ctx.roomTone.length)) : ctx.roomTone, sr);
      noise = profile === null ? 'none' : 'room';
    }
    if (profile === null) {
      profile = noiseProfileFromTake(y, sr);
      noise = profile === null ? 'none' : 'take';
    }
    if (profile !== null) y = denoise(y, profile, chain.denoise.maxDb, chain.denoise.mix);
  }
  if (chain.breath.on) {
    const list = ctx.breaths ?? (ctx.features !== undefined ? breathsOf(ctx.features) : []);
    breaths = lowerBreaths(y, sr, list, chain.breath.db);
  }
  if (chain.deess.on) {
    deessDb = deess(y, sr, { lowHz: chain.deess.lowHz, highHz: chain.deess.highHz, thresholdDb: chain.deess.thresholdDb, maxDb: chain.deess.maxDb }).maxDb;
  }
  if (chain.leveling.on) {
    const r = level(y, sr, chain.leveling.maxDb, chain.leveling.amount);
    leveling = [r.minDb, r.maxDb];
  }
  if (chain.eq.on) applyEq(y, chain.eq.bands, sr);
  if (chain.comp.on) {
    for (const stage of chain.comp.stages) compDb.push(compress([y], stage, sr, activeLevelDb([y], sr)).maxDb);
  }
  if (chain.saturation.on) saturate(y, chain.saturation.drive, chain.saturation.mix);
  if (chain.vp !== undefined) {
    shapeTransients(y, sr, chain.vp.attack, chain.vp.sustain);
    if (chain.vp.kick.on) kicks = enhanceKicks(y, sr, ctx.hits, chain.vp.kick.db, chain.vp.kick.hz);
  }
  if (chain.sub !== undefined && chain.sub.on && ctx.f0 !== undefined) {
    const layer = subOctave(y, sr, ctx.f0, chain.sub.db);
    for (let i = 0; i < y.length; i += 1) y[i] = y[i]! + layer[i]!;
  }
  const g = 10 ** (chain.gainDb / 20);
  const [pl, pr] = panGains(chain.pan);
  const left = new Float32Array(y.length), right = new Float32Array(y.length);
  const gl = g * pl, gr = g * pr;
  for (let i = 0; i < y.length; i += 1) { left[i] = y[i]! * gl; right[i] = y[i]! * gr; }
  const send = (db: number): Float32Array => {
    if (db <= OFF_DB) return new Float32Array(0);
    const k = g * 10 ** (db / 20);
    const out = new Float32Array(y.length);
    for (let i = 0; i < y.length; i += 1) out[i] = y[i]! * k;
    return out;
  };
  return {
    left, right,
    reverbSend: send(chain.sends.reverb),
    delaySend: send(chain.sends.delay),
    mute: chain.mute,
    solo: chain.solo,
    stats: { clicks, plosives, denoise: noise, breaths, deessDb, leveling, compDb, kicks }
  };
}

/** The bus's result: the stereo mix and what it measures after everything. */
export interface BusOut {
  readonly left: Float32Array;
  readonly right: Float32Array;
  /** Integrated loudness, LUFS. */
  readonly lufs: number;
  readonly truePeakDb: number;
  readonly momentaryMaxLufs: number;
  readonly shortTermMaxLufs: number;
  /** Loudness range, LU. */
  readonly rangeLu: number;
  /** The normalisation gain of the demo target, dB (0 for master). */
  readonly normalisedDb: number;
  /** The limiter's largest gain reduction, dB. */
  readonly limitedDb: number;
}

/** Add `src` × `k` into `dst` from index 0. */
function addInto(dst: Float32Array, src: Float32Array, k: number): void {
  const n = Math.min(dst.length, src.length);
  if (k === 1) for (let i = 0; i < n; i += 1) dst[i] = dst[i]! + src[i]!;
  else for (let i = 0; i < n; i += 1) dst[i] = dst[i]! + src[i]! * k;
}

/** Add each source into dst[from, to) (as far as the source reaches), one at a time. */
function addRest(dst: Float32Array, sources: readonly Float32Array[], from: number, to: number): void {
  for (const s of sources) {
    const e = Math.min(to, s.length);
    for (let i = from; i < e; i += 1) dst[i] = dst[i]! + s[i]!;
  }
}

/**
 * Add every source into `dst` from index 0, in cache-sized chunks: each chunk of `dst` stays in the cache while all sources
 * pass through it (the bus sum is bound by memory, not by arithmetic).
 */
function sumInto(dst: Float32Array, all: readonly Float32Array[]): void {
  const sources = all.filter((s) => s.length > 0);
  const fours = sources.length - (sources.length % 4);
  const rest = sources.slice(fours);
  const CHUNK = 8192;
  for (let c = 0; c < dst.length; c += CHUNK) {
    const end = Math.min(dst.length, c + CHUNK);
    let k = 0;
    /* Four sources per sweep: one load and store of dst for four adds (4× faster than one source at a time). */
    for (; k < fours; k += 4) {
      const a = sources[k]!, b = sources[k + 1]!, c2 = sources[k + 2]!, d = sources[k + 3]!;
      const common = Math.min(end, a.length, b.length, c2.length, d.length);
      for (let i = c; i < common; i += 1) dst[i] = dst[i]! + a[i]! + b[i]! + c2[i]! + d[i]!;
      if (common < end) addRest(dst, [a, b, c2, d], Math.max(c, common), end);
    }
    if (rest.length > 0) addRest(dst, rest, c, end);
  }
}

/** The bus: tracks summed, sends returned, glue and limiter; measures loudness. */
export function processBus(tracks: readonly TrackOut[], bus: BusChain, sr: number): BusOut {
  const solo = tracks.some((t) => t.solo === true);
  const playing = tracks.filter((t) => (solo ? t.solo === true : t.mute !== true));
  const n = playing.reduce((m, t) => Math.max(m, t.left.length, t.right.length), 0);
  const revLen = playing.reduce((m, t) => Math.max(m, t.reverbSend.length), 0);
  const delLen = playing.reduce((m, t) => Math.max(m, t.delaySend.length), 0);
  const reverbOn = revLen > 0 && bus.reverb.returnDb > OFF_DB;
  const delayOn = delLen > 0 && bus.delay.returnDb > OFF_DB;
  const ir = reverbOn ? irOf(bus.reverb.ir, sr) : null;
  const pre = Math.max(0, Math.round((bus.reverb.preDelayMs * sr) / 1000));
  const delayOpts = { ms: bus.delay.ms, feedback: bus.delay.feedback, highpassHz: bus.delay.highpassHz, lowpassHz: bus.delay.lowpassHz };
  const tailEnd = Math.max(
    ir === null ? 0 : revLen + pre + ir.left.length,
    delayOn ? delLen + Math.round(Math.min(3, delayTail(delayOpts)) * sr) : 0
  );
  const total = Math.max(n, tailEnd);
  let left: Float32Array = new Float32Array(total), right: Float32Array = new Float32Array(total);
  sumInto(left, playing.map((t) => t.left));
  sumInto(right, playing.map((t) => t.right));
  if (ir !== null) {
    const send = new Float32Array(revLen);
    sumInto(send, playing.map((t) => t.reverbSend));
    convolveInto(send, ir, left, right, 10 ** (bus.reverb.returnDb / 20), pre);
  }
  if (delayOn) {
    const send = new Float32Array(delLen);
    sumInto(send, playing.map((t) => t.delaySend));
    const wet = delayLine(send, sr, delayOpts, total);
    const k = 10 ** (bus.delay.returnDb / 20) * Math.SQRT1_2;
    addInto(left, wet, k);
    addInto(right, wet, k);
  }
  if (bus.gainDb !== 0) {
    const k = 10 ** (bus.gainDb / 20);
    for (let i = 0; i < total; i += 1) { left[i] = left[i]! * k; right[i] = right[i]! * k; }
  }
  if (bus.glue.on) compress([left, right], bus.glue, sr, activeLevelDb([left, right], sr));
  let normalisedDb = 0, limitedDb = 0;
  /* The limiter's last check is the output's true peak; the loudness after limiting is the output's loudness. */
  let peak: number | undefined;
  let loud: Loudness | null = null;
  const limitIn = (l: Float32Array, r: Float32Array, ceilingDb: number): void => {
    const res = limit([l, r], sr, ceilingDb);
    limitedDb = res.reductionDb;
    peak = res.peak;
  };
  if (bus.target === 'demo') {
    const ceiling = Math.min(bus.limiter.ceilingDb, DEMO_CEILING);
    const before = integratedLufs([left, right], sr);
    if (Number.isFinite(before)) {
      let gain = DEMO_LUFS - before;
      const run = (db: number): [Float32Array, Float32Array] => {
        const k = 10 ** (db / 20);
        const l = new Float32Array(total), r = new Float32Array(total);
        for (let i = 0; i < total; i += 1) { l[i] = left[i]! * k; r[i] = right[i]! * k; }
        limitIn(l, r, ceiling);
        return [l, r];
      };
      let out = run(gain);
      loud = measureLoudness(out, sr);
      if (Number.isFinite(loud.integrated) && Math.abs(loud.integrated - DEMO_LUFS) > 0.2) {
        gain += DEMO_LUFS - loud.integrated;
        out = run(gain);
        loud = measureLoudness(out, sr);
      }
      [left, right] = out;
      normalisedDb = gain;
    } else {
      limitIn(left, right, ceiling);
    }
  } else if (bus.limiter.on) {
    limitIn(left, right, bus.limiter.ceilingDb);
  }
  if (loud === null) loud = measureLoudness([left, right], sr);
  return {
    left, right,
    lufs: loud.integrated,
    truePeakDb: peak === undefined ? truePeakDb([left, right]) : 20 * Math.log10(peak),
    momentaryMaxLufs: loud.momentaryMax,
    shortTermMaxLufs: loud.shortTermMax,
    rangeLu: loud.range,
    normalisedDb,
    limitedDb
  };
}
