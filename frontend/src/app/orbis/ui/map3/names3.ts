/**
 * ORBIS 3D — THE NAMES OF ONE PICTURE (pure). A name of a land lies wholly on that land, no two names touch, and a name that was there keeps its place as
 * long as it fits. Who speaks follows from the camera: a region until its own regions have taken over, a tower once it is near.
 */

import type { Words } from '../../content/content';
import type { RegionId, TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { RegionLook, TowerLook } from '../../run/session';
import { careOf, careWidth, FONT, shorten, Taken, wrap, type Care, type Font, type Rect } from '../map/frame';
import type { MapIndex, MapRegion } from '../map/model';
import { groundAt, project, soft, type Eye } from './camera3';
import { CLOSE_FROM, CLOSE_TO, NAMES_AT, RADIUS, type LandView, type Scene, type TowerView } from './levels';
import { groupSpots, standing } from './scene3';

export interface Block {
  /** The same thing has the same key in every picture, so that it can come and go softly. */
  readonly key: string;
  readonly kind: 'region' | 'tower' | 'group' | 'need' | 'begin';
  /** What a tap on it means. */
  readonly thing: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  readonly x: number;
  readonly y: number;
  readonly lines: readonly { readonly text: string; readonly font: Font; readonly quiet: boolean }[];
  readonly care: Care | null;
  readonly box: Rect;
  /** How strongly the camera lets it speak. */
  readonly seen: number;
}

export interface NameDeps {
  readonly region: (id: RegionId) => RegionLook;
  readonly look: (id: TowerId) => TowerLook;
  readonly group: (id: string) => number | null;
  readonly words: (w: Words | undefined) => string;
  readonly short: (n: number) => string;
  readonly measure: (text: string, font: Font) => number;
  readonly keep: readonly Rect[];
  readonly part: PartView | null;
  readonly selected: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  readonly begin: readonly TowerId[];
  readonly beginWords: string;
  /** The names of the question groups of a tower, once they are read. */
  readonly groupTitles: (id: TowerId) => readonly string[] | null;
}

/** Where a name stood last: which place of its land, and how full it was written. */
export type Before = Map<string, { readonly place: number; readonly full: number }>;

const MOST_REGIONS = 70, MOST_TOWERS = 90;
const LINE = 1.3;
const PLACES = new WeakMap<MapRegion, readonly (readonly [number, number])[]>();
/** Places for the name of a land: its middle, then its largest circles. They belong to the land, so a name moves with it and never wanders. */
function placesOf(region: MapRegion): readonly (readonly [number, number])[] {
  let had = PLACES.get(region);
  if (had === undefined) {
    had = [[region.x, region.y], ...[...region.land].sort((a, b) => b.r - a.r).slice(0, 9).map((c) => [c.x, c.y] as const)];
    PLACES.set(region, had);
  }
  return had;
}

/** Does this box of the screen lie wholly on the land? Asked at points of it, each in a circle of the land. */
export function liesOn(e: Eye, region: MapRegion, h: number, box: Rect, margin: number): boolean {
  const x0 = box.x - margin, x1 = box.x + box.w + margin, y0 = box.y - margin, y1 = box.y + box.h + margin;
  const across = Math.max(2, Math.min(8, Math.ceil((x1 - x0) / 34))), down = Math.max(1, Math.min(4, Math.ceil((y1 - y0) / 26)));
  for (let i = 0; i <= across; i += 1) for (let k = 0; k <= down; k += 1) {
    const [x, y] = groundAt(e, x0 + ((x1 - x0) * i) / across, y0 + ((y1 - y0) * k) / down, h);
    if (!region.land.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 <= c.r * c.r)) return false;
  }
  return true;
}

const rectOf = (x: number, y: number, w: number, h: number): Rect => ({ x: x - w / 2, y, w, h });

