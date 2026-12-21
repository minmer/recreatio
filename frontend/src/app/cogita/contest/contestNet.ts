/**
 * 2026-12-21 (owner: "today I had huge problems with connectivity that had huge influence into the scores … the answer was too late
 * transmitted, and the next question couldn't be answered because it wasn't rightly loaded") — A CONTEST ON A BAD LINE, pure (checked by
 * `scripts/app-contest-net-check.mjs`):
 * <code>
 *   whose time counts   the device measures, the service checks (`contestModel.effectiveReaction`): a short delay costs nothing, a long one
 *                       at most `DELAY_COST` — if the clock of the device was compared with the service's
 *   settleLate          an answer that arrives after the reveal, but was given before it: its round is counted again — also "first" and
 *                       what follows from it for the others, and the streaks of later rounds. Sent at the end of a round, never during one
 *   foresee             what comes next by the rules: the device has all questions (`deck`) and knows when the next one opens (`Reveal.nextAt`),
 *                       so it opens it without waiting for a message; without contact it goes on alone for at most `AHEAD_MAX` questions
 *   holdOf              a pause waits until every device knows about it (`hold` → `ready` → `pause`) — the host may pause at once
 *   nextTry, patience   a hanging request is given up and sent again under the same number (the service keeps only one)
 * </code>
 */

import type { Card } from '../cardBasics';
import { creditOf, scoreRound } from '../rules';
import {
  activeEntrants, afterReveal, answerWindow, applyRounds, foldScores, historyOf, judge, pausedBetween, personOf, rank, roundDeadlineOf, rulesFor, tallyOf,
  type AnswerIn, type ContestState, type Question, type Recount, type Result, type Score
} from './contestModel';

/* -- Late answers ---------------------------------------------------------------------------------------------------------- */

/** Answers to revealed questions that no count has seen yet (live) — in the order they arrived. */
export function lateAnswers(s: ContestState): AnswerIn[] {
  if (s.config?.mode === 'race') return [];
  const people = new Set(activeEntrants(s).map((e) => e.id));
  const out: AnswerIn[] = [];
  for (const [index, reveal] of s.reveals) {
    const counted = new Set(reveal.results.map((r) => personOf(s, r.participant)));
    for (const a of s.answers.get(index)?.values() ?? []) if (a.seq > reveal.upto && people.has(a.participant) && !counted.has(a.participant)) out.push(a);
  }
  return out.sort((a, b) => a.seq - b.seq);
}

export interface Settled { readonly rounds: readonly Recount[]; readonly scores: readonly Score[] }

/**
 * COUNT AGAIN after late answers (`null`: nothing came late). The earliest round with one and every round after it are counted anew with the
 * times already found — so nothing else moves than what the late answers change: their own points, "first" (it can be taken from the
 * person who seemed to be first) and the streaks. An answer given after the reveal stays late: no points, and it is not looked at again.
 */
