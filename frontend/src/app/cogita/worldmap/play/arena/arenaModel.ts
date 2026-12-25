/**
 * 2026-12-24 (owner: "the map, and then, in a 3D manner, also the arena where I face the guardians"; GUARDIANS-ORDER §1–§6,
 * MOTION-ORDER §1, §4) — THE GUARDIANS' ARENA, pure (three-free: the 3D scene `arenaScene.ts` and the flat SVG `ArenaFlat.tsx` only
 * draw what is decided here, and the check runs it without a screen).
 * <code>
 *   layout   `arenaLayout(scope, members, w, h)`: a calm round place seen slightly from above (one fixed camera, `ArenaView`), its floor
 *            in the scope's outline (one tower: round; a centre: its hub outline, `regions/hubShape`), a shallow basin in the middle,
 *            the guardians in a loose arc behind it facing the learner, each on a small plinth in HIS shape (his region's centre:
 *            triangle, square, pentagon …, a band of his colour along its edge); many guardians: two rows, smaller, every box
 *            (figure + lights) on its own column, so nobody ever overlaps another — not even the asker one step in front, nor a
 *            guardian grown to his limit. One guardian is 1 high, the floor only as large as they need, the camera the nearest that
 *            shows it all (`frameView`, exact); the band shape decides one or two rows and where the group stands
 *   plan     `arenaPlan(moment, ctx, motion)`: the order after an answer, one thing at a time — right: W4 at the asker, W3 (a small
 *            warm light to each guardian whose easier knowledge was contained, 1000 ms per way), W4 there, W6 for all who fall
 *            together, W9; wrong: W5; gave way: W6, W9. Never more than ARENA_TOTAL_MAX; motion off: 0
 *   frame    `arenaFrame(state, now)`: every figure, plinth, light, travelling light, flower and the water now — the props are the
 *            state AFTER the moment (as `ChallengeRun` hands it over), the state before is derived from the moment itself
 *            (`putOut`: one light each, `wrong`: one light and one growth step less, `gaveWay`: still standing); a tap (`skipped`)
 *            puts everything that began before it at its end. `arenaUntil(state)`: until when frames are needed (0: the arena rests).
 *            The basin's water covers the share won (`waterSurface`: its area is that share, filling from the middle out)
 *   motion   full · reduced: only fading (nothing moves: the asker cross-fades, the plinth fades instead of sinking, the water
 *            cross-fades to its new level, no light travels) · off: the final state at once. Curves: the CSS ones (`--mo-out` for
 *            what appears or answers, `--mo-move` for what travels), never ease-in
 * </code>
 * Colours, lights and growth are the map's (`map3d/m3Guardians`): `guardianColour`, `lightsLayout`, LIGHT_COOL / LIGHT_WARM,
 * FADED_ALPHA, `growthOf` (13 % per mistake, at most 160 %).
 */

import { hubOutline, hubInradius, type HubShape } from '../../regions/hubShape';
import { FADED_ALPHA, FLOWER_TONES, growthOf, hashOf, lightsLayout } from '../../map3d/m3Guardians';

/* -- What the host gives ----------------------------------------------------------------------------------------------------------- */

export type ArenaMotion = 'full' | 'reduced' | 'off';
/** An outline: corners (0 = round) and whether it is the world's star. */
export interface ArenaShape { readonly sides: number; readonly star: boolean }
/** The floor: one tower (round) or a centre (its hub outline). */
export type ArenaScope = 'tower' | ArenaShape;

export interface ArenaGuardian {
  /** His tower's id. */
  readonly id: string;
  /** For screen readers only (nothing is written in the picture). */
  readonly name: string;
  /** 0 … 1: the map's small variation per tower (`m3Guardians.hueOf`). */
  readonly hue: number;
  /** The outline of the centre of the region his tower belongs to (`hubShape` of its rank): his plinth. */
  readonly shape: ArenaShape;
  /** Lights still missing (his life) and how many of them are warm (won back by wrong answers). */
  readonly lights: number;
  readonly warm: number;
  /** Growth steps (wrong answers): 13 % each, never more than 160 % of his size. */
  readonly grown: number;
  /** He gave way: not drawn any more; his plinth has sunk, flowers stand there. */
  readonly gaveWay: boolean;
  /** A faded tower's guardian: half transparent. */
  readonly faded?: boolean;
}

/** What an answer did (the host's moment); the guardians handed over with it are the state AFTER it. */
export interface ArenaMoment {
  readonly kind: 'right' | 'wrong' | 'gaveWay';
  /** performance.now() when it began. */
  readonly since: number;
  /** The guardian who asked (wrong: who gets the light; gaveWay: who gives way when `gaveWay` is absent). */
  readonly tower: string;
  /** right: the towers whose light went out, one entry per light (the asker's own included; absent: only the asker's one). */
  readonly putOut?: readonly string[];
  /** right / gaveWay: everybody who gives way now (they fall together). */
  readonly gaveWay?: readonly string[];
}

/**
 * The moment as the arena plays it: guardians who already gave way here are not made to give way again (a host may report a fall
 * with the right answer and once more as its own "gave way" moment); a "gave way" moment with nobody new is no new moment (null).
 */
export function takeMoment(m: ArenaMoment, fallen: ReadonlySet<string>): ArenaMoment | null {
  const falls = momentCounts(m).gave;
  if (falls.every((id) => !fallen.has(id))) return m;
  const fresh = falls.filter((id) => !fallen.has(id));
  if (m.kind === 'gaveWay') return fresh.length === 0 ? null : { kind: 'gaveWay', since: m.since, tower: fresh[0]!, gaveWay: fresh };
  return { kind: m.kind, since: m.since, tower: m.tower, ...(m.putOut !== undefined ? { putOut: m.putOut } : {}), ...(fresh.length > 0 ? { gaveWay: fresh } : {}) };
}

/* -- The numbers (MOTION-ORDER §4, as the card of the arena names them) ---------------------------------------------------------- */

