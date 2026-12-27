/**
 * 2026-12-25 — THE PIANO ROLL ON SCREEN (documentation/CANTORIUM.md "Editor"): one canvas, drawn when something changed and every
 * frame while the transport plays. The dimmed tracks come from the tile cache (`tiles.ts`), the selected track is drawn live over the
 * visible stretch, then the lanes and the overlay (`paint.ts`). The pointer:
 *
 *   ruler        press: the playhead there (scrubbing while moving); Shift + drag: the loop region;
 *   roll         a note: select (Shift/Ctrl add) and drag with the tool (`tools.ts`); empty ground: lasso; middle button or a
 *                finger: pan; the split tool cuts where pressed; the region tool draws a region; double click: onto the target;
 *   take lanes   a press chooses the take to edit, a double click uses it for that phrase; a comp border drags;
 *   suggestions  a press opens the suggestion.
 *
 * Wheel: pitch scroll; Shift + wheel (or a sideways wheel): time scroll; Ctrl + wheel: time zoom at the pointer; Alt + wheel: pitch
 * zoom. The view lives in a ref (scrolling never renders React). `data-draw-ms` / `data-frames` on the canvas are what the perf drive
 * reads; `data-view` (t0, top cents, px per second, px per semitone) lets the browser drive find a note on screen. View (browser).
 */

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { Score } from '../../../music/score/score';
import type { NoteEditPatch } from '../../dsp/editList';
import type { TargetNote } from '../../dsp/types';
import { usePlayhead, type SessionTransport } from '../session/transport';
import { readColors, type RollColors, type Rgb } from './deviation';
import type { Tool } from './keys';
import { paintGrid, paintLanes, paintOverlay, paintTrack, type LanesInput, type TrackPaint } from './paint';
import type { ClipModel, NoteBox } from './rollModel';
import { canvasOptions, TileLayer } from './tiles';
import { dragPatches, type Drag, type DragNote, type Snap, type Tip } from './tools';
import {
  clampView, laneAt, layoutOf, noteAt, notesIn, pps, pxs, pxsOf, regionAt, screenFrame, tAt, xOf, zoomPitch, zoomTime, zxFor,
  GUTTER, type Bounds, type Layout, type View
} from './view';

export interface RollTrack {
  readonly id: string;
  readonly takes: readonly ClipModel[];
  /** The track's own colour, or null (the accent for the selected track, the muted ink for the others). */
  readonly color: Rgb | null;
  readonly silent: boolean;
}

export interface RollApi {
  zoom(axis: 'time' | 'pitch', steps: number): void;
  fit(): void;
  /** Bring a session time into view. */
  reveal(t: number): void;
}

interface RollProps {
  readonly score: Score;
  readonly names: readonly string[];
  readonly selected: RollTrack | null;
  readonly ghosts: readonly TargetNote[] | null;
  readonly others: readonly RollTrack[];
  /** Changes whenever what the dimmed tracks show changes (their tiles are drawn again). */
  readonly othersKey: string;
  readonly lanes: LanesInput;
  readonly laneRows: number;
  readonly end: number;
  readonly bounds: Bounds;
  readonly selection: ReadonlySet<string>;
  readonly flagged: ReadonlySet<string>;
  readonly tiers: ReadonlyMap<string, string>;
  readonly tool: Tool;
  readonly snap: Snap;
  readonly editable: boolean;
  readonly transport: SessionTransport;
  readonly loop: { readonly from: number; readonly to: number } | null;
  readonly loopOn: boolean;
  /** Session times of the comp's borders (draggable in the take lanes). */
  readonly borders: readonly number[];
  readonly tipText: (tip: Tip) => string;
  readonly dragNote: (key: string) => DragNote | null;
  readonly onSelect: (keys: readonly string[], mode: 'set' | 'add') => void;
  readonly onDrag: (patches: ReadonlyMap<string, NoteEditPatch>, gesture: string) => void;
  readonly onSplit: (key: string, at: number) => void;
  readonly onTarget: (key: string) => void;
  readonly onRegion: (from: number, to: number) => void;
  readonly onScrub: (t: number) => void;
  readonly onBorder: (i: number, at: number, done: boolean) => void;
  readonly onLane: (row: number, at: number, double: boolean) => void;
  readonly onSuggestion: (id: string) => void;
  readonly apiRef: MutableRefObject<RollApi | null>;
  readonly label: string;
}

