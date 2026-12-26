/**
 * 2026-12-26 (the owner: "all the paths are staying for all time … the path is shown normally as the background on the grass. Without
 * any changes") — THE WAYS ON THE GRASS, one list for both pictures. Pure, no DOM.
 * <code>
 *   strands   every stretch of ground a road or a path lies on, once each (`rgTrails.ts`): ALL of them, at every level and distance,
 *             whatever is chosen, told, open or asked — nothing here looks at the focus, the zoom, a story, a mode or a guardian
 *   walked    the learner has gone here (a lane walked, or a road whose tower is conquered): the same earth, a little more worn. The
 *             only thing about a way that changes by itself, and only by walking it
 *   lit       a CHOSEN way to a tower (`RegionLayer.lanesShown`: the way the learner is on or asked for; `chosenPath`: the path picked
 *             from its tower): its colour lies on the same strands — same line, same width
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
export interface WayRoad { readonly points: readonly number[]; readonly trail?: number; readonly walked?: boolean }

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
  roads.forEach((r, i) => { const k = T === undefined ? scene.lanes.length + i : r.trail ?? -1; if (k >= 0 && r.walked === true) w.add(k); });
  const walked = new Uint8Array(strands.length), on = new Uint8Array(strands.length);
  const any = (n: number, of: ReadonlySet<number>): number => (of.size === 0 ? 0 : T === undefined ? (of.has(n) ? 1 : 0) : T.strands[n]!.members.some((m) => of.has(m)) ? 1 : 0);
  let key = '';
  for (let n = 0; n < strands.length; n += 1) { walked[n] = any(n, w); on[n] = any(n, g); key += String.fromCharCode(48 + walked[n]! + 2 * on[n]!); }
  return { strands, walked, lit: on, key };
}
