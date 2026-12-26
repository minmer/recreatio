/**
 * 2026-12-26 (the owner: "all the paths are staying for all time … the path is shown normally as the background on the grass. Without
 * any changes") — THE WAYS ON THE GRASS, one list for both pictures. Pure, no DOM.
 * <code>
 *   strands   every stretch of ground a road or a path lies on, once each (`rgTrails.ts`): ALL of them, at every level and distance,
 *             whatever is chosen, told, open or asked — nothing here looks at the focus, the zoom, a story, a mode or a guardian
 *   walked    the learner has gone here (a lane walked, or a road whose tower is conquered): the same earth, a little more worn. The
 *             only thing about a way that changes by itself, and only by walking it
 *   lit       a CHOSEN way to a tower (`RegionLayer.lanesShown`: the way the learner is on or asked for; `chosenPath`: the path picked
 *             from its tower; a road by its key: `start:<tower>`, the way to a first tower): its colour lies on the same strands — same
 *             line, same width
 * </code>
 * The 3D picture paints them into the ground itself (`map3d/m3Ways.ts`, the terrain shader), the simple map strokes them flat on its
 * land (`rgDraw.drawWays`). The station look keeps its own traces (`m3FromRegions`).
 */

import type { Scene } from '../wmScene';

export interface GroundWays {
  /** Every strand's points (x, y, …), in a fixed order — the same array while the island is the same. */
  readonly strands: readonly { readonly points: readonly number[] }[];
  /** Per strand 0 or 1. */
  readonly walked: Uint8Array;
  readonly lit: Uint8Array;
  /** Changes exactly when `walked` or `lit` does. */
  readonly key: string;
}

/** A road of the layer (Start's, a harbour's, a laboratory's) as the ways need it. */
export interface WayRoad { readonly key?: string; readonly points: readonly number[]; readonly trail?: number; readonly walked?: boolean }

/** Hosts without trails: every lane and road its own strand (kept per lanes: one array while they are the same). */
const OWN = new WeakMap<Scene['lanes'], { readonly points: readonly number[] }[]>();

export function groundWaysOf(scene: Pick<Scene, 'lanes' | 'trails'>, roads: readonly WayRoad[], lit: ReadonlySet<string>): GroundWays {
  const T = scene.trails;
  let strands: readonly { readonly points: readonly number[] }[];
  if (T !== undefined) strands = T.strands;
  else {
    let own = OWN.get(scene.lanes);
    if (own === undefined || own.length !== scene.lanes.length + roads.length) { own = [...scene.lanes.map((l) => ({ points: l.points })), ...roads.map((r) => ({ points: r.points }))]; OWN.set(scene.lanes, own); }
    strands = own;
  }
  /* What is walked and what is lit, per trail; a strand takes it from any trail it carries. */
  const w = new Set<number>(), g = new Set<number>();
  scene.lanes.forEach((l, i) => {
    const k = T === undefined ? i : T.laneTrail[i] ?? -1;
    if (k < 0) return;
    if (l.style === 'walked') w.add(k);
    if (lit.size > 0 && (lit.has(l.section) || l.sections.some((s) => lit.has(s)))) g.add(k);
  });
  roads.forEach((r, i) => { const k = T === undefined ? scene.lanes.length + i : r.trail ?? -1; if (k < 0) return; if (r.walked === true) w.add(k); if (r.key !== undefined && lit.has(r.key)) g.add(k); });
  const walked = new Uint8Array(strands.length), on = new Uint8Array(strands.length);
  const any = (n: number, of: ReadonlySet<number>): number => (of.size === 0 ? 0 : T === undefined ? (of.has(n) ? 1 : 0) : T.strands[n]!.members.some((m) => of.has(m)) ? 1 : 0);
  let key = '';
  for (let n = 0; n < strands.length; n += 1) { walked[n] = any(n, w); on[n] = any(n, g); key += String.fromCharCode(48 + walked[n]! + 2 * on[n]!); }
  return { strands, walked, lit: on, key };
}

/**
 * THE STATION LOOK's own rule in the simple map (its traces are no ways on grass): a strand shows with a lane of a chosen way, else only
 * near the focus (`RegionLayer.pathFade`) and never on the whole-world view. 1 = shown, per strand.
 */
export function stationShown(scene: Pick<Scene, 'lanes' | 'trails'>, layer: { readonly level: number; readonly faintLanes: boolean; readonly lanesShown: ReadonlySet<string>; readonly pathFade?: readonly number[]; readonly roads: readonly WayRoad[] }): Uint8Array {
  const T = scene.trails, n = T === undefined ? scene.lanes.length + layer.roads.length : T.strands.length, on = new Set<number>();
  const near = (k: number): boolean => (layer.pathFade?.[k] ?? 1) > 0;
  scene.lanes.forEach((l, i) => { const k = T === undefined ? i : T.laneTrail[i] ?? -1; if (layer.level > 0 && (l.sections.some((s) => layer.lanesShown.has(s)) || layer.lanesShown.has(l.section) || (layer.faintLanes && near(k)))) on.add(k); });
  layer.roads.forEach((r, i) => { const k = T === undefined ? scene.lanes.length + i : r.trail ?? -1; if (T === undefined || near(k)) on.add(k); });
  return Uint8Array.from({ length: n }, (_, i) => ((T === undefined ? on.has(i) : T.strands[i]!.members.some((m) => on.has(m))) ? 1 : 0));
}

/** How far a drawn line may leave the way it stands for (world units) — far below what is seen close up. */
const TOLERANCE = 0.3;

/** A way with the points left out that lie on the line between their neighbours (Douglas–Peucker). */
export function straighten(p: readonly number[], tol = TOLERANCE): number[] {
  const n = p.length >> 1;
  if (n <= 2) return p.slice(0, n * 2);
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length > 0) {
    const [a, b] = todo.pop()!;
    const ax = p[a * 2]!, ay = p[a * 2 + 1]!, dx = p[b * 2]! - ax, dy = p[b * 2 + 1]! - ay, L2 = dx * dx + dy * dy;
    let far = tol, at = -1;
    for (let i = a + 1; i < b; i += 1) {
      const qx = p[i * 2]! - ax, qy = p[i * 2 + 1]! - ay, u = L2 === 0 ? 0 : Math.max(0, Math.min(1, (qx * dx + qy * dy) / L2));
      const d = Math.hypot(qx - dx * u, qy - dy * u);
      if (d > far) { far = d; at = i; }
    }
    if (at >= 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) if (keep[i] === 1) out.push(p[i * 2]!, p[i * 2 + 1]!);
  return out;
}

/** The simple map's lines, kept per strands: each with its box (culling) and simpler ones for far views (WAY_TOL world units off at most). */
export interface WayLine { readonly box: readonly [number, number, number, number]; readonly lods: readonly (readonly number[])[] }
export const WAY_TOL = [TOLERANCE, 1.5, 6] as const;
const LINES = new WeakMap<GroundWays['strands'], readonly WayLine[]>();
export function wayLinesOf(strands: GroundWays['strands']): readonly WayLine[] {
  let out = LINES.get(strands);
  if (out === undefined) {
    out = strands.map(({ points: p }): WayLine => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 1 < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!); }
      return { box: [x0, y0, x1, y1], lods: WAY_TOL.map((q) => straighten(p, q)) };
    });
    LINES.set(strands, out);
  }
  return out;
}
/** The coarsest lines that stay within half a pixel at `s` px per world unit. */
export const wayLod = (s: number): number => (WAY_TOL[2] * s <= 0.5 ? 2 : WAY_TOL[1] * s <= 0.5 ? 1 : 0);
