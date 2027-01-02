/** ORBIS — THE SESSION BEHIND THE CONTRACT (`session.ts`): it only joins; each part has a file of its own. */

import type { Spacing } from '../../cogita/knowness';
import { effectiveSpacing } from '../../cogita/spacing';
import { t } from '../../core/i18n';
import type { QuestionContent } from '../content/content';
import { repetition } from '../core/choose';
import { OFFER_AFTER, type Tree } from '../core/tree';
import type { GroupId, QuestionId, Random, RegionId, TowerId, TowerState } from '../core/types';
import { keepComputed, stand, type Computed } from '../store/kept';
import { holderKey } from '../../cogita/learn';
import { adoptHere, learnedHere, sendOnLeaving, type OrbisLearner } from '../store/learner';
import { adoptDocs, type LearnerDoc } from '../store/learnerDoc';
import { Contents, type Stack } from '../store/openStack';
import { TownStore } from '../store/town';
import { suggestedSpacing } from '../world/suggested';
import type { World } from '../world/world';
import { Desk, SessionTrouble, troubleOf, type Asked } from './desk';
import { pageOf } from './page';
import { Pictures } from './picture';
import { repeatPlan, treePlan, type Plan } from './repeats';
import { ArenaRun, askable, RepeatRun, TowerRun } from './runs';
import type { Given, Outcome, RegionLook, Run, SavedGoal, Session, TowerLook, TowerPage, TreeVisit, Trouble, Turn } from './session';
import { Shelf, type Loaded } from './shelf';
import { lookOf } from './looks';
import { Standing } from './standing';
import { Trees, VisitOf } from './trees';
import { Brought } from './brought';
import { Stories } from './stories';
import { Chosen } from './chosen';
import { notThisOne } from './whoHere';
import type { Filters } from '../core/filters';
import type { Past } from '../store/carried';
import { fewest, freeOf, needsBy, wayTo, type Needs } from './ways';
import type { Later, PutOff } from './later';
import { isVisit } from '../store/place';
import { takeVisit } from '../store/visitAlong';

/** Computed values are written down when nothing has happened for so long, and on leaving. */
const KEEP_AFTER = 20_000;
/** Look whether time has changed something. */
const TICK = 20_000;

/** Said elsewhere, and no tower is missing for it. */
const READ_ALL_THE_SAME: ReadonlySet<string> = new Set(['part', 'olderState', 'twice', 'twoWorlds']);

/** Nothing is due: a run that is over at once. */
const NOTHING = (desk: Desk): Plan => ({ towers: [], asks: [], make: () => repetition([], [], desk.heightOf, desk.standing.knowing, desk.now()) });

export interface LiveIn {
  readonly stack: Stack;
  readonly world: World;
  readonly learner: OrbisLearner;
  readonly doc: LearnerDoc;
  readonly kept: Computed | null;
  /** The person of the link somebody learns with, if they have a name. */
  readonly linkName?: string | null;
  readonly now: () => number;
  readonly random: Random;
  /** What was put off on this device. */
  readonly later?: Later;
  /** May a part of the world be chosen here? If not, what is stored stays as it is and the whole world is shown. */
  readonly choosing: boolean;
  /** Made already, because that takes a moment in a large world. */
  readonly filters?: Filters | null;
}

export class LiveSession implements Session {
  readonly world: World;
  readonly writes: boolean;
  readonly town: TownStore;
  revision = 0;
  /** Learned on this device without an account and not taken along yet; 0 also when nobody is signed in. */
  here = 0;

  private readonly learner: OrbisLearner;
  private readonly doc: LearnerDoc;
  private readonly standing: Standing;
  private readonly desk: Desk;
  private readonly trees: Trees;
  private readonly pictures: Pictures;
  /** Progress from the earlier world this one was made from; `null`: there is none. */
  readonly brought: Brought | null;
  readonly stories?: Stories;
  /** Which part of the world is chosen. */
  readonly chosen?: Chosen;
  private readonly heard = new Set<() => void>();
  private readonly ends: (() => void)[] = [];
  private keeping: ReturnType<typeof setTimeout> | null = null;
  /** When the tree last offered a repetition. */
  private offered = -Infinity;
  private closed = false;

