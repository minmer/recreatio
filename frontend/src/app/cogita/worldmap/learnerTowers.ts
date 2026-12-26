/**
 * 2026-12-26 — A LEARNER'S TOWERS WITHOUT THE MAP: the same world model, the same rule (`model/`), for every place that asks "is this
 * tower won?" while no map is open — the reviews of a base and their reminder (`wmReview.ts`), the next tower for the Library
 * (`learnHere/towerStates.ts`), the taught tasks of a laboratory (`workspace/teachLib.ts`).
 * Before, most of them counted stored runs of their own: a second truth beside the map.
 * <code>
 *   world    a world that was read (`readWorld`) with its lines; its model is kept as long as cards, rules and suspended cards stay
 *   state    one `ModelKeeper` per learner and world: new answers are applied, time only moves what changes by it
 * </code>
 * No regions unless the caller gives them (`ReadWorld.map`: the next step outside the map, `learnNext/nextOfBase.ts`): they do not change
 * a tower. Nothing is stored here: the day of the change is written by the map (`useWorldModel`); until then it is the moment this
 * learner was first asked about.
 */

import type { Card } from '../cardBasics';
import type { Spacing } from '../knowness';
import type { CogitaLibrary } from '../store';
import { buildModelWorld, classOnlyCards, keptMarks, modelInputOf, rulesOf, spacingBefore, spacingSign, withMarks, type ModelState, type ModelWorld } from './model';
import { learnerOptions, ModelKeeper, type AnswerLike, type Beside } from './play/playModel';
import { winLevelOf, type EffectiveWorld, type RunRecord } from './wmRuns';
import type { RgMap } from './regions/rgBuild';
import type { Lines, World } from './wmTypes';

/** What is read of the learner (`Learner` fits; what is missing counts as nothing). */
export interface TowerLearner {
  readonly progress: {
    readonly answers?: ReadonlyMap<string, AnswerLike>; readonly values?: Readonly<Record<string, number>>;
    readonly suspended?: ReadonlySet<string>; readonly runs?: ReadonlyMap<string, RunRecord>;
  };
  readonly spacing?: Spacing;
  /** 2026-12-26 — what other worlds say about them here (`worlds/beside.ts`); absent: nothing. */
  readonly beside?: Beside | null;
}

export interface ReadWorld {
  readonly world: World;
  readonly lines: Lines;
  /** 2026-12-26 — the regions of this world (`regionMapOf`) and the towers the author calls central, when the caller needs them, too. */
  readonly map?: RgMap | null;
  readonly core?: readonly string[];
}

/** Kept by its regions when there are any, else by its world: the same world is read with and without them. */
const MODELS = new WeakMap<World | RgMap, { readonly cards: readonly Card[]; readonly lines: Lines; readonly sig: string; readonly model: ModelWorld }>();

function modelOf(at: ReadWorld, cards: readonly Card[], eff: Pick<EffectiveWorld, 'levels' | 'rules' | 'knownShare' | 'openAt'>, suspended: ReadonlySet<string> | undefined): ModelWorld {
  const sig = JSON.stringify([eff.levels, eff.rules, eff.knownShare, eff.openAt, [...(suspended ?? [])].sort(), at.core ?? []]);
  const kept = at.map ?? at.world;
  const had = MODELS.get(kept);
  if (had !== undefined && had.cards === cards && had.lines === at.lines && had.sig === sig) return had.model;
  const model = buildModelWorld(modelInputOf({
    world: at.world, lines: at.lines, cards, map: at.map ?? null, ...(at.core === undefined ? {} : { core: at.core }), rules: rulesOf(eff), win: winLevelOf(eff),
    ...(suspended === undefined || suspended.size === 0 ? {} : { suspended: (k: string) => suspended.has(k) })
  }));
  MODELS.set(kept, { cards, lines: at.lines, sig, model });
  return model;
}

