/**
 * ORBIS TOWN — WHO IS ON THE WAY (pure): every house that is won has one resident, its guardian. He goes along the lanes to the houses his tower needs, one
 * after the other, and home again; only to those that stand already, and nowhere else. Who has none to go to stays at home (rule W13). Where somebody is, is a function of the clock alone (as `m3Walkers` of the earlier world): nothing is kept, and every device
 * shows the same. A cart drives between two markets only where somebody lives in both quarters and towers need each other across.
 */

import { chance, more } from '../../place/shapes';
import type { TownPlan } from './plan';

export interface Walk {
  /** The tower of the resident; `null`: a cart. */
  readonly tower: string | null;
  readonly lot: number;
  /** Corners of the way with the seconds at which each is reached; at a stop the same place stands twice. */
  readonly line: readonly (readonly [x: number, y: number, t: number])[];
  readonly length: number;
}
export interface Stand { readonly walk: Walk; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; /** Ways gone, for the feet; −1: stands. */ readonly gone: number }

interface Node { readonly x: number; readonly y: number; readonly to: { readonly n: number; readonly l: number }[] }
const SPEED = 7.5, CART = 9, ROUND = 4;
const far = (ax: number, ay: number, bx: number, by: number): number => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);

/** The lanes as one net. Where a market lies, its lanes meet round the well. */
export class Net {
  readonly nodes: Node[] = [];
  private readonly market: number[][] = [];
  constructor(plan: TownPlan) {
    const known = new Map<string, number>();
    const at = (x: number, y: number): number => { const k = `${Math.round(x)},${Math.round(y)}`; let n = known.get(k); if (n === undefined) { n = this.nodes.length; known.set(k, n); this.nodes.push({ x, y, to: [] }); } return n; };
    const tie = (a: number, b: number): void => { if (a === b) return; const A = this.nodes[a]!, B = this.nodes[b]!, l = far(A.x, A.y, B.x, B.y); A.to.push({ n: b, l }); B.to.push({ n: a, l }); };
    const ends: number[] = [];
    for (const l of plan.lanes) { let had = -1; l.line.forEach(([x, y], i) => { const n = at(x, y); if (had >= 0) tie(had, n); had = n; if (i === 0 || i === l.line.length - 1) ends.push(n); }); }
    for (const q of plan.quarters) {
      const m = q.market, ring = [[0.45, 0.1], [0.1, 0.45], [-0.45, 0.1], [-0.25, -0.4], [0.25, -0.4]].map(([a, b]) => at(m.x + a! * m.r, m.y + b! * m.r));
      ring.forEach((n, i) => tie(n, ring[(i + 1) % ring.length]!));
      for (const n of new Set(ends)) { const N = this.nodes[n]!; if (!ring.includes(n) && far(N.x, N.y, m.x, m.y) < m.r + 8) tie(n, [...ring].sort((a, b) => far(this.nodes[a]!.x, this.nodes[a]!.y, N.x, N.y) - far(this.nodes[b]!.x, this.nodes[b]!.y, N.x, N.y))[0]!); }
      this.market.push(ring);
    }
    /* An end that touches another lane between its corners belongs to it. */
    for (const n of new Set(ends)) { const N = this.nodes[n]!; if (N.to.length > 1) continue; let best = -1, least = 12; this.nodes.forEach((o, i) => { const d = far(o.x, o.y, N.x, N.y); if (i !== n && d < least && !N.to.some((t) => t.n === i)) { least = d; best = i; } }); if (best >= 0) tie(n, best); }
  }
  near(x: number, y: number): number { let best = 0, least = Infinity; this.nodes.forEach((o, i) => { const d = (o.x - x) ** 2 + (o.y - y) ** 2; if (d < least && o.to.length > 0) { least = d; best = i; } }); return best; }
  middle(quarter: number, lot: number): number { const r = this.market[quarter]!; return r[Math.floor(lot * r.length)]!; }
  /** The shortest way; `null`: none leads there. */
  way(from: number, to: number): number[] | null {
    const cost = new Map<number, number>([[from, 0]]), back = new Map<number, number>(), heap: [number, number][] = [[0, from]], goal = this.nodes[to]!, done = new Set<number>();
    while (heap.length > 0) {
      const top = heap[0]!, last = heap.pop()!;
      if (heap.length > 0) { heap[0] = last; for (let i = 0; ;) { const a = i * 2 + 1, b = a + 1, k = b < heap.length && heap[b]![0] < heap[a]![0] ? b : a; if (k >= heap.length || heap[k]![0] >= heap[i]![0]) break; [heap[i], heap[k]] = [heap[k]!, heap[i]!]; i = k; } }
      const n = top[1];
      if (n === to) { const out = [n]; for (let k = n; back.has(k);) { k = back.get(k)!; out.push(k); } return out.reverse(); }
      if (done.has(n)) continue;
      done.add(n);
      for (const e of this.nodes[n]!.to) {
        const c = cost.get(n)! + e.l; if (c >= (cost.get(e.n) ?? Infinity)) continue;
        cost.set(e.n, c); back.set(e.n, n);
        const o = this.nodes[e.n]!; heap.push([c + far(o.x, o.y, goal.x, goal.y), e.n]);
        for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[i], heap[p]] = [heap[p]!, heap[i]!]; i = p; }
      }
    }
    return null;
  }
}

