/**
 * 2026-12-25 — THE SINGER'S VOICE PROFILE (documentation/CANTORIUM.md §7.1 "Voice profile"): learned from analysed takes, kept as a
 * `VoiceDoc` in the studio, and read by `suggest.ts` (a suggestion that matches a known tendency is surer).
 *
 *   range        2nd … 98th percentile of the sung note centers, widened by what earlier takes showed;
 *   vibrato      mean and spread of rate and extent over the held notes (≥ 0.6 s) with a vibrato, measured on the note's body with the
 *                vibrato fitted out (`suggest/body.ts`; the shape's estimate where a note has no body), merged with the earlier ones by
 *                takes;
 *   tendencies   systematic habits with their mean size (cents or ms, in the tendency's own direction) and how many notes show it:
 *                flat/sharp on high held notes, flat/sharp low notes, sharp when loud, flat when soft, late/early onsets (against
 *                where each take sits as a whole, `placement.ts`: a device's latency is not the singer's habit), sagging ends
 *                (the body's slow end deviation), scoops (keys under `cantoriumWords.tendency`). A new tendency needs a clear mean (t ≥ 2 over at least 4 notes);
 *                a known one is merged with the new notes and dropped when its mean falls under the tendency's minimum;
 *   strengths    the preferred macro strengths, nudged towards how often suggestions of each kind were accepted.
 *
 * `tuneThresholds` is not offered: nothing measured shows that thresholds tuned per singer give better suggestions than the
 * perception-based defaults (§3.2) — the profile raises confidence instead. Pure.
 */

import type { NoteMeasure, NoteShape, TakeAnalysis, Transition } from './types';
import type { VoiceDoc } from '../store/model';
import { meanStd, quantile, roundTo, clamp } from './suggest/stats';
import { bodiesOf, sagOfBody } from './suggest/body';
import { againstPlacement } from './placement';

/** What a tendency rule reads of one note. */
interface NoteFacts {
  readonly center: number;
  readonly dur: number;
  readonly pitchError: number | null;
  readonly onsetMs: number | null;
  readonly levelDb: number;
  readonly sag: number;
  readonly into: Transition;
}

type Zone = 'low' | 'mid' | 'high';

interface Rule {
  readonly key: string;
  /** −1: the tendency is a negative mean (flat, early, sagging, scooping from below). */
  readonly sign: 1 | -1;
  /** The least mean size that counts, cents or ms. */
  readonly min: number;
  readonly applies: (f: NoteFacts, zone: Zone) => boolean;
  readonly value: (f: NoteFacts) => number | null;
}

const held = (f: NoteFacts): boolean => f.dur >= 0.6;
const pitch = (f: NoteFacts): number | null => f.pitchError;

const RULES: readonly Rule[] = [
  { key: 'flatHighSustained', sign: -1, min: 4, applies: (f, z) => held(f) && z === 'high', value: pitch },
  { key: 'sharpHighSustained', sign: 1, min: 4, applies: (f, z) => held(f) && z === 'high', value: pitch },
  { key: 'flatLow', sign: -1, min: 4, applies: (f, z) => z === 'low' && f.dur >= 0.2, value: pitch },
  { key: 'sharpLow', sign: 1, min: 4, applies: (f, z) => z === 'low' && f.dur >= 0.2, value: pitch },
  { key: 'sharpLoud', sign: 1, min: 4, applies: (f) => f.levelDb >= 3 && f.dur >= 0.2, value: pitch },
  { key: 'flatSoft', sign: -1, min: 4, applies: (f) => f.levelDb <= -3 && f.dur >= 0.2, value: pitch },
  { key: 'lateOnsets', sign: 1, min: 10, applies: () => true, value: (f) => f.onsetMs },
  { key: 'earlyOnsets', sign: -1, min: 10, applies: () => true, value: (f) => f.onsetMs },
  { key: 'sagEnds', sign: -1, min: 8, applies: held, value: (f) => f.sag },
  { key: 'scoops', sign: -1, min: 10, applies: (f) => f.dur >= 0.2 && (f.into.kind === 'scoop' || f.into.kind === 'none'), value: (f) => (f.into.kind === 'scoop' ? f.into.depth : 0) }
];