export const ARENA_MS = {
  /** The asker who is done steps back first, then the next one steps forward (one thing at a time). */
  back: 300, forward: 400,
  /** W4 a light goes out: it grows to LIGHT_OUT_SCALE × its size and fades. */
  lightOut: 600,
  /** W3 a small warm light travels to each guardian whose easier knowledge was contained: per way, whatever its length. */
  spread: 1000,
  /** W5 a wrong answer: he grows 13 % and gets one light. */
  grow: 600,
  /** W6 he gives way: bows (`gaveBow`) and fades (`gaveFade`); `sinkAfter` ms after he began his plinth sinks for `sink`; then a few
   *  small flowers come up in `flowers`. */
  gaveFade: 800, gaveBow: 350, sinkAfter: 200, sink: 900, flowers: 600,
  /** W9 the basin's water rises to the share won, once, after W6. */
  basin: 800
} as const;
/** All of W6. */
export const W6_MS = Math.max(ARENA_MS.gaveFade, ARENA_MS.sinkAfter + ARENA_MS.sink + ARENA_MS.flowers);
/** The longest an answer's moment may take (MOTION-ORDER §4: with everything at most 5 s). */
export const ARENA_TOTAL_MAX = 5000;
export const LIGHT_OUT_SCALE = 2.4;
/** The band on a plinth's top in its guardian's colour: from … to (parts of the plinth's radius). */
export const PLINTH_BAND: readonly [number, number] = [0.7, 0.86];
/** The growth limit (the map's `growthOf` keeps it too; the arena never draws more). */
export const GROW_LIMIT = 1.6;
export const arenaGrowth = (grown: number): number => Math.min(GROW_LIMIT, growthOf(grown));

/* -- Curves: the CSS ones ---------------------------------------------------------------------------------------------------------- */

/** A CSS `cubic-bezier(x1, y1, x2, y2)` as a function of the time share 0 … 1. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const sy = (u: number): number => ((ay * u + by) * u + cy) * u;
  const dx = (u: number): number => (3 * ax * u + 2 * bx) * u + cx;
  return (t: number): number => {
    if (!(t > 0)) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 8; i += 1) {
      const e = sx(u) - t;
      if (Math.abs(e) < 1e-7) return sy(u);
      const d = dx(u);
      if (Math.abs(d) < 1e-6) break;
      u = Math.min(1, Math.max(0, u - e / d));
    }
    let lo = 0, hi = 1;
    u = t;
    for (let i = 0; i < 40; i += 1) { const v = sx(u); if (Math.abs(v - t) < 1e-7) break; if (v < t) lo = u; else hi = u; u = (lo + hi) / 2; }
    return sy(u);
  };
}
/** `--mo-out`: something appears, fades or answers (fast start, soft end). */
export const moOut = cubicBezier(0.23, 1, 0.32, 1);
/** `--mo-move`: something travels from one place to another (soft at both ends). */
export const moMove = cubicBezier(0.65, 0, 0.35, 1);

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/* -- The plan of a moment ------------------------------------------------------------------------------------------------------------ */

export type ArenaRule = 'W3' | 'W4' | 'W5' | 'W6' | 'W9';
export interface ArenaStep {
  readonly rule: ArenaRule;
  /** ms after the moment's `since`. */
  readonly at: number;
  readonly ms: number;
  /** Whom it concerns (W4: whose light goes out; W3: to whom the light travels; W5: who grows; W6: who gives way; W9: none). */
  readonly towers: readonly string[];
}
export interface ArenaPlan { readonly steps: readonly ArenaStep[]; readonly total: number }

/** What a moment changes: lights out at the asker and at the others (per tower, how many), who gives way. */
export interface MomentCounts {
  readonly asker: string;
  readonly outAsker: number;
  readonly others: readonly string[];
  readonly outOf: ReadonlyMap<string, number>;
  readonly gave: readonly string[];
}
export function momentCounts(m: ArenaMoment): MomentCounts {
  const outOf = new Map<string, number>();
  if (m.kind === 'right') for (const t of m.putOut ?? [m.tower]) outOf.set(t, (outOf.get(t) ?? 0) + 1);
  const others = [...outOf.keys()].filter((t) => t !== m.tower);
  const gave = m.kind === 'wrong' ? [] : [...new Set(m.gaveWay ?? (m.kind === 'gaveWay' ? [m.tower] : []))];
  return { asker: m.tower, outAsker: outOf.get(m.tower) ?? 0, others, outOf, gave };
}

/**
 * The order of a moment (MOTION-ORDER §4 "the order after a right answer", without W1: the arena's camera never moves). `ctx.basin`:
 * whether the water rises (default: whenever somebody gives way — a tower given way is always a share more won). Reduced: the same
 * fades, but no light travels (W3 left out). Off: nothing, total 0.
 */
export function arenaPlan(m: ArenaMoment | null, ctx: { readonly basin?: boolean } = {}, motion: ArenaMotion = 'full'): ArenaPlan {
  if (m === null) return { steps: [], total: 0 };
  const c = momentCounts(m);
  const steps: ArenaStep[] = [];
  let t = 0;
  const add = (rule: ArenaRule, ms: number, towers: readonly string[]): void => { steps.push({ rule, at: t, ms, towers }); t += ms; };
  if (m.kind === 'wrong') add('W5', ARENA_MS.grow, [m.tower]);
  if (m.kind === 'right') {
    if (c.outAsker > 0) add('W4', ARENA_MS.lightOut, [c.asker]);
    if (c.others.length > 0) {
      if (motion === 'full') add('W3', ARENA_MS.spread, c.others);
      add('W4', ARENA_MS.lightOut, c.others);
    }
  }
  if (c.gave.length > 0) {
    add('W6', W6_MS, c.gave);
    if (ctx.basin ?? true) add('W9', ARENA_MS.basin, []);
  }
  if (motion === 'off') return { steps: steps.map((s) => ({ ...s, at: 0, ms: 0 })), total: 0 };
  return { steps, total: Math.min(ARENA_TOTAL_MAX, t) };
}

/* -- Geometry: outlines, the floor, the camera ----------------------------------------------------------------------------------- */

export const ROUND: ArenaShape = { sides: 0, star: false };
/** A stable name per outline (one instanced plinth mesh per name). */
export const shapeKey = (s: ArenaShape): string => (s.star ? `star${s.sides}` : s.sides >= 3 ? `s${Math.min(8, Math.round(s.sides))}` : 'round');
const asHub = (s: ArenaShape): HubShape => {
  const sides = s.star ? Math.max(5, Math.round(s.sides)) : s.sides >= 3 ? Math.min(8, Math.round(s.sides)) : 0;
  /* As the map's hubs (`hubShape`): a corner towards the top (here: towards the learner) for odd corners and the star, flat for even ones. */
  const rotation = sides === 0 || s.star ? -Math.PI / 2 : -Math.PI / 2 + (sides % 2 === 0 ? Math.PI / sides : 0);
  return { rank: 0, sides, star: s.star, rings: 1, sizeK: 1, plinthK: 1, rotation, key: shapeKey(s) };
};
/** The outline with outer radius 1 (x, y, …; y < 0 towards the learner, as the map's north on its hubs). */
export const outlineOf = (s: ArenaShape): number[] => hubOutline(asHub(s), 40);
/** The nearest edge of the outline (outer radius 1). */
export const inradiusOf = (s: ArenaShape): number => hubInradius(asHub(s));

