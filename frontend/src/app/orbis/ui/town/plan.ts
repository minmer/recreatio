/**
 * ORBIS TOWN — WHERE EVERYTHING LIES (pure): quarters side by side without gaps, a market in each, lanes that grew out of the markets, plots along the
 * lanes, and every tower on one plot near what it needs. Computed for the picture only; nothing is stored (documentation/orbis/ORBIS-TOWN.md, step 1).
 *
 * <code>
 *   quarters   start where the map has their regions, are drawn together until they touch, and share their borders: a street runs on each
 *   lanes      roads from market to market only where towers need each other across the border (`needs`: how many); the rest grows from
 *              the markets like the veins of a leaf towards land no lane reaches yet, so lanes fork like a Y and never run through a house
 *   plots      wall to wall along the lanes near a market, looser further out; about one in five stays free (a garden)
 *   border     where another city lies beside this one both fill the land up to one bent line between them: together they are one large city
 *   towers     in the order of their needs, each on the free plot nearest to what it needs and to the market, then a short settling by
 *              exchange. `held`: places that already exist stay; new towers go into the gardens
 * </code>
 *
 * Same input, same places on every device: whole numbers in, only sums, products and roots on the way, rounded at the end. No sine, no cosine.
 * Taken over from the earlier world: free spots in the order of needs, settling, gardens (`rgPlace.ts`); paths that share a trunk and part like a Y
 * (`rgTrails.ts`); a middle in which no tower stands (`rgHubs.ts`). New: spots lie along lanes, because houses of a town stand in rows on their lane.
 */

import { chance, more } from '../../place/shapes';
import type { Kind } from './houses';

/* -- What goes in ------------------------------------------------------------------------------------------------ */

export interface TownTower { readonly id: string; readonly needs: readonly string[]; readonly height: number; /** How many towers build on it. */ readonly above: number }
export interface TownQuarter { readonly id: string; readonly x: number; readonly y: number; readonly towers: readonly TownTower[]; /** Its market is that of the land around (1) or of the whole world (2): larger. */ readonly rank?: number }

/* -- What comes out (ground units: a house is about 26 wide, a person 7 high) ------------------------------------------- */

export interface Plot {
  readonly quarter: number;
  /** The middle of the ground, the direction towards its lane, width along the lane and depth. */
  readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly w: number; readonly d: number;
  /** Ways from the market along the lanes. */
  readonly far: number;
  readonly tower: string | null;
  /** Which house it is, once that is kept (`kept.ts`): then it stays that one. */
  readonly kind?: Kind | undefined;
}
export interface Market { readonly x: number; readonly y: number; readonly r: number; /** Its corners. */ readonly ring: readonly (readonly [number, number])[] }
export type LaneKind = 'road' | 'street' | 'lane';
export interface Lane { readonly kind: LaneKind; readonly half: number; readonly line: readonly (readonly [number, number])[]; /** Towers that need each other across (roads). */ readonly needs: number; readonly between: readonly number[] }
export interface Quarter { readonly id: string; readonly x: number; readonly y: number; readonly r: number; readonly market: Market; /** Mean height of its towers. */ readonly high: number; /** A suburb: the quarter whose gardens were full. */ readonly home?: number }
export interface TownPlan {
  readonly quarters: readonly Quarter[];
  readonly plots: readonly Plot[];
  readonly lanes: readonly Lane[];
  readonly at: ReadonlyMap<string, number>;
  /** A circle around everything built. */
  readonly x: number; readonly y: number; readonly r: number;
}

export const PLOT = { wide: [20, 32], deep: [24, 30], free: 0.25 } as const;
const STEP = 9, REACH = 150, KILL = 33, APART = 44, LANE = 3.6, STREET = 4.6;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
const round = (v: number): number => Math.round(v * 4) / 4;

/** Calm waves from −1 to 1, the same for everybody. */
export function waves(seed: number, size: number): (x: number, y: number) => number {
  const s = Math.floor(seed * 65536);
  const at = (i: number, j: number): number => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483647.5 - 1; };
  return (x, y) => {
    const fx = x / size, fy = y / size, i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/* -- Things in squares, for asking what is near ----------------------------------------------------------------------- */

class Near {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly size: number) {}
  private key(i: number, j: number): number { return (i + 5000) * 10007 + (j + 5000); }
  add(x: number, y: number, n: number): void { const k = this.key(Math.floor(x / this.size), Math.floor(y / this.size)); const l = this.cells.get(k); if (l === undefined) this.cells.set(k, [n]); else l.push(n); }
  each(x: number, y: number, r: number, f: (n: number) => void): void {
    const s = this.size;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i += 1) for (let j = Math.floor((y - r) / s); j <= Math.floor((y + r) / s); j += 1) for (const n of this.cells.get(this.key(i, j)) ?? []) f(n);
  }
}

/* -- The border between two cities ------------------------------------------------------------------------------------- */

/** Where a city lies in the country, how large its body is, and the cities beside it. */
export interface Cell { readonly x: number; readonly y: number; readonly body: number; readonly others: readonly (readonly [x: number, y: number, body: number])[] }
const warpA = waves(0.137, 230), warpB = waves(0.291, 230), warpC = waves(0.613, 74), warpD = waves(0.787, 74);
/** Borders are straight only to this function: the land and the cities ask the same one, so a line on the map is the gap between two houses. */
export const bentAt = (x: number, y: number): readonly [number, number] => [x + warpA(x, y) * 42 + warpC(x, y) * 10, y + warpB(x, y) * 42 + warpD(x, y) * 10];
/** How far inside its own land a point of a city lies (negative: in that of another), and how far the next city reaches there. */
function borderOf(cell: Cell | null): (x: number, y: number) => readonly [inside: number, next: number] {
  if (cell === null || cell.others.length === 0) return () => [1e6, 1e12];
  return (px, py) => {
    const [x, y] = bentAt(px + cell.x, py + cell.y), mine = (x - cell.x) ** 2 + (y - cell.y) ** 2 - cell.body * cell.body; let least = 1e6, next = 1e12;
    for (const [ox, oy, r] of cell.others) { const o = (x - ox) ** 2 + (y - oy) ** 2 - r * r, d = (o - mine) / (2 * Math.max(1, dist(ox, oy, cell.x, cell.y))); if (d < least) least = d; if (o < next) next = o; }
    return [least, next];
  };
}

