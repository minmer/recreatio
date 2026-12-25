/**
 * 2026-12-18 (round 3) — WHAT THE MAP HANDS THE RENDERER, as pure functions (the view only holds the choices; the check
 * runs these directly): the scene on the island (`viewScene`) and the region layer (`regionLayerOf`). Neither moves anything —
 * positions come from the island alone; a focus, a lens, a chosen tower or a chosen layer item (story, lab, lesson)
 * only changes what is strong and what is faded.
 */

import { GROUP_TINT_MAX, roleColour, storyPalette, type Rgb } from '../wmColors';
import type { Scene, SceneTrails } from '../wmScene';
import { LINE_BREAKS } from '../wmLod';
import { trailsOf, type TrailIn } from './rgTrails';
import type { Lines } from '../wmTypes';
import { cellAt, pathTo, type RgCell, type RgInput, type RgMap } from './rgBuild';
import { fieldAt, seaAt } from './rgFields';
import { FLAT, FULL, sharesOf, type ChainMark, type HubMark, type MusterMark, type RegionBadge, type RegionBuilding, type RegionLayer, type RouteMark, type StopMark } from './rgDraw';
import { chainOf, helperFigures, helperOf, walkOf, wayOf, type HelperState } from './rgEffort';
import { TOWER_R, type Island, type LayerAnchor } from './rgIsland';
import { storyWaits, type MapLayers } from './rgLayers';
import { WORLD_HUB } from './rgHubs';
import type { LensLine, TowerLook } from './rgLenses';

/** Tower names per screen at most: a region of regions (level 1, only the important ones) and a region of towers (level 2). */
export const NAME_BUDGET_L1 = 5;
export const NAME_BUDGET_L2 = 12;

const NO_BLOCKS: Scene['blocks'] = [];

/** A chosen item of a layer. */
export interface LayerItem { readonly kind: 'story' | 'lab' | 'lesson'; readonly id: string }

/** Route colours when a story names none — 2026-12-19 (§4): the story palette (magenta, then lime; dark values, the renderer takes the light variant on light land). */
export const ROUTE_COLOURS: readonly Rgb[] = storyPalette('dark');
/** Lessons: the class violet (dark value). */
const LESSON_COLOUR: Rgb = roleColour('klass', 'dark');

/** "#rgb" / "#rrggbb" → colour, else null. */
export function hexRgb(h: string | undefined): Rgb | null {
  if (h === undefined) return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h.trim());
  if (m === null) return null;
  const s = m[1]!.length === 3 ? m[1]!.split('').map((x) => x + x).join('') : m[1]!;
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

/** The colour of a story's route (its own, else by its index). */
export const storyColour = (layers: MapLayers, id: string): Rgb => {
  const k = layers.stories.findIndex((s) => s.id === id);
  return hexRgb(layers.stories[k]?.colour) ?? ROUTE_COLOURS[Math.max(0, k) % ROUTE_COLOURS.length]!;
};

/**
 * 2026-12-25 (owner) — the stories and laboratories not open to the learner yet (`RegionLayer.closed`: each keeps its own symbol and
 * gets a small lock): a story by the map's rule (`storyWaits` — MapView puts its person's lock in place of it where the person asks
 * first, GUARDIANS-ORDER §7), a laboratory while it misses needed towers (`LabLayer.open`). Nobody learning: none.
 */
export function closedOf(layers: MapLayers | null, noLearner: boolean): ReadonlySet<string> {
  if (noLearner || layers === null) return new Set();
  return new Set([...layers.stories.filter((s) => storyWaits(s) !== null).map((s) => s.id), ...layers.labs.filter((l) => !l.open).map((l) => l.id)]);
}

/** A junction resolved to the tower it hangs on (a junction is not a tower). */
export function endTower(lines: Lines, id: string): string {
  let at = id;
  for (let guard = 0; guard < 6; guard += 1) { const j = lines.junctions.get(at); if (j === undefined) return at; at = j.from; }
  return at;
}

/** Per tower and per region: the index of its top region (its colour). */
export function topIndexOf(map: RgMap): Map<string, number> {
  const m = new Map<string, number>();
  map.regions.forEach((r, i) => { m.set(r.key, i); for (const id of r.towers) m.set(id, i); });
  for (const n of map.nodes.values()) if (!m.has(n.key)) m.set(n.key, m.get(pathTo(map, n.key)[0] ?? '') ?? 0);
  return m;
}

/** The extent of the whole island (the renderer rasters its ground over it, and fits it first). */
export function islandExtent(island: Island): Scene['extent'] {
  const b = island.box;
  return { cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, radius: Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 };
}

/**
 * The classic scene (`sceneOf` on the island's geometry) as the view draws it: the island's ground and extent, no blocks, and the
 * help detours (loops, remedial marks) only for the chosen tower. Places and positions are the classic scene's, untouched.
 */
export function viewScene(base: Scene, island: Island, extent: Scene['extent'], lines: Lines, tower: string | null): Scene {
  const near = (sid: string) => { const s = lines.sections.get(sid); return s !== undefined && tower !== null && (endTower(lines, s.to) === tower || endTower(lines, s.from) === tower); };
  const loops = tower === null ? [] : base.loops.filter((lp) => lp.target === tower || near(lp.section));
  const places = base.places.map((x) => (x.remedial === 0 || x.id === tower ? x : { ...x, remedial: 0 }));
  const trailed = trailedLanes(base, island);
  return { ...base, places, byId: new Map(places.map((x) => [x.id, x] as const)), loops, blocks: NO_BLOCKS, ground: island.ground, extent, lanes: trailed.lanes, trails: trailed.trails };
}

/**
 * 2026-12-25 (owner: "easier to understand that these paths aren't everywhere") — HOW FAR THE CALM PATHS REACH: inside the focused
 * region (the circle round its towers) every trail lies as it is; beyond, it fades with its distance (its nearest point) and is gone
 * TRAIL_FADE.far × the radius further out (at least TRAIL_FADE.min units). Quarter steps (0 = not drawn), the same for both pictures;
 * a path on the shown way, the chosen one and the chosen tower's own stand in full whatever their distance. Once per island and focus.
 */
export const TRAIL_FADE = { far: 0.9, min: 240 } as const;
/** The fade of a line (its nearest point) round the focus — the circle round `towers`: 1 inside, quarter steps out to 0. */
export function fadeAround(island: Island, towers: ReadonlySet<string>): (pts: readonly number[]) => number {
  let cx = 0, cy = 0, n = 0;
  for (const id of towers) { const p = island.pos.get(id); if (p !== undefined) { cx += p[0]; cy += p[1]; n += 1; } }
  if (n > 0) { cx /= n; cy /= n; }
  let R = TOWER_R * 2;
  for (const id of towers) { const p = island.pos.get(id); if (p !== undefined) R = Math.max(R, Math.hypot(p[0] - cx, p[1] - cy) + TOWER_R * 2); }
  const reach = Math.max(R * TRAIL_FADE.far, TRAIL_FADE.min);
  return (d) => {
    let best = Infinity;
    for (let i = 0; i + 1 < d.length; i += 2) best = Math.min(best, Math.hypot(d[i]! - cx, d[i + 1]! - cy));
    const t = Math.max(0, Math.min(1, (best - R) / reach));
    return Math.ceil((1 - t * t * (3 - 2 * t)) * 4) / 4;
  };
}
const FADES = new WeakMap<Island, Map<string, readonly number[]>>();
export function trailFadeOf(island: Island, at: string, towers: ReadonlySet<string>): readonly number[] {
  let byAt = FADES.get(island);
  if (byAt === undefined) { byAt = new Map(); FADES.set(island, byAt); }
  const had = byAt.get(at);
  if (had !== undefined) return had;
  const out = island.trails.drawn.map(fadeAround(island, towers));
  byAt.set(at, out);
  if (byAt.size > 8) byAt.delete(byAt.keys().next().value!);
  return out;
}

