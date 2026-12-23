/**
 * 2026-12-19 (map round 4) — THE TERRITORY, pure (no DOM, no React, no texts): every tower's FIELD (its seat plus the land that
 * belongs to it), ONE planar graph of border arcs, and the height of every field from its prerequisites. Built once per island
 * (`rgIsland.ts`, cached by the island's hash): the same world gives the same fields on every device.
 * <code>
 *   fields     a power diagram of the seats (weight from the number of questions: W = WEIGHT_K · s² · clamp(½ log₂(n / n̄), ±½),
 *              s the tower spacing) evaluated at p + warp(p) — the island's own kind of warp at the tower spacing, scaled by
 *              FIELD_WARP: organic edges, no straight runs, no 60° corners, never a grid. The hex territories only decided which
 *              region a tower is in (they never shape a border): a region's territory is the union of its towers' fields. A disc
 *              of PAD_K tower radii round every seat always belongs to it (the flat pad, never a border inside). The land the fields
 *              may cover: the territories' cells and the seats, generously (the visible coast is the terrain's, `m3Terrain`)
 *   grid       labels on a grid of about s / 8; a piece of a field cut off from its seat (the warp folding) goes to its neighbours
 *   arcs       marching squares over the labels: a crossing on every grid edge between two labels, placed exactly where the two
 *              labels' scores meet (bisection — no staircase), a junction where three or more meet; chains between junctions are
 *              the ARCS. Each arc exists once, both sides reference it (left / right); it is smoothed and simplified as one piece
 *              with its end vertices fixed, so fills (`rings`, walked from the same arcs) and lines meet exactly at every junction
 *   levels     an arc's kind: coast (a field and the sea), start, region (two deepest regions; `depth` = the level it separates,
 *              0 = the top: the groups) or field (two towers of one deepest region)
 *   height     elevation = ½ · longest prerequisite chain below / the longest + ½ · transitive prerequisites / the most: the same
 *              for every learner; a field is never lower than any of its prerequisites (cycles are cut where found). A region's
 *              elevation is the mean of its fields
 *   labs       2026-12-23 (owner: "the height the same thing") — every laboratory has its own field after the towers' (`firstLab`): a seat
 *              of weight 0 in the same power diagram, its height from its needed towers exactly as a tower's with the same
 *              prerequisites (chain = 1 + the longest of theirs, below = all of theirs). The scales stay the towers' (`belowMax`, the
 *              elevation's maxima, the spacing, the mean weight): a laboratory never raises or lowers a tower's field
 * </code>
 */

import { spacingOf } from './rgEffort';
import { warpOf } from './rgWarp';

/** How much of the warp the fields take (× the warp's amplitudes at the tower spacing: 0.8 / 0.35 / 0.2 spacings). */
export const FIELD_WARP = 0.2;
/** A seat's own disc (× the tower radius): always its field, no border inside. */
export const PAD_K = 1.15;
/** The power weight's scale (× the tower spacing²) — at most ±½ of it. */
export const WEIGHT_K = 0.5;
/** Labels of the grid: the sea and Start's own small field. */
export const SEA = -1;
export const START = -2;

export type ArcKind = 'coast' | 'start' | 'region' | 'field';

/** One border arc: points from vertex v0 to v1 (a closed loop: v0 = v1), the labels on its left and right (field index, SEA, START). */
export interface FieldArc {
  readonly points: readonly number[];
  readonly v0: number;
  readonly v1: number;
  readonly left: number;
  readonly right: number;
  readonly kind: ArcKind;
  /** region: the level it separates (0 = the top regions); field: the depth of the deepest region (below every region border); else -1. */
  readonly depth: number;
}

export interface FieldGrid { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number; readonly label: Int32Array }

export interface IslandFields {
  /** Field index → tower id, its deepest region, its seat, its number of questions. */
  readonly towers: readonly string[];
  readonly leaf: readonly string[];
  readonly seat: readonly (readonly [number, number])[];
  readonly weight: readonly number[];
  /** Per field its closed rings (x, y, …), walked from the arcs. */
  readonly rings: readonly (readonly (readonly number[])[])[];
  readonly arcs: readonly FieldArc[];
  readonly vertices: readonly (readonly [number, number])[];
  /** Per field: elevation 0 … 1, longest chain below, all transitive prerequisites. */
  readonly elevation: readonly number[];
  readonly chain: readonly number[];
  readonly below: readonly number[];
  /** Per field: the fields it needs directly (cycles cut). */
  readonly needs: readonly (readonly number[])[];
  /** Per region (every level): the mean elevation of its fields (towers only). */
  readonly regionElevation: ReadonlyMap<string, number>;
  /** 2026-12-23 — the fields from this index on are laboratories' (`towers` then names a laboratory); absent: none. */
  readonly firstLab?: number;
  /** 2026-12-23 — the most transitive prerequisites of any tower: the staircase's scale (a laboratory never changes it). */
  readonly belowMax?: number;
  readonly grid: FieldGrid;
  readonly spacing: number;
  readonly stats: {
    readonly arcs: number; readonly coast: number; readonly junctions: number; readonly cut: number; readonly mixed: number;
    readonly cycles: number; readonly splitRegions: number; readonly cells: number;
  };
  readonly ms: number;
}

