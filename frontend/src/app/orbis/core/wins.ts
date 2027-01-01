/**
 * ORBIS — WINNING A TOWER (order 4.4): the two ways to a level, an arena round, and the value of a tower over time.
 *
 * Wins are stored and are the truth: nothing computed later takes one away. What is computed is only when a tower falls.
 */

import type { Spacing } from '../../cogita/knowness';
import { correctnessFor, isRight, winsBy } from './correctness';
import { towerOf } from './ids';
import { byTime, Knowing, towersOf, type Facts, type FactsOf } from './knowing';
import { atLeast, EPS, GONE, LEVEL_1, LEVEL_2, type Answer, type Carried, type GroupId, type Level, type Seed, type Tower, type TowerId, type TowerState, type Win, type WinLevel } from './types';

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

interface InRound { readonly atStart: boolean; right: boolean; misses: number; asked?: true }

/**
 * One round in a tower or in the arena of a region. It counts how the answers were given, also when a group has sunk
 * meanwhile. A group is right when the last answer to it in the round was, or when it stood at 100 percent at the start
 * and has not been missed since. One wrong answer is one mistake, however many groups it hits; it is a correction as
 * soon as one of the groups it hit is right again.
 */
export class Round {
  private readonly groups = new Map<GroupId, InRound>();
  private readonly mistakes: (readonly GroupId[])[] = [];

  /** `asks`: only these groups are open in it; the others are followed if a question tests them too (`filters.ts`). */
  constructor(readonly towers: readonly Pick<Tower, 'id' | 'groups'>[], knowing: Knowing, now: number, private readonly asks?: (group: GroupId) => boolean) {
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
      group.asked = true;
      if (!group.right) { group.misses += 1; missed.push(g); }
    }
    if (missed.length > 0) this.mistakes.push(missed);
  }

  ids(): Iterable<GroupId> { const { asks } = this; return asks === undefined ? this.groups.keys() : [...this.groups.keys()].filter(asks); }
  right(group: GroupId): boolean { return this.groups.get(group)?.right === true; }
  misses(group: GroupId): number { return this.groups.get(group)?.misses ?? 0; }

  /** `part`: only some groups of the tower are counted, mistakes in the others are none. */
  went(tower: Pick<Tower, 'id' | 'groups'>, part = false): Went {
    let right = 0;
    let first = 0;
    for (const g of tower.groups) {
      const group = this.groups.get(g);
      if (group?.right !== true) continue;
      right += 1;
      if (group.misses === 0) first += 1;
    }
    const corrections = this.mistakes.filter((m) => m.some((g) => (part ? tower.groups.includes(g) : towerOf(g) === tower.id) && this.right(g))).length;
    return { n: tower.groups.length, right, first, corrections };
  }

  level(tower: Pick<Tower, 'id' | 'groups'>): 0 | WinLevel { return arenaLevel(this.went(tower)); }
  /** Right only because it stood at 100 percent at the start: it was not asked. */
  unasked(group: GroupId): boolean { const one = this.groups.get(group); return one?.right === true && one.asked !== true; }
}

/* -- The value of a tower over time ----------------------------------------------------------------------- */

/** What makes a tower stand: a win here, or how it stood in an earlier world. */
type Stand = Win | Carried;
const inOrder = (a: Stand, b: Stand): number => a.at - b.at || a.level - b.level;
/** What a tower was given by an earlier world: its groups' knowledge, and how it stood. */
export interface Brought { readonly seeds: Iterable<readonly [GroupId, Seed]>; readonly towers: Iterable<Carried> }

interface Line {
  level: Level;
  /** Until then a win holds the tower, whatever is computed (`Win.holds`, DECISIONS D23). */
  held: number;
  readonly wins: Stand[];
}

const newLine = (): Line => ({ level: 0, held: -Infinity, wins: [] });

