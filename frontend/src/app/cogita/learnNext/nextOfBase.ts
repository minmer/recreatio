/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1) — THE NEXT STEP OF A BASE WITHOUT THE MAP: "at every moment one clear next step, and
 * everything else stays free". The same functions as the map, in the same order, only nothing is drawn: the world that is shown and its
 * paths (`learnHere/towerStates.ts` baseWorldOf), its layers (`layerDataOf`: the stories of this mode, the laboratories, the class
 * sessions), its regions (`regionMapOf`, without the island the map draws them on), the world model (`learnerModel`), the chapters, and
 * `nextStepInputOf` → `nextStepOf`. So the card beside a story and the glowing thing on the map name the same step
 * (`scripts/app-next-everywhere-check.mjs`). Pure over an open base; nothing is stored.
 * <code>
 *   once per state of the base   the world, its layers and regions (`stillOf`)
 *   once per state of a learner  the model is kept current (`ModelKeeper`), the chapters and the step are read again
 *   null                         no world map, or an empty one: a base of facts keeps its own pages (`NextStepCard.tsx`)
 * </code>
 */

import type { Card } from '../cardBasics';
import { baseWorldViewOf } from '../classes/subWorld';
import { baseLang } from '../lang';
import { EPISODE_POSITION } from '../layers/layers';
import { positionFor, type FlowPosition } from '../learn';
import { baseWorldOf, type BaseWorld, type ProgressLike } from '../learnHere/towerStates';
import type { CogitaLibrary } from '../store';
import type { LandscapeOnly } from '../views';
import { labTasksIn, type LabTasks } from '../worldmap/labTasks';
import { learnerModel } from '../worldmap/learnerTowers';
import {
  chapterHomes, chaptersOf, FADING_OFFER_KEY, hasTower, labStagesFor, nextStepInputOf, nextStepOf, pathsOf, readModelSettings, trainingOf,
  type Chapter, type ModelState, type ModelWorld, type NextStep, type WorldModelSettings
} from '../worldmap/model';
import { lastPausedPath } from '../worldmap/pausedPath';
import { labRegionStates, readRegion } from '../worldmap/play/playModel';
import { regionMapOf, rgInputOf, type RgMap } from '../worldmap/regions/rgBuild';
import { readMapHints, type MapHints } from '../worldmap/regions/rgHints';
import { layersOf, storyPositionOf, type MapLayers } from '../worldmap/regions/rgLayers';
import { islandAnchors } from '../worldmap/regions/rgView';
import { layerDataOf } from '../worldmap/regions/useMapData';
import { effectiveWorldFor } from '../worldmap/wmReview';
import { outerStateIn } from '../worlds/outerNeeds';
import { goalOf, type Goal } from './goal';

/** What is read of the learner (`Learner` fits). */
export interface NextLearner extends ProgressLike {
  readonly progress: ProgressLike['progress'] & { readonly positions: ReadonlyMap<string, FlowPosition> };
}

/** What a class task asks about a tower. */
export interface TaskWorld {
  conquered(tower: string): boolean;
  cardsOf(tower: string): readonly string[];
  /** Questions to repeat there, as the map counts them (`worldmap/wmViews.ts` dueCount): only at a won tower, a group of variants once, no
   *  suspended ones (the model leaves them out), only what was answered before. */
  due(tower: string): number;
}

export interface NextOptions {
  readonly now: number;
  /** Teacher mode: the stories and paths of a lesson instead of those for learning alone. */
  readonly teaching?: boolean;
  /** The day a fading round was last offered on this device (`FADING_OFFER_KEY`). */
  readonly fadingDay?: number;
  /** Towers with an open class task (a function: asked with what the model knows, `lesson/assignments.ts` openTaskTowers). */
  readonly tasks?: ReadonlySet<string> | null | ((world: TaskWorld) => ReadonlySet<string> | null);
  /** The sub-world of a class. */
  readonly only?: LandscapeOnly | null;
}

/** What does not move with the learner. */
export interface StillBase {
  readonly at: BaseWorld;
  readonly map: RgMap;
  readonly hints: MapHints;
  readonly data: ReturnType<typeof layerDataOf>;
  readonly homes: ReadonlyMap<string, string>;
  readonly labs: readonly LabTasks[];
  readonly settings: WorldModelSettings;
  readonly core: readonly string[];
}

export interface BaseNext {
  readonly still: StillBase;
  readonly model: ModelWorld;
  readonly state: ModelState;
  readonly layers: MapLayers;
  readonly labStages: ReadonlyMap<string, number>;
  readonly chapters: ReadonlyMap<string, Chapter>;
  readonly goal: Goal | null;
  /** The path left in the middle (a section), whatever the next step is. */
  readonly path: string | null;
  readonly step: NextStep | null;
}

