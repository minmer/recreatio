/**
 * 2026-12-25 — THE MIX ENGINE (documentation/CANTORIUM.md "Mix"): the tracks of a session held in memory, each through its chain
 * (`dsp/mix/chain.ts` `processTrack`), then the bus (`processBus`) — what the mix worker runs (`analysis/mix.worker.ts`) and what
 * the checks run in Node. Pure.
 *
 *   inputs     per track: the assembled input on the session time line (`mixAudio.ts`), its context (room tone, breaths, the
 *              corrected pitch, the VP hits) and, when the person chose the denoise model, the model's result for that input
 *              (`setDenoised`: the model then stands in for the chain's own spectral gating — mixed dry/wet by `denoise.mix`);
 *   pre pass   the chain without the fader (`preChain`), cached per track under `preKey`: a change of the fader, the pan, the
 *              sends, mute or solo never runs the chain again;
 *   mix        every track's fader part (cheap) from its cached pre-fader signal, then the bus; the meters of every track (post
 *              fader) and of the bus;
 *   targets    `demo`: −14 LUFS integrated, −1 dBTP (the bus does it); `master`: no loudness normalisation and NO LIMITING — when
 *              the master's true peak would pass the limiter's ceiling, the whole mix is turned down by one fixed gain until it
 *              sits on the ceiling (a gain, not a limiter: the mix keeps every transient);
 *   exports    a track's input (dry), its processed signal (mono, after the fader, before the pan) and its stem (stereo, panned,
 *              without the bus); a single take through a chain.
 */

import { processBus, processTrack, type BusOut, type TrackOut, type TrackStats } from '../../dsp/mix/chain';
import type { BusChain, TrackChain } from '../../dsp/mix/types';
import { truePeakDb } from '../../dsp/mix/loudness';
import type { VpHit } from '../../dsp/vpHits';
import type { F0Track } from '../../dsp/types';
import { resample } from '../../dsp/resample';
import {
  assembleTrack, envelope, faderChain, gridShifts, gridVp, MIX_RATE, preChain, preKey, sessionBreaths, sessionF0, sessionHits,
  type PlacedAnalysis, type TrackPiece
} from './mixAudio';

/** What a track is made of. */
export interface TrackInput {
  readonly pieces: readonly TrackPiece[];
  readonly roomTone?: { readonly audio: Float32Array; readonly sr: number };
  readonly placed?: readonly PlacedAnalysis[];
  readonly a4?: number;
  /** Session seconds of every whole quarter note of the score (index = quarter), for the VP grid; absent: no grid. */
  readonly quarters?: Float64Array;
}

export interface MixTrack {
  readonly track: string;
  readonly chain: TrackChain;
}

export interface MixOptions {
  /** Instead of the bus's own target. */
  readonly target?: 'demo' | 'master';
  /** Meters of every track and of the bus (playback); exports leave them out. */
  readonly meters?: boolean;
}

export interface TrackResult {
  readonly track: string;
  readonly stats: TrackStats | null;
  /** The chain ran again for this mix (its pre-fader stages changed). */
  readonly processed: boolean;
  /** Post-fader peak per meter block. */
  readonly env: Float32Array | null;
  readonly peakDb: number;
}

export interface MixResult extends BusOut {
  readonly sr: number;
  readonly envL: Float32Array | null;
  readonly envR: Float32Array | null;
  readonly tracks: readonly TrackResult[];
  /** Master: the fixed gain that brought the true peak to the ceiling (dB, ≤ 0); 0 otherwise. */
  readonly peakGainDb: number;
  readonly ms: number;
}

interface Held {
  readonly x: Float32Array;
  readonly roomTone?: Float32Array;
  readonly breaths: readonly (readonly [number, number])[] | undefined;
  readonly f0?: F0Track;
  readonly hits?: readonly VpHit[];
  readonly quarters?: Float64Array;
  denoised: { readonly maxDb: number; readonly audio: Float32Array } | null;
  key: string | null;
  y: Float32Array | null;
  stats: TrackStats | null;
}

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** Peak of channels in dBFS. */
function peakDbOf(channels: readonly Float32Array[]): number {
  let p = 0;
  for (const c of channels) for (let i = 0; i < c.length; i += 1) { const a = Math.abs(c[i]!); if (a > p) p = a; }
  return p > 0 ? 20 * Math.log10(p) : -120;
}

