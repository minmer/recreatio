/**
 * 2026-12-18 (round 3) — THE ONE ISLAND OF THE MAP. Pure: no DOM, no React, no texts.
 *
 * Every tower, region, building, road and Start has ONE fixed place on ONE island of constant size, computed once per world and
 * cached by a hash of what can move anything (towers, prerequisites, parts and areas, flows, layer anchors, `mapHints`). The same
 * hash gives the same picture on every device; zoom is only the camera (`WorldPillars` with a `RegionLayer`, `rgDraw.ts`).
 * <code>
 *   regions    `rgBuild.ts` (hierarchy, hex territories, a slot per tower by role), scaled by SCALE
 *   towers     r8 (rg-island-4): hex cells only make the territories; every tower looks for its own place inside its deepest
 *              region (`rgPlace.ts`: blue-noise spots, prerequisite order, a short relaxation) — 3 radii apart (2.4 for a direct
 *              prerequisite), ≥ 1.1 radii inside the border, no rows, clearings where nobody stands
 *   geometry   the classic `Geometry` (`wmGeometry.ts`) with every tower and Start FIXED at these places: the roads (flows) are
 *              routed by the classic track router; Start gets roads to the nearest entry towers (towers without prerequisites)
 *   ground     the classic island (`wmIsland.ts`) around towers, roads and buildings; 2026-12-19 (the natural island): the territory
 *              cells no longer are land discs — they go as `territory` to the 3D terrain, which blurs them strongly and bends them
 *              with the island's warp (`rgWarp.ts`): bays, capes, islets, no hex coast. The trees are seeded by position, never
 *              under a tower, a building or a road, whatever is selected
 *   borders    every edge between two deepest regions (or a region and the sea) as one smoothed piece; its depth says which level
 *              of the hierarchy it separates. Fills (rings per deepest region) are made of the same pieces, so fill and line meet
 *   names      one anchor per region: the cell deepest inside it, at least NAME_CLEAR from every tower
 *   anchors    `LayerAnchor` → a fixed `AnchorSpot`: lessons as buildings on a free inner cell near `at` (or the centre of
 *              their towers), SPOT_CLEAR from every tower and laboratory, never on a name anchor or another building; stories as
 *              a gate — a harbour on the coast when their first tower is near it, else on a free cell nearest the first tower
 *   labs       2026-12-23 (owner) — a laboratory stands where a tower with the same prerequisites would stand (`rgPlace.ts`, after
 *              every tower, never moving one), with its own field as high as such a tower's (`rgFields.ts`) and a road from every
 *              tower it needs (`lab:<lab>:<tower>`, the classic track router); never at a hub
 *   trails     2026-12-25 (owner: "combine them … these paths aren't everywhere") — every routed track and harbour road bundled
 *              ONCE (`rgTrails.ts`): paths that run side by side share one trunk and part as a Y; the roads, the lanes (`rgView.viewScene`)
 *              and the trees' clearance all follow the trails, so both pictures draw the same lines
 *   hubs       2026-12-19 (every world with regions, `rgHubs.ts`): every region's hub in a clearing in the middle of
 *              its territory (towers keep out), a group's where its parts meet, the world's at Start; the things of a hub (stories,
 *              lessons — no laboratory since 2026-12-23) stand on its ring (no free-standing anchor), the region's name on a plate below it
 * </code>
 */

import { step } from '../../../core/steps';
import { geometryInputOf, geometryOf, HOME_ID, type Geometry } from '../wmGeometry';
import type { IslandInput } from '../wmIsland';
import type { Lines, World } from '../wmTypes';
import { CELL, DIRS, EDGE, cellAt, cellCorners, cellId, cellXY, pathTo, radiusOf, regionMapOf, type RgInput, type RgMap } from './rgBuild';
import { fieldsOf, ringsOf, SEA, START, type IslandFields } from './rgFields';
import type { MapLook } from './rgHints';
import { hubPlanOf, WORLD_HUB, type HubKind } from './rgHubs';
import { hubRanks, type HubRank } from './hubShape';
import { PLACE_R, placeTowers, type PlaceLeaf } from './rgPlace';
import { trailsOf, type TrailIn, type Trails } from './rgTrails';
import { warpOf, warpSeed } from './rgWarp';

/**
 * World units per hex unit: neighbouring cells stand CELL·√3·SCALE ≈ 194 apart. r8: was 2.5 (towers on cells, 121 apart); towers now look
 * for their own place inside the territory (`rgPlace.ts`, 3 radii apart plus clearings), so the same cells cover 2.56 × the land.
 */
export const SCALE = 4;
/** The full radius of a tower (as on the map). */
export const TOWER_R = PLACE_R;
/** The radius of a building (lab, lesson) and a gate on the ground. */
export const BUILDING_R = 12;

/* -- Anchors (phase 2 plugs the layer model in here) ------------------------------------------------------------------------- */

/** Anything of a layer that stands on the map: a lab, a story (episode), a lesson. */
export interface LayerAnchor {
  readonly id: string;
  readonly kind: 'lab' | 'story' | 'lesson';
  readonly towers: readonly string[];
  /** Where it stands (a tower id); default: labs/lessons at the centre of their towers, stories at their first tower. */
  readonly at?: string;
  /** A story that comes in from the edge of the map: its harbour on the coast nearest its first tower, however far. */
  readonly edge?: boolean;
  /** 2026-12-19 (round 3 of the map) — the towers deciding its home hub, `at` from the hints (no hub), a story's own start tower (`rgHubs.ts`). */
  readonly core?: readonly string[];
  readonly pinned?: boolean;
  readonly start?: string;
}

export interface AnchorSpot {
  readonly id: string;
  readonly kind: LayerAnchor['kind'];
  /** A building (lab, lesson) or the gate where a route starts (story, path; `harbour`: on the coast). */
  readonly form: 'building' | 'gate' | 'harbour';
  readonly x: number;
  readonly y: number;
  /** The tower it belongs to (null: none of its towers is on the map). */
  readonly tower: string | null;
  /** The deepest region it stands in. */
  readonly leaf: string | null;
  /** 2026-12-19 — the hub it stands at (a satellite on the hub's ring): a region key or WORLD_HUB; absent: free-standing. */
  readonly hub?: string;
}

/** 2026-12-19 (map round 3) — what stands on a hub's ring: a thing of a layer or the hub's intro. */
export type HubSlotKind = HubKind | 'intro';

/**
 * 2026-12-19 — A REGION'S HUB: a place (never a tower) in a clearing in the middle of its territory; the world's hub is Start. Its
 * satellites stand on its ring in a fixed order (labs, stories, lessons, intro).
 */
export interface IslandHub {
  /** The region key, or WORLD_HUB. */
  readonly key: string;
  /** -1 for the world's hub, else the region's level (0 top). */
  readonly level: number;
  /** 2026-12-19 — counted from the bottom: the height of the region's subtree (a region of towers 0); the world's hub 'world' (`hubShape.ts`). */
  readonly rank: HubRank;
  /** The region has parts (a group hub); the world hub counts as a group. */
  readonly group: boolean;
  readonly x: number;
  readonly y: number;
  /** The plaza, the ring the satellites stand on, and the clearing no tower centre enters (world units). */
  readonly r: number;
  readonly ring: number;
  readonly clear: number;
  readonly slots: readonly { readonly id: string; readonly kind: HubSlotKind; readonly x: number; readonly y: number }[];
  readonly intro?: string;
}

/* -- Output --------------------------------------------------------------------------------------------------------------------- */

/** One smoothed piece of border between two cells of different deepest regions (or land and sea). */
export interface IslandEdge {
  readonly points: readonly number[];
  /** The level it separates: 0 top regions; k: two regions of level k under the same region of level k-1. */
  readonly depth: number;
  readonly coast: boolean;
  /** The deepest regions on both sides ('~sea', '~start' for those). */
  readonly a: string;
  readonly b: string;
  /** The region both sides lie in (null: the top level or the coast). */
  readonly parent: string | null;
}

