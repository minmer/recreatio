/**
 * 2026-12-26 — WHAT TO SING AGAIN, AND HOW (documentation/CANTORIUM.md "Control room"): a phrase weak in EVERY take, or one the
 * singer asked for. The reason is what all takes have in common, measured surely — the end sinks, too low, too early … — in singer's
 * words (keys under `cantoriumRegie.retake.reason`); without a common cause it only says that the place is weak everywhere. Places
 * close together are sung in one go; the list begins easily, and a demanding place is followed by an easier one. Pure.
 */

import type { CompSegment, ReviewDoc, ReviewRetake } from '../../store/model';
import { median } from '../suggest/stats';
import { mainTake } from '../takes';
import type { TargetNote } from '../types';
import { REGIE } from './constants';
import type { Place } from './state';
import type { Facts, NoteFact, PhraseFact } from './types';

export type Reason = ReviewRetake['reason'];

/** One trait of a note over the takes: the same fault in all of them, clearly. */
interface Fault { readonly key: string; readonly size: number; readonly value: number }

const LIMIT = { cents: 14, sag: 15, ms: 45, snr: 18, drift: 45 } as const;

function commonFaults(notes: readonly NoteFact[]): Fault[] {
  const sure = notes.filter((n) => n.sure), out: Fault[] = [];
  if (sure.length === 0 || sure.length < Math.ceil(notes.length * 0.6)) return out;
  const all = (f: (n: NoteFact) => number, min: number): number | null => {
    const v = sure.map(f), m = median(v);
    return Math.abs(m) >= min && v.every((x) => Math.sign(x) === Math.sign(m) && Math.abs(x) >= min * 0.6) ? m : null;
  };
  const sag = all((n) => n.sag, LIMIT.sag), cents = all((n) => n.cents, LIMIT.cents), ms = all((n) => n.ms, LIMIT.ms);
  if (sag !== null && sag < 0) out.push({ key: 'sag', size: -sag / LIMIT.sag, value: Math.round(-sag) });
  if (cents !== null) out.push({ key: cents < 0 ? 'flat' : 'sharp', size: Math.abs(cents) / LIMIT.cents, value: Math.round(Math.abs(cents)) });
  if (ms !== null) out.push({ key: ms < 0 ? 'early' : 'late', size: Math.abs(ms) / LIMIT.ms, value: Math.round(Math.abs(ms)) });
  if (sure.every((n) => n.clips > 0)) out.push({ key: 'clipped', size: 3, value: 0 });
  if (sure.every((n) => n.snr < LIMIT.snr)) out.push({ key: 'noise', size: 1.2, value: 0 });
  if (sure.every((n) => n.drift >= LIMIT.drift) && sag === null) out.push({ key: 'unsteady', size: 1, value: Math.round(median(sure.map((n) => n.drift))) });
  return out;
}

/** What the takes of a phrase have in common: the clearest fault, with the note it is on. */
export function reasonOf(takes: readonly PhraseFact[], targets: readonly number[], focus?: number): Reason {
  const sung = takes.filter((t) => t.sung > 0);
  const nowhere = targets.find((n) => sung.length > 0 && sung.every((t) => t.missing.includes(n)));
  if (nowhere !== undefined) return { key: 'missing', note: nowhere };
  let best: { fault: Fault; note: number } | null = null;
  for (const n of focus === undefined ? targets : [focus]) {
    const notes = sung.map((t) => t.notes.find((x) => x.target === n)).filter((x): x is NoteFact => x !== undefined);
    for (const fault of commonFaults(notes)) if (best === null || fault.size > best.fault.size) best = { fault, note: n };
  }
  if (best === null) return { key: focus === undefined ? 'weak' : 'asked', ...(focus === undefined ? {} : { note: focus }) };
  return { key: best.fault.key, note: best.note, values: { size: best.fault.value } };
}

/** The same clear fault in every take of the phrase: a middling phrase is then worth singing again, not only a poor one. */
export function sharedFault(takes: readonly PhraseFact[], targets: readonly number[]): boolean {
  const sung = takes.filter((t) => t.sung > 0);
  return targets.some((n) => commonFaults(sung.flatMap((t) => t.notes.filter((x) => x.target === n))).some((f) => f.size >= REGIE.clearFault));
}

export interface RetakePlace {
  /** Ids of the entries of the review it holds (none: found by the analysis just now). */
  readonly ids: readonly string[];
  readonly from: number;
  readonly to: number;
  readonly phrases: readonly number[];
  readonly reasons: readonly Reason[];
  readonly by: 'me' | 'analysis';
  readonly rounds: number;
  /** How demanding the place is: high and long notes. */
  readonly demand: number;
}

function demandOf(targets: readonly TargetNote[], inside: readonly number[], all: readonly [number, number]): number {
  const mine = targets.filter((t) => inside.includes(t.index));
  if (mine.length === 0 || all[1] <= all[0]) return 0.5;
  const top = Math.max(...mine.map((t) => t.midi)), long = Math.max(...mine.map((t) => t.end - t.start));
  return 0.75 * ((top - all[0]) / (all[1] - all[0])) + 0.25 * Math.min(1, long / 3);
}