  constructor(private readonly from: LiveIn) {
    const { stack, world, learner, doc, now, random } = from;
    this.world = world;
    this.writes = stack.top.writes;
    this.town = new TownStore(stack);
    this.learner = learner;
    this.doc = doc;
    const contents = new Contents(stack, undefined, world), shelf = new Shelf(world, contents);
    this.standing = new Standing({ world, learner, shelf, stand: stand(stack.layers), kept: from.kept, spacing: () => this.spacing.spacing, choice: () => (from.choosing ? doc.doc.choice ?? null : null), filters: from.filters ?? null, now, changed: () => { this.changed(); } });
    this.desk = new Desk({ world, standing: this.standing, shelf, now, random, ...(from.later === undefined ? {} : { later: from.later }) });
    this.desk.later.changed = () => { this.changed(); };
    this.trees = new Trees(this.desk);
    this.pictures = new Pictures(stack.layers);
    if (world.stories.length > 0) this.stories = new Stories({ world, standing: this.standing, desk: this.desk, doc, contents, layers: stack.layers, now, changed: () => { this.changed(); } });
    this.brought = Brought.of({ layer: stack.top, world, learner, standing: this.standing, spacingWith: (past) => this.spacingWith(past).spacing, now, changed: () => { this.changed(); } });
    if (this.brought !== null) void this.brought.look().catch(() => undefined);

    if (from.choosing) this.chosen = new Chosen({ world, standing: this.standing, doc, learner, now });
    /* A program from before the filters may have written the learner's document without the choice (`store/choice.ts`). */
    this.ends.push(learner.subscribe(() => { doc.hearChoice(learner.choice); this.changed(); }), sendOnLeaving(learner));
    const leaving = (): void => { if (document.visibilityState === 'hidden') { void this.keep(); void doc.save().catch(() => undefined); } };
    document.addEventListener('visibilitychange', leaving);
    /* The dates are looked through only while somebody looks. */
    const tick = setInterval(() => { if (document.visibilityState !== 'hidden' && this.standing.looks.pass(now())) this.changed(); }, TICK);
    (tick as unknown as { unref?: () => void }).unref?.();
    this.ends.push(() => { document.removeEventListener('visibilitychange', leaving); clearInterval(tick); });
    void this.countHere();
  }

  /* -- Values ------------------------------------------------------------------------------------------------- */

  get trouble(): Trouble | null {
    const { cut } = this.from.stack;
    return troubleOf([...(cut === null ? [] : [cut]), ...this.standing.waits]) ?? (this.learner.problem === null ? null : { text: this.learner.problem, again: true });
  }
  get unread(): Trouble | null { return troubleOf(this.from.stack.layers.flatMap((l) => l.faults).filter((f) => !READ_ALL_THE_SAME.has(f.code))); }
  get older(): Stack | null { const { stack } = this.from; return stack.layers.some((l) => l.older) ? stack : null; }
  get computing(): boolean { return this.standing.computing; }
  get waiting(): number { return this.learner.unsent; }

  tower(id: TowerId): TowerState { return this.standing.state(id); }
  look(id: TowerId): TowerLook {
    const look = lookOf(this.standing.state(id), this.from.now());
    return this.standing.quietTower(id) ? { ...look, quiet: true } : look;
  }
  region(id: RegionId | null): RegionLook {
    this.standing.looks.pass(this.from.now());
    return this.standing.looks.of(id);
  }
  private readonly wayOf = new Map<TowerId, Needs>();
  private wayAt = -1;
  needs(id: TowerId): Needs {
    const { world, standing, trees } = this, open = (n: TowerId): boolean => standing.won(n);
    if (standing.sieve.scope === null) return needsBy(world, id, fewest(world, id, open), open);
    if (this.wayAt !== this.revision) { this.wayOf.clear(); this.wayAt = this.revision; }
    /* What one is through with in the tree counts there; it is found out once, by building it. */
    if (trees.through === null) { trees.through = new Set(); if (this.goals.length > 0) void this.tree().then(() => { this.changed(); }, () => undefined); }
    let its = this.wayOf.get(id);
    if (its === undefined) {
      const doors = standing.doors(id);
      const way = doors.length < 2 ? null : wayTo((n) => { const tower = world.towers.get(n); return tower === undefined ? undefined : { id: n, region: tower.region, entrances: standing.doors(n), groups: tower.groups }; }, id, (n) => open(n) || trees.through!.has(n));
      this.wayOf.set(id, its = needsBy(world, id, doors.find((e) => e.id === way) ?? doors[0], open));
    }
    return its;
  }
  free(id: TowerId): number | null { return freeOf(this.world, id, (n) => this.standing.won(n)); }
  group(id: GroupId): number | null { return this.standing.sieve.on(id) ? this.standing.value(id) : null; }
  sight(ids: Iterable<TowerId>): void { this.standing.look(ids); }

  get spacing(): ReturnType<typeof effectiveSpacing> { return this.spacingWith(this.learner.past); }
  private spacingWith(past: Past): ReturnType<typeof effectiveSpacing> {
    /* The learner's own spacing of the earlier world holds until something is chosen here, also the author's again. */
    const { at, own } = this.doc.doc.spacing;
    return effectiveSpacing(suggestedSpacing(this.world) ?? undefined, own ?? (at === 0 ? past.spacing : null) ?? undefined);
  }
  setSpacing(own: Spacing | null): void { this.doc.setSpacing(own, this.from.now()); this.docHeard(); }
  /** The learner's document is another one now, by a choice here or on another device. */
  docHeard(): void { this.standing.respace(); this.standing.rechoose(); this.changed(); }