type Gesture =
  | { readonly kind: 'none' }
  | { readonly kind: 'seek'; readonly loop: boolean; readonly t0: number }
  | { kind: 'lasso'; readonly x0: number; readonly y0: number; x1: number; y1: number; readonly add: boolean }
  /* Drags and pans keep where they began in page pixels (clientX/Y): a line of status above the roll may move the canvas meanwhile. */
  | { readonly kind: 'drag'; readonly drag: Drag; readonly x0: number; readonly y0: number; readonly key: string; moved: boolean }
  | { readonly kind: 'pan'; readonly x0: number; readonly y0: number; readonly view: View }
  | { kind: 'region'; readonly t0: number; t1: number }
  | { readonly kind: 'border'; readonly i: number };

let gestures = 0;

export function RollCanvas(p: RollProps) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const props = useRef(p);
  props.current = p;
  const view = useRef<View | null>(null);
  const colors = useRef<RollColors | null>(null);
  const tiles = useRef(new TileLayer());
  const playhead = useRef(0);
  const gesture = useRef<Gesture>({ kind: 'none' });
  const hover = useRef<NoteBox | null>(null);
  const tip = useRef<{ x: number; y: number; text: string } | null>(null);
  const frame = useRef(0);
  const frames = useRef(0);
  const themeKey = useRef(0);

  const layout = useCallback((v: View): Layout => layoutOf(v.width, v.height, props.current.laneRows), []);

  const notesOfView = (): readonly NoteBox[] => {
    const s = props.current.selected;
    if (s === null) return [];
    const out: NoteBox[] = [];
    for (const c of s.takes) out.push(...c.model.notes);
    return out;
  };

  const draw = useCallback(() => {
    frame.current = 0;
    const el = canvas.current, v = view.current;
    if (el === null || v === null) return;
    const ctx = el.getContext('2d', canvasOptions());
    if (ctx === null) return;
    const started = performance.now();
    const P = props.current;
    if (colors.current === null) colors.current = readColors(el);
    const c = colors.current;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const L = layout(v);
    paintGrid(ctx, v, L, { score: P.score, names: P.names, loop: P.loop, loopOn: P.loopOn, end: P.end }, c);
    let complete = true;
    if (P.others.length > 0) {
      const paintOthers = (tc: CanvasRenderingContext2D, f: ReturnType<typeof screenFrame>) => {
        for (const o of P.others) {
          const tp: TrackPaint = { takes: o.takes, color: o.color ?? c.muted, dim: true, silent: o.silent, ghosts: null, selected: null, flagged: null, tiers: null };
          paintTrack(tc, f, tp, c);
        }
      };
      complete = tiles.current.draw(ctx, v, L.roll, `${P.othersKey}|${themeKey.current}`, P.bounds.hi, dpr, 6, paintOthers);
    }
    if (P.selected !== null) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(L.roll.x, L.roll.y, L.roll.w, L.roll.h);
      ctx.clip();
      paintTrack(ctx, screenFrame(v, L.roll), {
        takes: P.selected.takes, color: P.selected.color ?? c.accent, dim: false, silent: P.selected.silent, ghosts: P.ghosts,
        selected: P.selection, flagged: P.flagged, tiers: P.tiers
      }, c);
      ctx.restore();
    }
    paintLanes(ctx, v, L, P.lanes, c);
    const g = gesture.current;
    paintOverlay(ctx, v, L, {
      playhead: playhead.current,
      lasso: g.kind === 'lasso' ? { x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1 } : null,
      hover: hover.current,
      tip: tip.current
    }, c);
    if (g.kind === 'region') {
      const a = xOf(v, Math.min(g.t0, g.t1)), b = xOf(v, Math.max(g.t0, g.t1));
      ctx.fillStyle = `rgb(${c.info[0]} ${c.info[1]} ${c.info[2]} / 0.18)`;
      ctx.fillRect(a, L.roll.y, b - a, L.wave.y + L.wave.h - L.roll.y);
    }
    frames.current += 1;
    el.dataset.drawMs = (performance.now() - started).toFixed(2);
    el.dataset.frames = String(frames.current);
    el.dataset.tiles = `${tiles.current.stats.painted}/${tiles.current.stats.scaled}`;
    el.dataset.view = `${v.t0.toFixed(4)},${v.top.toFixed(2)},${pps(v).toFixed(4)},${pxs(v).toFixed(4)}`;
    if (!complete) request();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  const request = useCallback(() => {
    if (frame.current === 0) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  /* The view: fitted the first time, kept inside the session afterwards. */
  const setView = useCallback((next: View) => {
    const v = clampView(next, props.current.bounds, layout(next));
    view.current = v;
    request();
  }, [layout, request]);

  const fit = useCallback(() => {
    const v = view.current;
    if (v === null) return;
    const L = layout(v);
    const b = props.current.bounds;
    const zx = zxFor(Math.max(1, b.t1 - b.t0) * 1.04, L.roll.w);
    const span = (b.hi - b.lo) / 100;
    const zy = Math.max(-4, Math.min(10, Math.floor(4 * Math.log2(L.roll.h / Math.max(1, span) / 14))));
    const top = b.hi - Math.max(0, ((b.hi - b.lo) - (L.roll.h / pxsOf(zy)) * 100) / 2);
    setView({ ...v, zx, zy, t0: b.t0 - 0.02 * (b.t1 - b.t0), top });
    fitted.current = { view: view.current!, bounds: b };
  }, [layout, setView]);

  /* The analyses and the written notes may come after the first drawing: a view nobody has moved since is fitted to them again, or the
     high notes would lie above the picture. */
  const fitted = useRef<{ readonly view: View; readonly bounds: Bounds } | null>(null);
  const { t1: endOf, lo: lowest, hi: highest } = p.bounds;
  useEffect(() => {
    const f = fitted.current, v = view.current;
    if (f === null || v === null || gesture.current.kind !== 'none') return;
    if (v.t0 !== f.view.t0 || v.top !== f.view.top || v.zx !== f.view.zx || v.zy !== f.view.zy) return;
    if (highest > f.bounds.hi || lowest < f.bounds.lo || endOf > f.bounds.t1) fit();
  }, [endOf, lowest, highest, fit]);

  useEffect(() => {
    p.apiRef.current = {
      zoom: (axis, steps) => {
        const v = view.current;
        if (v === null) return;
        const L = layout(v);
        setView(axis === 'time' ? zoomTime(v, steps, L.roll.x + L.roll.w / 2) : zoomPitch(v, steps, L.roll.y + L.roll.h / 2));
      },
      fit,
      reveal: (t) => {
        const v = view.current;
        if (v === null) return;
        const L = layout(v);
        const vis = L.roll.w / pps(v);
        if (t < v.t0 || t > v.t0 + vis) setView({ ...v, t0: t - vis * 0.3 });
      }
    };
    return () => { p.apiRef.current = null; };
  }, [p.apiRef, layout, setView, fit]);

  /* Size: the canvas fills its box; device pixels for sharp lines. */
  useEffect(() => {
    const box = wrap.current, el = canvas.current;
    if (box === null || el === null) return undefined;
    const measure = () => {
      const w = Math.max(200, Math.floor(box.clientWidth)), h = Math.max(240, Math.floor(box.clientHeight));
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const first = view.current === null;
      view.current = { ...(view.current ?? { t0: 0, top: 7200, zx: 0, zy: 0 }), width: w, height: h };
      if (first) fit(); else setView(view.current);
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(box);
    return () => ro?.disconnect();
  }, [fit, setView]);

  /* The theme: colours read again, tiles drawn again. */
  useEffect(() => {
    const again = () => { colors.current = null; themeKey.current += 1; request(); };
    const mo = new MutationObserver(again);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-scheme', 'class'] });
    return () => mo.disconnect();
  }, [request]);

  /* Anything from the props: draw again. */
  useEffect(() => { request(); });

  /* The frame id goes back to 0 with its cancel: a remount (React StrictMode mounts twice in development) must draw again. */
  useEffect(() => () => { if (frame.current !== 0) cancelAnimationFrame(frame.current); frame.current = 0; tiles.current.clear(); }, []);

  usePlayhead(p.transport, (t) => {
    playhead.current = t;
    const v = view.current;
    if (v !== null && p.transport.state().playing) {
      const L = layout(v);
      const vis = L.roll.w / pps(v);
      if (t > v.t0 + vis * 0.9 || t < v.t0) { setView({ ...v, t0: t - vis * 0.1 }); return; }
    }
    request();
  });

  /* Wheel (not passive: the page must not scroll under the roll). */
  useEffect(() => {
    const el = canvas.current;
    if (el === null) return undefined;
    const onWheel = (e: WheelEvent) => {
      const v = view.current;
      if (v === null) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.height : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (e.ctrlKey || e.metaKey) { setView(zoomTime(v, dy < 0 ? 1 : -1, Math.max(GUTTER, x))); return; }
      if (e.altKey) { setView(zoomPitch(v, dy < 0 ? 1 : -1, y)); return; }
      if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        setView({ ...v, t0: v.t0 + d / pps(v) });
        return;
      }
      setView({ ...v, top: v.top - (dy / pxs(v)) * 100 });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setView]);

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = view.current;
    if (v === null) return;
    const P = props.current;
    const { x, y } = pos(e);
    const L = layout(v);
    const where = regionAt(L, x, y);
    canvas.current!.setPointerCapture(e.pointerId);
    canvas.current!.focus();
    if (e.button === 1 || (e.pointerType === 'touch' && where === 'roll' && (P.tool === 'select' || !P.editable))) {
      gesture.current = { kind: 'pan', x0: e.clientX, y0: e.clientY, view: v };
      return;
    }
    if (e.button !== 0) return;
    const t = tAt(v, x);
    if (where === 'ruler') {
      gesture.current = { kind: 'seek', loop: e.shiftKey, t0: t };
      if (!e.shiftKey) { P.transport.seek(Math.max(0, t)); P.onScrub(Math.max(0, t)); }
      return;
    }
    if (where === 'lanes') {
      const near = P.borders.findIndex((b) => Math.abs(xOf(v, b) - x) <= 5);
      if (near >= 0 && P.editable) { gesture.current = { kind: 'border', i: near }; return; }
      const row = laneAt(L, y);
      if (row >= 0) P.onLane(row, t, false);
      return;
    }
    if (where === 'sugg') {
      let best: string | null = null, bestD = 8;
      for (const s of P.lanes.suggestions) {
        const d = Math.abs(xOf(v, P.lanes.suggAt + s.at) - x);
        if (d < bestD) { bestD = d; best = s.id; }
      }
      if (best !== null) P.onSuggestion(best);
      return;
    }
    if (where !== 'roll' && where !== 'wave') return;
    if (P.tool === 'region' && P.editable) { gesture.current = { kind: 'region', t0: t, t1: t }; return; }
    if (where === 'wave') return;
    const hit = noteAt(v, notesOfView(), x, y);
    if (hit === null) {
      gesture.current = { kind: 'lasso', x0: x, y0: y, x1: x, y1: y, add: e.shiftKey || e.ctrlKey || e.metaKey };
      return;
    }
    if (P.tool === 'split' && P.editable) { P.onSplit(hit.key, t); return; }
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    let keys: readonly string[];
    if (add) { P.onSelect([hit.key], 'add'); keys = [...P.selection, hit.key]; }
    else if (P.selection.has(hit.key)) keys = [...P.selection];
    else { P.onSelect([hit.key], 'set'); keys = [hit.key]; }
    if (!P.editable) return;
    const tool: Tool = P.tool === 'select' ? 'center' : P.tool;
    const notes = keys.map((k) => P.dragNote(k)).filter((n): n is DragNote => n !== null);
    const mid = (hit.from + hit.to) / 2;
    gestures += 1;
    gesture.current = { kind: 'drag', drag: { tool, notes, primary: hit.id, part: t < mid ? 'onset' : 'end' }, x0: e.clientX, y0: e.clientY, key: `drag:${gestures}`, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = view.current;
    if (v === null) return;
    const P = props.current;
    const { x, y } = pos(e);
    const g = gesture.current;
    const L = layout(v);
    switch (g.kind) {
      case 'none': {
        const h = regionAt(L, x, y) === 'roll' ? (noteAt(v, notesOfView(), x, y)) : null;
        if (h?.key !== hover.current?.key) { hover.current = h; request(); }
        const el = canvas.current!;
        const near = regionAt(L, x, y) === 'lanes' && P.borders.some((b) => Math.abs(xOf(v, b) - x) <= 5);
        el.dataset.cursor = near ? 'border' : h !== null && P.editable ? (P.tool === 'timing' ? 'time' : P.tool === 'split' ? 'split' : 'pitch') : '';
        return;
      }
      case 'seek': {
        const t = Math.max(0, tAt(v, x));
        if (g.loop) { P.transport.setLoop({ from: Math.min(g.t0, t), to: Math.max(g.t0, t) }); P.transport.setLoopOn(true); }
        else { P.transport.seek(t); P.onScrub(t); }
        return;
      }
      case 'lasso': g.x1 = x; g.y1 = y; request(); return;
      case 'pan': {
        setView({ ...g.view, t0: g.view.t0 - (e.clientX - g.x0) / pps(g.view), top: g.view.top + ((e.clientY - g.y0) / pxs(g.view)) * 100 });
        return;
      }
      case 'region': g.t1 = tAt(v, x); request(); return;
      case 'border': P.onBorder(g.i, tAt(v, x), false); return;
      case 'drag': {
        const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
        if (!g.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        g.moved = true;
        const r = dragPatches(g.drag, dx, dy, pps(v), pxs(v), { alt: e.altKey, shift: e.shiftKey }, P.snap);
        P.onDrag(r.patches, g.key);
        tip.current = r.tip === null ? null : { x, y, text: P.tipText(r.tip) };
        request();
        return;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = view.current;
    const P = props.current;
    const g = gesture.current;
    gesture.current = { kind: 'none' };
    tip.current = null;
    if (v === null) return;
    const { x } = pos(e);
    if (g.kind === 'lasso') {
      const L = layout(v);
      const moved = Math.abs(g.x1 - g.x0) + Math.abs(g.y1 - g.y0) > 3;
      if (!moved) { if (!g.add) P.onSelect([], 'set'); }
      else {
        const y0 = Math.max(L.roll.y, Math.min(g.y0, g.y1)), y1 = Math.min(L.roll.y + L.roll.h, Math.max(g.y0, g.y1));
        P.onSelect(notesIn(v, notesOfView(), g.x0, y0, g.x1, y1).map((n) => n.key), g.add ? 'add' : 'set');
      }
    } else if (g.kind === 'region') {
      const a = Math.min(g.t0, g.t1), b = Math.max(g.t0, g.t1);
      if (b - a >= 0.02) P.onRegion(a, b);
    } else if (g.kind === 'border') {
      P.onBorder(g.i, tAt(v, x), true);
    }
    request();
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const v = view.current;
    const P = props.current;
    if (v === null) return;
    const { x, y } = pos(e);
    const L = layout(v);
    const where = regionAt(L, x, y);
    if (where === 'lanes') {
      const row = laneAt(L, y);
      if (row >= 0) P.onLane(row, tAt(v, x), true);
      return;
    }
    if (!P.editable || (P.tool !== 'select' && P.tool !== 'center') || where !== 'roll') return;
    const hit = noteAt(v, notesOfView(), x, y);
    if (hit !== null) P.onTarget(hit.key);
  };

  const onLeave = () => { if (hover.current !== null) { hover.current = null; request(); } };

  return (
    <div className="ct-ed-roll" ref={wrap}>
      <canvas
        ref={canvas}
        className="ct-ed-canvas"
        tabIndex={0}
        role="img"
        aria-label={p.label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onLeave}
        onDoubleClick={onDoubleClick}
      />
    </div>
  );
}
