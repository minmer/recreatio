/**
 * 2026-12-18 (round 3) — THE REGIONS VIEW ON THE CLASSIC RENDERER: what `WorldPillars` draws extra when it gets a `RegionLayer`
 * (absent on the classic map: nothing of this runs there). Everything stays where the island put it (`rgIsland.ts`); only the
 * camera moves, and the level of detail follows its distance continuously:
 * <code>
 *   ground   tints of the deepest regions (stronger = more conquered; outside the focus or the lens greyer) — in the ground raster,
 *            under the trees, clipped to the land
 *   borders  the region borders: top-level always, deeper ones fade in as their parent region grows on the screen; the focused
 *            region's outline stronger
 *   names    per region its name (and % conquered) once it is large enough, as long as its parts are still too small for theirs —
 *            one level at a time, never overlapping; tower names (on the pillar tops) are limited to `nameBudget` per screen, by
 *            priority, and never under a region name or a building
 *   marks    one connector per pair of neighbouring regions at the level whose names are shown (thicker = more prerequisites
 *            cross; the arrow from the region needed to the one building on it); buildings, gates and harbours; Start's roads;
 *            the lens line through its stops
 * </code>
 * Opaque colours only (mixed with the land), like the rest of the map.
 */

import type { View } from '../wmCamera';
import { toScr } from '../wmCamera';
import { mix, rgbCss, type Rgb } from '../wmColors';
import type { MapPalette } from '../wmDaylight';
import type { AnchorSpot, IslandEdge } from './rgIsland';

export interface RegionArea {
  readonly key: string;
  readonly parent: string | null;
  readonly level: number;
  readonly leaf: boolean;
  readonly rings: readonly (readonly number[])[];
  readonly at: readonly [number, number];
  readonly radius: number;
  readonly kidRadius: number;
  /** The tint: the region's hue, how strongly (0–1, by conquest) and whether it is outside the focus / lens. */
  readonly hue: Rgb;
  readonly strength: number;
  readonly dim: boolean;
  /** Its name in lines (never cut) and the line under it (% conquered, the stage share). */
  readonly name: readonly string[];
  readonly sub: string;
  /** In the focused path (its name drawn stronger). */
  readonly on: boolean;
}

export interface RegionConnectorMark {
  readonly key: string;
  readonly a: string;
  readonly b: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly weight: number;
  /** 1: from a to b (b builds on a), -1: from b to a, 0: both ways alike. */
  readonly dir: 1 | -1 | 0;
}

