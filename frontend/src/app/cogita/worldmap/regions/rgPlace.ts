/**
 * 2026-12-18 (r8, Part 2) — WHERE EACH TOWER STANDS INSIDE ITS TERRITORY. Pure: no DOM, no React, no texts.
 *
 * The hex cells of `rgBuild.ts` say only WHICH land belongs to which region (shape, borders, name anchor). The towers look for
 * their places on that land in three steps:
 * <code>
 *   sites      free spots of the whole island, from the territory alone: a few candidates per cell at offsets hashed from the
 *              cell's position, taken in hash order when inside a deepest region (SITE_MARGIN from its border) and SITE_D from
 *              every spot taken before — across regions too. Blue noise: no rows, no hex axes; the same cells, the same spots
 *   towers     per deepest region in prerequisite order (depth, then id): each takes the free spot nearest the point its
 *              neighbours ask for — the mean of its prerequisites already placed, the region it links to across the border, and
 *              its place on the region's axis (foundations toward the side the region is entered from, advanced towers inland).
 *              Spots nobody takes stay as clearings. With `previous`, a known tower keeps the spot at its old place first
 *   sets       2026-12-26 (owner) — a region written as a SET (`rgForm.ts`): its base takes the site at the entrance, the others the
 *              sites nearest to it, dealt out by their angle around it — a fan in the order of the region's list, its first tower at the
 *              left (or upper) end. A base outside the region: the fan opens toward it. The springs leave the base where it is
 *   settle     a short relaxation in the spirit of the classic map (`wmLayout.ts`): prerequisite springs pull direct neighbours a
 *              little closer (down to NEAR_D), a tether holds each tower near its spot, the hard minimum (NEAR_D for a direct
 *              prerequisite, FAR_D for any other pair) and the border (MARGIN) are kept at every step
 *   labs       2026-12-23 (owner: "they have the same dependencies as the towers, so their place should be calculated by their
 *              dependencies") — every laboratory goes through this same placement as a tower with the same prerequisites would:
 *              in the top region holding most of its needed towers (ties: the key; where the view moves the focus), there in
 *              the deepest region holding most (ties: the region of its most advanced need, then the key; none needed: the same by
 *              the towers it uses, else the region nearest Start; `at`: that tower's), once every tower stands (it never takes a
 *              site a tower would take): after its needs on the region's axis, at the free site nearest the mean of its needs (the
 *              towers it only uses pull softly, `at` strongly) — where the region is full there, at the point nearest that wish
 *              with the most room —, then the same springs, settle, rows and final rounds: NEAR_D from a needed (or `at`) tower,
 *              FAR_D from every other tower and laboratory. A laboratory is nobody's prerequisite: the towers' heights, order and
 *              wishes stay theirs
 * </code>
 * Fixed counts, arrays in the order of sorted ids, hashes of ids and positions, plain doubles: the same input gives the same
 * places on every device. The island hash never seeds anything (it changes with every edit and would move every tower).
 */

import { hash01 } from '../wmLayout';
import { standUnits } from '../map3d/m3Relief';
import { heightOf } from './rgFields';

/** The full radius of a tower (world units), as on the map. */
export const PLACE_R = 28;
/** Minimum centre distance between a tower and its direct prerequisite (gap 2.4 radii) … */
export const NEAR_D = 4.4 * PLACE_R;
/** … and between any other two towers (gap 3 radii). */
export const FAR_D = 5 * PLACE_R;
/** Every tower stands at least this far inside its territory's border. */
export const MARGIN = 1.1 * PLACE_R;
/** Free spots: this far apart, this far inside the border, this many candidates per cell. */
export const SITE_D = 1.04 * FAR_D;
const SITE_MARGIN = 1.2 * PLACE_R;
const CANDIDATES = 16;
const SETTLE = 36;
/** What a tower asks for: each placed prerequisite of its region (weight), its place on the axis; settle: springs and tether. */
const W_NEED = 2;
const W_AXIS = 0.6;
const K_SPRING = 0.08;
const K_TETHER = 0.08;
const FINAL_ROUNDS = 40;
/** 2026-12-23 — the share of a push between a tower and a laboratory that the laboratory takes (the tower: the rest). */
const LAB_SHARE = 0.8;
/** 2026-12-23 — a laboratory's plot reaches about a tower's radius farther than a tower's disc (`m3Model` LAB.flat ≈ 2 PLACE_R): it
    keeps that much more out of a hub's clearing, so the house never stands against the hub's wall. */
const LAB_CLEAR = PLACE_R;
/*
  Feedback 2026-12-19 (phone, point 11) — ROOM FOR SLOPES: two towers whose fields differ by more than one step of the staircase
  (`standUnits`: chain and number of prerequisites) want SLOPE_GAP more centre distance per extra step, at most SLOPE_CAP — the
  terrain lays the slope between them (`m3Relief`: towerless, in the higher field) instead of a wall. A wish, not a rule: the settle
  and the first final rounds push for it, the last FINAL_HARD rounds keep only the hard minimum (NEAR_D / FAR_D), so no tower ever
  stands closer to another than before; where the territory has no room the slope steepens (a cliff at the border, never at a tower).
*/
export const SLOPE_GAP = 0.6 * PLACE_R;
export const SLOPE_CAP = 3 * PLACE_R;
const FINAL_HARD = 12;
/** The extra centre distance two towers want for a jump of `steps` (depth units) between their fields. */
export const slopeGap = (steps: number): number => Math.min(SLOPE_CAP, Math.max(0, steps - 1) * SLOPE_GAP);

export interface PlaceTower {
  readonly id: string;
  /** Its deepest region (the territory it must stay in). */
  readonly leaf: string;
  /** Prerequisite depth in the world (0: a foundation). */
  readonly depth: number;
}

export interface PlaceLeaf {
  readonly key: string;
  /** Closed rings of the territory (world units; holes included — even-odd). */
  readonly rings: readonly (readonly number[])[];
  /** The side it is entered from (world units). */
  readonly entry: readonly [number, number];
  /** A point deep inside (where a tower goes when nothing else is left). */
  readonly deep: readonly [number, number];
  /** Centres of its cells (world units). */
  readonly cells: readonly (readonly [number, number])[];
}

