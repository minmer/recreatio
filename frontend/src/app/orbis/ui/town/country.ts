/**
 * ORBIS TOWN — THE LAND OF THE WHOLE WORLD (pure): coasts round the cities, mountains on the borders between lands, brooks from the mountains to the sea,
 * roads through the passes. Formed after the earlier world like the land of one town (`land.ts`), but as a FUNCTION of the place: height, coast, wood and
 * colour can be asked for at any point and however finely, so the picture takes only what is in sight, coarser further away, and pieces always meet.
 *
 * Nothing here waits for the houses of a city: the ground it will stand on is known beforehand (`City.r`) and flat enough.
 */

import { chance, more } from '../../place/shapes';
import { holdOf, type City, TownWorld } from './cities';
import { bentAt, waves } from './plan';

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** What the ground is like at a point. */
export interface Here { h: number; /** How far inside the coast; negative: out in the water. */ shore: number; /** How deep in a wood, 0 to 1. */ wood: number; /** To the nearest city (negative: on its ground), and which. */ town: number; city: number; road: number }
export interface Brook { readonly line: readonly (readonly [x: number, y: number, h: number])[]; readonly half: number }
export interface Way { readonly line: readonly (readonly [number, number])[]; readonly half: number; readonly needs: number; readonly a: number; readonly b: number }
export interface Bridge { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly z: number; readonly long: number; readonly half: number }
/** Asks for points in one piece of land; what lies near it has been looked up once. */
export type Ask = (x: number, y: number, out: Here) => Here;
export interface Country {
  near(x0: number, y0: number, x1: number, y1: number): Ask;
  /** One point at a time. */
  readonly at: (x: number, y: number) => number;
  readonly brooks: readonly Brook[]; readonly ways: readonly Way[]; readonly bridges: readonly Bridge[];
  readonly ground: TownWorld;
}
export const here = (): Here => ({ h: 0, shore: 0, wood: 0, town: 0, city: -1, road: 1e6 });

const SIGHT = 2600, CELL = 160;

/** Pieces of lines in squares: how far is the nearest one, and how high does it lie. */
class Lines {
  private readonly cells = new Map<number, number[]>();
  private readonly s: number[] = [];
  constructor(private readonly reach: number) {}
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const n = this.s.length / 6, r = this.reach; this.s.push(ax, ay, az, bx, by, bz);
    for (let i = Math.floor((Math.min(ax, bx) - r) / CELL); i <= Math.floor((Math.max(ax, bx) + r) / CELL); i += 1) for (let j = Math.floor((Math.min(ay, by) - r) / CELL); j <= Math.floor((Math.max(ay, by) + r) / CELL); j += 1) { const k = (i + 50_000) * 100_003 + j + 50_000, l = this.cells.get(k); if (l === undefined) this.cells.set(k, [n]); else l.push(n); }
  }
  height = 0;
  far(x: number, y: number): number {
    const list = this.cells.get((Math.floor(x / CELL) + 50_000) * 100_003 + Math.floor(y / CELL) + 50_000); if (list === undefined) return 1e6;
    let best = 1e12; const s = this.s;
    for (const n of list) {
      const k = n * 6, ax = s[k]!, ay = s[k + 1]!, vx = s[k + 3]! - ax, vy = s[k + 4]! - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / Math.max(1e-6, vx * vx + vy * vy)), dx = x - ax - vx * t, dy = y - ay - vy * t, d = dx * dx + dy * dy;
      if (d < best) { best = d; this.height = s[k + 2]! + (s[k + 5]! - s[k + 2]!) * t; }
    }
    return Math.sqrt(best);
  }
}

/** Two cities with a border between them. */
export const touch = (a: City, b: City): boolean => len(a.x - b.x, a.y - b.y) < holdOf(a.body) + holdOf(b.body) + 20;

