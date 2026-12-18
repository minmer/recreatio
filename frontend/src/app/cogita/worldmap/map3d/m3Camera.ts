/**
 * 2026-12-18 (r7, Part F) — THE ONE PERSPECTIVE CAMERA of the 3D map, pure. The GL part takes its matrices from here (never its own
 * lookAt), so the overlay's labels, the CPU picking and the GPU picture use the same numbers.
 * <code>
 *   state      a target on the ground (x, y), a distance, a yaw (0 = north up) and a tilt (the camera's elevation, 30°–65°)
 *   levels     camera distances: island · region · region of towers · tower (`levelOf` with `levelSteps`: between the fit distances of
 *              the island, a typical top region, a typical deepest region and a tower's surroundings)
 *   limits     tilt 30°–65°, distance between a tower's close-up and the whole island with room, the target on the island (so the island
 *              always stays in view), the eye never under the ground and never inside a tower (`clampCam`)
 *   flights    one eased glide (target, distance on a log scale with a small hop, shortest yaw, tilt); reduced motion: a cut
 *   gestures   pan keeps the ground point under the finger, zoom keeps the point under the pointer, orbit turns and tilts
 * </code>
 * Matrices are column-major (three.js `Matrix4.elements`); three.js space is (x, height, −y).
 */

import type { Box, M3Level } from './m3Types';

export interface Cam3 { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number }
export interface Viewport { readonly w: number; readonly h: number }
export type Vec3 = readonly [number, number, number];

const DEG = Math.PI / 180;
/** Vertical field of view (degrees): narrow, a calm tabletop look. */
export const FOV = 35;
export const TILT_MIN = 30 * DEG;
export const TILT_MAX = 65 * DEG;
export const TILT_DEFAULT = 52 * DEG;
/** The height the camera aims at (the plateau of the land). */
export const AIM_H = 6;
/** The closest the camera comes (world units: a tower and its foot fill the picture). */
export const DIST_MIN = 70;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const easeInOut = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/* -- Eye and matrices ------------------------------------------------------------------------------------------------------------ */

/** Ground → three.js space. */
export const to3 = (x: number, y: number, h: number): Vec3 => [x, h, -y];

/** The eye in three.js space. */
export function eyeOf(c: Cam3): Vec3 {
  const gx = c.x - Math.sin(c.yaw) * Math.cos(c.tilt) * c.dist, gy = c.y - Math.cos(c.yaw) * Math.cos(c.tilt) * c.dist;
  return to3(gx, gy, AIM_H + Math.sin(c.tilt) * c.dist);
}
/** The eye on the ground (x, y) and its height. */
export const eyeGround = (c: Cam3): readonly [number, number, number] => { const e = eyeOf(c); return [e[0], -e[2], e[1]]; };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface CamMatrices {
  /** The camera's world matrix (three.js `camera.matrixWorld`) and its inverse (the view). */
  readonly world: Float64Array;
  readonly view: Float64Array;
  readonly proj: Float64Array;
  /** proj · view. */
  readonly viewProj: Float64Array;
  readonly eye: Vec3;
  readonly near: number;
  readonly far: number;
  readonly aspect: number;
}

function mul(a: Float64Array, b: Float64Array): Float64Array {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
    let s = 0;
    for (let k = 0; k < 4; k += 1) s += a[k * 4 + r]! * b[c * 4 + k]!;
    o[c * 4 + r] = s;
  }
  return o;
}

/** near/far for a distance (the whole island stays inside). */
export const clipOf = (dist: number, span: number): { near: number; far: number } => ({ near: Math.max(1, dist * 0.04), far: dist * 3 + span * 2.5 });

/** The camera's matrices for a viewport (`span`: the island's size, for the far plane). */
export function matricesOf(c: Cam3, vp: Viewport, span: number): CamMatrices {
  const eye = eyeOf(c);
  const target = to3(c.x, c.y, AIM_H);
  const z = norm(sub(eye, target));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  const world = new Float64Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, eye[0], eye[1], eye[2], 1]);
  /* The inverse of a rigid transform: Rᵀ and −Rᵀ·eye. */
  const view = new Float64Array([
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1
  ]);
  const aspect = vp.w / Math.max(1, vp.h);
  const { near, far } = clipOf(c.dist, span);
  const top = near * Math.tan((FOV * DEG) / 2), height = 2 * top, width = aspect * height;
  const proj = new Float64Array(16);
  proj[0] = (2 * near) / width; proj[5] = (2 * near) / height;
  proj[10] = -(far + near) / (far - near); proj[11] = -1; proj[14] = (-2 * far * near) / (far - near);
  return { world, view, proj, viewProj: mul(proj, view), eye, near, far, aspect };
}

