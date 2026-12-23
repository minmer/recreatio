/**
 * 2026-12-18 (r7, Part F) — THE CPU MODEL of one input, pure (no three.js): the terrain, the region raster, the shore raster, the
 * sizes of every model and the picking proxies. The GL part draws FROM it and the overlay/picking read the same object, so a label's
 * anchor, a tap and a pixel always agree.
 * <code>
 *   cached     the land grid and the region raster per layout hash and tier; the relief/AO per relief key; the rest per input
 *   sizes      every model's footprint and height live here (`LAB`, `BUILDING`, `TOWER_CAP`), the GL builders read them
 *   proxies    towers: upright cylinders (foot on the terrain at the current relief, top = foot + height + cap); laboratories
 *              and buildings: upright boxes; only things with `pick`
 * </code>
 */

import type { Box, M3Building, M3Hub, M3Lab, M3Target, M3Tier, M3Tower, Map3DInput } from './m3Types';
import { seedOf } from './m3Relief';
import { warpOf, warpSeed, type IslandWarp } from '../regions/rgWarp';
import { MARGIN_K, aimAt, innerDepth, fieldRaster, finePatchOf, heightAt, landDepth, landGridOf, mineKey, ownRaster, setFine, tileQuads, regionRaster, shoreRaster, terrainOf, type Disc, type LandGrid, type OwnRaster, type Pad, type RegionRaster, type Terrain } from './m3Terrain';
import { pickIndex, type PickIndex, type Proxy } from './m3Pick';
import { massifAmp } from './m3Relief';
import { hubShape } from '../regions/hubShape';
import { rasterSize, terrainTarget } from './m3Lod';

/** The cap over a tower's body (world units). */
export const TOWER_CAP = 0.8;
/**
 * 2026-12-23 (owner: "the ruins of the laboratories should be a similar size like the towers") — ONE size for every laboratory, at every
 * level: `half` world units per unit of the house (`gl/models/ruin.ts`: walls 1.12 wide, ridge 1.145 high), so its walls are about a
 * tower's width (2 R = 56) and its ridge about the height of a new learner's ordinary tower; `flat` the radius of ground its pad keeps
 * flat (the plot's corners and the stones beside it), `top` its highest point (units, the flag at 10). Replaces the old kit of three sizes (WB-RUIN-1).
 */
export const LAB = { half: 54, flat: 55, top: 1.5 } as const;
/** Small buildings: half-size and height. */
export const BUILDING: Readonly<Record<M3Building['kind'], { readonly half: number; readonly h: number }>> = {
  start: { half: 9, h: 16 }, story: { half: 8, h: 14 }, lesson: { half: 8, h: 11 }, station: { half: 6, h: 9 }
};

/** Round 3 part B — a satellite on a hub's ring (gate, board, intro): half-size and height. */
export const SATELLITE = { half: 6, h: 10 } as const;
/** A building's footprint: on a hub's ring a satellite, else its kind's. */
export const buildingSize = (b: Pick<M3Building, 'kind' | 'hub'>): { readonly half: number; readonly h: number } => (b.hub !== undefined ? SATELLITE : BUILDING[b.kind]);
/** Round 3 part B — a hub's core: taller for the world (Start) and a group than for a region of towers (world units). */
export const hubCoreH = (h: Pick<M3Hub, 'level' | 'group'>): number => (h.level < 0 ? 12 : h.group ? 9 : 6.5);
/** The rise of a hub's plinth top above the ground (the same as `gl/models/hub.plinthTop`). */
export const hubRise = (h: Pick<M3Hub, 'rank'>): number => 0.7 + 1.6 * (hubShape(h.rank).plinthK - 1);
/**
 * Feedback 2026-12-19 (phone, point 7) — THE DIAMOND over every hub's core (the chosen one too): a gem `h` high, `gap` above the
 * core, turning slowly (SPIN rad/s; still with reduced motion). Its top is the hub's pick proxy's top (the same radius: no bigger hit).
 */
export const HUB_GEM = { gap: 1.2, h: 8, spin: 0.55 } as const;
/** Owner 2026-12-20: the selected region's gem and those of the regions above it are larger and float higher (factor, extra gap). */
export const GEM_LIFT: readonly (readonly [number, number])[] = [[1, 0], [3.4, 14], [4.8, 22]];
export const hubGemH = (h: Pick<M3Hub, 'lift'>): number => HUB_GEM.h * GEM_LIFT[h.lift ?? 0]![0];
export const hubGemBase = (h: Pick<M3Hub, 'rank' | 'level' | 'group' | 'lift'>): number => hubRise(h) - 0.2 + hubCoreH(h) + HUB_GEM.gap + GEM_LIFT[h.lift ?? 0]![1];
/** The plaza reaches a little past the ring the satellites stand on. */
export const hubPlaza = (h: Pick<M3Hub, 'ring'>): number => h.ring + 4;

