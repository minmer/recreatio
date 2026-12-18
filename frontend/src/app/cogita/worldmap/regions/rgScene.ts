/**
 * 2026-12-18 — THE TOWERS OF ONE REGION, DRAWN BY THE CLASSIC RENDERER (`WorldPillars`). Pure.
 *
 * The deepest level of the regions view shows its towers as the classic map's pillars, at their role-based positions
 * (`rgBuild.ts`): a reduced `Scene` built by the classic `sceneOf` from a small geometry (only these towers, no tracks), then given
 * the regions view's own look — nothing else of the classic map is drawn:
 * <code>
 *   height     the level reached (levels: level / levels; without levels: by look), never the missing cards
 *   colour     the colour of the top-level region; conquered full + a flag (`PlainLook.flags`), fading matt, met matt + an outline
 *              (`PlainLook.outlined`), not started light — no rings, stars, due flags, discs, dots
 *   names      the short name on the pillar top, only for towers `planLabels` keeps
 *   lines      none by default; a chosen tower: its direct prerequisites and dependents as arcs (the classic `RouteFocus.arcs`),
 *              the rest faded; a lens: its own line through its consecutive stops inside the region only
 *   context    the neighbouring regions as dashed outlines with their names (the classic `outlines`); marks at the foot of border
 *              towers towards the region they face; labs as small houses on free cells
 * </code>
 */

import type { Geometry } from '../wmGeometry';
import type { Outline } from '../wmParts';
import type { RouteFocus } from '../wmFocus';
import { sceneOf, type Scene, type ScenePlace } from '../wmScene';
import type { Rgb } from '../wmColors';
import type { WorldState } from '../wmState';
import type { Lines, World } from '../wmTypes';
import type { PlainLook } from '../WorldPillars';
import { CELL, cellCorners, cellNeighbours, cellXY, cellKeyOf, type RgMap } from './rgBuild';
import type { LensLine, TowerLook } from './rgLenses';

/* -- Labels that never overlap ---------------------------------------------------------------------------------------------- */

/** A label as a box centred at (x, y), world units; `prio`: lower is more important. */
export interface LabelItem { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly prio: number }
export type Box4 = readonly [number, number, number, number];

const boxOf = (l: LabelItem): Box4 => [l.x - l.w / 2, l.y - l.h / 2, l.x + l.w / 2, l.y + l.h / 2];
export const overlaps = (a: Box4, b: Box4): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Which labels are shown: by priority (then in the given order), a label that would overlap one already kept or a blocked box
 * (a region name, a lab) is dropped. Returns the kept ids.
 */
export function planLabels(items: readonly LabelItem[], blocked: readonly Box4[] = []): Set<string> {
  const kept: Box4[] = [];
  const out = new Set<string>();
  const order = items.map((it, i) => [it, i] as const).sort((a, b) => a[0].prio - b[0].prio || a[1] - b[1]);
  for (const [it] of order) {
    const b = boxOf(it);
    if (blocked.some((x) => overlaps(x, b)) || kept.some((x) => overlaps(x, b))) continue;
    kept.push(b);
    out.add(it.id);
  }
  return out;
}

/** Priority of a tower name: the chosen tower, the next tower, fading towers, then the rest. */
export function towerPrio(id: string, o: { readonly chosen: string | null; readonly next: string | null; readonly fading: ReadonlySet<string> }): number {
  return id === o.chosen ? 0 : id === o.next ? 1 : o.fading.has(id) ? 2 : 3;
}

/** The rough size of a text (world units) at a font size `fs` (world units): average glyph 0.56 em, line 1.15 em. */
export const textBox = (text: string, fs: number, rows = 1): { w: number; h: number } => ({ w: Math.max(1, text.length) * fs * 0.56 / rows + fs * 0.4, h: fs * 1.15 * rows });

/* -- The pillars of a region ---------------------------------------------------------------------------------------------------- */

/** The full radius of a pillar in the regions view (cell centres are CELL·√3 ≈ 48.5 apart). */
export const PILLAR_R = CELL * 0.8;
/** Height (world units, before `heightScale`) of a pillar at the full level, and of one not started. */
const H_FULL = 40;
const H_NONE = 6;

export function heightFor(look: TowerLook, level: number, levels: number): number {
  const frac = levels > 0 ? Math.max(0, Math.min(1, level / levels)) : look === 'conquered' ? 1 : look === 'fading' ? 0.7 : look === 'met' ? 0.35 : 0;
  return H_NONE + (H_FULL - H_NONE) * frac;
}

