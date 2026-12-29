/**
 * ORBIS — THE GROUND: what lies where, and the search for a free place. One instance serves one task (an import, a merge); each
 * region is taken up only when somebody asks for it, so one tower in a world of 100,000 costs milliseconds.
 *
 * What always holds: the land of a region lies in the land around it, circle in circle; the lands of regions side by side do not
 * touch; a tower stands in its region, off its shore, and outside its subregions; two towers are never nearer than `TOWER_GAP`.
 * Nothing that is there is ever moved from here: more room is always a further circle.
 */

import type { RegionId, TowerId } from '../core/types';
import {
  areaOf, chance, Discs, LAND_GAP, middleOf, more, Points, ROOM, SHORE, shifted, Spiral, TOWER_GAP, within, type Circle, type Point
} from './shapes';

export interface GroundRegion { readonly id: RegionId; readonly parent: RegionId | null; readonly land: readonly Circle[]; readonly regions: readonly RegionId[]; readonly towers: readonly TowerId[] }
/** What does not count any more: deleted, or placed anew. Two lists, because region and tower ids look alike (`<layer>:<n>`). */
export interface Gone { readonly regions?: ReadonlySet<RegionId>; readonly towers?: ReadonlySet<TowerId> }
/** A `World` is one. */
export interface GroundOf {
  readonly regions: ReadonlyMap<RegionId, GroundRegion>;
  readonly top: readonly RegionId[];
  readonly towers: ReadonlyMap<TowerId, Point>;
  readonly gone?: Gone;
}

/** One region taken up; the world itself (`null`) is the sea without a shore. */
interface Plot {
  readonly id: RegionId | null;
  readonly parent: RegionId | null;
  readonly land: Circle[];
  /** The land of its subregions, and which of them lies where. */
  readonly inner: Discs<RegionId>;
  readonly towers: Points;
  /** How far the last search through the whole land came: what lies before it is full for good. */
  circle: number;
  spiral: Spiral | null;
}

/** Between two continents: more sea the larger the smaller one is. */
const seaOf = (r: number): number => Math.max(400, 0.1 * r);
/** In a bounded region no search asks more often than this. */
const TRIES = 6000;

export class Ground {
  private readonly plots = new Map<RegionId | null, Plot>();
  /** The circles that regions got from here on, by region. */
  readonly added = new Map<RegionId, Circle[]>();

  constructor(private readonly world: GroundOf) {}

  private plot(id: RegionId | null): Plot {
    const had = this.plots.get(id);
    if (had !== undefined) return had;
    const { world } = this;
    const region = id === null ? null : world.regions.get(id);
    const plot: Plot = { id, parent: region?.parent ?? null, land: [...(region?.land ?? [])], inner: new Discs(), towers: new Points(), circle: 0, spiral: null };
    this.plots.set(id, plot);
    for (const kid of id === null ? world.top : region?.regions ?? []) {
      if (world.gone?.regions?.has(kid) !== true) for (const c of this.plots.get(kid)?.land ?? world.regions.get(kid)?.land ?? []) plot.inner.add(c, kid);
    }
    for (const t of region?.towers ?? []) { const p = world.towers.get(t); if (p !== undefined && world.gone?.towers?.has(t) !== true) plot.towers.add(p); }
    return plot;
  }

  landOf(id: RegionId): readonly Circle[] { return this.plot(id).land; }
  /** How many towers stand directly in it. */
  countIn(id: RegionId): number { return this.plot(id).towers.count; }

  /* -- Taking a place ----------------------------------------------------------------------------------- */

