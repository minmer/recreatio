/**
 * 2026-12-26 — LEARNING WHAT THE SINGER PREFERS (documentation/CANTORIUM.md "Control room"): a Bradley–Terry model on the DIFFERENCES of
 * two versions — the chance that 1 is chosen over 2 is the logistic function of the weighted difference in intonation, timing,
 * steadiness, tone, cuts and corrections. The weights start at the defaults of `dsp/takes.ts`; what is learned is only their SHIFT,
 * pulled strongly towards 0, so a few answers change little and random ones next to nothing. Fitted on the device from every answer
 * that counts, so it can be made again, undone or forgotten at any time. No neural network. Pure.
 */

import { clamp, roundTo } from '../suggest/stats';
import { REGIE } from './constants';
import { PREF_KEYS, type Comparison, type PrefKey, type Preference, type Weights } from './types';

/** What a version is made of, for the comparison. */
export interface VersionMake {
  /** 0..100. */
  readonly pitch: number;
  readonly timing: number;
  readonly stability: number;
  readonly noise: number;
  readonly cuts: number;
  /** The mean size of its corrections, cents (level edits count 10 per dB). */
  readonly edits: number;
}

export const DEFAULT_WEIGHTS: Weights = { pitch: 0.4, timing: 0.3, stability: 0.15, noise: 0.15, cut: 1, edit: 1 };

/** Units of a difference: 25 points of an aspect, one cut, 20 cents of correction. */
export const differenceOf = (a: VersionMake, b: VersionMake): Record<PrefKey, number> => ({
  pitch: (a.pitch - b.pitch) / 25, timing: (a.timing - b.timing) / 25, stability: (a.stability - b.stability) / 25, tone: (a.noise - b.noise) / 25,
  cuts: clamp(a.cuts - b.cuts, -3, 3), edits: clamp((a.edits - b.edits) / 20, -2, 2)
});

const P = REGIE.pointsPerLogit;
/** The default weights per unit of difference, in logits. */
const START: Readonly<Record<PrefKey, number>> = {
  pitch: (0.4 * 25) / P, timing: (0.3 * 25) / P, stability: (0.15 * 25) / P, tone: (0.15 * 25) / P, cuts: -REGIE.switchCost / P, edits: -(REGIE.editCost * 20) / REGIE.gentleCents / P
};

const NONE: Readonly<Record<PrefKey, number>> = { pitch: 0, timing: 0, stability: 0, tone: 0, cuts: 0, edits: 0 };
export const NO_PREFERENCE: Preference = { shift: NONE, answers: 0 };

const dot = (w: Readonly<Record<PrefKey, number>>, d: Readonly<Record<PrefKey, number>>): number => PREF_KEYS.reduce((s, k) => s + w[k] * d[k], 0);

/** The chance that version 1 is chosen, 0..1. */
export const chanceOf = (diff: Readonly<Record<PrefKey, number>>, pref: Preference = NO_PREFERENCE): number =>
  1 / (1 + Math.exp(-(dot(START, diff) + dot(pref.shift, diff))));

/** Fit the shifts to the answers (gradient descent on a convex function; the pull keeps it small). */
export function fitPreference(list: readonly Pick<Comparison, 'diff' | 'won'>[]): Preference {
  const s: Record<PrefKey, number> = { ...NONE };
  const step = 1 / (REGIE.pull + list.length * 1.5);
  for (let round = 0; round < 400; round += 1) {
    const g: Record<PrefKey, number> = { ...NONE };
    for (const c of list) {
      const e = 1 / (1 + Math.exp(-(dot(START, c.diff) + dot(s, c.diff)))) - c.won;
      for (const k of PREF_KEYS) g[k] += e * c.diff[k];
    }
    let move = 0;
    for (const k of PREF_KEYS) { const d = step * (g[k] + REGIE.pull * s[k]); s[k] -= d; move += Math.abs(d); }
    if (move < 1e-6) break;
  }
  for (const k of PREF_KEYS) s[k] = roundTo(s[k], 0.001);
  return { shift: s, answers: list.length };
}

/** The weights the choice uses: the defaults, each times what the shift says (between a third and three times). */
export function weightsOf(pref: Preference = NO_PREFERENCE): Weights {
  const f = (k: PrefKey): number => clamp((START[k] + pref.shift[k]) / START[k], 1 / 3, 3);
  const pitch = 0.4 * f('pitch'), timing = 0.3 * f('timing'), stability = 0.15 * f('stability'), noise = 0.15 * f('tone');
  const sum = pitch + timing + stability + noise;
  return { pitch: pitch / sum, timing: timing / sum, stability: stability / sum, noise: noise / sum, cut: f('cuts'), edit: f('edits') };
}

/** How strongly corrections are prepared by default, 0.4..1 (1: as the analysis proposes): someone who prefers natural singing gets less. */
export const strengthOf = (pref: Preference = NO_PREFERENCE): number => roundTo(clamp(Math.exp(Math.min(0, pref.shift.edits)), 0.4, 1), 0.05);

/** What was learned, worth saying: the keys whose shift is clear, the clearest first (words under `cantoriumRegie.learned`). */
export function learnedWords(pref: Preference): { readonly key: string; readonly size: number }[] {
  return PREF_KEYS.map((k) => ({ k, v: pref.shift[k] })).filter((x) => Math.abs(x.v) >= REGIE.sayFrom)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).map((x) => ({ key: `${x.k}${x.v > 0 ? 'More' : 'Less'}`, size: x.v }));
}