export interface IslandArea {
  readonly key: string;
  readonly parent: string | null;
  readonly level: number;
  readonly leaf: boolean;
  /** Closed rings (x, y, …) of a deepest region — built from the same pieces as the borders. Empty for regions with parts. */
  readonly rings: readonly (readonly number[])[];
  /** Round 4: the logical rings of the cells (where its towers were placed); the drawn ones above follow the fields. */
  readonly placeRings: readonly (readonly number[])[];
  /** Where its name stands (a free cell deep inside). */
  readonly at: readonly [number, number];
  /** About how large it is (world units) and its largest part — the drawing chooses which level's names to show. */
  readonly radius: number;
  readonly kidRadius: number;
  readonly cells: number;
}

/** One connector per pair of NEIGHBOURING regions of a level: prerequisites crossing between them, on their shared border. */
export interface IslandConnector {
  readonly key: string;
  readonly parent: string | null;
  readonly a: string;
  readonly b: string;
  readonly x: number;
  readonly y: number;
  /** Direction from a's side to b's side (world radians). */
  readonly angle: number;
  /** Prerequisites a → b (towers in b need towers in a) and back. */
  readonly forward: number;
  readonly back: number;
}

export interface Island {
  readonly hash: string;
  /** Round 4: the hash of the shape alone (without the question counts) — seeds the coast, the warp and the relief noise, so a new
   *  question reshapes fields but never the coastline. It equals the round-3 hash: the coast stays as it was. */
  readonly shape: string;
  readonly map: RgMap;
  readonly scale: number;
  /** Every tower's fixed place (world units). */
  readonly pos: ReadonlyMap<string, readonly [number, number]>;
  readonly home: readonly [number, number];
  /** The classic geometry: these places fixed, the flows routed. */
  readonly geometry: Geometry;
  readonly ground: IslandInput;
  readonly anchors: ReadonlyMap<string, AnchorSpot>;
  /** 2026-12-19 — every region's hub and the world's (every world with regions; owner 2026-12-19). */
  readonly hubs: ReadonlyMap<string, IslandHub>;
  /** 2026-12-19 — the look the hints ask for (absent: the landscape). */
  readonly look?: MapLook;
  readonly areas: ReadonlyMap<string, IslandArea>;
  /** Round 4: the borders between deepest regions and the coast — the region and coast arcs of `fields` (each once). */
  readonly edges: readonly IslandEdge[];
  /**
   * 2026-12-19 (map round 4) — THE TERRITORY: every tower's field, the one graph of border arcs (fields, regions, coast; each arc
   * once) and the height of every field from its prerequisites (`rgFields.ts`). The deepest regions' rings are their fields' union.
   */
  readonly fields: IslandFields;
  readonly connectors: readonly IslandConnector[];
  /** Roads that are not flows: Start → entry towers, harbours → their first tower; 2026-12-23: `lab:<lab>:<tower>` from every tower a laboratory needs to it. */
  readonly roads: readonly { readonly key: string; readonly from: string; readonly to: string; readonly points: readonly number[]; readonly trail?: number }[];
  /**
   * 2026-12-25 — THE TRAILS (`rgTrails.ts`): every track of `geometry.tracks` (path index = its index) and every harbour road (after
   * them) bundled once; `trailOf` finds a track's path index by its two geometry nodes (`a|b`, the smaller first).
   */
  readonly trails: Trails;
  readonly trailOf: ReadonlyMap<string, number>;
  readonly box: readonly [number, number, number, number];
  /** r8 — what the placement could not satisfy (0 and 0 on every tested world): pairs too close, towers outside / too near a border. */
  readonly placement: { readonly sites: number; readonly fallback: number; readonly closePairs: number; readonly outside: number; readonly inClearings: number;
    /** 2026-12-23 — the same for the laboratories (placed after the towers, `rgPlace.ts`). */
    readonly labs: { readonly fallback: number; readonly closePairs: number; readonly outside: number; readonly inClearings: number } };
  readonly ms: { readonly regions: number; readonly layout: number; readonly place: number; readonly geometry: number; readonly fields: number; readonly trails: number; readonly total: number };
}

/* -- Hash and cache --------------------------------------------------------------------------------------------------------------- */

function hashText(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0; }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** What can move anything on the island — the same text, the same island. */
/** Checks only: placement without the slope room of feedback 2026-12-19 point 11. */
const noSlopes = (): boolean => (globalThis as { __rgSlopes?: boolean }).__rgSlopes === false;

export function islandHash(input: RgInput, lines: Lines, anchors: readonly LayerAnchor[], weights = true): string {
  /* Round 4: the number of questions weighs a tower's field (`w`); without them (`weights` false) the shape hash of round 3. */
  const parts: string[] = [weights ? 'rg-island-5' : 'rg-island-4', String(SCALE), ...(noSlopes() ? ['no-slopes'] : [])];
  const areas = new Set<string>();
  for (const t of input.towers) { parts.push(`${t.id}|${t.needs.join(',')}|${t.part ?? ''}|${t.areas.join(',')}${weights ? `|w${t.questions ?? 1}` : ''}`); for (const a of t.areas) areas.add(a); }
  for (const a of [...areas].sort()) parts.push(`a:${a}=${input.areaLabel(a)}`);
  /* 2026-12-26 — "build": "chain" says what holds without a word: it moves nothing, so the island stays the same. */
  parts.push(`h:${JSON.stringify(input.hints.regions, (key, value: unknown) => (key === 'build' && value === 'chain' ? undefined : value))}`);
  if (input.hints.look !== undefined) parts.push(`look:${input.hints.look}`);
  for (const s of [...lines.sections.values()].filter((x) => x.from !== x.to).map((x) => `${x.from}>${x.to}`).sort()) parts.push(s);
  for (const a of anchors) parts.push(`@${a.id}|${a.kind}|${a.towers.join(',')}|${a.at ?? ''}${a.edge === true ? '|edge' : ''}${a.core === undefined ? '' : `|c:${a.core.join(',')}`}${a.pinned === true ? '|pin' : ''}${a.start === undefined ? '' : `|s:${a.start}`}`);
  return hashText(parts.join('\n'));
}

const CACHE = new Map<string, Island>();
let builds = 0;
/** How many islands were built (not taken from the cache) — the check counts it. */
export const islandBuilds = (): number => builds;

/** The island of a world: from the cache when nothing that moves anything changed. */
export function islandOf(world: World, lines: Lines, input: RgInput, anchors: readonly LayerAnchor[] = []): Island {
  const hash = islandHash(input, lines, anchors);
  const had = CACHE.get(hash);
  if (had !== undefined) return had;
  builds += 1;
  const island = step('island', () => buildIsland(hash, world, lines, input, anchors));
  CACHE.set(hash, island);
  if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value!);
  return island;
}

/**
 * For checks: build the island again, past the cache (and not counted). `previous`: earlier tower places (world units) that the
 * placement keeps where it can — the app never passes them (the picture must depend on the hash alone, on every device).
 */
export const islandFresh = (world: World, lines: Lines, input: RgInput, anchors: readonly LayerAnchor[] = [], previous?: ReadonlyMap<string, readonly [number, number]>): Island =>
  buildIsland(islandHash(input, lines, anchors), world, lines, input, anchors, previous);

/* -- Building ---------------------------------------------------------------------------------------------------------------------- */

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const r1 = (v: number): number => Math.round(v * 10) / 10;
const START_CELL = cellId(0, 0);
/** 2026-12-23 — a laboratory's node in the classic geometry (its roads from the towers it needs). */
export const LAB_NODE = '~lab:';
const labNode = (id: string): string => `${LAB_NODE}${id}`;
/** r8 — a region's name stands at least this far from every tower (world units); a building or gate at least this far. */
export const NAME_CLEAR = 2.5 * TOWER_R;
export const SPOT_CLEAR = TOWER_R + BUILDING_R + 1.2 * TOWER_R;

/** Distances to the nearest tower (world units), over a grid. */
function clearanceOf(pos: ReadonlyMap<string, readonly [number, number]>): (x: number, y: number) => number {
  const G = 160;
  const grid = new Map<number, (readonly [number, number])[]>();
  const k = (gx: number, gy: number) => (gx + 32768) * 65536 + (gy + 32768);
  for (const p of pos.values()) { const key = k(Math.floor(p[0] / G), Math.floor(p[1] / G)); const l = grid.get(key); if (l === undefined) grid.set(key, [p]); else l.push(p); }
  return (x, y) => {
    let best = Infinity;
    const gx = Math.floor(x / G), gy = Math.floor(y / G);
    for (let ox = -1; ox <= 1; ox += 1) for (let oy = -1; oy <= 1; oy += 1) for (const p of grid.get(k(gx + ox, gy + oy)) ?? []) best = Math.min(best, Math.hypot(p[0] - x, p[1] - y));
    return Math.min(best, G);
  };
}