export function countryOf(world: TownWorld): Country {
  const { cities } = world, seed = chance(`country:${cities.length === 0 ? '' : cities[0]!.top}`), w = (k: number, size: number) => waves(more(seed, k), size);
  const warpX = w(1, 420), warpY = w(2, 420), warp2 = w(3, 150), coast = w(4, 900), coast2 = w(5, 310), coast3 = w(6, 92), coast4 = w(7, 31), pass = w(8, 760), wild = w(9, 1250), foldA = w(10, 430), foldB = w(11, 190), foldC = w(12, 74), fine = w(13, 27), big = w(14, 330), mid = w(15, 150), small = w(16, 62), steep = w(17, 380), grove = w(18, 260), grove2 = w(19, 74), wide = world.r, isle = w(20, Math.max(380, wide * 0.3)), shoreX = w(22, Math.max(620, wide * 0.55)), shoreY = w(23, Math.max(620, wide * 0.55)), bay = w(25, Math.max(700, wide * 0.8)), bay2 = w(26, Math.max(420, wide * 0.3)), far = 130 + wide * 0.09, moor = w(21, 1900);
  const most = Math.max(1, ...cities.map((c) => c.high)), tilt = cities.map((c) => { const k = chance(`${c.id}/`), a = k * 2 - 1, b = Math.sqrt(Math.max(0, 1 - a * a)) * (more(k, 1) < 0.35 ? -1 : 1); return [a, b] as const; });
  const parents = cities.map((c) => c.parent ?? c.id);
  const lands = world.around.filter((a) => a.depth === 0).map((a) => ({ x: a.x, y: a.y, r: a.r * 0.7 }));

  /* -- Cities in squares --------------------------------------------------------------------------------------------- */
  const S = 2000, squares = new Map<number, number[]>();
  for (const c of cities) { const k = (Math.floor(c.x / S) + 5000) * 10_007 + Math.floor(c.y / S) + 5000, l = squares.get(k); if (l === undefined) squares.set(k, [c.n]); else l.push(c.n); }
  const big_ = Math.max(1, ...cities.map((c) => c.r));
  const around = (x0: number, y0: number, x1: number, y1: number): City[] => {
    const r = SIGHT + big_, out: City[] = [], i0 = Math.floor((x0 - r) / S), i1 = Math.floor((x1 + r) / S), j0 = Math.floor((y0 - r) / S), j1 = Math.floor((y1 + r) / S);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > squares.size) return [...cities];
    for (let i = i0; i <= i1; i += 1) for (let j = j0; j <= j1; j += 1) for (const n of squares.get((i + 5000) * 10_007 + j + 5000) ?? []) out.push(cities[n]!);
    return out;
  };

  const roads = new Lines(300), water = new Lines(72);
  let wet = false;

  const reachOfLand = (c: City): number => 190 + 0.3 * c.r + wide * 0.03;
  const near = (x0: number, y0: number, x1: number, y1: number): Ask => {
    const list = around(x0, y0, x1, y1), n = list.length, d = new Float64Array(n);
    /* The coast looks further: else an island would end at the edge of a piece, behind which another city is seen. */
    const shores = cities.filter((c) => { const r = reachOfLand(c), m = c.r + r * 1.42 + wide * 0.75 + far * 1.5 + 1900; return len(Math.max(x0 - c.x, 0, c.x - x1), Math.max(y0 - c.y, 0, c.y - y1)) < m; });
    return (x, y, out) => {
      const ax = warpX(x, y) * 80 + warp2(x, y) * 26, ay = warpY(x, y) * 80 + warp2(y, x) * 26;
      let a = -1, d1 = SIGHT, lift = 0, sum = 1e-4, s = -1e6, lean = 0, bx = x + ax, by = y + ay;
      const cx = bx + shoreX(x, y) * far, cy = by + shoreY(x, y) * far;
      for (let i = 0; i < n; i += 1) {
        const c = list[i]!, l = len(c.x - x, c.y - y), soft = Math.min(1, Math.max(0, (l - c.r) / 160)), v = soft === 0 ? l - c.r : (l + (len(c.x - bx, c.y - by) - l) * soft) - c.r; d[i] = v;
        if (v < d1) { d1 = v; a = i; }
        const t = Math.max(0, v), k = 1 - Math.min(1, t / SIGHT); if (k > 0) { const g = (k * k * k) / (1 + (t * t) / 32_000); sum += g; lift += g * (10 + 52 * (c.high / most)); }
        if (v < 260) lean += (((x - c.x) * tilt[c.n]![0] + (y - c.y) * tilt[c.n]![1]) / c.r) * 11 * (1 - smooth(0, 260, v));
      }
      /* The land round a city, on one side more than on the other; where two meet they flow together. */
      for (const c of shores) { const reach = reachOfLand(c), own = reach - (len(c.x + tilt[c.n]![0] * reach * 0.42 - cx, c.y + tilt[c.n]![1] * reach * 0.42 - cy) - c.r), K = 420, o = Math.max(0, K - Math.abs(own - s)); s = Math.max(own, s) + (o * o) / (4 * K); }
      let other = SIGHT, next = SIGHT;
      if (a >= 0) { const p = parents[list[a]!.n]; for (let i = 0; i < n; i += 1) { if (i === a) continue; const v = d[i]!; if (v < next) next = v; if (v < other && parents[list[i]!.n] !== p) other = v; } }
      for (const c of lands) s = Math.max(s, c.r - len(c.x - cx, c.y - cy));
      const road = roads.far(x, y);
      /* Bays and capes as large as the world allows, then smaller and smaller ones. */
      s += bay(x, y) * (70 + wide * 0.1) + bay2(x, y) * (70 + wide * 0.045) + coast(x, y) * 80 - 40 + coast2(x, y) * 70 + coast3(x, y) * 15 + coast4(x, y) * 4;
      if (road < 300) s = Math.max(s, 85 - road * 0.6 + coast2(x, y) * 14);
      s = Math.max(s, 46 - Math.max(0, d1) * 0.5);
      /* A few islands further out, large enough to be seen as such. */
      if (s < -60) { const o = Math.min((isle(x, y) - 0.6) * (200 + wide * 0.12) + coast2(x, y) * 42 + coast3(x, y) * 12, -120 - s * 0.7, (s + 500 + wide * 0.35) * 0.5); s = Math.max(s, o < 0 ? o * 3 : o); }
      out.shore = s; out.town = d1; out.city = a < 0 ? -1 : list[a]!.n; out.road = road;
      if (s <= 0) { out.h = Math.max(-26, s * 0.32); out.wood = 0; }
      else {
        /* Mountains where the lands of two parents meet, lower ones between neighbours, and in the wild. */
        const b1 = 1 - smooth(0.05, 0.62, (other - d1) / (other + d1 + 90)), b2 = 1 - smooth(0.05, 0.5, (next - d1) / (next + d1 + 90)), g1 = (other + d1) / 2, g2 = (next + d1) / 2;
        let high = Math.max(other >= SIGHT ? 0 : b1 * smooth(50, 330, d1) * (70 + 0.44 * Math.min(900, g1)), b2 * 0.75 * smooth(45, 260, d1) * smooth(-0.35, 0.45, pass(x, y)) * (70 + 0.34 * Math.min(700, g2)), smooth(150, 620, d1) * smooth(-0.3, 0.4, wild(x, y) + 0.5 * pass(x, y)) * 250);
        high *= smooth(25, 240, s) * (0.06 + 0.94 * smooth(24, 230, road));
        const bendX = 46 * mid(x, y), bendY = 46 * mid(y, x), fa = 1 - Math.abs(foldA(x + bendX, y + bendY)), fb = 1 - Math.abs(foldB(x + bendX * 0.6, y)), fc = 1 - Math.abs(foldC(x, y)), fd = 1 - Math.abs(small(x + 9 * fine(x, y), y)), crest = fa * fa * (0.35 + 0.65 * fa);
        const ridge = high * (0.1 + 0.78 * crest + (0.06 + 0.3 * crest) * fb * fb + (0.03 + 0.12 * crest) * fc * fc) + Math.min(1, high / 120) * (3 + 14 * crest) * fd;
        const outside = smooth(0, 190, d1), ground = lift / sum + lean + big(x, y) * 5 + outside * (big(x, y) * 13 + mid(x, y) * 9 * smooth(0, 90, road) + small(x, y) * 3 + 6) + ridge;
        const rock = smooth(0.05, 0.45, steep(x, y) * 0.85 + Math.min(0.5, high / 260) + 0.02), rise = smooth(0, 66, s) * (1 - rock) + smooth(-2, 15 + 4 * small(x, y), s) * rock;
        out.h = Math.max(3, ground) * rise + 0.6;
        out.wood = smooth(0.02, 0.3, grove(x, y) * 0.62 + grove2(x, y) * 0.3 + 0.26 * moor(x, y) + Math.min(0.3, high / 380) + 0.12) * smooth(18, 110, d1) * smooth(10, 34, s) * smooth(13, 40, road) * (1 - smooth(260, 420, out.h));
      }
      if (wet) {
        const f = water.far(x, y);
        if (f < 72) { const z = water.height, up = f < 7 ? z - 3.2 : z - 3.2 + (f - 7) * 0.42 + (f - 7) * (f - 7) * 0.012; if (s > -8 && up < out.h) out.h = up; out.wood *= smooth(12, 26, f); }
      }
      return out;
    };
  };

  /* -- Roads: through the country from edge to edge, bent, never through a third city ------------------------------------- */
  const ways: Way[] = [], sway = w(30, 340), sway2 = w(31, 120);
  /* Two cities that touch have a lane from one to the other even where nothing is needed: they are one town. */
  const tied = new Set(world.roads.map((r) => `${r.a}|${r.b}`)), all = [...world.roads]; for (const a of cities) for (const b of around(a.x, a.y, a.x, a.y)) if (b.n > a.n && !tied.has(`${a.n}|${b.n}`) && touch(a, b)) all.push({ a: a.n, b: b.n, needs: 0 });
  for (const r of all) {
    const a = cities[r.a]!, b = cities[r.b]!;
    if (touch(a, b)) {
      /* Over the border between them, where it crosses the straight way from middle to middle. */
      const d = Math.max(1, len(b.x - a.x, b.y - a.y)), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; let lo = 0, hi = d;
      for (let k = 0; k < 24; k += 1) { const t = (lo + hi) / 2, [x, y] = bentAt(a.x + ux * t, a.y + uy * t); if ((x - a.x) ** 2 + (y - a.y) ** 2 - a.body * a.body < (x - b.x) ** 2 + (y - b.y) ** 2 - b.body * b.body) lo = t; else hi = t; }
      const at = (t: number): readonly [number, number] => [a.x + ux * t, a.y + uy * t]; ways.push({ line: [at(lo - 6), at(lo + 6)], half: r.needs > 2 ? 5 : 3.6, needs: r.needs, a: r.a, b: r.b }); roads.add(...at(lo - 6), 0, ...at(lo + 6), 0); continue;
    }
    const l = Math.max(1, len(b.x - a.x, b.y - a.y)), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, k = (more(chance(`${a.id}>${b.id}`), 1) - 0.5) * 0.3;
    const n = Math.max(3, Math.round(l / 26)), line: [number, number][] = [];
    for (let i = 0; i <= n; i += 1) {
      const t = i / n, calm = 4 * t * (1 - t), free = Math.min(1, calm * 1.6), off = calm * k * l * 0.8 + (sway(a.x + ux * t * l, a.y + uy * t * l) * Math.min(90, l * 0.09) + sway2(a.x + ux * t * l, a.y + uy * t * l) * 16) * free;
      line.push([a.x + ux * t * l - uy * off, a.y + uy * t * l + ux * off]);
    }
    const others = around(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)).filter((c) => c !== a && c !== b && Math.abs((c.x - a.x) * -uy + (c.y - a.y) * ux) < c.r + 200);
    for (let turn = 0; turn < 12 && others.length > 0; turn += 1) for (const p of line.slice(1, -1)) for (const c of others) { const dx = p[0] - c.x, dy = p[1] - c.y, o = Math.max(1, len(dx, dy)), over = c.r + 45 - o; if (over > 0) { p[0] += (dx / o) * over * 0.5; p[1] += (dy / o) * over * 0.5; } }
    for (let turn = 0; turn < 4; turn += 1) for (let i = 1; i < line.length - 1; i += 1) { line[i]![0] = (line[i - 1]![0] + 2 * line[i]![0] + line[i + 1]![0]) / 4; line[i]![1] = (line[i - 1]![1] + 2 * line[i]![1] + line[i + 1]![1]) / 4; }
    /* Only outside the two cities; inside, the lanes of the city take over. */
    const open = line.filter(([x, y]) => len(x - a.x, y - a.y) > a.r * 0.9 && len(x - b.x, y - b.y) > b.r * 0.9); if (open.length < 2) continue;
    ways.push({ line: open, half: r.needs > 8 ? 6.5 : r.needs > 2 ? 5 : 3.6, needs: r.needs, a: r.a, b: r.b });
    for (let i = 1; i < open.length; i += 1) roads.add(open[i - 1]![0], open[i - 1]![1], 0, open[i]![0], open[i]![1], 0);
  }

  /* -- Brooks: from high ground between two cities down to the sea, past the cities, or into one that runs already ---------- */
  const brooks: Brook[] = [], from: [number, number, number][] = [];
  cities.forEach((c) => {
    const others = around(c.x, c.y, c.x, c.y).filter((o) => o.n !== c.n).map((o) => ({ o, d: len(o.x - c.x, o.y - c.y) })).sort((p, q) => p.d - q.d || p.o.n - q.o.n).slice(0, 3), k = chance(`${c.id}~brook`);
    const o = others[Math.floor(k * others.length)];
    if (o === undefined) from.push([c.x + tilt[c.n]![0] * (c.r + 170), c.y + tilt[c.n]![1] * (c.r + 170), k]);
    else if (o.o.n > c.n || k < 0.4) { const t = (c.r + (o.d - c.r - o.o.r) * 0.5) / o.d, off = (more(k, 2) - 0.5) * c.r * 1.6, ux = (o.o.x - c.x) / o.d, uy = (o.o.y - c.y) / o.d; from.push([c.x + ux * o.d * t - uy * off, c.y + uy * o.d * t + ux * off, k]); }
  });
  from.sort((p, q) => p[2] - q[2]);
  const wind = w(40, 260), A = here(), B = here(), C = here(), D = here();
  for (const [x0, y0, k] of from.slice(0, 90)) {
    let x = x0, y = y0, dx = 0, dy = 0, joined = -1, good = false; const way: [number, number, number][] = [], turnBy = k < 0.5 ? 1 : -1;
    for (let n = 0; n < 420; n += 1) {
      const ask = near(x, y, x, y); ask(x, y, A);
      if (A.town < 18) break;
      if (A.shore < -12) { way.push([x, y, -2.5]); good = way.length > 14; break; }
      way.push([x, y, A.h]);
      if (brooks.length > 0 && n > 5) { const f = water.far(x, y); if (f < 15) { joined = water.height; good = way.length > 9; break; } }
      ask(x + 46, y, B); ask(x, y + 46, C); ask(x - 46, y, D); const gx = B.h - D.h, sx = B.shore - D.shore, tx = B.town - D.town; ask(x, y - 46, D); const gy = C.h - D.h, sy = C.shore - D.shore, ty = C.town - D.town;
      const gl = Math.max(8, len(gx, gy)), sl = Math.max(1, len(sx, sy)), tl = Math.max(1, len(tx, ty)), push = A.town < 75 ? (75 - A.town) / 22 : 0, breeze = wind(x, y) * 0.55;
      let vx = -gx / gl * 0.7 - (sx / sl) * 0.75 + (tx / tl) * push + (-ty / tl) * push * 0.5 * turnBy, vy = -gy / gl * 0.7 - (sy / sl) * 0.75 + (ty / tl) * push + (tx / tl) * push * 0.5 * turnBy;
      vx += -vy * breeze; vy += vx * breeze; const vl = Math.max(0.01, len(vx, vy)); dx = dx * 0.74 + (vx / vl) * 0.26; dy = dy * 0.74 + (vy / vl) * 0.26; const dl = Math.max(0.01, len(dx, dy)); x += (dx / dl) * 13; y += (dy / dl) * 13; dx /= dl; dy /= dl;
    }
    if (!good) continue;
    let low = 1e6; const bed = way.map(([a, b, z]) => { low = Math.min(low, z - 3.5); return [a, b, Math.max(joined >= 0 ? joined : -2.5, low)] as [number, number, number]; });
    for (let turn = 0; turn < 3; turn += 1) for (let i = 1; i < bed.length - 1; i += 1) for (const j of [0, 1, 2] as const) bed[i]![j] = (bed[i - 1]![j] + bed[i]![j] * 2 + bed[i + 1]![j]) / 4;
    brooks.push({ line: bed, half: 15 });
    for (let i = 1; i < bed.length; i += 1) water.add(...bed[i - 1]!, ...bed[i]!);
  }
  wet = brooks.length > 0;

  const one = new Map<number, Ask>(), P = here();
  const at = (x: number, y: number): number => { const i = Math.floor(x / 512), j = Math.floor(y / 512), k = (i + 5000) * 10_007 + j + 5000; let ask = one.get(k); if (ask === undefined) { if (one.size > 400) one.clear(); one.set(k, ask = near(i * 512, j * 512, (i + 1) * 512, (j + 1) * 512)); } return ask(x, y, P).h; };

  /* -- Bridges where a road meets water --------------------------------------------------------------------------------------- */
  const bridges: Bridge[] = [];
  for (const r of ways) for (let i = 1, was = 1e6; i < r.line.length; i += 1) {
    const [px, py] = r.line[i - 1]!, [qx, qy] = r.line[i]!; let best = 1e6, bt = 0; for (let t = 0; t < 1; t += 0.1) { const f = water.far(px + (qx - px) * t, py + (qy - py) * t); if (f < best) { best = f; bt = t; } }
    if (best < 4 && was >= 4) { const l = Math.max(1, len(qx - px, qy - py)), dx = (qx - px) / l, dy = (qy - py) / l, x = px + (qx - px) * bt, y = py + (qy - py) * bt; bridges.push({ x, y, dx, dy, z: Math.max(at(x + dx * 24, y + dy * 24), at(x - dx * 24, y - dy * 24), water.height + 4) + 0.6, long: 27, half: r.half + 1 }); }
    was = best;
  }
  return { near, at, brooks, ways, bridges, ground: world };
}

