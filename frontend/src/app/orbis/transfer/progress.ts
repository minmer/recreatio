/**
 * TRANSFER INTO ORBIS — WHAT A LEARNER HOLDS IN THE EARLIER WORLD, and where it stands in the new one (DECISIONS D85). Computed in the learner's
 * own browser by the earlier world's own engine, so what is said here is what its map shows. It only reads: neither the earlier world nor its
 * answers are ever written.
 *
 *   readBefore     the earlier world opened as this person reads it, with everything the map knows about them there
 *   readAnswers    it cannot be opened any more, but the learner's own answers and the picture of their towers can: then from these alone
 *   carriedFrom    the way into the new world (`origin.ts`): what comes along, and by name what has no place there
 *
 * What the engine there said is taken as it is, never made better: where several groups became one, the weakest counts.
 */

import type { Me } from '../../core/me';
import { gradeOf, KNOWN, type Spacing } from '../../cogita/knowness';
import { learnFeatures, Learner, readOwn, type AnswerRecord, type Holder } from '../../cogita/learn';
import { ownSpacing } from '../../cogita/spacing';
import { baseWorldViewOf } from '../../cogita/classes/subWorld';
import type { Card } from '../../cogita/cardBasics';
import { baseWorldOf } from '../../cogita/learnHere/towerStates';
import type { CogitaLibrary } from '../../cogita/store';
import { unitOf } from '../../cogita/variants';
import { readView } from '../../cogita/views';
import { inputOnce, linesOnce, worldOnce } from '../../cogita/worldmap/mapCore';
import { groupStateOf, type GroupState, type TowerState } from '../../cogita/worldmap/model';
import { learnerModel, type ReadWorld } from '../../cogita/worldmap/learnerTowers';
import { placeKindsOf } from '../../cogita/worldmap/wmInput';
import type { LevelRule } from '../../cogita/worldmap/wmRuns';
import { effectiveWorldFor } from '../../cogita/worldmap/wmReview';
import { along } from '../../cogita/worlds/cut/along';
import type { GroupId, QuestionId, TowerId, WinLevel } from '../core/types';
import type { CarriedGroup, CarriedTower } from '../store/carried';
import { calmly, type Told } from './calm';
import type { OriginRead } from './origin';

/* -- What was there ------------------------------------------------------------------------------------------------ */

export interface BeforeGroup { readonly label: string; /** `null`: nothing counted for it. */ readonly held: CarriedGroup | null }
export interface BeforeTower {
  readonly label: string;
  /** As Orbis counts: −1 fallen, 0 never, 1 to 3. */
  readonly level: CarriedTower['level'];
  /** `null`: it could not fall. Only while it stands. */
  readonly holds: number | null;
  readonly groups: readonly string[];
}
export interface Before {
  /** The world itself, or only the learner's answers: then what other questions had shown, and knowledge from other worlds, is missing. */
  readonly from: 'world' | 'answers';
  readonly at: number;
  readonly towers: ReadonlyMap<string, BeforeTower>;
  readonly groups: ReadonlyMap<string, BeforeGroup>;
  readonly spacing: Spacing | null;
  readonly seen: { readonly count: number; readonly last: number };
  /** Questions the learner had put aside. */
  readonly aside: number;
  /** Everything the service has was read. */
  readonly whole: boolean;
  /** Answered questions the new world has nothing for, where only the answers could be read. */
  readonly lost?: number;
}

/** What a group holds, as a starting state. */
export function heldOf(g: Pick<GroupState, 'held' | 'trail'> | undefined): CarriedGroup | null {
  const held = g?.held;
  if (held === null || held === undefined) return null;
  const { real, extra } = held;
  let wrong = 0;
  for (const h of g!.trail) if (h.real !== null && gradeOf(h.real.q) !== 'correct') wrong = Math.max(wrong, h.real.at);
  return real === null && extra === null ? null : {
    ...(real === null ? {} : { real: [real.at, real.interval, real.best, real.q, real.lapsed ? 1 : 0, wrong] as const }), ...(extra === null ? {} : { extra: [extra.at, extra.interval] as const })
  };
}

