/**
 * ORBIS — WHERE ONE LEARNER STANDS IN ONE WORLD (order 4.3, 4.4, 4.7; ARCHITECTURE.md section 5): the values the map shows, computed from
 * the answers only.
 *
 *   opening      the values kept on this device show at once; nothing is computed for them
 *   what changed answers of another device, another state of a layer: only the towers concerned, in the background, those in sight first
 *   one tower    is ENSURED before anything is computed about it: every answered question that touches it is told to `Knowing`, and its
 *                wins are played through. So a tower costs only when somebody needs it, and 100,000 towers cost nothing
 *   a question   that was answered is known by its facts (direct groups, mistakes, finished covers), kept on this device; so what it does
 *                to a tower far away is found although that region is not loaded
 */

import { SECURE, type Answer, type GroupId, type GroupState, type Level, type QuestionId, type TowerId, type TowerState, type Win } from '../core/types';
import { isRight } from '../core/correctness';
import { valueAt } from '../core/curves';
import { towerOf } from '../core/ids';
import { byTime, towersOf, type Facts, type Knowing } from '../core/knowing';
import { allGone, lastFree, levelNow, momentOf, Towers, type Round } from '../core/wins';
import type { Spacing } from '../../cogita/knowness';
import { passes } from '../store/faults';
import type { Computed } from '../store/kept';
import type { OrbisLearner } from '../store/learner';
import type { World } from '../world/world';
import { AskedQuestions } from './asked';
import { countOf, Heard } from './heard';
import { Looks, UNTOUCHED } from './looks';
import { readNeeded } from './needed';
import { inPieces, Piece } from './pieces';
import type { Given, Outcome } from './session';
import { knownFrom, Signs, type Known, type Loaded, type Shelf } from './shelf';

/** Kept values hold for one state of all layers and one spacing. */
const keyFor = (stand: string, s: Spacing): string => `${stand}|${s.first}*${s.growth}`;

/** So many group states are kept on the device, about 100 bytes each; the others are computed when their tower is opened. */
const GROUPS_KEPT = 60_000;
/** Changes in the background are told at most this often. */
const TELL_EVERY = 150;

export interface StandingIn {
  readonly world: World;
  readonly learner: OrbisLearner;
  readonly shelf: Shelf;
  /** `stand` of the layers (`store/kept.ts`). */
  readonly stand: string;
  readonly kept: Computed | null;
  /** How far apart repetitions lie for this learner. */
  readonly spacing: Spacing;
  readonly now: () => number;
  readonly changed: () => void;
}

export class Standing {
  readonly looks: Looks;
  /** Everything that was ever touched. */
  readonly states = new Map<TowerId, TowerState>();
  /** The index stands and the answers of this device are in. */
  readonly ready: Promise<void>;
  /** Files with facts could not be read; what they concern waits. */
  waits: Loaded['faults'] = [];

  private towers!: Towers;
  private readonly curves: Map<GroupId, GroupState>;
  private readonly asked: AskedQuestions;
  private readonly heard = new Heard();

  /** Counts up whenever `knowing` begins anew: then whoever computes with it has to ensure its towers again. */
  era = 0;
  private fed = new Set<QuestionId>();
  private sure = new Set<TowerId>();
  private readonly dirty = new Set<TowerId>();
  /** Shown better than what is known so far: they wait until all facts are in. */
  private readonly later = new Set<TowerId>();
  private sight: ReadonlySet<TowerId> = new Set();
  private first: TowerId[] = [];

  readonly signs: Signs;
  /** Kept values still have to be compared with the answers. */
  private unsettled: Computed | null;
  private isReady = false;
  private closed = false;
  /** Something the kept copy does not have yet. */
  private news = false;
  private own = false;
  private spacing: Spacing;
  private key: string;
  /** The values shown come from another base or another spacing than the present one. */
  private anew: boolean;