export interface M3Shore { readonly data: Uint8Array; readonly w: number; readonly h: number; readonly box: Box }

export interface M3Model {
  readonly input: Map3DInput;
  readonly tier: M3Tier;
  readonly grid: LandGrid;
  readonly terrain: Terrain;
  readonly raster: RegionRaster;
  /** 2026-12-19 (map round 4) — the ownership texture (frontier + plot); rebuilt only when which fields are mine changes. */
  readonly own: OwnRaster | null;
  readonly shore: M3Shore;
  /** The island's largest side (far plane, limits). */
  readonly span: number;
  readonly towers: ReadonlyMap<string, M3Tower>;
  /** Trees that do not stand on a tower, laboratory or building (x, y, size). */
  readonly trees: readonly Disc[];
  /** Highest relief value (0 … ~1) on the grid. */
  readonly reliefMax: number;
  /** The pads' and feet's signature (`padsOf`): the terrain is reused while it and the relief key stay. */
  readonly padKey: string;
  /** Ground boxes of the top regions with parts and of the deepest regions (padded as the map pads them) — the level steps. */
  readonly typical: { readonly tops: readonly Box[]; readonly leaves: readonly Box[] };
  /** Build times (ms) for the measurements. */
  readonly ms: { readonly grid: number; readonly terrain: number; readonly raster: number; readonly own: number };
}

const keyOfRelief = (i: Map3DInput): string => (i.relief === null ? '' : i.relief.key);

/** The feet the AO darkens (towers, laboratories, buildings). */
function feetOf(i: Map3DInput): Disc[] {
  const out: Disc[] = [];
  for (const t of i.towers) out.push([t.x, t.y, t.r]);
  for (const l of i.labs) out.push([l.x, l.y, LAB.flat]);
  for (const b of i.buildings) out.push([b.x, b.y, buildingSize(b).half]);
  for (const h of i.hubs) out.push([h.x, h.y, hubPlaza(h)]);
  return out;
}

/**
 * r8 Part 3 — the pads: a footprint (a tower's own radius, a laboratory's corners, a building's corners), a flat radius that covers
 * the footprint plus one grid triangle (so the footprint is flat on the mesh itself) and a radius where it has blended into the land.
 * Owner 2026-12-20 ("the area on the tower's height should have the tower's own radius"): the triangle's share is at most PAD_EDGE of the
 * footprint. Only a grid too coarse for that (seen from far: a step under 7 px) may lie a pixel off; close up the fine patch is exact.
 * `step`: the step of the grid the pads are for.
 */
export const PAD_EDGE = 0.2, PAD_SOFT = 1.9;
export function padsOf(i: Map3DInput, step: number): Pad[] {
  const out: Pad[] = [];
  const pad = (x: number, y: number, foot: number, extra: number) => { const flat = foot + Math.max(extra, Math.min(step * 1.42 + 1, foot * PAD_EDGE)); out.push([x, y, flat, flat + PAD_SOFT * foot, foot]); };
  /* 2026-12-23: a laboratory's plot flat to its corners, blended into the land over a tower's width (as a tower's pad, not wider). */
  const labPad = (x: number, y: number) => { const flat = LAB.flat + Math.min(step * 1.42 + 1, 6); out.push([x, y, flat, flat + PAD_SOFT * 28, LAB.flat]); };
  for (const t of i.towers) pad(t.x, t.y, t.r, 0);
  /* Owner 2026-12-19: the island's own pads (every hub and thing, at every focus) — the ground is the same at every level. */
  if (i.padsAt !== undefined) {
    const bigHouse = Math.max(...Object.values(BUILDING).map((b) => b.half));
    for (const p of i.padsAt) {
      if (p.kind === 'lab') { labPad(p.x, p.y); continue; }
      pad(p.x, p.y, p.kind === 'hub' ? (p.r ?? 0) + 4 : p.kind === 'sat' ? Math.max(SATELLITE.half, 6.5) * 1.45 : bigHouse * 1.45, p.kind === 'hub' ? 3 : 2);
    }
    return out;
  }
  for (const l of i.labs) labPad(l.x, l.y);
  for (const b of i.buildings) { pad(b.x, b.y, buildingSize(b).half * 1.45, 2); }
  /* Round 3 part B: a hub's plaza is flat. */
  for (const h of i.hubs) pad(h.x, h.y, hubPlaza(h), 3);
  return out;
}

