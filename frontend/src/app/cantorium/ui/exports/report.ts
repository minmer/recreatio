/**
 * 2026-12-25 — THE DEVIATION REPORT (documentation/CANTORIUM.md "Mix", order §7.3): per sung note of every take — where it is (bar,
 * beat, syllable), what the score asked (target), what was sung (the perceived center), the error in cents, the onset against the
 * beat in ms, what the studio suggested and whether it was accepted, and what is left after the corrections of the edit list. As
 * rows (the print view draws them) and as CSV (comma-separated, UTF-8 with a byte-order mark so spreadsheet programs read the
 * diacritics; numbers with a point; words of the header and of the suggestions through `t`). Pure.
 */

import type { NoteShape, SungNote, Suggestion, TakeAnalysis, TargetNote, TrackRole } from '../../dsp/types';
import type { TakeDoc } from '../../store/model';

interface ReportTake {
  readonly id: string;
  /** 1-based lane number on its track. */
  readonly lane: number;
  readonly doc: TakeDoc;
  readonly analysis: TakeAnalysis | null;
  /** Plays in the mix (the active take, or a take of the comp). */
  readonly played: boolean;
  /** The written notes it was sung to, in its octave, in session time (empty in free mode). */
  readonly targets: readonly TargetNote[];
  readonly transpose: number;
}

export interface ReportTrack {
  readonly id: string;
  readonly name: string;
  readonly role: TrackRole;
  readonly takes: readonly ReportTake[];
}

export type Decision = 'accepted' | 'rejected' | 'open' | 'none';

