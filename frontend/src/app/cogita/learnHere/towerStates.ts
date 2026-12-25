/**
 * 2026-12-25 — WHAT THE MAP KNOWS OF THE TOWERS, WITHOUT THE MAP (Cogita package 4, joint 9). The same steps as the world screen,
 * with the same functions, only without drawing: the base's world view (`baseWorldViewOf`), the whole world (`worldInputOf` →
 * `readWorld`), the world that is shown (`shownInputOf`: a sub-world, the loaded parts), its paths for learning alone (`linesOf`,
 * mode `self`), the world model (`modelInputOf` → `buildModelWorld`) and the learner's state in it (`ModelKeeper`, as `useWorldModel`
 * builds it for the map: votes, class-only cards, the cut-over to the guardian rules, the marks of won challenges). No regions: they
 * do not change a tower. Nothing is stored. Pure over an open base — `scripts/app-learn-here-check.mjs`.
 */

import type { Card } from '../cardBasics';
import { baseWorldViewOf } from '../classes/subWorld';
import { flowFitsMode } from '../modes';
import { cogitaPath } from '../parts';
import { towerHash } from '../pointsHere/towerAddress';
import type { CogitaLibrary } from '../store';
import { readView } from '../views';
import { scopeOf } from '../worldScope';
import { shownInputOf } from '../worldmap/mapCore';
import { buildModelWorld, classOnlyCards, gaveOf, modelInputOf, readModelSettings, RULES_SINCE_KEY, rulesOf, type TowerState } from '../worldmap/model';
import { ModelKeeper, type AnswerLike } from '../worldmap/play/playModel';
import { readWorld } from '../worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import { linesOf } from '../worldmap/wmLines';
import type { RunRecord } from '../worldmap/wmRuns';
import { effectiveWorldFor } from '../worldmap/wmReview';
import type { World } from '../worldmap/wmTypes';
import { pickTower, type NextTower } from './nextTower';

/** What is read of the learner (`Learner` fits). */
export interface ProgressLike {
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

/** The world the map shows for a learner of this base, and the state of each tower in it — `null`: the base has no world map. */
export function towerStatesOf(lib: CogitaLibrary, cards: readonly Card[], learner: ProgressLike | null, now: number): TowerStates | null {
  const viewId = baseWorldViewOf(lib);
  const doc = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  if (viewId === null || doc === undefined) return null;
  const view = readView(doc.data);
  if (view.landscape?.style !== 'world') return null;
  const input = worldInputOf(lib, cards, { placeKinds: placeKindsOf(view) });
  const full = { input, world: readWorld(input) };
  const shown = shownInputOf(full, view.landscape?.only ?? null, scopeOf(lib)?.inside ?? null);
  const world = shown === full.input ? full.world : readWorld(shown);
  const lines = linesOf(world, shown.flows.filter((f) => flowFitsMode(f, 'self')), { mode: 'self' });
  const eff = effectiveWorldFor(lib, learner);
  const progress = learner?.progress;
  const suspended = progress?.suspended;
  const byRef = (r: string): string | null => lib.byImportRef(r.startsWith('@') ? r.slice(1) : r, 'entity')?.id ?? null;
  const core = readModelSettings(lib.settingsEntry()?.data).value.ranks.core.map((r) => byRef(r) ?? r);
  const mw = buildModelWorld(modelInputOf({
    world, lines, cards, map: null, core, rules: rulesOf({ levels: eff.levels, rules: eff.rules, knownShare: eff.knownShare }),
    ...(suspended === undefined || suspended.size === 0 ? {} : { suspended: (k: string) => suspended.has(k) })
  }));
  const values = progress?.values ?? {};
  const sessions = new Set(lib.docs('classsession').map((d) => d.id));
  const classOnly = classOnlyCards(world);
  const since = values[RULES_SINCE_KEY];
  const st = new ModelKeeper(mw, {
    isVote: (via) => sessions.has(via), classOnly: (card) => classOnly.has(card),
    legacyUntil: typeof since === 'number' && Number.isFinite(since) && since > 0 ? since : now
  }).sync(progress?.answers ?? new Map<string, AnswerLike>(), now, gaveOf(values));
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
  return { world, view: viewId, state: (t) => st.towers.get(t), towerOf, label: (t) => world.places.get(t)?.label ?? t };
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