export interface FieldsInput {
  /** In the world's order (foundations first). */
  readonly towers: readonly { readonly id: string; readonly leaf: string; readonly x: number; readonly y: number; readonly weight: number; readonly needs: readonly string[] }[];
  /** 2026-12-23 — laboratories: a field each after the towers', `needs` the towers they build on (absent: none). */
  readonly labs?: readonly { readonly id: string; readonly leaf: string; readonly x: number; readonly y: number; readonly needs: readonly string[] }[];
  readonly home: readonly [number, number];
  /** The land the fields may cover: discs (x, y, r). */
  readonly land: readonly (readonly [number, number, number])[];
  /** The path of a deepest region (top first, itself last). */
  readonly pathOf: (leaf: string) => readonly string[];
  readonly seed: number;
  readonly towerR: number;
  /** The island's own warp (the one that bends the 3D coast: land at p where the discs hold p − warp(p)) and how far it reaches —
   *  so the fields follow the visible coast instead of the discs; absent: the discs alone. */
  readonly coast?: { readonly at: (x: number, y: number) => readonly [number, number]; readonly reach: number; readonly pad: number };
  /**
   * 2026-12-19 (owner, evening) — the hubs' own areas: a disc (x, y, r) of a region that no border crosses. It belongs to ONE deepest
   * region (the region's own, or for a group the part its centre falls in) and inside it to that region's fields only; the pads of
   * other regions' towers yield to it (their seats stand outside every hub clearing).
   */
  readonly clearings?: readonly { readonly x: number; readonly y: number; readonly r: number; readonly region: string }[];
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const r1 = (v: number): number => Math.round(v * 10) / 10;

/* -- Height from prerequisites ------------------------------------------------------------------------------------------------- */

/**
 * Per tower: the longest prerequisite chain below it (edges) and how many towers lie below it (transitive). A cycle is cut at the
 * edge that closes it (the DFS's back edge), so every remaining prerequisite stands strictly lower. `cycles`: edges cut.
 */
export function heightOf(towers: readonly { readonly id: string; readonly needs: readonly string[] }[]): { elevation: number[]; chain: number[]; below: number[]; needs: number[][]; cycles: number } {
  const n = towers.length;
  const index = new Map(towers.map((t, i) => [t.id, i] as const));
  const needs = towers.map((t) => [...new Set(t.needs.map((x) => index.get(x)).filter((x): x is number => x !== undefined && x !== index.get(t.id)))]);
  const chain = new Array<number>(n).fill(0);
  const words = Math.ceil(n / 32);
  const bits = Array.from({ length: n }, () => new Uint32Array(words));
  const state = new Uint8Array(n);
  let cycles = 0;
  const kept: number[][] = needs.map(() => []);
  /* Iterative DFS in the world's order (foundations first): post-order fills chain and bits. */
  for (let s = 0; s < n; s += 1) {
    if (state[s] !== 0) continue;
    const stack: [number, number][] = [[s, 0]];
    state[s] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const [v, k] = top;
      if (k < needs[v]!.length) {
        top[1] = k + 1;
        const u = needs[v]![k]!;
        if (state[u] === 1) { cycles += 1; continue; }
        kept[v]!.push(u);
        if (state[u] === 0) { state[u] = 1; stack.push([u, 0]); }
        continue;
      }
      stack.pop();
      state[v] = 2;
      let c = 0;
      const b = bits[v]!;
      for (const u of kept[v]!) {
        c = Math.max(c, chain[u]! + 1);
        const bu = bits[u]!;
        for (let w = 0; w < words; w += 1) b[w] = b[w]! | bu[w]!;
        b[u >> 5] = b[u >> 5]! | (1 << (u & 31));
      }
      chain[v] = c;
    }
  }
  const pop = (x: number): number => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const below = bits.map((b) => { let c = 0; for (const w of b) c += pop(w); return c; });
  const mc = Math.max(1, ...chain), mb = Math.max(1, ...below);
  const elevation = chain.map((c, i) => 0.5 * (c / mc) + 0.5 * (below[i]! / mb));
  return { elevation, chain, below, needs: kept, cycles };
}

/* -- Fields ------------------------------------------------------------------------------------------------------------------------- */

