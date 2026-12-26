/**
 * 2026-12-22 — WHAT A FINGER MEANT ON A TEXT (order §6.5, ledger G1/G2), as a pure decision so that it can be checked without a
 * browser. The text's view (`TextView.tsx`) asks it while a pointer moves and when it is let go:
 *
 *   two fingers                     always scroll and zoom (`zoom`); 2026-12-26: the letters grow and shrink smoothly (`pinchFactor`)
 *   no movement, let go             a tap (`tap`): the word, or the verse when it was its number — however long it was held
 *   a drag with a marking tool      it marks (`mark`), in every direction (2026-12-25; before: sideways only)
 *   a drag without a tool           a finger scrolls (`scroll`); a mouse, which has its wheel to scroll, takes a range (`range`)
 *
 * What the drag is, is decided ONCE, by the first move beyond the slop of the pointer (`slopOf`); after that the range follows the finger
 * to other lines (`textHit.ts` says which word it means).
 *
 * 2026-12-24 (MAP-USE-ORDER §4 "Finger and mouse") — decided per event by its `pointerType`, never by the screen: a finger may wander
 * about 10 px, a mouse or a pen 4 px — the SAME limit starts a drag and still recognises a tap, so no movement falls in between; scrolling
 * a text with a finger never chooses a word. A slow tap is a tap: holding has no meaning of its own (`hold` is no longer given; the
 * handles and taps take a range).
 * The numbers are those of the frame (a finger's slop, the angle, the hold), not of a kit: how a finger is read is code (§4.1).
 *
 * 2026-12-25 (owner: "if I have a tool selected, I should be able to go directly from the starting point to the end point") — WITH A
 * TOOL THAT MARKS, ONE FINGER MARKS IN EVERY DIRECTION: from the first word to the last, also lines further down, as a highlighter does
 * in a PDF app. Scrolling is then two fingers (or one finger on the margin beside the text, and the text scrolls by itself while a
 * finger marks at its edge). Before, the first move decided: up or down scrolled — so a range ending on a lower line could not be
 * drawn straight to its end, and the browser took the finger away for its own scrolling. Without a tool nothing changed.
 */

export type Gesture = 'pending' | 'tap' | 'hold' | 'mark' | 'range' | 'scroll' | 'zoom';

export interface PathPoint { readonly x: number; readonly y: number; readonly t: number }

export interface PointerPath {
  readonly kind: 'touch' | 'mouse' | 'pen';
  /** How many pointers are down on the text now (or were, at the most, during this gesture). */
  readonly fingers: number;
  /** From the first contact to now. */
  readonly points: readonly PathPoint[];
  /** The pointer was let go. */
  readonly ended: boolean;
  /** A tool in hand that marks or links ranges of words. */
  readonly marking: boolean;
}

export const GESTURE = {
  /** A finger may wander this far (px) and still tap — and starts a drag beyond it. */
  slop: 10,
  /** A mouse or a pen: the same rule, with its own (smaller) limit. */
  slopFine: 4,
  /** Sideways: the horizontal part at least this many times the vertical one (about 40° from the line). Kept for the record: since
   *  2026-12-25 a marking tool marks in every direction. */
  sideways: 1.2,
  /** A moving end stays on its line until the finger is this share of a line's height beyond the line's own room (`textHit.ts`). */
  lineStick: 0.3,
  /** …and on its word until the finger is this many px past the word's edge: a finger, and a mouse or pen. */
  wordStick: 6,
  wordStickFine: 2,
  /** While marking, the text scrolls by itself when the finger is this close to its upper or lower edge (px)… */
  edge: 48,
  /** …at most this fast (px per frame). */
  edgeSpeed: 14,
  /** The small window above a finger that shows the word under it (px between the finger and the window's lower edge). */
  lens: 56,
  /** Two fingers that scroll side by side never keep their distance exactly: they zoom only beyond this many px. */
  pinch: 16
} as const;

/** How far a pointer of this kind may wander and still tap (the same limit starts a drag). */
export const slopOf = (kind: PointerPath['kind'] | string): number => (kind === 'touch' ? GESTURE.slop : GESTURE.slopFine);

/** THE DECISION for a path so far (or, `ended`, for the whole of it). */
export function classify(p: PointerPath): Gesture {
  if (p.fingers >= 2) return 'zoom';
  const first = p.points[0];
  if (first === undefined) return 'pending';
  const slop = slopOf(p.kind);
  const away = p.points.findIndex((q) => Math.hypot(q.x - first.x, q.y - first.y) > slop);
  if (away < 0) return p.ended ? 'tap' : 'pending';
  if (p.kind === 'mouse') return p.marking ? 'mark' : 'range';
  return p.marking ? 'mark' : 'scroll';
}

/** Two fingers: how many times larger the letters are now than when the fingers came down; null: they only scroll (so far). */
export function pinchFactor(startDistance: number, nowDistance: number, zooming: boolean): number | null {
  if (!(startDistance > 0) || !(nowDistance > 0)) return null;
  if (!zooming && Math.abs(nowDistance - startDistance) <= GESTURE.pinch) return null;
  return nowDistance / startDistance;
}

/** Two fingers in a view a kit's step laid open (the overview, one verse): how far apart they are now against the start → one level of zoom in (1), out (-1), or none yet (0). */
export function pinchStep(startDistance: number, nowDistance: number): -1 | 0 | 1 {
  if (!(startDistance > 0) || !(nowDistance > 0)) return 0;
  const r = nowDistance / startDistance;
  return r >= 1.35 ? 1 : r <= 0.74 ? -1 : 0;
}