export class MixEngine {
  private readonly held = new Map<string, Held>();

  constructor(readonly sr: number = MIX_RATE) {}

  /** A track's input (replaces what it had; its chain runs again at the next mix). Returns its length in samples. */
  setTrack(track: string, input: TrackInput): number {
    const x = assembleTrack(input.pieces, this.sr);
    const placed = input.placed ?? [];
    const room = input.roomTone === undefined ? undefined
      : input.roomTone.sr === this.sr ? input.roomTone.audio : resample(input.roomTone.audio, input.roomTone.sr, this.sr);
    const hits = placed.length > 0 ? sessionHits(placed) : [];
    this.held.set(track, {
      x,
      ...(room === undefined ? {} : { roomTone: room }),
      breaths: placed.length > 0 ? sessionBreaths(placed) : undefined,
      ...(placed.length > 0 ? { f0: sessionF0(placed, x.length / this.sr, input.a4 ?? 440) } : {}),
      ...(hits.length > 0 ? { hits } : {}),
      ...(input.quarters === undefined ? {} : { quarters: input.quarters }),
      denoised: null, key: null, y: null, stats: null
    });
    return x.length;
  }

  has(track: string): boolean { return this.held.has(track); }

  drop(track: string): void { this.held.delete(track); }

  /** The model's denoised input of a track (`null`: none); the next mix runs its chain again. */
  setDenoised(track: string, denoised: { readonly maxDb: number; readonly audio: Float32Array } | null): void {
    const h = this.held.get(track);
    if (h === undefined) return;
    h.denoised = denoised;
    h.key = null;
  }

  /** The chain's stats of a track, once it ran. */
  statsOf(track: string): TrackStats | null { return this.held.get(track)?.stats ?? null; }

  private ctxOf(h: Held, hits: readonly VpHit[] | undefined) {
    return {
      sr: this.sr,
      ...(h.roomTone === undefined ? {} : { roomTone: h.roomTone }),
      ...(h.breaths === undefined ? {} : { breaths: h.breaths }),
      ...(h.f0 === undefined ? {} : { f0: h.f0 }),
      ...(hits === undefined ? {} : { hits })
    };
  }

  /** Vocal percussion moved toward the score's grid by `vp.gridPercent` (with the hits where they now are); else as it is. */
  private onGrid(h: Held, x: Float32Array, chain: TrackChain): { readonly x: Float32Array; readonly hits: readonly VpHit[] | undefined } {
    const vp = chain.vp;
    if (vp === undefined || vp.gridPercent <= 0 || h.hits === undefined || h.quarters === undefined) return { x, hits: h.hits };
    const moved = gridVp(x, this.sr, h.hits, gridShifts(h.hits, h.quarters, vp.grid, vp.gridPercent));
    return { x: moved.audio, hits: moved.hits };
  }

  /** The input the chain sees: with the denoise model chosen, its result mixed with the dry input by `denoise.mix`. */
  private inputFor(h: Held, chain: TrackChain): { readonly x: Float32Array; readonly chain: TrackChain } {
    const model = (chain.denoise as { readonly model?: boolean }).model === true;
    if (!model || !chain.denoise.on || h.denoised === null || h.denoised.audio.length !== h.x.length) return { x: h.x, chain };
    const wet = chain.denoise.mix;
    const y = new Float32Array(h.x.length);
    const d = h.denoised.audio;
    for (let i = 0; i < y.length; i += 1) y[i] = wet * d[i]! + (1 - wet) * h.x[i]!;
    return { x: y, chain: { ...chain, denoise: { ...chain.denoise, on: false } } };
  }