/** The day a fading round was last offered on this device: the note the map keeps (`regions/MapView.tsx`). */
export const fadingDayOf = (lib: CogitaLibrary): number => {
  try { return Number(window.localStorage.getItem(FADING_OFFER_KEY(`${lib.libraryId}:${baseWorldViewOf(lib) ?? ''}`)) ?? '0'); } catch { return 0; }
};

const STILL = new WeakMap<BaseWorld, StillBase>();

function stillOf(lib: CogitaLibrary, cards: readonly Card[], at: BaseWorld, teaching: boolean): StillBase {
  const had = STILL.get(at);
  if (had !== undefined) return had;
  const raw = lib.settingsEntry()?.data;
  const hints = readMapHints(raw?.mapHints);
  const data = layerDataOf(lib, at.world, at.lines, cards, hints, teaching);
  const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
  const map = regionMapOf(rgInputOf(at.world, partOf, hints));
  const settings = readModelSettings(raw).value;
  const made: StillBase = {
    at, map, hints, data, settings, labs: labTasksIn(lib),
    homes: chapterHomes({ nodes: map.nodes, leafOf: map.leafOf, hints, anchors: islandAnchors(data.layers) }),
    core: settings.ranks.core.map((r) => lib.byImportRef(r.startsWith('@') ? r.slice(1) : r, 'entity')?.id ?? r)
  };
  STILL.set(at, made);
  return made;
}

export function nextOfBase(lib: CogitaLibrary, cards: readonly Card[], learner: NextLearner | null, o: NextOptions): BaseNext | null {
  const teaching = o.teaching === true;
  const at = baseWorldOf(lib, cards, { only: o.only ?? null, mode: teaching ? 'lesson' : 'self' });
  if (at === null || at.world.places.size === 0) return null;
  const still = stillOf(lib, cards, at, teaching);
  const { map, data } = still;
  const { world, lines } = at;
  const positions = learner?.progress.positions;
  const values = learner?.progress.values ?? {};
  const { model, state } = learnerModel(lib, { world, lines, map, core: still.core }, cards, learner, effectiveWorldFor(lib, learner), o.now);
  const conquered = (id: string): boolean => state.towers.get(id)?.conquered === true;
  const layers = layersOf({
    ...data.layerInput, conquered, outer: (ref, by) => outerStateIn(state, ref, by),
    storyAt: (id) => { const ep = data.episodeIns.get(id); return ep === undefined ? undefined : storyPositionOf(ep, positionFor(positions, { id: EPISODE_POSITION(id) })); }
  });
  const labStages = labStagesFor({ labs: still.labs, position: (k) => positions?.get(k), values }).stages;
  const chapters = chaptersOf({
    world: model, conquered, outer: (ref, by) => hasTower(state, ref, by),
    stories: layers.stories.map((s) => ({ id: s.id, ...(s.question === undefined ? {} : { question: s.question }), parts: s.parts, ...(s.progress === undefined ? {} : { progress: s.progress }) })),
    labs: layers.labs.map((l) => ({ id: l.id, stage: labStages.get(l.id) ?? 0 })), home: still.homes, questionOf: (k) => map.nodes.get(k)?.question, values
  });
  const now = state.now;
  /* The order in which a region is learned (`trainingOf`), only for the regions the step asks about. */
  let own: { readonly paths: ReturnType<typeof pathsOf>; readonly fortress: ReturnType<typeof labRegionStates> | null } | null = null;
  const training = (key: string) => {
    own ??= { paths: pathsOf(model), fortress: learner === null || still.labs.length === 0 ? null : labRegionStates(model, layers.labs.map((l) => ({ id: l.id, needs: l.needs, stage: labStages.get(l.id) ?? 0 }))) };
    const r = readRegion({ world: model, state, ranks: still.settings.ranks, values, now, lang: baseLang(lib), ...(own.fortress === null ? {} : { fortress: own.fortress }) }, key);
    return r === null ? null : trainingOf(model, state, r.detail, own.paths);
  };
  const due = (id: string): number => {
    const held = state.towers.get(id)?.held;
    return !conquered(id) ? 0 : (model.towers.get(id)?.groups ?? []).filter((g, i) => (state.groups.get(g)?.due ?? Infinity) <= now && (held?.[i]?.firmUntil ?? 0) <= now).length;
  };
  const goal = goalOf(lib.libraryId, positions);
  const path = lastPausedPath({ lines, flows: at.input.flows, positions, won: conquered });
  const step = nextStepOf(nextStepInputOf({
    mdl: { world: model, state, now, training }, chapters, stories: layers.stories, labs: layers.labs, labStages, path,
    tasks: typeof o.tasks === 'function' ? o.tasks({ conquered, due, cardsOf: (id) => world.places.get(id)?.cards ?? [] }) : o.tasks ?? null, fadingDay: o.fadingDay ?? 0, goal, at: null
  }));
  return { still, model, state, layers, labStages, chapters, goal, path, step };
}
