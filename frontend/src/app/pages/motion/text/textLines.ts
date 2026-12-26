/**
 * 2026-12-24 (SCREEN §8) — LINKS OF A TEXT AS LINES, from word to word (pure geometry; `TextView.tsx` measures and draws). A line never
 * runs across words: it leaves its word at the word's lower edge, goes down into the gap below that line of text, along the gap, and —
 * when the other word is not on the same or the next line — along the margin beside the text, then into the gap above the other word
 * down to it (on the same line: back up to it from the gap below). Several links at one piece start side by side; links in one gap lie a little apart, links in one margin in
 * lanes of their own.
 *
 * Coordinates are the text's own (content px of the scrolling view), so a line scrolls with its words.
 */

/** A box in content px: left, right, top, bottom. */
export interface LineBox { readonly l: number; readonly r: number; readonly t: number; readonly b: number }

/** One link to draw: its two ends, each a piece (`key`) with its words merged per line of text, from the top down. */
export interface LinkToDraw {
  readonly id: string;
  readonly ends: readonly [{ readonly key: string; readonly lines: readonly LineBox[] }, { readonly key: string; readonly lines: readonly LineBox[] }];
}

export interface LinkRoute {
  readonly id: string;
  /** The path (SVG `d`, straight pieces only), and its corners. */
  readonly d: string;
  readonly pts: readonly (readonly [number, number])[];
  /** Where it touches its two words. */
  readonly ends: readonly [readonly [number, number], readonly [number, number]];
  /** Where a sign beside it goes ("?": a link asked to be explained): just after its first bend. */
  readonly mid: readonly [number, number];
  readonly box: LineBox;
}

export interface RouteOptions {
  /** The height of one line of text (px). */
  readonly lh: number;
  /** The left and right edge of the text (the margins lie outside them). */
  readonly left: number;
  readonly right: number;
  /** How far apart lines start at one piece (px). */
  readonly step?: number;
  /** How far apart lanes lie in the margin (px), and how many there are on each side. */
  readonly lane?: number;
  readonly lanes?: number;
  /** 2026-12-24 (SCREEN §3) — boxes no lane may cross (the corners the bench's circles cover): a lane there goes to the other margin. */
  readonly blocked?: readonly LineBox[];
}

const cy = (x: LineBox): number => (x.t + x.b) / 2;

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

const round = (n: number): number => Math.round(n * 10) / 10;

/** The routes of the links (those whose ends have no lines are left out). */
export function routeLinks(links: readonly LinkToDraw[], o: RouteOptions): LinkRoute[] {
  const step = o.step ?? 7;
  const laneStep = o.lane ?? 5;
  const lanes = Math.max(1, o.lanes ?? 3);
  type Plan = { id: string; u: { key: string; line: LineBox }; w: { key: string; line: LineBox }; same: boolean };
  const plans: Plan[] = [];
  for (const l of links) {
    const [a, b] = l.ends;
    if (a.lines.length === 0 || b.lines.length === 0) continue;
    /* the upper end first (by its first line; then from the left) */
    const [up, down] = cy(a.lines[0]!) < cy(b.lines[0]!) - o.lh / 2 || (Math.abs(cy(a.lines[0]!) - cy(b.lines[0]!)) <= o.lh / 2 && a.lines[0]!.l <= b.lines[0]!.l) ? [a, b] : [b, a];
    const low = down.lines[0]!;
    /* the same line of text: a bracket in the gap below it; else from the last line of the upper end above the lower one */
    const row = up.lines.find((x) => Math.abs(cy(x) - cy(low)) <= o.lh / 2);
    const above = [...up.lines].reverse().find((x) => cy(x) < cy(low) - o.lh / 2) ?? up.lines[0]!;
    plans.push(row !== undefined ? { id: l.id, u: { key: up.key, line: row }, w: { key: down.key, line: low }, same: true } : { id: l.id, u: { key: up.key, line: above }, w: { key: down.key, line: low }, same: false });
  }
  /* side by side where several links touch one piece: ordered by where their other end lies, so they do not cross at the start */
  const at = new Map<string, { plan: Plan; end: 'u' | 'w' }[]>();
  for (const p of plans) for (const end of ['u', 'w'] as const) {
    const key = p[end].key;
    at.set(key, [...(at.get(key) ?? []), { plan: p, end }]);
  }
  const xOf = new Map<string, number>();
  for (const [key, list] of at) {
    const other = (x: { plan: Plan; end: 'u' | 'w' }) => x.plan[x.end === 'u' ? 'w' : 'u'].line;
    list.sort((x, y) => other(x).l - other(y).l || cy(other(x)) - cy(other(y)) || x.plan.id.localeCompare(y.plan.id));
    list.forEach((x, i) => {
      const line = x.plan[x.end].line;
      const mid = (line.l + line.r) / 2 + (i - (list.length - 1) / 2) * step;
      xOf.set(`${x.plan.id}:${x.end}:${key}`, Math.max(line.l + 2, Math.min(line.r - 2, mid)));
    });
  }
  const gapRoom = (line: LineBox): number => Math.max(2, o.lh - (line.b - line.t));
  const out: LinkRoute[] = [];
  const laneUsed = { l: 0, r: 0 };
  plans.forEach((p, k) => {
    const x1 = xOf.get(`${p.id}:u:${p.u.key}`)!;
    const x2 = xOf.get(`${p.id}:w:${p.w.key}`)!;
    /* links in one gap a little apart (within the gap, never into the words) */
    const room = gapRoom(p.u.line);
    const off = Math.max(-room / 2 + 1, Math.min(room / 2 - 1, ((k % 5) - 2) * Math.min(3, room / 6)));
    const u = p.u.line; const w = p.w.line;
    let pts: [number, number][];
    if (p.same) {
      const gy = cy(u) + o.lh / 2 + off;
      pts = [[x1, u.b], [x1, gy], [x2, gy], [x2, w.b]];
    } else if (cy(w) - cy(u) < o.lh * 1.6) {
      /* the next line: through the gap between them */
      const gy = (cy(u) + o.lh / 2 + cy(w) - o.lh / 2) / 2 + off;
      pts = [[x1, u.b], [x1, gy], [x2, gy], [x2, w.t]];
    } else {
      /* further away: along the nearer margin, in a lane of its own */
      const g1 = cy(u) + o.lh / 2 + off;
      const g2 = cy(w) - o.lh / 2 + off;
      const crosses = (x: number): boolean => (o.blocked ?? []).some((b) => x >= b.l - 2 && x <= b.r + 2 && g2 >= b.t && g1 <= b.b);
      const nearLeft = (x1 - o.left) + (x2 - o.left) <= (o.right - x1) + (o.right - x2);
      const leftFree = !crosses(o.left - 6 - (laneUsed.l % lanes) * laneStep);
      const rightFree = !crosses(o.right + 6 + (laneUsed.r % lanes) * laneStep);
      const left = nearLeft ? leftFree || !rightFree : !rightFree && leftFree;
      const lane = left ? laneUsed.l++ % lanes : laneUsed.r++ % lanes;
      const mx = left ? o.left - 6 - lane * laneStep : o.right + 6 + lane * laneStep;
      pts = [[x1, u.b], [x1, g1], [mx, g1], [mx, g2], [x2, g2], [x2, w.t]];
    }
    const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
    out.push({
      id: p.id,
      d: pts.map((q, i) => `${i === 0 ? 'M' : 'L'}${round(q[0])} ${round(q[1])}`).join(' '),
      pts: pts.map((q) => [round(q[0]), round(q[1])] as const),
      ends: [pts[0]!, pts[pts.length - 1]!],
      /* the sign just after the first bend, in the gap beside its upper word (never in the middle of nowhere) */
      mid: [round(pts[1]![0] + (pts[2]![0] >= pts[1]![0] ? 9 : -9)), round(pts[1]![1])],
      box: { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }
    });
  });
  return out;
}

