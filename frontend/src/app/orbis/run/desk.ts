/**
 * ORBIS — WHAT ALL RUNS SHARE: where the learner stands, the content, and how a question becomes a turn and an answer. `SessionTrouble` is
 * the one error the screens get: a sentence for the person.
 */

import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { cardOf } from '../questions/card';
import { needsEar, type QuestionContent } from '../content/content';
import { towerOf } from '../core/ids';
import type { Facts } from '../core/knowing';
import { Outlook } from '../core/outlook';
import type { GroupId, Place, Question, QuestionId, Random, Reach, RegionId, Tower, TowerId } from '../core/types';
import type { Round } from '../core/wins';
import { faultText, passes, type Fault } from '../store/faults';
import type { World } from '../world/world';
import type { Given, Outcome, Trouble, Turn } from './session';
import { Later } from './later';
import { knownFrom, type Known, type Loaded, type Shelf } from './shelf';
import type { Standing } from './standing';

export class SessionTrouble extends Error implements Trouble {
  constructor(readonly text: string, readonly again: boolean, readonly closed = false) { super(text); this.name = 'SessionTrouble'; }
}
export const troubleOf = (faults: readonly Fault[]): SessionTrouble | null => {
  const worst = faults.find(passes) ?? faults[0];
  return worst === undefined ? null : new SessionTrouble(faultText(worst), passes(worst), worst.code === 'noAccess');
};

/** A question ready for choosing: what it touches and which mistakes are known. */
export type Asked = Pick<Question, 'id' | 'direct' | 'mistakes'> & { readonly reach: Reach };
export const askOf = (id: QuestionId, f: Facts): Asked => ({ id, direct: f.direct, mistakes: f.mistakes, reach: f.reach });

export interface DeskIn { readonly world: World; readonly standing: Standing; readonly shelf: Shelf; readonly now: () => number; readonly random: Random; /** What was put off; left out: nothing is. */ readonly later?: Later }

export class Desk implements DeskIn {
  readonly world: World;
  readonly standing: Standing;
  readonly shelf: Shelf;
  readonly now: () => number;
  readonly random: Random;
  readonly later: Later;
  /** What a turn was made from. */
  private readonly facts = new WeakMap<Turn, Known>();

  constructor(from: DeskIn) { this.world = from.world; this.standing = from.standing; this.shelf = from.shelf; this.now = from.now; this.random = from.random; this.later = from.later ?? new Later(from.now); }

  /** The tower with the groups that count. Asked for one that is not there: a sentence. */
  tower(id: TowerId): Tower {
    const tower = this.find(id);
    if (tower === undefined) throw new SessionTrouble(t('orbisRun.noTower'), false);
    return tower;
  }
  find(id: TowerId): Tower | undefined {
    const tower = this.world.towers.get(id);
    return tower === undefined ? undefined : { id, region: tower.region, entrances: this.standing.doors(id, (n) => this.opens(n) >= 1), groups: this.standing.shownOf(id)! };
  }
  /** With all groups that can be asked about, whatever is chosen: for a round, because a whole tower can be won by it too. */
  whole(id: TowerId): Pick<Tower, 'id' | 'groups'> { return { id, groups: this.standing.groupsOf(id) ?? [] }; }

  /** How it is shown and won. */
  readonly levelOf = (id: TowerId) => this.standing.level(id);
  /** Whether what lies above it is open. The same, unless it has grown since it was won. */
  readonly opens = (id: TowerId) => this.standing.opens(id);
  readonly heightOf = (id: TowerId): number => this.world.towers.get(id)?.height ?? 0;

  /** The region and everything beneath it; `null`: the world. */
  regions(top: RegionId | null): RegionId[] {
    if (top !== null && !this.world.regions.has(top)) throw new SessionTrouble(t('orbisRun.noRegion'), false);
    const out = top === null ? [...this.world.top] : [top];
    for (const id of out) out.push(...this.world.regions.get(id)?.regions ?? []);
    return out;
  }

  asksOf(loaded: Loaded): Asked[] { return [...loaded.content.questions].map(([id, q]) => askOf(id, q)); }

