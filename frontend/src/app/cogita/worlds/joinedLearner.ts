/**
 * 2026-12-26 — ONE LEARNER IN A HOME AND ITS ADDITION (documentation/COGITA-WORLDS.md, 4a). Two ordinary learners of the same person stand
 * inside, one for each base, each with its own answers, its own target and its own queue. This one shows both as one progress and sends every
 * record to where it belongs:
 * <code>
 *   to the home       only what the allow-list lets through (`homeGuard.ts`): an answer to a question of the home, a place in a story of the
 *                     home, a run, a mark, a credit of a tower of the home, the person's own settings of this world — all without a word of the
 *                     addition, for whoever reads the home's records may not know that there is one
 *   to the addition   everything else, also what nobody has thought of yet
 *   nowhere           a tower of the home seen fallen by this map, a deleted mark of one (`valueGoes`), a picture of the towers
 * </code>
 * READING: of a thing of the home only the home's record counts, so an addition changes nothing there. The person's own settings are the
 * home's, points and days the larger of both, badges the earliest.
 *
 * Every public method of `Learner` is given here by name — a new one there must be decided here, `scripts/app-worlds-trace-check.mjs` asks.
 */

import { absorb, EMPTY_PROGRESS, Learner, mergePosition, type AnswerRecord, type FlowPosition, type Holder, type Progress, type Target } from '../learn';
import type { Card } from '../cardBasics';
import { AWARD_PREFIX } from '../rewards';
import type { RunRecord } from '../worldmap/wmRuns';
import type { ReviewScope } from '../worldmap/wmState';
import { learnerTowers } from '../worldmap/learnerTowers';
import { gaveKey, measureDayOf, MEASURE_SINCE_KEY } from '../worldmap/model';
import { effectiveWorldFor, reviewScopeFor, reviewWorldOf } from '../worldmap/wmReview';
import type { BesideNow } from './beside';
import { bringAlong } from './cut/fromLearner';
import { homeAnswer, homeExtras, isHomeKey, isHomePlace, isHomeRun, isHomeThing, isPersonalValue, valueGoes, type HomeKnows } from './homeGuard';
import { homeKnows, joinedWorlds, type JoinedParts } from './joined';
import { crossOf, crossText } from './outerRefs';
import { PICTURE_FLOW } from './types';

type Where = Promise<{ readonly target: Target | null; readonly fallback: Target | null }>;

const RANK = /^~rank\.(.+?)(?:\.since)?$/;
const CARRIED = 64;

/* -- One progress out of two ------------------------------------------------------------------------------------------------------- */

/** What an answer of the addition says for the addition alone. */
function forAddition(a: AnswerRecord, k: HomeKnows): AnswerRecord | null {
  if (isHomeKey(a.key, k)) return null;
  if (a.about === undefined || !a.about.some((id) => k.id(id))) return a;
  const { about, ...rest } = a;
  const left = about.filter((id) => !k.id(id));
  return left.length === 0 ? rest : { ...rest, about: left };
}

function joinedValues(home: Progress['values'], own: Progress['values'], k: HomeKnows): Record<string, number> {
  const out: Record<string, number> = { ...home };
  /* A held rank and since when it sinks belong together. */
  for (const key of Object.keys(out)) { const region = RANK.exec(key)?.[1]; if (region !== undefined && own[`~rank.${region}`] !== undefined) delete out[key]; }
  for (const [key, v] of Object.entries(own)) {
    if (isPersonalValue(key) || isHomeThing(key, k)) continue;
    const had = out[key];
    out[key] = had === undefined || key.startsWith('~rank.') ? v : key.startsWith(AWARD_PREFIX) || key.startsWith('~chapter.') ? Math.min(had, v) : Math.max(had, v);
  }
  return out;
}

/** The entries that came to a map which only grows; `null`: it is another one, or too many came. */
function came<V>(was: ReadonlyMap<string, V>, now: ReadonlyMap<string, V>): V[] | null {
  if (was === now) return [];
  const more = now.size - was.size;
  if (more < 0 || more > CARRIED) return null;
  const out: V[] = [];
  let i = 0;
  for (const [id, v] of now) { i += 1; if (i > was.size) out.push(v); else if (!was.has(id)) return null; }
  return out;
}