/* -- 2026-12-26 — links between two sheets of the table (`textTable.ts`) ------------------------------------------------------ */

/** One end of a link that goes from sheet to sheet (px of the table). */
export interface AcrossEnd {
  /** The left and right edge of its sheet. */
  readonly l: number;
  readonly r: number;
  /** Its words on one line, when they are seen; else null: the sheet is folded, or the words are scrolled out of it. */
  readonly line: LineBox | null;
  /** Where the line touches the sheet's edge when the words are not seen. */
  readonly y: number;
}
export interface AcrossLink { readonly id: string; readonly ends: readonly [AcrossEnd, AcrossEnd] }

/**
 * A link between two sheets runs in the free strip between the columns (sheets in one column: in the strip beside it), never over the
 * words of either: out of its word into the gap of its line, along the gap to the strip, up or down it, and in again the same way.
 */
export function routeAcross(links: readonly AcrossLink[], o: { readonly lh: number; readonly gap: number }): LinkRoute[] {
  return links.map(({ id, ends }, k) => {
    const [a, b] = ends;
    const midOf = (e: AcrossEnd): number => (e.line === null ? e.y : cy(e.line));
    const [u, w] = midOf(a) <= midOf(b) ? [a, b] : [b, a];
    const off = ((k % 3) - 1) * (o.gap / 4);
    let x: number;
    if (u.r <= w.l) x = (u.r + w.l) / 2;
    else if (w.r <= u.l) x = (w.r + u.l) / 2;
    else {
      const from = (e: AcrossEnd): number => (e.line === null ? (e.l + e.r) / 2 : (e.line.l + e.line.r) / 2);
      x = from(u) + from(w) <= u.l + u.r ? Math.min(u.l, w.l) - o.gap / 2 : Math.max(u.r, w.r) + o.gap / 2;
    }
    x += off;
    /* from the word (or the sheet's edge) to the strip */
    const out = (e: AcrossEnd, below: boolean): [number, number][] => {
      if (e.line === null) return [[x < (e.l + e.r) / 2 ? e.l : e.r, e.y], [x, e.y]];
      const mx = (e.line.l + e.line.r) / 2;
      const gy = cy(e.line) + (below ? 1 : -1) * (o.lh / 2) + off / 2;
      return [[mx, below ? e.line.b : e.line.t], [mx, gy], [x, gy]];
    };
    const pts: [number, number][] = [...out(u, true), ...out(w, midOf(w) - midOf(u) < o.lh).reverse()];
    const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
    return {
      id,
      d: pts.map((q, i) => `${i === 0 ? 'M' : 'L'}${round(q[0])} ${round(q[1])}`).join(' '),
      pts: pts.map((q) => [round(q[0]), round(q[1])] as const),
      ends: [pts[0]!, pts[pts.length - 1]!],
      mid: [round(pts[1]![0] + (x >= pts[1]![0] ? 9 : -9)), round(pts[1]![1])],
      box: { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }
    };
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
