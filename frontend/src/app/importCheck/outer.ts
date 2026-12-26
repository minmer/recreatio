/**
 * 2026-12-26 — SEVERAL WORLDS ON THE SERVICE (documentation/COGITA-WORLDS.md, 4e; documentation/MCP.md): what the browser finds out by
 * opening the other base, the service finds out among the bases of ONE access, from their copies (`setup.world`, `worlds/aiWorld.ts`).
 * <code>
 *   outerChecksFor(input)     the findings between worlds (`worlds/outerChecks.ts`) for one base; the service hands in only bases shared
 *                             together and only references that lead to one of them (`AiMcp.Worlds.cs`)
 *   worldRefNotes(…)          an import: what a binding "@@world:@name" leads to there. The service hands in what it found (`WorldRefs`);
 *                             what is not in it — not shared or unknown, nobody learns which — gets one and the same line, never an error
 * </code>
 */

import { t } from '../core/i18n';
import { isObject, trimmed as str } from '../core/jsonKit';
import { readWorlds, type CogitaLibrary } from '../cogita/store';
import type { WorldFinding } from '../cogita/worldChecks';
import type { AiTowers } from '../cogita/worlds/aiWorld';
import { noteAdditions } from '../cogita/worlds/home';
import type { Near } from '../cogita/worlds/near';
import { outerFindings, type OuterUse, type OuterWorld } from '../cogita/worlds/outerChecks';
import { crossOf, crossText, targetWorld } from '../cogita/worlds/outerRefs';
import type { HeightMap } from '../cogita/worlds/types';
import { crossUses, settingsAfter } from '../cogita/worldsImport';

/** What the service found under a reference: it is there, or that base has nothing of the name. */
export type WorldRefs = Readonly<Record<string, { readonly state: 'ok' | 'missing'; readonly world: string }>>;

const towersOf = (v: unknown): HeightMap | null => {
  if (!isObject(v) || !Array.isArray(v.ids)) return null;
  const a = v as unknown as AiTowers;
  return {
    v: 2, at: '', count: 0, ids: a.ids, refs: a.refs, labels: [], xy: [], h: [], needs: a.needs ?? a.ids.map(() => []), outer: a.outer ?? [],
    proves: [], asks: [], regions: [], coast: []
  };
};

/** `{ here: <id>, worlds: [{ id, name, open, handle?, worlds, towers? }], uses: [{ id, name, label, sort, how, ref, there }] }` */
export function outerChecksFor(input: Readonly<Record<string, unknown>>): WorldFinding[] {
  const worlds = new Map<string, OuterWorld>();
  for (const w of Array.isArray(input.worlds) ? input.worlds : []) {
    if (!isObject(w) || str(w.id) === '') continue;
    worlds.set(str(w.id), { libraryId: str(w.id), name: str(w.name), open: w.open === true, worlds: readWorlds(w.worlds), map: towersOf(w.towers), ...(str(w.handle) === '' ? {} : { handle: str(w.handle) }) });
  }
  const here = worlds.get(str(input.here));
  if (here === undefined) return [];
  worlds.delete(here.libraryId);
  /* Is there anything of that name? (The towers alone do not say it of a question.) */
  const there = new Map<string, boolean>();
  const uses = (Array.isArray(input.uses) ? input.uses : []).filter(isObject).flatMap((u): OuterUse[] => {
    const ref = crossOf(u.ref);
    if (ref === null) return [];
    there.set(`${targetWorld(here, ref.handle)}|${ref.ref}`, u.there === true);
    return [{ id: str(u.id), name: str(u.name), label: str(u.label), sort: u.sort as OuterUse['sort'], how: u.how === 'covers' ? 'covers' : 'needs', ref }];
  });
  return outerFindings(here, uses, worlds, (library, ref) => there.get(`${library}|${ref}`));
}

/** The additions of the base that are shared with the same access: the import that would name one is held, as in the app (`homeChecks.ts`). */
export function useAdditions(home: string, list: unknown): void {
  const rows = (Array.isArray(list) ? list : []).filter(isObject).filter((a) => str(a.id) !== '');
  if (home === '' || rows.length === 0) return;
  noteAdditions(home, rows.map((a): Near => ({
    libraryId: str(a.id), areaId: '', name: str(a.name), open: false, known: true, home, worlds: [], groups: [], from: [], movedTo: [], sessions: new Set(), map: null,
    ...(str(a.handle) === '' ? {} : { handle: str(a.handle) })
  })));
}

/** What a plan needs or proves in other worlds, looked up among the shared ones. */
export function worldRefNotes(lib: CogitaLibrary, plan: Parameters<typeof crossUses>[1], refs: WorldRefs): { readonly warnings: readonly string[]; readonly advice: readonly string[] } {
  const warnings: string[] = [];
  const unseen = new Map<string, ReturnType<typeof crossUses>>();
  const own = settingsAfter(lib, plan).handle;
  for (const u of crossUses(lib, plan)) {
    if (u.binds !== 'needs' && u.binds !== 'covers') continue;
    if (u.ref.handle === own) continue;
    const ref = crossText(u.ref);
    const hit = refs[ref];
    if (hit === undefined) unseen.set(u.ref.handle, [...(unseen.get(u.ref.handle) ?? []), u]);
    else if (hit.state === 'missing') warnings.push(t('cogitaData.worlds.broken', { where: u.where, ref, name: hit.world }));
  }
  return {
    warnings: [...new Set(warnings)],
    advice: [...unseen].map(([handle, list]) => t('cogitaWorlds.import.notLooked', { handle, count: list.length, where: list[0]!.where, ref: crossText(list[0]!.ref) }))
  };
}
