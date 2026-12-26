/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1, §D2) — WHAT THE NEXT STEP IS TOLD, in one place. The map (`regions/MapView.tsx`) and every
 * place without the map (`learnNext/nextOfBase.ts`) build the input of `nextStepOf` here, so both name the same step. Pure.
 * <code>
 *   goal      what the learner chose for themselves: a region is the current one; a tower makes its (deepest) region the current one; a story
 *             comes first among the begun ones, also when it is not begun — until it is finished. No new rule: `nextStep.ts` stays as it is
 *   at        the region the learner is in on the map: it wins over the goal while its chapter is open. What is conquered never holds
 *             anybody: then the goal counts, then the rule (the deepest begun region)
 *   closed    (2026-12-26) a story whose person still asks (`person.ts` storyTalk, the same as her lock on the map), a laboratory whose towers
 *             are missing and of which nothing is built yet: never the step; its missing towers lead to it. A closed story that is the goal
 *             is no begun story: its way begins rule 4, unless the learner is in a region that is still open
 *   path      the path left in the middle (`../pausedPath.ts`); it comes after a begun story and before a laboratory
 * </code>
 */

import { challengeWorldOf } from './challenge';
import type { Chapter } from './chapters';
import { offerDayOf, type NextStepIn } from './nextStep';
import { knownAt } from './evidence';
import { groupsOfRef, personNeedsOf, storyTalk, widestOf } from './person';
import type { ModelState, ModelWorld } from './world';

export type GoalKind = 'region' | 'tower' | 'story';
export interface Goal { readonly kind: GoalKind; readonly id: string }

/** What is read of the world model (`WorldModel` fits once it has its world and state). */
export interface NextModel {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly now: number;
  training(region: string): { readonly towers: readonly string[] } | null;
}

/** What is read of a story (`regions/rgLayers.ts` StoryLayer) … */
export interface NextStory {
  readonly id: string;
  readonly progress?: { readonly partsDone: number; readonly done: boolean; readonly at?: string; readonly when?: number };
  readonly required?: readonly string[];
  readonly needRefs?: readonly string[];
  readonly outer?: readonly { readonly ref: string }[];
}
/** … and of a laboratory (LabLayer). Absent: it is open. */
export interface NextLab { readonly id: string; readonly open?: boolean; readonly missingTowers?: readonly string[] }

export interface NextStepSources {
  readonly mdl: NextModel;
  readonly chapters: ReadonlyMap<string, Chapter>;
  /** The stories with the learner's place in them and what they need (`layersOf` … stories). */
  readonly stories: readonly NextStory[];
  /** The laboratories, with what they miss (`layersOf` … labs). */
  readonly labs: readonly NextLab[];
  readonly labStages?: ReadonlyMap<string, number> | null;
  readonly path?: string | null;
  readonly tasks?: ReadonlySet<string> | null;
  /** The day a fading round was last offered on this device (`FADING_OFFER_KEY`; 0: never). */
  readonly fadingDay: number;
  readonly goal?: Goal | null;
  readonly at?: string | null;
}

/** The region a goal stands for (a story: none). */
export function goalRegion(world: ModelWorld, goal: Goal | null | undefined): string | null {
  if (goal == null || goal.kind === 'story') return null;
  if (goal.kind === 'region') return world.regions.has(goal.id) ? goal.id : null;
  const path = world.towers.get(goal.id)?.path;
  return path === undefined ? null : path[path.length - 1] ?? null;
}

/**
 * 2026-12-26 — nothing warns but what was answered TODAY: after a mistake a tower is held only for a short time and warns from the moment it is
 * won (`towers.ts`); a round right after the victory would ask the same question again instead of leading on. Tomorrow it is offered.
 */
function onlyFresh({ world, state, now }: NextModel): boolean {
  const today = offerDayOf(now);
  const fresh = (id: string): boolean => (world.towers.get(id)?.groups ?? []).some((g) => { const at = state.groups.get(g)?.lastAt ?? 0; return at > 0 && offerDayOf(at) === today; });
  for (const t of state.towers.values()) if (t.warns && !fresh(t.id)) return false;
  return true;
}

/** What cannot be begun yet, each with the towers here that are still missing (none: it needs something of another world, or single questions). */
export function closedOf({ mdl, stories, labs, labStages }: Pick<NextStepSources, 'mdl' | 'stories' | 'labs' | 'labStages'>): ReadonlyMap<string, readonly string[]> {
  const { world, state } = mdl;
  const cw = challengeWorldOf(world);
  const out = new Map<string, readonly string[]>();
  for (const s of stories) {
    const p = s.progress;
    const outer = (s.outer ?? []).map((x) => x.ref);
    const needs = personNeedsOf(s.needRefs === undefined ? undefined : [...s.needRefs, ...outer], s.required ?? [], (id) => world.towers.has(id), outer);
    const talk = storyTalk(cw, state, needs, { begun: p !== undefined && (p.partsDone > 0 || p.done || p.at !== undefined) });
    if (needs === null || talk.talk !== 'lock') continue;
    /* The towers of what she still asks: of her needed towers, and of her single questions. */
    const unknown = (g: string): boolean => !knownAt(state.groups.get(g), state.now);
    const towers = [...needs.towers.filter((id) => widestOf(cw, id).some(unknown)), ...needs.questions.flatMap((q) => groupsOfRef(world, q)).filter(unknown).flatMap((g) => world.groups.get(g)?.towers ?? [])];
    out.set(s.id, [...new Set(towers)].filter((id) => state.towers.get(id)?.conquered !== true));
  }
  for (const l of labs) if (l.open === false && (labStages?.get(l.id) ?? 0) === 0) out.set(l.id, l.missingTowers ?? []);
  return out;
}

export function nextStepInputOf(i: NextStepSources): NextStepIn {
  const { mdl, chapters } = i;
  const open = (k: string | null | undefined): k is string => { const c = k == null ? undefined : chapters.get(k); return c !== undefined && c.steps.length > 0 && !c.conquered; };
  const region = goalRegion(mdl.world, i.goal);
  const closed = closedOf(i);
  /* The story left last goes on first. */
  const begun = i.stories.filter((s) => s.progress !== undefined && !s.progress.done && s.progress.partsDone > 0).sort((a, b) => (b.progress!.when ?? 0) - (a.progress!.when ?? 0));
  const goal = i.goal?.kind === 'story' ? i.stories.find((s) => s.id === i.goal!.id && s.progress?.done !== true) : undefined;
  const wanted = goal !== undefined && closed.has(goal.id) ? undefined : goal;
  const told = wanted === undefined ? begun : [wanted, ...begun.filter((s) => s.id !== wanted.id)];
  return {
    world: mdl.world, state: mdl.state, now: mdl.now, chapters, tasks: i.tasks ?? null,
    begun: {
      stories: told.map((s) => ({ id: s.id, ...(s.progress?.at === undefined ? {} : { part: s.progress.at }) })),
      labs: i.labs.map((l) => ({ id: l.id, stage: i.labStages?.get(l.id) ?? 0 })), path: i.path ?? null
    },
    fadingOffered: i.fadingDay === offerDayOf(mdl.now) || onlyFresh(mdl), current: open(i.at) ? i.at : open(region) ? region : i.at ?? null,
    training: (k) => mdl.training(k)?.towers ?? [], closed, toOpen: goal !== undefined && wanted === undefined && !open(i.at) ? goal.id : null
  };
}