/**
 * 2026-12-25 — the calm stories on the ground: every strand of the stories' net that a shown, not chosen story runs on — once, with the
 * stories on it (`ids`) and its fade round the focus (`fadeAround`; 1 without a focus); 0 is not drawn. Null: no story with a net.
 */
function routeStrandsOf(island: Island, routes: readonly RouteMark[], focus: ReadonlySet<string> | null): RegionLayer['routeStrands'] | null {
  const calm = routes.filter((rt) => !rt.strong && rt.net !== undefined && rt.segs !== undefined);
  const net = calm[0]?.net;
  if (net === undefined) return null;
  const onSeg = new Map<number, string[]>();
  for (const rt of calm) for (const k of rt.segs!) { const l = onSeg.get(k); if (l === undefined) onSeg.set(k, [rt.id]); else if (!l.includes(rt.id)) l.push(rt.id); }
  const fade = focus === null ? () => 1 : fadeAround(island, focus);
  const out: { points: readonly number[]; ids: readonly string[]; fade: number }[] = [];
  for (const st of net.strands) {
    const ids = [...new Set(st.members.flatMap((m) => onSeg.get(m) ?? []))];
    if (ids.length === 0) continue;
    const f = fade(st.points);
    if (f > 0) out.push({ points: st.points, ids, fade: f });
  }
  return out;
}

/**
 * 2026-12-25 (owner: "these three paths are next to each other, then combine them") — THE LANES ALONG THE TRAILS: every lane runs on
 * its track's bundled line (`island.trails`, `rgTrails.ts`) — all lines of one pair of places on ONE path (no side-by-side offsets),
 * paths that run beside each other on one trunk. Lanes of one trail share one array of points (the far views simplify it once, per
 * strand: `wmLod.LINE_BREAKS`). Once per lanes of a scene (a new state builds new lanes), never per frame.
 */
const TRAILED = new WeakMap<Scene['lanes'], { readonly island: Island; readonly lanes: Scene['lanes']; readonly trails: SceneTrails }>();
/** Per island the trails' lines as the lanes take them (kept across states: their simplifications are kept with them). */
const TRAIL_LINES = new WeakMap<Island, Map<number, readonly number[]>>();
function trailedLanes(base: Scene, island: Island): { readonly lanes: Scene['lanes']; readonly trails: SceneTrails } {
  const had = TRAILED.get(base.lanes);
  if (had !== undefined && had.island === island) return had;
  const g = island.geometry, T = island.trails;
  const nodeOf = (id: string): string => g.nodeOf[id] ?? id;
  let lines = TRAIL_LINES.get(island);
  if (lines === undefined) { lines = new Map(); TRAIL_LINES.set(island, lines); }
  const known = lines;
  /** Trail `k`'s line, forwards (from its track's `a`) or backwards — one array each, its strand breaks noted. */
  const lineOf = (k: number, forwards: boolean): readonly number[] => {
    const key = forwards ? k : -1 - k;
    let p = known.get(key);
    if (p !== undefined) return p;
    const d = T.drawn[k]!, br = T.breaks[k] ?? [];
    if (forwards) { p = d; LINE_BREAKS.set(p, br); } else {
      const rev: number[] = [];
      for (let i = d.length - 2; i >= 0; i -= 2) rev.push(d[i]!, d[i + 1]!);
      const n = d.length / 2;
      p = rev; LINE_BREAKS.set(p, br.map((i) => n - 1 - i).reverse());
    }
    known.set(key, p);
    return p;
  };
  const laneTrail: number[] = [];
  const lanes = base.lanes.map((l) => {
    const a = nodeOf(l.fromId), b = nodeOf(l.toId);
    const k = a === b ? undefined : island.trailOf.get(a < b ? `${a}|${b}` : `${b}|${a}`);
    const t = k === undefined ? undefined : g.tracks[k];
    if (k === undefined || t === undefined) { laneTrail.push(-1); return l; }
    laneTrail.push(k);
    return { ...l, points: lineOf(k, t.a === a) };
  });
  const out = { island, lanes, trails: { strands: T.strands, laneTrail } };
  TRAILED.set(base.lanes, out);
  return out;
}

/** What a tap on the ground means at this focus. */
export type GroundMeaning = { readonly kind: 'up' } | { readonly kind: 'tower'; readonly id: string } | { readonly kind: 'region'; readonly key: string } | { readonly kind: 'open' };
const CELLS = new WeakMap<RgMap, Map<string, RgCell>>();

/**
 * 2026-12-19 (owner, evening) — A TAP ON THE GROUND, pure: the sea (and beyond the land) is ALWAYS one level up — never a field, a
 * region or a hex cell (the cells reach past the coast); a field among the focused deepest region's towers is its tower; elsewhere
 * the region one below where the paths part, inside the focus its next part ('open': the focused region itself, its panel).
 */
export function groundMeaning(island: Island, at: string | null, x: number, y: number): GroundMeaning {
  if (seaAt(island.fields, x, y)) return { kind: 'up' };
  const map = island.map;
  const id = fieldAt(island.fields, x, y);
  const leaf = id === null ? undefined : map.leafOf.get(id);
  if (id !== null && leaf !== undefined && leaf === at) return { kind: 'tower', id };
  let cells = CELLS.get(map);
  if (cells === undefined) { cells = new Map(map.cells.map((c) => [`${c.q},${c.r}`, c] as const)); CELLS.set(map, cells); }
  const cp = leaf !== undefined ? pathTo(map, leaf) : cells.get(cellAt(x / island.scale, y / island.scale))?.path;
  if (cp === undefined || cp.length === 0) return { kind: 'up' };
  const path = pathTo(map, at);
  const i = at === null ? -1 : cp.indexOf(at);
  if (i >= 0) { const next = cp[i + 1]; return next === undefined ? { kind: 'open' } : { kind: 'region', key: next }; }
  let j = 0;
  while (j < path.length && j < cp.length && path[j] === cp[j]) j += 1;
  const k = cp[j] ?? cp[cp.length - 1];
  return k === undefined ? { kind: 'up' } : { kind: 'region', key: k };
}

/** The towers an item stands for (what stays strong when it is chosen). */
export function itemTowers(layers: MapLayers | null, item: LayerItem | null): string[] {
  if (layers === null || item === null) return [];
  if (item.kind === 'story') { const s = layers.stories.find((x) => x.id === item.id); return s === undefined ? [] : [...new Set([...s.stations.map((x) => x.tower), ...s.required])]; }
  if (item.kind === 'lab') { const l = layers.labs.find((x) => x.id === item.id); return l === undefined ? [] : [...new Set([...l.needs, ...l.uses])]; }
  return [...(layers.lessons.find((x) => x.id === item.id)?.towers ?? [])];
}

/**
 * The routes of the layers: every story always (quiet; strong when chosen), a lesson only when chosen — each
 * from its fixed spot (harbour, gate, building) through its towers in order. 2026-12-25 (owner: "combine them so that there is not a
 * huge mass of them"): the stories' stretches are gentle curves bundled among themselves (`routeNet`, the trails' rules) — a stretch
 * several stories share is ONE line, stories running side by side share a trunk; the side-by-side slots are gone (offsets all 0).
 */
