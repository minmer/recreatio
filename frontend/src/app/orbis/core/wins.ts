/**
 * ORBIS — WINNING A TOWER (order 4.4): the two ways to a level, an arena round, and the value of a tower over time.
 *
 * Wins are stored and are the truth: nothing computed later takes one away. What is computed is only when a tower falls.
 */

import type { Spacing } from '../../cogita/knowness';
import { correctnessFor, isRight, winsBy } from './correctness';
import { towerOf } from './ids';
import { byTime, Knowing, towersOf, type Facts, type FactsOf } from './knowing';
import { atLeast, EPS, GONE, LEVEL_1, LEVEL_2, type Answer, type GroupId, type Level, type Tower, type TowerId, type TowerState, type Win, type WinLevel } from './types';

/* -- The table -------------------------------------------------------------------------------------------- */

/** How a tower of `n` groups went in a round: groups right, those of them right at the first try, corrections. */
export interface Went { readonly n: number; readonly right: number; readonly first: number; readonly corrections: number }

export function arenaLevel(went: Went): 0 | WinLevel {
  if (went.n === 0) return 0;
  if (went.first >= went.n) return 3;
  if (went.right >= atLeast(LEVEL_2, went.n) && went.corrections <= 1) return 2;
  return went.right >= atLeast(LEVEL_1, went.n) ? 1 : 0;
}

/** `secure` of `n` groups stand at 100 percent at the same time. */
export function momentLevel(n: number, secure: number): 0 | WinLevel {
  if (n === 0) return 0;
  return secure >= n ? 3 : secure >= atLeast(LEVEL_2, n) ? 2 : secure >= atLeast(LEVEL_1, n) ? 1 : 0;
}

/** Its groups are all gone: nothing is won by the moment then, whatever it was without its own path. */
export const allGone = (knowing: Knowing, groups: readonly GroupId[], now: number): boolean => !groups.some((g) => knowing.value(g, now) >= GONE - EPS);

/** The last answer that touched the tower and does not lie on its own learning path: only such a one brings the moment. */
export function lastFree(knowing: Knowing, tower: TowerId, groups: readonly GroupId[]): number {
  let at = -Infinity;
  for (const g of groups) at = Math.max(at, knowing.since(g, tower) ?? -Infinity);
  return at;
}

/** The moment, without what was answered on the tower's own learning path. */
export function momentOf(knowing: Knowing, tower: TowerId, groups: readonly GroupId[], now: number): 0 | WinLevel {
  let secure = 0;
  for (const g of groups) if (knowing.stands(g, now, tower)) secure += 1;
  return momentLevel(groups.length, secure);
}

/* -- A round ---------------------------------------------------------------------------------------------- */

interface InRound { readonly atStart: boolean; right: boolean; misses: number }

/**
 * One round in a tower or in the arena of a region. It counts how the answers were given, also when a group has sunk
 * meanwhile. A group is right when the last answer to it in the round was, or when it stood at 100 percent at the start
 * and has not been missed since. One wrong answer is one mistake, however many groups it hits; it is a correction as
 * soon as one of the groups it hit is right again.
 */
export class Round {
  private readonly groups = new Map<GroupId, InRound>();
  private readonly mistakes: (readonly GroupId[])[] = [];

  constructor(readonly towers: readonly Pick<Tower, 'id' | 'groups'>[], knowing: Knowing, now: number) {
    for (const t of towers) for (const g of t.groups) {
      const atStart = knowing.stands(g, now, t.id);
      this.groups.set(g, { atStart, right: atStart, misses: 0 });
    }
  }

  answer(facts: Pick<Facts, 'direct' | 'mistakes'>, answer: Pick<Answer, 'right' | 'key'>): void {
    const missed: GroupId[] = [];
    for (const g of new Set(facts.direct)) {
      const group = this.groups.get(g);
      if (group === undefined) continue;
      group.right = winsBy(facts, answer, g);
      if (!group.right) { group.misses += 1; missed.push(g); }
    }
    if (missed.length > 0) this.mistakes.push(missed);
  }

  ids(): Iterable<GroupId> { return this.groups.keys(); }
  right(group: GroupId): boolean { return this.groups.get(group)?.right === true; }
  misses(group: GroupId): number { return this.groups.get(group)?.misses ?? 0; }

  went(tower: Pick<Tower, 'id' | 'groups'>): Went {
    let right = 0;
    let first = 0;
    for (const g of tower.groups) {
      const group = this.groups.get(g);
      if (group?.right !== true) continue;
      right += 1;
      if (group.misses === 0) first += 1;
    }
    const corrections = this.mistakes.filter((m) => m.some((g) => towerOf(g) === tower.id && this.right(g))).length;
    return { n: tower.groups.length, right, first, corrections };
  }

