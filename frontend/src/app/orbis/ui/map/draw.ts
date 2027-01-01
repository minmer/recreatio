/**
 * ORBIS MAP — DRAWING ONE FRAME on a canvas. The colours are those of the map of the earlier worlds (`wmDaylight.mapPalette`:
 * day, light, dark), the care colours its tone scale green … yellow … orange … red. A level is told by the steps around a tower
 * (one, two, three, the last with a star), care by the shape of its sign — never by colour alone.
 */

import { contrast, luminance, mix, oklch, rgbCss, type Rgb } from '../../../cogita/worldmap/wmColors';
import type { MapPalette } from '../../../cogita/worldmap/wmDaylight';
import type { TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { TowerLook } from '../../run/session';
import { before, behind, greyFill, waiting, type Marked } from './choiceSigns';
import type { Cam, Size } from './camera';
import { LAND_LEAST, LAND_MOST } from './palette';
import { careWidth, FONT, type Care, type Font, type Frame } from './frame';
import { coastOf, seedOf, type MapIndex, type MapRegion } from './model';

export const FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const fontOf = (font: Font): string => `${FONT[font].weight} ${FONT[font].size}px ${FAMILY}`;

/** The least contrast of any text on the map. */
export const READABLE = 4.5;
const pushed = (colour: Rgb, from: Rgb, toward: Rgb, want: number): Rgb => {
  let out = colour;
  for (let k = 1; k <= 20 && contrast(out, from) < want; k += 1) out = mix(colour, toward, k / 20);
  return out;
};
/**
 * The colours of text and of what lies right behind it (a halo around the letters, a pill behind the counts). The light of the
 * day passes through the middle greys: there ground and ink are pushed apart, to black and white if need be.
 */
export function textColours(p: MapPalette): { readonly ink: Rgb; readonly soft: Rgb; readonly halo: Rgb } {
  const black: Rgb = [0, 0, 0]; const white: Rgb = [255, 255, 255];
  const lightText = luminance(p.ink) > luminance(p.surface);
  const [away, toward] = lightText ? [white, black] : [black, white];
  const halo = pushed(mix(p.surface, p.land, 0.25), p.ink, toward, 7);
  const ink = pushed(p.ink, halo, away, 7);
  const soft = pushed(mix(ink, halo, 0.22), halo, ink, READABLE + 0.2);
  return { ink, soft, halo };
}

export interface MapColours {
  readonly water: string; readonly sky: string; readonly shallow: string; readonly coast: string; readonly border: string;
  readonly ink: string; readonly soft: string; readonly halo: string; readonly accent: string; readonly above: string;
  readonly disc: string; readonly stone: string; readonly fallen: string; readonly done: readonly [string, string]; readonly doneInk: string;
  readonly star: string; readonly due: string; readonly warn: string; readonly onSign: string;
  /** Rim of a tower, the signs inside its body, far towers that are due or warn, and the ring of "begin here". */
  readonly rim: string; readonly onBody: string; readonly dueBody: string; readonly warnBody: string; readonly begin: string;
  /** Every colour a tower's body can have: each stands at least 3 : 1 off every land. */
  readonly bodies: readonly Rgb[];
  readonly landRgb: (region: MapRegion) => Rgb;
  readonly land: (region: MapRegion) => string;
  /** Land without a region of its own: behind a sign beside words. */
  readonly ground: string;
  readonly dark: boolean;
}

export function coloursOf(p: MapPalette): MapColours {
  const dark = p.dark;
  const text = textColours(p);
  const landOf = new Map<string, Rgb>();
  const tint = (hue: number): Rgb => oklch(dark ? 0.42 : 0.87, dark ? 0.08 : 0.09, hue);
  const landRgb = (region: MapRegion): Rgb => {
    const had = landOf.get(region.id);
    if (had !== undefined) return had;
    /* A continent has a shade of its own; a subregion is a touch lighter or darker than its neighbours. */
    const base = mix(p.land, tint(40 + region.seed * 300), dark ? 0.3 : 0.28);
    let colour = region.depth === 0 ? base : mix(base, region.seed < 0.5 ? p.surface : p.ink, (region.depth % 2 === 1 ? 0.09 : 0.04) + (region.seed % 0.25) * 0.12);
    const shade: Rgb = dark ? [0, 0, 0] : [255, 255, 255];
    for (let k = 0; k < 20 && (dark ? luminance(colour) > LAND_MOST : luminance(colour) < LAND_LEAST); k += 1) colour = mix(colour, shade, 0.12);
    landOf.set(region.id, colour);
    return colour;
  };
  /* By day dark, saturated bodies with white signs; in the dark bright bodies with dark signs. */
  const body: Record<'disc' | 'done1' | 'done2' | 'star' | 'fallen' | 'due' | 'warn', Rgb> = dark
    ? { disc: [238, 234, 224], done1: [160, 228, 172], done2: [112, 210, 140], star: [246, 200, 72], fallen: [178, 170, 164], due: [255, 186, 92], warn: [255, 150, 140] }
    : { disc: [66, 76, 112], done1: [24, 96, 52], done2: [14, 74, 40], star: [112, 72, 0], fallen: [88, 82, 80], due: [134, 70, 0], warn: [160, 28, 32] };
  const white: Rgb = dark ? [22, 24, 30] : [255, 255, 255];
  return {
    dark,
    water: rgbCss(p.water), sky: rgbCss(p.sky), shallow: rgbCss(mix(p.water, [255, 255, 255], dark ? 0.12 : 0.4)), coast: rgbCss(p.sand),
    border: rgbCss(mix(p.land, p.ink, dark ? 0.32 : 0.22)),
    ink: rgbCss(text.ink), soft: rgbCss(text.soft), halo: rgbCss(text.halo),
    accent: rgbCss(dark ? [255, 214, 120] : [112, 72, 18]), above: rgbCss(p.goal),
    disc: rgbCss(body.disc), stone: rgbCss(dark ? [120, 116, 108] : [220, 224, 240]), fallen: rgbCss(body.fallen),
    done: [rgbCss(body.done1), rgbCss(body.done2)], doneInk: rgbCss(white),
    star: rgbCss(body.star), due: rgbCss(oklch(0.76, 0.15, 68)), warn: rgbCss(oklch(dark ? 0.66 : 0.58, 0.19, 27)), onSign: dark ? '#14110c' : '#ffffff',
    rim: rgbCss(white), onBody: rgbCss(white), dueBody: rgbCss(body.due), warnBody: rgbCss(body.warn), begin: rgbCss(dark ? [255, 222, 130] : [255, 196, 40]),
    bodies: Object.values(body), landRgb,
    land: (region) => rgbCss(landRgb(region)), ground: rgbCss(p.land)
  };
}

/* -- Land: the circles of a region as one shape with a coast ----------------------------------------------- */

const SHAPES = new WeakMap<MapRegion, Map<string, Path2D>>();
/**
 * Each circle with a gently uneven rim that depends on where it lies; all turn the same way, so the fill unites them. A coast or
 * a border is the same shape a few pixels wider, filled beneath: filling costs little, wide strokes over hundreds of circles
 * cost whole frames. As many corners as the size on the screen can show; kept per step of zoom.
 */
export function outlineOf(region: MapRegion, zoom: number, wider = 0): Path2D {
  const step = Math.round(Math.log2(zoom) * 2);
  const s = 2 ** (step / 2);
  let kept = SHAPES.get(region);
  if (kept === undefined) { kept = new Map(); SHAPES.set(region, kept); }
  const key = `${step}|${wider}`;
  let path = kept.get(key);
  if (path !== undefined) return path;
  path = new Path2D();
  for (const c of region.land) {
    const n = Math.max(10, Math.min(72, Math.round((c.r * s) / 3)));
    const seed = seedOf(`${Math.round(c.x)}:${Math.round(c.y)}:${Math.round(c.r)}`);
    /* The land of a subregion keeps 60 units off the rim around it: the unevenness stays within that. */
    const { wave, pad: rim } = coastOf(region, c.r, s);
    const pad = rim + wider / s;
    const a1 = seed * 6.28; const a2 = seed * 37.7; const a3 = seed * 91.1;
    const k1 = 3 + Math.floor(seed * 3); const k2 = 7 + Math.floor((seed * 13) % 4);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const r = c.r + pad + wave * (0.55 * Math.sin(k1 * a + a1) + 0.3 * Math.sin(k2 * a + a2) + (n > 40 ? 0.15 * Math.sin(17 * a + a3) : 0));
      const x = c.x + Math.cos(a) * r; const y = c.y + Math.sin(a) * r;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    path.closePath();
  }
  if (kept.size > 12) kept.clear();
  kept.set(key, path);
  return path;
}

/* -- Signs -------------------------------------------------------------------------------------------------- */

/** Due: a clock. Warning: a triangle with a mark. Fallen: a square with a cross. */
export function sign(ctx: CanvasRenderingContext2D, kind: 'due' | 'warn' | 'fallen', x: number, y: number, r: number, c: MapColours): void {
  ctx.fillStyle = kind === 'due' ? c.due : kind === 'warn' ? c.warn : c.fallen;
  ctx.strokeStyle = c.onSign;
  ctx.lineWidth = Math.max(1, r * 0.22);
  ctx.beginPath();
  if (kind === 'due') {
    ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.6); ctx.lineTo(x, y); ctx.lineTo(x + r * 0.5, y + r * 0.15); ctx.stroke();
  } else if (kind === 'warn') {
    ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.15, y + r * 0.85); ctx.lineTo(x - r * 1.15, y + r * 0.85); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.45); ctx.lineTo(x, y + r * 0.15); ctx.moveTo(x, y + r * 0.45); ctx.lineTo(x, y + r * 0.55); ctx.stroke();
  } else {
    ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - r * 0.45, y - r * 0.45); ctx.lineTo(x + r * 0.45, y + r * 0.45); ctx.moveTo(x + r * 0.45, y - r * 0.45); ctx.lineTo(x - r * 0.45, y + r * 0.45); ctx.stroke();
  }
}

