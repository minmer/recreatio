/**
 * 2026-12-26 — WHAT A PRESS WAS ABOUT (documentation/CANTORIUM.md "Control room"): the singer hears a fault, and presses a moment later.
 * Looked at is what sounded `REGIE.lookBack` seconds before the press: every note weighs by how long ago its fault could be heard
 * (against the singer's own reaction time, a log-normal curve) times how suspicious it is — its score, a correction on it, a
 * cut in it: what was changed is suspected first. The likeliest note is marked with its phrase, never the moment of the press. The
 * reaction time is learned from the marks the singer confirms. Pure.
 */

import type { CompSegment, Chip } from '../../store/model';
import { mainTake } from '../takes';
import type { EditList } from '../types';
import { REGIE } from './constants';
import type { Facts, NoteFact } from './types';

export interface Heard {
  readonly phrase: number;
  readonly take: string;
  readonly note: NoteFact;
  /** When the fault could first be heard, session s. */
  readonly at: number;
  readonly weight: number;
  /** Suspected first: a cut at the note, a correction on it. */
  readonly cut: number | null;
  readonly edited: boolean;
}

/** The singer's reaction time: the mean of the confirmed ones, pulled to the default while there are few. */
export function reactionOf(list: readonly { readonly s: number }[]): number {
  const PULL = 4;
  return (REGIE.reactionS * PULL + list.reduce((a, x) => a + x.s, 0)) / (PULL + list.length);
}

/** When a fault of this note can be heard: at a cut; near the end when it sags; else a moment after its start. */
function faultAt(n: NoteFact, cut: number | null): number {
  if (cut !== null) return cut;
  if (n.sag <= -15 && Math.abs(n.cents) < 15 && Math.abs(n.ms) < 40) return Math.max(n.start, n.end - 0.15);
  return Math.min(n.end, n.start + 0.12);
}

/** Every note that sounded before the press, the likeliest first. */
export function heardBefore(facts: Facts, segments: readonly CompSegment[], editsOf: (take: string) => EditList | null, press: number, reaction: number = REGIE.reactionS): Heard[] {
  const [near, far] = REGIE.lookBack;
  const borders = segments.slice(1).map((s) => s.from);
  const out: Heard[] = [];
  facts.phrases.forEach((p, phrase) => {
    if (p.to < press - far - 1 || p.from > press) return;
    for (const f of p.takes) {
      const edits = editsOf(f.take);
      for (const note of f.notes) {
        const mid = (note.start + note.end) / 2;
        if (!segments.some((s) => s.take === f.take && mid >= s.from && mid < s.to)) continue;
        const cut = borders.find((t) => t > note.start - 0.12 && t < note.end + 0.05) ?? null;
        const at = faultAt(note, cut), ago = press - at;
        if (ago < near || ago > far) continue;
        const edited = edits?.notes[note.id] !== undefined;
        const bad = Math.max(0, 1 - note.score / 100);
        const suspicion = REGIE.baseSuspicion + bad + (note.clips > 0 ? 0.5 : 0) + (cut === null ? 0 : 0.45) + (edited ? 0.3 : 0);
        const when = Math.exp(-0.5 * (Math.log(ago / reaction) / REGIE.reactionSpread) ** 2);
        out.push({ phrase, take: f.take, note, at, weight: when * suspicion, cut, edited });
      }
    }
  });
  return out.sort((a, b) => b.weight - a.weight);
}

/** The phrase a press belongs to when no note was heard: the one that sounded last before it. */
export function phraseBefore(facts: Facts, press: number): number {
  let best = 0;
  facts.phrases.forEach((p, i) => { if (p.from <= press - REGIE.lookBack[0]) best = i; });
  return best;
}

/** The notes the comp plays, in order (a mark is moved to the one before or after). */
export function playedNotes(facts: Facts, segments: readonly CompSegment[]): { readonly phrase: number; readonly take: string; readonly note: NoteFact }[] {
  const out: { phrase: number; take: string; note: NoteFact }[] = [];
  facts.phrases.forEach((p, phrase) => {
    const seen = new Set<string>();
    for (const f of p.takes) {
      for (const note of f.notes) {
        const mid = (note.start + note.end) / 2;
        if (seen.has(`${f.take}:${note.id}`) || !segments.some((s) => s.take === f.take && mid >= s.from && mid < s.to)) continue;
        seen.add(`${f.take}:${note.id}`);
        out.push({ phrase, take: f.take, note });
      }
    }
  });
  return out.sort((a, b) => a.note.start - b.note.start);
}

/** What the analysis finds wrong with a note, the clearest first (chips); empty: it finds nothing. */
export function suspects(n: NoteFact, heard?: Pick<Heard, 'cut' | 'edited'>): Chip[] {
  const list: [Chip, number][] = [];
  if (heard !== undefined && (heard.cut !== null || heard.edited)) list.push(['artefact', 2]);
  if (n.clips > 0) list.push(['noise', 1.8]);
  if (n.sure && Math.abs(n.cents) >= 12) list.push([n.cents > 0 ? 'high' : 'low', Math.abs(n.cents) / 20]);
  if (n.sure && n.sag <= -15) list.push(['low', -n.sag / 25]);
  if (n.sure && Math.abs(n.ms) >= 35) list.push([n.ms > 0 ? 'late' : 'early', Math.abs(n.ms) / 50]);
  if (n.snr < 20) list.push(['noise', 1]);
  if (n.drift >= 40) list.push(['tone', n.drift / 60]);
  const out: Chip[] = [];
  for (const [c] of list.sort((a, b) => b[1] - a[1])) if (!out.includes(c)) out.push(c);
  return out;
}

/** The take that plays a phrase now. */
export const playing = (facts: Facts, segments: readonly CompSegment[], phrase: number): string | null => {
  const p = facts.phrases[phrase];
  return p === undefined ? null : mainTake(segments, p.from, p.to);
};
