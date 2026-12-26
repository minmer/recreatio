/**
 * 2026-12-26 — WHAT WAS CHANGED IN A TAKE, NOTE BY NOTE (documentation/CANTORIUM.md "Editor", decision 49): every correction of the
 * edit list as a row — the measured value before, the value after, and where it comes from (an accepted suggestion with its reason,
 * by hand, or a slider that moved many notes). Times are take seconds. Pure.
 */

import { applySplits } from '../../dsp/editList';
import { againstPlacement } from '../../dsp/placement';
import type { EditList, NoteEdit, Suggestion, TakeAnalysis } from '../../dsp/types';
import type { Unit } from './words';

export interface ChangeLine {
  /** `cantoriumEdit.field.<field>` or `cantoriumEdit.change.field.<field>`. */
  readonly field: string;
  readonly unit: Unit;
  /** The measured value and what it becomes; null: only the change itself can be said. */
  readonly before: number | null;
  readonly after: number | null;
  readonly by: number;
}

export type ChangeSource = 'sugg' | 'hand' | 'tool' | 'double' | 'track';

export interface Change {
  readonly key: string;
  readonly note: string | null;
  readonly region: string | null;
  readonly syllable: string | null;
  readonly from: number;
  readonly to: number;
  readonly lines: readonly ChangeLine[];
  readonly source: ChangeSource;
  /** The accepted suggestions behind it. */
  readonly suggestions: readonly Suggestion[];
}

const line = (field: string, unit: Unit, before: number | null, by: number, after: number | null = before === null ? null : before + by): ChangeLine => ({ field, unit, before, after, by });

function linesOf(e: NoteEdit, m: { readonly pitchError: number | null; readonly driftRange: number; readonly onsetMs: number | null; readonly endMs: number | null } | null): ChangeLine[] {
  const out: ChangeLine[] = [];
  const add = (v: number | undefined, neutral: number, make: (v: number) => ChangeLine) => { if (v !== undefined && Math.abs(v - neutral) > 1e-9) out.push(make(v)); };
  add(e.centerOffsetCents, 0, (v) => line('centerOffsetCents', 'cents', m?.pitchError ?? null, v));
  add(e.driftScale, 1, (v) => (m === null || !(m.driftRange > 0) ? line('driftScale', 'scale', null, v) : line('driftRange', 'cents', m.driftRange, m.driftRange * (v - 1))));
  add(e.onsetShiftMs, 0, (v) => line('onsetShiftMs', 'ms', m?.onsetMs ?? null, v));
  add(e.endShiftMs, 0, (v) => line('endShiftMs', 'ms', m?.endMs ?? null, v));
  add(e.gainDb, 0, (v) => line('gainDb', 'db', null, v));
  add(e.vibratoDepthScale, 1, (v) => line('vibratoDepthScale', 'scale', null, v));
  add(e.vibratoRateScale, 1, (v) => line('vibratoRateScale', 'scale', null, v));
  add(e.formantSemitones, 0, (v) => line('formantSemitones', 'st', null, v));
  add(e.transition?.depthScale, 1, (v) => line('transition.depthScale', 'scale', null, v));
  add(e.transition?.timeScale, 1, (v) => line('transition.timeScale', 'scale', null, v));
  return out;
}

/** The changes of a take in time order (what covers the whole take first). */
export function changesOf(analysis: TakeAnalysis, edits: EditList, suggestions: readonly Suggestion[], accepted: readonly string[]): Change[] {
  const yes = new Set(accepted);
  const taken = suggestions.filter((s) => yes.has(s.id));
  const measures = new Map(analysis.measures.map((m) => [m.id, m]));
  const notes = new Map(applySplits(analysis.align, edits).notes.map((n) => [n.id, n]));
  const out: Change[] = [];
  for (const [id, e] of Object.entries(edits.notes)) {
    const m = measures.get(id);
    const lines = linesOf(e, m === undefined ? null : {
      pitchError: m.pitchError, driftRange: m.driftRange, onsetMs: againstPlacement(m.onsetMs, analysis.placement), endMs: againstPlacement(m.endMs, analysis.placement)
    });
    if (lines.length === 0) continue;
    const n = notes.get(id);
    const from = taken.filter((s) => s.note === id && s.edit !== null);
    out.push({
      key: `n:${id}`, note: id, region: null, syllable: n?.syllable ?? null, from: n?.start ?? 0, to: n?.end ?? 0, lines,
      source: e.byHand === true ? 'hand' : from.length > 0 ? 'sugg' : 'tool', suggestions: from
    });
  }
  for (const r of edits.regions) {
    const lines: ChangeLine[] = [];
    if ((r.gainDb ?? 0) !== 0) lines.push(line('gainDb', 'db', null, r.gainDb!));
    if ((r.sibilanceDb ?? 0) !== 0) lines.push(line('region.sibilanceDb', 'db', null, r.sibilanceDb!));
    if ((r.breathDb ?? 0) !== 0) lines.push(line('region.breathDb', 'db', null, r.breathDb!));
    if ((r.formantSemitones ?? 0) !== 0) lines.push(line('formantSemitones', 'st', null, r.formantSemitones!));
    if (lines.length === 0) continue;
    const from = taken.filter((s) => s.region?.id === r.id);
    out.push({ key: `r:${r.id}`, note: null, region: r.id, syllable: null, from: r.from, to: r.to, lines, source: from.length > 0 ? 'sugg' : 'hand', suggestions: from });
  }
  out.sort((a, b) => a.from - b.from);
  const whole = { note: null, region: null, syllable: null, from: 0, to: analysis.duration, suggestions: [] } as const;
  const tr = edits.track;
  const lines: ChangeLine[] = [];
  if ((tr?.gainDb ?? 0) !== 0) lines.push(line('gainDb', 'db', null, tr!.gainDb!));
  if ((tr?.formantSemitones ?? 0) !== 0) lines.push(line('formantSemitones', 'st', null, tr!.formantSemitones!));
  if (lines.length > 0 || tr?.hard === true) out.unshift({ key: 'track', ...whole, lines, source: 'track' });
  if (edits.warp !== undefined) out.unshift({ key: 'warp', ...whole, lines: [], source: 'double' });
  return out;
}