export function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: MapColours): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = c.halo; ctx.fill();
}

export function careRow(ctx: CanvasRenderingContext2D, x: number, y: number, care: Care, c: MapColours, measure: (t: string) => number, short: (n: number) => string): void {
  const w = careWidth(care, measure, short);
  pill(ctx, x - w / 2 - 6, y - 10, w + 8, 20, c);
  let at = x - w / 2;
  ctx.textAlign = 'left';
  for (const kind of ['due', 'warn', 'fallen'] as const) {
    const n = care[kind];
    if (n === 0) continue;
    sign(ctx, kind, at + 7, y, 6.5, c);
    ctx.font = fontOf('count'); ctx.fillStyle = c.ink; ctx.fillText(short(n), at + 17, y + 0.5);
    at += 22 + measure(short(n)) + 8;
  }
}

export function halo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, c: MapColours): void {
  ctx.strokeStyle = c.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 === 0 ? r : r * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/* -- Towers ------------------------------------------------------------------------------------------------ */

/** Far towers: many of one look in one path, so a few thousand cost a few milliseconds. */
function dots(ctx: CanvasRenderingContext2D, list: readonly { x: number; y: number; look: TowerLook }[], r: number, c: MapColours): void {
  const groups = new Map<string, { x: number; y: number }[]>();
  for (const t of list) {
    const key = `${t.look.care}|${t.look.level}`;
    const g = groups.get(key);
    if (g === undefined) groups.set(key, [t]); else g.push(t);
  }
  for (const [key, group] of groups) {
    const [care, level] = key.split('|').map(Number) as [number, number];
    ctx.beginPath();
    for (const { x, y } of group) {
      if (care === 2) { const s = r * 1.5; ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.75); ctx.lineTo(x - s, y + s * 0.75); ctx.closePath(); }
      else if (care === 1) { const s = r * 1.45; ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); }
      else if (level === -1) ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
      else if (level === 3 && r >= 3) star(ctx, x, y, r * 1.6);
      else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    }
    ctx.fillStyle = care === 2 ? c.warnBody : care === 1 ? c.dueBody : level === 3 ? c.star : level === 2 ? c.done[1] : level === 1 ? c.done[0] : level === -1 ? c.fallen : c.disc;
    ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = c.rim;
    ctx.stroke();
  }
}

