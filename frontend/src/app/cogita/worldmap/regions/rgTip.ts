/**
 * 2026-12-19 (owner) — THE ONE LABEL OF THE MAP: a small tooltip next to the pointer. Pure: no DOM, no React, no texts.
 *
 * No name stands on the map (2D or 3D); the thing under the mouse (or under the first tap) is named in one tooltip, offset
 * TIP_OFFSET px right of and below the cursor, flipped to stay inside the stage; on touch centred ABOVE the finger. It follows the
 * pointer while over the same thing and keeps its text; a different thing takes over only after it has been under the pointer for
 * TIP_HOLD_MS (hysteresis: a pointer running along a border never flips it back and forth). The hovered thing's border lights up
 * with the same switch (`TipSwitch`), so outline and tooltip always agree.
 * Rejected: labels placed at the region on the map (owner: doubled with the 2D map under the 3D stage, jumping between levels).
 */

export const TIP_OFFSET = 14;
/** Above the finger on touch (px between the finger and the tooltip's bottom). */
export const TIP_FINGER = 18;
export const TIP_HOLD_MS = 80;
export const TIP_FADE_MS = 150;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(Math.max(lo, hi), v));

/** Where the tooltip of size `w`×`h` stands (left, top) for the pointer at `px`,`py` in a stage of `W`×`H` (all CSS px). */
export function tipPlace(px: number, py: number, w: number, h: number, W: number, H: number, touch: boolean): readonly [number, number] {
  let x: number, y: number;
  if (touch) {
    x = px - w / 2; y = py - TIP_FINGER - h;
    if (y < 4) y = py + TIP_FINGER;
  } else {
    x = px + TIP_OFFSET; y = py + TIP_OFFSET;
    if (x + w > W - 4) x = px - TIP_OFFSET - w;
    if (y + h > H - 4) y = py - TIP_OFFSET - h;
  }
  return [Math.round(clamp(x, 4, W - w - 4)), Math.round(clamp(y, 4, H - h - 4))];
}

/**
 * Which thing the tooltip (and the outline) names: `offer(key, now)` with the thing under the pointer ('' nothing). The first
 * thing shows at once; a change waits until the new key has been offered for TIP_HOLD_MS without interruption (`wait` ms left:
 * offer again then). `force` (a tap) switches at once.
 */
export class TipSwitch {
  shown = '';
  private cand = '';
  private since = 0;

  offer(key: string, now: number): { readonly shown: string; readonly wait: number } {
    if (key === this.shown) { this.cand = key; return { shown: this.shown, wait: 0 }; }
    if (this.shown === '') { this.shown = key; this.cand = key; return { shown: key, wait: 0 }; }
    if (key !== this.cand) { this.cand = key; this.since = now; }
    const left = TIP_HOLD_MS - (now - this.since);
    if (left <= 0) { this.shown = key; return { shown: key, wait: 0 }; }
    return { shown: this.shown, wait: left };
  }

  force(key: string): string { this.shown = key; this.cand = key; return key; }
}

/** The key of a target (`kind:id`); '' none. */
export const tipKey = (tg: { readonly kind: string; readonly key?: string; readonly id?: string } | null): string => (tg === null ? '' : `${tg.kind}:${tg.key ?? tg.id ?? ''}`);