export function routesOf(island: Island, layers: MapLayers | null, item: LayerItem | null): RouteMark[] {
  if (layers === null) return [];
  const spot = (id: string): number[] => { const s = island.anchors.get(id); return s === undefined ? [] : [s.x, s.y]; };
  const through = (towers: readonly string[]): number[] => towers.flatMap((t) => { const p = island.pos.get(t); return p === undefined ? [] : [p[0], p[1]]; });
  const raw: Omit<RouteMark, 'offsets'>[] = [];
  for (const s of layers.stories) {
    const head = spot(s.id);
    const towers = s.stations.map((x) => x.tower).filter((t) => island.pos.has(t));
    /*
      Round 3 part B — a story that crosses regions runs HUB TO HUB: leaving a region of towers its route passes that region's hub, then
      the hub of the region it enters (from its gate: straight to the hub of its first tower's region when that is another hub).
      Only with hubs; otherwise straight from tower to tower as before. `at[i]`: the point index of the i-th tower.
    */
    const points: number[] = [...head];
    const at: number[] = [];
    let prev: string | undefined = island.hubs.size > 0 ? island.anchors.get(s.id)?.hub : undefined;
    let fromTower = false;
    for (const t of towers) {
      const leaf = island.hubs.size > 0 ? island.map.leafOf.get(t) : undefined;
      if (leaf !== undefined && prev !== undefined && leaf !== prev) {
        const a = island.hubs.get(prev), b = island.hubs.get(leaf);
        if (fromTower && a !== undefined) points.push(a.x, a.y);
        if (b !== undefined) points.push(b.x, b.y);
      }
      const p = island.pos.get(t)!;
      at.push(points.length / 2);
      points.push(p[0], p[1]);
      prev = leaf; fromTower = true;
    }
    const pt = (k: number | undefined): [number, number] | null => (k === undefined || k < 0 || 2 * k + 1 >= points.length ? null : [points[2 * k]!, points[2 * k + 1]!]);
    const checkpoints = s.checkpoints.flatMap((cp) => {
      if (cp.station === undefined) return [];
      const a = pt(at[cp.station]), b = pt(at[cp.station + 1]);
      if (a === null && b === null) return [];
      if (a === null || b === null) { const q = (a ?? b)!; return [{ x: q[0], y: q[1] }]; }
      return [{ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }];
    });
    raw.push({ id: s.id, kind: 'story', colour: storyColour(layers, s.id), role: hexRgb(s.colour) === null, points, strong: item?.kind === 'story' && item.id === s.id, checkpoints });
  }
  for (const l of layers.lessons) if (item?.kind === 'lesson' && item.id === l.id) raw.push({ id: l.id, kind: 'lesson', colour: LESSON_COLOUR, role: true, points: [...spot(l.id), ...through([...new Set(l.items.flatMap((it) => it.towers))])], strong: true, checkpoints: [] });
  const net = routeNet(island, raw.filter((rt) => rt.kind === 'story'));
  return raw.map((rt) => {
    const g = net.routes.get(rt.id);
    /* A lesson (only while chosen) is curved the same way, on its own. */
    const points = g?.points ?? curvedLine(rt.points);
    const checkpoints = rt.checkpoints.map((cp) => nearestOn(points, cp.x, cp.y));
    return { ...rt, points, checkpoints, offsets: new Array<number>(Math.max(0, points.length / 2 - 1)).fill(0), ...(g === undefined ? {} : { net, segs: g.segs }) };
  });
}

/*
 * 2026-12-25 — THE STORIES' NET. Every stretch between two consecutive points of a story (gate, hub, tower) is a gentle curve (a
 * quadratic bow of ROUTE_BOW × its length, at most ROUTE_BOW_MAX, to the side its two ends decide — the same stretch bows alike in every
 * story; never over a tower that is not one of its ends: the other side, half as much, else straight), and all stretches are bundled by the trails' rules (`rgTrails.trailsOf`: side by side → one trunk, a Y where they part,
 * never a bend through a tower). A story's line is its stretches' drawn lines; the net's strands are drawn once for the calm stories
 * (`RegionLayer.routeStrands`). Pure; kept per island and per the stories' shape (never per frame, never per choice).
 */