export interface RegionLayer {
  readonly areas: readonly RegionArea[];
  readonly edges: readonly IslandEdge[];
  /** Edges on the outline of the focused region (indices into `edges`). */
  readonly focusEdges: ReadonlySet<number>;
  readonly connectors: readonly RegionConnectorMark[];
  readonly buildings: readonly (AnchorSpot & { readonly name: string; readonly dim: boolean })[];
  readonly roads: readonly { readonly key: string; readonly points: readonly number[] }[];
  /** A lens line through its stops (world points) with a number per stop. */
  readonly lensLine: { readonly points: readonly number[]; readonly stops: readonly { readonly x: number; readonly y: number; readonly mark: string }[] } | null;
  /** Towers drawn grey (outside the focus or the lens) — still drawn, never replaced. */
  readonly dimmed: ReadonlySet<string> | null;
  /** Lanes drawn grey and thin (outside the focus). */
  readonly dimLanes: ReadonlySet<string> | null;
  /** Lanes inside one top region: hidden while the camera is farther than `innerBelow` (only main roads between regions far out). */
  readonly innerLanes: ReadonlySet<string>;
  readonly innerBelow: number;
  /** Tower name priority (lower first; absent: 3) and how many tower names one screen shows at most. */
  readonly namePrio: ReadonlyMap<string, number>;
  readonly nameBudget: number;
  readonly onGround?: (x: number, y: number) => void;
  readonly onBuilding?: (id: string) => void;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/* Ink and halo that read on this land (at night the land is dark even in the light theme). */
const lumOf = (c: Rgb): number => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const LIGHT_INK: Rgb = [244, 239, 228];
const DARK_INK: Rgb = [26, 24, 21];
export const inkOn = (pal: Pick<MapPalette, 'land'>): Rgb => (lumOf(pal.land) < 0.4 ? LIGHT_INK : DARK_INK);
export const haloOn = (pal: Pick<MapPalette, 'land'>): Rgb => (lumOf(pal.land) < 0.4 ? mix(pal.land, DARK_INK, 0.6) : mix(pal.land, [255, 255, 255], 0.6));

/* -- Level of detail ----------------------------------------------------------------------------------------------------------- */

/** A region name is shown from NAME_FROM px (its radius on the screen) until its parts reach NAME_FROM (or, deepest, NAME_UNTIL). */
export const NAME_FROM = 60;
export const NAME_UNTIL = 1400;

/** How visible a region's name is at zoom `s` (0: not shown, 1: full) — continuous, so nothing jumps. */
export function nameShown(a: Pick<RegionArea, 'radius' | 'kidRadius' | 'leaf'>, s: number): number {
  const px = a.radius * s, kid = a.kidRadius * s;
  const grow = clamp01((px - NAME_FROM) / 40);
  const hand = a.leaf ? clamp01((NAME_UNTIL - px) / 400) : clamp01((NAME_FROM - kid) / 25);
  return Math.min(grow, hand);
}

/** How visible a border between parts of a region of radius `parentR` is (top-level borders: always). */
export const borderShown = (depth: number, parentR: number, s: number): number => (depth === 0 ? 1 : clamp01((parentR * s - 90) / 160));

/** The colour of a deepest region's tint (opaque, mixed with the land). */
export function tintOf(a: Pick<RegionArea, 'hue' | 'strength' | 'dim'>, pal: Pick<MapPalette, 'land' | 'surface' | 'ink'>): Rgb {
  const base = mix(pal.land, a.hue, a.dim ? a.strength * 0.3 : a.strength);
  return a.dim ? mix(base, mix(pal.surface, pal.ink, 0.12), 0.2) : base;
}

/** A key of every tint: a new one re-rasters the ground. */
export const tintKey = (layer: RegionLayer): string => layer.areas.filter((a) => a.leaf).map((a) => `${a.key}:${a.hue.join(',')}:${a.strength.toFixed(2)}:${a.dim ? 1 : 0}`).join('|');

/* -- Labels -------------------------------------------------------------------------------------------------------------------- */

export type ScreenBox = readonly [number, number, number, number];
const meetsBox = (a: ScreenBox, b: ScreenBox): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Which tower names one screen shows: by priority (chosen 0, next 1, fading 2, rest 3), then nearest the middle of the screen;
 * never overlapping another kept name or a blocked box (a region name, a building); at most `budget`.
 */
export function towerNameSet(cands: readonly { readonly id: string; readonly box: ScreenBox }[], prio: ReadonlyMap<string, number>, budget: number, blocked: readonly ScreenBox[], mid: readonly [number, number]): Set<string> {
  const out = new Set<string>();
  const kept: ScreenBox[] = [];
  const dist = (b: ScreenBox) => Math.hypot((b[0] + b[2]) / 2 - mid[0], (b[1] + b[3]) / 2 - mid[1]);
  const order = [...cands].sort((x, y) => (prio.get(x.id) ?? 3) - (prio.get(y.id) ?? 3) || dist(x.box) - dist(y.box) || (x.id < y.id ? -1 : 1));
  for (const c of order) {
    if (out.size >= budget) break;
    if (blocked.some((b) => meetsBox(b, c.box)) || kept.some((b) => meetsBox(b, c.box))) continue;
    kept.push(c.box);
    out.add(c.id);
  }
  return out;
}

export interface PlannedName { readonly key: string; readonly x: number; readonly y: number; readonly lines: readonly string[]; readonly sub: string; readonly show: number; readonly on: boolean; readonly dim: boolean; readonly box: ScreenBox }

const NAME_PX = 13;
const SUB_PX = 11;

/** The region names of this camera: which level, where, never overlapping (focused first, then the larger). */
export function planNames(ctx: Pick<CanvasRenderingContext2D, 'measureText' | 'font'>, v: View, layer: RegionLayer, w: number, h: number): PlannedName[] {
  const cand: { a: RegionArea; show: number; x: number; y: number }[] = [];
  for (const a of layer.areas) {
    const show = nameShown(a, v.s);
    if (show <= 0.02) continue;
    const [x, y] = toScr(v, a.at[0], a.at[1], 0);
    if (x < -200 || y < -100 || x > w + 200 || y > h + 100) continue;
    cand.push({ a, show, x, y });
  }
  cand.sort((p, q) => Number(q.a.on) - Number(p.a.on) || q.a.radius - p.a.radius || (p.a.key < q.a.key ? -1 : 1));
  const out: PlannedName[] = [];
  const kept: ScreenBox[] = [];
  for (const c of cand) {
    ctx.font = `700 ${NAME_PX}px system-ui, sans-serif`;
    let wMax = 0;
    for (const l of c.a.name) wMax = Math.max(wMax, ctx.measureText(l).width);
    ctx.font = `600 ${SUB_PX}px system-ui, sans-serif`;
    if (c.a.sub !== '') wMax = Math.max(wMax, ctx.measureText(c.a.sub).width);
    const hgt = c.a.name.length * NAME_PX * 1.2 + (c.a.sub === '' ? 0 : SUB_PX * 1.25);
    /* Kept inside the screen (a name never leaves its region far behind: at most the half of its box). */
    const x = Math.max(wMax / 2 + 4, Math.min(w - wMax / 2 - 4, c.x));
    const y = Math.max(hgt / 2 + 4, Math.min(h - hgt / 2 - 4, c.y));
    if (Math.abs(x - c.x) > wMax / 2 + 40 || Math.abs(y - c.y) > hgt / 2 + 40) continue;
    const box: ScreenBox = [x - wMax / 2 - 3, y - hgt / 2 - 2, x + wMax / 2 + 3, y + hgt / 2 + 2];
    if (kept.some((b) => meetsBox(b, box))) continue;
    kept.push(box);
    out.push({ key: c.a.key, x, y, lines: c.a.name, sub: c.a.sub, show: c.show, on: c.a.on, dim: c.a.dim, box });
  }
  return out;
}

export function drawNames(ctx: CanvasRenderingContext2D, names: readonly PlannedName[], pal: MapPalette): void {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const n of names) {
    const ink = mix(pal.land, inkOn(pal), (n.dim ? 0.5 : 0.9) * Math.sqrt(n.show) + 0.1);
    const halo = rgbCss(haloOn(pal));
    const hgt = n.lines.length * NAME_PX * 1.2 + (n.sub === '' ? 0 : SUB_PX * 1.25);
    let y = n.y - hgt / 2 + NAME_PX * 0.6;
    ctx.font = `${n.on ? 800 : 700} ${NAME_PX}px system-ui, sans-serif`;
    for (const l of n.lines) {
      ctx.lineWidth = 3.5; ctx.strokeStyle = halo; ctx.strokeText(l, n.x, y);
      ctx.fillStyle = rgbCss(ink); ctx.fillText(l, n.x, y);
      y += NAME_PX * 1.2;
    }
    if (n.sub !== '') {
      ctx.font = `600 ${SUB_PX}px system-ui, sans-serif`;
      y += (SUB_PX * 1.25 - NAME_PX * 1.2) / 2;
      ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(n.sub, n.x, y);
      ctx.fillStyle = rgbCss(mix(pal.land, inkOn(pal), 0.7 * Math.sqrt(n.show) + 0.1)); ctx.fillText(n.sub, n.x, y);
    }
  }
}

