/**
 * 2026-12-26 (owner: "arrows between texts must not run across the text and must show clearly what rests on what") — LINKS OF A TEXT
 * (pure geometry; `TextView.tsx` measures and draws). A line never enters the text:
 *
 * - at the PASSAGE its words are underlined in the colour of the link, and under them hangs the link's small number;
 * - in the MARGIN beside it stands the same number in the same colour (the dock), at the height of the passage;
 * - the LINE runs from dock to dock, in a lane of the margin outside the numbers; from sheet to sheet in the strip between the
 *   columns (sheets of one column: in the strip beside them);
 * - WHAT RESTS ON WHAT is in the shape: the dock at the place that carries is an arrow pointing at it, the dock at the place that rests
 *   on it is round and open. A kind that joins two equal places (`mutual`) has two round docks and no arrow.
 *
 * Coordinates are those of what scrolls the text (its sheet, or the view), so docks and lines scroll with the words; a line between
 * sheets lies on the table (px of the view).
 *
 * Before (2026-12-24, SCREEN §8) a line left its word and ran through the gaps between the lines of text: over no word, but across the
 * text all the same, and nothing told its direction.
 */

/** A box in px: left, right, top, bottom. */
export interface LineBox { readonly l: number; readonly r: number; readonly t: number; readonly b: number }

/** What an end says: it rests on the other one, it carries the other one, or the two are joined as equals. */
export type EndLook = 'rests' | 'carries' | 'joined';
/** A margin beside the text: the left or the right one. */
export type Margin = 'l' | 'r';

/** One end of a link: its piece (`key`), the words of it merged per line of text from the top down, and what it says. */
export interface LinkEnd { readonly key: string; readonly lines: readonly LineBox[]; readonly look: EndLook }
/** A link with both ends in one text. `chars`: how many signs its number has. */
export interface LinkToDraw { readonly id: string; readonly chars: number; readonly ends: readonly [LinkEnd, LinkEnd] }
/** A link that goes on to another sheet: only its end in this text, and the margin it leaves by. */
export interface LinkOut { readonly id: string; readonly chars: number; readonly end: LinkEnd; readonly side: Margin }

/** A number as drawn: its outline (SVG `d`), and where the number stands in it. */
export interface LinkBadge { readonly look: EndLook; readonly d: string; readonly x: number; readonly y: number }

export interface LinkRoute {
  readonly id: string;
  /** The line (SVG `d`, straight pieces only), and its corners. */
  readonly d: string;
  readonly pts: readonly (readonly [number, number])[];
  /** The numbers at its two ends, in the order of the link's ends. */
  readonly docks: readonly [LinkBadge, LinkBadge];
  readonly box: LineBox;
}

/** A passage as marked: the line under its words, and the link's number under them. */
export interface LinkMark { readonly id: string; readonly end: 0 | 1; readonly under: string; readonly badge: LinkBadge }

/** Where a link that goes to another sheet leaves its text: the tip of its number, beside the text. */
export interface LinkDock { readonly x: number; readonly y: number }

export interface InsideOptions {
  /** The left and right edge of the text (the margins lie outside them), and how wide each margin is (px). */
  readonly left: number;
  readonly right: number;
  readonly room: number;
  /** The size of a number (px): 1 rem. */
  readonly size: number;
  /** From which height each margin is free (SCREEN §3: the bench's circles cover its beginning): no number stands above that. */
  readonly free?: Readonly<Record<Margin, number>>;
}

const cy = (x: LineBox): number => (x.t + x.b) / 2;
const round = (n: number): number => Math.round(n * 10) / 10;

/** Word boxes merged into lines of text (a word whose middle lies within half a word's height of a line's middle joins it). */
export function linesOf(words: readonly LineBox[]): LineBox[] {
  const out: LineBox[] = [];
  for (const w of [...words].sort((x, y) => cy(x) - cy(y) || x.l - y.l)) {
    const last = out[out.length - 1];
    if (last !== undefined && Math.abs(cy(last) - cy(w)) < (w.b - w.t) / 2) out[out.length - 1] = { l: Math.min(last.l, w.l), r: Math.max(last.r, w.r), t: Math.min(last.t, w.t), b: Math.max(last.b, w.b) };
    else out.push(w);
  }
  return out;
}

