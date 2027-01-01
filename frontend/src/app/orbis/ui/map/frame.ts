/**
 * ORBIS MAP — ONE PICTURE, DECIDED (pure): what is drawn at this camera, decided by pixels alone. From afar regions as land with
 * title, question and what needs care; nearer their subregions; near the towers; nearest their names. Never more than `MOST`
 * towers, and no label over another one. Drawing is `draw.ts`.
 */

import type { RegionId, TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { RegionLook, TowerLook } from '../../run/session';
import type { Words } from '../../content/content';
import { groundOf } from './ground';
import { toScreen, toWorld, viewBox, type Box, type Cam, type Size } from './camera';
import { coastOf, offCoast, regionBox, towersIn, type MapIndex, type MapRegion } from './model';

/** The most towers of one picture. */
export const MOST = 3500;
/** World units between neighbouring towers (`place/shapes.ts`). */
export const GAP = 120;
/** From so many pixels between neighbours towers are drawn: as dots, as discs, with names. */
export const DOTS_FROM = 9;
export const DISCS_FROM = 26;
const DOTS_EARLY = 4, FEW_ENOUGH = 400;
export const NAMES_FROM = 74;
const MOST_NAMES = 140;
/** With at most so many towers in the picture there is room: they are drawn large and named as far as names fit. */
export const ROOMY = 60;
/** From so many pixels between neighbours towers of a roomy picture are discs one can press. */
const ROOMY_FROM = 12;
const MOST_BEGIN = 3;
/** A world of so few towers shows them at every zoom: from afar those of a region stand a little apart from their true places. */
export const SMALL_WORLD = 24;
const APART = 28;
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
  /** The title on more than one line (`title` is the same words joined). */
  readonly lines?: readonly string[];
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
  /** Where the tower of this number stands on the screen (in a small world seen from afar not quite at its place). */
  readonly on: (i: number) => [number, number];
  readonly spread: number;
  readonly names: readonly TowerLabel[];
  /** Towers to begin with (nothing missing, not yet won), at most three in sight, and one quiet caption. */
  readonly begin: readonly TowerId[];
  readonly caption: TowerLabel | null;
  /** A region too small for its name still says that it needs care: a mark in its middle. */
  readonly marks: readonly { readonly id: RegionId; readonly x: number; readonly y: number; readonly care: Care }[];
}

export interface FrameDeps {
  readonly region: (id: RegionId) => RegionLook;
  readonly look: (id: TowerId) => TowerLook;
  /** On so many towers it stands, and none is missing (`Session.free`). `null`: something is. */
  readonly free: (id: TowerId) => number | null;
  readonly words: (words: Words | undefined) => string;
  /** A sum as written on the land (`shortCount`). */
  readonly short?: (n: number) => string;
  /** The width of a text in pixels. */
  readonly measure: (text: string, font: Font) => number;
  /** Parts of the picture labels keep free (buttons, the panel). */
  readonly keep?: readonly Rect[];
  /** "You can begin here", in the person's language. */
  readonly beginWords?: string;
  /** Only a part of the world is chosen: the other towers are not in the picture, and land without any carries its name alone. */
  readonly part?: PartView | null;
  /** Dots from further off, where they are few (`MapCanvas.early`). */
  readonly early?: boolean;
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

/** A name cut short keeps at least so many characters. */
const LEAST_NAME = 8;
const readable = (lines: readonly string[], title: string): boolean => {
  const kept = lines.join(' ').replace(/…/g, '').trim();
  return kept.length >= Math.min(LEAST_NAME, title.length);
};

/** The title on `n` lines with every word whole, as narrow as that goes; `null`: not within `most` pixels. */
function wrapWhole(title: string, n: number, most: number, measure: (t: string) => number): string[] | null {
  const words = title.split(/\s+/).filter((w) => w !== '');
  if (words.length < n) return null;
  const all = words.join(' ');
  for (let width = Math.max(...words.map(measure), measure(all) / n); width <= most; width *= 1.12) {
    const lines = wrap(all, width, n, measure);
    if (lines.join(' ') === all) return lines.length === n ? lines : null;
  }
  return null;
}

/** Every sample point of the box (a grid fine enough for the notches between circles) on the land of this region, as far as its coast surely reaches (`margin` off it). */
export function onOwnLand(region: MapRegion, box: Box, s: number, margin: number): boolean {
  const inner = region.land.map((c) => { const { pad, wave } = coastOf(region, c.r, s); return { x: c.x, y: c.y, r: Math.max(0, c.r + pad - wave - margin) }; });
  /* A pin hole between the circles of a land is no coast. */
  const { holes, half } = groundOf(region);
  const nx = Math.max(4, Math.ceil(((box.x1 - box.x0) * s) / 12)); const ny = Math.max(2, Math.ceil(((box.y1 - box.y0) * s) / 8));
  for (let i = 0; i <= nx; i += 1) for (let k = 0; k <= ny; k += 1) {
    const x = box.x0 + ((box.x1 - box.x0) * i) / nx; const y = box.y0 + ((box.y1 - box.y0) * k) / ny;
    if (!inner.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r) && !holes.some(([hx, hy]) => Math.abs(hx - x) <= half && Math.abs(hy - y) <= half)) return false;
  }
  return true;
}

