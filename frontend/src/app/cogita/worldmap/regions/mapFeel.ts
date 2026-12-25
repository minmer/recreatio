/**
 * 2026-12-24 — HOW THE MAP FEELS UNDER A FINGER AND A MOUSE (documentation/world-map/MAP-USE-ORDER.md §4). Every number of the
 * zoom-led levels and of the tap lives here, so both pictures (3D `Map3D.tsx`, simple `WorldPillars.tsx`) and the view
 * (`MapView.tsx`) agree.
 * <code>
 *   tap / drag   one limit per pointer type (`pointerType` of each event, never the screen size): below it a press is a tap, at it
 *                the drag starts — no movement falls in between. No time limit: a slow tap is a tap
 *   zoom levels  the view follows what one looks at: a region becomes the current one when it fills LEVEL_IN of the picture (along
 *                its fuller side) and lies under its middle; it stays until it fills less than LEVEL_OUT (hysteresis: no flicker at a
 *                limit). Checked only when the fingers or the wheel have rested SETTLE_MS — the camera never moves for it
 *   tower hit    a tower drawn at least TOWER_HIT_PX wide is chosen by one tap at any level
 *   fresh box    a box opened by a tap ignores presses for BOX_FRESH_MS (the lifted finger never presses its button)
 * </code>
 */

/** Movement (CSS px) below which a press is a tap; at or above it the world moves. */
export const TAP_SLOP_TOUCH = 10;
export const TAP_SLOP_MOUSE = 4;
export const tapSlop = (pointerType: string): number => (pointerType === 'mouse' ? TAP_SLOP_MOUSE : TAP_SLOP_TOUCH);

/** A region becomes current when it fills this share of the picture… */
export const LEVEL_IN = 0.6;
/** …and stays current until it fills less than this. */
export const LEVEL_OUT = 0.4;
/** The camera must rest this long (ms) after a drag, pinch or wheel before the level follows. */
export const SETTLE_MS = 220;

/** A tower at least this wide on the screen (CSS px) is hit directly, whatever the level. */
export const TOWER_HIT_PX = 22;

/** A box opened by a tap does not take presses for this long (ms). */
export const BOX_FRESH_MS = 380;

/**
 * 2026-12-24 (GUARDIANS-ORDER §4, §6) — how long the map shows a moment of a challenge before it goes on by itself (ms; a tap ends it
 * earlier): the guardians gather within about three seconds, the light on the paths runs about 1.5 s and fades, he gets his light, he
 * bows and goes. With reduced motion or none the pictures stand at their end at once: only the line is read.
 */
export const MOMENT_MS = { gather: 3400, right: 2100, wrong: 1800, gaveWay: 1800 } as const;
export const MOMENT_QUICK_MS = { gather: 900, right: 1000, wrong: 1400, gaveWay: 1000 } as const;

/** The visible ground (island units): its box and the ground point under the middle of the picture. */
export interface GroundView { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly cx: number; readonly cy: number }

/** How much of the picture a box fills, along the side it fills more (0–1). */
export function fillOf(view: GroundView, box: readonly [number, number, number, number]): number {
  const vw = Math.max(1e-6, view.x1 - view.x0), vh = Math.max(1e-6, view.y1 - view.y0);
  const ix = Math.max(0, Math.min(view.x1, box[2]) - Math.max(view.x0, box[0]));
  const iy = Math.max(0, Math.min(view.y1, box[3]) - Math.max(view.y0, box[1]));
  if (ix <= 0 || iy <= 0) return 0;
  return Math.max(ix / vw, iy / vh);
}

/**
 * The region the view stands in now: walking the regions under the middle of the picture from the top down, each is entered while
 * it fills enough (LEVEL_IN; LEVEL_OUT for one already entered — `inside`). Pure.
 */
export function levelRegion(path: readonly string[], fill: (key: string) => number, inside: (key: string) => boolean): string | null {
  let at: string | null = null;
  for (const k of path) {
    if (fill(k) >= (inside(k) ? LEVEL_OUT : LEVEL_IN)) at = k;
    else break;
  }
  return at;
}

/*
 * 2026-12-24 (MOTION-ORDER §4) — THE ORDER AFTER AN ANSWER, one thing at a time: W1 the camera (only if the things concerned are not in
 * the picture), W4 the light of the guardian who asked goes out, W3 the light runs along the paths, W4 at the others, W6 everyone who
 * falls at the same time, W9 the basin of the region rises — then the next question (M9). Without W3 and W6 at most 1.5 s, with
 * everything at most 5 s (the camera's share shrinks first). Weak devices (a movement below 30 frames per second) leave out W3, the
 * flowers and W9; the answer is never slower. Offsets in ms after the moment's start; null: that step does not happen.
 */
