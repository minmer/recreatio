/**
 * LINES THAT CROSS NO WORD (pure) — a connection leaves and arrives in the middle of a side, bends at most twice if it can, and shares its
 * last piece with the others that lead to the same thing. Straight and simple ways are tried first; if words stand in every one of them,
 * the line looks for its way around them.
 */

import type { Rect } from '../wordLayout';

export type P = readonly [number, number];
export interface Need { readonly id: string; readonly a: Rect; readonly b: Rect; readonly from: string; readonly to: string; /** Blocks (not words): the line may arrive anywhere along their side. */ readonly wideA?: boolean; readonly wideB?: boolean; /** Several between the same two: this one's step beside the middle. */ readonly shift?: number; /** The way this form reads: the line leaves and arrives on those sides. */ readonly axis?: 'h' | 'v' }
/** `of`: the surface of a child; only a line of that child runs over it. */
export interface Wall extends Rect { readonly of?: string }
export interface Room { readonly walls: readonly Wall[]; readonly unit: number }
const rootOf = (end: string): string => { const i = end.indexOf('/'); return i < 0 ? end : end.slice(0, i); };
const mine = (w: Wall, n: Need): boolean => w.of !== undefined && (w.of === rootOf(n.from) || w.of === rootOf(n.to));
export interface Way { readonly pts: readonly P[]; readonly cost: number; /** Lines it had to cross. */ readonly cross: number }

type Side = 0 | 1 | 2 | 3; // left, top, right, bottom
const DIR: readonly P[] = [[-1, 0], [0, -1], [1, 0], [0, 1]];

const portOf = (r: Rect, s: Side, off: number): P => (s === 0 ? [r.x, r.y + r.h / 2 + off] : s === 2 ? [r.x + r.w, r.y + r.h / 2 + off] : s === 1 ? [r.x + r.w / 2 + off, r.y] : [r.x + r.w / 2 + off, r.y + r.h]);

/** Whether a piece of a line touches a box (grown by `g`). */
export function hits(p: P, q: P, r: Rect, g: number): boolean {
  const x0 = r.x - g; const x1 = r.x + r.w + g; const y0 = r.y - g; const y1 = r.y + r.h + g;
  if (Math.max(p[0], q[0]) <= x0 || Math.min(p[0], q[0]) >= x1 || Math.max(p[1], q[1]) <= y0 || Math.min(p[1], q[1]) >= y1) return false;
  if (p[0] === q[0] || p[1] === q[1]) return true;
  /* a slanted piece: clipped against the box */
  let t0 = 0; let t1 = 1;
  const dx = q[0] - p[0]; const dy = q[1] - p[1];
  for (const [d, a] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]] as const) {
    if (d === 0) { if (a <= 0) return false; continue; }
    const t = a / d;
    if (d < 0) { if (t > t1) return false; t0 = Math.max(t0, t); } else { if (t < t0) return false; t1 = Math.min(t1, t); }
  }
  return t1 - t0 > 1e-6;
}

const clean = (pts: readonly P[]): P[] => {
  const out: P[] = [];
  for (const p of pts) {
    const n = out.length;
    if (n > 0 && Math.abs(out[n - 1]![0] - p[0]) < 0.05 && Math.abs(out[n - 1]![1] - p[1]) < 0.05) continue;
    if (n > 1) {
      const [a, b] = [out[n - 2]!, out[n - 1]!];
      if ((Math.abs(a[0] - b[0]) < 0.05 && Math.abs(b[0] - p[0]) < 0.05) || (Math.abs(a[1] - b[1]) < 0.05 && Math.abs(b[1] - p[1]) < 0.05)) { out[n - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
};
export const lengthOf = (pts: readonly P[]): number => pts.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1])), 0);

