/**
 * 2026-12-25 (the conquered look, `map3d/m3Banner.ts`) — THE BANNER in the 2D picture: the same sign as in 3D, drawn on the canvas.
 * A pole up from the middle of the tower's top, a swallow-tailed cloth to its right in the held colour over a pale rim, a pale knob.
 * QUIET (dimmed, or where the map is quiet — a tower too small for more than a dot): line art — the pole, the cloth's outline in its
 * quiet colour over a pale halo, no fill. It stands still (no movement rule needed). Returns the pole's top (for the masterly ★).
 */

import { mix, rgbCss, type Rgb } from '../wmColors';
import { BANNER_H, BANNER_NOTCH, BANNER_TOP, BANNER_W, bannerColour, bannerPole, bannerRim, quietOf } from '../map3d/m3Banner';

export interface BannerLook { readonly dark: boolean; readonly ink: Rgb }

/** The cloth's outline (px): from the pole at (x, top) to the right, its notch on the far side. */
function cloth(ctx: CanvasRenderingContext2D, x: number, top: number, w: number, h: number): void {
  const x1 = x + w, notch = x1 - w * BANNER_NOTCH;
  ctx.beginPath();
  ctx.moveTo(x, top); ctx.lineTo(x1, top); ctx.lineTo(notch, top + h / 2); ctx.lineTo(x1, top + h); ctx.lineTo(x, top + h); ctx.closePath();
}

/**
 * One banner standing at (x, y) — the middle of the tower's top — `pole` px high, in the colour of the held tone `tone` (0 … 1, the
 * guardians' scale). Returns the pole's top (y).
 */
export function drawBanner(ctx: CanvasRenderingContext2D, x: number, y: number, pole: number, tone: number, quiet: boolean, look: BannerLook): number {
  const rim = rgbCss(bannerRim(look.dark)), top = y - pole, w = Math.max(6, pole * BANNER_W), h = Math.max(4, pole * BANNER_H);
  const ct = y - pole * BANNER_TOP, colour = bannerColour(tone, look.dark);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  /* The pole over a pale halo (it reads on any ground). */
  ctx.strokeStyle = rim; ctx.lineWidth = quiet ? 3 : 3.6;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top); ctx.stroke();
  ctx.strokeStyle = rgbCss(quiet ? mix(bannerPole(look.dark), bannerRim(look.dark), 0.3) : bannerPole(look.dark)); ctx.lineWidth = quiet ? 1.2 : 1.6;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top); ctx.stroke();
  cloth(ctx, x + 0.6, ct, w, h);
  ctx.strokeStyle = rim; ctx.lineWidth = quiet ? 3 : 3.4; ctx.stroke();
  if (quiet) {
    ctx.strokeStyle = rgbCss(quietOf(colour, true)); ctx.lineWidth = 1.3; ctx.stroke();
  } else {
    ctx.fillStyle = rgbCss(colour); ctx.fill();
    ctx.strokeStyle = rgbCss(mix(colour, look.ink, 0.45)); ctx.lineWidth = 0.8; ctx.stroke();
  }
  /* The knob. */
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, top, quiet ? 1.6 : 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rgbCss(bannerPole(look.dark)); ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
  return top;
}
