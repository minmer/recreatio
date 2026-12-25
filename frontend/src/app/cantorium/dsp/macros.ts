/**
 * 2026-12-25 — THE CORRECTION MACROS (documentation/CANTORIUM.md §3.4, Melodyne-like): four strengths 0..1 and a retune time that
 * write the edits of every note at once.
 *
 *   center    moves each note's center towards its target: a clear error (≥ pitchClear) goes `center` of the way (0.7 → 70 %),
 *             a smaller one less (the fraction is center^p, p rising from 1 at pitchClear to 3 at 0 ct) — so what is nearly in tune
 *             stays nearly untouched until the macro is near 100 %. The error is the one the suggestion measured (on a sagging held
 *             note: its body), else the note's measure. Notes marked for review are moved only when they carry a suggestion.
 *   drift     scales the slow wandering (< 3 Hz) of notes that wander or sag: driftScale = 1 − drift·w, w from 0 at 5 ct to 1 at
 *             25 ct of the larger of the range and 1.25 × the sag — both measured on the note's body with its vibrato fitted out
 *             (`suggest/body.ts`; the shape's when a note has no body). The vibrato is a different component and is never touched.
 *   timing    moves vowel onsets towards the beat, by the same rule as the center with the timing thresholds — each onset against
 *             where the take sits as a whole (`placement.ts`): a take-wide offset is a move of the take, not of every note.
 *   leveling  evens out notes within their phrase and phrases within their dynamics mark (a p phrase stays softer than an f one):
 *             gain = −leveling · deviation, at most ±12 dB.
 *   retuneMs  how fast a moved center is reached after the note's start (`transition.retuneMs`); the renderer keeps overshoot and
 *             preparation around it.
 *
 * A macro left out (undefined) does not touch its fields; one at 0 removes them. Notes edited by hand are left alone unless
 * `includeByHand`. `macroEffects` is the view for the sliders: how many notes each macro would change, and by how much at most. Pure.
 */

import { SOLO_THRESHOLDS, type EditList, type NoteEdit, type TakeAnalysis, type TargetNote, type Thresholds } from './types';
import { dynamicRank, notePhrases, prevailingRank, targetPhrases } from './suggest/phrases';
import { clamp, median, roundTo } from './suggest/stats';
import { bodiesOf, sagOfBody } from './suggest/body';
import { againstPlacement } from './placement';

export interface Macros {
  readonly center?: number;
  readonly drift?: number;
  readonly timing?: number;
  readonly leveling?: number;
  readonly retuneMs?: number;
  /** Also rewrite notes edited by hand (off by default). */
  readonly includeByHand?: boolean;
}

interface MacroOptions {
  readonly thresholds?: Thresholds;
  /** The voice's target notes (session time) — their phrases and dynamics marks steer the leveling. */
  readonly targets?: readonly TargetNote[];
}

type MacroName = 'center' | 'drift' | 'timing' | 'leveling';
/** What one macro writes into a note: a number, or null to remove the field. */
type Plan = Map<string, Partial<Record<MacroName, number | null>>>;

/** The fraction of the way a value moves: strength^p, p = 1 at `clear` and above, rising to 3 at 0. */
const fraction = (m: number, err: number, clear: number): number => {
  if (m <= 0) return 0;
  if (m >= 1) return 1;
  const p = 1 + 2 * clamp((clear - Math.abs(err)) / clear, 0, 1);
  return m ** p;
};