  constructor(private readonly from: StandingIn) {
    const { world, kept } = from;
    this.signs = new Signs(world, from.stand, from.shelf.affected);
    this.spacing = from.spacing;
    this.key = keyFor(from.stand, from.spacing);
    this.unsettled = kept !== null && kept.stand === this.key ? kept : null;
    this.anew = this.unsettled === null && (kept !== null || world.firm < world.layers.length);
    this.asked = new AskedQuestions(world, this.signs, this.unsettled?.silent);
    this.fresh();
    for (const [id, state] of kept?.towers ?? []) if (world.towers.has(id)) this.states.set(id, state);
    this.curves = new Map(kept?.groups);
    this.looks = new Looks(world, this.states);
    const now = from.now();
    for (const id of this.states.keys()) this.looks.tell(id, now);
    from.shelf.onLoaded = (loaded) => { this.loaded(loaded); };
    this.ready = this.start();
  }

  private fresh(): void {
    this.towers = new Towers(this.asked.factsOf, (t) => this.groupsOf(t), this.spacing);
    this.fed = new Set();
    this.sure = new Set();
    this.era += 1;
  }

  /** Everything computed anew in the background; until then the map shows what it showed. */
  respace(spacing: Spacing): void {
    if (spacing.first === this.spacing.first && spacing.growth === this.spacing.growth) return;
    this.spacing = spacing;
    this.key = keyFor(this.from.stand, spacing);
    this.anew = true;
    this.unsettled = null;
    this.news = true;
    this.fresh();
    if (this.isReady) { this.markAll(); void this.work(); }
    this.tell();
  }
  /** The base or the spacing has changed, and not everything has been computed since. */
  get computing(): boolean { return this.anew && !this.closed; }
  private get settled(): boolean { return this.asked.need.size === 0 || this.final; }

  get knowing(): Knowing { return this.towers.knowing; }
  get round(): Pick<Towers, 'arena'> { return this.towers; }
  /** The groups that count for the tower. `undefined`: there is no such tower. */
  groupsOf(tower: TowerId): readonly GroupId[] | undefined { return this.asked.groupsOf(tower); }
  /** Nothing is asked about it any more: every question of its own fell away. */
  quietTower(tower: TowerId): boolean { return this.groupsOf(tower)?.length === 0; }
  /* -- Opening -------------------------------------------------------------------------------------------------- */

  private async start(): Promise<void> {
    const { kept, learner } = this.from;
    const alive = (): boolean => !this.closed;
    /* What the device had arrives before the service answers; what comes while the index is being built waits for it. */
    let heard: () => void = () => undefined;
    const something = new Promise<void>((done) => { heard = done; });
    const off = learner.subscribe(heard);
    const whole = learner.load().then(() => true, (e: unknown) => { console.error(e); return false; });
    const other = kept !== null && kept !== this.unsettled;
    await inPieces(kept?.questions ?? [], ([id, q]) => { this.asked.known(id, q, other); }, alive);
    await Promise.race([something, whole]);
    off();
    await this.absorb();
    if (!alive()) return;
    this.isReady = true;
    learner.subscribe(() => { if (!this.own) void this.absorb(); });
    if (this.unsettled === null) { this.provisional(); this.markAll(); }
    void whole.then(async () => { await this.absorb(); await this.settle(); if (alive()) await this.fetch(); });
    void this.fetch();
    void this.work();
  }

  /** Without kept values the wins alone say how a tower stands, until it has been computed. */
  private provisional(): void {
    const now = this.from.now();
    for (const [tower, wins] of this.heard.wins) {
      if (this.states.has(tower) || !this.from.world.towers.has(tower)) continue;
      this.states.set(tower, { ...UNTOUCHED, level: Math.max(...wins.map((w) => w.level)) as Level });
      this.looks.tell(tower, now);
    }
    this.tell();
  }

  private markAll(): void { for (const t of this.states.keys()) this.mark(t); for (const t of this.asked.touching.keys()) this.mark(t); for (const t of this.heard.wins.keys()) this.mark(t); }