/* -- Ground (raster) ------------------------------------------------------------------------------------------------------------- */

/** The tints of the deepest regions, clipped to the land (`land`: the island's discs), in world units. */
export function paintTints(g: CanvasRenderingContext2D, layer: RegionLayer, pal: MapPalette, land: readonly (readonly [number, number, number])[], calm: (c: Rgb) => Rgb): void {
  g.save();
  g.beginPath();
  for (const d of land) { g.moveTo(d[0] + d[2], d[1]); g.arc(d[0], d[1], d[2], 0, Math.PI * 2); }
  g.clip();
  for (const a of layer.areas) {
    if (!a.leaf || a.rings.length === 0) continue;
    g.fillStyle = rgbCss(calm(tintOf(a, pal)));
    g.beginPath();
    for (const ring of a.rings) {
      for (let i = 0; i < ring.length; i += 2) { if (i === 0) g.moveTo(ring[0]!, ring[1]!); else g.lineTo(ring[i]!, ring[i + 1]!); }
      g.closePath();
    }
    g.fill();
  }
  g.restore();
}

/* -- Per frame, on the ground ---------------------------------------------------------------------------------------------------- */

const screenPath = (path: Path2D, v: View, pts: readonly number[]) => {
  for (let i = 0; i < pts.length; i += 2) { const [x, y] = toScr(v, pts[i]!, pts[i + 1]!, 0); if (i === 0) path.moveTo(x, y); else path.lineTo(x, y); }
};