interface Read { readonly home: Progress; readonly own: Progress; readonly names: string; readonly made: Progress }

export function joinProgress(home: Progress, own: Progress, k: HomeKnows, before: Read | null, names = ''): Progress {
  const had = before !== null && before.names === names ? before : null;
  if (had !== null && had.home === home && had.own === own) return had.made;
  const same = <F extends keyof Progress>(f: F): boolean => had !== null && had.home[f] === home[f] && had.own[f] === own[f];
  const mine = (list: Iterable<AnswerRecord>): AnswerRecord[] => [...list].map((a) => forAddition(a, k)).filter((a): a is AnswerRecord => a !== null);

  let { answers } = had?.made ?? EMPTY_PROGRESS;
  if (!same('answers')) {
    const newHome = had === null ? null : came(had.home.answers, home.answers), newOwn = had === null ? null : came(had.own.answers, own.answers);
    answers = newHome !== null && newOwn !== null && had !== null ? absorb(had.made, { kind: 'answers', answers: [...newHome, ...mine(newOwn)] }).answers
      : new Map([...mine(own.answers.values()), ...home.answers.values()].map((a) => [a.id, a] as const));
  }
  const snapshots = same('snapshots') ? had!.made.snapshots : new Map([...[...own.snapshots].filter(([key]) => !isHomeKey(key, k)), ...home.snapshots]);
  const suspended = same('suspended') ? had!.made.suspended : new Set([...home.suspended, ...[...own.suspended].filter((key) => !isHomeKey(key, k))]);
  let { positions } = had?.made ?? EMPTY_PROGRESS;
  if (!same('positions')) {
    const next = new Map([...home.positions].filter(([flow]) => flow !== PICTURE_FLOW));
    for (const [flow, p] of own.positions) if (flow !== PICTURE_FLOW) next.set(flow, mergePosition(next.get(flow), p));
    positions = next;
  }
  const values = same('values') ? had!.made.values : joinedValues(home.values, own.values, k);
  const runs = same('runs') ? had!.made.runs : new Map([...[...own.runs].filter(([, r]) => !k.id(r.place)), ...home.runs]);
  return { answers, snapshots, suspended, positions, values, runs };
}

/* -- The learner -------------------------------------------------------------------------------------------------------------------- */

export class JoinedLearner extends Learner {
  /** The learner of the home by itself, and that of the addition. */
  readonly home: Learner;
  readonly own: Learner;
  private readonly knows: HomeKnows;
  private readonly mine = new Set<() => void>();
  private offs: (() => void)[] = [];
  private read: Read | null = null;
  private wrapped = 0;
  private heardIt = false;
  private besides: { readonly home: unknown; readonly own: unknown } = { home: null, own: null };

  constructor(private readonly parts: JoinedParts, holder: Holder) {
    super(parts.addition.libraryId, holder, null);
    this.home = new Learner(parts.home.libraryId, holder, null);
    this.own = new Learner(parts.addition.libraryId, holder, null);
    /* 4d — a home that was cut, or joined: what was won before the cut. */
    bringAlong(this.home, parts.home);
    bringAlong(this.own, parts.addition);
    this.knows = homeKnows(parts);
    this.spaces();
    this.take();
  }

  /* -- What both know, as one -- */

  /** Each base keeps its own spacing for what it stores. */
  private spaces(): void {
    this.home.areaSpacing = this.parts.home.settings().spacing;
    this.own.areaSpacing = this.parts.addition.settings().spacing;
  }

  private take(): void {
    const { home, own } = this;
    const names = `${this.parts.home.revision}|${this.parts.addition.revision}`;
    const made = joinProgress(home.progress, own.progress, this.knows, this.read, names);
    this.read = { home: home.progress, own: own.progress, names, made };
    this.progress = made;
    this.waiting = home.waiting + own.waiting;
    this.problem = home.problem ?? own.problem;
    this.known = home.known && own.known;
    this.target = own.target;
    if (this.besides.home !== home.beside || this.besides.own !== own.beside) {
      this.besides = { home: home.beside, own: own.beside };
      this.beside = this.besideBoth(home.beside as BesideNow | null, own.beside as BesideNow | null);
    }
  }