  /* -- A tower --------------------------------------------------------------------------------------------------- */

  async page(id: TowerId): Promise<TowerPage> {
    await this.standing.ready;
    this.desk.tower(id);
    /* What lies directly beneath and was touched decides the entrance. */
    const tree = this.goals.length === 0 ? null : await this.tree();
    const part = this.standing.sieve.scope !== null, open = (one: TowerId): boolean => this.standing.opens(one) >= 1;
    return pageOf(this.desk, id, this.doc.doc.seen, (tower) => (!part && tree?.nodes.has(tower.id) === true ? this.trees.progress(tower) : { done: open(tower.id) || (part && this.trees.through?.has(tower.id) === true), shown: 0, asked: false }));
  }
  async question(id: QuestionId): Promise<QuestionContent> { return (await this.desk.content(id)).content; }
  seenBridge(id: string): void { this.doc.setSeen(id, this.from.now()); this.changed(); }

  async practiceTurn(tower: TowerId, question: QuestionId): Promise<Turn | null> {
    await this.standing.ready;
    const { loaded } = await this.desk.content(question);
    const ask = this.desk.asksOf(loaded).find((q) => q.id === question);
    return ask === undefined ? null : this.desk.turn(ask, { way: 'path', at: tower });
  }
  practise(tower: TowerId, turn: Turn, given: Given): Promise<Outcome> { return this.desk.give(turn, given, { way: 'path', at: tower }); }

  skip(turn: Turn, sound = false): void { this.desk.later.put(turn.question, sound); }
  get putOff(): PutOff | null { return this.desk.later.state; }
  askNow(): void { this.trees.passed.clear(); this.desk.later.clear(); }

  /* -- Runs -------------------------------------------------------------------------------------------------------- */

  /** What the tower can be asked with, its values computed. */
  private async asksOf(id: TowerId): Promise<{ readonly loaded: Loaded; readonly asks: Asked[] }> {
    await this.standing.ready;
    const loaded = await this.desk.shelf.about(id);
    const asks = (await this.desk.offered(loaded, id)).filter((q) => q.direct.some((g) => this.world.towers.get(id)?.groups.includes(g)));
    await this.desk.prepare(asks, [id]);
    if (asks.length === 0) throw troubleOf(loaded.faults.filter((f) => f.code !== 'part')) ?? new SessionTrouble(t(this.standing.quietTower(id) ? 'orbisRun.quiet' : 'orbisRun.noQuestions'), false);
    return { loaded, asks };
  }

  async startTower(id: TowerId): Promise<Run> {
    this.desk.tower(id);
    const { asks } = await this.asksOf(id);
    const tower = this.desk.tower(id);
    const may = askable(this.desk, asks, tower, (one) => one === id);
    if (may.length === 0) throw new SessionTrouble(t('orbisRun.locked'), false);
    return new TowerRun(this.desk, tower, may);
  }

  async startArena(region: RegionId): Promise<Run> {
    const { desk, standing } = this;
    await standing.ready;
    const ids = desk.regions(region).flatMap((r) => this.world.regions.get(r)!.towers).filter((id) => standing.sieve.there(id) && !standing.waiting(id));
    await standing.ensureAll(ids.filter((id) => standing.touched(id)));
    const run = new ArenaRun(desk, region, ids.map((id) => desk.tower(id)), async (one) => {
      const loaded = await desk.shelf.region(one);
      const asks = await desk.offered(loaded);
      const trouble = troubleOf(loaded.faults.filter((f) => f.code !== 'part'));
      if (asks.length === 0 && trouble !== null) throw trouble;
      await desk.prepare(asks);
      return asks;
    });
    await run.begin();
    return run;
  }

  /** The two kinds of ids look alike (`<layer>:<n>`), so say which it is; left out, a tower goes first. */
  private isTower(at: string | null, of?: 'tower' | 'region'): boolean { return at !== null && (of ?? (this.world.towers.has(at) ? 'tower' : 'region')) === 'tower'; }

  async startRepeat(at: TowerId | RegionId | null, of?: 'tower' | 'region'): Promise<Run> {
    await this.standing.ready;
    const plan = await repeatPlan(this.desk, at, this.isTower(at, of));
    return this.repeating('repeat', at, plan ?? NOTHING(this.desk));
  }
  async countRepeat(at: TowerId | RegionId | null, of?: 'tower' | 'region'): Promise<number> {
    await this.standing.ready;
    const plan = await repeatPlan(this.desk, at, this.isTower(at, of));
    return plan === null ? 0 : this.repeating('repeat', at, plan).left;
  }
  private repeating(kind: 'repeat' | 'tree-repeat', at: string | null, plan: Plan): RepeatRun { return new RepeatRun(this.desk, kind, at, plan.towers, plan.asks, plan.make); }