export const ROUTE_BOW = 0.12;
export const ROUTE_BOW_MAX = 60;
export interface RouteNet {
  readonly routes: ReadonlyMap<string, { readonly points: readonly number[]; readonly segs: readonly number[] }>;
  readonly strands: readonly { readonly points: readonly number[]; readonly members: readonly number[] }[];
}
const NETS = new WeakMap<Island, Map<string, RouteNet>>();
const placeKey = (x: number, y: number): string => `${Math.round(x)},${Math.round(y)}`;
function bowSign(key: string): number { let h = 0; for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) | 0; return (h & 1) === 0 ? 1 : -1; }
/** One stretch from (ax, ay) to (bx, by) as a gentle curve, a point every ~14 units. */
function bowed(ax: number, ay: number, bx: number, by: number, sign: number): number[] {
  const L = Math.hypot(bx - ax, by - ay);
  if (L < 1e-6) return [ax, ay, bx, by];
  const bow = Math.min(ROUTE_BOW * L, ROUTE_BOW_MAX) * sign;
  const cx = (ax + bx) / 2 - ((by - ay) / L) * bow, cy = (ay + by) / 2 + ((bx - ax) / L) * bow;
  const n = Math.max(2, Math.ceil(L / 14)), out: number[] = [];
  for (let i = 0; i <= n; i += 1) { const t = i / n, u = 1 - t; out.push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by); }
  return out;
}
/** A polyline's every stretch curved (no bundling). */
export function curvedLine(p: readonly number[]): number[] {
  if (p.length < 4) return [...p];
  const out: number[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const a = placeKey(p[i]!, p[i + 1]!), b = placeKey(p[i + 2]!, p[i + 3]!);
    const fwd = a < b, c = fwd ? bowed(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, bowSign(`${a}|${b}`)) : bowed(p[i + 2]!, p[i + 3]!, p[i]!, p[i + 1]!, bowSign(`${b}|${a}`));
    const seg = fwd ? c : reversed(c);
    for (let k = out.length === 0 ? 0 : 2; k < seg.length; k += 1) out.push(seg[k]!);
  }
  return out;
}
function reversed(p: readonly number[]): number[] { const r: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i]!, p[i + 1]!); return r; }
/** The point of a polyline nearest to (x, y). */
function nearestOn(p: readonly number[], x: number, y: number): { x: number; y: number } {
  let best = { x, y }, bd = Infinity;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!, ay = p[i + 1]!, vx = p[i + 2]! - ax, vy = p[i + 3]! - ay, l2 = vx * vx + vy * vy;
    const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2));
    const qx = ax + vx * k, qy = ay + vy * k, d = Math.hypot(x - qx, y - qy);
    if (d < bd) { bd = d; best = { x: qx, y: qy }; }
  }
  return best;
}
export function routeNet(island: Island, stories: readonly { readonly id: string; readonly points: readonly number[] }[]): RouteNet {
  const sig = stories.map((r) => `${r.id}:${r.points.map((v) => Math.round(v)).join(',')}`).join(';');
  let byIsland = NETS.get(island);
  if (byIsland === undefined) { byIsland = new Map(); NETS.set(island, byIsland); }
  const had = byIsland.get(sig);
  if (had !== undefined) return had;
  /* A bow never passes over a tower that is not its own end: the other side, then half as much, else straight. */
  const towers = [...island.pos.values()];
  const clearOf = (pts: readonly number[]): boolean => {
    const ax = pts[0]!, ay = pts[1]!, bx = pts[pts.length - 2]!, by = pts[pts.length - 1]!;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]!); x1 = Math.max(x1, pts[i]!); y0 = Math.min(y0, pts[i + 1]!); y1 = Math.max(y1, pts[i + 1]!); }
    const R = TOWER_R + 2;
    for (const [tx, ty] of towers) {
      if (tx < x0 - R || tx > x1 + R || ty < y0 - R || ty > y1 + R) continue;
      if (Math.hypot(tx - ax, ty - ay) < 1 || Math.hypot(tx - bx, ty - by) < 1) continue;
      const q = nearestOn(pts, tx, ty);
      if (Math.hypot(tx - q.x, ty - q.y) < R) return false;
    }
    return true;
  };
  const bowClear = (ax: number, ay: number, bx: number, by: number, sign: number): number[] => {
    for (const k of [sign, -sign, sign / 2, -sign / 2]) { const c = bowed(ax, ay, bx, by, k); if (clearOf(c)) return c; }
    return bowed(ax, ay, bx, by, 0);
  };
  /* The stretches, each once (by its two ends, the smaller first), curved. */
  const segAt = new Map<string, number>();
  const input: TrailIn[] = [];
  const legs = stories.map((r) => {
    const p = r.points, out: { readonly seg: number; readonly fwd: boolean }[] = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = placeKey(p[i]!, p[i + 1]!), b = placeKey(p[i + 2]!, p[i + 3]!);
      if (a === b) continue;
      const fwd = a < b, key = fwd ? `${a}|${b}` : `${b}|${a}`;
      let k = segAt.get(key);
      if (k === undefined) {
        k = input.length; segAt.set(key, k);
        const pts = fwd ? bowClear(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, bowSign(key)) : bowClear(p[i + 2]!, p[i + 3]!, p[i]!, p[i + 1]!, bowSign(key));
        input.push({ points: pts, a: fwd ? a : b, b: fwd ? b : a });
      }
      out.push({ seg: k, fwd });
    }
    return out;
  });
  /* The towers are what a bend may never touch (keyed like the stretches' ends, so a stretch's own towers do not count). */
  const obstacles = [...island.pos].map(([, p]) => ({ id: placeKey(p[0], p[1]), x: p[0], y: p[1], r: TOWER_R }));
  const T = trailsOf(input, obstacles);
  const routes = new Map<string, { points: number[]; segs: number[] }>();
  stories.forEach((r, i) => {
    const pts: number[] = [], segs: number[] = [];
    for (const { seg, fwd } of legs[i]!) {
      const d = fwd ? T.drawn[seg]! : reversed(T.drawn[seg]!);
      for (let k = pts.length === 0 ? 0 : 2; k < d.length; k += 1) pts.push(d[k]!);
      segs.push(seg);
    }
    if (pts.length >= 4) routes.set(r.id, { points: pts, segs });
  });
  const net: RouteNet = { routes, strands: T.strands };
  byIsland.set(sig, net);
  if (byIsland.size > 6) byIsland.delete(byIsland.keys().next().value!);
  return net;
}

/**
 * The badges of the chosen item: a story's towers by role (required ones the learner lacks in the warning colour), a lab's needed
 * (missing flagged) and used towers, a path's steps and a lesson's items numbered.
 */
export function stopsOf(island: Island, layers: MapLayers | null, item: LayerItem | null, conquered: (t: string) => boolean, routes: readonly RouteMark[]): StopMark[] {
  if (layers === null || item === null) return [];
  const colour: Rgb = routes.find((r) => r.id === item.id)?.colour ?? (item.kind === 'lab' ? [90, 90, 90] : LESSON_COLOUR);
  const out: StopMark[] = [];
  const seen = new Set<string>();
  const add = (t: string, m: Pick<StopMark, 'mark' | 'role' | 'missing'>) => {
    const p = island.pos.get(t);
    if (p === undefined || seen.has(t)) return;
    seen.add(t);
    out.push({ x: p[0], y: p[1], colour, ...m });
  };
  if (item.kind === 'story') {
    const s = layers.stories.find((x) => x.id === item.id);
    if (s === undefined) return [];
    for (const t of s.required) add(t, { role: 'required', ...(conquered(t) ? {} : { missing: true }) });
    for (const st of s.stations) add(st.tower, { role: st.role });
  } else if (item.kind === 'lab') {
    const l = layers.labs.find((x) => x.id === item.id);
    if (l === undefined) return [];
    for (const t of l.needs) add(t, { role: 'need', ...(conquered(t) ? {} : { missing: true }) });
    for (const t of l.uses) add(t, { role: 'use' });
  } else {
    (layers.lessons.find((x) => x.id === item.id)?.items ?? []).forEach((it, k) => { for (const t of it.towers) add(t, { mark: String(k + 1) }); });
  }
  return out;
}

/** A story's badges in the order its way visits the towers (a required tower it never visits comes last). */
function byStation(layers: MapLayers | null, id: string, island: Island): (a: StopMark, b: StopMark) => number {
  const at = new Map<string, number>();
  (layers?.stories.find((s) => s.id === id)?.stations ?? []).forEach((s, i) => { const p = island.pos.get(s.tower); if (p !== undefined && !at.has(`${p[0]},${p[1]}`)) at.set(`${p[0]},${p[1]}`, i); });
  const k = (m: StopMark): number => at.get(`${m.x},${m.y}`) ?? 1e6;
  return (a, b) => k(a) - k(b);
}

/** The anchors the island places: the layer model's, a story that starts at the edge marked `edge` (its harbour on the coast). */
export function islandAnchors(layers: MapLayers): LayerAnchor[] {
  const edge = new Set(layers.stories.filter((s) => s.start.kind === 'edge').map((s) => s.id));
  return layers.anchors.map((a) => (edge.has(a.id) ? { ...a, edge: true } : a));
}

/** The towers of an area (its `_part`, or any area up its chain); undefined: no tower lies in it. */
export function areaTowersOf(input: RgInput): (area: string) => readonly string[] | undefined {
  const by = new Map<string, string[]>();
  for (const tw of input.towers) for (const a of new Set([...(tw.part === undefined ? [] : [tw.part]), ...tw.areas])) by.set(a, [...(by.get(a) ?? []), tw.id]);
  return (area) => by.get(area);
}


/* -- Round 4: three focus levels --------------------------------------------------------------------------------------------- */

/**
 * The focus level of a region in focus: 0 the island (nothing focused), 1 a region whose parts are regions, 2 a region whose parts
 * are towers. Deeper nesting keeps the rule: any region with sub-regions behaves as level 1 (its children get names and badges),
 * any region of towers as level 2 — also a top region without sub-regions (the island → its towers in one step).
 */
export function focusLevel(map: RgMap, at: string | null): 0 | 1 | 2 {
  if (at === null) return 0;
  const n = map.nodes.get(at);
  if (n === undefined) return 0;
  return n.children.length > 0 ? 1 : 2;
}

/**
 * Per tower its height factor. Owner 2026-12-19 (evening, revising "full height at every level"): the TERRAIN stays the same at every
 * level, the towers do not — above the deepest level every tower is small and of one height (FLAT: the region is what matters, the
 * towers stay in the background); inside a focused deepest region its own towers stand at their work height (FULL), every other
 * tower stays small. The map's order is the stagger order (nearest the focus first) of the animated change.
 */
