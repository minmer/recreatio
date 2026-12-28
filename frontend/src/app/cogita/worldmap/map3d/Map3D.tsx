/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP as a React component (main-chunk safe: three.js only through `import('./gl/m3Gl')`). Props are
 * the contract (`Map3DInput`) and the map's events; the host keeps its simple 2D map until `onReady` (the first GPU frame,
 * read back and verified) and falls back on `onFail`.
 * <code>
 *   layers      a WebGL canvas (the model) and over it a 2D canvas (labels: fixed px, never overlapping, priority order; connectors,
 *               stops) that also takes the pointer; the compass; the chosen tower's buttons
 *   camera      one perspective camera (`m3Camera`): flights (cut with reduced motion), gestures (1 finger / left mouse pan, wheel /
 *               pinch zoom, right mouse / Ctrl+drag / 2-finger twist and drag: turn and tilt), always within its limits; never stored
 *   frames      on demand: only while a flight, a gesture, an animation or the first frame needs one (idle = no frames)
 *   picking     the map's order: region name boxes → laboratories/buildings/towers (CPU raycast against proxies; touch: the
 *               nearest tower top within reach) → connectors → routes/lanes (projected) → the ground. Hover is announced once per
 *               thing; a tap on touch is `touch` (the host shows the hint first), a mouse click `click`
 *   r7 phase 2  the host (`MapStage`) mounts it over the simple map: a followed camera (`follow`, no gestures), the own camera as a
 *               cut (`onCamera`), frame times while moving (`onFrameTime`, never the first frames), figures on/off, a highlight
 *               (the playback), `spot`/`glideTo` for the guided way; every frame guarded (detached canvas, lost context, throw)
 *   guardians   2026-12-24 (GUARDIANS-ORDER) — `input.guardians` once per frame (`m3GuardianFrame`): the GPU draws their figures and
 *               flowers, the overlay their lights (fixed px), the light on the paths and the people's bubble or lock; a guardian is
 *               a target (`{ kind: 'guardian', id: tower }`, the nearest within reach before his tower); `skip` ends their moments
 * </code>
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { declutterAbove, placeAbove } from '../../../ui/above';
import { anchorKey, boxOver, clearRing, hangOver, inParent, traceKey, tracePoints, writeTrace, type MapBoxAt, type MapTrace } from '../regions/boxAnchor';
import { tapSlop, type GroundView } from '../regions/mapFeel';
import type { T } from '../../../core/i18n';
import { step } from '../../../core/steps';
import { useMotion } from '../../../ui/motion';
import {
  AIM_H, FOV, TILT_DEFAULT, aimOf, camOfCut, clampCam, compassOf, cutOf, fitCam, flightAt, flightMs, levelOf, limitsOf, matricesOf, panCam, projectGround, rayAt,
  zoomAbout, zoomCam, type Cam3, type CamLimits, type CamMatrices, type CutCam, type Flight, type Vec3, type Viewport
} from './m3Camera';
import { M3Anim } from './m3Anim';
import { NO_INSET, fitCamIn, type InsetRef } from './m3Inset';
import { PRIO, type LabelCand, type PlacedLabel } from './m3Labels';
import { detailOf, dprMoving, dprOf, tierWhy, type TierWhy } from './m3Lod';
import { FEEL, feels, framePace, LateFrames, pacedDpr, stepFor } from './m3Pace';
import { BANNER_MIN_PX, BANNER_POLE, PLAZA_R } from './m3Banner';
import { TOWER_CAP, aimHeight, applyFine, buildingSize, fineWant, groundAt, groundTop, isShore, labSize, modelOf, proxiesOf, type M3Model } from './m3Model';
import { WAY_W } from './m3Own';
import { occluded, polyDist, rayGround, raycast, SEA_Y, targetKey, waterUnder, type PickIndex } from './m3Pick';
import { outlineAlpha, OUTLINE_FADE_MS, type MapOutline } from '../regions/rgOutline';

import { mouseOrbit, twoFinger, twoStarted, type Finger } from './m3Gesture';
import { GLIDE_MS } from './m3Glide';
import { TRAVEL_MS } from '../../../ui/stage/stageModel';
import { alongTo, ARROW_NEAR, arrowAt, doorOf, keepWalkers, ledWalkers, legPath, lengthOf, SIT_H, WALKER_CLOSE, WALKER_REACH, WALKER_SIDE, walkerAt, walkerHeight, walkerPxDistance, walkersShown, wayPoint, WalkClock, type M3Walker, type WalkerLead } from './m3Walkers';
import { fitLives, GUARD_REACH, GUARD_STAND, GUARD_TOP, guardDotPx, guardHeight, guardianColour, guardiansFirst, type GuardianPose, type GuardLod, guardLod, hueOf, wholeWorld, type LifeSpot, lightsTop, lightsWidth, lightUnit, LIGHTS_UP, poseHeight, TALK_H, TALK_UP, talkShown } from './m3Guardians';
import { GuardianFrame, type GuardTop, type HandPole } from './m3GuardianFrame';
import { drawGuardDot, drawLights, drawRunLight, drawTalkNow, TalkTrack } from '../regions/rgGuardians';
import { LAB_STAGES } from '../model/labStage';
import { drawDoneBadge, drawLockBadge } from '../regions/rgDraw';
import type {
  Box, M3Badge, M3FailReason, M3Level, M3Motion, M3Ready, M3Stats, M3Target, M3Tier, M3Tower, Map3DHandle, Map3DInput, Rgb, ScreenBox
} from './m3Types';
import type { M3Renderer } from './gl/m3Gl';
import { basins3D } from '../regions/basinClock';
import './map3d.css';

export type M3How = 'hover' | 'click' | 'touch';

export interface Map3DProps {
  readonly input: Map3DInput;
  readonly t: T;
  /** Default: the app's motion setting. */
  readonly motion?: M3Motion;
  /** Default: by the device (`tierOf`). */
  readonly tier?: M3Tier;
  /** The map's `onPoint`: the thing under the pointer (null: nothing), its box in CSS px of the stage, and how. */
  readonly onPoint?: (target: M3Target | null, box: ScreenBox | null, how: M3How) => void;
  /** Feedback 2026-12-19 (phone, point 5) — where the thing last TAPPED stands on the screen now (every frame while the map moves):
      the touch tooltip is pinned to it (moves with the map, never with the finger). on: false — it left the picture. */
  readonly onPin?: (x: number, y: number, on: boolean) => void;
  readonly onReady?: (r: M3Ready) => void;
  readonly onFail?: (why: M3FailReason, detail?: string) => void;
  /** The camera's level changed (after a gesture or a flight). */
  readonly onLevel?: (level: M3Level) => void;
  /** 2026-12-24 (order "information above the thing") — the map's one open box, hung above its thing in every frame (never clamped). */
  readonly box?: MapBoxAt | null;
  /** The arrow over the thing of the next step while its box is closed (placed the same way). */
  readonly arrow?: MapBoxAt | null;
  /** 2026-12-24/25 (the owner) — at rest, the names of the towers (close up) or regions in the middle of the picture, nearest first
   *  (placed the same way; one that would cover a nearer one, the box or the arrow waits hidden). */
  readonly names?: readonly MapBoxAt[];
  /** 2026-12-25 (W8, the owner) — the ring of the one next step on the ground, written after every drawn frame. */
  readonly trace?: MapTrace | null;
  /** 2026-12-24 (order §5) — the paths that answer a tap now (the chosen tower's own); absent or empty: no path is a target. */
  readonly pathPick?: ReadonlySet<string>;
  /** r7 phase 2 — the camera comes from outside (a followed teacher): no gestures, no compass; flies (cuts with reduced motion) there. */
  readonly follow?: CutCam | null;
  readonly following?: boolean;
  /** The own camera as a cut, once it has settled (leading a class). Not while following. */
  readonly onCamera?: (cut: CutCam) => void;
  /** The time between two chained frames while something moves (never compile time or the first frames): the slow-frames signal. */
  readonly onFrameTime?: (ms: number, now: number) => void;
  /** 2026-12-27 — the frames were too slow, the map is drawn with fewer pixels from now on (`m3Pace.ts`). */
  readonly onPace?: (step: number) => void;
  /** 2026-12-27 — the second attempt on a device that showed nothing: without smoothed edges, the least memory. */
  readonly plain?: boolean;
  /** Figures (helpers walking to the chosen tower); false: never drawn (B10). Default true. */
  readonly figures?: boolean;
  /** Towers glowing for a while (the playback of what changed). */
  readonly highlight?: ReadonlySet<string> | null;
  /** Where the camera opens (the box the host last flew to) instead of the focus — a remount lands where the map was. */
  readonly startBox?: Box | null;
  /** Or the camera of the simple map it takes over from (a cut) — wins over `startBox`. */
  readonly startCut?: CutCam | null;
  /** r8 Part 1 — how far the host's controls cover the stage's edges (CSS px): flights fit the free part, the tower's buttons stay clear. */
  readonly insetRef?: InsetRef;
  /** 2026-12-19 (owner): the hovered unit's border, lit with a fade (MapView's tooltip switch decides it). */
  readonly outline?: MapOutline | null;
  /** Exposes `globalThis.__m3` (camera, picking, projection, stats) for checks. */
  readonly debug?: boolean;
  readonly className?: string;
}

/** 2026-12-25 — the closed badge shows on a building at least this wide on the screen (px, half width). */
const BADGE_MIN = 3;
const NAME_PX = 13, SUB_PX = 11, TOWER_PX = 11;
/** 2026-12-23 (STORY) — how close the camera comes to her (world units round her; a tower and its neighbourhood fit), and the longest leg (C.5.4). */
const STORY_NEAR = 70;
/**
 * 2026-12-23 (STORY; WORKBENCH-ORDER.md C.5.2 "it stays mounted and rests while one is inside") — how often a map under a place looks
 * whether it is seen again (ms): meanwhile its calm frames (walkers, gems, pulses) are not drawn at all.
 */
const REST_LOOK_MS = 250;
/** Is the map's canvas seen — not under a resting layer of the stage (`visibility: hidden`), not in a hidden page? */
function seenCanvas(c: HTMLCanvasElement | null): boolean {
  if (c === null) return true;
  const v = c as HTMLCanvasElement & { checkVisibility?: (o?: { readonly visibilityProperty?: boolean; readonly checkVisibilityCSS?: boolean }) => boolean };
  if (typeof v.checkVisibility === 'function') return v.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
  return typeof getComputedStyle !== 'function' || getComputedStyle(c).visibility !== 'hidden';
}
const STORY_LEG_MAX = TRAVEL_MS;
const BADGE_W = 40, BADGE_H = 6;
/**
 * 2026-12-24 — the first frame waits for a quiet moment (at most this long, ms). Without parallel shader compiling the first frame
 * waits until the GPU has compiled every program: on a slow GPU (software rendering) seconds in one task. Whatever the person just
 * opened (a review started while the map still loads) is drawn first; meanwhile the GPU goes on compiling.
 */
const FIRST_QUIET_MS = 1000;
/** So often the first picture is drawn when it comes out in one colour. */
const FIRST_TRIES = 3;
const quietMoment = (ms: number): Promise<void> => new Promise<void>((res) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { readonly timeout: number }) => number };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(() => res(), { timeout: ms });
  else window.setTimeout(res, 50);
});