function buildIsland(hash: string, world: World, lines: Lines, input: RgInput, anchors: readonly LayerAnchor[], previous?: ReadonlyMap<string, readonly [number, number]>): Island {
  const t0 = now();
  const shape = islandHash(input, lines, anchors, false);
  const map = regionMapOf(input);
  const t1 = now();
  const S = SCALE;
  const xy = (q: number, r: number): [number, number] => { const [x, y] = cellXY(q, r); return [x * S, y * S]; };

  /* Cells: their deepest region and path; Start's cell. */
  const cellPath = new Map<string, readonly string[]>();
  for (const c of map.cells) cellPath.set(cellId(c.q, c.r), c.path);
  cellPath.set(START_CELL, ['~start']);
  const leafOfCell = (id: string): string => { const p = cellPath.get(id); return p === undefined ? '~sea' : p[p.length - 1]!; };
  const home: [number, number] = [0, 0];

  /* Cells per region of every level; per region each cell's distance (in cells) to its edge. */
  const nodeCells = new Map<string, [number, number][]>();
  for (const c of map.cells) for (const k of c.path) { const l = nodeCells.get(k) ?? []; l.push([c.q, c.r]); nodeCells.set(k, l); }
  const depthIn = new Map<string, Map<string, number>>();
  for (const [key, cells] of [...nodeCells].sort((a, b) => byCode(a[0], b[0]))) {
    const inside = new Set(cells.map(([q, r]) => cellId(q, r)));
    const dist = new Map<string, number>();
    let front: string[] = [];
    for (const [q, r] of cells) if (DIRS.some(([dq, dr]) => !inside.has(cellId(q + dq, r + dr)))) { dist.set(cellId(q, r), 0); front.push(cellId(q, r)); }
    while (front.length > 0) {
      const next: string[] = [];
      for (const id of front) {
        const [q, r] = id.split(',').map(Number) as [number, number];
        for (const [dq, dr] of DIRS) { const n = cellId(q + dq, r + dr); if (inside.has(n) && !dist.has(n)) { dist.set(n, dist.get(id)! + 1); next.push(n); } }
      }
      front = next;
    }
    depthIn.set(key, dist);
  }
  /** The cell deepest inside a region, then nearest its centre, scored by `extra` (hex units in, world clearance as needed). */
  const deepest = (key: string, extra: (x: number, y: number, id: string) => number): [number, number] | null => {
    const cells = nodeCells.get(key) ?? [];
    const dist = depthIn.get(key)!;
    let cx = 0, cy = 0;
    for (const [q, r] of cells) { const [x, y] = cellXY(q, r); cx += x; cy += y; }
    cx /= Math.max(1, cells.length); cy /= Math.max(1, cells.length);
    let best: [number, number] | null = null, bs = -Infinity;
    for (const [q, r] of cells) {
      const id = cellId(q, r);
      const [x, y] = cellXY(q, r);
      const s = extra(x, y, id) + (dist.get(id) ?? 0) * 10 - Math.hypot(x - cx, y - cy) / CELL;
      if (s > bs + 1e-9) { bs = s; best = [q, r]; }
    }
    return best;
  };

  /* -- Borders: smoothed pieces shared by fills and lines (from the cells only — the placement keeps towers inside them) -------- */
  /* Round 4: these hex rings are logical only (where a tower may stand); the drawn borders are the fields' arcs below. */
  const { rings } = bordersOf(map, cellPath, leafOfCell, S);

  /* -- 2026-12-19: hubs in EVERY world with regions (owner, reversing "only when asked") — places and clearings before the towers -- */
  const hubs = new Map<string, IslandHub>();
  /* 2026-12-23 (owner): a laboratory stands where a tower with the same prerequisites would stand — never at a hub (below). */
  const labAnchors = anchors.filter((a) => a.kind === 'lab');
  const plan = map.nodes.size > 0 ? hubPlanOf({ nodes: map.nodes, leafOf: map.leafOf, hints: input.hints, anchors: anchors.filter((a) => a.kind !== 'lab') }) : null;
  if (plan !== null) hubsOf(map, plan, nodeCells, (k) => deepest(k, () => 0), xy, home, hubs);
  const clearings = [...hubs.values()].map((h) => ({ x: h.x, y: h.y, r: h.clear }));

  /* -- r8: every tower looks for its place inside its territory (`rgPlace.ts`) ------------------------------------------------ */
  const tp = now();
  const leaves = new Map<string, PlaceLeaf>();
  for (const n of map.nodes.values()) {
    if (n.children.length > 0) continue;
    const d = deepest(n.key, () => 0);
    leaves.set(n.key, { key: n.key, rings: rings.get(n.key) ?? [], entry: [n.entry[0] * S, n.entry[1] * S], deep: d === null ? [n.centre[0] * S, n.centre[1] * S] : xy(d[0], d[1]), cells: (nodeCells.get(n.key) ?? []).map(([q, r]) => xy(q, r)) });
  }
  const depthOf = new Map(input.towers.map((t) => [t.id, t.depth] as const));
  const sets = new Map([...map.nodes.values()].flatMap((n) => (n.children.length > 0 || n.set === undefined ? [] : [[n.key, n.set] as const])));
  const placed = placeTowers({
    towers: [...map.towers.values()].map((t) => ({ id: t.id, leaf: t.leaf, depth: depthOf.get(t.id) ?? 0 })),
    edges: map.edges, leaves, cellR: CELL * S * 0.95, ...(previous === undefined ? {} : { previous }), ...(clearings.length === 0 ? {} : { clearings }), ...(sets.size === 0 ? {} : { sets }),
    /* 2026-12-23: the laboratories after every tower, by what they need (`core`); what they only use pulls softly, `at` pins. */
    ...(labAnchors.length === 0 ? {} : {
      labs: labAnchors.map((a) => ({ id: a.id, needs: a.core ?? [], uses: a.towers.filter((t) => !(a.core ?? []).includes(t)), ...(a.at === undefined ? {} : { at: a.at }) })),
      topOf: new Map([...map.towers.values()].map((t) => [t.leaf, map.regionOf.get(t.id) ?? t.leaf] as const))
    }),
    /* Checks measure the slope room against the old placement (`globalThis.__rgSlopes = false`, its own cache key). */
    ...(noSlopes() ? { slopes: false } : {})
  });
  const pos: Map<string, readonly [number, number]> = placed.pos;
  /* Names, buildings and gates keep clear of the laboratories as of the towers (a laboratory stands like a tower). */
  const clear = clearanceOf(new Map<string, readonly [number, number]>([...pos, ...placed.labs]));
  /** A tower's place in hex units (anchors are placed in hex units, then scaled). */
  const towerAt = (id: string): readonly [number, number] => { const p = pos.get(id)!; return [p[0] / S, p[1] / S]; };
  const tPlaced = now();

  /* -- Name anchors: per region the cell deepest inside (distance to its edge), clear of towers, then nearest its centre --------- */
  const reserved = new Set<string>();
  const nameAt = new Map<string, [number, number]>();
  for (const key of [...nodeCells.keys()].sort(byCode)) {
    const best = deepest(key, (x, y) => { const c = clear(x * S, y * S); return (c < NAME_CLEAR ? -1000 : 0) + Math.min(c, 4 * TOWER_R) / (2 * TOWER_R); });
    if (best !== null) { nameAt.set(key, best); for (const dq of [-1, 0, 1]) reserved.add(cellId(best[0] + dq, best[1])); }
  }

  /* -- Anchors (2026-12-19: things with a hub stand on its ring; the rest as before) --------------------------------------------- */
  for (const h of hubs.values()) { const c = cellAt(h.x / S, h.y / S); const [q, r] = c.split(',').map(Number) as [number, number]; reserved.add(c); for (const [dq, dr] of DIRS) reserved.add(cellId(q + dq, r + dr)); }
  /* The second try for a pinned building in its tower's own region (a small region is all hub): off towers, hub rings and names by a margin. */
  const relaxedOK = (x: number, y: number): boolean => {
    const X = x * S, Y = y * S;
    if (clear(X, Y) < TOWER_R + BUILDING_R + 6) return false;
    for (const h of hubs.values()) if (Math.hypot(h.x - X, h.y - Y) < h.ring + HUB_SAT + BUILDING_R + 4 || Math.hypot(h.x - X, h.y - h.ring - HUB_SAT - 16 - Y) < CELL * S) return false;
    for (const [k, c] of nameAt) { if (hubs.has(k)) continue; const [nx, ny] = xy(c[0], c[1]); if (Math.hypot(nx - X, ny - Y) < CELL * S) return false; }
    return true;
  };
  const anchorOut = placeAnchors(map, anchors.filter((a) => a.kind !== 'lab' && plan?.of.has(a.id) !== true), (id) => { const [q, r] = id.split(',').map(Number) as [number, number]; const [x, y] = xy(q, r); return clear(x, y) < SPOT_CLEAR; }, reserved, cellPath, towerAt, (x, y) => clear(x * S, y * S), relaxedOK);
  const spots = new Map<string, AnchorSpot>();
  for (const [id, a] of anchorOut) spots.set(id, { ...a, x: r1(a.x * S), y: r1(a.y * S) });
  /* 2026-12-23: every laboratory at its own place (one no tower of the map relates to: in the region nearest Start); next to Start only on a map without towers. */
  const depthOf2 = (id: string): number => depthOf.get(id) ?? 0;
  for (const a of [...labAnchors].sort((x, y) => byCode(x.id, y.id))) {
    const p = placed.labs.get(a.id);
    const needOn = (a.core ?? []).filter((t) => map.towers.has(t));
    const tower = a.at !== undefined && map.towers.has(a.at) ? a.at : [...needOn].sort((x, y) => depthOf2(y) - depthOf2(x) || byCode(x, y))[0] ?? a.towers.find((t) => map.towers.has(t)) ?? null;
    if (p !== undefined) spots.set(a.id, { id: a.id, kind: 'lab', form: 'building', x: p[0], y: p[1], tower, leaf: placed.labLeaf.get(a.id) ?? null });
    else spots.set(a.id, { id: a.id, kind: 'lab', form: 'building', x: r1(map.start[0] * S), y: r1((map.start[1] + CELL * 1.2) * S), tower: null, leaf: null });
  }
  for (const h of hubs.values()) for (const sl of h.slots) {
    if (sl.kind === 'intro') continue;
    const a = anchors.find((x) => x.id === sl.id)!;
    const first = a.towers.find((t) => map.towers.has(t)) ?? null;
    spots.set(sl.id, { id: sl.id, kind: a.kind, form: a.kind === 'lab' || a.kind === 'lesson' ? 'building' : 'gate', x: sl.x, y: sl.y, tower: first, leaf: h.key === WORLD_HUB ? null : h.key, hub: h.key });
  }

  /* -- Start roads: to the nearest entry towers that no flow reaches from Start ----------------------------------------------- */
  const fromHome = new Set<string>();
  for (const s of lines.sections.values()) if (s.from === HOME_ID) fromHome.add(s.to);
  const fromStart = (id: string) => Math.hypot(...pos.get(id)!);
  const entries = [...map.towers.values()].filter((t) => (input.towers.find((x) => x.id === t.id)?.needs.filter((n) => map.towers.has(n)).length ?? 0) === 0)
    .sort((a, b) => fromStart(a.id) - fromStart(b.id) || byCode(a.id, b.id));
  const startTo = (entries.length === 0 ? [...map.towers.values()].sort((a, b) => fromStart(a.id) - fromStart(b.id) || byCode(a.id, b.id)) : entries)
    .slice(0, 3).map((t) => t.id).filter((id) => !fromHome.has(id));

  /* -- The classic geometry with every place fixed ------------------------------------------------------------------------------ */
  const t2 = now();
  const gi = geometryInputOf(world, lines);
  const fixedAt: Record<string, readonly [number, number]> = { [HOME_ID]: home };
  for (const [id, p] of pos) fixedAt[id] = p;
  /* 2026-12-23 (ledger L9): from every tower a laboratory builds on, a road leads to it — routed by the same track router as the flows. */
  const labRoads: (readonly [string, string])[] = [];
  for (const a of [...labAnchors].sort((x, y) => byCode(x.id, y.id))) {
    const p = placed.labs.get(a.id);
    if (p === undefined) continue;
    fixedAt[labNode(a.id)] = p;
    for (const t of [...new Set(a.core ?? [])].filter((x) => pos.has(x)).sort(byCode)) labRoads.push([t, labNode(a.id)]);
  }
  const geometry = geometryOf({
    ...gi, places: [...gi.places.filter((p) => pos.has(p.id)).map((p) => ({ id: p.id })), ...[...placed.labs.keys()].sort(byCode).map((id) => ({ id: labNode(id) }))], blocks: [],
    sections: [...gi.sections, ...startTo.map((id) => [HOME_ID, id] as const), ...labRoads], sectionLines: [...(gi.sectionLines ?? []), ...startTo.map(() => '~start'), ...labRoads.map(() => '~lab')],
    previous: fixedAt, mode: 'stable'
  });
  const t3 = now();
  const trackOf = (a: string, b: string) => geometry.tracks.find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
  const roads: { key: string; from: string; to: string; points: number[]; trail?: number }[] = [];
  for (const id of startTo) {
    const tr = trackOf(HOME_ID, id);
    if (tr === undefined) continue;
    const pts = [...tr.points];
    if (tr.a !== HOME_ID) { const rev: number[] = []; for (let i = pts.length - 2; i >= 0; i -= 2) rev.push(pts[i]!, pts[i + 1]!); roads.push({ key: `start:${id}`, from: HOME_ID, to: id, points: rev }); }
    else roads.push({ key: `start:${id}`, from: HOME_ID, to: id, points: pts });
  }
  for (const [t, node] of labRoads) {
    const tr = trackOf(t, node);
    if (tr === undefined) continue;
    const pts = [...tr.points];
    const id = node.slice(LAB_NODE.length);
    if (tr.a !== t) { const rev: number[] = []; for (let i = pts.length - 2; i >= 0; i -= 2) rev.push(pts[i]!, pts[i + 1]!); roads.push({ key: `lab:${id}:${t}`, from: t, to: id, points: rev }); }
    else roads.push({ key: `lab:${id}:${t}`, from: t, to: id, points: pts });
  }
  for (const a of spots.values()) {
    if (a.form !== 'harbour' || a.tower === null) continue;
    const p = pos.get(a.tower)!;
    const d = Math.hypot(p[0] - a.x, p[1] - a.y) || 1;
    roads.push({ key: `harbour:${a.id}`, from: a.id, to: a.tower, points: [a.x, a.y, r1(p[0] - ((p[0] - a.x) / d) * TOWER_R), r1(p[1] - ((p[1] - a.y) / d) * TOWER_R)] });
  }

  /* -- 2026-12-25: the trails — every track and harbour road bundled once (`rgTrails.ts`); the roads follow them ----------------- */
  const tTrails = now();
  const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const trailOf = new Map<string, number>();
  geometry.tracks.forEach((t, i) => { if (!trailOf.has(pairOf(t.a, t.b))) trailOf.set(pairOf(t.a, t.b), i); });
  const harbours = roads.filter((r) => r.key.startsWith('harbour:'));
  const trailIn: TrailIn[] = [...geometry.tracks.map((t) => ({ points: t.points, a: t.a, b: t.b })), ...harbours.map((r) => ({ points: r.points, a: r.from, b: r.to }))];
  const trails = trailsOf(trailIn, Object.keys(geometry.radii).sort(byCode).filter((id) => geometry.positions[id] !== undefined).map((id) => ({ id, x: geometry.positions[id]![0], y: geometry.positions[id]![1], r: geometry.radii[id]! })));
  /** A trail's drawn line from place `from` (its own direction when the input path starts there). */
  const trailLine = (k: number, fromStart: boolean): number[] => { const p = trails.drawn[k]!; if (fromStart) return [...p]; const rev: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) rev.push(p[i]!, p[i + 1]!); return rev; };
  for (const r of roads) {
    const k = r.key.startsWith('harbour:') ? geometry.tracks.length + harbours.indexOf(r) : trailOf.get(pairOf(r.key.startsWith('lab:') ? r.from : HOME_ID, r.key.startsWith('lab:') ? labNode(r.to) : r.to));
    if (k === undefined || k < 0) continue;
    r.points = trailLine(k, trailIn[k]!.a === (r.key.startsWith('lab:') ? r.from : r.key.startsWith('harbour:') ? r.from : HOME_ID));
    r.trail = k;
  }
  const tTrailsMs = now() - tTrails;

  /* -- Ground: the classic island around towers, roads and buildings; the territory cells go to the terrain as a soft field -------- */
  const territory: { x: number; y: number; r: number }[] = [];
  for (const c of map.cells) { const [x, y] = xy(c.q, c.r); territory.push({ x, y, r: CELL * S }); }
  /* Start's own cell is land of the territories too (no lake around Start). */
  territory.push({ x: home[0], y: home[1], r: CELL * S });
  /*
    r8: one landmass. Towers stand ≥ a radius inside their border now, so their shore no longer bridges the narrow sea between
    regions: a sea cell with land on at least 3 of its 6 sides becomes land too (twice — gaps up to two cells close; bays stay).
  */
  const solid = new Set(cellPath.keys());
  for (let pass = 0; pass < 2; pass += 1) {
    const add: string[] = [];
    const seen = new Set<string>();
    for (const id of [...solid].sort(byCode)) {
      const [q, r] = id.split(',').map(Number) as [number, number];
      for (const [dq, dr] of DIRS) {
        const n = cellId(q + dq, r + dr);
        if (solid.has(n) || seen.has(n)) continue;
        seen.add(n);
        const [nq, nr] = [q + dq, r + dr];
        if (DIRS.filter(([eq, er]) => solid.has(cellId(nq + eq, nr + er))).length >= 3) add.push(n);
      }
    }
    for (const id of add) { solid.add(id); const [q, r] = id.split(',').map(Number) as [number, number]; const [x, y] = xy(q, r); territory.push({ x, y, r: CELL * S }); }
  }
  const ground: IslandInput = {
    places: [...[...pos.values()].map(([x, y]) => ({ x, y, r: TOWER_R })), ...[...spots.values()].map((a) => ({ x: a.x, y: a.y, r: a.kind === 'lab' && a.leaf !== null ? TOWER_R : BUILDING_R })), ...[...hubs.values()].map((h) => ({ x: h.x, y: h.y, r: h.ring }))],
    home: { x: home[0], y: home[1], r: geometry.radii[HOME_ID] ?? TOWER_R * 0.85 },
    /* 2026-12-25: the trails as laid (each stretch of ground once): the land along them, no tree on them. */
    tracks: trails.strands.map((st) => ({ points: st.points })),
    territory
  };

  /* -- Round 4: the territory — fields, one graph of border arcs, heights from prerequisites (`rgFields.ts`) ----------------------- */
  const tf = now();
  const coastWarp = warpOf(warpSeed(shape), CELL * S * Math.sqrt(3));
  const qOf = new Map(input.towers.map((t) => [t.id, t.questions ?? 1] as const));
  const paths = new Map<string, string[]>();
  const pathOf = (leaf: string): string[] => { let p = paths.get(leaf); if (p === undefined) { p = pathTo(map, leaf); paths.set(leaf, p); } return p; };
  const fields = fieldsOf({
    towers: input.towers.filter((t) => map.towers.has(t.id) && pos.has(t.id)).map((t) => ({ id: t.id, leaf: map.towers.get(t.id)!.leaf, x: pos.get(t.id)![0], y: pos.get(t.id)![1], weight: qOf.get(t.id) ?? 1, needs: t.needs })),
    /* 2026-12-23: every laboratory its own field, as high as a tower's with the same prerequisites (after the towers' fields). */
    labs: [...placed.labs].sort((a, b) => byCode(a[0], b[0])).map(([id, p]) => ({ id, leaf: placed.labLeaf.get(id)!, x: p[0], y: p[1], needs: labAnchors.find((a) => a.id === id)?.core ?? [] })),
    home, land: territory.map((c) => [c.x, c.y, c.r * 1.25] as const), pathOf, seed: warpSeed(shape), towerR: TOWER_R,
    /* The 3D coast's own warp (m3Model.softOf: the same seed, the cell spacing): the fields reach the land it draws. */
    coast: { at: coastWarp.at, reach: 1.4 * coastWarp.spacing, pad: 0.6 * coastWarp.spacing },
    /* 2026-12-19 (owner, evening): every region's hub has its own area inside its region, no border within a margin of it. */
    clearings: [...hubs.values()].filter((h) => h.key !== WORLD_HUB).map((h) => ({ x: h.x, y: h.y, r: hubArea(h) + HUB_AREA_MARGIN, region: h.key }))
  });
  const sideKey = (l: number): string => (l === SEA ? '~sea' : l === START ? '~start' : fields.leaf[l]!);
  const edges: IslandEdge[] = [];
  for (const a of fields.arcs) {
    if (a.kind === 'field') continue;
    const ka = sideKey(a.left), kb = sideKey(a.right);
    const parent = a.kind === 'region' && a.depth > 0 ? pathOf(ka)[a.depth - 1] ?? null : null;
    edges.push({ points: a.points, depth: a.kind === 'region' ? a.depth : 0, coast: a.kind === 'coast', a: ka, b: kb, parent });
  }
  const leafRings = new Map<string, number[][]>();
  {
    const byLeaf = new Map<string, Set<number>>();
    fields.leaf.forEach((lf, i) => { const s = byLeaf.get(lf) ?? new Set<number>(); s.add(i); byLeaf.set(lf, s); });
    const arcIds = new Map<string, number[]>();
    fields.arcs.forEach((a, i) => { for (const l of [a.left, a.right]) if (l >= 0) { const k = fields.leaf[l]!; const L = arcIds.get(k) ?? []; L.push(i); arcIds.set(k, L); } });
    for (const [lf, set] of byLeaf) leafRings.set(lf, ringsOf(fields.arcs, arcIds.get(lf) ?? [], (l) => set.has(l)));
  }
  const tFields = now() - tf;

  /* -- Regions: name anchors, sizes, rings ---------------------------------------------------------------------------------------- */
  const areas = new Map<string, IslandArea>();
  for (const n of map.nodes.values()) {
    const cells = nodeCells.get(n.key) ?? [];
    const hub = hubs.get(n.key);
    /* 2026-12-19: with hubs the name (and its badge) stands on a plate next to the hub, below it. */
    const at = hub !== undefined ? undefined : nameAt.get(n.key);
    const kids = n.children.map((k) => nodeCells.get(k)?.length ?? 0);
    areas.set(n.key, {
      key: n.key, parent: n.parent, level: n.level, leaf: n.children.length === 0, rings: n.children.length === 0 ? leafRings.get(n.key) ?? [] : [],
      placeRings: n.children.length === 0 ? rings.get(n.key) ?? [] : [],
      at: hub !== undefined ? [hub.x, r1(hub.y - hub.ring - HUB_SAT - 16)] : at === undefined ? [n.centre[0] * S, n.centre[1] * S] : xy(at[0], at[1]),
      radius: radiusOf(cells.length) * S, kidRadius: kids.length === 0 ? 0 : radiusOf(Math.max(...kids)) * S, cells: cells.length
    });
  }

  /* -- Connectors: per level, per pair of neighbours ---------------------------------------------------------------------------- */
  const connectors = connectorsOf(map, edges);

  const xs: number[] = [], ys: number[] = [];
  for (const c of map.cells) { const [x, y] = xy(c.q, c.r); xs.push(x); ys.push(y); }
  const pad = CELL * S * 2;
  const box: [number, number, number, number] = xs.length === 0 ? [-200, -200, 200, 200] : [Math.min(0, ...xs) - pad, Math.min(0, ...ys) - pad, Math.max(0, ...xs) + pad, Math.max(0, ...ys) + pad];
  const t4 = now();
  return {
    hash, shape, map, scale: S, pos, home, geometry, ground, anchors: spots, hubs, ...(input.hints.look === undefined ? {} : { look: input.hints.look }), areas, edges, fields, connectors, roads, trails, trailOf, box,
    placement: { sites: placed.sites, fallback: placed.fallback, closePairs: placed.closePairs, outside: placed.outside, inClearings: placed.inClearings, labs: placed.labStats },
    ms: { regions: map.ms.regions, layout: map.ms.layout + (t2 - t1) - (tPlaced - tp), place: placed.ms, geometry: t3 - t2, fields: tFields, trails: tTrailsMs, total: t4 - t0 }
  };
}

