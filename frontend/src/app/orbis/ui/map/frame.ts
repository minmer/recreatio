/**
 * ORBIS MAP — ONE PICTURE, DECIDED (pure): what is drawn at this camera, decided by pixels alone. From afar regions as land with
 * title, question and what needs care; nearer their subregions; near the towers; nearest their names. Never more than `MOST`
 * towers, and no label over another one. Drawing is `draw.ts`.
 */

import type { RegionId, TowerId } from '../../core/types';
import type { RegionLook, TowerLook } from '../../run/session';
import type { Words } from '../../content/content';
import { toScreen, toWorld, viewBox, type Cam, type Size } from './camera';
import { coastOf, offCoast, towersIn, type MapIndex, type MapRegion } from './model';

/** The most towers of one picture. */
export const MOST = 3500;
/** World units between neighbouring towers (`place/shapes.ts`). */
export const GAP = 120;
/** From so many pixels between neighbours towers are drawn: as dots, as discs, with names. */
export const DOTS_FROM = 9;
export const DISCS_FROM = 26;
export const NAMES_FROM = 74;
const MOST_NAMES = 140;
const MOST_REGION_LABELS = 60;

export type Tier = 'land' | 'dots' | 'discs' | 'names';

export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export interface Care { readonly due: number; readonly warn: number; readonly fallen: number }

export interface RegionLabel {
  readonly id: RegionId;
  /** Middle and top of the block on the screen. */
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly question: readonly string[];
  /** `null`: nothing to say about care here. */
  readonly care: Care | null;
  /** "12 / 40": shown where nothing needs care. */
  readonly count: string | null;
  /** The name of a region whose subregions or towers are shown: quiet, at its top. */
  readonly quiet: boolean;
  readonly box: Rect;
}
export interface TowerLabel { readonly id: TowerId; readonly x: number; readonly y: number; readonly text: string; readonly box: Rect }

export interface Frame {
  readonly tier: Tier;
  /** Pixels between neighbouring towers. */
  readonly spacing: number;
  /** The radius of a tower on the screen. */
  readonly radius: number;
  /** The lands to draw, outer ones first. */
  readonly lands: readonly MapRegion[];
  readonly labels: readonly RegionLabel[];
  /** Numbers into `index.ids`; empty from afar. */
  readonly towers: readonly number[];
  readonly names: readonly TowerLabel[];
  /** A region too small for its name still says that it needs care: a mark in its middle. */
  readonly marks: readonly { readonly id: RegionId; readonly x: number; readonly y: number; readonly care: Care }[];
}

export interface FrameDeps {
  readonly region: (id: RegionId) => RegionLook;
  readonly look: (id: TowerId) => TowerLook;
  readonly words: (words: Words | undefined) => string;
  /** A sum as written on the land (`shortCount`). */
  readonly short?: (n: number) => string;
  /** The width of a text in pixels. */
  readonly measure: (text: string, font: Font) => number;
  /** Parts of the picture labels keep free (buttons, the panel). */
  readonly keep?: readonly Rect[];
}

export type Font = 'continent' | 'region' | 'question' | 'count' | 'tower';
export const FONT: Readonly<Record<Font, { readonly size: number; readonly weight: number }>> = {
  continent: { size: 17, weight: 650 }, region: { size: 15, weight: 600 }, question: { size: 13, weight: 400 }, count: { size: 12, weight: 600 }, tower: { size: 12, weight: 500 }
};

/** Boxes already taken, in a coarse grid so that asking stays cheap. */
export class Taken {
  private readonly cells = new Map<number, Rect[]>();
  private each(r: Rect, f: (key: number) => boolean): boolean {
    for (let cx = Math.floor(r.x / 128); cx <= Math.floor((r.x + r.w) / 128); cx += 1) {
      for (let cy = Math.floor(r.y / 64); cy <= Math.floor((r.y + r.h) / 64); cy += 1) if (f(cx * 4096 + cy)) return true;
    }
    return false;
  }
  free(r: Rect): boolean {
    return !this.each(r, (key) => (this.cells.get(key) ?? []).some((o) => r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h));
  }
  take(r: Rect): void {
    this.each(r, (key) => { const list = this.cells.get(key); if (list === undefined) this.cells.set(key, [r]); else list.push(r); return false; });
  }
}