/** Inside a closed outline (even–odd) and at least `m` from each of its edges. */
export function insideBy(poly: readonly number[], x: number, y: number, m: number): boolean {
  let inside = false, d = Infinity;
  for (let i = 0, j = poly.length - 2; i + 1 < poly.length; j = i, i += 2) {
    const xi = poly[i]!, yi = poly[i + 1]!, xj = poly[j]!, yj = poly[j + 1]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const ex = xi - xj, ey = yi - yj, l2 = ex * ex + ey * ey;
    const k = l2 === 0 ? 0 : clamp01(((x - xj) * ex + (y - yj) * ey) / l2);
    d = Math.min(d, Math.hypot(x - (xj + ex * k), y - (yj + ey * k)));
  }
  return inside && d >= m;
}

export type Vec3 = readonly [number, number, number];
/** The arena's ground (x, y; y < 0 towards the learner) and a height → three.js space (as the map: `m3Camera.to3`). */
export const to3 = (x: number, y: number, h: number): Vec3 => [x, h, -y];

/** The one fixed camera: three.js matrices (column-major, set directly on the camera) and the viewport they were made for. */
export interface ArenaView {
  readonly w: number; readonly h: number;
  readonly eye: Vec3; readonly target: Vec3;
  /** Vertical field of view (degrees), the camera's elevation (radians). */
  readonly fov: number; readonly elev: number;
  readonly near: number; readonly far: number; readonly aspect: number;
  readonly world: readonly number[]; readonly view: readonly number[]; readonly proj: readonly number[];
}
export const ARENA_FOV = 26;
/** The camera's elevation by the band's shape: about 25° on a phone band (2 : 1), down to 19° on a wide desktop band (5 : 1). */
export const elevOf = (aspect: number): number => ((26 - 7 * clamp01((aspect - 1.6) / (4.6 - 1.6))) * Math.PI) / 180;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function viewOf(eye: Vec3, target: Vec3, w: number, h: number, elev: number): ArenaView {
  const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  const world = [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, eye[0], eye[1], eye[2], 1];
  const view = [
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1
  ];
  const dist = Math.hypot(...sub(eye, target));
  const near = Math.max(0.5, dist * 0.2), far = dist * 3 + 40, aspect = w / Math.max(1, h);
  const top = near * Math.tan((ARENA_FOV * Math.PI) / 360), right = top * aspect;
  const proj = [near / right, 0, 0, 0, 0, near / top, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0];
  return { w, h, eye, target, fov: ARENA_FOV, elev, near, far, aspect, world, view, proj };
}

/** A three.js point → CSS px of the band (`w` > 0: in front of the camera). */
export function project(v: ArenaView, p: Vec3): { readonly x: number; readonly y: number; readonly w: number } {
  const m = v.view, q = v.proj;
  const vx = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
  const vy = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
  const vz = m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!;
  const cw = -vz, iw = 1 / (Math.abs(cw) < 1e-9 ? 1e-9 : cw);
  return { x: (q[0]! * vx * iw * 0.5 + 0.5) * v.w, y: (0.5 - q[5]! * vy * iw * 0.5) * v.h, w: cw };
}
/** A ground point (x, y) with a height → px. */
export const projectAt = (v: ArenaView, x: number, y: number, h: number): { readonly x: number; readonly y: number; readonly w: number } => project(v, to3(x, y, h));

/**
 * The nearest camera that shows all of `pts` (three.js space) in a w × h band, `pad` of each side kept free, seen from the learner's
 * side at `elev`. The direction is fixed (right = +x, no turn), so it is exact and quick: with the target moved by (tx, ty) along the
 * camera's right and up and the eye d behind it, a point lies at depth d − a in front of the camera, a step b to the right and c up
 * (a, b, c do not depend on d), and it is shown when |b − tx| ≤ Lx·(d − a) and |c − ty| ≤ Ly·(d − a). The smallest d for which some
 * tx and ty exist, and the tx and ty in the middle of what is allowed, follow from four extremes; the near plane adds a bound.
 */
export function frameView(pts: readonly Vec3[], w: number, h: number, elev: number, pad = 0.07): ArenaView {
  const s = Math.sin(elev), c = Math.cos(elev);
  const tanH = Math.tan((ARENA_FOV * Math.PI) / 360), aspect = w / Math.max(1, h), lim = 1 - pad;
  const Lx = lim * tanH * aspect, Ly = lim * tanH;
  /* Measured from the middle of the points (any start would do; this keeps the numbers small). */
  let ox = 0, oy = 0, oz = 0;
  for (const p of pts) { ox += p[0]; oy += p[1]; oz += p[2]; }
  const n = Math.max(1, pts.length);
  ox /= n; oy /= n; oz /= n;
  let bxHi = -Infinity, bxLo = Infinity, cyHi = -Infinity, cyLo = Infinity, nearD = 1;
  for (const p of pts) {
    const dy = p[1] - oy, dz = p[2] - oz;
    const a = s * dy + c * dz, b = p[0] - ox, cc = c * dy - s * dz;
    bxHi = Math.max(bxHi, b + Lx * a); bxLo = Math.min(bxLo, b - Lx * a);
    cyHi = Math.max(cyHi, cc + Ly * a); cyLo = Math.min(cyLo, cc - Ly * a);
    /* In front of the near plane (`viewOf`: near = max(0.5, 0.2 d)) with a little room. */
    nearD = Math.max(nearD, a + 0.6, (a + 0.1) / 0.8);
  }
  if (pts.length === 0) { bxHi = 1; bxLo = -1; cyHi = 1; cyLo = -1; }
  const d = Math.max(nearD, (bxHi - bxLo) / (2 * Lx), (cyHi - cyLo) / (2 * Ly));
  const tx = (bxHi + bxLo) / 2, ty = (cyHi + cyLo) / 2;
  /* Camera right (1, 0, 0), up (0, c, −s), back (0, s, c). */
  const target: Vec3 = [ox + tx, oy + c * ty, oz - s * ty];
  return viewOf([target[0], target[1] + s * d, target[2] + c * d], target, w, h, elev);
}

/* -- The layout ---------------------------------------------------------------------------------------------------------------------- */

/** World units: one guardian (before growth) is 1 high; the floor is as large as the guardians need. */
export const GUARD_H = 1;

