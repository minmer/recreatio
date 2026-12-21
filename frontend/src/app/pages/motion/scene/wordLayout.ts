/**
 * 2026-12-21 — THE WORDS OF A SCENE ON A BENCH, LAID OUT FOR THE SCREEN: zooming makes the parts larger, not the words. At every zoom
 * the captions, numbers and states have a size to read (12 px and more on the screen, never much more than text), and find their place
 * anew: under the part or beside it as always, else above, on the other side, at a corner — wherever no part and no other word lies.
 *
 * <code>
 *   no room for a caption      it gives way: the symbol speaks alone; the chosen part always says its words
 *   no room for a state        it is said all the same, in place of the caption (something burnt is never kept quiet)
 *   the same place as before   as long as it is free — words do not jump while one drags or something runs
 * </code>
 *
 * Pure geometry (scene coordinates); `run.ts` `layWords` gathers the parts, `draw.ts` writes what stands here.
 */

export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Pt = readonly [number, number];

/** Something with words: a part (its box around `x`, `y`) or a connection (its line; `x`, `y` its middle). */
export interface Worded {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The line of a connection. */
  readonly path: readonly Pt[] | null;
  /** Caption lines with the width of the widest (a connection: its relation words). */
  readonly caption: readonly string[];
  readonly captionWidth: number;
  /** The width of the pill of its number, of its state (0: none). */
  readonly num: number;
  readonly state: number;
  /** Stands upright: beside it first. */
  readonly upright: boolean;
  /** Chosen: its words are shown whatever happens. */
  readonly chosen: boolean;
  /** The places it lies in: its words may stand on them. */
  readonly on?: readonly string[];
}

/** Where a word stands, from the middle of its part (a part that is dragged takes its words along). */
export interface Spot { readonly dx: number; readonly dy: number; readonly anchor: 'start' | 'middle' | 'end'; readonly side: number }
export interface Words { readonly caption: Spot | null; readonly num: Spot | null; readonly state: Spot | null }

const LINE = 1.15;
const PILL = 1.45;

const over = (a: Rect, b: Rect): number => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w <= 0 || h <= 0 ? 0 : (w * h) / Math.max(1e-9, a.w * a.h);
};

/** Does the segment cross the box? */
function crosses(r: Rect, a: Pt, b: Pt): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [p, d, lo, hi] of [[a[0], b[0] - a[0], r.x, r.x + r.w], [a[1], b[1] - a[1], r.y, r.y + r.h]] as const) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const u = (lo - p) / d;
    const v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}

/** The point at `k` (0–1) of a line, and its direction there. */
function along(path: readonly Pt[], k: number): { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number } {
  const lens = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i]![0], q[1] - path[i]![1]));
  let left = lens.reduce((a, b) => a + b, 0) * k;
  for (let i = 0; i < lens.length; i += 1) {
    const len = lens[i]!;
    if (len > 0 && (len >= left || i === lens.length - 1)) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const f = Math.min(1, left / len);
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len };
    }
    left -= len;
  }
  return { x: path[0]?.[0] ?? 0, y: path[0]?.[1] ?? 0, dx: 1, dy: 0 };
}

/** The middle of a connection's line. */
export const middleOf = (path: readonly Pt[]): Pt => { const m = along(path, 0.5); return [m.x, m.y]; };

type Kind = 'caption' | 'num' | 'state';
interface Candidate { readonly box: Rect; readonly anchor: Spot['anchor'] }

/** Around a part: under, above, right, left, then the corners — which one first depends on the word and on how the part stands. */
function around(o: Worded, kind: Kind, w: number, h: number, size: number, below: Rect | null): Candidate[] {
  const gx = o.w / 2 + size * (kind === 'caption' ? 0.2 : 0.3);
  const gy = o.h / 2 + size * (kind === 'num' ? 0.22 : 0.13);
  const at = (cx: number, cy: number, anchor: Spot['anchor'] = 'middle'): Candidate => ({ box: { x: o.x + cx - w / 2, y: o.y + cy - h / 2, w, h }, anchor });
  const under = at(0, gy + h / 2);
  const above = at(0, -gy - h / 2);
  const right = at(gx + w / 2, 0, 'start');
  const left = at(-gx - w / 2, 0, 'end');
  const corners = [at(gx + w / 2, o.h / 2, 'start'), at(gx + w / 2, -o.h / 2, 'start'), at(-gx - w / 2, o.h / 2, 'end'), at(-gx - w / 2, -o.h / 2, 'end')];
  /* the state goes under the caption, at its side */
  const next: Candidate[] = below === null ? [] : [{ box: { x: o.upright ? below.x : below.x + below.w / 2 - w / 2, y: below.y + below.h + size * 0.18, w, h }, anchor: 'middle' }];
  if (kind === 'num') return [above, right, left, under, ...corners];
  return o.upright ? [...next, right, left, under, above, ...corners] : [...next, under, above, right, left, ...corners];
}

