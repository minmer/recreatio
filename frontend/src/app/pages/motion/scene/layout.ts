/**
 * 2026-12-18 — SPACES AND LAYOUTS of the scene module (spec part C4.4): where every element of a scene stands, given the
 * kind of space, the boxes of the elements (their label sizes) and the connections. Pure (no DOM, no React): runs in the
 * app, in node checks (`scripts/app-scene-layout-check.mjs`) and in the import check.
 *
 * <b>Coordinates</b> are those of a drawing (`drawing.ts`): units of the drawing's `size`, x to the right, y DOWN.
 * `at[id]` is the CENTRE of the element's box; `w`/`h` its box (the label box given, or — for sections, bands and cells —
 * the area of the section). `angle` is in degrees like the drawing's `rotate` (clockwise from +x, since y runs down): for
 * a station on a ring the outward direction, for a section of a circular strip its middle.
 *
 * <b>Spaces</b>
 * <code>
 *   free    the author's positions (pins); unplaced elements in rows at the bottom, then pushed apart
 *   ring    stations evenly on a circle (clockwise from the top, by `order` or by following the edges); inputs and outputs
 *           (`role`, or: everything outside the largest cycle) outside the ring next to the stations they connect to
 *   grid    rows × cols cells (`row`/`col`, else the next free cell row by row)
 *   strip   one axis (`axis` or the span of the values), straight (`direction` right | down) or `circular`; sections
 *           `from`–`to` nested by `parent` as stacked bands (outermost level first; on a ring the outermost level inside);
 *           points (`value` only) on lanes beside the bands
 *   levels  a vertical quantity axis: `value` up, columns by `col` or packed so that nothing overlaps
 *   layers  top-down layers of a section/profile: `order`, thickness ∝ `value` (or `from`/`to` on an axis); children
 *           (`parent`) side by side inside their layer
 *   tree    levels from the root (`parent`, else the first edge into a node), `direction` down | right
 *   radial  a concept map around a centre (`role: 'centre'`, else the most connected), rings by distance, wedges by size
 *   flow    the layered auto-layout for connection forms (`layoutGraph.ts`)
 * </code>
 * <b>Pins</b>: a pinned element stands exactly at its pin; the rest only smooths around it. <b>Stability</b>: given the
 * `previous` result, free/radial/tree/flow keep every old element where it was unless something new needs its place
 * (ring, grid, strip, levels and layers are functions of the data and need no memory). <b>Determinism</b>: same input,
 * same output (no randomness, ties broken by input order). <b>Problems</b> are reported, never thrown: `issues` (strings
 * `code id…`) and the same in `problems`:
 * <code>
 *   overlap a b            two boxes overlap
 *   outside id             a box (or a section) leaves the space's box
 *   fit id                 a label does not fit its section, band or cell
 *   edge.throughNode e id  no cheap route around a box was found
 *   section.outsideParent id   a nested section leaves the span of its parent
 *   grid.cellTaken id      two elements in one cell        grid.outside id    row/col beyond the grid
 *   node.duplicate id      node.noPosition id (strip/levels without value)   edge.unknown e    tree.cycle id
 *   parent.unknown id
 * </code>
 */

import { layered, settleBounded, PIN_WEIGHT, type UV } from './layoutGraph';

export type SpaceKind = 'free' | 'ring' | 'grid' | 'strip' | 'levels' | 'layers' | 'tree' | 'radial' | 'flow';

export interface LayoutNode {
  id: string;
  w?: number;
  h?: number;
  pin?: { x: number; y: number };
  /** Nesting: sections of a strip, sub-layers, tree parent. */
  parent?: string;
  order?: number;
  /** Axis position for strip points and levels; thickness for layers. */
  value?: number;
  /** Section span on a strip (or depth span of a layer). */
  from?: number;
  to?: number;
  row?: number;
  col?: number;
  /** Ring: station or input/output outside the ring; radial: the centre. */
  role?: 'station' | 'input' | 'output' | 'centre';
}

export interface LayoutEdge { id?: string; a: string; b: string }

export interface SpaceSpec {
  kind: SpaceKind;
  box: { x: number; y: number; w: number; h: number };
  /** Strip as a ring (plasmid map). */
  circular?: boolean;
  direction?: 'down' | 'right';
  rows?: number;
  cols?: number;
  axis?: { min: number; max: number };
  /** Least free space between boxes (drawing units); default 12. */
  gap?: number;
}

export interface Placed {
  x: number;
  y: number;
  w?: number;
  h?: number;
  angle?: number;
  /** flow: the layer (kept for stability); tree/radial: the depth; strip: the nesting level. */
  layer?: number;
  role?: 'station' | 'input' | 'output' | 'section' | 'point' | 'cell' | 'band' | 'centre' | 'node';
  /** Area of a section, band or cell (top-left, y down). */
  rect?: { x: number; y: number; w: number; h: number };
  /** Area of a section on a circular strip (degrees like `angle`, a0 < a1). */
  arc?: { cx: number; cy: number; r0: number; r1: number; a0: number; a1: number };
}

export interface LayoutProblem { code: string; ids: string[] }

export interface LayoutResult {
  at: Record<string, Placed>;
  edges: Record<string, { points: [number, number][] }>;
  issues: string[];
  problems?: LayoutProblem[];
  /** ring: the circle of the stations; circular strip: centre, inner and outer radius of the bands. */
  ring?: { cx: number; cy: number; r: number; r0?: number };
  /** strip/levels: where the axis runs (min at `from`). */
  axis?: { min: number; max: number; from: [number, number]; to: [number, number] };
  grid?: { x: number; y: number; cw: number; ch: number; rows: number; cols: number };
  /** flow: crossings between adjacent layers and edges reversed to break cycles. */
  crossings?: number;
  reversed?: string[];
}

export const DEFAULT_SIZE = 24;
export const DEFAULT_GAP = 12;
const EPS = 0.01;

/* -- small geometry ------------------------------------------------------------------------------------------------ */

interface Rect { x: number; y: number; w: number; h: number }
type Pt = [number, number];