/* -- Pieces of land ------------------------------------------------------------------------------------------------------------- */

/** Points along one side of a piece, and how many lie outside it on every side (for slopes and shade). */
export const SIDE = 33, PAD = 3;
export interface Piece {
  readonly x0: number; readonly y0: number; readonly size: number; readonly step: number;
  /** Per point: height, the height one step coarser, normal, coast, wood, shade, colour and how much of it. */
  readonly h: Float32Array; readonly coarse: Float32Array; readonly normal: Float32Array; readonly land: Float32Array; readonly tint: Float32Array; readonly town: Float32Array; readonly road: Float32Array; readonly bent: Float32Array;
  readonly wet: boolean; readonly dry: boolean; readonly low: number; readonly high: number;
}
export function pieceOf(country: Country, x0: number, y0: number, size: number, colours: readonly (readonly number[])[]): Piece {
  const step = size / (SIDE - 1), N = SIDE + 2 * PAD, ask = country.near(x0 - PAD * step, y0 - PAD * step, x0 + size + PAD * step, y0 + size + PAD * step), H = new Float32Array(N * N), p = here();
  const n = SIDE * SIDE, out = { h: new Float32Array(n), coarse: new Float32Array(n), normal: new Float32Array(n * 3), land: new Float32Array(n * 3), tint: new Float32Array(n * 4), town: new Float32Array(n), road: new Float32Array(n), bent: new Float32Array(n * 2) };
  let wet = false, dry = false, low = 1e6, high = -1e6;
  for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) {
    ask(x0 + (i - PAD) * step, y0 + (j - PAD) * step, p); H[j * N + i] = p.h;
    const a = i - PAD, b = j - PAD; if (a < 0 || b < 0 || a >= SIDE || b >= SIDE) continue;
    const k = b * SIDE + a; out.h[k] = p.h; out.land[k * 3] = p.shore; out.land[k * 3 + 1] = p.wood; out.town[k] = p.town; out.road[k] = p.road; const [ux, uy] = bentAt(x0 + a * step, y0 + b * step); out.bent[k * 2] = ux; out.bent[k * 2 + 1] = uy; low = Math.min(low, p.h); high = Math.max(high, p.h);
    if (p.shore < 60) wet = true; if (p.shore > -40) dry = true;
    const c = p.city < 0 ? undefined : colours[p.city], f = 1 - smooth(20, 420, p.town); if (c !== undefined) out.tint.set([c[0]!, c[1]!, c[2]!, f], k * 4);
  }
  for (let b = 0; b < SIDE; b += 1) for (let a = 0; a < SIDE; a += 1) {
    const k = b * SIDE + a, q = (b + PAD) * N + a + PAD, gx = (H[q + 1]! - H[q - 1]!) / (2 * step), gy = (H[q + N]! - H[q - N]!) / (2 * step), d = Math.sqrt(gx * gx + gy * gy + 1);
    out.normal.set([-gx / d, 1 / d, gy / d], k * 3);
    const mean = (H[q - 3]! + H[q + 3]! + H[q - 3 * N]! + H[q + 3 * N]! + H[q - 2]! + H[q + 2]! + H[q - 2 * N]! + H[q + 2 * N]!) / 8, v = (H[q]! - mean) / (4 * step);
    out.land[k * 3 + 2] = Math.min(1.25, Math.max(0.62, 1 + v * (v < 0 ? 0.55 : 0.4)));
    /* On the next coarser piece only every other point exists; its two triangles go from bottom right to top left. */
    const oa = a & 1, ob = b & 1; out.coarse[k] = oa === 0 && ob === 0 ? H[q]! : oa === 1 && ob === 0 ? (H[q - 1]! + H[q + 1]!) / 2 : oa === 0 ? (H[q - N]! + H[q + N]!) / 2 : (H[q + 1 - N]! + H[q - 1 + N]!) / 2;
  }
  return { x0, y0, size, step, ...out, wet, dry, low, high };
}

