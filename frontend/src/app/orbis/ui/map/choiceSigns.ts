/**
 * ORBIS MAP — WHERE ONLY A PART OF THE WORLD IS CHOSEN (`run/chosen.ts`): what is added to towers and land. Every sign has a shape of its own, so
 * none is told by colour alone, and each has a plain form for towers that are only dots:
 *
 *   a part is there   a scaffolding around the tower as it is      from afar a square frame, open below
 *   waits             a hollow ring with three dots                a hollow ring
 *   came along        a bar beneath it, as if carried              a line beneath it
 *   grown             a plus in a circle                           not told
 *   nothing chosen    grey land, hatched, without its towers
 *
 * `drawMap` calls this only when something is chosen.
 */

import type { TowerMark } from '../../run/chosen';
import type { MapColours } from './draw';

export interface Marked { readonly x: number; readonly y: number; readonly mark: TowerMark }
/** Below this radius the plain forms are drawn. */
const FAR = 7;

type Points = readonly (readonly [number, number])[];
function strokes(ctx: CanvasRenderingContext2D, lines: readonly Points[], around: number, width: number, c: MapColours): void {
  if (lines.length === 0) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const line of lines) line.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.lineWidth = around; ctx.strokeStyle = c.rim; ctx.stroke();
  ctx.lineWidth = width; ctx.strokeStyle = c.ink; ctx.stroke();
}
const circles = (ctx: CanvasRenderingContext2D, list: readonly Marked[], r: number): void => { ctx.beginPath(); for (const { x, y } of list) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); } };

/** What stands behind the towers: scaffoldings, bars and the light around what has just come along. All of one kind in one path. */
export function behind(ctx: CanvasRenderingContext2D, list: readonly Marked[], r: number, c: MapColours): void {
  const lit = list.filter((t) => t.mark.lit), parts = list.filter((t) => t.mark.part && !t.mark.waits), along = list.filter((t) => t.mark.along);
  if (lit.length > 0) for (const [colour, width] of [[c.rim, 6], [c.begin, 3.5]] as const) { circles(ctx, lit, r + 6); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke(); }
  if (r < FAR) {
    const d = r + 2.6;
    strokes(ctx, parts.map(({ x, y }) => [[x - d, y + d], [x - d, y - d], [x + d, y - d], [x + d, y + d]]), 3, 1.4, c);
    strokes(ctx, along.map(({ x, y }) => [[x - r - 1.6, y + r + 3.4], [x + r + 1.6, y + r + 3.4]]), 3.6, 2, c);
    return;
  }
  const w = r * 1.62, up = r * 1.72, down = r * 1.5, out = w * 1.16;
  strokes(ctx, parts.flatMap(({ x, y }): Points[] => [
    [[x - w, y + down], [x - w, y - up]], [[x + w, y + down], [x + w, y - up]], [[x - out, y - up * 0.8], [x + out, y - up * 0.8]],
    [[x - out, y - r * 0.1], [x - r * 1.28, y - r * 0.1]], [[x + r * 1.28, y - r * 0.1], [x + out, y - r * 0.1]],
    [[x - out, y + down * 0.72], [x - r * 1.05, y + down * 0.72]], [[x + r * 1.05, y + down * 0.72], [x + out, y + down * 0.72]]
  ]), Math.max(4.6, r * 0.34), Math.max(2, r * 0.15), c);
  strokes(ctx, along.map(({ x, y }) => [[x - r * 1.15, y + r * 1.66], [x + r * 1.15, y + r * 1.66]]), Math.max(6, r * 0.42), Math.max(3, r * 0.22), c);
}

/** Towers that wait: they are drawn by this alone. */
export function waiting(ctx: CanvasRenderingContext2D, list: readonly Marked[], r: number, c: MapColours): void {
  if (list.length === 0) return;
  const far = r < FAR;
  circles(ctx, list, r);
  if (!far) { ctx.fillStyle = c.halo; ctx.fill(); }
  ctx.lineWidth = far ? 3.4 : Math.max(5, r * 0.36); ctx.strokeStyle = c.rim; ctx.stroke();
  ctx.lineWidth = far ? 1.7 : Math.max(2.2, r * 0.16); ctx.strokeStyle = c.disc; ctx.stroke();
  if (far) return;
  circles(ctx, list.flatMap((t) => [-1, 0, 1].map((k) => ({ ...t, x: t.x + k * r * 0.42 }))), Math.max(1.4, r * 0.12));
  ctx.fillStyle = c.disc; ctx.fill();
}

/** What stands before the towers: the plus. */
export function before(ctx: CanvasRenderingContext2D, list: readonly Marked[], r: number, c: MapColours): void {
  if (r < FAR) return;
  const grown = list.filter((t) => t.mark.grown && !t.mark.waits).map((t) => ({ ...t, x: t.x - r * 0.95, y: t.y - r * 0.9 })), g = Math.max(6, r * 0.5);
  if (grown.length === 0) return;
  circles(ctx, grown, g);
  ctx.fillStyle = c.halo; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = c.ink; ctx.stroke();
  ctx.beginPath();
  for (const { x, y } of grown) { ctx.moveTo(x - g * 0.5, y); ctx.lineTo(x + g * 0.5, y); ctx.moveTo(x, y - g * 0.5); ctx.lineTo(x, y + g * 0.5); }
  ctx.lineWidth = 2; ctx.stroke();
}

/* -- Land in which nothing is chosen ------------------------------------------------------------------------- */

const GAP = 8;
const tiles = new Map<string, HTMLCanvasElement>();
function tile(dark: boolean, dpr: number): HTMLCanvasElement {
  const key = `${dark}|${dpr}`;
  let at = tiles.get(key);
  if (at !== undefined) return at;
  at = document.createElement('canvas');
  /* Lines from corner to corner, eight pixels apart across. */
  const side = Math.round(GAP * Math.SQRT2 * dpr);
  at.width = side; at.height = side;
  const ctx = at.getContext('2d');
  if (ctx !== null) {
    ctx.fillStyle = dark ? '#474c4a' : '#d3d6d3'; ctx.fillRect(0, 0, side, side);
    ctx.strokeStyle = dark ? '#6d7471' : '#a7ada9'; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    for (const k of [-1, 0, 1]) { ctx.moveTo(k * side - 2, side + 2); ctx.lineTo((k + 1) * side + 2, -2); }
    ctx.stroke();
  }
  tiles.set(key, at);
  return at;
}
/** The fill of such land. `scale`: device pixels per unit of the space it is drawn in; it stays with the land when the map is moved. */
export function greyFill(ctx: CanvasRenderingContext2D, dark: boolean, dpr: number, scale: number): CanvasPattern | string {
  const pattern = ctx.createPattern(tile(dark, dpr), 'repeat');
  if (pattern === null) return dark ? '#474c4a' : '#d3d6d3';
  pattern.setTransform(new DOMMatrix([1 / scale, 0, 0, 1 / scale, 0, 0]));
  return pattern;
}