export interface ReportRow {
  readonly track: string;
  readonly trackId: string;
  readonly take: number;
  readonly takeId: string;
  readonly played: boolean;
  readonly note: string;
  /** Session seconds of the vowel onset. */
  readonly at: number;
  readonly measure: number | null;
  readonly beat: number | null;
  readonly syllable: string | null;
  /** Cents on the MIDI scale at the session's A4. */
  readonly targetCents: number | null;
  /** Semitones the target lies from the written note. */
  readonly transpose: number;
  readonly sungCents: number | null;
  readonly errorCents: number | null;
  /** The error that remains after the edit list's pitch correction of this note. */
  readonly correctedCents: number | null;
  readonly onsetMs: number | null;
  readonly correctedOnsetMs: number | null;
  readonly suggestions: readonly Suggestion[];
  readonly decision: Decision;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

/** The decision on a note's suggestions: accepted when any was, rejected when all were, open when some wait. */
function decisionOf(list: readonly Suggestion[], take: TakeDoc): Decision {
  if (list.length === 0) return 'none';
  if (list.some((s) => take.accepted.includes(s.id))) return 'accepted';
  if (list.every((s) => take.rejected.includes(s.id))) return 'rejected';
  return 'open';
}

/** Every sung note of every take of the tracks, in track order, then lane, then time. */
export function reportRows(tracks: readonly ReportTrack[]): ReportRow[] {
  const rows: ReportRow[] = [];
  for (const tr of tracks) {
    for (const tk of tr.takes) {
      const byIndex = new Map(tk.targets.map((t) => [t.index, t]));
      const a = tk.analysis;
      if (a === null) continue;
      const shapes = new Map<string, NoteShape>(a.shapes.map((s) => [s.id, s]));
      const measures = new Map(a.measures.map((m) => [m.id, m]));
      const sugg = new Map<string, Suggestion[]>();
      for (const s of a.suggestions) { if (s.note === null) continue; const l = sugg.get(s.note) ?? []; l.push(s); sugg.set(s.note, l); }
      const notes = [...a.align.notes].sort((x: SungNote, y: SungNote) => x.start - y.start);
      for (const n of notes) {
        const shape = shapes.get(n.id);
        const m = measures.get(n.id);
        const target = n.target === null ? undefined : byIndex.get(n.target);
        const edit = tk.doc.edits.notes[n.id];
        const sung = shape === undefined || n.hit !== undefined ? null : shape.center;
        const error = m?.pitchError ?? null;
        const targetCents = sung !== null && error !== null ? sung - error : target !== undefined && target.unpitched !== true ? target.midi * 100 : null;
        const list = sugg.get(n.id) ?? [];
        const onset = m?.onsetMs ?? null;
        rows.push({
          track: tr.name, trackId: tr.id, take: tk.lane, takeId: tk.id, played: tk.played, note: n.id, at: tk.doc.at + n.start,
          measure: target?.measure ?? null, beat: target?.beat ?? null, syllable: n.syllable ?? target?.lyric ?? null,
          targetCents, transpose: tk.transpose, sungCents: sung, errorCents: error,
          correctedCents: error === null ? null : error + (edit?.centerOffsetCents ?? 0),
          onsetMs: onset, correctedOnsetMs: onset === null ? null : onset + (edit?.onsetShiftMs ?? 0),
          suggestions: list, decision: decisionOf(list, tk.doc)
        });
      }
    }
  }
  return rows;
}

/** A pitch in cents (MIDI scale) as a note name and the cents beside it: „A4 +12”. `names`: the twelve names, space-separated. */
export function noteName(cents: number, names: string): string {
  const parts = names.split(/\s+/);
  const midi = Math.round(cents / 100);
  const off = Math.round(cents - midi * 100);
  const name = parts[((midi % 12) + 12) % 12] ?? '?';
  const octave = Math.floor(midi / 12) - 1;
  return off === 0 ? `${name}${octave}` : `${name}${octave} ${off > 0 ? '+' : '−'}${Math.abs(off)}`;
}

/** The words a CSV needs (all through `t` by the caller). */
interface CsvWords {
  readonly header: readonly string[];
  readonly decision: (d: Decision) => string;
  readonly suggestion: (s: Suggestion) => string;
  readonly yes: string;
  readonly no: string;
  readonly noteNames: string;
  /** The note to sing, and the written one when it is sung elsewhere: „E4, an octave lower than the written E5”. */
  readonly target: (note: string, written: string | null, transpose: number) => string;
}

const cell = (v: string | number | null): string => {
  if (v === null) return '';
  const s = typeof v === 'number' ? String(v) : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** THE CSV: one line per row, the header first; a byte-order mark in front. */
export function reportCsv(rows: readonly ReportRow[], w: CsvWords): string {
  const lines = [w.header.map(cell).join(',')];
  for (const r of rows) {
    lines.push([
      r.track, r.take, r.played ? w.yes : w.no, r.note, round1(r.at), r.measure, r.beat === null ? null : round1(r.beat), r.syllable,
      r.targetCents === null ? null : w.target(noteName(r.targetCents, w.noteNames), r.transpose === 0 ? null : noteName(r.targetCents - 100 * r.transpose, w.noteNames), r.transpose), r.sungCents === null ? null : noteName(r.sungCents, w.noteNames),
      r.errorCents === null ? null : round1(r.errorCents), r.correctedCents === null ? null : round1(r.correctedCents),
      r.onsetMs === null ? null : Math.round(r.onsetMs), r.correctedOnsetMs === null ? null : Math.round(r.correctedOnsetMs),
      r.suggestions.map(w.suggestion).join('; '), w.decision(r.decision)
    ].map(cell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** The columns of the CSV, as keys under `cantoriumMix.report.col` (the header is their words). */
export const REPORT_COLUMNS = [
  'track', 'take', 'played', 'note', 'time', 'measure', 'beat', 'syllable', 'target', 'sung', 'error', 'corrected', 'onset', 'correctedOnset', 'suggestion', 'decision'
] as const;

/** Per track: how many notes, the mean |error| before and after the corrections, and the notes still out of tune (|error| > `limit` ct). */
export function reportSummary(rows: readonly ReportRow[], limit = 20): { readonly track: string; readonly notes: number; readonly meanBefore: number | null; readonly meanAfter: number | null; readonly open: number }[] {
  const by = new Map<string, ReportRow[]>();
  for (const r of rows) if (r.played) { const l = by.get(r.track) ?? []; l.push(r); by.set(r.track, l); }
  return [...by.entries()].map(([track, list]) => {
    const e = list.filter((r) => r.errorCents !== null);
    const mean = (f: (r: ReportRow) => number) => (e.length === 0 ? null : round1(e.reduce((s, r) => s + Math.abs(f(r)), 0) / e.length));
    return {
      track, notes: list.length, meanBefore: mean((r) => r.errorCents!), meanAfter: mean((r) => r.correctedCents!),
      open: e.filter((r) => Math.abs(r.correctedCents!) > limit).length
    };
  });
}
