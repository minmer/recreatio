/**
 * 2026-12-18 — THE WORLD MODEL'S INPUT FROM WHAT THE MAP ALREADY HAS (`World`, `Lines`, the cards, the map's `RgMap`, the
 * effective level setting). Pure.
 * <code>
 *   towers       `world.order` (foundation first): needs, depth, and the question groups of their cards (suspended cards left out)
 *   groups       a card's unit (`variants.ts` unitOf: its "group", else its key); bound variants (`Card.bound`) answer for the group too
 *   time         a group's `time`: the mean of its cards' "time" (absent: 1)
 *   regions      every node of the map's map (`RgMap.nodes`, all levels); without a map the world is one region
 *   pathTargets  per flow (also each embedded subflow) the towers its sections lead to — answers there on those towers' groups are
 *                answers on the tower's OWN explanation path
 *   rules        the effective level rules (`wmRuns.ts` EffectiveWorld): with 0 levels one rule from knownShare
 *   covers       2026-12-24 (guardians order §5) — per group the groups one step below it (`coversIn`): the `covers` refs of its
 *                question (`WmEntry.refs`, field "covers") → all groups of the covered questions; and two cards whose facts are all
 *                asked by another (`Card.facts`, as `answerEvidence` counts them) — the same fact counts as one. Never from towers
 *   questions    question entry id → its groups (`World.questionCards`)
 * </code>
 */

import type { Card } from '../../cardBasics';
import { unitOf } from '../../variants';
import type { RgMap } from '../regions/rgBuild';
import { HOME, isJunction, type Lines, type World } from '../wmTypes';
import { levelsByPlace, type LevelRule, type RunRecord } from '../wmRuns';
import type { Credit, LevelRuleIn } from './towers';
import type { ModelRegionIn, ModelWorldInput } from './world';

/** Per flow the towers its sections end at (a section at a tower, `from === to`, counts for that tower). */
export function pathTargetsOf(lines: Lines): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  const add = (flow: string, tower: string) => { let s = out.get(flow); if (s === undefined) { s = new Set(); out.set(flow, s); } s.add(tower); };
  for (const s of lines.sections.values()) {
    if (s.to === HOME || isJunction(s.to)) continue;
    add(s.line, s.to);
    for (const step of s.steps) { const f = lines.stepFlow.get(step); if (f !== undefined && f !== s.line) add(f, s.to); }
  }
  return new Map([...out].map(([f, set]) => [f, [...set].sort()] as const));
}

/** The regions of the map, every level. */
export const regionsIn = (map: RgMap): ModelRegionIn[] => [...map.nodes.values()].map((n) => ({ key: n.key, parent: n.parent, towers: n.towers }));

/** The level rules in force (`EffectiveWorld`): 0 levels → one rule at knownShare. */
export function rulesOf(eff: { readonly levels: number; readonly rules: readonly LevelRuleIn[]; readonly knownShare: number }): LevelRuleIn[] {
  if (eff.levels <= 0) return [{ pct: Math.round(Math.max(0, Math.min(1, eff.knownShare)) * 100), attempts: 'any' }];
  return eff.rules.slice(0, eff.levels).map((r) => ({ pct: r.pct, attempts: r.attempts }));
}

/** The field of a question that names the easier questions a right answer to it contains (`kinds.ts` QUESTION). */
export const COVERS_FIELD = 'covers';

/**
 * 2026-12-24 — COVERS ONE STEP DOWN, per group: (1) the question's `covers` refs → every group of the covered questions; (2) a card
 * whose facts include all facts of another card covers that card's group (equal facts: each other). Its own group never.
 */
export function coversIn(world: Pick<World, 'entries' | 'questionCards'>, cardGroup: ReadonlyMap<string, string>, cards: readonly Pick<Card, 'key' | 'facts'>[]): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  const put = (from: string, to: string) => { if (from === to) return; let s = out.get(from); if (s === undefined) { s = new Set(); out.set(from, s); } s.add(to); };
  const groupsOfQuestion = (q: string): string[] => [...new Set((world.questionCards.get(q) ?? []).map((k) => cardGroup.get(k)).filter((g): g is string => g !== undefined))];
  for (const e of world.entries.values()) {
    const named = e.refs.filter((r) => r.field === COVERS_FIELD && r.to !== e.id && !r.to.startsWith('@@')).map((r) => r.to);
    if (named.length === 0) continue;
    const below = named.flatMap(groupsOfQuestion);
    for (const g of groupsOfQuestion(e.id)) for (const b of below) put(g, b);
  }
  /* The same facts: a card covers every card whose facts it all asks (`cards.ts` answerEvidence). */
  const byFact = new Map<string, string[]>();
  const factsOf = new Map<string, ReadonlySet<string>>();
  for (const c of cards) {
    const fs = c.facts ?? [];
    if (fs.length === 0 || !cardGroup.has(c.key)) continue;
    factsOf.set(c.key, new Set(fs));
    for (const f of new Set(fs)) { const l = byFact.get(f) ?? []; l.push(c.key); byFact.set(f, l); }
  }
  for (const [key, fs] of factsOf) {
    const g = cardGroup.get(key)!;
    const candidates = new Set<string>();
    for (const f of fs) for (const k of byFact.get(f) ?? []) if (k !== key) candidates.add(k);
    for (const k of candidates) {
      const other = factsOf.get(k)!;
      if ([...other].every((f) => fs.has(f))) put(g, cardGroup.get(k)!);
    }
  }
  return new Map([...out].map(([g, s]) => [g, [...s]] as const));
}