/** A point in three.js space → screen px (CSS px of the viewport); `w` > 0 when in front of the camera. */
export function projectM(m: CamMatrices, vp: Viewport, p: Vec3): { readonly x: number; readonly y: number; readonly w: number; readonly z: number } {
  const e = m.viewProj;
  const cx = e[0]! * p[0] + e[4]! * p[1] + e[8]! * p[2] + e[12]!;
  const cy = e[1]! * p[0] + e[5]! * p[1] + e[9]! * p[2] + e[13]!;
  const cz = e[2]! * p[0] + e[6]! * p[1] + e[10]! * p[2] + e[14]!;
  const cw = e[3]! * p[0] + e[7]! * p[1] + e[11]! * p[2] + e[15]!;
  const iw = 1 / (Math.abs(cw) < 1e-9 ? 1e-9 : cw);
  return { x: (cx * iw * 0.5 + 0.5) * vp.w, y: (0.5 - cy * iw * 0.5) * vp.h, w: cw, z: cz * iw };
}
/** A ground point with a height → screen px. */
export const projectGround = (m: CamMatrices, vp: Viewport, x: number, y: number, h: number) => projectM(m, vp, to3(x, y, h));

/** The ray through a screen point: origin (the eye) and direction, in three.js space. */
export function rayAt(m: CamMatrices, vp: Viewport, sx: number, sy: number): { readonly o: Vec3; readonly d: Vec3 } {
  const nx = (sx / vp.w) * 2 - 1, ny = 1 - (sy / vp.h) * 2;
  const t = Math.tan((FOV * DEG) / 2);
  const dc: Vec3 = [nx * t * m.aspect, ny * t, -1];
  const w = m.world;
  const d = norm([w[0]! * dc[0] + w[4]! * dc[1] + w[8]! * dc[2], w[1]! * dc[0] + w[5]! * dc[1] + w[9]! * dc[2], w[2]! * dc[0] + w[6]! * dc[1] + w[10]! * dc[2]]);
  return { o: m.eye, d };
}

/** The ground point (x, y) under a screen point on the plane at height `h`; null when the ray does not come down. */
export function groundUnder(m: CamMatrices, vp: Viewport, sx: number, sy: number, h = AIM_H): readonly [number, number] | null {
  const r = rayAt(m, vp, sx, sy);
  if (r.d[1] > -1e-6) return null;
  const t = (h - r.o[1]) / r.d[1];
  return [r.o[0] + r.d[0] * t, -(r.o[2] + r.d[2] * t)];
}

/* -- Fitting, levels, limits ------------------------------------------------------------------------------------------------------- */

/**
 * The camera that shows a ground box (with `up` world units of height above it) as large as fits, centred, at this yaw and tilt:
 * a few rounds of project → rescale → recentre.
 */
export function fitCam(box: Box, vp: Viewport, yaw: number, tilt: number, up = 40, pad = 16): Cam3 {
  const span = Math.max(box[2] - box[0], box[3] - box[1], 1);
  let c: Cam3 = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, dist: span / (2 * Math.tan((FOV * DEG) / 2)) + up, yaw, tilt };
  const corners: [number, number, number][] = [];
  for (const x of [box[0], box[2]]) for (const y of [box[1], box[3]]) for (const h of [AIM_H, AIM_H + up]) corners.push([x, y, h]);
  for (let round = 0; round < 6; round += 1) {
    const m = matricesOf(c, vp, span);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y, h] of corners) { const p = projectGround(m, vp, x, y, h); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const k = Math.max((x1 - x0) / Math.max(1, vp.w - 2 * pad), (y1 - y0) / Math.max(1, vp.h - 2 * pad));
    /* Recentre: the ground under the middle of the projected box moves to the middle of the screen. */
    const g0 = groundUnder(m, vp, (x0 + x1) / 2, (y0 + y1) / 2), g1 = groundUnder(m, vp, vp.w / 2, vp.h / 2);
    const dx = g0 === null || g1 === null ? 0 : g0[0] - g1[0], dy = g0 === null || g1 === null ? 0 : g0[1] - g1[1];
    c = { ...c, x: c.x + dx, y: c.y + dy, dist: Math.max(DIST_MIN * 0.5, c.dist * (0.15 + 0.85 * k)) };
  }
  return c;
}

