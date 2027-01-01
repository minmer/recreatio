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
import { groundOf, reachOf } from '../map/ground';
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
/** Does it speak? What spoke before goes on a little longer, so that a name never flickers at the edge. */
const speaks = (v: number, had: boolean): boolean => v > (had ? 0.35 : 0.65);

/** Does this box of the screen lie wholly on the land? Asked at points of it, each in a circle of the land. */
export function liesOn(e: Eye, region: MapRegion, h: number, box: Rect, margin: number): boolean {
  const x0 = box.x - margin, x1 = box.x + box.w + margin, y0 = box.y - margin, y1 = box.y + box.h + margin;
  const across = Math.max(3, Math.ceil((x1 - x0) / 14)), down = Math.max(2, Math.ceil((y1 - y0) / 10));
  /* From afar the coast of a continent is drawn wider (`uPad` in `land3.ts`). */
  const reach = region.depth === 0 ? Math.max(reachOf(region), 5 / e.cam.s) : reachOf(region), { holes, half } = groundOf(region);
  for (let i = 0; i <= across; i += 1) for (let k = 0; k <= down; k += 1) {
    const [x, y] = groundAt(e, x0 + ((x1 - x0) * i) / across, y0 + ((y1 - y0) * k) / down, h);
    if (!region.land.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 <= (c.r + reach) ** 2) && !holes.some((o) => Math.abs(o[0] - x) <= half && Math.abs(o[1] - y) <= half)) return false;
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

  const near = scene.towers.filter((t) => t.grow > 0.5 && t.sx > -60 && t.sx < size.w + 60);
  /* Where pillars stand: a name rather goes where there are none. */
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

  /* -- Towers first where they are near: there the land is already told by its towers -------------------- */
  const towerBlock = (t: TowerView, lines: number): void => {
    const id = ids[t.i]!;
    const tower = index.world.towers.get(id)!;
    const look = d.look(id);
    const key = `t:${id}`;
    const title = d.words(tower.title);
    if (title === '') return;
    const width = Math.min(190, Math.max(96, 120 * t.s * 1.1));
    const text = wrap(title, width, lines, (s) => d.measure(s, 'tower'));
    const w = Math.max(...text.map((s) => d.measure(s, 'tower'))) + 8, h = text.length * FONT.tower.size * LINE + 2;
    const head = project(e, t.x, t.y, t.ground + standing(t, tower.height, look) + (look.level > 0 ? 14 : 5));
    if (head === null) return;
    const signed = look.care > 0 || look.level === -1 ? 26 : look.level === 3 ? 24 * t.s * 0.8 : 0;
    const r = RADIUS * t.wide * t.s;
    const ways: readonly [number, number][] = [[head.x, head.y - h - 4 - signed - r * e.cosT], [t.sx, t.sy + r * 0.75 + 4], [head.x + r + 8 + w / 2, head.y - h / 2], [head.x - r - 8 - w / 2, head.y - h / 2]];
    const was = before.get(key)?.place;
    let k = -1; let least = Infinity; let box: Rect | null = null;
    for (const [n, way] of ways.entries()) {
      const at = rectOf(way[0], way[1], w, h);
      if (!inside(at) || !taken.free(at)) continue;
      const score = n + crowded(at) * 1.2 - (was === n ? 2.5 : 0);
      if (score < least) { least = score; k = n; box = at; }
    }
    if (box !== null) {
      taken.take(box);
      now.set(key, { place: k, full: 0 });
      out.push({ key, kind: 'tower', thing: { kind: 'tower', id }, x: ways[k]![0], y: ways[k]![1], lines: text.map((s) => ({ text: s, font: 'tower', quiet: false })), care: null, box });
    }
  };
  const from = (t: TowerView): number => (t.sx - size.w / 2) ** 2 + (t.sy - size.h * 0.55) ** 2;
  const picked = d.selected?.kind === 'tower' ? d.selected.id : null;
  const first = near.find((t) => ids[t.i] === picked);
  if (first !== undefined) towerBlock(first, 2);

  /* -- One tower, very near: its question groups and what it stands on -------------------------------------- */
  const centre = first ?? near.filter((t) => 120 * t.s > CLOSE_FROM).sort((a, b) => from(a) - from(b))[0];
  const close = centre === undefined ? 0 : soft(CLOSE_FROM, CLOSE_TO, 120 * centre.s);
  if (centre !== undefined && close > 0.3) {
    const id = ids[centre.i]!;
    if (centre !== first) towerBlock(centre, 2);
    const tower = index.world.towers.get(id)!;
    const titles = d.groupTitles(id);
    groupSpots(tower.groups.length).forEach((spot, k) => {
      const at = project(e, centre.x + spot.x, centre.y + spot.y, centre.ground);
      if (at === null || titles === null) return;
      const known = d.group(tower.groups[k]!);
      const text = [...wrap(titles[k] ?? '', 112, 2, (s) => d.measure(s, 'count')), ...(known === null || known <= 0 ? [] : [`${Math.round(known * 100)} %`])];
      if (text.length === 0) return;
      const w = Math.max(...text.map((s) => d.measure(s, 'count'))) + 6, h = text.length * FONT.count.size * LINE;
      for (const [x, y] of [0, 18, 36, 54].flatMap((low) => [0, 14, -14, 30, -30].map((side) => [at.x + side, at.y + 9 * at.s + low] as const))) {
        const box = rectOf(x, y, w, h);
        if (!inside(box) || !taken.free(box)) continue;
        taken.take(box);
        out.push({ key: `g:${tower.groups[k]!}`, kind: 'group', thing: { kind: 'tower', id }, x, y, lines: text.map((s) => ({ text: s, font: 'count', quiet: true })), care: null, box });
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
        out.push({ key: `n:${id}:${need}`, kind: 'need', thing: { kind: 'tower', id: need }, x: at.x, y: at.y - 9, lines: [{ text, font: 'tower', quiet: false }], care: null, box });
        break;
      }
    }
  }

  /* -- Where to begin ---------------------------------------------------------------------------------------- */
  for (const id of d.beginWords === '' ? [] : d.begin) {
    const t = near.find((o) => ids[o.i] === id);
    if (t === undefined || id === picked) continue;
    if (!speaks(soft(26, 40, 120 * t.s), false)) continue;
    const w = d.measure(d.beginWords, 'tower') + 20, foot = t.sy + RADIUS * t.wide * t.s * 1.1 + 8;
    const head = project(e, t.x, t.y, t.ground + standing(t, index.world.towers.get(id)!.height, { level: 0, care: 0 }))?.y ?? foot;
    const over = head - RADIUS * t.wide * t.s * e.cosT - 48;
    const y = [foot, foot + 16, over, over - 16].find((v) => { const r = rectOf(t.sx, v, w, 22); return inside(r) && taken.free(r); });
    if (y === undefined) continue;
    const box = rectOf(t.sx, y, w, 22);
    taken.take(box);
    out.push({ key: `b:${id}`, kind: 'begin', thing: { kind: 'tower', id }, x: t.sx, y, lines: [{ text: d.beginWords, font: 'tower', quiet: false }], care: null, box });
    break;
  }

  /* -- Regions: the larger one first, those that stood there before others of their size ----------------------- */
  const shores = scene.lands.filter((l) => l.region.depth === 0);
  const onSea = (box: Rect): boolean => {
    const reach = Math.max(40, 10 / e.cam.s);
    for (let i = 0; i <= 6; i += 1) for (let k = 0; k <= 3; k += 1) {
      const [x, y] = groundAt(e, box.x + (box.w * i) / 6, box.y + (box.h * k) / 3);
      if (shores.some(({ region: o }) => Math.hypot(o.x - x, o.y - y) < o.r + reach && o.land.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 < (c.r + reach) ** 2))) return false;
    }
    return true;
  };
  const speaking = (l: LandView): number => {
    /* Until its own regions speak; a land of towers until the towers do. */
    const ends = l.region.regions.length > 0 ? 1 - soft(0.35, 0.6, l.told) : 1 - soft(NAMES_AT * 0.9, NAMES_AT * 1.1, 120 * l.s);
    return Math.min(soft(0.5, 0.8, l.heir), ends);
  };
  const lands = scene.lands.map((l) => ({ l, had: before.has(`r:${l.region.id}`) })).filter((x) => x.l.big >= 16 && speaks(speaking(x.l), x.had))
    .sort((a, b) => a.l.region.depth - b.l.region.depth || Number(b.had) - Number(a.had) || b.l.big - a.l.big);
  for (const { l } of lands.slice(0, MOST_REGIONS * 4)) {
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
      { lines: [{ text: title, font: 'count' as Font, quiet: grey }, ...sum], care, ok: count !== null || care !== null },
      { lines: [{ text: title, font: 'count' as Font, quiet: grey }], care: null, ok: true },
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
      groundOf(region).places.forEach((p, place) => {
        const at = project(e, p[0], p[1], l.top);
        if (at === null) return;
        const y = at.y - h / 2;
        const box = rectOf(at.x, y, w, h);
        if (!inside(box) || !taken.free(box)) return;
        const score = place * 0.5 + crowded(box) * 1.5 - (was?.place === place ? 5 : 0);
        if (best !== null && best.score <= score) return;
        /* Where it stood it may stay a little closer to the coast: so it does not come and go. */
        if (!liesOn(e, region, l.top, box, full >= 4 ? 1.5 : 3) && !(was?.place === place && was.full === full && liesOn(e, region, l.top, box, 1))) return;
        best = { score, place, full, block: { key, kind: 'region', thing: { kind: 'region', id: region.id }, x: at.x, y, lines: form.lines, care: form.care, box } };
      });
    }
    /* A continent too narrow for its name carries it on the water, right below or above. */
    if (best === null && region.depth === 0) {
      let low = -Infinity; let high = Infinity; let mid = 0; let n = 0;
      for (const c of region.land) {
        const at = project(e, c.x, c.y, l.top);
        if (at === null) continue;
        const r = (c.r + Math.max(34, 6 / e.cam.s)) * at.s;
        low = Math.max(low, at.y + r); high = Math.min(high, at.y - r); mid += at.x; n += 1;
      }
      const lines = [{ text: title, font: 'region' as Font, quiet: grey }, ...sum];
      const w = Math.max(...lines.map((x) => d.measure(x.text, x.font))) + 8, h = lines.reduce((a, x) => a + FONT[x.font].size * LINE, 0) + 2;
      const spots = n === 0 ? [] : [0, -12, -26, 12, -40, 26].flatMap((near2) => [0, 0.35, -0.35, 0.7, -0.7, 1, -1].flatMap((side) => [low + 10 + near2, high - h - 10 - near2].map((y) => [mid / n + side * big, y] as const)));
      spots.forEach(([x, y], k) => {
        const place = 100 + k;
        const box = rectOf(x, y, w, h);
        const score = k - (was?.place === place ? 1000 : 0);
        if ((best !== null && best.score <= score) || !inside(box) || !taken.free(box) || !onSea(box)) return;
        best = { score, place, full: 9, block: { key, kind: 'region', thing: { kind: 'region', id: region.id }, x, y, lines, care: null, box } };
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
      .map((t) => ({ t, many: heavy(t), had: before.has(`t:${ids[t.i]!}`), far: from(t) }))
      .map((o) => ({ ...o, all: speaks(soft(NAMES_AT * 0.9, NAMES_AT * 1.1, 120 * o.t.s), o.had) }));
    for (const x of list.filter((o) => o.all).sort((a, b) => Number(b.had) - Number(a.had) || a.far - b.far)) { if (said >= MOST_TOWERS) break; towerBlock(x.t, 2); said += 1; }
    for (const x of list.filter((o) => !o.all && o.many >= 3).sort((a, b) => Number(b.had) - Number(a.had) || b.many - a.many).slice(0, 12)) towerBlock(x.t, 1);
  }
  before.clear();
  for (const [k, v] of now) before.set(k, v);
  return out;
}