/* -- The land of the quarters ------------------------------------------------------------------------------------------ */

const plotsFor = (n: number): number => Math.max(5, Math.ceil(n * (1 + PLOT.free)) + 1);
const marketR = (n: number, rank: number): number => (15 + 2.6 * Math.sqrt(Math.min(120, n))) * (1 + 0.25 * rank) + 6 * rank;

interface Site { readonly id: string; x: number; y: number; r: number; readonly n: number; readonly rank: number }

const siteR = (n: number, rank: number): number => Math.sqrt((plotsFor(n) * 1300) / 3.14159) + marketR(n, rank) * 0.5;
/** How large the body of a city is: a circle with the ground of all its quarters. */
export const bodyOf = (sizes: readonly number[]): number => Math.sqrt(sizes.reduce((a, n) => a + siteR(n, 0) ** 2, 0));

/** The quarters, from where their regions lie, drawn together until they touch. */
function settle(quarters: readonly TownQuarter[], grow: readonly number[]): Site[] {
  const sites = quarters.map((q, i) => ({ id: q.id, x: q.x, y: q.y, n: q.towers.length, rank: q.rank ?? 0, r: siteR(q.towers.length, q.rank ?? 0) * grow[i]! }));
  if (sites.length < 2) { if (sites[0] !== undefined) { sites[0].x = 0; sites[0].y = 0; } return sites; }
  let spread = 0, want = 0;
  for (let i = 0; i < sites.length; i += 1) for (let j = 0; j < i; j += 1) { const a = sites[i]!, b = sites[j]!; spread += dist(a.x, a.y, b.x, b.y); want += a.r + b.r; }
  const k = spread === 0 ? 1 : (want / spread) * 1.25;
  const cx = sites[0]!.x, cy = sites[0]!.y;
  sites.forEach((s, i) => { s.x = (s.x - cx) * k + more(chance(s.id), 1) * (i === 0 ? 0 : 2); s.y = (s.y - cy) * k + more(chance(s.id), 2) * (i === 0 ? 0 : 2); });
  for (let round_ = 0; round_ < 240; round_ += 1) {
    const pull = round_ < 200 ? 0.03 : 0;
    let mx = 0, my = 0, m = 0;
    for (const s of sites) { const a = s.r * s.r; mx += s.x * a; my += s.y * a; m += a; }
    mx /= m; my /= m;
    for (const s of sites) { s.x += (mx - s.x) * pull; s.y += (my - s.y) * pull; }
    for (let i = 0; i < sites.length; i += 1) for (let j = 0; j < i; j += 1) {
      const a = sites[i]!, b = sites[j]!;
      const d = Math.max(0.01, dist(a.x, a.y, b.x, b.y)), over = (a.r + b.r) * 0.9 - d;
      if (over <= 0) continue;
      const ux = (a.x - b.x) / d, uy = (a.y - b.y) / d, share = (b.r * b.r) / (a.r * a.r + b.r * b.r);
      a.x += ux * over * share * 0.6; a.y += uy * over * share * 0.6; b.x -= ux * over * (1 - share) * 0.6; b.y -= uy * over * (1 - share) * 0.6;
    }
  }
  /* Their middle is the middle of the city. */
  let mx = 0, my = 0, m = 0; for (const s of sites) { const a = s.r * s.r; mx += s.x * a; my += s.y * a; m += a; }
  for (const s of sites) { s.x -= mx / m; s.y -= my / m; }
  return sites;
}

/** Which quarter the land at a point belongs to (−1: none), and how far inside the town it lies. */
interface Land { of(x: number, y: number): number; bend(x: number, y: number): readonly [number, number]; power(i: number, x: number, y: number): number; /** How far from the land of the next city. */ inside(x: number, y: number): number }
const EDGE = 0.1, INNER = 0.5, GAP = 8;
function landOf(sites: readonly Site[], seed: number, border: ReturnType<typeof borderOf>): Land {
  const mean = sites.reduce((a, s) => a + s.r, 0) / Math.max(1, sites.length);
  const ax = waves(seed, mean * 0.75), ay = waves(more(seed, 7), mean * 0.75), bx = waves(more(seed, 8), mean * 0.3), by = waves(more(seed, 9), mean * 0.3);
  const bend = (x: number, y: number): readonly [number, number] => [(ax(x, y) * 0.34 + bx(x, y) * 0.1) * mean, (ay(x, y) * 0.34 + by(x, y) * 0.1) * mean];
  const power = (i: number, x: number, y: number): number => { const s = sites[i]!; return ((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y)) / (s.r * s.r) - 1; };
  return {
    bend, power, inside: (x, y) => border(x, y)[0],
    of: (px, py) => {
      const [own, next] = border(px, py); if (own < GAP) return -1;
      const [dx, dy] = bend(px, py);
      const x = px + dx, y = py + dy;
      let best = -1, least = Infinity, second = Infinity;
      for (let i = 0; i < sites.length; i += 1) {
        const s = sites[i]!, v = (x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) - s.r * s.r;
        if (v < least) { second = least; least = v; best = i; } else if (v < second) second = v;
      }
      if (best < 0) return -1;
      const r2 = sites[best]!.r * sites[best]!.r; second = Math.min(second, next);
      /* Between quarters the land is filled further than at the outer edge, so that no wedge stays open. */
      return least < r2 * EDGE || (least < r2 * INNER && second < r2 * INNER * 1.15) ? best : -1;
    }
  };
}

/* -- Lanes ------------------------------------------------------------------------------------------------------------------ */

interface Node { x: number; y: number; readonly links: number[]; kind: LaneKind; quarter: number; grown: number }

