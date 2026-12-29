/**
 * ORBIS — CIRCLES, POINTS AND CHANCE FOR THE MAP. Everything lies on whole numbers, so moving a finished piece as a whole keeps
 * every distance in it exactly. No sine or cosine: only sums, products and roots, which every browser computes alike.
 */

import type { Circle } from '../content/content';

export type { Circle };
export interface Point { readonly x: number; readonly y: number }

/* -- Measures, in world units (a tower is drawn with a radius of about 28, as on today's map) ------------------------------- */

/** No two towers of a world stand nearer than this (centre to centre). */
export const TOWER_GAP = 120;
/** From a tower to the shore of its region, and to the land of a subregion. */
export const SHORE = 60;
/** Between the lands of two regions side by side, and from a region to the shore of the one around it. */
export const LAND_GAP = 40;
/** Land for one tower: about two thirds of it can be filled before the region needs more. */
export const ROOM = 1.95 * TOWER_GAP * TOWER_GAP;
/** A region gets land for at least so many towers, as its first ones usually come in a later document. */
export const ROOM_MIN = 24;

/* -- Chance from names ---------------------------------------------------------------------------------- */

/** A number from 0 to 1 that depends on the text alone. */
export function chance(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Further numbers out of one. */
export const more = (seed: number, k: number): number => chance(`${seed}/${k}`);

/** A direction for a number from 0 to 1, all of them about equally often. */
export function direction(turn: number): Point {
  const t = (turn - Math.floor(turn)) * 4;
  const side = Math.floor(t);
  /* The tangent of an eighth of a turn, near enough: even within two percent. */
  const a = (t - side) * 2 - 1;
  const b = a * (0.785 + 0.215 * a * a);
  const l = Math.sqrt(1 + b * b);
  const x = 1 / l;
  const y = b / l;
  return side === 0 ? { x, y } : side === 1 ? { x: -y, y: x } : side === 2 ? { x: -x, y: -y } : { x: y, y: -x };
}

/** Points around a centre from the inside out, evenly, never in rows (the golden angle). */
export class Spiral {
  dx = 0;
  dy = 0;
  /** The distance of the point from the centre. */
  far = 0;
  private k = 0;
  private x: number;
  private y: number;
  constructor(private readonly step: number, turn: number) { ({ x: this.x, y: this.y } = direction(turn)); }
  next(): void {
    /* After 1,500 points the steps grow, so that a far place is found without a million questions. */
    const n = this.k;
    this.far = this.step * Math.sqrt(n < 1500 ? n : 1500 * (n / 1500) ** 2);
    this.dx = this.x * this.far;
    this.dy = this.y * this.far;
    const x = this.x * -0.7373688780783197 - this.y * 0.6754902942615238;
    const y = this.x * 0.6754902942615238 + this.y * -0.7373688780783197;
    const l = Math.sqrt(x * x + y * y);
    this.x = x / l;
    this.y = y / l;
    this.k += 1;
  }
}

/* -- Circles -------------------------------------------------------------------------------------------- */

export const within = (outer: Circle, x: number, y: number, r: number): boolean => {
  const reach = outer.r - r;
  return reach >= 0 && (outer.x - x) ** 2 + (outer.y - y) ** 2 <= reach * reach;
};
export const shifted = (c: Circle, dx: number, dy: number): Circle => ({ x: c.x + dx, y: c.y + dy, r: c.r });

/** The middle of some land (large circles count more) and how far it goes from there. */
export function middleOf(land: readonly Circle[]): Circle {
  let area = 0; let x = 0; let y = 0;
  for (const c of land) { const a = c.r * c.r; area += a; x += c.x * a; y += c.y * a; }
  if (area === 0) return { x: 0, y: 0, r: 0 };
  x = Math.round(x / area);
  y = Math.round(y / area);
  let r = 0;
  for (const c of land) r = Math.max(r, Math.ceil(Math.sqrt((c.x - x) ** 2 + (c.y - y) ** 2) + c.r));
  return { x, y, r };
}

/** How much land lies further than `rim` from the shore of its own circle, counted on a coarse grid; `taken` is left out. */
export function areaOf(land: readonly Circle[], rim = 0, taken: (x: number, y: number) => boolean = () => false): number {
  const m = middleOf(land);
  const step = Math.max(1, m.r / 20);
  let n = 0;
  for (let x = m.x - m.r; x <= m.x + m.r; x += step) for (let y = m.y - m.r; y <= m.y + m.r; y += step) {
    if (land.some((c) => within(c, x, y, rim)) && !taken(x, y)) n += 1;
  }
  return n * step * step;
}

/** One number for a cell: its two numbers side by side (coordinates stay below 1e8, `sane` in `world/stack.ts`). */
const cellKey = (i: number, j: number): number => (i + 0x2000000) * 0x4000000 + (j + 0x2000000);

/** Circles by where they lie. `K`: whose they are. */
export class Discs<K> {
  private readonly cells = new Map<number, { readonly c: Circle; readonly of: K }[]>();
  /** Far larger than the cells (each would lie in hundreds of them): asked every time. */
  private readonly wide: { readonly c: Circle; readonly of: K }[] = [];
  private size = 0;
  add(c: Circle, of: K): void {
    if (this.size === 0) this.size = Math.max(64, c.r * 1.5);
    const s = this.size;
    if (c.r > s * 6) { this.wide.push({ c, of }); return; }
    for (let i = Math.floor((c.x - c.r) / s); i <= Math.floor((c.x + c.r) / s); i += 1) {
      for (let j = Math.floor((c.y - c.r) / s); j <= Math.floor((c.y + c.r) / s); j += 1) {
        const at = cellKey(i, j);
        const cell = this.cells.get(at);
        if (cell === undefined) this.cells.set(at, [{ c, of }]); else cell.push({ c, of });
      }
    }
  }
  /** Is one of them nearer than `gap` to this circle? `but`: whose do not count. */
  hits(x: number, y: number, r: number, gap: number, but?: K): boolean {
    const touch = (one: { readonly c: Circle; readonly of: K }): boolean => one.of !== but
      && (one.c.x - x) ** 2 + (one.c.y - y) ** 2 < (one.c.r + r + gap) ** 2;
    if (this.wide.some(touch)) return true;
    const s = this.size;
    if (s === 0) return false;
    const all = r + gap;
    if ((2 * all / s) ** 2 > this.cells.size * 2 + 16) {
      for (const cell of this.cells.values()) if (cell.some(touch)) return true;
      return false;
    }
    for (let i = Math.floor((x - all) / s); i <= Math.floor((x + all) / s); i += 1) {
      for (let j = Math.floor((y - all) / s); j <= Math.floor((y + all) / s); j += 1) {
        const cell = this.cells.get(cellKey(i, j));
        if (cell !== undefined && cell.some(touch)) return true;
      }
    }
    return false;
  }
}

/** Points by where they lie. */
export class Points {
  private readonly cells = new Map<number, Point[]>();
  count = 0;
  constructor(private readonly size: number = TOWER_GAP) {}
  add(p: Point): void {
    const at = cellKey(Math.floor(p.x / this.size), Math.floor(p.y / this.size));
    const cell = this.cells.get(at);
    if (cell === undefined) this.cells.set(at, [p]); else cell.push(p);
    this.count += 1;
  }
  /** Is one of them nearer than `gap`? */
  near(x: number, y: number, gap: number): boolean {
    const s = this.size;
    const from = Math.floor((x - gap) / s); const to = Math.floor((x + gap) / s);
    const low = Math.floor((y - gap) / s); const high = Math.floor((y + gap) / s);
    if ((to - from) * (high - low) > this.cells.size * 2 + 16) {
      for (const cell of this.cells.values()) for (const p of cell) if ((p.x - x) ** 2 + (p.y - y) ** 2 < gap * gap) return true;
      return false;
    }
    for (let i = from; i <= to; i += 1) for (let j = low; j <= high; j += 1) {
      const cell = this.cells.get(cellKey(i, j));
      if (cell !== undefined) for (const p of cell) if ((p.x - x) ** 2 + (p.y - y) ** 2 < gap * gap) return true;
    }
    return false;
  }
}