/** What the stored state says at another moment. */
export const levelNow = (state: Pick<TowerState, 'level' | 'fall'>, now: number): Level =>
  state.level >= 1 && state.fall !== null && now > state.fall ? -1 : state.level;

/** Does this answer lower a group of the tower? Then a win made before no longer vouches for it. */
export function lowers(facts: Facts, answer: Answer, tower: TowerId): boolean {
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
  load(answers: Iterable<Answer>, wins: Iterable<Win>, brought: Brought = { seeds: [], towers: [] }): void {
    this.knowing = new Knowing(this.facts, this.spacing);
    this.lines = new Map();
    for (const w of [...wins, ...brought.towers]) this.line(w.tower).wins.push(w);
    this.replay(this.knowing, [...answers], this.lines, [...brought.seeds]);
  }

  private line(tower: TowerId): Line {
    let line = this.lines.get(tower);
    if (line === undefined) this.lines.set(tower, (line = newLine()));
    return line;
  }

  private replay(knowing: Knowing, answers: Answer[], lines: ReadonlyMap<TowerId, Line>, seeds: (readonly [GroupId, Seed])[]): void {
    const wins = [...lines.values()].flatMap((l) => l.wins).sort(inOrder);
    seeds.sort((a, b) => a[1].at - b[1].at);
    let w = 0, s = 0;
    const sowUntil = (at: number): void => { for (; s < seeds.length && seeds[s][1].at <= at; s += 1) knowing.sow(seeds[s][0], seeds[s][1]); };
    /* A win belongs to the answer given at the same moment, so it comes after it. */
    const winsBefore = (at: number): void => {
      for (; w < wins.length && wins[w].at < at; w += 1) { sowUntil(wins[w].at); this.applyWin(knowing, lines.get(wins[w].tower)!, wins[w]); }
    };
    for (const a of answers.sort(byTime)) { winsBefore(a.at); sowUntil(a.at); this.applyAnswer(knowing, a, lines); }
    winsBefore(Infinity);
    sowUntil(Infinity);
  }

  /** Everything below 10 percent, and no win that still holds. */
  private down(knowing: Knowing, tower: TowerId, line: Line, now: number): boolean {
    const groups = this.groupsOf(tower);
    /* A tower that has nothing left to ask cannot sink: it stays as it was won. */
    return groups !== undefined && groups.length > 0 && now > line.held && allGone(knowing, groups, now);
  }

  /** The last answer that touched the tower, or the last thing an earlier world left there. */
  private since(tower: TowerId): number {
    let since = -Infinity;
    for (const g of this.groupsOf(tower) ?? []) since = Math.max(since, this.knowing.from(g));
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
      /* Brought along without anything known of it: from now on something is, and that decides. */
      if (line.held === Infinity && !allGone(knowing, this.groupsOf(tower) ?? [], answer.at)) line.held = -Infinity;
      if (!lowers(facts, answer, tower)) continue;
      line.held = -Infinity;
      if (this.down(knowing, tower, line, answer.at)) line.level = -1;
    }
    return touched;
  }

  private applyWin(knowing: Knowing, line: Line, win: Stand): void {
    if (win.level === -1) { if (line.level === 0) line.level = -1; return; }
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
    const seeds = (this.groupsOf(tower) ?? []).flatMap((g) => this.knowing.sown(g).map((s) => [g, s] as const));
    this.replay(new Knowing(this.facts, this.spacing), [...questions].flatMap((q) => this.knowing.answers(q)), new Map([[tower, line]]), seeds);
  }

  /** The moment holds always: in the arena, for a tower never entered, and after answers of two devices came together. */
  private moment(tower: TowerId): Win | null {
    const groups = this.groupsOf(tower);
    if (groups === undefined) return null;
    const at = lastFree(this.knowing, tower, groups);
    return at === -Infinity || this.level(tower, at) === 3 || allGone(this.knowing, groups, this.since(tower)) ? null : this.byMoment(tower, at);
  }
  /**
   * The moment as of the last answer `at` — `null`: it brings nothing. Knowledge from an earlier world alone wins nothing: only an answer
   * given after it was taken along does, and then the win says so where it would not stand without it.
   */
  byMoment(tower: TowerId, at: number, until = -Infinity): Win | null {
    const groups = this.groupsOf(tower) ?? [], plain = this.plain(tower);
    const here = plain === null ? 0 : momentOf(plain, tower, groups, at);
    const level = plain !== null && groups.some((g) => this.knowing.sown(g).some((s) => s.taken >= at)) ? here : momentOf(this.knowing, tower, groups, at);
    return this.award(tower, level, at, 'moment', plain, plain !== null && here < level, until);
  }
  /** What is known without anything from an earlier world; `null`: there is nothing from one. */
  private plain(tower: TowerId): Knowing | null {
    const groups = this.groupsOf(tower) ?? [];
    if (!groups.some((g) => this.knowing.sown(g).length > 0)) return null;
    const plain = new Knowing(this.facts, this.spacing);
    plain.addAll([...new Set(groups.flatMap((g) => this.knowing.questionsOn(g)))].flatMap((q) => this.knowing.answers(q)));
    return plain;
  }

  /** What an arena round has reached so far; to be asked after each of its answers. */
  arena(round: Round, tower: Pick<Tower, 'id' | 'groups'>, at: number): Win | null {
    const level = round.level(tower);
    if (level === 0 || level <= this.level(tower.id, at)) return null;
    return this.award(tower.id, level, at, 'arena', this.plain(tower.id), tower.groups.some((g) => round.unasked(g) && this.knowing.sown(g).length > 0));
  }

  /** `until`: a win that is over by then is none. */
  private award(tower: TowerId, level: 0 | WinLevel, at: number, by: Win['by'], plain: Knowing | null, carried: boolean, until = -Infinity): Win | null {
    if (level === 0 || level <= this.level(tower, at)) return null;
    /* A win that would stand without the earlier world does not hold longer because of it either. */
    const knowing = carried || plain === null ? this.knowing : plain;
    let holds = at;
    for (const g of this.groupsOf(tower) ?? []) holds = Math.max(holds, knowing.dates(g).gone ?? at);
    if (holds < until) return null;
    const win: Win = { tower, at, level, by, holds, ...(carried ? { carried } : {}) };
    this.win(win);
    return win;
  }

  /** A win from another device, or how the tower stood in an earlier world. One already here changes nothing. */
  win(win: Stand): void {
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

  /** `shown`: only these groups say when to repeat and to warn (`filters.ts`); when the tower falls is always said by all of them. `part`: a win over a part stands. */
  state(tower: TowerId, shown?: readonly GroupId[], part = false): TowerState {
    const only = shown === undefined ? null : new Set(shown);
    const level = this.lines.get(tower)?.level ?? 0;
    let repeat = Infinity;
    let warn = -Infinity;
    let gone = this.lines.get(tower)?.held ?? -Infinity;
    for (const g of this.groupsOf(tower) ?? []) {
      const dates = this.knowing.dates(g);
      gone = Math.max(gone, dates.gone ?? -Infinity);
      if (only?.has(g) === false) continue;
      const asked = this.knowing.asked(g);
      /* What was only given by an earlier world was never asked, there neither: it is not due. */
      if (asked !== null || this.knowing.since(g) !== null) repeat = Math.min(repeat, dates.due ?? asked?.at ?? Infinity);
      warn = Math.max(warn, dates.warn ?? -Infinity);
    }
    /* All groups below 30 percent since their last answers: then the warning counts from there. */
    if (warn === -Infinity && (level >= 1 || part)) warn = this.since(tower);
    const date = (n: number): number | null => (Number.isFinite(n) ? n : null);
    return { level, repeat: date(repeat), warn: date(warn), fall: level >= 1 && this.groupsOf(tower)?.length !== 0 ? date(gone) : null };
  }
}