/** Buckets of discs or points for fast lookups (size: the bucket's side). */
class Buckets<T extends { readonly x: number; readonly y: number }> {
  private readonly cells = new Map<number, T[]>();
  constructor(readonly size: number) {}
  private k(i: number, j: number): number { return (i + 32768) * 65536 + (j + 32768); }
  add(t: T, reach = 0): void {
    const s = this.size;
    for (let i = Math.floor((t.x - reach) / s); i <= Math.floor((t.x + reach) / s); i += 1) for (let j = Math.floor((t.y - reach) / s); j <= Math.floor((t.y + reach) / s); j += 1) {
      const key = this.k(i, j); const l = this.cells.get(key); if (l === undefined) this.cells.set(key, [t]); else l.push(t);
    }
  }
  at(x: number, y: number): readonly T[] { return this.cells.get(this.k(Math.floor(x / this.size), Math.floor(y / this.size))) ?? []; }
  ring(x: number, y: number, r: number): T[] {
    const s = this.size, i0 = Math.floor(x / s), j0 = Math.floor(y / s), out: T[] = [];
    for (let i = i0 - r; i <= i0 + r; i += 1) for (let j = j0 - r; j <= j0 + r; j += 1) { if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue; const l = this.cells.get(this.k(i, j)); if (l !== undefined) out.push(...l); }
    return out;
  }
}

interface Site { readonly x: number; readonly y: number; readonly w: number; readonly pad: number; readonly label: number }

