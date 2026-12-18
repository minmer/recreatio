/**
 * 2026-12-18 (round 3) — WHAT THE REGIONS VIEW HANDS THE RENDERER, as pure functions (the view only holds the choices; the check
 * runs these directly): the scene on the island (`viewScene`) and the region layer (`regionLayerOf`). Neither moves anything —
 * positions come from the island alone; a focus, a lens, a chosen tower or a chosen layer item (story, lab, question path, lesson)
 * only changes what is strong and what is faded.
 */

import type { Rgb } from '../wmColors';
import type { Scene } from '../wmScene';
import type { Lines } from '../wmTypes';
import { pathTo, type RgInput, type RgMap } from './rgBuild';
import type { RegionLayer, RouteMark, StopMark } from './rgDraw';
import type { Island, LayerAnchor } from './rgIsland';
import type { MapLayers } from './rgLayers';
import type { LensLine, TowerLook } from './rgLenses';

/** Below this zoom only the roads between top regions are drawn (the main roads). */
export const INNER_BELOW = 0.2;
/** Tower names per screen at most. */
export const NAME_BUDGET = 5;
/** Pillars: none below this zoom (the far view shows regions, not towers), full size from `TOWERS_FULL`, continuous in between. */
export const TOWERS_FROM = 0.17;
export const TOWERS_FULL = 0.55;

const NO_BLOCKS: Scene['blocks'] = [];

/** A chosen item of a layer. */
export interface LayerItem { readonly kind: 'story' | 'lab' | 'path' | 'lesson'; readonly id: string }

/** Route colours when a story names none (opaque, apart from the region tints). */
export const ROUTE_COLOURS: readonly Rgb[] = [[193, 39, 45], [0, 119, 182], [106, 76, 156], [214, 124, 0], [0, 140, 110], [180, 60, 140]];
const PATH_COLOUR: Rgb = [176, 120, 0];
const LESSON_COLOUR: Rgb = [47, 127, 208];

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
  return { ...base, places, byId: new Map(places.map((x) => [x.id, x] as const)), loops, blocks: NO_BLOCKS, ground: island.ground, extent };
}

/** The towers an item stands for (what stays strong when it is chosen). */
export function itemTowers(layers: MapLayers | null, item: LayerItem | null): string[] {
  if (layers === null || item === null) return [];
  if (item.kind === 'story') { const s = layers.stories.find((x) => x.id === item.id); return s === undefined ? [] : [...new Set([...s.stations.map((x) => x.tower), ...s.required])]; }
  if (item.kind === 'lab') { const l = layers.labs.find((x) => x.id === item.id); return l === undefined ? [] : [...new Set([...l.needs, ...l.uses])]; }
  if (item.kind === 'path') return [...(layers.paths.find((x) => x.id === item.id)?.steps ?? [])];
  return [...(layers.lessons.find((x) => x.id === item.id)?.towers ?? [])];
}

/**
 * The routes of the layers: every story always (quiet; strong when chosen), a question path or a lesson only when chosen — each
 * from its fixed spot (harbour, gate, signpost, building) through its towers in order. Stretches shared by several routes get
 * side-by-side slots in a fixed order (by route id), so a route never jumps when another one is chosen.
 */
