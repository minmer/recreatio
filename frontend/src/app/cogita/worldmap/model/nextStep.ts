/**
 * 2026-12-24 — THE NEXT STEP (documentation/world-map/MAP-USE-ORDER.md §7). Pure: no React, no texts. Replaces the situations
 * (`advice.ts` situationsOf) with exactly ONE next step; everything else stays possible. The first rule that applies wins:
 * <code>
 *   1 teacher   a tower with an open class task, not conquered (first in world order). The only assignment data there is today are
 *               the class task towers (`tasks`, the pennants on the map) — no other assignment exists, no backend was built for it
 *   2 resume    begun and not finished: a story (its next part; not when that part is the waiting ending, §8.1), then the path being
 *               walked (`begun.path`), then a laboratory with 0 < stage < 10
 *   3 fading    at most once a day (`fadingOffered`: the host keeps the day under FADING_OFFER_KEY, compares with `offerDayOf`): the deepest
 *               region with the most faded or fading towers (`advice.ts` fadingIn; ties: world order) — a short round
 *   4 chapter   the current region's 'now' step (`chapters.ts`). Current: `current` when given and not conquered; else the deepest
 *               region that is begun (a tower met or conquered) and not conquered; else none (→ 5). A towers step of a region made
 *               of regions descends into its first not-conquered child whose foundations stand (else the first not-conquered one) and
 *               gives that child's step. A towers step of a leaf region names one tower: the first that can be attacked now
 *               (`attackableIn`) in `training` order (trainingOf: foundation first), else among the step's missing towers and their
 *               unconquered foundations inside the region by depth, then world order (the order trainingOf uses), else the first
 *               missing target tower
 *   5 choose    2–3 not-conquered top regions (children of the world; when the world has one top region, its children), those whose
 *               foundations stand first, in world order; filled up with others to at least two. Only one candidate: no choice, its
 *               chapter step (4). The only place where the learner has to choose
 * </code>
 * null only when nothing at all is left.
 */

import { fadingIn } from './advice';
import { dayOf } from './extras';
import { storyEndingWaits, type Chapter, type ChapterStep } from './chapters';
import { LAB_STAGES } from './labStage';
import { attackableIn, type ModelState, type ModelWorld } from './world';

export type NextStep =
  /** 1. assigned by the teacher (class task towers). */
  | { readonly kind: 'teacher'; readonly tower: string }
  /** 2. begun, not finished. */
  | { readonly kind: 'resume'; readonly what: 'story' | 'lab' | 'path'; readonly id: string; readonly part?: string }
  /** 3. at most once a day, a short round. */
  | { readonly kind: 'fading'; readonly region: string; readonly towers: readonly string[] }
  /** 4. the next step of the current region; towers: first reachable, foundations first. */
  | { readonly kind: 'chapter'; readonly region: string; readonly step: ChapterStep; readonly tower?: string }
  /** 5. 2–3 regions to choose from. */
  | { readonly kind: 'choose'; readonly regions: readonly string[] };

export interface NextStepIn {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly now: number;
  readonly chapters: ReadonlyMap<string, Chapter>;
  /** Towers with an open class task (`tasks` on the map). */
  readonly tasks?: ReadonlySet<string> | null;
  /** What was begun: stories begun and not finished (with their next part), labs with their stage, the path being walked. */
  readonly begun?: { readonly stories: readonly { readonly id: string; readonly part?: string }[]; readonly labs: readonly { readonly id: string; readonly stage: number }[]; readonly path?: string | null };
  /** true: a fading round was already offered today → rule 3 is skipped. */
  readonly fadingOffered?: boolean;
  /** The learner's current region (where they are / last were); null: decide. */
  readonly current?: string | null;
  /** trainingOf towers order (foundation first); absent: depth, then world order. */
  readonly training?: (region: string) => readonly string[];
}

/** The LOCAL day number of a moment (for "at most once a day"; `extras.ts` dayOf is the same with an explicit offset). */
export const offerDayOf = (now: number): number => dayOf(now, -new Date(now).getTimezoneOffset());
/** The device's storage key (localStorage) of the day a fading round was last offered, per world scope. */
export const FADING_OFFER_KEY = (scope: string): string => `cg-wm-fading-offer:${scope}`;