/** One guardian's place. */
export interface ArenaSpot {
  readonly id: string;
  readonly index: number;
  readonly shape: ArenaShape;
  readonly shapeKey: string;
  /** His plinth's middle (he stands on it) and where he stands while he asks (one step in front, on the floor). */
  readonly x: number; readonly y: number;
  readonly fx: number; readonly fy: number;
  readonly row: 0 | 1;
  /** The width his lights may take (world units: never into a neighbour's column). */
  readonly lightsW: number;
  /** A few small flowers round his plinth once he gave way (x, y, size, tone index, delay share 0 … 1). */
  readonly flowers: readonly { readonly x: number; readonly y: number; readonly size: number; readonly tone: number; readonly k0: number }[];
}
export interface ArenaLayout {
  /** Changes only with the scope, the guardians (ids, shapes, order) and the band's size: lights, growth and the asker never move it. */
  readonly key: string;
  readonly floor: { readonly shape: ArenaShape; readonly R: number; readonly outline: readonly number[]; readonly thick: number };
  readonly basin: { readonly x: number; readonly y: number; readonly r: number; readonly rim: number };
  /** One guardian's height (before growth: GUARD_H), his plinth's outer radius and height, the asker's step. */
  readonly h: number; readonly plinthR: number; readonly plinthH: number; readonly step: number;
  /** The light unit (world units) and how far the lights hang over the head. */
  readonly u: number; readonly lightsUp: number;
  readonly rows: 1 | 2;
  /** Column spacing (world units). */
  readonly col: number;
  readonly spots: readonly ArenaSpot[];
  readonly byId: ReadonlyMap<string, ArenaSpot>;
  readonly view: ArenaView;
}

const PLINTH_R = 0.5, PLINTH_H = 0.18, STEP = 0.8, ROW_GAP = 0.7, BOX_K = 0.92, BOX_K2 = 0.84, U_K = 0.2, UP_K = 0.2;
/** Column spacing (guardian heights): a few in one row, many in one row, two rows (each row's neighbours twice as far apart). */
const COL_FEW = 1.7, COL_ONE = 1.35, COL_TWO = 1.04;
/** The head's top for a person 1 high (`figure.personSpheres`: head at 0.84, radius 0.15). */
export const HEAD_TOP = 0.99;
const jit = (id: string, k: string): number => hashOf(`${id}~${k}`) - 0.5;

interface Placed { readonly x: number; readonly y: number; readonly fx: number; readonly fy: number; readonly row: 0 | 1 }
/** One way to stand: rows, column spacing, the basin's middle (y) and radius. */
interface Stand { readonly rows: 1 | 2; readonly col: number; readonly by: number; readonly rb: number }

/** How far a ground point (y, at height h) lies in front of the camera (along its axis; x does not change it: the camera looks
 *  straight along −y). */
const depthAt = (v: ArenaView, y: number, h: number): number => {
  const p = to3(0, y, h), W = v.world;
  return -((p[0] - v.eye[0]) * W[8]! + (p[1] - v.eye[1]) * W[9]! + (p[2] - v.eye[2]) * W[10]!);
};

/**
 * The places on a floor of outer radius R (`outline` already × R), or null when the basin or one guardian would not stand on it. The
 * columns are even ON THE SCREEN: the back row and the asker's place one step in front keep the screen column of their place in the
 * front row (`v`: the camera of this floor — a farther point lies a little further out, a nearer one a little further in), so neither
 * the second row nor an asker in front ever leans into a neighbour's column.
 */
function placeAll(ids: readonly string[], outline: readonly number[], R: number, st: Stand, v: ArenaView): Placed[] | null {
  if (!insideBy(outline, 0, st.by, st.rb + 0.25 + 0.02 * R)) return null;
  const n = ids.length, out: Placed[] = [];
  const m = PLINTH_R + 0.2 + 0.02 * R, mf = 0.45 + 0.02 * R;
  const baseY = st.by + st.rb + STEP + PLINTH_R + 0.15;
  const half = Math.max(1, ((n - 1) / 2) * st.col);
  const ex = v.eye[0], mid = 0.8;
  for (let j = 0; j < n; j += 1) {
    const id = ids[j]!;
    const xi = n === 1 ? 0 : (j - (n - 1) / 2) * st.col + jit(id, 'x') * 0.03 * st.col;
    /* A loose arc round the basin: its ends come a little towards the learner; each a little irregular (stable per tower). */
    const front = baseY - (0.12 * xi * xi) / half + jit(id, 'y') * 0.14;
    const row: 0 | 1 = st.rows === 2 && j % 2 === 1 ? 1 : 0;
    const y = front + row * ROW_GAP, fy = front - STEP;
    const dFront = depthAt(v, front, mid);
    const x = ex + (xi - ex) * (depthAt(v, y, mid) / dFront), fx = ex + (xi - ex) * (depthAt(v, fy, mid) / dFront);
    if (!insideBy(outline, x, y, m) || !insideBy(outline, fx, fy, mf)) return null;
    out.push({ x, y, fx, fy, row });
  }
  return out;
}

/** What the camera must show of these places: the floor, and every guardian as tall as he can grow with his lights, on his plinth
 *  and one step in front. */
function framePoints(outline: readonly number[], thick: number, placed: readonly Placed[], lightsW: number): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i < outline.length; i += 2) { pts.push(to3(outline[i]!, outline[i + 1]!, 0)); pts.push(to3(outline[i]!, outline[i + 1]!, -thick)); }
  const top = HEAD_TOP * GROW_LIMIT + UP_K + 0.6 * U_K;
  for (const s of placed) for (const [x, y, foot] of [[s.x, s.y, PLINTH_H], [s.fx, s.fy, 0]] as const) {
    for (const dx of [-lightsW / 2, lightsW / 2]) { pts.push(to3(x + dx, y, foot + top)); pts.push(to3(x + dx, y, foot)); }
  }
  return pts;
}

/**
 * The arena for these guardians (in their order, left to right) in a w × h band (CSS px). Pure and stable: the same input gives the
 * same places. One guardian is 1 high; the floor is the smallest of the scope's outline that holds the basin and every plinth (and the
 * asker's place in front); of the ways to stand (one or two rows, the group a little nearer or farther) the one that shows the
 * guardians largest on this band wins.
 */