export function routesOf(island: Island, layers: MapLayers | null, item: LayerItem | null): RouteMark[] {
  if (layers === null) return [];
  const spot = (id: string): number[] => { const s = island.anchors.get(id); return s === undefined ? [] : [s.x, s.y]; };
  const through = (towers: readonly string[]): number[] => towers.flatMap((t) => { const p = island.pos.get(t); return p === undefined ? [] : [p[0], p[1]]; });
  const raw: Omit<RouteMark, 'offsets'>[] = [];
  for (const s of layers.stories) {
    const head = spot(s.id);
    const towers = s.stations.map((x) => x.tower).filter((t) => island.pos.has(t));
    const points = [...head, ...through(towers)];
    const pt = (k: number): [number, number] | null => (k < 0 || 2 * k + 1 >= points.length ? null : [points[2 * k]!, points[2 * k + 1]!]);
    const lead = head.length / 2;
    const checkpoints = s.checkpoints.flatMap((cp) => {
      if (cp.station === undefined) return [];
      const a = pt(lead + cp.station), b = pt(lead + cp.station + 1);
      if (a === null && b === null) return [];
      if (a === null || b === null) { const q = (a ?? b)!; return [{ x: q[0], y: q[1] }]; }
      return [{ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }];
    });
    raw.push({ id: s.id, kind: 'story', colour: storyColour(layers, s.id), points, strong: item?.kind === 'story' && item.id === s.id, dotted: false, checkpoints });
  }
  for (const p of layers.paths) if (item?.kind === 'path' && item.id === p.id) raw.push({ id: p.id, kind: 'path', colour: PATH_COLOUR, points: [...spot(p.id), ...through(p.steps)], strong: true, dotted: true, checkpoints: [] });
  for (const l of layers.lessons) if (item?.kind === 'lesson' && item.id === l.id) raw.push({ id: l.id, kind: 'lesson', colour: LESSON_COLOUR, points: [...spot(l.id), ...through([...new Set(l.items.flatMap((it) => it.towers))])], strong: true, dotted: false, checkpoints: [] });
  const segKey = (pts: readonly number[], j: number): string => {
    const a = `${Math.round(pts[j]!)},${Math.round(pts[j + 1]!)}`, b = `${Math.round(pts[j + 2]!)},${Math.round(pts[j + 3]!)}`;
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  };
  const users = new Map<string, string[]>();
  for (const rt of [...raw].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    for (let j = 0; j + 3 < rt.points.length; j += 2) { const k = segKey(rt.points, j); const l = users.get(k) ?? []; if (!l.includes(rt.id)) l.push(rt.id); users.set(k, l); }
  }
  return raw.map((rt) => {
    const offsets: number[] = [];
    for (let j = 0; j + 3 < rt.points.length; j += 2) { const l = users.get(segKey(rt.points, j)) ?? [rt.id]; offsets.push(l.indexOf(rt.id) - (l.length - 1) / 2); }
    return { ...rt, offsets };
  });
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
  } else if (item.kind === 'path') {
    (layers.paths.find((x) => x.id === item.id)?.steps ?? []).forEach((t, k) => add(t, { mark: String(k + 1) }));
  } else {
    (layers.lessons.find((x) => x.id === item.id)?.items ?? []).forEach((it, k) => { for (const t of it.towers) add(t, { mark: String(k + 1) }); });
  }
  return out;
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

export interface LayerInput {
  readonly island: Island;
  readonly lines: Lines;
  /** The focused region (null: the whole world) and the chosen tower. */
  readonly at: string | null;
  readonly tower: string | null;
  readonly lens: 'map' | 'stage' | 'stories' | 'paths' | 'lesson';
  /** The chosen self-study flow of the lens "stories" (drawn on its own roads by the renderer's route focus) — null: none. */
  readonly activeLine: LensLine | null;
  readonly isFlow: boolean;
  /** The towers of the chosen stage (lens "stage"). */
  readonly stageSet: ReadonlySet<string> | null;
  /** The layers (`rgLayers.ts`) and the chosen item of one of them. */
  readonly layers: MapLayers | null;
  readonly item: LayerItem | null;
  readonly conquered: (tower: string) => boolean;
  readonly topIndex: ReadonlyMap<string, number>;
  readonly hue: (key: string) => Rgb;
  readonly progress: (key: string) => { readonly done: number; readonly total: number };
  readonly regionName: (key: string) => readonly string[];
  readonly sub: (o: { readonly key: string; readonly pct: number; readonly inStage: number | null; readonly total: number }) => string;
  readonly anchorName: (id: string) => string;
  readonly look: (id: string) => TowerLook;
  readonly ready: (id: string) => boolean;
  readonly order: ReadonlyMap<string, number>;
  readonly onGround?: (x: number, y: number) => void;
  readonly onBuilding?: (id: string) => void;
}