/** A short signature of the pads and feet (the terrain is rebuilt only when it changes). */
function padKey(i: Map3DInput): string {
  let h = i.towers.length * 7919 + i.labs.length * 104729;
  const add = (x: number, y: number, r: number) => { h = (h * 31 + Math.round(x) * 7 + Math.round(y) * 13 + Math.round(r * 10)) % 2147483647; };
  for (const t of i.towers) add(t.x, t.y, t.r);
  for (const l of i.labs) add(l.x, l.y, LAB.flat);
  for (const b of i.buildings) add(b.x, b.y, buildingSize(b).half);
  for (const hb of i.hubs) add(hb.x, hb.y, hubPlaza(hb));
  for (const p of i.padsAt ?? []) add(p.x, p.y, p.kind.length + (p.r ?? 0));
  return h.toString(36);
}

/** Trees clear of every footprint (towers r + 6, laboratories, buildings). */
function treesOf(i: Map3DInput, g: LandGrid): Disc[] {
  const feet = feetOf(i);
  const cell = 64;
  const grid = new Map<string, Disc[]>();
  for (const f of feet) {
    for (let gx = Math.floor((f[0] - f[2] - 8) / cell); gx <= Math.floor((f[0] + f[2] + 8) / cell); gx += 1)
      for (let gy = Math.floor((f[1] - f[2] - 8) / cell); gy <= Math.floor((f[1] + f[2] + 8) / cell); gy += 1) {
        const k = `${gx},${gy}`;
        const l = grid.get(k);
        if (l === undefined) grid.set(k, [f]); else l.push(f);
      }
  }
  return i.trees.filter((t) => landDepth(g, t[0], t[1]) > 6 + t[2] * 0.3 && !(grid.get(`${Math.floor(t[0] / cell)},${Math.floor(t[1] / cell)}`) ?? []).some((f) => Math.hypot(t[0] - f[0], t[1] - f[1]) < f[2] + 6 + t[2] * 0.3));
}

/** The boxes of the top regions with parts and of the deepest regions (ring bounds, unioned up the tree, padded by 20). */
export function typicalBoxes(regions: Map3DInput['regions']): { readonly tops: Box[]; readonly leaves: Box[] } {
  const parent = new Map(regions.map((r) => [r.key, r.parent] as const));
  const boxes = new Map<string, [number, number, number, number]>();
  for (const r of regions) {
    if (!r.leaf) continue;
    const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of r.rings) for (let i = 0; i + 1 < ring.length; i += 2) { b[0] = Math.min(b[0], ring[i]!); b[1] = Math.min(b[1], ring[i + 1]!); b[2] = Math.max(b[2], ring[i]!); b[3] = Math.max(b[3], ring[i + 1]!); }
    if (!Number.isFinite(b[0])) continue;
    for (let k: string | null | undefined = r.key, g = 0; k != null && g < 16; k = parent.get(k), g += 1) {
      const u = boxes.get(k);
      if (u === undefined) boxes.set(k, [...b]); else { u[0] = Math.min(u[0], b[0]); u[1] = Math.min(u[1], b[1]); u[2] = Math.max(u[2], b[2]); u[3] = Math.max(u[3], b[3]); }
    }
  }
  const pad = (b: readonly number[]): Box => [b[0]! - 20, b[1]! - 20, b[2]! + 20, b[3]! + 20];
  const tops: Box[] = [], leaves: Box[] = [];
  for (const r of regions) {
    const b = boxes.get(r.key);
    if (b === undefined) continue;
    if (r.leaf) leaves.push(pad(b)); else if (r.parent === null) tops.push(pad(b));
  }
  return { tops, leaves };
}

/** 2026-12-19 (the natural island) — the territories and the island's warp for the land grid (none without territories). */
export function softOf(input: Map3DInput): { territory?: Map3DInput['land']; warp?: IslandWarp } {
  const cells = input.territory;
  if (cells === undefined || cells.length === 0) return {};
  return { territory: cells, warp: warpOf(warpSeed(input.shape ?? input.hash), cells[0]![2] * Math.sqrt(3)) };
}