export function arenaLayout(scope: ArenaScope, members: readonly Pick<ArenaGuardian, 'id' | 'shape'>[], w: number, h: number): ArenaLayout {
  const floorShape = scope === 'tower' ? ROUND : scope;
  const unit = outlineOf(floorShape);
  const ids = members.map((g) => g.id);
  const n = ids.length;
  const W = Math.max(1, w), H = Math.max(1, h), elev = elevOf(W / H);
  const rb = scope === 'tower' ? 0.9 : 1 + 0.04 * n, rim = 0.1;
  const thickOf = (R: number): number => Math.max(0.22, 0.03 * R);
  /* The camera of the unit floor; for a floor of radius R it is the same, R times as far (the depth of the rows comes from it). */
  const unitPts: Vec3[] = [];
  for (let i = 0; i < unit.length; i += 2) { unitPts.push(to3(unit[i]!, unit[i + 1]!, 0)); unitPts.push(to3(unit[i]!, unit[i + 1]!, -0.05)); }
  const v1 = frameView(unitPts, W, H, elev);
  const viewAt = (R: number): ArenaView => viewOf([v1.eye[0] * R, v1.eye[1] * R, v1.eye[2] * R], [v1.target[0] * R, v1.target[1] * R, v1.target[2] * R], W, H, elev);
  const minR = (st: Stand): number | null => {
    const ok = (R: number): boolean => placeAll(ids, unit.map((c) => c * R), R, st, viewAt(R)) !== null;
    let lo = 0.5, hi = 6 + 3 * n;
    if (!ok(hi)) { hi *= 3; if (!ok(hi)) return null; }
    for (let i = 0; i < 22; i += 1) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    return hi;
  };
  let best: { st: Stand; R: number; px: number; placed: Placed[]; view: ArenaView; lightsW: number } | null = null;
  for (const rows of n >= 8 ? [1, 2] as const : [1] as const) {
    const col = rows === 2 ? COL_TWO : n <= 3 ? COL_FEW : COL_ONE;
    const lightsW = Math.min(1.35, (rows === 2 ? BOX_K2 : BOX_K) * col);
    const depth = rb + STEP + PLINTH_R + 0.15 + (rows === 2 ? ROW_GAP : 0) + PLINTH_R;
    for (let k = -3; k <= 3; k += 1) {
      /* The basin's middle: the whole group centred on the floor, then a little nearer or farther. */
      const st: Stand = { rows, col, by: -depth / 2 + k * 0.45 * (1 + 0.08 * n), rb };
      const R = minR(st);
      if (R === null) continue;
      const outline = unit.map((c) => c * R), placed = placeAll(ids, outline, R, st, viewAt(R));
      if (placed === null) continue;
      const view = frameView(framePoints(outline, thickOf(R), placed, lightsW), W, H, elev);
      const s0 = placed[0] ?? { x: 0, y: st.by + rb + 1.4 };
      const px = Math.abs(projectAt(view, s0.x, s0.y, 0).y - projectAt(view, s0.x, s0.y, 1).y);
      if (best === null || px > best.px * 1.001 || (Math.abs(px - best.px) <= best.px * 0.001 && R < best.R)) best = { st, R, px, placed, view, lightsW };
    }
  }
  if (best === null) {
    /* Nothing found (never with sane input): one round floor, nobody on it. */
    const R = 3, outline = unit.map((c) => c * R);
    best = { st: { rows: 1, col: COL_ONE, by: -1, rb }, R, px: 0, placed: [], view: frameView(framePoints(outline, thickOf(R), [], 1), W, H, elev), lightsW: 1 };
  }
  const { st, R, lightsW } = best;
  let { placed, view } = best;
  const outline = unit.map((c) => c * R);
  /* The columns once more with the camera that really shows them (the floor's camera only estimated how far each row stands). */
  for (let pass = 0; pass < 2 && placed.length > 0; pass += 1) {
    const again = placeAll(ids, outline, R, st, view);
    if (again === null) break;
    placed = again;
    view = frameView(framePoints(outline, thickOf(R), placed, lightsW), W, H, elev);
  }
  const spots: ArenaSpot[] = placed.map((p, i) => {
    const g = members[i]!;
    const flowers = Array.from({ length: 5 }, (_, k) => {
      const a = (k / 5) * Math.PI * 2 + jit(g.id, `fa${k}`) * 0.9, d = PLINTH_R * (0.55 + 0.6 * (jit(g.id, `fd${k}`) + 0.5));
      return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.8, size: 0.075 * (0.8 + 0.5 * (jit(g.id, `fs${k}`) + 0.5)), tone: Math.floor((jit(g.id, `ft${k}`) + 0.5) * FLOWER_TONES.length) % FLOWER_TONES.length, k0: k / 5 };
    });
    return { id: g.id, index: i, shape: g.shape, shapeKey: shapeKey(g.shape), x: p.x, y: p.y, fx: p.fx, fy: p.fy, row: p.row, lightsW, flowers };
  });
  const key = `${scope === 'tower' ? 'tower' : shapeKey(scope)}|${Math.round(W)}x${Math.round(H)}|${members.map((g) => `${g.id}:${shapeKey(g.shape)}`).join(',')}`;
  return {
    key, floor: { shape: floorShape, R, outline, thick: thickOf(R) }, basin: { x: 0, y: st.by, r: st.rb, rim },
    h: GUARD_H, plinthR: PLINTH_R, plinthH: PLINTH_H, step: STEP, u: U_K, lightsUp: UP_K,
    rows: st.rows, col: st.col, spots, byId: new Map(spots.map((s) => [s.id, s] as const)), view
  };
}

/* -- One frame --------------------------------------------------------------------------------------------------------------------- */

/** The asker now: who asked before (steps back first) and who asks now (then steps forward), from `since`. */
export interface ArenaAsk { readonly from: string | null; readonly to: string | null; readonly since: number }

export interface ArenaState {
  readonly layout: ArenaLayout;
  /** The state AFTER the moment. */
  readonly guardians: readonly ArenaGuardian[];
  readonly moment: ArenaMoment | null;
  readonly plan: ArenaPlan | null;
  readonly ask: ArenaAsk;
  /** The basin's water: the share shown before the moment and the share now (W9 between them). */
  readonly won: { readonly from: number; readonly to: number };
  /** performance.now() of the last tap: whatever began before it stands at its end. */
  readonly skipped: number;
  readonly motion: ArenaMotion;
  readonly dark: boolean;
}

/** A guardian's figure now (the fields `figure.createGuardians` reads of a pose). */
export interface ArenaFigure {
  readonly id: string;
  readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number;
  /** Feet's step phase 0 … 1 while he steps, −1 standing. */
  readonly step: number;
  readonly here: number; readonly bow: number; readonly scale: number; readonly alpha: number;
  readonly hue: number;
  /** Whether he asks now (stands in front). */
  readonly asking: boolean;
}
/** A plinth: `hue` is its guardian's (a band along the edge of its top is in his colour, `PLINTH_BAND`, so the shape reads as his). */
export interface ArenaPlinth { readonly id: string; readonly hue: number; readonly shape: ArenaShape; readonly shapeKey: string; readonly x: number; readonly y: number; readonly r: number; readonly h: number; readonly sink: number; readonly alpha: number }
/** A soft light (a billboard): its middle, diameter (world units), warm or cool, opacity; `ring` 0 … 1: the outline that keeps it
 *  readable on the light floor (the travelling light and a light going out have none); −1: only its core, no outline and no glow
 *  (the inside of a line: a line is drawn once with outlines, then once more with cores over them, so only its edge keeps one). */
