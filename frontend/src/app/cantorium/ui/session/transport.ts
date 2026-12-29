/**
 * 2026-12-25 — THE SESSION'S TRANSPORT (documentation/CANTORIUM.md "Where it lives"): one small store per session, shared by every
 * mode of the session screen — Nagrywanie, Edycja and Miks move and read the same playhead, loop region and metronome flag. It holds
 * no audio. A mode that plays sound registers a PLAYBACK DRIVER and the transport bar's play/stop go to it; without a driver the
 * playhead runs on the clock (silently), so a canvas can still follow it. A take being recorded drives the playhead with `follow`.
 *
 * <code>
 *   const tr = transportOf(sessionId)        one per session, kept for the life of the tab
 *   const s = useTransport(tr)                the state (below), redrawn on every change (React)
 *   tr.now()                                  the playhead in session seconds — live while playing (read it in animation frames)
 *   usePlayhead(tr, (t) => draw(t))           calls back every animation frame while playing and once after each change
 *   await tr.play(from?)                      start at `from` (default: the position); with loopOn inside the loop region
 *   await tr.listen(from)                     hear something in between: when it ends or is stopped, the playhead stands where it stood
 *                                             before (a seek meanwhile moves that place)
 *   tr.stop()                                 stop where it is (a take being followed is stopped as well)
 *   tr.toggle()                               play or stop
 *   tr.seek(t)                                move the playhead (while playing: go on from there)
 *   tr.setLoop({ from, to } | null)           the loop region (the record mode's punch and cycle use the same region)
 *   tr.setLoopOn(on)                          playback repeats the region
 *   tr.setMetronome(on)                       the click flag the drivers read (the frame keeps it equal to the session's click)
 *   tr.setEnd(seconds)                        the length of the time line (Infinity: open, free mode)
 *   const off = tr.setDriver(driver)          a mode's audio; the last one set plays; `off()` takes it away (stopping it first)
 *   tr.follow(run, recording?)                something already sounding (a take) drives the playhead until it ends or is stopped
 * </code>
 *
 * State: `{ playing, starting, recording, position, back, loop, loopOn, metronome, end, driver }` — `starting`: asked to play, not sounding yet; `position` is where the playhead stands when
 * stopped, and where it started while playing. A driver is `{ start(from, loop), stop(), now() }`: `start` may be async (decoding),
 * `now()` is the session time being heard, or null once its audio ended by itself (then the transport stops at that point).
 * Pure apart from `performance.now()` and `requestAnimationFrame` in the hooks.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useEffect, useRef, useSyncExternalStore } from 'react';

export interface LoopRegion {
  readonly from: number;
  readonly to: number;
}

export interface PlaybackDriver {
  /** Begin sound at session time `from`; with `loop`, repeat that region. */
  start(from: number, loop: LoopRegion | null): Promise<void> | void;
  stop(): void;
  /** The session time being heard now; null: the audio ended by itself. */
  now(): number | null;
}

/** Something already sounding that drives the playhead (a take while it is recorded). */
export interface FollowRun {
  now(): number | null;
  stop(): void;
}

interface TransportState {
  readonly playing: boolean;
  /** Asked to play and not sounding yet (a seek while playing passes through it as well). */
  readonly starting: boolean;
  readonly recording: boolean;
  readonly position: number;
  /** While something is heard in between (`listen`): where the playhead stands again afterwards. */
  readonly back: number | null;
  readonly loop: LoopRegion | null;
  readonly loopOn: boolean;
  readonly metronome: boolean;
  readonly end: number;
  /** A mode registered audio (false: the playhead runs silently). */
  readonly driver: boolean;
}

const clockS = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now()) / 1000;

/** A time inside a loop region (playback that runs past its end comes back to its start). Pure. */
export function wrapLoop(t: number, loop: LoopRegion): number {
  const len = loop.to - loop.from;
  if (!(len > 0) || t < loop.to) return t;
  return loop.from + ((t - loop.from) % len);
}