function marketOf(site: Site, land: Land, seed: number): Market {
  /* The middle of its own land, not of its circle. */
  let sx = 0, sy = 0, n = 0;
  const i = land.of(site.x, site.y);
  for (let a = -6; a <= 6; a += 1) for (let b = -6; b <= 6; b += 1) { const x = site.x + (a / 6) * site.r, y = site.y + (b / 6) * site.r; if (a * a + b * b <= 36 && land.of(x, y) === i) { sx += x; sy += y; n += 1; } }
  const r = marketR(site.n, site.rank);
  const x = (n === 0 ? site.x : sx / n) + (more(seed, 31) - 0.5) * r * 0.9, y = (n === 0 ? site.y : sy / n) + (more(seed, 32) - 0.5) * r * 0.9;
  /* A square of five or six uneven corners, longer one way: never round. */
  const five = more(seed, 33) < 0.5;
  const shape: readonly (readonly [number, number])[] = five ? [[1.15, 0.1], [0.45, 0.85], [-0.75, 0.8], [-1.15, -0.2], [0.2, -0.95]] : [[1.2, -0.25], [0.95, 0.7], [-0.1, 0.9], [-1.1, 0.55], [-1.05, -0.5], [0.15, -0.85]];
  const u = more(seed, 34) * 2 - 1, v = Math.sqrt(Math.max(0, 1 - u * u)) * (more(seed, 35) < 0.5 ? 1 : -1);
  const ring = shape.map(([a, b], k) => { const s = r * (0.86 + 0.28 * more(seed, 40 + k)); return [x + (a * u - b * v) * s, y + (a * v + b * u) * s] as const; });
  return { x, y, r, ring };
}

const inside = (ring: readonly (readonly [number, number])[], x: number, y: number): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) { const [ax, ay] = ring[i]!, [bx, by] = ring[j]!; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit; }
  return hit;
};

/** How far a point lies from a market's edge (inside: negative or 0). */
function toMarket(m: Market, x: number, y: number): number {
  if (inside(m.ring, x, y)) return 0;
  let best = Infinity;
  for (let i = 0, j = m.ring.length - 1; i < m.ring.length; j = i, i += 1) best = Math.min(best, toLine(x, y, m.ring[j]!, m.ring[i]!));
  return best;
}
function toLine(x: number, y: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
  return dist(x, y, a[0] + dx * t, a[1] + dy * t);
}

interface Net { readonly nodes: Node[]; readonly roads: { a: number; b: number; needs: number }[] }

