/**
 * 2026-12-26 — THE BEST REMEDY, ALREADY PREPARED (documentation/CANTORIUM.md "Control room"): for a mark, in the order of repair —
 * first what the Cantorium itself did there (a correction: the original; a cut: another place), then another take of the
 * whole phrase, then only of the marked note, then a gentle correction, then to sing it again. A chip narrows it: what does not
 * help against "too late" (a pitch correction) is not offered. If the analysis finds nothing wrong, the singer is believed: other
 * takes come all the same. Only what can be prepared without the audio is decided here; the cuts are found in the worker. Pure.
 */

import type { Chip } from '../../store/model';
import type { EditList, Thresholds } from '../types';
import { REGIE } from './constants';
import { gentleEdits, withoutNotes } from './edits';
import type { NoteFact, PhraseFact } from './types';

export type Remedy =
  /** Another place for the cut. */
  | { readonly kind: 'recut'; readonly at: number }
  /** The original without the correction of this phrase. */
  | { readonly kind: 'original'; readonly take: string; readonly edits: EditList }
  /** Another take of the whole phrase, or of the marked note only. */
  | { readonly kind: 'take'; readonly take: string }
  | { readonly kind: 'part'; readonly take: string; readonly from: number; readonly to: number }
  | { readonly kind: 'gentle'; readonly take: string; readonly edits: EditList; readonly cents: number; readonly db: number }
  | { readonly kind: 'again' };

const PITCH: readonly Chip[] = ['high', 'low'];
const LEVEL: readonly Chip[] = ['loud', 'soft'];

/** How well a take answers what the singer heard: its value, with the named trait counted most. */
function fitFor(f: PhraseFact, n: NoteFact | undefined, chips: readonly Chip[]): number {
  if (n === undefined) return f.value - 40;
  let s = f.value * 0.5 + n.score * 0.5;
  for (const c of chips) {
    if (c === 'high') s -= Math.max(0, n.cents) * 1.5;
    else if (c === 'low') s -= Math.max(0, -n.cents) * 1.5 + Math.max(0, -n.sag);
    else if (c === 'early') s -= Math.max(0, -n.ms) * 0.5;
    else if (c === 'late') s -= Math.max(0, n.ms) * 0.5;
    else if (c === 'noise') s -= n.clips * 20 + Math.max(0, 30 - n.snr);
    else if (c === 'tone') s -= n.drift * 0.5;
  }
  return s;
}

export function remediesFor(o: {
  readonly takes: readonly PhraseFact[];
  readonly take: string;
  readonly note: NoteFact | null;
  readonly chips: readonly Chip[];
  readonly cut: number | null;
  readonly edits: EditList;
  readonly strength: number;
  readonly thresholds: Pick<Thresholds, 'pitchLeave'>;
}): Remedy[] {
  const now = o.takes.find((t) => t.take === o.take), out: Remedy[] = [];
  const ids = now?.notes.map((n) => n.id) ?? [];
  if (ids.some((id) => o.edits.notes[id] !== undefined)) out.push({ kind: 'original', take: o.take, edits: withoutNotes(o.edits, ids) });
  if (o.cut !== null) out.push({ kind: 'recut', at: o.cut });
  const same = (f: PhraseFact): NoteFact | undefined => (o.note === null ? f.notes[0] : f.notes.find((n) => n.target !== null && n.target === o.note!.target));
  const others = o.takes.filter((t) => t.take !== o.take && t.sung > 0).map((f) => ({ f, fit: fitFor(f, same(f), o.chips) })).sort((a, b) => b.fit - a.fit);
  for (const { f } of others) out.push({ kind: 'take', take: f.take });
  if (o.note !== null && (now?.notes.length ?? 0) > 1) {
    for (const { f } of others.slice(0, 2)) {
      const n = same(f);
      if (n !== undefined && n.score >= 60) out.push({ kind: 'part', take: f.take, from: Math.min(n.start, o.note.start), to: Math.max(n.end, o.note.end) });
    }
  }
  const only = o.chips.length === 0 ? null : o.chips;
  if (o.note !== null && now !== undefined && (only === null || only.some((c) => PITCH.includes(c) || LEVEL.includes(c)))) {
    const g = gentleEdits(o.edits, now.notes, o.strength, o.thresholds), mine = g.edits.notes[o.note.id];
    if (mine !== undefined && o.edits.notes[o.note.id] === undefined) {
      const edits: EditList = { ...o.edits, notes: { ...o.edits.notes, [o.note.id]: mine } };
      out.push({ kind: 'gentle', take: o.take, edits, cents: mine.centerOffsetCents ?? 0, db: mine.gainDb ?? 0 });
    } else if (only !== null && only.some((c) => LEVEL.includes(c)) && o.edits.notes[o.note.id] === undefined) {
      const db = only.includes('loud') ? -REGIE.gentleDb : REGIE.gentleDb;
      out.push({ kind: 'gentle', take: o.take, edits: { ...o.edits, notes: { ...o.edits.notes, [o.note.id]: { gainDb: db } } }, cents: 0, db });
    }
  }
  out.push({ kind: 'again' });
  return out;
}
