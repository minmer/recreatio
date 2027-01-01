/**
 * ORBIS TOWN — WHAT LIES ON THE GROUND (pure): lanes, roads, paving, yards, gardens and shadows, painted for one piece of land at the fineness it is seen
 * at; and the trees of a city, which stand in gardens, behind houses and wherever neither a plot nor a way lies.
 */

import { chance, more } from '../../place/shapes';
import { smooth, type Stem, type Way } from './country';
import { marketHas, plotCorners, type TownPlan } from './plan';

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);
type Point = readonly [number, number];

/** The same plan at its place in the country. */
export function moved(plan: TownPlan, dx: number, dy: number): TownPlan {
  const ax = Math.round((dx - plan.x) * 4) / 4, ay = Math.round((dy - plan.y) * 4) / 4;
  return {
    ...plan, x: dx, y: dy, plots: plan.plots.map((p) => ({ ...p, x: p.x + ax, y: p.y + ay })), lanes: plan.lanes.map((l) => ({ ...l, line: l.line.map(([x, y]) => [x + ax, y + ay] as const) })),
    quarters: plan.quarters.map((q) => ({ ...q, x: q.x + ax, y: q.y + ay, market: { ...q.market, x: q.market.x + ax, y: q.market.y + ay, ring: q.market.ring.map(([x, y]) => [x + ax, y + ay] as const) } }))
  };
}

/** From where the road comes in to the nearest lane: the last bit, past the plots. */
export function gateway(plan: TownPlan, x: number, y: number): Point[] {
  let best: Point | null = null, least = Infinity;
  for (const l of plan.lanes) l.line.forEach((p, i) => { const d = len(p[0] - x, p[1] - y); if (d > least + 60) return; let hit = 0; for (const o of plan.plots) { const c = plotCorners(o, 1.5); for (let k = 0; k < 4; k += 1) if (cross([x, y], p, c[k]!, c[(k + 1) % 4]!)) { hit += 1; break; } } const v = d + hit * 90 + (i === 0 || i === l.line.length - 1 ? 0 : 8); if (v < least) { least = v; best = p; } });
  return best === null ? [] : [[x, y], best];
}
const cross = (a: Point, b: Point, c: Point, d: Point): boolean => { const s = (p: Point, q: Point, r: Point): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };

/** The trees of a city. `dry`: no water there and not out at sea. */
export function treesOf(plan: TownPlan, height: (x: number, y: number) => number, dry: (x: number, y: number) => boolean, few: boolean): Stem[] {
  const out: { x: number; y: number; size: number; kind: number; lot: number }[] = [], seed = chance(plan.quarters.map((q) => q.id).join('~'));
  plan.plots.forEach((p, i) => {
    const c = chance(`g${i},${p.tower ?? ''}`), ux = -p.dy, uy = p.dx;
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
    const c = chance(`i${i},${j},${Math.floor(seed * 1e6)}`); if (c > (few ? 0.25 : 0.5)) continue;
    const x = plan.x - plan.r - 30 + (i + more(c, 1)) * 17, y = plan.y - plan.r - 30 + (j + more(c, 2)) * 17;
    /* Trees belong to the houses; what lies round the city is the country. */
    if (!plan.plots.some((p) => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < 44 * 44) || !dry(x, y) || !free(plan, x, y, 6) || out.some((t) => (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < 120)) continue;
    out.push({ x, y, size: c < 0.18 ? 4 + 3 * more(c, 3) : 9 + 9 * more(c, 3), kind: c < 0.18 ? 4 : c < 0.34 ? 3 : 1, lot: more(c, 9) });
  }
  return out.map((o) => ({ ...o, z: height(o.x, o.y) - 0.4, rank: more(o.lot, 21) }));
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

/* -- Painted ------------------------------------------------------------------------------------------------------------------- */

export interface Ground { readonly plot: number; readonly kind: 'meadow' | 'land' | 'yard' | 'garden' }
/** What throws a shadow: its corners, and where they fall. */
export interface Shade { readonly corners: readonly Point[]; readonly dx: number; readonly dy: number; /** That of a tree, which is not there from far off. */ readonly rank?: number }
/** All of one city. */
export interface Laid { readonly plan: TownPlan; readonly grounds: readonly Ground[]; readonly shades: readonly Shade[]; readonly gates: readonly { readonly line: readonly Point[]; readonly half: number }[] }

/** R worn earth, G flowers of a meadow, B paving, A shadow; `n` × `n` points. `null`: nothing lies here. */
export function paint(x0: number, y0: number, size: number, n: number, cities: readonly Laid[], ways: readonly Way[], extra: readonly Shade[]): Uint8Array | null {
  const step = size / n, data = new Uint8Array(n * n * 4), x1 = x0 + size, y1 = y0 + size; let any = false;
  /* Seen from far, a lane still is a line. */
  const wide = (half: number, least: number): number => Math.max(half, step * least);
  const over = (ax: number, ay: number, bx: number, by: number, f: (x: number, y: number, k: number) => void): void => {
    if (bx < x0 || by < y0 || ax > x1 || ay > y1) return;
    for (let j = Math.max(0, Math.floor((ay - y0) / step)); j <= Math.min(n - 1, Math.ceil((by - y0) / step)); j += 1) for (let i = Math.max(0, Math.floor((ax - x0) / step)); i <= Math.min(n - 1, Math.ceil((bx - x0) / step)); i += 1) f(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step, (j * n + i) * 4);
  };
  const more_ = (k: number, v: number): void => { const t = Math.round(clamp(v) * 255); if (t > data[k]!) { data[k] = t; any = true; } };
  const path = (line: readonly Point[], half: number, soft: number, road: boolean): void => {
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1]!, b = line[i]!, r = half + soft + 1;
      over(Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, (x, y, k) => { const v = 1 - smooth(half - soft * 0.6, half + soft, toLine(a, b, x, y)); more_(k, v); if (road) more_(k + 2, v * 0.55); });
    }
  };
  const dark = (s: Shade): void => {
    const all = hull([...s.corners, ...s.corners.map(([x, y]) => [x + s.dx, y + s.dy] as const)]);
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    over(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2, (x, y, k) => {
      let d = 1e6;
      for (let i = 0; i < all.length; i += 1) { const a = all[i]!, b = all[(i + 1) % all.length]!, l = Math.max(1e-6, len(b[0] - a[0], b[1] - a[1])); d = Math.min(d, ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l); }
      more_(k + 3, smooth(-1.6, Math.max(1.8, step), d));
    });
  };
  const soft = Math.max(1.8, step * 0.9);
  for (const { plan, grounds, shades, gates } of cities) {
    if (plan.x + plan.r + 90 < x0 || plan.x - plan.r - 90 > x1 || plan.y + plan.r + 90 < y0 || plan.y - plan.r - 90 > y1) continue;
  if (step < 9) for (const g of grounds) {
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
  for (const l of plan.lanes) path(l.line, wide(l.half, 0.72), soft, l.kind === 'road');
  for (const g of gates) path(g.line, wide(g.half, 0.72), soft, false);
  for (const q of plan.quarters) { const m = q.market, r = m.r * 1.6; over(m.x - r, m.y - r, m.x + r, m.y + r, (x, y, k) => { let v = 0; for (const [ox, oy] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]] as const) if (marketHas(m, x + ox, y + oy)) v += 0.2; if (v > 0) { more_(k + 2, v); more_(k, v); } }); }
  if (step < 9) for (const s of shades) if (s.rank === undefined || s.rank <= (size <= 256 ? 1 : size <= 512 ? 0.42 : 0)) dark(s);
  }
  for (const w of ways) path(w.line, wide(w.half, 0.75), soft, w.needs > 8);
  if (step < 3) for (const s of extra) dark(s);
  return any ? data : null;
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