function lanesOf(sites: readonly Site[], land: Land, markets: readonly Market[], across: ReadonlyMap<string, number>, seed: number): Net {
  const nodes: Node[] = [];
  const near = new Near(60);
  const put = (x: number, y: number, kind: LaneKind, from: number): number => {
    const k = nodes.length;
    nodes.push({ x, y, links: [], kind, quarter: land.of(x, y), grown: 0 });
    near.add(x, y, k);
    if (from >= 0) { nodes[k]!.links.push(from); nodes[from]!.links.push(k); }
    return k;
  };
  const link = (a: number, b: number): void => { if (a !== b && !nodes[a]!.links.includes(b)) { nodes[a]!.links.push(b); nodes[b]!.links.push(a); } };
  const nearest = (x: number, y: number, r: number, ok: (n: number) => boolean): number => {
    let best = -1, least = r;
    near.each(x, y, r, (n) => { const d = dist(x, y, nodes[n]!.x, nodes[n]!.y); if (d < least && ok(n)) { least = d; best = n; } });
    return best;
  };

  /* The corners of the markets: lanes begin there, and along its edges one walks from one to the other. */
  const corners = markets.map((m) => { const ring = m.ring.map(([x, y]) => put(x, y, 'lane', -1)); ring.forEach((n, i) => link(n, ring[(i + 1) % ring.length]!)); return ring; });

  /* A street on every border two quarters share. */
  const wave = waves(more(seed, 21), 90);
  const borders: { a: number; b: number; line: number[] }[] = [];
  for (let a = 0; a < sites.length; a += 1) for (let b = a + 1; b < sites.length; b += 1) {
    const p = sites[a]!, q = sites[b]!, d = Math.max(1, dist(p.x, p.y, q.x, q.y));
    if (d > (p.r + q.r) * 1.25) continue;
    const ux = (q.x - p.x) / d, uy = (q.y - p.y) / d, t = (d * d + p.r * p.r - q.r * q.r) / (2 * d);
    const own = (s: number): readonly [number, number, boolean] => {
      const bx = p.x + ux * t - uy * s, by = p.y + uy * t + ux * s;
      let x = bx, y = by;
      for (let k = 0; k < 5; k += 1) { const [dx, dy] = land.bend(x, y); x = bx - dx; y = by - dy; }
      const mine = (bx - p.x) * (bx - p.x) + (by - p.y) * (by - p.y) - p.r * p.r;
      const other = sites.some((o, i) => i !== a && i !== b && (bx - o.x) * (bx - o.x) + (by - o.y) * (by - o.y) - o.r * o.r < mine);
      return [x, y, !other && mine < Math.min(p.r * p.r, q.r * q.r) * 0.2];
    };
    /* From where the land of both is, both ways; a place where a third quarter begins ends it. */
    const long = Math.min(p.r, q.r) * 1.6, line: (readonly [number, number])[] = [];
    for (let s = -long; s <= long; s += STEP) { const [x, y, ok] = own(s); if (ok) line.push([x, y]); }
    if (line.length < 4) continue;
    let last = nearest(line[0]![0], line[0]![1], 34, (n) => nodes[n]!.kind === 'street');
    const made: number[] = last >= 0 ? [last] : [];
    for (const [x, y] of line) { if (last >= 0 && dist(x, y, nodes[last]!.x, nodes[last]!.y) < STEP * 0.6) continue; last = put(x, y, 'street', last); made.push(last); }
    const end = nearest(nodes[last]!.x, nodes[last]!.y, 34, (n) => nodes[n]!.kind === 'street' && !made.includes(n));
    if (end >= 0) link(last, end);
    borders.push({ a, b, line: made });
  }

  /* From a market to a point: bent, never a ruler's line. It joins what it meets. */
  const walk = (from: number, x1: number, y1: number, end: number, kind: LaneKind, bent: number): void => {
    const a = nodes[from]!, d = dist(a.x, a.y, x1, y1), n = Math.max(2, Math.round(d / STEP));
    const mx = (a.x + x1) / 2 - (y1 - a.y) * bent, my = (a.y + y1) / 2 + (x1 - a.x) * bent;
    let last = from;
    for (let k = 1; k < n; k += 1) {
      const t = k / n, s = 1 - t, calm = 4 * t * s;
      const x = s * s * a.x + 2 * s * t * mx + t * t * x1 + wave(a.x + t * d, a.y) * 7 * calm, y = s * s * a.y + 2 * s * t * my + t * t * y1 + wave(a.y, a.x + t * d) * 7 * calm;
      last = put(x, y, kind, last);
    }
    link(last, end);
  };
  const roads: Net['roads'] = [];
  for (const { a, b, line } of borders) {
    if (line.length < 2) continue;
    const needs = across.get(`${a}|${b}`) ?? 0, s = chance(`${sites[a]!.id}>${sites[b]!.id}`);
    /* The gate: on the border, where it is nearest to both markets, a little off. */
    let gate = line[Math.floor(line.length / 2)]!, least = Infinity;
    for (const n of line) { const o = nodes[n]!, v = dist(o.x, o.y, markets[a]!.x, markets[a]!.y) + dist(o.x, o.y, markets[b]!.x, markets[b]!.y); if (v < least) { least = v; gate = n; } }
    const shift = Math.round((more(s, 1) - 0.5) * line.length * 0.35), at = line.indexOf(gate) + shift;
    gate = line[Math.min(line.length - 1, Math.max(0, at))]!;
    const g = nodes[gate]!;
    for (const [side, k] of [[a, 2], [b, 3]] as const) {
      /* One of its corners that looks that way and has no road yet. */
      let from = corners[side]![0]!, best = Infinity;
      for (const c of corners[side]!) { const v = dist(nodes[c]!.x, nodes[c]!.y, g.x, g.y) + (nodes[c]!.links.length - 2) * 26; if (v < best) { best = v; from = c; } }
      walk(from, g.x, g.y, gate, needs > 0 ? 'road' : 'lane', (more(s, k) - 0.5) * 0.36);
    }
    if (needs > 0) roads.push({ a, b, needs });
  }

  /* Land that no lane reaches yet draws the lanes towards it. */
  let wants: { x: number; y: number; q: number }[] = [];
  {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of sites) { x0 = Math.min(x0, s.x - s.r * 1.5); y0 = Math.min(y0, s.y - s.r * 1.5); x1 = Math.max(x1, s.x + s.r * 1.5); y1 = Math.max(y1, s.y + s.r * 1.5); }
    const kept = new Near(APART), grid = APART * 0.62;
    const jitter = waves(more(seed, 22), 1), jitter2 = waves(more(seed, 23), 1);
    const points: { x: number; y: number; q: number }[] = [];
    for (let y = y0, j = 0; y < y1; y += grid, j += 1) for (let x = x0, i = 0; x < x1; x += grid, i += 1) {
      const px = x + jitter(i, j) * grid * 0.5, py = y + jitter2(i, j) * grid * 0.5, q = land.of(px, py);
      if (q < 0 || markets.some((m) => toMarket(m, px, py) < 20)) continue;
      let clear = true;
      kept.each(px, py, APART * 0.8, (n) => { if (dist(px, py, points[n]!.x, points[n]!.y) < APART * 0.8) clear = false; });
      if (!clear) continue;
      kept.add(px, py, points.length);
      points.push({ x: px, y: py, q });
    }
    wants = points.filter((p) => nearest(p.x, p.y, KILL, () => true) < 0);
  }
  for (let turn = 0; turn < 400 && wants.length > 0; turn += 1) {
    const pull = new Map<number, [number, number]>();
    for (const w of wants) {
      const n = nearest(w.x, w.y, REACH, (k) => nodes[k]!.links.length < 4 && nodes[k]!.grown < 2 && (nodes[k]!.quarter === w.q || nodes[k]!.kind === 'street'));
      if (n < 0) continue;
      const o = nodes[n]!, d = Math.max(0.01, dist(w.x, w.y, o.x, o.y)), had = pull.get(n) ?? [0, 0];
      pull.set(n, [had[0] + (w.x - o.x) / d, had[1] + (w.y - o.y) / d]);
    }
    if (pull.size === 0) break;
    for (const [n, [vx, vy]] of pull) {
      const o = nodes[n]!;
      let ux = vx, uy = vy;
      /* A tip goes on nearly as it came; a side lane leaves at a good angle. */
      if (o.links.length === 1) { const p = nodes[o.links[0]!]!, l = Math.max(0.01, dist(o.x, o.y, p.x, p.y)); const s = Math.sqrt(vx * vx + vy * vy); ux += ((o.x - p.x) / l) * s * 1.4; uy += ((o.y - p.y) / l) * s * 1.4; }
      const l = Math.sqrt(ux * ux + uy * uy);
      o.grown += 1;
      if (l < 0.01) continue;
      const bendX = wave(o.x, o.y) * 0.22, x = o.x + ((ux / l) - (uy / l) * bendX) * STEP, y = o.y + ((uy / l) + (ux / l) * bendX) * STEP;
      if (markets.some((m) => inside(m.ring, x, y)) || land.of(x, y) < 0) continue;
      let close = false;
      near.each(x, y, STEP * 0.8, (k) => { if (k !== n && dist(x, y, nodes[k]!.x, nodes[k]!.y) < STEP * 0.75) close = true; });
      if (!close) put(x, y, 'lane', n);
    }
    wants = wants.filter((w) => nearest(w.x, w.y, KILL, () => true) < 0);
  }

  /* Some ends meet another lane: blocks with a way round, not only dead ends. */
  const ends = nodes.map((_, k) => k).filter((k) => nodes[k]!.links.length === 1);
  for (const k of ends) {
    const o = nodes[k]!, p = nodes[o.links[0]!]!;
    const before = new Set<number>([k]);
    let wave_ = [k];
    for (let s = 0; s < 14; s += 1) { const next: number[] = []; for (const n of wave_) for (const m of nodes[n]!.links) if (!before.has(m)) { before.add(m); next.push(m); } wave_ = next; }
    let best = -1, least = 78;
    near.each(o.x, o.y, 78, (n) => {
      if (before.has(n)) return;
      const c = nodes[n]!, d = dist(o.x, o.y, c.x, c.y);
      if (d < 8 || d >= least || ((c.x - o.x) * (o.x - p.x) + (c.y - o.y) * (o.y - p.y)) / (d * STEP) < 0.15) return;
      least = d; best = n;
    });
    if (best < 0) continue;
    const c = nodes[best]!;
    const mx = (o.x + c.x) / 2, my = (o.y + c.y) / 2;
    if (markets.some((m) => toMarket(m, mx, my) < 6)) continue;
    walk(k, c.x, c.y, best, 'lane', (more(seed, 500 + k) - 0.5) * 0.3);
  }
  return { nodes, roads };
}