/** Easy first, and a demanding place between easier ones: never the hard ones in a row while an easier one is left. */
export function kindOrder<T extends { readonly demand: number; readonly from: number }>(list: readonly T[]): T[] {
  const hard = list.filter((x) => x.demand >= 0.75).sort((a, b) => a.demand - b.demand), easy = list.filter((x) => x.demand < 0.75).sort((a, b) => a.demand - b.demand);
  const out: T[] = [];
  const warm = Math.min(2, Math.max(0, easy.length - Math.max(0, hard.length - 1)));
  out.push(...easy.splice(0, warm));
  while (hard.length > 0 || easy.length > 0) {
    const h = hard.shift(); if (h !== undefined) out.push(h);
    const share = hard.length === 0 ? easy.length : Math.max(1, Math.floor(easy.length / (hard.length + 1)));
    out.push(...easy.splice(0, share));
  }
  return out;
}

/** THE RETAKE LIST (see the header). */
export function retakesOf(facts: Facts, places: readonly Place[], review: ReviewDoc, targets: readonly TargetNote[]): RetakePlace[] {
  const pitched = targets.filter((t) => Number.isFinite(t.midi) && t.unpitched !== true).map((t) => t.midi);
  const range: [number, number] = pitched.length === 0 ? [0, 0] : [Math.min(...pitched), Math.max(...pitched)];
  const open = Object.entries(review.retakes).filter(([, r]) => r.state === 'open');
  const single: RetakePlace[] = [];
  for (const p of places) {
    if (p.state !== 'again') continue;
    const phrase = facts.phrases[p.index]!, mine = open.filter(([, r]) => r.from < p.to - 0.01 && r.to > p.from + 0.01);
    single.push({
      ids: mine.map(([id]) => id), from: p.from, to: p.to, phrases: [p.index], reasons: [mine[0]?.[1].reason ?? reasonOf(phrase.takes, phrase.targets)],
      by: mine.some(([, r]) => r.by === 'me') ? 'me' : 'analysis', rounds: mine.reduce((s, [, r]) => s + r.rounds, 0), demand: demandOf(targets, phrase.targets, range)
    });
  }
  const joined: RetakePlace[] = [];
  for (const r of single.sort((a, b) => a.from - b.from)) {
    const top = joined[joined.length - 1];
    if (top !== undefined && r.from - top.to <= REGIE.joinGapS && r.to - top.from <= REGIE.placeS[1] && r.reasons[0]?.note === undefined && top.reasons[top.reasons.length - 1]?.note === undefined && r.phrases[0] === top.phrases[top.phrases.length - 1]! + 1) {
      joined[joined.length - 1] = { ids: [...top.ids, ...r.ids], from: top.from, to: r.to, phrases: [...top.phrases, ...r.phrases], reasons: [...top.reasons, ...r.reasons], by: top.by === 'me' || r.by === 'me' ? 'me' : 'analysis', rounds: Math.max(top.rounds, r.rounds), demand: Math.max(top.demand, r.demand) };
    } else joined.push(r);
  }
  return kindOrder(joined);
}

/** How a new round compares with the best that was there: points of the phrases it sings. */
export type Verdict = 'clear' | 'better' | 'similar' | 'notYet';
export function verdictOf(before: number, now: number): Verdict {
  if (now >= REGIE.clearlyGood && now >= before + REGIE.better) return 'clear';
  if (now >= before + REGIE.better) return 'better';
  return now >= before - REGIE.better ? 'similar' : 'notYet';
}

/**
 * How a whole recording compares with what plays now, over the places it sings to the end (or, when it sings none, those it has any of):
 * points by the number of notes. Verdict null: nothing plays there yet.
 */
export function verdictOver(facts: Facts, take: string, segments: readonly CompSegment[]): { readonly verdict: Verdict | null; readonly value: number } {
  const rows = facts.phrases.flatMap((p) => {
    const now = p.takes.find((x) => x.take === take), other = mainTake(segments, p.from, p.to), before = p.takes.find((x) => x.take === other);
    return now === undefined || now.sung === 0 ? [] : [{ whole: now.missing.length === 0, n: Math.max(1, p.targets.length), now: now.value, before: before === undefined || before.sung === 0 ? null : before.value }];
  });
  const used = rows.some((r) => r.whole) ? rows.filter((r) => r.whole) : rows, both = used.filter((r) => r.before !== null);
  const mean = (list: typeof used, of: (r: (typeof used)[number]) => number): number => list.reduce((s, r) => s + of(r) * r.n, 0) / Math.max(1, list.reduce((s, r) => s + r.n, 0));
  return { value: mean(used, (r) => r.now), verdict: both.length === 0 ? null : verdictOf(mean(both, (r) => r.before!), mean(both, (r) => r.now)) };
}

/** The one hint after a round: its clearest fault that was measured surely; null: nothing to say. */
export function hintOf(fact: PhraseFact): Reason | null {
  if (fact.missing.length > 0) return { key: 'missing', note: fact.missing[0]! };
  let best: { fault: Fault; note: number | null } | null = null;
  for (const n of fact.notes) for (const fault of commonFaults([n])) if (best === null || fault.size > best.fault.size) best = { fault, note: n.target };
  return best === null ? null : { key: best.fault.key, ...(best.note === null ? {} : { note: best.note }), values: { size: best.fault.value } };
}
