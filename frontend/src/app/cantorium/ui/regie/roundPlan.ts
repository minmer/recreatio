/**
 * 2026-12-26 — HOW A ROUND OF SINGING AGAIN LIES IN TIME (documentation/CANTORIUM.md "Control room"): two bars or three seconds of music before
 * the place, on the beat; at the very beginning a count-in; the recording with its margins (`engine/transport.ts` `planRetake`). Pure.
 */

import type { Score } from '../../../music/score/score';
import { REGIE } from '../../dsp/regie/constants';
import { countInSeconds, preRollOnBeat } from '../../engine/headphoneMix';
import { planRetake, type TakePlan } from '../../engine/transport';

export function roundPlan(o: { readonly timeline: Score; readonly end: number; readonly from: number; readonly to: number; readonly latencyS: number; readonly countInBars: number }): TakePlan {
  const bar = countInSeconds(o.timeline, Math.max(0, o.from), 1), want = Math.max(3, 2 * bar);
  const preRollS = o.from <= want ? Math.max(0, o.from) : Math.min(o.from, preRollOnBeat(o.timeline, o.from, want));
  const countInS = preRollS < Math.max(1, bar) ? countInSeconds(o.timeline, o.from - preRollS, Math.max(1, o.countInBars)) : 0;
  return planRetake({ from: o.from, to: o.to, end: o.end, preRollS, countInS, marginS: REGIE.marginS, latencyS: o.latencyS });
}