export function heightsOf(island: Island, at: string | null): Map<string, number> {
  const map = island.map;
  const n = at === null ? null : map.nodes.get(at) ?? null;
  const own = new Set(n?.towers ?? []);
  const work = n !== null && n.children.length === 0 ? own : new Set<string>();
  let cx = island.home[0], cy = island.home[1];
  if (own.size > 0) {
    cx = 0; cy = 0;
    for (const id of own) { const p = island.pos.get(id); if (p !== undefined) { cx += p[0]; cy += p[1]; } }
    cx /= own.size; cy /= own.size;
  }
  const ids = [...map.towers.keys()].filter((id) => island.pos.has(id));
  const dist = new Map(ids.map((id) => { const p = island.pos.get(id)!; return [id, Math.hypot(p[0] - cx, p[1] - cy)] as const; }));
  ids.sort((a, b) => dist.get(a)! - dist.get(b)! || (a < b ? -1 : 1));
  const out = new Map<string, number>();
  for (const id of ids) out.set(id, work.has(id) ? FULL : FLAT);
  return out;
}

export interface LayerInput {
  readonly island: Island;
  readonly lines: Lines;
  /** The focused region (null: the whole world) and the chosen tower. */
  readonly at: string | null;
  readonly tower: string | null;
  /**
   * 2026-12-25 (the owner: helpers come also to what one zooms onto, not only to what one taps) — the tower in the middle of the picture
   * when one has zoomed in close and nothing is chosen (MapView, `mapFeel.LOOK_SHARE`): its men come to it (`MusterMark.tower`). (`look` is the tower look.)
   */
  readonly lookAt?: string | null;
  readonly lens: 'map' | 'stage' | 'stories' | 'lesson';
  /** The chosen self-study flow of the lens "stories" (drawn on its own roads by the renderer's route focus) — null: none. */
  readonly activeLine: LensLine | null;
  readonly isFlow: boolean;
  /** The towers of the chosen stage (lens "stage"). */
  readonly stageSet: ReadonlySet<string> | null;
  /** The layers (`rgLayers.ts`) and the chosen item of one of them. */
  readonly layers: MapLayers | null;
  readonly item: LayerItem | null;
  /** Nobody learns here (a viewer without progress): no story waits for missing towers. */
  readonly noLearner?: boolean;
  /** Owner 2026-12-20: the story whose walker was clicked — its way strong and its towers numbered, at every level. */
  readonly told?: string | null;
  /** Round 4: stories that are class sessions (one route kind; their start drawn as a board). */
  readonly lessonIds?: ReadonlySet<string>;
  /** Round 4: lanes drawn whatever the level (the lead-me route, the chosen self-study flow). */
  readonly extraLanes?: ReadonlySet<string> | null;
  readonly conquered: (tower: string) => boolean;
  readonly topIndex: ReadonlyMap<string, number>;
  readonly hue: (key: string) => Rgb;
  /** 2026-12-19: the "station" look — quiet group tints (≤ GROUP_TINT_MAX); otherwise the colourful region tints of round 2. */
  readonly station?: boolean;
  readonly progress: (key: string) => { readonly done: number; readonly total: number };
  readonly regionName: (key: string) => readonly string[];
  /** The region's rank in a few words ("2 · Zwiadowca"), the line under its name where it carries a badge; absent: none. */
  readonly rankLabel?: (key: string) => string;
  readonly sub: (o: { readonly key: string; readonly pct: number; readonly inStage: number | null; readonly total: number }) => string;
  readonly anchorName: (id: string) => string;
  readonly look: (id: string) => TowerLook;
  readonly ready: (id: string) => boolean;
  readonly order: ReadonlyMap<string, number>;
  /** Today's lesson (a writer marked it in the region panel): its route strong while nothing else is chosen. Never stored. */
  readonly today?: string | null;
  /** The learner's goal tower (named at level 1). */
  readonly goal?: string | null;
  readonly onGround?: (x: number, y: number) => void;
  readonly onBuilding?: (id: string) => void;
  readonly towerLabel?: (id: string) => string;
  /** Round 5: the world's prerequisites (a chosen tower's foundation) and whether a tower was begun (seen, not conquered). */
  readonly needsOf?: (id: string) => readonly string[];
  readonly buildsOf?: (id: string) => readonly string[];
  readonly begun?: (id: string) => boolean;
  /** Round 5: no road leads to the chosen tower — its whole way is drawn along its foundation. */
  readonly wayOnGround?: boolean;
  /** Round 5: draw the terrain of effort (default: yes). */
  readonly relief?: boolean;
  readonly onPoint?: RegionLayer['onPoint'];
  readonly onPin?: RegionLayer['onPin'];
  /** 2026-12-19 (map round 4, §5) — ownership of a tower's field (the world model's word); absent: the classic state. */
  readonly owner?: RegionLayer['owner'];
}

/** A region's badge: its towers never touched / met / conquered (fading counts as met unless conquered), and what passes through. */
export function badgeOf(o: Pick<LayerInput, 'island' | 'layers' | 'look' | 'conquered' | 'stageSet'> & { readonly ready?: (id: string) => boolean }, key: string): RegionBadge {
  const map = o.island.map;
  const towers = map.nodes.get(key)?.towers ?? [];
  const inside = new Set(towers);
  const counts: [number, number, number] = [0, 0, 0];
  let fading = 0, ready = 0;
  for (const id of towers) {
    if (o.ready?.(id) === true) ready += 1;
    const lk = o.look(id);
    if (lk === 'fading') fading += 1;
    if (o.conquered(id)) counts[2] += 1; else if (lk === 'new') counts[0] += 1; else counts[1] += 1;
  }
  const under = (leaf: string | null) => leaf !== null && !leaf.startsWith('~') && pathTo(map, leaf).includes(key);
  let labsOpen = 0, labsClosed = 0, routes = 0;
  if (o.layers !== null) {
    for (const l of o.layers.labs) if (under(o.island.anchors.get(l.id)?.leaf ?? null)) { if (l.open) labsOpen += 1; else labsClosed += 1; }
    for (const s of o.layers.stories) if (s.stations.some((x) => inside.has(x.tower))) routes += 1;
    for (const l of o.layers.lessons) if (l.towers.some((x) => inside.has(x))) routes += 1;
  }
  const stage = o.stageSet === null ? null : towers.length === 0 ? 0 : Math.round((towers.filter((id) => o.stageSet!.has(id)).length * 100) / towers.length);
  return { shares: sharesOf(counts), fading, labsOpen, labsClosed, routes, stage, ready };
}