const rectOf = (p: { x: number; y: number; w?: number; h?: number }): Rect => ({ x: p.x - (p.w ?? 0) / 2, y: p.y - (p.h ?? 0) / 2, w: p.w ?? 0, h: p.h ?? 0 });
const rad = (deg: number): number => (deg * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Liang–Barsky: the parameter range [t0, t1] of segment p→q inside the rectangle, or null. */
function clipT(p: Pt, q: Pt, r: Rect): [number, number] | null {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let t0 = 0, t1 = 1;
  const edges: [number, number][] = [[-dx, p[0] - r.x], [dx, r.x + r.w - p[0]], [-dy, p[1] - r.y], [dy, r.y + r.h - p[1]]];
  for (const [pp, qq] of edges) {
    if (Math.abs(pp) < 1e-12) { if (qq < 0) return null; continue; }
    const t = qq / pp;
    if (pp < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [t0, t1];
}
const inside = (p: Pt, r: Rect): boolean => p[0] > r.x && p[0] < r.x + r.w && p[1] > r.y && p[1] < r.y + r.h;
const shrink = (r: Rect, d: number): Rect => ({ x: r.x + d, y: r.y + d, w: Math.max(0, r.w - 2 * d), h: Math.max(0, r.h - 2 * d) });

/** Does the segment pass through the inside of the rectangle (a touch of half a unit allowed)? */
function hits(p: Pt, q: Pt, r: Rect): boolean {
  const s = shrink(r, 0.5);
  if (s.w <= 0 || s.h <= 0) return false;
  const t = clipT(p, q, s);
  return !!t && t[1] - t[0] > 1e-9;
}

/** Cuts a polyline so that it starts on the border of `a` and ends on the border of `b`. */
export function clipEnds(points: Pt[], a: Rect | null, b: Rect | null): Pt[] {
  let pts = points;
  const cutStart = (list: Pt[], r: Rect): Pt[] => {
    if (!inside(list[0], r)) return list;
    for (let j = 1; j < list.length; j++) {
      if (inside(list[j], r)) continue;
      const t = clipT(list[j - 1], list[j], r);
      const tt = t ? t[1] : 0;
      const p: Pt = [list[j - 1][0] + (list[j][0] - list[j - 1][0]) * tt, list[j - 1][1] + (list[j][1] - list[j - 1][1]) * tt];
      return [p, ...list.slice(j)];
    }
    return list;
  };
  if (a) pts = cutStart(pts, a);
  if (b) pts = cutStart([...pts].reverse(), b).reverse();
  return pts;
}

/** Two segments cross (properly, not at shared ends)? Exported for checks. */
export function segmentsCross(p1: Pt, p2: Pt, q1: Pt, q2: Pt): boolean {
  const d = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(q1, q2, p1), d2 = d(q1, q2, p2), d3 = d(p1, p2, q1), d4 = d(p1, p2, q2);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

/** Crossings between the routed edges of a result (pairs of edges that share no end node). */
export function edgeCrossings(result: LayoutResult, edges: readonly LayoutEdge[]): number {
  const keys = edgeKeys(edges);
  const list = edges.map((e, i) => ({ e, pts: result.edges[keys[i]]?.points ?? [] }));
  let count = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.e.a === b.e.a || a.e.a === b.e.b || a.e.b === b.e.a || a.e.b === b.e.b) continue;
    let crossed = false;
    for (let s = 0; s + 1 < a.pts.length && !crossed; s++) for (let t = 0; t + 1 < b.pts.length && !crossed; t++) crossed = segmentsCross(a.pts[s], a.pts[s + 1], b.pts[t], b.pts[t + 1]);
    if (crossed) count++;
  }
  return count;
}

/** The key of every edge in `result.edges`: its `id`, else `a->b`; repeats get `#2`, `#3`. */
export function edgeKeys(edges: readonly LayoutEdge[]): string[] {
  const seen = new Map<string, number>();
  return edges.map((e) => {
    const base = e.id ?? `${e.a}->${e.b}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

/* -- shared state of one run --------------------------------------------------------------------------------------- */

interface Item { id: string; idx: number; w: number; h: number; node: LayoutNode }

interface Run {
  readonly space: SpaceSpec;
  readonly box: Rect;
  readonly gap: number;
  readonly items: Item[];
  readonly byId: Map<string, Item>;
  readonly edges: { key: string; a: string; b: string }[];
  readonly previous?: LayoutResult;
  readonly at: Record<string, Placed>;
  readonly routes: Record<string, { points: Pt[] }>;
  readonly problems: LayoutProblem[];
  readonly result: LayoutResult;
}

const problem = (run: Run, code: string, ...ids: string[]): void => { run.problems.push({ code, ids }); };

/** Pushes overlapping boxes apart along the axis of least overlap; `mobility` 0 = never moves. */
function separate(run: Run, ids: readonly string[], mobility: (id: string) => number, onlyWith?: ReadonlySet<string>, rounds = 120): void {
  const g = run.gap;
  for (let r = 0; r < rounds; r++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      if (onlyWith && !onlyWith.has(ids[i]) && !onlyWith.has(ids[j])) continue;
      const a = run.at[ids[i]], b = run.at[ids[j]];
      const ma = mobility(ids[i]), mb = mobility(ids[j]);
      if (ma + mb <= 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const px = ((a.w ?? 0) + (b.w ?? 0)) / 2 + g - Math.abs(dx);
      const py = ((a.h ?? 0) + (b.h ?? 0)) / 2 + g - Math.abs(dy);
      if (px <= EPS || py <= EPS) continue;
      const fa = ma / (ma + mb), fb = mb / (ma + mb);
      if (px <= py) {
        const s = dx > 0 ? 1 : dx < 0 ? -1 : 1;
        a.x -= s * px * fa; b.x += s * px * fb;
      } else {
        const s = dy > 0 ? 1 : dy < 0 ? -1 : 1;
        a.y -= s * py * fa; b.y += s * py * fb;
      }
      moved = true;
    }
    if (!moved) return;
  }
}

/** A straight route between two boxes, with one bend around boxes in the way if that is cheap. */
function routeLine(run: Run, key: string, a: string, b: string, obstacles: readonly string[]): void {
  const pa = run.at[a], pb = run.at[b];
  const ra = rectOf(pa), rb = rectOf(pb);
  const others = obstacles.filter((id) => id !== a && id !== b).map((id) => ({ id, r: rectOf(run.at[id]) }));
  const blocked = (pts: Pt[]): string | null => {
    for (let s = 0; s + 1 < pts.length; s++) for (const o of others) if (hits(pts[s], pts[s + 1], o.r)) return o.id;
    return null;
  };
  if (a === b) {
    const r = ra, side = r.x + r.w, g = run.gap;
    run.routes[key] = { points: [[side, r.y + r.h / 4], [side + g, r.y + r.h / 4], [side + g, r.y + (3 * r.h) / 4], [side, r.y + (3 * r.h) / 4]] };
    return;
  }
  const straight = clipEnds([[pa.x, pa.y], [pb.x, pb.y]], ra, rb);
  const first = blocked(straight);
  if (!first) { run.routes[key] = { points: straight }; return; }
  const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
  const size = Math.max(...others.map((o) => Math.hypot(o.r.w, o.r.h) / 2), 1) + run.gap;
  for (const k of [1, 2, 3]) for (const s of [1, -1]) {
    const bend: Pt = [mx + nx * size * k * s, my + ny * size * k * s];
    const pts = clipEnds([[pa.x, pa.y], bend, [pb.x, pb.y]], ra, rb);
    if (!blocked(pts)) { run.routes[key] = { points: pts }; return; }
  }
  run.routes[key] = { points: straight };
  problem(run, 'edge.throughNode', key, first);
}

const prevAt = (run: Run, id: string): Placed | undefined => {
  const p = run.previous?.at?.[id];
  return p && fin(p.x) && fin(p.y) ? p : undefined;
};

/* -- the spaces ---------------------------------------------------------------------------------------------------- */

function place(run: Run, it: Item, x: number, y: number, extra: Partial<Placed> = {}): Placed {
  const p: Placed = { x, y, w: it.w, h: it.h, ...extra };
  run.at[it.id] = p;
  return p;
}

function freeSpace(run: Run): void {
  const { box, gap } = run;
  const loose: Item[] = [];
  for (const it of run.items) {
    const prev = prevAt(run, it.id);
    if (it.node.pin) place(run, it, it.node.pin.x, it.node.pin.y);
    else if (prev) place(run, it, prev.x, prev.y);
    else loose.push(it);
  }
  // rows from the bottom of the box upwards, left to right
  let x = box.x, rowH = 0, y = box.y + box.h;
  for (const it of loose) {
    if (x > box.x && x + it.w > box.x + box.w) { y -= rowH + gap; x = box.x; rowH = 0; }
    place(run, it, x + it.w / 2, y - it.h / 2);
    x += it.w + gap;
    rowH = Math.max(rowH, it.h);
  }
  const looseIds = new Set(loose.map((it) => it.id));
  separate(run, run.items.map((it) => it.id), (id) => (run.byId.get(id)!.node.pin ? 0 : looseIds.has(id) ? 1 : 0.1));
}

/** Tarjan: the largest strongly connected component (≥ 2 nodes), in input order. */
function largestCycle(run: Run): string[] {
  const ids = run.items.map((it) => it.id);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of run.edges) if (e.a !== e.b) out.get(e.a)!.push(e.b);
  let index = 0;
  const idx = new Map<string, number>(), low = new Map<string, number>(), on = new Set<string>(), stack: string[] = [];
  let best: string[] = [];
  const visit = (v: string): void => {
    idx.set(v, index); low.set(v, index); index++; stack.push(v); on.add(v);
    for (const w of out.get(v)!) {
      if (!idx.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!));
    }
    if (low.get(v) === idx.get(v)) {
      const comp: string[] = [];
      let w: string;
      do { w = stack.pop()!; on.delete(w); comp.push(w); } while (w !== v);
      if (comp.length >= 2 && comp.length > best.length) best = comp;
    }
  };
  for (const id of ids) if (!idx.has(id)) visit(id);
  const set = new Set(best);
  return ids.filter((id) => set.has(id));
}

function ringSpace(run: Run): void {
  const { box, gap, items } = run;
  const explicit = items.some((it) => it.node.role === 'station' || it.node.role === 'input' || it.node.role === 'output' || fin(it.node.order));
  let stationIds: string[];
  if (explicit) stationIds = items.filter((it) => it.node.role === 'station' || (!it.node.role && fin(it.node.order))).map((it) => it.id);
  else {
    stationIds = largestCycle(run);
    if (!stationIds.length) stationIds = items.map((it) => it.id);
  }
  const isStation = new Set(stationIds);
  // order: by `order`, else walk the edges from the first station
  let seq: string[];
  if (stationIds.some((id) => fin(run.byId.get(id)!.node.order))) {
    seq = [...stationIds].sort((a, b) => (run.byId.get(a)!.node.order ?? Infinity) - (run.byId.get(b)!.node.order ?? Infinity) || run.byId.get(a)!.idx - run.byId.get(b)!.idx);
  } else {
    seq = [];
    const left = new Set(stationIds);
    let cur: string | undefined = stationIds[0];
    while (cur !== undefined) {
      seq.push(cur); left.delete(cur);
      const from: string = cur;
      const next = run.edges.find((e) => e.a === from && left.has(e.b));
      cur = next ? next.b : stationIds.find((id) => left.has(id));
    }
  }
  const n = seq.length;
  const sats = items.filter((it) => !isStation.has(it.id));
  const st = seq.map((id) => run.byId.get(id)!);
  const maxSW = Math.max(0, ...st.map((s) => s.w)), maxSH = Math.max(0, ...st.map((s) => s.h));
  const maxW = Math.max(0, ...sats.map((s) => s.w)), maxH = Math.max(0, ...sats.map((s) => s.h));
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const extraX = maxSW / 2 + (sats.length ? 2 * gap + maxW : 0);
  const extraY = maxSH / 2 + (sats.length ? 2 * gap + maxH : 0);
  let R = Math.max(1, Math.min(box.w / 2 - extraX, box.h / 2 - extraY));
  const theta = (i: number): number => -90 + (360 * i) / Math.max(1, n);
  if (n >= 2) {
    // the ring must be big enough that neighbouring stations keep `gap` apart
    for (let i = 0; i < n; i++) {
      const a = st[i], b = st[(i + 1) % n];
      if (n === 2 && i === 1) break;
      const phi = rad((theta(i) + theta(i + 1)) / 2 + 90);
      const needX = (a.w + b.w) / 2 + gap, needY = (a.h + b.h) / 2 + gap;
      const c = Math.min(Math.abs(Math.cos(phi)) > 1e-9 ? needX / Math.abs(Math.cos(phi)) : Infinity, Math.abs(Math.sin(phi)) > 1e-9 ? needY / Math.abs(Math.sin(phi)) : Infinity);
      R = Math.max(R, c / (2 * Math.sin(Math.PI / n)));
    }
  }
  st.forEach((s, i) => {
    const t = rad(theta(i));
    place(run, s, n === 1 ? cx : cx + R * Math.cos(t), n === 1 ? cy : cy + R * Math.sin(t), { angle: theta(i), role: 'station' });
  });
  run.result.ring = { cx, cy, r: R };
  // inputs and outputs: next to the stations they connect to, outside the ring
  const radial = (w: number, h: number, t: number): number => (Math.abs(Math.cos(t)) * w) / 2 + (Math.abs(Math.sin(t)) * h) / 2;
  const tangent = (w: number, h: number, t: number): number => (Math.abs(Math.sin(t)) * w) / 2 + (Math.abs(Math.cos(t)) * h) / 2;
  const angleOf = new Map(seq.map((id, i) => [id, rad(theta(i))]));
  const wantAngle = sats.map((s, k) => {
    const near = run.edges.filter((e) => (e.a === s.id && isStation.has(e.b)) || (e.b === s.id && isStation.has(e.a))).map((e) => angleOf.get(e.a === s.id ? e.b : e.a)!);
    if (!near.length) return rad(90 + (k * 360) / Math.max(1, sats.length));
    return Math.atan2(near.reduce((a, t) => a + Math.sin(t), 0), near.reduce((a, t) => a + Math.cos(t), 0));
  });
  const ord = sats.map((_, k) => k).sort((a, b) => wantAngle[a] - wantAngle[b] || sats[a].idx - sats[b].idx);
  const ang = [...wantAngle];
  const rAt = (k: number): number => R + radial(maxSW, maxSH, ang[k]) + 2 * gap + radial(sats[k].w, sats[k].h, ang[k]);
  for (let round = 0; round < 200 && ord.length > 1; round++) {
    let moved = false;
    for (let p = 0; p < ord.length; p++) {
      if (ord.length === 2 && p === 1) break;
      const i = ord[p], j = ord[(p + 1) % ord.length];
      let diff = ang[j] - ang[i];
      if (p === ord.length - 1) diff += 2 * Math.PI;
      const rr = (rAt(i) + rAt(j)) / 2;
      const need = (tangent(sats[i].w, sats[i].h, ang[i]) + tangent(sats[j].w, sats[j].h, ang[j]) + gap) / rr;
      if (diff < need - 1e-9) { const d = (need - diff) / 2; ang[i] -= d; ang[j] += d; moved = true; }
    }
    if (!moved) break;
  }
  sats.forEach((s, k) => {
    const r = rAt(k);
    const toStation = run.edges.some((e) => e.a === s.id && isStation.has(e.b));
    const fromStation = run.edges.some((e) => e.b === s.id && isStation.has(e.a));
    const role = s.node.role === 'input' || s.node.role === 'output' ? s.node.role : fromStation && !toStation ? 'output' : 'input';
    place(run, s, cx + r * Math.cos(ang[k]), cy + r * Math.sin(ang[k]), { angle: deg(ang[k]), role });
  });
  separate(run, items.map((it) => it.id), (id) => (isStation.has(id) ? 0 : 1));
  // routes: neighbouring stations along the ring, everything else straight
  const pos = new Map(seq.map((id, i) => [id, i]));
  const all = items.map((it) => it.id);
  for (const e of run.edges) {
    const i = pos.get(e.a), j = pos.get(e.b);
    if (i !== undefined && j !== undefined && n >= 3 && ((i + 1) % n === j || (j + 1) % n === i)) {
      const t0 = theta(i), t1 = (j + 1) % n === i ? theta(i) - 360 / n : theta(i) + 360 / n;
      const steps = Math.max(4, Math.ceil(Math.abs(t1 - t0) / 6));
      const pts: Pt[] = [];
      for (let s = 0; s <= steps; s++) { const t = rad(t0 + ((t1 - t0) * s) / steps); pts.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
      run.routes[e.key] = { points: clipEnds(pts, rectOf(run.at[e.a]), rectOf(run.at[e.b])) };
    } else routeLine(run, e.key, e.a, e.b, all);
  }
}

function gridSpace(run: Run): void {
  const { box, items, space } = run;
  const placedRow = items.filter((it) => fin(it.node.row) && fin(it.node.col));
  let rows = fin(space.rows) && space.rows > 0 ? Math.floor(space.rows) : 0;
  let cols = fin(space.cols) && space.cols > 0 ? Math.floor(space.cols) : 0;
  if (!cols) cols = Math.max(1, ...placedRow.map((it) => Math.floor(it.node.col!) + 1), rows ? Math.ceil(items.length / rows) : Math.ceil(Math.sqrt(items.length)));
  if (!rows) rows = Math.max(1, ...placedRow.map((it) => Math.floor(it.node.row!) + 1), Math.ceil(items.length / cols));
  const cw = box.w / cols, ch = box.h / rows;
  run.result.grid = { x: box.x, y: box.y, cw, ch, rows, cols };
  const taken = new Map<string, string>();
  const put = (it: Item, r: number, c: number): void => {
    const cell = `${r},${c}`;
    if (taken.has(cell)) problem(run, 'grid.cellTaken', it.id, taken.get(cell)!);
    else taken.set(cell, it.id);
    if (r < 0 || c < 0 || r >= rows || c >= cols) problem(run, 'grid.outside', it.id);
    const rect = { x: box.x + c * cw, y: box.y + r * ch, w: cw, h: ch };
    place(run, it, rect.x + cw / 2, rect.y + ch / 2, { role: 'cell', rect });
    if (it.w > cw - run.gap / 2 + EPS || it.h > ch - run.gap / 2 + EPS) problem(run, 'fit', it.id);
  };
  for (const it of placedRow) put(it, Math.floor(it.node.row!), Math.floor(it.node.col!));
  let next = 0;
  for (const it of items) {
    if (fin(it.node.row) && fin(it.node.col)) continue;
    while (taken.has(`${Math.floor(next / cols)},${next % cols}`)) next++;
    put(it, Math.floor(next / cols), next % cols);
    next++;
  }
  const all = items.map((it) => it.id);
  for (const e of run.edges) routeLine(run, e.key, e.a, e.b, all);
}

/** Depth of every node by `parent` among `among` (cycles and unknown parents count as roots). */
function depths(run: Run, among: readonly Item[]): Map<string, number> {
  const ids = new Set(among.map((it) => it.id));
  const out = new Map<string, number>();
  for (const it of among) {
    let d = 0, cur = it.node.parent;
    const seen = new Set([it.id]);
    while (cur && ids.has(cur) && !seen.has(cur)) { seen.add(cur); d++; cur = run.byId.get(cur)!.node.parent; }
    out.set(it.id, d);
  }
  return out;
}

/** Greedy lanes for intervals [lo, hi]: the first lane whose last interval ends before `lo − gap`. */
function lanes(spans: { id: string; lo: number; hi: number }[], gap: number): Map<string, number> {
  const ends: number[] = [];
  const out = new Map<string, number>();
  for (const s of [...spans].sort((a, b) => a.lo - b.lo)) {
    let k = ends.findIndex((e) => e + gap <= s.lo);
    if (k < 0) { k = ends.length; ends.push(s.hi); } else ends[k] = s.hi;
    out.set(s.id, k);
  }
  return out;
}

function stripSpace(run: Run): void {
  const { box, gap, items, space } = run;
  const sections = items.filter((it) => fin(it.node.from) && fin(it.node.to));
  const points = items.filter((it) => !(fin(it.node.from) && fin(it.node.to)));
  for (const p of points) if (!fin(p.node.value)) problem(run, 'node.noPosition', p.id);
  const values = [...sections.flatMap((s) => [s.node.from!, s.node.to!]), ...points.filter((p) => fin(p.node.value)).map((p) => p.node.value!)];
  let min = fin(space.axis?.min) ? space.axis!.min : values.length ? Math.min(...values) : 0;
  let max = fin(space.axis?.max) ? space.axis!.max : values.length ? Math.max(...values) : 1;
  if (max === min) max = min + 1;
  if (max < min) [min, max] = [max, min];
  const frac = (v: number): number => (v - min) / (max - min);
  const depth = depths(run, sections);
  const L = sections.length ? Math.max(...depth.values()) + 1 : 0;
  for (const s of sections) {
    const par = s.node.parent ? run.byId.get(s.node.parent) : undefined;
    if (s.node.parent && !par) problem(run, 'parent.unknown', s.id);
    if (par && fin(par.node.from) && fin(par.node.to)) {
      const lo = Math.min(par.node.from, par.node.to), hi = Math.max(par.node.from, par.node.to);
      if (Math.min(s.node.from!, s.node.to!) < lo - 1e-9 || Math.max(s.node.from!, s.node.to!) > hi + 1e-9) problem(run, 'section.outsideParent', s.id);
    }
  }
  // sections of one level must not overlap on the axis
  for (let i = 0; i < sections.length; i++) for (let j = i + 1; j < sections.length; j++) {
    const a = sections[i], b = sections[j];
    if (depth.get(a.id) !== depth.get(b.id)) continue;
    const lo = Math.max(Math.min(a.node.from!, a.node.to!), Math.min(b.node.from!, b.node.to!));
    const hi = Math.min(Math.max(a.node.from!, a.node.to!), Math.max(b.node.from!, b.node.to!));
    if (hi - lo > 1e-9) problem(run, 'overlap', a.id, b.id);
  }
  const pts = points.filter((p) => fin(p.node.value));
  if (space.circular) {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const maxPW = Math.max(0, ...pts.map((p) => p.w)), maxPH = Math.max(0, ...pts.map((p) => p.h));
    const outer = Math.max(1, Math.min(box.w / 2 - (pts.length ? maxPW + gap : 0), box.h / 2 - (pts.length ? maxPH + gap : 0)));
    const inner = outer * 0.45;
    const bandR = L ? (outer - inner) / L : 0;
    const angle = (v: number): number => -90 + 360 * frac(v);
    run.result.ring = { cx, cy, r: outer, r0: inner };
    run.result.axis = { min, max, from: [cx, cy - outer], to: [cx, cy - outer] };
    for (const s of sections) {
      const d = depth.get(s.id)!;
      const a0 = angle(Math.min(s.node.from!, s.node.to!)), a1 = angle(Math.max(s.node.from!, s.node.to!));
      const r0 = inner + d * bandR, r1 = r0 + bandR, rm = (r0 + r1) / 2, am = (a0 + a1) / 2;
      place(run, s, cx + rm * Math.cos(rad(am)), cy + rm * Math.sin(rad(am)), { angle: am, layer: d, role: 'section', arc: { cx, cy, r0, r1, a0, a1 } });
      if (s.w > rad(a1 - a0) * rm + EPS || s.h > bandR + EPS) problem(run, 'fit', s.id);
    }
    // points outside the ring, pushed apart along it
    const ang = pts.map((p) => rad(angle(p.node.value!)));
    const order = pts.map((_, k) => k).sort((a, b) => ang[a] - ang[b] || pts[a].idx - pts[b].idx);
    const rOf = (k: number): number => outer + gap + (Math.abs(Math.cos(ang[k])) * pts[k].w) / 2 + (Math.abs(Math.sin(ang[k])) * pts[k].h) / 2;
    for (let round = 0; round < 200 && order.length > 1; round++) {
      let moved = false;
      for (let q = 0; q + 1 < order.length; q++) {
        const i = order[q], j = order[q + 1];
        const need = ((Math.abs(Math.sin(ang[i])) * pts[i].w + Math.abs(Math.cos(ang[i])) * pts[i].h) / 2 + (Math.abs(Math.sin(ang[j])) * pts[j].w + Math.abs(Math.cos(ang[j])) * pts[j].h) / 2 + gap / 2) / ((rOf(i) + rOf(j)) / 2);
        if (ang[j] - ang[i] < need - 1e-9) { const d = (need - (ang[j] - ang[i])) / 2; ang[i] -= d; ang[j] += d; moved = true; }
      }
      if (!moved) break;
    }
    pts.forEach((p, k) => place(run, p, cx + rOf(k) * Math.cos(ang[k]), cy + rOf(k) * Math.sin(ang[k]), { angle: deg(ang[k]), role: 'point' }));
  } else {
    const down = space.direction === 'down';
    // along: the axis; across: the bands (outermost level first), then lanes of points
    const along0 = down ? box.y : box.x, alongN = down ? box.h : box.w;
    const across0 = down ? box.x : box.y, acrossN = down ? box.w : box.h;
    const pos = (v: number): number => along0 + alongN * frac(v);
    const extentAlong = (it: Item): number => (down ? it.h : it.w);
    const extentAcross = (it: Item): number => (down ? it.w : it.h);
    const laneOf = lanes(pts.map((p) => ({ id: p.id, lo: pos(p.node.value!) - extentAlong(p) / 2, hi: pos(p.node.value!) + extentAlong(p) / 2 })), gap / 2);
    const laneCount = pts.length ? Math.max(...laneOf.values()) + 1 : 0;
    const laneSize = Math.max(0, ...pts.map(extentAcross)) + gap / 2;
    const bandsN = Math.max(0, acrossN - laneCount * laneSize - (laneCount ? gap / 2 : 0));
    const band = L ? bandsN / L : 0;
    run.result.axis = down
      ? { min, max, from: [across0 + L * band, along0], to: [across0 + L * band, along0 + alongN] }
      : { min, max, from: [along0, across0 + L * band], to: [along0 + alongN, across0 + L * band] };
    for (const s of sections) {
      const d = depth.get(s.id)!;
      const a = pos(Math.min(s.node.from!, s.node.to!)), b = pos(Math.max(s.node.from!, s.node.to!));
      const rect = down ? { x: across0 + d * band, y: a, w: band, h: b - a } : { x: a, y: across0 + d * band, w: b - a, h: band };
      place(run, s, rect.x + rect.w / 2, rect.y + rect.h / 2, { w: rect.w, h: rect.h, layer: d, role: 'section', rect });
      if (s.w > rect.w + EPS || s.h > rect.h + EPS) problem(run, 'fit', s.id);
    }
    for (const p of pts) {
      const c = across0 + L * band + gap / 2 + laneOf.get(p.id)! * laneSize + laneSize / 2;
      const v = pos(p.node.value!);
      place(run, p, down ? c : v, down ? v : c, { role: 'point' });
    }
  }
  for (const p of points) if (!fin(p.node.value)) place(run, p, box.x + p.w / 2, box.y + box.h - p.h / 2, { role: 'point' });
  const free = items.filter((it) => !sections.includes(it)).map((it) => it.id);
  for (const e of run.edges) routeLine(run, e.key, e.a, e.b, free);
}

function levelsSpace(run: Run): void {
  const { box, gap, items, space } = run;
  for (const it of items) if (!fin(it.node.value)) problem(run, 'node.noPosition', it.id);
  const vals = items.filter((it) => fin(it.node.value)).map((it) => it.node.value!);
  let min = fin(space.axis?.min) ? space.axis!.min : vals.length ? Math.min(...vals) : 0;
  let max = fin(space.axis?.max) ? space.axis!.max : vals.length ? Math.max(...vals) : 1;
  if (max === min) max = min + 1;
  const maxH = Math.max(0, ...items.map((it) => it.h));
  const top = box.y + maxH / 2, bottom = box.y + box.h - maxH / 2;
  const yOf = (v: number): number => bottom - ((v - min) / (max - min)) * (bottom - top);
  // columns: given, else the first column where the last box stays clear
  const col = new Map<string, number>();
  const sorted = [...items].sort((a, b) => (a.node.value ?? min) - (b.node.value ?? min) || a.idx - b.idx);
  const last: { y: number; h: number }[] = [];
  for (const it of sorted) {
    if (fin(it.node.col)) { col.set(it.id, Math.max(0, Math.floor(it.node.col))); continue; }
    const y = yOf(it.node.value ?? min);
    let k = last.findIndex((l) => Math.abs(l.y - y) >= (l.h + it.h) / 2 + gap / 2);
    if (k < 0) { k = last.length; last.push({ y, h: it.h }); } else last[k] = { y, h: it.h };
    col.set(it.id, k);
  }
  const C = Math.max(1, ...[...col.values()].map((c) => c + 1));
  const cw = box.w / C;
  for (const it of items) place(run, it, box.x + (col.get(it.id)! + 0.5) * cw, yOf(it.node.value ?? min), { role: 'node' });
  run.result.axis = { min, max, from: [box.x, bottom], to: [box.x, top] };
  const all = items.map((it) => it.id);
  for (const e of run.edges) routeLine(run, e.key, e.a, e.b, all);
}

function layersSpace(run: Run): void {
  const { box, items, space } = run;
  const right = space.direction === 'right';
  const tops = items.filter((it) => !it.node.parent || !run.byId.has(it.node.parent));
  const kids = items.filter((it) => !tops.includes(it));
  tops.sort((a, b) => (a.node.order ?? Infinity) - (b.node.order ?? Infinity) || a.idx - b.idx);
  const along0 = right ? box.x : box.y, alongN = right ? box.w : box.h;
  const onAxis = tops.length > 0 && tops.every((t) => fin(t.node.from) && fin(t.node.to));
  const span = new Map<string, [number, number]>();
  if (onAxis) {
    const vals = tops.flatMap((t) => [t.node.from!, t.node.to!]);
    const min = fin(space.axis?.min) ? space.axis!.min : Math.min(...vals);
    const max = fin(space.axis?.max) && space.axis!.max !== min ? space.axis!.max : Math.max(...vals) === min ? min + 1 : Math.max(...vals);
    for (const t of tops) span.set(t.id, [along0 + (alongN * (Math.min(t.node.from!, t.node.to!) - min)) / (max - min), along0 + (alongN * (Math.max(t.node.from!, t.node.to!) - min)) / (max - min)]);
    run.result.axis = right ? { min, max, from: [box.x, box.y], to: [box.x + box.w, box.y] } : { min, max, from: [box.x, box.y], to: [box.x, box.y + box.h] };
  } else {
    const weight = tops.map((t) => (fin(t.node.value) && t.node.value > 0 ? t.node.value : 1));
    const total = weight.reduce((a, b) => a + b, 0) || 1;
    let at = along0;
    tops.forEach((t, k) => { const len = (alongN * weight[k]) / total; span.set(t.id, [at, at + len]); at += len; });
  }
  for (const t of tops) {
    const [a, b] = span.get(t.id)!;
    const rect = right ? { x: a, y: box.y, w: b - a, h: box.h } : { x: box.x, y: a, w: box.w, h: b - a };
    place(run, t, rect.x + rect.w / 2, rect.y + rect.h / 2, { w: rect.w, h: rect.h, role: 'band', rect });
    if (t.w > rect.w + EPS || t.h > rect.h + EPS) problem(run, 'fit', t.id);
  }
  for (const t of tops) {
    const mine = kids.filter((k) => k.node.parent === t.id).sort((a, b) => (a.node.order ?? Infinity) - (b.node.order ?? Infinity) || a.idx - b.idx);
    const rect = run.at[t.id].rect!;
    mine.forEach((k, i) => {
      const f = (i + 0.5) / mine.length;
      place(run, k, right ? rect.x + rect.w / 2 : rect.x + rect.w * f, right ? rect.y + rect.h * f : rect.y + rect.h / 2, { role: 'node' });
    });
  }
  for (const k of kids) if (!run.at[k.id]) place(run, k, box.x + box.w / 2, box.y + box.h / 2, { role: 'node' });
  const free = kids.map((k) => k.id);
  for (const e of run.edges) routeLine(run, e.key, e.a, e.b, free);
}

/** u/v frame of a direction: down = layers top to bottom (u = y), right = layers left to right (u = x). */
function frame(run: Run): { toUV: (x: number, y: number) => UV; toXY: (p: UV) => Pt; su: (it: Item) => number; sv: (it: Item) => number; box: { u0: number; U: number; v0: number; V: number } } {
  const right = run.space.direction === 'right';
  const b = run.box;
  return right
    ? { toUV: (x, y) => ({ u: x, v: y }), toXY: (p) => [p.u, p.v], su: (it) => it.w, sv: (it) => it.h, box: { u0: b.x, U: b.w, v0: b.y, V: b.h } }
    : { toUV: (x, y) => ({ u: y, v: x }), toXY: (p) => [p.v, p.u], su: (it) => it.h, sv: (it) => it.w, box: { u0: b.y, U: b.h, v0: b.x, V: b.w } };
}

function flowSpace(run: Run): void {
  const f = frame(run);
  const prevRoutes = new Map<string, UV[]>();
  for (const [key, r] of Object.entries(run.previous?.edges ?? {})) if (Array.isArray(r?.points)) prevRoutes.set(key, r.points.map((p) => f.toUV(p[0], p[1])));
  const out = layered({
    nodes: run.items.map((it) => {
      const prev = prevAt(run, it.id);
      return { id: it.id, su: f.su(it), sv: f.sv(it), order: it.node.order, pin: it.node.pin ? f.toUV(it.node.pin.x, it.node.pin.y) : undefined,
        prev: prev ? f.toUV(prev.x, prev.y) : undefined, prevLayer: prev?.layer };
    }),
    edges: run.edges,
    box: f.box,
    gap: run.gap,
    hasPrevious: !!run.previous,
    prevRoutes
  });
  for (const it of run.items) {
    const [x, y] = f.toXY(out.pos.get(it.id)!);
    place(run, it, x, y, { layer: out.layer.get(it.id), role: 'node' });
  }
  for (const e of run.edges) {
    const r = out.routes.get(e.key);
    if (r) run.routes[e.key] = { points: r.map(f.toXY) };
  }
  run.result.crossings = out.crossings;
  if (out.reversed.length) run.result.reversed = out.reversed;
}

function treeSpace(run: Run): void {
  const { items, gap } = run;
  const f = frame(run);
  // parents: `parent`, else the first edge into a node
  const parent = new Map<string, string>();
  for (const it of items) {
    if (!it.node.parent) continue;
    if (run.byId.has(it.node.parent) && it.node.parent !== it.id) parent.set(it.id, it.node.parent);
    else problem(run, 'parent.unknown', it.id);
  }
  for (const e of run.edges) if (!parent.has(e.b) && e.a !== e.b && !items.find((it) => it.id === e.b)?.node.parent) parent.set(e.b, e.a);
  for (const it of items) {
    const seen = new Set<string>([it.id]);
    let cur = parent.get(it.id);
    while (cur && !seen.has(cur)) { seen.add(cur); cur = parent.get(cur); }
    if (cur) { problem(run, 'tree.cycle', it.id); parent.delete(it.id); }
  }
  const rank = (a: Item, b: Item): number => (a.node.order ?? Infinity) - (b.node.order ?? Infinity) || a.idx - b.idx;
  const children = new Map<string, Item[]>(items.map((it) => [it.id, []]));
  for (const it of items) { const p = parent.get(it.id); if (p) children.get(p)!.push(it); }
  for (const list of children.values()) list.sort(rank);
  const roots = items.filter((it) => !parent.has(it.id)).sort(rank);
  const depth = new Map<string, number>();
  const pre: Item[] = [];
  const walk = (it: Item, d: number): void => { depth.set(it.id, d); pre.push(it); for (const c of children.get(it.id)!) walk(c, d + 1); };
  for (const r of roots) walk(r, 0);
  const L = Math.max(0, ...depth.values()) + 1;
  const layers: Item[][] = Array.from({ length: L }, () => []);
  for (const it of pre) layers[depth.get(it.id)!].push(it);
  // u: bands
  const minG = Math.max(2 * gap, 16), maxG = minG * 3;
  const thick = layers.map((l) => Math.max(0, ...l.filter((it) => !it.node.pin).map(f.su)));
  const sum = thick.reduce((a, b) => a + b, 0);
  const lg = L > 1 ? Math.min(maxG, Math.max(minG, (f.box.U - sum) / (L - 1))) : 0;
  const band: number[] = [];
  const hasPrev = !!run.previous;
  let at = f.box.u0 + (hasPrev ? 0 : Math.max(0, (f.box.U - sum - lg * (L - 1)) / 2));
  let bottom = -Infinity;
  for (let k = 0; k < L; k++) {
    const prevU = hasPrev ? layers[k].map((it) => prevAt(run, it.id)).filter((p): p is Placed => !!p).map((p) => f.toUV(p.x, p.y).u) : [];
    const want = prevU.length ? prevU.sort((a, b) => a - b)[prevU.length >> 1] : bottom === -Infinity ? at + thick[k] / 2 : bottom + lg + thick[k] / 2;
    band[k] = bottom === -Infinity ? want : Math.max(want, bottom + minG + thick[k] / 2);
    bottom = band[k] + thick[k] / 2;
    at = bottom + lg;
  }
  const pos = new Map<string, UV>();
  const sep = (a: Item, b: Item): number => (f.sv(a) + f.sv(b)) / 2 + gap;
  if (!hasPrev) {
    // tidy: every subtree gets the breadth it needs, the parent stands over the middle of its children
    const breadth = new Map<string, number>();
    const measure = (it: Item): number => {
      const kids = children.get(it.id)!;
      const inner = kids.reduce((s, c, i) => s + measure(c) + (i ? gap : 0), 0);
      const b = Math.max(f.sv(it), inner);
      breadth.set(it.id, b);
      return b;
    };
    const total = roots.reduce((s, r, i) => s + measure(r) + (i ? gap : 0), 0);
    const lay = (it: Item, left: number): void => {
      const b = breadth.get(it.id)!;
      pos.set(it.id, { u: band[depth.get(it.id)!], v: left + b / 2 });
      const kids = children.get(it.id)!;
      const inner = kids.reduce((s, c, i) => s + breadth.get(c.id)! + (i ? gap : 0), 0);
      let x = left + (b - inner) / 2;
      for (const c of kids) { lay(c, x); x += breadth.get(c.id)! + gap; }
    };
    let x = f.box.v0 + (f.box.V - total) / 2;
    for (const r of roots) { lay(r, x); x += breadth.get(r.id)! + gap; }
  } else {
    for (const it of pre) {
      const prev = prevAt(run, it.id);
      const p = parent.get(it.id);
      const v = prev ? f.toUV(prev.x, prev.y).v : p && pos.has(p) ? pos.get(p)!.v : f.box.v0 + f.box.V / 2;
      pos.set(it.id, { u: band[depth.get(it.id)!], v });
    }
  }
  // pins and (with a previous layout) room for new things: settle every level in its order
  if (hasPrev || items.some((it) => it.node.pin)) {
    for (let k = 0; k < L; k++) {
      const row = [...layers[k]].sort((a, b) => {
        const va = a.node.pin ? f.toUV(a.node.pin.x, a.node.pin.y).v : pos.get(a.id)!.v;
        const vb = b.node.pin ? f.toUV(b.node.pin.x, b.node.pin.y).v : pos.get(b.id)!.v;
        return va - vb || a.idx - b.idx;
      });
      const placed = settleBounded(
        row.map((it) => (it.node.pin ? f.toUV(it.node.pin.x, it.node.pin.y).v : pos.get(it.id)!.v)),
        row.map((it) => (it.node.pin ? PIN_WEIGHT : 1)),
        row.slice(0, -1).map((it, i) => sep(it, row[i + 1])),
        row.map(f.sv), f.box.v0, f.box.v0 + f.box.V);
      row.forEach((it, i) => { pos.get(it.id)!.v = placed[i]; });
    }
  }
  for (const it of items) {
    if (it.node.pin) pos.set(it.id, f.toUV(it.node.pin.x, it.node.pin.y));
    const [x, y] = f.toXY(pos.get(it.id)!);
    place(run, it, x, y, { layer: depth.get(it.id), role: 'node' });
  }
  // routes: parent → child as an elbow between the bands; other edges straight
  const all = items.map((it) => it.id);
  for (const e of run.edges) {
    const childOf = parent.get(e.b) === e.a ? 'down' : parent.get(e.a) === e.b ? 'up' : null;
    if (!childOf) { routeLine(run, e.key, e.a, e.b, all); continue; }
    const p = childOf === 'down' ? e.a : e.b, c = childOf === 'down' ? e.b : e.a;
    const pi = run.byId.get(p)!, ci = run.byId.get(c)!;
    const pp = pos.get(p)!, cp = pos.get(c)!;
    const kp = depth.get(p)!, kc = depth.get(c)!;
    const mid = (band[kp] + thick[kp] / 2 + band[kc] - thick[kc] / 2) / 2;
    const pts: UV[] = [{ u: pp.u + f.su(pi) / 2, v: pp.v }, { u: mid, v: pp.v }, { u: mid, v: cp.v }, { u: cp.u - f.su(ci) / 2, v: cp.v }];
    const xy = pts.map(f.toXY).filter((q, i, arr) => i === 0 || Math.abs(q[0] - arr[i - 1][0]) > 1e-9 || Math.abs(q[1] - arr[i - 1][1]) > 1e-9);
    run.routes[e.key] = { points: childOf === 'down' ? xy : xy.reverse() };
  }
}

function radialSpace(run: Run): void {
  const { box, gap, items } = run;
  if (!items.length) return;
  const degree = new Map(items.map((it) => [it.id, 0]));
  for (const e of run.edges) if (e.a !== e.b) { degree.set(e.a, degree.get(e.a)! + 1); degree.set(e.b, degree.get(e.b)! + 1); }
  const centre = items.find((it) => it.node.role === 'centre') ?? [...items].sort((a, b) => degree.get(b.id)! - degree.get(a.id)! || a.idx - b.idx)[0];
  // BFS tree from the centre (neighbours in input order); unreached nodes hang on the centre
  const nbrs = new Map<string, string[]>(items.map((it) => [it.id, []]));
  for (const e of run.edges) if (e.a !== e.b) { nbrs.get(e.a)!.push(e.b); nbrs.get(e.b)!.push(e.a); }
  const idx = (id: string): number => run.byId.get(id)!.idx;
  for (const list of nbrs.values()) list.sort((a, b) => idx(a) - idx(b));
  const parent = new Map<string, string>(), depth = new Map<string, number>([[centre.id, 0]]);
  const queue = [centre.id];
  while (queue.length) {
    const v = queue.shift()!;
    for (const w of nbrs.get(v)!) if (!depth.has(w)) { depth.set(w, depth.get(v)! + 1); parent.set(w, v); queue.push(w); }
  }
  for (const it of items) if (!depth.has(it.id)) { depth.set(it.id, 1); parent.set(it.id, centre.id); }
  const kids = new Map<string, string[]>(items.map((it) => [it.id, []]));
  for (const it of items) { const p = parent.get(it.id); if (p) kids.get(p)!.push(it.id); }
  for (const list of kids.values()) list.sort((a, b) => (run.byId.get(a)!.node.order ?? Infinity) - (run.byId.get(b)!.node.order ?? Infinity) || idx(a) - idx(b));
  const leaves = new Map<string, number>();
  const count = (id: string): number => { const n = kids.get(id)!.reduce((s, k) => s + count(k), 0) || 1; leaves.set(id, n); return n; };
  count(centre.id);
  // wedges: every child its share of the parent's wedge by leaves
  const angle = new Map<string, number>([[centre.id, -90]]);
  const wedge = (id: string, a0: number, a1: number): void => {
    let a = a0;
    const total = leaves.get(id)!;
    for (const k of kids.get(id)!) {
      const share = ((a1 - a0) * leaves.get(k)!) / total;
      angle.set(k, a + share / 2);
      wedge(k, a, a + share);
      a += share;
    }
  };
  const first = kids.get(centre.id)!.length;
  wedge(centre.id, -90 - (first ? 180 / first : 0), 270 - (first ? 180 / first : 0));
  // radii: far enough from the ring inside, and neighbours on one ring keep `gap` apart
  const D = Math.max(...depth.values());
  // extents of a box along the radius and across it, at the node's own angle
  const ext = (id: string, t: number, across: boolean): number => {
    const it = run.byId.get(id)!;
    const c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
    return across ? (s * it.w + c * it.h) / 2 : (c * it.w + s * it.h) / 2;
  };
  const ring: number[] = [0];
  for (let d = 1; d <= D; d++) {
    const on = items.filter((it) => depth.get(it.id) === d).map((it) => it.id).sort((a, b) => angle.get(a)! - angle.get(b)!);
    const inner = items.filter((it) => depth.get(it.id) === d - 1).map((it) => it.id);
    let r = 0;
    for (const id of on) {
      const t = rad(angle.get(id)!);
      const reach = d === 1 ? ext(centre.id, t, false) : Math.max(...inner.map((m) => ext(m, rad(angle.get(m)!), false)));
      r = Math.max(r, ring[d - 1] + reach + ext(id, t, false) + 2 * gap);
    }
    for (let i = 0; i < on.length && on.length > 1; i++) {
      const a = on[i], b = on[(i + 1) % on.length];
      let da = rad(angle.get(b)! - angle.get(a)!);
      if (i === on.length - 1) da += 2 * Math.PI;
      const need = ext(a, rad(angle.get(a)!), true) + ext(b, rad(angle.get(b)!), true) + gap;
      if (da > 1e-6) r = Math.max(r, need / (2 * Math.sin(Math.min(da, Math.PI) / 2)));
    }
    ring.push(r);
  }
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const hasPrev = !!run.previous;
  const fresh = new Set<string>();
  for (const it of items) {
    const prev = prevAt(run, it.id);
    if (it.node.pin) place(run, it, it.node.pin.x, it.node.pin.y, { layer: depth.get(it.id), role: it === centre ? 'centre' : 'node' });
    else if (hasPrev && prev) place(run, it, prev.x, prev.y, { layer: depth.get(it.id), angle: angle.get(it.id), role: it === centre ? 'centre' : 'node' });
    else {
      fresh.add(it.id);
      const d = depth.get(it.id)!, t = rad(angle.get(it.id)!);
      const p = hasPrev && parent.get(it.id) && run.at[parent.get(it.id)!] ? run.at[parent.get(it.id)!] : null;
      const base = p ? { x: p.x, y: p.y } : { x: cx, y: cy };
      const r = p ? ring[d] - ring[d - 1] : ring[d];
      place(run, it, base.x + r * Math.cos(t), base.y + r * Math.sin(t), { layer: d, angle: angle.get(it.id), role: it === centre ? 'centre' : 'node' });
    }
  }
  separate(run, items.map((it) => it.id), (id) => (run.byId.get(id)!.node.pin ? 0 : !hasPrev || fresh.has(id) ? 1 : 0.1));
  const all = items.map((it) => it.id);
  for (const e of run.edges) routeLine(run, e.key, e.a, e.b, all);
}

/* -- the entry ----------------------------------------------------------------------------------------------------- */

/**
 * Lays out one scene. Never throws: what does not work is in `issues`. Pass the last result as `previous` after a small
 * edit so that only nearby things move.
 */
export function layoutScene(space: SpaceSpec, nodes: readonly LayoutNode[], edges: readonly LayoutEdge[], previous?: LayoutResult): LayoutResult {
  const rawBox = space?.box ?? { x: 0, y: 0, w: 300, h: 300 };
  const box: Rect = { x: fin(rawBox.x) ? rawBox.x : 0, y: fin(rawBox.y) ? rawBox.y : 0, w: fin(rawBox.w) && rawBox.w > 0 ? rawBox.w : 300, h: fin(rawBox.h) && rawBox.h > 0 ? rawBox.h : 300 };
  const gap = fin(space?.gap) && space.gap >= 0 ? space.gap : DEFAULT_GAP;
  const problems: LayoutProblem[] = [];
  const result: LayoutResult = { at: {}, edges: {}, issues: [], problems };
  const items: Item[] = [];
  const byId = new Map<string, Item>();
  for (const node of nodes ?? []) {
    if (!node || typeof node.id !== 'string' || !node.id) continue;
    if (byId.has(node.id)) { problems.push({ code: 'node.duplicate', ids: [node.id] }); continue; }
    const it: Item = { id: node.id, idx: items.length, w: fin(node.w) && node.w >= 0 ? node.w : DEFAULT_SIZE, h: fin(node.h) && node.h >= 0 ? node.h : DEFAULT_SIZE,
      node: { ...node, pin: node.pin && fin(node.pin.x) && fin(node.pin.y) ? node.pin : undefined } };
    items.push(it);
    byId.set(node.id, it);
  }
  const keys = edgeKeys(edges ?? []);
  const goodEdges: { key: string; a: string; b: string }[] = [];
  (edges ?? []).forEach((e, i) => {
    if (e && byId.has(e.a) && byId.has(e.b)) goodEdges.push({ key: keys[i], a: e.a, b: e.b });
    else problems.push({ code: 'edge.unknown', ids: [keys[i]] });
  });
  const run: Run = { space, box, gap, items, byId, edges: goodEdges, previous, at: result.at, routes: result.edges, problems, result };

  switch (space?.kind) {
    case 'ring': ringSpace(run); break;
    case 'grid': gridSpace(run); break;
    case 'strip': stripSpace(run); break;
    case 'levels': levelsSpace(run); break;
    case 'layers': layersSpace(run); break;
    case 'tree': treeSpace(run); break;
    case 'radial': radialSpace(run); break;
    case 'flow': flowSpace(run); break;
    default: freeSpace(run); break;
  }

  // pins in the structured spaces: the pinned element stands at its pin, only boxes in its way move
  if (space?.kind === 'ring' || space?.kind === 'grid' || space?.kind === 'strip' || space?.kind === 'levels' || space?.kind === 'layers') {
    const pinned = new Set(items.filter((it) => it.node.pin).map((it) => it.id));
    if (pinned.size) {
      for (const id of pinned) { const p = run.at[id]; const pin = byId.get(id)!.node.pin!; p.x = pin.x; p.y = pin.y; if (p.rect || p.arc) { p.rect = undefined; p.arc = undefined; p.w = byId.get(id)!.w; p.h = byId.get(id)!.h; } }
      const loose = items.filter((it) => !run.at[it.id].rect && !run.at[it.id].arc).map((it) => it.id);
      separate(run, loose, (id) => (pinned.has(id) ? 0 : 1), pinned);
      const obstacles = loose;
      for (const e of goodEdges) if (pinned.has(e.a) || pinned.has(e.b)) routeLine(run, e.key, e.a, e.b, obstacles);
    }
  }

  // what is wrong: overlaps of boxes (not of areas), anything outside the box
  const boxes = items.filter((it) => run.at[it.id] && !run.at[it.id].rect && !run.at[it.id].arc);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = rectOf(run.at[boxes[i].id]), b = rectOf(run.at[boxes[j].id]);
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > EPS && iy > EPS) problems.push({ code: 'overlap', ids: [boxes[i].id, boxes[j].id] });
  }
  for (const it of items) {
    const p = run.at[it.id];
    if (!p) continue;
    let r: Rect = p.rect ?? rectOf(p);
    if (p.arc) r = { x: p.arc.cx - p.arc.r1, y: p.arc.cy - p.arc.r1, w: 2 * p.arc.r1, h: 2 * p.arc.r1 };
    if (r.x < box.x - 0.5 || r.y < box.y - 0.5 || r.x + r.w > box.x + box.w + 0.5 || r.y + r.h > box.y + box.h + 0.5) problems.push({ code: 'outside', ids: [it.id] });
  }

  // rounded, so that the same input gives the same numbers everywhere
  const q = (v: number): number => Math.round(v * 1000) / 1000;
  for (const p of Object.values(result.at)) {
    p.x = q(p.x); p.y = q(p.y);
    if (p.w !== undefined) p.w = q(p.w);
    if (p.h !== undefined) p.h = q(p.h);
    if (p.angle !== undefined) p.angle = q(p.angle);
    if (p.rect) p.rect = { x: q(p.rect.x), y: q(p.rect.y), w: q(p.rect.w), h: q(p.rect.h) };
    if (p.arc) p.arc = { cx: q(p.arc.cx), cy: q(p.arc.cy), r0: q(p.arc.r0), r1: q(p.arc.r1), a0: q(p.arc.a0), a1: q(p.arc.a1) };
    for (const k of Object.keys(p) as (keyof Placed)[]) if (p[k] === undefined) delete p[k];
  }
  for (const r of Object.values(result.edges)) r.points = r.points.map((p) => [q(p[0]), q(p[1])]);
  result.issues = problems.map((p) => [p.code, ...p.ids].join(' '));
  return result;
}