export interface LeafScene {
  readonly scene: Scene;
  readonly plain: PlainLook;
  readonly outlines: readonly Outline[];
}

/**
 * The reduced scene of one deepest region. `labels`: the towers whose names are shown; `colour`: the colour of the region;
 * `labs`: lab spots (`labSpots`) in this region; `neighbours`: names of the regions next to it (key → name).
 */
export function leafScene(o: {
  readonly world: World; readonly lines: Lines; readonly state: WorldState; readonly map: RgMap; readonly leaf: string;
  readonly colour: Rgb; readonly look: (id: string) => TowerLook; readonly short: (id: string) => string; readonly labels: ReadonlySet<string>;
  readonly levels: number; readonly labs: readonly { readonly x: number; readonly y: number }[]; readonly neighbourName: (key: string) => string;
}): LeafScene {
  const { map, leaf } = o;
  const node = map.nodes.get(leaf);
  const ids = node?.towers.filter((id) => map.leafOf.get(id) === leaf && map.towers.has(id)) ?? [];
  const positions: Record<string, readonly [number, number]> = {};
  const radii: Record<string, number> = {};
  for (const id of ids) { const t = map.towers.get(id)!; positions[id] = [t.x, t.y]; radii[id] = PILLAR_R; }
  const g: Geometry = {
    version: `rg:${leaf}`, positions, radii, nodeOf: {}, tracks: [], inner: [], noRoute: [], nodes: {}, placed: [],
    stats: { layoutMs: 0, tracksMs: 0, smoothed: 0, cornered: 0, iterations: 0 }
  };
  const base = sceneOf(o.world, o.lines, o.state, g, { placeColour: () => o.colour, lineColour: new Map(), fallback: o.colour, only: new Set(ids) });
  const places: ScenePlace[] = base.places.map((p) => {
    const look = o.look(p.id);
    const h = heightFor(look, o.state.places.get(p.id)?.level ?? 0, o.levels);
    const own = ((h - 6) / 3.6) ** 2;
    return {
      ...p, label: o.labels.has(p.id) ? o.short(p.id) : '', color: o.colour,
      sat: look === 'conquered' ? 'full' : look === 'new' ? 'never' : 'partly',
      missing: own, own, conquered: false, levels: 0, level: 0, dot: null, station: false, perfect: false,
      knowledge: { known: 0, learning: 0, faded: 0 }, share: 0, remedial: 0, discs: [], placed: false, implied: false, due: false, dueShare: 0
    };
  });
  const scene: Scene = { ...base, places, byId: new Map(places.map((p) => [p.id, p] as const)), lanes: [], junctions: [], links: [], loops: [], blocks: [], home: null, tracks: [] };
  const sides = new Map<string, number[]>();
  for (const id of ids) {
    const t = map.towers.get(id)!;
    if (t.role !== 'border' || t.faces === undefined) continue;
    const f = map.nodes.get(t.faces)?.centre;
    if (f !== undefined) sides.set(id, [Math.atan2(f[1] - t.y, f[0] - t.x)]);
  }
  const plain: PlainLook = {
    flags: new Set(ids.filter((id) => o.look(id) === 'conquered')),
    outlined: new Set(ids.filter((id) => o.look(id) === 'met')),
    sides, houses: o.labs
  };
  return { scene, plain, outlines: neighbourOutlines(map, leaf, o.neighbourName) };
}

/* -- Neighbours as outlines ----------------------------------------------------------------------------------------------------- */

const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const EDGE: readonly (readonly [number, number])[] = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]];
const ptKey = (p: readonly [number, number]) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;