  private besideBoth(home: BesideNow | null, own: BesideNow | null): BesideNow | null {
    if (home === null || own === null) return home ?? own;
    const { knows, parts } = this;
    const { renamed } = joinedWorlds(parts.home.settings().worlds, parts.addition.settings().worlds);
    const back = new Map([...renamed].map(([was, is]) => [is, was] as const));
    const homes = new Set(parts.home.settings().worlds.map((w) => w.handle));
    const asIn = (text: string): string => { const c = crossOf(text), was = c === null ? undefined : back.get(c.handle); return c === null || was === undefined ? text : crossText({ ...c, handle: was }); };
    const ofHome = (text: string): boolean => { const c = crossOf(text); return c !== null && homes.has(c.handle); };
    return {
      proven: new Map([...[...own.proven].filter(([q]) => !knows.id(q)), ...home.proven]),
      outer: (text, now, by) => ((by === undefined ? ofHome(text) : knows.id(by)) ? home.outer(text, now, by) : own.outer(asIn(text), now, by)),
      nearOf: (text) => (ofHome(text) ? home.nearOf(text) : own.nearOf(asIn(text))),
      thereOf: (text) => (ofHome(text) ? home.thereOf(text) : own.thereOf(asIn(text))),
      /* These go into a picture of the towers; there is none of both. */
      proofs: { from: [], in: [] }, asked: () => [], had: null, ready: home.ready && own.ready
    };
  }

  private heard(): void {
    if (this.wrapped > 0) { this.heardIt = true; return; }
    this.take();
    for (const one of this.mine) one();
  }

  /** One piece of work in one or both: who listens hears it once. */
  private via<T>(work: () => T): T {
    this.wrapped += 1;
    try { return work(); } finally {
      this.wrapped -= 1;
      if (this.wrapped === 0) {
        if (this.heardIt) { this.heardIt = false; this.heard(); } else this.take();
      }
    }
  }
  private async both(work: (one: Learner) => Promise<unknown>): Promise<void> {
    try { await Promise.all([work(this.home), work(this.own)]); } finally { this.take(); }
  }

  override subscribe(listener: () => void): () => void {
    this.mine.add(listener);
    if (this.mine.size === 1) { const on = () => this.heard(); this.offs = [this.home.subscribe(on), this.own.subscribe(on)]; }
    return () => {
      if (!this.mine.delete(listener) || this.mine.size > 0) return;
      for (const off of this.offs) off();
      this.offs = [];
    };
  }
  override together<T>(work: () => T): T { return this.via(() => this.home.together(() => this.own.together(work))); }
  /** The two inside hear the other tabs and parts of the page for themselves. */
  override hear(): void { /* nobody tells this one */ }

  /* -- Loading and sending -- */

  /** `where`: of the addition. The home asks for itself (`aimHome`). */
  override aim(where: Where, early?: Where): Promise<void> { return this.own.aim(where, early); }
  aimHome(where: Where, early?: Where): Promise<void> { return this.home.aim(where, early); }