/** The lanes as lines from fork to fork, with the corners taken off. */
function chains(net: Net, across: ReadonlyMap<string, number>): { lanes: Lane[]; ends: [number, number][] } {
  const { nodes } = net, done = new Set<number>(), lanes: Lane[] = [], ends: [number, number][] = [];
  const key = (a: number, b: number): number => (a < b ? a * 100003 + b : b * 100003 + a);
  const kindOf = (a: number, b: number): LaneKind => { const x = nodes[a]!.kind, y = nodes[b]!.kind; return x === 'street' && y === 'street' ? 'street' : x === 'road' || y === 'road' ? 'road' : 'lane'; };
  nodes.forEach((n, k) => {
    if (n.links.length === 2 && kindOf(k, n.links[0]!) === kindOf(k, n.links[1]!)) return;
    for (const first of n.links) {
      if (done.has(key(k, first))) continue;
      const path = [k];
      let before = k, now = first;
      const kind = kindOf(k, first);
      for (;;) {
        done.add(key(before, now)); path.push(now);
        const o = nodes[now]!;
        if (o.links.length !== 2) break;
        const next = o.links[0] === before ? o.links[1]! : o.links[0]!;
        if (next === k || done.has(key(now, next)) || kindOf(now, next) !== kind) break;
        before = now; now = next;
      }
      let line = path.map((p) => [nodes[p]!.x, nodes[p]!.y] as const);
      for (let s = 0; s < 2 && line.length > 2; s += 1) {
        const out: (readonly [number, number])[] = [line[0]!];
        for (let i = 1; i + 1 < line.length; i += 1) { const [ax, ay] = line[i - 1]!, [bx, by] = line[i]!, [cx, cy] = line[i + 1]!; out.push([(ax + 2 * bx + cx) / 4, (ay + 2 * by + cy) / 4]); }
        out.push(line[line.length - 1]!);
        line = out;
      }
      const between = [...new Set(path.map((p) => nodes[p]!.quarter).filter((q) => q >= 0))].sort((a, b) => a - b);
      let needs = 0;
      if (kind === 'road') for (const [pair, count] of across) { const [a, b] = pair.split('|').map(Number); if (between.includes(a!) || between.includes(b!)) needs = Math.max(needs, net.roads.some((r) => r.a === a && r.b === b) ? count : 0); }
      lanes.push({ kind, half: kind === 'road' ? Math.min(7.5, 4.2 + 0.5 * needs) : kind === 'street' ? STREET : LANE, line, needs, between });
      ends.push([k, now]);
    }
  });
  return { lanes, ends };
}

/* -- Plots --------------------------------------------------------------------------------------------------------------------- */

interface Spot { readonly quarter: number; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly w: number; readonly d: number; readonly far: number; readonly lane: number; /** Beside another quarter: built on first, so that quarters meet. */ readonly edge: boolean }

