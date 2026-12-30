/**
 * ORBIS — WHAT ONE LEARNER KNOWS IN ONE WORLD (order 4.2, 4.3), always from the answers, never from earlier numbers.
 *
 * Every question keeps a state from its own answers (its contribution to what it covers); every group keeps one from all
 * answers to its direct questions, each with the correctness this answer has for this group. An answer that is the newest
 * is one step (`cogita/knowness.ts`), an older one — from another device — folds that one list again. The result depends
 * only on the set of answers, not on their order.
 *
 * Answers on a tower's own learning path do not count for winning it (order 4.4). Where such answers exist, a second
 * state without them is carried along; `without` asks for it.
 *
 * What a learner brought along from an earlier world (`Seed`, DECISIONS D85) stands in the same line of time, at its real moment: the next
 * answer goes on from it. What had been given there without an answer is no summand: the better of it and of the sum counts, until an
 * answer to the group is not right.
 */

import { gradeOf, step, type CardState, type Spacing } from '../../cogita/knowness';
import { correctnessFor, coverCorrectness, winsBy } from './correctness';
import { bestOf, curveAsBefore, curveOf, datesOf, FLAT_ZERO, split, sumAt, valueAt, type Term } from './curves';
import { towerOf } from './ids';
import { EPS, SECURE, type Answer, type Curve, type Dates, type GroupId, type GroupState, type Mistake, type QuestionId, type Reach, type Seed, type TowerId } from './types';

/** What has to be known of an answered question; kept on the device, so its region need not be loaded again. */
export interface Facts {
  readonly direct: readonly GroupId[];
  readonly mistakes: readonly Mistake[];
  readonly reach: Reach;
}
/** `undefined`: the question is gone (with its tower, say). Its answers stay stored and count for nothing. */
export type FactsOf = (question: QuestionId) => Facts | undefined;

/** The one order of answers, the same on every device. */
export const byTime = (a: Pick<Answer, 'at' | 'id'>, b: Pick<Answer, 'at' | 'id'>): number =>
  a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The towers an answer to this question touches: those of its direct groups and of everything it covers. */
export function towersOf(facts: Pick<Facts, 'direct' | 'reach'>): Set<TowerId> {
  const out = new Set<TowerId>();
  for (const g of facts.direct) out.add(towerOf(g));
  for (const c of facts.reach) out.add(towerOf(c.group));
  return out;
}

const pathOf = (answer: Answer): TowerId | undefined => (answer.place.way === 'path' ? answer.place.at : undefined);

/**
 * Two histories of the same group come together: the later one is the last word, and it is as strong as the better of the two, never as their
 * sum. No step from one to the other: what was repeated there in between, or the same answers once more, would count as remembered time. A
 * mistake after the older state ends it; only its best stays, for relearning.
 */
function goOn(state: CardState | null, seed: Seed): CardState {
  const { best, lapsed, wrong } = seed.real!, q = gradeOf(seed.real!.q) === 'wrong' ? 0 : seed.real!.q;
  const alone: CardState = { at: seed.at, interval: seed.interval, elapsed: 0, best, q, lapsed, answers: 1 };
  if (state === null) return alone;
  const grade = gradeOf(q), broken = grade === 'wrong' || (wrong !== null && wrong > state.at && wrong < seed.at);
  return {
    ...alone, interval: grade === 'correct' && !broken && !state.lapsed ? Math.max(alone.interval, state.interval) : alone.interval,
    best: Math.max(best, broken && !state.lapsed ? state.interval : state.best), answers: state.answers + 1
  };
}

/** One series of answers with its state, and with the states that leave out a tower's own path. */
class Track {
  readonly answers: Answer[] = [];
  /** What an earlier world left, by time. */
  readonly seeds: Seed[] = [];
  private readonly values: number[] = [];
  private state: CardState | null = null;
  private line: Curve = FLAT_ZERO;
  private readonly free = new Map<TowerId, { state: CardState | null; line: Curve }>();

  constructor(private readonly spacing?: Spacing) {}