/** Borders: top-level always, deeper ones fading in with their parent's size on the screen; the focused outline on top. */
export function drawBorders(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, parentR: readonly number[], boxes: readonly ScreenBox[], seen: ScreenBox, pal: MapPalette): number {
  const groups = new Map<string, { path: Path2D; width: number; colour: string }>();
  let n = 0;
  layer.edges.forEach((e, i) => {
    if (e.coast || e.a === '~start' || e.b === '~start') return;
    if (!meetsBox(boxes[i]!, seen)) return;
    const focusEdge = layer.focusEdges.has(i);
    const k = focusEdge ? 1 : borderShown(e.depth, parentR[i]!, v.s);
    if (k <= 0.02) return;
    const kq = Math.round(k * 4) / 4;
    const key = focusEdge ? 'focus' : e.depth === 0 ? 'top' : `sub:${kq}`;
    let gr = groups.get(key);
    if (gr === undefined) {
      gr = focusEdge ? { path: new Path2D(), width: 2.4, colour: rgbCss(mix(pal.land, inkOn(pal), 0.7)) }
        : e.depth === 0 ? { path: new Path2D(), width: 1.6, colour: rgbCss(mix(pal.land, inkOn(pal), 0.42)) }
          : { path: new Path2D(), width: 0.7 + 0.6 * kq, colour: rgbCss(mix(pal.land, inkOn(pal), 0.1 + 0.25 * kq)) };
      groups.set(key, gr);
    }
    screenPath(gr.path, v, e.points);
    n += 1;
  });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  for (const key of [...groups.keys()].sort((a, b) => (a === 'focus' ? 1 : b === 'focus' ? -1 : a === 'top' ? 1 : b === 'top' ? -1 : a < b ? -1 : 1))) {
    const gr = groups.get(key)!;
    ctx.strokeStyle = gr.colour; ctx.lineWidth = gr.width; ctx.stroke(gr.path);
  }
  return n;
}

/** Start's roads and the lens line (on the ground, under the pillars). */
export function drawRoads(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): void {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (layer.roads.length > 0) {
    const p = new Path2D();
    for (const r of layer.roads) screenPath(p, v, r.points);
    ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = 4.2; ctx.stroke(p);
    ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.5)); ctx.lineWidth = 1.8; ctx.stroke(p);
  }
  const ll = layer.lensLine;
  if (ll !== null && ll.points.length >= 4) {
    const p = new Path2D();
    screenPath(p, v, ll.points);
    ctx.strokeStyle = rgbCss(pal.casing); ctx.lineWidth = 7; ctx.stroke(p);
    ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 4; ctx.stroke(p);
  }
}