const cornersOf = (p: { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly w: number; readonly d: number }, less = 0): (readonly [number, number])[] => {
  const a = p.w / 2 - less, b = p.d / 2 - less, sx = -p.dy, sy = p.dx;
  return [[p.x + sx * a + p.dx * b, p.y + sy * a + p.dy * b], [p.x - sx * a + p.dx * b, p.y - sy * a + p.dy * b], [p.x - sx * a - p.dx * b, p.y - sy * a - p.dy * b], [p.x + sx * a - p.dx * b, p.y + sy * a - p.dy * b]];
};
function overlap(a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[]): boolean {
  for (const [p, q] of [[a, b], [b, a]] as const) for (let i = 0; i < 2; i += 1) {
    const ux = p[i + 1]![0] - p[i]![0], uy = p[i + 1]![1] - p[i]![1];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of p) { const v = x * ux + y * uy; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const [x, y] of q) { const v = x * ux + y * uy; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}

function plotsOf(net: Net, lanes: readonly Lane[], ends: readonly (readonly [number, number])[], land: Land, markets: readonly Market[], sites: readonly Site[], seed: number): Spot[] {
  /* Ways from the markets. */
  const { nodes } = net, far = new Float64Array(nodes.length).fill(Infinity), queue: number[] = [];
  nodes.forEach((n, k) => { if (markets.some((m) => m.ring.some(([x, y]) => x === n.x && y === n.y))) { far[k] = 0; queue.push(k); } });
  for (let q = 0; q < queue.length; q += 1) { const k = queue[q]!; for (const m of nodes[k]!.links) { const d = far[k]! + dist(nodes[k]!.x, nodes[k]!.y, nodes[m]!.x, nodes[m]!.y); if (d < far[m]! - 0.01) { far[m] = d; queue.push(m); } } }
  const pieces = new Near(40), segs: { a: readonly [number, number]; b: readonly [number, number]; half: number }[] = [];
  lanes.forEach((l) => { for (let i = 1; i < l.line.length; i += 1) { const a = l.line[i - 1]!, b = l.line[i]!; pieces.add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, segs.length); segs.push({ a, b, half: l.half }); } });
  const order = lanes.map((_, i) => i).sort((a, b) => Math.min(far[ends[a]![0]]!, far[ends[a]![1]]!) - Math.min(far[ends[b]![0]]!, far[ends[b]![1]]!) || a - b);
  const out: Spot[] = [], rings: (readonly (readonly [number, number])[])[] = [], taken = new Near(50);
  const place = (x: number, y: number, dx: number, dy: number, w: number, d: number, way: number, lane: number): boolean => {
    const p = { x, y, dx, dy, w, d }, ring = cornersOf(p, 0.35);
    const q = land.of(x, y);
    if (q < 0 && land.of(x + dx * d * 0.5, y + dy * d * 0.5) < 0) return false;
    if (land.inside(x, y) < 40 && ring.some(([a, b]) => land.inside(a, b) < 3)) return false;
    let clear = true;
    const own = Math.sqrt(w * w + d * d) / 2;
    taken.each(x, y, 50, (n) => { if (!clear) return; const o = out[n]!; if (dist(x, y, o.x, o.y) < own + Math.sqrt(o.w * o.w + o.d * o.d) / 2 && overlap(ring, rings[n]!)) clear = false; });
    if (!clear || markets.some((m) => dist(x, y, m.x, m.y) < m.r * 1.4 + 26 && (overlap(ring, m.ring.slice(0, 4)) || cornersOf(p, -0.4).some(([a, b]) => inside(m.ring, a, b)) || m.ring.some(([a, b]) => overlap(ring, [[a - 1, b - 1], [a + 1, b - 1], [a + 1, b + 1], [a - 1, b + 1]]))))) return false;
    pieces.each(x, y, 42, (n) => {
      if (!clear) return;
      const s = segs[n]!, l = Math.max(0.01, dist(s.a[0], s.a[1], s.b[0], s.b[1]));
      if (dist(x, y, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2) > own + l / 2 + s.half + 1) return;
      const nx = (-(s.b[1] - s.a[1]) / l) * s.half, ny = ((s.b[0] - s.a[0]) / l) * s.half;
      if (overlap(ring, [[s.a[0] + nx, s.a[1] + ny], [s.b[0] + nx, s.b[1] + ny], [s.b[0] - nx, s.b[1] - ny], [s.a[0] - nx, s.a[1] - ny]])) clear = false;
    });
    if (!clear) return false;
    taken.add(x, y, out.length); rings.push(ring);
    out.push({ quarter: q >= 0 ? q : land.of(x + dx * d * 0.5, y + dy * d * 0.5), x, y, dx, dy, w, d, far: way, lane, edge: [[45, 0], [-45, 0], [0, 45], [0, -45], [32, 32], [-32, 32], [32, -32], [-32, -32]].some(([a, b]) => { const o = land.of(x + a!, y + b!); return o >= 0 && o !== q; }) });
    return true;
  };
  for (const i of order) {
    const lane = lanes[i]!, line = lane.line;
    const along: number[] = [0];
    for (let k = 1; k < line.length; k += 1) along.push(along[k - 1]! + dist(line[k - 1]![0], line[k - 1]![1], line[k]![0], line[k]![1]));
    const total = along[along.length - 1]!;
    const at = (s: number): readonly [number, number] => { let k = 1; while (k + 1 < line.length && along[k]! < s) k += 1; const u = (s - along[k - 1]!) / Math.max(0.01, along[k]! - along[k - 1]!); return [line[k - 1]![0] + (line[k]![0] - line[k - 1]![0]) * u, line[k - 1]![1] + (line[k]![1] - line[k - 1]![1]) * u]; };
    const [na, nb] = ends[i]!;
    for (const side of [1, -1]) {
      let s = 1, n = 0;
      while (s < total - 12) {
        const luck = (k: number): number => more(seed, 7000 + i * 97 + n * 7 + k + (side === 1 ? 0 : 50000));
        const way = Math.min(far[na]! + s, far[nb]! + total - s);
        const q = nodes[na]!.quarter >= 0 ? nodes[na]!.quarter : 0, loose = Math.min(1, way / Math.max(60, sites[q]!.r));
        const w = PLOT.wide[0] + (PLOT.wide[1] - PLOT.wide[0]) * luck(1), d = PLOT.deep[0] + (PLOT.deep[1] - PLOT.deep[0]) * luck(2);
        n += 1;
        let placed = false;
        /* A gap between two houses takes a narrow or a shallow one. */
        for (const [narrow, short] of [[w, d], [PLOT.wide[0], d], [PLOT.wide[0], 20], [16, 20]] as const) {
          if (s + narrow > total + 6) continue;
          const [ax, ay] = at(s), [bx, by] = at(Math.min(total, s + narrow)), l = Math.max(0.01, dist(ax, ay, bx, by));
          const nx = (-(by - ay) / l) * side, ny = ((bx - ax) / l) * side, back = lane.half + 0.8 + loose * luck(3) * 3 + short / 2;
          if (!place((ax + bx) / 2 + nx * back, (ay + by) / 2 + ny * back, -nx, -ny, narrow, short, way + narrow / 2, i)) continue;
          s += narrow + 0.3 + loose * loose * luck(4) * 6;
          placed = true;
          break;
        }
        if (!placed) s += 1;
      }
    }
  }
  /* Around a market the houses look at it. */
  markets.forEach((m, q) => {
    m.ring.forEach(([ax, ay], k) => {
      const [bx, by] = m.ring[(k + 1) % m.ring.length]!, l = dist(ax, ay, bx, by), out_ = ((ax + bx) / 2 - m.x) * -(by - ay) + ((ay + by) / 2 - m.y) * (bx - ax) > 0 ? 1 : -1;
      const nx = (-(by - ay) / l) * out_, ny = ((bx - ax) / l) * out_;
      for (let s = 0, n = 0; s < l - 12 && n < 20; n += 1) {
        const w = PLOT.wide[0] + 6 * more(seed, 900 + q * 40 + k * 7 + n), t = (s + w / 2) / l, d = PLOT.deep[0] + 3;
        if (place(ax + (bx - ax) * t + nx * (d / 2 + 2.5), ay + (by - ay) * t + ny * (d / 2 + 2.5), -nx, -ny, w, d, 4, -1)) s += w + 0.3; else s += 5;
      }
    });
  });
  return out;
}

