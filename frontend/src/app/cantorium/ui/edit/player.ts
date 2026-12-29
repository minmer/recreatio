/**
 * 2026-12-25 — LISTENING IN THE EDITOR (documentation/CANTORIUM.md "Editor"): the session's transport (`ui/session/transport.ts`)
 * plays through this driver while Edycja is open. A plain AudioContext: per track the pieces it plays (a comp's segments with their
 * equal-power crossfades, or one take), each piece as TWO sources running in step — the original and the corrected take — so A/B is
 * only a gain switch: bypass sets the original to exactly 1 and the corrected to 0 (a 5 ms ramp, then the original sample for sample).
 * Matched loudness (optional) lowers the corrected side by the level the render added. Loop by scheduling the region again ahead of
 * time; solo/mute by track gains; scrubbing plays short grains. A new corrected take (a preview) while playing takes over on the
 * same time line with a 12 ms crossfade (no jump, no gap). Browser glue (Web Audio).
 */

import { outputDelayS } from '../../engine/transport';
import type { LoopRegion, PlaybackDriver } from '../session/transport';

/** A stretch of one take on the session time line. */
export interface PlayPiece {
  readonly take: string;
  /** Session time of the take's first sample. */
  readonly at: number;
  /** Where it sounds (session s); the crossfades lie around these points (seconds long, equal power). */
  readonly from: number;
  readonly to: number;
  readonly fadeIn: number;
  readonly fadeOut: number;
}

export interface PlayTrack {
  readonly id: string;
  readonly audible: boolean;
  readonly pieces: readonly PlayPiece[];
}

/** Where the player's samples come from (the editor owns them). */
export interface PlayerSource {
  original(take: string): { readonly audio: Float32Array; readonly sr: number } | null;
  /** The corrected take (null: none — the original plays on both sides). `version` changes with every new corrected take. */
  corrected(take: string): { readonly audio: Float32Array; readonly version: number } | null;
  /** The corrected take's level against the original, dB. */
  levelDb(take: string): number;
  /** Load what these takes need before they sound (their samples). */
  prepare(takes: readonly string[]): Promise<void>;
}

interface Voice {
  readonly sources: AudioBufferSourceNode[];
  /** The side gains, then the piece's envelope (last). */
  readonly gains: GainNode[];
}

const FADE_STEPS = 32;
const RAMP = 0.005;
/** The crossfade when what plays is swapped while playing (s). */
const SWAP = 0.012;

/** An equal-power fade's gain at x ∈ [0, 1] (in: 0 → 1). */
const power = (x: number, rising: boolean): number => {
  const c = Math.min(1, Math.max(0, x));
  return rising ? Math.sin((c * Math.PI) / 2) : Math.cos((c * Math.PI) / 2);
};

export class EditPlayer implements PlaybackDriver {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private tracks: readonly PlayTrack[] = [];
  private bypass = false;
  private match = true;
  private readonly trackGains = new Map<string, GainNode>();
  private readonly origBuf = new Map<string, AudioBuffer>();
  private readonly corrBuf = new Map<string, { buffer: AudioBuffer; version: number }>();
  /** Side gains of every scheduled piece: [original, corrected]. */
  private sides: { take: string; orig: GainNode; corr: GainNode | null }[] = [];
  private voices: Voice[] = [];
  private playing: { from: number; loop: LoopRegion | null; t0: number; next: number; timer: ReturnType<typeof setInterval> | null } | null = null;
  private lastGrain = 0;

  constructor(private readonly src: PlayerSource) {}

