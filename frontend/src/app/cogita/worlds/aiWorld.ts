/**
 * 2026-12-26 — WHAT A WORLD SAYS OF OTHER WORLDS, IN ITS COPY FOR AI (documentation/COGITA-WORLDS.md, 4e; `setup.world`, `aiSnapshot.ts`).
 * <code>
 *   { handle?, groups?, home?, from?, movedTo?,            ids of the other bases, never their names
 *     outer?:  [{ id, name, label, sort, refs }],          own things that need something there ("@@world:@name")
 *     proves?: [{ id, name, label, sort, refs }],          own questions a right answer to which proves something there ("covers")
 *     towers?: { ids, refs, needs?, outer? } }             the towers of its map (`HeightMap`), for the checks between worlds
 * </code>
 * Only what this base itself says. <b>A home says nothing of its additions</b>: only an addition names its home, and who reads only the home
 * finds no trace. The service gives nobody this part as it is: it answers out of it, and only among the bases of the same access
 * (`AiAccess.Worlds.cs`). `outerFindings` stay out of the copy for the same reason: the service works them out with this very code
 * (`importCheck/outer.ts`, bundled in `ImportCheck.js`), only for bases shared together. Checked in `scripts/app-worlds-ai-check.mjs`.
 */

import { isObject } from '../../core/jsonKit';
import type { Card } from '../cardBasics';
import { baseWorldViewOf } from '../classes/subWorld';
import { readWorlds, type CogitaLibrary } from '../store';
import { readView } from '../views';
import { worldOnce } from '../worldmap/mapCore';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import { readFrom } from './cut/before';
import { homeIdOf } from './home';
import { outerUses, type OuterUse } from './outerChecks';
import { needsOnly } from './outerFound';
import { crossText } from './outerRefs';
import type { HeightMap, WorldGroup } from './types';

export interface AiUse { readonly id: string; readonly name: string; readonly label: string; readonly sort: OuterUse['sort']; readonly refs: readonly string[] }
export type AiTowers = Pick<HeightMap, 'ids' | 'refs'> & Partial<Pick<HeightMap, 'needs' | 'outer'>>;

export interface AiWorld {
  readonly handle?: string;
  readonly groups?: readonly WorldGroup[];
  readonly home?: string;
  readonly from?: readonly string[];
  readonly movedTo?: readonly string[];
  readonly outer?: readonly AiUse[];
  readonly proves?: readonly AiUse[];
  readonly towers?: AiTowers;
}

const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
/** The ids in `settings.movedTo`: `[id]` or `[{id, at}]` (as `near.ts` reads it). */
export const movedToOf = (settings: Readonly<Record<string, unknown>> | undefined): string[] =>
  [...new Set(rows(settings?.movedTo).map((x) => (isObject(x) ? x.id : x)).filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))];

/** One row per thing, with everything it names out there. */
function byThing(uses: readonly OuterUse[], how: OuterUse['how']): AiUse[] {
  const out = new Map<string, AiUse & { refs: string[] }>();
  for (const u of uses) {
    if (u.how !== how) continue;
    const had = out.get(u.id) ?? { id: u.id, name: u.name, label: u.label, sort: u.sort, refs: [] };
    const ref = crossText(u.ref);
    if (!had.refs.includes(ref)) had.refs.push(ref);
    out.set(u.id, had);
  }
  return [...out.values()];
}

/** `setup.world` of this base; `undefined`: it stands by itself and nothing in it has to do with another one. */
export function aiWorldOf(lib: CogitaLibrary, cards: readonly Card[]): AiWorld | undefined {
  const settings = lib.settingsEntry()?.data;
  const { handle, groups } = lib.settings();
  const home = homeIdOf(lib.store);
  const from = [...new Set(readFrom(settings).map((f) => f.id))].filter((id) => id !== lib.libraryId);
  const movedTo = movedToOf(settings);
  const viewId = baseWorldViewOf(lib);
  const view = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  const world = worldOnce(worldInputOf(lib, cards, { placeKinds: view === undefined ? [] : placeKindsOf(readView(view.data)) }));
  const uses = outerUses(lib, world);
  if (handle === undefined && groups === undefined && home === null && from.length === 0 && movedTo.length === 0 && uses.length === 0) return undefined;
  const outer = byThing(uses, 'needs'), proves = byThing(uses, 'covers');
  const map = needsOnly(lib, world);
  return {
    ...(handle === undefined ? {} : { handle }), ...(groups === undefined ? {} : { groups }), ...(home === null ? {} : { home }),
    ...(from.length === 0 ? {} : { from }), ...(movedTo.length === 0 ? {} : { movedTo }),
    ...(outer.length === 0 ? {} : { outer }), ...(proves.length === 0 ? {} : { proves }),
    ...(map.ids.length === 0 ? {} : { towers: { ids: map.ids, refs: map.refs, ...(map.outer.length === 0 ? {} : { needs: map.needs, outer: map.outer }) } })
  };
}

/** The names of worlds that are not in the same link stay out of the copy; id and handle stay, so that two links of one connection still find each other. */
export function onlyKnownNames(course: Readonly<Record<string, unknown>>, known: ReadonlySet<string>): Record<string, unknown> {
  if (!Array.isArray(course.settings)) return { ...course };
  return { ...course, settings: course.settings.map((s: unknown) => (!isObject(s) || !Array.isArray(s.worlds) ? s
    : { ...s, worlds: readWorlds(s.worlds).map((w) => (known.has(w.id) ? w : { ...w, name: w.handle })) })) };
}