  /* -- The tree ------------------------------------------------------------------------------------------------------- */

  get goals(): readonly SavedGoal[] { return this.doc.doc.goals.list; }
  setGoals(goals: readonly SavedGoal[]): void { this.trees.through = null; this.doc.setGoals(goals, this.from.now()); this.changed(); }
  async tree(): Promise<Tree> {
    await this.standing.ready;
    return this.trees.build(this.goals);
  }
  async visit(tower: TowerId): Promise<TreeVisit> {
    this.desk.tower(tower);
    const { asks } = await this.asksOf(tower);
    const inside = new Set((await this.tree()).nodes.keys());
    return new VisitOf(this.desk, this.trees, tower, inside, [...asks], () => this.page(tower));
  }
  async treeRepeat(): Promise<Run | null> {
    const tree = await this.tree();
    this.offered = this.from.now();
    const plan = await treePlan(this.desk, tree, this.trees.world);
    return plan === null ? null : this.repeating('tree-repeat', null, plan);
  }
  /** Half an hour after the last one, between two towers. */
  get timeForTreeRepeat(): boolean { return this.from.now() - this.offered >= OFFER_AFTER; }

  /* -- The rest ----------------------------------------------------------------------------------------------------------- */

  place(): string | null { return this.doc.doc.place?.text ?? null; }
  keepPlace(place: string): void { this.doc.setPlace(place, this.from.now()); }
  picture(file: string, mime: string): Promise<string> { return this.pictures.url(file, mime); }

  async retry(): Promise<void> {
    await this.standing.retry();
    await this.learner.flush();
    this.changed();
  }
  /** Learned with a personal link: whose. */
  get byLink(): { readonly name: string | null } | null { return this.learner.holder.kind === 'seat' ? { name: this.from.linkName ?? this.brought?.linkName ?? null } : null; }
  get guest(): { readonly link: string | null } | null { const { access } = this.from.stack.top; return isVisit(this.learner.holder) ? { link: access.door === 'link' ? access.areaId : null } : null; }
  async takeVisit(): Promise<boolean> {
    const { holder } = this.learner;
    return holder.kind !== 'local' && await takeVisit(holder);
  }
  /** That is not me: the world has to be opened anew. */
  notMe(): void { notThisOne(this.learner.world, this.learner.holder); }

  /** Everything known is computed; for checks. */
  quiet(): Promise<void> { return this.standing.quiet(); }

  private async countHere(): Promise<void> {
    /* Only an account takes it along; a link never does, there it may be somebody else's. */
    if (this.learner.holder.kind !== 'role') return;
    const layers = new Set(this.world.layers.map((l) => l.id.toLowerCase()));
    this.here = (await learnedHere()).filter((one) => layers.has(one.library.toLowerCase())).reduce((n, one) => n + one.answers + one.carried, 0);
    if (this.here > 0) this.changed();
  }
  /** Signed in now: what was learned here before comes along, of all worlds. */
  async takeAlong(): Promise<void> {
    const { holder } = this.learner;
    if (holder.kind !== 'role') return;
    await adoptHere(holder);
    await adoptDocs(holder);
    await this.doc.here();
    await this.retry();
    this.here = 0;
    await this.countHere();
    await this.brought?.look().catch(() => undefined);
    this.changed();
  }

  subscribe(heard: () => void): () => void { this.heard.add(heard); return () => { this.heard.delete(heard); }; }
  changed(): void {
    if (this.closed) return;
    this.revision += 1;
    if (this.keeping !== null) clearTimeout(this.keeping);
    this.keeping = setTimeout(() => { void this.keep(); }, KEEP_AFTER);
    (this.keeping as unknown as { unref?: () => void }).unref?.();
    for (const one of [...this.heard]) one();
  }

  private async keep(): Promise<void> {
    if (this.keeping !== null) { clearTimeout(this.keeping); this.keeping = null; }
    const computed = this.standing.computed();
    if (computed !== null) await keepComputed(this.world.id, holderKey(this.learner.holder), computed).catch(() => undefined);
  }

  close(): void { void this.end(); }
  /** `close` that says when everything is written. */
  async end(): Promise<void> {
    if (this.closed) return;
    const keep = this.keep();
    this.closed = true;
    this.standing.close();
    for (const end of this.ends) end();
    this.heard.clear();
    this.pictures.close();
    this.stories?.close();
    this.desk.shelf.clear();
    await Promise.all([keep, this.learner.flush().catch(() => undefined).then(() => this.learner.keepCopies()).catch(() => undefined), this.desk.later.quiet(), this.doc.save().catch(() => undefined)]);
  }
}