const DEFAULT_STRENGTHS = { center: 0.7, drift: 0.5, timing: 0.6, leveling: 0.4 } as const;

const zoneOf = (range: readonly [number, number] | undefined, center: number): Zone => {
  if (range === undefined || !(range[1] - range[0] >= 300)) return 'mid';
  const x = (center - range[0]) / (range[1] - range[0]);
  return x >= 0.75 ? 'high' : x <= 0.25 ? 'low' : 'mid';
};

/** The tendencies of `profile` that this note shows (keys) — what makes a suggestion on it surer. */
export function tendenciesOf(profile: VoiceDoc, facts: NoteFacts): string[] {
  const zone = zoneOf(profile.range, facts.center);
  const out: string[] = [];
  for (const t of profile.tendencies) {
    const rule = RULES.find((r) => r.key === t.key);
    if (rule === undefined || !rule.applies(facts, zone)) continue;
    const v = rule.value(facts);
    if (v !== null && Math.sign(v) === rule.sign && Math.abs(v) >= rule.min) out.push(t.key);
  }
  return out;
}

/** Every pitched note of the analyses as facts. */
function factsOf(analyses: readonly TakeAnalysis[]): NoteFacts[] {
  const out: NoteFacts[] = [];
  for (const a of analyses) {
    const shapes = new Map<string, NoteShape>(a.shapes.map((s) => [s.id, s]));
    const measures = new Map<string, NoteMeasure>(a.measures.map((m) => [m.id, m]));
    const bodies = bodiesOf(a);
    for (const n of a.align.notes) {
      const s = shapes.get(n.id);
      if (s === undefined || !Number.isFinite(s.center) || n.hit !== undefined) continue;
      const m = measures.get(n.id);
      const body = bodies.get(n.id);
      out.push({ center: s.center, dur: n.end - n.start, pitchError: m?.pitchError ?? null, onsetMs: againstPlacement(m?.onsetMs ?? null, a.placement), levelDb: m?.levelDb ?? 0, sag: body === undefined ? s.sag : sagOfBody(body), into: s.into });
    }
  }
  return out;
}

/** Decisions on the suggestions of one analysis (the take's accepted and rejected ids). */
export interface Decisions {
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
}

const MACRO_OF: Readonly<Record<string, keyof VoiceDoc['strengths']>> = { pitch: 'center', interval: 'center', drift: 'drift', timing: 'timing', 'vp-timing': 'timing', level: 'leveling' };

function learnStrengths(previous: VoiceDoc['strengths'] | undefined, decisions: readonly Decisions[] | undefined): VoiceDoc['strengths'] {
  const base = { ...DEFAULT_STRENGTHS, ...previous };
  if (decisions === undefined) return base;
  const yes: Record<string, number> = {}, all: Record<string, number> = {};
  for (const d of decisions) {
    for (const [ids, ok] of [[d.accepted, 1], [d.rejected, 0]] as const) {
      for (const id of ids) {
        const macro = MACRO_OF[id.slice(0, id.indexOf(':'))];
        if (macro === undefined) continue;
        all[macro] = (all[macro] ?? 0) + 1;
        yes[macro] = (yes[macro] ?? 0) + ok;
      }
    }
  }
  const out = { ...base };
  for (const k of Object.keys(out) as (keyof typeof out)[]) {
    const n = all[k] ?? 0;
    if (n < 5) continue;
    const target = 0.3 + 0.7 * ((yes[k] ?? 0) / n);
    out[k] = roundTo(clamp(0.7 * out[k] + 0.3 * target, 0, 1), 0.05);
  }
  return out;
}

/**
 * Learn (or update) a singer's profile from analysed takes. `previous` is the stored profile (null for a new singer); `decisions`,
 * when given, are the accepted/rejected suggestion ids of the same takes, in order, and move the preferred strengths.
 */