  /** Every tower these questions touch is ready to be computed with. */
  prepare(asks: Iterable<Asked>, more: Iterable<TowerId> = []): Promise<void> {
    const towers = new Set(more);
    for (const q of asks) { for (const g of q.direct) towers.add(towerOf(g)); for (const c of q.reach) towers.add(towerOf(c.group)); }
    return this.standing.ensureAll([...towers].filter((id) => this.world.towers.has(id)));
  }

  /**
   * Of the questions of these files those that are on and may be asked now (4f of ORBIS-FILTERS.md); without a choice all of them. `open`: a tower
   * somebody opened although it is hidden.
   */
  async offered(loaded: Loaded, open?: TowerId): Promise<Asked[]> {
    const asks = this.asksOf(loaded), { standing } = this, { scope } = standing.sieve;
    if (scope === null) return asks;
    /* Only whether something is known of a hidden group has to be computed for it. */
    const hidden = new Set<TowerId>();
    for (const q of loaded.content.questions.values()) for (const g of [...q.direct, ...q.covers.map((c) => c.group)]) if (!scope.on(g) && standing.touched(towerOf(g))) hidden.add(towerOf(g));
    await standing.ensureAll(hidden);
    return standing.sieve.questions(asks, loaded.content.questions, (g) => standing.met(g), (q) => standing.answered(q), open);
  }

  /* -- A turn --------------------------------------------------------------------------------------------------- */

  /** The question as its author wrote it. */
  async content(id: QuestionId): Promise<{ readonly content: QuestionContent; readonly loaded: Loaded }> {
    const tower = towerOf(id);
    this.tower(tower);
    const loaded = await this.shelf.about(tower);
    const content = loaded.content.towers.get(tower)?.questions.find((q) => q.id === id);
    if (content === undefined) throw troubleOf(loaded.faults.filter((f) => f.code !== 'part')) ?? new SessionTrouble(t('orbisRun.noQuestion'), false);
    return { content, loaded };
  }

  /**
   * `null`: it cannot be shown (a form Orbis does not know, no numbers that fit, its sound is still missing) or the learner put it off; then it is left
   * out. A story is told in one piece: it asks what was put off all the same.
   */
  async turn(ask: Asked, place: Place, influence?: number): Promise<Turn | null> {
    const inStory = place.way === 'path' && place.story !== undefined;
    if (!inStory && this.later.has(ask.id)) return null;
    const { content, loaded } = await this.content(ask.id);
    const ear = needsEar(content);
    if ((ear && content.audio!.file === undefined) || (!inStory && this.later.has(ask.id, ear))) return null;
    const { language } = this.world, { sieve } = this.standing, home = towerOf(ask.id);
    const told = (g: GroupId): boolean => sieve.on(g) || !sieve.there(home);
    const shown: Asked = sieve.scope === null || [...ask.direct, ...ask.reach.map((c) => c.group)].every(told) ? ask : { ...ask, direct: ask.direct.filter(told), reach: ask.reach.filter((c) => told(c.group)) };
    for (let tries = 0; tries < 3; tries += 1) {
      const seed = newId();
      let shows = false;
      try { shows = cardOf(content, seed, language) !== null; } catch { /* broken content: left out */ }
      if (!shows) continue;
      const turn: Turn = {
        question: ask.id, content, seed, place, influence: (shown === ask ? influence : undefined) ?? new Outlook(this.standing.knowing, this.now()).influence(shown),
        groups: [...shown.direct.map((id) => ({ id, tower: towerOf(id), share: 1 })), ...shown.reach.map((c) => ({ id: c.group, tower: towerOf(c.group), share: c.share }))]
      };
      this.facts.set(turn, knownFrom(this.world, this.standing.signs, loaded, ask.id));
      return turn;
    }
    return null;
  }

  /** The answer counts for the values also when the region is gone from the memory and there is no network. */
  async give(turn: Turn, given: Given, place: Place, round?: Round): Promise<Outcome> {
    let known = this.facts.get(turn);
    if (known === undefined) known = knownFrom(this.world, this.standing.signs, (await this.content(turn.question)).loaded, turn.question);
    const right = Number.isFinite(given.right) ? Math.max(0, Math.min(1, given.right)) : 0;
    return this.standing.answer(turn.question, known, { ...given, right }, place, round);
  }
}