  level(tower: Pick<Tower, 'id' | 'groups'>): 0 | WinLevel { return arenaLevel(this.went(tower)); }
}

/* -- The value of a tower over time ----------------------------------------------------------------------- */

interface Line {
  level: Level;
  /** Until then a win holds the tower, whatever is computed (`Win.holds`, DECISIONS D23). */
  held: number;
  readonly wins: Win[];
}

const newLine = (): Line => ({ level: 0, held: -Infinity, wins: [] });

/** What the stored state says at another moment. */
export const levelNow = (state: Pick<TowerState, 'level' | 'fall'>, now: number): Level =>
  state.level >= 1 && state.fall !== null && now > state.fall ? -1 : state.level;

/** Does this answer lower a group of the tower? Then a win made before no longer vouches for it. */
function lowers(facts: Facts, answer: Answer, tower: TowerId): boolean {
  if (isRight(answer.right)) return false;
  return facts.reach.some((c) => towerOf(c.group) === tower) || facts.direct.some((g) => towerOf(g) === tower && !isRight(correctnessFor(facts, answer, g)));
}

/**
 * All towers of one learner in one world. While a tower stands its value only rises; it falls when all its groups are
 * below 10 percent, and then every level can be won again.
 *
 * The replay for a new device needs no date for any answer: between two answers that touch a tower its groups only sink, so
 * it is enough to look before each of them whether all are below 10 percent.
 */
export class Towers {
  knowing: Knowing;
  private lines = new Map<TowerId, Line>();

  constructor(private readonly facts: FactsOf, private readonly groupsOf: (tower: TowerId) => readonly GroupId[] | undefined, private readonly spacing?: Spacing) {
    this.knowing = new Knowing(facts, spacing);
  }

  /** Everything from the beginning: a new device, a changed world. Answers and wins in any order, also twice. */
  load(answers: Iterable<Answer>, wins: Iterable<Win>): void {
    this.knowing = new Knowing(this.facts, this.spacing);
    this.lines = new Map();
    for (const w of wins) this.line(w.tower).wins.push(w);
    this.replay(this.knowing, [...answers], this.lines);
  }

  private line(tower: TowerId): Line {
    let line = this.lines.get(tower);
    if (line === undefined) this.lines.set(tower, (line = newLine()));
    return line;
  }

  private replay(knowing: Knowing, answers: Answer[], lines: ReadonlyMap<TowerId, Line>): void {
    const wins = [...lines.values()].flatMap((l) => l.wins).sort((a, b) => a.at - b.at || a.level - b.level);
    let w = 0;
    /* A win belongs to the answer given at the same moment, so it comes after it. */
    const winsBefore = (at: number): void => {
      for (; w < wins.length && wins[w].at < at; w += 1) this.applyWin(knowing, lines.get(wins[w].tower)!, wins[w]);
    };
    for (const a of answers.sort(byTime)) { winsBefore(a.at); this.applyAnswer(knowing, a, lines); }
    winsBefore(Infinity);
  }

  /** Everything below 10 percent, and no win that still holds. */
  private down(knowing: Knowing, tower: TowerId, line: Line, now: number): boolean {
    const groups = this.groupsOf(tower);
    /* A tower that has nothing left to ask cannot sink: it stays as it was won. */
    return groups !== undefined && groups.length > 0 && now > line.held && allGone(knowing, groups, now);
  }

  /** The last answer that touched the tower. */
  private since(tower: TowerId): number {
    let since = -Infinity;
    for (const g of this.groupsOf(tower) ?? []) since = Math.max(since, this.knowing.since(g) ?? -Infinity);
    return since;
  }

  private applyAnswer(knowing: Knowing, answer: Answer, lines: ReadonlyMap<TowerId, Line>): readonly GroupId[] {
    const facts = this.facts(answer.question);
    if (facts === undefined || knowing.has(answer)) return knowing.add(answer);
    const standing: [TowerId, Line][] = [];
    for (const tower of towersOf(facts)) {
      const line = lines.get(tower);
      if (line === undefined || line.level < 1) continue;
      if (this.down(knowing, tower, line, answer.at)) line.level = -1; else standing.push([tower, line]);
    }
    const touched = knowing.add(answer);
    for (const [tower, line] of standing) {
      if (!lowers(facts, answer, tower)) continue;
      line.held = -Infinity;
      if (this.down(knowing, tower, line, answer.at)) line.level = -1;
    }
    return touched;
  }

