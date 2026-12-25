/**
 * 2026-12-25 — THE EQ of the mix chain (documentation/CANTORIUM.md §6.1, item 7): presets by role, gentle moves only, as
 * starting points the owner adjusts —
 *
 *   lead     less mud at 300 Hz, presence at 3.2 kHz, air above 10 kHz;
 *   harmony  less mud, a touch less presence than the lead (they sit behind it), a little air;
 *   bass     warmth below 120 Hz, less boxiness at 400 Hz, definition at 1.5 kHz (it must be heard on small speakers);
 *   vp       body of the kick at 60 Hz, less cardboard at 400 Hz, snap at 4 kHz;
 *   double   darker and thinner than the lead so the pair reads as one voice;
 *   extra    a light clean-up.
 *
 * The bands live in the track's chain (`TrackChain.eq.bands`); the preset only gives their first values. Pure.
 */

import type { TrackRole } from '../types';
import type { EqBand } from './types';
import { biquad, runSections, type Biquad } from './filters';

export const EQ_PRESETS: Readonly<Record<TrackRole, readonly EqBand[]>> = {
  lead: [
    { type: 'peak', hz: 300, db: -2, q: 1 },
    { type: 'peak', hz: 3200, db: 2, q: 0.9 },
    { type: 'highshelf', hz: 10000, db: 2, q: 0.7 }
  ],
  harmony: [
    { type: 'peak', hz: 250, db: -2.5, q: 1 },
    { type: 'peak', hz: 3000, db: -1, q: 1 },
    { type: 'highshelf', hz: 9000, db: 1.5, q: 0.7 }
  ],
  bass: [
    { type: 'lowshelf', hz: 110, db: 2, q: 0.7 },
    { type: 'peak', hz: 400, db: -2, q: 1.2 },
    { type: 'peak', hz: 1500, db: 1.5, q: 1 }
  ],
  vp: [
    { type: 'peak', hz: 60, db: 2, q: 1 },
    { type: 'peak', hz: 400, db: -3, q: 1.2 },
    { type: 'peak', hz: 4000, db: 2, q: 1 }
  ],
  double: [
    { type: 'peak', hz: 300, db: -2, q: 1 },
    { type: 'peak', hz: 2500, db: -1.5, q: 1 },
    { type: 'highshelf', hz: 10000, db: -1, q: 0.7 }
  ],
  extra: [
    { type: 'peak', hz: 300, db: -1.5, q: 1 },
    { type: 'highshelf', hz: 10000, db: 1, q: 0.7 }
  ]
};

/** The sections of a band list (bands of 0 dB that are not filters are left out). */
export function eqSections(bands: readonly EqBand[], sr: number): Biquad[] {
  const out: Biquad[] = [];
  for (const b of bands) {
    if ((b.type === 'peak' || b.type === 'lowshelf' || b.type === 'highshelf') && b.db === 0) continue;
    out.push(biquad(b.type, b.hz, sr, b.q, b.db));
  }
  return out;
}

/** Equalise `x` in place. */
export function applyEq(x: Float32Array, bands: readonly EqBand[], sr: number): void {
  runSections(x, eqSections(bands, sr));
}
