/**
 * ORBIS MAP — THE CANVAS: pan, wheel and pinch, double tap, keys. Draws only when something changed. The one movement is the
 * glide of rule W1 (to a thing one asked for); a touch stops it where it is, and with reduced motion the map is simply there.
 * No kinetic panning: no motion rule asks for it.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';

import { hourOf, type MapLight } from '../../../cogita/worldmap/wmDaylight';
import type { TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { RegionLook, TowerLook } from '../../run/session';
import type { Words } from '../../content/content';
import { motionLevel } from '../../../ui/motion';
import { clamp, fit, glideAt, glideMs, panBy, toScreen, toWorld, viewBox, zoomAt, type Cam, type Inset, type Size } from './camera';
import { coloursOf, drawMap, fontOf, type Marks } from './draw';
import { orbisPalette } from './palette';
import { DISCS_FROM, GAP, frameOf, type Font, type Frame, type Rect } from './frame';
import { onLand, regionBox, towerNear, towersIn, type MapIndex } from './model';

export interface Thing { readonly kind: 'region' | 'tower'; readonly id: string }

export interface MapProps {
  readonly index: MapIndex;
  /** Counts up when values of the learner changed. */
  readonly revision: number;
  readonly look: (id: TowerId) => TowerLook;
  readonly free: (id: TowerId) => number | null;
  readonly region: (id: string) => RegionLook;
  /** Only a part of the world is chosen. */
  readonly part?: PartView | null;
  /** A small map beside a choice: towers are dots from further off, so that one sees what comes and goes. */
  readonly early?: boolean;
  readonly words: (words: Words | undefined) => string;
  readonly short: (n: number) => string;
  readonly beginWords: string;
  readonly light: MapLight;
  readonly label: string;
  readonly selected: Thing | null;
  readonly needs: readonly TowerId[];
  readonly others: readonly TowerId[];
  readonly above: readonly TowerId[];
  /** What the panel covers. */
  readonly inset: Inset;
  /** Where to start: a camera kept from before, or a thing a link leads to. */
  readonly start: { readonly cam?: Cam; readonly thing?: Thing };
  readonly onSelect: (thing: Thing | null) => void;
  /** The map came to rest: the camera, and the towers in sight. */
  readonly onRest: (cam: Cam, inSight: readonly TowerId[]) => void;
  /** The name of a thing as a screen reader hears it. */
  readonly spoken: (thing: Thing) => string;
  readonly listName: string;
  readonly children?: ReactNode;
}

export interface MapHandle {
  /** Glide to a thing (rule W1). */
  go(thing: Thing): void;
  whole(): void;
  zoom(factor: number): void;
  focus(): void;
}

const TOUCH = 6;