  /** The pre-fader signal of a track under `chain`, run again only when its stages changed. */
  private pre(track: string, chain: TrackChain): { readonly y: Float32Array; readonly processed: boolean; readonly h: Held } {
    const h = this.held.get(track);
    if (h === undefined) throw new Error(`mix: no track ${track}`);
    const model = (chain.denoise as { readonly model?: boolean }).model === true && chain.denoise.on;
    const key = `${preKey(chain)}|${model && h.denoised !== null ? `m${h.denoised.maxDb}` : ''}`;
    if (h.y !== null && h.key === key) return { y: h.y, processed: false, h };
    const input = this.inputFor(h, chain);
    const grid = this.onGrid(h, input.x, input.chain);
    const out = processTrack(grid.x, preChain(input.chain), this.ctxOf(h, grid.hits));
    h.y = out.reverbSend;
    h.key = key;
    h.stats = out.stats ?? null;
    return { y: h.y, processed: true, h };
  }

  /** A track after its fader (stereo, panned, with its sends). */
  private faded(track: string, chain: TrackChain): { readonly out: TrackOut; readonly processed: boolean; readonly h: Held } {
    const p = this.pre(track, chain);
    return { out: processTrack(p.y, faderChain(chain), { sr: this.sr }), processed: p.processed, h: p.h };
  }

  /** THE MIX: every track (in this order) through its chain and fader, then the bus. Tracks without an input are left out. */
  mix(bus: BusChain, tracks: readonly MixTrack[], options: MixOptions = {}): MixResult {
    const t0 = now();
    const target = options.target ?? bus.target;
    const outs: TrackOut[] = [];
    const results: TrackResult[] = [];
    for (const t of tracks) {
      if (!this.held.has(t.track)) continue;
      const f = this.faded(t.track, t.chain);
      outs.push(f.out);
      results.push({
        track: t.track, stats: f.h.stats, processed: f.processed,
        env: options.meters === true ? envelope([f.out.left, f.out.right]) : null,
        peakDb: peakDbOf([f.out.left, f.out.right])
      });
    }
    const master = target === 'master';
    const busChain: BusChain = master ? { ...bus, target: 'master', limiter: { ...bus.limiter, on: false } } : { ...bus, target: 'demo' };
    let out = processBus(outs, busChain, this.sr);
    let peakGainDb = 0;
    if (master) {
      const tp = truePeakDb([out.left, out.right]);
      const ceiling = bus.limiter.ceilingDb;
      if (Number.isFinite(tp) && tp > ceiling) {
        peakGainDb = ceiling - tp;
        const k = 10 ** (peakGainDb / 20);
        for (let i = 0; i < out.left.length; i += 1) { out.left[i] = out.left[i]! * k; out.right[i] = out.right[i]! * k; }
        out = { ...out, lufs: out.lufs + peakGainDb, momentaryMaxLufs: out.momentaryMaxLufs + peakGainDb, shortTermMaxLufs: out.shortTermMaxLufs + peakGainDb, truePeakDb: tp + peakGainDb };
      }
    }
    return {
      ...out, sr: this.sr, tracks: results, peakGainDb,
      envL: options.meters === true ? envelope([out.left]) : null,
      envR: options.meters === true ? envelope([out.right]) : null,
      ms: now() - t0
    };
  }

  /** A track's input as it goes into its chain (dry: the takes on the time line, corrected when they were rendered). */
  input(track: string): Float32Array {
    const h = this.held.get(track);
    if (h === undefined) throw new Error(`mix: no track ${track}`);
    return h.x.slice();
  }

  /** A track's stem: stereo after the fader and the pan (no bus, no sends); `mono`: after the fader, before the pan. */
  stem(track: string, chain: TrackChain, mono = false): Float32Array[] {
    if (mono) {
      const p = this.pre(track, chain);
      const g = 10 ** (chain.gainDb / 20);
      const y = new Float32Array(p.y.length);
      for (let i = 0; i < y.length; i += 1) y[i] = p.y[i]! * g;
      return [y];
    }
    const f = this.faded(track, { ...chain, sends: { reverb: -120, delay: -120 } });
    return [f.out.left, f.out.right];
  }

  /** One take (or any input) through a chain, mono after the fader; without a chain only placed and resampled (dry). */
  oneOff(input: TrackInput, chain: TrackChain | null): Float32Array {
    const id = `\u0000oneoff`;
    this.setTrack(id, input);
    try {
      return chain === null ? this.input(id) : this.stem(id, chain, true)[0]!;
    } finally {
      this.drop(id);
    }
  }
}
