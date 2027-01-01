/**
 * ORBIS TOWN — THE VIEW: a region and its neighbours as a town one can move in (trial `orbis-town`; documentation/orbis/TOWN.md). The same handle as the two
 * maps, so that search, tools and panels work as before: a house is a tower, a market is a region. Everything is computed here and now; nothing is kept.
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
import type { TowerLook } from '../../run/session';
import { coloursOf, fontOf, halo, pill, sign } from '../map/draw';
import type { MapHandle, Thing } from '../map/MapCanvas';
import type { MapIndex } from '../map/model';
import { orbisPalette } from '../map/palette';
import { clampCam, eyeOf, farthest, glideAt, groundAt, project, type Eye, type Size, type TownCam } from './camera';
import { makeTown, type Standing, type TownPicture } from './gl/town3';
import { lookOf, pretend, stateOf, type HouseState, type Stage } from './houses';
import { heightAt } from './land';
import { Net, standAt, walksOf, type Walk } from './life';
import { layTown, marketHas, plotCorners } from './plan';
import { factsOf, quartersOf } from './quarters';

export interface TownProps {
  readonly region: RegionId;
  readonly index: MapIndex;
  readonly revision: number;
  readonly look: (id: TowerId) => TowerLook;
  readonly free: (id: TowerId) => number | null;
  readonly group: (id: string) => number | null;
  /** These are looked at now. */
  readonly sight: (ids: readonly TowerId[]) => void;
  readonly part: PartView | null;
  readonly words: (w: Words | undefined) => string;
  readonly light: MapLight;
  readonly selected: Thing | null;
  /** What the chosen tower needs on the way that fits best, and what of it is missing. */
  readonly needs: readonly TowerId[];
  readonly inset: { readonly right: number; readonly bottom: number };
  readonly onSelect: (thing: Thing | null) => void;
  /** Back to the map; with a thing that does not lie in this town. */
  readonly onLeave: (to: Thing | null) => void;
  readonly onLost: () => void;
  readonly spoken: (thing: Thing) => string;
  readonly children?: ReactNode;
}

const TOUCH = 6, WALKS_TO = 950, NAMES_TO = 330;
const SHARES = [null, 0, 0.3, 0.7, 1] as const;
const EVENING = 19.4;
/* How each house stood when it was seen last, for as long as the app is open: so one sees what has been won meanwhile. */
const seen = new Map<TowerId, Stage>();

const stageWord = (s: Stage, t: T): string =>
  t(s === 'meadow' ? 'orbisTown.stage.meadow' : s === 'land' ? 'orbisTown.stage.land' : s === 'begun' ? 'orbisTown.stage.begun' : s === 'won' ? 'orbisTown.stage.won' : s === 'quiet' ? 'orbisTown.stage.quiet' : 'orbisTown.stage.shut');

