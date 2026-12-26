/**
 * 2026-12-24 — THE NEXT STEP (documentation/world-map/MAP-USE-ORDER.md §7). Pure: no React, no texts. Replaces the situations
 * (`advice.ts` situationsOf) with exactly ONE next step; everything else stays possible. The first rule that applies wins:
 * <code>
 *   1 teacher   a tower with an open class task, not conquered (first in world order). The only assignment data there is today are
 *               the class task towers (`tasks`, the pennants on the map) — no other assignment exists, no backend was built for it
 *   2 resume    begun and not finished: a story (its next part; not when that part is the waiting ending, §8.1), then the path being
 *               walked (`begun.path`), then a laboratory with 0 < stage < 10
 *   3 fading    at most once a day (`fadingOffered`: the host keeps the day under FADING_OFFER_KEY, compares with `offerDayOf`): the deepest
 *               region with the most towers that warn (`advice.ts` fadingIn; ties: world order) — a short round
 *   4 chapter   the current region's 'now' step (`chapters.ts`). Current: `current` when given and not conquered; else the deepest
 *               region that is begun (a tower met or conquered; 2026-12-26: or its story, below the world) and not conquered; else none
 *               (→ 5). A towers step of a region made
 *               of regions descends into its first not-conquered child whose foundations stand (else the first not-conquered one) and
 *               gives that child's step. A towers step of a leaf region names one tower: the first that can be attacked now
 *               (`attackableIn`) in `training` order (trainingOf: foundation first), else among the step's missing towers and their
 *               unconquered foundations inside the region by depth, then world order (the order trainingOf uses), else the first
 *               missing target tower. 2026-12-26: in a region written as a set (`regions/rgForm.ts`) its base comes first, also when it
 *               stands outside the region, then the order of its list
 *               2026-12-26: what is closed (`closed`: a story whose person still asks, a laboratory whose towers are missing) is never the
 *               step. Instead, in this order: the way that opens it, when its next tower stands in this region; the region's next open step;
 *               the way that opens it, wherever it stands. The way: of its missing towers and their foundations the first that can be won
 *               now (`opens` says for what). A goal that is a closed story (`toOpen`) begins rule 4 with its way
 *   5 choose    2–3 not-conquered top regions (children of the world; when the world has one top region, its children), those whose
 *               foundations stand first, in world order; filled up with others to at least two. Only one candidate: no choice, its
 *               chapter step (4). The only place where the learner has to choose. A region with nothing to do now is not offered
 * </code>
 * Only closed things left that nothing here opens (they need something of another world): `waits` names the first. null only when nothing
 * at all is left.
 */

import { baseMissing, fadingIn } from './advice';
import { dayOf } from './extras';
import { storyEndingWaits, type Chapter, type ChapterStep } from './chapters';
import { LAB_STAGES } from './labStage';
import { attackableIn, leafOf, needsMet, type ModelState, type ModelWorld } from './world';

export type NextStep =
  /** 1. assigned by the teacher (class task towers). */
  | { readonly kind: 'teacher'; readonly tower: string }
  /** 2. begun, not finished. */
  | { readonly kind: 'resume'; readonly what: 'story' | 'lab' | 'path'; readonly id: string; readonly part?: string }
  /** 3. at most once a day, a short round. */
  | { readonly kind: 'fading'; readonly region: string; readonly towers: readonly string[] }
  /** 4. the next step of the current region; towers: first reachable, foundations first. `opens`: the closed story or laboratory this tower
   *  leads to; `waits`: the closed one that is left and nothing here opens (the step names no story then). */
  | { readonly kind: 'chapter'; readonly region: string; readonly step: ChapterStep; readonly tower?: string; readonly opens?: string; readonly waits?: string }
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
  /** 2026-12-26 — the stories and laboratories that cannot be begun yet, each with its towers still missing here (`nextStepInput.ts` closedOf). */
  readonly closed?: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-26 — the learner's goal is this closed story. */
  readonly toOpen?: string | null;
}