  private context(): AudioContext {
    if (this.ctx === null) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private buffer(take: string, corrected: boolean): AudioBuffer | null {
    const ctx = this.context();
    const o = this.src.original(take);
    if (o === null) return null;
    if (!corrected) {
      let b = this.origBuf.get(take);
      if (b === undefined || b.length !== o.audio.length) {
        b = ctx.createBuffer(1, Math.max(1, o.audio.length), o.sr);
        b.copyToChannel(o.audio as Float32Array<ArrayBuffer>, 0);
        this.origBuf.set(take, b);
        if (this.origBuf.size > 12) this.origBuf.delete(this.origBuf.keys().next().value!);
      }
      return b;
    }
    const c = this.src.corrected(take);
    if (c === null) return null;
    const known = this.corrBuf.get(take);
    if (known !== undefined && known.version === c.version) return known.buffer;
    const b = ctx.createBuffer(1, Math.max(1, c.audio.length), o.sr);
    b.copyToChannel(c.audio as Float32Array<ArrayBuffer>, 0);
    this.corrBuf.set(take, { buffer: b, version: c.version });
    return b;
  }

  private trackGain(id: string, audible: boolean): GainNode {
    const ctx = this.context();
    let g = this.trackGains.get(id);
    if (g === undefined) {
      g = ctx.createGain();
      /* A new track starts at its level: a muted one never sounds for the first moments. */
      g.gain.value = audible ? 1 : 0;
      g.connect(this.master!);
      this.trackGains.set(id, g);
      return g;
    }
    g.gain.setTargetAtTime(audible ? 1 : 0, ctx.currentTime, 0.01);
    return g;
  }

  private sideLevels(take: string, hasCorr: boolean): { orig: number; corr: number } {
    if (!hasCorr) return { orig: 1, corr: 0 };
    if (this.bypass) return { orig: 1, corr: 0 };
    const db = this.match ? -this.src.levelDb(take) : 0;
    return { orig: 0, corr: 10 ** (Math.max(-12, Math.min(12, db)) / 20) };
  }

  /** Schedule the session stretch [a, b) to start sounding at context time `when` (`fadeIn`: its side gains rise over a moment). */
  private schedule(a: number, b: number, when: number, fadeIn = false): void {
    const ctx = this.context();
    for (const tr of this.tracks) {
      const out = this.trackGain(tr.id, tr.audible);
      for (const p of tr.pieces) {
        const lo = Math.max(a, p.from - p.fadeIn / 2), hi = Math.min(b, p.to + p.fadeOut / 2);
        if (hi - lo < 0.002) continue;
        const ob = this.buffer(p.take, false);
        if (ob === null) continue;
        const offset = lo - p.at;
        if (offset >= ob.duration) continue;
        const start = when + (lo - a);
        const dur = Math.min(hi - lo, ob.duration - Math.max(0, offset));
        const env = ctx.createGain();
        env.connect(out);
        this.envelope(env.gain, p, lo, hi, start);
        const cb = this.buffer(p.take, true);
        const lv = this.sideLevels(p.take, cb !== null);
        const play = (buf: AudioBuffer, level: number): { s: AudioBufferSourceNode; g: GainNode } => {
          const s = ctx.createBufferSource();
          s.buffer = buf;
          const g = ctx.createGain();
          const skip = offset < 0 ? -offset : 0;
          if (fadeIn) { g.gain.setValueAtTime(0, start + skip); g.gain.linearRampToValueAtTime(level, start + skip + SWAP); } else g.gain.value = level;
          s.connect(g); g.connect(env);
          s.start(start + skip, Math.max(0, offset), Math.max(0.001, dur - skip));
          return { s, g };
        };
        const o = play(ob, lv.orig);
        const c = cb === null ? null : play(cb, lv.corr);
        this.voices.push({ sources: c === null ? [o.s] : [o.s, c.s], gains: c === null ? [o.g, env] : [o.g, c.g, env] });
        this.sides.push({ take: p.take, orig: o.g, corr: c?.g ?? null });
      }
    }
  }

  /** The equal-power crossfades of a piece over the scheduled stretch [lo, hi) starting at context time `start`. */
  private envelope(g: AudioParam, p: PlayPiece, lo: number, hi: number, start: number): void {
    const at = (t: number) => start + (t - lo);
    const valueAt = (t: number): number => {
      let v = 1;
      if (p.fadeIn > 0) v *= power((t - (p.from - p.fadeIn / 2)) / p.fadeIn, true);
      if (p.fadeOut > 0) v *= power((t - (p.to - p.fadeOut / 2)) / p.fadeOut, false);
      return v;
    };
    const ramps: [number, number][] = [];
    if (p.fadeIn > 0) ramps.push([p.from - p.fadeIn / 2, p.from + p.fadeIn / 2]);
    if (p.fadeOut > 0) ramps.push([p.to - p.fadeOut / 2, p.to + p.fadeOut / 2]);
    /* A curve may not share its time with another event: the start value only when no curve starts there, curves one after another. */
    let cursor = lo;
    const clipped = ramps.map(([ra, rb]) => [Math.max(lo, ra), Math.min(hi, rb)] as const).filter(([a, b]) => b - a >= 0.001);
    if (clipped[0] === undefined || clipped[0][0] > lo + 1e-4) g.setValueAtTime(valueAt(lo), at(lo));
    for (const [ra, b] of clipped) {
      const a = Math.max(ra, cursor);
      if (b - a < 0.001) continue;
      const curve = new Float32Array(FADE_STEPS);
      for (let k = 0; k < FADE_STEPS; k += 1) curve[k] = valueAt(a + ((b - a) * k) / (FADE_STEPS - 1));
      try { g.setValueCurveAtTime(curve, at(a), b - a); } catch { g.linearRampToValueAtTime(valueAt(b), at(b)); }
      cursor = b + 1e-4;
    }
  }

  /** Fade every voice out from context time `at` (default now) and forget them. */
  private silence(at?: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const t = Math.max(ctx.currentTime, at ?? 0);
    for (const v of this.voices) {
      /* The side gains fall (linearly, against the new voices' rise); the piece's own envelope stays as it was. */
      for (const g of v.gains.slice(0, -1)) {
        try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + SWAP); } catch { g.gain.value = 0; }
      }
      for (const s of v.sources) { try { s.stop(t + SWAP + 0.005); } catch { /* not started */ } }
    }
    this.voices = [];
    this.sides = [];
  }

  /** The end of everything that plays (session s). */
  private end(): number {
    let e = 0;
    for (const tr of this.tracks) for (const p of tr.pieces) e = Math.max(e, p.to);
    return e;
  }

  /** Whether the browser lets this page sound: until somebody has touched it, it may not (then this says no, after a moment). Once somebody
   *  has, it only takes as long as the headphones need to start (wireless ones: seconds). */
  async allowed(ms = 1000, touchedMs = 10_000): Promise<boolean> {
    const ctx = this.context(), t0 = performance.now(), runs = (): boolean => ctx.state === 'running';
    if (runs()) return true;
    void ctx.resume().catch(() => undefined);
    while (!runs() && performance.now() - t0 < (navigator.userActivation?.hasBeenActive === true ? touchedMs : ms)) await new Promise((r) => setTimeout(r, 20));
    return runs();
  }

  /** Inside a press: the page may sound from now on. */
  wake(): void { const ctx = this.context(); if (ctx.state !== 'running') void ctx.resume().catch(() => undefined); }

  /** Samples came that were not there when this began to play: they join in from the playhead on. */
  joinIn(): void { this.restart(); }

  /* -- the driver ------------------------------------------------------------------------------------------------------------ */

  async start(from: number, loop: LoopRegion | null): Promise<void> {
    const ctx = this.context();
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
    await this.src.prepare([...new Set(this.tracks.flatMap((t) => t.pieces.map((p) => p.take)))]).catch(() => undefined);
    this.halt();
    const t0 = ctx.currentTime + 0.04;
    const first = loop === null ? Infinity : loop.to;
    this.schedule(from, first, t0);
    const state = { from, loop, t0, next: loop === null ? Infinity : t0 + (loop.to - from), timer: null as ReturnType<typeof setInterval> | null };
    if (loop !== null) {
      state.timer = setInterval(() => {
        const c = this.ctx;
        if (c === null || this.playing !== state) return;
        while (state.next - c.currentTime < 0.6) {
          this.schedule(loop.from, loop.to, state.next);
          state.next += loop.to - loop.from;
        }
      }, 150);
    }
    this.playing = state;
  }

  private halt(): void {
    if (this.playing?.timer != null) clearInterval(this.playing.timer);
    this.playing = null;
    this.silence();
  }

  stop(): void {
    this.halt();
  }

  now(): number | null {
    const p = this.playing, ctx = this.ctx;
    if (p === null || ctx === null) return null;
    const heard = ctx.currentTime - p.t0 - outputDelayS(ctx);
    const el = Math.max(0, heard);
    if (p.loop !== null) {
      const first = p.loop.to - p.from, len = p.loop.to - p.loop.from;
      return el < first ? p.from + el : p.loop.from + ((el - first) % Math.max(0.05, len));
    }
    const t = p.from + el;
    return t > this.end() + 0.05 ? null : t;
  }

  /* -- what plays ------------------------------------------------------------------------------------------------------------ */

  /** The session time the scheduled sound reaches at context time `at` (what plays there, before the output latency). */
  private scheduledAt(at: number): number | null {
    const p = this.playing;
    if (p === null) return null;
    const el = at - p.t0;
    if (p.loop === null) return p.from + el;
    const first = p.loop.to - p.from, len = Math.max(0.05, p.loop.to - p.loop.from);
    return el < first ? p.from + el : p.loop.from + ((el - first) % len);
  }

  /**
   * What plays changed (a new corrected take, other pieces) while playing: the new sound takes over on the same time line a moment
   * from now, crossfaded over a few milliseconds — no jump, no gap. A loop's next rounds are scheduled again from there.
   */
  private restart(): void {
    const p = this.playing, ctx = this.ctx;
    if (p === null || ctx === null) return;
    const when = ctx.currentTime + 0.03;
    const pos = this.scheduledAt(when);
    if (pos === null) return;
    this.silence(when);
    const until = p.loop === null ? Infinity : p.loop.to;
    if (pos < until) this.schedule(pos, until, when, true);
    if (p.loop !== null) p.next = when + (p.loop.to - pos);
  }

  /** The tracks and their pieces; while playing, a change of the pieces starts again from the playhead (audibility only fades). */
  setTracks(tracks: readonly PlayTrack[]): void {
    const shape = (list: readonly PlayTrack[]) => JSON.stringify(list.map((t) => [t.id, t.pieces]));
    const same = shape(tracks) === shape(this.tracks);
    this.tracks = tracks;
    if (this.ctx === null) return;
    if (same) { for (const t of tracks) this.trackGain(t.id, t.audible); return; }
    this.restart();
  }

  /** A new corrected take (its version changed): heard from the playhead on. */
  correctedChanged(take: string): void {
    this.corrBuf.delete(take);
    if (this.playing !== null && this.tracks.some((t) => t.pieces.some((p) => p.take === take))) this.restart();
  }

  private applySides(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const t = ctx.currentTime;
    for (const s of this.sides) {
      const lv = this.sideLevels(s.take, s.corr !== null);
      s.orig.gain.cancelScheduledValues(t);
      s.orig.gain.setValueAtTime(s.orig.gain.value, t);
      s.orig.gain.linearRampToValueAtTime(lv.orig, t + RAMP);
      if (s.corr !== null) {
        s.corr.gain.cancelScheduledValues(t);
        s.corr.gain.setValueAtTime(s.corr.gain.value, t);
        s.corr.gain.linearRampToValueAtTime(lv.corr, t + RAMP);
      }
    }
  }

  /** A/B: true plays the original exactly. */
  setBypass(on: boolean): void {
    if (this.bypass === on) return;
    this.bypass = on;
    this.applySides();
  }

  /** Matched loudness for the corrected side. */
  setMatch(on: boolean): void {
    if (this.match === on) return;
    this.match = on;
    this.applySides();
  }

  /** A short grain of what plays at session time `t` (scrubbing the ruler). */
  scrub(t: number): void {
    const ctx = this.context();
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    const nowMs = performance.now();
    if (nowMs - this.lastGrain < 45 || this.playing !== null) return;
    this.lastGrain = nowMs;
    const len = 0.08, when = ctx.currentTime + 0.01;
    for (const tr of this.tracks) {
      if (!tr.audible) continue;
      for (const p of tr.pieces) {
        if (t < p.from || t >= p.to) continue;
        const buf = (this.bypass ? null : this.buffer(p.take, true)) ?? this.buffer(p.take, false);
        if (buf === null) continue;
        const off = t - p.at;
        if (off < 0 || off >= buf.duration) continue;
        const s = ctx.createBufferSource();
        s.buffer = buf;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(0.9, when + 0.01);
        g.gain.setValueAtTime(0.9, when + len - 0.015);
        g.gain.linearRampToValueAtTime(0, when + len);
        s.connect(g); g.connect(this.master!);
        s.start(when, off, len);
      }
    }
  }

  dispose(): void {
    this.halt();
    this.origBuf.clear();
    this.corrBuf.clear();
    this.trackGains.clear();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
  }
}