export interface Lives { /** Houses somebody lives in. */ readonly homes: ReadonlySet<string>; /** Houses that stand: won, also where something waits to be repeated. */ readonly stand: ReadonlySet<string>; readonly needs: (id: string) => readonly string[]; readonly most: number }

export function walksOf(plan: TownPlan, net: Net, lives: Lives): Walk[] {
  const out: Walk[] = [];
  const door = (i: number): readonly [number, number] => { const p = plan.plots[i]!; return [p.x + p.dx * (p.d / 2 + 1), p.y + p.dy * (p.d / 2 + 1)]; };
  const add = (tower: string | null, lot: number, stops: readonly (readonly [node: number, x: number, y: number, wait: number])[], speed: number): void => {
    const line: [number, number, number][] = []; let t = 0;
    const put = (x: number, y: number): void => { const a = line[line.length - 1]; if (a !== undefined) t += far(a[0], a[1], x, y) / speed; line.push([x, y, t]); };
    for (let i = 0; i < stops.length; i += 1) {
      const a = stops[i]!, b = stops[(i + 1) % stops.length]!, way = net.way(a[0], b[0]);
      if (way === null) return;
      put(a[1], a[2]); t += a[3]; line.push([a[1], a[2], t]);
      /* On the right side of the lane, like everybody. */
      way.forEach((n, k) => { const N = net.nodes[n]!, P = net.nodes[way[Math.max(0, k - 1)]!]!, Q = net.nodes[way[Math.min(way.length - 1, k + 1)]!]!, l = Math.max(0.01, far(P.x, P.y, Q.x, Q.y)), s = tower === null ? 0 : 0.9 + lot * 1.2; put(N.x + ((Q.y - P.y) / l) * s, N.y - ((Q.x - P.x) / l) * s); });
    }
    put(stops[0]![1], stops[0]![2]);
    if (t > 1) out.push({ tower, lot, line, length: t });
  };
  const homes = [...plan.at].filter(([id]) => lives.homes.has(id)).sort((a, b) => plan.plots[a[1]]!.far - plan.plots[b[1]]!.far || (a[0] < b[0] ? -1 : 1));
  /* Carts first: they say which quarters need each other. */
  const lived = new Set(homes.map(([, i]) => plan.plots[i]!.quarter));
  for (const l of plan.lanes) {
    if (l.kind !== 'road' || l.needs === 0) continue;
    const [a, b] = l.between; if (a === undefined || b === undefined || !lived.has(a) || !lived.has(b)) continue;
    if (out.length >= 6) break;
    const lot = chance(`cart${a},${b}`), A = net.middle(a, lot), B = net.middle(b, more(lot, 1)), P = net.nodes[A]!, Q = net.nodes[B]!;
    add(null, lot, [[A, P.x, P.y, 9], [B, Q.x, Q.y, 9]], CART);
  }
  for (const [id, i] of homes) {
    if (out.length >= lives.most) break;
    const need = lives.needs(id).filter((n) => n !== id && lives.stand.has(n) && plan.at.has(n)); if (need.length === 0) continue;
    const lot = chance(`${id}?`), [x, y] = door(i), here = net.near(x, y), stops: [number, number, number, number][] = [[here, x, y, 5 + 20 * lot]];
    /* All of them in turn, from where the lot says; of very many only some, so that one sees him come home. */
    const first = Math.floor(more(lot, 1) * need.length);
    for (let k = 0; k < Math.min(ROUND, need.length); k += 1) { const [a, b] = door(plan.at.get(need[(first + k) % need.length]!)!); stops.push([net.near(a, b), a, b, 4 + 8 * more(lot, 2 + k)]); }
    add(id, lot, stops, SPEED * (0.85 + 0.3 * more(lot, 7)));
  }
  return out;
}

/** Where somebody is at this moment (seconds). */
export function standAt(walk: Walk, clock: number): Stand {
  const t = (((clock + walk.lot * walk.length) % walk.length) + walk.length) % walk.length, { line } = walk;
  let a = 0, b = line.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (line[m]![2] <= t) a = m; else b = m; }
  const A = line[a]!, B = line[b]!, k = B[2] - A[2] < 1e-6 ? 0 : (t - A[2]) / (B[2] - A[2]), l = far(A[0], A[1], B[0], B[1]);
  if (l < 0.05) { const Z = line[Math.max(0, a - 1)]!, d = Math.max(0.01, far(Z[0], Z[1], A[0], A[1])); return { walk, x: A[0], y: A[1], dx: (A[0] - Z[0]) / d, dy: (A[1] - Z[1]) / d, gone: -1 }; }
  return { walk, x: A[0] + (B[0] - A[0]) * k, y: A[1] + (B[1] - A[1]) * k, dx: (B[0] - A[0]) / l, dy: (B[1] - A[1]) / l, gone: t };
}