/** Distances where the levels change: island | region of regions | region of towers | tower (decreasing). */
export type LevelSteps = readonly [number, number, number];

/**
 * The level steps of a world: the fit distances of the island, of a typical (median) top region, of a typical deepest region and of a
 * tower's surroundings (`towerSpan` wide — the regions view flies to a tower and its neighbours, about 300–400 units); every step lies
 * halfway (geometrically) between two of them, so a flight to a region ends at that region's level whatever the world's size.
 */
export function levelSteps(vp: Viewport, island: Box, tops: readonly Box[], leaves: readonly Box[], towerSpan = 360): LevelSteps {
  const d = (b: Box): number => fitCam(b, vp, 0, TILT_DEFAULT, 30).dist;
  const med = (bs: readonly Box[], fallback: number): number => {
    if (bs.length === 0) return fallback;
    const v = bs.map(d).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)]!;
  };
  const D0 = d(island);
  const D1 = Math.min(med(tops, D0 * 0.6), D0 * 0.95);
  const D2 = Math.min(med(leaves, D1 * 0.5), D1 * 0.95);
  const D3 = Math.min(d([0, 0, towerSpan, towerSpan]), D2 * 0.95);
  return [Math.sqrt(D0 * D1), Math.sqrt(D1 * D2), Math.sqrt(D2 * D3)];
}

/** The camera's level by its distance. */
export const levelOf = (dist: number, s: LevelSteps): M3Level => (dist >= s[0] ? 0 : dist >= s[1] ? 1 : dist >= s[2] ? 2 : 3);

export interface CamLimits {
  readonly box: Box;
  readonly minDist: number;
  readonly maxDist: number;
  /** The whole island's fit distance (the zoom's details are shares of it). */
  readonly islandDist: number;
  readonly steps: LevelSteps;
}

export function limitsOf(box: Box, vp: Viewport, typical: { readonly tops: readonly Box[]; readonly leaves: readonly Box[] } = { tops: [], leaves: [] }): CamLimits {
  const islandDist = fitCam(box, vp, 0, TILT_DEFAULT).dist;
  return { box, minDist: DIST_MIN, maxDist: islandDist * 1.35, islandDist, steps: levelSteps(vp, box, typical.tops, typical.leaves) };
}

/** A tower's proxy for the camera (never inside one). */
export interface Solid { readonly x: number; readonly y: number; readonly r: number; readonly top: number }

/**
 * The camera within its limits: tilt 30°–65°, distance between min and max, the target on the island, the eye above the ground
 * (`ground(x, y)`) and outside every tower (lifted along its own line of sight until it clears them).
 */
export function clampCam(c: Cam3, L: CamLimits, ground: (x: number, y: number) => number = () => AIM_H, solids: readonly Solid[] = []): Cam3 {
  let out: Cam3 = {
    x: clamp(c.x, L.box[0], L.box[2]), y: clamp(c.y, L.box[1], L.box[3]),
    dist: clamp(c.dist, L.minDist, L.maxDist), yaw: c.yaw, tilt: clamp(c.tilt, TILT_MIN, TILT_MAX)
  };
  for (let round = 0; round < 8; round += 1) {
    const [ex, ey, eh] = eyeGround(out);
    let need = ground(ex, ey) + 8;
    for (const s of solids) if (Math.hypot(ex - s.x, ey - s.y) < s.r + 12) need = Math.max(need, s.top + 12);
    if (eh >= need - 1e-6) break;
    out = { ...out, dist: Math.min(L.maxDist, out.dist + (need - eh) / Math.max(0.2, Math.sin(out.tilt)) + 1) };
  }
  return out;
}

/** North up and the default tilt (the compass). */
export const compassOf = (c: Cam3): Cam3 => ({ ...c, yaw: 0, tilt: TILT_DEFAULT });

/* -- Flights ----------------------------------------------------------------------------------------------------------------------- */

export interface Flight { readonly from: Cam3; readonly to: Cam3; readonly t0: number; readonly ms: number }

const wrap = (a: number): number => { let v = a % (2 * Math.PI); if (v > Math.PI) v -= 2 * Math.PI; if (v < -Math.PI) v += 2 * Math.PI; return v; };