/** How two lines meet: crossings, and how far they run on top of each other. */
function meet(a: readonly P[], b: readonly P[], close: number): { cross: number; along: number; beside: number } {
  let cross = 0; let along = 0; let beside = 0;
  for (let i = 1; i < a.length; i += 1) for (let j = 1; j < b.length; j += 1) {
    const [p, q, r, s] = [a[i - 1]!, a[i]!, b[j - 1]!, b[j]!];
    const pv = Math.abs(p[0] - q[0]) < 0.05; const rv = Math.abs(r[0] - s[0]) < 0.05;
    if (pv === rv) {
      const k = pv ? 0 : 1; const m = pv ? 1 : 0;
      const far = Math.abs(p[k] - r[k]);
      if (far >= close) continue;
      const both = Math.max(0, Math.min(Math.max(p[m], q[m]), Math.max(r[m], s[m])) - Math.max(Math.min(p[m], q[m]), Math.min(r[m], s[m])));
      if (far < 3) along += both; else beside += both;
    } else {
      const [h0, h1, v0, v1] = pv ? [r, s, p, q] : [p, q, r, s];
      if (v0[0] > Math.min(h0[0], h1[0]) + 0.5 && v0[0] < Math.max(h0[0], h1[0]) - 0.5 && h0[1] > Math.min(v0[1], v1[1]) + 0.5 && h0[1] < Math.max(v0[1], v1[1]) - 0.5) cross += 1;
    }
  }
  return { cross, along, beside };
}