  /** A region that is new to this ground, with its first land. */
  found(id: RegionId, parent: RegionId | null, land: readonly Circle[]): void {
    this.plots.set(id, { id, parent, land: [...land], inner: new Discs(), towers: new Points(), circle: 0, spiral: null });
    const around = this.plot(parent);
    for (const c of land) around.inner.add(c, id);
  }
  /** A further circle for a region. */
  extend(id: RegionId, c: Circle): void {
    const plot = this.plot(id);
    this.plot(plot.parent).inner.add(c, id);
    plot.land.push(c);
    const added = this.added.get(id);
    if (added === undefined) this.added.set(id, [c]); else added.push(c);
  }
  stand(region: RegionId, p: Point): void { this.plot(region).towers.add(p); }

  /* -- Is it free? -------------------------------------------------------------------------------------- */

  /** May this land lie here in `parent`, beside what is there? `slack`: how much of the usual distances is asked for. */
  fits(parent: RegionId | null, land: readonly Circle[], dx = 0, dy = 0, but?: RegionId, slack = 1): boolean {
    const plot = this.plot(parent);
    for (const c of land) {
      const x = c.x + dx;
      const y = c.y + dy;
      if (parent !== null && !plot.land.some((p) => within(p, x, y, c.r + LAND_GAP * slack))) return false;
      if (plot.inner.hits(x, y, c.r, (parent === null ? seaOf(c.r) : LAND_GAP) * slack, but)) return false;
      if (plot.towers.near(x, y, c.r + SHORE)) return false;
    }
    return true;
  }

  /** May a tower stand here? */
  open(region: RegionId, x: number, y: number, gap: number = TOWER_GAP): boolean {
    const plot = this.plot(region);
    return plot.land.some((c) => within(c, x, y, SHORE)) && !plot.towers.near(x, y, gap) && !plot.inner.hits(x, y, 0, SHORE);
  }

  /* -- Land for regions --------------------------------------------------------------------------------- */

  /** By how much a piece of land has to be moved to lie in `parent`, as near to `wish` as possible. The parent grows if need be. */
  spotFor(parent: RegionId | null, land: readonly Circle[], wish: Point, seed: number): Point {
    const size = middleOf(land);
    const free = this.search(parent, land, size, wish, seed);
    if (free !== null || parent === null) return free ?? { x: 0, y: 0 };
    const c = this.grow(parent, size.r + SHORE, wish);
    return { x: c.x - size.x, y: c.y - size.y };
  }

  private search(parent: RegionId | null, land: readonly Circle[], size: Circle, wish: Point, seed: number, but?: RegionId, core?: (x: number, y: number) => boolean): Point | null {
    const step = Math.max(20, size.r * 0.22);
    const bound = parent === null ? null : middleOf(this.plot(parent).land);
    const end = bound === null ? Infinity : bound.r + Math.sqrt((bound.x - wish.x) ** 2 + (bound.y - wish.y) ** 2);
    const at = new Spiral(step, seed);
    for (let k = 0; bound === null || k < TRIES; k += 1) {
      at.next();
      if (at.far > end) return null;
      const dx = Math.round(wish.x + at.dx) - size.x;
      const dy = Math.round(wish.y + at.dy) - size.y;
      if (this.fits(parent, land, dx, dy, but) && (core === undefined || core(dx + size.x, dy + size.y))) return { x: dx, y: dy };
    }
    return null;
  }

  /**
   * A further circle for a region, near `wish`, with a middle of radius `core` in which nothing lies yet. If there is no room for
   * it in the region around, that one grows first, in the end the continent out into the sea.
   */
  grow(id: RegionId, core: number, wish: Point): Circle {
    const plot = this.plot(id);
    const whole = middleOf(plot.land).r;
    const empty = (x: number, y: number): boolean => !plot.inner.hits(x, y, core, 0) && !plot.towers.near(x, y, core);
    const seed = chance(`${id}+${plot.land.length}`);
    const most = Math.ceil(Math.max(core * 1.12, whole * 0.3));
    for (const r of [most, Math.ceil((most + core) / 2), Math.ceil(core)]) {
      const c: Circle = { x: 0, y: 0, r };
      const spot = this.search(plot.parent, [c], c, wish, seed, id, empty);
      if (spot === null) continue;
      const put = { x: spot.x, y: spot.y, r };
      this.extend(id, put);
      return put;
    }
    const around = this.grow(plot.parent!, Math.ceil(core) + SHORE, wish);
    const put = { x: around.x, y: around.y, r: Math.ceil(core) };
    this.extend(id, put);
    return put;
  }

