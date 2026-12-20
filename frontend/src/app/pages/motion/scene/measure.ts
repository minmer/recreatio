/**
 * WHAT A VALUE DID OVER TIME — the words of goals, checks and displays that look back (pure, no drawing):
 *
 * <code>
 *   now(x) min(x) max(x) avg(x) rms(x)    the value now; its smallest, largest, mean, effective value since the start
 *   period(x) freq(x)                     how long one swing takes (s), how many there are in a second — 0: it does not swing
 *   high(x) low(x)                        how long the last whole phase above (below) the middle lasted (s)
 *   above(x, level)                       how long x was above the level, altogether (s)
 *   happened(c) times(c) since(c)         was the condition ever true, how often it became true, for how long it has been true
 * </code>
 *
 * "Since the start" means: since the parts were last changed (a wire, a value) — or since the beginning of the run. With
 * more arguments `min`, `max` stay what they are (`max(a, b)`), and over parts as well (`max(led, i)`).
 */

import { toNum, truth, type Env, type Val } from '../expr';

/** How many arguments make the word look back. */
export const MEASURES: Readonly<Record<string, number>> = {
  now: 1, min: 1, max: 1, avg: 1, rms: 1, period: 1, freq: 1, high: 1, low: 1, above: 2, happened: 1, times: 1, since: 1
};

type Run = (env: Env) => Val;

interface Turn { readonly t: number; readonly range: number }

/** The history of one value in one place — running sums, and when it last crossed its middle. */
class Track {
  private readonly from: number;
  private t: number;
  private v: number;
  private lo: number;
  private hi: number;
  private sum = 0;
  private squares = 0;
  private over = 0;
  private side = -1;
  private ups: Turn[] = [];
  private downs: Turn[] = [];
  private highs = 0;
  private lows = 0;
  private count = 0;
  private begun: number | null = null;

  constructor(t: number, v: number, private level: number) {
    this.from = t;
    this.t = t;
    this.v = v;
    this.lo = v;
    this.hi = v;
    if (v !== 0) { this.count = 1; this.begun = t; }
  }

  add(t: number, v: number, level: number): void {
    const dt = Math.max(0, t - this.t);
    if (dt > 0) {
      this.sum += (dt * (this.v + v)) / 2;
      this.squares += (dt * (this.v * this.v + this.v * v + v * v)) / 3;
      const a = this.v > this.level;
      const b = v > level;
      this.over += a && b ? dt : a !== b && v !== this.v ? dt * Math.max(0, Math.min(1, Math.abs((b ? v - level : this.v - this.level) / (v - this.v)))) : 0;
    }
    if (v < this.lo) this.lo = v;
    if (v > this.hi) this.hi = v;
    if (v !== 0 && this.v === 0) { this.count += 1; this.begun = t; } else if (v === 0) this.begun = null;
    this.turn(t, v);
    this.t = t;
    this.v = v;
    this.level = level;
  }

  /** Up through the middle, down through the middle — with some play, so a ripple does not count. */
  private turn(t: number, v: number): void {
    const range = this.hi - this.lo;
    if (!(range > 0)) return;
    const mid = this.lo + range / 2;
    const at = (): number => (v === this.v ? t : this.t + (t - this.t) * Math.max(0, Math.min(1, (mid - this.v) / (v - this.v))));
    if (this.side !== 1 && v > this.lo + range * 0.6) {
      this.side = 1;
      this.ups.push({ t: at(), range });
      const down = this.downs[this.downs.length - 1];
      if (down !== undefined && down.range >= range * 0.6) this.lows = this.ups[this.ups.length - 1]!.t - down.t;
      if (this.ups.length > 8) this.ups.shift();
    } else if (this.side !== 0 && v < this.lo + range * 0.4) {
      const was = this.side;
      this.side = 0;
      if (was < 0) return;
      this.downs.push({ t: at(), range });
      const up = this.ups[this.ups.length - 1];
      if (up !== undefined && up.range >= range * 0.6) this.highs = this.downs[this.downs.length - 1]!.t - up.t;
      if (this.downs.length > 8) this.downs.shift();
    }
  }

  private period(): number {
    const range = this.hi - this.lo;
    let own = this.ups.filter((u) => u.range >= range * 0.6);
    if (own.length < 2) return 0;
    /* The first swing often starts from rest — with enough of them it does not count. */
    if (own.length > 2) own = own.slice(1);
    own = own.slice(-5);
    const mean = (own[own.length - 1]!.t - own[0]!.t) / (own.length - 1);
    return this.t - own[own.length - 1]!.t > 2.5 * mean ? 0 : mean;
  }

  read(name: string): number {
    const span = this.t - this.from;
    switch (name) {
      case 'min': return this.lo;
      case 'max': return this.hi;
      case 'avg': return span > 0 ? this.sum / span : this.v;
      case 'rms': return span > 0 ? Math.sqrt(this.squares / span) : Math.abs(this.v);
      case 'period': return this.period();
      case 'freq': { const p = this.period(); return p > 0 ? 1 / p : 0; }
      case 'high': return this.highs;
      case 'low': return this.lows;
      case 'above': return this.over;
      case 'happened': return this.count > 0 ? 1 : 0;
      case 'times': return this.count;
      case 'since': return this.begun === null ? 0 : this.t - this.begun;
      default: return this.v;
    }
  }
}

interface Measure {
  readonly value: Run;
  readonly level: Run | null;
  readonly condition: boolean;
  /** Where it is followed from the start (the whole scene, or every part of a kind); inside `all(led, …)`: from the first look. */
  readonly homes: () => readonly Env[];
  tracks: Map<Env, Track>;
}

const CONDITIONS = new Set(['happened', 'times', 'since']);
const finite = (v: Val): number => { const n = toNum(v); return Number.isFinite(n) ? n : 0; };

export class Measures {
  private readonly list: Measure[] = [];
  /** 2026-12-21 — when it began anew (simulated seconds). */
  since = 0;
  constructor(private readonly clock: Env) {}

  get any(): boolean { return this.list.length > 0; }

  /** A word of an expression (`expr.ts`: `CompileOptions.measure`) — `homes`: whose history it is. */
  make(name: string, args: readonly Run[], nested: boolean, homes: () => readonly Env[]): Run {
    const value = args[0]!;
    if (name === 'now') return value;
    const m: Measure = { value, level: args[1] ?? null, condition: CONDITIONS.has(name), homes: nested ? () => [] : homes, tracks: new Map() };
    this.list.push(m);
    return (env) => (m.tracks.get(env) ?? this.start(m, env)).read(name);
  }

  private start(m: Measure, env: Env): Track {
    const made = new Track(toNum(this.clock.t), this.valueOf(m, env), m.level === null ? 0 : finite(m.level(env)));
    m.tracks.set(env, made);
    return made;
  }

  private valueOf(m: Measure, env: Env): number {
    const v = m.value(env);
    return m.condition ? (truth(v) ? 1 : 0) : finite(v);
  }

  /** From here on anew (the parts were changed, the run began). */
  reset(): void {
    this.since = toNum(this.clock.t);
    for (const m of this.list) { m.tracks = new Map(); for (const env of m.homes()) this.start(m, env); }
  }

  /** After every step of time (and every change): the values as they are now. */
  sample(): void {
    const t = toNum(this.clock.t);
    for (const m of this.list) for (const [env, track] of m.tracks) track.add(t, this.valueOf(m, env), m.level === null ? 0 : finite(m.level(env)));
  }
}
