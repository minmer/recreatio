/**
 * ORBIS TOWN — THE LAND ROUND THE TOWN (pure): a gentle slope under the houses, ridges behind, a brook beside, a coast with beach and cliffs in front.
 * Formed after the earlier world (`m3Relief`, `m3Terrain`): ridges from folded noise, a bank at the coast, flat ground under each house. New: the land is
 * made for the town, not the town for the land. The high side lies where the higher towers are.
 *
 * Only sums, products and roots, so the same town has the same land everywhere. `paint` draws what lies on the ground (lanes, paving, yards, shadows).
 */

import { chance, direction, more } from '../../place/shapes';
import { marketHas, plotCorners, waves, type TownPlan } from './plan';

export interface Tree { readonly x: number; readonly y: number; readonly size: number; /** 0 fir, 1 round, 2 poplar, 3 fruit tree, 4 bush. */ readonly kind: number; readonly lot: number }
export interface Brook { readonly line: readonly (readonly [x: number, y: number, h: number])[]; readonly half: number }
export interface Land {
  readonly n: number; readonly step: number; readonly x0: number; readonly y0: number;
  readonly h: Float32Array;
  /** How far inside the coast (negative: out in the water), and how deep in a wood (0 to 1). */
  readonly shore: Float32Array; readonly wood: Float32Array;
  readonly brook: Brook;
  readonly trees: readonly Tree[];
  /** Uphill. */
  readonly up: readonly [number, number];
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** The height between the points of the grid, on the same two triangles that are drawn. */
export function heightAt(land: Pick<Land, 'n' | 'step' | 'x0' | 'y0' | 'h'>, x: number, y: number): number {
  const { n, step, h } = land;
  const fx = Math.min(n - 1.001, Math.max(0, (x - land.x0) / step)), fy = Math.min(n - 1.001, Math.max(0, (y - land.y0) / step));
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * n + i;
  const a = h[k]!, b = h[k + 1]!, c = h[k + n]!, d = h[k + n + 1]!;
  return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
}

/** How far each point of the grid is from what is built. */
function farFrom(plan: TownPlan, n: number, step: number, x0: number, y0: number): Float32Array {
  const far = new Float32Array(n * n).fill(1e6);
  const put = (x: number, y: number, r: number): void => {
    for (let j = Math.max(0, Math.floor((y - r - y0) / step)); j <= Math.min(n - 1, Math.ceil((y + r - y0) / step)); j += 1) for (let i = Math.max(0, Math.floor((x - r - x0) / step)); i <= Math.min(n - 1, Math.ceil((x + r - x0) / step)); i += 1) {
      const d = Math.max(0, len(x0 + i * step - x, y0 + j * step - y) - r + step); if (d < far[j * n + i]!) far[j * n + i] = d;
    }
  };
  for (const p of plan.plots) put(p.x, p.y, 20);
  for (const q of plan.quarters) put(q.market.x, q.market.y, q.market.r);
  for (const l of plan.lanes) for (const [x, y] of l.line) put(x, y, l.half + step);
  const s = step, g = step * 1.41421;
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { const k = j * n + i; let d = far[k]!; if (i > 0) d = Math.min(d, far[k - 1]! + s); if (j > 0) { d = Math.min(d, far[k - n]! + s); if (i > 0) d = Math.min(d, far[k - n - 1]! + g); if (i < n - 1) d = Math.min(d, far[k - n + 1]! + g); } far[k] = d; }
  for (let j = n - 1; j >= 0; j -= 1) for (let i = n - 1; i >= 0; i -= 1) { const k = j * n + i; let d = far[k]!; if (i < n - 1) d = Math.min(d, far[k + 1]! + s); if (j < n - 1) { d = Math.min(d, far[k + n]! + s); if (i < n - 1) d = Math.min(d, far[k + n + 1]! + g); if (i > 0) d = Math.min(d, far[k + n - 1]! + g); } far[k] = d; }
  return far;
}

/** A calmer field: the mean over squares, twice. */
function calm(f: Float32Array, n: number, r: number): Float32Array {
  let from = f;
  for (let turn = 0; turn < 2; turn += 1) for (const across of [1, n]) {
    const to = new Float32Array(n * n), down = across === 1 ? n : 1;
    for (let a = 0; a < n; a += 1) {
      let sum = 0;
      const at = (b: number): number => from[a * down + Math.min(n - 1, Math.max(0, b)) * across]!;
      for (let b = -r; b <= r; b += 1) sum += at(b);
      for (let b = 0; b < n; b += 1) { to[a * down + b * across] = sum / (2 * r + 1); sum += at(b + r + 1) - at(b - r); }
    }
    from = to;
  }
  return from;
}

/** `heights`: of the towers, by id. */
export function landOf(plan: TownPlan, heights: ReadonlyMap<string, number>): Land {
  const seed = chance(plan.quarters.map((q) => q.id).join('~'));
  const half = plan.r + 560, step = Math.max(8, Math.round((2 * half) / 250)), n = Math.ceil((2 * half) / step) + 1, x0 = Math.round(plan.x - half), y0 = Math.round(plan.y - half);
  /* Uphill: where the higher towers stand; without a difference a direction of its own, rather away from the eye (north). */
  let gx = 0, gy = 0, mean = 0, count = 0;
  for (const p of plan.plots) if (p.tower !== null) { mean += heights.get(p.tower) ?? 0; count += 1; }
  mean /= Math.max(1, count);
  let most = 1;
  for (const p of plan.plots) if (p.tower !== null) { const v = (heights.get(p.tower) ?? 0) - mean; gx += v * (p.x - plan.x) / plan.r; gy += v * (p.y - plan.y) / plan.r; most = Math.max(most, heights.get(p.tower) ?? 0); }
  const own = direction(0.1 + 0.3 * more(seed, 1)), gl = Math.max(1, len(gx, gy));
  const k0 = Math.min(1, len(gx, gy) / Math.max(1, count * 0.5));
  let ux = own.x + (gx / gl) * k0 * 0.8, uy = own.y + (gy / gl) * k0 * 0.8 + 0.25;
  const ul = Math.max(0.01, len(ux, uy)); ux /= ul; uy /= ul;

  const far = farFrom(plan, n, step, x0, y0);
  const big = waves(more(seed, 2), 300), mid = waves(more(seed, 3), 150), small = waves(more(seed, 4), 62), fine = waves(more(seed, 5), 27), turn = waves(more(seed, 6), 420), fold = waves(more(seed, 7), 205), fold2 = waves(more(seed, 8), 88), coast = waves(more(seed, 9), 170), coast2 = waves(more(seed, 10), 58), isle = waves(more(seed, 11), 210), steep = waves(more(seed, 12), 360), grove = waves(more(seed, 13), 130), grove2 = waves(more(seed, 14), 45);

  /* The gentle hills of the quarters: higher where the higher towers stand. */
  let hill: Float32Array = new Float32Array(n * n);
  const weight = new Float32Array(n * n);
  for (const p of plan.plots) { if (p.tower === null) continue; const i = Math.round((p.x - x0) / step), j = Math.round((p.y - y0) / step); hill[j * n + i]! += (heights.get(p.tower) ?? 0) / most; weight[j * n + i]! += 1; }
  const r = Math.max(2, Math.round(75 / step)), hs = calm(hill, n, r), ws = calm(weight, n, r);
  hill = hs.map((v, k) => (ws[k]! > 1e-5 ? v / ws[k]! : 0));
  hill = calm(hill, n, Math.max(1, Math.round(28 / step)));

  const h = new Float32Array(n * n), shore = new Float32Array(n * n), wood = new Float32Array(n * n);
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const k = j * n + i, x = x0 + i * step, y = y0 + j * step, px = x - plan.x, py = y - plan.y, l = Math.max(1, len(px, py));
    const u = (px * ux + py * uy) / plan.r, c = (px * ux + py * uy) / l * Math.min(1, l / (plan.r * 0.7)), d = far[k]!;
    /* The coast: near in front, far behind, and a bay here and there. */
    const room = 70 + 300 * smooth(-0.55, 0.55, c + 0.22 * turn(x, y));
    let s = room - d + coast(x, y) * 42 + coast2(x, y) * 13 + fine(x, y) * 4;
    const edge = Math.min(i, j, n - 1 - i, n - 1 - j) * step;
    s = Math.min(s, edge - 40);
    /* Small islands further out. */
    if (s < -46) s = Math.max(s, Math.min((isle(x, y) - 0.5) * 170, edge - 60, -92 - s));
    if (d < 34) s = Math.max(s, 40 - d * 0.3);
    shore[k] = s;
    const outside = smooth(14, 150, d);
    const town = 15 + 17 * hill[k]! + 9 * Math.max(-0.9, Math.min(1.1, u)) + big(x, y) * 3;
    /* Ridges: folded noise, highest behind the town; they run out towards its sides. */
    const range = smooth(-0.2, 0.8, c + 0.3 * turn(y, x)) * smooth(46, 250, d);
    const f1 = 1 - Math.abs(fold(x + 40 * mid(x, y), y + 40 * mid(y, x))), f2 = 1 - Math.abs(fold2(x, y));
    const f3 = 1 - Math.abs(small(x + 9 * fine(x, y), y)), crest = f1 * f1 * (0.35 + 0.65 * f1);
    const ridge = range * (26 + 128 * crest + (14 + 44 * crest) * f2 * f2 + (4 + 17 * crest) * f3 + 4 * fine(x, y));
    const land = town + outside * (mid(x, y) * 11 + big(x, y) * 10 + 7 + small(x, y) * 3.5) + ridge;
    /* A beach, or a bank of rock that stands high above the water. */
    const rock = smooth(0.05, 0.42, steep(x, y) * 0.8 + c * 0.35 + 0.1);
    const rise = smooth(0, 62, s) * (1 - rock) + smooth(-2, 15 + 4 * small(x, y), s) * rock;
    h[k] = s > 0 ? land * rise + 0.6 : Math.max(-26, s * 0.32);
    const w = grove(x, y) * 0.75 + grove2(x, y) * 0.35 + 0.2 * smooth(0.1, 0.7, c);
    wood[k] = smooth(0.06, 0.34, w) * smooth(20, 44, d) * smooth(10, 30, s);
  }