/** The model of an input (reusing `prev`'s grid, raster and terrain when the layout and relief are the same). */
export function modelOf(input: Map3DInput, tier: M3Tier, prev: M3Model | null): M3Model {
  const sameLayout = prev !== null && prev.tier === tier && prev.input.hash === input.hash && prev.input.land === input.land && prev.input.regions.length === input.regions.length;
  const grid = sameLayout ? prev.grid : landGridOf({ box: input.box, land: input.land, beach: input.beach, target: terrainTarget(tier), smooth: 0.4 * (input.relief?.spacing ?? 120), seed: seedOf(input.shape ?? input.hash), keep: feetOf(input), ...softOf(input), margin: MARGIN_K * (input.relief?.spacing ?? 120), relief: input.relief });
  const rBox: Box = [grid.x0, grid.y0, grid.x0 + (grid.nx - 1) * grid.step, grid.y0 + (grid.ny - 1) * grid.step];
  /* Round 4: the raster of the fields (same object for the same island) — else the regions' rings as before. */
  const raster = sameLayout && prev.input.fields === input.fields && prev.input.regions.every((r, k) => r.rings === input.regions[k]!.rings)
    ? prev.raster : input.fields !== undefined ? fieldRaster(input.regions, input.fields, rBox, rasterSize(tier)) : regionRaster(input.regions, rBox, rasterSize(tier));
  const own = input.fields === undefined || input.own === undefined ? null
    : prev !== null && prev.own !== null && prev.raster === raster && prev.own.key === mineKey(input.own) ? prev.own : ownRaster(raster, input.fields, input.own);
  const pk = padKey(input);
  const sameRelief = sameLayout && keyOfRelief(prev.input) === keyOfRelief(input) && prev.padKey === pk;
  const terrain = sameRelief ? prev.terrain : terrainOf(grid, input.relief, feetOf(input), padsOf(input, grid.step));
  const shore = sameLayout ? prev.shore : shoreRaster(grid, [grid.x0, grid.y0, grid.x0 + (grid.nx - 1) * grid.step, grid.y0 + (grid.ny - 1) * grid.step], tier === 'phone' ? 256 : 384);
  const reliefMax = terrain.reliefMax;
  const span = Math.max(input.box[2] - input.box[0], input.box[3] - input.box[1], 1);
  return {
    input, tier, grid, terrain, raster, own, shore, span, padKey: pk, towers: new Map(input.towers.map((t) => [t.id, t] as const)),
    trees: prev !== null && prev.input.trees === input.trees && prev.input.towers.length === input.towers.length && sameLayout ? prev.trees : treesOf(input, grid),
    reliefMax, typical: sameLayout ? prev.typical : typicalBoxes(input.regions), ms: { grid: sameLayout ? 0 : grid.ms, terrain: sameRelief ? 0 : terrain.reliefMs, raster: raster === prev?.raster ? 0 : raster.ms, own: own === null || own === prev?.own ? 0 : own.ms }
  };
}

/** 2026-12-19 (owner, evening) — a ground point under the water line (the sea and the wet beach): picking stops there. */
export const isWater = (m: Pick<M3Model, 'terrain'>, x: number, y: number): boolean => landDepth(m.terrain, x, y) < 0;
/** Feedback 2026-12-19 (point 10) — a ground point in the towerless coastal margin (or the water): picked like the sea (one level up). */
export const isShore = (m: Pick<M3Model, 'terrain'>, x: number, y: number): boolean => innerDepth(m.terrain, x, y) < 0;

/** The ground's height at a point with the relief at `amp`. */
export const groundAt = (m: M3Model, x: number, y: number, amp: number): number => heightAt(m.terrain, x, y, amp);
/** The camera's aim height (the ground smoothed) at a point. */
export const aimHeight = (m: M3Model, x: number, y: number, amp: number): number => aimAt(m.terrain, x, y, amp);
/** The highest the ground reaches at `amp` (rays start below it). */
export const groundTop = (m: M3Model, amp: number): number => m.terrain.baseMax + m.reliefMax * amp + m.terrain.massifMax * massifAmp(amp, m.terrain.ampRef) + 1;

/** A laboratory's size (2026-12-23: one for all — `LAB`). */
export const labSize = (_l?: Pick<M3Lab, 'id'>): typeof LAB => LAB;

/**
 * The picking proxies at this moment: tower heights from `heightOf` (the animation), feet on the terrain at `amp`. Only what can be
 * picked at this level (`pick`).
 */
