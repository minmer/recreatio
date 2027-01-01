/**
 * ORBIS 3D — WHAT STANDS IN THE PICTURE (pure). Everything here follows from the camera alone: a region opens, its land rises and towers grow
 * by how large they are on the screen at their place. Nothing switches, so nothing jumps, and the same camera always gives the same picture.
 *
 * Only what is in sight is asked for: regions from the top down, and never beneath one that is still closed; towers from the grid of the
 * flat map (`map/model.ts`). Places and land are the stored ones.
 */

import type { RegionId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { Size } from '../map/camera';
import { GAP, SMALL_WORLD } from '../map/frame';
import { onLand, towersIn, type MapIndex, type MapRegion } from '../map/model';
import { groundAt, groundBox, project, soft, type Eye } from './camera3';

/** Pixels between neighbouring towers: from here towers grow out of the land, and there they are whole. */
export const GROW_FROM = 11, GROW_TO = 20;
/** Steps, door, crown and star appear between these. */
export const DETAIL_FROM = 34, DETAIL_TO = 60;
/** The names of all towers, and the group figures round a tower. */
export const NAMES_AT = 74, CLOSE_FROM = 170, CLOSE_TO = 280;
/** World units: a tower at its foot, and the sea under the land. */
export const RADIUS = 26;
const SEA = 42, FEW = 400;

/** How high a tower stands (world units) for its height in Orbis: always higher for more, but never out of all proportion. */
export const tallOf = (height: number): number => 30 + 20 * Math.log2(1 + Math.max(0, height));

export interface LandView {
  readonly region: MapRegion;
  /** Pixels per unit where it is nearest to the point looked at. */
  readonly s: number;
  readonly big: number;
  /** 0: not yet told from its parent, 1: a land of its own. */
  readonly risen: number;
  /** How far its own regions have taken over telling (names). */
  readonly told: number;
  /** How far its parent has handed telling over to it. */
  readonly heir: number;
  readonly base: number;
  readonly top: number;
}
export interface TowerView { readonly i: number; readonly x: number; readonly y: number; readonly ground: number; readonly s: number; readonly sx: number; readonly sy: number; readonly grow: number; readonly wide: number }

export interface Scene {
  /** Outer lands first. */
  readonly lands: readonly LandView[];
  readonly towers: readonly TowerView[];
  /** Pixels between neighbouring towers at the point looked at. */
  readonly spacing: number;
  readonly sea: number;
}

/** A region hands over to its own once it is this large on the screen (as on the flat map). */
export const openFrom = (size: Size): number => Math.max(120, Math.min(size.w, size.h) * 0.3);

/** So many towers at most; the distance from which they grow follows from the size of the window, so that it never changes on the way. */
export const mostTowers = (size: Size): number => (Math.min(size.w, size.h) < 560 ? 2500 : 6000);
export const growFrom = (size: Size): number => Math.max(GROW_FROM, Math.sqrt((size.w * size.h * 0.75) / mostTowers(size)));

/** The corners of the ground in the picture, in a ring. */
function quad(e: Eye, pad: number): [number, number][] {
  return [groundAt(e, -pad, -pad), groundAt(e, e.size.w + pad, -pad), groundAt(e, e.size.w + pad, e.size.h + pad), groundAt(e, -pad, e.size.h + pad)];
}
/** Does the circle reach into the (convex) ground of the picture? */
function inSight(ring: readonly [number, number][], x: number, y: number, r: number): boolean {
  for (let i = 0; i < 4; i += 1) {
    const [ax, ay] = ring[i]!; const [bx, by] = ring[(i + 1) % 4]!;
    const long = Math.hypot(bx - ax, by - ay) || 1;
    if (((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long < -r) return false;
  }
  return true;
}

/** Pixels per unit at the point of a circle nearest to the one looked at; 0: behind the eye. */
function scaleAt(e: Eye, x: number, y: number, r: number): number {
  const d = Math.hypot(e.cam.x - x, e.cam.y - y);
  const k = d <= r ? 1 : r / d;
  return project(e, x + (e.cam.x - x) * k, y + (e.cam.y - y) * k)?.s ?? 0;
}

/** Towers near the picture, kept while the camera moves only a little. */
const NEAR = new WeakMap<MapIndex, { x0: number; y0: number; x1: number; y1: number; list: readonly number[] }>();
function candidates(index: MapIndex, e: Eye): readonly number[] {
  const b = groundBox(e, 60);
  const had = NEAR.get(index);
  if (had !== undefined && b.x0 >= had.x0 && b.x1 <= had.x1 && b.y0 >= had.y0 && b.y1 <= had.y1 && (had.x1 - had.x0) < (b.x1 - b.x0) * 2.5) return had.list;
  const px = (b.x1 - b.x0) * 0.2, py = (b.y1 - b.y0) * 0.2;
  const box = { x0: b.x0 - px, y0: b.y0 - py, x1: b.x1 + px, y1: b.y1 + py };
  const list = towersIn(index, box, 60_000) ?? [];
  NEAR.set(index, { ...box, list });
  return list;
}

export function sceneOf(index: MapIndex, e: Eye, part: PartView | null = null): Scene {
  const from = openFrom(e.size);
  /* Few towers: seen from further off, there is nothing to keep apart. */
  const grow0 = index.ids.length <= FEW ? Math.min(5, growFrom(e.size)) : growFrom(e.size);
  const grow1 = grow0 * (GROW_TO / GROW_FROM);
  const small = index.ids.length <= SMALL_WORLD;
  const ring = quad(e, 40);
  const spacing = GAP * e.cam.s;
  const lands: LandView[] = [];
  const tops = new Map<RegionId, number>();
  const queue: { id: RegionId; risen: number; heir: number; base: number }[] = index.top.map((id) => ({ id, risen: 1, heir: 1, base: -seaOf(e) }));
  for (let q = 0; q < queue.length; q += 1) {
    const { id, risen, heir, base } = queue[q]!;
    const region = index.regions.get(id)!;
    if (!inSight(ring, region.x, region.y, region.r + (region.depth === 0 ? 300 : 40))) continue;
    const s = scaleAt(e, region.x, region.y, region.r);
    const big = region.r * s;
    if (big < 2) continue;
    const top = region.depth === 0 ? 0 : base + stepOf(s) * risen;
    tops.set(id, top);
    const told = region.regions.length === 0 ? 0 : soft(from * 0.75, from * 1.25, big);
    lands.push({ region, s, big, risen, told, heir, base, top });
    if (region.regions.length === 0) continue;
    /* The land of its regions shows at the latest when towers grow on it. */
    const opens = Math.max(told, soft(grow0 * 0.55, grow0, GAP * s));
    if (opens > 0.004) for (const kid of region.regions) queue.push({ id: kid, risen: opens, heir: told, base: top });
  }

  const towers: TowerView[] = [];
  if (small || spacing * 3 > grow0) {
    const world = index.world.towers;
    for (const i of candidates(index, e)) {
      const id = index.ids[i]!;
      if (part !== null && !part.there(id)) continue;
      const x = index.xs[i]!, y = index.ys[i]!;
      const ground = tops.get(world.get(id)!.region) ?? 0;
      const at = project(e, x, y, ground);
      if (at === null || at.x < -80 || at.x > e.size.w + 80 || at.y < -40 || at.y > e.size.h + 260 * at.s) continue;
      const grow = small ? 1 : soft(grow0, grow1, GAP * at.s);
      if (grow < 0.02) continue;
      /* Further off a tower is drawn wider, as far as its neighbours leave room: it never becomes a speck. */
      const wide = small ? Math.min(2.1, Math.max(1, 9 / (RADIUS * at.s))) : Math.min(1.7, Math.max(1, 7 / (RADIUS * at.s)));
      towers.push({ i, x, y, ground, s: at.s, sx: at.x, sy: at.y, grow, wide });
    }
    const most = mostTowers(e.size);
    if (towers.length > most) { towers.sort((a, b) => b.s - a.s); towers.length = most; }
  }
  return { lands, towers, spacing, sea: -seaOf(e) };
}

/** How deep the sea lies under the land: some pixels from afar, a low cliff nearby. */
const seaOf = (e: Eye): number => Math.max(SEA, 7 / e.cam.s);
/** How high a region lies above the one around it. */
const stepOf = (s: number): number => Math.max(3, 2.4 / s);

/** The regions around a point, from the continent down to the smallest that is open. */
export function pathAt(scene: Scene, x: number, y: number): MapRegion[] {
  return scene.lands.filter((l) => l.risen > 0.5 && onLand(l.region, x, y)).map((l) => l.region);
}