  add(answer: Answer, value: number): void {
    const path = pathOf(answer);
    if (path !== undefined && !this.free.has(path)) this.free.set(path, { state: this.state, line: this.line });
    let i = this.answers.length;
    while (i > 0 && byTime(answer, this.answers[i - 1]) < 0) i -= 1;
    this.answers.splice(i, 0, answer);
    this.values.splice(i, 0, value);
    const newest = i === this.answers.length - 1 && !this.seeds.some((s) => s.real !== undefined && s.at > answer.at);
    this.state = newest ? this.step(this.state, i) : this.fold();
    this.line = this.lineOf(this.state);
    for (const [tower, kept] of this.free) {
      if (newest && path === tower) continue;
      kept.state = newest ? this.step(kept.state, i) : this.fold(tower);
      kept.line = this.lineOf(kept.state, tower);
    }
  }

  sow(seed: Seed): void {
    if (this.seeds.some((s) => s.id === seed.id)) return;
    this.seeds.push(seed);
    this.seeds.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    this.state = this.fold();
    this.line = this.lineOf(this.state);
    for (const [tower, kept] of this.free) { kept.state = this.fold(tower); kept.line = this.lineOf(kept.state, tower); }
  }

  /** The last word is one of the earlier world: then it fades exactly as it did there. */
  private lineOf(state: CardState | null, without?: TowerId): Curve {
    return state !== null && this.lastSeed(without) !== undefined ? curveAsBefore(state.at, state.interval, state.q) : curveOf(state);
  }
  /** The last thing said about it, if an earlier world said it. An answer of the same moment comes after it. */
  lastSeed(without?: TowerId): Seed | undefined {
    if (this.seeds.length === 0) return undefined;
    const at = this.newest(without)?.at ?? -Infinity;
    for (let i = this.seeds.length - 1; i >= 0; i -= 1) if (this.seeds[i].real !== undefined) return this.seeds[i].at > at ? this.seeds[i] : undefined;
    return undefined;
  }
  /** What was given there without an answer, as long as no answer since was less than right. */
  past(without?: TowerId): readonly Curve[] {
    if (this.seeds.length === 0) return [];
    let wrong = -Infinity;
    for (let i = this.answers.length - 1; i >= 0; i -= 1) if ((without === undefined || pathOf(this.answers[i]) !== without) && gradeOf(this.values[i]) !== 'correct') { wrong = this.answers[i].at; break; }
    for (const s of this.seeds) if (s.real !== undefined) wrong = Math.max(wrong, s.real.wrong ?? -Infinity);
    return this.seeds.filter((s) => s.real === undefined && s.at > wrong).map((s) => curveAsBefore(s.at, s.interval, 1));
  }

  private step(state: CardState | null, i: number): CardState { return step(state, { at: this.answers[i].at, correctness: this.values[i] }, this.spacing); }

  private fold(without?: TowerId): CardState | null {
    let state: CardState | null = null, s = 0;
    const seedsUntil = (at: number): void => { for (; s < this.seeds.length && this.seeds[s].at <= at; s += 1) if (this.seeds[s].real !== undefined) state = goOn(state, this.seeds[s]); };
    for (let i = 0; i < this.answers.length; i += 1) if (without === undefined || pathOf(this.answers[i]) !== without) { seedsUntil(this.answers[i].at); state = this.step(state, i); }
    seedsUntil(Infinity);
    return state;
  }

  /** The newest answer, or the newest that does not lie on this tower's own path. */
  newest(without?: TowerId): Answer | undefined {
    if (without === undefined || !this.free.has(without)) return this.answers[this.answers.length - 1];
    for (let i = this.answers.length - 1; i >= 0; i -= 1) if (pathOf(this.answers[i]) !== without) return this.answers[i];
    return undefined;
  }

  last(without?: TowerId): CardState | null {
    const kept = without === undefined ? undefined : this.free.get(without);
    return kept === undefined ? this.state : kept.state;
  }