  /** Once everything is in: which kept values were computed from other answers? */
  private async settle(): Promise<void> {
    const kept = this.unsettled;
    if (kept === null || this.closed) return;
    this.unsettled = null;
    const { learner } = this.from;
    if (kept.mark === learner.mark && kept.mark !== '') return;
    await inPieces(kept.questions, ([id, q]) => {
      if (this.heard.signOf(id) === (q.answered ?? '')) return;
      /* Without the service this device may know fewer answers than the ones in the kept values: these are better. */
      if (!learner.whole && this.heard.answers(id).length < countOf(q.answered)) return;
      for (const t of towersOf(q)) this.mark(t);
    }, () => !this.closed);
    if (kept.wins !== this.heard.winMark && (learner.whole || countOf(this.heard.winMark) >= countOf(kept.wins))) for (const t of this.heard.wins.keys()) this.mark(t);
    void this.work();
  }
  /* -- Answers and wins from elsewhere --------------------------------------------------------------------------- */

  private absorbing: Promise<void> = Promise.resolve();
  /** Whatever the learner's store has and this does not. */
  private absorb(): Promise<void> {
    return this.absorbing = this.absorbing.then(async () => {
      const { answers, wins } = this.from.learner;
      if (answers.size + wins.size === this.heard.ids.size) return;
      const alive = (): boolean => !this.closed;
      const quiet = this.unsettled !== null;
      await inPieces([...wins.values()], (w) => {
        if (this.heard.ids.has(w.id)) return;
        this.heard.win(w.id, w);
        if (this.sure.has(w.tower)) this.towers.win(w);
        if (!quiet) this.mark(w.tower);
      }, alive);
      await inPieces([...answers.values()].filter((a) => !this.heard.ids.has(a.id)).sort(byTime), (a) => { if (!this.heard.ids.has(a.id)) this.takeAnswer(a, quiet); }, alive);
      this.news = true;
      if (this.isReady) { void this.fetch(); void this.work(); }
    });
  }

  private takeAnswer(a: Answer, quiet: boolean): void {
    const facts = this.asked.facts.get(a.question);
    if (facts === undefined) { this.heard.answer(a, this.from.now()); this.asked.need.add(a.question); this.final = false; return; }
    const towers = [...towersOf(facts)];
    /* Where the tower is played through already, the answer takes its place in it; elsewhere it is told with all others. */
    if (towers.some((t) => this.sure.has(t))) {
      for (const t of towers) this.ensure(t);
      this.heard.answer(a, this.from.now());
      this.late([a]);
    } else this.heard.answer(a, this.from.now());
    if (!quiet) for (const t of towers) this.mark(t);
  }

  /** Answers that come later than others already told. As long as not everything is known (`need`), nobody can say that they win a tower. */
  private late(answers: readonly Answer[]): void {
    const wins = answers.flatMap((a) => this.towers.add(a).wins);
    if (this.settled) for (const w of wins) this.keepWin(w); else if (wins.length > 0) this.fresh();
  }

  /** The facts of a question that has answers already are known only now, or are others than before. */
  private learnt(id: QuestionId, facts: Known): void {
    this.asked.need.delete(id);
    const had = this.asked.facts.get(id);
    this.news = true;
    if (had !== undefined) {
      const same = JSON.stringify([had.direct, had.mistakes, had.reach]) === JSON.stringify([facts.direct, facts.mistakes, facts.reach]);
      if (same) { this.asked.facts.set(id, facts); return; }
      for (const t of this.asked.unlink(id, had)) this.mark(t);
      this.asked.index(id, facts);
      for (const t of towersOf(facts)) this.mark(t);
      /* `Knowing` cannot take anything back: it begins anew, tower by tower as they are needed. */
      if (this.fed.has(id)) this.fresh();
      return;
    }
    const towers = [...towersOf(facts)];
    const answers = [...this.heard.answers(id)].sort(byTime);
    if (towers.some((t) => this.sure.has(t))) {
      for (const t of towers) this.ensure(t);
      this.asked.index(id, facts);
      this.fed.add(id);
      this.late(answers);
    } else this.asked.index(id, facts);
    if (answers.length > 0) for (const t of towers) this.mark(t);
  }

