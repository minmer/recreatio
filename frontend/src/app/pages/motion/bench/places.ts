/**
 * 2026-12-22 — A MARKED PIECE AGAINST A PLACE OF A TARGET, IN WORDS (order §7.2, rules 1–6). Pure; knows no object: a piece and a
 * place are both a SPAN — a run of units (the words of one text, or one thing: a part, a line) and the stretch of it they take.
 *
 *   1. only words count: a span is counted in words, so stops, commas, quotation marks and spaces never matter
 *   2. up to `slack` words too many at each end are free (too few are rule 3's affair)
 *   3. overlap = common words ÷ all words of both (after rule 2); from `fit` on the place is FOUND, from `fit / 2` on CLOSE
 *   4. a piece that is exactly the whole verse(s) a smaller place lies in (more than `slack` words smaller): found when the kit works by verses or the place is
 *      `whole`, else always close ("which words exactly?")
 *   5. touching a `not` place (more than `slack` words of it, or the piece lies wholly in it) — the caller makes the group close
 *   6. what lies outside every place, `also` and `not` is not judged (`verdict.ts`)
 */

/** A stretch of one run of units: words `a`…`b` (from 0) of the run `key`; a part or a line is a run of one unit (`a = b = 0`). */
export interface Span {
  readonly key: string;
  readonly a: number;
  readonly b: number;
  /** The whole units (verses) the span lies in: their first and last word. */
  readonly unit?: readonly [number, number] | null;
  /** How many units the run has (the text's words) — for "near the end". */
  readonly size?: number | null;
}

export interface PlaceRule {
  readonly fit: number;
  readonly slack: number;
  /** A whole verse around the place counts as found (`"whole": true`, or the kit works by verses). */
  readonly whole: boolean;
}

export type PlaceMatch = 'found' | 'close' | 'none';

export interface PlaceComparison {
  readonly match: PlaceMatch;
  /** Common ÷ all, after the free words of rule 2 (0…1). */
  readonly overlap: number;
  /** Words of the piece beyond the place at its beginning / end (before rule 2). */
  readonly extraStart: number;
  readonly extraEnd: number;
  /** Words of the place the piece leaves out at its beginning / end. */
  readonly missingStart: number;
  readonly missingEnd: number;
  /** The piece is the whole verse(s) of a smaller place (rule 4). */
  readonly wholeUnit: boolean;
}

const NONE: PlaceComparison = { match: 'none', overlap: 0, extraStart: 0, extraEnd: 0, missingStart: 0, missingEnd: 0, wholeUnit: false };
const EPS = 1e-9;

export const spanWords = (s: Span): number => s.b - s.a + 1;

/** Do two spans share a word? */
export const meets = (x: Span, y: Span): boolean => x.key === y.key && x.a <= y.b && y.a <= x.b;

/** How many words two spans share. */
export const common = (x: Span, y: Span): number => (meets(x, y) ? Math.min(x.b, y.b) - Math.max(x.a, y.a) + 1 : 0);

/** RULES 1–4: how well a marked piece takes a place. */
export function comparePlace(place: Span, piece: Span, rule: PlaceRule): PlaceComparison {
  if (!meets(place, piece)) return NONE;
  const extraStart = Math.max(0, place.a - piece.a);
  const extraEnd = Math.max(0, piece.b - place.b);
  const missingStart = Math.max(0, piece.a - place.a);
  const missingEnd = Math.max(0, place.b - piece.b);
  const slack = Math.max(0, Math.floor(rule.slack));
  const fit = Math.max(0.01, Math.min(1, rule.fit));
  /* rule 4: exactly the verse(s) of a place that is smaller than them — by more than the free words (a verse one word longer than its
     place is a fair selection of it, rule 2) */
  const unit = place.unit ?? null;
  const wholeUnit = unit !== null && piece.a === unit[0] && piece.b === unit[1] && (extraStart > slack || extraEnd > slack);
  const both = common(place, piece);
  const all = spanWords(place) + Math.max(0, extraStart - slack) + Math.max(0, extraEnd - slack);
  const overlap = both / all;
  const base = { overlap, extraStart, extraEnd, missingStart, missingEnd, wholeUnit };
  if (wholeUnit) return { ...base, match: rule.whole ? 'found' : 'close' };
  return { ...base, match: overlap >= fit - EPS ? 'found' : overlap >= fit / 2 - EPS ? 'close' : 'none' };
}

/** RULE 5: does a piece touch a place it must not (more than `slack` of its words, or all of them, lie there)? */
export function touches(not: Span, piece: Span, slack: number): boolean {
  const n = common(not, piece);
  return n > 0 && (n > Math.max(0, Math.floor(slack)) || n === spanWords(piece));
}

/** Where a span lies in its run: 0 beginning, 1 middle, 2 end (`null`: the run's size is not known). */
export function positionIn(s: Span): 0 | 1 | 2 | null {
  if (s.size == null || s.size <= 0) return null;
  const middle = (s.a + s.b) / 2 / s.size;
  return middle < 1 / 3 ? 0 : middle < 2 / 3 ? 1 : 2;
}