  curve(without?: TowerId): Curve {
    const kept = without === undefined ? undefined : this.free.get(without);
    return kept === undefined ? this.line : kept.line;
  }
}

interface Group {
  readonly own: Track;
  /** The answered questions that test it directly. */
  readonly direct: Set<QuestionId>;
  /** The answered questions that cover it, by id, so that sums come out the same to the last digit. */
  readonly covers: { readonly question: QuestionId; readonly share: number; readonly track: Track }[];
  /** The last answer that touched it. */
  since: number;
  dates?: Dates;
  state?: GroupState;
}

export class Knowing {
  private readonly ids = new Set<string>();
  private readonly questions = new Map<QuestionId, Track>();
  private readonly groups = new Map<GroupId, Group>();

  constructor(readonly facts: FactsOf, private readonly spacing?: Spacing) {}

  /** The groups whose knowness it touches: the direct ones first. Nothing for an answer that is already here. */
  add(answer: Answer): readonly GroupId[] {
    if (this.ids.has(answer.id) || !Number.isFinite(answer.at)) return [];
    this.ids.add(answer.id);
    const facts = this.facts(answer.question);
    if (facts === undefined) return [];
    let track = this.questions.get(answer.question);
    if (track === undefined) {
      track = new Track(this.spacing);
      this.questions.set(answer.question, track);
      for (const c of facts.reach) {
        const covers = this.group(c.group).covers;
        let i = covers.length;
        while (i > 0 && answer.question < covers[i - 1].question) i -= 1;
        covers.splice(i, 0, { question: answer.question, share: c.share, track });
      }
    }
    track.add(answer, coverCorrectness(answer));
    const touched: GroupId[] = [];
    const touch = (id: GroupId): Group => {
      const group = this.group(id);
      group.since = Math.max(group.since, answer.at);
      group.dates = undefined;
      group.state = undefined;
      touched.push(id);
      return group;
    };
    for (const id of new Set(facts.direct)) {
      const group = touch(id);
      group.direct.add(answer.question);
      group.own.add(answer, correctnessFor(facts, answer, id));
    }
    for (const c of facts.reach) touch(c.group);
    return touched;
  }

  /** What the group held in an earlier world. Nothing for one that is already here. */
  sow(id: GroupId, seed: Seed): void {
    if (!Number.isFinite(seed.at) || !Number.isFinite(seed.interval)) return;
    const group = this.group(id);
    group.own.sow(seed);
    group.dates = undefined;
    group.state = undefined;
  }
  /** What was sown for it. */
  sown(id: GroupId): readonly Seed[] { return this.groups.get(id)?.own.seeds ?? []; }

  /** Many at once, in any order. */
  addAll(answers: Iterable<Answer>): ReadonlySet<GroupId> {
    const touched = new Set<GroupId>();
    for (const a of [...answers].sort(byTime)) for (const g of this.add(a)) touched.add(g);
    return touched;
  }

  has(answer: Pick<Answer, 'id'>): boolean { return this.ids.has(answer.id); }

  private group(id: GroupId): Group {
    let group = this.groups.get(id);
    if (group === undefined) this.groups.set(id, (group = { own: new Track(this.spacing), direct: new Set(), covers: [], since: -Infinity }));
    return group;
  }

  /* -- A group ------------------------------------------------------------------------------------------- */

  /** The exact summands: its own knowledge with share 1, then one for each covering question. */
  terms(id: GroupId, without?: TowerId): readonly Term[] {
    const group = this.groups.get(id);
    return group === undefined ? [] : [{ share: 1, curve: group.own.curve(without) }, ...this.covers(group, without)];
  }

  private covers(group: Group, without?: TowerId): Term[] {
    return group.covers.map((c) => ({ share: c.share, curve: c.track.curve(without) }));
  }

  /** What an earlier world gave it without an answer: it counts beside the sum, the better one holds. */
  past(id: GroupId, now: number, without?: TowerId): number { return bestOf(this.groups.get(id)?.own.past(without) ?? [], now); }

  value(id: GroupId, now: number, without?: TowerId): number { return Math.max(sumAt(this.terms(id, without), now), this.past(id, now, without)); }