  /** Content came in, whoever asked for it. */
  private loaded(loaded: Loaded): void {
    if (this.closed) return;
    for (const t of loaded.of) {
      if (!this.asked.hush(t, loaded.content)) continue;
      if (this.states.has(t) || this.asked.touching.has(t)) this.mark(t);
      if (this.sure.has(t)) this.fresh();
      this.news = true;
    }
    if (this.asked.need.size > 0) for (const id of [...this.asked.need]) if (loaded.of.has(towerOf(id))) this.learnt(id, knownFrom(this.from.world, this.signs, loaded, id));
    if (this.isReady) void this.work();
  }

  /* -- The facts of answered questions ------------------------------------------------------------------------------ */

  private fetching: Promise<void> | null = null;
  /** Region by region, the ones in sight first. What cannot be read waits for `retry`. */
  fetch(): Promise<void> {
    return this.fetching ??= this.fetchAll().finally(() => { this.fetching = null; void this.work(); });
  }
  private async fetchAll(): Promise<void> {
    this.waits = [];
    await readNeeded({
      ...this.from, need: this.asked.need, inSight: (t) => this.sight.has(t), closed: () => this.closed, loaded: (one) => { this.loaded(one); },
      gone: (id) => { this.learnt(id, { direct: [], mistakes: [], reach: [], sign: '-' }); }, failed: (bad) => { this.waits = [...this.waits, ...bad]; }
    });
    if (this.closed) return;
    /* Files that are gone for good must not hold up the rest. */
    if (!this.waits.some(passes)) this.settleLater();
    this.tell();
  }
  private settleLater(): void { const all = [...this.later]; this.later.clear(); this.final = true; for (const t of all) this.mark(t); }
  /** Nothing better will come. */
  private final = false;

  /* -- One tower ------------------------------------------------------------------------------------------------------- */

  /** Everything that touches it is told and its wins are played through. */
  ensure(tower: TowerId): void {
    if (this.sure.has(tower)) return;
    const answers: Answer[] = [];
    for (const q of this.asked.touching.get(tower) ?? []) if (!this.fed.has(q)) { this.fed.add(q); answers.push(...this.heard.answers(q)); }
    for (const a of answers.sort(byTime)) this.knowing.add(a);
    this.sure.add(tower);
    for (const w of [...this.heard.wins.get(tower) ?? []].sort((a, b) => a.at - b.at || a.level - b.level)) this.towers.win(w);
  }
  async ensureAll(towers: Iterable<TowerId>): Promise<void> {
    const piece = new Piece();
    for (const t of towers) if (!this.sure.has(t)) { this.ensure(t); if (piece.over) await piece.rest(); }
  }

  private mark(tower: TowerId): void {
    this.dirty.add(tower);
    if (this.sight.has(tower)) this.first.push(tower);
  }

  private compute(tower: TowerId): void {
    this.dirty.delete(tower);
    this.later.delete(tower);
    if (!this.from.world.towers.has(tower)) return;
    this.ensure(tower);
    const all = this.settled;
    if (all) this.moment(tower); else this.later.add(tower);
    const now = this.from.now();
    const state = this.towers.state(tower);
    const had = this.states.get(tower);
    if (!all && had !== undefined && levelNow(state, now) < levelNow(had, now)) return;
    this.states.set(tower, state);
    for (const g of this.groupsOf(tower) ?? []) { const one = this.knowing.state(g); if (one !== null) this.curves.set(g, one); else this.curves.delete(g); }
    this.looks.tell(tower, now);
    this.news = true;
  }