export function proxiesOf(m: M3Model, heightOf: (t: M3Tower) => number, amp: number): { readonly index: PickIndex; readonly hMax: number } {
  const items: Proxy[] = [];
  let hMax = 0;
  for (const t of m.input.towers) {
    const foot = groundAt(m, t.x, t.y, amp);
    const top = foot + heightOf(t) + TOWER_CAP;
    hMax = Math.max(hMax, top);
    if (!t.pick) continue;
    items.push({ kind: 'cyl', target: { kind: 'tower', id: t.id }, x: t.x, y: t.y, r: t.r, h0: foot - 2, h1: top });
  }
  for (const l of m.input.labs) {
    const foot = groundAt(m, l.x, l.y, amp);
    hMax = Math.max(hMax, foot + LAB.half * LAB.top);
    if (!l.pick) continue;
    /* The house (walls and roof), not the plot: a tap beside it reaches the ground or a tower. */
    items.push({ kind: 'box', target: { kind: 'building', id: l.id }, x: l.x, y: l.y, hx: LAB.half * 0.66, hy: LAB.half * 0.5, h0: foot - 2, h1: foot + LAB.half * 1.16 });
  }
  for (const b of m.input.buildings) {
    const s = buildingSize(b);
    const foot = groundAt(m, b.x, b.y, amp);
    hMax = Math.max(hMax, foot + s.h);
    if (!b.pick || b.target === null) continue;
    items.push({ kind: 'box', target: b.target as M3Target, x: b.x, y: b.y, hx: s.half, hy: s.half, h0: foot - 2, h1: foot + s.h });
  }
  /* Round 3 part B: a hub (its plaza and core) is tapped where its region is a unit. */
  for (const h of m.input.hubs) {
    const foot = groundAt(m, h.x, h.y, amp);
    const top = Math.max(hubCoreH(h) + 2, hubGemBase(h) + hubGemH(h));
    hMax = Math.max(hMax, foot + top);
    if (!h.pick) continue;
    items.push({ kind: 'cyl', target: h.target, x: h.x, y: h.y, r: h.r, h0: foot - 2, h1: foot + top });
  }
  /* The terrain's own top (base with pads, relief at amp) — rays start marching below it. */
  hMax = Math.max(hMax, groundTop(m, amp) + 1);
  return { index: pickIndex(items), hMax };
}

/* -- r8 Part 4: the finer terrain patch near the camera ------------------------------------------------------------------------- */

/** Coarse vertex range and refinement of the patch the camera wants, or null (far: the coarse grid is fine enough). */
export interface FineWant { readonly i0: number; readonly j0: number; readonly i1: number; readonly j1: number; readonly k: number }

/**
 * Which patch a resting camera at (x, y) and `dist` wants: when one coarse grid step is wider than ~7 px at the target, whole tiles
 * around the target (about ± 0.9 × dist, fewer when too many), `k` = up to 6 (phone: 5) times finer but no finer than FINE_LEAST units, at most 70 000 / 24 000 vertices.
 */
export const FINE_LEAST = 5;
export function fineWant(m: M3Model, x: number, y: number, dist: number, vpH: number, fovDeg: number): FineWant | null {
  const T = m.terrain;
  const pxPerUnit = vpH / (2 * Math.tan((fovDeg * Math.PI) / 360) * Math.max(1, dist));
  if (T.step * pxPerUnit < 7) return null;
  const cap = m.tier === 'phone' ? 24000 : 70000;
  const q = tileQuads(T);
  /* The tiles around the target (± half); the finest refinement that fits the cap, else a smaller window. */
  let half = Math.max(T.step * q * 0.5, dist * 0.9);
  for (let g = 0; g < 6; g += 1) {
    const i0 = Math.max(0, Math.floor((x - half - T.x0) / T.step / q) * q), i1 = Math.min(T.nx - 1, Math.ceil((x + half - T.x0) / T.step / q) * q);
    const j0 = Math.max(0, Math.floor((y - half - T.y0) / T.step / q) * q), j1 = Math.min(T.ny - 1, Math.ceil((y + half - T.y0) / T.step / q) * q);
    if (i1 <= i0 || j1 <= j0) return null;
    for (const k of (m.tier === 'phone' ? [5, 4, 3, 2] : [6, 5, 4, 3, 2]).filter((x) => x === 2 || T.step / x >= FINE_LEAST)) if (((i1 - i0) * k + 1) * ((j1 - j0) * k + 1) <= cap) return { i0, j0, i1, j1, k };
    half *= 0.6;
  }
  return null;
}

/** Puts the wanted patch on the model's terrain (built only when it changes); true when the ground changed. */
export function applyFine(m: M3Model, want: FineWant | null): boolean {
  const T = m.terrain, f = T.fine;
  if (want === null) { if (f === null) return false; setFine(T, null); return true; }
  if (f !== null && f.i0 === want.i0 && f.j0 === want.j0 && f.i1 === want.i1 && f.j1 === want.j1 && f.k === want.k) return false;
  setFine(T, finePatchOf(T, want, want.k, m.input.relief, feetOf(m.input), padsOf(m.input, T.step / want.k)));
  return true;
}