/** The LOCAL day number of a moment (for "at most once a day"; `extras.ts` dayOf is the same with an explicit offset). */
export const offerDayOf = (now: number): number => dayOf(now, -new Date(now).getTimezoneOffset());
/** The device's storage key (localStorage) of the day a fading round was last offered, per world scope. */
export const FADING_OFFER_KEY = (scope: string): string => `cg-wm-fading-offer:${scope}`;

/** These towers and what they build on, as far as it is not won yet (`inside`: only there): foundations first, then the world's order. */
function towersBelow({ world, state }: Pick<NextStepIn, 'world' | 'state'>, from: readonly string[], inside?: ReadonlySet<string>): string[] {
  const wanted = new Set<string>();
  const stack = [...from];
  while (stack.length > 0) {
    const t = stack.pop()!;
    if (wanted.has(t) || state.towers.get(t)?.conquered === true || inside?.has(t) === false) continue;
    wanted.add(t);
    for (const n of world.towers.get(t)?.needs ?? []) stack.push(n);
  }
  const order = new Map(world.order.map((id, k) => [id, k] as const));
  return [...wanted].sort((a, b) => (world.towers.get(a)?.depth ?? 0) - (world.towers.get(b)?.depth ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

/** The way that opens a closed story or laboratory: its next tower (`inside`: only when that stands there); null: nothing here opens it. */
function wayTo(i: NextStepIn, thing: string, inside?: ReadonlySet<string>): NextStep | null {
  const missing = i.closed?.get(thing) ?? [];
  const tower = missing.length === 0 ? undefined : towersBelow(i, missing).find((t) => inside?.has(t) !== false && i.world.towers.has(t) && needsMet(i.world, i.state, t));
  return tower === undefined ? null : { kind: 'chapter', region: leafOf(i.world, tower), step: { kind: 'towers', towers: missing, state: 'now' }, tower, opens: thing };
}

/** The tower a leaf region's towers step names (see the header, rule 4). */
export function chapterTower(i: Pick<NextStepIn, 'world' | 'state' | 'training'>, region: string, step: ChapterStep): string | undefined {
  const { world, state } = i;
  const r = world.regions.get(region);
  const missing = step.towers ?? [];
  if (r === undefined || missing.length === 0) return undefined;
  const base = baseMissing(world, state, region).find((t) => needsMet(world, state, t));
  if (base !== undefined) return base;
  /* The missing towers with their unconquered foundations inside the region. */
  const wanted = towersBelow(i, missing, new Set(r.towers));
  const ready = new Set(attackableIn(world, state, region));
  const trained = i.training?.(region) ?? [];
  for (const t of r.set?.order ?? trained) if (wanted.includes(t) && ready.has(t)) return t;
  return wanted.find((t) => ready.has(t)) ?? missing[0];
}

/**
 * The next step of a chapter, descending through regions made of regions (rule 4): its first step not done that can be begun; of what is
 * closed the way that opens it. null: nothing to do here now (all done, or only closed things that nothing here opens).
 */
export function chapterStepOf(i: NextStepIn, region: string, guard = 0): NextStep | null {
  const c = i.chapters.get(region);
  if (c === undefined || guard > 32) return null;
  const closed = (id: string | undefined): boolean => id !== undefined && i.closed?.has(id) === true;
  let shut: string | null = null;
  let held = false;
  for (const s of c.steps) {
    if (s.state === 'done') continue;
    const step: ChapterStep = s.state === 'now' ? s : { ...s, state: 'now' };
    /* The ending waits for everything before it (§8.1). */
    if (s.kind === 'answer' && held) break;
    if (s.kind === 'towers' && s.parts !== undefined && s.parts.length > 0) {
      const open = s.parts.filter((k) => i.chapters.get(k)?.conquered === false);
      const firm = (k: string): boolean => i.chapters.get(k)?.foundationsMissing === false;
      for (const k of [...open.filter(firm), ...open.filter((x) => !firm(x))]) { const found = chapterStepOf(i, k, guard + 1); if (found !== null) return found; }
      if (open.length === 0) return { kind: 'chapter', region, step };
      held = true;
      continue;
    }
    if (s.kind === 'towers') {
      const tower = chapterTower(i, region, step);
      /* The base of a set may stand in another region: the step names the region where it stands. */
      const at = tower === undefined || i.world.regions.get(region)?.towers.includes(tower) === true ? region : leafOf(i.world, tower);
      return { kind: 'chapter', region: at, step, ...(tower === undefined ? {} : { tower }) };
    }
    const thing = s.story ?? s.lab;
    if (thing === undefined || !closed(thing)) return { kind: 'chapter', region, step };
    /* Another laboratory of the region may be open. */
    const other = s.kind === 'lab' ? c.labs.find((l) => !closed(l)) : undefined;
    if (other !== undefined) return { kind: 'chapter', region, step: { ...step, lab: other } };
    const way = wayTo(i, thing, new Set(i.world.regions.get(region)?.towers ?? []));
    if (way !== null) return way;
    shut ??= thing;
    held = true;
  }
  return shut === null ? null : wayTo(i, shut);
}

/** The region the learner is in (rule 4): `current` if not conquered, else the deepest begun one not conquered. */
export function currentRegionOf(i: Pick<NextStepIn, 'world' | 'state' | 'chapters' | 'current'>): string | null {
  const open = (k: string) => { const c = i.chapters.get(k); return c !== undefined && c.steps.length > 0 && !c.conquered; };
  if (i.current !== undefined && i.current !== null && open(i.current)) return i.current;
  let best: string | null = null, bl = -1;
  /* Its story has asked its question: he is there, although no tower was met yet (the world's own story chooses no region). */
  const told = (k: string): boolean => k !== i.world.root && i.chapters.get(k)?.steps.some((s) => s.kind === 'question' && s.state === 'done') === true;
  for (const r of i.world.regions.values()) {
    const s = i.state.regions.get(r.key);
    if (s === undefined || (s.metTowers + s.conqueredTowers === 0 && !told(r.key)) || !open(r.key)) continue;
    if (r.level > bl) { bl = r.level; best = r.key; }
  }
  return best;
}

/** The regions offered to choose from (rule 5). */
export function choiceOf(i: NextStepIn): string[] {
  let top = i.world.regions.get(i.world.root);
  for (let g = 0; g < 32 && top !== undefined && top.children.length === 1; g += 1) top = i.world.regions.get(top.children[0]!);
  if (top === undefined) return [];
  const something = (k: string): boolean => i.closed === undefined || i.closed.size === 0 || chapterStepOf({ ...i, training: undefined }, k) !== null;
  const open = top.children.filter((k) => { const c = i.chapters.get(k); return c !== undefined && c.steps.length > 0 && !c.conquered && something(k); });
  const firm = open.filter((k) => i.chapters.get(k)!.foundationsMissing === false);
  const out = firm.slice(0, 3);
  for (const k of open) { if (out.length >= 2) break; if (!out.includes(k)) out.push(k); }
  if (out.length === 0 && top.children.length === 0) { const c = i.chapters.get(top.key); if (c !== undefined && c.steps.length > 0 && !c.conquered && something(top.key)) out.push(top.key); }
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
      const towers = fadingIn(world, state, r.key);
      if (towers.length === 0) continue;
      if (best === null || towers.length > best.towers.length || (towers.length === best.towers.length && r.level > bl)) { best = { region: r.key, towers }; bl = r.level; }
    }
    if (best !== null) return { kind: 'fading', region: best.region, towers: best.towers };
  }
  /* 4 — the way to the learner's goal while it is closed, else the current region's chapter. */
  const goal = i.toOpen === undefined || i.toOpen === null ? null : wayTo(i, i.toOpen);
  if (goal !== null) return goal;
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
  const own = chapterStepOf(i, world.root);
  if (own !== null || i.closed === undefined) return own;
  /* Only what is closed is left, and nothing here opens it: named, never offered. */
  for (const c of i.chapters.values()) {
    const s = c.conquered ? undefined : c.steps.find((x) => x.state !== 'done' && i.closed!.has(x.story ?? x.lab ?? ''));
    if (s !== undefined) return { kind: 'chapter', region: c.region, step: { kind: s.kind, state: 'now' }, waits: s.story ?? s.lab! };
  }
  return null;
}