/** 2026-12-23 — a laboratory placed like a tower (see the header): what it needs, what it only uses, an author's pin. */
export interface PlaceLab {
  readonly id: string;
  /** Towers it builds on: its prerequisites (placed after and near them; they decide its region and the height of its field). */
  readonly needs: readonly string[];
  /** Towers it only uses: a soft pull, never a prerequisite. */
  readonly uses: readonly string[];
  /** The author's `at` (a tower): it stands next to that tower, in its region. */
  readonly at?: string;
}

export interface PlaceInput {
  readonly towers: readonly PlaceTower[];
  /** 2026-12-23 — laboratories, placed after every tower (absent: none, as before). */
  readonly labs?: readonly PlaceLab[];
  /** Prerequisite edges [needed, tower] between towers of the map. */
  readonly edges: readonly (readonly [string, string])[];
  readonly leaves: ReadonlyMap<string, PlaceLeaf>;
  /** The radius of a cell (world units): how far candidates spread around its centre. */
  readonly cellR: number;
  /** Earlier places (world units): kept where possible. Absent in the app (the picture depends only on the hash). */
  readonly previous?: ReadonlyMap<string, readonly [number, number]>;
  /** 2026-12-19 (map round 3) — hub clearings (world units): no tower centre within `r` of (x, y). Absent: none (as before). */
  readonly clearings?: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  /** Feedback 2026-12-19 (point 11): room for slopes between fields of very different height (default on; false: as before). */
  readonly slopes?: boolean;
  /** 2026-12-26 — the deepest regions built as sets: what each stands on (also towers of other regions), its towers in the order of its list. */
  readonly sets?: ReadonlyMap<string, { readonly base: readonly string[]; readonly order: readonly string[] }>;
  /** 2026-12-23 — a deepest region → its top-level region (a laboratory's region: see the header). Absent: every region is its own top. */
  readonly topOf?: ReadonlyMap<string, string>;
}

export interface PlaceResult {
  readonly pos: Map<string, [number, number]>;
  /** The free spots of the island (world units) — the clearings are those no tower took. */
  readonly sites: number;
  /** Towers that found no free site (their region too small; never on the tested worlds). */
  readonly fallback: number;
  /** What the hard pass could not fix (0 and 0 on every tested world): pairs too close, towers outside or within MARGIN of the border. */
  readonly closePairs: number;
  readonly outside: number;
  /** 2026-12-19 — towers left inside a hub clearing (0 on every tested world). */
  readonly inClearings: number;
  /** 2026-12-23 — every laboratory's place (world units) and deepest region (one no tower of the map relates to: the region nearest Start). */
  readonly labs: Map<string, [number, number]>;
  readonly labLeaf: Map<string, string>;
  /** What the laboratories' hard pass could not fix (0 on every tested world), as for the towers. */
  readonly labStats: { readonly fallback: number; readonly closePairs: number; readonly outside: number; readonly inClearings: number };
  readonly ms: number;
}

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** A hash of three integers → [0, 1) (Math.imul: the same on every engine). */
const mix = (a: number, b: number, c: number): number => {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x632be5ab, 0x85ebca77) ^ Math.imul((c | 0) + 0x5bd1e995, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* -- Territory: segments in a grid (nearest point) and in bands (inside test) -------------------------------------------------- */

const GRID = 64;
const BAND = 32;
const gkey = (gx: number, gy: number): number => (gx + 32768) * 65536 + (gy + 32768);

class Territory {
  readonly seg: number[] = [];
  private readonly grid = new Map<number, number[]>();
  private readonly bands = new Map<number, number[]>();
  private stamp = 0;
  private seen: Int32Array = new Int32Array(0);
  constructor(rings: readonly (readonly number[])[]) {
    for (const ring of rings) {
      const n = ring.length / 2;
      for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        const x1 = ring[i * 2]!, y1 = ring[i * 2 + 1]!, x2 = ring[j * 2]!, y2 = ring[j * 2 + 1]!;
        if (x1 === x2 && y1 === y2) continue;
        const s = this.seg.length / 4;
        this.seg.push(x1, y1, x2, y2);
        for (let gx = Math.floor(Math.min(x1, x2) / GRID); gx <= Math.floor(Math.max(x1, x2) / GRID); gx += 1) {
          for (let gy = Math.floor(Math.min(y1, y2) / GRID); gy <= Math.floor(Math.max(y1, y2) / GRID); gy += 1) {
            const k = gkey(gx, gy); const l = this.grid.get(k); if (l === undefined) this.grid.set(k, [s]); else l.push(s);
          }
        }
        if (y1 !== y2) for (let b = Math.floor(Math.min(y1, y2) / BAND); b <= Math.floor(Math.max(y1, y2) / BAND); b += 1) {
          const l = this.bands.get(b); if (l === undefined) this.bands.set(b, [s]); else l.push(s);
        }
      }
    }
    this.seen = new Int32Array(this.seg.length / 4);
  }
  get empty(): boolean { return this.seg.length === 0; }
  /** Even-odd: is (x, y) inside the rings? */
  inside(x: number, y: number): boolean {
    let c = false;
    const l = this.bands.get(Math.floor(y / BAND));
    if (l === undefined) return false;
    for (const s of l) {
      const x1 = this.seg[s * 4]!, y1 = this.seg[s * 4 + 1]!, x2 = this.seg[s * 4 + 2]!, y2 = this.seg[s * 4 + 3]!;
      if ((y1 > y) !== (y2 > y) && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) c = !c;
    }
    return c;
  }
  /** The nearest point of the border within `range` (all segments when `range` is Infinity); d = Infinity: none that near. */
  nearest(x: number, y: number, range: number): { d: number; qx: number; qy: number } {
    let best = Infinity, qx = x, qy = y;
    const test = (s: number) => {
      const x1 = this.seg[s * 4]!, y1 = this.seg[s * 4 + 1]!, x2 = this.seg[s * 4 + 2]!, y2 = this.seg[s * 4 + 3]!;
      const dx = x2 - x1, dy = y2 - y1;
      const l2 = dx * dx + dy * dy;
      const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2));
      const px = x1 + dx * k, py = y1 + dy * k;
      const d = Math.hypot(x - px, y - py);
      if (d < best) { best = d; qx = px; qy = py; }
    };
    if (!Number.isFinite(range)) { for (let s = 0; s < this.seg.length / 4; s += 1) test(s); return { d: best, qx, qy }; }
    this.stamp += 1;
    for (let gx = Math.floor((x - range) / GRID); gx <= Math.floor((x + range) / GRID); gx += 1) {
      for (let gy = Math.floor((y - range) / GRID); gy <= Math.floor((y + range) / GRID); gy += 1) {
        const l = this.grid.get(gkey(gx, gy));
        if (l === undefined) continue;
        for (const s of l) { if (this.seen[s] === this.stamp) continue; this.seen[s] = this.stamp; test(s); }
      }
    }
    return { d: best > range ? Infinity : best, qx, qy };
  }
  /** Inside and at least `m` from the border. */
  holds(x: number, y: number, m: number): boolean { return this.inside(x, y) && this.nearest(x, y, m).d >= m; }
}