  override async load(): Promise<void> {
    const at = { home: [0, null] as [number, number | null], own: [0, null] as [number, number | null] };
    const say = () => this.onLoad?.(at.home[0] + at.own[0], at.home[1] === null || at.own[1] === null ? null : at.home[1] + at.own[1]);
    this.home.onLoad = (done, total) => { at.home = [done, total]; say(); };
    this.own.onLoad = (done, total) => { at.own = [done, total]; say(); };
    try { await this.both((one) => one.load()); } finally { this.home.onLoad = undefined; this.own.onLoad = undefined; }
    await this.keepWon().catch(() => undefined);
  }
  /**
   * WHAT IS WON IN THE ADDITION BY ITSELF STAYS WON beside the home, though the home's spacing, levels and day of the change count here: it is
   * held for a day, as when the spacing changes (`model/marks.ts`), and again at every opening for as long as the addition alone says so.
   */
  private async keepWon(): Promise<void> {
    const { own, parts: { home, addition } } = this;
    if (own.progress.answers.size === 0) return;
    const { cards } = await addition.cards('learn');
    const now = Date.now(), day = measureDayOf(own.progress.values, now);
    const marks: Record<string, number> = day === null ? {} : { [MEASURE_SINCE_KEY]: day };
    for (const at of reviewWorldOf(addition, cards)?.worlds ?? []) {
      const alone = learnerTowers(addition, at, cards, { progress: { ...own.progress, values: { ...own.progress.values, ...marks } }, spacing: own.spacing }, effectiveWorldFor(addition, own), now);
      const here = learnerTowers(addition, at, cards, this, effectiveWorldFor(home, this), now);
      for (const [id, t] of alone.towers) if (t.conquered && here.towers.get(id)?.conquered !== true && addition.isOwn(id)) marks[gaveKey(`k${Math.min(9, t.level)}-${now.toString(36)}`, id)] = now;
    }
    if (Object.keys(marks).length > 0) await this.via(() => own.keepModelValues(marks));
  }
  override async loadWhole(): Promise<boolean> {
    const [home, own] = await Promise.all([this.home.loadWhole(), this.own.loadWhole()]);
    this.take();
    return home && own;
  }
  override async keepHere(): Promise<boolean> {
    const [home, own] = await Promise.all([this.home.keepHere(), this.own.keepHere()]);
    return home && own;
  }
  override refresh(): Promise<void> { return this.both((one) => one.refresh()); }
  override flush(leaving = false): Promise<void> { return this.both((one) => one.flush(leaving)); }
  override sendPositions(): Promise<void> { return this.both((one) => one.sendPositions()); }

  /* -- What is learned -- */

  private readonly atHome = (id: string): boolean => this.home.progress.answers.has(id);

  override record(card: Card, correctness: number, extras: Parameters<Learner['record']>[2] = {}, at = Date.now()): ReturnType<Learner['record']> {
    this.spaces();
    return this.via(() => {
      const clean = isHomeKey(card.key, this.knows) && isHomeKey(card.question, this.knows) ? homeExtras(card.question, extras, this.knows, this.atHome) : null;
      return clean === null ? this.own.record(card, correctness, extras, at) : this.home.record(card, correctness, clean as typeof extras, at);
    });
  }

  /** The learner's own file: every answer to its base. */
  override async adopt(answers: readonly AnswerRecord[]): Promise<void> {
    const home: AnswerRecord[] = [], own: AnswerRecord[] = [];
    const taken = new Set<string>();
    for (const a of answers) {
      const clean = homeAnswer(a, this.knows, (id) => taken.has(id) || this.atHome(id));
      if (clean === null) own.push(a); else { home.push(clean); taken.add(a.id); }
    }
    await Promise.all([this.home.adopt(home), this.own.adopt(own)]);
    this.take();
  }
  /** Answers a copy for the time without a network brought: they are at the service already, only counted here. */
  override remember(answers: readonly AnswerRecord[]): void {
    this.via(() => {
      this.home.remember(answers.filter((a) => isHomeKey(a.key, this.knows)));
      this.own.remember(answers.filter((a) => !isHomeKey(a.key, this.knows)));
    });
  }
  override suspend(key: string, on: boolean): Promise<void> { return this.via(() => (isHomeKey(key, this.knows) ? this.home : this.own).suspend(key, on)); }
  override keepPosition(position: FlowPosition): Promise<void> {
    if (position.flow === PICTURE_FLOW) return Promise.resolve();
    return this.via(() => (isHomePlace(position, this.knows) ? this.home : this.own).keepPosition(position));
  }
  override keepRun(run: RunRecord): Promise<void> {
    const { holder } = this;
    const me = holder.kind === 'role' ? holder.roleId : holder.kind === 'seat' ? holder.seatId : holder.id;
    return this.via(() => (isHomeRun(run, this.knows, me) ? this.home : this.own).keepRun(run));
  }