export function learnVoice(previous: VoiceDoc | null, name: string, analyses: readonly TakeAnalysis[], decisions?: readonly Decisions[]): VoiceDoc {
  const facts = factsOf(analyses);
  const centers = facts.filter((f) => f.dur >= 0.15).map((f) => f.center);
  let range = previous?.range;
  if (centers.length > 0) {
    const lo = centers.length >= 10 ? quantile(centers, 0.02) : Math.min(...centers);
    const hi = centers.length >= 10 ? quantile(centers, 0.98) : Math.max(...centers);
    range = range === undefined ? [roundTo(lo, 1), roundTo(hi, 1)] : [Math.min(range[0], roundTo(lo, 1)), Math.max(range[1], roundTo(hi, 1))];
  }

  /* Vibrato: pooled over the takes, the earlier profile weighted by its takes. */
  let vibrato = previous?.vibrato;
  const vib = analyses.flatMap((a) => {
    const bodies = bodiesOf(a), shapes = new Map(a.shapes.map((s) => [s.id, s]));
    return a.align.notes.filter((n) => n.end - n.start >= 0.6).flatMap((n) => {
      const v = bodies.get(n.id)?.vibrato ?? shapes.get(n.id)?.vibrato ?? null;
      return v === null ? [] : [v];
    });
  });
  if (vib.length >= 3) {
    const rate = meanStd(vib.map((v) => v.rate)), extent = meanStd(vib.map((v) => v.extent));
    const now = { rate: rate.mean, extent: extent.mean, rateSpread: rate.std, extentSpread: extent.std };
    if (vibrato === undefined || previous === null || previous.takes === 0) vibrato = now;
    else {
      const w0 = previous.takes, w1 = analyses.length, w = w0 + w1;
      const pool = (m0: number, s0: number, m1: number, s1: number, m: number) => Math.sqrt((w0 * (s0 * s0 + (m0 - m) ** 2) + w1 * (s1 * s1 + (m1 - m) ** 2)) / w);
      const r = (w0 * vibrato.rate + w1 * now.rate) / w, e = (w0 * vibrato.extent + w1 * now.extent) / w;
      vibrato = { rate: r, extent: e, rateSpread: pool(vibrato.rate, vibrato.rateSpread, now.rate, now.rateSpread, r), extentSpread: pool(vibrato.extent, vibrato.extentSpread, now.extent, now.extentSpread, e) };
    }
    vibrato = { rate: roundTo(vibrato.rate, 0.01), extent: roundTo(vibrato.extent, 0.1), rateSpread: roundTo(vibrato.rateSpread, 0.01), extentSpread: roundTo(vibrato.extentSpread, 0.1) };
  }

  /* Tendencies: the new notes merged with what the profile knew. */
  const tendencies: { key: string; size: number; notes: number }[] = [];
  for (const rule of RULES) {
    const values: number[] = [];
    for (const f of facts) {
      if (!rule.applies(f, zoneOf(range, f.center))) continue;
      const v = rule.value(f);
      if (v !== null && Number.isFinite(v)) values.push(v);
    }
    const { mean, std, n } = meanStd(values);
    const dir = n > 0 ? rule.sign * mean : 0;
    const known = previous?.tendencies.find((t) => t.key === rule.key);
    if (known !== undefined) {
      const total = known.notes + n;
      const size = total > 0 ? (known.size * known.notes + dir * n) / total : 0;
      if (size >= rule.min) tendencies.push({ key: rule.key, size: roundTo(size, 0.1), notes: total });
      continue;
    }
    const t = n >= 2 && std > 0 ? dir / (std / Math.sqrt(n)) : n >= 4 && dir > 0 ? Infinity : 0;
    if (n >= 4 && dir >= rule.min && t >= 2) tendencies.push({ key: rule.key, size: roundTo(dir, 0.1), notes: n });
  }

  return {
    v: 1, name, tendencies, strengths: learnStrengths(previous?.strengths, decisions), takes: (previous?.takes ?? 0) + analyses.length,
    ...(previous?.singer === undefined ? {} : { singer: previous.singer }), ...(previous?.learned === undefined ? {} : { learned: previous.learned }),
    ...(range === undefined ? {} : { range }), ...(vibrato === undefined ? {} : { vibrato })
  };
}