  /**
   * The moment also holds when answers of two devices come together, or when the author changed a share: as of the last answer. Only if the
   * tower still stands by it; a win that is over already would say nothing but "fallen".
   */
  private moment(tower: TowerId): void {
    const groups = this.groupsOf(tower) ?? [];
    const { knowing } = this;
    const at = lastFree(knowing, tower, groups);
    if (at === -Infinity || allGone(knowing, groups, this.from.now())) return;
    const level = momentOf(knowing, tower, groups, at);
    if (level === 0 || level <= this.towers.level(tower, at)) return;
    const holds = Math.max(at, ...groups.map((g) => knowing.dates(g).gone ?? at));
    if (holds < this.from.now()) return;
    const win: Win = { tower, at, level, by: 'moment', holds };
    this.towers.win(win);
    this.keepWin(win);
  }
  private keepWin(win: Win): void {
    if (this.heard.wins.get(win.tower)?.some((w) => w.at === win.at && w.level === win.level && w.by === win.by)) return;
    this.own = true;
    try { this.heard.win(this.from.learner.win(win).id, win); } finally { this.own = false; }
  }

  /* -- In the background ---------------------------------------------------------------------------------------------------- */

  /** What the map shows now. */
  look(towers: Iterable<TowerId>): void {
    this.sight = new Set(towers);
    this.first = [...this.sight].filter((t) => this.dirty.has(t));
    if (this.isReady) void this.work();
  }

  /** What is in sight first; the rest when no more facts are on their way, so that nothing is computed twice. */
  private next(): TowerId | undefined {
    if (this.closed) return undefined;
    while (this.first.length > 0) { const t = this.first[this.first.length - 1]!; if (this.dirty.has(t)) return t; this.first.pop(); }
    if (this.asked.need.size > 0 && this.fetching !== null) return undefined;
    for (const t of this.dirty) return t;
    return undefined;
  }
  private working: Promise<void> | null = null;
  private work(): Promise<void> {
    if (this.next() === undefined) { this.done(); return Promise.resolve(); }
    return this.working ??= this.workOff().finally(() => { this.working = null; void this.work(); });
  }
  private async workOff(): Promise<void> {
    const piece = new Piece();
    let told = performance.now();
    await Promise.resolve();
    for (let tower = this.next(); tower !== undefined; tower = this.next()) {
      this.compute(tower);
      if (!piece.over) continue;
      if (performance.now() - told > TELL_EVERY) { this.tell(); told = performance.now(); }
      await piece.rest();
    }
    if (this.asked.need.size === 0 && this.later.size > 0) this.settleLater();
    this.done();
    this.tell();
  }
  /** Everything stands on the present base and spacing. */
  private done(): void {
    if (!this.anew || !this.isReady || !this.settled || this.dirty.size + this.later.size > 0) return;
    this.anew = false;
    this.from.shelf.rest();
    this.tell();
  }
  /** Nothing is being computed or loaded any more. */
  async quiet(): Promise<void> {
    await this.ready;
    for (;;) {
      await this.absorbing;
      const going = this.fetching ?? this.working;
      if (going === null && (this.dirty.size === 0 || this.closed) && this.unsettled === null) return;
      await going;
      await new Promise((done) => { setTimeout(done, 1); });
    }
  }
  private tell(): void { if (!this.closed) this.from.changed(); }

  /** Everything from the service once more, and what could not be read. */
  async retry(): Promise<void> {
    await this.from.learner.load();
    await this.absorb();
    await this.fetch();
  }

  /* -- What holds now ----------------------------------------------------------------------------------------------------------- */

  state(tower: TowerId): TowerState { return this.states.get(tower) ?? UNTOUCHED; }
  level(tower: TowerId): Level {
    const now = this.from.now();
    return this.sure.has(tower) ? this.towers.level(tower, now) : levelNow(this.state(tower), now);
  }
  touched(tower: TowerId): boolean { return this.states.has(tower) || this.asked.touching.has(tower); }

  /** 0 to 1; `null`: not known yet. Exact where the tower is ensured, else by the three curves. */
  value(group: GroupId): number | null {
    const now = this.from.now(), tower = towerOf(group);
    if (this.sure.has(tower)) return this.knowing.value(group, now);
    const kept = this.curves.get(group);
    if (kept !== undefined) return Math.min(SECURE, valueAt(kept.own, now) + valueAt(kept.quick, now) + valueAt(kept.slow, now));
    return this.isReady && !this.touched(tower) && this.asked.need.size === 0 ? 0 : null;
  }
  groupState(group: GroupId): GroupState | null {
    if (this.isReady) this.ensure(towerOf(group));
    return this.isReady ? this.knowing.state(group) : this.curves.get(group) ?? null;
  }