const OPENED = new WeakMap<object, number>();
/** The marks of a changed spacing, computed once per learner and model (not stored here). */
const HELD = new WeakMap<object, { readonly model: ModelWorld; readonly as: string; readonly marks: Readonly<Record<string, number>> }>();
const KEEPERS = new WeakMap<ModelWorld, WeakMap<object, { readonly sig: string; readonly keeper: ModelKeeper }>>();
const NO_ANSWERS: ReadonlyMap<string, AnswerLike> = new Map();
/** Somebody who has not learned anything yet (one object, so his empty state is kept, too). */
const NOBODY: TowerLearner = { progress: {} };

/** The towers of `at` for this learner now (`null`: for somebody who begins). */
export const learnerTowers = (
  lib: Pick<CogitaLibrary, 'docs'>, at: ReadWorld, cards: readonly Card[], learner: TowerLearner | null,
  eff: Pick<EffectiveWorld, 'levels' | 'rules' | 'knownShare' | 'openAt'>, now: number
): ModelState => learnerModel(lib, at, cards, learner, eff, now).state;

/** 2026-12-26 — the same with the model it was read from (its regions, when `at.map` is given). */
export function learnerModel(
  lib: Pick<CogitaLibrary, 'docs'>, at: ReadWorld, cards: readonly Card[], learner: TowerLearner | null,
  eff: Pick<EffectiveWorld, 'levels' | 'rules' | 'knownShare' | 'openAt'>, now: number
): { readonly model: ModelWorld; readonly state: ModelState } {
  const who = learner ?? NOBODY;
  const { progress } = who;
  const beside = who.beside ?? undefined;
  const model = modelOf(at, cards, eff, progress.suspended);
  let opened = OPENED.get(who);
  if (opened === undefined) { opened = now; OPENED.set(who, opened); }
  const own = learnerOptions({
    values: progress.values, opened, ...(beside?.proven === undefined ? {} : { proven: beside.proven, answers: progress.answers ?? NO_ANSWERS }), setting: { levels: eff.levels, rules: eff.rules, openAt: eff.openAt },
    ...(progress.runs === undefined ? {} : { runs: progress.runs.values() }), ...(who.spacing === undefined ? {} : { spacing: who.spacing })
  });
  const sessions = lib.docs('classsession').map((d) => d.id);
  const sig = JSON.stringify([own.since, own.guardians, own.spacing?.first ?? 0, own.spacing?.growth ?? 0, [...(own.credits ?? [])], sessions]);
  let by = KEEPERS.get(model);
  if (by === undefined) { by = new WeakMap(); KEEPERS.set(model, by); }
  let kept = by.get(who);
  if (kept === undefined || kept.sig !== sig) {
    const votes = new Set(sessions);
    const classOnly = classOnlyCards(at.world);
    kept = { sig, keeper: new ModelKeeper(model, { isVote: (via) => votes.has(via), classOnly: (card) => classOnly.has(card), ...own }) };
    by.set(who, kept);
  }
  /* 2026-12-26 — another spacing than the one stored: what was won until now holds a day (`model/marks.ts`); only the map stores it. */
  const was = own.spacing === undefined ? null : spacingBefore(progress.values, own.spacing);
  let gave = own.gave;
  if (was !== null) {
    const as = `${sig}|${spacingSign(was)}`;
    let held = HELD.get(who);
    if (held === undefined || held.model !== model || held.as !== as) {
      const votes = new Set(sessions), classOnly = classOnlyCards(at.world);
      held = { model, as, marks: keptMarks(model, progress.answers?.values() ?? [], now, { isVote: (via) => votes.has(via), classOnly: (card) => classOnly.has(card), ...own, ...(beside?.proven === undefined ? {} : { proven: beside.proven }) }, was) };
      HELD.set(who, held);
    }
    gave = withMarks(own.gave, held.marks);
  }
  return { model, state: kept.keeper.sync(progress.answers ?? NO_ANSWERS, now, gave, beside) };
}
