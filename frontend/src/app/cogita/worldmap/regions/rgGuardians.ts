/**
 * 2026-12-24 (GUARDIANS-ORDER §3, §6, §7) — THE GUARDIANS ON A 2D CANVAS: the simple map draws the whole guardian here; the 3D map's
 * overlay draws the parts that must stay readable at a fixed size on the screen (the dots over the heads, the small light on the
 * paths, the people's bubble and lock). The look is decided in `map3d/m3Guardians.ts`; nothing here knows the challenge.
 * <code>
 *   life       2026-12-25 (owner) — dots, always: light green (taken) first, then light red (still held), each in a thin ring (dark by
 *              day, a darker edge and a faint glow at night); plain filled circles (no gradient per frame); rows as `livesGrid` says
 *   person     the simple map's guardian: four round forms (feet, body, head) like the 3D figure, a thin darker edge, a soft shadow
 *   signs      a small speech bubble (one can talk to her now) or a small lock (not yet) — line art in the map's ink on its surface
 *   dot        2026-12-26: a guardian whose tower is too small on the screen for a figure — one dot of his colour in the same thin ring
 *   flowers    four small petals and a centre, coming up (k 0 … 1)
 * </code>
 */

import { toScr, type View } from '../wmCamera';
import { mix, rgbCss, type Rgb } from '../wmColors';
import { bricksOf, COURSE_H, type WallSection } from '../map3d/m3Wall';
import { LIFE_DISC, LIFE_STEPS, LIFE_TAKEN, lifeAt, lifeColour, lifeRing, lifeTurnScale, mapLives, TALK_H, TALK_W, type WalkerTalk } from '../map3d/m3Guardians';

const BUBBLE_DOTS = [-3.2, 0, 3.2] as const, SIDES = [-1, 1] as const;
const css = (c: Rgb, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/** The dots' colours as CSS (made once per step of the way, per ground). */
const FILLS: string[] = [], GLOWS: string[] = [];
const fillOf = (g: number): string => { const i = Math.round(Math.max(0, Math.min(1, g)) * LIFE_STEPS); return FILLS[i] ?? (FILLS[i] = css(lifeColour(i / LIFE_STEPS))); };
const glowOf = (g: number): string => { const i = Math.round(Math.max(0, Math.min(1, g)) * LIFE_STEPS); return GLOWS[i] ?? (GLOWS[i] = css(lifeColour(i / LIFE_STEPS), 0.26)); };
const RINGS = { day: css(lifeRing(false)), night: css(lifeRing(true)) } as const;
const P = { x: 0, y: 0 };

/** One dot at (x, y): `D` px wide with its ring, its colour on the way light red (0) … light green (1). */
function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, D: number, g: number, dark: boolean): void {
  const r = D / 2;
  if (dark) { ctx.fillStyle = glowOf(g); ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = dark ? RINGS.night : RINGS.day;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fillOf(g);
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.4, r - Math.max(0.75, 0.17 * D)), 0, Math.PI * 2); ctx.fill();
}

/**
 * A guardian's life over his head, centred at `x`, its bottom row's middle at `y` (px), one light unit `u`: `total` dots, of which
 * `left` (a fraction while one turns: W4) still his own — light red; the others taken — light green, first, from the left. The dot that
 * turns changes its colour along the way and grows and settles (`lifeTurnScale`). `alpha` (one who goes), `bright`
 * (0 … 1: a quick answer, a little larger). `maxW` (px, from `fitLives`): the room beside its neighbours — the dots come closer, then
 * wrap into rows going up.
 */