export const W_MS = { camMax: 900, out: 600, run: 1000, grow: 600, gave: 1700, gaveWeak: 1100, basin: 800, short: 1500, all: 5000, read: 900 } as const;
export interface MomentPlan {
  readonly cam: number;
  readonly askerOut: number;
  readonly run: number | null;
  readonly othersOut: number | null;
  readonly gave: number | null;
  readonly basin: number | null;
  readonly end: number;
}
export function rightPlan(o: { readonly cam: number; readonly spread: boolean; readonly gave: boolean; readonly basin: boolean; readonly weak: boolean }): MomentPlan {
  const spread = o.spread && !o.weak, basin = o.basin && o.gave && !o.weak, gaveMs = o.weak ? W_MS.gaveWeak : W_MS.gave;
  const rest = W_MS.out + (spread ? W_MS.run + W_MS.out : 0) + (o.gave ? gaveMs : 0) + (basin ? W_MS.basin : 0);
  const cam = Math.round(Math.max(0, Math.min(o.cam, W_MS.camMax, (spread || o.gave ? W_MS.all : W_MS.short) - rest)));
  let t = cam;
  const askerOut = t; t += W_MS.out;
  const run = spread ? t : null; if (spread) t += W_MS.run;
  const othersOut = spread ? t : null; if (spread) t += W_MS.out;
  const gave = o.gave ? t : null; if (o.gave) t += gaveMs;
  const bs = basin ? t : null; if (basin) t += W_MS.basin;
  return { cam, askerOut, run, othersOut, gave, basin: bs, end: t };
}
/** A wrong answer: W1, then W5 (he grows and gets his light, 600 ms), then a moment to read the line. */
export const wrongPlanEnd = (cam: number): number => Math.round(Math.min(cam, W_MS.camMax) + W_MS.grow + W_MS.read);

/*
 * 2026-12-24 (MOTION-ORDER §4 "Weak devices") — how fast the map moves while something moves: the time between chained frames (the
 * renderer reports every frame). Below 30 frames per second over the last frames, the order after an answer gets shorter (`rightPlan`
 * weak). A pause (> 250 ms) is no frame time: the world rests.
 */
let lastFrameAt = 0, frameEma = 0, frameN = 0;
export function noteMovingFrame(now: number): void {
  const d = now - lastFrameAt;
  lastFrameAt = now;
  if (!(d > 0) || d > 250) return;
  frameEma = frameN === 0 ? d : frameEma * 0.9 + d * 0.1;
  frameN += 1;
}
export const weakMotion = (): boolean => frameN >= 12 && frameEma > 1000 / 30;

/*
 * 2026-12-25 (the owner: "the small info with the name … for most of the towers in the centre, or the regions in the centre, so that I
 * see: here is what I'm searching for") — WHICH THINGS NAME THEMSELVES at rest: those whose place lies in the middle of the visible
 * ground (an ellipse of NAME_SHARE of its width and height round the ground point under the middle of the picture), the nearest first,
 * at most `max`. The pictures then drop a name that would cover a nearer one (`declutterAbove`, ui/above.ts). Pure.
 */
export const NAME_SHARE = 0.34;
/** Regions are fewer and larger: their middle may lie further out (at the island every big region names itself). */
export const NAME_SHARE_REGIONS = 0.46;
export const NAMES_WIDE = 8, NAMES_NARROW = 5;
/**
 * 2026-12-25 (the owner: "when I'm only focused on a part because I'm going through it, the persons aren't traveling to this tower or
 * to the center") — THE TOWER ONE LOOKS AT: zoomed in close (the names are the towers') and nothing chosen, the tower nearest the
 * ground point under the middle of the picture, within an ellipse of LOOK_SHARE of the visible ground; its helpers come to it
 * (`rgView.lookMusterOf`). None that near the middle: the region's centre keeps them.
 */
export const LOOK_SHARE = 0.2;
export function namesInMiddle(view: GroundView, cands: readonly { readonly key: string; readonly x: number; readonly y: number }[], max: number, share = NAME_SHARE): string[] {
  const ax = Math.max(1e-6, (view.x1 - view.x0) * share), ay = Math.max(1e-6, (view.y1 - view.y0) * share);
  const inside: { readonly key: string; readonly d: number }[] = [];
  for (const c of cands) {
    const dx = (c.x - view.cx) / ax, dy = (c.y - view.cy) / ay, d = dx * dx + dy * dy;
    if (d <= 1) inside.push({ key: c.key, d });
  }
  inside.sort((a, b) => a.d - b.d || (a.key < b.key ? -1 : 1));
  return inside.slice(0, Math.max(0, max)).map((c) => c.key);
}