export interface FromWorldInput {
  readonly world: World;
  readonly lines?: Lines;
  readonly cards: readonly (Pick<Card, 'key' | 'group' | 'time' | 'bound'> & Partial<Pick<Card, 'facts'>>)[];
  readonly map?: RgMap | null;
  readonly suspended?: (card: string) => boolean;
  /** Author-marked core towers (resolved `settings.ranks.core`). */
  readonly core?: readonly string[];
  readonly rules?: readonly LevelRuleIn[];
}

export function modelInputOf(i: FromWorldInput): ModelWorldInput {
  const cardGroup = new Map<string, string>();
  const times = new Map<string, number[]>();
  for (const c of i.cards) {
    const g = unitOf(c);
    cardGroup.set(c.key, g);
    for (const b of c.bound ?? []) if (!cardGroup.has(b.key)) cardGroup.set(b.key, g);
    const l = times.get(g) ?? [];
    l.push(typeof c.time === 'number' && Number.isFinite(c.time) && c.time > 0 ? c.time : 1);
    times.set(g, l);
  }
  const groupTime = new Map([...times].map(([g, l]) => [g, l.reduce((s, x) => s + x, 0) / l.length] as const));
  const towers = i.world.order.map((id) => {
    const p = i.world.places.get(id)!;
    const groups = [...new Set(p.cards.filter((k) => i.suspended?.(k) !== true).map((k) => { const g = cardGroup.get(k); if (g === undefined) { cardGroup.set(k, k); return k; } return g; }))];
    return { id, needs: p.needs, groups, depth: p.depth };
  });
  const covers = coversIn(i.world, cardGroup, i.cards);
  const questionGroups = new Map<string, string[]>();
  for (const [q, keys] of i.world.questionCards) {
    const gs = [...new Set(keys.map((k) => cardGroup.get(k)).filter((g): g is string => g !== undefined))];
    if (gs.length > 0) questionGroups.set(q, gs);
  }
  return {
    towers, cardGroup, groupTime, covers, questionGroups,
    ...(i.map === undefined || i.map === null ? {} : { regions: regionsIn(i.map) }),
    ...(i.lines === undefined ? {} : { pathTargets: pathTargetsOf(i.lines) }),
    ...(i.core === undefined ? {} : { core: i.core }),
    ...(i.rules === undefined ? {} : { rules: i.rules })
  };
}

/** `wmPlacement.ts` PLACED_PREFIX (not imported: that module pulls the map state in). */
export const PLACED_PREFIX = '~placed.';

export interface CreditsIn {
  /** The learner's values (`progress.values`): `~placed.<tower>` = when a placement credited it, 0 = withdrawn. */
  readonly values: Readonly<Record<string, number>>;
  /** Stored runs (`progress.runs.values()`). */
  readonly runs?: Iterable<RunRecord>;
  /** The level setting in force (`EffectiveWorld`). */
  readonly effective: { readonly levels: number; readonly rules: readonly LevelRule[]; readonly openAt: number | null };
}

/**
 * LEVELS REACHED BEFORE THE MODEL (spec A6), per tower, for `ModelOptions.credits`:
 * <code>
 *   placed   `~placed.<tower>` > 0 → the level a credit gives (`wmState.ts` creditLevel: openAt, at least 1; without openAt all
 *            levels; with 0 levels the one rule = conquered) at the credit's time. 0 / absent: none
 *   run      the level of the tower's stored runs under the rules in force (`wmRuns.ts` levelOf) at the moment it was reached — only
 *            the highest (a lower, earlier one never counts more). With 0 levels runs give no level (as before)
 * </code>
 * The model takes the best of a credit and the answers per group, so a placement answer after the credit adds nothing twice.
 */
export function creditsOf(i: CreditsIn): Map<string, Credit[]> {
  const out = new Map<string, Credit[]>();
  const push = (t: string, c: Credit) => { const l = out.get(t) ?? []; l.push(c); out.set(t, l); };
  const levels = Math.max(0, i.effective.levels);
  const placedLevel = levels === 0 ? 1 : i.effective.openAt === null ? levels : Math.max(1, Math.min(i.effective.openAt, levels));
  for (const [k, at] of Object.entries(i.values)) {
    if (!k.startsWith(PLACED_PREFIX) || typeof at !== 'number' || !Number.isFinite(at) || at <= 0) continue;
    const t = k.slice(PLACED_PREFIX.length);
    if (t !== '') push(t, { at, level: placedLevel, from: 'placed' });
  }
  if (levels > 0 && i.runs !== undefined) {
    for (const [t, p] of levelsByPlace(i.runs, i.effective.rules, levels)) if (p.level > 0) push(t, { at: p.reachedAt[p.level - 1]!, level: p.level, from: 'run' });
  }
  return out;
}

/** Cards that exist only for class votes and predictions (question entries with "use": "lesson") — never evidence. */
export function classOnlyCards(world: World): Set<string> {
  const out = new Set<string>();
  for (const c of world.cards.values()) if (world.entries.get(c.question)?.use === 'lesson') out.add(c.key);
  return out;
}