  /* The brook: from the ridges past the town to the sea, on the side with more room. */
  const nx = -uy, ny = ux, side = more(seed, 15) < 0.5 ? 1 : -1;
  const grad = (x: number, y: number): [number, number, number] => {
    const i = Math.min(n - 2, Math.max(1, Math.round((x - x0) / step))), j = Math.min(n - 2, Math.max(1, Math.round((y - y0) / step))), k = j * n + i;
    return [far[k + 1]! - far[k - 1]!, far[k + n]! - far[k - n]!, far[k]!];
  };
  let bx = plan.x + ux * (plan.r + 190) + nx * side * plan.r * 0.62, by = plan.y + uy * (plan.r + 190) + ny * side * plan.r * 0.62;
  const way: [number, number, number][] = [];
  let dx = -ux, dy = -uy;
  for (let turnNo = 0; turnNo < 400; turnNo += 1) {
    const i = Math.round((bx - x0) / step), j = Math.round((by - y0) / step);
    if (i < 1 || j < 1 || i > n - 2 || j > n - 2) break;
    way.push([bx, by, h[j * n + i]!]);
    if (shore[j * n + i]! < -14) break;
    const [fx, fy, f] = grad(bx, by), fl = Math.max(0.01, len(fx, fy)), push = f < 62 ? (62 - f) / 26 : 0, pull = f > 105 ? 0.25 : 0;
    const wind = mid(bx * 1.7, by * 1.7) * 0.9;
    let tx = -ux + nx * (side * push * 0.5 + wind) + (fx / fl) * (push * 1.5 - pull), ty = -uy + ny * (side * push * 0.5 + wind) + (fy / fl) * (push * 1.5 - pull);
    const tl = Math.max(0.01, len(tx, ty)); tx /= tl; ty /= tl;
    dx = dx * 0.72 + tx * 0.28; dy = dy * 0.72 + ty * 0.28;
    const dl = Math.max(0.01, len(dx, dy)); dx /= dl; dy /= dl;
    bx += dx * 7; by += dy * 7;
  }
  const HALF = 8;
  /* It only ever runs down: the lowest ground so far, a little below it. */
  let low = 1e6;
  const bed = way.map(([x, y, z]) => { low = Math.min(low, z - 3.5); const k = Math.round((y - y0) / step) * n + Math.round((x - x0) / step); return [x, y, shore[k]! < 3 ? -2.5 : Math.max(0.5, low)] as [number, number, number]; });
  for (let turnNo = 0; turnNo < 3; turnNo += 1) for (let i = 1; i < bed.length - 1; i += 1) bed[i]![2] = (bed[i - 1]![2] + bed[i]![2] * 2 + bed[i + 1]![2]) / 4;
  const reach = 64, cut = new Float32Array(n * n).fill(1e6), bank = new Float32Array(n * n).fill(1e6);
  for (const [x, y, z] of bed) for (let j = Math.max(0, Math.floor((y - reach - y0) / step)); j <= Math.min(n - 1, Math.ceil((y + reach - y0) / step)); j += 1) for (let i = Math.max(0, Math.floor((x - reach - x0) / step)); i <= Math.min(n - 1, Math.ceil((x + reach - x0) / step)); i += 1) {
    const k = j * n + i, d = len(x0 + i * step - x, y0 + j * step - y);
    if (d > reach) continue;
    if (d < bank[k]!) bank[k] = d;
    const up = d < HALF ? z - 3.2 : z - 3.2 + (d - HALF) * 0.46 + (d - HALF) * (d - HALF) * 0.012;
    if (up < cut[k]!) cut[k] = up;
  }
  for (let k = 0; k < n * n; k += 1) {
    if (shore[k]! > -8 && cut[k]! < h[k]!) h[k] = cut[k]!;
    if (bank[k]! < 26) wood[k] = wood[k]! * smooth(12, 26, bank[k]!);
  }