/** Notes grouped into phrases with their dynamics rank: from the targets when given, else from the gaps. */
function phrasesOf(analysis: TakeAnalysis, targets: readonly TargetNote[] | undefined): { notes: string[]; rank: number | null }[] {
  const notes = analysis.align.notes;
  if (targets !== undefined && targets.length > 0) {
    const out: { notes: string[]; rank: number | null }[] = [];
    const seen = new Set<string>();
    for (const phrase of targetPhrases(targets)) {
      const idx = new Set(phrase.map((i) => targets[i]!.index));
      const ids = notes.filter((n) => n.target !== null && idx.has(n.target)).map((n) => n.id);
      for (const id of ids) seen.add(id);
      if (ids.length > 0) out.push({ notes: ids, rank: prevailingRank(phrase.map((i) => targets[i]!.dynamic)) });
    }
    const rest = notes.filter((n) => !seen.has(n.id));
    for (const p of notePhrases(rest)) out.push({ notes: p.map((i) => rest[i]!.id), rank: null });
    return out;
  }
  return notePhrases(notes).map((p) => ({ notes: p.map((i) => notes[i]!.id), rank: null }));
}

function plan(analysis: TakeAnalysis, macros: Macros, options: MacroOptions): Plan {
  const th = options.thresholds ?? SOLO_THRESHOLDS;
  const out: Plan = new Map();
  const put = (id: string, k: MacroName, v: number | null) => out.set(id, { ...out.get(id), [k]: v });
  const shapes = new Map(analysis.shapes.map((s) => [s.id, s]));
  const measures = new Map(analysis.measures.map((m) => [m.id, m]));
  const bodies = macros.drift === undefined ? null : bodiesOf(analysis);
  const pitchSug = new Map(analysis.suggestions.filter((s) => s.kind === 'pitch' && s.note !== null && s.edit?.centerOffsetCents !== undefined).map((s) => [s.note!, -s.edit!.centerOffsetCents!]));

  for (const n of analysis.align.notes) {
    const shape = shapes.get(n.id), m = measures.get(n.id);
    const pitched = n.hit === undefined && shape !== undefined && Number.isFinite(shape.center);
    if (macros.center !== undefined && pitched) {
      const e = pitchSug.get(n.id) ?? m?.pitchError ?? null;
      if (e !== null && Number.isFinite(e) && (n.review !== true || pitchSug.has(n.id))) {
        const v = roundTo(-e * fraction(macros.center, e, th.pitchClear), 0.1);
        put(n.id, 'center', Math.abs(v) < 0.05 ? null : v);
      }
    }
    if (macros.drift !== undefined && pitched && n.end - n.start >= 0.3) {
      const body = bodies?.get(n.id);
      const range = body === undefined ? shape!.driftRange : body.range, sag = body === undefined ? shape!.sag : sagOfBody(body);
      const w = clamp((Math.max(range, 1.25 * Math.abs(sag)) - 5) / 20, 0, 1);
      const v = roundTo(1 - clamp(macros.drift, 0, 1) * w, 0.01);
      put(n.id, 'drift', v >= 0.995 ? null : v);
    }
    const onset = againstPlacement(m?.onsetMs ?? null, analysis.placement);
    if (macros.timing !== undefined && onset !== null && Number.isFinite(onset)) {
      const v = roundTo(-onset * fraction(macros.timing, onset, th.timeClear), 0.5);
      put(n.id, 'timing', Math.abs(v) < 0.25 ? null : v);
    }
  }

  if (macros.leveling !== undefined) {
    const k = clamp(macros.leveling, 0, 1);
    const ranks = options.targets === undefined ? new Map<number, string | undefined>() : new Map(options.targets.map((t) => [t.index, t.dynamic]));
    const phrases = phrasesOf(analysis, options.targets).map((p) => {
      const levels = p.notes.map((id) => shapes.get(id)?.levelDb ?? -120).filter((x) => x > -100);
      return { ...p, level: levels.length > 0 ? median(levels) : NaN };
    });
    /* Phrases are evened out within the same dynamics mark. */
    const groups = new Map<string, number[]>();
    for (const p of phrases) if (Number.isFinite(p.level)) groups.set(String(p.rank), [...(groups.get(String(p.rank)) ?? []), p.level]);
    const groupMedian = new Map([...groups].map(([g, v]) => [g, median(v)]));
    const noteOf = new Map(analysis.align.notes.map((n) => [n.id, n]));
    for (const p of phrases) {
      const phraseGain = Number.isFinite(p.level) ? -k * (p.level - groupMedian.get(String(p.rank))!) : 0;
      for (const id of p.notes) {
        const n = noteOf.get(id)!;
        const lv = shapes.get(id)?.levelDb ?? -120;
        if (n.hit !== undefined || lv <= -100 || !Number.isFinite(p.level)) continue;
        let dev = lv - p.level;
        const own = dynamicRank(n.target === null ? undefined : ranks.get(n.target));
        if (own !== null && p.rank !== null && own !== p.rank && Math.sign(own - p.rank) === Math.sign(dev)) dev = 0;
        const noteGain = Math.abs(dev) >= 1 ? -k * dev : 0;
        const v = roundTo(clamp(noteGain + phraseGain, -12, 12), 0.1);
        put(id, 'leveling', Math.abs(v) < 0.05 ? null : v);
      }
    }
  }
  return out;
}