export function settleLate(s: ContestState, cardOf: (key: string | null, index: number) => Card | undefined, check: (card: Card, given: unknown) => number): Settled | null {
  const rules = s.config?.rules;
  const late = lateAnswers(s);
  if (rules === undefined || late.length === 0) return null;
  const from = Math.min(...late.map((a) => a.index));
  let reveals = new Map(s.reveals);
  const rounds: Recount[] = [];
  const sums = new Map<string, { total: number; correct: number; answered: number }>();
  for (const index of [...reveals.keys()].filter((i) => i >= from).sort((a, b) => a - b)) {
    const reveal = reveals.get(index)!;
    const q = s.questions.filter((x) => x.index === index).pop();
    if (q === undefined) continue;
    const card = cardOf(q.key, index) ?? reveal.card;
    const answers = s.answers.get(index);
    const window = answerWindow(q, s.timers.get(index));
    const entries: { result: Result; credit: number }[] = reveal.results.map((result) => {
      const a = answers?.get(personOf(s, result.participant));
      return { result, credit: a === undefined || a.device !== result.participant && a.participant !== result.participant ? (result.correct ? 1 : 0) : creditOf(card, a.given, check(card, a.given)) };
    });
    const mine = late.filter((a) => a.index === index);
    for (const a of mine) {
      const j = judge(a, q.startsAt, a.at, window, reveal.at, pausedBetween(s.pauses, q.startsAt, a.at));
      const credit = creditOf(card, a.given, check(card, a.given));
      entries.push({ result: { participant: a.participant, correct: !j.late && credit >= 0.999, reaction: j.reaction, late: j.late, points: null }, credit });
    }
    const points = scoreRound(rulesFor(rules, q.card), entries.filter((e) => !e.result.late).map((e) => ({ participant: e.result.participant, at: q.startsAt + e.result.reaction, correctness: e.credit })), q.startsAt, historyOf([...reveals.values()], index));
    const changed: Result[] = [];
    for (const e of entries) {
      const old = reveal.results.find((r) => r.participant === e.result.participant);
      const now: Result = { ...e.result, points: points.get(e.result.participant) ?? null };
      if (old !== undefined && JSON.stringify(old.points) === JSON.stringify(now.points)) continue;
      changed.push(now);
      const who = personOf(s, now.participant);
      const sum = sums.get(who) ?? { total: 0, correct: 0, answered: 0 };
      sums.set(who, { total: sum.total + (now.points?.total ?? 0) - (old?.points?.total ?? 0), correct: sum.correct + (now.correct ? 1 : 0) - (old?.correct === true ? 1 : 0), answered: sum.answered + (old === undefined ? 1 : 0) });
    }
    if (changed.length === 0) continue;
    /* How many chose what: only with every answer at hand (a merged device's may be missing). */
    const counted = new Set(entries.map((e) => personOf(s, e.result.participant)));
    const round: Recount = { index, results: changed, tally: mine.length === 0 ? [] : tallyOf([...(answers?.values() ?? [])].filter((a) => counted.has(a.participant))) };
    rounds.push(round);
    reveals = applyRounds(reveals, [round]);
  }
  if (rounds.length === 0) return null;
  const last = [...reveals.values()].sort((a, b) => b.index - a.index)[0]!;
  const before = new Map(foldScores(s, s.scores).map((x) => [x.participant, x] as const));
  const scores = activeEntrants(s).map((p): Score => {
    const was = before.get(p.id), d = sums.get(p.id);
    const got = last.results.find((r) => personOf(s, r.participant) === p.id);
    return {
      participant: p.id, name: p.name, team: p.team, total: (was?.total ?? 0) + (d?.total ?? 0), correct: (was?.correct ?? 0) + (d?.correct ?? 0),
      answered: (was?.answered ?? 0) + (d?.answered ?? 0), last: got === undefined ? was?.last ?? null : got.points
    };
  });
  return { rounds, scores: rank(scores) };
}

/** The state with a recount already in it — the main screen counts the open round on top of it. */
export const withSettled = (s: ContestState, x: Settled | null): ContestState => (x === null ? s : { ...s, reveals: applyRounds(s.reveals, x.rounds), scores: x.scores });

/** Is this a moment to publish a recount: the answer is being shown, or the game is over — never while people think about a question. */
export const settleNow = (s: ContestState): boolean => s.final || (s.current !== null && s.reveals.has(s.current.index));

/** How long the end waits for a device out of contact that still owes an answer to the last question (ms). */
export const FINAL_WAIT = 8000;

/** Who owes an answer to the last question and is out of contact now. */
export function owing(s: ContestState, absent: ReadonlySet<string>): string[] {
  const q = s.current;
  if (q === null) return [];
  const who = s.answered.get(q.index) ?? new Set<string>();
  return activeEntrants(s).filter((e) => !who.has(e.id) && absent.has(e.id)).map((e) => e.id);
}

/* -- What comes next, without a message -------------------------------------------------------------------------------------- */