export function regionLayerOf(o: LayerInput): RegionLayer {
  const { island, lines, at, tower, lens, activeLine, isFlow, stageSet, layers, item } = o;
  const map = island.map;
  const path = pathTo(map, at);
  const allTowers = [...map.towers.keys()];
  const focusSet = at === null ? null : new Set(map.nodes.get(at)?.towers ?? []);
  const chosen = item === null ? null : new Set(itemTowers(layers, item));
  const lensTowers: ReadonlySet<string> | null = chosen ?? (activeLine !== null && isFlow ? new Set(activeLine.stops.map((s) => s.tower)) : stageSet);
  const under = (leaf: string): boolean => at === null || (!leaf.startsWith('~') && pathTo(map, leaf).includes(at));
  const lensHas = (towers: readonly string[]) => lensTowers === null || towers.some((id) => lensTowers.has(id));
  const areas = [...island.areas.values()].map((a) => {
    const n = map.nodes.get(a.key)!;
    const pr = o.progress(a.key);
    const share = pr.total === 0 ? 0 : pr.done / pr.total;
    const inStage = stageSet === null ? null : n.towers.filter((id) => stageSet.has(id)).length;
    return {
      ...a, hue: o.hue(a.key), strength: 0.12 + 0.28 * share,
      dim: (at !== null && !under(a.key) && !path.includes(a.key)) || !lensHas(n.towers),
      name: o.regionName(a.key), sub: o.sub({ key: a.key, pct: Math.round(share * 100), inStage, total: n.towers.length }),
      on: path.includes(a.key)
    };
  });
  const focusEdges = new Set<number>();
  if (at !== null) island.edges.forEach((e, i) => { if (!e.coast && under(e.a) !== under(e.b)) focusEdges.add(i); });
  const lensKind = lens === 'stories' ? 'story' : lens === 'paths' ? 'path' : lens === 'lesson' ? 'lesson' : null;
  const buildings = [...island.anchors.values()].map((s) => ({
    ...s, name: o.anchorName(s.id),
    dim: item !== null ? item.id !== s.id
      : (at !== null && s.leaf !== null && !under(s.leaf)) || (lensKind !== null && s.kind !== lensKind) || lens === 'stage'
  }));
  const routes = routesOf(island, layers, item);
  const stops = stopsOf(island, layers, item, o.conquered, routes);
  let dimmed: Set<string> | null = null;
  if (tower === null && lensTowers !== null && (stageSet === null || chosen !== null)) dimmed = new Set(allTowers.filter((id) => !lensTowers.has(id)));
  else if (tower === null && stageSet === null && focusSet !== null) dimmed = new Set(allTowers.filter((id) => !focusSet.has(id)));
  const topOfEnd = (id: string): number | null => { const x = endTower(lines, id); return map.towers.has(x) ? o.topIndex.get(x) ?? null : null; };
  const inner = new Set<string>();
  const dimLanes = new Set<string>();
  for (const s of lines.sections.values()) {
    if (s.from === s.to) continue;
    const a = topOfEnd(s.from), b = topOfEnd(s.to);
    if (a !== null && a === b) inner.add(s.id);
    if (focusSet !== null && !focusSet.has(endTower(lines, s.from)) && !focusSet.has(endTower(lines, s.to))) dimLanes.add(s.id);
  }
  const namePrio = new Map<string, number>();
  for (const id of allTowers) if (o.look(id) === 'fading') namePrio.set(id, 2);
  const nextReady = (focusSet === null ? allTowers : [...focusSet]).filter((id) => o.ready(id)).sort((x, y) => (o.order.get(x) ?? 0) - (o.order.get(y) ?? 0))[0];
  if (nextReady !== undefined) namePrio.set(nextReady, 1);
  if (tower !== null) namePrio.set(tower, 0);
  return {
    areas, edges: island.edges, focusEdges,
    connectors: island.connectors.map((c) => ({ key: c.key, a: c.a, b: c.b, x: c.x, y: c.y, angle: c.angle, weight: c.forward + c.back, dir: c.forward > c.back ? 1 as const : c.back > c.forward ? -1 as const : 0 as const })),
    buildings, roads: island.roads.map((r) => ({ key: r.key, points: r.points })), routes, stops, dimmed,
    dimLanes: focusSet === null || tower !== null ? null : dimLanes, innerLanes: inner, innerBelow: INNER_BELOW, namePrio, nameBudget: NAME_BUDGET,
    towersFrom: TOWERS_FROM, towersFull: TOWERS_FULL,
    ...(o.onGround === undefined ? {} : { onGround: o.onGround }), ...(o.onBuilding === undefined ? {} : { onBuilding: o.onBuilding })
  };
}
