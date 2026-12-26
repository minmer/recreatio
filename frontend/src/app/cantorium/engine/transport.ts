/**
 * 2026-12-25 — THE TRANSPORT (documentation/CANTORIUM.md "Recording engine", order §1.5): how a take is laid out in time — a
 * reference tone, the count-in, the pre-roll, the punch region with its crossfades, the cycle (a loop region recorded into one
 * take lane per pass), the auto-stop at the region's end or after a stretch of silence — and the mapping between the three
 * clocks:
 *
 *   context time   the AudioContext's clock (s); everything is scheduled on it, sample-accurately;
 *   transport time τ = context time − t0, where t0 is the moment the take was started (the reference tone, else the count-in, begins);
 *   session time   the score's time line (s). τ < lead runs before the music (count-in), linearly backwards from `playFrom`.
 *
 * A recorded sample at context time T captured what was played at T − latency (the measured round trip), so a take is placed at
 * `sessionAt(plan, T₀ − t0 − latency)`. Recording starts with the count-in (a breath before the first note is part of the take),
 * so a take may begin before session time 0. Pure.
 */

import type { CompSegment } from '../store/model';

/* -- the plan of a take ------------------------------------------------------------------------------------------------------- */

export interface TakeRequest {
  /** Session time where the take is meant to start (the punch-in point, the loop start, or the start). */
  readonly from: number;
  /** Punch-out / loop end; null or absent: to `end`. */
  readonly to?: number | null;
  /** The end of the music (score length; free mode: as long as wanted — pass Infinity). */
  readonly end: number;
  /** The music plays this long before `from`. */
  readonly preRollS: number;
  /** Clicks only, before the music (`countInSeconds` of `headphoneMix.ts`). */
  readonly countInS: number;
  /** A reference tone before the count-in (0: none). */
  readonly referenceS?: number;
  /** `from`..`to` is a punch region: only it replaces the lane underneath (with crossfades of `fadeMs`). */
  readonly punch?: boolean;
  /** Loop `from`..`to`, one take lane per pass. */
  readonly cycle?: boolean;
  /** Cycle: stop after this many passes (absent: until stopped). */
  readonly passes?: number;
  readonly fadeMs?: number;
  /** Keep recording this long after the end (a release, a breath). */
  readonly tailS?: number;
  /** Record the count-in too (default true). */
  readonly recordCountIn?: boolean;
}

export interface TakePlan {
  readonly referenceS: number;
  readonly countInS: number;
  readonly preRollS: number;
  /** τ where the music starts (= referenceS + countInS). */
  readonly lead: number;
  /** Session time at τ = lead. */
  readonly playFrom: number;
  /** τ where recording starts and stops (stop null: until stopped). */
  readonly recordFrom: number;
  readonly recordTo: number | null;
  readonly punch: { readonly from: number; readonly to: number; readonly fadeMs: number } | null;
  readonly cycle: { readonly from: number; readonly to: number; readonly passes: number | null } | null;
  readonly end: number;
}

const DEFAULT_FADE_MS = 10;
const DEFAULT_TAIL_S = 0.5;

export function planTake(req: TakeRequest): TakePlan {
  const referenceS = Math.max(0, req.referenceS ?? 0);
  const countInS = Math.max(0, req.countInS);
  const preRollS = Math.max(0, req.preRollS);
  const lead = referenceS + countInS;
  const fadeMs = req.fadeMs ?? DEFAULT_FADE_MS;
  const tail = req.tailS ?? DEFAULT_TAIL_S;
  const to = Math.min(req.end, req.to ?? req.end);
  const playFrom = req.from - preRollS;
  const recordFrom = req.recordCountIn === false ? lead : referenceS;
  if (req.cycle === true && Number.isFinite(to) && to > req.from) {
    const passes = req.passes !== undefined && req.passes > 0 ? Math.round(req.passes) : null;
    const tauA = lead + preRollS;
    return {
      referenceS, countInS, preRollS, lead, playFrom, recordFrom,
      recordTo: passes === null ? null : tauA + passes * (to - req.from) + tail,
      punch: null, cycle: { from: req.from, to, passes }, end: req.end
    };
  }
  const recordTo = Number.isFinite(to) ? lead + (to - playFrom) + tail : null;
  return {
    referenceS, countInS, preRollS, lead, playFrom, recordFrom, recordTo,
    punch: req.punch === true && Number.isFinite(to) && to > req.from ? { from: req.from, to, fadeMs } : null, cycle: null, end: req.end
  };
}

/**
 * A RETAKE OF ONE PLACE (the control room, documentation/CANTORIUM.md): the music from `preRollS` before it, the recording from `marginS`
 * before `from` to `marginS` after `to` — both as SESSION times of the recorded sound, so the measured latency is added to when the
 * capture starts and stops, and the take's first sample lies exactly at `from − marginS`.
 */
export function planRetake(o: { readonly from: number; readonly to: number; readonly end: number; readonly preRollS: number; readonly countInS: number; readonly marginS: number; readonly latencyS: number }): TakePlan {
  const p = planTake({ from: o.from, to: o.to, end: Math.max(o.end, o.to), preRollS: o.preRollS, countInS: o.countInS, tailS: o.marginS });
  const recordFrom = Math.max(0, p.lead + p.preRollS - o.marginS + o.latencyS);
  return { ...p, recordFrom, recordTo: p.recordTo === null ? null : p.recordTo + o.latencyS };
}

/** Session time at transport time τ (and the cycle pass, 0 without a cycle). */
export function sessionAt(plan: TakePlan, tau: number): { readonly session: number; readonly pass: number } {
  const linear = plan.playFrom + (tau - plan.lead);
  const c = plan.cycle;
  if (c === null) return { session: linear, pass: 0 };
  const tauA = plan.lead + plan.preRollS;
  if (tau < tauA) return { session: linear, pass: 0 };
  const len = c.to - c.from;
  const pass = Math.floor((tau - tauA) / len);
  return { session: c.from + (tau - tauA - pass * len), pass };
}