export interface ArenaLight { readonly x: number; readonly y: number; readonly z: number; readonly d: number; readonly warm: boolean; readonly a: number; readonly ring: number }
export interface ArenaFlower { readonly x: number; readonly y: number; readonly size: number; readonly tone: number; readonly k: number; readonly a: number }
export interface ArenaWater { readonly level: number; readonly a: number }
/** The basin's inside (part of its radius; the rest is the rim). */
export const BASIN_IN = 0.86;
/** The water's surface for a share won: its AREA is the share of the basin's inside (it fills from the middle out, as in a bowl),
 *  and it lies a little higher the more there is. */
export const waterSurface = (b: { readonly r: number; readonly rim: number }, level: number): { readonly r: number; readonly h: number } =>
  ({ r: b.r * BASIN_IN * 0.985 * Math.max(0.08, Math.sqrt(clamp01(level))), h: 0.012 + clamp01(level) * b.rim * 0.72 });
export interface ArenaDraw {
  readonly figures: readonly ArenaFigure[];
  readonly plinths: readonly ArenaPlinth[];
  readonly lights: readonly ArenaLight[];
  readonly flowers: readonly ArenaFlower[];
  /** One or two water surfaces (two while it cross-fades to its new level: reduced motion). */
  readonly water: readonly ArenaWater[];
}

/** A step's progress 0 … 1 at `now` (1: ended, skipped, or motion off); −1 before it began. */
function stepK(s: ArenaState, step: ArenaStep | undefined, now: number): number {
  if (step === undefined || s.moment === null) return 1;
  if (s.motion === 'off' || s.moment.since <= s.skipped) return 1;
  const t = now - s.moment.since - step.at;
  if (t < 0) return -1;
  return step.ms <= 0 ? 1 : clamp01(t / step.ms);
}
const findStep = (p: ArenaPlan | null, rule: ArenaRule, tower?: string): ArenaStep | undefined =>
  p?.steps.find((x) => x.rule === rule && (tower === undefined || x.towers.includes(tower)));

/** How far each guardian stands forward (0 on his plinth … 1 one step in front), and a fade (reduced motion: he cross-fades). */
function forwardOf(s: ArenaState, id: string, gone: boolean, now: number): { readonly f: number; readonly fade: number; readonly moving: number } {
  const a = s.ask;
  const done = s.motion === 'off' || a.since <= s.skipped || !Number.isFinite(a.since);
  const backMs = a.from !== null && a.from !== a.to && !gone ? ARENA_MS.back : 0;
  if (id === a.from && id !== a.to) {
    if (gone) return { f: 1, fade: 1, moving: -1 };
    const k = done ? 1 : clamp01((now - a.since) / ARENA_MS.back);
    if (s.motion === 'reduced' && !done) return { f: k >= 0.5 ? 0 : 1, fade: Math.abs(1 - 2 * k), moving: -1 };
    return { f: 1 - moMove(k), fade: 1, moving: k > 0 && k < 1 ? k : -1 };
  }
  if (id === a.to) {
    const fromGone = a.from === null || a.from === a.to || s.guardians.find((g) => g.id === a.from)?.gaveWay === true;
    const t0 = a.since + (fromGone ? 0 : backMs);
    const k = done ? 1 : clamp01((now - t0) / ARENA_MS.forward);
    if (s.motion === 'reduced' && !done) return { f: k >= 0.5 ? 1 : 0, fade: now < t0 ? 1 : Math.abs(1 - 2 * k), moving: -1 };
    return { f: moMove(k), fade: 1, moving: k > 0 && k < 1 ? k : -1 };
  }
  return { f: 0, fade: 1, moving: -1 };
}

/** The lights over one head: dots (cool first, then warm), or one short line; `gone` lights fading out, `come` a light coming. */
function lightsOver(out: ArenaLight[], L: ArenaLayout, cx: number, cy: number, cz: number, alpha: number,
  nBefore: number, warmBefore: number, nAfter: number, warmAfter: number, k: number, kind: 'out' | 'in' | 'none', motion: ArenaMotion, spotW: number): void {
  const u = L.u;
  const glide = motion === 'full' ? moOut(clamp01(k)) : k >= 1 ? 1 : 0;
  const fade = moOut(clamp01(k));
  const slots = (n: number): number[] => {
    if (n <= 0) return [];
    const step = n > 1 ? Math.max(0.62 * u, Math.min(u, (spotW - 1.6 * u) / (n - 1))) : u;
    return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
  };
  const dotD = 1.7 * u;
  /* Lines (8 and more): its length eases, the light that goes out (or comes) at its right end. */
  const line = (n: number, warm: number, a: number): void => {
    const ly = lightsLayout(n, warm);
    if (ly.kind !== 'line') return;
    const unit = Math.min(u, spotW / (ly.len + 2));
    const len = ly.len * unit, M = Math.max(3, Math.round(ly.len / 0.2) + 1);
    /* Once with outlines and glow, then the cores over them: one smooth bar with an outline round it. */
    for (const ring of [1, -1]) for (let i = 0; i < M; i += 1) {
      const t = i / (M - 1), x = cx - len / 2 + t * len;
      out.push({ x, y: cy, z: cz, d: 1.25 * unit, warm: t * len >= len - (ly.warmLen * unit) - 1e-6 && ly.warmLen > 0, a: a * alpha, ring });
    }
  };
  const isLine = (n: number): boolean => n > 7;
  if (kind === 'none' || k >= 1 || k < 0) {
    const n = k < 0 ? nBefore : nAfter, w = k < 0 ? warmBefore : warmAfter;
    if (isLine(n)) { line(n, w, 1); return; }
    const xs = slots(n);
    xs.forEach((x, i) => out.push({ x: cx + x, y: cy, z: cz, d: dotD, warm: i >= n - w, a: alpha, ring: 1 }));
    return;
  }
  if (isLine(nBefore) || isLine(nAfter)) {
    /* A long life: the line cross-fades to its new length, the light at its end grows (out) or fades in (in). */
    line(nBefore, warmBefore, 1 - fade);
    line(nAfter, warmAfter, fade);
    const ly = lightsLayout(Math.max(nBefore, nAfter), kind === 'out' ? warmBefore : warmAfter);
    const unit = Math.min(u, spotW / (ly.len + 2)), endX = cx + (ly.len * unit) / 2;
    if (kind === 'out') out.push({ x: endX, y: cy, z: cz, d: 1.25 * unit * (motion === 'full' ? 1 + (LIGHT_OUT_SCALE - 1) * fade : 1), warm: false, a: alpha * (1 - fade), ring: 0 });
    return;
  }
  const before = slots(nBefore), after = slots(nAfter);
  if (kind === 'out') {
    /* Order before: the cool ones that stay, the ones going out, the warm ones; they glide together as the light goes. */
    const gone = nBefore - nAfter, coolAfter = nAfter - warmAfter;
    for (let i = 0; i < nAfter; i += 1) {
      const b = before[i < coolAfter ? i : i + gone]!, a = after[i]!;
      out.push({ x: cx + b + (a - b) * glide, y: cy, z: cz, d: dotD, warm: i >= coolAfter, a: alpha, ring: 1 });
    }
    for (let g = 0; g < gone; g += 1) {
      const b = before[coolAfter + g]!;
      out.push({ x: cx + b, y: cy, z: cz, d: dotD * (motion === 'full' ? 1 + (LIGHT_OUT_SCALE - 1) * fade : 1), warm: false, a: alpha * (1 - fade), ring: 1 - fade });
    }
    return;
  }
  /* A light comes (W5): the others glide aside, the new warm one fades in at the right end. */
  for (let i = 0; i < nAfter; i += 1) {
    const a = after[i]!, b = i < nBefore ? before[i]! : a;
    const isNew = i >= nBefore;
    out.push({ x: cx + b + (a - b) * glide, y: cy, z: cz, d: dotD * (isNew && motion === 'full' ? 0.6 + 0.4 * fade : 1), warm: i >= nAfter - warmAfter, a: alpha * (isNew ? fade : 1), ring: isNew ? fade : 1 });
  }
}