  private applyWin(knowing: Knowing, line: Line, win: Win): void {
    if (line.level >= 1 && this.down(knowing, win.tower, line, win.at)) line.level = -1;
    line.held = line.level >= 1 ? Math.max(line.held, win.holds) : win.holds;
    line.level = Math.max(line.level, win.level) as Level;
  }

  /** After an answer: the groups and towers it touches, and the wins it brought by the moment — they are to be stored. */
  add(answer: Answer): { readonly groups: readonly GroupId[]; readonly towers: readonly TowerId[]; readonly wins: readonly Win[] } {
    const facts = this.facts(answer.question);
    if (facts === undefined || this.knowing.has(answer)) return { groups: this.knowing.add(answer), towers: [], wins: [] };
    const towers = [...towersOf(facts)];
    /* An older answer from another device: only the towers it touches live through their time again. */
    const late: TowerId[] = [];
    const inTime = new Map<TowerId, Line>();
    for (const t of towers) {
      const line = this.lines.get(t);
      if (line === undefined) continue;
      if (answer.at < this.since(t) || line.wins.some((w) => answer.at < w.at)) late.push(t); else inTime.set(t, line);
    }
    const groups = this.applyAnswer(this.knowing, answer, inTime);
    for (const t of late) this.again(t);
    const wins = towers.map((t) => (answer.place.way === 'path' && answer.place.at === t ? null : this.moment(t))).filter((w): w is Win => w !== null);
    return { groups, towers, wins };
  }

  private again(tower: TowerId): void {
    const line = this.line(tower);
    const questions = new Set((this.groupsOf(tower) ?? []).flatMap((g) => this.knowing.questionsOn(g)));
    Object.assign(line, { ...newLine(), wins: line.wins });
    this.replay(new Knowing(this.facts, this.spacing), [...questions].flatMap((q) => this.knowing.answers(q)), new Map([[tower, line]]));
  }

  /** The moment holds always: in the arena, for a tower never entered, and after answers of two devices came together. */
  private moment(tower: TowerId): Win | null {
    const groups = this.groupsOf(tower);
    if (groups === undefined) return null;
    const at = lastFree(this.knowing, tower, groups);
    return at === -Infinity || this.level(tower, at) === 3 || allGone(this.knowing, groups, this.since(tower)) ? null : this.award(tower, momentOf(this.knowing, tower, groups, at), at, 'moment');
  }

  /** What an arena round has reached so far; to be asked after each of its answers. */
  arena(round: Round, tower: Pick<Tower, 'id' | 'groups'>, at: number): Win | null { return this.award(tower.id, round.level(tower), at, 'arena'); }

  private award(tower: TowerId, level: 0 | WinLevel, at: number, by: Win['by']): Win | null {
    if (level === 0 || level <= this.level(tower, at)) return null;
    let holds = at;
    for (const g of this.groupsOf(tower) ?? []) holds = Math.max(holds, this.knowing.dates(g).gone ?? at);
    const win: Win = { tower, at, level, by, holds };
    this.win(win);
    return win;
  }

  /** A win from another device. One already here changes nothing. */
  win(win: Win): void {
    const line = this.line(win.tower);
    if (line.wins.some((w) => w.at === win.at && w.level === win.level && w.by === win.by)) return;
    const late = win.at < this.since(win.tower) || line.wins.some((w) => win.at < w.at);
    line.wins.push(win);
    if (late) this.again(win.tower); else this.applyWin(this.knowing, line, win);
  }

  level(tower: TowerId, now: number): Level {
    const line = this.lines.get(tower);
    if (line === undefined) return 0;
    return line.level >= 1 && this.down(this.knowing, tower, line, now) ? -1 : line.level;
  }

  state(tower: TowerId): TowerState {
    const level = this.lines.get(tower)?.level ?? 0;
    let repeat = Infinity;
    let warn = -Infinity;
    let gone = this.lines.get(tower)?.held ?? -Infinity;
    for (const g of this.groupsOf(tower) ?? []) {
      const dates = this.knowing.dates(g);
      const asked = this.knowing.asked(g);
      repeat = Math.min(repeat, dates.due ?? asked?.at ?? Infinity);
      warn = Math.max(warn, dates.warn ?? -Infinity);
      gone = Math.max(gone, dates.gone ?? -Infinity);
    }
    /* All groups below 30 percent since their last answers: then the warning counts from there. */
    if (warn === -Infinity && level >= 1) warn = this.since(tower);
    const date = (n: number): number | null => (Number.isFinite(n) ? n : null);
    return { level, repeat: date(repeat), warn: date(warn), fall: level >= 1 && this.groupsOf(tower)?.length !== 0 ? date(gone) : null };
  }
}
