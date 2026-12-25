/**
 * 2026-12-25 — WHICH WORD A FINGER MEANS (owner: "think carefully how it snaps, so that it cannot get into the smallest gaps").
 * Pure geometry over the boxes of the words as the view measured them (content px: scrolling does not change them), so that it can
 * be checked without a browser. A point always means a WORD — never a gap and never nothing:
 *
 *   between two lines      the nearer line (each line owns half of the room to its neighbours)
 *   between two words      the nearer word (the gap is cut in its middle)
 *   beside a line          its first or its last word
 *   above / below the text the first / the last line
 *
 * Two kinds of stickiness keep a moving end calm under a finger that shakes (as Android's selection handles do): the end stays on
 * its line until the finger is clearly on another one (`lineStick`, a share of the line's height beyond the line's own room), and on
 * its word until the finger is a few px past its edge (`wordStick`) — but never over a neighbour's own box: a word of one letter beside
 * it can always be reached (the stickiness only covers the gap between them).
 */

/** A word's box (one per line it stands on: a word broken over two lines has two). */
export interface WordBox { readonly w: number; readonly l: number; readonly r: number; readonly t: number; readonly b: number }

/** A line of the text as drawn: its height and its words from the left. */
export interface TextLineBox { readonly t: number; readonly b: number; readonly words: readonly WordBox[] }

/** A word a point means, and the line it was found on (a word on two lines: the one the finger is on). */
export interface WordHit { readonly w: number; readonly line: number }

/** The boxes grouped into lines: a box whose middle lies within a line's height belongs to it; lines from the top. */
export function lineBoxesOf(boxes: readonly WordBox[]): TextLineBox[] {
  const sorted = [...boxes].filter((x) => x.r > x.l && x.b > x.t).sort((x, y) => x.t - y.t || x.l - y.l);
  const lines: { t: number; b: number; words: WordBox[] }[] = [];
  for (const x of sorted) {
    const mid = (x.t + x.b) / 2;
    const line = lines.find((l) => mid >= l.t && mid <= l.b);
    if (line === undefined) lines.push({ t: x.t, b: x.b, words: [x] });
    else { line.words.push(x); line.t = Math.min(line.t, x.t); line.b = Math.max(line.b, x.b); }
  }
  lines.sort((x, y) => x.t - y.t);
  for (const l of lines) l.words.sort((x, y) => x.l - y.l);
  return lines;
}

/** The room of line `i`: from the middle of the gap above it to the middle of the gap below it (the first and last: open). */
function roomOf(lines: readonly TextLineBox[], i: number): { readonly top: number; readonly bottom: number } {
  const l = lines[i]!;
  const above = lines[i - 1];
  const below = lines[i + 1];
  return { top: above === undefined ? -Infinity : (above.b + l.t) / 2, bottom: below === undefined ? Infinity : (l.b + below.t) / 2 };
}

export interface HitOptions {
  /** The end as it stands now (its line and word keep the finger a little longer). */
  readonly prev?: WordHit | null;
  /** How far beyond its own room the finger may go and still stay on the line, as a share of the line's height. */
  readonly lineStick?: number;
  /** How many px beyond its edges the finger may go and still stay on the word. */
  readonly wordStick?: number;
}

/** THE WORD AT A POINT (content px); null only when there are no words at all. */
export function wordAtPoint(lines: readonly TextLineBox[], x: number, y: number, o: HitOptions = {}): WordHit | null {
  if (lines.length === 0) return null;
  const prev = o.prev ?? null;
  let i = -1;
  if (prev !== null && prev.line >= 0 && prev.line < lines.length) {
    const l = lines[prev.line]!;
    const room = roomOf(lines, prev.line);
    const stick = (o.lineStick ?? 0) * (l.b - l.t);
    if (y >= room.top - stick && y <= room.bottom + stick) i = prev.line;
  }
  if (i < 0) {
    i = lines.findIndex((_, k) => { const room = roomOf(lines, k); return y >= room.top && y < room.bottom; });
    if (i < 0) i = y < lines[0]!.t ? 0 : lines.length - 1;
  }
  const words = lines[i]!.words;
  if (prev !== null && prev.line === i) {
    const stick = o.wordStick ?? 0;
    const k = words.findIndex((b) => b.w === prev.w);
    const own = words[k];
    if (own !== undefined) {
      const left = Math.max(own.l - stick, words[k - 1]?.r ?? -Infinity);
      const right = Math.min(own.r + stick, words[k + 1]?.l ?? Infinity);
      if (x >= left && x <= right) return prev;
    }
  }
  for (let k = 0; k < words.length; k += 1) {
    const b = words[k]!;
    if (x > b.r) continue;
    if (k === 0 || x >= b.l) return { w: b.w, line: i };
    const before = words[k - 1]!;
    return { w: x < (before.r + b.l) / 2 ? before.w : b.w, line: i };
  }
  return { w: words[words.length - 1]!.w, line: i };
}

/** Where word `w` stands (its first box, or its last for `end: 'b'`), and on which line — null: not drawn. */
export function boxOfWord(lines: readonly TextLineBox[], w: number, end: 'a' | 'b' = 'a'): { readonly box: WordBox; readonly line: number } | null {
  let found: { box: WordBox; line: number } | null = null;
  for (let i = 0; i < lines.length; i += 1) {
    const box = lines[i]!.words.find((b) => b.w === w);
    if (box === undefined) continue;
    if (end === 'a') return { box, line: i };
    found = { box, line: i };
  }
  return found;
}

/**
 * How fast the text scrolls by itself while a finger marks near its upper or lower edge (px per frame, negative: up): 0 outside the
 * edge, growing to `most` at the very edge and beyond it.
 */
export function edgeSpeed(y: number, top: number, bottom: number, edge: number, most: number): number {
  if (!(edge > 0) || bottom - top <= 2 * edge) return 0;
  if (y < top + edge) return -most * Math.min(1, (top + edge - y) / edge);
  if (y > bottom - edge) return most * Math.min(1, (y - (bottom - edge)) / edge);
  return 0;
}