/** The tower a leaf region's towers step names (see the header, rule 4). */
export function chapterTower(i: Pick<NextStepIn, 'world' | 'state' | 'training'>, region: string, step: ChapterStep): string | undefined {
  const { world, state } = i;
  const r = world.regions.get(region);
  const missing = step.towers ?? [];
  if (r === undefined || missing.length === 0) return undefined;
  const conquered = (id: string) => state.towers.get(id)?.conquered === true;
  const inside = new Set(r.towers);
  /* The missing towers with their unconquered foundations inside the region. */
  const wanted = new Set<string>();
  const stack = [...missing];
  while (stack.length > 0) {
    const t = stack.pop()!;
    if (wanted.has(t) || conquered(t) || !inside.has(t)) continue;
    wanted.add(t);
    for (const n of world.towers.get(t)?.needs ?? []) stack.push(n);
  }
  const ready = new Set(attackableIn(world, state, region));
  const trained = i.training?.(region) ?? [];
  for (const t of trained) if (wanted.has(t) && ready.has(t)) return t;
  const order = new Map(world.order.map((id, k) => [id, k] as const));
  const sorted = [...wanted].sort((a, b) => (world.towers.get(a)?.depth ?? 0) - (world.towers.get(b)?.depth ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
  return sorted.find((t) => ready.has(t)) ?? missing[0];
}

/** The 'now' step of a chapter, descending through regions made of regions (rule 4). */
function chapterStepOf(i: NextStepIn, region: string, guard = 0): NextStep | null {
  const c = i.chapters.get(region);
  if (c === undefined || guard > 32) return null;
  const step = c.steps.find((s) => s.state === 'now');
  if (step === undefined) return null;
  if (step.kind === 'towers' && step.parts !== undefined && step.parts.length > 0) {
    const open = step.parts.filter((k) => i.chapters.get(k)?.conquered === false);
    const pick = open.find((k) => i.chapters.get(k)?.foundationsMissing === false) ?? open[0];
    if (pick !== undefined) return chapterStepOf(i, pick, guard + 1) ?? { kind: 'chapter', region, step };
  }
  if (step.kind === 'towers') {
    const tower = chapterTower(i, region, step);
    return { kind: 'chapter', region, step, ...(tower === undefined ? {} : { tower }) };
  }
  return { kind: 'chapter', region, step };
}

/** The region the learner is in (rule 4): `current` if not conquered, else the deepest begun one not conquered. */
export function currentRegionOf(i: Pick<NextStepIn, 'world' | 'state' | 'chapters' | 'current'>): string | null {
  const open = (k: string) => { const c = i.chapters.get(k); return c !== undefined && c.steps.length > 0 && !c.conquered; };
  if (i.current !== undefined && i.current !== null && open(i.current)) return i.current;
  let best: string | null = null, bl = -1;
  for (const r of i.world.regions.values()) {
    const s = i.state.regions.get(r.key);
    if (s === undefined || s.metTowers + s.conqueredTowers === 0 || !open(r.key)) continue;
    if (r.level > bl) { bl = r.level; best = r.key; }
  }
  return best;
}

/** The regions offered to choose from (rule 5). */
export function choiceOf(i: Pick<NextStepIn, 'world' | 'chapters'>): string[] {
  let top = i.world.regions.get(i.world.root);
  for (let g = 0; g < 32 && top !== undefined && top.children.length === 1; g += 1) top = i.world.regions.get(top.children[0]!);
  if (top === undefined) return [];
  const open = top.children.filter((k) => { const c = i.chapters.get(k); return c !== undefined && c.steps.length > 0 && !c.conquered; });
  const firm = open.filter((k) => i.chapters.get(k)!.foundationsMissing === false);
  const out = firm.slice(0, 3);
  for (const k of open) { if (out.length >= 2) break; if (!out.includes(k)) out.push(k); }
  if (out.length === 0 && top.children.length === 0) { const c = i.chapters.get(top.key); if (c !== undefined && c.steps.length > 0 && !c.conquered) out.push(top.key); }
  return out;
}

export function nextStepOf(i: NextStepIn): NextStep | null {
  const { world, state } = i;
  const conquered = (id: string) => state.towers.get(id)?.conquered === true;
  /* 1 — the teacher's task. */
  if (i.tasks !== undefined && i.tasks !== null && i.tasks.size > 0) {
    const t = world.order.find((id) => i.tasks!.has(id) && !conquered(id));
    if (t !== undefined) return { kind: 'teacher', tower: t };
  }
  /* 2 — begun, not finished. */
  const b = i.begun;
  if (b !== undefined) {
    for (const s of b.stories) {
      const ch = [...i.chapters.values()].find((c) => c.story === s.id);
      const ending = ch?.steps.find((x) => x.kind === 'answer')?.part;
      if (ch !== undefined && s.part !== undefined && s.part === ending && storyEndingWaits(ch, s.id) !== null) continue;
      return { kind: 'resume', what: 'story', id: s.id, ...(s.part === undefined ? {} : { part: s.part }) };
    }
    if (b.path !== undefined && b.path !== null && b.path !== '') return { kind: 'resume', what: 'path', id: b.path };
    const lab = b.labs.find((l) => l.stage > 0 && l.stage < LAB_STAGES);
    if (lab !== undefined) return { kind: 'resume', what: 'lab', id: lab.id };
  }
  /* 3 — fading, at most once a day. */
  if (i.fadingOffered !== true) {
    let best: { region: string; towers: string[] } | null = null;
    let bl = -1;
    for (const r of world.regions.values()) {
      if (r.children.length > 0) continue;
      const towers = fadingIn(world, state, r.key, i.now);
      if (towers.length === 0) continue;
      if (best === null || towers.length > best.towers.length || (towers.length === best.towers.length && r.level > bl)) { best = { region: r.key, towers }; bl = r.level; }
    }
    if (best !== null) return { kind: 'fading', region: best.region, towers: best.towers };
  }
  /* 4 — the current region's chapter. */
  const current = currentRegionOf(i);
  if (current !== null) {
    const s = chapterStepOf(i, current);
    if (s !== null) return s;
  }
  /* 5 — choose the next region. */
  const choice = choiceOf(i);
  if (choice.length === 1) return chapterStepOf(i, choice[0]!) ?? { kind: 'choose', regions: choice };
  if (choice.length > 1) return { kind: 'choose', regions: choice };
  /* Nothing to choose at the top: the world's own chapter (its story, its lab), if anything is left. */
  return chapterStepOf(i, world.root);
}
