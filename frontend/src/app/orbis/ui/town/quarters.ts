/**
 * ORBIS TOWN — WHICH REGIONS BECOME ONE TOWN (pure): the one asked for and its nearest neighbours that hold towers, those of the same parent first. A region
 * that holds only regions shows its own nearest ones. Never more than `MOST` houses, except when the region itself has more. The same on every device.
 */

import type { RegionId } from '../../core/types';
import type { MapIndex } from '../map/model';
import type { HouseFacts } from './houses';
import type { TownQuarter } from './plan';

const MOST = 170, BESIDE = 4;

export function quartersOf(index: MapIndex, asked: RegionId): TownQuarter[] {
  const { world } = index, home = world.regions.get(asked);
  if (home === undefined) return [];
  const all = [...world.regions.values()].filter((r) => r.towers.length > 0);
  const under = (id: RegionId): boolean => { for (let r: RegionId | null = id; r !== null; r = world.regions.get(r)?.parent ?? null) if (r === asked) return true; return false; };
  const at = (id: RegionId): { x: number; y: number; r: number } => { const r = index.regions.get(id); return r === undefined ? { x: 0, y: 0, r: 0 } : { x: r.x, y: r.y, r: r.r }; };
  const middle = at(asked), gap = (id: RegionId): number => { const o = at(id); return Math.sqrt((o.x - middle.x) ** 2 + (o.y - middle.y) ** 2) - o.r; };
  const near = all.filter((r) => r.id !== asked).map((r) => ({ r, rank: under(r.id) ? 0 : r.parent === home.parent ? 1 : 2, gap: gap(r.id) })).sort((a, b) => a.rank - b.rank || a.gap - b.gap || (a.r.id < b.r.id ? -1 : 1));
  const chosen = home.towers.length > 0 ? [home] : [], most = BESIDE + 1;
  let count = home.towers.length;
  for (const { r } of near) { if (chosen.length >= most) break; if (count > 0 && count + r.towers.length > MOST) continue; chosen.push(r); count += r.towers.length; }
  return chosen.map((r) => ({
    id: r.id, x: at(r.id).x, y: at(r.id).y,
    towers: r.towers.flatMap((id) => { const t = world.towers.get(id); return t === undefined ? [] : [{ id, needs: [...new Set(t.entrances.flatMap((e) => e.needs))], height: t.height, above: (world.above.get(id) ?? []).length }]; })
  })).filter((q) => q.towers.length > 0);
}

export function factsOf(index: MapIndex, id: string, out: number): HouseFacts {
  const { world } = index, t = world.towers.get(id)!, needs = new Set(t.entrances.flatMap((e) => e.needs)), abroad = new Set([...needs].map((n) => world.towers.get(n)?.region).filter((r) => r !== undefined && r !== t.region));
  return { id, needs: t.entrances.some((e) => e.needs.length === 0) ? 0 : needs.size, abroad: abroad.size, above: (world.above.get(id) ?? []).length, groups: t.groups.length, height: t.height, minutes: t.minutes, out };
}
