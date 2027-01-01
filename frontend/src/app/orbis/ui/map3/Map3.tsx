/**
 * ORBIS 3D — THE WORLD TO MOVE IN: the same props and the same handle as the flat map (`map/MapCanvas.tsx`), so that `MapScreen` shows either. A picture of
 * three.js below, names and hands on a canvas above it. Drawn only when something changed. The one flight is the glide of rule W1; names come and go by
 * their opacity alone; with reduced motion everything is simply there.
 *
 * Move: drag, arrows. Nearer and further: wheel, pinch, + and −, a second tap. Turn and tilt: right button, two fingers, Q and E, Page up and down.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';

import { hourOf } from '../../../cogita/worldmap/wmDaylight';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { motionLevel } from '../../../ui/motion';
import type { TowerId } from '../../core/types';
import type { RegionLook } from '../../run/session';
import type { Cam, Size } from '../map/camera';
import { careRow, coloursOf, fontOf, halo, pill } from '../map/draw';
import { FONT, GAP, type Font, type Rect } from '../map/frame';
import type { MapHandle, MapProps, Thing } from '../map/MapCanvas';
import { onLand, regionBox, type MapRegion } from '../map/model';
import { orbisPalette } from '../map/palette';
import { centred3, clamp3, dragTo, eyeOf, fit3, glideAt3, glideMs3, groundAt, project, turnBy, zoomAt3, type Cam3, type Eye } from './camera3';
import { NAMES_AT, pathAt, RADIUS, sceneOf, type Scene } from './levels';
import { namesOf, type Before, type Block } from './names3';
import { makePicture, standing, type Picture } from './scene3';

export interface Map3Props extends MapProps {
  /** How well a question group is known; `null`: not loaded yet. */
  readonly group: (id: string) => number | null;
  /** The names of the question groups of a tower, in its order. */
  readonly groupTitles: (id: TowerId) => Promise<readonly string[]>;
  /** This device cannot show it, or no longer. */
  readonly onLost: () => void;
}

const TOUCH = 6, FADE = 170, MOST_BEGIN = 3;
const finest = (): number => Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
const upright = (c: Cam): Cam3 => ({ ...c, turn: (c as Partial<Cam3>).turn ?? 0, lean: (c as Partial<Cam3>).lean ?? 0 });