export function namesOf(index: MapIndex, e: Eye, scene: Scene, d: NameDeps, before: Before): Block[] {
  const { size } = e;
  const taken = new Taken();
  for (const r of d.keep) taken.take(r);
  const out: Block[] = [];
  const inside = (r: Rect): boolean => r.x >= 4 && r.y >= 4 && r.x + r.w <= size.w - 4 && r.y + r.h <= size.h - 4;
  const now: Before = new Map();
  const ids = index.ids;

  /* -- Towers first where they are near: there the land is already told by its towers -------------------- */
  const towerBlock = (t: TowerView, seen: number, lines: number): void => {
    const id = ids[t.i]!;
    const tower = index.world.towers.get(id)!;
    const look = d.look(id);
    const key = `t:${id}`;
    const title = d.words(tower.title);
    if (title === '' || seen < 0.02) return;
    const width = Math.min(190, Math.max(96, 120 * t.s * 1.1));
    const text = wrap(title, width, lines, (s) => d.measure(s, 'tower'));
    const w = Math.max(...text.map((s) => d.measure(s, 'tower'))) + 8, h = text.length * FONT.tower.size * LINE + 2;
    const head = project(e, t.x, t.y, t.ground + standing(t, tower.height, look) + 8);
    if (head === null) return;
    const signed = look.care > 0 || look.level === -1 ? 26 : look.level === 3 ? 24 * t.s * 0.8 : 0;
    const r = RADIUS * t.wide * t.s;
    const ways: readonly [number, number][] = [[head.x, head.y - h - 4 - signed], [t.sx, t.sy + r * 0.75 + 4], [head.x + r + 8 + w / 2, head.y - h / 2], [head.x - r - 8 - w / 2, head.y - h / 2]];
    const was = before.get(key)?.place;
    for (const k of was === undefined ? [0, 1, 2, 3] : [was, ...[0, 1, 2, 3].filter((n) => n !== was)]) {
      const box = rectOf(ways[k]![0], ways[k]![1], w, h);
      if (!inside(box) || !taken.free(box)) continue;
      taken.take(box);
      now.set(key, { place: k, full: 0 });
      out.push({ key, kind: 'tower', thing: { kind: 'tower', id }, x: ways[k]![0], y: ways[k]![1], lines: text.map((s) => ({ text: s, font: 'tower', quiet: false })), care: null, box, seen });
      return;
    }
  };
  const near = scene.towers.filter((t) => t.grow > 0.5 && t.sx > -60 && t.sx < size.w + 60);
  const from = (t: TowerView): number => (t.sx - size.w / 2) ** 2 + (t.sy - size.h * 0.55) ** 2;
  const picked = d.selected?.kind === 'tower' ? d.selected.id : null;
  const first = near.find((t) => ids[t.i] === picked);
  if (first !== undefined) towerBlock(first, 1, 2);

  /* -- Where to begin ---------------------------------------------------------------------------------------- */
  for (const id of d.beginWords === '' ? [] : d.begin) {
    const t = near.find((o) => ids[o.i] === id);
    if (t === undefined || id === picked) continue;
    const w = d.measure(d.beginWords, 'tower') + 20, y = t.sy + RADIUS * t.wide * t.s * 1.1 + 8;
    const box = rectOf(t.sx, y, w, 22);
    if (!inside(box) || !taken.free(box)) continue;
    taken.take(box);
    out.push({ key: `b:${id}`, kind: 'begin', thing: { kind: 'tower', id }, x: t.sx, y, lines: [{ text: d.beginWords, font: 'tower', quiet: false }], care: null, box, seen: soft(26, 40, 120 * t.s) });
    break;
  }

  /* -- One tower, very near: its question groups and what it stands on -------------------------------------- */
  const centre = first ?? near.filter((t) => 120 * t.s > CLOSE_FROM).sort((a, b) => from(a) - from(b))[0];
  const close = centre === undefined ? 0 : soft(CLOSE_FROM, CLOSE_TO, 120 * centre.s);
  if (centre !== undefined && close > 0.3) {
    const id = ids[centre.i]!;
    if (centre !== first) towerBlock(centre, 1, 2);
    const tower = index.world.towers.get(id)!;
    const titles = d.groupTitles(id);
    groupSpots(tower.groups.length).forEach((spot, k) => {
      const at = project(e, centre.x + spot.x, centre.y + spot.y, centre.ground);
      if (at === null || titles === null) return;
      const known = d.group(tower.groups[k]!);
      const text = [...wrap(titles[k] ?? '', 112, 2, (s) => d.measure(s, 'count')), ...(known === null || known <= 0 ? [] : [`${Math.round(known * 100)} %`])];
      if (text.length === 0) return;
      const w = Math.max(...text.map((s) => d.measure(s, 'count'))) + 6, h = text.length * FONT.count.size * LINE;
      for (const y of [at.y + 9 * at.s, at.y + 9 * at.s + 18, at.y + 9 * at.s + 36]) {
        const box = rectOf(at.x, y, w, h);
        if (!inside(box) || !taken.free(box)) continue;
        taken.take(box);
        out.push({ key: `g:${tower.groups[k]!}`, kind: 'group', thing: { kind: 'tower', id }, x: at.x, y, lines: text.map((s) => ({ text: s, font: 'count', quiet: true })), care: null, box, seen: soft(0.4, 0.9, close) });
        break;
      }
    });
    for (const need of new Set(tower.entrances.flatMap((x) => x.needs))) {
      const i = index.at.get(need);
      const there = index.world.towers.get(need);
      if (i === undefined || there === undefined) continue;
      if (near.some((t) => t.i === i && t.sx > 30 && t.sx < size.w - 30 && t.sy > 60 && t.sy < size.h - 20)) continue;
      const dx = index.xs[i]! - centre.x, dy = index.ys[i]! - centre.y, long = Math.hypot(dx, dy) || 1;
      const text = shorten(d.words(there.title), 170, (s) => d.measure(s, 'tower'));
      for (const far of [88, 74, 104]) {
        const at = project(e, centre.x + (dx / long) * far, centre.y + (dy / long) * far, centre.ground);
        if (at === null) continue;
        const box = rectOf(at.x, at.y - 9, d.measure(text, 'tower') + 18, 20);
        if (!inside(box) || !taken.free(box)) continue;
        taken.take(box);
        out.push({ key: `n:${id}:${need}`, kind: 'need', thing: { kind: 'tower', id: need }, x: at.x, y: at.y - 9, lines: [{ text, font: 'tower', quiet: false }], care: null, box, seen: soft(0.4, 0.9, close) });
        break;
      }
    }
  }

  /* -- Regions: the larger one first, those that stood there before others of their size ----------------------- */
  const crowd = new Map<number, number>();
  const cell = (x: number, y: number): number => Math.floor(x / 24) * 8192 + Math.floor(y / 16);
  for (const t of near) {
    const tall = standing(t, index.world.towers.get(ids[t.i]!)!.height, { level: 0, care: 0 }) * t.s * e.sinT;
    for (let y = t.sy; y >= t.sy - tall; y -= 16) { const k = cell(t.sx, y); crowd.set(k, (crowd.get(k) ?? 0) + 1); }
  }
  const crowded = (r: Rect): number => {
    let n = 0;
    for (let x = r.x; x <= r.x + r.w + 23; x += 24) for (let y = r.y; y <= r.y + r.h + 15; y += 16) n += crowd.get(cell(x, y)) ?? 0;
    return n;
  };
  const speaking = (l: LandView): number => {
    /* Until its own regions speak; a land of towers until the towers do. */
    const ends = l.region.regions.length > 0 ? 1 - soft(0.35, 0.6, l.told) : 1 - soft(NAMES_AT * 0.9, NAMES_AT * 1.25, 120 * l.s);
    return Math.min(soft(0.5, 0.8, l.heir), ends);
  };
  const lands = scene.lands.map((l) => ({ l, seen: speaking(l) })).filter((x) => x.seen > 0.02 && x.l.big >= 16)
    .sort((a, b) => a.l.region.depth - b.l.region.depth || Number(before.has(`r:${b.l.region.id}`)) - Number(before.has(`r:${a.l.region.id}`)) || b.l.big - a.l.big);
  for (const { l, seen } of lands.slice(0, MOST_REGIONS * 4)) {
    if (out.length >= MOST_REGIONS + 40) break;
    const { region, big } = l;
    const of = index.world.regions.get(region.id)!;
    const title = d.words(of.title);
    if (title === '') continue;
    const look = d.region(region.id);
    const grey = d.part?.empty(region.id) === true;
    const care = grey ? null : careOf(look);
    const count = !grey && care === null && look.towers > 0 ? `${d.short(look.won)} / ${d.short(look.towers)}` : null;
    const font: Font = region.depth === 0 ? 'continent' : 'region';
    const m = (f: Font) => (s: string): number => d.measure(s, f);
    const wide = Math.min(260, Math.max(90, big * 1.5));
    const one = [{ text: shorten(title, Math.max(wide, 150), m(font)), font, quiet: grey }];
    const two = (f: Font) => wrap(title, Math.max(64, big * 1.25), 2, m(f)).map((text) => ({ text, font: f, quiet: grey }));
    const question = !grey && big >= 62 ? wrap(d.words(of.question), Math.min(240, Math.max(130, big * 1.4)), 2, m('question')).map((text) => ({ text, font: 'question' as Font, quiet: true })) : [];
    const sum = count === null ? [] : [{ text: count, font: 'count' as Font, quiet: true }];
    /* From the fullest to the barest; what was shown last stays as long as it fits, and more is said only when there is clearly room. */
    const forms = [
      { lines: [...one, ...question, ...sum], care, ok: question.length > 0 },
      { lines: [...one, ...sum], care, ok: true },
      { lines: [...two(font), ...sum], care, ok: true },
      { lines: two('count'), care: null, ok: true }
    ];
    const key = `r:${region.id}`;
    const was = before.get(key);
    let best: { score: number; block: Block; place: number; full: number } | null = null;
    for (let full = 0; full < forms.length && best === null; full += 1) {
      const form = forms[full]!;
      if (!form.ok) continue;
      const rows = form.care === null ? 0 : 22;
      const w = Math.max(...form.lines.map((x) => d.measure(x.text, x.font)), form.care === null ? 0 : careWidth(form.care, m('count'), d.short) + 8) + 8;
      const h = form.lines.reduce((a, x) => a + FONT[x.font].size * LINE, 0) + rows + 2;
      if (w > big * 2.4) continue;
      const margin = was === undefined || full < was.full ? 5 : 1;
      placesOf(region).forEach((p, place) => {
        const at = project(e, p[0], p[1], l.top);
        if (at === null) return;
        const y = at.y - h / 2;
        const box = rectOf(at.x, y, w, h);
        if (!inside(box) || !taken.free(box)) return;
        const score = place * 0.6 + crowded(box) - (was?.place === place ? 4 : 0);
        if (best !== null && best.score <= score) return;
        if (!liesOn(e, region, l.top, box, margin)) return;
        best = { score, place, full, block: { key, kind: 'region', thing: { kind: 'region', id: region.id }, x: at.x, y, lines: form.lines, care: form.care, box, seen } };
      });
    }
    const found = best as { block: Block; place: number; full: number } | null;
    if (found === null) continue;
    taken.take(found.block.box);
    now.set(key, { place: found.place, full: found.full });
    out.push(found.block);
  }

  /* -- The names of the towers; further off only the ones much stands on -------------------------------------- */
  const done = new Set(out.filter((b) => b.kind === 'tower').map((b) => b.thing!.id));
  const heavy = (t: TowerView): number => index.world.above.get(ids[t.i]!)?.length ?? 0;
  let said = 0;
  if (scene.spacing > NAMES_AT * 0.5) {
    const list = near.filter((t) => !done.has(ids[t.i]!) && 120 * t.s > NAMES_AT * 0.55)
      .map((t) => ({ t, all: soft(NAMES_AT * 0.86, NAMES_AT * 1.15, 120 * t.s), many: heavy(t), had: before.has(`t:${ids[t.i]!}`), far: from(t) }));
    for (const x of list.filter((o) => o.all > 0.02).sort((a, b) => Number(b.had) - Number(a.had) || a.far - b.far)) { if (said >= MOST_TOWERS) break; towerBlock(x.t, x.all, 2); said += 1; }
    for (const x of list.filter((o) => o.all <= 0.02 && o.many >= 3).sort((a, b) => Number(b.had) - Number(a.had) || b.many - a.many).slice(0, 12)) towerBlock(x.t, soft(NAMES_AT * 0.55, NAMES_AT * 0.7, 120 * x.t.s), 1);
  }
  before.clear();
  for (const [k, v] of now) before.set(k, v);
  return out;
}