/**
 * The level there in the words of Orbis. There the shares are the author's, and a tower is won from 10 percent on; so it is read from the rule
 * that was reached, and the third level only where everything had to be right at the first try.
 */
export function levelFrom(t: Pick<TowerState, 'phase' | 'level' | 'win'>, rules: readonly Pick<LevelRule, 'pct' | 'attempts'>[], share: number): CarriedTower['level'] {
  if (t.phase !== 'won') return t.phase === 'fallen' ? -1 : 0;
  const rule = rules[Math.max(t.level, t.win) - 1], pct = rule?.pct ?? share * 100;
  return pct >= 100 && rule?.attempts === 'first' ? 3 : pct >= 90 ? 2 : 1;
}

const lastOf = (answers: Iterable<Pick<AnswerRecord, 'at'>>): number => { let last = 0; for (const a of answers) last = Math.max(last, a.at); return last; };

export async function readBefore(lib: CogitaLibrary, holder: Holder, me: Pick<Me, 'ring'> | null, now: number, told?: Told): Promise<Before> {
  const pause = calmly(told);
  /* Whether the service keeps runs decides which levels hold there. */
  await learnFeatures().catch(() => undefined);
  const learner = new Learner(lib.libraryId, holder, null);
  learner.areaSpacing = lib.settings().spacing;
  await along(learner, lib);
  const whole = await learner.loadWhole();
  await pause(0.3);
  const cards = lib.cardsReady('learn') ?? (await lib.cards('learn')).cards;
  await pause(0.5);
  const { gatherBeside } = await import('../../cogita/worlds/beside');
  const beside = gatherBeside(lib, learner, me);
  try { await beside.ready.catch(() => undefined); return { ...await stood(lib, learner, cards, now, pause), whole: whole || holder.kind === 'local' }; } finally { beside.stop(); }
}

/** The towers and groups of an opened world for a learner: the world its map shows, and what lies outside of that. */
export async function stood(lib: CogitaLibrary, learner: Learner, cards: readonly Card[], now: number, pause: ReturnType<typeof calmly> = calmly()): Promise<Before> {
  const eff = effectiveWorldFor(lib, learner);
  const viewId = baseWorldViewOf(lib), view = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  const input = inputOnce(lib, cards, view === undefined ? [] : placeKindsOf(readView(view.data)));
  const whole = worldOnce(input), shown = baseWorldOf(lib, cards);
  const worlds: ReadWorld[] = [...(shown === null ? [] : [shown]), ...(shown !== null && shown.world === whole ? [] : [{ world: whole, lines: linesOnce(whole, input, 'self') }])];
  await pause(0.7);

  const { answers, suspended, values } = learner.progress;
  const labels = new Map<string, string>(), byKey = new Map(cards.map((c) => [c.key, c] as const));
  const asideOf = new Map<string, AnswerRecord[]>();
  for (const c of cards) {
    const unit = unitOf(c);
    if (!labels.has(unit)) labels.set(unit, unit.startsWith(GROUP) ? unit.slice(GROUP.length) : whole.entries.get(c.question.split(':')[0]!)?.label ?? c.label ?? '');
    if (suspended.has(c.key)) asideOf.set(c.key, []);
  }
  const towers = new Map<string, BeforeTower>(), groups = new Map<string, BeforeGroup>();
  for (const at of worlds) {
    const { state } = learnerModel(lib, at, cards, learner, eff, now);
    await pause(0.85);
    for (const [id, t] of state.towers) if (!towers.has(id)) {
      const place = at.world.places.get(id);
      const mine = [...new Set((place?.cards ?? []).map((k) => { const card = byKey.get(k); return card === undefined ? k : unitOf(card); }))];
      towers.set(id, { label: place?.label ?? '', level: t.groups === 0 ? 0 : levelFrom(t, eff.rules, eff.knownShare), holds: t.fallsAt, groups: mine });
    }
    for (const [id, g] of state.groups) if (!groups.has(id)) groups.set(id, { label: labels.get(id) ?? '', held: heldOf(g) });
  }
  /* What was put aside counts nowhere there, but its answers are still true. */
  if (asideOf.size > 0) {
    for (const a of answers.values()) asideOf.get(a.key)?.push(a);
    const { spacing } = learner;
    for (const [key, list] of asideOf) {
      const unit = unitOf(byKey.get(key)!);
      if (list.length > 0 && (groups.get(unit)?.held ?? null) === null) groups.set(unit, { label: labels.get(unit) ?? '', held: fromPlain(unit, list, now, spacing) });
    }
  }
  return { from: 'world', at: now, towers, groups, spacing: ownSpacing(values) ?? null, seen: { count: answers.size, last: lastOf(answers.values()) }, aside: asideOf.size, whole: true };
}
const GROUP = 'group:';

