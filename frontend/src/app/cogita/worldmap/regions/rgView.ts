/**
 * 2026-12-18 (round 3) — WHAT THE REGIONS VIEW HANDS THE RENDERER, as pure functions (the view only holds the choices; the check
 * runs these directly): the scene on the island (`viewScene`) and the region layer (`regionLayerOf`). Neither moves anything —
 * positions come from the island alone; a focus, a lens or a chosen tower only changes what is strong and what is faded.
 */

import type { Rgb } from '../wmColors';
import type { Scene } from '../wmScene';
import type { Lines } from '../wmTypes';
import { pathTo, type RgMap } from './rgBuild';
import type { RegionLayer } from './rgDraw';
import type { Island } from './rgIsland';
import type { LensLine, TowerLook } from './rgLenses';

/** Below this zoom only the roads between top regions are drawn (the main roads). */
export const INNER_BELOW = 0.2;
/** Tower names per screen at most. */
export const NAME_BUDGET = 5;

const NO_BLOCKS: Scene['blocks'] = [];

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

export interface LayerInput {
  readonly island: Island;
  readonly lines: Lines;
  /** The focused region (null: the whole world) and the chosen tower. */
  readonly at: string | null;
  readonly tower: string | null;
  readonly lens: 'map' | 'stage' | 'stories' | 'paths' | 'lesson';
  /** The chosen line of the lens (episode, flow, question path, lesson) and whether it is a flow (drawn on its own roads). */
  readonly activeLine: LensLine | null;
  readonly isFlow: boolean;
  /** The towers of the chosen stage (lens "stage"). */
  readonly stageSet: ReadonlySet<string> | null;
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
  const { island, lines, at, tower, lens, activeLine, isFlow, stageSet } = o;
  const map = island.map;
  const path = pathTo(map, at);
  const allTowers = [...map.towers.keys()];
  const focusSet = at === null ? null : new Set(map.nodes.get(at)?.towers ?? []);
  const lensTowers: ReadonlySet<string> | null = activeLine !== null ? new Set(activeLine.stops.map((s) => s.tower)) : stageSet;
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
    dim: (at !== null && s.leaf !== null && !under(s.leaf)) || (lensKind !== null && (s.kind !== lensKind || (activeLine !== null && activeLine.id !== s.id))) || lens === 'stage'
  }));
  let lensLine: RegionLayer['lensLine'] = null;
  if (activeLine !== null && tower === null) {
    const stops = activeLine.stops.map((st, i) => { const q = island.pos.get(st.tower); return q === undefined ? null : { x: q[0], y: q[1], mark: st.mark ?? String(i + 1) }; }).filter((x): x is NonNullable<typeof x> => x !== null);
    lensLine = { points: isFlow ? [] : stops.flatMap((s) => [s.x, s.y]), stops };
  }
  let dimmed: Set<string> | null = null;
  if (tower === null && lensTowers !== null && stageSet === null) dimmed = new Set(allTowers.filter((id) => !lensTowers.has(id)));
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
    buildings, roads: island.roads.map((r) => ({ key: r.key, points: r.points })), lensLine, dimmed,
    dimLanes: focusSet === null || tower !== null ? null : dimLanes, innerLanes: inner, innerBelow: INNER_BELOW, namePrio, nameBudget: NAME_BUDGET,
    ...(o.onGround === undefined ? {} : { onGround: o.onGround }), ...(o.onBuilding === undefined ? {} : { onBuilding: o.onBuilding })
  };
}