  /* -- Places for towers -------------------------------------------------------------------------------- */

  /** Room for so many more towers; if it lacks clearly, one large circle now instead of many small ones later. */
  prepare(id: RegionId, towers: number): void {
    if (towers < 4) return;
    const plot = this.plot(id);
    /* A little closer than planned is still fine. */
    const free = areaOf(plot.land, SHORE, (x, y) => plot.inner.hits(x, y, 0, SHORE)) / ROOM - plot.towers.count;
    if (free * 1.18 < towers) this.growFor(id, towers - Math.max(0, free));
  }
  private growFor(id: RegionId, towers: number): Circle {
    const plot = this.plot(id);
    const many = Math.max(6, towers * 1.15, plot.towers.count * 0.2);
    return this.grow(id, Math.ceil(Math.sqrt((many * ROOM) / Math.PI)) + SHORE, middleOf(plot.land));
  }

  /** A free place for a tower, as near to `wish` as possible, else anywhere in the region, else on a further circle. It is taken at once. */
  settle(id: RegionId, wish: Point, seed: number): Point {
    const plot = this.plot(id);
    const take = (x: number, y: number): Point => { const p = { x, y }; plot.towers.add(p); return p; };
    const around = (at: Point, steps: number, gap: number, turn: number): Point | null => {
      const spiral = new Spiral(TOWER_GAP * 0.3, turn);
      for (let k = 0; k < steps; k += 1) {
        spiral.next();
        const x = Math.round(at.x + spiral.dx);
        const y = Math.round(at.y + spiral.dy);
        if (this.open(id, x, y, gap)) return { x, y };
      }
      return null;
    };
    /* Loosely first: a tower with air around it is easier to hit and looks less like a row. */
    const near = around(wish, 140, TOWER_GAP * (1.12 + 0.3 * more(seed, 1)), seed) ?? around(wish, 140, TOWER_GAP, seed);
    if (near !== null) return take(near.x, near.y);
    if (plot.land.length > 0) for (let k = 2; k < 14; k += 1) {
      const c = plot.land[Math.floor(more(seed, k) * plot.land.length)]!;
      const at = { x: c.x + (more(seed, k + 20) * 2 - 1) * c.r, y: c.y + (more(seed, k + 40) * 2 - 1) * c.r };
      const found = around(at, 16, TOWER_GAP, more(seed, k + 60));
      if (found !== null) return take(found.x, found.y);
    }
    const last = this.sweep(plot, id);
    if (last !== null) return take(last.x, last.y);
    const c = this.growFor(id, 1);
    return around(c, 200, TOWER_GAP, seed) ?? take(c.x, c.y);
  }

  /** Through the whole land once; where the last search stopped, the next one goes on, because no place ever becomes free again. */
  private sweep(plot: Plot, id: RegionId): Point | null {
    for (; plot.circle < plot.land.length; plot.circle += 1, plot.spiral = null) {
      const c = plot.land[plot.circle]!;
      plot.spiral ??= new Spiral(TOWER_GAP * 0.3, 0);
      for (;;) {
        plot.spiral.next();
        if (plot.spiral.far > c.r) break;
        const x = Math.round(c.x + plot.spiral.dx);
        const y = Math.round(c.y + plot.spiral.dy);
        if (this.open(id, x, y)) return { x, y };
      }
    }
    return null;
  }
}

/** A piece of land as a whole, moved. */
export const moved = (land: readonly Circle[], by: Point): Circle[] => land.map((c) => shifted(c, by.x, by.y));