/**
 * Answers without their world. An answer on a path may have been one on the tower's own path, which counts for nothing, and one of a lesson may
 * have been a vote: only the world can tell. So a group is read with and without them, and the weaker of the two counts.
 */
function fromPlain(group: string, answers: readonly AnswerRecord[], now: number, spacing: Spacing | null): CarriedGroup | null {
  const read = (list: readonly AnswerRecord[]) => heldOf(groupStateOf(group, list.map((a) => ({ at: a.at, correctness: a.correctness, source: 'review' as const, via: a.via ?? '' })), spacing === null ? {} : { spacing }));
  const sure = answers.filter((a) => { const via = (a.via ?? '').trim(); return via === '' || via === 'placement' || via.includes(':'); });
  const all = read(answers), less = sure.length === answers.length ? all : read(sure);
  if (all?.real === undefined || less?.real === undefined) return null;
  const real = knownIn(less, now) < knownIn(all, now) ? less.real : all.real;
  return { real: [real[0], Math.min(all.real[1], less.real[1]), Math.min(all.real[2], less.real[2]), real[3], real[4], Math.max(all.real[5], less.real[5])] };
}

/** `groupsOf`: the groups of the new world that a question there tests. */
export async function readAnswers(holder: Holder, origin: OriginRead, groupsOf: (questions: readonly QuestionId[]) => Promise<ReadonlyMap<QuestionId, readonly GroupId[]>>, now: number): Promise<{ readonly before: Before; readonly groups: ReadonlyMap<GroupId, CarriedGroup> } | null> {
  const read = await readOwn(holder, origin.from, ['answers', 'values', 'suspend'], null);
  if (read === null) return null;
  const { pictureThere } = await import('../../cogita/worlds/beside');
  const { shortId } = await import('../../cogita/worlds/heightRead');
  const picture = await pictureThere(holder, origin.from).catch(() => null);
  const answers = [...new Map(read.answers.map((a) => [a.id, a] as const)).values()], spacing = ownSpacing(read.values) ?? null;
  const by = new Map<QuestionId, AnswerRecord[]>(), lost = new Set<string>();
  for (const a of answers) {
    const old = a.key.split(/[:|]/)[0]!, to = origin.questions[old];
    if (to === undefined) { lost.add(old); continue; }
    const had = by.get(to);
    if (had === undefined) by.set(to, [a]); else had.push(a);
  }
  const direct = await groupsOf([...by.keys()]), told = new Map<GroupId, AnswerRecord[]>();
  for (const [q, list] of by) { if ((direct.get(q) ?? []).length === 0) lost.add(q); for (const g of direct.get(q) ?? []) { const had = told.get(g); if (had === undefined) told.set(g, [...list]); else had.push(...list); } }
  const groups = new Map<GroupId, CarriedGroup>();
  for (const [g, list] of told) { const held = fromPlain(g, list, now, spacing); if (held !== null) groups.set(g, held); }
  const has = new Map((picture?.has ?? []).map(([id, falls]) => [id, falls] as const));
  const towers = new Map<string, BeforeTower>();
  for (const id of Object.keys(origin.towers)) {
    const falls = has.get(shortId(id));
    if (falls !== undefined) towers.set(id, { label: '', level: falls !== 0 && falls * 1000 <= now ? -1 : 1, holds: falls === 0 ? null : falls * 1000, groups: [] });
  }
  return { before: { from: 'answers', at: now, towers, groups: new Map(), spacing, seen: { count: answers.length, last: lastOf(answers) }, aside: read.suspended.size, whole: true, lost: lost.size }, groups };
}