/** Along a connection: the relation's words on the line, a number at one side, a state at the other. */
function beside(o: Worded, kind: Kind, w: number, h: number, size: number): Candidate[] {
  const out: Candidate[] = [];
  const first = kind === 'num' ? 1 : -1;
  for (const k of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const m = along(o.path!, k);
    const put = (x: number, y: number) => out.push({ box: { x: x - w / 2, y: y - h / 2, w, h }, anchor: 'middle' });
    if (kind === 'caption') { put(m.x, m.y - size * 0.2); continue; }
    /* far enough that the pill does not lie on the line, however wide it is */
    const off = Math.max(size * 1.15, Math.abs(m.dy) * (w / 2 + size * 0.3) + Math.abs(m.dx) * (h / 2 + size * 0.3));
    for (const s of [first, -first]) put(m.x - m.dy * off * s, m.y + m.dx * off * s);
  }
  return out;
}

export interface WordsInput {
  /** The size of the words (scene units). */
  readonly size: number;
  readonly frame: Rect;
  readonly things: readonly Worded[];
  /** Far away: only what is chosen (and what is wrong) says something. */
  readonly far: boolean;
}

export function layoutWords(input: WordsInput, before: ReadonlyMap<string, Words> | null): Map<string, Words> {
  const { size, frame, things } = input;
  const boxes = things.filter((o) => o.path === null).map((o) => ({ id: o.id, r: { x: o.x - o.w / 2, y: o.y - o.h / 2, w: o.w, h: o.h } }));
  const lines = things.filter((o) => o.path !== null);
  const said: Rect[] = [];
  const cost = (o: Worded, r: Rect): number => {
    let c = 0;
    for (const b of boxes) if (b.id !== o.id && o.on?.includes(b.id) !== true) { const k = over(r, b.r); if (k > 0.04) c += 20 + 40 * k; }
    for (const s of said) { const k = over(r, s); if (k > 0.02) c += 20 + 40 * k; }
    const out = 1 - over(r, frame);
    if (out > 0.02) c += out > 0.25 ? 20 + 40 * out : 3;
    for (const l of lines) {
      if (l.id === o.id) continue;
      for (let i = 1; i < l.path!.length; i += 1) if (crosses(r, l.path![i - 1]!, l.path![i]!)) { c += 1.6; break; }
    }
    return c;
  };
  const best = (o: Worded, list: readonly Candidate[], was: Spot | null | undefined): { readonly c: Candidate; readonly cost: number; readonly side: number } | null => {
    let found: { c: Candidate; cost: number; side: number } | null = null;
    list.forEach((c, i) => {
      const own = cost(o, c.box) + i * 0.5 - (was?.side === i ? 1.2 : 0);
      if (found === null || own < found.cost - 1e-9) found = { c, cost: own, side: i };
    });
    return found;
  };
  const spot = (o: Worded, f: { readonly c: Candidate; readonly side: number }): Spot => {
    const { box, anchor } = f.c;
    return { dx: (anchor === 'start' ? box.x : anchor === 'end' ? box.x + box.w : box.x + box.w / 2) - o.x, dy: box.y + box.h / 2 - o.y, anchor, side: f.side };
  };
  const rank = (o: Worded) => (o.chosen ? 0 : o.state > 0 ? 1 : 2);
  const out = new Map<string, Words>();
  for (const o of [...things].sort((a, b) => rank(a) - rank(b))) {
    const had = before?.get(o.id);
    const list = (kind: Kind, w: number, h: number, below: Rect | null = null) => (o.path === null ? around(o, kind, w, h, size, below) : beside(o, kind, w, h, size));
    const quiet = input.far && !o.chosen;
    let caption: Spot | null = null;
    let captionBox: Rect | null = null;
    let num: Spot | null = null;
    let state: Spot | null = null;
    if (o.num > 0 && !quiet) {
      const f = best(o, list('num', o.num, size * PILL), had?.num);
      if (f !== null && (f.cost < 20 || o.chosen)) { num = spot(o, f); said.push(f.c.box); }
    }
    if (o.caption.length > 0 && !quiet) {
      const f = best(o, list('caption', o.captionWidth, o.caption.length * size * LINE), had?.caption);
      /* the words of a relation ARE the relation: they are never left out */
      if (f !== null && (f.cost < 20 || o.chosen || o.path !== null)) { caption = spot(o, f); captionBox = f.c.box; }
    }
    if (o.state > 0) {
      if (captionBox !== null) said.push(captionBox);
      let f = best(o, list('state', o.state, size * PILL, captionBox), had?.state);
      if (f !== null && f.cost >= 20 && captionBox !== null && !o.chosen && o.path === null) {
        /* the state stands where the caption would have stood */
        said.pop(); caption = null; captionBox = null;
        f = best(o, list('state', o.state, size * PILL), had?.state);
      }
      if (f !== null) { state = spot(o, f); said.push(f.c.box); }
    } else if (captionBox !== null) said.push(captionBox);
    out.set(o.id, { caption, num, state });
  }
  return out;
}

/** Is it the same picture (positions within a hair)? */
export function sameWords(a: ReadonlyMap<string, Words> | null, b: ReadonlyMap<string, Words>, eps: number): boolean {
  if (a === null || a.size !== b.size) return false;
  const same = (p: Spot | null, q: Spot | null) => p === q || (p !== null && q !== null && p.anchor === q.anchor && Math.abs(p.dx - q.dx) < eps && Math.abs(p.dy - q.dy) < eps);
  for (const [id, w] of b) { const v = a.get(id); if (v === undefined || !same(v.caption, w.caption) || !same(v.num, w.num) || !same(v.state, w.state)) return false; }
  return true;
}
