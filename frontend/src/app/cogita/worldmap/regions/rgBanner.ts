/**
 * 2026-12-25 (the conquered look, `map3d/m3Banner.ts`) — THE BANNER in the 2D picture: the same sign as in 3D, drawn on the canvas.
 * A pole up from the middle of the tower's top, a swallow-tailed cloth to its right in the held colour over a pale rim, a pale knob.
 * QUIET (dimmed, or where the map is quiet — a tower too small for more than a dot): line art — the pole, the cloth's outline in its
 * quiet colour over a pale halo, no fill. It stands still (no movement rule needed). Returns the pole's top (for its ★, gold or empty).
 * The pillars draw it from a sprite cache (`drawBannerSprite`); `drawBanner` is the picture itself.
 */

import { mix, rgbCss, type Rgb } from '../wmColors';
import { lifeRing } from '../map3d/m3Guardians';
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

/**
 * 2026-12-26 — THE EMPTY STAR over a banner (`m3Banner.starOf` 'open': won, but not fully yet): the gold star's shape, only its pale
 * outline in the dots' thin dark edge (it reads on light and on dark land); nothing inside.
 */
export function drawStarOpen(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dark: boolean): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 === 0 ? r : r * 0.45; if (i === 0) ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  ctx.closePath();
  ctx.strokeStyle = rgbCss(lifeRing(dark)); ctx.lineWidth = Math.max(2.6, r * 0.46); ctx.stroke();
  ctx.strokeStyle = rgbCss(bannerRim(dark)); ctx.lineWidth = Math.max(1.4, r * 0.26); ctx.stroke();
  ctx.restore();
}

/*
  The banner as a SPRITE: drawn once per look (light, quiet, tone in BANNER_TONES parts — under half a degree of hue —, pole in half px, the
  canvas's scale) into a small canvas, then one drawImage per banner. Measured: the vector banner costs ~0.04 ms, so a map of 200
  conquered towers would pay ~8 ms a frame; the sprite costs a copy. At most SPRITE_MAX kept (the oldest goes first).
*/
const BANNER_TONES = 250, SPRITE_MAX = 512, PAD = 4;
type Sprite = { readonly c: HTMLCanvasElement | OffscreenCanvas; readonly ox: number; readonly oy: number; readonly w: number; readonly h: number };
const SPRITES = new Map<string, Sprite>();

/** As `drawBanner`, from the sprite cache (the same picture). Returns the pole's top (y). */
export function drawBannerSprite(ctx: CanvasRenderingContext2D, x: number, y: number, pole: number, tone: number, quiet: boolean, look: BannerLook): number {
  const m = ctx.getTransform(), k = Math.max(0.5, Math.min(4, Math.hypot(m.a, m.b)));
  const P = Math.round(pole * 2) / 2, step = Math.round(Math.max(0, Math.min(1, Number.isFinite(tone) ? tone : 1)) * BANNER_TONES);
  const key = `${look.dark ? 1 : 0}${quiet ? 1 : 0}|${step}|${P}|${k.toFixed(2)}|${look.ink.map(Math.round).join(',')}`;
  let s = SPRITES.get(key);
  if (s === undefined) {
    const W = Math.ceil((PAD * 2 + 0.6 + Math.max(6, P * BANNER_W)) * k), H = Math.ceil((P + PAD * 2) * k);
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    const g = c.getContext('2d') as CanvasRenderingContext2D | null;
    if (g === null) return drawBanner(ctx, x, y, pole, tone, quiet, look);
    g.scale(k, k);
    drawBanner(g, PAD, P + PAD, P, step / BANNER_TONES, quiet, look);
    s = { c, ox: PAD, oy: P + PAD, w: W / k, h: H / k };
    if (SPRITES.size >= SPRITE_MAX) { const first = SPRITES.keys().next().value; if (first !== undefined) SPRITES.delete(first); }
    SPRITES.set(key, s);
  }
  ctx.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h);
  return y - P;
}
