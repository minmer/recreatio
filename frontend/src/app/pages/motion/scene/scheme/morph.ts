/**
 * WHAT TRAVELS WHEN ONE PICTURE BECOMES ANOTHER (pure) — the same thing on both sides, found by what it IS (`key`), never by its words.
 * Everything between two pictures is worked out here: where an element is at a moment, and how a line stays attached to its two ends
 * while they move. The stage only draws it.
 */

import type { Rect } from '../wordLayout';
import type { Laid, LaidLink, LaidText } from './layout';
import { lengthOf, type P } from './route';
import type { Scheme } from './scheme';

/** What an item of a scheme is, over all schemes. */
export function keyOf(s: Scheme, id: string): string {
  const i = id.indexOf('/');
  const x = s.items.find((k) => k.id === (i < 0 ? id : id.slice(0, i)));
  if (i < 0) return x?.key ?? `${s.id}#${id}`;
  const inner = id.slice(i + 1);
  return x?.child?.items.find((k) => k.id === inner)?.key ?? `${x?.child?.id ?? s.id}#${inner}`;
}
/** The same for a piece of text: the words of an item, its small word, its source, a heading of a row. */
export function textKey(s: Scheme, q: Pick<LaidText, 'id' | 'of' | 'key'>): string {
  if (q.id === '#title') return s.key ?? `${s.id}#`;
  /* the way back is the title of the board one came from; the thought of a board is the thought of the child it was */
  if (q.id === '#back') return q.key ?? '#back';
  if (q.id === '#short') return `${s.key ?? `${s.id}#`}~short`;
  if (q.of === '') return `${s.id}|${q.id}`;
  return q.id === q.of ? q.key ?? keyOf(s, q.of) : `${keyOf(s, q.of)}~${q.id.slice(q.id.indexOf('#') + 1)}`;
}

export interface Side { readonly scheme: Scheme; readonly laid: Laid }
/** new text id → old text id, new item id → old item id. */
export interface Pairs {
  readonly texts: ReadonlyMap<string, string>; readonly blocks: ReadonlyMap<string, string>;
  /** Going in (or out): the thing of the parent that opens or closes, as an item of the parent. Everything else moves away from it, or comes from it. */
  readonly way?: 'in' | 'out'; readonly through?: string;
}

/**
 * The same thing on both sides. If one side holds the other (a child is opened, or closed again), what lies inside that child comes
 * first: a card that also stands elsewhere on the parent stays there.
 */
export function pairUp(a: Side, b: Side): Pairs {
  const holder = (outer: Scheme, inner: Scheme): string | null => (inner.key === undefined ? null : outer.items.find((x) => x.key === inner.key || x.opens === inner.id)?.id ?? null);
  const opened = holder(a.scheme, b.scheme);
  const closed = opened === null ? holder(b.scheme, a.scheme) : null;
  const near = (id: string, root: string | null): number => (root !== null && (id === root || id.startsWith(`${root}/`) || id.startsWith(`${root}#`)) ? 0 : 1);
  const match = <T extends { readonly id: string; readonly k: string }>(from: readonly T[], to: readonly T[]): Map<string, string> => {
    const by = new Map<string, T[]>();
    for (const x of [...from].sort((p, q) => near(p.id, opened) - near(q.id, opened))) by.set(x.k, [...(by.get(x.k) ?? []), x]);
    const out = new Map<string, string>();
    for (const x of [...to].sort((p, q) => near(p.id, closed) - near(q.id, closed))) { const l = by.get(x.k); const had = l?.shift(); if (had !== undefined) out.set(x.id, had.id); }
    return out;
  };
  const texts = (s: Side) => s.laid.texts.map((q) => ({ id: q.id, k: textKey(s.scheme, q) }));
  const blocks = (s: Side) => [...s.laid.boxes.keys()].map((id) => ({ id, k: keyOf(s.scheme, id) }));
  return { texts: match(texts(a), texts(b)), blocks: match(blocks(a), blocks(b)), ...(opened !== null ? { way: 'in' as const, through: opened } : closed !== null ? { way: 'out' as const, through: closed } : {}) };
}

/** How far the rest goes: away from the opened thing (nearer to it on the way out), and from where the new comes. */
export const AWAY = { in: { leave: 1.5, come: 0.72 }, out: { leave: 0.72, come: 1.35 } } as const;
/** A box seen from a point, nearer or farther. */
export const seenFrom = (r: Rect, o: P, f: number): Rect => ({ x: o[0] + (r.x - o[0]) * f, y: o[1] + (r.y - o[1]) * f, w: r.w * f, h: r.h * f });

