/**
 * 2026-12-24 (GUARDIANS-ORDER §3, §6, §7) — THE GUARDIANS ON A 2D CANVAS: the simple map draws the whole guardian here; the 3D map's
 * overlay draws the parts that must stay readable at a fixed size on the screen (the lights over the heads, the small light on the
 * paths, the people's bubble and lock). The look is decided in `map3d/m3Guardians.ts`; nothing here knows the challenge.
 * <code>
 *   lights     soft light sprites (made once per tone and light, then only drawn — no gradient per frame): single dots, from 8 on a
 *              short line of them; on a light land a faint shade under each so the light reads on bright grass
 *   person     the simple map's guardian: four round forms (feet, body, head) like the 3D figure, a thin darker edge, a soft shadow
 *   signs      a small speech bubble (one can talk to her now) or a small lock (not yet) — line art in the map's ink on its surface
 *   flowers    four small petals and a centre, coming up (k 0 … 1)
 * </code>
 */

import type { Rgb } from '../wmColors';
import { DOT_CORE, DOT_STEP_MIN, FIT_MIN, LIGHT_COOL, LIGHT_WARM, LINE_ENDS, lightOutK, lightsLayoutKept, TALK_H, TALK_W, type WalkerTalk } from '../map3d/m3Guardians';

const BUBBLE_DOTS = [-3.2, 0, 3.2] as const, SIDES = [-1, 1] as const;
const css = (c: Rgb, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/** The line's colours (made once). */
const COOL_CSS = css(LIGHT_COOL), WARM_CSS = css(LIGHT_WARM), LINE_GLOW = css(LIGHT_COOL, 0.22), LINE_RIM = 'rgba(52,40,24,0.42)';

/** The sprite's size in px of its own canvas (drawn smaller: sharp at a device pixel ratio of 2). */
const SPRITE = 40;
const sprites = new Map<string, HTMLCanvasElement | null>();
/**
 * A soft light (cool or warm) — a small bright pearl with a soft glow; on a light land a soft darker ring round it, so the light reads on
 * bright grass and on a tower's pale top. Null without a document (checks).
 */
function sprite(warm: boolean, dark: boolean): HTMLCanvasElement | null {
  const k = `${warm ? 'w' : 'c'}${dark ? 'd' : 'l'}`;
  if (sprites.has(k)) return sprites.get(k)!;
  if (typeof document === 'undefined') { sprites.set(k, null); return null; }
  const cv = document.createElement('canvas');
  cv.width = SPRITE; cv.height = SPRITE;
  const ctx = cv.getContext('2d');
  if (ctx === null) { sprites.set(k, null); return null; }
  const c = SPRITE / 2, col = warm ? LIGHT_WARM : LIGHT_COOL;
  if (!dark) {
    const sh = ctx.createRadialGradient(c, c, 0, c, c, c);
    sh.addColorStop(0, 'rgba(52,40,24,0.6)'); sh.addColorStop(0.36, 'rgba(52,40,24,0.46)'); sh.addColorStop(0.6, 'rgba(52,40,24,0.12)'); sh.addColorStop(0.75, 'rgba(52,40,24,0)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, SPRITE, SPRITE);
  }
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  if (dark) { g.addColorStop(0, css([255, 254, 248], 1)); g.addColorStop(0.2, css(col, 1)); g.addColorStop(0.36, css(col, 0.62)); g.addColorStop(0.68, css(col, 0.14)); g.addColorStop(1, css(col, 0)); }
  else { g.addColorStop(0, css([255, 254, 248], 1)); g.addColorStop(0.18, css(col, 1)); g.addColorStop(0.3, css(col, 0.96)); g.addColorStop(0.42, css(col, 0.22)); g.addColorStop(0.55, css(col, 0)); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, SPRITE, SPRITE);
  sprites.set(k, cv);
  return cv;
}

/** One soft light at (x, y), `s` px wide (its glow), `a` opaque. Without a sprite (no document): a plain dot. */
export function drawLight(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, warm: boolean, dark: boolean): void {
  if (a <= 0.01) return;
  const sp = sprite(warm, dark);
  ctx.globalAlpha = Math.min(1, a);
  if (sp !== null) ctx.drawImage(sp, x - s / 2, y - s / 2, s, s);
  else { ctx.fillStyle = css(warm ? LIGHT_WARM : LIGHT_COOL); ctx.beginPath(); ctx.arc(x, y, s * 0.18, 0, Math.PI * 2); ctx.fill(); }
}

/**
 * A guardian's life over his head: `n` lights (a fraction while one goes out), `warm` of them warmer, centred at `x`, their middle at
 * `y` (px), one light unit `u` px apart; `alpha` (a faded tower's guardian: half), `bright` (0 … 1: a quick answer, a little brighter).
 * From 8 on one short line of light: a soft edge (dark land: a glow; light land: a darker rim), the light, its warm share at the right.
 * `maxW` (px, from `fitLives`): the width it may take beside its neighbours — dots move closer, the line gets shorter.
 */
export function drawLights(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, n: number, warm: number, alpha: number, bright: number, dark: boolean, maxW = Infinity, going = false): void {
  const L = lightsLayoutKept(n, warm);
  if (L.kind === 'none') return;
  const s = u * (2.8 + 0.35 * bright), a = alpha * (0.9 + 0.1 * bright);
  if (L.kind === 'dots') {
    const k = L.dots.length, step = k > 1 ? Math.max(DOT_STEP_MIN * u, Math.min(u, (maxW - DOT_CORE * u) / (k - 1))) : u;
    /* 2026-12-24 (MOTION-ORDER W4) — a light going out grows to 2.4× its size while it fades (600 ms); a coming light only fades in. */
    for (const d of L.dots) drawLight(ctx, x + d.x * step, y, going && d.a < 1 ? s * lightOutK(d.a).s : s, a * d.a, d.warm, dark);
  } else {
    const full = L.len * u, len = Math.max(FIT_MIN * full, Math.min(full, maxW - LINE_ENDS * u));
    const x0 = x - len / 2, x1 = x0 + len, xw = x1 - (len * L.warmLen) / L.len;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, a);
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y);
    ctx.strokeStyle = dark ? LINE_GLOW : LINE_RIM; ctx.lineWidth = u * (dark ? 2.3 : 1.85); ctx.stroke();
    ctx.lineWidth = u * (0.95 + 0.15 * bright);
    if (xw > x0 + 0.01) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(xw, y); ctx.strokeStyle = COOL_CSS; ctx.stroke(); }
    if (L.warmLen > 0.01) { ctx.beginPath(); ctx.moveTo(Math.max(x0, xw), y); ctx.lineTo(x1, y); ctx.strokeStyle = WARM_CSS; ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.strokeStyle = 'rgba(255,254,248,0.85)'; ctx.lineWidth = u * 0.36; ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** The small warm light on the paths (and its trail: smaller `k`). */
export function drawRunLight(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, k: number, dark: boolean): void {
  drawLight(ctx, x, y, 15 * k, a, true, dark);
  ctx.globalAlpha = 1;
}

/** A person's sign centred at (x, y): a speech bubble or a small lock, in the map's ink on its surface. */
export function drawTalk(ctx: CanvasRenderingContext2D, x: number, y: number, talk: WalkerTalk, ink: Rgb, surface: Rgb, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (talk === 'bubble') {
    const w = TALK_W, h = TALK_H - 3, x0 = x - w / 2, y0 = y - h / 2 - 1.5, r = 3.5;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0); ctx.lineTo(x0 + w - r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + r, r); ctx.lineTo(x0 + w, y0 + h - r); ctx.arcTo(x0 + w, y0 + h, x0 + w - r, y0 + h, r);
    ctx.lineTo(x - 1, y0 + h); ctx.lineTo(x - 4, y0 + h + 3.5); ctx.lineTo(x - 4.2, y0 + h); ctx.lineTo(x0 + r, y0 + h); ctx.arcTo(x0, y0 + h, x0, y0 + h - r, r); ctx.lineTo(x0, y0 + r); ctx.arcTo(x0, y0, x0 + r, y0, r);
    ctx.closePath();
    ctx.fillStyle = css(surface, 0.96); ctx.fill();
    ctx.strokeStyle = css(ink, 0.72); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = css(ink, 0.62);
    for (const dx of BUBBLE_DOTS) { ctx.beginPath(); ctx.arc(x + dx, y0 + h / 2, 0.95, 0, Math.PI * 2); ctx.fill(); }
  } else {
    const w = 9, h = 7, x0 = x - w / 2, y0 = y - 1;
    /* The shackle on a halo of the surface (it reads on any ground), then the body. */
    ctx.beginPath(); ctx.arc(x, y0, 2.9, Math.PI, 0); ctx.strokeStyle = css(surface, 0.9); ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = css(ink, 0.72); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.fillStyle = css(surface, 0.96); ctx.fill(); ctx.strokeStyle = css(ink, 0.72); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = css(ink, 0.62); ctx.beginPath(); ctx.arc(x, y0 + h / 2, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * The simple map's guardian: feet at (x, yFoot), `h` px high, his colours, `alpha`, a bow (0 … 1, towards `face`: −1 left … 1 right on
 * the screen) and the feet's step phase (−1: standing).
 */
export function drawPerson(ctx: CanvasRenderingContext2D, x: number, yFoot: number, h: number, col: { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb },
  alpha: number, bow: number, step: number, face: number): void {
  if (alpha <= 0.01 || h < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const edge = css(col.feet, 0.9), lw = Math.max(0.6, h * 0.045);
  ctx.fillStyle = 'rgba(20,18,14,0.18)';
  ctx.beginPath(); ctx.ellipse(x, yFoot, h * 0.26, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  const a = step >= 0 ? Math.sin(step * 2 * Math.PI) : 0;
  for (const side of SIDES) {
    const lift = step >= 0 ? Math.max(0, a * side) * h * 0.06 : 0;
    ctx.beginPath(); ctx.ellipse(x + side * h * 0.1, yFoot - h * 0.07 - lift, h * 0.09, h * 0.075, 0, 0, Math.PI * 2);
    ctx.fillStyle = css(col.feet); ctx.fill();
  }
  const bx = x + face * bow * h * 0.05, by = yFoot - h * (0.45 - 0.02 * bow);
  ctx.beginPath(); ctx.ellipse(bx, by, h * 0.21, h * 0.25, face * bow * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = css(col.body); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke();
  const hx = x + face * bow * h * 0.15, hy = yFoot - h * (0.84 - 0.08 * bow);
  ctx.beginPath(); ctx.arc(hx, hy, h * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = css(col.head); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke();
  ctx.restore();
}

/** A small flower at (x, y), `r` px (its petals), coming up (`k` 0 … 1). */
export function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tone: Rgb, k: number): void {
  if (k <= 0.01 || r < 0.3) return;
  const q = r * k;
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.fillStyle = css(tone);
  for (let i = 0; i < 4; i += 1) { const a = (i * Math.PI) / 2 + 0.4; ctx.beginPath(); ctx.arc(x + Math.cos(a) * q * 0.62, y + Math.sin(a) * q * 0.4, q * 0.48, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(214,170,60,0.95)';
  ctx.beginPath(); ctx.arc(x, y, q * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

/*
 * 2026-12-24 (MOTION-ORDER W7) — LOCK BECOMES SPEECH BUBBLE: the person is content — the lock fades out in LOCK_OUT_MS, then the bubble
 * grows from 0.6 to 1 (and fades in) in BUBBLE_IN_MS. Reduced motion: the same fades, no growing; off: at once. One track per picture.
 */
export const LOCK_OUT_MS = 120, BUBBLE_IN_MS = 220;
const easeOutT = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3);
export class TalkTrack {
  private readonly m = new Map<string, { from: WalkerTalk; to: WalkerTalk; t0: number }>();
  private until = 0;
  look(id: string, talk: WalkerTalk, now: number, motion: 'full' | 'reduced' | 'off'): { readonly talk: WalkerTalk; readonly a: number; readonly s: number } {
    const e = this.m.get(id);
    if (e === undefined) { this.m.set(id, { from: talk, to: talk, t0: 0 }); return { talk, a: 1, s: 1 }; }
    if (e.to !== talk) { e.from = e.to; e.to = talk; e.t0 = motion === 'off' ? 0 : now; if (e.t0 > 0) this.until = Math.max(this.until, now + LOCK_OUT_MS + BUBBLE_IN_MS); }
    if (e.t0 === 0) return { talk: e.to, a: 1, s: 1 };
    const t = now - e.t0;
    if (t < LOCK_OUT_MS) return { talk: e.from, a: 1 - t / LOCK_OUT_MS, s: 1 };
    const k = easeOutT((t - LOCK_OUT_MS) / BUBBLE_IN_MS);
    if (k >= 1) e.t0 = 0;
    return { talk: e.to, a: k, s: motion === 'full' ? 0.6 + 0.4 * k : 1 };
  }
  busy(now: number): boolean { return now < this.until; }
}

/** A person's sign as the track has it now (centred at x, y). */
export function drawTalkNow(ctx: CanvasRenderingContext2D, x: number, y: number, look: { readonly talk: WalkerTalk; readonly a: number; readonly s: number }, ink: Rgb, surface: Rgb): void {
  if (look.a <= 0.01) return;
  if (look.s === 1) { drawTalk(ctx, x, y, look.talk, ink, surface, look.a); return; }
  ctx.save();
  ctx.translate(x, y); ctx.scale(look.s, look.s);
  drawTalk(ctx, 0, 0, look.talk, ink, surface, look.a);
  ctx.restore();
}