/** The boundary of a set of cells as one closed polygon (the longest loop), world units. */
export function outlineOf(cells: readonly { readonly q: number; readonly r: number }[]): number[] {
  const set = new Set(cells.map((c) => cellKeyOf(c)));
  const next = new Map<string, [number, number]>();
  const start: [number, number][] = [];
  for (const c of cells) {
    const corners = cellCorners(c.q, c.r);
    DIRS.forEach(([dq, dr], i) => {
      if (set.has(`${c.q + dq},${c.r + dr}`)) return;
      const [a, b] = EDGE[i]!;
      next.set(ptKey(corners[a]!), corners[b]!);
      start.push(corners[a]!);
    });
  }
  let best: number[] = [];
  const seen = new Set<string>();
  for (const s of start) {
    if (seen.has(ptKey(s))) continue;
    const loop: number[] = [];
    let at: [number, number] | undefined = s;
    for (let guard = 0; at !== undefined && guard < 20000; guard += 1) {
      const k = ptKey(at);
      if (seen.has(k)) break;
      seen.add(k);
      loop.push(at[0], at[1]);
      at = next.get(k);
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** The deepest regions touching `leaf`, as dashed outlines named at the cell next to the shared border. */
export function neighbourOutlines(map: RgMap, leaf: string, nameOf: (key: string) => string): Outline[] {
  const leafOfCell = new Map<string, string>();
  for (const c of map.cells) leafOfCell.set(cellKeyOf(c), c.path[c.path.length - 1] ?? c.region);
  const mine = map.cells.filter((c) => leafOfCell.get(cellKeyOf(c)) === leaf);
  const touch = new Map<string, { q: number; r: number }[]>();
  for (const c of mine) for (const nb of cellNeighbours(c.q, c.r)) {
    const o = leafOfCell.get(nb);
    if (o === undefined || o === leaf) continue;
    const [q, r] = nb.split(',').map(Number) as [number, number];
    const l = touch.get(o) ?? [];
    if (!l.some((x) => x.q === q && x.r === r)) l.push({ q, r });
    touch.set(o, l);
  }
  const out: Outline[] = [];
  for (const [k, near] of [...touch].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const cells = map.cells.filter((c) => leafOfCell.get(cellKeyOf(c)) === k);
    const pts = near.map((c) => cellXY(c.q, c.r));
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const at = [...pts].sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0]!;
    out.push({ key: k, name: nameOf(k), points: outlineOf(cells), label: { x: at[0], y: at[1] + CELL * 0.5 } });
  }
  return out;
}

/* -- Lines as arcs ---------------------------------------------------------------------------------------------------------------- */

const EMPTY: ReadonlySet<string> = new Set();
const focusOf = (shown: Iterable<string>, arcs: (readonly [string, string])[]): RouteFocus => ({
  missing: new Set(shown), passed: EMPTY, remaining: EMPTY, done: EMPTY, nodes: EMPTY, gates: EMPTY, current: null, arcs
});

/**
 * A chosen tower: arcs from its direct prerequisites and to its direct dependents inside the region; with `way`, also the chain
 * from the region's entry to it (each step the first prerequisite inside the region, in the world's order). The rest fades.
 */
export function towerFocus(map: RgMap, inLeaf: ReadonlySet<string>, chosen: string, way: boolean, order: ReadonlyMap<string, number>): RouteFocus {
  const needs = new Map<string, string[]>();
  const builds = new Map<string, string[]>();
  for (const [n, t] of map.edges) {
    if (!inLeaf.has(n) || !inLeaf.has(t)) continue;
    (needs.get(t) ?? needs.set(t, []).get(t)!).push(n);
    (builds.get(n) ?? builds.set(n, []).get(n)!).push(t);
  }
  const shown = new Set<string>([chosen]);
  const arcs: [string, string][] = [];
  for (const n of needs.get(chosen) ?? []) { shown.add(n); arcs.push([n, chosen]); }
  for (const b of builds.get(chosen) ?? []) { shown.add(b); arcs.push([chosen, b]); }
  if (way) {
    let at = chosen;
    const visited = new Set([chosen]);
    for (let guard = 0; guard < 64; guard += 1) {
      const prev = [...(needs.get(at) ?? [])].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))[0];
      if (prev === undefined || visited.has(prev)) break;
      if (!arcs.some(([a, b]) => a === prev && b === at)) arcs.push([prev, at]);
      visited.add(prev);
      shown.add(prev);
      at = prev;
    }
  }
  return focusOf(shown, arcs);
}

/** A lens line inside the region: arcs only between CONSECUTIVE stops that are both here; its stops here stay lit. */
export function lineFocus(line: LensLine, inLeaf: ReadonlySet<string>): RouteFocus {
  const arcs: [string, string][] = [];
  const stops = line.stops.map((s) => s.tower);
  for (let i = 0; i + 1 < stops.length; i += 1) if (inLeaf.has(stops[i]!) && inLeaf.has(stops[i + 1]!)) arcs.push([stops[i]!, stops[i + 1]!]);
  return focusOf(stops.filter((s) => inLeaf.has(s)), arcs);
}