export const MapCanvas = forwardRef<MapHandle, MapProps>(function MapCanvas(props, ref) {
  const host = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [rested, setRested] = useState<{ readonly things: readonly Thing[] }>({ things: [] });
  const cam = useRef<Cam | null>(null);
  const shown = useRef<Frame | null>(null);
  const focus = useRef<Thing | null>(null);
  const live = useRef(props);
  live.current = props;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const wanted = useRef(0);
  const flying = useRef(0);
  const rest = useRef(0);
  /* The first view shows the whole world and keeps doing so while the frame of the app still settles, until one moves the map. */
  const untouched = useRef(false);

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
        if (known.size > 4000) known.clear();
        known.set(key, w);
      }
      return w;
    };
  }, []);

  /* The light of the day moves on; every few minutes is enough. */
  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => {
    if (props.light !== 'day') return undefined;
    const timer = window.setInterval(() => setHour(hourOf(new Date())), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [props.light]);
  const colours = useMemo(() => coloursOf(orbisPalette(props.light, hour)), [props.light, hour]);
  const coloursRef = useRef(colours);
  coloursRef.current = colours;

  /* The sums of a region are the same until the values change. */
  const sums = useRef(new Map<string, RegionLook>());
  const sumsFor = useRef<readonly [number, MapIndex] | null>(null);

  const paint = useCallback(() => {
    wanted.current = 0;
    const at = canvas.current;
    const view = sizeRef.current;
    const p = live.current;
    if (at === null || cam.current === null || view.w === 0) return;
    const ctx = at.getContext('2d');
    if (ctx === null) return;
    if (sumsFor.current?.[0] !== p.revision || sumsFor.current[1] !== p.index) { sums.current.clear(); sumsFor.current = [p.revision, p.index]; }
    const started = performance.now();
    const keep: Rect[] = [{ x: view.w - p.inset.right - 60, y: 0, w: 60, h: 220 }];
    if (p.inset.right > 0) keep.push({ x: view.w - p.inset.right, y: 0, w: p.inset.right, h: view.h });
    if (p.inset.bottom > 0) keep.push({ x: 0, y: view.h - p.inset.bottom, w: view.w, h: p.inset.bottom });
    const frame = frameOf(p.index, cam.current, view, {
      region: (id) => { let s = sums.current.get(id); if (s === undefined) { s = p.region(id); sums.current.set(id, s); } return s; },
      look: p.look, free: p.free, words: p.words, short: p.short, beginWords: p.beginWords, measure, keep, part: p.part, early: p.early
    });
    shown.current = frame;
    drawMap(ctx, {
      index: p.index, frame, cam: cam.current, size: view, colours: coloursRef.current, look: p.look, measure,
      marks: { selected: p.selected, focus: focus.current, needs: p.needs, others: p.others, above: p.above } satisfies Marks,
      dpr: at.width / view.w, short: p.short, part: p.part
    });
    /* For measuring in a browser (`scripts/orbis-map-look.mjs`). */
    at.dataset.ms = (performance.now() - started).toFixed(1);
    at.dataset.tier = frame.tier;
    at.dataset.towers = String(frame.towers.length);
  }, [measure]);

  const draw = useCallback(() => { if (wanted.current === 0) wanted.current = window.requestAnimationFrame(paint); }, [paint]);

  /** What lies in sight, once the map stands still. */
  const settle = useCallback(() => {
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      const c = cam.current;
      const frame = shown.current;
      const view = sizeRef.current;
      const p = live.current;
      if (c === null || frame === null) return;
      const there = (i: number): boolean => p.part == null || p.part.there(p.index.ids[i]!);
      const near = (frame.tier === 'land' ? [] : towersIn(p.index, viewBox(c, view), 3500) ?? []).filter(there);
      p.onRest(c, near.map((i) => p.index.ids[i]!));
      const things: Thing[] = frame.labels.filter((l) => !l.quiet || frame.tier === 'land').map((l) => ({ kind: 'region', id: l.id }));
      if (frame.tier === 'discs' || frame.tier === 'names') {
        const inner = viewBox(c, view);
        const list = (towersIn(p.index, inner, 3500) ?? []).filter(there).map((i) => ({ i, far: (p.index.xs[i]! - c.x) ** 2 + (p.index.ys[i]! - c.y) ** 2 }));
        list.sort((a, b) => a.far - b.far);
        for (const t of list.slice(0, 40)) things.push({ kind: 'tower', id: p.index.ids[t.i]! });
      }
      setRested({ things });
    }, 250);
  }, []);

  const move = useCallback((next: Cam) => { untouched.current = false; cam.current = next; draw(); settle(); }, [draw, settle]);
  const stop = useCallback(() => { if (flying.current !== 0) { window.cancelAnimationFrame(flying.current); flying.current = 0; settle(); } }, [settle]);

  const glide = useCallback((to: Cam) => {
    stop();
    const view = sizeRef.current;
    const from = cam.current;
    untouched.current = false;
    const target = clamp(to, live.current.index.bounds, view);
    if (from === null || motionLevel() !== 'full') { move(target); return; }
    const ms = glideMs(from, target, view);
    let begun = 0;
    const step = (now: number): void => {
      begun ||= now;
      const k = Math.min(1, (now - begun) / ms);
      cam.current = glideAt(from, target, k);
      paint();
      flying.current = k < 1 ? window.requestAnimationFrame(step) : 0;
      if (k >= 1) settle();
    };
    flying.current = window.requestAnimationFrame(step);
  }, [move, paint, settle, stop]);

  const camFor = useCallback((thing: Thing): Cam | null => {
    const p = live.current;
    const view = sizeRef.current;
    if (thing.kind === 'region') {
      const region = p.index.regions.get(thing.id);
      return region === undefined ? null : fit(regionBox(region), view, p.inset);
    }
    const i = p.index.at.get(thing.id);
    if (i === undefined) return null;
    /* Near enough to see the tower as a tower with what is around it. */
    const s = Math.max((DISCS_FROM * 3) / GAP, cam.current?.s ?? 0);
    return { x: p.index.xs[i]! + p.inset.right / 2 / s, y: p.index.ys[i]! + p.inset.bottom / 2 / s, s };
  }, []);

  useImperativeHandle(ref, () => ({
    go: (thing) => { const to = camFor(thing); if (to !== null) glide(to); },
    whole: () => glide(fit(live.current.index.bounds, sizeRef.current, live.current.inset)),
    zoom: (factor) => { stop(); const v = sizeRef.current; if (cam.current !== null) move(zoomAt(cam.current, v, (v.w - live.current.inset.right) / 2, (v.h - live.current.inset.bottom) / 2, factor, live.current.index.bounds)); },
    focus: () => canvas.current?.focus({ preventScroll: true })
  }), [camFor, glide, move, stop]);

  useEffect(() => {
    const at = host.current;
    if (at === null) return undefined;
    const take = (): void => setSize((had) => (had.w === at.clientWidth && had.h === at.clientHeight ? had : { w: at.clientWidth, h: at.clientHeight }));
    take();
    const watch = new ResizeObserver(take);
    watch.observe(at);
    return () => { watch.disconnect(); window.cancelAnimationFrame(wanted.current); window.cancelAnimationFrame(flying.current); window.clearTimeout(rest.current); wanted.current = 0; flying.current = 0; };
  }, []);

  /* The first picture, and a new size. */
  useEffect(() => {
    const at = canvas.current;
    if (at === null || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    at.width = Math.round(size.w * dpr);
    at.height = Math.round(size.h * dpr);
    const p = live.current;
    if (cam.current === null || untouched.current) {
      const to = p.start.thing === undefined ? null : camFor(p.start.thing);
      untouched.current = to === null && p.start.cam === undefined;
      cam.current = clamp(to ?? p.start.cam ?? fit(p.index.bounds, size), p.index.bounds, size);
    } else cam.current = clamp(cam.current, p.index.bounds, size);
    paint();
    settle();
  }, [size, camFor, paint, settle]);

  /* A chosen thing that the panel would cover comes into sight. */
  useEffect(() => {
    const c = cam.current;
    const thing = props.selected;
    if (c === null || thing === null || flying.current !== 0) return;
    const region = thing.kind === 'region' ? props.index.regions.get(thing.id) : undefined;
    const i = thing.kind === 'tower' ? props.index.at.get(thing.id) : undefined;
    if (region === undefined && i === undefined) return;
    const [sx, sy] = toScreen(c, size, region?.x ?? props.index.xs[i!]!, region?.y ?? props.index.ys[i!]!);
    const free = { w: size.w - props.inset.right, h: size.h - props.inset.bottom };
    if (sx > 24 && sx < free.w - 24 && sy > 24 && sy < free.h - 24) return;
    glide({ ...c, x: c.x + (sx - free.w / 2) / c.s, y: c.y + (sy - free.h / 2) / c.s });
  }, [props.selected, props.inset.right, props.inset.bottom, props.index, size, glide]);

  useEffect(() => { draw(); }, [draw, props.revision, props.part, props.selected, props.needs, props.above, props.others, props.inset.right, props.inset.bottom, colours, props.index]);

  /* -- Fingers, mouse, wheel --------------------------------------------------------------------------- */

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: false, x: 0, y: 0, tapAt: 0, tapX: 0, tapY: 0 });
  const where = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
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
      const p = where(e);
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      move(zoomAt(cam.current, sizeRef.current, p.x, p.y, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0016)), live.current.index.bounds));
    };
    at.addEventListener('wheel', wheel, { passive: false });
    return () => at.removeEventListener('wheel', wheel);
  }, [move, stop]);

  const pick = (x: number, y: number): Thing | null => {
    const p = live.current;
    const frame = shown.current;
    const c = cam.current;
    if (frame === null || c === null) return null;
    const [wx, wy] = toWorld(c, sizeRef.current, x, y);
    if (frame.tier !== 'land') {
      const reach = Math.max(22, frame.radius * 1.35);
      let near: string | null = null;
      if (frame.spread === 1) near = towerNear(p.index, wx, wy, reach / c.s, p.part?.there);
      else {
        /* The towers of a small world stand apart from their places: asked on the screen. */
        let far = reach * reach;
        for (const i of frame.towers) {
          const [tx, ty] = frame.on(i);
          const d = (tx - x) ** 2 + (ty - y) ** 2;
          if (d <= far) { far = d; near = p.index.ids[i]!; }
        }
      }
      if (near !== null) return { kind: 'tower', id: near };
    }
    const label = frame.labels.find((l) => x >= l.box.x && x <= l.box.x + l.box.w && y >= l.box.y - 6 && y <= l.box.y + l.box.h + 6);
    if (label !== undefined) return { kind: 'region', id: label.id };
    const mark = frame.marks.find((m) => (m.x - x) ** 2 + (m.y - y) ** 2 < 22 * 22);
    if (mark !== undefined) return { kind: 'region', id: mark.id };
    for (let i = frame.lands.length - 1; i >= 0; i -= 1) if (onLand(frame.lands[i]!, wx, wy)) return { kind: 'region', id: frame.lands[i]!.id };
    return null;
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = where(e);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size === 1) Object.assign(gesture.current, { moved: false, x: p.x, y: p.y });
    else gesture.current.moved = true;
  };
  const moved = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const had = fingers.current.get(e.pointerId);
    if (had === undefined || cam.current === null) return;
    const now = where(e);
    const g = gesture.current;
    const world = live.current.index.bounds;
    const view = sizeRef.current;
    if (fingers.current.size === 1) {
      if (!g.moved && Math.hypot(now.x - g.x, now.y - g.y) < TOUCH) return;
      g.moved = true;
      move(panBy(cam.current, now.x - had.x, now.y - had.y, world, view));
    } else {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(had.x - other.x, had.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      const mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      const panned = panBy(cam.current, (now.x - had.x) / 2, (now.y - had.y) / 2, world, view);
      move(before > 8 ? zoomAt(panned, view, mid.x, mid.y, after / before, world) : panned);
    }
    fingers.current.set(e.pointerId, now);
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!fingers.current.delete(e.pointerId) || e.type === 'pointercancel') return;
    const g = gesture.current;
    if (g.moved || fingers.current.size > 0) return;
    const p = where(e);
    const twice = e.timeStamp - g.tapAt < 350 && Math.hypot(p.x - g.tapX, p.y - g.tapY) < 32;
    Object.assign(g, { tapAt: twice ? 0 : e.timeStamp, tapX: p.x, tapY: p.y });
    const thing = pick(p.x, p.y);
    focus.current = null;
    if (twice && cam.current !== null) {
      /* A second tap goes to the thing; on open water it just goes nearer. */
      const to = thing === null ? null : camFor(thing);
      if (to !== null && to.s > cam.current.s * 1.2) glide(to);
      else {
        const next = zoomAt(cam.current, sizeRef.current, p.x, p.y, 2, live.current.index.bounds);
        glide(next);
      }
      return;
    }
    live.current.onSelect(thing);
    draw();
  };

  const key = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const c = cam.current;
    if (c === null) return;
    const step = e.shiftKey ? 240 : 80;
    const view = sizeRef.current;
    const world = live.current.index.bounds;
    const to = e.key === 'ArrowLeft' ? panBy(c, step, 0, world, view) : e.key === 'ArrowRight' ? panBy(c, -step, 0, world, view)
      : e.key === 'ArrowUp' ? panBy(c, 0, step, world, view) : e.key === 'ArrowDown' ? panBy(c, 0, -step, world, view)
      : e.key === '+' || e.key === '=' ? zoomAt(c, view, view.w / 2, view.h / 2, 1.5, world)
      : e.key === '-' ? zoomAt(c, view, view.w / 2, view.h / 2, 1 / 1.5, world)
      : e.key === '0' ? fit(world, view, live.current.inset) : null;
    if (to !== null) { e.preventDefault(); stop(); move(to); return; }
    if (e.key === 'Escape') { e.preventDefault(); live.current.onSelect(null); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const thing = pick((view.w - live.current.inset.right) / 2, (view.h - live.current.inset.bottom) / 2);
      if (thing !== null) live.current.onSelect(thing);
    }
  };

  const at = (thing: Thing | null): void => { focus.current = thing; draw(); };

  return (
    <div className="orb-map" ref={host}>
      <canvas
        ref={canvas} className="orb-canvas" tabIndex={0} role="application" aria-label={props.label}
        onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
      />
      {/* What a screen reader and the Tab key find: the regions and towers in sight. */}
      <ul className="orb-sight" aria-label={props.listName}>
        {rested.things.map((thing) => (
          <li key={`${thing.kind}:${thing.id}`}>
            <button type="button" onFocus={() => { at(thing); }} onBlur={() => at(null)} onClick={() => { props.onSelect(thing); const to = camFor(thing); if (to !== null) glide(to); }}>
              {props.spoken(thing)}
            </button>
          </li>
        ))}
      </ul>
      {props.children}
    </div>
  );
});