/** So many questions a device opens alone, at most, before it hears from the main screen again. */
export const AHEAD_MAX = 3;
/** How much later than reckoned the reveal is assumed when the device did not hear of it (ms). */
const UNSEEN_REVEAL = 500;

/** When the question after `q` opens (service time) — `null`: not known, somebody decides it. `cut`: this device has no contact. */
export function nextOpens(s: ContestState, q: Question, now: number, cut: boolean): number | null {
  const rules = s.config?.rules;
  if (rules === undefined || q.index + 1 >= q.total) return null;
  const reveal = s.reveals.get(q.index);
  let due: number | null = null;
  if (reveal !== undefined) due = reveal.nextAt === undefined ? null : reveal.nextAt + pausedBetween(s.pauses, reveal.at, now);
  else if (cut) {
    const ends = [q.deadline, s.timers.get(q.index) ?? null].filter((x): x is number => x !== null);
    const then = q.deadline !== null && rules.roundTimer.onExpire === 'next' ? 'next' : 'stay';
    const after = afterReveal(rules, then);
    if (ends.length > 0 && after !== null) due = Math.min(...ends) + pausedBetween(s.pauses, q.startsAt, now) + (q.pace?.grace ?? 1500) + UNSEEN_REVEAL + after + (q.pace?.lead ?? 1500);
  }
  const first = s.questions[0];
  if (due !== null && rules.sessionTimer.enabled && first !== undefined && due > first.startsAt + rules.sessionTimer.seconds * 1000 + pausedBetween(s.pauses, first.startsAt, now)) return null;
  return due;
}

/**
 * WHAT THIS DEVICE SHOWS NOW: the state as heard, plus the question that is due by the rules although no message about it has come. With contact
 * only the one whose moment the reveal already named; without contact on and on, `AHEAD_MAX` at most. Never in a pause, nor while one is
 * being prepared, nor after the end. The countdown before it is shown as usual.
 */
export function foresee(s: ContestState, now: number, cut: boolean): ContestState {
  const rules = s.config?.rules;
  if (rules === undefined || s.config?.mode !== 'live' || s.paused || s.hold !== null || s.final || s.current === null) return s;
  let out = s;
  for (let i = 0; i < (cut ? AHEAD_MAX : 1); i++) {
    const q: Question = out.current!;
    const card = s.deck.get(q.index + 1);
    const due = nextOpens(out, q, now, cut);
    if (card === undefined || due === null || now < due - (q.pace?.lead ?? 1500)) break;
    const next: Question = { index: q.index + 1, key: card.key, total: q.total, card, startsAt: due, deadline: roundDeadlineOf(rules, card, due), seq: s.lastSeq, ahead: true, ...(q.pace === undefined ? {} : { pace: q.pace }) };
    out = { ...out, questions: [...out.questions, next], current: next };
  }
  return out;
}

/* -- A pause that every device knows of -------------------------------------------------------------------------------------- */

/** After this long the host is asked: pause now, or wait on (ms). */
export const HOLD_ASK = 4000;

export interface Hold { readonly ready: number; readonly of: number; readonly missing: readonly string[]; readonly long: boolean }

/** How far the pause is that is being prepared (`null`: none). */
export function holdOf(s: ContestState, now: number): Hold | null {
  if (s.hold === null) return null;
  const people = activeEntrants(s);
  const missing = people.filter((p) => !s.hold!.acks.has(p.id)).map((p) => p.id);
  return { ready: people.length - missing.length, of: people.length, missing, long: now - s.hold.at >= HOLD_ASK };
}

/* -- Sending again ----------------------------------------------------------------------------------------------------------- */

/** How long to wait before the n-th attempt after the first (ms). */
export const nextTry = (failures: number): number => Math.min(8000, 1000 * 1.6 ** Math.max(0, failures));

/** How long a request may take (ms): longer after every failure — a slow line is not a dead one —, and with its size (8 kB/s). */
export const patience = (failures: number, bytes = 0): number => Math.min(60_000, 8000 * 1.5 ** Math.max(0, failures) + bytes / 8);