/**
 * Places pushed apart so that nothing lies over its neighbour, each as near to where it wants to be as the others let it: `wanted` in
 * order (from the top, or from the left), `gap(i)` the least distance from place i − 1 to place i; none before `from`.
 */
export function spread(wanted: readonly number[], gap: (i: number) => number, from = -Infinity): number[] {
  const off: number[] = [];
  wanted.forEach((_, i) => off.push(i === 0 ? 0 : off[i - 1]! + gap(i)));
  /* places that would touch form a block, which stands where its members want to be on average */
  const blocks: { sum: number; n: number }[] = [];
  wanted.forEach((w, i) => {
    blocks.push({ sum: w - off[i]!, n: 1 });
    for (let k = blocks.length - 1; k > 0 && blocks[k]!.sum / blocks[k]!.n < blocks[k - 1]!.sum / blocks[k - 1]!.n; k -= 1) {
      const b = blocks.pop()!;
      blocks[k - 1] = { sum: blocks[k - 1]!.sum + b.sum, n: blocks[k - 1]!.n + b.n };
    }
  });
  return blocks.flatMap((b) => Array.from({ length: b.n }, () => Math.max(from, b.sum / b.n))).map((v, i) => v + off[i]!);
}

/* -- the shapes of a number ------------------------------------------------------------------------------------------------------ */

const heightOf = (size: number): number => size * 0.875;
const widthOf = (chars: number, size: number): number => Math.max(heightOf(size), chars * size * 0.44 + size * 0.3);
const tipOf = (size: number): number => size * 0.3;

/** A number in a margin; `x` is its side towards the text (the tip of the arrow). */
function badgeBeside(look: EndLook, side: Margin, x: number, y: number, chars: number, size: number): LinkBadge {
  const w = widthOf(chars, size);
  const h = heightOf(size) / 2;
  const out = side === 'l' ? -1 : 1;
  if (look !== 'carries') return { look, d: pill(x + (out * w) / 2, y, w, h), x: round(x + (out * w) / 2), y: round(y) };
  const neck = x + out * tipOf(size);
  const back = neck + out * w;
  return { look, d: `M${round(x)} ${round(y)}L${round(neck)} ${round(y - h)}L${round(back)} ${round(y - h)}L${round(back)} ${round(y + h)}L${round(neck)} ${round(y + h)}Z`, x: round((neck + back) / 2), y: round(y) };
}

/** A number under a passage; `y` is its upper edge (the tip of the arrow, which points up at the words). */
function badgeUnder(look: EndLook, x: number, y: number, chars: number, size: number): LinkBadge {
  const w = widthOf(chars, size);
  const h = heightOf(size) / 2 - 0.5;
  const c = y + h;
  if (look !== 'carries') return { look, d: pill(x, c, w, h), x: round(x), y: round(c) };
  return { look, d: `M${round(x)} ${round(y - 2)}L${round(x + w / 2)} ${round(y + 2)}L${round(x + w / 2)} ${round(c + h)}L${round(x - w / 2)} ${round(c + h)}L${round(x - w / 2)} ${round(y + 2)}Z`, x: round(x), y: round(c + 0.5) };
}

/** A round shape `w` wide and 2 · `r` high around a point. */
function pill(x: number, y: number, w: number, r: number): string {
  const s = Math.max(0, w / 2 - r);
  return `M${round(x - s)} ${round(y - r)}L${round(x + s)} ${round(y - r)}A${round(r)} ${round(r)} 0 0 1 ${round(x + s)} ${round(y + r)}L${round(x - s)} ${round(y + r)}A${round(r)} ${round(r)} 0 0 1 ${round(x - s)} ${round(y - r)}Z`;
}

/* -- lanes ----------------------------------------------------------------------------------------------------------------------- */

/** How far apart two numbers stand at least (from middle to middle), and two lanes. */
const pitchOf = (size: number): number => size + 1;
const laneStep = (size: number): number => size * 0.22;
/** The first lane lies outside the numbers. */
const firstLane = (size: number): number => size * 1.44;
/** Between the text and a number. */
const beside = (size: number): number => size * 0.125;

