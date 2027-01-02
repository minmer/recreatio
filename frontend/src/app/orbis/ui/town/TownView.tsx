/**
 * ORBIS TOWN — THE VIEW: the whole world as a flat map that becomes a town one can move in once a city fills the picture (trial `orbis-town`; documentation/orbis/TOWN.md). The same handle as the two maps, so that
 * search, tools and panels work as before: a house is a tower, a market is a region, a city is the region at the depth the world says. Where the houses
 * stand is kept with the world once somebody who may change it has said so (`Town.tsx`), and worked out here until then.
 *
 * Move: drag, arrows. Nearer and further: wheel, pinch, + and −, a second tap. Turn and tilt: right button, two fingers, Q and E, Page up and down.
 * Glide: rule W1. A scaffold comes down when a house is won: rule W6. People walk only with full motion, and only where one could see them.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';

import { hourOf, type MapLight } from '../../../cogita/worldmap/wmDaylight';
import { useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { motionLevel } from '../../../ui/motion';
import type { Words } from '../../content/content';
import type { RegionId, TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { RegionLook, TowerLook } from '../../run/session';
import type { Cam } from '../map/camera';
import { careRow, coloursOf, fontOf, halo, pill, sign } from '../map/draw';
import { careOf, shorten, type Font } from '../map/frame';
import type { MapHandle, Thing } from '../map/MapCanvas';
import type { MapIndex } from '../map/model';
import { orbisPalette } from '../map/palette';
import { clampCam, eyeOf, farthest, glideAt, groundAt, project, riseAt, roundAt, type Eye, type Size, type TownCam } from './camera';
import { townWorldOf } from './cities';
import { countryOf } from './country';
import { makeWorldPicture, PLAN, type Standing, type WorldPicture } from './gl/world3';
import { lookOf, pretend, stateOf, type HouseState, type Look, type Stage } from './houses';
import { Net, standAt, walksOf, type Walk } from './life';
import { askFor, type KeptTown } from './kept';
import { bigOf, kidsOf, namesOf, openAt, type Name } from './names';
import { marketHas, plotCorners, type TownPlan } from './plan';
import { Planner } from './planner';
import { factsOf } from './facts';

export interface TownProps {
  /** At which depth a region is a city, and the places that are kept (`Town.tsx`). */
  readonly level: number;
  readonly kept: KeptTown | null;
  /** More buttons beside „Back to the map”. */
  readonly bar?: ReactNode;
  /** Where one starts: at a thing, or where the other map was left. */
  readonly start: { readonly cam?: Cam | undefined; readonly thing?: Thing | undefined };
  readonly index: MapIndex;
  readonly revision: number;
  readonly look: (id: TowerId) => TowerLook;
  readonly free: (id: TowerId) => number | null;
  readonly group: (id: string) => number | null;
  readonly region: (id: RegionId) => RegionLook;
  readonly part: PartView | null;
  readonly words: (w: Words | undefined) => string;
  readonly short: (n: number) => string;
  readonly light: MapLight;
  readonly selected: Thing | null;
  /** What the chosen tower needs on the way that fits best, and what of it is missing. */
  readonly needs: readonly TowerId[];
  readonly inset: { readonly right: number; readonly bottom: number };
  /** So many towers wait to be repeated: the town hall says it, and opens it. */
  readonly due: number;
  readonly onDue: () => void;
  readonly onSelect: (thing: Thing | null) => void;
  /** The eye has come to rest: the same place on the other maps, and the towers one sees. */
  readonly onRest: (cam: Cam, inSight: readonly TowerId[]) => void;
  /** Back to the map. */
  readonly onLeave: () => void;
  readonly onLost: () => void;
  readonly spoken: (thing: Thing) => string;
  readonly children?: ReactNode;
}

const TOUCH = 6, WALKS_TO = 950, NAMES_TO = 330, SIGNS_TO = 2400;
const SHARES = [null, 0, 0.3, 0.7, 1] as const;
const EVENING = 19.4;
/* How each house stood when it was seen last, for as long as the app is open: so one sees what has been won meanwhile. */
const seen = new Map<TowerId, Stage>();

/** A city whose plan is there. */
interface Town { readonly plan: TownPlan; readonly ids: readonly TowerId[]; readonly looks: ReadonlyMap<TowerId, Look>; states: ReadonlyMap<TowerId, HouseState>; net: Net | null }

const stageWord = (s: Stage, t: T): string =>
  t(s === 'meadow' ? 'orbisTown.stage.meadow' : s === 'land' ? 'orbisTown.stage.land' : s === 'begun' ? 'orbisTown.stage.begun' : s === 'won' ? 'orbisTown.stage.won' : s === 'quiet' ? 'orbisTown.stage.quiet' : 'orbisTown.stage.shut');