/**
 * Everything the arena draws at `now`. Pure: the props (after), the moment and its plan, the asker's change, the basin's two shares,
 * the last tap and the motion choice decide it.
 */
export function arenaFrame(s: ArenaState, now: number): ArenaDraw {
  const L = s.layout, m = s.moment, mc = m === null ? null : momentCounts(m);
  const figures: ArenaFigure[] = [], plinths: ArenaPlinth[] = [], lights: ArenaLight[] = [], flowers: ArenaFlower[] = [];
  const kW4a = stepK(s, mc === null ? undefined : findStep(s.plan, 'W4', mc.asker), now);
  const kW3 = stepK(s, findStep(s.plan, 'W3'), now);
  const sW4b = s.plan?.steps.find((x) => x.rule === 'W4' && mc !== null && !x.towers.includes(mc.asker));
  const kW4b = stepK(s, sW4b, now);
  const kW5 = stepK(s, findStep(s.plan, 'W5'), now);
  const kW6 = stepK(s, findStep(s.plan, 'W6'), now);
  const kW9 = stepK(s, findStep(s.plan, 'W9'), now);
  const tW6 = kW6 < 0 ? -1 : kW6 >= 1 ? Infinity : kW6 * W6_MS;
  const reduced = s.motion === 'reduced';
  const heads = new Map<string, Vec3>();
  for (const g of s.guardians) {
    const sp = L.byId.get(g.id);
    if (sp === undefined) continue;
    const falls = mc !== null && mc.gave.includes(g.id);
    /* He gave way before this moment: only his flowers. */
    if (g.gaveWay && !falls) {
      for (const f of sp.flowers) flowers.push({ x: f.x, y: f.y, size: f.size, tone: f.tone, k: 1, a: 1 });
      continue;
    }
    const isAsker = mc !== null && g.id === mc.asker;
    /* The life before the moment and the change now. */
    let nB = g.lights, wB = g.warm, gB = g.grown, k = 1, kind: 'out' | 'in' | 'none' = 'none';
    if (m !== null && mc !== null) {
      if (m.kind === 'right') {
        const out = mc.outOf.get(g.id) ?? 0;
        if (out > 0) { nB = g.lights + out; k = isAsker ? kW4a : kW4b; kind = 'out'; }
      } else if (m.kind === 'wrong' && isAsker) {
        nB = Math.max(0, g.lights - 1); wB = Math.max(0, g.warm - 1); gB = Math.max(0, g.grown - 1); k = kW5; kind = 'in';
      }
    }
    const grow = kind === 'in' ? (k < 0 ? 0 : reduced ? 1 : moOut(k)) : 1;
    const scale = arenaGrowth(gB) + (arenaGrowth(g.grown) - arenaGrowth(gB)) * grow;
    /* W6: he bows (full), fades; his plinth sinks after a moment (reduced: fades); then the flowers come up. */
    let here = 1, bow = 0, gaveA = 1, sink = 0, plinthA = 1;
    if (falls) {
      const t = tW6;
      if (t >= 0) {
        const kf = t === Infinity ? 1 : clamp01(t / ARENA_MS.gaveFade);
        gaveA = 1 - moOut(kf);
        if (!reduced) { bow = t === Infinity ? 0 : t < ARENA_MS.gaveBow ? moOut(t / ARENA_MS.gaveBow) : 1 - 0.4 * moOut(clamp01((t - ARENA_MS.gaveBow) / (ARENA_MS.gaveFade - ARENA_MS.gaveBow))); here = 1 - 0.3 * moOut(kf); }
        const ks = t === Infinity ? 1 : clamp01((t - ARENA_MS.sinkAfter) / ARENA_MS.sink);
        if (reduced) plinthA = 1 - moOut(ks); else sink = moMove(ks);
        const kfl = t === Infinity ? 1 : clamp01((t - ARENA_MS.sinkAfter - ARENA_MS.sink) / ARENA_MS.flowers);
        if (kfl > 0) for (const f of sp.flowers) {
          const kk = clamp01((kfl - f.k0 * 0.35) / 0.65);
          if (kk <= 0) continue;
          flowers.push({ x: f.x, y: f.y, size: f.size, tone: f.tone, k: reduced ? 1 : moOut(kk), a: reduced ? moOut(kk) : 1 });
        }
      }
    }
    /* Given way and done: his plinth has sunk into the floor, only the flowers stand there. */
    if (g.gaveWay && tW6 === Infinity) continue;
    if (sink < 1 && plinthA > 0.005) plinths.push({ id: g.id, hue: g.hue, shape: sp.shape, shapeKey: sp.shapeKey, x: sp.x, y: sp.y, r: L.plinthR, h: L.plinthH, sink, alpha: plinthA });
    const fw = forwardOf(s, g.id, g.gaveWay, now);
    const x = sp.x + (sp.fx - sp.x) * fw.f, y = sp.y + (sp.fy - sp.y) * fw.f;
    /* Off his plinth onto the floor while he steps forward (the plinth is low). */
    const foot = L.plinthH * (1 - Math.min(1, fw.f * 1.6));
    const alpha = (g.faded === true ? FADED_ALPHA : 1) * gaveA * fw.fade;
    const step = fw.moving >= 0 && !reduced ? fw.moving : -1;
    figures.push({ id: g.id, x, y, foot, yaw: Math.PI, step, here, bow, scale, alpha, hue: g.hue, asking: s.ask.to === g.id });
    /* His lights over his head (they go with him; while he gives way they are already out). */
    const top = foot + HEAD_TOP * L.h * scale * (0.55 + 0.45 * here) + L.lightsUp + 0.5 * L.u;
    heads.set(g.id, to3(x, y, top));
    const la = alpha * (g.faded === true ? 1.5 : 1);
    lightsOver(lights, L, x, y, top, Math.min(1, la), nB, wB, g.lights, g.warm, k, kind, s.motion, sp.lightsW);
  }
  /* W3: a small warm light travels from the asker to each guardian whose easier knowledge was contained (with a short trail). */
  if (mc !== null && s.motion === 'full' && kW3 >= 0 && kW3 < 1) {
    const from = heads.get(mc.asker);
    for (const id of mc.others) {
      const to = heads.get(id);
      if (from === undefined || to === undefined) continue;
      const d = Math.hypot(to[0] - from[0], to[2] - from[2]), lift = 0.25 * d + 0.3 * L.h;
      for (let i = 0; i < 3; i += 1) {
        const p = kW3 - i * 0.055;
        if (p <= 0) continue;
        const e = moMove(p), a = Math.min(1, p / 0.12, (1 - p) / 0.15) * (1 - i * 0.3);
        const px = from[0] + (to[0] - from[0]) * e, pz = from[2] + (to[2] - from[2]) * e, ph = from[1] + (to[1] - from[1]) * e + lift * 4 * e * (1 - e);
        lights.push({ x: px, y: -pz, z: ph, d: 1.5 * L.u * (1 - i * 0.22), warm: true, a: Math.max(0, a), ring: 0 });
      }
    }
  }
  /* W9: the water rises to the share won (reduced: it cross-fades to the new level). */
  const wf = clamp01(s.won.from), wt = clamp01(s.won.to);
  const kb = kW9 < 0 ? 0 : kW9;
  const water: ArenaWater[] = [];
  if (reduced && kb > 0 && kb < 1 && wf !== wt) {
    if (wf > 0.005) water.push({ level: wf, a: 1 - moOut(kb) });
    if (wt > 0.005) water.push({ level: wt, a: moOut(kb) });
  } else {
    const level = reduced ? (kb >= 1 ? wt : wf) : wf + (wt - wf) * moMove(kb);
    if (level > 0.005) water.push({ level, a: 1 });
  }
  return { figures, plinths, lights, flowers, water };
}