  const land = { n, step, x0, y0, h, shore, wood };
  return { ...land, brook: { line: bed, half: HALF + 9 }, trees: treesOf(plan, land, bed, seed), up: [ux, uy] };
}

/** Trees stand in woods, along the brook, in gardens and behind houses; never on a way, a yard in front or in the water. */
function treesOf(plan: TownPlan, land: Pick<Land, 'n' | 'step' | 'x0' | 'y0' | 'h' | 'shore' | 'wood'>, bed: readonly (readonly [number, number, number])[], seed: number): Tree[] {
  const out: Tree[] = [], { n, step, x0, y0, wood, shore, h } = land;
  const at = (f: Float32Array, x: number, y: number): number => f[Math.min(n - 1, Math.max(0, Math.round((y - y0) / step))) * n + Math.min(n - 1, Math.max(0, Math.round((x - x0) / step)))]!;
  const grove = waves(more(seed, 20), 75), dry = (x: number, y: number): boolean => bed.every((b) => (b[0] - x) * (b[0] - x) + (b[1] - y) * (b[1] - y) > 230);
  const size = 15;
  for (let j = 0; j * size < n * step; j += 1) for (let i = 0; i * size < n * step; i += 1) {
    const c = chance(`${i},${j},${Math.floor(seed * 1e6)}`);
    const x = x0 + (i + 0.15 + 0.7 * more(c, 1)) * size, y = y0 + (j + 0.15 + 0.7 * more(c, 2)) * size, w = at(wood, x, y);
    if (at(shore, x, y) < 12 || c > w * 0.9 + (w > 0.02 ? 0.03 : 0)) continue;
    if (!dry(x, y)) continue;
    const slope = Math.abs(at(h, x + step, y) - at(h, x - step, y)) + Math.abs(at(h, x, y + step) - at(h, x, y - step));
    if (slope > step * 3.4) continue;
    const g = more(c, 3) < 0.75 ? grove(x, y) * 0.5 + 0.5 + at(h, x, y) * 0.0035 - 0.1 : more(c, 4);
    out.push({ x, y, size: 15 + 11 * more(c, 5), kind: g > 0.5 ? 0 : g > 0.22 ? 1 : 2, lot: c });
  }
  for (let i = 6; i < bed.length - 4; i += 1) {
    const c = chance(`b${i},${Math.floor(seed * 1e6)}`); if (c > 0.34) continue;
    const a = bed[i - 1]!, b = bed[i + 1]!, l = Math.max(1, len(b[0] - a[0], b[1] - a[1])), s = more(c, 1) < 0.5 ? 1 : -1, off = 19 + 12 * more(c, 2);
    const x = bed[i]![0] - ((b[1] - a[1]) / l) * s * off, y = bed[i]![1] + ((b[0] - a[0]) / l) * s * off;
    if (at(shore, x, y) > 14 && dry(x, y) && free(plan, x, y, 8)) out.push({ x, y, size: more(c, 3) < 0.5 ? 6 : 14 + 8 * more(c, 4), kind: more(c, 3) < 0.5 ? 4 : more(c, 5) < 0.5 ? 1 : 2, lot: c });
  }
  plan.plots.forEach((p, i) => {
    const c = chance(`g${p.x},${p.y},${i}`), ux = -p.dy, uy = p.dx;
    if (p.tower === null) {
      /* A garden: a small orchard in crooked rows. */
      for (let a = 0; a < 3; a += 1) for (let b = 0; b < 3; b += 1) {
        const v = more(c, a * 3 + b + 1); if (v < 0.24) continue;
        const along = (a - 1) * (p.w / 3.3) + (v - 0.6) * 5, deep = (b - 1) * (p.d / 3.4) + (more(v, 1) - 0.5) * 5;
        out.push({ x: p.x + ux * along + p.dx * deep, y: p.y + uy * along + p.dy * deep, size: more(v, 3) < 0.25 ? 4 + 2 * more(v, 2) : 8 + 5 * more(v, 2), kind: more(v, 3) < 0.25 ? 4 : 3, lot: v });
      }
    } else if (c < 0.7) {
      const s = more(c, 1) < 0.5 ? -1 : 1, along = s * p.w * (0.2 + 0.2 * more(c, 2));
      out.push({ x: p.x + ux * along - p.dx * (p.d * 0.42), y: p.y + uy * along - p.dy * (p.d * 0.42), size: more(c, 4) >= 0.45 && more(c, 4) < 0.75 ? 4.5 + 2 * more(c, 3) : 8 + 7 * more(c, 3), kind: more(c, 4) < 0.45 ? 3 : more(c, 4) < 0.75 ? 4 : 1, lot: c });
    }
  });
  /* Between the houses, where neither a plot nor a way lies. */
  for (let j = 0; j * 17 < plan.r * 2 + 60; j += 1) for (let i = 0; i * 17 < plan.r * 2 + 60; i += 1) {
    const c = chance(`i${i},${j},${Math.floor(seed * 1e6)}`); if (c > 0.5) continue;
    const x = plan.x - plan.r - 30 + (i + more(c, 1)) * 17, y = plan.y - plan.r - 30 + (j + more(c, 2)) * 17;
    if (at(shore, x, y) < 14 || !dry(x, y) || !free(plan, x, y, 6) || out.some((t) => (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < 120)) continue;
    out.push({ x, y, size: c < 0.18 ? 4 + 3 * more(c, 3) : 9 + 9 * more(c, 3), kind: c < 0.18 ? 4 : c < 0.34 ? 3 : 1, lot: more(c, 9) });
  }
  return out;
}

/** Nothing of the town lies here. */
export function free(plan: TownPlan, x: number, y: number, room: number): boolean {
  for (const p of plan.plots) { const ax = x - p.x, ay = y - p.y; if (Math.abs(ax * -p.dy + ay * p.dx) < p.w / 2 + room * 0.3 && Math.abs(ax * p.dx + ay * p.dy) < p.d / 2 + room * 0.5) return false; }
  for (const q of plan.quarters) if (len(x - q.market.x, y - q.market.y) < q.market.r + room) return false;
  for (const l of plan.lanes) for (let i = 1; i < l.line.length; i += 1) if (toLine(l.line[i - 1]!, l.line[i]!, x, y) < l.half + room) return false;
  return true;
}
const toLine = (a: readonly [number, number], b: readonly [number, number], x: number, y: number): number => {
  const vx = b[0] - a[0], vy = b[1] - a[1], t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / Math.max(1e-6, vx * vx + vy * vy));
  return len(x - a[0] - vx * t, y - a[1] - vy * t);
};