/** Which lane is free from `a` to `b`: the first one, or null. */
class Lanes {
  private readonly used: { readonly lane: number; readonly a: number; readonly b: number }[] = [];
  constructor(readonly count: number) {}
  free(a: number, b: number): number | null {
    for (let lane = 0; lane < this.count; lane += 1) if (!this.used.some((u) => u.lane === lane && a < u.b + 4 && b > u.a - 4)) return lane;
    return null;
  }
  take(lane: number, a: number, b: number): number { this.used.push({ lane, a, b }); return lane; }
  /** All full: the lane that shares the least of its way. */
  least(a: number, b: number): number {
    const over = Array.from({ length: this.count }, (_, lane) => this.used.reduce((n, u) => (u.lane === lane ? n + Math.max(0, Math.min(b, u.b) - Math.max(a, u.a)) : n), 0));
    return over.indexOf(Math.min(...over));
  }
}

function routeOf(id: string, pts: readonly (readonly [number, number])[], docks: readonly [LinkBadge, LinkBadge], reach: number): LinkRoute {
  const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
  return {
    id, docks,
    d: pts.map((q, i) => `${i === 0 ? 'M' : 'L'}${round(q[0])} ${round(q[1])}`).join(' '),
    pts: pts.map((q) => [round(q[0]), round(q[1])] as const),
    box: { l: Math.min(...xs) - reach, r: Math.max(...xs) + reach, t: Math.min(...ys) - reach, b: Math.max(...ys) + reach }
  };
}

/* -- one text -------------------------------------------------------------------------------------------------------------------- */

/**
 * The links of one text: the lines with both ends in it, the passages of all its ends as marked, and where the links to other sheets
 * leave it (`docks`, by the link's id). An end without lines is left out.
 */