/** The box touches no land at all, not even its coast. */
export function onWater(regions: readonly MapRegion[], box: Box, s: number, margin: number): boolean {
  const off = (x: number, y: number): number => Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1));
  return regions.every((region) => {
    const most = coastOf(region, 1e9, s);
    if (off(region.x, region.y) > region.r + most.pad + most.wave + margin) return true;
    return region.land.every((c) => { const { pad, wave } = coastOf(region, c.r, s); return off(c.x, c.y) >= c.r + pad + wave + margin; });
  });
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

const OPENED = new WeakMap<MapIndex, { readonly s: number; readonly from: number; readonly at: [number, number][] }>();

/**
 * The towers of a small world seen from afar: each cluster opened from its middle by `spread`, then every tower kept visibly
 * inside the land of its region and apart from the others (world units; numbers as in `index.ids`).
 */
function openUp(index: MapIndex, s: number, spread: number, openFrom: number): [number, number][] {
  const regionOf = index.ids.map((id) => index.world.towers.get(id)!.region);
  /* The land one sees: a subregion shows its own only once the region around it has opened. */
  const seen = (id: RegionId): RegionId => {
    for (let at = index.regions.get(id); at !== undefined && at.parent !== null; at = index.regions.get(at.parent)) {
      if ((index.regions.get(at.parent)?.r ?? 0) * s >= openFrom) return at.id;
      id = at.parent;
    }
    return id;
  };
  const out: [number, number][] = index.ids.map((_, i) => {
    let mx = 0; let my = 0; let n = 0;
    regionOf.forEach((r, k) => { if (r === regionOf[i]) { mx += index.xs[k]!; my += index.ys[k]!; n += 1; } });
    return [mx / n + (index.xs[i]! - mx / n) * spread, my / n + (index.ys[i]! - my / n) * spread];
  });
  /* Each tower takes the free spot of its land nearest to where the opened cluster would put it. */
  const apart = 25 / s;
  const step = 3 / s;
  const lands = new Map<RegionId, [number, number][]>();
  const spotsOf = (id: RegionId): [number, number][] => {
    let spots = lands.get(id);
    if (spots !== undefined) return spots;
    spots = [];
    const region = index.regions.get(id)!;
    /* The whole body of a tower on the land, a little of it left around. */
    const inner = region.land.map((c) => { const { pad, wave } = coastOf(region, c.r, s); return { x: c.x, y: c.y, r: Math.max(0, c.r + pad - wave - 13 / s) }; });
    const box = regionBox(region);
    for (let x = box.x0; x <= box.x1; x += step) for (let y = box.y0; y <= box.y1; y += step) if (inner.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r)) spots.push([x, y]);
    lands.set(id, spots);
    return spots;
  };
  const placed: [number, number][] = [];
  out.forEach(([wx, wy], i) => {
    let best: [number, number] = [wx, wy];
    let least = Infinity;
    let roomiest = -1;
    for (const [x, y] of spotsOf(seen(regionOf[i]!))) {
      let near = apart;
      for (const [px, py] of placed) near = Math.min(near, Math.hypot(px - x, py - y));
      const far = (x - wx) ** 2 + (y - wy) ** 2;
      /* Room first (as much as `apart` asks), then nearness. */
      if (near > roomiest + 1e-9 || (near >= roomiest - 1e-9 && far < least)) { roomiest = near; least = far; best = [x, y]; }
    }
    placed.push(best);
  });
  return placed;
}