const FIELD: Readonly<Record<MacroName, 'centerOffsetCents' | 'driftScale' | 'onsetShiftMs' | 'gainDb'>> = {
  center: 'centerOffsetCents', drift: 'driftScale', timing: 'onsetShiftMs', leveling: 'gainDb'
};

/** The macros applied to a take's edit list (see the header). */
export function applyMacros(analysis: TakeAnalysis, edits: EditList, macros: Macros, options: MacroOptions = {}): EditList {
  const notes: Record<string, NoteEdit> = { ...edits.notes };
  for (const [id, set] of plan(analysis, macros, options)) {
    const was = notes[id];
    if (was?.byHand === true && macros.includeByHand !== true) continue;
    const e: Record<string, unknown> = { ...was };
    for (const [name, v] of Object.entries(set) as [MacroName, number | null][]) {
      if (v === null) delete e[FIELD[name]]; else e[FIELD[name]] = v;
    }
    if (set.center !== undefined && macros.retuneMs !== undefined) {
      const t: Record<string, number> = { ...(e.transition as Record<string, number> | undefined) };
      if (set.center === null) delete t.retuneMs; else t.retuneMs = Math.max(0, macros.retuneMs);
      if (Object.keys(t).length === 0) delete e.transition; else e.transition = t;
    }
    if (Object.keys(e).length === 0) delete notes[id]; else notes[id] = e as NoteEdit;
  }
  return { ...edits, notes };
}

interface MacroEffect {
  /** Notes whose value would change. */
  readonly notes: number;
  /** The largest change (cents, scale, ms, dB). */
  readonly max: number;
}

const EPS: Readonly<Record<MacroName, number>> = { center: 0.05, drift: 0.005, timing: 0.25, leveling: 0.05 };
const NEUTRAL: Readonly<Record<MacroName, number>> = { center: 0, drift: 1, timing: 0, leveling: 0 };

/** What each macro would change against the current edits (the sliders' counts). Macros left out change nothing. */
export function macroEffects(analysis: TakeAnalysis, edits: EditList, macros: Macros, options: MacroOptions = {}): Readonly<Record<MacroName, MacroEffect>> {
  const out: Record<MacroName, { notes: number; max: number }> = { center: { notes: 0, max: 0 }, drift: { notes: 0, max: 0 }, timing: { notes: 0, max: 0 }, leveling: { notes: 0, max: 0 } };
  for (const [id, set] of plan(analysis, macros, options)) {
    const was = edits.notes[id];
    if (was?.byHand === true && macros.includeByHand !== true) continue;
    for (const [name, v] of Object.entries(set) as [MacroName, number | null][]) {
      const now = was?.[FIELD[name]] ?? NEUTRAL[name];
      const next = v ?? NEUTRAL[name];
      const d = Math.abs(next - now);
      if (d < EPS[name]) continue;
      out[name].notes += 1;
      out[name].max = Math.max(out[name].max, roundTo(d, 0.01));
    }
  }
  return out;
}