/* -- What lies on the ground ----------------------------------------------------------------------------------------------- */

/** R worn earth, G flowers of a meadow, B paving, A shadow. */
export interface Cover { readonly w: number; readonly h: number; readonly x0: number; readonly y0: number; readonly step: number; readonly data: Uint8Array }
export interface Ground { readonly plot: number; readonly kind: 'meadow' | 'land' | 'yard' | 'garden' }
/** What throws a shadow: its corners, and where they fall. */
export interface Shade { readonly corners: readonly (readonly [number, number])[]; readonly dx: number; readonly dy: number }

export function paint(plan: TownPlan, grounds: readonly Ground[], shades: readonly Shade[], step: number): Cover {
  const x0 = plan.x - plan.r - 70, y0 = plan.y - plan.r - 70, w = Math.ceil((2 * plan.r + 140) / step), h = w, data = new Uint8Array(w * h * 4);
  const over = (ax: number, ay: number, bx: number, by: number, f: (x: number, y: number, k: number) => void): void => {
    for (let j = Math.max(0, Math.floor((ay - y0) / step)); j <= Math.min(h - 1, Math.ceil((by - y0) / step)); j += 1) for (let i = Math.max(0, Math.floor((ax - x0) / step)); i <= Math.min(w - 1, Math.ceil((bx - x0) / step)); i += 1) f(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step, (j * w + i) * 4);
  };
  const more_ = (k: number, v: number): void => { const t = Math.round(clamp(v) * 255); if (t > data[k]!) data[k] = t; };
  for (const g of grounds) {
    const p = plan.plots[g.plot]!, reach = Math.max(p.w, p.d);
    over(p.x - reach, p.y - reach, p.x + reach, p.y + reach, (x, y, k) => {
      const ax = x - p.x, ay = y - p.y, a = Math.abs(ax * -p.dy + ay * p.dx), b = ax * p.dx + ay * p.dy;
      const inside = smooth(0, 3.5, Math.min(p.w / 2 - a + 1, p.d / 2 - Math.abs(b) + 1));
      if (inside <= 0) return;
      if (g.kind === 'meadow') more_(k + 1, inside);
      else if (g.kind === 'garden') { more_(k + 1, inside * 0.45); }
      else if (g.kind === 'land') more_(k, inside * 0.62);
      /* The yard is trodden in front and round the house, green behind. */
      else more_(k, inside * (b > -p.d * 0.15 ? 0.66 : 0.24));
    });
  }
  for (const l of plan.lanes) for (let i = 1; i < l.line.length; i += 1) {
    const a = l.line[i - 1]!, b = l.line[i]!, r = l.half + 2.5;
    over(Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, (x, y, k) => {
      const d = toLine(a, b, x, y), v = 1 - smooth(l.half - 1.2, l.half + 1.8, d);
      more_(k, v);
      if (l.kind === 'road') more_(k + 2, v * 0.55);
    });
  }
  for (const q of plan.quarters) { const m = q.market, r = m.r * 1.6; over(m.x - r, m.y - r, m.x + r, m.y + r, (x, y, k) => { let v = 0; for (const [ox, oy] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]] as const) if (marketHas(m, x + ox, y + oy)) v += 0.2; if (v > 0) { more_(k + 2, v); more_(k, v); } }); }
  for (const s of shades) {
    const all = hull([...s.corners, ...s.corners.map(([x, y]) => [x + s.dx, y + s.dy] as const)]);
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    over(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2, (x, y, k) => {
      let d = 1e6;
      for (let i = 0; i < all.length; i += 1) { const a = all[i]!, b = all[(i + 1) % all.length]!, l = Math.max(1e-6, len(b[0] - a[0], b[1] - a[1])); d = Math.min(d, ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l); }
      more_(k + 3, smooth(-1.6, 1.8, d));
    });
  }
  return { w, h, x0, y0, step, data };
}

/** The corners round a set of points, counter-clockwise. */
function hull(points: readonly (readonly [number, number])[]): (readonly [number, number])[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly (readonly [number, number])[]): (readonly [number, number])[] => {
    const out: (readonly [number, number])[] = [];
    for (const c of list) { while (out.length > 1) { const a = out[out.length - 2]!, b = out[out.length - 1]!; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; out.pop(); } out.push(c); }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

export { plotCorners };