/* -- Towers on plots -------------------------------------------------------------------------------------------------------------- */

function assign(quarters: readonly TownQuarter[], spots: readonly Spot[], held: ReadonlyMap<string, number>): Map<string, number> {
  const at = new Map<string, number>(), free = spots.map(() => true), fixed = new Set<string>();
  const known = new Map(quarters.flatMap((q, i) => q.towers.map((t) => [t.id, { t, q: i }] as const)));
  for (const [id, n] of held) if (known.has(id) && free[n] === true) { at.set(id, n); free[n] = false; fixed.add(id); }
  const mine = quarters.map((_, q) => spots.map((_s, i) => i).filter((i) => spots[i]!.quarter === q).sort((a, b) => spots[a]!.far - spots[b]!.far || a - b));
  const gap = (a: Spot, b: Spot): number => dist(a.x, a.y, b.x, b.y);
  /* Gardens, spread over the quarter; few at the market. */
  const garden = new Set<number>();
  if (held.size === 0) mine.forEach((list, q) => {
    const spare = list.length - quarters[q]!.towers.length;
    if (spare <= 0) return;
    const pool = list.slice(Math.min(list.length - spare, Math.floor(list.length * 0.18)));
    const inner = spare;
    /* The furthest from every garden so far, so they lie apart. */
    for (let k = 0; k < inner; k += 1) {
      let best = -1, most = -1;
      for (const i of pool) { if (garden.has(i)) continue; let d = 60 + 60 * more(chance(quarters[q]!.id), i) - (spots[i]!.edge ? 70 : 0); for (const g of garden) d = Math.min(d, gap(spots[i]!, spots[g]!)); if (d > most) { most = d; best = i; } }
      if (best >= 0) garden.add(best);
    }
  });
  const users = new Map<string, string[]>();
  for (const { t } of known.values()) for (const n of t.needs) if (known.has(n)) { const l = users.get(n); if (l === undefined) users.set(n, [t.id]); else l.push(t.id); }
  const cost = (id: string, i: number, all: boolean): number => {
    const { t, q } = known.get(id)!, s = spots[i]!;
    let sum = s.far * (t.needs.length === 0 ? 0.5 : 0.22) * (1 + Math.min(4, t.above) * 0.12);
    for (const n of t.needs) { const p = at.get(n); if (p !== undefined) sum += gap(s, spots[p]!) * (known.get(n)!.q === q ? 1 : 0.7); }
    if (all) for (const u of users.get(id) ?? []) { const p = at.get(u); if (p !== undefined) sum += gap(s, spots[p]!) * (known.get(u)!.q === q ? 1 : 0.7); }
    return sum;
  };
  const order = [...known.values()].filter(({ t }) => !at.has(t.id)).sort((a, b) => a.t.height - b.t.height || b.t.above - a.t.above || (a.t.id < b.t.id ? -1 : 1));
  for (const { t, q } of order) {
    let best = -1, least = Infinity;
    for (const open of [false, true]) {
      for (const i of mine[q]!) { if (!free[i] || (!open && garden.has(i))) continue; const c = cost(t.id, i, false); if (c < least) { least = c; best = i; } }
      if (best >= 0) break;
    }
    if (best < 0) continue;
    at.set(t.id, best); free[best] = false;
  }
  /* A short settling: two towers change places, or one takes an empty plot, when it brings them nearer to what they need. */
  const owner = new Map([...at].map(([id, i]) => [i, id]));
  for (let turn = 0; turn < 3; turn += 1) for (const { t, q } of order) {
    const here = at.get(t.id);
    if (here === undefined) continue;
    let now = cost(t.id, here, true), spot = here;
    for (const i of mine[q]!) {
      if (i === spot || garden.has(i)) continue;
      const other = owner.get(i);
      if (other !== undefined && fixed.has(other)) continue;
      if (other === undefined && !free[i]) continue;
      const had = other === undefined ? 0 : cost(other, i, true);
      at.set(t.id, i); if (other !== undefined) at.set(other, spot);
      const then = cost(t.id, i, true), his = other === undefined ? 0 : cost(other, spot, true);
      if (then + his < now + had - 0.5) {
        if (other === undefined) { owner.delete(spot); free[spot] = true; free[i] = false; } else owner.set(spot, other);
        owner.set(i, t.id); spot = i; now = then;
      } else { at.set(t.id, spot); if (other !== undefined) at.set(other, i); }
    }
  }
  return at;
}

/* -- All of it ---------------------------------------------------------------------------------------------------------------------- */

/** How many towers need each other across each border: `a|b` with a < b. */
export function needsAcross(quarters: readonly TownQuarter[]): Map<string, number> {
  const of = new Map(quarters.flatMap((q, i) => q.towers.map((t) => [t.id, i] as const))), out = new Map<string, number>();
  quarters.forEach((q, i) => { for (const t of q.towers) for (const n of new Set(t.needs)) { const j = of.get(n); if (j !== undefined && j !== i) { const k = i < j ? `${i}|${j}` : `${j}|${i}`; out.set(k, (out.get(k) ?? 0) + 1); } } });
  return out;
}