export function tower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, look: TowerLook, c: MapColours): void {
  const { level, care } = look;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = level === 3 ? c.star : level === 2 ? c.done[1] : level === 1 ? c.done[0] : level === -1 ? c.fallen : c.disc;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = c.rim;
  if (level === -1) ctx.setLineDash([r * 0.45, r * 0.4]);
  ctx.stroke(); ctx.setLineDash([]);
  /* A tower not yet conquered: a small open door in its middle. */
  if (level === 0 && r >= 9) {
    ctx.fillStyle = c.onBody; ctx.beginPath();
    ctx.moveTo(x - r * 0.26, y + r * 0.42); ctx.lineTo(x - r * 0.26, y - r * 0.08); ctx.arc(x, y - r * 0.08, r * 0.26, Math.PI, 0); ctx.lineTo(x + r * 0.26, y + r * 0.42);
    ctx.closePath(); ctx.fill();
  }
  /* Three steps around the tower, one per level. */
  if (level > 0) {
    const ring = r + Math.max(2.5, r * 0.22);
    ctx.lineWidth = Math.max(2, r * 0.17);
    for (let i = 0; i < 3; i += 1) {
      const from = -Math.PI / 2 + (i * Math.PI * 2) / 3 + 0.17;
      ctx.beginPath(); ctx.arc(x, y, ring, from, from + (Math.PI * 2) / 3 - 0.34);
      ctx.strokeStyle = i < level ? (level === 3 ? c.star : c.done[1]) : c.halo;
      ctx.stroke();
    }
  }
  if (level === 3) { ctx.beginPath(); star(ctx, x, y, r * 0.72); ctx.fillStyle = c.onBody; ctx.fill(); }
  else if (level > 0 && r >= 7) {
    ctx.strokeStyle = c.onBody; ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.42, y); ctx.lineTo(x - r * 0.1, y + r * 0.34); ctx.lineTo(x + r * 0.45, y - r * 0.3); ctx.stroke();
  } else if (level === -1 && r >= 7) {
    ctx.strokeStyle = c.onBody; ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.beginPath(); ctx.moveTo(x - r * 0.35, y - r * 0.35); ctx.lineTo(x + r * 0.35, y + r * 0.35); ctx.moveTo(x + r * 0.35, y - r * 0.35); ctx.lineTo(x - r * 0.35, y + r * 0.35); ctx.stroke();
  }
  if (care > 0) sign(ctx, care === 1 ? 'due' : 'warn', x + r * 0.9, y - r * 0.9, Math.max(4.5, r * 0.46), c);
}