/** A star stands over its banner: gold (fully won) or empty (not fully yet). */
const starred = (t: M3Tower | undefined): boolean => t !== undefined && (t.perfect || t.starOpen === true);
const css = (c: Rgb, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/** The device's tier and why (r8 Part 4: the `?wmdebug=1` readout shows both). */
function deviceTier(): { readonly tier: M3Tier; readonly why: TierWhy } {
  if (typeof window === 'undefined') return { tier: 'desktop', why: 'default' };
  /* Test harnesses measure both tiers on one machine (like `__wmGlSoftware`, `__m3Keep`). */
  const forced = (globalThis as { __m3Tier?: unknown }).__m3Tier;
  if (forced === 'phone' || forced === 'desktop') return { tier: forced, why: 'forced' };
  const nav = navigator as Navigator & { deviceMemory?: number };
  const why = tierWhy({
    coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false, minSide: Math.min(window.screen?.width ?? 1200, window.screen?.height ?? 800),
    memory: nav.deviceMemory, cores: nav.hardwareConcurrency
  });
  return { tier: why === 'default' ? 'desktop' : 'phone', why };
}

interface Gesture {
  readonly kind: 'pan' | 'orbit' | 'two';
  readonly cam: Cam3;
  readonly x: number; readonly y: number;
  readonly d0: number; readonly a0: number;
  moved: number;
  readonly t0: number;
  readonly touch: boolean;
  /** r8 Part 3: the ground point the gesture holds (x, y, height) — the pivot of a turn, the grabbed point of a pan. */
  readonly pivot?: Vec3;
  /** Two fingers: where they started, and whether they have moved (`m3Gesture.twoStarted`). */
  readonly fingers?: readonly [Finger, Finger];
  began?: boolean;
}

/**
 * 2026-12-23 (STORY, WORKBENCH-ORDER.md C.6) — THE STORY'S CAMERA AND HER: `downTo` — the camera goes down to her (she was touched);
 * `lead` — her story runs: she stands at the tower of its scene, or walks to the next one while the camera travels with her (one leg,
 * the flight's time, ≤ ~1 s; a cut without full motion) — returns the leg's ms; `skip` — a tap: the flight and her leg end now;
 * `walkerSpot` — where she stands on the screen (the scene grows out of her); `camera` — the camera now (checks: back where it stood).
 */
export interface Map3DStoryHandle extends Map3DHandle {
  downTo(story: string): number;
  lead(story: string | null, to: string | null): number;
  skip(): void;
  walkerSpot(story: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-27 — where she is on the ground now (world units): the camera goes to her, her story has no other sign. */
  personAt(story: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-24 (GUARDIANS-ORDER §6) — where a guardian stands on the screen now (viewport px, the middle of his figure); null: not drawn. */
  guardianSpot(tower: string): { readonly x: number; readonly y: number } | null;
  camera(): { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number } | null;
  /** 2026-12-23 (Z6, C.5.1 "going out is the same way back") — fly to a camera read before with `camera()` (a cut without full motion). */
  cameraTo(c: { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number }): void;
  /** 2026-12-24 (MAP-USE-ORDER §4) — the ground in the picture now (the level follows it); null before the first frame. */
  view(): GroundView | null;
  /** A finger, the mouse or a flight moves the camera now. */
  moving(): boolean;
  /** 2026-12-24 (MOTION-ORDER W1) — how long the camera's flight still takes (ms; 0: it stands). */
  flyLeft(): number;
  /** 2026-12-24 — the ground under a point of the stage (CSS px from its top left): the box above a thing glides clear of the two buttons. */
  groundAt(sx: number, sy: number): readonly [number, number] | null;
  /** Slide the camera so this ground point stands in the middle — the zoom, the turn and the tilt kept (a tap never zooms out). */
  slideTo(x: number, y: number): void;
  /** 2026-12-26 — a box over the map changed its size: it stands over its thing again at once (while the camera flies, with its next frame). */
  placeBoxes(): void;
}

export const Map3D = forwardRef<Map3DStoryHandle, Map3DProps>(function Map3D(props, ref) {
  const { input, t, debug = false, className } = props;
  const appMotion = useMotion();
  const motion: M3Motion = props.motion ?? appMotion;
  const stage = useRef<HTMLDivElement | null>(null);
  const glCanvas = useRef<HTMLCanvasElement | null>(null);
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const compassBtn = useRef<HTMLButtonElement | null>(null);

  /* Everything the frame loop reads lives in refs (never React state: a frame must not re-render React). */
  const P = useRef(props);
  P.current = props;
  const motionRef = useRef(motion);
  motionRef.current = motion;
  const device = useRef(deviceTier());
  const tierRef = useRef<M3Tier>(props.tier ?? device.current.tier);
  const whyRef = useRef<TierWhy>(props.tier !== undefined ? 'forced' : device.current.why);
  /* r8 Part 4: the frame at rest is drawn at the device DPR once the camera has rested a moment (`sharpTimer`); frame times of both. */
  const sharpTimer = useRef(0);
  /* 2026-12-19 (map round 4): at rest, contested fields pulse slowly — a sharp frame about three times a second (full motion only). */
  const pulseTimer = useRef(0);
  const lastDpr = useRef(0);
  const frameMs = useRef({ moving: 0, sharp: 0 });
  const R = useRef<M3Renderer | null>(null);
  const model = useRef<M3Model | null>(null);
  const anim = useRef(new M3Anim());
  const cam = useRef<Cam3 | null>(null);
  const flight = useRef<Flight | null>(null);
  /** 2026-12-23 (STORY) — whose story runs and her leg (kept over a new input: the model's walkers are rebuilt with it). */
  const led = useRef<{ readonly story: string; readonly lead: WalkerLead } | null>(null);
  /* 2026-12-25 (owner: "in the full view of the whole island … a single person hasn't to be animated") — the people's clock: it stands
     while the view shows the whole island (or a region of regions) and runs on from there closer up (`m3Walkers.WalkClock`). */
  const walk = useRef(new WalkClock());
  /** 2026-12-24 (GUARDIANS-ORDER) — the guardians in this frame (poses, lights, the light on the paths, flowers) and where they stood on the screen. */
  const guards = useRef(new GuardianFrame());
  const talks = useRef(new TalkTrack());
  const guardDraw = useRef({ frame: guards.current, height: 12, colours: (i: number) => guardianColour(hueOf(guards.current.marks[i] ?? { tower: guards.current.towers[i] ?? '', hue: Number.NaN }), model.current?.input.palette.dark === true, guards.current.marks[i]?.tone ?? null) });
  const guardSpots = useRef<(LifeSpot & { tower: string; i: number; fx: number; fy: number; tx: number; ty: number; on: boolean })[]>([]);
  const guardN = useRef(0);
  /** The guardians' frame reads a tower's top (as it is now, sunk when he gave way; he stands on the crown's apex) and the ground through these, made once. */
  const guardAt = useRef<{ now: number; amp: number; tower: { -readonly [K in keyof GuardTop]: GuardTop[K] }; whole: boolean; M: CamMatrices | null; h: number }>({ now: 0, amp: 0, tower: { id: '', x: 0, y: 0, top: 0, r: 0, small: true }, whole: true, M: null, h: 1 });
  const guardPole = useRef<HandPole>({ x: 0, y: 0, base: 0, P: 1 });
  const guardTopFn = useRef((id: string) => {
    const m = model.current, q = guardAt.current, tw = m?.towers.get(id);
    if (m == null || tw === undefined) return null;
    const t = q.tower;
    t.id = id; t.x = tw.x; t.y = tw.y; t.top = groundAt(m, tw.x, tw.y, q.amp) + anim.current.heightAt(id, q.now) * (1 - (guards.current.sink.get(id) ?? 0)) + (tw.conquered ? 0.1 : Math.max(TOWER_CAP, GUARD_STAND * tw.r));
    t.r = tw.r; t.small = tw.small === true || !anim.current.settled(id, q.now);
    return t;
  });
  /** 2026-12-26 — how much of a guardian shows (`guardLod`): by his tower's radius on the screen where he stands; off the picture nothing (no allocation: hundreds per frame). */
  const guardLookFn = useRef((p: GuardianPose, r: number): GuardLod => {
    const q = guardAt.current, e = q.M?.viewProj;
    if (e === undefined || (q.whole && p.onTop)) return 0;
    const px = p.x, py = p.foot, pz = -p.y;
    const w = e[3]! * px + e[7]! * py + e[11]! * pz + e[15]!;
    if (w <= 1) return 0;
    if (Math.abs(e[0]! * px + e[4]! * py + e[8]! * pz + e[12]!) > w * 1.12 || Math.abs(e[1]! * px + e[5]! * py + e[9]! * pz + e[13]!) > w * 1.2) return 0;
    return guardLod((r * q.h) / (2 * Math.tan((FOV * Math.PI) / 360) * w), false, !p.onTop);
  });
  const guardGroundFn = useRef((x: number, y: number): number => { const m = model.current; return m === null ? 0 : groundAt(m, x, y, guardAt.current.amp); });
  const limits = useRef<CamLimits | null>(null);
  const vp = useRef<Viewport & { dpr: number }>({ w: 360, h: 480, dpr: 1 });
  const mats = useRef<CamMatrices | null>(null);
  const raf = useRef(0);
  /** 2026-12-25 — the frame asked for is a frame at rest (the sharp one, a walker's step): a flight or a gesture replaces it by the loop. */
  const rafRest = useRef(false);
  const frames = useRef(0);
  const status = useRef<'loading' | 'ready' | 'failed'>('loading');
  const firstAt = useRef(0);
  const compileMs = useRef(0);
  const level = useRef<M3Level>(0);
  const lostRef = useRef(false);
  const lastError = useRef('');
  const hoverKey = useRef('');
  const hovered = useRef<M3Target | null>(null);
  /** The mouse on the map (stage px; null: away, or touch): the story walkers' arrows appear near it. */
  /** Since when the mouse is near a story walker (by key): he blinks shortly when it comes. */
  const nearSince = useRef(new Map<string, number>());
  const mouseAt = useRef<{ readonly x: number; readonly y: number } | null>(null);
  /** The ground point of the last tap (map units) — where a region chosen by it starts its reveal. */
  const tapAt = useRef<{ x: number; y: number; t: number } | null>(null);
  const placed = useRef<{ readonly label: PlacedLabel; readonly target: M3Target | null }[]>([]);
  const proxies = useRef<{ readonly at: number; readonly index: PickIndex; readonly hMax: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  const gesture = useRef<Gesture | null>(null);
  const widths = useRef(new Map<string, number>());
  const fontFamily = useRef('system-ui, sans-serif');
  /* Until the first gesture or flight the camera follows the stage's size (the first fit). */
  const touched = useRef(false);
  /* r7 phase 2: frames since the hand-over (the first ones never count as slow), the last chained frame, the last cut sent. */
  const sinceReady = useRef(0);
  const lastTick = useRef<number | null>(null);
  const drawnAt = useRef(0);
  const late = useRef<LateFrames | null>(null);
  const sentCut = useRef('');
  /** Owner 2026-12-19: no labels on the 3D map (the one label is MapView's tooltip); the hover outline shown and the one fading out. */
  const olNow = useRef<{ ol: MapOutline | null; t0: number }>({ ol: null, t0: -1e9 });
  const olWas = useRef<{ ol: MapOutline | null; t0: number }>({ ol: null, t0: -1e9 });
  if ((olNow.current.ol?.key ?? '') !== (props.outline?.key ?? '')) {
    const tn = typeof performance === 'undefined' ? 0 : performance.now();
    olWas.current = { ol: olNow.current.ol, t0: tn };
    olNow.current = { ol: props.outline ?? null, t0: tn };
  }

  const measureVp = (): void => {
    const el = stage.current;
    if (el === null || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    vp.current = { w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)), dpr: dprOf(tierRef.current, window.devicePixelRatio || 1) };
  };
  const firstCam = (inp: Map3DInput, now: number): Cam3 => {
    const f = P.current.follow ?? P.current.startCut;
    if (f != null) return clamp(camOfCut(f, vp.current), now);
    return clamp(fitCam(P.current.startBox ?? inp.focusBox ?? inp.box, vp.current, 0, TILT_DEFAULT, upNow(now)), now);
  };
  /** r8 Part 3: how high above the plateau a fitted box reaches (the hills' tops stay in the picture). */
  const upNow = (now: number): number => { const m = model.current; return m === null ? 30 : 30 + 0.6 * Math.max(0, groundTop(m, anim.current.ampAt(now)) - AIM_H); };
  /** r8 Part 3: the ground point (x, y, height) under a screen point on a camera, or null (the sky). */
  const groundPoint = (c: Cam3, sx: number, sy: number): Vec3 | null => {
    const m = model.current;
    if (m === null) return null;
    const amp = ampNow(performance.now()), M = matricesOf(c, vp.current, m.span);
    const r = rayAt(M, vp.current, sx, sy);
    const t = rayGround(m.terrain, amp, r.o, r.d, M.far, groundTop(m, amp) + 1);
    if (t === null) return null;
    return [r.o[0] + r.d[0] * t, -(r.o[2] + r.d[2] * t), r.o[1] + r.d[1] * t];
  };
  /** The pivot of a turn: the ground under (sx, sy), else under the middle of the picture, else the target. */
  const pivotAt = (c: Cam3, sx: number, sy: number): Vec3 => groundPoint(c, sx, sy) ?? groundPoint(c, vp.current.w / 2, vp.current.h / 2) ?? [c.x, c.y, aimOf(c)];

  /* -- The loop ------------------------------------------------------------------------------------------------------------------ */

  const ampNow = (now: number): number => anim.current.ampAt(now);
  const heightNow = (tw: M3Tower, now: number): number => anim.current.heightAt(tw.id, now);

  const pickIndexNow = (now: number) => {
    const m = model.current;
    if (m === null) return null;
    const p = proxies.current;
    if (p !== null && (p.at === now || (!anim.current.busy(now) && p.at >= anim.current.until))) return p;
    const r = proxiesOf(m, (tw) => heightNow(tw, now), ampNow(now));
    proxies.current = { at: now, ...r };
    return proxies.current;
  };

  const clamp = (c: Cam3, now: number): Cam3 => {
    const m = model.current, L = limits.current;
    if (m === null || L === null) return c;
    const amp = ampNow(now);
    const solids = m.input.towers.map((tw) => ({ x: tw.x, y: tw.y, r: tw.r, top: groundAt(m, tw.x, tw.y, amp) + heightNow(tw, now) + TOWER_CAP }));
    /* r8 Part 3: aimed at the smoothed ground (the picture does not move; turns and the compass pivot on the ground). */
    return clampCam(c, L, (x, y) => groundAt(m, x, y, amp), solids, (x, y) => aimHeight(m, x, y, amp));
  };

  const levelCheck = () => {
    const c = cam.current, L = limits.current;
    if (c === null || L === null) return;
    const lv = levelOf(c.dist, L.steps);
    if (lv !== level.current) { level.current = lv; P.current.onLevel?.(lv); }
  };

  const kick = useCallback(() => {
    if (typeof requestAnimationFrame === 'undefined') return;
    /* 2026-12-25 (found measuring the island view): a flight that began while a frame at rest was asked for stood after one step —
       that frame does not chain the loop. Now it gives way to the loop. */
    if (raf.current !== 0) { if (!rafRest.current) return; cancelAnimationFrame(raf.current); }
    rafRest.current = false;
    raf.current = requestAnimationFrame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (why: M3FailReason, detail?: string) => {
    if (status.current === 'failed') return;
    status.current = 'failed';
    lastError.current = detail ?? why;
    P.current.onFail?.(why, detail);
  };

  /** One frame. Before the programs are compiled only the verified first frame (`first`) draws: nothing compiles on the main thread. */
  function drawFrame(now: number, first = false, sharp = false, feel = 0): void {
    const r = R.current, m = model.current;
    if (r === null || m === null || status.current === 'failed' || (status.current === 'loading' && !first)) return;
    let c = cam.current;
    if (c === null) return;
    /* Part E: a canvas that left the page or a lost context never gets a frame. 2026-12-27 (telemetry: "simple map, detached" from tablets
       that draw well — the map had just been left) — away from the page is no failure: nothing is drawn, and back on it `resize` asks again. */
    if (glCanvas.current === null || !glCanvas.current.isConnected) return;
    if (r.lost()) { lostRef.current = true; fail('lost'); return; }
    const f = flight.current;
    if (f !== null) {
      c = flightAt(f, now);
      cam.current = c;
      if (now >= f.t0 + f.ms) { flight.current = null; cam.current = clamp(f.to, now); c = cam.current; levelCheck(); }
    }
    /* Moving frames at a lower pixel ratio, the frame at rest at the device's (r8 Part 4). */
    const v = { ...vp.current, dpr: feel > 0 ? feel : pacedDpr(sharp || first ? vp.current.dpr : dprMoving(tierRef.current, vp.current.dpr), framePace.step, sharp || first) };
    const M = matricesOf(c, v, m.span);
    mats.current = M;
    const L = limits.current;
    const ratio = L === null ? 1 : c.dist / L.islandDist;
    /* 2026-12-25 — the whole island in view (the camera at the island's distance) or a region of regions: the people stand. */
    walk.current.hold(m.input.level < 2 || (L !== null && levelOf(c.dist, L.steps) === 0), now);
    const d0 = detailOf(ratio, m.input.level);
    const detail = P.current.figures === false && d0.figures ? { ...d0, figures: false } : d0;
    const mouse = mouseAt.current, near = new Map<string, { ms: number; over: boolean }>();
    if (mouse === null) nearSince.current.clear();
    else for (const sw of walkersShown(m.input.walkers, tierRef.current)) {
      const { foot, head } = walkerOnScreen(sw, now, M);
      const d = head.w > 0 && foot.w > 0 ? walkerPxDistance(foot, walkerTop(sw, head), mouse.x, mouse.y) : Infinity;
      if (d > ARROW_NEAR) { nearSince.current.delete(sw.key); continue; }
      const since = nearSince.current.get(sw.key) ?? now;
      nearSince.current.set(sw.key, since);
      const tg = d <= WALKER_REACH.mouse ? pickAt(mouse.x, mouse.y, false).target : null;
      near.set(sw.key, { ms: now - since, over: tg?.kind === 'walker' && tg.id === sw.id });
    }
    /* 2026-12-24 (GUARDIANS-ORDER) — the guardians now: once per frame, read by the GPU part, the overlay (their lights) and picking. */
    const gIn = m.input.guardians, gf = guards.current;
    if (gIn !== undefined || gf.n > 0 || gf.nFlowers > 0 || gf.sink.size > 0 || gf.nRuns > 0) {
      /* A new input starts its changes here (once per key); while something of theirs moves, frames follow (`anim.hold`). */
      gf.input(gIn, now, motionRef.current);
      anim.current.hold(gf.until(gIn, motionRef.current));
      const ga = guardAt.current;
      ga.now = now; ga.amp = ampNow(now); ga.M = M; ga.h = v.h; ga.whole = wholeWorld(m.input.level, (L?.wholeDist ?? c.dist) / Math.max(1e-6, c.dist));
      gf.frame(gIn, now, motionRef.current, guardTopFn.current, guardGroundFn.current, guardLookFn.current);
      /* His size by the px he stands UPRIGHT at the camera's target (from above a standing person is foreshortened). */
      const a0 = projectGround(M, v, c.x, c.y, aimOf(c)), a1 = projectGround(M, v, c.x, c.y, aimOf(c) + 10);
      guardDraw.current.height = guardHeight(10 / Math.max(1e-3, Math.abs(a1.y - a0.y)), tierRef.current);
    }
    const guardOn = gf.n + gf.nFlowers + gf.sink.size !== 0;
    try {
      const t0 = performance.now();
      r.frame({ model: m, anim: anim.current, now, walk: walk.current, cam: M, yaw: c.yaw, vp: v, detail, motion: motionRef.current, ripple: motionRef.current === 'full', highlight: P.current.highlight ?? null, sharp: sharp || first, focus: { x: c.x, y: c.y, dist: c.dist }, near,
        guardians: guardOn ? guardDraw.current : null,
        outline: { now: olNow.current.ol, nowA: outlineAlpha(now - olNow.current.t0, motionRef.current !== 'off'), was: olWas.current.ol, wasA: 1 - outlineAlpha(now - olWas.current.t0, motionRef.current !== 'off') } });
      frameMs.current = sharp || first ? { ...frameMs.current, sharp: performance.now() - t0 } : { ...frameMs.current, moving: performance.now() - t0 };
      lastDpr.current = v.dpr;
    } catch (e) {
      fail('draw', e instanceof Error ? e.message : String(e));
      return;
    }
    frames.current += 1;
    const err = r.failed();
    /* The first frame is judged where it is asked for (below): a lost context looks like a program that failed. */
    if (err !== null) { if (!first) fail('compile', err); return; }
    try {
      drawOverlay(now, M);
    } catch (e) {
      fail('draw', e instanceof Error ? e.message : String(e));
      return;
    }
    compassBtn.current?.style.setProperty('--m3-yaw', `${(-c.yaw).toFixed(4)}rad`);
    /* 2026-12-24 (GUARDIANS-ORDER §9): the compass appears only while the map is turned (or tilted away from the default). */
    if (compassBtn.current !== null) { const turned = P.current.following !== true && (Math.abs(Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw))) > 0.035 || Math.abs(c.tilt - TILT_DEFAULT) > 0.035); if (compassBtn.current.hidden === turned) compassBtn.current.hidden = !turned; }
    placeBox(now, M);
    placePin(M);
  }

  /** Point 5: the tapped thing's place on the screen, sent while it changes (the tooltip follows the map, not the finger). */
  function placePin(M: CamMatrices): void {
    const q = pin.current, f = P.current.onPin;
    if (q === null || f === undefined) return;
    const p = projectGround(M, vp.current, q[0], q[1], q[2]);
    const on = p.w > 0 && p.x >= 0 && p.y >= 0 && p.x <= vp.current.w && p.y <= vp.current.h;
    const k = `${p.x.toFixed(1)},${p.y.toFixed(1)},${on}`;
    if (k === pinSent.current) return;
    pinSent.current = k;
    f(p.x, p.y, on);
  }

  function tick(now: number): void {
    raf.current = 0;
    drawFrame(now);
    /* Loading: no frames (the first one comes with the read-back); failed: none at all. */
    if (status.current !== 'ready') return;
    const busy = flight.current !== null || anim.current.busy(now) || basins3D.busy(now) || talks.current.busy(now) || now - Math.max(olNow.current.t0, olWas.current.t0) < OUTLINE_FADE_MS + 20 || gesture.current !== null;
    if (status.current === 'ready') {
      sinceReady.current += 1;
      /* Only chained frames count (one frame after a pause says nothing), and never the first frames after the hand-over. */
      const ms = late.current?.next(lastTick.current !== null && sinceReady.current > 3 ? { from: lastTick.current, free: drawnAt.current, to: now } : null) ?? null;
      if (ms !== null) {
        P.current.onFrameTime?.(ms, now);
        /* 2026-12-27 — too slow for this device: fewer pixels first, the simple map only when that did not help. */
        if (framePace.feed(ms)) P.current.onPace?.(framePace.step);
      }
      drawnAt.current = performance.now();
      lastTick.current = busy ? now : null;
      if (!busy) reportCut();
    }
    if (busy) { kick(); return; }
    scheduleSharp();
  }

  /**
   * r8 Part 4 — once nothing has moved for a moment (wheel steps, a gesture's end, a flight's end), one frame at the device DPR:
   * close up the finer terrain patch and border field are built first. It stays until the next movement (no idle frames).
   */
  function scheduleSharp(): void {
    if (typeof window === 'undefined') return;
    if (sharpTimer.current !== 0) window.clearTimeout(sharpTimer.current);
    sharpTimer.current = window.setTimeout(() => {
      sharpTimer.current = 0;
      if (raf.current !== 0 || gesture.current !== null || flight.current !== null || status.current !== 'ready') return;
      rafRest.current = true;
      raf.current = requestAnimationFrame((now) => {
        raf.current = 0;
        const m = model.current, c = cam.current;
        if (m !== null && c !== null && step('fine', () => applyFine(m, fineWant(m, c.x, c.y, c.dist, vp.current.h, FOV)))) proxies.current = null;
        drawFrame(now, false, true);
        schedulePulse();
      });
    /* 2026-12-28: a device already drawing with fewer pixels waits longer — the picture at rest must not fall between two swipes. */
    }, framePace.step > 0 ? 450 : 180);
  }

  /** Round 4 — the slow pulse of contested fields at rest (stops with any movement, reduced motion, or no contested field). */
  function schedulePulse(): void {
    if (typeof window === 'undefined') return;
    if (pulseTimer.current !== 0) window.clearTimeout(pulseTimer.current);
    pulseTimer.current = 0;
    const inp = model.current?.input;
    /* Round 3 part B: the station breathes too — the learner's pulses along the way (smooth, ~30 a second), fading towers' amber (slow). */
    /* 2026-12-24 (MOTION-ORDER §4 "the world rests") — at rest only walking people bring frames: no turning gems, no breathing fields,
       no pulses along the station's way any more (loops). */
    const travel = false;
    /* Feedback 2026-12-19 (points 7 + 9): the hubs' gems turn and the story walkers walk at rest too — frames at a calm rate (the phone
       slower); nothing with reduced motion (they stand still then). */
    /* 2026-12-25: and only while their clock runs (the whole island in view: they stand — no frames). */
    const walkers = !walk.current.still && inp !== undefined && walkersShown(inp.walkers, tierRef.current).some((w) => w.waits === undefined && w.points.length >= 4);
    const gems = false;
    const breathe = false;
    if (motionRef.current !== 'full' || (!travel && !breathe && !walkers && !gems && !anim.current.walking(performance.now()))) return;
    pulseTimer.current = window.setTimeout(() => {
      pulseTimer.current = 0;
      if (raf.current !== 0 || gesture.current !== null || flight.current !== null || status.current !== 'ready' || sharpTimer.current !== 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      /* Under a place of the stage: nothing is drawn (a software renderer would pile frames up); looked at again in a moment. */
      if (!seenCanvas(glCanvas.current)) { pulseTimer.current = window.setTimeout(schedulePulse, REST_LOOK_MS); return; }
      rafRest.current = true;
      raf.current = requestAnimationFrame((now) => { raf.current = 0; drawFrame(now, false, true); schedulePulse(); });
    /* 2026-12-24 (the mood): contested fields breathe at ~0.3 Hz now — three sharp frames a second are enough (was six). */
    }, travel ? 33 : walkers || anim.current.walking(performance.now()) ? (tierRef.current === 'phone' ? 66 : 40) : gems ? (tierRef.current === 'phone' ? 100 : 66) : 330);
  }

  /** The settled camera as a cut, once per change (leading); never while following. */
  function reportCut(): void {
    const c = cam.current, f = P.current.onCamera;
    if (c === null || f === undefined || P.current.following === true || gesture.current !== null) return;
    const k = cutOf(c, vp.current);
    const key = [k.cx, k.cy, k.rot, k.fore, k.spanW, k.spanH].map((x) => x.toFixed(2)).join(',');
    if (key === sentCut.current) return;
    sentCut.current = key;
    f(k);
  }

  /* -- Overlay: labels, connectors, stops ------------------------------------------------------------------------------------------ */

  function measure(ctx: CanvasRenderingContext2D, text: string, px: number, bold: boolean): number {
    const k = `${px}${bold ? 'b' : ''}|${text}`;
    let w = widths.current.get(k);
    if (w === undefined) { ctx.font = `${bold ? 600 : 500} ${px}px ${fontFamily.current}`; w = ctx.measureText(text).width; widths.current.set(k, w); if (widths.current.size > 4000) widths.current.clear(); }
    return w;
  }

  function drawOverlay(now: number, M: CamMatrices): void {
    const cv = overlay.current, m = model.current;
    if (cv === null || m === null) return;
    const v = vp.current;
    const dpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
    const W = Math.round(v.w * dpr), H = Math.round(v.h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = cv.getContext('2d');
    if (ctx === null) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v.w, v.h);
    const inp = m.input, pal = inp.palette;
    const amp = ampNow(now);
    const pk = pickIndexNow(now);
    const minSide = Math.min(v.w, v.h);
    const cands: LabelCand[] = [];
    const targets = new Map<string, M3Target | null>();
    const texts = new Map<string, { lines: readonly string[]; sub: string; px: number; badge: M3Badge | null; dim: boolean }>();

    /* Region names: named when forced, or when the region is big enough on the screen and its parent fills much of it. */
    const pxRadius = new Map<string, number>();
    for (const rg of inp.regions) {
      const h = groundAt(m, rg.at[0], rg.at[1], amp) + 2;
      const a = projectGround(M, v, rg.at[0], rg.at[1], h), b = projectGround(M, v, rg.at[0] + rg.radius, rg.at[1], h);
      pxRadius.set(rg.key, a.w > 0 && b.w > 0 ? Math.hypot(b.x - a.x, b.y - a.y) : 0);
    }
    for (const rg of inp.regions) {
      if (rg.name.length === 0) continue;
      const h = groundAt(m, rg.at[0], rg.at[1], amp) + 2;
      const p = projectGround(M, v, rg.at[0], rg.at[1], h);
      if (p.w <= 0) continue;
      const pr = pxRadius.get(rg.key) ?? 0, parentR = rg.parent === null ? Infinity : pxRadius.get(rg.parent) ?? 0;
      if (!rg.force && !(pr >= 46 && parentR >= minSide * 0.45)) continue;
      const lines = rg.name;
      const w = Math.max(...lines.map((l) => measure(ctx, l, NAME_PX, true)), rg.sub.length > 0 ? measure(ctx, rg.sub, SUB_PX, false) : 0) + 8;
      const hText = lines.length * (NAME_PX + 2) + (rg.sub.length > 0 ? SUB_PX + 2 : 0) + 4;
      const key = `r:${rg.key}`;
      const hidden = pk !== null && occluded(pk.index, m.terrain, amp, pk.hMax, M.eye, [rg.at[0], h + 3, -rg.at[1]]);
      cands.push({
        key, prio: PRIO.region, x: p.x, y: p.y, lift: 0,
        variants: rg.badge !== null ? [{ w: Math.max(w, BADGE_W + 8), h: hText + BADGE_H + 4 }, { w, h: hText }] : [{ w, h: hText }],
        roam: rg.force, hidden, dimHidden: true, budgeted: false
      });
      targets.set(key, { kind: 'region', key: rg.key });
      texts.set(key, { lines, sub: rg.sub, px: NAME_PX, badge: rg.badge, dim: rg.dim });
    }

    /* Tower names (budgeted), the chosen and the hovered first. */
    const hov = hovered.current;
    for (const tw of inp.towers) {
      if (tw.namePrio === null && tw.id !== inp.chosen && !(hov?.kind === 'tower' && hov.id === tw.id)) continue;
      if (tw.label.length === 0) continue;
      const top = groundAt(m, tw.x, tw.y, amp) + heightNow(tw, now) + TOWER_CAP;
      const p = projectGround(M, v, tw.x, tw.y, top);
      if (p.w <= 0 || p.x < -40 || p.y < -40 || p.x > v.w + 40 || p.y > v.h + 40) continue;
      const isHov = hov?.kind === 'tower' && hov.id === tw.id;
      const prio = tw.id === inp.chosen ? PRIO.chosen : isHov ? PRIO.hovered : tw.attackable ? PRIO.attackable : PRIO.rest;
      const key = `t:${tw.id}`;
      const hidden = pk !== null && occluded(pk.index, m.terrain, amp, pk.hMax, M.eye, [tw.x, top + 0.5, -tw.y], (q) => q.target.kind === 'tower' && q.target.id === tw.id);
      const w = measure(ctx, tw.label, TOWER_PX, tw.id === inp.chosen) + 8;
      cands.push({ key, prio: prio + (tw.namePrio ?? 0) * 0.01, x: p.x, y: p.y, lift: 6, variants: [{ w, h: TOWER_PX + 5 }], roam: false, hidden, dimHidden: false, budgeted: prio >= PRIO.attackable });
      targets.set(key, { kind: 'tower', id: tw.id });
      texts.set(key, { lines: [tw.label], sub: '', px: TOWER_PX, badge: null, dim: tw.dim });
    }
    const obstacles: ScreenBox[] = [];
    const cb = compassBtn.current?.getBoundingClientRect(), sb = stage.current?.getBoundingClientRect();
    if (cb !== undefined && sb !== undefined && cb.width > 0) obstacles.push([cb.left - sb.left - 4, cb.top - sb.top - 4, cb.right - sb.left + 4, cb.bottom - sb.top + 4]);
    /* Owner 2026-12-19 (refined): NO LABELS ON THE MAP — the one label is MapView's tooltip next to the pointer. */
    const out: PlacedLabel[] = [];
    void cands; void obstacles; void hov;
    const fadeOf = (_key: string): number => 0;

    /* Connectors (a chevron across the border) and stops (small badges at towers). */
    const ink = pal.ink, halo = pal.surface;
    for (const cn of inp.connectors) {
      const h = groundAt(m, cn.x, cn.y, amp) + 1;
      const a = projectGround(M, v, cn.x, cn.y, h), b = projectGround(M, v, cn.x + Math.cos(cn.angle) * 10, cn.y + Math.sin(cn.angle) * 10, h);
      if (a.w <= 0) continue;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(ang);
      ctx.globalAlpha = 0.35 + 0.5 * Math.min(1, cn.weight);
      ctx.fillStyle = css(halo, 0.85);
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = css(ink); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (cn.dir === 0) { ctx.moveTo(-6, 0); ctx.lineTo(6, 0); }
      else { const d = cn.dir; ctx.moveTo(-3 * d, -4.5); ctx.lineTo(3 * d, 0); ctx.lineTo(-3 * d, 4.5); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const st of inp.stops) {
      const p = projectGround(M, v, st.x, st.y, groundAt(m, st.x, st.y, amp) + 4);
      if (p.w <= 0) continue;
      ctx.fillStyle = css(st.missing === true ? [196, 62, 48] : st.colour);
      ctx.strokeStyle = css(halo); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (st.mark !== undefined) {
        ctx.fillStyle = css(halo); ctx.font = `700 ${SUB_PX - 1}px ${fontFamily.current}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(st.mark, p.x, p.y + 0.5);
      }
    }
    /* 2026-12-25 (owner) — a story or laboratory not open yet: the closed badge (the people's lock on a disc) at the top right of its building
       (fixed size); none while the building is too small on the screen to be seen (BADGE_MIN px half width): no lock floating alone. */
    /* 2026-12-26 (owner) — a finished laboratory carries the done badge (✓) at the same place. */
    for (const l of inp.labs) {
      const done = l.stage >= LAB_STAGES;
      if (l.closed !== true && !done) continue;
      const h = groundAt(m, l.x, l.y, amp) + labSize(l).flat * 0.9, p = projectGround(M, v, l.x, l.y, h), q = projectGround(M, v, l.x + labSize(l).half, l.y, h);
      const half = Math.hypot(q.x - p.x, q.y - p.y);
      if (p.w <= 0 || half < BADGE_MIN || p.x < -40 || p.y < -40 || p.x > v.w + 40 || p.y > v.h + 40) continue;
      const bx = p.x + Math.min(40, Math.max(10, 0.6 * half));
      if (l.closed === true) drawLockBadge(ctx, bx, p.y - 6, ink, halo, l.dim ? 0.6 : 1); else drawDoneBadge(ctx, bx, p.y - 6, halo, l.dim ? 0.6 : 1);
    }
    for (const b of inp.buildings) {
      if (b.closed !== true) continue;
      const g = groundAt(m, b.x, b.y, amp), sz = buildingSize(b), p = projectGround(M, v, b.x, b.y, g + sz.h + 2), q = projectGround(M, v, b.x + sz.half, b.y, g + sz.h + 2);
      if (p.w <= 0 || Math.hypot(q.x - p.x, q.y - p.y) < BADGE_MIN || p.x < -40 || p.y < -40 || p.x > v.w + 40 || p.y > v.h + 40) continue;
      drawLockBadge(ctx, p.x + 10, p.y - 8, ink, halo, b.dim ? 0.6 : 1);
    }

    /*
      2026-12-24 (GUARDIANS-ORDER §3, §6): the small warm light running along the paths, then every guardian's life over his head —
      soft lights at a fixed size on the screen (readable with 20 questions; the GPU draws only his figure). Where each stood is kept
      for picking (`guardSpots`: feet and the lights' top).
    */
    const gf = guards.current, gh = guardDraw.current.height, spots = guardSpots.current;
    for (let i = 0; i < gf.nRuns; i += 1) {
      const d = gf.runs[i]!, p = projectGround(M, v, d.x, d.y, groundAt(m, d.x, d.y, amp) + 2);
      if (p.w > 0) drawRunLight(ctx, p.x, p.y, d.a, d.s, pal.dark);
    }
    let ns = 0;
    for (let i = 0; i < gf.n; i += 1) {
      const p = gf.poses[i]!, mk = gf.marks[i] ?? null;
      if (p.here <= 0.01) continue;
      if (gf.lods[i] === 1) {
        /* Too small for a figure: a dot of his colour just over the tower (a won one's sign is its banner). */
        if (mk === null || mk.banner === true) continue;
        const at = projectGround(M, v, p.x, p.y, p.foot + 2), D = guardDotPx(((m.towers.get(p.tower)?.r ?? 0) * v.h) / (2 * Math.tan((FOV * Math.PI) / 360) * Math.max(1, at.w)));
        drawGuardDot(ctx, at.x, at.y - D * 0.7, D, guardDraw.current.colours(i).body, pal.dark);
        continue;
      }
      const foot = projectGround(M, v, p.x, p.y, p.foot), top = projectGround(M, v, p.x, p.y, p.foot + poseHeight(gh, p) * GUARD_TOP);
      if (foot.w <= 0 || top.w <= 0) continue;
      const u = lightUnit(Math.max(0, foot.y - top.y)), ly = top.y - LIGHTS_UP - u * 0.5;
      const s = spots[ns] ?? (spots[ns] = { tower: '', i: 0, fx: 0, fy: 0, tx: 0, ty: 0, on: false, x: 0, y: 0, u: 0, w: 0, fit: 0 });
      s.tower = gf.towers[i] ?? p.tower; s.i = i; s.fx = foot.x; s.fy = foot.y; s.tx = top.x; s.ty = ly - u; s.on = p.onTop;
      s.x = top.x; s.y = ly; s.u = u; s.w = mk === null || mk.banner === true ? 0 : lightsWidth(gf.totals[i] ?? 0, u);
      /* With the banner in his hand his top is the pole's (a masterly tower's star over it): what stands above him stands above it. */
      const pole = mk?.banner === true ? gf.bannerAt(p.tower, gh, guardPole.current) : null;
      if (pole !== null) s.ty = Math.min(top.y, projectGround(M, v, pole.x, pole.y, pole.base + pole.P * 1.06).y - (starred(m.towers.get(p.tower)) ? 8 : 0));
      ns += 1;
    }
    guardN.current = ns;
    /* Lives side by side (the gathered circle) give way to each other, then are drawn. */
    fitLives(spots, ns);
    for (let k = 0; k < ns; k += 1) {
      const s = spots[k]!, p = gf.poses[s.i]!, mk = gf.marks[s.i] ?? null;
      /* 2026-12-25 — the dots may wrap into rows: the top for picking is the top row's. */
      if (mk === null || mk.banner === true) continue;
      s.ty = Math.min(s.ty, s.y - lightsTop(gf.totals[s.i] ?? 0, s.u, s.fit) - s.u * 0.5);
      drawLights(ctx, s.x, s.y, s.u, gf.lights[s.i] ?? 0, gf.totals[s.i] ?? 0, p.alpha * p.here, mk.bright ?? 0, pal.dark, s.fit);
    }

    /* Owner 2026-12-20: an arrow over a story walker when the mouse comes near (touch: always) — this story can be followed now. A
       man whose story still lacks required towers has none. */
    const touchOnly = typeof window !== 'undefined' && (window.matchMedia?.('(hover: none)').matches ?? false);
    for (const sw of walkersShown(inp.walkers, tierRef.current)) {
      const { foot, head } = walkerOnScreen(sw, now, M);
      if (head.w <= 0 || foot.w <= 0) continue;
      /*
        2026-12-24 (GUARDIANS-ORDER §7 — replaces the round badge with the story's initials): her sign over her head — a small speech
        bubble (one can talk to her now, on every level) or a small lock (not yet: inside her story's region, or when one is close).
        With a sign there is no arrow (the bubble says it); without one (a host that gives none) the arrow as before.
      */
      if (signOf(sw, foot, head)) { drawTalkNow(ctx, head.x, head.y - TALK_UP, talks.current.look(sw.id, sw.talk!, now, motionRef.current), ink, halo); continue; }
      if (sw.talk !== undefined) continue;
      if (sw.waits !== undefined) continue;
      const at = mouseAt.current, a = arrowAt(at === null ? null : walkerPxDistance(foot, head, at.x, at.y), touchOnly);
      if (a <= 0) continue;
      /* MOTION-ORDER §1.6 — the arrow stands still (its bob was a loop). */
      const x = head.x, y = head.y - 7;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - 11, y - 12); ctx.lineTo(x - 4.5, y - 12); ctx.lineTo(x - 4.5, y - 24); ctx.lineTo(x + 4.5, y - 24); ctx.lineTo(x + 4.5, y - 12); ctx.lineTo(x + 11, y - 12);
      ctx.closePath();
      ctx.lineJoin = 'round'; ctx.strokeStyle = css(halo); ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = css(pal.star); ctx.fill();
      ctx.strokeStyle = css(ink); ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* Labels. */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const kept: { label: PlacedLabel; target: M3Target | null }[] = [];
    for (const pl of out) {
      const tx = texts.get(pl.key);
      if (tx === undefined) continue;
      kept.push({ label: pl, target: targets.get(pl.key) ?? null });
      const alpha = (tx.dim ? 0.6 : 1) * fadeOf(pl.key);
      const isRegion = pl.key.startsWith('r:');
      const hasBadge = isRegion && tx.badge !== null && pl.variant === 0;
      let y = pl.box[1] + 2 + tx.px / 2 + 1;
      ctx.globalAlpha = alpha;
      for (const line of tx.lines) {
        ctx.font = `${isRegion || pl.key === `t:${inp.chosen}` ? 650 : 520} ${tx.px}px ${fontFamily.current}`;
        ctx.strokeStyle = css(halo, 0.92); ctx.lineWidth = 3.2; ctx.strokeText(line, pl.x, y);
        ctx.fillStyle = css(ink); ctx.fillText(line, pl.x, y);
        y += tx.px + 2;
      }
      if (tx.sub.length > 0) {
        ctx.font = `500 ${SUB_PX}px ${fontFamily.current}`;
        ctx.strokeStyle = css(halo, 0.92); ctx.lineWidth = 3; ctx.strokeText(tx.sub, pl.x, y);
        ctx.fillStyle = css(ink, 0.72); ctx.fillText(tx.sub, pl.x, y);
        y += SUB_PX + 2;
      }
      if (hasBadge && tx.badge !== null) {
        const b = tx.badge, x0 = pl.x - BADGE_W / 2, y0 = y - 1;
        ctx.fillStyle = css(halo, 0.95); ctx.fillRect(x0 - 1.5, y0 - 1.5, BADGE_W + 3, BADGE_H + 3);
        const cols: Rgb[] = [[47, 158, 87], [226, 170, 40], [150, 150, 150]];
        let x = x0;
        b.shares.forEach((s, i) => { const w = (BADGE_W * s) / 100; ctx.fillStyle = css(cols[i]!); ctx.fillRect(x, y0, w, BADGE_H); x += w; });
      }
    }
    ctx.globalAlpha = 1;
    placed.current = kept;
    if (debug) (globalThis as { __m3Labels?: unknown }).__m3Labels = out;
  }

  /*
    2026-12-24 (order "information above the thing", §3) — THE MAP'S ONE BOX over its thing, in every frame (no React state): a tower's
    top, Start, a laboratory's roof, a person's head (also while walking), a path's middle, a ground point. Never clamped, flipped or moved
    inwards: pushed out of the picture with its thing, it leaves the picture with it; behind the camera it hides.
  */
  function placeBox(now: number, M: CamMatrices): void {
    placeOne(now, M, P.current.box ?? null);
    placeOne(now, M, P.current.arrow ?? null);
    const names = P.current.names ?? [];
    for (const nm of names) placeOne(now, M, nm);
    if (names.length > 0) declutterAbove(names.map((nm) => nm.el.current), [P.current.box?.el.current ?? null, P.current.arrow?.el.current ?? null]);
    placeTrace(now, M);
  }
  /** The next step on the ground (a ring; a path and the ring at its end); behind the camera the line breaks. */
  function placeTrace(now: number, M: CamMatrices): void {
    const tr = P.current.trace ?? null, el = tr?.el.current ?? null, m = model.current, st = stage.current;
    if (tr === null || el === null || m === null || st === null) return;
    const v = vp.current, amp = ampNow(now);
    const at = (x: number, y: number) => { const q = projectGround(M, v, x, y, groundAt(m, x, y, amp) + 1); return q.w > 0 ? q : null; };
    const pts = tracePoints(tr.target).map((q) => (q === null ? null : at(q[0], q[1])));
    writeTrace(el, st, pts);
  }
  function placeOne(now: number, M: CamMatrices, bx: MapBoxAt | null): void {
    const el = bx?.el.current ?? null, m = model.current, st = stage.current;
    if (bx === null || el === null || m === null || st === null) return;
    const v = vp.current, amp = ampNow(now), a = bx.anchor;
    let p: { x: number; y: number; w: number } | null = null;
    /* 2026-12-26 — its middle on the ground (the circle that stays free, `clearRing`) and the highest of who stands round it. */
    let mid: { readonly x: number; readonly y: number } | null = null, over = Infinity;
    if (a.kind === 'home') {
      const b = m.input.buildings.find((x) => x.kind === 'start') ?? m.input.hubs.find((x) => x.key === '~start');
      if (b !== undefined) { mid = b; p = projectGround(M, v, b.x, b.y, groundAt(m, b.x, b.y, amp) + TOWER_CAP * 2); }
    } else if (a.kind === 'tower') {
      const tw = m.towers.get(a.id);
      if (tw !== undefined) {
        mid = tw;
        const top = groundAt(m, tw.x, tw.y, amp) + heightNow(tw, now) + TOWER_CAP;
        p = projectGround(M, v, tw.x, tw.y, top);
        /*
          2026-12-26 (the owner: "show the panel a little bit higher so it isn't covering the tower itself") — above EVERYTHING of the
          tower as it is seen: the far rim of its top (from above it lies higher in the picture than the middle), the banner of a
          conquered one (never shorter than BANNER_MIN_PX) with its star.
        */
        if (p.w > 0) {
          let up = p.y;
          const r = tw.r * (tw.conquered ? PLAZA_R : 1);
          for (let i = 0; i < 8; i += 1) { const q = projectGround(M, v, tw.x + r * Math.cos((i * Math.PI) / 4), tw.y + r * Math.sin((i * Math.PI) / 4), top); if (q.w > 0) up = Math.min(up, q.y); }
          if (tw.conquered && tw.small !== true) up = Math.min(up, projectGround(M, v, tw.x, tw.y, top + BANNER_POLE * tw.r * 1.1).y, p.y - BANNER_MIN_PX[tierRef.current] - 4) - (starred(tw) ? 8 : 0);
          p = { ...p, y: up };
        }
      }
      /* 2026-12-24 (GUARDIANS §3): his guardian stands on the tower — the box and the arrow stand above his lights, never over his head. */
      const g = p === null ? undefined : guardSpots.current.slice(0, guardN.current).find((q) => q.tower === a.id && Math.abs(q.fx - p!.x) < 40);
      if (p !== null && g !== undefined) p = { ...p, y: Math.min(p.y, g.ty - 4) };
    } else if (a.kind === 'lab') {
      const l = m.input.labs.find((x) => x.id === a.id);
      const x = l?.x ?? a.x, y = l?.y ?? a.y;
      p = projectGround(M, v, x, y, groundAt(m, x, y, amp) + labSize(l).flat * 0.9);
    } else if (a.kind === 'walker') {
      const sw = walkersShown(m.input.walkers, tierRef.current).find((x) => x.id === a.id);
      if (sw !== undefined) { const { foot, head } = walkerOnScreen(sw, now, M); const top = walkerTop(sw, head); p = { x: top.x, y: top.y, w: Math.min(foot.w, head.w) }; }
      else p = projectGround(M, v, a.x, a.y, groundAt(m, a.x, a.y, amp) + 4);
    } else if (a.kind === 'lane') {
      const ln = m.input.laneLines?.get(a.id);
      if (ln !== undefined && ln.length >= 4) { const k = Math.floor(ln.length / 4) * 2; const x = ln[k]!, y = ln[k + 1]!; p = projectGround(M, v, x, y, groundAt(m, x, y, amp) + 1); }
      else p = projectGround(M, v, a.x, a.y, groundAt(m, a.x, a.y, amp) + 1);
    } else {
      p = projectGround(M, v, a.x, a.y, groundAt(m, a.x, a.y, amp) + 2);
      mid = a;
      /* 2026-12-26 — the guardians gathered round a chosen centre stand under its box, never behind it (as far as the box is wide). */
      const half = el.offsetWidth / 2 + 12, up = guardDraw.current.height * GUARD_TOP;
      over = p.y;
      for (const s of guards.current.standRound(a.x, a.y)) {
        const q = projectGround(M, v, s.x, s.y, groundAt(m, s.x, s.y, amp) + up);
        if (q.w > 0 && Math.abs(q.x - p.x) < half) over = Math.min(over, q.y - LIGHTS_UP - 14);
      }
      if (a.clear === undefined && over < p.y) p = { ...p, y: boxOver(p.x, p.y, over, el.offsetWidth, el.offsetHeight, v.w) };
    }
    /* 2026-12-26 (the owner: the centre, or the tower, "fully available to see it") — above the far rim of its rings, too. */
    const ring = p === null || p.w <= 0 || mid === null ? [] : clearRing(a, mid.x, mid.y);
    if (p !== null && ring.length > 0) {
      let foot = p.y;
      over = Math.min(over, p.y);
      for (const [x, y] of ring) { const q = projectGround(M, v, x, y, groundAt(m, x, y, amp) + 1); if (q.w > 0) { over = Math.min(over, q.y - 4); foot = Math.max(foot, q.y); } }
      p = { ...p, y: hangOver(el, p.x, p.y, over, foot, v.w, v.h) };
    } else if (el.dataset.aboveLacks !== undefined) delete el.dataset.aboveLacks;
    /* While its thing is on screen the box shifts sideways to stay inside the stage (its pointer still on the thing); off screen it goes along. */
    placeAbove(el, p === null ? null : { ...inParent(el, st, p.x, p.y), on: p.w > 0 }, undefined, { width: (el.offsetParent as HTMLElement | null)?.clientWidth ?? st.clientWidth });
    if (bx === P.current.box) st.dataset.m3Box = anchorKey(a);
  }

  /** A story walker on the screen: its feet and the top of its head. */
  function walkerOnScreen(sw: M3Walker, now: number, M: CamMatrices) {
    const m = model.current!, v = vp.current, q = walkerAt(sw, now, motionRef.current, walk.current), g = groundAt(m, q.x, q.y, ampNow(now));
    const perPx = ((2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, v.h)) * Math.max(1, cam.current?.dist ?? 1);
    return { foot: projectGround(M, v, q.x, q.y, g), head: projectGround(M, v, q.x, q.y, g + walkerHeight(perPx, tierRef.current) * (sw.waits === undefined ? 1 : SIT_H)) };
  }
  /**
   * The top of what answers the pointer: her sign over the head (GUARDIANS-ORDER §7: bubble or lock), else the arrow (a waiting man has
   * none: the head itself). The lock's place answers even while it is not drawn: the pointer coming near shows it.
   */
  const walkerTop = (sw: M3Walker, head: { readonly x: number; readonly y: number }) => ({ x: head.x, y: head.y - (sw.talk !== undefined ? TALK_UP + TALK_H / 2 : sw.waits === undefined ? 28 : 0) });
  /** 2026-12-24 (GUARDIANS-ORDER §7): her sign shows now — a bubble always; a lock inside her story's region, close up, or by the mouse. */
  const signOf = (sw: M3Walker, foot: { readonly x: number; readonly y: number }, head: { readonly x: number; readonly y: number }): boolean => {
    if (sw.talk === undefined) return false;
    const at = mouseAt.current;
    return talkShown(sw.talk, sw.here === true, foot.y - head.y, at !== null && walkerPxDistance(foot, walkerTop(sw, head), at.x, at.y) <= ARROW_NEAR);
  };

  /* -- Picking ----------------------------------------------------------------------------------------------------------------------- */

  /** The thing at a stage point (the map's order), with its box. */
  function pickAt(x: number, y: number, touch: boolean): { readonly target: M3Target | null; readonly box: ScreenBox | null } {
    const m = model.current, M = mats.current;
    if (m === null || M === null) return { target: null, box: null };
    const now = performance.now();
    const v = vp.current;
    /* 2026-12-24 (GUARDIANS-ORDER §3): a guardian — the nearest within reach of his body and lights (feet to the lights' top). While they
       stand gathered round a region's middle (a challenge) he goes before its name (`guardiansFirst`); else after the names. */
    const pk = pickIndexNow(now);
    const ray = rayAt(M, v, x, y);
    const amp = ampNow(now);
    let under: ReturnType<typeof raycast> | undefined;
    const hitNow = (): ReturnType<typeof raycast> => (under === undefined ? (under = pk === null ? null : raycast(pk.index, m.terrain, amp, pk.hMax, ray.o, ray.d, M.far)) : under);
    /* 2026-12-26 — one who is walking (to what is chosen, or home) never takes a tap from the tower right under the pointer. */
    const passes = (i: number): boolean => (guards.current.poses[i]?.step ?? -1) >= 0 && hitNow()?.proxy?.target.kind === 'tower';
    const guardNear = (): { readonly id: string; readonly d: number; readonly box: ScreenBox } | null => {
      let g: { readonly id: string; readonly d: number; readonly box: ScreenBox } | null = null;
      for (let i = 0, reach = touch ? GUARD_REACH.touch : GUARD_REACH.mouse; i < guardN.current; i += 1) {
        const s = guardSpots.current[i]!, d = walkerPxDistance({ x: s.fx, y: s.fy }, { x: s.tx, y: s.ty }, x, y);
        if (d <= reach && (g === null || d < g.d) && !passes(s.i)) g = { id: s.tower, d, box: [Math.min(s.fx, s.tx) - 8, s.ty, Math.max(s.fx, s.tx) + 8, s.fy] };
      }
      return g;
    };
    if (guardiansFirst(m.input.guardians?.marks)) {
      const g = guardNear();
      if (g !== null) return { target: { kind: 'guardian', id: g.id }, box: g.box };
    }
    /* 1 Region names and badges. */
    for (const k of placed.current) {
      if (k.target?.kind !== 'region') continue;
      const b = k.label.box;
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return { target: k.target, box: b };
    }
    /* A story walker goes before everything on the ground (it moves and stands in front; owner 2026-12-20: easier to click): the
       nearest whose body — feet to head and its arrow — lies within reach. In the outer part of the reach a tower right under the
       pointer still wins. */
    const walker = ((): { readonly id: string; readonly d: number; readonly box: ScreenBox } | null => {
      let best: { readonly id: string; readonly d: number; readonly box: ScreenBox } | null = null;
      for (const sw of walkersShown(m.input.walkers, tierRef.current)) {
        const { foot, head } = walkerOnScreen(sw, now, M);
        if (foot.w <= 0 || head.w <= 0) continue;
        const top = walkerTop(sw, head);
        const d = walkerPxDistance(foot, top, x, y);
        if (d <= (touch ? WALKER_REACH.touch : WALKER_REACH.mouse) && (best === null || d < best.d)) best = { id: sw.id, d, box: [head.x - 14, top.y, head.x + 14, foot.y] };
      }
      return best;
    })();
    const walkerHit = walker === null ? null : { target: { kind: 'walker', id: walker.id } as M3Target, box: walker.box };
    /* The guardian goes before his tower and a farther person (one tap, the nearest wins). The host maps him to his tower where no
       challenge runs. */
    const guard = guardNear();
    if (guard !== null && (walker === null || guard.d < walker.d)) return { target: { kind: 'guardian', id: guard.id }, box: guard.box };
    if (walker !== null && walker.d <= (touch ? WALKER_CLOSE.touch : WALKER_CLOSE.mouse)) return walkerHit!;
    /* 2 Things standing on the ground (raycast). */
    const hit = hitNow();
    if (walkerHit !== null && hit?.kind !== 'proxy') return walkerHit;
    /* 2026-12-19 (owner, evening, point 9): the ray meets the sea before any land (`waterUnder`: the rendered ground's height against
       the water plane) → water: nothing is picked, no tolerance reaches across the coast; the map takes it as one level up. */
    if (pk !== null && waterUnder(hit, ray.o, ray.d)) {
      const t = ray.d[1] < -1e-9 ? (SEA_Y - ray.o[1]) / ray.d[1] : 0;
      return { target: { kind: 'ground', x: ray.o[0] + ray.d[0] * t, y: -(ray.o[2] + ray.d[2] * t), water: true }, box: [x - 6, y - 6, x + 6, y + 6] };
    }
    if (hit?.kind === 'proxy' && hit.proxy !== null) return { target: hit.proxy.target, box: boxOfProxy(hit.proxy, M) };
    /* Touch: the nearest tower top or foot within reach. */
    if (touch && pk !== null) {
      let best: { d: number; k: number } | null = null;
      pk.index.items.forEach((q, k) => {
        if (q.kind !== 'cyl') return;
        const a = projectGround(M, v, q.x, q.y, q.h1), b = projectGround(M, v, q.x, q.y, q.h0 + 2);
        if (a.w <= 0) return;
        const d = polyDist([[a.x, a.y], [b.x, b.y]], x, y);
        if (d <= 22 && (best === null || d < best.d)) best = { d, k };
      });
      if (best !== null) { const q = pk.index.items[(best as { k: number }).k]!; return { target: q.target, box: boxOfProxy(q, M) }; }
    }
    /*
      3 Paths — 2026-12-24 (order §5 "paths can be tapped only from a tower"): no connector is a target; a lane or a route only while it is
      one of the chosen tower's own paths (`pathPick`), with a small reach beside the line. Without a chosen tower the tap goes to the ground.
      2026-12-26: the ways are part of the ground — a lane answers along its own line (`laneLines`); the ribbons are the station look's.
    */
    const pp = P.current.pathPick;
    const pxK = (2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, v.h);
    let bestR: { d: number; target: M3Target; rank: number } | null = null;
    const tryLine = (line: readonly number[], width: number, rank: number, target: M3Target): void => {
      const pts: [number, number][] = [];
      for (let i = 0; i + 1 < line.length; i += 2) {
        const p = projectGround(M, v, line[i]!, line[i + 1]!, groundAt(m, line[i]!, line[i + 1]!, amp) + 0.4);
        if (p.w > 0) pts.push([p.x, p.y]);
      }
      if (pts.length < 2) return;
      const d = polyDist(pts, x, y);
      const reach = Math.max(width / Math.max(1e-6, pxK * c3dist()) / 2, 2) + (touch ? 4 : 2);
      if (d <= reach && (bestR === null || rank > bestR.rank || (rank === bestR.rank && d < bestR.d))) bestR = { d, target, rank };
    };
    if (pp !== undefined && pp.size > 0) {
      if (m.input.ways !== undefined) for (const id of pp) { const ln = m.input.laneLines?.get(id); if (ln !== undefined) tryLine(ln, WAY_W.walked, 0, { kind: 'lane', id }); }
      for (const rb of m.input.ribbons) if (rb.target !== null && (rb.target.kind === 'lane' || rb.target.kind === 'route') && pp.has(rb.target.id)) tryLine(rb.points, rb.width, rb.rank, rb.target);
    }
    if (bestR !== null) return { target: (bestR as { target: M3Target }).target, box: [x - 10, y - 10, x + 10, y + 10] };
    /* 5 The ground. */
    /* Feedback 2026-12-19 (point 10): the towerless coastal margin is shore — like the water, one level up (no region spreads onto it). */
    if (hit?.kind === 'ground') return { target: { kind: 'ground', x: hit.x, y: hit.y, ...(isShore(m, hit.x, hit.y) ? { water: true } : {}) }, box: [x - 6, y - 6, x + 6, y + 6] };
    return { target: null, box: null };
  }

  const c3dist = (): number => cam.current?.dist ?? 1;

  function boxOfProxy(q: PickIndex['items'][number], M: CamMatrices): ScreenBox {
    const v = vp.current;
    const r = q.kind === 'cyl' ? q.r : Math.max(q.hx, q.hy);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const h of [q.h0, q.h1]) for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]] as const) {
      const p = projectGround(M, v, q.x + dx, q.y + dy, h);
      if (p.w <= 0) continue;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 0, 0];
  }

  /* -- Camera commands --------------------------------------------------------------------------------------------------------------- */

  const setCam = (c: Cam3) => {
    const now = performance.now();
    touched.current = true;
    flight.current = null;
    cam.current = clamp(c, now);
    kick();
  };

  const flyToCam = (to: Cam3) => {
    const from = cam.current;
    const now = performance.now();
    touched.current = true;
    const end = clamp(to, now);
    if (from === null) { cam.current = end; kick(); levelCheck(); return; }
    const ms = flightMs(from, end, motionRef.current);
    if (ms <= 0) { flight.current = null; cam.current = end; levelCheck(); }
    else flight.current = { from, to: end, t0: now, ms };
    kick();
  };

  const flyTo = (box: Box) => {
    const c = cam.current;
    const yaw = c?.yaw ?? 0, tilt = c?.tilt ?? TILT_DEFAULT;
    flyToCam(fitCamIn(box, vp.current, P.current.insetRef?.current ?? NO_INSET, yaw, tilt, upNow(performance.now())));
  };

  /** Where a tower's top or a shown lane's middle stands now (viewport px), or null. */
  const spot = (kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null => {
    const m = model.current, M = mats.current, st = stage.current;
    if (m === null || M === null || st === null || status.current !== 'ready') return null;
    const now = performance.now(), amp = ampNow(now), v = vp.current;
    let p: { x: number; y: number; w: number };
    if (kind === 'home') {
      /* 2026-12-22 (order A) — the house: the Start building, else the world's hub at Start */
      const b = m.input.buildings.find((x) => x.kind === 'start') ?? m.input.hubs.find((x) => x.key === '~start');
      if (b === undefined) return null;
      p = projectGround(M, v, b.x, b.y, groundAt(m, b.x, b.y, amp) + TOWER_CAP);
    } else if (kind === 'place') {
      const tw = m.towers.get(id);
      if (tw === undefined) return null;
      p = projectGround(M, v, tw.x, tw.y, groundAt(m, tw.x, tw.y, amp) + heightNow(tw, now) + TOWER_CAP);
    } else {
      /* 2026-12-25: a lane's own line. */
      const pts = m.input.laneLines?.get(id) ;
      if (pts === undefined || pts.length < 2) return null;
      const k = Math.floor(pts.length / 4) * 2;
      const x = pts[k]!, y = pts[k + 1]!;
      p = projectGround(M, v, x, y, groundAt(m, x, y, amp) + 1);
    }
    if (p.w <= 0 || p.x < 0 || p.y < 0 || p.x > v.w || p.y > v.h) return null;
    const r = st.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  };

  /* 2026-12-23 (STORY) — where she stands on the screen (viewport px, the middle of her figure); null: not on the map or not in view. */
  const walkerSpotOf = (story: string): { readonly x: number; readonly y: number } | null => {
    const m = model.current, M = mats.current, st = stage.current, sw = m?.input.walkers?.find((w) => w.id === story);
    if (m === null || M === null || st === null || sw === undefined) return null;
    const at = walkerOnScreen(sw, performance.now(), M);
    if (at.head.w <= 0 || at.foot.w <= 0) return null;
    const r = st.getBoundingClientRect();
    return { x: r.left + (at.foot.x + at.head.x) / 2, y: r.top + (at.foot.y + at.head.y) / 2 };
  };
  useImperativeHandle(ref, () => ({
    flyTo,
    spot,
    glideTo: (x: number, y: number, r: number) => flyTo([x - r, y - r, x + r, y + r]),
    fit: () => { const m = model.current; if (m !== null) flyTo(m.input.box); },
    compass: () => { const c = cam.current; if (c !== null) flyToCam(compassOf(c)); },
    stats: (): M3Stats => {
      const info = R.current?.info();
      return {
        frames: frames.current, calls: info?.calls ?? 0, triangles: info?.triangles ?? 0, ms: info?.ms ?? 0, tier: tierRef.current, dpr: lastDpr.current || vp.current.dpr,
        tierWhy: whyRef.current, pace: framePace.step, plain: P.current.plain === true, samples: info?.samples ?? 0, msMoving: frameMs.current.moving, msSharp: frameMs.current.sharp, fine: info?.fine === true,
        level: level.current, lost: lostRef.current, lastError: lastError.current, status: status.current,
        connected: glCanvas.current?.isConnected ?? false, backingW: glCanvas.current?.width ?? 0, backingH: glCanvas.current?.height ?? 0
      };
    },
    /* 2026-12-23 (STORY, C.6) — the camera goes down to her, travels with her, a tap ends both. */
    personAt: (story: string) => {
      const sw = walkersShown(model.current?.input.walkers, tierRef.current).find((w) => w.id === story);
      return sw === undefined ? null : walkerAt(sw, performance.now(), motionRef.current, walk.current);
    },
    downTo: (story: string) => {
      const m = model.current, sw = m?.input.walkers?.find((w) => w.id === story);
      if (m === null || sw === undefined) return 0;
      const q = walkerAt(sw, performance.now(), motionRef.current, walk.current);
      flyTo([q.x - STORY_NEAR, q.y - STORY_NEAR, q.x + STORY_NEAR, q.y + STORY_NEAR]);
      return flight.current?.ms ?? 0;
    },
    lead: (story: string | null, to: string | null) => {
      const m = model.current;
      if (story === null) {
        /* 2026-12-24 (owner: "she travels the whole time, she never stays at the tower") — released, she walks on from where she stands. */
        const was = led.current;
        led.current = null;
        if (m !== null && m.input.walkers !== undefined) {
          const now = performance.now(), all = m.input.walkers;
          const freed = ledWalkers(all, null, null).map((w) => {
            const old = was === null || w.id !== was.story ? undefined : all.find((x) => x.id === w.id);
            if (old === undefined) return w;
            const q = walkerAt(old, now, motionRef.current, walk.current);
            return { ...w, from: { s: alongTo(w.points, q.x, q.y), t: walk.current.at(now) } };
          });
          model.current = { ...m, input: { ...m.input, walkers: freed } };
        }
        kick();
        return 0;
      }
      const sw = m?.input.walkers?.find((w) => w.id === story), tw = to === null ? undefined : m?.towers.get(to) ?? m?.input.labs.find((l) => l.id === to);
      if (m === null || sw === undefined) return 0;
      const now = performance.now();
      /* From where she stands now (on her to-and-fro, or the end of her last leg) to the scene's tower — or stays where she is. */
      const here = walkerAt(sw, now, motionRef.current, walk.current), from = alongTo(sw.points, here.x, here.y);
      const end = tw === undefined ? from : alongTo(sw.points, tw.x, tw.y);
      if (tw !== undefined) flyTo([tw.x - STORY_NEAR * 2, tw.y - STORY_NEAR * 2, tw.x + STORY_NEAR * 2, tw.y + STORY_NEAR * 2]);
      const ms = Math.min(STORY_LEG_MAX, flight.current?.ms ?? 0);
      /* A laboratory stands beside her way (it runs through the story's towers only): she steps off it to its door and waits there. */
      const lab = to === null || m.towers.has(to) ? undefined : m.input.labs.find((l) => l.id === to);
      const off = lab === undefined ? null : (() => { const [wx, wy] = wayPoint(sw.points, end, lengthOf(sw.points)); return doorOf(lab, wx, wy, labSize(lab).half + WALKER_SIDE / 2); })();
      const lead: WalkerLead = { from, to: end, t0: now, ms, path: legPath(sw.points, here, from, end, off) };
      led.current = { story, lead };
      if (m.input.walkers !== undefined) model.current = { ...m, input: { ...m.input, walkers: ledWalkers(m.input.walkers, story, lead) } };
      kick();
      return ms;
    },
    skip: () => {
      const f = flight.current, now = performance.now();
      if (f !== null) { flight.current = null; cam.current = clamp(f.to, now); levelCheck(); }
      const l = led.current, m = model.current;
      if (l !== null && l.lead.t0 + l.lead.ms > now) {
        const lead: WalkerLead = { ...l.lead, ms: 0 };
        led.current = { story: l.story, lead };
        if (m !== null && m.input.walkers !== undefined) model.current = { ...m, input: { ...m.input, walkers: ledWalkers(m.input.walkers, l.story, lead) } };
      }
      /* 2026-12-24 (GUARDIANS-ORDER §4): the guardians' moments stand at their end too (gathered, the light arrived, gone, flowers up). */
      guards.current.skip(now);
      kick();
    },
    walkerSpot: (story: string) => walkerSpotOf(story),
    guardianSpot: (tower: string) => {
      const s = guardSpots.current.slice(0, guardN.current).find((q) => q.tower === tower), st = stage.current;
      if (s === undefined || st === null) return null;
      const r = st.getBoundingClientRect();
      return { x: r.left + (s.fx + s.tx) / 2, y: r.top + (s.fy * 2 + s.ty) / 3 };
    },
    /* With its aim height: `cameraTo` with it gives the very same picture (without it the eye would be re-aimed). */
    camera: () => { const c = cam.current; return c === null ? null : { x: c.x, y: c.y, dist: c.dist, yaw: c.yaw, tilt: c.tilt, ...(c.h === undefined ? {} : { h: c.h }) }; },
    cameraTo: (c: Cam3) => flyToCam(c),
    groundAt: (sx: number, sy: number) => { const c = cam.current; if (c === null || vp.current.w === 0) return null; const g = groundPoint(c, sx, sy); return g === null ? null : [g[0], g[1]] as const; },
    view: (): GroundView | null => {
      const c = cam.current, M = mats.current, v = vp.current;
      if (c === null || M === null || v.w === 0) return null;
      const mid = groundPoint(c, v.w / 2, v.h / 2);
      if (mid === null) return null;
      let x0 = mid[0], y0 = mid[1], x1 = mid[0], y1 = mid[1];
      for (const [sx, sy] of [[v.w * 0.08, v.h / 2], [v.w * 0.92, v.h / 2], [v.w / 2, v.h * 0.12], [v.w / 2, v.h * 0.92], [v.w * 0.08, v.h * 0.92], [v.w * 0.92, v.h * 0.92]] as const) {
        const g = groundPoint(c, sx, sy);
        if (g === null) continue;
        x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); y0 = Math.min(y0, g[1]); y1 = Math.max(y1, g[1]);
      }
      return { x0, y0, x1, y1, cx: mid[0], cy: mid[1] };
    },
    moving: () => gesture.current !== null || flight.current !== null,
    flyLeft: () => { const f = flight.current; return f === null ? 0 : Math.max(0, f.t0 + f.ms - performance.now()); },
    slideTo: (x: number, y: number) => { const c = cam.current; if (c !== null) flyToCam({ ...c, x, y }); },
    placeBoxes: () => { const M = mats.current; if (M !== null && flight.current === null) placeOne(performance.now(), M, P.current.box ?? null); kick(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  /* -- Input → model and animation targets ------------------------------------------------------------------------------------------- */

  useEffect(() => {
    const now = performance.now();
    if (model.current === null) measureVp();
    /* A story that became ready: its man stands up where he sits (never a jump). 2026-12-23 (STORY): she keeps leading her story. */
    const m = step('model-3d', () => modelOf(input.walkers === undefined ? input : { ...input, walkers: ledWalkers(keepWalkers(model.current?.input.walkers, input.walkers, walk.current.at(now)), led.current?.story ?? null, led.current?.lead ?? null) }, tierRef.current, model.current));
    model.current = m;
    proxies.current = null;
    const fc = input.focusBox !== null ? [(input.focusBox[0] + input.focusBox[2]) / 2, (input.focusBox[1] + input.focusBox[3]) / 2] : [(input.box[0] + input.box[2]) / 2, (input.box[1] + input.box[3]) / 2];
    const order = [...input.towers].sort((a, b) => Math.hypot(a.x - fc[0]!, a.y - fc[1]!) - Math.hypot(b.x - fc[0]!, b.y - fc[1]!));
    const a = anim.current;
    /* r9: before the heights (the first input shows its focus at once). */
    const tp = tapAt.current;
    a.setReveal(input.focus, input.focusBox, now, motionRef.current, tp !== null && performance.now() - tp.t < 3000 ? tp : null);
    /* Round 4: a change of ownership fades the ground like a change of focus (never an instant switch). */
    a.setOwn(input.own?.key ?? '', now, motionRef.current);
    a.setHeights(order.map((tw) => ({ id: tw.id, to: tw.height, disc: tw.discH, discs: tw.discs, conquered: tw.conquered })), now, motionRef.current, 120);
    a.setLabs(input.labs, now, motionRef.current);
    a.setAmp(input.reliefAmp, now, motionRef.current);
    a.setFigures(input.gather, input.figures, now, motionRef.current);
    /* Owner 2026-12-20: what is selected glides (gems, colours, lines). */
    if (motionRef.current === 'full') a.hold(now + GLIDE_MS + 120);
    limits.current = limitsOf(input.box, vp.current, m.typical, input.towers.map((tw) => [tw.x, tw.y] as const));
    if (cam.current === null) cam.current = firstCam(input, now);
    kick();
  }, [input, kick]);

  /* -- Mount: size, the lazy GPU part, the first verified frame ---------------------------------------------------------------------- */

  useEffect(() => {
    const el = stage.current, cv = glCanvas.current;
    if (el === null || cv === null) return;
    let gone = false;
    fontFamily.current = getComputedStyle(el).fontFamily || fontFamily.current;
    const resize = () => {
      const before = vp.current;
      measureVp();
      const m = model.current;
      if (m !== null && (before.w !== vp.current.w || before.h !== vp.current.h || limits.current === null)) limits.current = limitsOf(m.input.box, vp.current, m.typical, m.input.towers.map((tw) => [tw.x, tw.y] as const));
      if (m !== null && !touched.current && flight.current === null) cam.current = firstCam(m.input, performance.now());
      else if (cam.current !== null) cam.current = clamp(cam.current, performance.now());
      kick();
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(el);
    late.current = new LateFrames();
    const t0 = performance.now();
    let pixels = 0;
    const hasFailed = () => status.current === 'failed';
    /* Where the device was when it took the graphics away: told with the loss. */
    let at = 'programs';
    import('./gl/m3Gl').then(async (mod) => {
      if (gone) return;
      let refused = '';
      cv.addEventListener('webglcontextcreationerror', (e) => { refused = (e as WebGLContextEvent).statusMessage; }, { once: true });
      const r = mod.createMap3DRenderer(cv, tierRef.current, () => { lostRef.current = true; fail('lost', at); }, P.current.plain === true, P.current.plain === true || framePace.step >= 2);
      if (r === 'nowebgl') { fail('nowebgl', refused === '' ? undefined : refused); return; }
      R.current = r;
      compileMs.current = await r.ready;
      if (gone) return;
      /** On the page (again); false: this map is gone. */
      const onPage = async (): Promise<boolean> => { while (!gone && !cv.isConnected) await new Promise((go) => { setTimeout(go, 250); }); return !gone; };
      const twoFrames = () => new Promise<void>((res) => { requestAnimationFrame(() => requestAnimationFrame(() => res())); });
      /*
        2026-12-27 (telemetry: an Android tablet, a program "failed" without a word of the driver) — the device took the context away while
        the programs were made; the browser says so only a moment later. That is "lost", and lost is tried once more.
      */
      const compiled = async (): Promise<boolean> => {
        const err = r.failed();
        if (err === null) return true;
        await twoFrames();
        if (gone || hasFailed()) return false;
        if (r.lost()) { lostRef.current = true; fail('lost', `${at}: ${err}`); } else fail('compile', err);
        return false;
      };
      if (!(await compiled())) return;
      /* A stage without a size yet (a layout still settling): wait a few frames, never verify a 1×1 picture. */
      for (let i = 0; i < 30 && (el.clientWidth < 2 || el.clientHeight < 2); i += 1) {
        await new Promise<void>((res) => { requestAnimationFrame(() => res()); });
        if (gone) return;
      }
      await quietMoment(FIRST_QUIET_MS);
      if (!(await onPage())) return;
      resize();
      /* 2026-12-27 — small pictures first (`m3Pace.FEEL`): how large one may be on this device, before a long one costs us the graphics. */
      if (feels()) {
        const took: [number, number][] = [];
        for (const k of FEEL) {
          if (k >= vp.current.dpr) break;
          at = `feel=${k},ms=${took.map(([, ms]) => ms.toFixed(0)).join('/')}`;
          drawFrame(performance.now(), true, false, k);
          if (hasFailed() || !(await compiled())) return;
          let ms = Infinity;
          /* The first one also carries everything to the chip, and a sleeping chip wakes up slowly: the shortest counts. */
          for (let i = 0; i < 3 && !r.lost(); i += 1) { ms = Math.min(ms, r.again()); if (ms < 6) break; }
          if (r.lost()) { lostRef.current = true; fail('lost', at); return; }
          took.push([k, ms]);
          await twoFrames();
          if (gone || hasFailed()) return;
        }
        if (took.length === 2) framePace.atLeast(stepFor(took[0]!, took[1]!, vp.current.dpr, dprMoving(tierRef.current, vp.current.dpr)));
        at = `first,ms=${took.map(([, ms]) => ms.toFixed(0)).join('/')}`;
      }
      /*
        The first frame, drawn now and read back in the same task. 2026-12-27 (telemetry: an Android tablet gave one colour twice) — a
        picture of one colour is drawn again, twice; a context the device took away meanwhile reads as one colour, too: that is "lost".
      */
      for (let tries = 1; ; tries += 1) {
        if (!(await onPage())) return;
        step('first-frame', () => drawFrame(performance.now(), true));
        if (hasFailed() || !(await compiled())) return;
        let px: ReturnType<typeof r.verify>;
        try { px = r.verify(); } catch (e) { fail('blank', e instanceof Error ? e.message : String(e)); return; }
        if (px.painted > 0 && px.distinct >= 2) { pixels = px.painted; break; }
        if (r.lost()) { lostRef.current = true; fail('lost', at); return; }
        if (tries >= FIRST_TRIES) { fail('blank', `${px.painted}/${px.samples} ${px.facts}`); return; }
        await twoFrames();
        if (gone || hasFailed()) return;
      }
      status.current = 'ready';
      at = 'standing';
      firstAt.current = performance.now() - t0;
      levelCheck();
      P.current.onReady?.({ tier: tierRef.current, compileMs: compileMs.current, firstFrameMs: firstAt.current, pixels });
      kick();
    }, (e: unknown) => { if (!gone) fail('load', e instanceof Error ? e.message : String(e)); });
    return () => {
      gone = true;
      ro?.disconnect();
      late.current?.stop();
      late.current = null;
      if (raf.current !== 0) cancelAnimationFrame(raf.current);
      raf.current = 0;
      if (sharpTimer.current !== 0) window.clearTimeout(sharpTimer.current);
      sharpTimer.current = 0;
      if (pulseTimer.current !== 0) window.clearTimeout(pulseTimer.current);
      pulseTimer.current = 0;
      R.current?.dispose();
      R.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The chosen tower's buttons move with it; a highlight or the figures switch need a frame. */
  useEffect(() => { kick(); }, [anchorKey(props.box?.anchor ?? null), anchorKey(props.arrow?.anchor ?? null), traceKey(props.trace), (props.names ?? []).map((nm) => anchorKey(nm.anchor)).join(' '), props.highlight, props.figures, kick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { kick(); }, [props.outline?.key, kick]); // eslint-disable-line react-hooks/exhaustive-deps

  /* A followed camera: there (a flight; a cut with reduced motion). */
  useEffect(() => {
    const f = props.follow;
    if (f == null || model.current === null) return;
    flyToCam(camOfCut(f, vp.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.follow]);

  /* Wheel: not passive (the page must not scroll under the map). */
  useEffect(() => {
    const cv = overlay.current;
    if (cv === null) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (P.current.following === true) return;
      const c = cam.current, m = model.current, L = limits.current;
      if (c === null || m === null || L === null) return;
      const r = cv.getBoundingClientRect();
      const k = Math.exp(-Math.max(-120, Math.min(120, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY)) * 0.0022);
      /* r8 Part 3: towards the ground under the pointer (it stays under the pointer). */
      const sx = e.clientX - r.left, sy = e.clientY - r.top, gp = groundPoint(c, sx, sy);
      setCam(gp === null ? zoomCam(c, vp.current, m.span, L, k, sx, sy) : zoomAbout(c, L, gp, k));
      levelCheck();
    };
    cv.addEventListener('wheel', wheel, { passive: false });
    return () => cv.removeEventListener('wheel', wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Debug handle for checks (never in production paths unless asked). */
  useEffect(() => {
    if (!debug) return;
    const g = globalThis as { __m3?: unknown };
    g.__m3 = {
      cam: () => cam.current, setCam: (c: Cam3) => { setCam(c); }, limits: () => limits.current, frames: () => frames.current,
      pick: (x: number, y: number, touch = false) => pickAt(x, y, touch),
      project: (id: string) => {
        const m = model.current, M = mats.current;
        const tw = m?.towers.get(id);
        if (m === null || M === null || tw === undefined) return null;
        const now = performance.now();
        const foot = groundAt(m, tw.x, tw.y, ampNow(now)), h = heightNow(tw, now);
        const mid = projectGround(M, vp.current, tw.x, tw.y, foot + (h + TOWER_CAP) * 0.6);
        const top = projectGround(M, vp.current, tw.x, tw.y, foot + h + TOWER_CAP);
        return { x: mid.x, y: mid.y, top: { x: top.x, y: top.y }, w: mid.w };
      },
      visible: (id: string) => {
        const m = model.current, M = mats.current, pk = pickIndexNow(performance.now());
        const tw = m?.towers.get(id);
        if (m === null || M === null || tw === undefined || pk === null) return false;
        const now = performance.now(), amp = ampNow(now);
        const top = groundAt(m, tw.x, tw.y, amp) + heightNow(tw, now) * 0.6;
        return !occluded(pk.index, m.terrain, amp, pk.hMax, M.eye, [tw.x, top, -tw.y], (q) => q.target.kind === 'tower' && q.target.id === tw.id);
      },
      labels: () => placed.current.map((k) => k.label),
      stats: () => ({
        ...(R.current?.info() ?? {}), frames: frames.current, level: level.current, status: status.current, tier: tierRef.current, tierWhy: whyRef.current,
        dpr: lastDpr.current, dprRest: vp.current.dpr, msMoving: frameMs.current.moving, msSharp: frameMs.current.sharp
      }),
      /* r8 Part 4: n frames drawn back to back (moving or sharp), each until the GPU has finished — median ms (checks only). */
      bench: (n: number, sharp: boolean) => {
        const out: number[] = [];
        const gl = glCanvas.current?.getContext('webgl2');
        for (let i = 0; i < n; i += 1) { const t0 = performance.now(); drawFrame(performance.now(), false, sharp); gl?.finish(); out.push(performance.now() - t0); }
        out.sort((a, b) => a - b);
        return out[Math.floor(out.length / 2)] ?? 0;
      },
      model: () => model.current,
      flyTo: (b: Box) => flyTo(b), compass: () => { const c = cam.current; if (c !== null) flyToCam(compassOf(c)); },
      busy: () => flight.current !== null || anim.current.busy(performance.now()),
      highlight: () => [...(P.current.highlight ?? [])], following: () => P.current.following === true,
      aim: AIM_H,
      /* 2026-12-23 (STORY) — the people of the stories: who walks, where she stands on the screen, whether she leads her story now. */
      walkers: () => (model.current?.input.walkers ?? []).map((w) => { const q = walkerAt(w, performance.now(), motionRef.current, walk.current); return { id: w.id, led: w.lead !== undefined, x: Math.round(q.x), y: Math.round(q.y) }; }),
      walkerSpot: (id: string) => walkerSpotOf(id),
      /* 2026-12-25 — whether the people's clock stands now (the whole island in view) and its time. */
      walkClock: () => ({ still: walk.current.still, at: walk.current.at(performance.now()) }),
      /* 2026-12-24 (GUARDIANS-ORDER) — the guardians in the last frame (pose, lights) and where one stood on the screen (feet, lights' top). */
      guardians: () => { const gf = guards.current; return Array.from({ length: gf.n }, (_, i) => { const p = gf.poses[i]!; return { tower: gf.towers[i], lod: gf.lods[i], banner: gf.marks[i]?.banner === true, tone: gf.marks[i]?.tone ?? null, x: Math.round(p.x), y: Math.round(p.y), foot: Math.round(p.foot), onTop: p.onTop, here: p.here, alpha: p.alpha, scale: p.scale, lights: gf.lights[i] }; }); },
      guardSpot: (tower: string) => { const s = guardSpots.current.slice(0, guardN.current).find((q) => q.tower === tower); return s === undefined ? null : { foot: { x: s.fx, y: s.fy }, top: { x: s.tx, y: s.ty }, life: { x: s.x, y: s.y, u: s.u, w: s.w, fit: s.fit } }; },
      guardHeight: () => guardDraw.current.height, guardRuns: () => guards.current.nRuns, guardFlowers: () => guards.current.nFlowers, guardSink: () => Object.fromEntries(guards.current.sink),
      skip: () => { guards.current.skip(performance.now()); kick(); }
    };
    return () => { delete g.__m3; };
  });

  /* -- Pointer --------------------------------------------------------------------------------------------------------------------- */

  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = overlay.current?.getBoundingClientRect();
    return r === undefined ? [0, 0] : [e.clientX - r.left, e.clientY - r.top];
  };

  const announce = (target: M3Target | null, box: ScreenBox | null, how: M3How) => {
    if (how === 'hover') {
      const k = targetKey(target);
      if (k === hoverKey.current) return;
      hoverKey.current = k;
      hovered.current = target;
      kick();
    }
    P.current.onPoint?.(target, box, how);
  };

  /** Point 5: the world point of the thing last tapped (a tower's top, else the ground under the tap); null after a mouse pointing. */
  const pin = useRef<Vec3 | null>(null);
  const pinSent = useRef('');

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (P.current.following === true) return;
    const [x, y] = local(e);
    pointers.current.set(e.pointerId, { x, y, type: e.pointerType });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const c = cam.current;
    if (c === null) return;
    flight.current = null;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      const a = pts[0]!, b = pts[1]!;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      gesture.current = { kind: 'two', cam: c, x: mx, y: my, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), moved: 99, t0: performance.now(), touch: true, pivot: pivotAt(c, mx, my), fingers: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }] };
    } else {
      const orbit = e.pointerType === 'mouse' && (e.button === 2 || e.ctrlKey || e.shiftKey);
      /* r8 Part 3: a turn pivots on the ground under the cursor; a pan holds the ground under the finger (at its own height). */
      gesture.current = { kind: orbit ? 'orbit' : 'pan', cam: c, x, y, d0: 0, a0: 0, moved: 0, t0: performance.now(), touch: e.pointerType !== 'mouse', pivot: orbit ? pivotAt(c, x, y) : groundPoint(c, x, y) ?? undefined };
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const [x, y] = local(e);
    if (e.pointerType === 'mouse') { mouseAt.current = { x, y }; const ws = walkersShown(model.current?.input.walkers, tierRef.current); if (ws.length > 0 && (motionRef.current !== 'full' || ws.every((w) => w.waits !== undefined))) kick(); }
    const p = pointers.current.get(e.pointerId);
    const g = gesture.current, m = model.current, L = limits.current;
    if (p === undefined || g === null) {
      if (e.pointerType === 'mouse' && e.buttons === 0) { pin.current = null; const h = pickAt(x, y, false); announce(h.target, h.box, 'hover'); }
      return;
    }
    p.x = x; p.y = y;
    if (m === null || L === null) return;
    const v = vp.current;
    if (g.kind === 'two') {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return;
      const a = pts[0]!, b = pts[1]!;
      /* m3Gesture (2026-12-26): turn, tilt, pinch and pan at once, about the ground under them. */
      const f0 = g.fingers, P0 = g.pivot;
      if (f0 === undefined || P0 === undefined) return;
      if (g.began !== true && !twoStarted(f0[0], f0[1], a, b)) return;
      g.began = true;
      setCam(twoFinger(g.cam, v, m.span, L, P0, f0[0], f0[1], a, b));
      return;
    }
    g.moved = Math.max(g.moved, Math.hypot(x - g.x, y - g.y));
    /* 2026-12-24 (MAP-USE-ORDER §4) — the same limit starts the drag and ends the tap (a finger shakes more than a mouse). */
    if (g.moved < tapSlop(e.pointerType)) return;
    if (g.kind === 'orbit') setCam(mouseOrbit(g.cam, g.pivot ?? [g.cam.x, g.cam.y, aimOf(g.cam)], x - g.x, y - g.y));
    else setCam(panCam(g.cam, v, m.span, g.x, g.y, x, y, g.pivot?.[2] ?? aimOf(g.cam)));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const [x, y] = local(e);
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) {
      /* One finger left of two: continue as a pan from here. */
      const rest = [...pointers.current.values()][0]!;
      if (cam.current !== null) gesture.current = { kind: 'pan', cam: cam.current, x: rest.x, y: rest.y, d0: 0, a0: 0, moved: 99, t0: performance.now(), touch: true, pivot: groundPoint(cam.current, rest.x, rest.y) ?? undefined };
      return;
    }
    gesture.current = null;
    levelCheck();
    if (g === null || g.kind === 'two') return;
    /* A slow tap is a tap (no time limit); after a drag or a pinch nothing is chosen. */
    const tap = g.moved < tapSlop(e.pointerType) && e.button !== 2;
    if (!tap) { kick(); return; }
    const h = pickAt(x, y, e.pointerType !== 'mouse');
    /* The reveal of a region chosen by this tap starts where the tap touched the ground. */
    const gp = cam.current !== null ? groundPoint(cam.current, x, y) : null;
    tapAt.current = gp !== null ? { x: gp[0], y: gp[1], t: performance.now() } : null;
    if (e.pointerType === 'mouse') { pin.current = null; announce(h.target, h.box, 'click'); }
    else {
      const m = model.current, tw = h.target?.kind === 'tower' && m !== null ? m.towers.get(h.target.id) : undefined;
      pin.current = tw !== undefined && m !== null ? [tw.x, tw.y, groundAt(m, tw.x, tw.y, ampNow(performance.now())) + heightNow(tw, performance.now()) + TOWER_CAP] : gp;
      pinSent.current = '';
      hovered.current = h.target; hoverKey.current = targetKey(h.target); kick(); announce(h.target, h.box, 'touch'); }
  };

  const onPointerLeave = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse') mouseAt.current = null;
    if (e.pointerType === 'mouse' && gesture.current === null) announce(null, null, 'hover');
  };

  return (
    <div ref={stage} className={`m3-stage${className === undefined ? '' : ` ${className}`}`} data-m3-tier={tierRef.current}>
      <canvas ref={glCanvas} className="m3-gl" role="img" tabIndex={0} aria-label={t('cogitaMap3d.map')} />
      <canvas
        ref={overlay} className="m3-overlay" aria-hidden="true"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={onPointerLeave}
        onContextMenu={(e) => e.preventDefault()}
      />
      <button ref={compassBtn} type="button" className="m3-compass" hidden onClick={() => { const c = cam.current; if (c !== null) flyToCam(compassOf(c)); }}
        aria-label={t('cogitaMap3d.compass')} title={t('cogitaMap3d.compass')} data-m3-compass="">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path className="m3-needle-n" d="M12 3l3.2 9h-6.4z" /><path className="m3-needle-s" d="M12 21l-3.2-9h6.4z" /></svg>
      </button>
    </div>
  );
});