/** Points in a grid of cell size `size` (indices). */
class PointGrid {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly size: number) {}
  add(i: number, x: number, y: number): void { const k = gkey(Math.floor(x / this.size), Math.floor(y / this.size)); const l = this.cells.get(k); if (l === undefined) this.cells.set(k, [i]); else l.push(i); }
  /** Indices in the 3 × 3 cells around (x, y) (enough for a radius up to `size`). */
  near(x: number, y: number, out: number[]): number[] {
    out.length = 0;
    const gx = Math.floor(x / this.size), gy = Math.floor(y / this.size);
    for (let ox = -1; ox <= 1; ox += 1) for (let oy = -1; oy <= 1; oy += 1) { const l = this.cells.get(gkey(gx + ox, gy + oy)); if (l !== undefined) for (const i of l) out.push(i); }
    return out;
  }
}

/* -- Placement ------------------------------------------------------------------------------------------------------------------ */

export function placeTowers(input: PlaceInput): PlaceResult {
  const t0 = now();
  const leafKeys = [...input.leaves.keys()].sort(byCode);
  const terr = new Map<string, Territory>();
  for (const k of leafKeys) terr.set(k, new Territory(input.leaves.get(k)!.rings));

  const clearings = input.clearings ?? [];
  /* Clearings in a grid (sized by the widest one): a point asks only the clearings around it, in their input order. */
  const clearGrid = new PointGrid(Math.max(1, ...clearings.map((c) => c.r)) + ((input.labs ?? []).length > 0 ? LAB_CLEAR : 0));
  clearings.forEach((c, k) => clearGrid.add(k, c.x, c.y));
  const clearBuf: number[] = [];
  const clearNear = (x: number, y: number): number[] => clearGrid.near(x, y, clearBuf).sort((p, q) => p - q);
  const inClearing = (x: number, y: number, extra = 0): boolean => { for (const k of clearNear(x, y)) { const c = clearings[k]!; if ((x - c.x) ** 2 + (y - c.y) ** 2 < (c.r + extra) * (c.r + extra)) return true; } return false; };
  /* -- 1. Sites: candidates in hash order, kept when inside a deepest region and SITE_D from every site kept ---------------------- */
  const cand: { x: number; y: number; leaf: string; h: number }[] = [];
  for (const k of leafKeys) {
    for (const c of input.leaves.get(k)!.cells) {
      const cx = Math.round(c[0]), cy = Math.round(c[1]);
      for (let m = 0; m < CANDIDATES; m += 1) {
        const a = mix(cx, cy, m * 3 + 1) * Math.PI * 2, r = Math.sqrt(mix(cx, cy, m * 3 + 2)) * input.cellR;
        cand.push({ x: c[0] + Math.cos(a) * r, y: c[1] + Math.sin(a) * r, leaf: k, h: mix(cx, cy, m * 3 + 3) });
      }
    }
  }
  cand.sort((p, q) => p.h - q.h || p.x - q.x || p.y - q.y);
  const sx: number[] = [], sy: number[] = [], sleaf: string[] = [];
  const siteGrid = new PointGrid(SITE_D);
  const buf: number[] = [];
  for (const c of cand) {
    let ok = true;
    for (const j of siteGrid.near(c.x, c.y, buf)) if ((sx[j]! - c.x) ** 2 + (sy[j]! - c.y) ** 2 < SITE_D * SITE_D) { ok = false; break; }
    if (!ok || !terr.get(c.leaf)!.holds(c.x, c.y, SITE_MARGIN)) continue;
    const i = sx.length;
    sx.push(c.x); sy.push(c.y); sleaf.push(c.leaf);
    siteGrid.add(i, c.x, c.y);
  }
  /*
    Hub clearings only take sites away AFTER the blue noise (never while it is drawn): a site rejected inside a clearing would free
    room for its neighbours and change the sites all around, so a hub that moves would move towers far from it (spacing check §5).
  */
  const sitesOf = new Map<string, number[]>();
  let freeSites = 0;
  for (let i = 0; i < sx.length; i += 1) {
    if (clearings.length > 0 && inClearing(sx[i]!, sy[i]!)) continue;
    freeSites += 1;
    const l = sitesOf.get(sleaf[i]!); if (l === undefined) sitesOf.set(sleaf[i]!, [i]); else l.push(i);
  }

  /* -- 2. Towers: per region in prerequisite order, the free site nearest what its neighbours ask for ----------------------------- */
  const list = [...input.towers].sort((a, b) => byCode(a.id, b.id));
  const n = list.length;
  const index = new Map(list.map((t, i) => [t.id, i] as const));
  const towerNeeds: number[][] = Array.from({ length: n }, () => []);
  const builds: number[][] = Array.from({ length: n }, () => []);
  const related = new Set<number>();
  const pairKey = (i: number, j: number): number => Math.min(i, j) * 1048576 + Math.max(i, j);
  const springs: [number, number][] = [];
  const towerLeaf = list.map((t) => t.leaf);
  for (const [a, b] of input.edges) {
    const i = index.get(a), j = index.get(b);
    if (i === undefined || j === undefined || i === j) continue;
    towerNeeds[j]!.push(i); builds[i]!.push(j);
    const lo = Math.min(i, j), hi = Math.max(i, j);
    if (related.has(pairKey(lo, hi))) continue;
    related.add(pairKey(lo, hi));
    if (towerLeaf[lo] === towerLeaf[hi] && input.sets?.get(towerLeaf[lo]!)?.base.some((id) => id === a || id === b) !== true) springs.push([lo, hi]);
  }
  for (const l of towerNeeds) l.sort((p, q) => p - q);
  for (const l of builds) l.sort((p, q) => p - q);
  /* Point 11: how high each tower's field stands (`standUnits`: chain and number of prerequisites, cycles cut), as the staircase reads it. */
  const towerUnits = new Float64Array(n);
  if (input.slopes !== false) {
    const h = heightOf(list.map((t, i) => ({ id: t.id, needs: towerNeeds[i]!.map((j) => list[j]!.id) })));
    for (let i = 0; i < n; i += 1) towerUnits[i] = standUnits(h.chain[i]!, h.below[i]!);
  }
  const centreOf = new Map<string, readonly [number, number]>();
  for (const k of leafKeys) {
    const cells = input.leaves.get(k)!.cells;
    let cx = 0, cy = 0;
    for (const c of cells) { cx += c[0]; cy += c[1]; }
    centreOf.set(k, cells.length === 0 ? input.leaves.get(k)!.deep : [cx / cells.length, cy / cells.length]);
  }
  const towersIn = new Map<string, number[]>();
  for (let i = 0; i < n; i += 1) { const l = towersIn.get(towerLeaf[i]!); if (l === undefined) towersIn.set(towerLeaf[i]!, [i]); else l.push(i); }

  /*
    2026-12-23 (owner) — THE LABORATORIES go through this same placement as bodies n, n + 1, …: in the region of their needs (the
    top region holding most of them, ties: the key; there the deepest region holding most, ties: the most advanced, then the key; none
    needed: the same by the towers they use, else the region nearest Start; an author's `at`: that tower's), once every tower stands,
    in prerequisite order after their needs, NEAR_D from a needed tower (or `at`) and FAR_D from every other body, the same springs,
    settle, rows and final rounds. A laboratory is nobody's prerequisite: the towers' heights, order, wishes and sites stay theirs.
  */
  type LabBody = { id: string; need: number[]; use: number[]; at: number | null; leaf: string; units: number; chain: number };
  const labs: LabBody[] = [];
  {
    const labsIn = n === 0 ? [] : [...(input.labs ?? [])].sort((a, b) => byCode(a.id, b.id));
    const onMap = (ids: readonly string[]): number[] => [...new Set(ids)].map((id) => index.get(id)).filter((i): i is number => i !== undefined).sort((p, q) => p - q);
    const hAll = labsIn.length === 0 ? { chain: [] as number[], below: [] as number[] } : heightOf([...list.map((t, i) => ({ id: t.id, needs: towerNeeds[i]!.map((j) => list[j]!.id) })), ...labsIn.map((l) => ({ id: `~lab:${l.id}`, needs: onMap(l.needs).map((j) => list[j]!.id) }))]);
    const topOf = (leaf: string): string => input.topOf?.get(leaf) ?? leaf;
    const leafBy = (all: readonly number[]): string | null => {
      if (all.length === 0) return null;
      /* First the top region holding most of them (ties: the key) — where the view moves the focus when the item is opened
         (`homeRegionOf`) — then inside it the deepest region holding most (ties: the most advanced of them, then the key). */
      const perTop = new Map<string, number>();
      for (const i of all) { const t = topOf(towerLeaf[i]!); perTop.set(t, (perTop.get(t) ?? 0) + 1); }
      const home = [...perTop.keys()].sort((a, b) => perTop.get(b)! - perTop.get(a)! || byCode(a, b))[0]!;
      const from = all.filter((i) => topOf(towerLeaf[i]!) === home);
      const count = new Map<string, number>();
      const top = new Map<string, [number, number]>();
      for (const i of from) {
        const lf = towerLeaf[i]!;
        count.set(lf, (count.get(lf) ?? 0) + 1);
        const r: [number, number] = [towerUnits[i]!, list[i]!.depth], t = top.get(lf);
        if (t === undefined || r[0] > t[0] || (r[0] === t[0] && r[1] > t[1])) top.set(lf, r);
      }
      return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || top.get(b)![0] - top.get(a)![0] || top.get(b)![1] - top.get(a)![1] || byCode(a, b))[0]!;
    };
    const fromStart = (k: string): number => { const c = centreOf.get(k)!; return Math.hypot(c[0], c[1]); };
    const nearestStart = [...towersIn.keys()].sort((a, b) => fromStart(a) - fromStart(b) || byCode(a, b))[0] ?? null;
    labsIn.forEach((l, k) => {
      const need = onMap(l.needs);
      const at = l.at === undefined ? null : index.get(l.at) ?? null;
      const use = onMap(l.uses).filter((i) => !need.includes(i));
      const leaf = (at !== null ? towerLeaf[at]! : null) ?? leafBy(need) ?? leafBy(use) ?? nearestStart;
      if (leaf === null || !terr.has(leaf)) return;
      const chain = hAll.chain[n + k]!;
      labs.push({ id: l.id, need, use, at, leaf, units: input.slopes !== false ? standUnits(chain, hAll.below[n + k]!) : 0, chain });
    });
  }
  const N = n + labs.length;
  const idOf = (i: number): string => (i < n ? list[i]!.id : `~lab:${labs[i - n]!.id}`);
  const leafOf = [...towerLeaf, ...labs.map((l) => l.leaf)];
  const units = new Float64Array(N);
  units.set(towerUnits);
  labs.forEach((l, k) => {
    const i = n + k;
    units[i] = l.units;
    for (const j of l.at !== null && !l.need.includes(l.at) ? [...l.need, l.at] : l.need) {
      if (related.has(pairKey(j, i))) continue;
      related.add(pairKey(j, i));
      if (towerLeaf[j] === l.leaf) springs.push([j, i]);
    }
  });
  springs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const minOf = (i: number, j: number): number => (related.has(pairKey(i, j)) ? NEAR_D : FAR_D);
  let soft = input.slopes !== false;
  const wantOf = (i: number, j: number): number => (soft ? minOf(i, j) + slopeGap(Math.abs(units[i]! - units[j]!)) : minOf(i, j));

  const xs = new Float64Array(N), ys = new Float64Array(N);
  const hx = new Float64Array(N), hy = new Float64Array(N);
  const has = new Uint8Array(N);
  const taken = new Uint8Array(sx.length);
  const byLeaf = new Map<string, number[]>();
  for (let i = 0; i < N; i += 1) { const l = byLeaf.get(leafOf[i]!); if (l === undefined) byLeaf.set(leafOf[i]!, [i]); else l.push(i); }
  const placedGrid = new PointGrid(FAR_D * 2);
  const put = (i: number, x: number, y: number) => { xs[i] = x; ys[i] = y; hx[i] = x; hy[i] = y; has[i] = 1; placedGrid.add(i, x, y); };
  const candOf = new Map<string, typeof cand>();
  for (const c of cand) { const l = candOf.get(c.leaf); if (l === undefined) candOf.set(c.leaf, [c]); else l.push(c); }
  let fallback = 0, labFallback = 0;

  /* Known towers first: each keeps the free site at its old place (or the old place itself when no site is that near). */
  if (input.previous !== undefined) {
    for (let i = 0; i < n; i += 1) {
      const p = input.previous.get(list[i]!.id);
      const T = terr.get(leafOf[i]!);
      if (p === undefined || T === undefined || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !T.holds(p[0], p[1], MARGIN)) continue;
      put(i, p[0], p[1]);
      let best = -1, bd = SITE_D / 2;
      for (const s of sitesOf.get(leafOf[i]!) ?? []) { if (taken[s] === 1) continue; const d = Math.hypot(sx[s]! - p[0], sy[s]! - p[1]); if (d < bd) { bd = d; best = s; } }
      if (best >= 0) taken[best] = 1;
    }
  }
  /** The candidate of a region farthest from every tower placed and from these points — where no site is left. */
  const roomiest = (leaf: string, more: readonly (readonly [number, number])[], extra: number): [number, number] => {
    const [cx, cy] = centreOf.get(leaf) ?? [0, 0];
    const L = input.leaves.get(leaf);
    let fx = L?.deep[0] ?? cx, fy = L?.deep[1] ?? cy, fd = -1;
    for (const c of candOf.get(leaf) ?? []) {
      let dmin = FAR_D * 2;
      for (const j of placedGrid.near(c.x, c.y, buf)) dmin = Math.min(dmin, Math.hypot(xs[j]! - c.x, ys[j]! - c.y));
      for (const p of more) dmin = Math.min(dmin, Math.hypot(p[0] - c.x, p[1] - c.y));
      if (dmin > fd + 1e-9 && !inClearing(c.x, c.y, extra) && terr.get(leaf)!.holds(c.x, c.y, MARGIN)) { fd = dmin; fx = c.x; fy = c.y; }
    }
    return [fx, fy];
  };
  /**
   * 2026-12-26 — a region built as a set (see the header): its base at the entrance, the rest a fan behind it. Laid out after every region
   * was placed as a chain would be — the others keep the places they have without the word "set", and a base outside stands already.
   */
  const fanOut = (leaf: string, { base, order }: { readonly base: readonly string[]; readonly order: readonly string[] }): void => {
    const L = input.leaves.get(leaf);
    const here = order.map((id) => index.get(id)).filter((i): i is number => i !== undefined && towerLeaf[i] === leaf);
    if (L === undefined || here.length === 0) return;
    const sites = sitesOf.get(leaf) ?? [];
    for (const s of sites) taken[s] = 0;
    /* The base and what it stands on in this region. */
    const front = new Set<number>();
    const add = (i: number): void => { if (towerLeaf[i] !== leaf || front.has(i)) return; front.add(i); for (const j of towerNeeds[i]!) add(j); };
    const bases = base.map((id) => index.get(id)).filter((i): i is number => i !== undefined);
    for (const i of bases) add(i);
    const outer = front.size > 0 ? undefined : bases[0];
    const [cx, cy] = centreOf.get(leaf)!;
    let ux = cx - (outer === undefined ? L.entry[0] : xs[outer]!), uy = cy - (outer === undefined ? L.entry[1] : ys[outer]!);
    if (Math.hypot(ux, uy) < 1e-6) { ux = cx; uy = cy; }
    if (Math.hypot(ux, uy) < 1e-6) { ux = 0; uy = -1; }
    const ul = Math.hypot(ux, uy);
    ux /= ul; uy /= ul;
    /* What the fan opens from: the entrance, then the base itself. */
    const lo = Math.min(0, ...sites.map((s) => (sx[s]! - cx) * ux + (sy[s]! - cy) * uy));
    let px = cx + ux * lo, py = cy + uy * lo;
    const spots = (k: number): [number, number][] => {
      const best = sites.filter((s) => taken[s] !== 1).map((s) => [s, (sx[s]! - px) ** 2 + (sy[s]! - py) ** 2] as const).sort((p, q) => p[1] - q[1] || p[0] - q[0]).slice(0, k);
      const out = best.map(([s]): [number, number] => { taken[s] = 1; return [sx[s]!, sy[s]!]; });
      while (out.length < k) { out.push(roomiest(leaf, out, 0)); fallback += 1; }
      return out;
    };
    for (const i of here.filter((x) => front.has(x))) put(i, ...spots(1)[0]!);
    const from = outer ?? here.find((i) => bases.includes(i));
    if (from !== undefined) { px = xs[from]!; py = ys[from]!; }
    /* Dealt out from the fan's left (upper) end: how far round a spot lies. */
    const side = -uy > 1e-6 || (Math.abs(uy) <= 1e-6 && ux > 0) ? 1 : -1;
    const round = ([x, y]: readonly [number, number]): number => Math.atan2(((x - px) * -uy + (y - py) * ux) * side, (x - px) * ux + (y - py) * uy);
    const rest = here.filter((i) => !front.has(i));
    const fan = spots(rest.length).sort((p, q) => round(p) - round(q) || Math.hypot(p[0] - px, p[1] - py) - Math.hypot(q[0] - px, q[1] - py));
    rest.forEach((i, k) => put(i, ...fan[k]!));
  };
  const placeLeaf = (phase: 0 | 1, leaf: string): void => {
    /* 2026-12-21: along the region's axis in the order of their heights — low and high towers side by side would level each other's ground. */
    const tw = (towersIn.get(leaf) ?? []).slice().sort((a, b) => units[a]! - units[b]! || list[a]!.depth - list[b]!.depth || a - b);
    const L = input.leaves.get(leaf);
    const [cx, cy] = centreOf.get(leaf) ?? [0, 0];
    const entry = L?.entry ?? [0, 0];
    let ux = cx - entry[0], uy = cy - entry[1];
    let ul = Math.hypot(ux, uy);
    if (ul < 1e-6) { ux = cx; uy = cy; ul = Math.hypot(ux, uy); }
    if (ul < 1e-6) { ux = 0; uy = -1; ul = 1; }
    ux /= ul; uy /= ul;
    const mine = sitesOf.get(leaf) ?? [];
    let lo = Infinity, hi = -Infinity;
    for (const s of mine) { const u = (sx[s]! - cx) * ux + (sy[s]! - cy) * uy; lo = Math.min(lo, u); hi = Math.max(hi, u); }
    if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
    const m = tw.length;
    /*
      The laboratories of the region choose once every tower of the island stands (phase 1): in prerequisite order (their height,
      then their chain), on the axis at the rank after the towers below them. A laboratory never takes a site a tower would have
      taken — the towers choose exactly as without laboratories; only the settle makes the room around them.
    */
    const labHere = phase === 0 ? [] : (byLeaf.get(leaf) ?? []).filter((i) => i >= n).sort((a, b) => units[a]! - units[b]! || labs[a - n]!.chain - labs[b - n]!.chain || a - b);
    const rankOf = (b: number): number => tw.filter((t) => units[t]! < units[b]! || (units[t]! === units[b]! && list[t]!.depth <= labs[b - n]!.chain)).length;
    const order: readonly (readonly [number, number])[] = phase === 0 ? tw.map((i, k) => [i, k] as const) : labHere.map((b) => [b, rankOf(b)] as const);
    for (const [i, k] of order) {
      if (has[i] === 1) continue;
      const lab = i >= n ? labs[i - n]! : null;
      /* What it asks for: its prerequisites here, the regions it links to, its place on the axis. */
      let wx = 0, wy = 0, w = 0;
      for (const j of lab === null ? towerNeeds[i]! : lab.need) if (has[j] === 1 && leafOf[j] === leaf) { wx += xs[j]!; wy += ys[j]!; w += 1; }
      /* Together they weigh as two at most: a tower with twenty of them still finds its place along the axis. */
      if (w > 0) { const k2 = (W_NEED * Math.min(2, w)) / w; wx *= k2; wy *= k2; w *= k2; }
      let cross = 0;
      for (const j of lab === null ? [...towerNeeds[i]!, ...builds[i]!] : lab.need) {
        if (leafOf[j] === leaf) continue;
        const c = has[j] === 1 ? [xs[j]!, ys[j]!] as const : centreOf.get(leafOf[j]!);
        if (c === undefined) continue;
        wx += c[0] * 0.5; wy += c[1] * 0.5; w += 0.5; cross += 1;
        if (cross >= 2) break;
      }
      /* A laboratory: the towers it only uses pull softly (half a need in all), an author's `at` strongly. */
      if (lab !== null) {
        const soft2 = lab.use.filter((j) => has[j] === 1).slice(0, 4);
        for (const j of soft2) { const k2 = 0.5 / soft2.length; wx += xs[j]! * k2; wy += ys[j]! * k2; w += k2; }
        if (lab.at !== null && has[lab.at] === 1) { wx += xs[lab.at]! * 4; wy += ys[lab.at]! * 4; w += 4; }
      }
      const rank = lab !== null ? (m === 0 ? 0 : k / m) : m <= 1 ? 0.5 : k / (m - 1);
      const u = lo + (hi - lo) * (0.08 + 0.84 * rank);
      wx += (cx + ux * u) * W_AXIS; wy += (cy + uy * u) * W_AXIS; w += W_AXIS;
      const tx = wx / w, ty = wy / w;
      let best = -1, bd = Infinity;
      for (const s of mine) { if (taken[s] === 1) continue; const d = (sx[s]! - tx) ** 2 + (sy[s]! - ty) ** 2; if (d < bd - 1e-9) { bd = d; best = s; } }
      /*
        A laboratory whose nearest free site lies far from what it asks for (the region full where its needs stand) takes the point of
        the region nearest that wish with the most room — no site: the settle makes the room, as for a tower among close neighbours.
      */
      if (lab !== null && (best < 0 || bd > (1.6 * NEAR_D) ** 2)) {
        const T = terr.get(leaf)!;
        let px = NaN, py = NaN, ps = -Infinity, ax = NaN, ay = NaN, as = -Infinity;
        for (const c of candOf.get(leaf) ?? []) {
          if (inClearing(c.x, c.y, LAB_CLEAR) || !T.holds(c.x, c.y, MARGIN)) continue;
          const dw = Math.hypot(c.x - tx, c.y - ty);
          let room2 = Infinity;
          for (const j of placedGrid.near(c.x, c.y, buf)) room2 = Math.min(room2, Math.hypot(xs[j]! - c.x, ys[j]! - c.y) - minOf(i, j));
          const score = Math.min(room2, FAR_D) - 0.35 * dw;
          if (dw <= 2 * NEAR_D && score > ps + 1e-9) { ps = score; px = c.x; py = c.y; }
          if (score > as + 1e-9) { as = score; ax = c.x; ay = c.y; }
        }
        if (Number.isFinite(px) && ps > -0.45 * NEAR_D) { put(i, px, py); continue; }
        /* No site left either: the point of the whole region with the most room for its distance (not the farthest from all). */
        if (best < 0 && Number.isFinite(ax)) { put(i, ax, ay); continue; }
      }
      if (best >= 0) { taken[best] = 1; put(i, sx[best]!, sy[best]!); continue; }
      /* No site left (a region too small for its towers): the candidate of the region farthest from every tower placed. */
      put(i, ...roomiest(leaf, [], lab === null ? 0 : LAB_CLEAR));
      if (lab !== null) labFallback += 1; else if (input.sets?.has(leaf) !== true) fallback += 1;
    }
  };
  const leavesHere = [...byLeaf.keys()].sort(byCode);
  for (const leaf of leavesHere) placeLeaf(0, leaf);
  for (const [leaf, set] of [...(input.sets ?? [])].sort((p, q) => byCode(p[0], q[0]))) fanOut(leaf, set);
  if (labs.length > 0) for (const leaf of leavesHere) placeLeaf(1, leaf);

  /* -- 3. Settle --------------------------------------------------------------------------------------------------------------------- */
  /* Room around each tower's home: while it stays within room − m of home, it is inside with margin m (no border test needed). */
  const room = new Float64Array(N);
  for (let i = 0; i < N; i += 1) {
    const T = terr.get(leafOf[i]!);
    room[i] = T === undefined || T.empty ? Infinity : T.inside(hx[i]!, hy[i]!) ? Math.min(T.nearest(hx[i]!, hy[i]!, 4 * PLACE_R).d, 4 * PLACE_R) : 0;
  }
  const confine = (i: number, m: number): boolean => {
    const T = terr.get(leafOf[i]!);
    if (T === undefined || T.empty) return true;
    if (Math.hypot(xs[i]! - hx[i]!, ys[i]! - hy[i]!) <= room[i]! - m) return true;
    for (let k = 0; k < 4; k += 1) {
      const x = xs[i]!, y = ys[i]!;
      const ins = T.inside(x, y);
      let nn = T.nearest(x, y, m + GRID);
      if (ins && nn.d >= m) return k === 0;
      if (!Number.isFinite(nn.d)) nn = T.nearest(x, y, Infinity);
      let dx = ins ? x - nn.qx : nn.qx - x, dy = ins ? y - nn.qy : nn.qy - y;
      let dl = Math.hypot(dx, dy);
      if (dl < 1e-6) { const deep = input.leaves.get(leafOf[i]!)!.deep; dx = deep[0] - nn.qx; dy = deep[1] - nn.qy; dl = Math.hypot(dx, dy) || 1; }
      xs[i] = nn.qx + (dx / dl) * m;
      ys[i] = nn.qy + (dy / dl) * m;
    }
    if (!T.inside(xs[i]!, ys[i]!)) { const deep = input.leaves.get(leafOf[i]!)!.deep; xs[i] = deep[0]; ys[i] = deep[1]; }
    return false;
  };
  /** How much farther a body keeps out of a hub's clearing than a tower's centre (a laboratory: its plot). */
  const extraOf = (i: number): number => (i < n ? 0 : LAB_CLEAR);
  /** Pushes a body out of every clearing it stands in (along the line from the clearing's centre). */
  const leaveClearings = (i: number): void => {
    const e = extraOf(i);
    for (const k of [...clearNear(xs[i]!, ys[i]!)]) {
      const c = clearings[k]!;
      const dx = xs[i]! - c.x, dy = ys[i]! - c.y, d = Math.hypot(dx, dy);
      if (d >= c.r + e) continue;
      const a = d < 1e-6 ? hash01(`rg-clear|${idOf(i)}`) * Math.PI * 2 : Math.atan2(dy, dx);
      xs[i] = c.x + Math.cos(a) * (c.r + e + 0.5); ys[i] = c.y + Math.sin(a) * (c.r + e + 0.5);
    }
  };
  const near: number[] = [];
  const separate = (relax: number): number => {
    const grid = new PointGrid(soft ? FAR_D + SLOPE_CAP : FAR_D);
    for (let i = 0; i < N; i += 1) grid.add(i, xs[i]!, ys[i]!);
    let bad = 0;
    for (let i = 0; i < N; i += 1) {
      for (const j of grid.near(xs[i]!, ys[i]!, near)) {
        if (j <= i) continue;
        let dx = xs[j]! - xs[i]!, dy = ys[j]! - ys[i]!;
        const min = wantOf(i, j);
        const d2 = dx * dx + dy * dy;
        if (d2 >= (min - 1e-6) ** 2) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-6) { const a = hash01(`rg-sep|${idOf(i)}|${idOf(j)}`) * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
        bad += 1;
        const push = (min - Math.sqrt(d2)) * relax / 2;
        if (j < n) {
          xs[i] -= (dx / d) * push; ys[i] -= (dy / d) * push;
          xs[j] += (dx / d) * push; ys[j] += (dy / d) * push;
        } else {
          /* A laboratory makes most of the room itself: a tower beside it stays where it was as far as it can. */
          const a = i < n ? 2 * (1 - LAB_SHARE) : 1, b = 2 - a;
          xs[i] -= (dx / d) * push * a; ys[i] -= (dy / d) * push * a;
          xs[j] += (dx / d) * push * b; ys[j] += (dy / d) * push * b;
        }
      }
    }
    return bad;
  };
  for (let it = 0; it < SETTLE; it += 1) {
    const cool = 1 - it / SETTLE;
    for (const [i, j] of springs) {
      const dx = xs[j]! - xs[i]!, dy = ys[j]! - ys[i]!;
      const d = Math.hypot(dx, dy) || 1e-6;
      const rest = NEAR_D * 1.04;
      if (d <= rest) continue;
      const f = Math.min(6, K_SPRING * (d - rest)) * cool;
      /* A laboratory's spring pulls only the laboratory (its needed tower keeps its place). */
      if (j < n) { xs[i] += (dx / d) * f; ys[i] += (dy / d) * f; }
      xs[j] -= (dx / d) * f; ys[j] -= (dy / d) * f;
    }
    for (let i = 0; i < N; i += 1) {
      xs[i] += (hx[i]! - xs[i]!) * K_TETHER; ys[i] += (hy[i]! - ys[i]!) * K_TETHER;
      confine(i, MARGIN + 1);
      if (clearings.length > 0) leaveClearings(i);
    }
    separate(1);
  }
  /*
    No rows: blue noise has none by design, but chance can line up four towers at equal spacing. Such a run (each step among the
    8 nearest, turning ≤ 8°, length within ±8 %) gets its third tower moved sideways (the side from a hash) when that keeps every rule.
  */
  const turn = (a: number, b: number) => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d; };
  const unRow = (): void => {
  for (let pass = 0; pass < 3; pass += 1) {
    const grid = new PointGrid(SITE_D * 2.2);
    for (let i = 0; i < N; i += 1) grid.add(i, xs[i]!, ys[i]!);
    const nb: [number, number][][] = [];
    for (let i = 0; i < N; i += 1) {
      const l: [number, number][] = [];
      for (const j of grid.near(xs[i]!, ys[i]!, near)) if (j !== i) l.push([j, Math.hypot(xs[j]! - xs[i]!, ys[j]! - ys[i]!)]);
      l.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
      nb.push(l.slice(0, 8));
    }
    const ang = (i: number, j: number) => Math.atan2(ys[j]! - ys[i]!, xs[j]! - xs[i]!);
    const ext = (p: number, q: number, d0: number, dir: number) => nb[q]!.find(([r, d]) => r !== p && Math.abs(d - d0) <= 0.08 * d0 && turn(ang(q, r), dir) <= (8 * Math.PI) / 180)?.[0];
    let fixed = 0;
    for (let a = 0; a < N; a += 1) for (const [b, dab] of nb[a]!) {
      const dir = ang(a, b);
      const c = ext(a, b, dab, dir);
      const d4 = c === undefined ? undefined : ext(b, c, dab, dir);
      if (c === undefined || d4 === undefined) continue;
      const side = mix(a, c, 7) < 0.5 ? 1 : -1;
      /* The third tower sideways by a fifth of the step, then by a third; when every move is blocked (e.g. by a hub clearing), the fourth. */
      let done = false;
      for (const t of [c, d4]) {
        for (const s of [side, -side, side * 1.65, -side * 1.65]) {
          const ox = xs[t]!, oy = ys[t]!;
          xs[t] = ox - Math.sin(dir) * dab * 0.2 * s; ys[t] = oy + Math.cos(dir) * dab * 0.2 * s;
          const T = terr.get(leafOf[t]!);
          let ok = (T === undefined || T.empty || T.holds(xs[t]!, ys[t]!, MARGIN + 1)) && !inClearing(xs[t]!, ys[t]!, extraOf(t));
          if (ok) for (const j of grid.near(xs[t]!, ys[t]!, near)) if (j !== t && Math.hypot(xs[j]! - xs[t]!, ys[j]! - ys[t]!) < minOf(t, j)) { ok = false; break; }
          if (ok) { fixed += 1; done = true; break; }
          xs[t] = ox; ys[t] = oy;
        }
        if (done) break;
      }
    }
    if (fixed === 0) break;
  }
  };
  unRow();
  let closePairs = 0;
  for (let round = 0; round < FINAL_ROUNDS; round += 1) {
    if (round === FINAL_ROUNDS - FINAL_HARD) soft = false;
    closePairs = separate(round < FINAL_ROUNDS - FINAL_HARD ? 0.5 : 1);
    let moved = 0;
    for (let i = 0; i < N; i += 1) {
      if (!confine(i, MARGIN + 0.5)) moved += 1;
      if (clearings.length > 0 && inClearing(xs[i]!, ys[i]!, extraOf(i))) { leaveClearings(i); moved += 1; }
    }
    if (closePairs === 0 && moved === 0 && !soft) break;
    if (closePairs === 0 && moved === 0 && soft) { round = Math.max(round, FINAL_ROUNDS - FINAL_HARD - 1); }
  }
  /* The final rounds can line four towers up again: one more row pass (its moves keep every rule). */
  unRow();
  const pos = new Map<string, [number, number]>();
  for (let i = 0; i < n; i += 1) pos.set(list[i]!.id, [Math.round(xs[i]! * 10) / 10, Math.round(ys[i]! * 10) / 10]);
  const labPos = new Map<string, [number, number]>(), labLeaf = new Map<string, string>();
  labs.forEach((l, k) => { labPos.set(l.id, [Math.round(xs[n + k]! * 10) / 10, Math.round(ys[n + k]! * 10) / 10]); labLeaf.set(l.id, l.leaf); });
  /* The residue, measured on the rounded places (towers and laboratories apart). */
  for (let i = 0; i < N; i += 1) { const p = i < n ? pos.get(list[i]!.id)! : labPos.get(labs[i - n]!.id)!; xs[i] = p[0]; ys[i] = p[1]; }
  closePairs = 0;
  let outside = 0;
  const labStats = { fallback: labFallback, closePairs: 0, outside: 0, inClearings: 0 };
  const rg = new PointGrid(FAR_D);
  for (let i = 0; i < N; i += 1) rg.add(i, xs[i]!, ys[i]!);
  for (let i = 0; i < N; i += 1) {
    const T = terr.get(leafOf[i]!);
    if (T !== undefined && !T.empty && !T.holds(xs[i]!, ys[i]!, PLACE_R)) { if (i < n) outside += 1; else labStats.outside += 1; }
    for (const j of rg.near(xs[i]!, ys[i]!, near)) if (j > i && (xs[j]! - xs[i]!) ** 2 + (ys[j]! - ys[i]!) ** 2 < (minOf(i, j) - 0.5) ** 2) { if (j < n) closePairs += 1; else labStats.closePairs += 1; }
  }
  let inClearings = 0;
  for (let i = 0; i < N; i += 1) if (inClearing(xs[i]!, ys[i]!, extraOf(i))) { if (i < n) inClearings += 1; else labStats.inClearings += 1; }
  return { pos, sites: freeSites, fallback, closePairs, outside, inClearings, labs: labPos, labLeaf, labStats, ms: now() - t0 };
}
