/**
 * ORBIS — THE ANSWERED QUESTIONS OF ONE LEARNER: what is known of each (`Known`: direct groups, mistakes, finished covers), which towers it
 * touches, which facts still have to be read, and which groups of a tower count. Only an index; `standing.ts` computes with it.
 */

import { towerOf } from '../core/ids';
import { towersOf, type Facts } from '../core/knowing';
import type { GroupId, QuestionId, TowerId } from '../core/types';
import type { QuestionFacts } from '../store/kept';
import type { World } from '../world/world';
import type { Loaded, Known, Signs } from './shelf';

export const push = <K, V>(map: Map<K, V[]>, key: K, value: V): void => { const list = map.get(key); if (list === undefined) map.set(key, [value]); else list.push(value); };

export class AskedQuestions {
  readonly facts = new Map<QuestionId, Known>();
  /** Tower → the answered questions that touch it. */
  readonly touching = new Map<TowerId, QuestionId[]>();
  /** Answered questions whose facts have to be read. */
  readonly need = new Set<QuestionId>();
  /** Without the groups that lost all questions of their own (`RegionContent.silent`); a tower that is not here has all. */
  private readonly counting = new Map<TowerId, readonly GroupId[]>();
  private readonly silent = new Map<TowerId, readonly GroupId[]>();

  /** `silent`: as kept for the same state of all layers. */
  constructor(private readonly world: World, private readonly signs: Signs, silent: readonly GroupId[] = []) {
    for (const g of silent) push(this.silent as Map<TowerId, GroupId[]>, towerOf(g), g);
    for (const t of this.silent.keys()) this.count(t);
  }

  /** For `Knowing`: a question that is gone says nothing. */
  readonly factsOf = (id: QuestionId): Known | undefined => { const f = this.facts.get(id); return f === undefined || f.direct.length === 0 ? undefined : f; };

  index(id: QuestionId, facts: Known): void {
    this.facts.set(id, facts);
    for (const t of towersOf(facts)) push(this.touching, t, id);
  }
  /** It has other facts now; the towers it touched. */
  unlink(id: QuestionId, had: Known): TowerId[] {
    const towers = [...towersOf(had)];
    for (const t of towers) { const list = this.touching.get(t)!; list.splice(list.indexOf(id), 1); }
    return towers;
  }

  /** The kept facts of a question: still from the same files, and what they name is still there? `other`: kept for another state of the layers. */
  known(id: QuestionId, q: QuestionFacts, other: boolean): void {
    const { towers } = this.world;
    const sign = q.sign ?? '';
    let mine: Known = { direct: q.direct, mistakes: q.mistakes, reach: q.reach, sign };
    if (other) {
      const there = (g: GroupId): boolean => towers.get(towerOf(g))?.groups.includes(g) === true;
      const whole = q.direct.every(there);
      if (!whole || !q.reach.every((c) => there(c.group))) mine = { direct: whole ? q.direct : [], mistakes: q.mistakes, reach: whole ? q.reach.filter((c) => there(c.group)) : [], sign: sign === '' ? '' : this.signs.torn(sign) };
    }
    if (sign === '' || (other && !this.signs.fits(mine.sign, towerOf(id)))) this.need.add(id);
    this.index(id, mine);
  }

  /** The groups that count for the tower. `undefined`: there is no such tower. */
  groupsOf(tower: TowerId): readonly GroupId[] | undefined { return this.counting.get(tower) ?? this.world.towers.get(tower)?.groups; }
  /** What was loaded says it of this tower. `true`: others than before. */
  hush(tower: TowerId, content: Loaded['content']): boolean {
    const silent = content.silent.filter((g) => towerOf(g) === tower);
    if (silent.join() === (this.silent.get(tower) ?? []).join()) return false;
    if (silent.length === 0) this.silent.delete(tower); else this.silent.set(tower, silent);
    this.count(tower);
    return true;
  }
  private count(tower: TowerId): void {
    const silent = this.silent.get(tower);
    if (silent === undefined) this.counting.delete(tower);
    else this.counting.set(tower, (this.world.towers.get(tower)?.groups ?? []).filter((g) => !silent.includes(g)));
  }
  get allSilent(): GroupId[] { return [...this.silent.values()].flat(); }

  /** The answered questions that touch one of these towers. */
  askedOn(towers: Iterable<TowerId>): Map<QuestionId, Facts> {
    const out = new Map<QuestionId, Facts>();
    for (const t of towers) for (const q of this.touching.get(t) ?? []) { const f = this.facts.get(q)!; if (f.direct.length > 0) out.set(q, f); }
    return out;
  }

  /** To be kept on this device. `open`: towers whose values are not computed yet, so that the next opening looks at them again. */
  packed(open: ReadonlySet<TowerId>, heard: { has(id: QuestionId): boolean; signOf(id: QuestionId): string }): Map<QuestionId, QuestionFacts> {
    const old = new Set<QuestionId>();
    for (const t of open) for (const q of this.touching.get(t) ?? []) old.add(q);
    const questions = new Map<QuestionId, QuestionFacts>();
    for (const [id, f] of this.facts) if (heard.has(id)) {
      questions.set(id, { direct: f.direct, mistakes: f.mistakes, reach: f.reach, ...(this.need.has(id) ? {} : { sign: f.sign }), ...(old.has(id) ? {} : { answered: heard.signOf(id) }) });
    }
    return questions;
  }
}