  /* -- Values -- */

  private async split(changes: Readonly<Record<string, number | null>>, name: (key: string) => string, write: (one: Learner, part: Record<string, number | null>) => Promise<void>): Promise<void> {
    const home: Record<string, number | null> = {}, own: Record<string, number | null> = {};
    for (const [key, v] of Object.entries(changes)) {
      const to = valueGoes(name(key), v, this.knows);
      if (to === 'home') home[key] = v; else if (to === 'addition') own[key] = v;
    }
    await this.via(() => Promise.all([[this.home, home] as const, [this.own, own] as const].filter(([, part]) => Object.keys(part).length > 0).map(([one, part]) => write(one, part))));
  }
  /** Points and what else a course counts: a story of the home may have counted with something of the addition, so they stay there. */
  override keepValues(values: Readonly<Record<string, number>>): Promise<void> { return this.via(() => this.own.keepValues(values)); }
  override keepAwards(add: Readonly<Record<string, number>>): Promise<void> { return this.via(() => this.own.keepAwards(add)); }
  override keepUnitDone(keys: readonly string[], at: number): Promise<void> { return this.via(() => this.own.keepUnitDone(keys, at)); }
  override takeValues(values: Readonly<Record<string, number>>): Promise<void> { return this.via(() => this.own.takeValues(values)); }
  /* 0171 — what a place learned is brought base by base (`placeBases.ts`): each into its own. */
  override takeFrom(...a: Parameters<Learner['takeFrom']>): ReturnType<Learner['takeFrom']> { return this.via(() => this.own.takeFrom(...a)); }
  override keepPlaced(changes: Readonly<Record<string, number>>): Promise<void> {
    return this.split(changes, (place) => `~placed.${place}`, (one, part) => one.keepPlaced(part as Record<string, number>));
  }
  override keepModelValues(changes: Readonly<Record<string, number | null>>): Promise<void> {
    return this.split(changes, (key) => key, (one, part) => one.keepModelValues(part));
  }
  /* The person's own settings of this world: they are the home's, like its settings. */
  override keepSpacing(...a: Parameters<Learner['keepSpacing']>): Promise<void> { return this.via(() => this.home.keepSpacing(...a)); }
  override keepStack(...a: Parameters<Learner['keepStack']>): Promise<void> { return this.via(() => this.home.keepStack(...a)); }
  override keepImpliedOff(...a: Parameters<Learner['keepImpliedOff']>): Promise<void> { return this.via(() => this.home.keepImpliedOff(...a)); }
  override keepLevels(...a: Parameters<Learner['keepLevels']>): Promise<void> { return this.via(() => this.home.keepLevels(...a)); }
  override keepPillar(...a: Parameters<Learner['keepPillar']>): Promise<void> { return this.via(() => this.home.keepPillar(...a)); }

  /* -- The picture of the towers is one of ONE world -- */

  override get picture(): string | null { return null; }
  override get seen(): string { return ''; }
  override keepPicture(): void { /* made when a base is open alone, or by the quiet run */ }
  /** What other worlds say is gathered for each base by itself (`useBeside.ts`). */
  override sayBeside(): void { /* taken from the two inside */ }

  /* -- What is due: each base reports what it would by itself -- */

  override async reportDue(_cards: readonly Card[], rename?: (key: string) => string, now = Date.now(), _scope?: ReviewScope | null): Promise<{ next: number | null; count: number }> {
    this.spaces();
    const one = async (learner: Learner, lib: JoinedParts['home']) => {
      const { cards } = await lib.cards();
      return learner.reportDue(cards, rename, now, reviewScopeFor(lib, cards, learner, now));
    };
    const [home, own] = await Promise.all([one(this.home, this.parts.home), one(this.own, this.parts.addition)]);
    return { next: home.next === null ? own.next : own.next === null ? home.next : Math.min(home.next, own.next), count: home.count + own.count };
  }
}