/* -- Hubs (2026-12-19) --------------------------------------------------------------------------------------------------------------- */

/** A hub's plaza: 1.5 tower radii for a region of towers, larger for a group and the world. */
export const HUB_R = 1.5 * TOWER_R;
const HUB_GROUP = 1.35;
/** A satellite's radius on the ring (world units). */
export const HUB_SAT = 9;
/** 2026-12-19 (owner, evening) — a hub's own area (its plaza, ring and satellites) and the margin every border keeps from it. */
export const hubArea = (h: Pick<IslandHub, 'ring'>): number => h.ring + HUB_SAT + 4;
export const HUB_AREA_MARGIN = 8;

/**
 * Every region's hub: a region of towers at its cell deepest inside (then nearest its centre); a group where its parts meet (the
 * centroid of its parts' hubs — kept on its own land, and pushed clear of its parts' hubs); the world at Start. Satellites on the
 * ring in the plan's fixed order, the intro last, the first at the top, clockwise.
 */
function hubsOf(map: RgMap, plan: ReturnType<typeof hubPlanOf>, nodeCells: ReadonlyMap<string, [number, number][]>, deepestCell: (key: string) => [number, number] | null,
  xy: (q: number, r: number) => [number, number], home: readonly [number, number], out: Map<string, IslandHub>): void {
  const at = new Map<string, [number, number]>();
  const byDepth = [...map.nodes.values()].sort((a, b) => b.level - a.level || byCode(a.key, b.key));
  for (const n of byDepth) {
    if (n.children.length === 0) { const d = deepestCell(n.key); at.set(n.key, d === null ? [n.centre[0] * SCALE, n.centre[1] * SCALE] : xy(d[0], d[1])); continue; }
    const kids = n.children.map((k) => at.get(k)).filter((p): p is [number, number] => p !== undefined);
    let x = kids.reduce((s2, p) => s2 + p[0], 0) / Math.max(1, kids.length), y = kids.reduce((s2, p) => s2 + p[1], 0) / Math.max(1, kids.length);
    const cells = nodeCells.get(n.key) ?? [];
    const mine = new Set(cells.map(([q, r]) => cellId(q, r)));
    if (!mine.has(cellAt(x / SCALE, y / SCALE)) && cells.length > 0) {
      const best = cells.map((c) => xy(c[0], c[1])).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y) || p[0] - q[0] || p[1] - q[1])[0]!;
      x = best[0]; y = best[1];
    }
    at.set(n.key, [x, y]);
  }
  const size = (key: string): { r: number; ring: number; clear: number; group: boolean; level: number } => {
    const n = map.nodes.get(key);
    const group = n === undefined || n.children.length > 0;
    const r = HUB_R * (group ? HUB_GROUP : 1);
    const ring = r + 6;
    return { r, ring, clear: ring + HUB_SAT + TOWER_R + 6, group, level: n?.level ?? -1 };
  };
  /* A group's hub stays clear of its parts' hubs (a few pushes away from the nearest; parts never move). */
  for (const n of [...map.nodes.values()].filter((x) => x.children.length > 0).sort((a, b) => b.level - a.level || byCode(a.key, b.key))) {
    const p = at.get(n.key)!;
    const mine = size(n.key);
    for (let k = 0; k < 6; k += 1) {
      let worst: [number, number, number] | null = null;
      for (const c of n.children) {
        const q = at.get(c); if (q === undefined) continue;
        const need = (mine.clear + size(c).clear) * 0.7, d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < need && (worst === null || need - d > worst[2])) worst = [q[0], q[1], need - d];
      }
      if (worst === null) break;
      const dx = p[0] - worst[0], dy = p[1] - worst[1], d = Math.hypot(dx, dy) || 1;
      p[0] += (dx / d) * worst[2]; p[1] += (dy / d) * worst[2];
    }
  }
  at.set(WORLD_HUB, [home[0], home[1]]);
  const ranks = hubRanks(map.nodes.keys(), (k) => map.nodes.get(k)?.children ?? []);
  for (const [key, p] of [...at].sort((a, b) => byCode(a[0], b[0]))) {
    const sz = size(key);
    const list: { id: string; kind: HubSlotKind }[] = [...(plan.things.get(key) ?? [])];
    const intro = plan.intro.get(key);
    if (intro !== undefined) list.push({ id: intro, kind: 'intro' });
    const slots = list.map((th, k) => {
      const a = Math.PI / 2 - (2 * Math.PI * k) / Math.max(1, list.length);
      return { id: th.id, kind: th.kind, x: r1(p[0] + Math.cos(a) * sz.ring), y: r1(p[1] + Math.sin(a) * sz.ring) };
    });
    out.set(key, { key, level: key === WORLD_HUB ? -1 : sz.level, rank: key === WORLD_HUB ? 'world' : ranks.get(key) ?? 0, group: sz.group, x: r1(p[0]), y: r1(p[1]), r: sz.r, ring: sz.ring, clear: sz.clear, slots, ...(intro === undefined ? {} : { intro }) });
  }
}