/** A loop region in order, at least 50 ms long, inside the time line; null when nothing is left. Pure. */
export function cleanLoop(region: LoopRegion | null, end: number): LoopRegion | null {
  if (region === null) return null;
  const a = Math.max(0, Math.min(region.from, region.to));
  const b = Math.min(Number.isFinite(end) ? end : Number.POSITIVE_INFINITY, Math.max(region.from, region.to));
  return b - a >= 0.05 ? { from: a, to: b } : null;
}

export class SessionTransport {
  private s: TransportState = { playing: false, starting: false, recording: false, position: 0, back: null, loop: null, loopOn: false, metronome: true, end: Number.POSITIVE_INFINITY, driver: false };
  private readonly listeners = new Set<() => void>();
  private readonly drivers: PlaybackDriver[] = [];
  /** What drives the playhead now: the active driver, a followed run, or the clock from `clockAt`. */
  private source: { kind: 'driver'; driver: PlaybackDriver } | { kind: 'follow'; run: FollowRun } | { kind: 'clock'; at: number; from: number } | null = null;
  private watch: ReturnType<typeof setInterval> | null = null;
  private serial = 0;
  /** The last playhead time read while playing (where a run that ended by itself stops). */
  private lastSeen = 0;

  readonly state = (): TransportState => this.s;

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  private set(patch: Partial<TransportState>): void {
    this.s = { ...this.s, ...patch };
    for (const fn of [...this.listeners]) fn();
  }

  private get loopNow(): LoopRegion | null {
    return this.s.loopOn ? this.s.loop : null;
  }

  /** The playhead in session seconds (live while playing). */
  now(): number {
    const src = this.source;
    if (!this.s.playing || src === null) return this.s.position;
    let t: number | null;
    if (src.kind === 'driver') t = src.driver.now();
    else if (src.kind === 'follow') t = src.run.now();
    else {
      const raw = src.from + (clockS() - src.at);
      const loop = this.loopNow;
      t = loop !== null && src.from >= loop.from && src.from < loop.to ? wrapLoop(raw, loop) : raw;
      if (t >= this.s.end) t = null;
    }
    if (t === null) {
      /* Ended by itself: stand where it ended (the end of the time line, or the last time heard). */
      queueMicrotask(() => this.ended());
      return Math.min(this.s.end, this.lastSeen);
    }
    this.lastSeen = t;
    return t;
  }

  private ended(): void {
    if (!this.s.playing) return;
    this.halt(Math.min(this.s.end, this.lastSeen));
  }

  private halt(at: number): void {
    const src = this.source;
    this.source = null;
    if (this.watch !== null) { clearInterval(this.watch); this.watch = null; }
    if (src?.kind === 'driver') src.driver.stop();
    else if (src?.kind === 'follow') src.run.stop();
    this.set({ playing: false, recording: false, position: Math.max(0, this.s.back ?? at), back: null });
  }

  private watchEnd(): void {
    if (this.watch !== null) clearInterval(this.watch);
    /* Nobody may be drawing: a slow look now and then still notices the end. */
    this.watch = setInterval(() => { if (this.s.playing) this.now(); }, 250);
  }

  /** Start playing at `from` (default: the position). */
  async play(from?: number): Promise<void> {
    await this.begin(from, null);
  }

  /** Hear something in between: afterwards the playhead stands where it stood before. */
  async listen(from: number): Promise<void> {
    await this.begin(from, this.s.back ?? this.now());
  }

