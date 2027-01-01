/**
 * ORBIS IMPORT — WHAT STILL BUILDS ON THE THINGS THAT GO. Within the layer that is an error: the same import has to change it too. In layers
 * above (`PlanState.above`) it is only named, because the author may delete all the same (order section 5).
 */

import type { TowerContent } from '../content/content';
import { towerOf } from '../core/ids';
import type { RegionId, TowerId } from '../core/types';
import type { Building } from '../world/uses';
import type { Apply } from './apply';
import { Unread } from './state';

/** The names of what in this tower refers to one of `targets`, by target. */
function users(t: TowerContent, targets: ReadonlySet<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const hit = (target: string, by: string): void => { const list = out.get(target) ?? []; if (!list.includes(by)) out.set(target, [...list, by]); };
  const group = (g: string, by: string): void => { if (targets.has(g)) hit(g, by); else if (targets.has(towerOf(g))) hit(towerOf(g), by); };
  for (const e of t.entrances) for (const n of e.needs) if (targets.has(n)) hit(n, e.name);
  for (const b of t.bridges) if (targets.has(b.to)) hit(b.to, b.name);
  for (const s of [...t.slides, ...t.entrances.flatMap((e) => e.slides), ...t.bridges.flatMap((b) => b.slides)]) for (const g of s.groups ?? []) group(g, s.name);
  for (const q of t.questions) { for (const g of q.direct) group(g, q.name); for (const [g] of q.covers) group(g, q.name); }
  return out;
}

export async function findUsers(a: Apply): Promise<readonly Building[] | null> {
  const { model, report, names, targets } = a;
  if (targets.length === 0) return [];
  const ids = new Set(targets.map((t) => t.id));
  const near = new Set<RegionId>(targets.map((t) => model.wasHome.get(towerOf(t.id)) ?? model.home.get(towerOf(t.id)) ?? t.id));
  const by = new Map<string, string[]>();
  const look = async (id: TowerId): Promise<void> => {
    for (const [target, list] of users(await model.content(id), ids)) by.set(target, [...(by.get(target) ?? []), ...list.map((x) => `${names.towerName(id)} (${x})`)]);
  };
  for (const region of model.regions.values()) {
    const refers = region.entry !== null && (near.has(region.id) || region.entry.data.uses.some((u) => near.has(u)));
    for (const id of region.towers) if (refers || a.towers.has(id)) await look(id);
  }
  for (const t of targets) {
    const list = by.get(t.id);
    if (list !== undefined) report.error(t.doc, t.path, 'stillUsed', { name: t.name, count: list.length, by: list.slice(0, 12).join(', ') + (list.length > 12 ? ' …' : '') });
  }
  const unknown = (): null => { const { doc, path, name } = targets[0]!; report.warn(doc, path, 'usedAboveUnknown', { name }); return null; };
  if (model.state.above === undefined) return unknown();
  const pick = (what: 'region' | 'tower' | 'group'): string[] => targets.filter((t) => t.what === what).map((t) => t.id);
  let above: readonly Building[];
  try { above = await model.state.above({ regions: pick('region'), towers: pick('tower'), groups: pick('group') }); } catch (e) {
    if (!(e instanceof Unread)) throw e;
    return unknown();
  }
  for (const t of targets) {
    const list = above.filter((b) => b.target === t.id);
    if (list.length > 0) report.warn(t.doc, t.path, 'usedAbove', { name: t.name, count: list.length, layers: new Set(list.map((b) => b.layer)).size });
  }
  return above;
}