export function frameOf(index: MapIndex, cam: Cam, size: Size, deps: FrameDeps): Frame {
  const spacing = GAP * cam.s;
  const small = index.ids.length <= SMALL_WORLD;
  /* How far a cluster is opened so that its towers can be told apart and pressed. */
  const spread = small ? Math.min(4.5, Math.max(1, APART / spacing)) : 1;
  let opened: [number, number][] | null = null;
  if (spread !== 1) {
    const had = OPENED.get(index);
    const from = Math.max(120, Math.min(size.w, size.h) * 0.3);
    if (had !== undefined && had.s === cam.s && had.from === from) opened = had.at;
    else OPENED.set(index, { s: cam.s, from, at: opened = openUp(index, cam.s, spread, from) });
  }
  const on = (i: number): [number, number] => {
    const [x, y] = opened?.[i] ?? [index.xs[i]!, index.ys[i]!];
    return toScreen(cam, size, x, y);
  };
  const short = deps.short ?? String;
  let radius = Math.min(21, Math.max(2.5, spacing * (spacing < DISCS_FROM ? 0.24 : 0.22)));
  let tier = tierOf(spacing);
  if (tier === 'land' && deps.early === true && spacing >= DOTS_EARLY && index.ids.length <= FEW_ENOUGH) tier = 'dots';
  const box = viewBox(cam, size, 40);
  let towers: number[] = [];
  if (small) towers = [...index.ids.keys()];
  else if (tier !== 'land') {
    const found = towersIn(index, box, MOST);
    if (found === null) tier = 'land'; else towers = found;
  }
  const { part = null } = deps;
  if (part !== null) towers = towers.filter((i) => part.there(index.ids[i]!));
  /* Few towers: drawn so large that one sees they can be pressed. */
  const roomy = towers.length > 0 && towers.length <= ROOMY && spacing * spread >= ROOMY_FROM;
  if (roomy) {
    /* 24 px across wherever neighbours leave the room (the tap reaches 44 px anyway, `MapCanvas`). */
    radius = Math.min(21, Math.max(Math.min(12, spacing * spread * 0.55), spacing * spread * 0.22));
    if (tier === 'dots' || (small && tier === 'land')) tier = 'discs';
  }
  /* The towers in sight, nearest the middle first. */
  const near: { id: TowerId; x: number; y: number; far: number }[] = [];
  if (tier === 'discs' || tier === 'names') {
    for (const i of towers) {
      const [x, y] = on(i);
      if (x > -20 && x < size.w + 20 && y > -20 && y < size.h + 20) near.push({ id: index.ids[i]!, x, y, far: (x - size.w / 2) ** 2 + (y - size.h / 2) ** 2 });
    }
    near.sort((a, b) => a.far - b.far);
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
  if (tier !== 'land') {
    const half = radius + (tier === 'dots' ? 0 : 3);
    for (const i of towers) {
      const [x, y] = on(i);
      taken.take({ x: x - half, y: y - half, w: half * 2, h: half * 2 });
    }
  }
  /* Where to begin: not yet won, nothing missing; first what needs nothing, each in another region if there are so many. */
  const begin: TowerId[] = [];
  let caption: TowerLabel | null = null;
  if (near.length > 0 && near.length <= 300) {
    const open = near.filter((t) => t.x >= 0 && t.x <= size.w && t.y >= 0 && t.y <= size.h && deps.look(t.id).level === 0 && part?.mark(t.id)?.waits !== true)
      .flatMap((t) => { const on = deps.free(t.id); return on === null ? [] : [{ ...t, on }]; });
    open.sort((a, b) => a.on - b.on || a.far - b.far);
    const regions = new Set<RegionId>();
    const chosen = [...open.filter((t) => { const at = index.world.towers.get(t.id)!.region; if (regions.has(at)) return false; regions.add(at); return true; }), ...open];
    for (const t of chosen) if (begin.length < MOST_BEGIN && !begin.includes(t.id)) begin.push(t.id);
    const text = deps.beginWords ?? '';
    for (const id of text === '' ? [] : begin) {
      const t = near.find((o) => o.id === id)!;
      const w = deps.measure(text, 'tower') + 18;
      /* Right at its tower: above, below or beside it, so that nobody doubts which one is meant. */
      const held = (x: number): number => Math.min(size.w - w / 2 - 4, Math.max(w / 2 + 4, x));
      const spot = [
        ...[t.y - radius - 30, t.y + radius + 8].flatMap((y) => [0, 1, -1, 0.5, -0.5].map((side) => ({ x: held(t.x + side * (w / 2 - 10)), y }))),
        ...[1, -1].map((side) => ({ x: held(t.x + side * (radius + 8 + w / 2)), y: t.y - 10 })),
        /* A row further off, still straight above or below. */
        ...[t.y - radius - 46, t.y + radius + 24].flatMap((y) => [0, 0.5, -0.5].map((side) => ({ x: held(t.x + side * (w / 2 - 10)), y })))
      ].find((p) => p.y >= 2 && p.y + 20 <= size.h - 2 && taken.free({ x: p.x - w / 2, y: p.y, w, h: 20 }));
      if (spot === undefined) continue;
      const rect = { x: spot.x - w / 2, y: spot.y, w, h: 20 };
      taken.take(rect);
      caption = { id, x: spot.x, y: rect.y + 10.5, text, box: rect };
      break;
    }
  }

  const labels: RegionLabel[] = [];
  /* The coasts a name must keep off: only those near the picture. */
  const coasts = lands;
  const marks: Frame['marks'][number][] = [];
  for (const { region, quiet, big } of labelled) {
    const of = index.world.regions.get(region.id)!;
    const look = deps.region(region.id);
    const grey = part?.empty(region.id) === true, care = quiet || grey ? null : careOf(look);
    const [sx, sy] = toScreen(cam, size, region.x, region.y);
    const font: Font = region.depth === 0 && !quiet ? 'continent' : quiet ? 'count' : 'region';
    const m = (f: Font) => (t: string): number => deps.measure(t, f);
    let placed = false;
    const title = deps.words(of.title);
    /* Where towers are shown (or inside an opened region) the name looks for a place off the coasts; from afar it lies wholly on its own land. */
    const inside = quiet || tier !== 'land';
    if (title !== '' && labels.length < MOST_REGION_LABELS && big >= (quiet ? 60 : 24)) {
      const width = Math.min(240, Math.max(110, big * (quiet || tier !== 'land' ? 1.45 : 2.1)), size.w - 24);
      const text = shorten(title, Math.max(width, Math.min(160, deps.measure(title, font))), m(font));
      const count = !quiet && !grey && care === null && look.towers > 0 ? `${short(look.won)} / ${short(look.towers)}` : null;
      const wanted = !quiet && !grey && big >= 58 ? wrap(deps.words(of.question), width, 2, m('question')) : [];
      const within = (v: number, w: number): number => Math.min(size.w - w / 2 - 6, Math.max(w / 2 + 6, v));
      const blockOf = (lines: readonly string[], question: readonly string[], extra: boolean) => {
        const second = extra ? (care !== null ? careWidth(care, m('count'), short) : count !== null ? deps.measure(count, 'count') : 0) : 0;
        const w = Math.max(...lines.map(m(font)), second, ...question.map(m('question'))) + 8;
        const h = lines.length * FONT[font].size * 1.35 + question.length * FONT.question.size * 1.3 + (second > 0 ? 20 : 0);
        return { lines, question, extra, w, h };
      };
      const worldBox = (r: Rect): Box => {
        const [x0, y0] = toWorld(cam, size, r.x, r.y);
        const [x1, y1] = toWorld(cam, size, r.x + r.w, r.y + r.h);
        return { x0, y0, x1, y1 };
      };
      /** The label goes to the first of these places that is in the picture, free and allowed. */
      const put = (block: ReturnType<typeof blockOf>, places: readonly (readonly [number, number])[], allowed: (r: Rect) => boolean, tries: number): boolean => {
        const { lines, question, extra, w, h } = block;
        let asked = 0;
        for (const [x, y] of places) {
          const rect = { x: x - w / 2, y, w, h };
          if (y < 2 || y + h > size.h - 2 || !taken.free(rect)) continue;
          if ((asked += 1) > tries) return false;
          if (!allowed(rect)) continue;
          taken.take(rect);
          labels.push({ id: region.id, x, y, title: lines.join(' '), ...(lines.length > 1 ? { lines } : {}), question, care: extra ? care : null, count: extra ? count : null, quiet, box: rect });
          return true;
        }
        return false;
      };
      if (!inside) {
        /* Fullest first: whole block, without the question, the title on two and three lines, the bare name, at last a name cut short. */
        const most = size.w - 24, full = m(font)(title) <= most ? [title] : null;
        const two = wrapWhole(title, 2, most, m(font)), three = wrapWhole(title, 3, most, m(font));
        const whole = [full, two, three].filter((l): l is string[] => l !== null);
        const cut = [wrap(title, width, 3, m(font)), wrap(title, width, 2, m(font)), [shorten(title, width, m(font))], wrap(title, width * 0.6, 3, m(font)), [shorten(title, width * 0.6, m(font))], [shorten(title, m(font)(`${title.slice(0, LEAST_NAME)}…`), m(font))]]
          .filter((l) => l.length > 0 && readable(l, title));
        const blocks = [
          ...(full !== null && wanted.length > 0 ? [blockOf(full, wanted, true)] : []),
          ...(care !== null || count !== null ? whole.map((l) => blockOf(l, [], true)) : []),
          ...whole.map((l) => blockOf(l, [], false)),
          ...cut.map((l) => blockOf(l, [], false))
        ];
        let widest = region.land[0]!, top = widest, low = widest;
        for (const c of region.land) {
          if (c.r > widest.r) widest = c;
          if (c.y - c.r < top.y - top.r) top = c;
          if (c.y + c.r > low.y + low.r) low = c;
        }
        const [cx, cy] = toScreen(cam, size, widest.x, widest.y);
        const held = (list: [number, number][], w: number): [number, number][] => list.filter(([x]) => Math.abs(x - sx) <= Math.max(40, big * 1.2)).map(([x, y]) => [within(x, w), y]);
        for (const block of blocks) {
          const { w, h } = block;
          const places: [number, number][] = [];
          for (const shift of [0, -0.8, 0.8, -1.6, 1.6]) places.push([sx, sy - h / 2 + shift * h], [cx, cy - h / 2 + shift * h]);
          for (const [gx, gy] of groundOf(region).places.slice(0, 10)) { const [x, y] = toScreen(cam, size, gx, gy); places.push([x, y - h / 2]); }
          placed = put(block, held(places, w), (r) => onOwnLand(region, worldBox(r), cam.s, 1 / cam.s), places.length);
          if (placed) break;
        }
        /* A continent too narrow for its name carries it on the water, just below or above. */
        if (!placed && region.depth === 0) {
          const over = coastOf(region, top.r, cam.s), under = coastOf(region, low.r, cam.s);
          const [tx, ty] = toScreen(cam, size, top.x, top.y - top.r - over.pad - over.wave);
          const [bx, by] = toScreen(cam, size, low.x, low.y + low.r + under.pad + under.wave);
          for (const block of blocks) {
            const { w, h } = block;
            const places: [number, number][] = [];
            /* Nearest first: further off the coast, then further to the sides. */
            for (const gap of [5, 12, 20, 30, 40, 48, 56, 64]) for (const side of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.15, -1.15]) {
              places.push([side === 0 ? bx : sx + big * side, by + gap], [side === 0 ? tx : sx + big * side, ty - h - gap]);
            }
            placed = put(block, held(places, w), (r) => onWater(coasts, worldBox(r), cam.s, 3 / cam.s), places.length);
            if (placed) break;
          }
        }
      }
      /* The whole block, then without the question, then the name alone. */
      else for (const [question, extra] of [[wanted, true], [[] as string[], true], [[] as string[], false]] as const) {
        if (question.length === 0 && wanted.length === 0 && extra === false && care === null && count === null) continue;
        const block = blockOf([text], question, extra);
        const { w, h } = block;
        /* The name looks for a free place in its land, from the top down; over the coast it may stand on the water. */
        const places: [number, number][] = [];
        /* The top of the land lies above its highest circle. */
        let top = region.land[0]!;
        for (const c of region.land) if (c.y - c.r < top.y - top.r) top = c;
        const { pad, wave } = coastOf(region, top.r, cam.s);
        const [tx, ty] = toScreen(cam, size, top.x, top.y - top.r - pad - wave);
        if (quiet && ty - h - 4 >= 2) places.push([within(tx, w), ty - h - 4]);
        /* While one is inside the land, the name is held at the top of the picture. */
        const last = Math.min(size.h - h - 8, sy + big - h);
        const step = Math.max(6, (last - Math.max(8, ty + 6)) / 30);
        for (let y = Math.max(8, ty + 6); y <= last; y += step) {
          for (const x of [tx, sx, sx - big * 0.35, sx + big * 0.35]) places.push([within(x, w), y]);
        }
        /* No room in the land (towers, a narrow screen): just off it, above or below, on the water. */
        let low = region.land[0]!;
        for (const c of region.land) if (c.y + c.r > low.y + low.r) low = c;
        const under = coastOf(region, low.r, cam.s);
        const [bx, by] = toScreen(cam, size, low.x, low.y + low.r + under.pad + under.wave);
        /* Far off only the bare name goes, when nothing fuller found room nearby. */
        const bare = question.length === 0 && !extra && region.depth === 0;
        for (const gap of bare ? [4, 22, 40] : [4]) for (const x of [tx, sx, sx - big * 0.6, sx + big * 0.6]) places.push([within(x, w), ty - h - gap]);
        for (const gap of bare ? [4, 22, 40, 60] : [4]) for (const x of [bx, sx + big, sx, sx - big * 0.6, sx + big * 0.6]) places.push([within(x, w), by + gap]);
        /* A name at the edge of its land never lies across a coastline. */
        placed = put(block, places, (r) => offCoast(coasts, worldBox(r), cam.s, 3 / cam.s), 40);
        if (placed) break;
      }
    }
    const said = placed && labels[labels.length - 1]!.care !== null;
    if (!said && care !== null && tier === 'land' && big >= 6 && sx > 0 && sx < size.w && sy > 0 && sy < size.h) {
      /* In its middle; where its own name took that place, right under or over the name. */
      const own = placed ? labels[labels.length - 1]!.box : null;
      const spots: [number, number][] = [[sx, sy], ...(own === null ? [] : [[own.x + own.w / 2, own.y + own.h + 9], [own.x + own.w / 2, own.y - 9]] as [number, number][])];
      for (const [x, y] of spots) {
        const rect = { x: x - 8, y: y - 8, w: 16, h: 16 };
        if (!taken.free(rect)) continue;
        taken.take(rect);
        marks.push({ id: region.id, x, y, care });
        break;
      }
    }
  }

  const names: TowerLabel[] = [];
  if (tier === 'names' || (tier === 'discs' && radius >= 9 && near.length <= ROOMY * 2)) {
    const width = Math.min(150, Math.max(92, spacing * spread * 1.15));
    for (const t of near) {
      if (names.length >= MOST_NAMES) break;
      const text = shorten(deps.words(index.world.towers.get(t.id)!.title), width, (s) => deps.measure(s, 'tower'));
      const w = deps.measure(text, 'tower') + 6;
      /* Below the tower; if that is taken, above it, else beside it. */
      const aside = radius + 5 + w / 2, mark = part?.mark(t.id) ?? null;
      /* A scaffolding or a bar reaches lower than the tower itself. */
      const foot = mark !== null && !mark.waits && radius >= 7 ? radius * (mark.along ? 1.9 : mark.part ? 1.6 : 1) : radius;
      for (const [x, y] of [[t.x, t.y + foot + 5], [t.x, t.y - radius - 21], [t.x + aside, t.y - 8], [t.x - aside, t.y - 8]] as const) {
        const rect = { x: x - w / 2, y, w, h: 16 };
        if (rect.x < 2 || rect.x + w > size.w - 2 || rect.y < 2 || rect.y + 16 > size.h - 2 || !taken.free(rect)) continue;
        taken.take(rect);
        names.push({ id: t.id, x, y, text, box: rect });
        break;
      }
    }
  }
  return { tier, spacing, radius, lands, labels, towers, on, spread, names, begin, caption, marks };
}
