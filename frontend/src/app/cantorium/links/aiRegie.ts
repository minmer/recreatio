/**
 * 2026-12-26 — THE CONTROL ROOM FOR THE ASSISTANT (documentation/CANTORIUM.md "Control room", MCP.md "Cantorium"): the review of a track as
 * bars and words — the state of every phrase, the open questions, the singer's marks with their chips, the places to sing again with
 * why, and what was decided. It is read from what the control room wrote into the review (its `summary` is as old as `at` says); no
 * analysis runs here. Never audio. Pure.
 */

import type { ReviewDoc } from '../store/model';

export interface RegieBrief {
  /** When the control room last wrote the state of the phrases. */
  readonly at?: string;
  /** When the voice was last listened through. */
  readonly heard?: string;
  readonly minutesLeft?: number;
  readonly phrases?: readonly { readonly bar: string; readonly words?: string; readonly state: string; readonly take?: number; readonly score?: number }[];
  readonly questions?: readonly { readonly bar: string; readonly words?: string; readonly between: string; readonly takes: readonly number[] }[];
  readonly marks?: readonly { readonly bar: string; readonly words?: string; readonly syl?: string; readonly mark: 'wrong' | 'beautiful'; readonly state: string; readonly chips?: readonly string[] }[];
  readonly singAgain?: readonly { readonly bar: string; readonly words?: string; readonly syl?: string; readonly why: string; readonly askedBy: string; readonly rounds?: number }[];
  readonly decided?: readonly { readonly bar: string; readonly words?: string; readonly by: string; readonly question?: string; readonly answer?: string; readonly on: string }[];
}

export interface RegieWhere {
  /** The printed bar at a session time. */
  readonly bar: (seconds: number) => string;
  /** The syllable of a written note. */
  readonly syllable: (target: number) => string | undefined;
  /** The number a take is called by. */
  readonly lane: (take: string) => number | null;
}

const LIMIT = 80;
const day = (iso: string): string => iso.slice(0, 10);

/** Null: nothing was done in the control room yet. */
export function regieBrief(review: ReviewDoc | undefined, at: RegieWhere): RegieBrief | null {
  if (review === undefined) return null;
  const { summary } = review;
  const wordsAt = (from: number, to: number): { readonly words?: string } => {
    const mid = (from + to) / 2, w = summary?.phrases.find((p) => mid >= p.from - 0.01 && mid <= p.to + 0.01)?.words ?? '';
    return w === '' ? {} : { words: w };
  };
  const syl = (target: number | undefined): { readonly syl?: string } => { const s = target === undefined ? undefined : at.syllable(target)?.trim(); return s === undefined || s === '' ? {} : { syl: s }; };
  /* A sung note of a written one is called t<index>. */
  const targetOf = (note: string | undefined): number | undefined => (note !== undefined && /^t\d+$/.test(note) ? Number(note.slice(1)) : undefined);
  const some = <T,>(key: string, list: readonly T[]): object => (list.length === 0 ? {} : { [key]: list.slice(-LIMIT) });
  const phrases = (summary?.phrases ?? []).map((p) => ({
    bar: at.bar(p.from), ...(p.words === '' ? {} : { words: p.words }), state: p.state, ...(p.take === null ? {} : { take: p.take }), ...(p.score === null ? {} : { score: p.score })
  }));
  const questions = (summary?.questions ?? []).map((q) => ({ bar: at.bar(q.from), ...wordsAt(q.from, q.from + 0.02), between: q.kind, takes: [...new Set([q.a, q.b])].filter((n) => n > 0) }));
  const marks = Object.values(review.marks).sort((a, b) => a.at - b.at).map((m) => ({
    bar: at.bar(m.from), ...wordsAt(m.from, m.to), ...syl(targetOf(m.note)), mark: m.kind, state: m.state, ...(m.chips === undefined || m.chips.length === 0 ? {} : { chips: m.chips })
  }));
  const asked = Object.values(review.retakes).filter((r) => r.state === 'open');
  /* What the control room found weak by itself has no entry yet: the summary's phrases say it. */
  const found = (summary?.phrases ?? []).filter((p) => p.state === 'again' && !asked.some((r) => r.from < p.to - 0.01 && r.to > p.from + 0.01))
    .map((p) => ({ from: p.from, to: p.to, by: 'analysis', reason: { key: 'weak' } as { readonly key: string; readonly note?: number }, rounds: 0 }));
  const singAgain = [...asked, ...found].sort((a, b) => a.from - b.from).map((r) => ({
    bar: at.bar(r.from), ...wordsAt(r.from, r.to), ...syl(r.reason.note), why: r.reason.key, askedBy: r.by === 'me' ? 'singer' : 'analysis', ...(r.rounds === 0 ? {} : { rounds: r.rounds })
  }));
  const answers = Object.values(review.answers);
  const decided = Object.values(review.locks).sort((a, b) => a.from - b.from).map((l) => {
    const a = answers.filter((x) => x.from < l.to - 0.01 && x.to > l.from + 0.01).sort((x, y) => (x.made < y.made ? 1 : -1))[0];
    const said = a === undefined ? undefined : a.choice === 'same' || a.choice === 'neither' ? a.choice
      : a.kind === 'take' ? `take ${at.lane(a[a.choice].take) ?? '?'}` : a.kind === 'cut' ? 'cut' : (a[a.choice].strength ?? 0) === 0 ? 'as sung' : a[a.choice].strength === 1 ? 'corrected' : 'lightly corrected';
    return { bar: at.bar(l.from), ...wordsAt(l.from, l.to), by: l.by, ...(a === undefined || said === undefined ? {} : { question: a.kind, answer: said }), on: day(l.made) };
  });
  if (phrases.length + marks.length + singAgain.length + decided.length === 0) return null;
  return {
    ...(summary === undefined ? {} : { at: summary.at, minutesLeft: summary.minutes }), ...(review.heard === undefined ? {} : { heard: review.heard }),
    ...some('phrases', phrases), ...some('questions', questions), ...some('marks', marks), ...some('singAgain', singAgain), ...some('decided', decided)
  };
}