/** How long a flight takes (ms): 450–1000, by how far it goes; reduced motion or off: 0 (a cut). */
export function flightMs(from: Cam3, to: Cam3, motion: 'full' | 'reduced' | 'off'): number {
  if (motion !== 'full') return 0;
  const travel = Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, Math.min(from.dist, to.dist));
  const zoom = Math.abs(Math.log(to.dist / Math.max(1, from.dist)));
  return Math.round(450 + 550 * Math.min(1, (travel + zoom) / 3));
}

/** The camera during a flight at `now` (the end once it is over). */
export function flightAt(f: Flight, now: number): Cam3 {
  if (f.ms <= 0 || now >= f.t0 + f.ms) return f.to;
  const k = easeInOut(clamp((now - f.t0) / f.ms, 0, 1));
  const a = f.from, b = f.to;
  const travel = Math.hypot(b.x - a.x, b.y - a.y);
  /* A small hop: far flights rise a little in the middle (the island stays in view on the way). */
  const hop = Math.min(0.5, travel / Math.max(1, 3 * Math.max(a.dist, b.dist)));
  const dist = Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * k) * (1 + hop * Math.sin(Math.PI * k));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dist, yaw: a.yaw + wrap(b.yaw - a.yaw) * k, tilt: a.tilt + (b.tilt - a.tilt) * k };
}

/* -- Gestures ---------------------------------------------------------------------------------------------------------------------- */

/** Pan: the ground point under `from` (on the start camera) comes under `to`. */
export function panCam(start: Cam3, vp: Viewport, span: number, fx: number, fy: number, tx: number, ty: number): Cam3 {
  const m = matricesOf(start, vp, span);
  const a = groundUnder(m, vp, fx, fy), b = groundUnder(m, vp, tx, ty);
  if (a === null || b === null) return start;
  return { ...start, x: start.x + (a[0] - b[0]), y: start.y + (a[1] - b[1]) };
}

/** Zoom by `factor` (>1 closer) keeping the ground point under (sx, sy). */
export function zoomCam(c: Cam3, vp: Viewport, span: number, L: CamLimits, factor: number, sx: number, sy: number): Cam3 {
  const dist = clamp(c.dist / factor, L.minDist, L.maxDist);
  if (Math.abs(dist - c.dist) < 1e-9) return c;
  const before = groundUnder(matricesOf(c, vp, span), vp, sx, sy);
  const next: Cam3 = { ...c, dist };
  const after = groundUnder(matricesOf(next, vp, span), vp, sx, sy);
  if (before === null || after === null) return next;
  return { ...next, x: next.x + before[0] - after[0], y: next.y + before[1] - after[1] };
}

/** Orbit: turn (radians) and tilt (radians, up = steeper) about the target. */
export const orbitCam = (c: Cam3, dyaw: number, dtilt: number): Cam3 => ({ ...c, yaw: wrap(c.yaw + dyaw), tilt: clamp(c.tilt + dtilt, TILT_MIN, TILT_MAX) });

/* -- The shared camera (teacher leads, class follows; the 2D map) ------------------------------------------------------------------ */

/** The 2D map's camera as a cut of the ground: centre, rotation (degrees; screen up = (sin, cos)), foreshortening, ground units seen. */
export interface CutCam { readonly cx: number; readonly cy: number; readonly rot: number; readonly fore: number; readonly spanW: number; readonly spanH: number }

/** Pixels per ground unit at the target (the 2D map's zoom `s`). */
export const zoomOf = (c: Cam3, vp: Viewport): number => vp.h / (2 * c.dist * Math.tan((FOV * DEG) / 2));

/** This camera as a cut (yaw → rot, tilt → fore = sin tilt, distance → the ground seen at the target). */
export function cutOf(c: Cam3, vp: Viewport): CutCam {
  const s = zoomOf(c, vp);
  return { cx: c.x, cy: c.y, rot: (c.yaw * 180) / Math.PI, fore: Math.sin(c.tilt), spanW: vp.w / s, spanH: vp.h / s };
}

/** A cut as this camera on this viewport (the zoom that shows at least the cut, as `followModel.zoomFor`). */
export function camOfCut(k: CutCam, vp: Viewport): Cam3 {
  const s = Math.max(1e-4, Math.min(vp.w / Math.max(1e-6, k.spanW), vp.h / Math.max(1e-6, k.spanH)));
  const fore = clamp(k.fore, Math.sin(TILT_MIN), Math.sin(TILT_MAX));
  return { x: k.cx, y: k.cy, dist: vp.h / (2 * s * Math.tan((FOV * DEG) / 2)), yaw: wrap((k.rot * Math.PI) / 180), tilt: Math.asin(fore) };
}