/** Words onto at most `lines` lines of `width` pixels; the last one ends with … when something is left. */
export function wrap(text: string, width: number, lines: number, measure: (t: string) => number): string[] {
  const words = text.split(/\s+/).filter((w) => w !== '');
  const out: string[] = [];
  let line = '';
  let k = 0;
  for (; k < words.length && out.length < lines; k += 1) {
    const next = line === '' ? words[k]! : `${line} ${words[k]}`;
    if (measure(next) <= width || line === '') line = next;
    else { out.push(line); line = ''; k -= 1; }
  }
  if (line !== '' && out.length < lines) out.push(line);
  if (k < words.length && out.length > 0) out[out.length - 1] = shorten(`${out[out.length - 1]}…`, width, measure);
  return out.map((l) => shorten(l, width, measure));
}
export function shorten(text: string, width: number, measure: (t: string) => number): string {
  if (measure(text) <= width) return text;
  let cut = text.replace(/…$/, '');
  while (cut.length > 1 && measure(`${cut}…`) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export const careOf = (look: RegionLook): Care | null => (look.due + look.warn + look.fallen > 0 ? { due: look.due, warn: look.warn, fallen: look.fallen } : null);
/** A sum on the land: from 1,000 on in thousands. `thousands` words the number in the person's language. */
export function shortCount(n: number, locale: string, thousands: (n: string) => string): string {
  if (n < 1000) return String(n);
  return thousands(new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(n / 100) / 10));
}

/** The width of the care counts as `draw.ts` draws them. */
export function careWidth(care: Care, measure: (t: string) => number, short: (n: number) => string = String): number {
  let w = 0;
  for (const n of [care.due, care.warn, care.fallen]) if (n > 0) w += 22 + measure(short(n)) + 8;
  return w;
}

export function tierOf(spacing: number): Tier {
  return spacing >= NAMES_FROM ? 'names' : spacing >= DISCS_FROM ? 'discs' : spacing >= DOTS_FROM ? 'dots' : 'land';
}

export function frameOf(index: MapIndex, cam: Cam, size: Size, deps: FrameDeps): Frame {
  const spacing = GAP * cam.s;
  const short = deps.short ?? String;
  const radius = Math.min(21, Math.max(2.5, spacing * (spacing < DISCS_FROM ? 0.24 : 0.22)));
  let tier = tierOf(spacing);
  const box = viewBox(cam, size, 40);
  let towers: number[] = [];
  if (tier !== 'land') {
    const found = towersIn(index, box, MOST);
    if (found === null) tier = 'land'; else towers = found;
  }

  const lands: MapRegion[] = [];
  const labelled: { readonly region: MapRegion; readonly quiet: boolean; readonly big: number }[] = [];
  /* A region shows its subregions once it fills more than half of the picture. */
  const openFrom = Math.max(120, Math.min(size.w, size.h) * 0.3);
  const queue: RegionId[] = [...index.top];
  for (let q = 0; q < queue.length; q += 1) {
    const region = index.regions.get(queue[q]!)!;
    if (region.x + region.r < box.x0 || region.x - region.r > box.x1 || region.y + region.r < box.y0 || region.y - region.r > box.y1) continue;
    const big = region.r * cam.s;
    if (big < 2) continue;
    lands.push(region);
    const open = region.regions.length > 0 && big >= openFrom;
    if (open) queue.push(...region.regions);
    labelled.push({ region, quiet: open || (tier !== 'land' && tier !== 'dots' && big >= openFrom), big });
  }

  /* The larger region speaks first; regions with their own summary before quiet names. */
  labelled.sort((a, b) => Number(a.quiet) - Number(b.quiet) || a.region.depth - b.region.depth || b.big - a.big);
  const taken = new Taken();
  for (const r of deps.keep ?? []) taken.take(r);
  const labels: RegionLabel[] = [];
  /* The coasts a name must keep off: only those near the picture. */
  const coasts = lands;
  const marks: Frame['marks'][number][] = [];
  for (const { region, quiet, big } of labelled) {
    const of = index.world.regions.get(region.id)!;
    const look = deps.region(region.id);
    const care = quiet ? null : careOf(look);
    const [sx, sy] = toScreen(cam, size, region.x, region.y);
    const font: Font = region.depth === 0 && !quiet ? 'continent' : quiet ? 'count' : 'region';
    const m = (f: Font) => (t: string): number => deps.measure(t, f);
    let placed = false;
    const title = deps.words(of.title);
    if (title !== '' && labels.length < MOST_REGION_LABELS && big >= (quiet ? 60 : 24)) {
      const width = Math.min(240, Math.max(110, big * 2.1), size.w - 24);
      const text = shorten(title, width, m(font));
      const count = !quiet && care === null && look.towers > 0 ? `${short(look.won)} / ${short(look.towers)}` : null;
      const wanted = !quiet && big >= 58 ? wrap(deps.words(of.question), width, 2, m('question')) : [];
      /* The whole block, then without the question, then the name alone. */
      for (const [question, extra] of [[wanted, true], [[] as string[], true], [[] as string[], false]] as const) {
        if (question.length === 0 && wanted.length === 0 && extra === false && care === null && count === null) continue;
        const second = extra ? (care !== null ? careWidth(care, m('count'), short) : count !== null ? deps.measure(count, 'count') : 0) : 0;
        const w = Math.max(deps.measure(text, font), second, ...question.map(m('question'))) + 8;
        const h = FONT[font].size * 1.35 + question.length * FONT.question.size * 1.3 + (second > 0 ? 20 : 0);
        /* Where towers are shown, the name stands at the top of its land and leaves them free. */
        const high = !quiet && tier !== 'land' && big >= 110;
        const within = (v: number): number => Math.min(size.w - w / 2 - 6, Math.max(w / 2 + 6, v));
        const places: [number, number][] = [];
        if (quiet || high) {
          /* The top of the land lies above its highest circle: the name over that point, or a little further in. */
          let top = region.land[0]!;
          for (const c of region.land) if (c.y - c.r < top.y - top.r) top = c;
          const { pad, wave } = coastOf(region, top.r, cam.s);
          const [tx, ty] = toScreen(cam, size, top.x, top.y - top.r - pad - wave);
          if (quiet && ty - h - 4 >= 2) places.push([within(tx), ty - h - 4]);
          /* While one is inside the land, the name is held at the top of the picture. */
          const last = Math.min(size.h - h - 8, sy + big * (quiet ? 0.5 : -0.1) - h / 2);
          for (let y = Math.max(8, ty + 6); y <= last && places.length < 24; y += 6) places.push([within(quiet ? tx : sx), y], [within(sx), y]);
        }
        if (!quiet) {
          const x = within(sx);
          if (Math.abs(x - sx) <= Math.max(40, big)) for (const shift of [0, -h * 0.8, h * 0.8]) places.push([x, sy - h / 2 + shift]);
        }
        for (const [x, y] of places) {
          const rect = { x: x - w / 2, y, w, h };
          if (y < 2 || y + h > size.h - 2 || !taken.free(rect)) continue;
          /* A name at the edge of its land never lies across a coastline. */
          if (quiet || (high && y < sy - h / 2)) {
            const [x0, y0] = toWorld(cam, size, rect.x, rect.y);
            const [x1, y1] = toWorld(cam, size, rect.x + w, rect.y + h);
            if (!offCoast(coasts, { x0, y0, x1, y1 }, cam.s, 3 / cam.s)) continue;
          }
          taken.take(rect);
          labels.push({ id: region.id, x, y, title: text, question, care: extra ? care : null, count: extra ? count : null, quiet, box: rect });
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
    const said = placed && labels[labels.length - 1]!.care !== null;
    if (!said && care !== null && tier === 'land' && big >= 6 && sx > 0 && sx < size.w && sy > 0 && sy < size.h) {
      const rect = { x: sx - 8, y: sy - 8, w: 16, h: 16 };
      if (taken.free(rect)) { taken.take(rect); marks.push({ id: region.id, x: sx, y: sy, care }); }
    }
  }

  const names: TowerLabel[] = [];
  if (tier === 'names') {
    const width = Math.min(150, spacing * 1.15);
    const near: { i: number; x: number; y: number; far: number }[] = [];
    for (const i of towers) {
      const [x, y] = toScreen(cam, size, index.xs[i]!, index.ys[i]!);
      if (x > -20 && x < size.w + 20 && y > -20 && y < size.h) near.push({ i, x, y, far: (x - size.w / 2) ** 2 + (y - size.h / 2) ** 2 });
    }
    near.sort((a, b) => a.far - b.far);
    for (const t of near) taken.take({ x: t.x - radius, y: t.y - radius, w: radius * 2, h: radius * 2 });
    for (const t of near) {
      if (names.length >= MOST_NAMES) break;
      const id = index.ids[t.i]!;
      const text = shorten(deps.words(index.world.towers.get(id)!.title), width, (s) => deps.measure(s, 'tower'));
      const w = deps.measure(text, 'tower') + 6;
      const rect = { x: t.x - w / 2, y: t.y + radius + 5, w, h: 16 };
      if (!taken.free(rect)) continue;
      taken.take(rect);
      names.push({ id, x: t.x, y: rect.y, text, box: rect });
    }
  }
  return { tier, spacing, radius, lands, labels, towers, names, marks };
}