export function regionLayerOf(o: LayerInput): RegionLayer {
  const { island, lines, at, tower, lens, activeLine, isFlow, stageSet, layers, item } = o;
  const map = island.map;
  const level = focusLevel(map, at);
  const node = at === null ? null : map.nodes.get(at) ?? null;
  const path = pathTo(map, at);
  const allTowers = [...map.towers.keys()];
  const focusSet = at === null ? null : new Set(node?.towers ?? []);
  /* The region whose parts are named at this level: the island's top (0), the focused region (1), the parent of the focused one (2). */
  const namedParent = level === 0 ? null : level === 1 ? at : node?.parent ?? null;
  const chosen = item === null ? null : new Set(itemTowers(layers, item));
  const lensTowers: ReadonlySet<string> | null = chosen ?? (activeLine !== null && isFlow ? new Set(activeLine.stops.map((s) => s.tower)) : stageSet);
  const under = (leaf: string): boolean => at === null || (!leaf.startsWith('~') && pathTo(map, leaf).includes(at));
  const lensHas = (towers: readonly string[]) => lensTowers === null || towers.some((id) => lensTowers.has(id));
  const areas = [...island.areas.values()].map((a) => {
    const n = map.nodes.get(a.key)!;
    const pr = o.progress(a.key);
    const share = pr.total === 0 ? 0 : pr.done / pr.total;
    const inStage = stageSet === null ? null : n.towers.filter((id) => stageSet.has(id)).length;
    const force = a.parent === namedParent && !(level === 2 && a.key === at);
    const badge = force ? badgeOf(o, a.key) : null;
    return {
      ...a, hue: o.hue(a.key), strength: o.station === true ? Math.min(GROUP_TINT_MAX, 0.05 + 0.09 * share) : 0.12 + 0.28 * share,
      dim: (at !== null && !under(a.key) && !path.includes(a.key)) || !lensHas(n.towers),
      name: o.regionName(a.key), sub: badge !== null ? o.rankLabel?.(a.key) ?? '' : o.sub({ key: a.key, pct: Math.round(share * 100), inStage, total: n.towers.length }),
      on: path.includes(a.key), force, badge
    };
  });
  const focusEdges = new Set<number>();
  if (at !== null) island.edges.forEach((e, i) => { if (!e.coast && under(e.a) !== under(e.b)) focusEdges.add(i); });
  const lensKind = lens === 'stories' ? 'story' : lens === 'lesson' ? 'lesson' : null;
  const lessonIds = o.lessonIds ?? new Set<string>();
  /* Layer symbols: none at the island; the focused region's (flat, tappable) at level 1; at level 2 the region's own (labs as low
     buildings, tappable) and its siblings' (flat, faded, not tappable). */
  const siblings = level === 2 && node?.parent != null ? node.parent : null;
  const underKey = (leaf: string | null, key: string | null) => key !== null && leaf !== null && !leaf.startsWith('~') && pathTo(map, leaf).includes(key);
  const begun = o.begun ?? ((id: string) => o.look(id) !== 'new');
  /*
    2026-12-19 (map round 3) — HUBS (only when the island has them): the world's (Start) always; the hubs of the regions named at this
    level (as the names: the top regions at the island, the parts of a focused region) and the focused region's own. Things standing
    at a shown hub are drawn as its satellites at every level.
  */
  const hubKeys = new Set<string>();
  if (island.hubs.size > 0) {
    hubKeys.add(WORLD_HUB);
    for (const n of map.nodes.values()) if (n.parent === namedParent) hubKeys.add(n.key);
    if (at !== null) hubKeys.add(at);
  }
  /*
    2026-12-19 (owner, evening) — EVERY hub is drawn at every level (the satellites stay with the hubs named above): the selected
    region's hub strongest (the world's when nothing is selected), its sub-regions' and the regions above it visible, the rest quiet.
  */
  const near = new Set<string>([...path, ...(at === null ? map.regions.map((r) => r.key) : node?.children ?? [])]);
  if (at !== null) near.add(WORLD_HUB);
  const emphOf = (key: string): 0 | 1 | 2 => (key === (at ?? WORLD_HUB) ? 2 : near.has(key) ? 1 : 0);
  const allHubs = island.hubs.size > 0 ? [WORLD_HUB, ...map.nodes.keys()] : [];
  const hubs: HubMark[] = [...new Set(allHubs)].sort().flatMap((key) => {
    const hb = island.hubs.get(key);
    if (hb === undefined) return [];
    const towers = key === WORLD_HUB ? allTowers : map.nodes.get(key)?.towers ?? [];
    const counts: [number, number, number] = [0, 0, 0];
    for (const id of towers) { if (o.conquered(id)) counts[2] += 1; else if (o.look(id) === 'new') counts[0] += 1; else counts[1] += 1; }
    const focused = key === at && level === 2;
    const intro = hb.slots.find((x) => x.kind === 'intro');
    return [{
      key, x: hb.x, y: hb.y, r: hb.r, ring: hb.ring, level: hb.level, rank: hb.rank, group: hb.group, name: key === WORLD_HUB ? '' : o.regionName(key).join(' '),
      shares: sharesOf(counts), done: counts[2], total: towers.length, ...(intro === undefined ? {} : { intro: { id: intro.id, x: intro.x, y: intro.y } }),
      dim: emphOf(key) === 0, emph: emphOf(key), pick: true, focused,
      spokes: focused ? towers.flatMap((t) => { const p = island.pos.get(t); return p === undefined ? [] : [p]; }) : []
    }];
  });
  const buildings: RegionBuilding[] = [...island.anchors.values()].flatMap((s) => {
    const onHub = s.hub !== undefined;
    /* 2026-12-23 (owner): a laboratory stands like a tower — drawn at every level, as the towers; faded outside the focus. */
    const asTower = s.kind === 'lab' && !onHub;
    if (!asTower && (onHub ? !hubKeys.has(s.hub!) : level === 0)) return [];
    const mine = onHub ? s.hub === WORLD_HUB || under(s.hub!) || path.includes(s.hub!) : asTower && at === null ? true : underKey(s.leaf, at);
    if (!onHub && !asTower && !mine && !underKey(s.leaf, siblings)) return [];
    const kind = s.kind === 'story' && lessonIds.has(s.id) ? 'lesson' as const : s.kind;
    const dim = !mine || (item !== null ? item.id !== s.id : (lensKind !== null && kind !== lensKind && !(lensKind === 'story' && kind === 'lesson')) || lens === 'stage');
    /* `low3d`: its name and its full 2D drawing — inside the focused deepest region, where the towers stand at their work height. */
    const low3d = !onHub && level === 2 && mine && s.kind === 'lab';
    /* A story's start in its route's colour. 2026-12-23 (ledger L1): a laboratory carries no state and no defenders here — it is
       drawn from its stage alone (`labMark.ts`, `ruin.ts`). */
    const extra: { colour?: RegionBuilding['colour'] } = {};
    if (s.kind === 'story' && layers !== null && layers.stories.some((x) => x.id === s.id)) extra.colour = storyColour(layers, s.id);
    /* A laboratory at the island is tapped as the towers are: not at all (the regions and hubs take the taps there). */
    return [{ ...s, kind, name: o.anchorName(s.id), dim, pick: onHub || (mine && level > 0), low3d, ...extra }];
  });
  /* Routes: none at the island; through the focused region one thin line per story and lesson; the chosen one strong. */
  const told: LayerItem | null = o.told == null ? null : { kind: 'story', id: o.told };
  const everyRoute = routesOf(island, layers, told ?? item);
  const allRoutes = level === 0 ? everyRoute.filter((rt) => told !== null && rt.id === told.id) : everyRoute;
  const today = item === null ? o.today ?? null : null;
  const drawnStarts = new Set(buildings.map((b) => b.id));
  const routes = allRoutes.map((rt) => (rt.id === today ? { ...rt, strong: true } : rt)).filter((rt) => rt.strong || (focusSet !== null && itemTowers(layers, { kind: rt.kind === 'lesson' ? 'lesson' : 'story', id: rt.id }).some((t) => focusSet.has(t))))
    /* Round 5: a route whose start has no symbol drawn here gets its own small flag (never a coloured line without a sign). */
    .map((rt) => ({ ...rt, sign: !drawnStarts.has(rt.id) }));
  /* 2026-12-25 (owner) — where each story of the focus begins whose sign stands nowhere else here: the renderers draw its flag with the
     lock there while it is closed (a closed story is never only a small lock on the ground). */
  const signed = new Set([...drawnStarts, ...routes.filter((rt) => rt.sign).map((rt) => rt.id)]);
  const startSigns = level === 0 || focusSet === null ? [] : everyRoute.flatMap((rt) => {
    if (rt.kind !== 'story' || signed.has(rt.id) || rt.points.length < 2) return [];
    const first = layers?.stories.find((s) => s.id === rt.id)?.stations[0]?.tower;
    return first !== undefined && focusSet.has(first) ? [{ id: rt.id, x: rt.points[0]!, y: rt.points[1]!, colour: rt.colour }] : [];
  });
  const visits = new Set((told === null ? [] : layers?.stories.find((s) => s.id === told.id)?.stations ?? []).map((s) => { const p = island.pos.get(s.tower); return p === undefined ? '' : `${p[0]},${p[1]}`; }));
  const stops = told !== null ? stopsOf(island, layers, told, o.conquered, routes).sort(byStation(layers, told.id, island)).map((st, k) => (st.role === 'required' && !visits.has(`${st.x},${st.y}`) ? st : { ...st, mark: String(k + 1) }))
    : level === 0 ? [] : stopsOf(island, layers, item, o.conquered, routes);
  /* Round 5: a chosen tower — its whole foundation, its dependants, the helpers walking to it; everything else fades. */
  const chain = tower === null || o.needsOf === undefined ? null : chainMarkOf(island, tower, o.needsOf, o.buildsOf ?? (() => []), o.conquered, begun, o.wayOnGround === true);
  let dimmed: Set<string> | null = null;
  if (chain !== null) { const keep = new Set([tower!, ...chainOf(tower!, o.needsOf!, o.buildsOf ?? (() => [])).below, ...chainAbove(tower!, o.buildsOf)]); dimmed = new Set(allTowers.filter((id) => !keep.has(id))); }
  else if (tower === null && lensTowers !== null && (stageSet === null || chosen !== null)) dimmed = new Set(allTowers.filter((id) => !lensTowers.has(id)));
  else if (tower === null && stageSet === null && focusSet !== null) dimmed = new Set(allTowers.filter((id) => !focusSet.has(id)));
  if (told !== null && dimmed !== null) for (const t of itemTowers(layers, told)) dimmed.delete(t);
  /*
    Round 5 — ROADS: at levels 1–2 every road very lightly (background, `faintLanes`); strong only the way being shown (the whole
    way to a chosen tower, the chosen self-study flow). Junctions of the region at level 2.
  */
  const lanesShown = new Set<string>(o.extraLanes ?? []);
  const junctionsShown = new Set<string>();
  if (level === 2 && focusSet !== null) for (const j of lines.junctions.values()) if (focusSet.has(endTower(lines, j.from))) junctionsShown.add(j.id);
  const attackable = new Set(allTowers.filter((id) => o.ready(id)));
  /* Tower names: none at the island; at level 1 the important ones (next ready, fading, goal, chosen); at level 2 the region's. */
  const namePrio = new Map<string, number>();
  const nameable = new Set<string>();
  if (level > 0 && focusSet !== null) {
    const pool = [...focusSet];
    for (const id of pool) if (o.look(id) === 'fading') namePrio.set(id, 2);
    const nextReady = pool.filter((id) => o.ready(id)).sort((x, y) => (o.order.get(x) ?? 0) - (o.order.get(y) ?? 0))[0];
    if (nextReady !== undefined) namePrio.set(nextReady, 1);
    if (o.goal != null && focusSet.has(o.goal)) namePrio.set(o.goal, 1);
    if (tower !== null) namePrio.set(tower, 0);
    if (level === 1) for (const id of namePrio.keys()) nameable.add(id);
    else for (const id of pool) nameable.add(id);
  }
  /* Selectable: regions only at the island (the ground); sub-regions and symbols at level 1; towers, roads, symbols at level 2.
     2026-12-19 (owner, evening): at the deepest level EVERY tower answers — a tower of another region switches region and tower in
     one click (MapView `pickTower`); above it none does. */
  const pickTowers = level === 2 && focusSet !== null ? new Set(allTowers) : null;
  /* r9: no connectors (the arrows between neighbouring regions did nothing when tapped and only cluttered the borders); the island
     still knows them (`island.connectors`), the map no longer draws them. */
  const connectors: RegionLayer['connectors'] = [];
  /* 2026-12-23 (ledger L9): a laboratory's road from a tower it needs is overgrown while that tower is not conquered. */
  const roads = level === 0 ? [] : island.roads.map((r) => ({ key: r.key, points: r.points, ...(r.trail === undefined ? {} : { trail: r.trail }), ...(r.key.startsWith('lab:') && !o.conquered(r.from) ? { overgrown: true } : {}) }));
  const pathFade = level === 0 || focusSet === null || focusSet.size === 0 ? undefined : trailFadeOf(island, at!, focusSet);
  const routeStrands = routeStrandsOf(island, routes, level === 0 || focusSet === null || focusSet.size === 0 ? null : focusSet);
  return {
    areas, edges: island.edges, focusEdges, connectors, buildings, roads, routes, stops, dimmed, wanderers: everyRoute.filter((rt) => rt.kind === 'story').map((rt) => {
      /* GUARDIANS-ORDER §7: no letters over the people any more — MapView gives each her speech bubble or lock (`talk`). */
      const st = o.noLearner === true ? undefined : layers?.stories.find((x) => x.id === rt.id), waits = st === undefined ? null : storyWaits(st);
      return { ...rt, ...(waits === null ? {} : { waits }) };
    }),
    level, start: island.home, heights: heightsOf(island, at), pickTowers, pickRoads: level === 2, lanesShown, junctionsShown, nameable,
    dimLanes: null, namePrio, nameBudget: level === 1 ? NAME_BUDGET_L1 : NAME_BUDGET_L2,
    attackable, faintLanes: level > 0, chain, ...(pathFade === undefined ? {} : { pathFade }), ...(routeStrands === null ? {} : { routeStrands }),
    closed: closedOf(layers, o.noLearner === true), ...(startSigns.length === 0 ? {} : { startSigns }),
    muster: at === null || chain !== null || tower !== null || item !== null || told !== null || o.station === true ? null
      : (o.lookAt == null || o.needsOf === undefined ? null : lookMusterOf(island, o.lookAt, o.needsOf, o.buildsOf ?? (() => []), o.conquered, begun)) ?? musterOf(island, at, o.conquered, begun),
    relief: o.relief !== false, hubs, docks: docksOf(island, layers, item),
    ...(o.onGround === undefined ? {} : { onGround: o.onGround }), ...(o.onBuilding === undefined ? {} : { onBuilding: o.onBuilding }),
    ...(o.onPoint === undefined ? {} : { onPoint: o.onPoint }), ...(o.onPin === undefined ? {} : { onPin: o.onPin }), ...(o.towerLabel === undefined ? {} : { towerLabel: o.towerLabel }),
    ...(o.owner === undefined ? {} : { owner: o.owner })
  };
}

