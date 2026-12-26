/**
 * 2026-12-26 — A GENTLE CORRECTION (documentation/CANTORIUM.md "Control room"): what the control room may correct by itself — the pitch
 * of a note at most `REGIE.gentleCents`, its level at most `REGIE.gentleDb`, nothing in time. A note farther off is left: that is
 * a place for another take, or to sing again. A note that has an edit already is not touched. Pure.
 */

import { setNoteEdit } from '../editList';
import { median, roundTo } from '../suggest/stats';
import type { EditList, Thresholds } from '../types';
import { REGIE } from './constants';
import type { NoteFact } from './types';

export interface Gentle {
  readonly edits: EditList;
  /** Notes corrected, and the mean size over the notes of the phrase, cents (a dB counts ten). */
  readonly notes: number;
  readonly size: number;
}

/** A level this far from the rest of the phrase stands out, dB. */
const LEVEL_OFF = 7;

/** The gentle correction of these notes at `strength` (0..1), laid over `edits`. `leave`: cents nobody hears. */
export function gentleEdits(edits: EditList, notes: readonly NoteFact[], strength: number, th: Pick<Thresholds, 'pitchLeave'>): Gentle {
  let out = edits, count = 0, sum = 0;
  const level = notes.length >= 3 ? median(notes.map((n) => n.levelDb)) : null;
  for (const n of notes) {
    if (!n.sure || edits.notes[n.id] !== undefined) continue;
    const off = Math.abs(n.cents);
    const cents = off > th.pitchLeave && off <= REGIE.gentleCents ? roundTo(-n.cents * strength, 0.1) : 0;
    const dev = level === null ? 0 : n.levelDb - level;
    const db = Math.abs(dev) < LEVEL_OFF ? 0 : roundTo(-Math.sign(dev) * Math.min(REGIE.gentleDb, Math.abs(dev) / 2) * strength, 0.1);
    if (cents === 0 && db === 0) continue;
    out = setNoteEdit(out, n.id, { ...(cents === 0 ? {} : { centerOffsetCents: cents }), ...(db === 0 ? {} : { gainDb: db }) });
    count += 1;
    sum += Math.abs(cents) + 10 * Math.abs(db);
  }
  return { edits: out, notes: count, size: notes.length === 0 ? 0 : roundTo(sum / notes.length, 0.1) };
}

/** An edit list without anything on these notes (the original there). */
export function withoutNotes(edits: EditList, ids: readonly string[]): EditList {
  if (!ids.some((id) => edits.notes[id] !== undefined)) return edits;
  const gone = new Set(ids);
  return { ...edits, notes: Object.fromEntries(Object.entries(edits.notes).filter(([id]) => !gone.has(id))) };
}

/** The corrections of these notes at another strength (pitch and level only; the rest of an edit stays). */
export function scaledNotes(edits: EditList, ids: readonly string[], factor: number): EditList {
  const notes = { ...edits.notes };
  for (const id of ids) {
    const e = notes[id];
    if (e === undefined) continue;
    notes[id] = {
      ...e, ...(e.centerOffsetCents === undefined ? {} : { centerOffsetCents: roundTo(e.centerOffsetCents * factor, 0.1) }),
      ...(e.gainDb === undefined ? {} : { gainDb: roundTo(e.gainDb * factor, 0.1) })
    };
  }
  return { ...edits, notes };
}

/** The mean size of the corrections on these notes, cents (a dB counts ten). */
export function sizeOf(edits: EditList, ids: readonly string[]): number {
  if (ids.length === 0) return 0;
  let s = 0;
  for (const id of ids) { const e = edits.notes[id]; if (e !== undefined) s += Math.abs(e.centerOffsetCents ?? 0) + 10 * Math.abs(e.gainDb ?? 0); }
  return s / ids.length;
}