export const TownView = forwardRef<MapHandle, TownProps>(function TownView(props, ref) {
  const t = useT();
  const host = useRef<HTMLDivElement | null>(null), ground = useRef<HTMLCanvasElement | null>(null), over = useRef<HTMLCanvasElement | null>(null);
  const picture = useRef<WorldPicture | null>(null), cam = useRef<TownCam | null>(null), eye = useRef<Eye | null>(null), walks = useRef<{ readonly city: number; readonly list: readonly Walk[] }>({ city: -1, list: [] });
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [share, setShare] = useState<number | null>(null);
  const [evening, setEvening] = useState(false);
  const [turned, setTurned] = useState(false);
  const [inSight, setInSight] = useState<readonly Thing[]>([]);
  const live = useRef(props); live.current = props;
  const sizeRef = useRef(size); sizeRef.current = size;
  const shareRef = useRef(share); shareRef.current = share;
  const phone = useMemo(() => typeof window !== 'undefined' && (window.innerWidth < 700 || window.matchMedia?.('(pointer: coarse)').matches === true), []);
  const sharpest = Math.min(phone ? 1.5 : 2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const pace = useRef({ dpr: sharpest, slow: 0 });
  const wanted = useRef(0), flight = useRef<{ from: TownCam; to: TownCam; at: number; ms: number } | null>(null), people = useRef(0), resting = useRef(0);

  const { index, kept, level: depth } = props;
  const land = useMemo(() => { const world = townWorldOf(index, depth, kept); return { world, country: countryOf(world), kids: kidsOf(world), needs: new Map(world.cities.flatMap((c) => c.quarters.flatMap((q) => q.towers.map((o) => [o.id, o.needs] as const)))) }; }, [index, depth, kept]);
  const known = useRef(new Map<number, number>());
  const shownFor = useRef<MapIndex | null>(null);
  const towns = useRef(new Map<number, Town>()), plans = useRef(new Map<number, TownPlan>()), planner = useRef<Planner | null>(null);
  /* Cities whose houses have to be looked at again; where one wants to go as soon as its city is there. */
  const stale = useRef(new Set<number>()), goal = useRef<Thing | null>(null), labels = useRef<{ x: number; y: number; w: number; h: number; thing: Thing | 'due' }[]>([]);

  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => { const timer = window.setInterval(() => setHour(hourOf(new Date())), 5 * 60_000); return () => window.clearInterval(timer); }, []);
  const light: MapLight = evening ? 'day' : props.light, clockHour = evening ? EVENING : hour;
  const colours = useMemo(() => coloursOf(orbisPalette(props.light === 'dark' ? 'dark' : 'light', 13)), [props.light]);

  const heightOf = useCallback((x: number, y: number): number => Math.max(0, land.country.at(x, y)), [land]);
  /** The ground under a plot: asked for every house in sight in every picture, so it is worked out once. */
  const underOf = useMemo(() => { const known = new WeakMap<object, number>(); return (q: { readonly x: number; readonly y: number }): number => { let h = known.get(q); if (h === undefined) known.set(q, h = heightOf(q.x, q.y)); return h; }; }, [heightOf]);
  const measured = useRef(new Map<string, number>());
  const cityOf = useCallback((id: TowerId): number => { const r = index.world.towers.get(id)?.region; return r === undefined ? -1 : land.world.cityOf.get(r) ?? -1; }, [index, land]);
  const plotOf = useCallback((id: TowerId) => { const town = towns.current.get(cityOf(id)), i = town?.plan.at.get(id); return town === undefined || i === undefined ? null : { town, p: town.plan.plots[i]! }; }, [cityOf]);
  const stateAt = (id: TowerId): HouseState | undefined => towns.current.get(cityOf(id))?.states.get(id);

  /** How the houses of one city stand, as far as one can know it now. */
  const standing = useCallback((n: number): void => {
    const pic = picture.current, p = live.current, c = land.world.cities[n]!, town = towns.current.get(n), { world } = index; if (pic === null) return;
    let won = 0; if (shareRef.current !== null) won = c.houses * shareRef.current; else for (const q of c.quarters) for (const o of q.towers) if (p.look(o.id).level >= 1) won += 1;
    known.current.set(n, won / c.houses); pic.know(n, won / c.houses);
    if (town === undefined) return;
    const s = shareRef.current, { plan } = town;
    town.states = s !== null ? pretend(town.ids.map((id) => ({ id, needs: land.needs.get(id) ?? [], groups: world.towers.get(id)!.groups.length, far: plan.plots[plan.at.get(id)!]!.far, of: world.towers.get(id)!.region })), s)
      : new Map(town.ids.map((id) => { const there = p.part === null || p.part.there(id); return [id, stateOf(p.look(id), there && p.free(id) !== null, world.towers.get(id)!.groups.map((g) => p.group(g)))]; }));
    const list: Standing[] = town.ids.map((id) => ({ plot: plan.at.get(id)!, id, look: town.looks.get(id)!, state: town.states.get(id)! })), done = new Set<TowerId>();
    for (const h of list) { const had = seen.get(h.id); if (had !== undefined && had !== 'won' && had !== 'quiet' && had !== 'shut' && h.state.stage === 'won' && motionLevel() === 'full') done.add(h.id); seen.set(h.id, h.state.stage); }
    pic.stand(n, list, done);
    if (walks.current.city === n) walks.current = { city: -1, list: [] };
  }, [land, index]);
  const allStale = useCallback((): void => { for (const c of land.world.cities) stale.current.add(c.n); }, [land]);

  /* -- Drawing ------------------------------------------------------------------------------------------------------------ */
  const paint = (now: number): void => {
    wanted.current = 0;
    const at = over.current, view = sizeRef.current, pic = picture.current, p = live.current, { world, kids } = land;
    if (at === null || pic === null || cam.current === null || view.w === 0) return;
    if (flight.current !== null) {
      const f = flight.current, k = Math.min(1, (now - f.at) / f.ms);
      cam.current = glideAt(f.from, f.to, k); if (k >= 1) { flight.current = null; rested(); }
    }
    const begun = performance.now(), c = cam.current, e = eyeOf(c, view, heightOf);
    eye.current = e;
    /* Which cities are near: their houses are looked at first, and they are planned first. */
    const near = world.cities.map((o) => ({ n: o.n, off: Math.hypot(o.x - e.ex, o.y - e.ey, e.ez) - o.r, to: Math.hypot(o.x - c.x, o.y - c.y) - o.r })).sort((a, b) => a.off - b.off);
    for (const { n } of near) { if (!stale.current.has(n)) continue; stale.current.delete(n); standing(n); if (performance.now() - begun > 5) break; }
    planner.current?.ask(near.filter((o) => e.k / c.dist > PLAN[0] * 0.7 && o.to < c.dist * 1.3 && !plans.current.has(o.n)).map((o) => o.n));
    const alive = motionLevel() === 'full', shown = c.dist < WALKS_TO && e.rise > 0.9 ? walks.current.list : [], clock = alive ? Date.now() / 1000 % 86400 : 0;
    const more = pic.draw(e, alive ? clock % 1000 : 0, shown.map((w) => standAt(w, clock)).map((s) => (alive ? s : { ...s, gone: -1 })), now);

    const ctx = at.getContext('2d'); if (ctx === null) return;
    ctx.setTransform(at.width / view.w, 0, 0, at.height / view.h, 0, 0); ctx.clearRect(0, 0, view.w, view.h); ctx.textBaseline = 'middle';
    const spot = (id: TowerId, high: number): { x: number; y: number; far: number } | null => { const q = plotOf(id); if (q !== null) return project(e, q.p.x, q.p.y, underOf(q.p) + high); const o = world.cities[cityOf(id)]; return o === undefined ? null : project(e, o.x, o.y, heightOf(o.x, o.y) + 20); };
    const taken: { x: number; y: number; w: number; h: number }[] = [{ x: view.w - p.inset.right - 60, y: 0, w: 60, h: 232 }, { x: 0, y: 0, w: Math.min(430, view.w), h: 56 }];
    /* Signs of cities: a name of a land may lie over them. */
    const signs: { x: number; y: number; w: number; h: number }[] = [];
    const room = (x: number, y: number, w: number, h: number, over = false): boolean => { const b = { x: x - w / 2, y: y - h / 2, w, h }; if (b.x < 4 || b.y < 4 || b.x + w > view.w - 4 || b.y + h > view.h - 4 || (over ? taken : signs.length === 0 ? taken : [...taken, ...signs]).some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h)) return false; taken.push(b); return true; };
    const wide = (text: string, font: Font): number => { const k = `${font}|${text}`; let w = measured.current.get(k); if (w === undefined) { ctx.font = fontOf(font); w = ctx.measureText(text).width; if (measured.current.size > 4000) measured.current.clear(); measured.current.set(k, w); } return w; };
    labels.current = [];

    /* On the flat map: the roads as lines, and a small sign for a city where nothing is built yet, or that is the seat of its land. */
    if (e.rise < 1) {
      const s = e.k / c.dist, step = Math.max(1, Math.round(0.28 / s)), ink = props.light === 'dark' ? '#c9c6c0' : '#7c6a58', line = (w: number, colour: string): void => {
        ctx.strokeStyle = colour; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        for (const r of land.country.ways) { if (r.needs === 0 || r.line.length < 3) continue; ctx.lineWidth = w * (r.needs > 8 ? 1.5 : r.needs > 2 ? 1.15 : 0.85); ctx.beginPath(); r.line.forEach(([x, y], i) => { if (i % step !== 0 && i !== r.line.length - 1) return; const o = project(e, x, y, 0); if (o === null) return; if (i === 0) ctx.moveTo(o.x, o.y); else ctx.lineTo(o.x, o.y); }); ctx.stroke(); }
      };
      /* Each land and each sign has the strength its size gives it; the town that rises needs neither. */
      const roads = (1 - e.rise) * Math.min(1, 0.35 + s * 4); ctx.globalAlpha = roads * 0.8; line(3.4, props.light === 'dark' ? '#2c2e34' : '#fffaf0'); ctx.globalAlpha = roads * 0.75; line(1.5, ink); ctx.globalAlpha = 1;
      for (const o of world.cities) {
        const part = known.current.get(o.n) ?? 0, fade = (plans.current.has(o.n) ? 1 - Math.min(1, Math.max(0, (s - PLAN[0]) / (PLAN[1] - PLAN[0]))) : 1) * (o.rank > 0 ? 1 : 1 - Math.min(1, part * 8)); if (fade <= 0) continue;
        const q = project(e, o.x, o.y, 0); if (q === null || q.x < -20 || q.y < -20 || q.x > view.w + 20 || q.y > view.h + 20) continue;
        const r = o.rank > 1 ? 4 : o.rank > 0 ? 3.2 : 2.4; ctx.globalAlpha = fade;
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 6.2832); ctx.fillStyle = colours.halo; ctx.fill();
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 6.2832); ctx.strokeStyle = colours.ink; ctx.lineWidth = 1.5; ctx.stroke(); if (o.rank > 1) { ctx.beginPath(); ctx.arc(q.x, q.y, r + 3, 0, 6.2832); ctx.stroke(); }
        ctx.globalAlpha = 1; signs.push({ x: q.x - r - 3, y: q.y - r - 3, w: r * 2 + 6, h: r * 2 + 6 });
      }
    }

    /* The needs of the one chosen house: lights that lead to it. */
    const chosen = p.selected?.kind === 'tower' && plotOf(p.selected.id) !== null ? p.selected.id : null;
    const ring = (id: TowerId, colour: string, thick: number): void => {
      const q = plotOf(id)?.p; if (q === undefined) return;
      const points = plotCorners(q).flatMap(([x, y], i, all) => { const [u, v] = all[(i + 1) % 4]!; return [0, 0.5].map((k) => project(e, x + (u - x) * k, y + (v - y) * k, heightOf(x + (u - x) * k, y + (v - y) * k) + 0.6)); });
      if (points.some((o) => o === null)) return;
      ctx.beginPath(); points.forEach((o, i) => (i === 0 ? ctx.moveTo(o!.x, o!.y) : ctx.lineTo(o!.x, o!.y))); ctx.closePath();
      ctx.strokeStyle = colour; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.3; ctx.lineWidth = thick * 3; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = thick; ctx.stroke();
    };
    if (chosen !== null && c.dist < SIGNS_TO) {
      for (const n of p.needs) {
        if (cityOf(n) < 0) continue;
        const a = spot(n, pic.high(n) * 0.7), b = spot(chosen, pic.high(chosen) * 0.7 + 3); if (a === null || b === null) continue;
        const st = stateAt(n)?.stage, good = st === 'won' || st === 'quiet', colour = good ? '#ffd873' : '#ff9d4d', mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - Math.hypot(a.x - b.x, a.y - b.y) * 0.24 - 16;
        ring(n, colour, 2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.strokeStyle = colour; ctx.lineCap = 'round'; ctx.setLineDash(good ? [] : [7, 8]);
        ctx.globalAlpha = 0.28; ctx.lineWidth = 9; ctx.stroke(); ctx.globalAlpha = 0.95; ctx.lineWidth = 2.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]);
        const name = p.words(index.world.towers.get(n)?.title), w = wide(name, 'tower'), y = a.y - 20; if (room(a.x, y, w + 16, 22)) { pill(ctx, a.x - w / 2 - 8, y - 11, w + 16, 22, colours); ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, a.x, y, colours.ink, colours); }
      }
      ring(chosen, '#ffffff', 3);
      const o = spot(chosen, pic.high(chosen) + 9); if (o !== null) { const name = p.words(index.world.towers.get(chosen)?.title), w = wide(name, 'tower'); room(o.x, o.y, w + 20, 26); pill(ctx, o.x - w / 2 - 10, o.y - 13, w + 20, 26, colours); ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, o.x, o.y, colours.ink, colours); }
    }
    /* Lands, cities and quarters by name, and how much is known there. */
    const said: Name[] = [];
    for (const o of namesOf(e, world, kids, plans.current, heightOf)) {
      if (o.says < 0.3) continue;
      const look = p.region(o.id), grey = p.part?.empty(o.id) === true, font: Font = o.rank === 'land' ? 'continent' : 'region', high = o.rank === 'quarter' ? 26 : 34, name = shorten(p.words(index.world.regions.get(o.id)?.title), phone ? 170 : 260, (s) => wide(s, font)), w = wide(name, font) + 20;
      const care = grey || o.rank === 'quarter' || share !== null ? null : careOf(look); let done = false;
      for (const dy of o.rank === 'land' ? [0, -30, 30] : e.rise < 1 ? [-8, 12, 30, -30] : [0, -24, 24]) {
        const y = o.y + dy; if (!room(o.x, y + (care === null ? 0 : 10), w, high + (care === null ? 0 : 20), o.rank === 'land')) continue;
        ctx.globalAlpha = Math.min(1, o.says * 1.6); const is = p.selected?.kind === 'region' && p.selected.id === o.id;
        ctx.beginPath(); ctx.roundRect(o.x - w / 2, y - high / 2, w, high, o.rank === 'quarter' ? 13 : 11); ctx.fillStyle = colours.halo; ctx.fill(); if (is) { ctx.strokeStyle = colours.ink; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.textAlign = 'center'; ctx.font = fontOf(font); ctx.fillStyle = colours.ink; ctx.fillText(name, o.x, y - (o.rank === 'quarter' ? 0 : 4));
        if (o.rank !== 'quarter' && !grey) {
          const part = share ?? (look.towers === 0 ? 0 : look.won / look.towers), l = Math.min(96, w - 24), y1 = y + high / 2 - 8;
          ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = colours.ink; ctx.globalAlpha *= 0.2; ctx.beginPath(); ctx.moveTo(o.x - l / 2, y1); ctx.lineTo(o.x + l / 2, y1); ctx.stroke(); ctx.globalAlpha = Math.min(1, o.says * 1.6);
          if (part > 0) { ctx.strokeStyle = '#e0a021'; ctx.beginPath(); ctx.moveTo(o.x - l / 2, y1); ctx.lineTo(o.x - l / 2 + l * Math.max(0.02, part), y1); ctx.stroke(); }
        }
        if (care !== null) careRow(ctx, o.x, y + high / 2 + 11, care, colours, (s) => wide(s, 'count'), p.short);
        labels.current.push({ x: o.x - w / 2, y: y - high / 2, w, h: high + (care === null ? 0 : 22), thing: { kind: 'region', id: o.id } }); ctx.globalAlpha = 1; done = true; break;
      }
      if (done) said.push(o);
    }
    /* The town hall of the whole world asks what is due today. */
    const seat = world.cities[world.seat], hall = seat === undefined ? undefined : plans.current.get(seat.n)?.quarters[seat.main]?.market;
    if (hall !== undefined && p.due > 0 && c.dist < 1600) { const o = project(e, hall.x, hall.y, heightOf(hall.x, hall.y) + 58), text = t('orbisTown.hall', { count: p.due }), w = wide(text, 'tower') + 22; if (o !== null && room(o.x, o.y, w, 26)) { pill(ctx, o.x - w / 2, o.y - 13, w, 26, colours); ctx.textAlign = 'center'; ctx.font = fontOf('tower'); ctx.fillStyle = colours.ink; ctx.fillText(text, o.x, o.y); labels.current.push({ x: o.x - w / 2, y: o.y - 13, w, h: 26, thing: 'due' }); } }
    const here = c.dist < SIGNS_TO ? near.filter((o) => o.off < SIGNS_TO).slice(0, e.rise < 1 ? 2 : 99).flatMap((o) => { const town = towns.current.get(o.n); return town === undefined ? [] : town.ids.map((id) => ({ id, s: town.states.get(id)! })); }).filter((h) => h.s !== undefined).map((h) => ({ ...h, o: spot(h.id, pic.high(h.id) + (h.s.stage === 'land' ? 3 : 7)) })).filter((h) => h.o !== null && h.o.x > 0 && h.o.y > 0 && h.o.x < view.w && h.o.y < view.h && h.o.far < SIGNS_TO).sort((a, b) => a.o!.far - b.o!.far) : [];
    inView.current = { houses: here.slice(0, 120).map((h) => h.id), regions: said.map((o) => o.id) };
    /* What asks for somebody, by shape and not only by colour. */
    for (const { id, o, s } of here) {
      if (id === chosen || s.stage === 'won' || s.stage === 'meadow' || s.stage === 'begun') continue;
      const r = Math.min(8, 3400 / o!.far); if (r < 2.6 || !room(o!.x, o!.y, r * 2, r * 2)) continue;
      if (s.stage === 'land') { ctx.beginPath(); ctx.moveTo(o!.x, o!.y - r * 1.25); ctx.lineTo(o!.x + r * 1.1, o!.y); ctx.lineTo(o!.x, o!.y + r * 1.25); ctx.lineTo(o!.x - r * 1.1, o!.y); ctx.closePath(); ctx.fillStyle = '#ffc23a'; ctx.strokeStyle = '#4a3212'; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke(); }
      else sign(ctx, s.stage === 'shut' ? 'fallen' : p.look(id).care === 2 && share === null ? 'warn' : 'due', o!.x, o!.y, r, colours);
    }
    if (c.dist < NAMES_TO) for (const { id, o } of here.filter((h) => h.o!.far < c.dist * 1.25).slice(0, 14)) { if (id === chosen || (chosen !== null && p.needs.includes(id))) continue; const name = p.words(index.world.towers.get(id)?.title), w = wide(name, 'tower'); if (w < 260 && room(o!.x, o!.y - 12, w + 8, 20)) { ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, o!.x, o!.y - 12, colours.ink, colours); } }

    const counts = pic.counts();
    Object.assign(at.dataset, { ms: (performance.now() - begun).toFixed(1), calls: String(counts.calls), triangles: String(counts.triangles), pieces: String(counts.pieces), trees: String(counts.trees), built: String(counts.houses), dpr: String(pace.current.dpr), houses: String(index.ids.length), cities: String(world.cities.length), planned: String(plans.current.size), walks: String(shown.length), names: String(said.length), dist: String(Math.round(c.dist)), waits: more.waits || stale.current.size > 0 ? '1' : '' });
    people.current = shown.length;
    if (flight.current !== null || more.moving || more.waits || stale.current.size > 0) again();
  };
  const inView = useRef<{ readonly houses: readonly TowerId[]; readonly regions: readonly RegionId[] }>({ houses: [], regions: [] });
  const paintRef = useRef(paint); paintRef.current = paint;
  /** Several slow pictures in a row: coarser from now on. */
  const again = useCallback((): void => {
    if (wanted.current !== 0) return;
    const asked = performance.now();
    wanted.current = window.requestAnimationFrame((now) => {
      /* From asking to getting: a slow hand or strolling people are no slow device. */
      const q = pace.current, gap = performance.now() - asked;
      if (gap < 300) { q.slow = gap > 40 ? q.slow + 1 : Math.max(0, q.slow - 1); if (q.slow > 7 && q.dpr > 0.75) { q.dpr = Math.max(0.75, q.dpr * 0.8); q.slow = -8; picture.current?.size(sizeRef.current.w, sizeRef.current.h, q.dpr); } }
      paintRef.current(now);
    });
  }, []);
  const draw = again;

  /* People move by themselves: thirty pictures a second at most (twenty on a phone), none when nobody looks. */
  useEffect(() => {
    let id = 0, last = 0;
    const least = phone ? 48 : 31;
    const tick = (now: number): void => { id = window.requestAnimationFrame(tick); if (now - last < least || document.hidden || people.current === 0 || motionLevel() !== 'full' || flight.current !== null) return; last = now; if (wanted.current === 0) again(); };
    id = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(id);
  }, [again, phone]);

  const bounds = useMemo(() => ({ x: land.world.x, y: land.world.y, r: land.world.r }), [land]);
  /* The same place on the other maps and back: each city keeps its place there, what lies between is measured from the nearest one. */
  const nearest = useCallback((x: number, y: number, on: 'map' | 'town') => { let best = land.world.cities[0]!, least = Infinity; for (const o of land.world.cities) { const r = index.regions.get(o.id)!, d = on === 'map' ? (r.x - x) ** 2 + (r.y - y) ** 2 : (o.x - x) ** 2 + (o.y - y) ** 2; if (d < least) { least = d; best = o; } } const r = index.regions.get(best.id)!; return { c: best, x: r.x, y: r.y }; }, [land, index]);
  const fromMap = useCallback((m: Cam): TownCam => { const o = nearest(m.x, m.y, 'map'), k = land.world.scale, v = sizeRef.current; return { x: o.c.x + (m.x - o.x) * k, y: o.c.y - (m.y - o.y) * k, dist: (Math.max(1, v.h) / 2 / 0.3093) * (k / m.s), turn: 0, lean: 0 }; }, [land, nearest]);
  const toMap = useCallback((m: TownCam): Cam => { const o = nearest(m.x, m.y, 'town'), k = land.world.scale; return { x: o.x + (m.x - o.c.x) / k, y: o.y - (m.y - o.c.y) / k, s: (Math.max(1, sizeRef.current.h) / 2 / 0.3093) * (k / m.dist) }; }, [land, nearest]);
  /** A little after the last movement: what others want to know, and what is worth doing only now. */
  const rested = useCallback((): void => {
    window.clearTimeout(resting.current);
    resting.current = window.setTimeout(() => {
      const c = cam.current, e = eye.current; if (c === null || e === null) return;
      live.current.onRest(toMap(c), inView.current.houses);
      setInSight([...inView.current.regions.map((id) => ({ kind: 'region' as const, id })), ...inView.current.houses.map((id) => ({ kind: 'tower' as const, id }))]);
      /* Who lives in the city one looks at is on the way. */
      if (c.dist > WALKS_TO * 1.2) return;
      let n = -1, least = Infinity; for (const o of land.world.cities) { const d = Math.hypot(o.x - c.x, o.y - c.y) - o.r; if (d < least) { least = d; n = o.n; } }
      const town = towns.current.get(n); if (town === undefined || walks.current.city === n || town.states.size === 0) return;
      town.net ??= new Net(town.plan);
      walks.current = { city: n, list: walksOf(town.plan, town.net, { homes: new Set(town.ids.filter((id) => town.states.get(id)?.stage === 'won')), stand: new Set(town.ids.filter((id) => { const s = town.states.get(id)?.stage; return s === 'won' || s === 'quiet'; })), needs: (id) => land.needs.get(id) ?? [], most: phone ? 26 : 72 }) };
      draw();
    }, 220);
  }, [land, toMap, phone, draw]);
  const move = useCallback((next: TownCam): void => { flight.current = null; goal.current = null; cam.current = clampCam(next, bounds, sizeRef.current); setTurned(Math.abs(Math.sin(cam.current.turn / 2)) > 0.02 || Math.abs(cam.current.lean) > 0.02); draw(); rested(); }, [bounds, draw, rested]);
  const glide = useCallback((next: TownCam): void => {
    const to = clampCam(next, bounds, sizeRef.current), from = cam.current;
    if (from === null || motionLevel() !== 'full') { const keep = goal.current; move(to); goal.current = keep; return; }
    flight.current = { from, to, at: performance.now(), ms: Math.min(1500, 700 + Math.abs(Math.log(to.dist / from.dist)) * 120 + Math.min(500, (Math.hypot(to.x - from.x, to.y - from.y) / Math.max(from.dist, to.dist)) * 90)) };
    setTurned(Math.abs(Math.sin(to.turn / 2)) > 0.02 || Math.abs(to.lean) > 0.02); draw();
  }, [bounds, draw, move]);
  /* What the panel covers is not the middle. */
  const aside = useCallback((c: TownCam): TownCam => { const { inset } = live.current, v = sizeRef.current, per = (c.dist * 0.62) / Math.max(1, v.h), dx = (inset.right / 2) * per, dy = -(inset.bottom / 2) * per * 1.2; return { ...c, x: c.x + Math.cos(c.turn) * dx + Math.sin(c.turn) * dy, y: c.y - Math.sin(c.turn) * dx + Math.cos(c.turn) * dy }; }, []);
  const camFor = useCallback((thing: Thing): TownCam | null => {
    const c = cam.current, turn = c?.turn ?? 0, lean = c?.lean ?? 0, v = sizeRef.current, narrow = Math.min(1, ((v.w - live.current.inset.right) / Math.max(1, v.h)) * 0.95), round = (x: number, y: number, r: number): TownCam => aside({ x, y, dist: Math.max(300, roundAt(r, v, narrow)), turn, lean });
    goal.current = null;
    if (thing.kind === 'tower') {
      const n = cityOf(thing.id); if (n < 0) return null;
      const q = plotOf(thing.id); if (q !== null) return aside({ x: q.p.x, y: q.p.y, dist: Math.min(290, Math.max(170, c?.dist ?? 290)), turn, lean: Math.max(lean, 0.28) });
      goal.current = thing; const o = land.world.cities[n]!; return round(o.x, o.y, o.r * 0.6);
    }
    const around = land.world.around.find((o) => o.id === thing.id), city = land.world.cities.find((o) => o.id === thing.id);
    if (city !== undefined && (around === undefined || around.r < city.r * 1.05)) return round(city.x, city.y, city.r * 0.85);
    if (around !== undefined) return round(around.x, around.y, around.r);
    /* A part of a city: round its houses. */
    const under = (id: RegionId): RegionId[] => { const r = index.world.regions.get(id); return r === undefined ? [] : [id, ...r.regions.flatMap(under)]; }, ids = under(thing.id).flatMap((id) => index.world.regions.get(id)!.towers), n = ids.length === 0 ? -1 : cityOf(ids[0]!); if (n < 0) return null;
    const plan = plans.current.get(n); if (plan === undefined) { goal.current = thing; const o = land.world.cities[n]!; return round(o.x, o.y, o.r); }
    const q = plan.quarters.find((o) => o.id === thing.id); if (q !== undefined) return round(q.market.x, q.market.y, q.r * 0.9);
    const spots = ids.map((id) => plan.plots[plan.at.get(id)!]!), x = spots.reduce((a, o) => a + o.x, 0) / spots.length, y = spots.reduce((a, o) => a + o.y, 0) / spots.length; return round(x, y, Math.max(...spots.map((o) => Math.hypot(o.x - x, o.y - y))) + 30);
  }, [land, index, aside, cityOf, plotOf]);
  const whole = useCallback((): TownCam => { const v = sizeRef.current, dist = Math.min(farthest(bounds, v), roundAt(bounds.r + 20, v, Math.min(1, ((v.w - live.current.inset.right) / Math.max(1, v.h)) * 0.95))); /* Where one looks along the land, what lies near fills more of the picture: a little to the south of the middle. */ return aside({ x: bounds.x, y: bounds.y - bounds.r * 0.2 * riseAt(dist, v), dist, turn: 0, lean: 0 }); }, [bounds, aside]);

  useImperativeHandle(ref, () => ({
    go: (thing) => { const to = camFor(thing); if (to !== null) glide(to); },
    whole: () => glide(whole()),
    zoom: (factor) => { const c = cam.current; if (c !== null) glide({ ...c, dist: c.dist / factor }); },
    focus: () => over.current?.focus({ preventScroll: true })
  }), [camFor, glide, whole]);

  /* -- What the picture is made of ------------------------------------------------------------------------------------------ */
  useEffect(() => {
    const at = host.current; if (at === null) return undefined;
    const take = (): void => setSize((had) => (had.w === at.clientWidth && had.h === at.clientHeight ? had : { w: at.clientWidth, h: at.clientHeight }));
    take(); const watch = new ResizeObserver(take); watch.observe(at);
    return () => { watch.disconnect(); window.cancelAnimationFrame(wanted.current); wanted.current = 0; window.clearTimeout(resting.current); };
  }, []);
  const lightRef = useRef<readonly [MapLight, number, boolean]>([light, clockHour, props.light === 'dark']); lightRef.current = [light, clockHour, props.light === 'dark'];
  const camForRef = useRef(camFor); camForRef.current = camFor;
  const glideRef = useRef(glide); glideRef.current = glide;
  useEffect(() => {
    const made = ground.current === null ? null : makeWorldPicture(ground.current, () => live.current.onLost(), phone);
    if (made === null) { live.current.onLost(); return undefined; }
    picture.current = made; made.light(...lightRef.current);
    return () => { picture.current = null; made.dispose(); };
  }, [phone]);
  useEffect(() => {
    const { world, country } = land;
    picture.current?.world(country); towns.current.clear(); plans.current.clear(); walks.current = { city: -1, list: [] }; if (shownFor.current !== index) { cam.current = null; shownFor.current = index; } allStale();
    const plan = new Planner((n) => askFor(world, n, kept, kept?.variant ?? 0), (n, laid) => {
      if (n < 0) { again(); return; }
      const c = world.cities[n]!, most = Math.max(1, ...laid.plots.map((o) => o.far)), ids = c.quarters.flatMap((q) => q.towers.map((o) => o.id)).filter((id) => laid.at.has(id));
      plans.current.set(n, laid); towns.current.set(n, { plan: laid, ids, looks: new Map(ids.map((id) => [id, lookOf(factsOf(index, id, laid.plots[laid.at.get(id)!]!.far / most), laid.plots[laid.at.get(id)!]!.kind)])), states: new Map(), net: null });
      picture.current?.town(n, laid); stale.current.add(n); again(); if (flight.current === null) rested();
      const to = goal.current; if (to !== null) { const next = camForRef.current(to); if (goal.current === null && next !== null) glideRef.current(next); }
    }, phone ? 1 : 2);
    planner.current = plan;
    return () => { planner.current = null; plan.end(); };
  }, [land, index, kept, phone, again, allStale, rested]);
  useEffect(() => { allStale(); draw(); }, [allStale, draw, share, props.revision, props.part]);
  useEffect(() => { picture.current?.light(...lightRef.current); draw(); }, [light, clockHour, props.light, draw]);
  const started = useRef(props.start);
  useEffect(() => {
    const at = over.current; if (at === null || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); at.width = Math.round(size.w * dpr); at.height = Math.round(size.h * dpr);
    picture.current?.size(size.w, size.h, pace.current.dpr);
    const { thing, cam: kept } = started.current;
    cam.current = clampCam(cam.current ?? (thing === undefined ? null : camFor(thing)) ?? (kept === undefined ? null : fromMap(kept)) ?? whole(), bounds, size);
    draw(); rested();
  }, [size, bounds, camFor, fromMap, whole, draw, rested, land]);
  useEffect(() => { draw(); }, [draw, props.selected, props.needs, props.inset, props.words, props.due, colours]);
  /* A chosen house the panel would cover comes into sight. */
  useEffect(() => {
    const s = props.selected, e = eye.current; if (s?.kind !== 'tower' || e === null || flight.current !== null) return;
    const q = plotOf(s.id); if (q === null) return;
    const o = project(e, q.p.x, q.p.y, heightOf(q.p.x, q.p.y) + 10);
    if (o !== null && o.x > 30 && o.x < size.w - props.inset.right - 30 && o.y > 70 && o.y < size.h - props.inset.bottom - 30) return;
    const to = camFor(s); if (to !== null) glide(to);
  }, [props.selected, props.inset, size, plotOf, heightOf, camFor, glide]);

  /* -- Hands ------------------------------------------------------------------------------------------------------------------ */
  const fingers = useRef(new Map<number, { x: number; y: number }>()), hand = useRef({ moved: false, turning: false, x: 0, y: 0, tapAt: 0, tapX: 0, tapY: 0 });
  const placeOf = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const b = over.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const level = (): number => { const c = cam.current!; return heightOf(c.x, c.y); };
  const slide = (c: TownCam, from: { x: number; y: number }, to: { x: number; y: number }): TownCam => { const e = eyeOf(c, sizeRef.current, heightOf), a = groundAt(e, from.x, from.y, level()), b = groundAt(e, to.x, to.y, level()), dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy), k = l > c.dist * 0.5 ? (c.dist * 0.5) / l : 1; return { ...c, x: c.x + dx * k, y: c.y + dy * k }; };
  const zoom = (c: TownCam, x: number, y: number, factor: number): TownCam => { const next = clampCam({ ...c, dist: c.dist / factor }, bounds, sizeRef.current), a = groundAt(eyeOf(c, sizeRef.current, heightOf), x, y, level()), k = 1 - next.dist / c.dist; return { ...next, x: c.x + (a[0] - c.x) * k, y: c.y + (a[1] - c.y) * k }; };
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  useEffect(() => {
    const at = over.current; if (at === null) return undefined;
    const wheel = (e: WheelEvent): void => { e.preventDefault(); if (cam.current === null) return; const p = placeOf(e), d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; move(zoomRef.current(cam.current, p.x, p.y, Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0016)))); };
    at.addEventListener('wheel', wheel, { passive: false });
    return () => at.removeEventListener('wheel', wheel);
  }, [move]);

  const pick = (x: number, y: number): Thing | 'due' | null => {
    const e = eye.current, pic = picture.current, c = cam.current; if (e === null || pic === null || c === null) return null;
    const label = labels.current.find((o) => x >= o.x - 3 && x <= o.x + o.w + 3 && y >= o.y - 3 && y <= o.y + o.h + 3); if (label !== undefined) return label.thing;
    const [gx, gy] = groundAt(e, x, y, level()); let best: TowerId | null = null, least = Infinity;
    const n = land.world.cities.reduce((a, o) => { const d = Math.hypot(o.x - gx, o.y - gy) - o.r; return d < a.d ? { d, n: o.n } : a; }, { d: Infinity, n: -1 }), town = towns.current.get(n.n), city = land.world.cities[n.n];
    /* From afar a city is one thing. */
    if (city !== undefined && (town === undefined || c.dist > SIGNS_TO || bigOf(e, city.x, city.y, city.r) < openAt(e) * 0.8)) return n.d < Math.max(0, (14 * c.dist) / e.k) ? { kind: 'region', id: city.id } : null;
    for (const [k, o] of towns.current) {
      const at = land.world.cities[k]!; if (Math.hypot(at.x - e.ex, at.y - e.ey) - at.r > SIGNS_TO) continue;
      for (const id of o.ids) {
        const p = o.plan.plots[o.plan.at.get(id)!]!, z = heightOf(p.x, p.y), a = project(e, p.x, p.y, z), b = project(e, p.x, p.y, z + pic.high(id)); if (a === null || b === null) continue;
        const r = Math.max(9, (p.w * 0.46 * e.k) / a.far), f = Math.min(1, Math.max(0, (a.y - y) / Math.max(1, a.y - b.y))), off = Math.hypot(x - a.x - (b.x - a.x) * f, y - a.y - (b.y - a.y) * f);
        if (off < r && a.far + off * 0.4 < least) { least = a.far + off * 0.4; best = id; }
      }
    }
    /* A house before the market hides it; a market behind a house is not meant. */
    const q = town?.plan.quarters.find((o) => marketHas(o.market, gx, gy));
    if (q !== undefined) { const o = project(e, q.market.x, q.market.y, heightOf(q.market.x, q.market.y)); if (o !== null && (best === null || o.far < least - 12)) return { kind: 'region', id: q.id }; }
    return best === null ? null : { kind: 'tower', id: best };
  };
  const chosenHere = (x: number, y: number): void => { const thing = pick(x, y); if (thing === 'due') props.onDue(); else props.onSelect(thing); };
  const down = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    e.currentTarget.setPointerCapture(e.pointerId); flight.current = null; picture.current?.skip();
    const p = placeOf(e); fingers.current.set(e.pointerId, p);
    if (fingers.current.size === 1) Object.assign(hand.current, { moved: false, turning: e.button === 2 || e.ctrlKey, x: p.x, y: p.y }); else hand.current.moved = true;
  };
  const moved = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const had = fingers.current.get(e.pointerId), c = cam.current; if (had === undefined || c === null) return;
    const now = placeOf(e), g = hand.current;
    if (fingers.current.size === 1) {
      if (!g.moved && Math.hypot(now.x - g.x, now.y - g.y) < TOUCH) return;
      g.moved = true; move(g.turning ? { ...c, turn: c.turn + (now.x - had.x) * 0.006, lean: c.lean + (now.y - had.y) * 0.004 } : slide(c, had, now));
    } else {
      const o = [...fingers.current].find(([id]) => id !== e.pointerId)![1], l0 = Math.hypot(had.x - o.x, had.y - o.y), l1 = Math.hypot(now.x - o.x, now.y - o.y), m0 = { x: (had.x + o.x) / 2, y: (had.y + o.y) / 2 }, m1 = { x: (now.x + o.x) / 2, y: (now.y + o.y) / 2 };
      let next = slide(c, m0, m1);
      if (l0 > 8 && l1 > 8) { next = zoom(next, m1.x, m1.y, l1 / l0); const a = Math.atan2(now.y - o.y, now.x - o.x) - Math.atan2(had.y - o.y, had.x - o.x); next = { ...next, turn: next.turn - Math.atan2(Math.sin(a), Math.cos(a)) }; }
      move(next);
    }
    fingers.current.set(e.pointerId, now);
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!fingers.current.delete(e.pointerId) || e.type === 'pointercancel') return;
    const g = hand.current; if (g.moved || g.turning || fingers.current.size > 0) return;
    const p = placeOf(e), twice = e.timeStamp - g.tapAt < 350 && Math.hypot(p.x - g.tapX, p.y - g.tapY) < 32;
    Object.assign(g, { tapAt: twice ? 0 : e.timeStamp, tapX: p.x, tapY: p.y });
    if (twice && cam.current !== null) { glide(zoom(cam.current, p.x, p.y, 2)); return; }
    chosenHere(p.x, p.y);
  };
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const c = cam.current; if (c === null || e.altKey || e.metaKey || e.ctrlKey) return;
    const step = c.dist * (e.shiftKey ? 0.3 : 0.1), pan = (a: number, b: number): TownCam => ({ ...c, x: c.x + Math.cos(c.turn) * a + Math.sin(c.turn) * b, y: c.y - Math.sin(c.turn) * a + Math.cos(c.turn) * b });
    const to = e.key === 'ArrowLeft' ? pan(-step, 0) : e.key === 'ArrowRight' ? pan(step, 0) : e.key === 'ArrowUp' ? pan(0, step) : e.key === 'ArrowDown' ? pan(0, -step) : e.key === '+' || e.key === '=' ? { ...c, dist: c.dist / 1.4 } : e.key === '-' ? { ...c, dist: c.dist * 1.4 }
      : e.key === 'q' || e.key === 'Q' ? { ...c, turn: c.turn - 0.2 } : e.key === 'e' || e.key === 'E' ? { ...c, turn: c.turn + 0.2 } : e.key === 'PageUp' ? { ...c, lean: c.lean - 0.1 } : e.key === 'PageDown' ? { ...c, lean: c.lean + 0.1 } : e.key === 'n' || e.key === 'N' ? { ...c, turn: 0, lean: 0 } : e.key === '0' ? whole() : null;
    if (to !== null) { e.preventDefault(); move(to); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (props.selected !== null) props.onSelect(null); else props.onLeave(); }
    if (e.key === 'Enter') { e.preventDefault(); chosenHere((size.w - props.inset.right) / 2, (size.h - props.inset.bottom) / 2); }
  };

  const told = props.selected?.kind === 'tower' ? stateAt(props.selected.id) : undefined;
  const panes = told === undefined ? null : [2, 1, 0].map((k) => told.panes.filter((v) => v === k).length);
  const choose = (thing: Thing): void => { props.onSelect(thing); const to = camFor(thing); if (to !== null) glide(to); };
  return (
    <div className="orb-map" ref={host} data-orb-town="">
      <canvas ref={ground} className="orb-ground" aria-hidden="true" />
      <canvas
        ref={over} className="orb-canvas orb-over" tabIndex={0} role="application" aria-label={`${t('orbisTown.label', { world: props.words(index.world.title) })} ${t('orbisMap.three.keys')}`}
        onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}
      />
      <div className="orb-town-bar">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => props.onLeave()}><Icon name="back" />{t('orbisTown.back')}</button>
        <label className="orb-town-try">
          <span>{t('orbisTown.show')}</span>
          <select value={share === null ? '' : String(share)} onChange={(e) => setShare(e.target.value === '' ? null : Number(e.target.value))}>
            {SHARES.map((s) => <option key={String(s)} value={s === null ? '' : String(s)}>{s === null ? t('orbisTown.asIs') : t('orbisTown.share', { percent: Math.round(s * 100) })}</option>)}
          </select>
        </label>
        <button type="button" className="wk-btn wk-btn-line" aria-pressed={evening} onClick={() => setEvening((v) => !v)}>{t('orbisTown.evening')}</button>
        {props.bar}
      </div>
      {told !== undefined && panes !== null
        ? <p className="orb-standing orb-town-told" role="status"><strong>{stageWord(told.stage, t)}</strong>{told.stage !== 'meadow' && told.stage !== 'land' && <> {t('orbisTown.windows', { bright: panes[0]!, matt: panes[1]!, dark: panes[2]! })}</>}</p>
        : share !== null && <p className="orb-standing orb-town-told" role="status">{t('orbisTown.only')}</p>}
      <ul className="orb-sight" aria-label={t('orbisTown.list')}>
        {inSight.map((thing) => { const s = thing.kind === 'tower' ? stateAt(thing.id) : undefined; return <li key={`${thing.kind}:${thing.id}`}><button type="button" onClick={() => choose(thing)}>{s === undefined ? props.spoken(thing) : `${props.spoken(thing)}, ${stageWord(s.stage, t)}`}</button></li>; })}
      </ul>
      {props.children}
      {turned && <button type="button" className="orb-tool orb-north" aria-label={t('orbisMap.three.north')} title={t('orbisMap.three.north')} onClick={() => { if (cam.current !== null) glide({ ...cam.current, turn: 0, lean: 0 }); }}><Icon name="up" /></button>}
    </div>
  );
});
