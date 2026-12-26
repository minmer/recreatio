/**
 * 2026-12-24 — A REGION IS A CHAPTER (documentation/world-map/MAP-USE-ORDER.md §6, §8.1). Pure: no React, no texts.
 * <code>
 *   steps      every region of every level (ROOT included: the whole world) has the same steps, always in this order, only the ones
 *              that exist:  question (the first part of its story) → towers (prove what the answer needs) → lab (one laboratory of
 *              the region at stage 10) → answer (the last part of its story)
 *              no story: no question / answer · no laboratory: no lab step · a story with one part (or none: a flow episode) counts
 *              as the question only · towers alone are a complete chapter · nothing at all: steps [] (never conquered, the UI shows nothing)
 *   done       question: partsDone ≥ 1 (or the story done; a story without parts — on a flow, its `partsDone` are steps — only when it is
 *              done) · answer: the story done · lab: one of the chapter's labs at stage ≥ 10
 *              (LAB_STAGES) · towers of a region whose parts are towers: all its `core` towers conquered — when the region has no core
 *              (small regions: no tower has enough dependants inside, `world.ts` coreOf), its TOPS: the towers no other tower of the
 *              region builds on. Chosen because they are what the region leads up to: conquering them proves the region's end, and
 *              the set is never empty while the region has towers. Rejected: "all its towers" — a chapter of fifty towers would never
 *              end while one side tower fades
 *              towers of a region made of regions: every child region `conquered` (the same rule, recursively); children with no
 *              steps at all are left out. Its own story and laboratory add their steps as on every level
 *   state      done steps 'done', the first not-done 'now', the others 'later'
 *   conquered  all existing steps done now, OR stored before (learner value CHAPTER_KEY(region) > 0, written additively by
 *              `chapterWrites`, like the held ranks) — never taken back: fading changes only the colour of towers
 *   fresh      done now and not stored yet: the moment of conquest (the UI shows the three things once, then stores the write)
 *   grouping   `chapterHomes`: the hub rule (`rgHubs.ts` hubPlanOf / defaultHub) on ALL things, laboratories included — only to know
 *              which chapter a thing belongs to; laboratories keep standing where `rgPlace.ts` puts them. `regions[].hub.things`
 *              wins (listing order kept: the Map's insertion order is the order of the chapter's stories); a thing pinned with `at`
 *              belongs to the deepest region of that tower; the world hub (WORLD_HUB) is the chapter of the world (ROOT)
 *   story      the chapter's story is the FIRST story whose home is the region, in the order of `home` (hub listing, then by id);
 *              other stories there are just stories (no steps, never waiting)
 *   question   `mapHints.regions[].question` (questionOf), else the chapter story's question (`mapHints.stories[].question`), else
 *              none — never invented
 *   8.1        `storyEndingWaits`: the only thing in the world that waits — the last part of a chapter's story (≥ 2 parts) opens
 *              when the towers and lab steps of its region are done
 * </code>
 * Stored (learner values, numbers): `~chapter.<region>` = the moment the chapter was first conquered (ms since 1970, at least 1).
 */

import { defaultHub, hubPlanOf, WORLD_HUB, type HubAnchor } from '../regions/rgHubs';
import type { MapHints } from '../regions/rgHints';
import { LAB_STAGES } from './labStage';
import { ROOT, type ModelWorld } from './world';

export type StepKind = 'question' | 'towers' | 'lab' | 'answer';
export type StepState = 'done' | 'now' | 'later';

export interface ChapterStep {
  readonly kind: StepKind;
  readonly state: StepState;
  /** question / answer: the story id. */
  readonly story?: string;
  /** question: its first part id; answer: its last part id. */
  readonly part?: string;
  /** lab step: the lab id (the one nearest to stage 10, ties: the first). */
  readonly lab?: string;
  /** towers step of a region whose parts are towers: the target towers still missing (core, else the tops). */
  readonly towers?: readonly string[];
  /** towers step of a region made of regions: its child regions not conquered yet. */
  readonly parts?: readonly string[];
}

export interface Chapter {
  /** A region key of ModelWorld (ROOT included: the whole world). */
  readonly region: string;
  /** Only the existing steps, always in the order question, towers, lab, answer. */
  readonly steps: readonly ChapterStep[];
  /** All existing steps done now (false without steps). */
  readonly done: boolean;
  /** Done now OR stored as conquered before (never taken back). */
  readonly conquered: boolean;
  /** Done now and NOT stored yet: the moment of conquest. */
  readonly fresh: boolean;
  /** mapHints question, else the chapter story's question, else absent (never invented). */
  readonly question?: string;
  /** The story forming this chapter. */
  readonly story?: string;
  /** Labs belonging to this chapter (by the hub rule), in the order of `home`. */
  readonly labs: readonly string[];
  /** Some tower of the region needs a tower OUTSIDE the region that is not conquered (the region is drawn paler; never locked). */
  readonly foundationsMissing: boolean;
  /** The target towers of the towers step (core, else the tops; empty for a region made of regions). */
  readonly targets: readonly string[];
}