/** Connectors at the shown level, buildings, gates and harbours; returns where buildings stand on the screen (for taps, names). */
export function drawMarks(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, shownArea: ReadonlyMap<string, number>, pal: MapPalette, w: number, h: number): { readonly id: string; readonly box: ScreenBox }[] {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  for (const c of layer.connectors) {
    const show = Math.max(shownArea.get(c.a) ?? 0, shownArea.get(c.b) ?? 0);
    if (show <= 0.05) continue;
    const [x, y] = toScr(v, c.x, c.y, 0);
    if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
    const [x2, y2] = toScr(v, c.x + Math.cos(c.angle), c.y + Math.sin(c.angle), 0);
    const an = Math.atan2(y2 - y, x2 - x), ux = Math.cos(an), uy = Math.sin(an);
    const L = 15, wd = 2 + 1.5 * Math.sqrt(c.weight);
    const col = rgbCss(mix(pal.land, inkOn(pal), 0.25 + 0.4 * show));
    ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = wd + 3;
    ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = wd;
    ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke();
    if (c.dir !== 0) {
      const d = c.dir, tx = x + ux * L * d, ty = y + uy * L * d, s = 4 + wd * 0.6;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(tx + ux * d * s, ty + uy * d * s); ctx.lineTo(tx - uy * s * 0.8, ty + ux * s * 0.8); ctx.lineTo(tx + uy * s * 0.8, ty - ux * s * 0.8); ctx.closePath(); ctx.fill();
    }
  }
  const out: { id: string; box: ScreenBox }[] = [];
  for (const b of layer.buildings) {
    const [x, y] = toScr(v, b.x, b.y, 0);
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    const s = Math.max(5, Math.min(12, 14 * v.s));
    const ink = rgbCss(b.dim ? mix(pal.land, inkOn(pal), 0.45) : inkOn(pal));
    const fill = rgbCss(b.dim ? mix(pal.land, pal.surface, 0.4) : b.kind === 'lesson' ? mix(pal.surface, pal.goal, 0.35) : pal.surface);
    ctx.lineWidth = 1.4; ctx.strokeStyle = ink; ctx.fillStyle = fill;
    ctx.beginPath();
    if (b.form === 'building') {
      ctx.moveTo(x - s, y); ctx.lineTo(x - s, y - s * 0.9); ctx.lineTo(x, y - s * 1.7); ctx.lineTo(x + s, y - s * 0.9); ctx.lineTo(x + s, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (b.kind === 'lab') { ctx.beginPath(); ctx.moveTo(x - s * 0.25, y); ctx.lineTo(x - s * 0.25, y - s * 0.6); ctx.lineTo(x + s * 0.25, y - s * 0.6); ctx.lineTo(x + s * 0.25, y); ctx.stroke(); }
    } else {
      /* A gate: an arch with a pennant (a harbour: on a small pier). */
      ctx.moveTo(x - s, y); ctx.lineTo(x - s, y - s); ctx.arc(x, y - s, s, Math.PI, 0); ctx.lineTo(x + s, y);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x, y - s * 3); ctx.lineTo(x + s * 0.9, y - s * 2.65); ctx.lineTo(x, y - s * 2.3);
      ctx.fillStyle = rgbCss(b.dim ? mix(pal.land, inkOn(pal), 0.35) : pal.lit); ctx.fill(); ctx.stroke();
      if (b.form === 'harbour') { ctx.beginPath(); ctx.moveTo(x - s * 1.4, y + 2); ctx.lineTo(x + s * 1.4, y + 2); ctx.lineWidth = 2.4; ctx.stroke(); }
    }
    out.push({ id: b.id, box: [x - s - 2, y - s * (b.form === 'building' ? 1.8 : 3.1) - 2, x + s + 2, y + 4] });
  }
  return out;
}

/** The numbers at the stops of the lens line (over the pillars). */
export function drawLensStops(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): void {
  const ll = layer.lensLine;
  if (ll === null) return;
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const st of ll.stops) {
    if (st.mark === '') continue;
    const [x, y] = toScr(v, st.x, st.y, 0);
    ctx.fillStyle = rgbCss(pal.lit); ctx.strokeStyle = rgbCss(pal.casing); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x + 12, y + 8, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgbCss(DARK_INK); ctx.fillText(st.mark, x + 12, y + 8.5);
  }
}