export function layInside(links: readonly LinkToDraw[], out: readonly LinkOut[], o: InsideOptions): { readonly routes: LinkRoute[]; readonly marks: LinkMark[]; readonly docks: ReadonlyMap<string, LinkDock> } {
  const { size } = o;
  const own = links.filter((l) => l.ends[0].lines.length > 0 && l.ends[1].lines.length > 0);
  const away = out.filter((l) => l.end.lines.length > 0);
  const lanes = Math.max(1, Math.min(6, Math.floor((o.room - firstLane(size) - 1) / laneStep(size)) + 1));
  const used: Record<Margin, Lanes> = { l: new Lanes(lanes), r: new Lanes(lanes) };
  const from = (side: Margin): number => (o.free?.[side] ?? 0) + size / 2 + 1;

  /* the margin and the lane of each line: where its numbers can stand beside their words, the nearer one when it has room; the shortest
     line innermost */
  const taken = new Map<string, { side: Margin; lane: number }>();
  const span = (l: LinkToDraw): [number, number] => { const [a, b] = [cy(l.ends[0].lines[0]!), cy(l.ends[1].lines[0]!)]; return a <= b ? [a, b] : [b, a]; };
  for (const l of [...own].sort((x, y) => (span(x)[1] - span(x)[0]) - (span(y)[1] - span(y)[0]) || x.id.localeCompare(y.id, undefined, { numeric: true }))) {
    const [a, b] = span(l);
    const mid = (x: LineBox) => (x.l + x.r) / 2;
    const near: Margin = mid(l.ends[0].lines[0]!) + mid(l.ends[1].lines[0]!) <= o.left + o.right ? 'l' : 'r';
    const away = (s: Margin): number => Math.max(0, from(s) - a) + Math.max(0, from(s) - b);
    const sides = (near === 'l' ? ['l', 'r'] as const : ['r', 'l'] as const).filter((s) => away(s) <= Math.min(away('l'), away('r')));
    const side = sides.find((s) => used[s].free(a, b) !== null) ?? sides[0]!;
    taken.set(l.id, { side, lane: used[side].take(used[side].free(a, b) ?? used[side].least(a, b), a, b) });
  }

  /* the numbers beside the text, each at the height of its passage, pushed apart where several stand at one line */
  type Stand = { key: string; y: number; other: number };
  const stands: Record<Margin, Stand[]> = { l: [], r: [] };
  for (const l of own) {
    const [a, b] = [cy(l.ends[0].lines[0]!), cy(l.ends[1].lines[0]!)];
    const { side } = taken.get(l.id)!;
    stands[side].push({ key: `${l.id}:0`, y: a, other: b }, { key: `${l.id}:1`, y: b, other: a });
  }
  for (const l of away) stands[l.side].push({ key: `${l.id}:out`, y: cy(l.end.lines[0]!), other: cy(l.end.lines[0]!) });
  const yOf = new Map<string, number>();
  for (const side of ['l', 'r'] as const) {
    /* at one height: those going up first; further ends outside the nearer ones, so no line crosses another at its start */
    const list = stands[side].sort((x, y) => x.y - y.y || Number(x.other > x.y) - Number(y.other > y.y) || y.other - x.other || x.key.localeCompare(y.key, undefined, { numeric: true }));
    spread(list.map((x) => x.y), () => pitchOf(size), from(side)).forEach((y, i) => yOf.set(list[i]!.key, y));
  }
  const tip = (side: Margin): number => (side === 'l' ? o.left - beside(size) : o.right + beside(size));

  const routes = own.map((l) => {
    const { side, lane } = taken.get(l.id)!;
    const x = tip(side);
    const away2 = firstLane(size) + lane * laneStep(size);
    const lx = side === 'l' ? o.left - away2 : o.right + away2;
    const [y0, y1] = [yOf.get(`${l.id}:0`)!, yOf.get(`${l.id}:1`)!];
    const docks = [badgeBeside(l.ends[0].look, side, x, y0, l.chars, size), badgeBeside(l.ends[1].look, side, x, y1, l.chars, size)] as const;
    return routeOf(l.id, [[docks[0].x, y0], [lx, y0], [lx, y1], [docks[1].x, y1]], docks, size / 2);
  });

  /* the passages: the line under the words, the number under their first line; numbers under one line of text pushed apart */
  const ends = [...own.flatMap((l) => l.ends.map((e, i) => ({ id: l.id, end: i as 0 | 1, chars: l.chars, e }))), ...away.map((l) => ({ id: l.id, end: 0 as const, chars: l.chars, e: l.end }))];
  const rows: { y: number; list: typeof ends }[] = [];
  for (const x of [...ends].sort((p, q) => cy(p.e.lines[0]!) - cy(q.e.lines[0]!))) {
    const first = x.e.lines[0]!;
    const row = rows[rows.length - 1];
    if (row !== undefined && Math.abs(row.y - cy(first)) < (first.b - first.t) / 2) row.list.push(x); else rows.push({ y: cy(first), list: [x] });
  }
  const nth = new Map<string, number>();
  const marks: LinkMark[] = [];
  for (const row of rows) {
    const list = row.list.sort((p, q) => (p.e.lines[0]!.l + p.e.lines[0]!.r) - (q.e.lines[0]!.l + q.e.lines[0]!.r) || p.id.localeCompare(q.id, undefined, { numeric: true }));
    const xs = spread(list.map((x) => (x.e.lines[0]!.l + x.e.lines[0]!.r) / 2), (i) => (widthOf(list[i - 1]!.chars, size) + widthOf(list[i]!.chars, size)) / 2 + 2, widthOf(list[0]!.chars, size) / 2);
    list.forEach((x, i) => {
      /* several links at one piece: their lines under it one below the other */
      const k = nth.get(x.e.key) ?? 0;
      nth.set(x.e.key, k + 1);
      const down = 1 + Math.min(k, 2) * 3;
      marks.push({
        id: x.id, end: x.end,
        under: x.e.lines.map((b) => `M${round(b.l + 1)} ${round(b.b + down)}L${round(b.r - 1)} ${round(b.b + down)}`).join(''),
        badge: badgeUnder(x.e.look, xs[i]!, x.e.lines[0]!.b + 1, x.chars, size)
      });
    });
  }
  return { routes, marks, docks: new Map(away.map((l) => [l.id, { x: tip(l.side), y: yOf.get(`${l.id}:out`)! }])) };
}

/* -- from sheet to sheet (`textTable.ts`) ----------------------------------------------------------------------------------------- */

/** One end of a link that goes from sheet to sheet (px of the table). */
export interface AcrossEnd {
  /** Its sheet, the left and right edge of it, and by which side the line leaves it. */
  readonly sheet: string;
  readonly l: number;
  readonly r: number;
  readonly side: Margin;
  /** The tip of its number beside the text when its words are seen; else null: the sheet is folded, or they are scrolled out of it. */
  readonly tip: number | null;
  readonly y: number;
  /** Where a number may stand at the sheet's edge (while the words are not seen). */
  readonly top: number;
  readonly bottom: number;
  readonly look: EndLook;
}
export interface AcrossLink { readonly id: string; readonly chars: number; readonly ends: readonly [AcrossEnd, AcrossEnd] }