/* -- Where it stands now ------------------------------------------------------------------------------------------------ */

export interface Lost { readonly tower: string; readonly name: string }
export interface Stays {
  /** Towers in which something was known, or which were won, and which are not in the new world. */
  readonly towers: readonly string[];
  /** Groups of which something is known, without a place in the new world, by the tower they stood in. */
  readonly groups: readonly Lost[];
  /** Groups that became one with others: it is as strong as the weakest of them. */
  readonly joined: readonly Lost[];
  /** How much more stays there: known by ten percent or less, or without a name. */
  readonly rest: number;
}
export interface Coming {
  readonly towers: Readonly<Record<TowerId, CarriedTower>>;
  /** New tower → the old one it came from. */
  readonly was: ReadonlyMap<TowerId, string>;
  readonly stays: Stays;
}

const shareAt = (now: number, from: number, interval: number, q: number): number => (gradeOf(q) === 'wrong' ? 0 : q * Math.sqrt(10 / (1 + (9 * Math.max(0, now - from)) / Math.max(1, interval))));
/** How well a group was known there, 0 to 1. */
export function knownIn(held: CarriedGroup | null | undefined, now: number): number {
  if (held === null || held === undefined) return 0;
  return Math.min(KNOWN, Math.max(held.real === undefined ? 0 : shareAt(now, held.real[0], held.real[1], held.real[3]), held.extra === undefined ? 0 : shareAt(now, held.extra[0], held.extra[1], 1)));
}

/**
 * SEVERAL GROUPS BECAME ONE: the line that lies under all of theirs from now on. One over the square of a share grows evenly with time, so the
 * highest start and the steepest rise of all of them give one line of the same kind. `null`: one of them is not known at all.
 */
type Line = readonly [at: number, interval: number, q: number];
function under(lines: readonly Line[], now: number, as?: number): Line | null {
  if (lines.some(([, , q]) => gradeOf(q) === 'wrong')) return null;
  const q = as ?? Math.min(...lines.map((l) => l[2])), last = Math.max(...lines.map((l) => l[0]));
  const interval = Math.max(1, Math.min(...lines.map((l) => Math.min(l[1], l[1] * (l[2] / q) ** 2)))), low = Math.min(...lines.map((l) => shareAt(now, ...l)));
  return [Math.min(last, now - (interval * (10 * (q / low) ** 2 - 1)) / 9), interval, q];
}
export function weakestOf(all: readonly (CarriedGroup | null)[], now: number): CarriedGroup | null {
  const held = all.filter((h): h is CarriedGroup => h !== null);
  if (held.length < all.length || held.length === 0) return null;
  if (held.length === 1) return held[0]!;
  const reals = held.flatMap((h) => (h.real === undefined ? [] : [h.real]));
  let real: CarriedGroup['real'];
  if (reals.length === held.length) {
    const missed = reals.filter((r) => gradeOf(r[3]) === 'wrong');
    const line = missed.length > 0 ? [Math.max(...missed.map((r) => r[0])), Math.min(...reals.map((r) => r[1])), Math.min(...reals.map((r) => r[3]))] as const : under(reals.map((r) => [r[0], r[1], r[3]]), now)!;
    real = [line[0], line[1], Math.min(...reals.map((r) => r[2])), line[2], reals.some((r) => r[4] === 1) ? 1 : 0, Math.max(...reals.map((r) => r[5]))];
  }
  /* Of each the better of what it was asked and what it was given; that is no answer of its own any more. */
  let given = false;
  const best = held.map((h): Line => {
    const own = h.real === undefined ? -1 : shareAt(now, h.real[0], h.real[1], h.real[3]);
    if (h.extra !== undefined && shareAt(now, h.extra[0], h.extra[1], 1) >= own) { given = true; return [h.extra[0], h.extra[1], 1]; }
    return [h.real![0], h.real![1], h.real![3]];
  });
  const line = given ? under(best, now, 1) : null;
  return real === undefined && line === null ? null : { ...(real === undefined ? {} : { real }), ...(line === null ? {} : { extra: [line[0], line[1]] as const }) };
}
/** The key of an old group in `Origin.groups`. */
const keyOf = (tower: string, unit: string): string => `${tower}/${unit.startsWith(GROUP) ? unit.slice(GROUP.length) : `~${unit.split(/[:|]/)[0]!}`}`;
export const keysIn = (before: Before): string[] => [...before.towers].flatMap(([id, t]) => t.groups.map((unit) => keyOf(id, unit)));