/** `variant`: another arrangement of the same town, for whoever lays it anew and likes the first one less. */
export function layTown(quarters: readonly TownQuarter[], variant = 0, cell: Cell | null = null): TownPlan {
  const border = borderOf(cell), other = variant === 0 ? '' : `#${variant}`, seed = chance(quarters.map((q) => q.id).join(',') + other), across = needsAcross(quarters);
  let grow = quarters.map(() => 1);
  let sites: Site[] = [], markets: Market[] = [], spots: Spot[] = [], lanes: Lane[] = [];
  let best: { sites: Site[]; markets: Market[]; spots: Spot[]; lanes: Lane[]; off: number } | null = null;
  /* As much land as there are plots to lay: a few rounds until every quarter has room, and not too much of it. */
  for (let turn = 0; turn < 7; turn += 1) {
    sites = settle(quarters, grow);
    const land = landOf(sites, seed, border);
    markets = sites.map((s) => marketOf(s, land, chance(s.id + other)));
    const net = lanesOf(sites, land, markets, across, seed), made = chains(net, across);
    lanes = made.lanes;
    spots = plotsOf(net, lanes, made.ends, land, markets, sites, seed);
    const count = quarters.map((_, q) => spots.filter((s) => s.quarter === q).length);
    let off = 0;
    grow = grow.map((g, q) => {
      const want = plotsFor(quarters[q]!.towers.length), have = Math.max(1, count[q]!);
      off += have < quarters[q]!.towers.length ? 1000 : have < want ? (want - have) / want * 10 : Math.max(0, have / want - 1.08);
      return g * Math.min(1.5, Math.max(0.8, 1 + (Math.sqrt((want * 1.05) / have) - 1) * 0.85));
    });
    if (best === null || off < best.off) best = { sites, markets, spots, lanes, off };
    if (off < 0.05 * quarters.length) break;
  }
  ({ sites, markets, spots, lanes } = best!);
  /* Land nobody will need soon stays meadow: the plots furthest out go, never those at a border; then lanes that lead to nothing. */
  const keep = new Set<number>();
  quarters.forEach((q, i) => {
    const list = spots.map((_, k) => k).filter((k) => spots[k]!.quarter === i).sort((a, b) => spots[a]!.far - (spots[a]!.edge ? 400 : 0) - spots[b]!.far + (spots[b]!.edge ? 400 : 0) || a - b);
    for (const k of list.slice(0, plotsFor(q.towers.length))) keep.add(k);
  });
  const used = new Set([...keep].map((k) => spots[k]!.lane));
  const tip = (p: readonly [number, number], own: Lane): boolean => !lanes.some((l) => l !== own && [l.line[0]!, l.line[l.line.length - 1]!].some(([x, y]) => x === p[0] && y === p[1]));
  let gone = new Set(lanes.filter((l, i) => l.kind !== 'road' && !used.has(i) && (tip(l.line[0]!, l) || tip(l.line[l.line.length - 1]!, l))));
  while (gone.size > 0) { const served = lanes.map((_, i) => used.has(i)); const next = lanes.filter((l) => !gone.has(l)); const was = lanes; lanes = next; const serves = new Set(was.filter((_, i) => served[i])); used.clear(); lanes.forEach((l, i) => { if (serves.has(l)) used.add(i); }); gone = new Set(lanes.filter((l, i) => l.kind !== 'road' && !used.has(i) && (tip(l.line[0]!, l) || tip(l.line[l.line.length - 1]!, l)))); }
  spots = spots.filter((_, k) => keep.has(k));
  const at = assign(quarters, spots, new Map());
  /* Where a quarter between others has too little ground, the last ones live next door: in the nearest garden of the city. */
  const taken = new Set(at.values());
  quarters.forEach((q, i) => { for (const t of q.towers) {
    if (at.has(t.id)) continue;
    let near = -1, least = Infinity; spots.forEach((s, k) => { const d = dist(s.x, s.y, markets[i]!.x, markets[i]!.y); if (d < least && !taken.has(k)) { least = d; near = k; } });
    if (near >= 0) { at.set(t.id, near); taken.add(near); }
  } });
  return finish(quarters, sites, markets, spots, lanes, at, cell !== null);
}

/** More towers in a town that stands: they go into the gardens, nobody moves. A tower for which no garden is left gets no place here (`kept.ts` lays a suburb). */
export function addTowers(plan: TownPlan, quarters: readonly TownQuarter[]): TownPlan {
  const spots = plan.plots.map((p) => ({ ...p, lane: -1, edge: false }));
  const at = assign(quarters, spots, plan.at);
  return { ...plan, at, plots: withTowers(plan.plots, at).map((p, i) => (plan.plots[i]!.kind === undefined || p.tower !== plan.plots[i]!.tower ? p : { ...p, kind: plan.plots[i]!.kind })) };
}

const withTowers = (plots: readonly Omit<Plot, 'tower'>[], at: ReadonlyMap<string, number>): Plot[] => {
  const who = new Map([...at].map(([id, i]) => [i, id]));
  return plots.map(({ quarter, x, y, dx, dy, w, d, far }, i) => ({ quarter, x, y, dx, dy, w, d, far, tower: who.get(i) ?? null }));
};

function finish(quarters: readonly TownQuarter[], sites: readonly Site[], markets: readonly Market[], spots: readonly Spot[], lanes: readonly Lane[], at: ReadonlyMap<string, number>, settled: boolean): TownPlan {
  const plots = withTowers(spots.map((s) => ({ ...s, x: round(s.x), y: round(s.y), w: round(s.w), d: round(s.d), dx: Math.round(s.dx * 1000) / 1000, dy: Math.round(s.dy * 1000) / 1000, far: Math.round(s.far) })), at);
  const points = [...plots.map((p) => [p.x, p.y] as const), ...markets.map((m) => [m.x, m.y] as const)];
  /* With its borders drawn a city stands where it stands; without, its middle is the middle of what is built. */
  const cx = settled ? 0 : points.reduce((a, p) => a + p[0], 0) / Math.max(1, points.length), cy = settled ? 0 : points.reduce((a, p) => a + p[1], 0) / Math.max(1, points.length);
  return {
    quarters: quarters.map((q, i) => ({ id: q.id, x: sites[i]!.x, y: sites[i]!.y, r: sites[i]!.r, market: markets[i]!, high: q.towers.reduce((a, t) => a + t.height, 0) / Math.max(1, q.towers.length) })),
    plots, lanes: lanes.map((l) => ({ ...l, line: l.line.map(([x, y]) => [round(x), round(y)] as const) })), at,
    x: cx, y: cy, r: Math.max(60, ...points.map((p) => dist(cx, cy, p[0], p[1]))) + 24
  };
}

export const plotCorners = cornersOf;
export const marketHas = (m: Market, x: number, y: number): boolean => inside(m.ring, x, y);
export const marketFar = toMarket;