export function routeAll(needs: readonly Need[], room: Room, given: readonly { readonly pts: readonly P[] }[] = []): Map<string, Way> {
  const { walls, unit: u } = room;
  const air = u * 0.28;
  const done: { need: Need | null; pts: readonly P[] }[] = given.map((g) => ({ need: null, pts: g.pts }));
  const out = new Map<string, Way>();
  const gap = (n: Need) => Math.hypot(Math.max(0, n.a.x - n.b.x - n.b.w, n.b.x - n.a.x - n.a.w), Math.max(0, n.a.y - n.b.y - n.b.h, n.b.y - n.a.y - n.a.h));
  const clear = (pts: readonly P[], n: Need): boolean => {
    for (let i = 1; i < pts.length; i += 1) {
      for (const w of walls) if (!mine(w, n) && hits(pts[i - 1]!, pts[i]!, w, air)) { if (inside(w, n.a) || inside(w, n.b)) { if (hits(pts[i - 1]!, pts[i]!, w, -0.5)) return false; } else return false; }
      if (n.wideA !== true && i > 1 && hits(pts[i - 1]!, pts[i]!, n.a, -0.5)) return false;
      if (n.wideB !== true && i < pts.length - 1 && hits(pts[i - 1]!, pts[i]!, n.b, -0.5)) return false;
    }
    return true;
  };
  /** Which sides suit two boxes: those that face each other over the wider gap. */
  const suits = (n: Need): 'h' | 'v' | null => {
    if (n.axis !== undefined) return n.axis;
    const h = Math.max(n.b.x - n.a.x - n.a.w, n.a.x - n.b.x - n.b.w); const v = Math.max(n.b.y - n.a.y - n.a.h, n.a.y - n.b.y - n.b.h);
    return h >= u * 1.1 && h >= v * 0.7 ? 'h' : v >= u * 0.9 ? 'v' : h >= u * 1.1 ? 'h' : null;
  };
  const price = (pts: readonly P[], n: Need): { cost: number; cross: number } => {
    let cost = lengthOf(pts) + (pts.length - 2) * u * 3.2;
    const axis = suits(n);
    for (const [p, q] of [[pts[0]!, pts[1]!], [pts[pts.length - 1]!, pts[pts.length - 2]!]] as const) {
      if (axis !== null && (axis === 'h') !== (Math.abs(p[1] - q[1]) < 0.05)) cost += u * (n.axis === undefined ? 9 : 40);
      /* a stub too short for a head says nothing */
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (l < u * 1.1) cost += (u * 1.1 - l) * 9;
    }
    let cross = 0;
    for (const d of done) {
      const m = meet(pts, d.pts, u * 0.6);
      cross += m.cross;
      const same = d.need !== null && (d.need.to === n.to || d.need.from === n.from);
      if (m.beside > u && !same) cost += m.beside * 1.5;
      if (m.along > 0) cost += same ? -Math.min(m.along, u * 2) * 0.4 : m.along * 4 + u * 12;
    }
    return { cost: cost + cross * u * 14, cross };
  };
  for (const n of [...needs].sort((p, q) => gap(p) - gap(q))) {
    let best: Way | null = null;
    const kin = done.filter((d) => d.need !== null && (d.need.to === n.to || d.need.from === n.from)).length;
    const take = (raw: readonly P[]) => {
      const pts = clean(raw);
      if (pts.length < 2) return;
      /* it cannot be better than what there is already */
      if (best !== null && lengthOf(pts) + (pts.length - 2) * u * 3.2 - kin * u * 0.8 > best.cost) return;
      if (!clear(pts, n)) return;
      const c = price(pts, n);
      if (best === null || c.cost < best.cost - 0.01) best = { pts, ...c };
    };
    const stub = u * 0.75;
    const off = n.shift ?? 0;
    const hub = needs.some((d) => d !== n && d.to === n.to) ? 'b' : needs.some((d) => d !== n && d.from === n.from) ? 'a' : null;
    for (let sa = 0 as Side; sa < 4; sa = (sa + 1) as Side) for (let sb = 0 as Side; sb < 4; sb = (sb + 1) as Side) {
      const da = DIR[sa]!; const db = DIR[sb]!;
      let p = portOf(n.a, sa, off); let q = portOf(n.b, sb, off);
      const horiz = da[0] !== 0;
      if (da[0] === -db[0] && da[1] === -db[1]) {
        const ahead = horiz ? (q[0] - p[0]) * da[0] : (q[1] - p[1]) * da[1];
        if (ahead > 0) {
          /* a block may be met anywhere along its side: then the line runs straight */
          const k = horiz ? 1 : 0;
          const lo = (r: Rect) => (horiz ? r.y : r.x) + u * 0.4; const hi = (r: Rect) => (horiz ? r.y + r.h : r.x + r.w) - u * 0.4;
          if (n.wideB === true && p[k] > lo(n.b) && p[k] < hi(n.b)) q = horiz ? [q[0], p[1]] : [p[0], q[1]];
          else if (n.wideA === true && q[k] > lo(n.a) && q[k] < hi(n.a)) p = horiz ? [p[0], q[1]] : [q[0], p[1]];
          if (Math.abs(p[k] - q[k]) < u * 0.5) { /* the middle of the one that is shared, else of the narrower one: there it is seen */ const m = n.wideA === true ? q[k] : n.wideB === true ? p[k] : hub !== null ? (hub === 'b' ? q[k] : p[k]) : (horiz ? n.a.h > n.b.h : n.a.w > n.b.w) ? q[k] : p[k]; take(horiz ? [[p[0], m], [q[0], m]] : [[m, p[1]], [m, q[1]]]); }
          const mids = [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => (horiz ? p[0] + (q[0] - p[0]) * f : p[1] + (q[1] - p[1]) * f));
          for (const d of done) if (d.need !== null && (d.need.to === n.to || d.need.from === n.from) && d.pts.length === 4) mids.push(d.pts[1]![horiz ? 0 : 1]);
          for (const m of mids) take(horiz ? [p, [m, p[1]], [m, q[1]], q] : [p, [p[0], m], [q[0], m], q]);
        }
      } else if (da[0] === db[0] && da[1] === db[1]) {
        const far = horiz ? (da[0] > 0 ? Math.max(p[0], q[0]) : Math.min(p[0], q[0])) : (da[1] > 0 ? Math.max(p[1], q[1]) : Math.min(p[1], q[1]));
        for (const s of [1.3, 2.2, 3.6]) { const m = far + (horiz ? da[0] : da[1]) * u * s; take(horiz ? [p, [m, p[1]], [m, q[1]], q] : [p, [p[0], m], [q[0], m], q]); }
      } else {
        const corner: P = horiz ? [q[0], p[1]] : [p[0], q[1]];
        const okA = (corner[0] - p[0]) * da[0] + (corner[1] - p[1]) * da[1] > stub * 0.5;
        const okB = (corner[0] - q[0]) * db[0] + (corner[1] - q[1]) * db[1] > stub * 0.5;
        if (okA && okB) take([p, corner, q]);
      }
    }
    if (best === null) best = around(n, walls.filter((w) => !mine(w, n)), u, done, price, clear);
    if (best !== null) { out.set(n.id, best); done.push({ need: n, pts: (best as Way).pts }); }
  }
  return out;
}