export function fieldsOf(o: FieldsInput): IslandFields {
  const t0 = now();
  const n = o.towers.length;
  const sp = Math.max(2.4 * o.towerR, spacingOf(o.towers.map((t) => ({ x: t.x, y: t.y }))));
  /* Power weights from the number of questions. */
  const mean = n === 0 ? 1 : Math.max(1e-9, o.towers.reduce((s, t) => s + Math.max(1, t.weight), 0) / n);
  /* 2026-12-23: the laboratories after the towers (labels n …), weight 0; spacing and mean stay the towers'. */
  const all = [...o.towers, ...(o.labs ?? []).map((l) => ({ ...l, weight: 1 }))];
  const N = all.length;
  const sites: Site[] = all.map((t, i) => ({ x: t.x, y: t.y, w: i < n ? WEIGHT_K * sp * sp * Math.max(-0.5, Math.min(0.5, 0.5 * Math.log2(Math.max(1, t.weight) / mean))) : 0, pad: PAD_K * o.towerR, label: i }));
  sites.push({ x: o.home[0], y: o.home[1], w: -0.6 * sp * sp, pad: 0.85 * o.towerR, label: START });
  const B = new Buckets<Site>(sp * 1.5);
  for (const s of sites) B.add(s);
  const padB = new Buckets<Site>(sp);
  for (const s of sites) padB.add(s, s.pad);
  type Disc = { readonly x: number; readonly y: number; readonly r: number };
  const discs: Disc[] = [...o.land.map(([x, y, r]) => ({ x, y, r })), ...all.map((t) => ({ x: t.x, y: t.y, r: o.towerR + 70 })), { x: o.home[0], y: o.home[1], r: o.towerR + 70 }];
  const maxR = Math.max(1, ...discs.map((d) => d.r));
  const D = new Buckets<Disc>(Math.max(maxR, sp));
  for (const d of discs) D.add(d, d.r);
  const warp = warpOf((o.seed ^ 0x6b43a9b5) >>> 0, sp);
  /** Land (> 0) or sea: the union of the discs, at p and (with the island's warp) at p − warp(p). */
  const discAt = (x: number, y: number): number => { let best = -1e9; for (const d of D.at(x, y)) { const v = d.r - Math.hypot(x - d.x, y - d.y); if (v > best) best = v; } return best; };
  const cw = o.coast;
  const landAt = cw === undefined ? discAt : (x: number, y: number): number => { const d = cw.at(x, y); return Math.max(discAt(x, y), discAt(x - d[0], y - d[1])) + cw.pad; };
  const scoreOf = (s: Site, qx: number, qy: number): number => (qx - s.x) * (qx - s.x) + (qy - s.y) * (qy - s.y) - s.w;
  const warped = (x: number, y: number): [number, number] => { const d = warp.at(x, y); return [x + d[0] * FIELD_WARP, y + d[1] * FIELD_WARP]; };
  const padOf = (x: number, y: number): Site | null => { for (const s of padB.at(x, y)) if (Math.hypot(x - s.x, y - s.y) < s.pad) return s; return null; };
  const bestOf = (qx: number, qy: number): Site | null => {
    let best: Site | null = null, bs = Infinity, found = -1;
    for (let r = 0; r < 64; r += 1) {
      for (const s of r === 0 ? B.at(qx, qy) : B.ring(qx, qy, r)) { const v = scoreOf(s, qx, qy); if (v < bs || (v === bs && best !== null && s.label < best.label)) { bs = v; best = s; } }
      /* One more ring past the first site found (the weights move a border by at most a quarter spacing). */
      if (best !== null && found < 0) found = r;
      if (found >= 0 && r >= found + 1) break;
    }
    return best;
  };
  /* The grid over the land's box (a margin of sea all round). */
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  const reach = cw === undefined ? 0 : cw.reach + cw.pad;
  for (const d of discs) { bx0 = Math.min(bx0, d.x - d.r - reach); by0 = Math.min(by0, d.y - d.r - reach); bx1 = Math.max(bx1, d.x + d.r + reach); by1 = Math.max(by1, d.y + d.r + reach); }
  let step = Math.max(4, sp / 8);
  const area = (bx1 - bx0) * (by1 - by0);
  if (area / (step * step) > 900_000) step = Math.sqrt(area / 900_000);
  /* The hubs' discs: each with the sites of its one deepest region. Evening 2026-12-19: one grid step wider than asked (the
     grid's borders and `fieldAt` are as fine as a step), and the deeper region's disc first (a parent's disc never takes a child's hub). */
  const leafOfLabel = (l: number): string | null => (l >= 0 ? all[l]!.leaf : null);
  const hubDiscs = (o.clearings ?? []).flatMap((c) => {
    const inRegion = sites.filter((st) => st.label >= 0 && o.pathOf(all[st.label]!.leaf).includes(c.region));
    if (inRegion.length === 0) return [];
    const [qx, qy] = warped(c.x, c.y);
    let best = inRegion[0]!, bs = Infinity;
    for (const st of inRegion) { const v = scoreOf(st, qx, qy); if (v < bs) { bs = v; best = st; } }
    const leaf = leafOfLabel(best.label)!;
    return [{ x: c.x, y: c.y, r: c.r + step, leaf, depth: o.pathOf(leaf).indexOf(c.region), sites: inRegion.filter((st) => leafOfLabel(st.label) === leaf) }];
  }).sort((a, b) => b.depth - a.depth);
  const discAtHub = (x: number, y: number): number => { for (let k = 0; k < hubDiscs.length; k += 1) { const d = hubDiscs[k]!; if ((x - d.x) ** 2 + (y - d.y) ** 2 < d.r * d.r) return k; } return -1; };
  const labelAt = (x: number, y: number): number => {
    if (landAt(x, y) <= 0) return SEA;
    const p = padOf(x, y);
    const hk = hubDiscs.length === 0 ? -1 : discAtHub(x, y);
    if (hk >= 0) {
      const d = hubDiscs[hk]!;
      /* A pad of the disc's own region, or a seat that stands inside the disc (never cut off from its field), keeps its cell. */
      if (p !== null && (p.label < 0 || leafOfLabel(p.label) === d.leaf || Math.hypot(p.x - d.x, p.y - d.y) < d.r)) return p.label;
      const [qx, qy] = warped(x, y);
      let best = d.sites[0]!, bs = Infinity;
      for (const st of d.sites) { const v = scoreOf(st, qx, qy); if (v < bs || (v === bs && st.label < best.label)) { bs = v; best = st; } }
      return best.label;
    }
    if (p !== null) return p.label;
    const [qx, qy] = warped(x, y);
    return bestOf(qx, qy)?.label ?? SEA;
  };

  const x0 = bx0 - 2 * step, y0 = by0 - 2 * step;
  const nx = Math.ceil((bx1 - bx0) / step) + 5, ny = Math.ceil((by1 - by0) / step) + 5;
  const label = new Int32Array(nx * ny);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) label[j * nx + i] = labelAt(x0 + i * step, y0 + j * step);
  /* No lakes (the 3D land has none): sea the open sea does not reach becomes land, given to its neighbours below. */
  {
    const open = new Uint8Array(nx * ny);
    const st: number[] = [];
    for (let k = 0; k < nx * ny; k += 1) { const i = k % nx, j = (k - i) / nx; if ((i === 0 || j === 0 || i === nx - 1 || j === ny - 1) && label[k] === SEA) { open[k] = 1; st.push(k); } }
    while (st.length > 0) {
      const k = st.pop()!; const i = k % nx;
      for (const o2 of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k >= nx ? k - nx : -1, k + nx < nx * ny ? k + nx : -1]) if (o2 >= 0 && open[o2] === 0 && label[o2] === SEA) { open[o2] = 1; st.push(o2); }
    }
    for (let k = 0; k < nx * ny; k += 1) if (label[k] === SEA && open[k] === 0) label[k] = -3;
  }

  /* A piece of a field cut off from its seat goes to its neighbours (the most common neighbouring label, from the outside in). */
  const seatCell = new Map<number, number>();
  for (const s of sites) { const i = Math.round((s.x - x0) / step), j = Math.round((s.y - y0) / step); if (i >= 0 && j >= 0 && i < nx && j < ny) seatCell.set(s.label, j * nx + i); }
  const keep = new Uint8Array(nx * ny);
  for (const [lab, c0] of seatCell) {
    if (label[c0] !== lab) continue;
    const st = [c0]; keep[c0] = 1;
    while (st.length > 0) {
      const k = st.pop()!; const i = k % nx;
      for (const o2 of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k >= nx ? k - nx : -1, k + nx < nx * ny ? k + nx : -1]) if (o2 >= 0 && keep[o2] === 0 && label[o2] === lab) { keep[o2] = 1; st.push(o2); }
    }
  }
  let cut = 0;
  for (let k = 0; k < nx * ny; k += 1) if (label[k] !== SEA && keep[k] === 0) { label[k] = -3; cut += 1; }
  for (let guard = 0; cut > 0 && guard < 4096; guard += 1) {
    const set: [number, number][] = [];
    for (let k = 0; k < nx * ny; k += 1) {
      if (label[k] !== -3) continue;
      const i = k % nx;
      const cnt = new Map<number, number>();
      for (const o2 of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k >= nx ? k - nx : -1, k + nx < nx * ny ? k + nx : -1]) if (o2 >= 0 && label[o2] !== -3) cnt.set(label[o2]!, (cnt.get(label[o2]!) ?? 0) + 1);
      let bl = -3, bc = 0;
      for (const [l, c] of cnt) if (c > bc || (c === bc && l < bl)) { bl = l; bc = c; }
      if (bl !== -3) set.push([k, bl]);
    }
    if (set.length === 0) break;
    for (const [k, l] of set) label[k] = l;
  }
  for (let k = 0; k < nx * ny; k += 1) if (label[k] === -3) label[k] = SEA;

  /* -- Crossings: where two labels meet on a grid edge (bisection on what decides between them) ------------------------------- */
  const siteOf = (l: number): Site | undefined => (l === START ? sites[N] : l >= 0 ? sites[l] : undefined);
  const crossT = (ax: number, ay: number, bx: number, by: number, la: number, lb: number): number => {
    let f: (x: number, y: number) => number;
    const sa = siteOf(la), sb = siteOf(lb);
    const ha = hubDiscs.length === 0 ? -1 : discAtHub(ax, ay), hb = hubDiscs.length === 0 ? -1 : discAtHub(bx, by);
    if (ha !== hb && sa !== undefined && sb !== undefined) {
      /* Where a hub's disc decides: its edge (f < 0 on a's side). */
      const d = hubDiscs[ha >= 0 ? ha : hb]!, sgn = ha >= 0 ? 1 : -1;
      f = (x, y) => sgn * (Math.hypot(x - d.x, y - d.y) - d.r);
    } else if (sa === undefined || sb === undefined) f = sa === undefined ? (x, y) => -landAt(x, y) : (x, y) => landAt(x, y);
    else {
      const ina = Math.hypot(ax - sa.x, ay - sa.y) < sa.pad, inb = Math.hypot(bx - sb.x, by - sb.y) < sb.pad;
      if (ina) f = (x, y) => Math.hypot(x - sa.x, y - sa.y) - sa.pad;
      else if (inb) f = (x, y) => sb.pad - Math.hypot(x - sb.x, y - sb.y);
      else f = (x, y) => { const [qx, qy] = warped(x, y); return scoreOf(sa, qx, qy) - scoreOf(sb, qx, qy); };
    }
    /* f < 0 on a's side. */
    let lo = 0, hi = 1;
    const fa = f(ax, ay), fb = f(bx, by);
    if (!(fa <= 0 && fb >= 0)) return 0.5;
    for (let it = 0; it < 10; it += 1) { const m = (lo + hi) / 2; if (f(ax + (bx - ax) * m, ay + (by - ay) * m) <= 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const vx: number[] = [], vy: number[] = [];
  const crossV = new Map<number, number>();
  /** The vertex on grid edge (k → k+1: horizontal, h = 0; k → k+nx: vertical, h = 1). */
  const crossing = (k: number, h: 0 | 1): number => {
    const id = 2 * k + h;
    const had = crossV.get(id);
    if (had !== undefined) return had;
    const i = k % nx, j = (k - i) / nx;
    const k2 = h === 0 ? k + 1 : k + nx;
    const ax = x0 + i * step, ay = y0 + j * step, bx = ax + (h === 0 ? step : 0), by = ay + (h === 1 ? step : 0);
    const t = crossT(ax, ay, bx, by, label[k]!, label[k2]!);
    const v = vx.length;
    vx.push(ax + (bx - ax) * t); vy.push(ay + (by - ay) * t);
    crossV.set(id, v);
    return v;
  };
  /* Segments: u → v with the labels on their left and right. */
  const su: number[] = [], sv: number[] = [], sl: number[] = [], sr: number[] = [];
  /** A segment from the crossing on side (corners P, Q) to vertex w: left is whichever of P, Q lies left of the direction. */
  const seg = (u: number, w: number, px: number, py: number, lp: number, lq: number): void => {
    const dx = vx[w]! - vx[u]!, dy = vy[w]! - vy[u]!;
    const cr = dx * (py - vy[u]!) - dy * (px - vx[u]!);
    su.push(u); sv.push(w);
    if (cr > 0) { sl.push(lp); sr.push(lq); } else { sl.push(lq); sr.push(lp); }
  };
  let junctions = 0;
  for (let j = 0; j < ny - 1; j += 1) for (let i = 0; i < nx - 1; i += 1) {
    const k = j * nx + i;
    const c = [label[k]!, label[k + 1]!, label[k + nx + 1]!, label[k + nx]!];
    if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue;
    const px = [x0 + i * step, x0 + (i + 1) * step, x0 + (i + 1) * step, x0 + i * step], py = [y0 + j * step, y0 + j * step, y0 + (j + 1) * step, y0 + (j + 1) * step];
    /* Sides: 0 (c0–c1, horizontal at k), 1 (c1–c2, vertical at k+1), 2 (c3–c2, horizontal at k+nx), 3 (c0–c3, vertical at k). */
    const sides: { v: number; p: number; q: number }[] = [];
    if (c[0] !== c[1]) sides.push({ v: crossing(k, 0), p: 0, q: 1 });
    if (c[1] !== c[2]) sides.push({ v: crossing(k + 1, 1), p: 1, q: 2 });
    if (c[3] !== c[2]) sides.push({ v: crossing(k + nx, 0), p: 3, q: 2 });
    if (c[0] !== c[3]) sides.push({ v: crossing(k, 1), p: 0, q: 3 });
    const pair = (a: (typeof sides)[number], b: (typeof sides)[number]) => seg(a.v, b.v, px[a.p]!, py[a.p]!, c[a.p]!, c[a.q]!);
    if (sides.length === 2) { pair(sides[0]!, sides[1]!); continue; }
    if (sides.length === 4) {
      /* A saddle of two labels (or two corners alike): the middle decides which pair of corners is cut off. */
      const mid = labelAt(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step);
      const S = (p: number, q: number) => sides.find((s) => (s.p === p && s.q === q))!;
      if (c[0] === c[2] && mid === c[0]) { pair(S(0, 1), S(1, 2)); pair(S(3, 2), S(0, 3)); continue; }
      if (c[1] === c[3] && mid === c[1]) { pair(S(0, 3), S(0, 1)); pair(S(1, 2), S(3, 2)); continue; }
    }
    /* A junction: three or more labels meet (or an undecided saddle) — one vertex at the crossings' centroid. */
    let cx = 0, cy = 0;
    for (const s of sides) { cx += vx[s.v]!; cy += vy[s.v]!; }
    const w = vx.length;
    vx.push(cx / sides.length); vy.push(cy / sides.length);
    junctions += 1;
    for (const s of sides) seg(s.v, w, px[s.p]!, py[s.p]!, c[s.p]!, c[s.q]!);
  }

  /* -- Arcs: chains of segments through vertices of degree two ------------------------------------------------------------------ */
  const V = vx.length, S = su.length;
  const inc: number[][] = Array.from({ length: V }, () => []);
  for (let s = 0; s < S; s += 1) { inc[su[s]!]!.push(s); inc[sv[s]!]!.push(s); }
  const used = new Uint8Array(S);
  const raw: { pts: number[]; v0: number; v1: number; left: number; right: number }[] = [];
  let mixed = 0;
  const walk = (start: number, s0: number): void => {
    const pts: number[] = [start];
    let cur = start, s = s0, left = 0, right = 0, first = true;
    for (let guard = 0; guard < 1_000_000; guard += 1) {
      used[s] = 1;
      const fwd = su[s] === cur;
      const l = fwd ? sl[s]! : sr[s]!, r = fwd ? sr[s]! : sl[s]!;
      if (first) { left = l; right = r; first = false; } else if (l !== left || r !== right) mixed += 1;
      cur = fwd ? sv[s]! : su[s]!;
      pts.push(cur);
      if (inc[cur]!.length !== 2 || cur === start) break;
      const nxt = inc[cur]!.find((x) => x !== s && used[x] === 0);
      if (nxt === undefined) break;
      s = nxt;
    }
    raw.push({ pts, v0: start, v1: cur, left, right });
  };
  for (let v = 0; v < V; v += 1) { if (inc[v]!.length === 2) continue; for (const s of inc[v]!) if (used[s] === 0) walk(v, s); }
  for (let s = 0; s < S; s += 1) if (used[s] === 0) walk(su[s]!, s);

  /* Kinds and depths; the arc smoothed and simplified as one piece (its ends fixed). */
  const leafOf = (l: number): string | null => (l >= 0 ? all[l]!.leaf : null);
  const kindOf = (a: number, b: number): { kind: ArcKind; depth: number } => {
    if (a === SEA || b === SEA) return { kind: 'coast', depth: -1 };
    if (a === START || b === START) return { kind: 'start', depth: -1 };
    const la = leafOf(a)!, lb = leafOf(b)!;
    const pa = o.pathOf(la), pb = o.pathOf(lb);
    if (la === lb) return { kind: 'field', depth: pa.length };
    let i = 0;
    while (i < pa.length && i < pb.length && pa[i] === pb[i]) i += 1;
    return { kind: 'region', depth: i };
  };
  const arcs: FieldArc[] = raw.map((a) => {
    const xs = a.pts.map((v) => vx[v]!), ys = a.pts.map((v) => vy[v]!);
    const closed = a.v0 === a.v1 && a.pts.length > 3;
    for (let pass = 0; pass < 2; pass += 1) {
      const X = xs.slice(), Y = ys.slice(), m = xs.length;
      for (let i = 1; i < m - 1; i += 1) { xs[i] = 0.25 * X[i - 1]! + 0.5 * X[i]! + 0.25 * X[i + 1]!; ys[i] = 0.25 * Y[i - 1]! + 0.5 * Y[i]! + 0.25 * Y[i + 1]!; }
      if (closed && m > 3) { /* the joint stays a vertex (shared with nothing else, but fixed) */ }
    }
    const keepPt = simplify(xs, ys, 0.35);
    const pts: number[] = [];
    for (let i = 0; i < xs.length; i += 1) if (keepPt[i]) pts.push(r1(xs[i]!), r1(ys[i]!));
    return { points: pts, v0: a.v0, v1: a.v1, left: a.left, right: a.right, ...kindOf(a.left, a.right) };
  });

  /* -- Rings of fields and of label sets: the arcs bounding the set, the set on their left, walked vertex to vertex ------------ */
  const byLabel = new Map<number, number[]>();
  arcs.forEach((a, i) => { for (const l of [a.left, a.right]) { const L = byLabel.get(l) ?? []; L.push(i); byLabel.set(l, L); } });
  const rings: number[][][] = all.map((_, f) => ringsOf(arcs, byLabel.get(f) ?? [], (l) => l === f));
  const vertices: [number, number][] = vx.map((x, i) => [r1(x), r1(vy[i]!)]);

  /* -- Heights -------------------------------------------------------------------------------------------------------------------- */
  /* The towers' heights are those of the towers alone (a laboratory is nobody's prerequisite); the scales are the towers'. */
  const h = heightOf(all);
  const mc = Math.max(1, ...h.chain.slice(0, n)), mb = Math.max(1, ...h.below.slice(0, n));
  const elevation = h.chain.map((c, i) => Math.min(1, 0.5 * (c / mc) + 0.5 * (h.below[i]! / mb)));
  const sum = new Map<string, [number, number]>();
  o.towers.forEach((t, i) => { for (const k of o.pathOf(t.leaf)) { const s = sum.get(k) ?? [0, 0]; s[0] += elevation[i]!; s[1] += 1; sum.set(k, s); } });
  const regionElevation = new Map([...sum].map(([k, [a, c]]) => [k, a / c] as const));
  /* Regions whose territory falls apart (more than one ring of their fields' union, holes aside). */
  let split = 0;
  const leaves = [...new Set(all.map((t) => t.leaf))].sort();
  for (const lf of leaves) {
    const mine = new Set(all.map((t, i) => (t.leaf === lf ? i : -9)).filter((i) => i >= 0));
    const outer = ringsOf(arcs, [...mine].flatMap((f) => byLabel.get(f) ?? []), (l) => mine.has(l)).filter((r) => ringArea(r) > 0);
    if (outer.length > 1) split += 1;
  }
  return {
    towers: all.map((t) => t.id), leaf: all.map((t) => t.leaf), seat: all.map((t) => [t.x, t.y] as const), weight: all.map((t) => t.weight),
    rings, arcs, vertices, elevation, chain: h.chain, below: h.below, needs: h.needs, regionElevation,
    ...(N > n ? { firstLab: n, belowMax: mb } : {}),
    grid: { x0, y0, step, nx, ny, label }, spacing: sp,
    stats: { arcs: arcs.length, coast: arcs.filter((a) => a.kind === 'coast').length, junctions, cut, mixed, cycles: h.cycles, splitRegions: split, cells: nx * ny },
    ms: now() - t0
  };
}

/** Douglas–Peucker: which points stay (the ends always). */
function simplify(xs: readonly number[], ys: readonly number[], eps: number): Uint8Array {
  const m = xs.length, keep = new Uint8Array(m);
  if (m === 0) return keep;
  keep[0] = 1; keep[m - 1] = 1;
  const st: [number, number][] = [[0, m - 1]];
  while (st.length > 0) {
    const [a, b] = st.pop()!;
    if (b - a < 2) continue;
    const ax = xs[a]!, ay = ys[a]!, bx = xs[b]!, by = ys[b]!, L = Math.hypot(bx - ax, by - ay);
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i += 1) {
      const d = L < 1e-9 ? Math.hypot(xs[i]! - ax, ys[i]! - ay) : Math.abs((bx - ax) * (ay - ys[i]!) - (ax - xs[i]!) * (by - ay)) / L;
      if (d > worst) { worst = d; wi = i; }
    }
    if (worst > eps) { keep[wi] = 1; st.push([a, wi], [wi, b]); }
  }
  return keep;
}

/** Signed area of a ring (x, y, …): > 0 counter-clockwise with y up. */
export function ringArea(r: readonly number[]): number {
  let s = 0;
  const m = r.length / 2;
  for (let i = 0; i < m; i += 1) { const j = (i + 1) % m; s += r[i * 2]! * r[j * 2 + 1]! - r[j * 2]! * r[i * 2 + 1]!; }
  return s / 2;
}

/**
 * The closed rings of a set of labels: the given arcs with exactly one side in the set, each turned so the set lies on its left,
 * chained end vertex to start vertex (a pinch vertex: the lowest arc index first — deterministic). Points of consecutive arcs share
 * their joint vertex once.
 */
export function ringsOf(arcs: readonly FieldArc[], ids: readonly number[], inSet: (label: number) => boolean): number[][] {
  const list = [...new Set(ids)].filter((i) => inSet(arcs[i]!.left) !== inSet(arcs[i]!.right)).sort((a, b) => a - b);
  type D = { i: number; from: number; to: number; pts: readonly number[] };
  const dir: D[] = list.map((i) => {
    const a = arcs[i]!;
    if (inSet(a.left)) return { i, from: a.v0, to: a.v1, pts: a.points };
    const p: number[] = [];
    for (let k = a.points.length - 2; k >= 0; k -= 2) p.push(a.points[k]!, a.points[k + 1]!);
    return { i, from: a.v1, to: a.v0, pts: p };
  });
  const from = new Map<number, D[]>();
  for (const d of dir) { const l = from.get(d.from) ?? []; l.push(d); from.set(d.from, l); }
  const done = new Set<number>();
  const out: number[][] = [];
  for (const d0 of dir) {
    if (done.has(d0.i)) continue;
    const ring: number[] = [];
    let d: D | undefined = d0;
    for (let guard = 0; d !== undefined && !done.has(d.i) && guard < 1_000_000; guard += 1) {
      done.add(d.i);
      const skip = ring.length >= 2 ? 2 : 0;
      for (let k = skip; k < d.pts.length; k += 1) ring.push(d.pts[k]!);
      d = (from.get(d.to) ?? []).find((x) => !done.has(x.i));
    }
    /* Closed: drop the repeated first point. */
    if (ring.length >= 4 && ring[0] === ring[ring.length - 2] && ring[1] === ring[ring.length - 1]) ring.length -= 2;
    if (ring.length >= 6) out.push(ring);
  }
  return out;
}

/** 2026-12-19 (owner, evening) — the sea at a ground point (outside the grid too): a tap there goes one level up, never picks. */
export function seaAt(f: IslandFields, x: number, y: number): boolean {
  const g = f.grid;
  const i = Math.round((x - g.x0) / g.step), j = Math.round((y - g.y0) / g.step);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return true;
  return g.label[j * g.nx + i] === SEA;
}

/** The field (tower id) at a ground point, null: the sea or Start. */
export function fieldAt(f: IslandFields, x: number, y: number): string | null {
  const g = f.grid;
  const i = Math.round((x - g.x0) / g.step), j = Math.round((y - g.y0) / g.step);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return null;
  const l = g.label[j * g.nx + i]!;
  return l >= 0 ? f.towers[l] ?? null : null;
}