export const TownView = forwardRef<MapHandle, TownProps>(function TownView(props, ref) {
  const t = useT();
  const host = useRef<HTMLDivElement | null>(null), ground = useRef<HTMLCanvasElement | null>(null), over = useRef<HTMLCanvasElement | null>(null);
  const picture = useRef<TownPicture | null>(null), cam = useRef<TownCam | null>(null), eye = useRef<Eye | null>(null), walks = useRef<readonly Walk[]>([]);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [share, setShare] = useState<number | null>(null);
  const [evening, setEvening] = useState(false);
  const [turned, setTurned] = useState(false);
  const live = useRef(props); live.current = props;
  const sizeRef = useRef(size); sizeRef.current = size;
  const phone = useMemo(() => typeof window !== 'undefined' && (window.innerWidth < 700 || window.matchMedia?.('(pointer: coarse)').matches === true), []);
  const sharpest = Math.min(phone ? 1.5 : 2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const pace = useRef({ dpr: sharpest, slow: 0 });
  const wanted = useRef(0), flight = useRef<{ from: TownCam; to: TownCam; at: number; ms: number } | null>(null), people = useRef(0);

  const { index, region } = props;
  const town = useMemo(() => {
    const quarters = quartersOf(index, region), plan = layTown(quarters), towers = quarters.flatMap((q) => q.towers), most = Math.max(1, ...plan.plots.map((p) => p.far));
    const far = (id: TowerId): number => plan.plots[plan.at.get(id)!]!.far;
    const list = towers.filter((o) => plan.at.has(o.id));
    return { quarters, plan, net: new Net(plan), list, heights: new Map(towers.map((o) => [o.id, o.height])), needs: new Map(towers.map((o) => [o.id, o.needs])), looks: new Map(list.map((o) => [o.id, lookOf(factsOf(index, o.id, far(o.id) / most))])), far };
  }, [index, region]);

  const states = useMemo<ReadonlyMap<TowerId, HouseState>>(() => {
    if (share !== null) return pretend(town.list.map((o) => ({ id: o.id, needs: o.needs, groups: index.world.towers.get(o.id)!.groups.length, far: town.far(o.id), of: index.world.towers.get(o.id)!.region })), share);
    return new Map(town.list.map((o) => { const there = props.part === null || props.part.there(o.id); return [o.id, stateOf(props.look(o.id), there && props.free(o.id) !== null, index.world.towers.get(o.id)!.groups.map((g) => props.group(g)))]; }));
  }, [town, share, props.revision, props.part, index]);
  const statesRef = useRef(states); statesRef.current = states;
  useEffect(() => { live.current.sight(town.list.map((o) => o.id)); }, [town]);

  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => { const timer = window.setInterval(() => setHour(hourOf(new Date())), 5 * 60_000); return () => window.clearInterval(timer); }, []);
  const light: MapLight = evening ? 'day' : props.light, clockHour = evening ? EVENING : hour;
  const colours = useMemo(() => coloursOf(orbisPalette(props.light === 'dark' ? 'dark' : 'light', 13)), [props.light]);

  const heightOf = (x: number, y: number): number => { const l = picture.current?.land(); return l == null ? 0 : Math.max(0, heightAt(l, x, y)); };
  const measured = useRef(new Map<string, number>());

  /* -- Drawing ------------------------------------------------------------------------------------------------------------ */
  const paint = (now: number): void => {
    wanted.current = 0;
    const at = over.current, view = sizeRef.current, pic = picture.current, p = live.current;
    if (at === null || pic === null || cam.current === null || view.w === 0) return;
    if (flight.current !== null) {
      const f = flight.current, k = Math.min(1, (now - f.at) / f.ms);
      cam.current = glideAt(f.from, f.to, k); if (k >= 1) flight.current = null;
    }
    const begun = performance.now(), { plan } = town, c = cam.current, e = eyeOf(c, view, heightOf);
    eye.current = e;
    const alive = motionLevel() === 'full', shown = c.dist < WALKS_TO ? walks.current : [], clock = alive ? Date.now() / 1000 % 86400 : 0;
    const falling = pic.draw(e, alive ? clock % 1000 : 0, shown.map((w) => standAt(w, clock)).map((s) => (alive ? s : { ...s, gone: -1 })), now);

    const ctx = at.getContext('2d'); if (ctx === null) return;
    ctx.setTransform(at.width / view.w, 0, 0, at.height / view.h, 0, 0); ctx.clearRect(0, 0, view.w, view.h); ctx.textBaseline = 'middle';
    const spot = (id: TowerId, high: number): { x: number; y: number; far: number } | null => { const i = plan.at.get(id); if (i === undefined) return null; const q = plan.plots[i]!; return project(e, q.x, q.y, heightOf(q.x, q.y) + high); };
    const taken: { x: number; y: number; w: number; h: number }[] = [{ x: view.w - p.inset.right - 60, y: 0, w: 60, h: 232 }, { x: 0, y: 0, w: Math.min(430, view.w), h: 56 }];
    const room = (x: number, y: number, w: number, h: number): boolean => { const b = { x: x - w / 2, y: y - h / 2, w, h }; if (b.x < 4 || b.y < 4 || b.x + w > view.w - 4 || b.y + h > view.h - 4 || taken.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h)) return false; taken.push(b); return true; };
    const wide = (text: string, font: 'tower' | 'region'): number => { const k = `${font}|${text}`; let w = measured.current.get(k); if (w === undefined) { ctx.font = fontOf(font); w = ctx.measureText(text).width; measured.current.set(k, w); } return w; };

    /* The needs of the one chosen house: lights that lead to it. */
    const chosen = p.selected?.kind === 'tower' && plan.at.has(p.selected.id) ? p.selected.id : null;
    const ring = (id: TowerId, colour: string, thick: number): void => {
      const q = plan.plots[plan.at.get(id)!]!, points = plotCorners(q).flatMap(([x, y], i, all) => { const [u, v] = all[(i + 1) % 4]!; return [0, 0.5].map((k) => project(e, x + (u - x) * k, y + (v - y) * k, heightOf(x + (u - x) * k, y + (v - y) * k) + 0.6)); });
      if (points.some((o) => o === null)) return;
      ctx.beginPath(); points.forEach((o, i) => (i === 0 ? ctx.moveTo(o!.x, o!.y) : ctx.lineTo(o!.x, o!.y))); ctx.closePath();
      ctx.strokeStyle = colour; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.3; ctx.lineWidth = thick * 3; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = thick; ctx.stroke();
    };
    if (chosen !== null) {
      for (const n of p.needs) {
        if (!plan.at.has(n)) continue;
        const a = spot(n, pic.high(n) * 0.7), b = spot(chosen, pic.high(chosen) * 0.7 + 3); if (a === null || b === null) continue;
        const st = statesRef.current.get(n)?.stage, good = st === 'won' || st === 'quiet', colour = good ? '#ffd873' : '#ff9d4d', mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - Math.hypot(a.x - b.x, a.y - b.y) * 0.24 - 16;
        ring(n, colour, 2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.strokeStyle = colour; ctx.lineCap = 'round'; ctx.setLineDash(good ? [] : [7, 8]);
        ctx.globalAlpha = 0.28; ctx.lineWidth = 9; ctx.stroke(); ctx.globalAlpha = 0.95; ctx.lineWidth = 2.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]);
        const name = p.words(index.world.towers.get(n)?.title), w = wide(name, 'tower'), y = a.y - 20; if (room(a.x, y, w + 16, 22)) { pill(ctx, a.x - w / 2 - 8, y - 11, w + 16, 22, colours); ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, a.x, y, colours.ink, colours); }
      }
      ring(chosen, '#ffffff', 3);
      const o = spot(chosen, pic.high(chosen) + 9); if (o !== null) { const name = p.words(index.world.towers.get(chosen)?.title), w = wide(name, 'tower'); room(o.x, o.y, w + 20, 26); pill(ctx, o.x - w / 2 - 10, o.y - 13, w + 20, 26, colours); ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, o.x, o.y, colours.ink, colours); }
    }
    /* The markets carry the names of their quarters. */
    plan.quarters.forEach((q) => {
      const o = project(e, q.market.x, q.market.y, heightOf(q.market.x, q.market.y) + 24); if (o === null) return;
      const name = p.words(index.world.regions.get(q.id)?.title), w = wide(name, 'region');
      for (const dy of [0, -22, 22]) if (room(o.x, o.y + dy, w + 18, 26)) { pill(ctx, o.x - w / 2 - 9, o.y + dy - 13, w + 18, 26, colours); ctx.textAlign = 'center'; ctx.font = fontOf('region'); halo(ctx, name, o.x, o.y + dy, colours.ink, colours); break; }
    });
    const near = town.list.map((h) => ({ id: h.id, o: spot(h.id, pic.high(h.id) + (statesRef.current.get(h.id)?.stage === 'land' ? 3 : 7)), s: statesRef.current.get(h.id)! })).filter((h) => h.o !== null && h.o.x > 0 && h.o.y > 0 && h.o.x < view.w && h.o.y < view.h).sort((a, b) => a.o!.far - b.o!.far);
    /* What asks for somebody, by shape and not only by colour. */
    for (const { id, o, s } of near) {
      if (id === chosen || s.stage === 'won' || s.stage === 'meadow' || s.stage === 'begun') continue;
      const r = Math.max(4, Math.min(8, 3400 / o!.far)); if (!room(o!.x, o!.y, r * 2, r * 2)) continue;
      if (s.stage === 'land') { ctx.beginPath(); ctx.moveTo(o!.x, o!.y - r * 1.25); ctx.lineTo(o!.x + r * 1.1, o!.y); ctx.lineTo(o!.x, o!.y + r * 1.25); ctx.lineTo(o!.x - r * 1.1, o!.y); ctx.closePath(); ctx.fillStyle = '#ffc23a'; ctx.strokeStyle = '#4a3212'; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke(); }
      else sign(ctx, s.stage === 'shut' ? 'fallen' : p.look(id).care === 2 && share === null ? 'warn' : 'due', o!.x, o!.y, r, colours);
    }
    if (c.dist < NAMES_TO) for (const { id, o } of near.filter((h) => h.o!.far < c.dist * 1.25).slice(0, 14)) { if (id === chosen || (chosen !== null && p.needs.includes(id))) continue; const name = p.words(index.world.towers.get(id)?.title), w = wide(name, 'tower'); if (w < 260 && room(o!.x, o!.y - 12, w + 8, 20)) { ctx.textAlign = 'center'; ctx.font = fontOf('tower'); halo(ctx, name, o!.x, o!.y - 12, colours.ink, colours); } }

    const counts = pic.counts();
    Object.assign(at.dataset, { ms: (performance.now() - begun).toFixed(1), calls: String(counts.calls), triangles: String(counts.triangles), dpr: String(pace.current.dpr), houses: String(town.list.length), walks: String(shown.length), dist: String(Math.round(c.dist)) });
    people.current = shown.length;
    if (flight.current !== null || falling) again();
  };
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

  const bounds = useMemo(() => ({ x: town.plan.x, y: town.plan.y, r: town.plan.r }), [town]);
  const move = useCallback((next: TownCam): void => { flight.current = null; cam.current = clampCam(next, bounds, sizeRef.current); setTurned(Math.abs(Math.sin(cam.current.turn / 2)) > 0.02 || Math.abs(cam.current.lean) > 0.02); draw(); }, [bounds, draw]);
  const glide = useCallback((next: TownCam): void => {
    const to = clampCam(next, bounds, sizeRef.current), from = cam.current;
    if (from === null || motionLevel() !== 'full') { move(to); return; }
    flight.current = { from, to, at: performance.now(), ms: Math.min(900, 700 + Math.abs(Math.log(to.dist / from.dist)) * 120) };
    setTurned(Math.abs(Math.sin(to.turn / 2)) > 0.02 || Math.abs(to.lean) > 0.02); draw();
  }, [bounds, draw, move]);
  /* What the panel covers is not the middle. */
  const aside = useCallback((c: TownCam): TownCam => { const { inset } = live.current, v = sizeRef.current, per = (c.dist * 0.62) / Math.max(1, v.h), dx = (inset.right / 2) * per, dy = -(inset.bottom / 2) * per * 1.2; return { ...c, x: c.x + Math.cos(c.turn) * dx + Math.sin(c.turn) * dy, y: c.y - Math.sin(c.turn) * dx + Math.cos(c.turn) * dy }; }, []);
  const camFor = useCallback((thing: Thing): TownCam | null => {
    const c = cam.current, turn = c?.turn ?? 0, lean = c?.lean ?? 0;
    if (thing.kind === 'region') { const q = town.plan.quarters.find((o) => o.id === thing.id); return q === undefined ? null : aside({ x: q.market.x, y: q.market.y, dist: Math.max(300, q.r * 2.1), turn, lean }); }
    const i = town.plan.at.get(thing.id); if (i === undefined) return null;
    const p = town.plan.plots[i]!; return aside({ x: p.x, y: p.y, dist: Math.min(290, Math.max(170, c?.dist ?? 290)), turn, lean: Math.max(lean, 0.28) });
  }, [town, aside]);
  const whole = useCallback((): TownCam => aside({ x: bounds.x, y: bounds.y, dist: Math.min(farthest(bounds, sizeRef.current), ((bounds.r + 20) * 2.75) / Math.min(1, (sizeRef.current.w - live.current.inset.right) / Math.max(1, sizeRef.current.h) * 0.95)), turn: 0, lean: 0 }), [bounds, aside]);

  useImperativeHandle(ref, () => ({
    go: (thing) => { const to = camFor(thing); if (to === null) live.current.onLeave(thing); else glide(to); },
    whole: () => glide(whole()),
    zoom: (factor) => { const c = cam.current; if (c !== null) glide({ ...c, dist: c.dist / factor }); },
    focus: () => over.current?.focus({ preventScroll: true })
  }), [camFor, glide, whole]);

  /* -- What the picture is made of ------------------------------------------------------------------------------------------ */
  useEffect(() => {
    const at = host.current; if (at === null) return undefined;
    const take = (): void => setSize((had) => (had.w === at.clientWidth && had.h === at.clientHeight ? had : { w: at.clientWidth, h: at.clientHeight }));
    take(); const watch = new ResizeObserver(take); watch.observe(at);
    return () => { watch.disconnect(); window.cancelAnimationFrame(wanted.current); wanted.current = 0; };
  }, []);
  const lightRef = useRef<readonly [MapLight, number]>([light, clockHour]); lightRef.current = [light, clockHour];
  useEffect(() => {
    const made = ground.current === null ? null : makeTown(ground.current, () => live.current.onLost(), phone);
    if (made === null) { live.current.onLost(); return undefined; }
    picture.current = made;
    made.light(...lightRef.current);
    return () => { picture.current = null; made.dispose(); };
  }, [phone]);
  useEffect(() => { picture.current?.town(town.plan, town.heights); cam.current = null; }, [town, phone]);
  useEffect(() => {
    const pic = picture.current; if (pic === null) return;
    const list: Standing[] = town.list.map((h) => ({ plot: town.plan.at.get(h.id)!, id: h.id, look: town.looks.get(h.id)!, state: states.get(h.id)! })), done = new Set<TowerId>();
    for (const h of list) { const had = seen.get(h.id); if (had !== undefined && had !== 'won' && had !== 'quiet' && had !== 'shut' && h.state.stage === 'won' && motionLevel() === 'full') done.add(h.id); seen.set(h.id, h.state.stage); }
    pic.stand(list, done);
    walks.current = walksOf(town.plan, town.net, { homes: new Set(list.filter((h) => h.state.stage === 'won').map((h) => h.id)), needs: (id) => town.needs.get(id) ?? [], most: phone ? 26 : 72 });
    draw();
  }, [town, states, phone, draw]);
  useEffect(() => { picture.current?.light(light, clockHour); draw(); }, [light, clockHour, draw]);
  useEffect(() => {
    const at = over.current; if (at === null || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); at.width = Math.round(size.w * dpr); at.height = Math.round(size.h * dpr);
    picture.current?.size(size.w, size.h, pace.current.dpr);
    const thing = live.current.selected;
    cam.current = cam.current === null ? clampCam((thing?.kind === 'tower' ? camFor(thing) : null) ?? whole(), bounds, size) : clampCam(cam.current, bounds, size);
    draw();
  }, [size, bounds, camFor, whole, draw, town]);
  useEffect(() => { draw(); }, [draw, props.selected, props.needs, props.inset, props.words, colours, states]);
  /* A chosen house the panel would cover comes into sight. */
  useEffect(() => {
    const s = props.selected, e = eye.current; if (s?.kind !== 'tower' || e === null || flight.current !== null) return;
    const i = town.plan.at.get(s.id); if (i === undefined) return;
    const p = town.plan.plots[i]!, o = project(e, p.x, p.y, heightOf(p.x, p.y) + 10);
    if (o !== null && o.x > 30 && o.x < size.w - props.inset.right - 30 && o.y > 70 && o.y < size.h - props.inset.bottom - 30) return;
    const to = camFor(s); if (to !== null) glide(to);
  }, [props.selected, props.inset, size, town, camFor, glide]);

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

  const pick = (x: number, y: number): Thing | null => {
    const e = eye.current, pic = picture.current; if (e === null || pic === null) return null;
    let best: TowerId | null = null, least = Infinity;
    for (const h of town.list) {
      const p = town.plan.plots[town.plan.at.get(h.id)!]!, z = heightOf(p.x, p.y), a = project(e, p.x, p.y, z), b = project(e, p.x, p.y, z + pic.high(h.id)); if (a === null || b === null) continue;
      const r = Math.max(9, (p.w * 0.46 * e.k) / a.far), k = Math.min(1, Math.max(0, (a.y - y) / Math.max(1, a.y - b.y))), off = Math.hypot(x - a.x - (b.x - a.x) * k, y - a.y - (b.y - a.y) * k);
      if (off < r && a.far + off * 0.4 < least) { least = a.far + off * 0.4; best = h.id; }
    }
    /* A house before the market hides it; a market behind a house is not meant. */
    const [gx, gy] = groundAt(e, x, y, level()), q = town.plan.quarters.find((o) => marketHas(o.market, gx, gy));
    if (q !== undefined) { const o = project(e, q.market.x, q.market.y, heightOf(q.market.x, q.market.y)); if (o !== null && (best === null || o.far < least - 12)) return { kind: 'region', id: q.id }; }
    return best === null ? null : { kind: 'tower', id: best };
  };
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
    live.current.onSelect(pick(p.x, p.y));
  };
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const c = cam.current; if (c === null || e.altKey || e.metaKey || e.ctrlKey) return;
    const step = c.dist * (e.shiftKey ? 0.3 : 0.1), pan = (a: number, b: number): TownCam => ({ ...c, x: c.x + Math.cos(c.turn) * a + Math.sin(c.turn) * b, y: c.y - Math.sin(c.turn) * a + Math.cos(c.turn) * b });
    const to = e.key === 'ArrowLeft' ? pan(-step, 0) : e.key === 'ArrowRight' ? pan(step, 0) : e.key === 'ArrowUp' ? pan(0, step) : e.key === 'ArrowDown' ? pan(0, -step) : e.key === '+' || e.key === '=' ? { ...c, dist: c.dist / 1.4 } : e.key === '-' ? { ...c, dist: c.dist * 1.4 }
      : e.key === 'q' || e.key === 'Q' ? { ...c, turn: c.turn - 0.2 } : e.key === 'e' || e.key === 'E' ? { ...c, turn: c.turn + 0.2 } : e.key === 'PageUp' ? { ...c, lean: c.lean - 0.1 } : e.key === 'PageDown' ? { ...c, lean: c.lean + 0.1 } : e.key === 'n' || e.key === 'N' ? { ...c, turn: 0, lean: 0 } : e.key === '0' ? whole() : null;
    if (to !== null) { e.preventDefault(); move(to); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (props.selected !== null) props.onSelect(null); else props.onLeave(null); }
    if (e.key === 'Enter') { e.preventDefault(); const thing = pick((size.w - props.inset.right) / 2, (size.h - props.inset.bottom) / 2); if (thing !== null) props.onSelect(thing); }
  };

  const told = props.selected?.kind === 'tower' ? states.get(props.selected.id) : undefined;
  const panes = told === undefined ? null : [2, 1, 0].map((k) => told.panes.filter((v) => v === k).length);
  const choose = (thing: Thing): void => { props.onSelect(thing); const to = camFor(thing); if (to !== null) glide(to); };
  return (
    <div className="orb-map" ref={host} data-orb-town="">
      <canvas ref={ground} className="orb-ground" aria-hidden="true" />
      <canvas
        ref={over} className="orb-canvas orb-over" tabIndex={0} role="application" aria-label={`${t('orbisTown.label', { region: props.words(index.world.regions.get(region)?.title) })} ${t('orbisMap.three.keys')}`}
        onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}
      />
      <div className="orb-town-bar">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => props.onLeave(null)}><Icon name="back" />{t('orbisTown.back')}</button>
        <label className="orb-town-try">
          <span>{t('orbisTown.show')}</span>
          <select value={share === null ? '' : String(share)} onChange={(e) => setShare(e.target.value === '' ? null : Number(e.target.value))}>
            {SHARES.map((s) => <option key={String(s)} value={s === null ? '' : String(s)}>{s === null ? t('orbisTown.asIs') : t('orbisTown.share', { percent: Math.round(s * 100) })}</option>)}
          </select>
        </label>
        <button type="button" className="wk-btn wk-btn-line" aria-pressed={evening} onClick={() => setEvening((v) => !v)}>{t('orbisTown.evening')}</button>
      </div>
      {told !== undefined && panes !== null
        ? <p className="orb-standing orb-town-told" role="status"><strong>{stageWord(told.stage, t)}</strong>{told.stage !== 'meadow' && told.stage !== 'land' && <> {t('orbisTown.windows', { bright: panes[0]!, matt: panes[1]!, dark: panes[2]! })}</>}</p>
        : share !== null && <p className="orb-standing orb-town-told" role="status">{t('orbisTown.only')}</p>}
      <ul className="orb-sight" aria-label={t('orbisTown.list')}>
        {town.plan.quarters.map((q) => <li key={q.id}><button type="button" onClick={() => choose({ kind: 'region', id: q.id })}>{props.spoken({ kind: 'region', id: q.id })}</button></li>)}
        {town.list.slice(0, 120).map((h) => <li key={h.id}><button type="button" onClick={() => choose({ kind: 'tower', id: h.id })}>{`${props.spoken({ kind: 'tower', id: h.id })}, ${stageWord(states.get(h.id)!.stage, t)}`}</button></li>)}
      </ul>
      {props.children}
      {turned && <button type="button" className="orb-tool orb-north" aria-label={t('orbisMap.three.north')} title={t('orbisMap.three.north')} onClick={() => { if (cam.current !== null) glide({ ...cam.current, turn: 0, lean: 0 }); }}><Icon name="up" /></button>}
    </div>
  );
});