  /** The sum before it is cut off at 100 percent: what a further contribution is added to. */
  raw(id: GroupId, now: number): number {
    let sum = 0;
    for (const t of this.terms(id)) sum += t.share * valueAt(t.curve, now);
    return sum;
  }

  secure(id: GroupId, now: number, without?: TowerId): boolean { return this.value(id, now, without) >= SECURE - EPS; }

  /** Was the last answer to it right for winning (`winsBy`)? `null`: never asked. */
  went(id: GroupId, without?: TowerId): boolean | null {
    const own = this.groups.get(id)?.own, before = own?.lastSeed(without);
    if (before !== undefined) return gradeOf(before.real!.q) === 'correct';
    const last = own?.newest(without);
    if (last === undefined) return null;
    const facts = this.facts(last.question);
    return facts !== undefined && winsBy(facts, last, id);
  }

  /** At 100 percent for winning: after an unknown mistake only what other questions show of it counts (DECISIONS D72). */
  stands(id: GroupId, now: number, without?: TowerId): boolean {
    if (!this.secure(id, now, without)) return false;
    return this.went(id, without) !== false || sumAt(this.covers(this.groups.get(id)!, without), now) >= SECURE - EPS || this.past(id, now, without) >= SECURE - EPS;
  }

  /** Its own knowledge alone. */
  own(id: GroupId, now: number): number {
    const group = this.groups.get(id);
    return group === undefined ? 0 : valueAt(group.own.curve(), now);
  }

  /** From when on it only sinks: the last answer that touched it, or what an earlier world left later. */
  from(id: GroupId): number {
    const group = this.groups.get(id);
    return group === undefined ? -Infinity : group.own.seeds.reduce((at, s) => Math.max(at, s.at), group.since);
  }

  dates(id: GroupId): Dates {
    const group = this.groups.get(id), from = this.from(id);
    if (group === undefined || from === -Infinity) return { due: null, warn: null, gone: null };
    return (group.dates ??= datesOf(this.terms(id), from, group.own.past()));
  }

  /** What is stored for the group; `null`: no answer has touched it, and nothing was brought along. */
  state(id: GroupId): GroupState | null {
    const group = this.groups.get(id), from = this.from(id);
    if (group === undefined || from === -Infinity) return null;
    const past = group.own.past();
    return (group.state ??= { own: group.own.curve(), ...split(this.covers(group), from), ...(past.length === 0 ? {} : { past }), ...this.dates(id) });
  }

  /** The state its own answers left behind: when it was asked last and how that went. `null`: never asked. */
  asked(id: GroupId, without?: TowerId): CardState | null { return this.groups.get(id)?.own.last(without) ?? null; }

  /** The last answer that touched it, also through a cover. */
  since(id: GroupId, without?: TowerId): number | null {
    const group = this.groups.get(id);
    let since = group?.since ?? -Infinity;
    if (group !== undefined && without !== undefined && [group.own, ...group.covers.map((c) => c.track)].some((t) => t.newest() !== t.newest(without))) {
      since = Math.max(group.own.newest(without)?.at ?? -Infinity, ...group.covers.map((c) => c.track.newest(without)?.at ?? -Infinity));
    }
    return since === -Infinity ? null : since;
  }

  /** Every group an answer has touched. */
  touched(): Iterable<GroupId> { return this.groups.keys(); }

  /* -- A question ---------------------------------------------------------------------------------------- */

  /** What it gives to the groups it covers, before the share. */
  contribution(question: QuestionId, now: number): number {
    const track = this.questions.get(question);
    return track === undefined ? 0 : valueAt(track.curve(), now);
  }

  answers(question: QuestionId): readonly Answer[] { return this.questions.get(question)?.answers ?? []; }

  /** The answered questions that touch the group. */
  questionsOn(id: GroupId): readonly QuestionId[] {
    const group = this.groups.get(id);
    return group === undefined ? [] : [...group.direct, ...group.covers.map((c) => c.question)];
  }
}
