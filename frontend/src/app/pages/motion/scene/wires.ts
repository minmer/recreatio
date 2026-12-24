/**
 * 2026-12-20 — CONNECTIONS AT RIGHT ANGLES, as on a circuit diagram (`"link": { "corners": true }` of a kind): from port to
 * port with as few corners as possible, out of a part on the side where its port is, around the other parts and not close
 * past a joint it does not belong to (that would look like a connection). Pure: the same places give the same way.
 *
 * 2026-12-24 (SCREEN §8) — NEVER BEHIND A PART: when none of the few quick ways (one corner, two corners) keeps clear of every part, the
 * way is searched on a grid of the parts' edges (a small margin around each), so that a wire the learner draws goes around a part
 * that stands between its ends. A way the quick tries already found stays as it was.
 */

export type Point = readonly [number, number];
export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** How far a connection goes straight out of a port before it may turn. */
const OUT = 12;

/** Does the (horizontal or vertical) piece p → q run through the inside of a box? */
function through([x1, y1]: Point, [x2, y2]: Point, b: Box): boolean {
  const e = 1;
  return Math.max(x1, x2) > b.x + e && Math.min(x1, x2) < b.x + b.w - e && Math.max(y1, y2) > b.y + e && Math.min(y1, y2) < b.y + b.h - e;
}

const wider = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });
const holds = (b: Box, [x, y]: Point): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

const side = (p: Point, q: Point): Point => [Math.sign(Math.round((q[0] - p[0]) * 10)), Math.sign(Math.round((q[1] - p[1]) * 10))];

/**
 * @param outA,outB the side a port is on (`[0, 0]`: a joint — every side is as good)
 * @param boxes what is in the way: all parts (their own ends too — a wire does not run back through its part)
 */
export function corners(a: Point, outA: Point, b: Point, outB: Point, boxes: readonly Box[]): Point[] {
  const dx = Math.abs(a[0] - b[0]);
  const dy = Math.abs(a[1] - b[1]);
  const tries: Point[][] = [];
  if (dx < 1 || dy < 1) tries.push([a, b]);
  else tries.push([a, [b[0], a[1]], b], [a, [a[0], b[1]], b]);
  const xs = [(a[0] + b[0]) / 2, a[0] + OUT, a[0] - OUT, b[0] + OUT, b[0] - OUT];
  const ys = [(a[1] + b[1]) / 2, a[1] + OUT, a[1] - OUT, b[1] + OUT, b[1] - OUT];
  for (const o of boxes) { xs.push(o.x - OUT / 2, o.x + o.w + OUT / 2); ys.push(o.y - OUT / 2, o.y + o.h + OUT / 2); }
  const close = boxes.map((o) => wider(o, OUT / 2)).map((o) => (holds(o, a) || holds(o, b) ? null : o));
  const near = (v: number, p: number, q: number) => v > Math.min(p, q) - 90 && v < Math.max(p, q) + 90;
  for (const x of new Set(xs.map(Math.round))) if (near(x, a[0], b[0])) tries.push([a, [x, a[1]], [x, b[1]], b]);
  for (const y of new Set(ys.map(Math.round))) if (near(y, a[1], b[1])) tries.push([a, [a[0], y], [b[0], y], b]);
  let best = tries[0]!;
  let least = Infinity;
  for (const raw of tries) {
    /* Two corners in one place are none. */
    const way = raw.filter((p, i) => i === 0 || i === raw.length - 1 || Math.hypot(p[0] - raw[i - 1]![0], p[1] - raw[i - 1]![1]) >= 1);
    let cost = (way.length - 2) * 14;
    for (let i = 1; i < way.length; i += 1) {
      const [p, q] = [way[i - 1]!, way[i]!];
      cost += (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])) * 0.2;
      if (cost >= least) break;
      boxes.forEach((o, k) => { if (through(p, q, o)) cost += 300; else if (close[k] !== null && through(p, q, close[k]!)) cost += 40; });
    }
    if (cost >= least) continue;
    const first = side(way[0]!, way[1]!);
    const last = side(way[way.length - 1]!, way[way.length - 2]!);
    for (const [go, out] of [[first, outA], [last, outB]] as const) { const along = go[0] * out[0] + go[1] * out[1]; cost += along < 0 ? 250 : along === 0 && (out[0] !== 0 || out[1] !== 0) ? 10 : 0; }
    if (cost < least) { least = cost; best = way; }
  }
  if (crosses(best, a, b, boxes)) {
    const way = around(a, outA, b, outB, boxes);
    if (way !== null && !crosses(way, a, b, boxes)) return way;
  }
  return best.map((p) => [p[0], p[1]] as const);
}

/** Strictly inside a box (an end of a wire inside a joint's small box does not make that box a wall). */
const inside = (o: Box, [x, y]: Point): boolean => x > o.x + 1 && x < o.x + o.w - 1 && y > o.y + 1 && y < o.y + o.h - 1;

/** Does a way run through a part (not counting a box an end lies inside)? */
function crosses(way: readonly Point[], a: Point, b: Point, boxes: readonly Box[]): boolean {
  const walls = boxes.filter((o) => !inside(o, a) && !inside(o, b));
  for (let i = 1; i < way.length; i += 1) if (walls.some((o) => through(way[i - 1]!, way[i]!, o))) return true;
  return false;
}

/**
 * THE WAY AROUND: the cheapest way at right angles on the grid of the lines beside the parts (each part's edges, half of `OUT` away),
 * the ends and the points straight out of their ports. Costs as above: length, a corner, close past a part, leaving a port backwards.
 * `null`: no way inside the window around the two ends (or too many lines to search quickly).
 */