  private async begin(from: number | undefined, back: number | null): Promise<void> {
    const serial = (this.serial += 1);
    if (this.s.playing) this.halt(this.now());
    let at = Math.max(0, from ?? this.s.position);
    if (Number.isFinite(this.s.end) && at >= this.s.end) at = 0;
    const loop = this.loopNow;
    if (loop !== null && (at < loop.from || at >= loop.to)) at = loop.from;
    const driver = this.drivers[this.drivers.length - 1];
    this.lastSeen = at;
    if (driver !== undefined) {
      this.set({ position: at, starting: true, back });
      try {
        await driver.start(at, loop);
      } catch (e) {
        if (serial === this.serial) this.set({ starting: false, position: back ?? at, back: null });
        throw e;
      }
      /* Another play or stop came while the driver was starting. */
      if (serial !== this.serial) { driver.stop(); return; }
      this.source = { kind: 'driver', driver };
    } else {
      this.source = { kind: 'clock', at: clockS(), from: at };
    }
    this.set({ playing: true, starting: false, position: at, back });
    this.watchEnd();
  }

  stop(): void {
    this.serial += 1;
    if (!this.s.playing) {
      if (this.s.starting) this.set({ starting: false, position: this.s.back ?? this.s.position, back: null });
      return;
    }
    this.halt(this.now());
  }

  toggle(): void {
    if (this.s.playing) this.stop();
    else void this.play();
  }

  seek(t: number): void {
    const at = Math.max(0, Number.isFinite(this.s.end) ? Math.min(t, this.s.end) : t);
    if ((this.s.playing || this.s.starting) && this.source?.kind !== 'follow') { void this.begin(at, this.s.back === null ? null : at); return; }
    if (!this.s.playing) this.set({ position: at });
  }

  setLoop(region: LoopRegion | null): void {
    this.set({ loop: cleanLoop(region, this.s.end) });
  }

  setLoopOn(on: boolean): void {
    this.set({ loopOn: on });
  }

  setMetronome(on: boolean): void {
    if (this.s.metronome !== on) this.set({ metronome: on });
  }

  setEnd(seconds: number): void {
    const end = seconds > 0 ? seconds : Number.POSITIVE_INFINITY;
    if (end === this.s.end) return;
    this.set({ end, loop: cleanLoop(this.s.loop, end), position: Math.min(this.s.position, Number.isFinite(end) ? end : this.s.position) });
  }

  /** A mode's audio. The last one set plays; the returned function takes it away again. */
  setDriver(driver: PlaybackDriver): () => void {
    this.drivers.push(driver);
    this.set({ driver: true });
    return () => {
      const i = this.drivers.lastIndexOf(driver);
      if (i < 0) return;
      if (this.source?.kind === 'driver' && this.source.driver === driver) this.halt(this.now());
      this.drivers.splice(i, 1);
      this.set({ driver: this.drivers.length > 0 });
    };
  }

  /** Something already sounding drives the playhead until it ends (`now()` null) or is stopped. */
  follow(run: FollowRun, recording = false): void {
    this.serial += 1;
    if (this.s.playing) this.halt(this.now());
    this.set({ starting: false, back: null });
    this.source = { kind: 'follow', run };
    this.lastSeen = run.now() ?? this.s.position;
    this.set({ playing: true, recording, position: this.lastSeen });
    this.watchEnd();
  }
}

const transports = new Map<string, SessionTransport>();

/** The transport of a session (one per session for the life of the tab). */
export function transportOf(sessionId: string): SessionTransport {
  let tr = transports.get(sessionId);
  if (tr === undefined) { tr = new SessionTransport(); transports.set(sessionId, tr); }
  return tr;
}

/** The transport's state, redrawn on every change. */
export function useTransport(tr: SessionTransport): TransportState {
  return useSyncExternalStore(tr.subscribe, tr.state, tr.state);
}

/** `draw(t)` every animation frame while playing, and once after every change of the state (seek, stop). */
export function usePlayhead(tr: SessionTransport, draw: (t: number) => void): void {
  const fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      fn.current(tr.now());
      frame = tr.state().playing ? requestAnimationFrame(tick) : 0;
    };
    const changed = () => { if (frame === 0) tick(); else fn.current(tr.now()); };
    const off = tr.subscribe(changed);
    tick();
    return () => { off(); if (frame !== 0) cancelAnimationFrame(frame); };
  }, [tr]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  for (const one of transports.values()) one.stop(); transports.clear();
});