/* -- Anchors ----------------------------------------------------------------------------------------------------------------------- */

/**
 * Fixed places for layer anchors (hex units, not scaled). Labs and lessons: a building on a free cell of the deepest region of their
 * base tower (`at`, else the tower nearest the centre of their towers) — inner cells first, never a tower cell, a name anchor or
 * another anchor; else the nearest such cell of its parent regions; else half-way between the tower and its region's centre.
 * Stories: where the route starts — a harbour on the coast when the first tower is at most two cells from the
 * sea, else a free cell next to the first tower, else beside it.
 * r8: towers stand anywhere in their territory — `blocked` (a cell too near a tower), `towerAt` (a tower's place, hex units) and
 * `clearOf` (world distance to the nearest tower from a point in hex units) replace the tower cells.
 */
export function placeAnchors(map: RgMap, anchors: readonly LayerAnchor[], blocked: (cell: string) => boolean, reserved: ReadonlySet<string>, cellPath: ReadonlyMap<string, readonly string[]>,
  towerAt: (id: string) => readonly [number, number], clearOf: (x: number, y: number) => number, relaxedOK: (x: number, y: number) => boolean = (x, y) => clearOf(x, y) >= TOWER_R + BUILDING_R + 6): Map<string, AnchorSpot> {
  const used = new Set<string>();
  const out = new Map<string, AnchorSpot>();
  const leafOf = (id: string): string | null => { const p = cellPath.get(id); return p === undefined ? null : p[p.length - 1]!; };
  const isLand = (id: string): boolean => cellPath.has(id);
  const takenOK = (id: string): boolean => isLand(id) && id !== START_CELL && !blocked(id) && !reserved.has(id) && !used.has(id);
  /* The free ring around Start is land on the ground (Start's own island), never sea. */
  const nearStart = (id: string): boolean => { const [q, r] = id.split(',').map(Number) as [number, number]; return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 1; };
  const nbOf = (id: string): string[] => { const [q, r] = id.split(',').map(Number) as [number, number]; return DIRS.map(([dq, dr]) => cellId(q + dq, r + dr)); };
  const sorted = [...anchors].sort((a, b) => byCode(a.kind, b.kind) || byCode(a.id, b.id));
  const T = (id: string) => { const [x, y] = towerAt(id); return { x, y, leaf: map.towers.get(id)!.leaf }; };
  /* The cells around a cell up to `rings` steps (nearest ring first). */
  const around = (id: string, rings: number): string[][] => {
    const out2: string[][] = [[id]];
    const seen = new Set([id]);
    let front = [id];
    for (let k = 0; k < rings; k += 1) {
      const next: string[] = [];
      for (const c of front) for (const nb of nbOf(c)) if (!seen.has(nb)) { seen.add(nb); next.push(nb); }
      out2.push(next.sort(byCode));
      front = next;
    }
    return out2;
  };
  for (const a of sorted) {
    const towers = a.towers.filter((t) => map.towers.has(t));
    const atTower = a.at !== undefined && map.towers.has(a.at) ? a.at : null;
    if (towers.length === 0 && atTower === null) { out.set(a.id, { id: a.id, kind: a.kind, form: a.kind === 'lab' || a.kind === 'lesson' ? 'building' : 'gate', x: map.start[0], y: map.start[1] + CELL * 1.2, tower: null, leaf: null }); continue; }
    if (a.kind === 'lab' || a.kind === 'lesson') {
      let base = atTower;
      if (base === null) {
        let cx = 0, cy = 0;
        for (const t of towers) { const tw = T(t); cx += tw.x; cy += tw.y; }
        cx /= towers.length; cy /= towers.length;
        base = [...towers].sort((p, q) => { const a1 = T(p), b1 = T(q); return Math.hypot(a1.x - cx, a1.y - cy) - Math.hypot(b1.x - cx, b1.y - cy) || byCode(p, q); })[0]!;
      }
      const tw = T(base);
      const chain: string[] = [];
      for (let k: string | null = tw.leaf; k !== null; k = map.nodes.get(k)?.parent ?? null) chain.push(k);
      let spot: { id: string; x: number; y: number } | null = null;
      /* 2026-12-19: hubs everywhere take the middle of a region — the tower's own region first with the full clearance, then with
         the least one (off towers by a margin), only then a region higher up (where a building may fall outside its tower's field). */
      const tries = [...chain.slice(0, 1).flatMap((r) => [[r, false], [r, true]] as const), ...chain.slice(1).map((r) => [r, false] as const)];
      for (const [region, relaxed] of tries) {
        const cand: { id: string; x: number; y: number; d: number }[] = [];
        for (const c of map.cells) {
          if (!c.path.includes(region)) continue;
          const id = cellId(c.q, c.r);
          const [x, y] = cellXY(c.q, c.r);
          if (relaxed ? !(isLand(id) && id !== START_CELL && !used.has(id) && relaxedOK(x, y)) : !takenOK(id)) continue;
          const rim = nbOf(id).some((n) => leafOf(n) !== leafOf(id));
          cand.push({ id, x, y, d: Math.hypot(x - tw.x, y - tw.y) + (rim ? CELL * 6 : 0) });
        }
        cand.sort((p, q) => p.d - q.d || byCode(p.id, q.id));
        if (cand.length > 0) { spot = cand[0]!; break; }
      }
      if (spot !== null) { used.add(spot.id); out.set(a.id, { id: a.id, kind: a.kind, form: 'building', x: spot.x, y: spot.y, tower: base, leaf: leafOf(spot.id) }); continue; }
      const lc = map.nodes.get(tw.leaf)!.centre;
      out.set(a.id, { id: a.id, kind: a.kind, form: 'building', x: (tw.x + lc[0]) / 2 + CELL * 0.4, y: (tw.y + lc[1]) / 2, tower: base, leaf: tw.leaf });
      continue;
    }
    /* A route: its first tower. */
    const first = atTower ?? towers[0]!;
    const tw = T(first);
    const here = cellAt(tw.x, tw.y);
    /* The sea within two cells: the edge between the nearest land cell and the sea, a little outside (clear of every tower). */
    let harbour: { x: number; y: number; sea: string } | null = null;
    let bd = Infinity;
    const near = a.edge === true ? new Set<string>(cellPath.keys()) : new Set<string>([here, ...nbOf(here)]);
    for (const id of near) {
      if (!isLand(id) || id === START_CELL) continue;
      const [q, r] = id.split(',').map(Number) as [number, number];
      DIRS.forEach(([dq, dr], i) => {
        const n = cellId(q + dq, r + dr);
        if (isLand(n) || nearStart(n) || used.has(`h:${n}`)) return;
        const cs = cellCorners(q, r);
        const [c0, c1] = EDGE[i]!;
        const mx = (cs[c0]![0] + cs[c1]![0]) / 2, my = (cs[c0]![1] + cs[c1]![1]) / 2;
        const [cx, cy] = cellXY(q, r);
        const x = mx + (mx - cx) * 0.35, y = my + (my - cy) * 0.35;
        if (clearOf(x, y) < TOWER_R + BUILDING_R + 8) return;
        const d = Math.hypot(x - tw.x, y - tw.y);
        if (d < bd - 1e-6) { bd = d; harbour = { x, y, sea: n }; }
      });
    }
    if (harbour !== null) { const h = harbour as { x: number; y: number; sea: string }; used.add(`h:${h.sea}`); out.set(a.id, { id: a.id, kind: a.kind, form: 'harbour', x: h.x, y: h.y, tower: first, leaf: tw.leaf }); continue; }
    /* A gate: the free cell nearest the tower, its own cell's ring first, then the next. */
    let nb: string | undefined;
    for (const ring of around(here, 2)) {
      nb = ring.filter(takenOK).sort((p, q) => {
        const [pq, pr] = p.split(',').map(Number) as [number, number], [qq, qr] = q.split(',').map(Number) as [number, number];
        const [px, py] = cellXY(pq, pr), [qx, qy] = cellXY(qq, qr);
        return Math.hypot(px - tw.x, py - tw.y) - Math.hypot(qx - tw.x, qy - tw.y) || byCode(p, q);
      })[0];
      if (nb !== undefined) break;
    }
    if (nb !== undefined) {
      used.add(nb);
      const [q, r] = nb.split(',').map(Number) as [number, number];
      const [x, y] = cellXY(q, r);
      out.set(a.id, { id: a.id, kind: a.kind, form: 'gate', x, y, tower: first, leaf: leafOf(nb) });
      continue;
    }
    /* Beside the tower, towards Start. */
    const d = Math.hypot(tw.x, tw.y) || 1;
    out.set(a.id, { id: a.id, kind: a.kind, form: 'gate', x: tw.x - (tw.x / d) * CELL * 0.75, y: tw.y - (tw.y / d) * CELL * 0.75, tower: first, leaf: tw.leaf });
  }
  return out;
}