/** The curve of a change of board, cubic-bezier(.6, 0, .2, 1): gentle at both ends, and slow where one arrives. */
export const travel = (t: number): number => {
  if (t <= 0) return 0; if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 8; i += 1) { const x = 3 * (1 - u) ** 2 * u * 0.6 + 3 * (1 - u) * u * u * 0.2 + u ** 3 - t; const d = 1.8 * (1 - u) ** 2 - 2.4 * (1 - u) * u + 1.2 * (1 - u) * u + 2.4 * u * u; if (Math.abs(x) < 1e-5 || Math.abs(d) < 1e-6) break; u = Math.max(0, Math.min(1, u - x / d)); }
  return 3 * (1 - u) * u * u + u ** 3;
};
/** Gentle at both ends. */
export const glide = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; };
export const part = (t: number, from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const mixRect = (a: Rect, b: Rect, k: number): Rect => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });

/** The point of a box carried along when the box has become another. */
export const carry = (p: P, from: Rect, to: Rect): P => [from.w < 0.5 ? to.x + to.w / 2 : to.x + ((p[0] - from.x) / from.w) * to.w, from.h < 0.5 ? to.y + to.h / 2 : to.y + ((p[1] - from.y) / from.h) * to.h];

/** `n` points evenly along a line. */
export function resample(pts: readonly P[], n: number): P[] {
  const total = lengthOf(pts);
  const out: P[] = [];
  let i = 1; let run = 0;
  for (let k = 0; k < n; k += 1) {
    const want = (total * k) / (n - 1);
    while (i < pts.length - 1 && run + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]) < want) { run += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); i += 1; }
    const [a, b] = [pts[i - 1]!, pts[i] ?? pts[i - 1]!];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const f = Math.max(0, Math.min(1, (want - run) / d));
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

/** A line whose two ends have moved: its start goes with the one, its end with the other, the rest in between. */
export function attached(pts: readonly P[], a: readonly [Rect, Rect] | null, b: readonly [Rect, Rect] | null): P[] {
  if (a === null && b === null) return [...pts];
  const total = lengthOf(pts) || 1;
  let run = 0;
  return pts.map((p, i) => {
    if (i > 0) run += Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]);
    const u = run / total;
    const s = a === null ? p : carry(p, a[0], a[1]); const e = b === null ? p : carry(p, b[0], b[1]);
    return [mix(s[0], e[0], u), mix(s[1], e[1], u)];
  });
}

/** The first `k` (0 … 1) of a line: it grows from its source to its target. */
export function grown(pts: readonly P[], k: number): P[] {
  if (k >= 1) return [...pts];
  const want = lengthOf(pts) * Math.max(0, k);
  const out: P[] = [pts[0]!];
  let run = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (run + d >= want) { const f = d === 0 ? 0 : (want - run) / d; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); return out; }
    out.push(b); run += d;
  }
  return out;
}

/** The path of a line with soft corners. */
export function pathOf(pts: readonly P[], radius: number): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  if (pts.length === 0) return '';
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [a, b, c] = [pts[i - 1]!, pts[i]!, pts[i + 1]!];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const m = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const r = Math.min(radius, n / 2, m / 2);
    d += `L${f(b[0] - ((b[0] - a[0]) / n) * r)} ${f(b[1] - ((b[1] - a[1]) / n) * r)}Q${f(b[0])} ${f(b[1])} ${f(b[0] + ((c[0] - b[0]) / m) * r)} ${f(b[1] + ((c[1] - b[1]) / m) * r)}`;
  }
  const last = pts[pts.length - 1]!;
  return `${d}L${f(last[0])} ${f(last[1])}`;
}

/** The pieces of a line on both sides of a gap (its words, its sign). */
export function gapped(pts: readonly P[], hole: Rect | null): P[][] {
  if (hole === null) return [[...pts]];
  const out: P[][] = [];
  let now: P[] = [];
  const inside = (p: P) => p[0] > hole.x && p[0] < hole.x + hole.w && p[1] > hole.y && p[1] < hole.y + hole.h;
  /* fine steps: exact enough for a gap, and it holds for arcs too */
  for (let i = 0; i < pts.length; i += 1) {
    if (i > 0) {
      const [a, b] = [pts[i - 1]!, pts[i]!];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      for (let k = 1; k < n; k += 1) {
        const p: P = [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)];
        const was = k === 1 ? a : [mix(a[0], b[0], (k - 1) / n), mix(a[1], b[1], (k - 1) / n)] as P;
        if (inside(p) !== inside(was)) { if (inside(p)) { now.push(was); if (now.length > 1) out.push(now); now = []; } else now = [p]; }
      }
    }
    if (!inside(pts[i]!)) now.push(pts[i]!);
  }
  if (now.length > 1) out.push(now);
  return out;
}

/** The same connection on both sides: between the same two things, of the same kind. */
export function linkPairs(a: Side, b: Side, pairs: Pairs): Map<string, LaidLink> {
  const out = new Map<string, LaidLink>();
  for (const l of b.laid.links) {
    const [f, t] = [pairs.blocks.get(l.from), pairs.blocks.get(l.to)];
    if (f === undefined || t === undefined) continue;
    const had = a.laid.links.find((k) => k.kind === l.kind && k.from === f && k.to === t);
    if (had !== undefined) out.set(l.id, had);
  }
  return out;
}
