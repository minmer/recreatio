/**
 * 2026-12-25 — ONE TAKE, START TO END (documentation/CANTORIUM.md "Recording engine", order §1.5/§1.6): schedules the headphone mix
 * of a take's plan and the recording on the same frame-aligned context time t0 — the mix first, so a slow main thread can delay
 * neither — stops at the region's end (or after silence, or when asked), and gives back the lanes of the take placed on the
 * session's time line (latency off) with the bleed check of each lane against what was played. The plan travels in the journal,
 * so a recovered take gives the same lanes (`lanesOfTake`). Browser-only glue over `recorder.ts`, `player.ts`, `transport.ts`.
 */

import type { DeviceProfile } from '../store/model';
import { bleedCheck, playedDuring, type BleedResult } from './calibrate';
import type { TakeAbout } from './chunks';
import type { HeadphonePlayer } from './player';
import { lanesOfTake, type RecordedTake } from './recovery';
import type { Recorder, TakeHandle } from './recorder';
import type { Lane, TakePlan } from './transport';

/** Lead time between the start command and t0 (scheduling margin), s. */
const MARGIN_S = 0.25;

export interface FinishedLane {
  readonly lane: Lane;
  readonly channels: Float32Array[];
  readonly bleed: BleedResult | null;
}

export interface FinishedTake {
  readonly take: RecordedTake;
  readonly lanes: readonly FinishedLane[];
}

export interface TakeRun {
  /** Context time the plan's τ = 0 sits at. */
  readonly t0: number;
  readonly plan: TakePlan;
  readonly handle: TakeHandle;
  readonly finished: Promise<FinishedTake>;
  /** Stop now (the mix stops with it). */
  stop(): Promise<FinishedTake>;
}

interface StartOptions {
  readonly takeId: string;
  readonly profile: DeviceProfile | null;
  readonly live?: { readonly a4: number };
  readonly session?: string;
  readonly track?: string;
  readonly about?: TakeAbout;
  readonly silenceStopS?: number;
  /** Check each lane for bleed (default true). */
  readonly bleed?: boolean;
}

export async function startTake(rec: Recorder, player: HeadphonePlayer, plan: TakePlan, o: StartOptions): Promise<TakeRun> {
  const sr = rec.sr;
  const t0 = Math.ceil((rec.ctx.currentTime + MARGIN_S) * sr) / sr;
  const sources = player.current();
  player.playPlan(plan, t0);
  let handle: TakeHandle;
  try {
    handle = await rec.record({
      takeId: o.takeId, at: t0 + plan.recordFrom, stopAt: plan.recordTo === null ? undefined : t0 + plan.recordTo, profile: o.profile,
      live: o.live, session: o.session, track: o.track, plan: { plan, t0 }, about: o.about, silenceStopS: o.silenceStopS
    });
  } catch (e) {
    player.stop();
    throw e;
  }
  const finished = handle.done.then((take): FinishedTake => {
    player.stop();
    const lanes = lanesOfTake(take).map(({ lane, channels }) => ({
      lane, channels,
      bleed: o.bleed === false || channels[0] === undefined ? null : bleedCheck(channels[0], playedDuring(sources, sr, lane.at, lane.length), sr)
    }));
    return { take, lanes };
  }, (e: unknown) => { player.stop(); throw e; });
  return {
    t0, plan, handle, finished,
    stop: async () => { await handle.stop(); return finished; }
  };
}