/** Transport time τ of a session time (in a cycle: in pass `pass`). */
export function tauAt(plan: TakePlan, session: number, pass = 0): number {
  const c = plan.cycle;
  if (c === null || session < c.from) return plan.lead + (session - plan.playFrom);
  return plan.lead + plan.preRollS + pass * (c.to - c.from) + (session - c.from);
}

/**
 * How long after its context time a scheduled sound is heard, s: the context's own processing (`baseLatency`) plus the way to the
 * device (`outputLatency`) — what the browser reports (an output through an <audio> element adds a buffer it does not). A
 * playhead shows the session time being heard: the scheduled one minus this.
 */
export function outputDelayS(ctx: { readonly baseLatency?: number; readonly outputLatency?: number }): number {
  const base = ctx.baseLatency ?? 0, out = ctx.outputLatency ?? 0;
  return (Number.isFinite(base) ? Math.max(0, base) : 0) + (Number.isFinite(out) ? Math.max(0, out) : 0);
}

/** Session time of a take's first sample: `startAt` its context time, `t0` the take's start, latency taken off. */
export function placeTake(plan: TakePlan, t0: number, startAt: number, latencyMs: number): number {
  return sessionAt(plan, startAt - t0 - latencyMs / 1000).session;
}

/* -- cycle lanes -------------------------------------------------------------------------------------------------------------- */

export interface Lane {
  readonly pass: number;
  /** First sample in the continuous capture, and how many. */
  readonly start: number;
  readonly length: number;
  /** Session time of the lane's first sample (latency compensated). */
  readonly at: number;
  /** The pass was stopped before the loop end. */
  readonly partial: boolean;
}

/**
 * Cut a continuous cycle recording into one lane per pass: pass k covers the loop with `marginS` on both sides (for the
 * crossfades of the comp); pass 0 also keeps the count-in and the pre-roll. A last pass shorter than `minS` of music is left out.
 */
export function cycleLanes(plan: TakePlan, t0: number, startAt: number, frames: number, sr: number, latencyMs: number, marginS = 0.25, minS = 0.5): Lane[] {
  const c = plan.cycle;
  if (c === null) {
    return [{ pass: 0, start: 0, length: frames, at: placeTake(plan, t0, startAt, latencyMs), partial: false }];
  }
  const len = c.to - c.from;
  const lat = latencyMs / 1000;
  const tau0 = startAt - t0;
  /* Sample index whose sound was played at transport time τ. */
  const sampleOf = (tau: number): number => Math.round((tau + lat - tau0) * sr);
  const tauA = plan.lead + plan.preRollS;
  const lanes: Lane[] = [];
  for (let k = 0; ; k += 1) {
    const musicFrom = sampleOf(tauA + k * len);
    if (musicFrom >= frames) break;
    const from = k === 0 ? 0 : Math.max(0, sampleOf(tauA + k * len - marginS));
    const want = sampleOf(tauA + (k + 1) * len + marginS);
    const to = Math.min(frames, want);
    const partial = to < sampleOf(tauA + (k + 1) * len);
    if (partial && (to - musicFrom) / sr < minS) break;
    const at = k === 0 ? placeTake(plan, t0, startAt, latencyMs) : c.from - (musicFrom - from) / sr;
    lanes.push({ pass: k, start: from, length: to - from, at, partial });
    if (plan.cycle?.passes !== null && plan.cycle?.passes !== undefined && k + 1 >= plan.cycle.passes) break;
  }
  return lanes;
}

/** Copy the lanes out of a continuous capture (planar channels). */
export const splitLanes = (channels: readonly Float32Array[], lanes: readonly Lane[]): Float32Array[][] =>
  lanes.map((l) => channels.map((x) => x.slice(l.start, l.start + l.length)));

/* -- punch into a comp -------------------------------------------------------------------------------------------------------- */

/**
 * The comp after punching `take` into `from`..`to`: the segments underneath are cut back (they keep `fadeMs` of overlap
 * for the equal-power crossfades), the new take's segment goes in between. `segments` in session time, sorted.
 */
export function punchComp(segments: readonly CompSegment[], take: string, from: number, to: number, fadeMs = DEFAULT_FADE_MS): CompSegment[] {
  const out: CompSegment[] = [];
  for (const s of segments) {
    if (s.to <= from || s.from >= to) { out.push(s); continue; }
    if (s.from < from) out.push({ ...s, to: from });
    if (s.to > to) out.push({ take: s.take, from: to, to: s.to, fadeMs });
  }
  out.push({ take, from, to, fadeMs });
  return out.sort((a, b) => a.from - b.from || a.to - b.to);
}

/* -- auto-stop on silence ----------------------------------------------------------------------------------------------------- */

/**
 * Stops a take after `seconds` of silence — only once something was sung (`armS` above the threshold + 6 dB), so a late
 * entry does not end the take.
 */
export class SilenceStop {
  private heard = 0;
  private quiet = 0;

  constructor(readonly seconds: number, readonly thresholdDb = -50, readonly armS = 0.3) {}

  /** A level reading (RMS, dBFS) covering `dt` seconds. True: stop now. */
  push(rmsDb: number, dt: number): boolean {
    if (rmsDb > this.thresholdDb + 6) this.heard += dt;
    if (this.heard < this.armS) return false;
    this.quiet = rmsDb < this.thresholdDb ? this.quiet + dt : 0;
    return this.quiet >= this.seconds;
  }

  reset(): void {
    this.heard = 0;
    this.quiet = 0;
  }
}