/* -- Borders --------------------------------------------------------------------------------------------------------------------------- */

/**
 * Every edge between cells of different deepest regions (or land and sea) as one smoothed piece. Corners where exactly two border
 * edges meet are averaged once; a corner where three meet keeps the two most important ones smooth (the third ends on their curve)
 * — or stays a sharp junction when all three are equal. Each edge: the curve from its first corner's join point through its middle
 * to its second corner's join point; rings of the deepest regions are the same pieces in walking order.
 */
function bordersOf(map: RgMap, cellPath: ReadonlyMap<string, readonly string[]>, leafOfCell: (id: string) => string, S: number): { edges: IslandEdge[]; rings: Map<string, number[][]> } {
  const cornerKey = (x: number, y: number) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
  const cornerPos = new Map<string, [number, number]>();
  type E = { id: number; a: string; b: string; ca: string; cb: string; imp: number; coast: boolean; parent: string | null };
  const list: E[] = [];
  const byPair = new Map<string, number>();
  const directed = new Map<string, { from: string; to: string; edge: number }[]>();
  const importance = (pa: readonly string[] | undefined, pb: readonly string[] | undefined): { imp: number; coast: boolean; parent: string | null } => {
    if (pa === undefined || pb === undefined) return { imp: -1, coast: true, parent: null };
    let i = 0;
    while (i < pa.length && i < pb.length && pa[i] === pb[i]) i += 1;
    return { imp: i, coast: false, parent: i === 0 ? null : pa[i - 1]! };
  };
  const land = [...cellPath.keys()].sort(byCode);
  for (const id of land) {
    const [q, r] = id.split(',').map(Number) as [number, number];
    const mine = leafOfCell(id);
    const corners = cellCorners(q, r);
    DIRS.forEach(([dq, dr], i) => {
      const n = cellId(q + dq, r + dr);
      const other = leafOfCell(n);
      if (other === mine) return;
      const [ia, ib] = EDGE[i]!;
      const pa = corners[ia]!, pb = corners[ib]!;
      const ka = cornerKey(pa[0], pa[1]), kb = cornerKey(pb[0], pb[1]);
      if (!cornerPos.has(ka)) cornerPos.set(ka, [pa[0] * S, pa[1] * S]);
      if (!cornerPos.has(kb)) cornerPos.set(kb, [pb[0] * S, pb[1] * S]);
      const pk = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      let e = byPair.get(pk);
      if (e === undefined) {
        const im = importance(cellPath.get(id), cellPath.get(n));
        e = list.length;
        list.push({ id: e, a: mine, b: other, ca: ka, cb: kb, imp: im.imp, coast: im.coast, parent: im.parent });
        byPair.set(pk, e);
      }
      if (mine !== '~start') { const l = directed.get(mine) ?? []; l.push({ from: ka, to: kb, edge: e }); directed.set(mine, l); }
    });
  }
  /* Corner → its border edges; the major pair. */
  const at = new Map<string, number[]>();
  for (const e of list) for (const c of [e.ca, e.cb]) { const l = at.get(c) ?? []; l.push(e.id); at.set(c, l); }
  const major = new Map<string, readonly [number, number] | null>();
  for (const [c, es] of at) {
    if (es.length === 2) { major.set(c, [es[0]!, es[1]!]); continue; }
    if (es.length !== 3) { major.set(c, null); continue; }
    const s = [...es].sort((x, y) => list[x]!.imp - list[y]!.imp);
    major.set(c, list[s[0]!]!.imp === list[s[1]!]!.imp && list[s[1]!]!.imp < list[s[2]!]!.imp ? [s[0]!, s[1]!] : null);
  }
  /* One round of averaging along the major pair. */
  const other = (e: E, c: string): string => (e.ca === c ? e.cb : e.ca);
  const P = new Map<string, [number, number]>();
  for (const [c, p] of cornerPos) {
    const m = major.get(c);
    if (m === null || m === undefined) { P.set(c, p); continue; }
    const a = cornerPos.get(other(list[m[0]]!, c))!, b = cornerPos.get(other(list[m[1]]!, c))!;
    P.set(c, [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]);
  }
  const mid = (e: E): [number, number] => { const a = P.get(e.ca)!, b = P.get(e.cb)!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  /** From the join point at corner c to the middle of edge e. */
  const half = (c: string, e: E): number[] => {
    const X = P.get(c)!;
    const me = mid(e);
    const m = major.get(c);
    if (m === null || m === undefined) return [X[0], X[1], me[0], me[1]];
    const f = list[m[0] === e.id ? m[1] : m[0]]!;
    const mf = mid(f);
    const Q: [number, number] = [0.25 * mf[0] + 0.5 * X[0] + 0.25 * me[0], 0.25 * mf[1] + 0.5 * X[1] + 0.25 * me[1]];
    if (m[0] !== e.id && m[1] !== e.id) return [Q[0], Q[1], me[0], me[1]];
    const C: [number, number] = [(X[0] + me[0]) / 2, (X[1] + me[1]) / 2];
    const out: number[] = [];
    for (let k = 0; k <= 3; k += 1) {
      const t = k / 3, u = 1 - t;
      out.push(u * u * Q[0] + 2 * u * t * C[0] + t * t * me[0], u * u * Q[1] + 2 * u * t * C[1] + t * t * me[1]);
    }
    return out;
  };
  const pieces: number[][] = list.map((e) => {
    const a = half(e.ca, e), b = half(e.cb, e);
    const out: number[] = [];
    for (let i = a.length - 2; i >= 0; i -= 2) out.push(r1(a[i]!), r1(a[i + 1]!));
    for (let i = 2; i < b.length; i += 2) out.push(r1(b[i]!), r1(b[i + 1]!));
    return out;
  });
  const edges: IslandEdge[] = list.map((e) => ({ points: pieces[e.id]!, depth: Math.max(0, e.imp), coast: e.coast, a: e.a, b: e.b, parent: e.parent }));
  /* Rings of each deepest region: its directed edges walked corner to corner. */
  const rings = new Map<string, number[][]>();
  for (const [leaf, des] of directed) {
    const next = new Map<string, { from: string; to: string; edge: number }>();
    for (const d of des) next.set(d.from, d);
    const done = new Set<string>();
    const out: number[][] = [];
    for (const d0 of des.slice().sort((x, y) => byCode(x.from, y.from))) {
      if (done.has(d0.from)) continue;
      const ring: number[] = [];
      let d: typeof d0 | undefined = d0;
      for (let guard = 0; d !== undefined && !done.has(d.from) && guard < 100000; guard += 1) {
        done.add(d.from);
        const e = list[d.edge]!;
        const pts = pieces[d.edge]!;
        const forward = e.ca === d.from;
        const seq: number[] = [];
        if (forward) seq.push(...pts); else for (let i = pts.length - 2; i >= 0; i -= 2) seq.push(pts[i]!, pts[i + 1]!);
        const startAt = ring.length >= 2 && ring[ring.length - 2] === seq[0] && ring[ring.length - 1] === seq[1] ? 2 : 0;
        for (let i = startAt; i < seq.length; i += 1) ring.push(seq[i]!);
        d = next.get(d.to);
      }
      if (ring.length >= 6) out.push(ring);
    }
    rings.set(leaf, out);
  }
  void map;
  return { edges, rings };
}

/* -- Connectors -------------------------------------------------------------------------------------------------------------------- */

function connectorsOf(map: RgMap, edges: readonly IslandEdge[]): IslandConnector[] {
  const pathOf = (leaf: string): string[] => { const out: string[] = []; for (let k: string | null = leaf; k !== null && out.length < 12; k = map.nodes.get(k)?.parent ?? null) out.unshift(k); return out; };
  const paths = new Map<string, string[]>();
  const P = (leaf: string) => { let p = paths.get(leaf); if (p === undefined) { p = pathOf(leaf); paths.set(leaf, p); } return p; };
  /* Sibling pair of a crossing: where the two paths split. */
  const split = (la: string, lb: string): { a: string; b: string; parent: string | null } | null => {
    const pa = P(la), pb = P(lb);
    let i = 0;
    while (i < pa.length && i < pb.length && pa[i] === pb[i]) i += 1;
    if (i >= pa.length || i >= pb.length) return null;
    return { a: pa[i]!, b: pb[i]!, parent: i === 0 ? null : pa[i - 1]! };
  };
  const pk = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);
  const weights = new Map<string, { a: string; b: string; parent: string | null; f: number; k: number }>();
  for (const [n, t] of map.edges) {
    const la = map.leafOf.get(n), lb = map.leafOf.get(t);
    if (la === undefined || lb === undefined || la === lb) continue;
    const s = split(la, lb);
    if (s === null) continue;
    const key = pk(s.a, s.b);
    const w = weights.get(key) ?? { a: s.a < s.b ? s.a : s.b, b: s.a < s.b ? s.b : s.a, parent: s.parent, f: 0, k: 0 };
    if (s.a === w.a) w.f += 1; else w.k += 1;
    weights.set(key, w);
  }
  const shared = new Map<string, [number, number][]>();
  for (const e of edges) {
    if (e.coast || e.a.startsWith('~') || e.b.startsWith('~')) continue;
    const s = split(e.a, e.b);
    if (s === null) continue;
    const key = pk(s.a, s.b);
    const n = e.points.length / 2;
    const i = Math.floor(n / 2) * 2;
    const l = shared.get(key) ?? [];
    l.push([e.points[i]!, e.points[i + 1]!]);
    shared.set(key, l);
  }
  const out: IslandConnector[] = [];
  for (const [key, w] of [...weights].sort((x, y) => byCode(x[0], y[0]))) {
    const mids = shared.get(key);
    if (mids === undefined || mids.length === 0) continue;
    const mx = mids.reduce((s, p) => s + p[0], 0) / mids.length, my = mids.reduce((s, p) => s + p[1], 0) / mids.length;
    const at = [...mids].sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my) || p[0] - q[0] || p[1] - q[1])[0]!;
    const ca = map.nodes.get(w.a)!.centre, cb = map.nodes.get(w.b)!.centre;
    out.push({ key: `${w.a}|${w.b}`, parent: w.parent, a: w.a, b: w.b, x: at[0], y: at[1], angle: Math.atan2(cb[1] - ca[1], cb[0] - ca[0]), forward: w.f, back: w.k });
  }
  return out;
}