  /** The answered questions that touch one of these towers. */
  askedOn(towers: Iterable<TowerId>): Map<QuestionId, Facts> { return this.asked.askedOn(towers); }

  /* -- One answer ------------------------------------------------------------------------------------------------------------------ */

  /**
   * COUNTED AT ONCE: the answer and what it wins are stored, the towers in sight and those it tests are computed; the others follow in the
   * background.
   */
  async answer(question: QuestionId, facts: Known, given: Given, place: Answer['place'], round?: Round): Promise<Outcome> {
    await this.ready;
    if (!this.asked.facts.has(question) || this.asked.need.has(question)) { if (this.heard.has(question)) this.learnt(question, facts); else this.asked.index(question, facts); }
    const known = this.asked.facts.get(question)!;
    const towers = [...towersOf(known)];
    for (const t of towers) this.ensure(t);
    /* Two answers never have the same time, and none lies before one already given. */
    const at = Math.max(this.from.now(), this.heard.last + 1);
    const ids = [...new Set([...known.direct, ...known.reach.map((c) => c.group)])].filter((g) => this.from.world.towers.has(towerOf(g)));
    const before = ids.map((g) => this.knowing.value(g, at));
    this.own = true;
    let answer: Answer;
    try { answer = this.from.learner.answer({ question, at, right: given.right, place, ...(given.key === undefined || isRight(given.right) ? {} : { key: given.key }) }); } finally { this.own = false; }
    this.heard.answer(answer, at);
    const best = new Map<TowerId, Win>();
    const won = (w: Win | null): void => { if (w === null) return; this.keepWin(w); if ((best.get(w.tower)?.level ?? 0) < w.level) best.set(w.tower, w); };
    const moments = this.towers.add(answer).wins;
    /* As long as facts of other answers are missing nobody can say so: it is looked at again when they are here (`moment`). */
    if (this.settled) moments.forEach(won); else if (moments.length > 0) { this.fresh(); for (const t of towers) this.ensure(t); }
    const tested = new Set(known.direct.map(towerOf));
    if (round !== undefined) {
      round.answer(known, answer);
      for (const t of round.towers) if (tested.has(t.id)) won(this.towers.arena(round, { id: t.id, groups: this.groupsOf(t.id) ?? [] }, at));
    }
    for (const t of towers) if (tested.has(t) || this.sight.has(t)) this.compute(t); else this.mark(t);
    this.news = true;
    void this.work();
    this.tell();
    return {
      answer, won: [...best.values()].map(({ tower, level, by }) => ({ tower, level, by })),
      groups: ids.flatMap((id, i) => { const after = this.knowing.value(id, at); return Math.abs(after - before[i]!) > 1e-6 ? [{ id, before: before[i]!, after }] : []; })
    };
  }

  /* -- Kept on this device ------------------------------------------------------------------------------------------------------------ */

  /** What the next opening shows at once; `null`: it has all of it. What is not computed yet is marked, so that it will be. */
  computed(): Computed | null {
    if (!this.news || !this.isReady || this.unsettled !== null) return null;
    this.news = false;
    const open = new Set([...this.dirty, ...this.later]);
    for (const id of this.asked.need) for (const t of towersOf(this.asked.facts.get(id) ?? { direct: [], reach: [] })) open.add(t);
    const done = open.size === 0 && this.asked.need.size === 0;
    const groups = this.curves.size <= GROUPS_KEPT ? this.curves : new Map([...this.curves].slice(-GROUPS_KEPT));
    return {
      stand: this.key, mark: done ? this.from.learner.mark : '', wins: done ? this.heard.winMark : '', at: this.from.now(),
      towers: new Map(this.states), groups: new Map(groups), questions: this.asked.packed(open, this.heard), silent: this.asked.allSilent
    };
  }

  close(): void { this.closed = true; this.from.shelf.onLoaded = () => undefined; }
}