/* -- The whole picture -------------------------------------------------------------------------------------- */

export interface Marks {
  readonly selected: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  /** The thing the keyboard is at. */
  readonly focus: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  /** Of the chosen tower: what it needs by its entrance, by other entrances, and what builds on it. */
  readonly needs: readonly TowerId[];
  readonly others: readonly TowerId[];
  readonly above: readonly TowerId[];
}

export interface Drawing {
  readonly index: MapIndex;
  readonly frame: Frame;
  readonly cam: Cam;
  readonly size: Size;
  readonly colours: MapColours;
  readonly look: (id: TowerId) => TowerLook;
  readonly measure: (text: string, font: Font) => number;
  readonly marks: Marks;
  readonly dpr: number;
  readonly short: (n: number) => string;
  /** Only a part of the world is chosen. */
  readonly part?: PartView | null;
}

/** A line from a prerequisite to what builds on it, gently bent, with a head at the upper end. */
function link(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], r: number, colour: string, dash: number[], c: MapColours): void {
  const dx = to[0] - from[0]; const dy = to[1] - from[1];
  const long = Math.hypot(dx, dy);
  if (long < r * 2) return;
  const bend: [number, number] = [(from[0] + to[0]) / 2 - dy * 0.1, (from[1] + to[1]) / 2 + dx * 0.1];
  const a = Math.atan2(to[1] - bend[1], to[0] - bend[0]);
  const tip: [number, number] = [to[0] - Math.cos(a) * (r + 5), to[1] - Math.sin(a) * (r + 5)];
  for (const [style, width] of [[c.halo, 6], [colour, 2.5]] as const) {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.setLineDash(width > 3 ? [] : dash);
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.quadraticCurveTo(bend[0], bend[1], tip[0], tip[1]); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(tip[0] + Math.cos(a) * 4, tip[1] + Math.sin(a) * 4);
  ctx.lineTo(tip[0] - Math.cos(a - 0.45) * 9, tip[1] - Math.sin(a - 0.45) * 9);
  ctx.lineTo(tip[0] - Math.cos(a + 0.45) * 9, tip[1] - Math.sin(a + 0.45) * 9);
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
}

export function drawMap(ctx: CanvasRenderingContext2D, d: Drawing): void {
  const { index, frame, cam, size, colours: c, dpr, marks, part = null } = d;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sea = ctx.createLinearGradient(0, 0, 0, size.h);
  sea.addColorStop(0, c.sky); sea.addColorStop(1, c.water);
  ctx.fillStyle = sea; ctx.fillRect(0, 0, size.w, size.h);

  const world = (): void => { ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (size.w / 2 - cam.x * cam.s), dpr * (size.h / 2 - cam.y * cam.s)); };
  const px = 1 / cam.s;
  world();
  const chosen = marks.selected?.kind === 'region' ? marks.selected.id : null;
  const focused = marks.focus?.kind === 'region' ? marks.focus.id : null;
  const under = (region: MapRegion, wider: number, colour: string | CanvasPattern): void => { ctx.fillStyle = colour; ctx.fill(outlineOf(region, cam.s, wider)); };
  const grey = part !== null && frame.lands.some((r) => part.empty(r.id)) ? greyFill(ctx, c.dark, dpr, dpr * cam.s) : null;
  /* The water near every coast first, so that no continent's shallows lie on another's land. */
  for (const region of frame.lands) if (region.depth === 0) under(region, 8, c.shallow);
  for (const region of frame.lands) {
    if (region.depth === 0) under(region, 3, c.coast); else under(region, 1.5, c.border);
    if (region.id === chosen) under(region, 3, c.accent);
    under(region, 0, grey !== null && part!.empty(region.id) ? grey : c.land(region));
    if (region.id === focused && region.id !== chosen) {
      ctx.strokeStyle = c.accent; ctx.lineWidth = 3 * px; ctx.setLineDash([9 * px, 6 * px]);
      ctx.stroke(outlineOf(region, cam.s, 2)); ctx.setLineDash([]);
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const on = (id: TowerId): [number, number] => frame.on(index.at.get(id)!);
  const radius = frame.radius;

  const all = frame.towers.map((i) => {
    const [x, y] = frame.on(i);
    return { x, y, look: d.look(index.ids[i]!), mark: part?.mark(index.ids[i]!) ?? null };
  });
  const signed = part === null ? [] : all.filter((t): t is typeof t & Marked => t.mark !== null), later = signed.filter((t) => t.mark.waits);
  const tiles = later.length === 0 ? all : all.filter((t) => t.mark?.waits !== true);
  if (signed.length > 0) behind(ctx, signed, radius, c);
  for (const at of frame.begin) {
    const [x, y] = on(at);
    for (const [colour, width] of [[c.rim, 6], [c.begin, 3.5]] as const) {
      ctx.beginPath(); ctx.arc(x, y, radius + 6, 0, Math.PI * 2); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke();
    }
  }
  if (frame.tier === 'dots') dots(ctx, tiles, radius, c);
  else for (const t of tiles) tower(ctx, t.x, t.y, radius, t.look, c);
  waiting(ctx, later, radius, c);
  before(ctx, signed, radius, c);

  const picked = marks.selected?.kind === 'tower' && index.at.has(marks.selected.id) ? marks.selected.id : null;
  if (picked !== null) {
    const r = Math.max(9, radius);
    const me = on(picked);
    for (const id of marks.others) link(ctx, on(id), me, r, c.soft, [3, 6], c);
    for (const id of marks.needs) link(ctx, on(id), me, r, c.accent, [], c);
    for (const id of marks.above) link(ctx, me, on(id), r, c.above, [10, 5], c);
    for (const id of [...marks.others, ...marks.needs, ...marks.above, picked]) {
      const [x, y] = on(id), mark = part?.mark(id) ?? null;
      if (mark !== null) behind(ctx, [{ x, y, mark }], r, c);
      if (mark?.waits === true) waiting(ctx, [{ x, y, mark }], r, c); else tower(ctx, x, y, r, d.look(id), c);
      if (mark !== null) before(ctx, [{ x, y, mark }], r, c);
    }
    ctx.beginPath(); ctx.arc(me[0], me[1], r * 1.7, 0, Math.PI * 2);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.stroke();
  }
  if (marks.focus?.kind === 'tower' && index.at.has(marks.focus.id)) {
    const [x, y] = on(marks.focus.id);
    ctx.beginPath(); ctx.arc(x, y, Math.max(9, radius) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = fontOf('tower');
  for (const n of frame.names) halo(ctx, n.text, n.x, n.y + 8, c.ink, c);

  if (frame.caption !== null) {
    const at = frame.caption;
    pill(ctx, at.box.x, at.box.y, at.box.w, at.box.h, c);
    ctx.strokeStyle = c.begin; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = fontOf('tower'); ctx.fillStyle = c.ink; ctx.fillText(at.text, at.x, at.y);
  }
  for (const l of frame.labels) {
    const region = index.regions.get(l.id)!;
    const font: Font = region.depth === 0 && !l.quiet ? 'continent' : l.quiet ? 'count' : 'region';
    let y = l.y + FONT[font].size * 0.68;
    ctx.textAlign = 'center'; ctx.font = fontOf(font);
    const ink = l.quiet || part?.empty(l.id) === true ? c.soft : c.ink;
    (l.lines ?? [l.title]).forEach((line, k) => { halo(ctx, line, l.x, y, ink, c); if (k + 1 < (l.lines?.length ?? 1)) y += FONT[font].size * 1.35; });
    y += FONT[font].size * 0.68;
    ctx.font = fontOf('question');
    for (const line of l.question) { halo(ctx, line, l.x, y + FONT.question.size * 0.66, c.soft, c); y += FONT.question.size * 1.3; }
    if (l.care !== null) careRow(ctx, l.x, y + 11, l.care, c, (t) => d.measure(t, 'count'), d.short);
    else if (l.count !== null) { ctx.textAlign = 'center'; ctx.font = fontOf('count'); halo(ctx, l.count, l.x, y + 10, c.soft, c); }
  }
  for (const m of frame.marks) sign(ctx, m.care.warn > 0 ? 'warn' : m.care.fallen > 0 ? 'fallen' : 'due', m.x, m.y, 6, c);
}