/** 2026-12-19 — the chosen lab's docking lines: from its spot to each tower it needs (solid) and uses (dashed); none unless a lab is chosen. */
export function docksOf(island: Island, layers: MapLayers | null, item: LayerItem | null): NonNullable<RegionLayer['docks']> {
  if (layers === null || item?.kind !== 'lab') return [];
  const lab = layers.labs.find((l) => l.id === item.id);
  const spot = island.anchors.get(item.id);
  if (lab === undefined || spot === undefined) return [];
  const a: [number, number] = [spot.x, spot.y];
  const to = (ids: readonly string[], need: boolean) => ids.flatMap((t) => { const b = island.pos.get(t); return b === undefined ? [] : [{ a, b, need }]; });
  return [...to(lab.needs, true), ...to(lab.uses, false)];
}

/**
 * Round 4 — the top region holding most of an item's towers (where the view moves the focus when the item is opened). 2026-12-23: a
 * laboratory's is the top region it stands in (`rgPlace`: its `at` tower's, else by its needed towers on the map, else by the used).
 */
export function homeRegionOf(map: RgMap, layers: MapLayers | null, item: LayerItem): string | null {
  const count = new Map<string, number>();
  const lab = item.kind === 'lab' ? layers?.labs.find((l) => l.id === item.id) : undefined;
  const onMap = (ids: readonly string[]): readonly string[] => ids.filter((id) => map.regionOf.has(id));
  const at = lab?.anchor.kind === 'at' ? onMap([lab.anchor.tower]) : [];
  const towers = lab === undefined ? itemTowers(layers, item) : at.length > 0 ? at : onMap(lab.needs).length > 0 ? onMap(lab.needs) : lab.uses;
  for (const id of towers) { const r = map.regionOf.get(id); if (r !== undefined) count.set(r, (count.get(r) ?? 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
}

/** A tower's direct dependants (none without `buildsOf`). */
const chainAbove = (tower: string, buildsOf: ((id: string) => readonly string[]) | undefined): readonly string[] => (buildsOf === undefined ? [] : buildsOf(tower));

/**
 * Round 5 — the chosen tower's foundation as the renderer draws it: every prerequisite link within it (world points), the links to
 * its dependants, and its helpers — one figure per tower below (capped, shares kept), nearest first, each with its way.
 */
/** Which of the `open` towers (nearest first) send a man: per state every `per`-th, still nearest first. */
function menOf(open: readonly string[], stateOf: (id: string) => HelperState): { readonly men: string[]; readonly per: number } {
  const { figures, per } = helperFigures(open.map(stateOf)), used = new Map<HelperState, number>(), men = new Set<string>();
  for (const st of figures) {
    const k = used.get(st) ?? 0, list = open.filter((id) => stateOf(id) === st);
    used.set(st, k + 1);
    men.add(list[Math.min(list.length - 1, k * per)]!);
  }
  return { men: open.filter((id) => men.has(id)), per };
}

/** The men of a selected region or group of regions: one per tower in it not conquered yet, walking over the centres between. */
export function musterOf(island: Island, key: string, conquered: (id: string) => boolean, begun: (id: string) => boolean): MusterMark | null {
  const hub = island.hubs.get(key), node = island.map.nodes.get(key);
  if (hub === undefined || node === undefined) return null;
  const far = (id: string) => { const p = island.pos.get(id)!; return Math.hypot(p[0] - hub.x, p[1] - hub.y); };
  const open = node.towers.filter((id) => !conquered(id) && island.pos.has(id)).map((id) => [far(id), id] as const).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).map((x) => x[1]);
  const state = (id: string) => helperOf(false, begun(id));
  const { men, per } = menOf(open, state);
  const helpers = men.map((id) => {
    const leaf = island.map.leafOf.get(id) ?? key, path: number[] = [...island.pos.get(id)!], up = pathTo(island.map, leaf);
    for (let i = up.length - 1; i > up.indexOf(key); i -= 1) { const h = island.hubs.get(up[i]!); if (h !== undefined) path.push(h.x, h.y); }
    path.push(hub.x, hub.y);
    return { id, state: state(id), path, near: leaf === key };
  });
  return helpers.length === 0 ? null : { key, at: [hub.x, hub.y], ring: hub.ring, helpers, per };
}

/**
 * 2026-12-25 (the owner: "when I'm only focused on a part because I'm going through it, the persons aren't traveling to this tower or
 * to the center. Only if I selected it directly by clicking it, then they are coming") — the tower looked at closely, nothing chosen:
 * the same men as for the chosen tower (`chainMarkOf`), but only the men — no box, no foundation drawn. Null when nobody would come
 * (all of it held): then the region's centre keeps them (`musterOf`).
 */
export function lookMusterOf(island: Island, tower: string, needsOf: (id: string) => readonly string[], buildsOf: (id: string) => readonly string[], conquered: (id: string) => boolean, begun: (id: string) => boolean): MusterMark | null {
  if (!island.pos.has(tower)) return null;
  const c = chainMarkOf(island, tower, needsOf, buildsOf, conquered, begun);
  return c === null || c.helpers.length === 0 ? null : { key: tower, at: c.at, ring: 0, helpers: c.helpers, per: c.per, tower };
}

export function chainMarkOf(island: Island, tower: string, needsOf: (id: string) => readonly string[], buildsOf: (id: string) => readonly string[], conquered: (id: string) => boolean, begun: (id: string) => boolean, wayOnGround = false): ChainMark | null {
  const at = island.pos.get(tower);
  if (at === undefined) return null;
  const ch = chainOf(tower, needsOf, buildsOf);
  const P = (id: string) => island.pos.get(id);
  const way = wayOf(tower, needsOf, conquered);
  const onWay = new Set<string>();
  for (let i = 1; i < way.ids.length; i += 1) onWay.add(`${way.ids[i]}>${way.ids[i - 1]}`);
  const links: ChainMark['links'][number][] = [];
  for (const [a, b] of ch.links) { const pa = P(a), pb = P(b); if (pa !== undefined && pb !== undefined) links.push({ a: pa, b: pb, up: false, near: b === tower, way: onWay.has(`${a}>${b}`) }); }
  for (const b of ch.above) { const pb = P(b); if (pb !== undefined) links.push({ a: at, b: pb, up: true, near: false, way: false }); }
  /* The way begins at Start when its first tower stands on nothing known; otherwise it begins at that known tower (a link above). */
  const first = way.ids[way.ids.length - 1]!;
  if (way.fromStart && !conquered(first)) { const q = P(first); if (q !== undefined) links.push({ a: island.home, b: q, up: false, near: false, way: true }); }
  const below = ch.below.filter((id) => island.pos.has(id));
  const stateOf = new Map(below.map((id) => [id, helperOf(conquered(id), begun(id))] as const));
  const all = below.map((id) => stateOf.get(id)!);
  /* Feedback 2026-12-19 (phone, point 8): figures walk only from towers NOT yet conquered (what is still to be done below); the
     counts in the panel stay over all of them. */
  const open = below.filter((id) => !conquered(id));
  const { men, per } = menOf(open, (id) => stateOf.get(id)!);
  const direct = new Set(needsOf(tower));
  const helpers = men.map((id) => ({ id, state: stateOf.get(id)!, path: walkOf(ch, id).flatMap((t) => { const q = P(t); return q === undefined ? [] : [q[0], q[1]]; }), near: direct.has(id) }));
  const counts = { full: all.filter((x) => x === 'full').length, half: all.filter((x) => x === 'half').length, hollow: all.filter((x) => x === 'hollow').length };
  return { tower, at, links, helpers, per, counts, wayOnGround };
}
