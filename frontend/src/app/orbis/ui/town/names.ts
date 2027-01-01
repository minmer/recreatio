/**
 * ORBIS TOWN — WHICH LANDS, CITIES AND QUARTERS SAY THEIR NAME (pure), by how large they are on the screen, as on the 3D map (`map3/levels.ts`): a land hands
 * over to what lies in it once it is large enough, a city to its quarters. What holds only one thing is passed without an extra step. Nothing switches.
 */

import type { RegionId } from '../../core/types';
import { project, type Eye } from './camera';
import type { TownWorld } from './cities';
import type { TownPlan } from './plan';

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const soft = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export interface Name { readonly id: RegionId; /** The city it is or lies in; −1: a land of several. */ readonly city: number; /** Where it stands, in pixels; how far away; how clearly it is said, 0 to 1. */ readonly x: number; readonly y: number; readonly far: number; readonly says: number; readonly big: number; readonly rank: 'land' | 'city' | 'quarter' }

/** From this size on (pixels) a land opens. */
export const openAt = (e: Eye): number => Math.max(110, Math.min(e.size.w, e.size.h) * 0.27);
/** How large a circle on the ground is on the screen, where it is nearest to the eye; 0: behind it. */
export function bigOf(e: Eye, x: number, y: number, r: number): number {
  const dx = e.cam.x - x, dy = e.cam.y - y, d = Math.sqrt(dx * dx + dy * dy), k = d <= r ? 1 : r / d, at = project(e, x + dx * k, y + dy * k, 0);
  return at === null ? 0 : (r * e.k) / at.far;
}
/** How far a city has handed over to its quarters. */
export const openCity = (e: Eye, big: number, quarters: number): number => (quarters < 2 ? 0 : soft(openAt(e) * 1.05, openAt(e) * 1.6, big));

export function namesOf(e: Eye, world: TownWorld, kids: Kids, plans: ReadonlyMap<number, TownPlan>, height: (x: number, y: number) => number): Name[] {
  const out: Name[] = [], from = openAt(e), seen = (x: number, y: number): boolean => x > -200 && y > -80 && x < e.size.w + 200 && y < e.size.h + 120;
  const city = (n: number, heir: number): void => {
    const c = world.cities[n]!, big = bigOf(e, c.x, c.y, c.r); if (big < 3 || heir < 0.03) return;
    const plan = plans.get(n), told = plan === undefined ? 0 : openCity(e, big, plan.quarters.length);
    if (told < 0.97) {
      /* Behind its houses; where there is only one market, above that. */
      const one = plan !== undefined && plan.quarters.length === 1, k = one ? soft(from * 0.8, from * 1.6, big) : 0, q = plan?.quarters[0]?.market, x = q === undefined ? c.x : c.x + (q.x - c.x) * k, y0 = c.y + Math.cos(e.cam.turn) * c.r * 0.8, y = q === undefined ? y0 : y0 + (q.y - y0) * k, x0 = x + Math.sin(e.cam.turn) * c.r * 0.8 * (1 - k);
      const o = project(e, x0, y, height(x0, y) + 24); if (o !== null && seen(o.x, o.y)) out.push({ id: c.id, city: n, ...o, says: heir * (1 - told), big, rank: 'city' });
    }
    if (told > 0.03) for (const q of plan!.quarters) { if (q.home !== undefined) continue; const o = project(e, q.market.x, q.market.y, height(q.market.x, q.market.y) + 24); if (o !== null && seen(o.x, o.y)) out.push({ id: q.id, city: n, ...o, says: heir * told, big: (q.r * e.k) / o.far, rank: 'quarter' }); }
  };
  const land = (i: number, heir: number): void => {
    const a = world.around[i]!, big = bigOf(e, a.x, a.y, a.r); if (big < 6 || heir < 0.03) return;
    const inner = kids.lands.get(a.id) ?? [], towns = kids.cities.get(a.id) ?? [], told = inner.length + towns.length < 2 ? 1 : soft(from * 0.8, from * 1.35, big);
    if (told < 0.97) { const o = project(e, a.x, a.y, height(a.x, a.y) + 60); if (o !== null && seen(o.x, o.y)) out.push({ id: a.id, city: -1, ...o, says: heir * (1 - told), big, rank: 'land' }); }
    if (told > 0.03) { for (const k of inner) land(k, heir * told); for (const n of towns) city(n, heir * told); }
  };
  for (const i of kids.lands.get(null) ?? []) land(i, 1);
  for (const n of kids.cities.get(null) ?? []) city(n, 1);
  return out.sort((a, b) => b.says - a.says || b.big - a.big);
}
/** What lies directly in which land. */
export interface Kids { readonly lands: ReadonlyMap<RegionId | null, readonly number[]>; readonly cities: ReadonlyMap<RegionId | null, readonly number[]> }
export function kidsOf(world: TownWorld): Kids {
  const lands = new Map<RegionId | null, number[]>(), cities = new Map<RegionId | null, number[]>(), put = (m: Map<RegionId | null, number[]>, k: RegionId | null, n: number): void => { const l = m.get(k); if (l === undefined) m.set(k, [n]); else l.push(n); };
  world.around.forEach((a, i) => put(lands, a.parent, i)); for (const c of world.cities) put(cities, c.parent, c.n);
  return { lands, cities };
}
