/**
 * 2026-12-25 — WHAT THE MAP KNOWS OF THE TOWERS, WITHOUT THE MAP (Cogita package 4, joint 9). The same steps as the world screen,
 * with the same functions, only without drawing: the base's world view (`baseWorldViewOf`), the whole world (`worldInputOf` →
 * `readWorld`), the world that is shown (`shownInputOf`: a sub-world, the loaded parts), its paths for learning alone (`linesOf`,
 * mode `self`) and the learner's towers in it (`learnerTowers`: the world model as `useWorldModel` builds it for the map — votes,
 * class-only cards, the day of the change, credits, the marks of won challenges). Nothing is stored. Pure over an open base —
 * `scripts/app-learn-here-check.mjs`.
 */

import type { Card } from '../cardBasics';
import { baseWorldViewOf } from '../classes/subWorld';
import type { PlayMode } from '../modes';
import { cogitaPath } from '../parts';
import { towerHash } from '../pointsHere/towerAddress';
import type { CogitaLibrary } from '../store';
import { readView, type LandscapeOnly } from '../views';
import { scopeOf } from '../worldScope';
import { linesOnce, shownInputOf, worldOnce } from '../worldmap/mapCore';
import { learnerTowers, type TowerLearner } from '../worldmap/learnerTowers';
import type { TowerState } from '../worldmap/model';
import type { AnswerLike } from '../worldmap/play/playModel';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import type { RunRecord } from '../worldmap/wmRuns';
import { effectiveWorldFor } from '../worldmap/wmReview';
import type { Lines, World, WorldInput } from '../worldmap/wmTypes';
import { pickTower, type NextTower } from './nextTower';

/** What is read of the learner (`Learner` fits). */
export interface ProgressLike extends TowerLearner {
  readonly progress: {
    readonly answers: ReadonlyMap<string, AnswerLike>; readonly values: Readonly<Record<string, number>>;
    readonly suspended: ReadonlySet<string>; readonly runs: ReadonlyMap<string, RunRecord>;
  };
  readonly holder?: { readonly kind: string };
}

export interface TowerStates {
  /** The world that is shown (its towers are `world.places`). */
  readonly world: World;
  /** The view the map opens with (the base's world map). */
  readonly view: string;
  readonly state: (id: string) => TowerState | undefined;
  /** An entry id (any case), a merged one, or a lasting name `@…` → the tower it is in this world; null: no tower here. */
  readonly towerOf: (ref: string) => string | null;
  readonly label: (id: string) => string;
}

/** The world of a base as the map shows it, read once per state of the base and its cards. */
export interface BaseWorld {
  /** The view the map opens with. */
  readonly view: string;
  readonly input: WorldInput;
  readonly world: World;
  readonly lines: Lines;
}

interface KeptWorld { readonly key: string; readonly inside: ReadonlySet<string> | null; readonly made: BaseWorld | null }
const WORLDS = new WeakMap<readonly Card[], KeptWorld[]>();

/** 2026-12-26 — also for the next step outside the map (`learnNext/nextOfBase.ts`). `only`: the sub-world of a class instead of the
 *  view's; `mode`: the paths of a lesson instead of those for learning alone (teacher mode). */
export function baseWorldOf(lib: CogitaLibrary, cards: readonly Card[], o: { readonly only?: LandscapeOnly | null; readonly mode?: PlayMode } = {}): BaseWorld | null {
  const only = o.only ?? null;
  const mode = o.mode ?? 'self';
  const inside = scopeOf(lib)?.inside ?? null;
  const key = JSON.stringify([lib.libraryId, lib.revision, only, mode]);
  const list = WORLDS.get(cards) ?? [];
  const had = list.find((x) => x.key === key && x.inside === inside);
  if (had !== undefined) return had.made;
  const made = readBaseWorld(lib, cards, only, mode, inside);
  WORLDS.set(cards, [{ key, inside, made }, ...list].slice(0, 3));
  return made;
}

function readBaseWorld(lib: CogitaLibrary, cards: readonly Card[], only: LandscapeOnly | null, mode: PlayMode, inside: ReadonlySet<string> | null): BaseWorld | null {
  const viewId = baseWorldViewOf(lib);
  const doc = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  if (viewId === null || doc === undefined) return null;
  const view = readView(doc.data);
  if (view.landscape?.style !== 'world') return null;
  const input = worldInputOf(lib, cards, { placeKinds: placeKindsOf(view) });
  const full = { input, world: worldOnce(input) };
  const shown = shownInputOf(full, only ?? view.landscape?.only ?? null, inside);
  const world = shown === full.input ? full.world : worldOnce(shown);
  const lines = linesOnce(world, shown, mode);
  return { view: viewId, input: shown, world, lines };
}

/** The world the map shows for a learner of this base, and the state of each tower in it — `null`: the base has no world map. */
export function towerStatesOf(lib: CogitaLibrary, cards: readonly Card[], learner: ProgressLike | null, now: number): TowerStates | null {
  const at = baseWorldOf(lib, cards);
  if (at === null) return null;
  const { world, lines } = at;
  const eff = effectiveWorldFor(lib, learner);
  const byRef = (r: string): string | null => lib.byImportRef(r.startsWith('@') ? r.slice(1) : r, 'entity')?.id ?? null;
  const st = learnerTowers(lib, { world, lines }, cards, learner, eff, now);
  const lower = new Map([...world.places.keys()].map((k) => [k.toLowerCase(), k] as const));
  const merged = new Map([...lib.merges()].map(([from, to]) => [from.toLowerCase(), to] as const));
  const towerOf = (ref: string): string | null => {
    let r = ref.trim();
    if (r === '' || r.startsWith('@@')) return null;
    if (r.startsWith('@')) { const named = byRef(r); if (named === null) return null; r = named; }
    /* a merged entry leads to the one that stayed (a few steps at most) */
    for (let i = 0; i < 4; i += 1) {
      const hit = lower.get(r.toLowerCase());
      if (hit !== undefined) return hit;
      const next = merged.get(r.toLowerCase());
      if (next === undefined) break;
      r = next;
    }
    return null;
  };
  return { world, view: at.view, state: (t) => st.towers.get(t), towerOf, label: (t) => world.places.get(t)?.label ?? t };
}

/** Joint 9 in an open base: the one next tower of `given` (entry ids, in their order) — `null`: no world map, or none is a tower of it. */
export function nextTowerIn(lib: CogitaLibrary, cards: readonly Card[], learner: ProgressLike | null, given: readonly string[], now: number): NextTower | null {
  const ts = towerStatesOf(lib, cards, learner, now);
  if (ts === null) return null;
  const pick = pickTower(given.map(ts.towerOf).filter((x): x is string => x !== null), ts.state, now);
  if (pick === null) return null;
  const href = (...tail: readonly string[]) => cogitaPath(lib.libraryId, ...tail);
  return { ...pick, address: towerHash(href, pick.id, null, null), title: ts.label(pick.id), base: lib.libraryId };
}