function around(a: Point, outA: Point, b: Point, outB: Point, boxes: readonly Box[]): Point[] | null {
  const m = OUT / 2;
  const walls = boxes.filter((o) => !inside(o, a) && !inside(o, b));
  const pad = 160;
  const x0 = Math.min(a[0], b[0]) - pad, x1 = Math.max(a[0], b[0]) + pad, y0 = Math.min(a[1], b[1]) - pad, y1 = Math.max(a[1], b[1]) + pad;
  const near = walls.filter((o) => o.x < x1 && o.x + o.w > x0 && o.y < y1 && o.y + o.h > y0);
  const line = (vs: number[]): number[] => [...new Set(vs.map((v) => Math.round(v * 100) / 100))].sort((p, q) => p - q);
  const xs = line([a[0], b[0], a[0] + outA[0] * OUT, b[0] + outB[0] * OUT, ...near.flatMap((o) => [o.x - m, o.x + o.w + m])]);
  const ys = line([a[1], b[1], a[1] + outA[1] * OUT, b[1] + outB[1] * OUT, ...near.flatMap((o) => [o.y - m, o.y + o.h + m])]);
  const nx = xs.length, ny = ys.length;
  if (nx * ny > 9000) return null;
  const ia = xs.indexOf(Math.round(a[0] * 100) / 100), ja = ys.indexOf(Math.round(a[1] * 100) / 100);
  const ib = xs.indexOf(Math.round(b[0] * 100) / 100), jb = ys.indexOf(Math.round(b[1] * 100) / 100);
  if (ia < 0 || ja < 0 || ib < 0 || jb < 0) return null;
  const close = near.map((o) => wider(o, m));
  /* the price of one step between two neighbouring lines (Infinity: through a part) */
  const price = (p: Point, q: Point): number => {
    const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (near.some((o) => inside(o, mid))) return Infinity;
    const len = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    return len * 0.2 + (close.some((o) => mid[0] > o.x + 0.5 && mid[0] < o.x + o.w - 0.5 && mid[1] > o.y + 0.5 && mid[1] < o.y + o.h - 0.5) ? 40 : 0);
  };
  const DIRS: readonly Point[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const leave = (go: Point, out: Point): number => { const along = go[0] * out[0] + go[1] * out[1]; return along < 0 ? 250 : along === 0 && (out[0] !== 0 || out[1] !== 0) ? 10 : 0; };
  /* state: (i, j, the direction it came in; 4 = the start) */
  const key = (i: number, j: number, d: number) => (j * nx + i) * 5 + d;
  const cost = new Float64Array(nx * ny * 5).fill(Infinity);
  const from = new Int32Array(nx * ny * 5).fill(-1);
  const heap: [number, number][] = [];
  const push = (c: number, k: number) => { heap.push([c, k]); let i = heap.length - 1; while (i > 0) { const up = (i - 1) >> 1; if (heap[up]![0] <= heap[i]![0]) break; [heap[up], heap[i]] = [heap[i]!, heap[up]!]; i = up; } };
  const pop = (): [number, number] => {
    const top = heap[0]!; const last = heap.pop()!;
    if (heap.length > 0) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < heap.length && heap[l]![0] < heap[s]![0]) s = l; if (r < heap.length && heap[r]![0] < heap[s]![0]) s = r; if (s === i) break; [heap[s], heap[i]] = [heap[i]!, heap[s]!]; i = s; } }
    return top;
  };
  const start = key(ia, ja, 4);
  cost[start] = 0;
  push(0, start);
  let end = -1;
  while (heap.length > 0) {
    const [c, k] = pop();
    if (c > cost[k]!) continue;
    const d = k % 5, cell = (k - d) / 5, i = cell % nx, j = (cell - i) / nx;
    if (i === ib && j === jb) { end = k; break; }
    for (let nd = 0; nd < 4; nd += 1) {
      const go = DIRS[nd]!;
      const ni = i + go[0], nj = j + go[1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const step = price([xs[i]!, ys[j]!], [xs[ni]!, ys[nj]!]);
      if (step === Infinity) continue;
      let next = c + step + (d === 4 ? leave(go, outA) : d !== nd ? 14 : 0);
      if (ni === ib && nj === jb) next += leave([-go[0], -go[1]], outB);
      const nk = key(ni, nj, nd);
      if (next < cost[nk]!) { cost[nk] = next; from[nk] = k; push(next, nk); }
    }
  }
  if (end < 0) return null;
  const cells: Point[] = [];
  for (let k = end; k >= 0; k = from[k]!) { const cell = (k - (k % 5)) / 5; cells.push([xs[cell % nx]!, ys[(cell - (cell % nx)) / nx]!]); if (k === start) break; }
  cells.reverse();
  /* the exact ends, and no point in the middle of a straight piece */
  cells[0] = [a[0], a[1]];
  cells[cells.length - 1] = [b[0], b[1]];
  const way: Point[] = [];
  for (const p of cells) {
    const n = way.length;
    if (n > 0 && Math.abs(way[n - 1]![0] - p[0]) < 1e-9 && Math.abs(way[n - 1]![1] - p[1]) < 1e-9) continue;
    if (n >= 2) { const [u, v] = [way[n - 2]!, way[n - 1]!]; if ((Math.abs(u[0] - v[0]) < 1e-9 && Math.abs(v[0] - p[0]) < 1e-9) || (Math.abs(u[1] - v[1]) < 1e-9 && Math.abs(v[1] - p[1]) < 1e-9)) { way[n - 1] = p; continue; } }
    way.push(p);
  }
  return way;
}