export interface Stem { readonly x: number; readonly y: number; readonly z: number; readonly size: number; /** 0 fir, 1 round, 2 poplar, 3 fruit tree, 4 bush. */ readonly kind: number; readonly lot: number; /** 0 to 1: the low ones stay when one sees it from further off. */ readonly rank: number }
const dice = (i: number, j: number, k: number): number => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** The trees of a piece; on a coarser one only those of low rank, always the same. */
export function stemsOf(piece: Piece, water: (x: number, y: number) => boolean): Stem[] {
  const keep = piece.size <= 300 ? 1 : piece.size <= 600 ? 0.42 : piece.size <= 1200 ? 0.13 : 0; if (keep === 0 || !piece.dry) return [];
  const out: Stem[] = [], G = 16, { step, x0, y0 } = piece;
  for (let j = Math.floor(y0 / G); j * G < y0 + piece.size; j += 1) for (let i = Math.floor(x0 / G); i * G < x0 + piece.size; i += 1) {
    const lot = dice(i, j, 1); const few = dice(i, j, 2); if (few > keep) continue;
    const x = (i + 0.15 + 0.7 * dice(i, j, 3)) * G, y = (j + 0.15 + 0.7 * dice(i, j, 4)) * G; if (x < x0 || y < y0 || x >= x0 + piece.size || y >= y0 + piece.size) continue;
    const fx = (x - x0) / step, fy = (y - y0) / step, a = Math.min(SIDE - 2, Math.floor(fx)), b = Math.min(SIDE - 2, Math.floor(fy)), u = fx - a, v = fy - b, k = b * SIDE + a;
    const of = (f: Float32Array, n: number, o: number): number => (f[k * n + o]! * (1 - u) + f[(k + 1) * n + o]! * u) * (1 - v) + (f[(k + SIDE) * n + o]! * (1 - u) + f[(k + SIDE + 1) * n + o]! * u) * v;
    const wood = of(piece.land, 3, 1), town = of(piece.town, 1, 0); if (of(piece.land, 3, 0) < 12 || town < 6 || of(piece.road, 1, 0) < 12) continue;
    if (lot > wood * 0.9 + 0.028) continue;
    if (piece.normal[k * 3 + 1]! < 0.72 || water(x, y)) continue;
    const q = piece.h[k]!, z = u + v <= 1 ? q + u * (piece.h[k + 1]! - q) + v * (piece.h[k + SIDE]! - q) : piece.h[k + SIDE + 1]! + (1 - u) * (piece.h[k + SIDE]! - piece.h[k + SIDE + 1]!) + (1 - v) * (piece.h[k + 1]! - piece.h[k + SIDE + 1]!);
    const g = dice(Math.floor(i / 5), Math.floor(j / 5), 5) * 0.45 + dice(i, j, 6) * 0.35 + Math.min(0.5, q / 260), low = wood < 0.05;
    out.push({ x, y, z, size: (low && lot < 0.016 ? 5 : 15 + 11 * dice(i, j, 7)), kind: low && lot < 0.016 ? 4 : g > 0.5 ? 0 : g > 0.24 ? 1 : 2, lot: dice(i, j, 8), rank: few });
  }
  return out;
}
/** Is there water within a few steps? */
export function wetNear(country: Country): (x: number, y: number) => boolean {
  const lines = new Lines(24); for (const b of country.brooks) for (let i = 1; i < b.line.length; i += 1) lines.add(...b.line[i - 1]!, ...b.line[i]!);
  return (x, y) => lines.far(x, y) < 17;
}