export function drawLights(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, left: number, total: number, alpha: number, bright: number, dark: boolean, maxW = Infinity): void {
  const l = Number.isFinite(left) ? Math.max(0, left) : 0;
  const n = Math.max(Number.isFinite(total) ? Math.round(total) : 0, Math.ceil(l - 1e-6));
  if (n <= 0 || alpha <= 0.01) return;
  const G = mapLives(n, u, maxW), taken = n - l, D = LIFE_DISC * G.pitch * (1 + 0.1 * bright);
  ctx.globalAlpha = Math.min(1, alpha);
  for (let i = 0; i < n; i += 1) {
    const g = Math.max(0, Math.min(1, taken - i));
    lifeAt(G, i, P);
    drawDot(ctx, x + P.x, y - P.y, g > 0 && g < 1 ? D * lifeTurnScale(g) : D, g, dark);
  }
  ctx.globalAlpha = 1;
}

/** 2026-12-26 — a guardian as a dot of his colour (`guardLod` 1), centred at (x, y), `D` px wide with its ring. */
export function drawGuardDot(ctx: CanvasRenderingContext2D, x: number, y: number, D: number, colour: Rgb, dark: boolean): void {
  const r = D / 2;
  ctx.fillStyle = dark ? RINGS.night : RINGS.day;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = css(colour);
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, r - 0.8), 0, Math.PI * 2); ctx.fill();
}

/** The small light on the paths (W3: it runs to the guardians whose dots turn green — light green itself; its trail: smaller `k`). */
export function drawRunLight(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, k: number, dark: boolean): void {
  if (a <= 0.01) return;
  ctx.globalAlpha = Math.min(1, a);
  drawDot(ctx, x, y, 6.5 * k, 1, dark);
  ctx.globalAlpha = 1;
}
/** The colour the light on the paths has (the checks compare). */
export const RUN_LIGHT: Rgb = LIFE_TAKEN;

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

/** 2026-12-27 — the wall the guardians build round what is chosen (`m3Wall.bricksOf`, the 3D map's stones): brick by brick, the far ones first. */
export function drawGuardWall(ctx: CanvasRenderingContext2D, v: View, walls: readonly { readonly wall: WallSection; readonly built: number; readonly height: number }[], dark: boolean): void {
  if (walls.length === 0) return;
  const stone: Rgb = dark ? [132, 122, 106] : [214, 198, 168], pale: Rgb = dark ? [178, 172, 158] : [247, 243, 232], edge: Rgb = dark ? [40, 38, 34] : [96, 84, 66];
  const rows: { readonly y: number; readonly z: number; readonly p: readonly number[]; readonly w: number; readonly c: Rgb }[] = [];
  for (const l of walls) for (const q of bricksOf(l.wall, l.built)) {
    const h = COURSE_H * l.height, z = q.post ? 0 : q.course * h, top = q.post ? q.course * h + 2.5 * l.height : z + h * q.up;
    const tx = Math.cos(q.yaw) * q.len / 2, ty = -Math.sin(q.yaw) * q.len / 2;
    const [ax, ay] = toScr(v, q.x - tx, q.y - ty, (z + top) / 2), [bx, by] = toScr(v, q.x + tx, q.y + ty, (z + top) / 2);
    const [, y0] = toScr(v, q.x, q.y, z), [, y1] = toScr(v, q.x, q.y, top), body = l.wall.begun ? pale : stone;
    rows.push({ y: y0, z: q.course, p: [ax, ay, bx, by], w: Math.max(1.6, Math.abs(y0 - y1) + 0.35 * l.wall.thick * v.s), c: q.post ? mix(body, edge, 0.3) : mix(body, edge, 0.1 - 0.04 * q.course) });
  }
  rows.sort((a, b) => a.y - b.y || a.z - b.z);
  ctx.save();
  ctx.lineCap = 'butt'; ctx.setLineDash([]);
  for (const pass of [0, 1]) for (const r of rows) {
    ctx.strokeStyle = rgbCss(pass === 0 ? edge : r.c); ctx.lineWidth = r.w + (pass === 0 ? 1.4 : 0);
    ctx.beginPath(); ctx.moveTo(r.p[0]!, r.p[1]!); ctx.lineTo(r.p[2]!, r.p[3]!); ctx.stroke();
  }
  ctx.restore();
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