/** By which sides a link leaves its two sheets: the sides that face each other; in one column both by the margin `near` its words. */
export function sidesOf(a: Pick<LineBox, 'l' | 'r'>, b: Pick<LineBox, 'l' | 'r'>, near: Margin): readonly [Margin, Margin] {
  return a.r <= b.l ? ['r', 'l'] : b.r <= a.l ? ['l', 'r'] : [near, near];
}

/** Links between two sheets run in the free strip between the columns (sheets of one column: in the strip beside them), over no text. */
export function layAcross(links: readonly AcrossLink[], o: { readonly size: number; readonly gap: number }): LinkRoute[] {
  const { size } = o;
  /* words that are not seen: the number stands at the sheet's edge; several there one below the other */
  const yOf = new Map<string, number>();
  const edges = new Map<string, { key: string; end: AcrossEnd }[]>();
  for (const l of links) l.ends.forEach((end, i) => {
    const key = `${l.id}:${i}`;
    yOf.set(key, end.y);
    if (end.tip === null) { const at = `${end.sheet}|${end.side}`; edges.set(at, [...(edges.get(at) ?? []), { key, end }]); }
  });
  for (const list of edges.values()) {
    list.sort((x, y) => x.end.y - y.end.y || x.key.localeCompare(y.key, undefined, { numeric: true }));
    const { top, bottom } = list[0]!.end;
    const ys = spread(list.map((x) => x.end.y), () => pitchOf(size), top + size / 2);
    const over = Math.max(0, Math.min(ys[ys.length - 1]! - (bottom - size / 2), ys[0]! - (top + size / 2)));
    list.forEach((x, i) => yOf.set(x.key, ys[i]! - over));
  }
  const count = Math.max(1, Math.min(4, Math.floor((o.gap - 1) / (size * 0.1875))));
  const step = Math.min(laneStep(size), (o.gap - 3) / count);
  const strips = new Map<number, Lanes>();
  const at = (l: AcrossLink): { x: number; a: number; b: number } => {
    const [p, q] = l.ends;
    const x = p.side !== q.side ? (p.side === 'r' ? (p.r + q.l) / 2 : (q.r + p.l) / 2) : p.side === 'l' ? Math.min(p.l, q.l) - o.gap / 2 : Math.max(p.r, q.r) + o.gap / 2;
    const [y0, y1] = [yOf.get(`${l.id}:0`)!, yOf.get(`${l.id}:1`)!];
    return { x, a: Math.min(y0, y1), b: Math.max(y0, y1) };
  };
  const laneOf = new Map<string, number>();
  for (const l of [...links].sort((p, q) => (at(p).b - at(p).a) - (at(q).b - at(q).a) || p.id.localeCompare(q.id, undefined, { numeric: true }))) {
    const { x, a, b } = at(l);
    const strip = strips.get(Math.round(x)) ?? new Lanes(count);
    strips.set(Math.round(x), strip);
    laneOf.set(l.id, strip.take(strip.free(a, b) ?? strip.least(a, b), a, b));
  }
  return links.map((l) => {
    const x = at(l).x + (laneOf.get(l.id)! - (count - 1) / 2) * step;
    const docks = l.ends.map((e, i) => badgeBeside(e.look, e.side, e.tip ?? (e.side === 'l' ? e.l + size * 0.6 : e.r - size * 0.6), yOf.get(`${l.id}:${i}`)!, l.chars, size)) as [LinkBadge, LinkBadge];
    return routeOf(l.id, [[docks[0].x, docks[0].y], [x, docks[0].y], [x, docks[1].y], [docks[1].x, docks[1].y]], docks, size / 2);
  });
}

/** How far a point lies from a route (px): the nearest of its straight pieces. */
export function distanceTo(route: Pick<LinkRoute, 'pts'>, x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < route.pts.length; i += 1) {
    const [x1, y1] = route.pts[i - 1]!; const [x2, y2] = route.pts[i]!;
    const dx = x2 - x1; const dy = y2 - y1;
    const k = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (x1 + k * dx), y - (y1 + k * dy)));
  }
  return best;
}
