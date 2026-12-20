/**
 * 2026-12-20 — CONNECTIONS AT RIGHT ANGLES, as on a circuit diagram (`"link": { "corners": true }` of a kind): from port to
 * port with as few corners as possible, out of a part on the side where its port is, around the other parts and not close
 * past a joint it does not belong to (that would look like a connection). Pure: the same places give the same way.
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
  return best.map((p) => [p[0], p[1]] as const);
}
