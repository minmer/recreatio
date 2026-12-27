/**
 * 2026-12-18 (r7, Part F phase 2 + Part E) — THE MAP'S STAGE: one place that decides how the map's map is drawn and keeps
 * it drawn. Full graphics = the 3D map (`Map3D`, three.js lazily); simple = the 2D canvas (`WorldPillars`). The light (palette and
 * its choice) lives here, shared by both. The 2D canvas is always mounted: it paints until the 3D map's first GPU frame is read back
 * and verified, then it is paused (hidden, no frames) and takes over at once — at the same camera — whenever the 3D map gives up.
 * <code>
 *   hand-over      the 3D layer stays invisible (and lets the pointer through) until `onReady` (one verified GPU frame)
 *   guards         every GPU frame is guarded in Map3D (try/catch, lost context, detached canvas, blank first frame); any failure →
 *                  simple at once with a notice; a lost context once → a fresh 3D map a second later (simple meanwhile)
 *   slow frames    frame times of chained frames go to `wmGraphics.reportFrame`; auto falls back and stays simple until the next load
 *                  or a menu choice (`slowFallback`); compile time and the first frames never count
 *   never empty    2 s after a mount or a mode change: GPU pixels (ready) or the 2D canvas has a painted frame — else it paints now
 *   cameras        the 3D camera is reported as a cut (`SharedCam`) and the paused 2D map follows it silently; the 3D map starts at
 *                  the 2D camera when it comes back
 *   ?wmdebug=1     a small readout (read from the address, stored nowhere): mode, choice, renderer, ready, canvas, backing, DPR,
 *                  lost context, draw calls, last error, last fallback reason
 * </code>
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMotion } from '../../../ui/motion';
import type { SharedCam } from '../../follow/followModel';
import { cameraSlot, keepCamera, keptCamera } from '../../worlds/cameraKept';
import { GraphicsQuestion } from '../GraphicsQuestion';
import { NO_NAMES, WorldPillars, type PillarsHandle, type PillarsProps, type PlayEvent } from '../WorldPillars';
import { hourOf, keepLight, keptLight, mapPalette, type MapLight, type MapPalette } from '../wmDaylight';
import { glSupport, glSupportOnce, reportFrame, slowAnew, useFiguresWanted, useGraphics, type GlFailure } from '../wmGraphics';
import { mapDraws, mapFailed, mapFrame, mapReady } from '../wmTelemetry';
import { step } from '../../../core/steps';
import { keepTried, triedOf, TRY_NONE, TRY_PLAIN } from './m3Pace';
import type { RgTarget } from '../regions/rgDraw';
import { noteMovingFrame, type GroundView } from '../regions/mapFeel';
import type { Island } from '../regions/rgIsland';
import { map3DInputOf } from './m3FromRegions';
import type { Box, M3FailReason, M3Ready, M3Stats, Map3DInput } from './m3Types';
import { Map3D, type Map3DStoryHandle } from './Map3D';
import { NO_INSET, type Inset, type InsetRef } from './m3Inset';

export interface StageHandle {
  fit(): void;
  flyTo(box: Box): void;
  replay(): void;
  glide(kind: 'place' | 'section', id: string): void;
  /** r8 Part 1 — how far the host's controls cover the stage's edges (CSS px): flights fit the free part, the tower's buttons stay clear. */
  setInset(inset: Inset): void;
  spot(kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null;
  /**
   * 2026-12-23 (STORY, C.6) — the story's camera and her (3D only: the person walks on the 3D map; the simple map glides to the tower):
   * the camera down to her, one leg with her to a scene's tower (its ms), a tap ends what moves, where she stands, the camera now.
   */
  downTo(story: string): number;
  /** 2026-12-27 — where a story's person is on the ground now (3D; the simple map: null, she stands at her first tower). */
  personAt(story: string): { readonly x: number; readonly y: number } | null;
  lead(story: string | null, to: string | null): number;
  skip(): void;
  /** 2026-12-24 (GUARDIANS-ORDER §4) — a tap ends the guardians' moments (gathering, the light on the paths, giving way) at their end. */
  skipAnimations(): void;
  walkerSpot(story: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-24 (GUARDIANS-ORDER §6) — where a guardian stands on the screen now (viewport px, the middle of his figure); null: not drawn. */
  guardianSpot(tower: string): { readonly x: number; readonly y: number } | null;
  camera(): { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number } | null;
  /** 2026-12-23 (Z6, C.5.1) — back to a camera read with `camera()` (3D only; the simple map flies back to its box instead). */
  cameraTo(c: { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number }): void;
  /** 2026-12-24 (MAP-USE-ORDER §4) — the ground in the picture now and whether the camera moves (the level follows the view at rest). */
  view(): GroundView | null;
  moving(): boolean;
  /** 2026-12-24 (MOTION-ORDER W1) — how long the camera's flight still takes (ms; 0: it stands). */
  flyLeft(): number;
  /** Slide to a ground point, the zoom kept. */
  slideTo(x: number, y: number): void;
  /** 2026-12-26 — a box over the map changed its size: it is placed over its thing again. */
  placeBoxes(): void;
  /** 2026-12-24 — the ground under a point of the stage (CSS px from its top left): the box above a thing glides clear of the two buttons. */
  groundAt(sx: number, sy: number): readonly [number, number] | null;
  /** 2026-12-24 (GUARDIANS-ORDER §9) — the map's light, chosen in the host's travel book (`tools: false` takes the buttons off the map). */
  light(): MapLight;
  setLight(l: MapLight): void;
}

export type StageProps = Omit<PillarsProps, 'palette' | 'light' | 'onLight' | 'paused' | 'over' | 'onFit' | 'insetRef'> & {
  /** The island (its hash and box) the 3D map is built on. */
  readonly island: Pick<Island, 'hash' | 'box' | 'home'>;
  /** The focused region (the view's `at`). */
  readonly focusRegion: string | null;
  /** What the picture shows now (the legend hides the figure rows when no figures are drawn). */
  readonly onShown?: (s: { readonly renderer: 'gpu' | 'canvas'; readonly figures: boolean }) => void;
  /** 2026-12-19 (the world's loading layer) — what is drawn: the 2D canvas painted; the 3D map off, waiting or its verified first frame. */
  readonly onDrawn?: (s: { readonly canvas: boolean; readonly gpu: 'off' | 'wait' | 'ready' }) => void;
};

/** `?wmdebug=1` anywhere in the address (search or the hash's query) — read, never stored. */
const wmDebug = (): boolean => typeof location !== 'undefined' && /[?&]wmdebug=1(?![0-9])/.test(`${location.search}&${location.hash}`);

/** How long the stage may stay without a painted picture (ms). */
const EMPTY_MS = 2000;

export const MapStage = forwardRef<StageHandle, StageProps>(function MapStage(p, ref) {
  const { t, island, focusRegion, onShown, onDrawn, ...pillarProps } = p;
  const motion = useMotion();

  /* -- The light: one palette for both maps (the day's phase by the clock, repainted only when its key changes) ---------------- */
  const [light, setLightState] = useState<MapLight>(keptLight);
  const [palette, setPalette] = useState<MapPalette>(() => mapPalette(keptLight(), hourOf(new Date())));
  const onLight = useCallback((l: MapLight) => { keepLight(l); setLightState(l); }, []);
  useEffect(() => {
    const repaint = () => setPalette((was) => { const next = mapPalette(light, hourOf(new Date())); return was.key === next.key ? was : next; });
    repaint();
    if (light !== 'day') return undefined;
    const id = window.setInterval(repaint, 60_000);
    const vis = () => { if (!document.hidden) repaint(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [light]);

  /* -- Which map: the device, the choice, failures ------------------------------------------------------------------------- */
  const glWhy = useMemo(() => glSupportOnce(), []);
  const [failure, setFailure] = useState<GlFailure | null>(null);
  /* 2026-12-27 — this device failed at the full map at the last three openings: the simple one at once, until a choice in the menu. */
  const gaveUp = useRef(triedOf() >= TRY_NONE);
  if (gaveUp.current && triedOf() < TRY_NONE) gaveUp.current = false;
  const graphics = useGraphics(glWhy === null, failure ?? glWhy ?? (gaveUp.current ? 'lost' : null));
  const full = graphics.mode === 'full';
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  readyRef.current = ready && full;
  const [gen, setGen] = useState(0);
  const lostOnce = useRef(false);
  const mounts = useRef(0);
  const lastFallback = useRef('');
  const lastError = useRef('');
  const debug = useMemo(wmDebug, []);
  const wantFigures = useFiguresWanted();
  const figures = wantFigures && motion === 'full';
  useEffect(() => { if (!full) setReady(false); }, [full]);
  useEffect(() => { if (graphics.notice === 'slow') lastFallback.current = 'slow frames'; }, [graphics.notice]);

  const pillars = useRef<PillarsHandle | null>(null);
  const m3 = useRef<Map3DStoryHandle | null>(null);
  const lastBox = useRef<Box | null>(null);
  const insetRef = useRef<Inset>(NO_INSET) as InsetRef;
  const cut2d = useRef<SharedCam | null>(null);
  const [cut3d, setCut3d] = useState<SharedCam | null>(null);
  /*
    2026-12-26 (COGITA-WORLDS.md 4b) — COMING BACK LEADS TO THE SAME PLACE: the map opens where one last stood in this world, in this tab
    (`worlds/cameraKept.ts`; not when the address names a thing, and not while somebody else leads). Written when the map goes or the tab
    is hidden, never while moving. The host's first flight to its only region does not carry one away from there (`heldBox`).
  */
  const [slot] = useState(() => (p.following === true || typeof window === 'undefined' ? null : cameraSlot(window.location.hash)));
  const [kept] = useState(() => keptCamera(slot));
  const [opening, setOpening] = useState(kept);
  const openingRef = useRef(opening);
  openingRef.current = opening;
  const heldBox = useRef<Box | null>(null);
  const lastCut = useRef<SharedCam | null>(null);
  useEffect(() => {
    if (slot === null) return undefined;
    const keep = () => keepCamera(slot, lastCut.current);
    const hidden = () => { if (document.hidden) keep(); };
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', hidden);
    return () => { keep(); window.removeEventListener('pagehide', keep); document.removeEventListener('visibilitychange', hidden); };
  }, [slot]);

  const onReady = useCallback((r: M3Ready) => { setReady(true); mapReady(r); if (triedOf() > 0) keepTried(triedOf()); }, []);
  /* 2026-12-27 — nothing came on the screen with the usual graphics: once more without smoothed edges and with the least memory, before the
     simple map takes over. The device begins with it the next time (`m3Pace.ts`). */
  const [plain, setPlain] = useState(() => triedOf() >= TRY_PLAIN);
  const plainNow = useRef(plain);
  const goPlain = () => { plainNow.current = true; setPlain(true); };
  const onFail = useCallback((why: M3FailReason, detail?: string) => {
    const stood = readyRef.current, tried = triedOf();
    setReady(false);
    lastError.current = detail ?? why;
    mapFailed(why === 'blank' && plainNow.current ? 'gl-blank-plain' : `gl-${why}`, tried === 0 ? detail : `try ${tried + 1} ${detail ?? ''}`);
    if (!stood && (why === 'blank' || why === 'compile' || why === 'lost')) keepTried(Math.max(tried, plainNow.current ? 1 : 0) + 1);
    if ((why === 'blank' || why === 'compile') && !plainNow.current) {
      lastFallback.current = `${why}: plain`;
      goPlain();
      setGen((g) => g + 1);
      return;
    }
    if (why === 'lost' && !lostOnce.current) {
      if (!stood) goPlain();
      /* Lost once: the simple map at once, a fresh 3D map (a new context) a second later; lost again → simple with a notice. */
      lostOnce.current = true;
      lastFallback.current = 'lost: retry';
      /* 2026-12-27 — asked first whether the page is given graphics at all: some devices refuse, and a 3D map made for nothing costs seconds. */
      window.setTimeout(() => {
        pillars.current?.redraw();
        if (glSupport() === null) { setGen((g) => g + 1); return; }
        mapFailed('gl-nowebgl', 'after a loss');
        setFailure('lost');
      }, 1000);
      return;
    }
    lastFallback.current = `${why}${detail === undefined ? '' : `: ${detail}`}`;
    /* Lost, and then none given any more: it is the loss that is told, not a device without 3D. */
    setFailure(why === 'nowebgl' && lostOnce.current ? 'lost' : why);
  }, []);
  const onFrameTime = useCallback((ms: number, now: number) => { reportFrame(ms, now); noteMovingFrame(now); mapFrame(ms); }, []);
  const onPace = useCallback(() => { slowAnew(); }, []);

  /* 2026-12-27 — which picture this device draws, told to the telemetry when it asks (`wmTelemetry.ts`). */
  const drawnBy = useRef({ mode: '', choice: '', notice: '' });
  drawnBy.current = { mode: graphics.mode, choice: graphics.choice, notice: graphics.notice ?? '' };
  useEffect(() => mapDraws(() => ({ ...drawnBy.current, stats: readyRef.current ? m3.current?.stats() ?? null : null })), []);

  /* -- Never an empty stage -------------------------------------------------------------------------------------------------- */
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (readyRef.current) return;
      if (pillars.current !== null && !pillars.current.painted()) { lastFallback.current = 'empty stage: 2D painted'; pillars.current.redraw(); }
    }, EMPTY_MS);
    return () => window.clearTimeout(id);
  }, [full, gen, failure]);

  /* -- The playback in 3D: the changed towers glow while it plays; the 3D input holds the state before while the sheet is up ---- */
  const [highlight, setHighlight] = useState<ReadonlySet<string> | null>(null);
  const userPlayback = p.onPlayback;
  const playbackNow = p.playback ?? null;
  const onPlayback = useCallback((e: PlayEvent) => {
    if (e.kind === 'start' && playbackNow !== null) {
      const changed = new Set<string>([...playbackNow.fresh, ...playbackNow.before.keys()]);
      setHighlight(changed.size > 0 ? changed : null);
      /*
        2026-12-23 (STORY, WORKBENCH-ORDER.md C.5.2, W20) — no flight to what changed: back from a place the camera stands where it
        stood and the consequences play where they happened (a tower's run happened at that tower; the towers of her story lit up on
        her way). What lies out of the picture is seen when the learner goes there.
      */
    }
    if (e.kind === 'end') setHighlight(null);
    userPlayback?.(e);
  }, [userPlayback, playbackNow]);

  /* -- The 3D input (only while full graphics are wanted); stable under hover re-renders ---------------------------------------- */
  const routeKey = (p.route ?? []).join(' ');
  const fresh = useMemo((): Map3DInput | null => (!full ? null : step('map-input', () => map3DInputOf({
    island, layer: p.regions, scene: p.scene, palette, heightScale: p.heightScale, pillarWidth: p.pillarWidth, focus: focusRegion,
    chosen: p.chosen ?? null, goal: p.goal ?? null, route: p.route ?? null, lit: p.lit ?? null, ...(p.labStages === undefined ? {} : { labStages: p.labStages }),
    stationDark: light !== 'light'
  }))), [full, island, p.regions, p.scene, palette, p.heightScale, p.pillarWidth, focusRegion, p.chosen, p.goal, routeKey, p.lit, p.labStages, light]); // eslint-disable-line react-hooks/exhaustive-deps
  const held = useRef<Map3DInput | null>(null);
  const holding = p.hold === true && playbackNow !== null && held.current !== null;
  if (!holding) held.current = fresh;
  const input = holding ? held.current : fresh;

  /* -- What is shown (the legend) ------------------------------------------------------------------------------------------- */
  const live = ready && full;
  useEffect(() => { onShown?.({ renderer: live ? 'gpu' : 'canvas', figures: live && figures }); }, [live, figures]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-19 — the world's loading layer: once the 2D canvas has a painted frame, and whether the 3D map is off, waiting or drawn. */
  const [canvasPainted, setCanvasPainted] = useState(false);
  useEffect(() => {
    if (onDrawn === undefined || canvasPainted) return undefined;
    let id = 0;
    const look = () => { if (pillars.current?.painted() === true) setCanvasPainted(true); else id = window.requestAnimationFrame(look); };
    id = window.requestAnimationFrame(look);
    return () => window.cancelAnimationFrame(id);
  }, [onDrawn, canvasPainted]);
  /* The 3D map's first frame ends the opening (or the first camera of the simple one, `on2dCamera`). */
  useEffect(() => { if (live) setOpening(null); }, [live]);
  useEffect(() => { onDrawn?.({ canvas: canvasPainted || live, gpu: !full ? 'off' : live ? 'ready' : 'wait' }); }, [onDrawn, canvasPainted, full, live]);

  /* -- The handle: both maps move together (the paused one silently) ----------------------------------------------------------- */
  useImperativeHandle(ref, () => ({
    fit: () => { pillars.current?.fit(); m3.current?.fit(); },
    flyTo: (box) => {
      if (openingRef.current !== null && heldBox.current === null) heldBox.current = box;
      if (heldBox.current === box) return;
      heldBox.current = null;
      lastBox.current = box; pillars.current?.flyTo(box); m3.current?.flyTo(box);
    },
    replay: () => { pillars.current?.replay(); },
    setInset: (i) => { insetRef.current = i; pillars.current?.redraw(); },
    glide: (kind, id) => {
      pillars.current?.glide(kind, id);
      if (kind === 'place') { const q = p.scene.byId.get(id); if (q !== undefined) m3.current?.glideTo(q.x, q.y, 150); return; }
      const lane = p.scene.lanes.find((l) => l.section === id);
      if (lane === undefined || lane.points.length < 2) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 1 < lane.points.length; i += 2) { x0 = Math.min(x0, lane.points[i]!); x1 = Math.max(x1, lane.points[i]!); y0 = Math.min(y0, lane.points[i + 1]!); y1 = Math.max(y1, lane.points[i + 1]!); }
      m3.current?.flyTo([x0 - 80, y0 - 80, x1 + 80, y1 + 80]);
    },
    spot: (kind, id) => (readyRef.current ? m3.current?.spot(kind, id) ?? null : pillars.current?.spot(kind, id) ?? null),
    /* 2026-12-23 (STORY) — on the 3D map she leads; on the simple map the camera glides to the scene's tower (no person there). */
    personAt: (story) => (readyRef.current ? m3.current?.personAt(story) ?? null : null),
    downTo: (story) => (readyRef.current ? m3.current?.downTo(story) ?? 0 : 0),
    lead: (story, to) => {
      if (readyRef.current && m3.current !== null) return m3.current.lead(story, to);
      if (to !== null) pillars.current?.glide('place', to);
      return 0;
    },
    skip: () => { m3.current?.skip(); pillars.current?.skip(); },
    /* 2026-12-24 (GUARDIANS-ORDER §4) — a tap during the guardians' moments: the same as `skip` (both pictures stand at their end). */
    skipAnimations: () => { m3.current?.skip(); pillars.current?.skip(); },
    walkerSpot: (story) => (readyRef.current ? m3.current?.walkerSpot(story) ?? null : null),
    guardianSpot: (tower) => (readyRef.current ? m3.current?.guardianSpot(tower) ?? null : pillars.current?.guardianSpot(tower) ?? null),
    camera: () => (readyRef.current ? m3.current?.camera() ?? null : null),
    cameraTo: (c) => { if (readyRef.current) m3.current?.cameraTo(c); },
    view: () => (readyRef.current ? m3.current?.view() ?? null : pillars.current?.view() ?? null),
    groundAt: (sx, sy) => (readyRef.current ? m3.current?.groundAt(sx, sy) ?? null : pillars.current?.groundAt(sx, sy) ?? null),
    moving: () => (readyRef.current ? m3.current?.moving() ?? false : pillars.current?.moving() ?? false),
    flyLeft: () => (readyRef.current ? m3.current?.flyLeft() ?? 0 : pillars.current?.flyLeft() ?? 0),
    slideTo: (x, y) => { pillars.current?.slideTo(x, y); m3.current?.slideTo(x, y); },
    placeBoxes: () => { if (readyRef.current) m3.current?.placeBoxes(); else pillars.current?.redraw(); },
    light: () => light,
    setLight: (l) => onLight(l)
  }), [p.scene, light, onLight]);
  const fitBoth = useCallback(() => { pillars.current?.fit(); m3.current?.fit(); }, []);

  /* -- The cameras: the 3D camera as a cut for the paused 2D map (and the class when leading) ------------------------------------ */
  const userCamera = p.onCamera;
  const on3dCamera = useCallback((k: SharedCam) => { setCut3d(k); lastCut.current = k; userCamera?.(k); }, [userCamera]);
  const on2dCamera = useCallback((k: SharedCam) => {
    /* Put where one last stood: the simple map may not come as close as the 3D one, so its own cut does not count yet. */
    if (openingRef.current !== null) { lastCut.current = openingRef.current; setOpening(null); } else { cut2d.current = k; lastCut.current = k; }
    userCamera?.(k);
  }, [userCamera]);

  /* -- The diagnostics readout (`?wmdebug=1`) ------------------------------------------------------------------------------- */
  const [tick, setTick] = useState(0);
  /* 2026-12-23 (STORY) — the GL figures are read once per tick: reading them makes the GPU finish its frame, and in a software renderer
     that stalled every render of the map (e.g. while a story walks). Between two ticks the readout shows the last ones. */
  const statsAt = useRef<{ readonly tick: number; readonly full: boolean; readonly s: M3Stats | null } | null>(null);
  /* Only while the readout is seen (a check that hides it and only uses `__m3` must not wait for the GPU twice a second). */
  const readoutEl = useRef<HTMLDivElement | null>(null);
  const readoutSeen = useRef(true);
  useEffect(() => {
    if (!debug) return undefined;
    const id = window.setInterval(() => { const el = readoutEl.current; readoutSeen.current = el === null || el.getClientRects().length > 0; setTick((x) => x + 1); }, 500);
    return () => window.clearInterval(id);
  }, [debug]);
  const yes = (b: boolean) => t(b ? 'cogitaMap3d.debug.yes' : 'cogitaMap3d.debug.no');
  let readout: ReactNode = null;
  if (debug) {
    if (statsAt.current === null || statsAt.current.tick !== tick || statsAt.current.full !== full) statsAt.current = { tick, full, s: !full ? null : readoutSeen.current ? m3.current?.stats() ?? null : statsAt.current?.s ?? null };
    const s: M3Stats | null = statsAt.current.s;
    const canvas = typeof document === 'undefined' ? null : document.querySelector<HTMLCanvasElement>('[data-world-canvas]');
    readout = (
      <div ref={readoutEl} className="cg-wm-debug" role="status" data-world-debug={live ? 'gpu' : 'canvas'}>
        <strong>{t('cogitaMap3d.debug.title')}</strong>
        <span>{t('cogitaMap3d.debug.mode', { mode: graphics.mode, choice: graphics.choice, renderer: t(`cogitaMap3d.debug.renderer.${live ? 'gpu' : 'canvas'}`) })}</span>
        <span>{t('cogitaMap3d.debug.gl', {
          ready: yes(live), connected: yes(s !== null ? s.connected : canvas?.isConnected === true),
          w: s !== null ? s.backingW : canvas?.width ?? 0, h: s !== null ? s.backingH : canvas?.height ?? 0,
          dpr: (s?.dpr ?? (typeof window === 'undefined' ? 1 : window.devicePixelRatio)).toFixed(2), lost: yes(s?.lost === true)
        })}</span>
        <span>{t('cogitaMap3d.debug.frame', { frames: s?.frames ?? pillars.current?.frames.count ?? 0, calls: s?.calls ?? 0, triangles: s?.triangles ?? 0, ms: (s?.ms ?? 0).toFixed(1) })}</span>
        {s !== null && <span data-world-tier={s.tier}>{t('cogitaMap3d.debug.sharp', {
          tier: t(`cogitaMap3d.debug.tier.${s.tier}`), why: t(`cogitaMap3d.debug.why.${s.tierWhy ?? 'default'}`), samples: s.samples ?? 0,
          moving: (s.msMoving ?? 0).toFixed(1), rest: (s.msSharp ?? 0).toFixed(1), fine: yes(s.fine === true)
        })}</span>}
        <span>{t('cogitaMap3d.debug.error', { error: (s?.lastError ?? '') !== '' ? s!.lastError : lastError.current !== '' ? lastError.current : t('cogitaMap3d.debug.none') })}</span>
        <span>{t('cogitaMap3d.debug.fallback', { reason: lastFallback.current !== '' ? lastFallback.current : t('cogitaMap3d.debug.none') })}</span>
      </div>
    );
  }

  const m3Ref = useCallback((h: Map3DStoryHandle | null) => { if (h !== null) mounts.current += 1; m3.current = h; }, []);
  const startCut = (mounts.current > 0 ? cut2d.current : null) ?? kept;

  const over = (
    <>
      {full && input !== null && (
        <Map3D key={gen} ref={m3Ref}
          className={`cg-wm-m3${live ? '' : ' is-pending'}`} input={input} t={t} debug={debug}
          onPoint={(tg, box, how) => { p.regions.onPoint?.(tg as RgTarget, box, how); }}
          onPin={(x, y, on) => { p.regions.onPin?.(x, y, on); }}
          onReady={onReady} onFail={onFail} onFrameTime={onFrameTime} onPace={onPace} {...(plain ? { plain: true, tier: 'phone' as const } : {})}
          figures={figures} highlight={highlight} startBox={lastBox.current} startCut={startCut}
          follow={p.follow ?? null} following={p.following === true} onCamera={on3dCamera}
          box={p.box ?? null} arrow={p.arrow ?? null} trace={p.trace ?? null} names={p.names ?? NO_NAMES} {...(p.regions.pathPick === undefined ? {} : { pathPick: p.regions.pathPick })} insetRef={insetRef} outline={p.outline ?? null} />
      )}
      {graphics.ask && p.following !== true && <GraphicsQuestion t={t} onAnswer={graphics.answer} />}
      {graphics.notice !== null && graphics.choice !== 'simple' && <p className="cg-wm-gfxnote" role="status" data-world-graphics-notice={graphics.notice}>{t(`cogitaMap3d.notice.${graphics.notice}`)}</p>}
      {readout}
    </>
  );

  return (
    <WorldPillars ref={pillars} {...pillarProps} t={t} palette={palette} light={light} onLight={onLight}
      paused={live} over={over} onFit={fitBoth} insetRef={insetRef} onPlayback={onPlayback} onCamera={on2dCamera}
      follow={p.follow ?? (live ? cut3d : opening)} />
  );
});