const inside = (w: Rect, r: Rect): boolean => w.x >= r.x - 0.6 && w.y >= r.y - 0.6 && w.x + w.w <= r.x + r.w + 0.6 && w.y + w.h <= r.y + r.h + 0.6;

/** The least first. */
class Heap {
  private readonly k: number[] = []; private readonly v: number[] = [];
  get size(): number { return this.k.length; }
  get least(): number { return this.k[0]!; }
  push(k: number, v: number): void {
    let i = this.k.length; this.k.push(k); this.v.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p]! <= k) break; this.k[i] = this.k[p]!; this.v[i] = this.v[p]!; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop(): number {
    const out = this.v[0]!; const k = this.k.pop()!; const v = this.v.pop()!; const n = this.k.length;
    if (n === 0) return out;
    let i = 0;
    for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1]! < this.k[c]!) c += 1; if (this.k[c]! >= k) break; this.k[i] = this.k[c]!; this.v[i] = this.v[c]!; i = c; }
    this.k[i] = k; this.v[i] = v;
    return out;
  }
}

/** The way around, on the free lanes between the words (shortest with few bends). */
function around(n: Need, walls: readonly Rect[], u: number, done: readonly { pts: readonly P[] }[], price: (pts: readonly P[], n: Need) => { cost: number; cross: number }, clear: (pts: readonly P[], n: Need) => boolean): Way | null {
  const lane = u * 0.42;
  const near = [...walls, n.a, n.b];
  const lanes = (lo: (r: Rect) => number, hi: (r: Rect) => number, own: readonly number[]): number[] => [...new Set([...own, ...near.flatMap((r) => [lo(r) - lane, hi(r) + lane])].map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
  const xs = lanes((r) => r.x, (r) => r.x + r.w, [n.a.x + n.a.w / 2, n.b.x + n.b.w / 2]);
  const ys = lanes((r) => r.y, (r) => r.y + r.h, [n.a.y + n.a.h / 2, n.b.y + n.b.h / 2]);
  const snap = (list: readonly number[], v: number): number => list.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(list[b]! - v) ? i : b), 0);
  const W = xs.length; const H = ys.length;
  const air = u * 0.28;
  /* which steps of the lanes are taken: to the right of a crossing, and below it */
  const right = new Uint8Array(W * H); const below = new Uint8Array(W * H);
  near.forEach((r, k) => {
    const g = k >= walls.length ? -0.5 : air;
    const [x0, x1, y0, y1] = [r.x - g, r.x + r.w + g, r.y - g, r.y + r.h + g];
    for (let j = 0; j < H; j += 1) {
      const y = ys[j]!; const y2 = ys[j + 1];
      if (y >= y1) break;
      if (y > y0) for (let i = 0; i + 1 < W && xs[i]! < x1; i += 1) if (xs[i + 1]! > x0) right[j * W + i] = 1;
      if (y2 !== undefined && y2 > y0) for (let i = 0; i < W && xs[i]! < x1; i += 1) if (xs[i]! > x0) below[j * W + i] = 1;
    }
  });
  /* no two lines on top of each other */
  for (const d of done) for (let k = 1; k < d.pts.length; k += 1) {
    const [p, q] = [d.pts[k - 1]!, d.pts[k]!];
    if (Math.abs(p[1] - q[1]) < 0.05) { const [lo, hi] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])]; for (let j = 0; j < H; j += 1) if (Math.abs(ys[j]! - p[1]) < 3) for (let i = 0; i + 1 < W; i += 1) if (Math.min(hi, xs[i + 1]!) - Math.max(lo, xs[i]!) > u) right[j * W + i] = 1; }
    else if (Math.abs(p[0] - q[0]) < 0.05) { const [lo, hi] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])]; for (let i = 0; i < W; i += 1) if (Math.abs(xs[i]! - p[0]) < 3) for (let j = 0; j + 1 < H; j += 1) if (Math.min(hi, ys[j + 1]!) - Math.max(lo, ys[j]!) > u) below[j * W + i] = 1; }
  }
  const dist = new Float64Array(W * H * 4); const prev = new Int32Array(W * H * 4);
  let best: Way | null = null;
  for (let sa = 0 as Side; sa < 4; sa = (sa + 1) as Side) {
    const p = portOf(n.a, sa, 0);
    const da = DIR[sa]!;
    const si = da[0] === 0 ? snap(xs, p[0]) : snap(xs, p[0] + da[0] * lane);
    const sj = da[1] === 0 ? snap(ys, p[1]) : snap(ys, p[1] + da[1] * lane);
    /* Dijkstra over (cell, direction) */
    dist.fill(Infinity); prev.fill(-1);
    const start = (sj * W + si) * 4 + sa;
    const heap = new Heap();
    dist[start] = 0; heap.push(0, start);
    while (heap.size > 0) {
      const d = heap.least; const at = heap.pop();
      if (d > dist[at]!) continue;
      if (best !== null && d > (best as Way).cost) break;
      const dir = at % 4; const cell = (at - dir) / 4; const i = cell % W; const j = (cell - i) / W;
      for (let s = 0; s < 4; s += 1) {
        if ((s + 2) % 4 === dir) continue;
        const i2 = i + DIR[s]![0]; const j2 = j + DIR[s]![1];
        if (i2 < 0 || j2 < 0 || i2 >= W || j2 >= H || (s % 2 === 0 ? right[j * W + Math.min(i, i2)] : below[Math.min(j, j2) * W + i]) === 1) continue;
        const next = (j2 * W + i2) * 4 + s;
        const c = d + Math.abs(xs[i2]! - xs[i]!) + Math.abs(ys[j2]! - ys[j]!) + (s === dir ? 0 : u * 3.2);
        if (c < dist[next]!) { dist[next] = c; prev[next] = at; heap.push(c, next); }
      }
    }
    for (let sb = 0 as Side; sb < 4; sb = (sb + 1) as Side) {
      const q = portOf(n.b, sb, 0);
      const db = DIR[sb]!;
      const ei = db[0] === 0 ? snap(xs, q[0]) : snap(xs, q[0] + db[0] * lane);
      const ej = db[1] === 0 ? snap(ys, q[1]) : snap(ys, q[1] + db[1] * lane);
      for (let s = 0; s < 4; s += 1) {
        const end = (ej * W + ei) * 4 + s;
        const d = dist[end]!;
        if (d === Infinity || (best !== null && d > (best as Way).cost)) continue;
        const cells: P[] = [];
        for (let at = end; at >= 0; at = prev[at]!) { const c = (at - (at % 4)) / 4; cells.unshift([xs[c % W]!, ys[(c - (c % W)) / W]!]); }
        /* the first and last piece on the line of the port itself */
        const pts = clean([p, ...cells.map((c, i2): P => (i2 === 0 ? (da[0] === 0 ? [p[0], c[1]] : [c[0], p[1]]) : i2 === cells.length - 1 ? (db[0] === 0 ? [q[0], c[1]] : [c[0], q[1]]) : c)), q]);
        if (!clear(pts, n)) continue;
        const c = price(pts, n);
        if (best === null || c.cost < (best as Way).cost) best = { pts, ...c };
      }
    }
  }
  return best;
}