/** Until when the arena needs frames (performance.now() ms); 0 or the past: it rests. */
export function arenaUntil(s: ArenaState): number {
  if (s.motion === 'off') return 0;
  let u = 0;
  if (s.moment !== null && s.plan !== null && s.moment.since > s.skipped) u = Math.max(u, s.moment.since + s.plan.total);
  const a = s.ask;
  if (a.to !== null && Number.isFinite(a.since) && a.since > s.skipped) {
    const fromStands = a.from !== null && a.from !== a.to && s.guardians.some((g) => g.id === a.from && !g.gaveWay);
    u = Math.max(u, a.since + (fromStands ? ARENA_MS.back : 0) + ARENA_MS.forward);
  } else if (a.from !== null && a.to === null && Number.isFinite(a.since) && a.since > s.skipped) u = Math.max(u, a.since + ARENA_MS.back);
  return u;
}

/* -- For the checks: what stands where on the screen ------------------------------------------------------------------------------- */

export interface ScreenBox { readonly id: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/**
 * Each standing guardian on the screen (px), as a few boxes stacked from his feet to his lights: his figure as tall as it is now
 * (cut in three, because seen from above a figure off the middle leans outwards, and one box round all of it would claim room he
 * does not take) and the band of his lights. The arena's promise: at rest, with an asker in front and with everybody grown to the
 * limit, no two guardians meet.
 */
export function figureBoxes(L: ArenaLayout, d: ArenaDraw): ScreenBox[] {
  const v = L.view, out: ScreenBox[] = [];
  const box = (id: string, pts: readonly { readonly x: number; readonly y: number }[]): ScreenBox =>
    ({ id, x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
  for (const f of d.figures) {
    if (f.alpha <= 0.02) continue;
    const s = L.h * f.scale * (0.55 + 0.45 * f.here), half = 0.26 * s, tall = HEAD_TOP * s;
    for (let k = 0; k < 3; k += 1) {
      const h0 = f.foot + (tall * k) / 3, h1 = f.foot + (tall * (k + 1)) / 3;
      out.push(box(f.id, [projectAt(v, f.x - half, f.y, h0), projectAt(v, f.x + half, f.y, h0), projectAt(v, f.x - half, f.y, h1), projectAt(v, f.x + half, f.y, h1)]));
    }
    const sp = L.byId.get(f.id);
    if (sp === undefined) continue;
    const top = f.foot + tall + L.lightsUp + 0.5 * L.u, lw = sp.lightsW / 2;
    out.push(box(f.id, [projectAt(v, f.x - lw, f.y, top - 0.5 * L.u), projectAt(v, f.x + lw, f.y, top - 0.5 * L.u), projectAt(v, f.x - lw, f.y, top + 0.85 * L.u), projectAt(v, f.x + lw, f.y, top + 0.85 * L.u)]));
  }
  return out;
}
/** Pairs of guardians whose boxes meet (more than `slack` px into each other); boxes of one guardian never count. */
export function overlaps(b: readonly ScreenBox[], slack = 0.5): [string, string][] {
  const out: [string, string][] = [], seen = new Set<string>();
  for (let i = 0; i < b.length; i += 1) for (let j = i + 1; j < b.length; j += 1) {
    const p = b[i]!, q = b[j]!;
    if (p.id === q.id) continue;
    const key = p.id < q.id ? `${p.id}|${q.id}` : `${q.id}|${p.id}`;
    if (seen.has(key)) continue;
    if (Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > slack && Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) > slack) { seen.add(key); out.push([p.id, q.id]); }
  }
  return out;
}
