/**
 * 2026-12-22 — WHAT A FINGER MEANT ON A TEXT (order §6.5, ledger G1/G2), as a pure decision so that it can be checked without a
 * browser. The text's view (`TextView.tsx`) asks it while a pointer moves and when it is let go:
 *
 *   two fingers                     always scroll and zoom (`zoom`)
 *   no movement, let go             a tap (`tap`): the word, or the verse when it was its number
 *   no movement, held long (touch)  a range begins (`hold`) — an extra way, never the only one
 *   a drag with a marking tool      sideways it marks (`mark`), up or down it scrolls (`scroll`)
 *   a drag without a tool           a finger scrolls (`scroll`); a mouse, which has its wheel to scroll, takes a range (`range`)
 *
 * The direction is decided ONCE, by the first move beyond `slop`; after that the range follows the finger to other lines.
 * The numbers are those of the frame (a finger's slop, the angle, the hold), not of a kit: how a finger is read is code (§4.1).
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
  /** A finger may wander this far (px) and still tap. */
  slop: 8,
  /** Sideways: the horizontal part at least this many times the vertical one (about 40° from the line). */
  sideways: 1.2,
  /** A finger resting this long (ms) takes a range. */
  hold: 380
} as const;

/** THE DECISION for a path so far (or, `ended`, for the whole of it). */
export function classify(p: PointerPath): Gesture {
  if (p.fingers >= 2) return 'zoom';
  const first = p.points[0];
  if (first === undefined) return 'pending';
  const away = p.points.findIndex((q) => Math.hypot(q.x - first.x, q.y - first.y) > GESTURE.slop);
  const last = p.points[p.points.length - 1]!;
  if (away < 0) {
    const long = last.t - first.t >= GESTURE.hold;
    if (long && p.kind === 'touch') return 'hold';
    return p.ended ? 'tap' : 'pending';
  }
  const q = p.points[away]!;
  /* a finger that rested before it moved: the range it began follows it */
  if (p.kind === 'touch' && q.t - first.t >= GESTURE.hold) return 'hold';
  const dx = Math.abs(q.x - first.x);
  const dy = Math.abs(q.y - first.y);
  if (p.kind === 'mouse') return p.marking ? 'mark' : 'range';
  return p.marking && dx >= GESTURE.sideways * dy ? 'mark' : 'scroll';
}

/** Two fingers: how far apart they are now against the start → one level of zoom in (1), out (-1), or none yet (0). */
export function pinchStep(startDistance: number, nowDistance: number): -1 | 0 | 1 {
  if (!(startDistance > 0) || !(nowDistance > 0)) return 0;
  const r = nowDistance / startDistance;
  return r >= 1.35 ? 1 : r <= 0.74 ? -1 : 0;
}