export interface ChapterStoryIn {
  readonly id: string;
  readonly question?: string;
  readonly parts: readonly { readonly id: string }[];
  readonly progress?: { readonly partsDone: number; readonly partsTotal: number; readonly done: boolean };
}

export interface ChaptersIn {
  /** Regions with parent / children / towers / core. */
  readonly world: ModelWorld;
  readonly conquered: (tower: string) => boolean;
  /** 2026-12-26 — does this learner have what a tower needs in another world ("@@…", `world.ts` hasTower)? Absent: it holds nobody up. */
  readonly outer?: (ref: string, by: string) => boolean;
  readonly stories: readonly ChapterStoryIn[];
  readonly labs: readonly { readonly id: string; readonly stage: number }[];
  /** Thing id → region key it belongs to (the hub rule; WORLD_HUB '~start' maps to ROOT); computed by `chapterHomes`. */
  readonly home: ReadonlyMap<string, string>;
  /** mapHints regions[].question per region key (`RgRegion.question`). */
  readonly questionOf?: (region: string) => string | undefined;
  /** Learner values (stored conquests). */
  readonly values?: Readonly<Record<string, number>>;
}

export const CHAPTER_PREFIX = '~chapter.';
/** The learner value of a conquered chapter: the moment it was first conquered (ms). */
export const CHAPTER_KEY = (region: string): string => `${CHAPTER_PREFIX}${region}`;

const storedConquest = (values: Readonly<Record<string, number>> | undefined, region: string): boolean => {
  const v = values?.[CHAPTER_KEY(region)];
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
};

/** The towers the towers step of a leaf region asks for: its core, else the towers nothing else in the region builds on. */
export function chapterTargets(world: ModelWorld, region: string): string[] {
  const r = world.regions.get(region);
  if (r === undefined || r.towers.length === 0) return [];
  if (r.core.length > 0) return r.core.slice();
  const inside = new Set(r.towers);
  return r.towers.filter((id) => !(world.towers.get(id)?.builds ?? []).some((b) => inside.has(b) && b !== id));
}

/** Some tower of the region needs a tower outside it (2026-12-26: also in another world, `outer`) that is not conquered. */
export function foundationsMissingIn(world: ModelWorld, region: string, conquered: (tower: string) => boolean, outer?: (ref: string, by: string) => boolean): boolean {
  const r = world.regions.get(region);
  if (r === undefined || region === world.root) return false;
  const inside = new Set(r.towers);
  return r.towers.some((id) => { const t = world.towers.get(id); return t !== undefined && (t.needs.some((n) => !inside.has(n) && !conquered(n)) || (outer !== undefined && (t.outer ?? []).some((n) => !outer(n, id)))); });
}

export function chaptersOf(i: ChaptersIn): ReadonlyMap<string, Chapter> {
  const { world } = i;
  const storyById = new Map(i.stories.map((s) => [s.id, s] as const));
  const stageOf = new Map(i.labs.map((l) => [l.id, l.stage] as const));
  /* Per region: its stories and labs in the order of `home`. */
  const storiesAt = new Map<string, string[]>();
  const labsAt = new Map<string, string[]>();
  for (const [id, h] of i.home) {
    const region = h === WORLD_HUB ? ROOT : h;
    if (!world.regions.has(region)) continue;
    if (storyById.has(id)) { const l = storiesAt.get(region) ?? []; l.push(id); storiesAt.set(region, l); }
    else if (stageOf.has(id)) { const l = labsAt.get(region) ?? []; l.push(id); labsAt.set(region, l); }
  }
  const out = new Map<string, Chapter>();
  const build = (key: string, guard: number): Chapter => {
    const had = out.get(key);
    if (had !== undefined) return had;
    const r = world.regions.get(key)!;
    type Raw = { kind: StepKind; done: boolean; story?: string; part?: string; lab?: string; towers?: readonly string[]; parts?: readonly string[] };
    const raw: Raw[] = [];
    const storyId = (storiesAt.get(key) ?? [])[0];
    const story = storyId === undefined ? undefined : storyById.get(storyId);
    const p = story?.progress;
    if (story !== undefined) {
      const first = story.parts[0]?.id;
      raw.push({ kind: 'question', done: p !== undefined && (p.done || (story.parts.length > 0 && p.partsDone >= 1)), story: story.id, ...(first === undefined ? {} : { part: first }) });
    }
    let targets: string[] = [];
    const kids = guard < 32 ? r.children.filter((c) => world.regions.has(c)).map((c) => build(c, guard + 1)).filter((c) => c.steps.length > 0) : [];
    if (kids.length > 0) {
      const missing = kids.filter((c) => !c.conquered).map((c) => c.region);
      raw.push({ kind: 'towers', done: missing.length === 0, parts: missing });
    } else if (r.children.length === 0 && r.towers.length > 0) {
      targets = chapterTargets(world, key);
      const missing = targets.filter((t) => !i.conquered(t));
      raw.push({ kind: 'towers', done: missing.length === 0, towers: missing });
    }
    const labs = labsAt.get(key) ?? [];
    if (labs.length > 0) {
      let best = labs[0]!, bs = -1;
      for (const l of labs) { const s = stageOf.get(l) ?? 0; if (s > bs) { bs = s; best = l; } }
      raw.push({ kind: 'lab', done: bs >= LAB_STAGES, lab: best });
    }
    if (story !== undefined && story.parts.length >= 2) raw.push({ kind: 'answer', done: p?.done === true, story: story.id, part: story.parts[story.parts.length - 1]!.id });
    let nowGiven = false;
    const steps: ChapterStep[] = raw.map(({ done, ...rest }) => {
      const state: StepState = done ? 'done' : nowGiven ? 'later' : 'now';
      if (!done) nowGiven = true;
      return { ...rest, state };
    });
    const done = steps.length > 0 && steps.every((s) => s.state === 'done');
    const stored = storedConquest(i.values, key);
    const question = i.questionOf?.(key) ?? story?.question;
    const c: Chapter = {
      region: key, steps, done, conquered: steps.length > 0 && (done || stored), fresh: done && !stored,
      ...(question === undefined || question.trim() === '' ? {} : { question }), ...(story === undefined ? {} : { story: story.id }),
      labs, foundationsMissing: foundationsMissingIn(world, key, i.conquered, i.outer), targets
    };
    out.set(key, c);
    return c;
  };
  for (const key of world.regions.keys()) build(key, 0);
  return out;
}