export const Map3 = forwardRef<MapHandle, Map3Props>(function Map3(props, ref) {
  const t = useT();
  const host = useRef<HTMLDivElement | null>(null);
  const ground = useRef<HTMLCanvasElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const picture = useRef<Picture | null>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [rested, setRested] = useState<readonly Thing[]>([]);
  const [where, setWhere] = useState<readonly MapRegion[]>([]);
  const [turned, setTurned] = useState(false);
  const cam = useRef<Cam3 | null>(null);
  const shown = useRef<{ readonly eye: Eye; readonly scene: Scene; readonly blocks: readonly Block[] } | null>(null);
  const focus = useRef<Thing | null>(null);
  const live = useRef(props);
  live.current = props;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const wanted = useRef(0);
  const flying = useRef(0);
  const rest = useRef(0);
  const untouched = useRef(false);
  const before = useRef<Before>(new Map());
  /* How visible each name is now; one that has gone is drawn until it has faded. */
  const fades = useRef(new Map<string, { block: Block; now: number }>());
  const drawnAt = useRef(0);
  const begin = useRef<readonly TowerId[]>([]);
  const titles = useRef(new Map<TowerId, readonly string[] | null>());
  /* Pixels per point of the screen: fewer when the device cannot keep up. */
  const fine = useRef(finest());
  /* What was quick enough while moving; at rest the picture is as fine as the screen. */
  const quick = useRef(finest());
  const pace = useRef({ asked: 0, slow: 0 });

  const measure = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    const known = new Map<string, number>();
    return (text: string, font: Font): number => {
      const key = `${font}|${text}`;
      let w = known.get(key);
      if (w === undefined) {
        if (ctx === null) return text.length * 7;
        ctx.font = fontOf(font);
        w = ctx.measureText(text).width;
        if (known.size > 6000) known.clear();
        known.set(key, w);
      }
      return w;
    };
  }, []);

  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => {
    if (props.light !== 'day') return undefined;
    const timer = window.setInterval(() => setHour(hourOf(new Date())), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [props.light]);
  const palette = useMemo(() => orbisPalette(props.light, hour), [props.light, hour]);
  const colours = useMemo(() => coloursOf(palette), [palette]);
  const coloursRef = useRef(colours);
  coloursRef.current = colours;

  /* What is asked of the learner's values is the same until they change. */
  const sums = useRef(new Map<string, RegionLook>());
  const frees = useRef(new Map<TowerId, number | null>());
  const keptFor = useRef<readonly unknown[]>([]);

  /** Where to begin: what is marked stays marked while it is in sight. */
  const beginIn = (scene: Scene): readonly TowerId[] => {
    const p = live.current, view = sizeRef.current;
    const free = (id: TowerId): number | null => { let f = frees.current.get(id); if (f === undefined) { f = p.free(id); frees.current.set(id, f); } return f; };
    const near = scene.towers.filter((o) => GAP * o.s > 26 && o.sx > 0 && o.sx < view.w && o.sy > 0 && o.sy < view.h);
    if (near.length === 0 || near.length > 400) return [];
    const open = near.flatMap((o) => {
      const id = p.index.ids[o.i]!;
      if (p.look(id).level !== 0 || p.part?.mark(id)?.waits === true) return [];
      const on = free(id);
      return on === null ? [] : [{ id, on, region: p.index.world.towers.get(id)!.region, had: begin.current.includes(id), far: (o.sx - view.w / 2) ** 2 + (o.sy - view.h / 2) ** 2 }];
    }).sort((a, b) => Number(b.had) - Number(a.had) || a.on - b.on || a.far - b.far);
    const regions = new Set<string>();
    const first = open.filter((o) => { if (regions.has(o.region)) return false; regions.add(o.region); return true; });
    return [...new Set([...first, ...open].map((o) => o.id))].slice(0, MOST_BEGIN);
  };

  const paint = useCallback((): void => {
    wanted.current = 0;
    const at = canvas.current, view = sizeRef.current, p = live.current, pic = picture.current;
    if (at === null || pic === null || cam.current === null || view.w === 0) return;
    const ctx = at.getContext('2d');
    if (ctx === null) return;
    if (keptFor.current[0] !== p.revision || keptFor.current[1] !== p.index || keptFor.current[2] !== p.part) { sums.current.clear(); frees.current.clear(); keptFor.current = [p.revision, p.index, p.part]; }
    const started = performance.now();
    const eye = eyeOf(cam.current, view);
    const scene = sceneOf(p.index, eye, p.part ?? null);
    begin.current = beginIn(scene);
    pic.draw(eye, scene, { index: p.index, look: p.look, group: p.group, part: p.part ?? null, marks: { selected: p.selected, focus: focus.current, needs: p.needs, others: p.others, above: p.above, begin: begin.current } });

    const keep: Rect[] = [{ x: view.w - p.inset.right - 60, y: 0, w: 60, h: 232 }, { x: 0, y: 0, w: Math.min(380, view.w * 0.62), h: 30 }];
    if (p.inset.right > 0) keep.push({ x: view.w - p.inset.right, y: 0, w: p.inset.right, h: view.h });
    if (p.inset.bottom > 0) keep.push({ x: 0, y: view.h - p.inset.bottom, w: view.w, h: p.inset.bottom });
    const blocks = namesOf(p.index, eye, scene, {
      region: (id) => { let s = sums.current.get(id); if (s === undefined) { s = p.region(id); sums.current.set(id, s); } return s; },
      look: p.look, group: p.group, words: p.words, short: p.short, measure, keep, part: p.part ?? null, selected: p.selected, begin: begin.current, beginWords: p.beginWords,
      groupTitles: (id) => {
        const had = titles.current.get(id);
        if (had !== undefined) return had;
        titles.current.set(id, null);
        void p.groupTitles(id).then((list) => { titles.current.set(id, list); drawRef.current(); }, () => undefined);
        return null;
      }
    }, before.current);
    shown.current = { eye, scene, blocks };

    /* Names come and go by their opacity. */
    const c = coloursRef.current;
    const step = motionLevel() === 'full' && drawnAt.current > 0 ? Math.min(1, Math.max(0.02, (started - drawnAt.current) / FADE)) : 1;
    const all = fades.current;
    const here = new Set(blocks.map((b) => b.key));
    for (const b of blocks) { const had = all.get(b.key); all.set(b.key, { block: b, now: had?.now ?? 0 }); }
    let fading = false;
    ctx.setTransform(at.width / view.w, 0, 0, at.height / view.h, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.textBaseline = 'middle';
    for (const [key, f] of all) {
      const to = here.has(key) ? 1 : 0;
      /* One that goes leaves at once what stands in its place: two names never lie on each other. */
      const over = to === 0 && blocks.some((b) => b.box.x < f.block.box.x + f.block.box.w && f.block.box.x < b.box.x + b.box.w && b.box.y < f.block.box.y + f.block.box.h && f.block.box.y < b.box.y + b.box.h);
      f.now = over ? 0 : to > f.now ? Math.min(to, f.now + step) : Math.max(to, f.now - step);
      if (f.now !== to) fading = true;
      if (f.now <= 0 && to === 0) { all.delete(key); continue; }
      ctx.globalAlpha = f.now;
      const b = f.block;
      if (b.kind === 'begin' || b.kind === 'need') { pill(ctx, b.box.x, b.box.y, b.box.w, b.box.h, c); ctx.strokeStyle = b.kind === 'begin' ? c.begin : c.accent; ctx.lineWidth = b.kind === 'begin' ? 2 : 1.5; ctx.stroke(); }
      let y = b.y + (b.kind === 'begin' || b.kind === 'need' ? b.box.h / 2 - FONT.tower.size * 0.65 : 1);
      for (const line of b.lines) {
        const high = FONT[line.font].size * 1.3;
        ctx.textAlign = 'center'; ctx.font = fontOf(line.font);
        halo(ctx, line.text, b.x, y + high / 2, line.quiet ? c.soft : c.ink, c);
        y += high;
      }
      if (b.care !== null) careRow(ctx, b.x, y + 11, b.care, c, (s) => measure(s, 'count'), p.short);
    }
    ctx.globalAlpha = 1;
    drawnAt.current = fading ? started : 0;
    if ((fading || pic.late()) && flying.current === 0) { if (wanted.current === 0) wanted.current = window.requestAnimationFrame(() => paintRef.current()); }

    /* For measuring in a browser (`scripts/orbis-map3-look.mjs`). */
    const counts = pic.counts();
    at.dataset.ms = (performance.now() - started).toFixed(1);
    at.dataset.tier = scene.spacing >= NAMES_AT ? 'names' : scene.towers.length > 0 ? 'discs' : 'land';
    at.dataset.towers = String(scene.towers.length);
    at.dataset.lands = String(scene.lands.length);
    at.dataset.names = String(blocks.length);
    at.dataset.calls = String(counts.calls);
    at.dataset.triangles = String(counts.triangles);
    at.dataset.dpr = String(fine.current);
  }, [measure]);
  const paintRef = useRef(paint);
  paintRef.current = paint;

  const sharp = useCallback((dpr: number): void => {
    if (fine.current === dpr) return;
    fine.current = dpr;
    picture.current?.size(sizeRef.current, dpr);
  }, []);
  /** So long a picture took while moving (from asking for it). Several slow ones in a row, and the next ones are coarser. */
  const felt = useCallback((took: number): void => {
    const p = pace.current;
    if (took > 400) return;
    p.slow = took > 34 ? p.slow + 1 : 0;
    if (p.slow >= 4 && quick.current > 0.75) { quick.current = Math.max(0.75, quick.current * 0.75); p.slow = -6; }
    sharp(quick.current);
  }, [sharp]);

  const draw = useCallback(() => {
    if (wanted.current !== 0) return;
    const asked = performance.now();
    wanted.current = window.requestAnimationFrame(() => { const moving = pace.current.asked > 0; if (moving) felt(performance.now() - asked); paintRef.current(); });
  }, [felt]);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const settle = useCallback(() => {
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      const c = cam.current, s = shown.current, view = sizeRef.current, p = live.current;
      if (c === null || s === null) return;
      pace.current.asked = 0;
      if (fine.current !== finest()) { sharp(finest()); drawRef.current(); }
      const near = s.scene.towers.filter((o) => o.sx >= 0 && o.sx <= view.w && o.sy >= 0 && o.sy <= view.h);
      p.onRest(c, near.map((o) => p.index.ids[o.i]!));
      const regions: Thing[] = s.blocks.filter((b) => b.kind === 'region').map((b) => b.thing!);
      const towers = near.filter((o) => GAP * o.s > 22).map((o) => ({ id: p.index.ids[o.i]!, far: (o.sx - view.w / 2) ** 2 + (o.sy - view.h / 2) ** 2 })).sort((a, b) => a.far - b.far).slice(0, 40);
      setRested([...regions, ...towers.map((o) => ({ kind: 'tower' as const, id: o.id }))]);
      const [wx, wy] = groundAt(s.eye, (view.w - p.inset.right) / 2, (view.h - p.inset.bottom) / 2);
      const path = pathAt(s.scene, wx, wy);
      setWhere((had) => (had.length === path.length && had.every((r, k) => r === path[k]) ? had : path));
      setTurned(Math.abs(c.turn) > 0.02 || Math.abs(c.lean) > 0.02);
    }, 220);
  }, [sharp]);

  const move = useCallback((next: Cam3) => { untouched.current = false; cam.current = next; pace.current.asked = 1; draw(); settle(); }, [draw, settle]);
  const stop = useCallback(() => { if (flying.current !== 0) { window.cancelAnimationFrame(flying.current); flying.current = 0; settle(); } }, [settle]);

  const glide = useCallback((to: Cam3) => {
    stop();
    const view = sizeRef.current, from = cam.current;
    untouched.current = false;
    const target = clamp3(to, live.current.index.bounds, view);
    if (from === null || motionLevel() !== 'full') { move(target); return; }
    const ms = glideMs3(from, target, view);
    let begun = 0; let last = 0;
    const step = (now: number): void => {
      begun ||= now;
      if (last > 0) felt(now - last);
      last = now;
      const k = Math.min(1, (now - begun) / ms);
      cam.current = glideAt3(from, target, k);
      flying.current = k < 1 ? window.requestAnimationFrame(step) : 0;
      paintRef.current();
      if (k >= 1) settle();
    };
    flying.current = window.requestAnimationFrame(step);
  }, [felt, move, settle, stop]);

  const camFor = useCallback((thing: Thing): Cam3 | null => {
    const p = live.current, view = sizeRef.current;
    const turn = cam.current?.turn ?? 0, lean = cam.current?.lean ?? 0;
    if (thing.kind === 'region') {
      const region = p.index.regions.get(thing.id);
      return region === undefined ? null : { ...fit3(regionBox(region), view, p.inset, turn), lean };
    }
    const i = p.index.at.get(thing.id);
    if (i === undefined) return null;
    return centred3(p.index.xs[i]!, p.index.ys[i]!, Math.max(1.05, cam.current?.s ?? 0), view, p.inset, turn, lean);
  }, []);

  const wholeWorld = useCallback((): Cam3 => fit3(live.current.index.bounds, sizeRef.current, live.current.inset), []);

  useImperativeHandle(ref, () => ({
    go: (thing) => { const to = camFor(thing); if (to !== null) glide(to); },
    whole: () => glide(wholeWorld()),
    zoom: (factor) => { stop(); const v = sizeRef.current; if (cam.current !== null) glide(zoomAt3(cam.current, v, (v.w - live.current.inset.right) / 2, (v.h - live.current.inset.bottom) / 2, factor, live.current.index.bounds)); },
    focus: () => canvas.current?.focus({ preventScroll: true })
  }), [camFor, glide, stop, wholeWorld]);

  useEffect(() => {
    const at = host.current;
    if (at === null) return undefined;
    const take = (): void => setSize((had) => (had.w === at.clientWidth && had.h === at.clientHeight ? had : { w: at.clientWidth, h: at.clientHeight }));
    take();
    const watch = new ResizeObserver(take);
    watch.observe(at);
    return () => { watch.disconnect(); window.cancelAnimationFrame(wanted.current); window.cancelAnimationFrame(flying.current); window.clearTimeout(rest.current); wanted.current = 0; flying.current = 0; };
  }, []);

  useEffect(() => {
    const made = ground.current === null ? null : makePicture(ground.current, () => live.current.onLost());
    if (made === null) { live.current.onLost(); return undefined; }
    picture.current = made;
    return () => { picture.current = null; made.dispose(); };
  }, []);

  useEffect(() => { picture.current?.paint(palette, colours); draw(); }, [palette, colours, draw]);

  useEffect(() => {
    const at = canvas.current;
    if (at === null || picture.current === null || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    at.width = Math.round(size.w * dpr);
    at.height = Math.round(size.h * dpr);
    picture.current.size(size, fine.current);
    const p = live.current;
    if (cam.current === null || untouched.current) {
      const to = p.start.thing === undefined ? null : camFor(p.start.thing);
      untouched.current = to === null && p.start.cam === undefined;
      cam.current = clamp3(to ?? (p.start.cam === undefined ? wholeWorld() : upright(p.start.cam)), p.index.bounds, size);
    } else cam.current = clamp3(cam.current, p.index.bounds, size);
    paintRef.current();
    settle();
  }, [size, camFor, settle, wholeWorld]);

  /* A chosen thing that the panel would cover comes into sight. */
  useEffect(() => {
    const c = cam.current, thing = props.selected;
    if (c === null || thing === null || flying.current !== 0) return;
    const region = thing.kind === 'region' ? props.index.regions.get(thing.id) : undefined;
    const i = thing.kind === 'tower' ? props.index.at.get(thing.id) : undefined;
    if (region === undefined && i === undefined) return;
    const x = region?.x ?? props.index.xs[i!]!, y = region?.y ?? props.index.ys[i!]!;
    const at = project(eyeOf(c, size), x, y);
    const free = { w: size.w - props.inset.right, h: size.h - props.inset.bottom };
    if (at !== null && at.x > 24 && at.x < free.w - 24 && at.y > 60 && at.y < free.h - 24) return;
    glide(centred3(x, y, c.s, size, props.inset, c.turn, c.lean));
  }, [props.selected, props.inset, props.index, size, glide]);

  useEffect(() => { titles.current.clear(); }, [props.index, props.words]);
  useEffect(() => { draw(); }, [draw, props.revision, props.part, props.selected, props.needs, props.above, props.others, props.inset.right, props.inset.bottom, props.index, props.words]);

  /* -- Fingers, mouse, wheel --------------------------------------------------------------------------- */

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: false, turning: false, x: 0, y: 0, tapAt: 0, tapX: 0, tapY: 0 });
  const placeOf = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  useEffect(() => {
    const at = canvas.current;
    if (at === null) return undefined;
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      stop();
      if (cam.current === null) return;
      const p = placeOf(e);
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      move(zoomAt3(cam.current, sizeRef.current, p.x, p.y, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0016)), live.current.index.bounds));
    };
    at.addEventListener('wheel', wheel, { passive: false });
    return () => at.removeEventListener('wheel', wheel);
  }, [move, stop]);

  const pick = (x: number, y: number): Thing | null => {
    const s = shown.current, p = live.current;
    if (s === null) return null;
    const within = (b: Block): boolean => x >= b.box.x && x <= b.box.x + b.box.w && y >= b.box.y - 5 && y <= b.box.y + b.box.h + 5;
    const near = s.blocks.find((b) => b.kind !== 'region' && within(b));
    if (near?.thing != null) return near.thing;
    /* The whole pillar can be taken; of two behind each other the nearer one. */
    let best: TowerId | null = null; let least = Infinity;
    for (const o of s.scene.towers) {
      if (GAP * o.s < 15 || o.grow < 0.3) continue;
      const id = p.index.ids[o.i]!;
      const head = project(s.eye, o.x, o.y, o.ground + standing(o, p.index.world.towers.get(id)!.height, p.look(id)));
      if (head === null) continue;
      const r = Math.max(4, RADIUS * o.wide * o.s);
      const reach = Math.max(r * 1.15, Math.min(22, GAP * o.s * 0.5));
      const k = Math.min(1, Math.max(0, (o.sy - y) / Math.max(1, o.sy - head.y)));
      const off = Math.hypot(x - (o.sx + (head.x - o.sx) * k), y - (o.sy + (head.y - o.sy) * k));
      if (off > reach) continue;
      const score = (off <= r * 1.1 ? 0 : 1000 + off) - o.sy * 0.01;
      if (score < least) { least = score; best = id; }
    }
    if (best !== null) return { kind: 'tower', id: best };
    const label = s.blocks.find((b) => b.kind === 'region' && within(b));
    if (label?.thing != null) return label.thing;
    const [wx, wy] = groundAt(s.eye, x, y);
    for (let i = s.scene.lands.length - 1; i >= 0; i -= 1) {
      const l = s.scene.lands[i]!;
      if (l.risen > 0.5 && onLand(l.region, wx, wy)) return { kind: 'region', id: l.region.id };
    }
    return null;
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = placeOf(e);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size === 1) Object.assign(gesture.current, { moved: false, turning: e.button === 2 || e.ctrlKey, x: p.x, y: p.y });
    else gesture.current.moved = true;
  };
  const moved = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const had = fingers.current.get(e.pointerId);
    if (had === undefined || cam.current === null) return;
    const now = placeOf(e);
    const g = gesture.current, world = live.current.index.bounds, view = sizeRef.current;
    if (fingers.current.size === 1) {
      if (!g.moved && Math.hypot(now.x - g.x, now.y - g.y) < TOUCH) return;
      g.moved = true;
      move(g.turning ? turnBy(cam.current, (now.x - had.x) * 0.006, (now.y - had.y) * -0.004, world, view) : dragTo(cam.current, view, [had.x, had.y], [now.x, now.y], world));
    } else {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const long0 = Math.hypot(had.x - other.x, had.y - other.y), long1 = Math.hypot(now.x - other.x, now.y - other.y);
      const mid0 = { x: (had.x + other.x) / 2, y: (had.y + other.y) / 2 }, mid1 = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      let next = dragTo(cam.current, view, [mid0.x, mid0.y], [mid1.x, mid1.y], world);
      if (long0 > 8 && long1 > 8) {
        next = zoomAt3(next, view, mid1.x, mid1.y, long1 / long0, world);
        const twist = Math.atan2(now.y - other.y, now.x - other.x) - Math.atan2(had.y - other.y, had.x - other.x);
        next = turnBy(next, -Math.atan2(Math.sin(twist), Math.cos(twist)), 0, world, view);
      }
      move(next);
    }
    fingers.current.set(e.pointerId, now);
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!fingers.current.delete(e.pointerId) || e.type === 'pointercancel') return;
    const g = gesture.current;
    if (g.moved || g.turning || fingers.current.size > 0) return;
    const p = placeOf(e);
    const twice = e.timeStamp - g.tapAt < 350 && Math.hypot(p.x - g.tapX, p.y - g.tapY) < 32;
    Object.assign(g, { tapAt: twice ? 0 : e.timeStamp, tapX: p.x, tapY: p.y });
    const thing = pick(p.x, p.y);
    focus.current = null;
    if (twice && cam.current !== null) {
      const c = cam.current;
      let to = thing === null ? null : camFor(thing);
      /* A tower taken twice: right up to it, where its question groups stand. */
      if (thing?.kind === 'tower') { const i = live.current.index.at.get(thing.id)!; to = centred3(live.current.index.xs[i]!, live.current.index.ys[i]!, Math.max(2.7, c.s), sizeRef.current, live.current.inset, c.turn, c.lean); }
      /* A tap never leads away. */
      glide(to !== null && to.s > c.s * 1.2 ? to : zoomAt3(c, sizeRef.current, p.x, p.y, 2, live.current.index.bounds));
      return;
    }
    live.current.onSelect(thing);
    draw();
  };

  const key = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const c = cam.current;
    if (c === null || e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.shiftKey ? 240 : 80;
    const view = sizeRef.current, world = live.current.index.bounds;
    const mid: readonly [number, number] = [(view.w - live.current.inset.right) / 2, (view.h - live.current.inset.bottom) / 2];
    const pan = (dx: number, dy: number): Cam3 => dragTo(c, view, mid, [mid[0] + dx, mid[1] + dy], world);
    const to = e.key === 'ArrowLeft' ? pan(step, 0) : e.key === 'ArrowRight' ? pan(-step, 0) : e.key === 'ArrowUp' ? pan(0, step) : e.key === 'ArrowDown' ? pan(0, -step)
      : e.key === '+' || e.key === '=' ? zoomAt3(c, view, mid[0], mid[1], 1.5, world) : e.key === '-' ? zoomAt3(c, view, mid[0], mid[1], 1 / 1.5, world)
      : e.key === 'q' || e.key === 'Q' ? turnBy(c, -0.2, 0, world, view) : e.key === 'e' || e.key === 'E' ? turnBy(c, 0.2, 0, world, view)
      : e.key === 'PageUp' ? turnBy(c, 0, -0.12, world, view) : e.key === 'PageDown' ? turnBy(c, 0, 0.12, world, view)
      : e.key === 'n' || e.key === 'N' ? { ...c, turn: 0, lean: 0 } : e.key === '0' ? wholeWorld() : null;
    if (to !== null) { e.preventDefault(); stop(); move(to); return; }
    if (e.key === 'Escape') { e.preventDefault(); live.current.onSelect(null); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const thing = pick(mid[0], mid[1]);
      if (thing !== null) live.current.onSelect(thing);
    }
  };

  const at = (thing: Thing | null): void => { focus.current = thing; draw(); };
  const north = (): void => { if (cam.current !== null) glide({ ...cam.current, turn: 0, lean: 0 }); };

  return (
    <div className="orb-map" ref={host} data-orb-map3="">
      <canvas ref={ground} className="orb-ground" aria-hidden="true" />
      <canvas
        ref={canvas} className="orb-canvas orb-over" tabIndex={0} role="application" aria-label={`${props.label} ${t('orbisMap.three.keys')}`}
        onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}
      />
      {where.length > 0 && <p className="orb-standing">{where.map((r) => props.words(props.index.world.regions.get(r.id)?.title)).filter((s) => s !== '').join(' › ')}</p>}
      <ul className="orb-sight" aria-label={props.listName}>
        {rested.map((thing) => (
          <li key={`${thing.kind}:${thing.id}`}>
            <button type="button" onFocus={() => at(thing)} onBlur={() => at(null)} onClick={() => { props.onSelect(thing); const to = camFor(thing); if (to !== null) glide(to); }}>{props.spoken(thing)}</button>
          </li>
        ))}
      </ul>
      {props.children}
      {turned && <button type="button" className="orb-tool orb-north" aria-label={t('orbisMap.three.north')} title={t('orbisMap.three.north')} onClick={north}><Icon name="up" /></button>}
    </div>
  );
});