/** `there`: does the new world still have this tower, this group? The author may have changed it since. */
export function carriedFrom(before: Before, origin: OriginRead, there: { readonly tower: (id: TowerId) => boolean; readonly group: (id: GroupId) => boolean }, given: ReadonlyMap<GroupId, CarriedGroup> = new Map()): Coming {
  const { at: now } = before;
  const towers: Record<TowerId, { level: CarriedTower['level']; holds: number | null; groups: Record<GroupId, CarriedGroup> }> = {};
  const was = new Map<TowerId, string>();
  const into = (id: TowerId) => (towers[id] ??= { level: 0, holds: null, groups: {} });
  const towerOfGroup = (g: GroupId): TowerId => g.slice(0, g.indexOf('#'));

  /* Which old groups stand in which new one. */
  const units = new Map<GroupId, Set<string>>(), placed = new Map<string, GroupId[]>();
  for (const [id, t] of before.towers) for (const unit of t.groups) {
    const to = origin.groups[keyOf(id, unit)];
    if (to === undefined || !there.group(to)) continue;
    let from = units.get(to);
    if (from === undefined) units.set(to, from = new Set());
    from.add(unit);
    placed.set(unit, [...(placed.get(unit) ?? []), to]);
  }
  const joined: Lost[] = [], groups: Lost[] = [], gone: string[] = [];
  const nameOf = (unit: string): string => before.groups.get(unit)?.label ?? '';
  let rest = before.lost ?? 0;
  for (const [to, from] of units) {
    const held = [...from].map((unit) => before.groups.get(unit)?.held ?? null);
    if (from.size > 1 && held.some((h) => knownIn(h, now) > 0)) { const first = [...before.towers.values()].find((t) => t.groups.some((u) => from.has(u))); joined.push({ tower: first?.label ?? '', name: [...from].map(nameOf).filter((n) => n !== '').join(', ') }); }
    const weakest = weakestOf(held, now);
    if (weakest !== null) into(towerOfGroup(to)).groups[to] = weakest;
  }
  for (const [g, held] of given) if (there.group(g)) into(towerOfGroup(g)).groups[g] = held;

  const said = new Set<string>();
  for (const [id, t] of before.towers) {
    const to = origin.towers[id], here = to !== undefined && there.tower(to);
    const share = (unit: string): number => knownIn(before.groups.get(unit)?.held, now), known = t.groups.filter((unit) => share(unit) > 0.1);
    const named = !here && t.label !== '' && (t.level !== 0 || known.length > 0);
    if (named) gone.push(t.label);
    if (!here && t.label === '' && t.level !== 0 && known.length === 0) rest += 1;
    if (!named) for (const unit of t.groups) if (share(unit) > 0 && !placed.has(unit) && !said.has(unit)) {
      said.add(unit);
      if (here && share(unit) > 0.1 && nameOf(unit) !== '') groups.push({ tower: t.label, name: nameOf(unit) }); else rest += 1;
    }
    if (!here) continue;
    was.set(to, id);
    if (t.level === 0) continue;
    const one = into(to);
    one.level = t.level;
    one.holds = t.level === -1 ? null : t.holds;
  }
  return { towers, was, stays: { towers: gone, groups, joined, rest } };
}
export type { WinLevel };