/**
 * The hub rule for grouping, labs INCLUDED (rgHubs.hubPlanOf / defaultHub on all anchors), WORLD_HUB → ROOT; `regions[].hub.things`
 * still wins (its listing order first). A pinned thing (`at`) belongs to the deepest region of its tower. Labs stay where they stand
 * on the map — this is only grouping.
 */
export function chapterHomes(input: { readonly nodes: ReadonlyMap<string, { readonly parent: string | null }>; readonly leafOf: ReadonlyMap<string, string>; readonly hints: MapHints; readonly anchors: readonly HubAnchor[] }): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const put = (id: string, hub: string) => { if (!out.has(id)) out.set(id, hub === WORLD_HUB || !input.nodes.has(hub) ? ROOT : hub); };
  if (input.nodes.size === 0) { for (const a of input.anchors) put(a.id, ROOT); return out; }
  const plan = hubPlanOf({ nodes: input.nodes, leafOf: input.leafOf, hints: input.hints, anchors: input.anchors });
  /* The explicit hub listings first, in their order (hubPlanOf's `of` is filled walking the hints, then by id). */
  for (const [id, hub] of plan.of) put(id, hub);
  for (const a of [...input.anchors].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))) {
    if (out.has(a.id)) continue;
    const at = a.at === undefined ? undefined : input.leafOf.get(a.at);
    put(a.id, at ?? defaultHub(input, a));
  }
  return out;
}

/** Additive writes for newly conquered chapters (`~chapter.<region>` = `now`, ms, at least 1); never removes or lowers a value. */
export function chapterWrites(chapters: ReadonlyMap<string, Chapter>, values: Readonly<Record<string, number>> | undefined, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  const at = Math.max(1, Number.isFinite(now) ? Math.floor(now) : 1);
  for (const c of chapters.values()) if (c.done && !storedConquest(values, c.region)) out[CHAPTER_KEY(c.region)] = at;
  return out;
}

/**
 * 8.1 — THE ONE RULE THAT MAKES SOMETHING WAIT: the last part of a chapter's story (a story with ≥ 2 parts) waits until the towers
 * and lab steps of its region are done. What it waits for: the towers still missing (leaf), the child regions not conquered (a region
 * of regions), the lab to finish (null: the lab step is done or absent). null: it does not wait (not the chapter's story, one part,
 * the answer already reached, the chapter conquered, or nothing missing).
 */
export function storyEndingWaits(chapter: Chapter | undefined, story: string): { readonly towers: readonly string[]; readonly parts: readonly string[]; readonly lab: string | null } | null {
  if (chapter === undefined || chapter.story !== story || chapter.conquered) return null;
  const answer = chapter.steps.find((s) => s.kind === 'answer');
  if (answer === undefined || answer.state === 'done') return null;
  const towers = chapter.steps.find((s) => s.kind === 'towers');
  const lab = chapter.steps.find((s) => s.kind === 'lab');
  const towersOpen = towers !== undefined && towers.state !== 'done';
  const labOpen = lab !== undefined && lab.state !== 'done';
  if (!towersOpen && !labOpen) return null;
  return { towers: towersOpen ? towers.towers ?? [] : [], parts: towersOpen ? towers.parts ?? [] : [], lab: labOpen ? lab.lab ?? null : null };
}
