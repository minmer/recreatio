/**
 * 2026-12-24 (owner: "the map, and then, in a 3D manner, also the arena where I face the guardians"; GUARDIANS-ORDER §1–§6,
 * MOTION-ORDER §1, §4) — THE GUARDIANS' ARENA, pure (three-free: the 3D scene `arenaScene.ts` and the flat SVG `ArenaFlat.tsx` only
 * draw what is decided here, and the check runs it without a screen).
 * 2026-12-25 (owner: the arena is the whole screen of a challenge; "one after the other is going into the front … like in a quiz
 * show"; "we aren't fighting with the guardian"; "from the down they are coming up something like his strengths"; "normally they are
 * white … conquered: green, yellow, orange or red") — documentation/world-map/ARENA.md.
 * <code>
 *   layout   `arenaLayout(scope, members, w, h)`: a calm round place seen slightly from above (one fixed camera, `ArenaView`), its floor
 *            in the scope's outline (one tower: round; a centre: its hub outline, `regions/hubShape`), a shallow basin in the middle,
 *            the guardians in a loose arc behind it facing the learner, each on a small plinth in HIS shape; many guardians: two
 *            rows, smaller, every box (figure, his dots) on its own column, so nobody ever overlaps another — not even one
 *            grown to his limit. `centre`: the one place in front of the arc, behind the basin, where the guardian who asks stands
 *            (the quiz show's spot); the camera is the nearest that shows it all (`frameView`, exact)
 *   theatre  2026-12-25 (owner: "for every tower a separate guardian … 40 guardians in one amphitheatre") — more than ARC_MAX (12):
 *            `tiersLayout`, a theatre behind the stage: every sector (a sub-region, `ArenaGuardian.sector`, in world order) one stand
 *            of tiers rising backwards (`ArenaTier`: a block from under the floor to its top `z`), aisles between the stands and one
 *            down the middle, nobody behind the centre. The rows (1 … 18) and the column widths are searched so that every target is
 *            at least HIT_PX on the screen (else the largest possible); each tier's plinths stand just over the heads of the tier in
 *            front. A guardian's way to the centre (`ArenaSpot.way`, `wayAt` with its height): along his tier to the nearest aisle,
 *            down it, to the centre — never through a neighbour. The arc: aisle gaps between sectors (AISLE_ARC)
 *   waiting  2026-12-25 (groups mode, `ArenaGuardian.dim`): he stands where he stands, paler (colours DIM_K towards the stage's quiet
 *            grey), his life one short solid bar (`dimLives`); a right answer that takes one of his lives turns his segment (W4) after
 *            the travelling light (W3); if it was his last he comes over (W6) though his group waits. Lit ↔ waiting changes at once
 *   hits     `hitCells(layout, draw)`: every standing guardian's target (his figure and his life), grown to HIT_PX round its middle,
 *            overlaps cut half-way: `guardianAt` takes the asker first, then the cell under the point, then the nearest
 *   life    2026-12-25 (owner: "always there should be the dots … light green and light red … coherent for all") — one row of dots
 *            over his head: light green for each question known at the start (2026-12-26: from 10 %) or answered right in this round
 *            (`taken`, first, from the left), light red for each he still holds (`lights`); a wrong answer adds one more light red dot to the same row (his strength: he also grows, W5).
 *            ONE grid for the whole arena (`arenaLives` of the longest life in his room): the same dot size and spacing over every
 *            guardian; a row too long moves closer, then wraps into a second row above. 2026-12-25 (coordinator: "the dots are tiny
 *            and wrap into many rows") — a dot is never smaller than DOT_MIN_PX on the screen; a life that would need more than
 *            LIFE_ROWS_ARENA rows of such dots turns, for every guardian of the arena at once, into ONE segmented bar (the same dark
 *            frame, as wide as his room, over everybody; in it one light green / light red segment per question of his)
 *            2026-12-26 (owner) — in a repetition the dots are what is due: each in the colour of how well its question is known now, red
 *            … yellow … green without steps (`dots`, `model/challenge.repeatDots`); a right answer turns it green (W4), a wrong one red (with W5)
 *   colour   white: his tower was never conquered; green … yellow … orange … red: conquered, by how well it is known (`tone`,
 *            `model/challenge.guardianTone`); a fallen one is full red, not transparent (2026-12-26), and stays red in the round
 *   ask      he steps off his plinth and walks to the centre (W2 in the arena: 400 ms, `--mo-out`); the one who asked before walks
 *            back (300 ms) and the next one sets off when he is half-way (`lead`), so a change of asker takes 550 ms
 *   plan     `arenaPlan(moment, ctx, motion)`: the reaction after "Dalej", one thing at a time — right: the spark (2026-12-25, the
 *            owner's change of W4/W5: a small dot in the answer's colour flies from the answer on the card to his dot, ARENA_MS.spark),
 *            W4 at the asker (his dot turns light green, growing and settling), W3 (a small green light to each guardian whose easier
 *            knowledge was contained), W4 there (no spark), W6 for all who come over together, W9; wrong: the spark, W5 (a new light
 *            red dot, he grows a little); gave way: W6, W9. Never more than ARENA_TOTAL_MAX; motion off: 0; reduced: no spark, no W3,
 *            no W9; a weak device (`ctx.weak`): no spark, no W3, no W9
 *   W6       he comes over to the learner's side: he nods and his colours turn from white (or red) to his new tone in 800 ms; he stays
 *            on his plinth (no fading, no sinking, no flowers)
 *   frame    `arenaFrame(state, now)`: every figure, plinth, light, travelling light and the water now — the props are the state
 *            AFTER the moment; the state before comes with the moment (`before`, per guardian) or is derived from it (`putOut`: one
 *            light each, `wrong`: one warm light and one growth step less); a tap (`skipped`) puts everything that began before it at
 *            its end. `arenaUntil(state)`: until when frames are needed (0: the arena rests). The basin's water covers the share won
 *   motion   full · reduced: only fading (nothing moves: the asker cross-fades, the water cross-fades to its new level, no light
 *            travels) · off: the final state at once. Curves: the CSS ones (`--mo-out` for what appears or answers, `--mo-move` for
 *            what travels), never ease-in
 * </code>
 * Colours, dots and growth are the map's (`map3d/m3Guardians`): `guardianColour`, `livesGrid`, `lifeColour` (LIFE_LEFT / LIFE_TAKEN),
 * `growthOf` (13 % per mistake, at most 160 %).
 */

import { hubOutline, hubInradius, type HubShape } from '../../regions/hubShape';
import { growthOf, guardianColour, hashOf, LIFE_DISC, LIFE_NEW, LIFE_PITCH_MIN, LIFE_ROWS_MAX, lifeAt, lifeTurnScale, livesGridAs, type GuardTone, type LivesGrid } from '../../map3d/m3Guardians';
import type { Rgb } from '../../map3d/m3Types';

/* -- What the host gives ----------------------------------------------------------------------------------------------------------- */

export type ArenaMotion = 'full' | 'reduced' | 'off';
/** An outline: corners (0 = round) and whether it is the world's star. */
export interface ArenaShape { readonly sides: number; readonly star: boolean }
/** The floor: one tower (round) or a centre (its hub outline). */
export type ArenaScope = 'tower' | ArenaShape;

export interface ArenaGuardian {
  /** His tower's id. */
  readonly id: string;
  /** His name (the chip over him and the screen readers; nothing is written into the picture itself). */
  readonly name: string;
  /** 0 … 1: the map's small variation per tower (`m3Guardians.hueOf`). */
  readonly hue: number;
  /** The outline of the centre of the region his tower belongs to (`hubShape` of its rank): his plinth. */
  readonly shape: ArenaShape;
  /** Lives he still holds: light red dots (wrong answers add to them). */
  readonly lights: number;
  /** 2026-12-26 — the questions known at the start or answered right in this round (`model/challenge.takenOf`): light green dots, first
   *  (absent: 0). */
  readonly taken?: number;
  /** 2026-12-26 — a repetition: the colour of each of his dots in their order, 0 red … 1 green (`model/challenge.repeatDots`; as many as
   *  `lights` + `taken`). Absent: a conquest (the taken ones green, first; the held ones red). */
  readonly dots?: readonly number[];
  /** How many of his lives were won back by wrong answers (his strength: the chip and the screen readers say it; drawn as any red dot). */
  readonly warm: number;
  /** Growth steps (wrong answers): 13 % each, never more than 160 % of his size. */
  readonly grown: number;
  /** He came over to the learner's side: he stands on his plinth in his tone, without lights. */
  readonly gaveWay: boolean;
  /** His colour: absent or null white (never conquered), 0 … 1 green … red (`guardianTone`). */
  readonly tone?: GuardTone;
  /** A fallen tower's guardian (full red by his `tone`): the words for him say it. */
  readonly faded?: boolean;
  /** 2026-12-25 — his sector (his sub-region): neighbours of one sector stand together, an aisle between two sectors (absent: 0). */
  readonly sector?: number;
  /** 2026-12-25 — he waits (groups mode: his group does not ask now): paler, his life as one short bar. */
  readonly dim?: boolean;
}

/** A guardian as he was before a moment (the host knows it exactly). */
export interface ArenaBefore { readonly lights: number; readonly taken?: number; readonly dots?: readonly number[]; readonly warm?: number; readonly grown: number; readonly gaveWay: boolean; readonly tone?: GuardTone }

/** What an answer did (the host's moment); the guardians handed over with it are the state AFTER it. */
export interface ArenaMoment {
  readonly kind: 'right' | 'wrong' | 'gaveWay';
  /** performance.now() when it began. */
  readonly since: number;
  /** The guardian who asked (wrong: whose strength rises; gaveWay: who comes over when `gaveWay` is absent). */
  readonly tower: string;
  /** right: the towers whose light went out, one entry per light (the asker's own included; absent: only the asker's one). */
  readonly putOut?: readonly string[];
  /** right / gaveWay: everybody who comes over now (together). */
  readonly gaveWay?: readonly string[];
  /** Each guardian as he was before (absent: derived from the moment). */
  readonly before?: Readonly<Record<string, ArenaBefore>>;
  /**
   * 2026-12-25 (owner: "from the question that was answered, the colour green or red … is going to the guardian, and the dot is changing
   * the colour") — right / wrong: where the answer stood on the screen (client px: the chosen option, else the verdict) and how right it
   * was (0 … 1: the spark's colour, light red … light green). Absent: no spark.
   */
  readonly spark?: { readonly x: number; readonly y: number; readonly score: number };
}

/**
 * The moment as the arena plays it: guardians who already came over here are not made to come over again (a host may report it with
 * the right answer and once more as its own "gave way" moment); a "gave way" moment with nobody new is no new moment (null).
 */
export function takeMoment(m: ArenaMoment, fallen: ReadonlySet<string>): ArenaMoment | null {
  const falls = momentCounts(m).gave;
  if (falls.every((id) => !fallen.has(id))) return m;
  const fresh = falls.filter((id) => !fallen.has(id));
  const before = m.before === undefined ? {} : { before: m.before };
  if (m.kind === 'gaveWay') return fresh.length === 0 ? null : { kind: 'gaveWay', since: m.since, tower: fresh[0]!, gaveWay: fresh, ...before };
  return { kind: m.kind, since: m.since, tower: m.tower, ...(m.putOut !== undefined ? { putOut: m.putOut } : {}), ...(fresh.length > 0 ? { gaveWay: fresh } : {}), ...before, ...(m.spark !== undefined ? { spark: m.spark } : {}) };
}

/* -- The numbers (MOTION-ORDER §4, as the card of the arena names them) ---------------------------------------------------------- */

export const ARENA_MS = {
  /** 2026-12-25 (the owner's change of W4/W5) — the spark flies from the answer to the dot that changes (`--mo-move`); W4 / W5 at him
   *  start as it lands. */
  spark: 350,
  /** The asker who is done walks back to his plinth; the next one walks to the centre, setting off when the first is half-way back. */
  back: 300, forward: 400, lead: 150,
  /** W4 (2026-12-25) a dot turns from light red to light green, growing to LIFE_PEAK × its size and settling. */
  lightOut: 600,
  /** W3 a small green light travels to each guardian whose easier knowledge was contained: per way, whatever its length. */
  spread: 1000,
  /** W5 a wrong answer: a new light red dot comes in his row (his strength) and he grows 13 %. */
  grow: 600,
  /** W6 he comes over: a nod (`turnNod` down, then up again) while his colours turn to his new tone. */
  turn: 800, turnNod: 350,
  /** W9 the basin's water rises to the share won, once, after W6. */
  basin: 800
} as const;
/** All of W6. */
export const W6_MS = ARENA_MS.turn;
/** The longest an answer's moment may take (MOTION-ORDER §4: with everything at most 5 s). */
export const ARENA_TOTAL_MAX = 5000;
/** The tries bar's going light (`TriesBar`): it grows to this and fades (the guardians' dots turn green instead, 2026-12-25). */
export const LIGHT_OUT_SCALE = 2.4;
/** How deep the nod of W6 goes (the figure's bow, 0 … 1). */
export const NOD = 0.55;
/** The band on a plinth's top in its guardian's colour: from … to (parts of the plinth's radius). */
export const PLINTH_BAND: readonly [number, number] = [0.7, 0.86];
/** The growth limit (the map's `growthOf` keeps it too; the arena never draws more). */
export const GROW_LIMIT = 1.6;
export const arenaGrowth = (grown: number): number => Math.min(GROW_LIMIT, growthOf(grown));
/** How long a change of asker takes (ms): the next one arrives at the centre; the one before is back on his plinth by then. */
export const askMs = (fromStands: boolean, motion: ArenaMotion): number =>
  (motion === 'off' ? 0 : Math.max(fromStands ? ARENA_MS.back : 0, (fromStands ? ARENA_MS.lead : 0) + ARENA_MS.forward));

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

/** 'spark': the owner's change of W4/W5 (2026-12-25) — the flight before the dot changes. */
export type ArenaRule = 'spark' | 'W3' | 'W4' | 'W5' | 'W6' | 'W9';
export interface ArenaStep {
  readonly rule: ArenaRule;
  /** ms after the moment's `since`. */
  readonly at: number;
  readonly ms: number;
  /** Whom it concerns (spark: whose dot it flies to; W4: whose dot turns green; W3: to whom the light travels; W5: who grows; W6: who
   *  comes over; W9: none). */
  readonly towers: readonly string[];
}
export interface ArenaPlan { readonly steps: readonly ArenaStep[]; readonly total: number }

/** What a moment changes: lights out at the asker and at the others (per tower, how many), who comes over. */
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
 * whether the water rises (default: whenever somebody comes over — a tower won is always a share more). `ctx.weak`: a device below 30
 * frames a second — no spark, no light travels (W3) and the water does not rise (W9; it stands at its new level). Reduced: the same
 * fades, but nothing travels (no spark, no W3). Off: nothing, total 0. The spark only when the host said where the answer stood
 * (`m.spark`) and the asker's dot changes; W4 / W5 at him begin as it lands.
 */
export function arenaPlan(m: ArenaMoment | null, ctx: { readonly basin?: boolean; readonly weak?: boolean } = {}, motion: ArenaMotion = 'full'): ArenaPlan {
  if (m === null) return { steps: [], total: 0 };
  const c = momentCounts(m);
  const steps: ArenaStep[] = [];
  let t = 0;
  const add = (rule: ArenaRule, ms: number, towers: readonly string[]): void => { steps.push({ rule, at: t, ms, towers }); t += ms; };
  const flies = m.spark !== undefined && motion === 'full' && ctx.weak !== true && (m.kind === 'wrong' || (m.kind === 'right' && c.outAsker > 0));
  if (flies) add('spark', ARENA_MS.spark, [m.tower]);
  if (m.kind === 'wrong') add('W5', ARENA_MS.grow, [m.tower]);
  if (m.kind === 'right') {
    if (c.outAsker > 0) add('W4', ARENA_MS.lightOut, [c.asker]);
    if (c.others.length > 0) {
      if (motion === 'full' && ctx.weak !== true) add('W3', ARENA_MS.spread, c.others);
      add('W4', ARENA_MS.lightOut, c.others);
    }
  }
  if (c.gave.length > 0) {
    add('W6', W6_MS, c.gave);
    /* W9 (the basin's glow) is left out on a weak device and with reduced motion (the moment stays quick: W4 and W6 as fades). */
    if ((ctx.basin ?? true) && ctx.weak !== true && motion === 'full') add('W9', ARENA_MS.basin, []);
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
/** The camera's elevation by the band's shape: about 25° on a phone band (2 : 1), down to 19° on a wide desktop band (5 : 1); a
 *  squarer picture looks down a little more (up to 30° at 0.7 : 1). */
export const elevOf = (aspect: number): number => ((26 - 7 * clamp01((aspect - 1.6) / (4.6 - 1.6)) + 4 * clamp01((1.6 - aspect) / 0.9)) * Math.PI) / 180;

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
  /** His plinth's middle (he stands on it). */
  readonly x: number; readonly y: number;
  /** Where he asks: the centre (the same for everybody). */
  readonly fx: number; readonly fy: number;
  /** One step in front of his plinth: his way to the centre bends through it (never through a neighbour's plinth). */
  readonly sx: number; readonly sy: number;
  /** His row (the arc: 0 or 1; the tiers: 0 in front … rows − 1 at the back). */
  readonly row: number;
  /** The width his dots may take (world units: never into a neighbour's column; the same for everybody). */
  readonly lightsW: number;
  /** 2026-12-25 — the height his plinth stands on (the tiers: his tier's top; the arc: 0). */
  readonly z: number;
  /** His sector. */
  readonly sector: number;
  /** 2026-12-25 — the tiers: his way to the centre as points (x, y, height, …): off his plinth to his tier's front, along it to the
   *  nearest aisle, down the aisle, to the centre (never through a neighbour). Null: the arc's soft bend (`wayAt`). */
  readonly way: readonly number[] | null;
}
/** 2026-12-25 — a tier of a sector's stand (the tiers): a block from under the floor up to its top `z`, as wide as the sector's columns. */
export interface ArenaTier { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z: number; readonly sector: number; readonly row: number }
export interface ArenaLayout {
  /** Changes only with the scope, the guardians (ids, shapes, order) and the band's size: lights, growth and the asker never move it. */
  readonly key: string;
  readonly floor: { readonly shape: ArenaShape; readonly R: number; readonly outline: readonly number[]; readonly thick: number };
  readonly basin: { readonly x: number; readonly y: number; readonly r: number; readonly rim: number };
  /** Where the guardian who asks stands: in front of the arc, behind the basin, in the middle. */
  readonly centre: { readonly x: number; readonly y: number };
  /** One guardian's height (before growth: GUARD_H), his plinth's outer radius and height, the step in front of it. */
  readonly h: number; readonly plinthR: number; readonly plinthH: number; readonly step: number;
  /** The dots' natural pitch (world units) and how far their bottom row hangs over the head. */
  readonly u: number; readonly lightsUp: number;
  /** The arc: 1 or 2 rows; the tiers: how many tiers rise behind each other. */
  readonly rows: number;
  /** Column spacing (world units). */
  readonly col: number;
  readonly spots: readonly ArenaSpot[];
  readonly byId: ReadonlyMap<string, ArenaSpot>;
  readonly view: ArenaView;
  /** 2026-12-25 — CSS px per world unit across the screen where it is least (the farthest guardian's head, or the centre): the dots'
   *  least size on the screen is set from it (`arenaLives`). */
  readonly px: number;
  /** 2026-12-26 — the tiers: how many rows of dots a life may take (the room kept over every head; absent: one). */
  readonly lifeRows?: number;
  /** The tiers: the world units kept over the first row of dots for more rows (a row more only where its pitch fits in it). */
  readonly lifeRoom?: number;
  /** 2026-12-25 — 'arc': a few in one sector (one or two rows round the basin); 'tiers': the amphitheatre (`tiers`, one stand per sector). */
  readonly kind: 'arc' | 'tiers';
  readonly tiers: readonly ArenaTier[];
  /** How far a guardian may grow here (the arc: GROW_LIMIT; the tiers: GROW_TIERS — the tier behind keeps its room). */
  readonly growMax: number;
  /** How many sectors stand here. */
  readonly sectors: number;
}

const PLINTH_R = 0.5, PLINTH_H = 0.18, STEP = 0.8, ROW_GAP = 0.7, BOX_K = 0.92, BOX_K2 = 0.78, U_K = 0.2, UP_K = 0.2;
/** The centre: this far in front of the basin's back rim (world units). */
const CENTRE_GAP = 0.38;
/** Column spacing (guardian heights): a few in one row, many in one row, two rows (each row's neighbours twice as far apart). */
const COL_FEW = 1.7, COL_ONE = 1.35, COL_TWO = 1.04;
/** The head's top for a person 1 high (`figure.personSpheres`: head at 0.84, radius 0.15). */
export const HEAD_TOP = 0.99;
/** 2026-12-25 — the camera keeps room for this many rows of dots over every head (closest pitch: LIFE_ROWS_MAX, so the longest life
 *  fits even at the largest growth). The layout never depends on the lives: they change in every moment, the places never. */
export const LIVES_ROOM = LIFE_ROWS_MAX;
/** A dot's billboard: its diameter in pitches (the shader's ring ends at half of it: LIFE_DISC visible). */
export const DOT_BILL = LIFE_DISC / 0.5;
const jit = (id: string, k: string): number => hashOf(`${id}~${k}`) - 0.5;

/** 2026-12-25 — what the layout reads of a guardian. */
export type ArenaMember = Pick<ArenaGuardian, 'id' | 'shape' | 'sector'>;
/**
 * 2026-12-25 (owner: "think how to show the guardians that 40 guardians are possible in one amphitheater") — up to ARC_MAX guardians
 * stand in the loose arc (one or two rows round the basin); more stand on TIERS rising behind each other, one stand per sector.
 */
export const ARC_MAX = 12;
/** The arc: the aisle between two sectors (columns). */
const AISLE_ARC = 0.6;
/** The tiers: the aisle between two sectors's stands, and the central one behind the centre (columns). */
const AISLE_T = 0.5, AISLE_MID = 1.3;
/** The tiers: the column spacings tried (guardian heights; the smallest that keeps every target HIT_PX wins), a tier's depth, its lip
 *  over the floor. */
const COLS_T = [0.96, 1.08, 1.22, 1.38, 1.56] as const;
const TIER_D = 1.9, TIER_LIP = 0.06;
/** The tiers: a guardian grows at most this much (13 % per mistake, as everywhere; the tier behind keeps its room). */
export const GROW_TIERS = 1.3;
/** Every standing guardian's target on the screen is at least this many CSS px wide and high (`hitCells`), never over a neighbour's. */
export const HIT_PX = 24;
/** The tiers keep this much over every head for his life (px: what the ring of one row of the least dots, or the bar's frame, stands
 *  out over the room kept in world units). 2026-12-26 (owner: "the dots show me how many questions are needed … make it in 2 rows or
 *  more") — a life on the tiers is up to LIFE_ROWS_TIERS rows of dots (one row and the room of the others in px), the bar only beyond; where the room for them would make the guardians
 *  smaller than HIT_PX (many on a phone), one row (`ArenaLayout.lifeRows`). */
export const LIFE_ROWS_TIERS = 4;
/** … and only while the guardians keep at least this share of their size with one row. */
const ROWS_KEEP = 0.8;
/** The px kept over a head for `rows` rows of dots at `pxK` px per world unit (a row: the closest pitch of his dots, never under 9 px). */
const livesPxOf = (rows: number, pxK: number): number => 6 + (rows - 1) * 1.15 * Math.max(DOT_MIN_TIERS / DOT_SEEN, LIFE_PITCH_MIN * U_K * pxK);
/** The layout's key: the scope, the band, and who stands (his outline, his sector) in which order. */
const layoutKey = (scope: ArenaScope, members: readonly ArenaMember[], W: number, H: number): string =>
  `${scope === 'tower' ? 'tower' : shapeKey(scope)}|${Math.round(W)}x${Math.round(H)}|${members.map((g) => `${g.id}:${shapeKey(g.shape)}:${g.sector ?? 0}`).join(',')}`;

interface Placed { readonly x: number; readonly y: number; readonly sx: number; readonly sy: number; readonly row: 0 | 1 }
/** One way to stand: rows, column spacing, the basin's middle (y) and radius. */
interface Stand { readonly rows: 1 | 2; readonly col: number; readonly by: number; readonly rb: number }
const centreOf = (st: Stand): { readonly x: number; readonly y: number } => ({ x: 0, y: st.by + st.rb + CENTRE_GAP });

/** How far a ground point (y, at height h) lies in front of the camera (along its axis; x does not change it: the camera looks
 *  straight along −y). */
const depthAt = (v: ArenaView, y: number, h: number): number => {
  const p = to3(0, y, h), W = v.world;
  return -((p[0] - v.eye[0]) * W[8]! + (p[1] - v.eye[1]) * W[9]! + (p[2] - v.eye[2]) * W[10]!);
};

/**
 * 2026-12-25 (coordinator: the asker's dots lay on the body of the guardian behind him) — the column behind the centre stays free: with
 * two or more guardians the slots are −k … −1, 1 … k (never 0), so the one who asks stands in a gap of the arc, his dots over nobody.
 */
const slotOf = (j: number, n: number): number => { if (n <= 1) return 0; const k = Math.ceil(n / 2); return j < k ? j - k : j - k + 1; };

/**
 * The places on a floor of outer radius R (`outline` already × R), or null when the basin, the centre or one guardian would not stand
 * on it. The columns are even ON THE SCREEN: the back row and the step in front keep the screen column of their place in the front
 * row (`v`: the camera of this floor — a farther point lies a little further out, a nearer one a little further in), so the second row
 * never leans into a neighbour's column.
 */
function placeAll(ids: readonly string[], outline: readonly number[], R: number, st: Stand, v: ArenaView, gaps: readonly number[] = []): Placed[] | null {
  if (!insideBy(outline, 0, st.by, st.rb + 0.25 + 0.02 * R)) return null;
  const n = ids.length, out: Placed[] = [];
  const m = PLINTH_R + 0.2 + 0.02 * R, mf = 0.45 + 0.02 * R;
  const c = centreOf(st);
  if (!insideBy(outline, c.x, c.y, mf)) return null;
  const baseY = st.by + st.rb + STEP + PLINTH_R + 0.15;
  /* 2026-12-25 — an aisle (AISLE_ARC columns) between two sectors; the free column behind the centre stays in the middle. */
  const k = Math.ceil(n / 2), shift = n <= 1 ? 0 : ((gaps[k - 1] ?? 0) + (gaps[k] ?? 0)) / 2;
  const half = Math.max(1, (n <= 1 ? 0 : k) * st.col + (Math.max(0, ...gaps.slice(0, n)) * st.col) / 2);
  const ex = v.eye[0], mid = 0.8;
  for (let j = 0; j < n; j += 1) {
    const id = ids[j]!;
    const xi = n === 1 ? 0 : (slotOf(j, n) + (gaps[j] ?? 0) - shift) * st.col + jit(id, 'x') * 0.03 * st.col;
    /* A loose arc round the basin: its ends come a little towards the learner; each a little irregular (stable per tower). */
    const front = baseY - (0.12 * xi * xi) / half + jit(id, 'y') * 0.14;
    const row: 0 | 1 = st.rows === 2 && j % 2 === 1 ? 1 : 0;
    const y = front + row * ROW_GAP, sy = front - STEP;
    const dFront = depthAt(v, front, mid);
    const x = ex + (xi - ex) * (depthAt(v, y, mid) / dFront), sx = ex + (xi - ex) * (depthAt(v, sy, mid) / dFront);
    if (!insideBy(outline, x, y, m) || !insideBy(outline, sx, sy, mf)) return null;
    out.push({ x, y, sx, sy, row });
  }
  return out;
}

/** What the camera must show of these places: the floor, every guardian as tall as he can grow with LIVES_ROOM rows of dots on his
 *  plinth, and the centre with one grown asker. */
function framePoints(outline: readonly number[], thick: number, placed: readonly Placed[], lightsW: number, centre: { readonly x: number; readonly y: number } | null): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i < outline.length; i += 2) { pts.push(to3(outline[i]!, outline[i + 1]!, 0)); pts.push(to3(outline[i]!, outline[i + 1]!, -thick)); }
  const top = HEAD_TOP * GROW_LIMIT + UP_K + 0.6 * U_K + (LIVES_ROOM - 1) * LIFE_PITCH_MIN * U_K;
  const at: (readonly [number, number, number])[] = placed.map((s) => [s.x, s.y, PLINTH_H] as const);
  if (centre !== null && placed.length > 0) at.push([centre.x, centre.y, 0]);
  for (const [x, y, foot] of at) for (const dx of [-lightsW / 2, lightsW / 2]) { pts.push(to3(x + dx, y, foot + top)); pts.push(to3(x + dx, y, foot)); }
  return pts;
}

/**
 * The arena for these guardians (in their order, left to right) in a w × h band (CSS px). Pure and stable: the same input gives the
 * same places. One guardian is 1 high; the floor is the smallest of the scope's outline that holds the basin, the centre and every
 * plinth (and the step in front of it); of the ways to stand (one or two rows, the group a little nearer or farther) the one that shows
 * the guardians largest on this band wins.
 */
export function arenaLayout(scope: ArenaScope, members: readonly ArenaMember[], w: number, h: number): ArenaLayout {
  /* 2026-12-25 (owner: "think how to show … 40 guardians … in one amphitheater") — more than ARC_MAX: the tiers. */
  if (members.length > ARC_MAX) return tiersLayout(scope, members, w, h);
  const floorShape = scope === 'tower' ? ROUND : scope;
  const unit = outlineOf(floorShape);
  const ids = members.map((g) => g.id);
  const n = ids.length;
  /* An aisle between two sectors (AISLE_ARC columns, counted from the left). */
  const gaps: number[] = [];
  for (let j = 0, acc = 0; j < n; j += 1) { if (j > 0 && (members[j]!.sector ?? 0) !== (members[j - 1]!.sector ?? 0)) acc += AISLE_ARC; gaps.push(acc); }
  const W = Math.max(1, w), H = Math.max(1, h), elev = elevOf(W / H);
  const rb = scope === 'tower' ? 0.9 : 1 + 0.04 * n, rim = 0.1;
  const thickOf = (R: number): number => Math.max(0.22, 0.03 * R);
  /* The camera of the unit floor; for a floor of radius R it is the same, R times as far (the depth of the rows comes from it). */
  const unitPts: Vec3[] = [];
  for (let i = 0; i < unit.length; i += 2) { unitPts.push(to3(unit[i]!, unit[i + 1]!, 0)); unitPts.push(to3(unit[i]!, unit[i + 1]!, -0.05)); }
  const v1 = frameView(unitPts, W, H, elev);
  const viewAt = (R: number): ArenaView => viewOf([v1.eye[0] * R, v1.eye[1] * R, v1.eye[2] * R], [v1.target[0] * R, v1.target[1] * R, v1.target[2] * R], W, H, elev);
  const minR = (st: Stand): number | null => {
    const ok = (R: number): boolean => placeAll(ids, unit.map((c) => c * R), R, st, viewAt(R), gaps) !== null;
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
      const outline = unit.map((c) => c * R), placed = placeAll(ids, outline, R, st, viewAt(R), gaps);
      if (placed === null) continue;
      const view = frameView(framePoints(outline, thickOf(R), placed, lightsW, centreOf(st)), W, H, elev);
      const s0 = placed[0] ?? { x: 0, y: st.by + rb + 1.4 };
      const px = Math.abs(projectAt(view, s0.x, s0.y, 0).y - projectAt(view, s0.x, s0.y, 1).y);
      if (best === null || px > best.px * 1.001 || (Math.abs(px - best.px) <= best.px * 0.001 && R < best.R)) best = { st, R, px, placed, view, lightsW };
    }
  }
  if (best === null) {
    /* Nothing found (never with sane input): one round floor, nobody on it. */
    const R = 3, outline = unit.map((c) => c * R);
    best = { st: { rows: 1, col: COL_ONE, by: -1, rb }, R, px: 0, placed: [], view: frameView(framePoints(outline, thickOf(R), [], 1, null), W, H, elev), lightsW: 1 };
  }
  const { st, R, lightsW } = best;
  let { placed, view } = best;
  const outline = unit.map((c) => c * R);
  const centre = centreOf(st);
  /* The columns once more with the camera that really shows them (the floor's camera only estimated how far each row stands). */
  for (let pass = 0; pass < 2 && placed.length > 0; pass += 1) {
    const again = placeAll(ids, outline, R, st, view, gaps);
    if (again === null) break;
    placed = again;
    view = frameView(framePoints(outline, thickOf(R), placed, lightsW, centre), W, H, elev);
  }
  const spots: ArenaSpot[] = placed.map((p, i) => {
    const g = members[i]!;
    return { id: g.id, index: i, shape: g.shape, shapeKey: shapeKey(g.shape), x: p.x, y: p.y, fx: centre.x, fy: centre.y, sx: p.sx, sy: p.sy, row: p.row, lightsW, z: 0, sector: g.sector ?? 0, way: null };
  });
  const key = layoutKey(scope, members, W, H);
  const pxAt = (x: number, y: number, z: number): number => Math.abs(projectAt(view, x + 0.5, y, z).x - projectAt(view, x - 0.5, y, z).x);
  const px = Math.min(pxAt(centre.x, centre.y, HEAD_TOP), ...spots.map((s) => pxAt(s.x, s.y, PLINTH_H + HEAD_TOP)));
  return {
    key, floor: { shape: floorShape, R, outline, thick: thickOf(R) }, basin: { x: 0, y: st.by, r: st.rb, rim }, centre,
    h: GUARD_H, plinthR: PLINTH_R, plinthH: PLINTH_H, step: STEP, u: U_K, lightsUp: UP_K,
    rows: st.rows, col: st.col, spots, byId: new Map(spots.map((s) => [s.id, s] as const)), view, px,
    kind: 'arc', tiers: [], growMax: GROW_LIMIT, sectors: new Set(members.map((g) => g.sector ?? 0)).size
  };
}


/** The tiers: what stands over a guardian's feet on his tier (world units: his head grown to GROW_TIERS, the gap, his first row of
 *  dots with its room); over that LIVES_PX px for a second row. */
const TIER_TOP = HEAD_TOP * GROW_TIERS + UP_K + 1.35 * U_K;

/**
 * 2026-12-25 (owner: "how to show the guardians that 40 guardians are possible in one amphitheater") — THE TIERS: more than ARC_MAX
 * guardians stand in an amphitheatre behind the basin. Every sector (a sub-region) is its own stand of neighbouring plinths, an aisle
 * between two stands (a gap; no words on the floor); a central aisle behind the centre, so the one who asks stands in its mouth with
 * nobody behind him. In a stand the guardians fill its columns from the front tier up, column by column, in their order (a group of a
 * split sector is a block of neighbouring columns). Each tier stands so much higher than the one in front that, ON THE SCREEN, the
 * front of its plinths stands over the heads and lives of the tier in front (grown to GROW_TIERS); a column keeps its screen column
 * on every tier (a farther tier a little wider). Of the ways to stand (how many tiers, how far apart the columns) the one wins where
 * every guardian's target is at least HIT_PX wide and high and the farthest heads are largest; when no way gives HIT_PX (hundreds on a
 * phone), the one closest to it.
 */
function tiersLayout(scope: ArenaScope, members: readonly ArenaMember[], w: number, h: number): ArenaLayout {
  const floorShape = scope === 'tower' ? ROUND : scope, unit = outlineOf(floorShape);
  const n = members.length, W = Math.max(1, w), H = Math.max(1, h), elev = elevOf(W / H);
  const rb = 1.3, rim = 0.1;
  const centre = { x: 0, y: rb + CENTRE_GAP };
  /* Tier 0's middle: a step behind the centre (the asker stands in the central aisle's mouth). */
  const y0 = centre.y + 0.55 + TIER_D / 2;
  const yAt = (r: number): number => y0 + r * TIER_D;
  /* The stage: the scope's outline round the basin and the centre. */
  const Rf = (centre.y + 0.75) / Math.max(0.3, inradiusOf(floorShape));
  const outline = unit.map((c) => c * Rf), thick = Math.max(0.22, 0.03 * Rf);
  /* The sectors in the guardians' order (each a run of neighbours). */
  const runs: { sector: number; n: number }[] = [];
  for (const g of members) { const s = g.sector ?? 0, last = runs[runs.length - 1]; if (last !== undefined && last.sector === s) last.n += 1; else runs.push({ sector: s, n: 1 }); }

  /** The columns for R tiers (in column widths, the central aisle's middle at 0): per run ceil(n / R), an aisle between two runs, the
   *  central aisle at the run boundary nearest the middle, else in the run there (a stair through the middle of its stand). */
  interface Cols { readonly colX: readonly number[]; readonly colRun: readonly number[]; readonly block: readonly number[]; readonly aisles: readonly number[] }
  const columnsOf = (R: number): Cols => {
    const items: { kind: 'col' | 'aisle'; run: number }[] = [];
    runs.forEach((run, i) => { if (i > 0) items.push({ kind: 'aisle', run: i }); for (let c = 0; c < Math.ceil(run.n / R); c += 1) items.push({ kind: 'col', run: i }); });
    const wOf = (k: 'col' | 'aisle' | 'mid'): number => (k === 'col' ? 1 : k === 'mid' ? AISLE_MID : AISLE_T);
    const total = items.reduce((s, it) => s + wOf(it.kind), 0);
    let pos = 0, bestA = -1, bestAd = Infinity, bestC = -1, bestCd = Infinity;
    items.forEach((it, i) => {
      if (it.kind === 'aisle') { const d = Math.abs(pos + AISLE_T / 2 - total / 2); if (d < bestAd) { bestAd = d; bestA = i; } }
      else if (i > 0 && items[i - 1]!.kind === 'col') { const d = Math.abs(pos - total / 2); if (d < bestCd) { bestCd = d; bestC = i; } }
      pos += wOf(it.kind);
    });
    const onAisle = bestA >= 0 && (bestAd <= Math.max(1, 0.12 * total) || bestC < 0);
    const at = onAisle ? bestA : bestC >= 0 ? bestC : items.length;
    const seq: { kind: 'col' | 'aisle' | 'mid'; run: number }[] = [];
    items.forEach((it, i) => { if (i === at) { seq.push({ kind: 'mid', run: it.run }); if (onAisle) return; } seq.push(it); });
    if (at >= items.length) seq.push({ kind: 'mid', run: runs.length - 1 });
    const colX: number[] = [], colRun: number[] = [], block: number[] = [], aisles: number[] = [];
    let x = 0, mid = 0, b = 0;
    for (const it of seq) {
      const wd = wOf(it.kind);
      if (it.kind === 'col') { colX.push(x + 0.5); colRun.push(it.run); block.push(b); }
      else { aisles.push(x + wd / 2); b += 1; if (it.kind === 'mid') mid = x + wd / 2; }
      x += wd;
    }
    /* Round both ends of the whole stand too. */
    aisles.push(-0.6, x + 0.6);
    return { colX: colX.map((v) => v - mid), colRun, block, aisles: aisles.map((v) => v - mid) };
  };
  /** Where each member stands: his column (index) and tier — a run fills its columns from the front, column by column. */
  const placeOf = (R: number): { c: number; r: number }[] => {
    const out: { c: number; r: number }[] = [];
    let first = 0;
    for (const run of runs) { for (let k = 0; k < run.n; k += 1) out.push({ c: first + Math.floor(k / R), r: k % R }); first += Math.ceil(run.n / R); }
    return out;
  };

  interface Try {
    readonly R: number; readonly col: number; readonly cols: Cols; readonly z: readonly number[]; readonly spread: readonly number[];
    readonly view: ArenaView; readonly colPx: number; readonly tierPx: number; readonly px: number; readonly ok: boolean; readonly room: number;
  }
  const tryOne = (R: number, col: number, rows: number): Try => {
    const cols = columnsOf(R), lightsW = Math.min(1.35, 0.9 * col);
    let pxK = Math.max(4, H / (R * 2.4 + 3));
    let LIVES_PX = livesPxOf(rows, pxK);
    const z: number[] = Array.from({ length: R }, (_, r) => r * Math.max(0.3, TIER_TOP + LIVES_PX / pxK - TIER_D * Math.tan(elev)));
    let spread: number[] = Array.from({ length: R }, () => 1);
    const xOf = (cx: number, r: number): number => cx * col * spread[r]!;
    const lo = cols.colX[0]! - 0.5, hi = cols.colX[cols.colX.length - 1]! + 0.5;
    const points = (): Vec3[] => {
      const pts: Vec3[] = [];
      for (let i = 0; i < outline.length; i += 2) { pts.push(to3(outline[i]!, outline[i + 1]!, 0)); pts.push(to3(outline[i]!, outline[i + 1]!, -thick)); }
      const live = LIVES_PX / pxK;
      for (let r = 0; r < R; r += 1) {
        const y = yAt(r), zr = z[r]! + TIER_LIP;
        for (const x of [xOf(lo, r), xOf(hi, r)]) pts.push(to3(x, y - TIER_D / 2, zr), to3(x, y + TIER_D / 2, zr), to3(x, y - TIER_D / 2, -thick));
        for (const x of [xOf(lo + 0.5, r) - lightsW / 2, xOf(hi - 0.5, r) + lightsW / 2]) pts.push(to3(x, y, zr + PLINTH_H + TIER_TOP + live));
      }
      pts.push(to3(centre.x, centre.y, 0), to3(centre.x - lightsW / 2, centre.y, TIER_TOP + live), to3(centre.x + lightsW / 2, centre.y, TIER_TOP + live));
      return pts;
    };
    let view = frameView(points(), W, H, elev);
    const sy = (y: number, hh: number): number => projectAt(view, 0, y, hh).y;
    const pxOf = (y: number, hh: number): number => Math.abs(projectAt(view, 0.5, y, hh).x - projectAt(view, -0.5, y, hh).x);
    for (let pass = 0; pass < 4; pass += 1) {
      /* Each tier's height: the front of its plinths 2 px over the heads and lives of the tier in front, on the screen. */
      for (let r = 1; r < R; r += 1) {
        const want = sy(yAt(r - 1), z[r - 1]! + TIER_LIP + PLINTH_H + TIER_TOP) - 2
          - 6 - ((LIVES_PX - 6) / pxK) * Math.max(pxK, pxOf(yAt(r - 1), z[r - 1]! + TIER_LIP + PLINTH_H + TIER_TOP));
        let zr = Math.max(z[r - 1]!, z[r]!);
        for (let it = 0; it < 3; it += 1) {
          const s1 = sy(yAt(r) - 0.3, zr + TIER_LIP + PLINTH_H), slope = sy(yAt(r) - 0.3, zr + TIER_LIP + PLINTH_H + 1) - s1;
          if (Math.abs(slope) < 1e-9) break;
          zr = Math.max(z[r - 1]!, zr + (want - s1) / slope);
        }
        z[r] = zr;
      }
      /* Every column keeps its screen column on every tier (a farther point a little further out). */
      const d0 = depthAt(view, yAt(0), z[0]! + TIER_LIP + 0.8);
      spread = Array.from({ length: R }, (_, r) => depthAt(view, yAt(r), z[r]! + TIER_LIP + 0.8) / d0);
      pxK = Math.max(1, Math.min(...Array.from({ length: R }, (_, r) => pxOf(yAt(r), z[r]! + TIER_LIP + PLINTH_H + HEAD_TOP))));
      LIVES_PX = livesPxOf(rows, pxK);
      view = frameView(points(), W, H, elev);
    }
    const h0 = z[0]! + TIER_LIP + 0.8;
    const colPx = Math.abs(projectAt(view, xOf(cols.colX[0]! + 0.5, 0), yAt(0), h0).x - projectAt(view, xOf(cols.colX[0]! - 0.5, 0), yAt(0), h0).x);
    let tierPx = Infinity;
    for (let r = 0; r < R; r += 1) {
      const foot = sy(yAt(r) - 0.3, z[r]! + TIER_LIP + PLINTH_H);
      const above = r + 1 < R ? sy(yAt(r + 1) - 0.3, z[r + 1]! + TIER_LIP + PLINTH_H) : sy(yAt(r), z[r]! + TIER_LIP + PLINTH_H + TIER_TOP) - LIVES_PX;
      tierPx = Math.min(tierPx, foot - above);
    }
    const px = Math.min(pxOf(centre.y, HEAD_TOP), ...Array.from({ length: R }, (_, r) => pxOf(yAt(r), z[r]! + TIER_LIP + PLINTH_H + HEAD_TOP)));
    return { R, col, cols, z, spread, view, colPx, tierPx, px, ok: colPx >= HIT_PX + 0.5 && tierPx >= HIT_PX + 0.5, room: (LIVES_PX - 6) / pxK };
  };
  const bestFor = (rows: number, from: number, to: number): Try | null => {
    let b: Try | null = null;
    for (const col of COLS_T) for (let R = from; R <= to; R += 1) {
      /* One long row seen from its middle: many rows of dots lean into the neighbour's at its ends — two at most, in wider columns. */
      if (R === 1 && (rows > 2 || (rows > 1 && col < 1.2))) continue;
      const c = tryOne(R, col, rows);
      const better = b === null || (c.ok && !b.ok)
        || (c.ok === b.ok && (c.ok ? c.px > b.px * 1.001 : Math.min(c.colPx, c.tierPx) > Math.min(b.colPx, b.tierPx) * 1.001));
      if (better) b = c;
    }
    return b;
  };
  /* One row first; more rows (the most that fit) near that shape, while every target stays whole and the heads nearly as large. */
  let best = bestFor(1, 1, Math.max(1, Math.min(n, 18)))!, lifeRows = 1;
  if (best.ok) for (let rows = LIFE_ROWS_TIERS; rows > 1; rows -= 1) {
    const c = bestFor(rows, Math.max(Math.min(2, best.R), best.R - 1), best.R);
    if (c !== null && c.ok && c.px >= ROWS_KEEP * best.px) { best = c; lifeRows = rows; break; }
  }
  const { R, col, cols, z, spread, view } = best;
  const lightsW = Math.min(1.35, 0.9 * col);
  const xOn = (cx: number, r: number): number => cx * col * spread[r]!;
  const at = placeOf(R);
  const spots: ArenaSpot[] = members.map((g, i) => {
    const { c, r } = at[i]!;
    const x = xOn(cols.colX[c]!, r), y = yAt(r), zs = z[r]! + TIER_LIP;
    const front = y - TIER_D / 2 + 0.15, floorY = yAt(0) - TIER_D / 2 - 0.3;
    let way: number[];
    if (r === 0) way = [x, y, zs, x, floorY, 0, centre.x, centre.y, 0];
    else {
      /* Off his plinth to his tier's front, along it to the nearest aisle, down the aisle to the stage, to the centre. */
      const cx = cols.colX[c]!, aisle = cols.aisles.reduce((p, q) => (Math.abs(q - cx) < Math.abs(p - cx) ? q : p), cols.aisles[0]!);
      way = [x, y, zs, x, front, zs, xOn(aisle, r), front, zs, xOn(aisle, 0), floorY, 0, centre.x, centre.y, 0];
    }
    return { id: g.id, index: i, shape: g.shape, shapeKey: shapeKey(g.shape), x, y, fx: centre.x, fy: centre.y, sx: way[3]!, sy: way[4]!, row: r, lightsW, z: zs, sector: g.sector ?? 0, way };
  });
  /* The stands: one block per tier for each run of neighbouring columns (a sector, or its half beside the central aisle) — up to the
     highest tier anybody of that run stands on (a small sector is a low stand, never a pillar of empty tiers). */
  const tiers: ArenaTier[] = [];
  const blocks = new Map<number, number[]>();
  cols.block.forEach((b, c) => { const l = blocks.get(b); if (l === undefined) blocks.set(b, [c]); else l.push(c); });
  const topOf = new Map<number, number>();
  for (const { c, r } of at) { const b = cols.block[c]!; topOf.set(b, Math.max(topOf.get(b) ?? -1, r)); }
  for (const [b, cs] of blocks) {
    const sector = runs[cols.colRun[cs[0]!]!]!.sector;
    for (let r = 0; r <= (topOf.get(b) ?? -1); r += 1) {
      tiers.push({ x0: xOn(cols.colX[cs[0]!]! - 0.5, r) + 0.04, x1: xOn(cols.colX[cs[cs.length - 1]!]! + 0.5, r) - 0.04, y0: yAt(r) - TIER_D / 2, y1: yAt(r) + TIER_D / 2, z: z[r]! + TIER_LIP, sector, row: r });
    }
  }
  const pxAt = (x: number, y: number, zz: number): number => Math.abs(projectAt(view, x + 0.5, y, zz).x - projectAt(view, x - 0.5, y, zz).x);
  const px = Math.min(pxAt(centre.x, centre.y, HEAD_TOP), ...spots.map((s) => pxAt(s.x, s.y, s.z + PLINTH_H + HEAD_TOP)));
  return {
    key: layoutKey(scope, members, W, H), floor: { shape: floorShape, R: Rf, outline, thick }, basin: { x: 0, y: 0, r: rb, rim }, centre,
    h: GUARD_H, plinthR: PLINTH_R, plinthH: PLINTH_H, step: STEP, u: U_K, lightsUp: UP_K,
    rows: R, col, spots, byId: new Map(spots.map((s) => [s.id, s] as const)), view, px,
    kind: 'tiers', lifeRows, lifeRoom: best.room, tiers, growMax: GROW_TIERS, sectors: new Set(runs.map((r) => r.sector)).size
  };
}

/**
 * Where a guardian stands `f` of his way from his plinth (0) to the centre (1), and the ground's height there: the arc — a soft bend
 * through the step in front of his plinth (on the floor); the tiers — along his way's points (`ArenaSpot.way`), evenly by length.
 */
export function wayAt(sp: Pick<ArenaSpot, 'x' | 'y' | 'sx' | 'sy' | 'fx' | 'fy'> & { readonly way?: readonly number[] | null; readonly z?: number }, f: number): { readonly x: number; readonly y: number; readonly z: number } {
  const k = clamp01(f), w = sp.way;
  if (k <= 0) return { x: sp.x, y: sp.y, z: sp.z ?? 0 };
  if (w === undefined || w === null || w.length < 6) {
    const a = 1 - k;
    return { x: a * a * sp.x + 2 * a * k * sp.sx + k * k * sp.fx, y: a * a * sp.y + 2 * a * k * sp.sy + k * k * sp.fy, z: (sp.z ?? 0) * a };
  }
  const seg = (i: number): number => Math.hypot(w[i]! - w[i - 3]!, w[i + 1]! - w[i - 2]!, w[i + 2]! - w[i - 1]!);
  let total = 0;
  for (let i = 3; i < w.length; i += 3) total += seg(i);
  let left = k * total;
  for (let i = 3; i < w.length; i += 3) {
    const s = seg(i);
    if (left <= s || i + 3 >= w.length) {
      const t = s <= 1e-9 ? 1 : clamp01(left / s);
      return { x: w[i - 3]! + (w[i]! - w[i - 3]!) * t, y: w[i - 2]! + (w[i + 1]! - w[i - 2]!) * t, z: w[i - 1]! + (w[i + 2]! - w[i - 1]!) * t };
    }
    left -= s;
  }
  return { x: sp.fx, y: sp.fy, z: 0 };
}

/* -- One frame --------------------------------------------------------------------------------------------------------------------- */

/** The asker now: who asked before (walks back) and who asks now (walks to the centre), from `since`. */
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
  /** 2026-12-25 — where the moment's spark starts (band px: the answer on the card, `ArenaMoment.spark` taken into the band); null: none. */
  readonly spark?: { readonly x: number; readonly y: number } | null;
}

/** A figure's three colours (feet, body, head). */
export interface FigureColours { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb }
/** A guardian's figure now (the fields `figure.createGuardians` reads of a pose, and his colours). */
export interface ArenaFigure {
  readonly id: string;
  readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number;
  /** Feet's step phase 0 … 1 while he walks, −1 standing. */
  readonly step: number;
  readonly here: number; readonly bow: number; readonly scale: number; readonly alpha: number;
  readonly hue: number;
  /** 0 … 1: how far W6 has turned his colours (1: done or no W6). */
  readonly side: number;
  /** His colours now (white, his tone, or between them while W6 turns them). */
  readonly colours: FigureColours;
  /** Whether he asks now (stands at the centre). */
  readonly asking: boolean;
  /** 2026-12-25 — his dots now (taken and held): how many rows stand over his head (the arena's `ArenaDraw.grid`). */
  readonly lives: number;
  /** 2026-12-25 — he waits (groups mode): paler, his life one short bar. */
  readonly dim?: boolean;
}
/** A plinth: a band along the edge of its top in its guardian's colour (`PLINTH_BAND`), so the shape reads as his. */
export interface ArenaPlinth { readonly id: string; readonly hue: number; readonly band: Rgb; readonly shape: ArenaShape; readonly shapeKey: string; readonly x: number; readonly y: number; readonly r: number; readonly h: number; readonly sink: number; readonly alpha: number; readonly z: number }
/** A dot (a billboard): its middle, diameter (world units: DOT_BILL × the pitch; the visible dot is LIFE_DISC of the pitch), its colour
 *  on the way light red (`g` 0: a life he holds) … light green (1: taken; `m3Guardians.lifeColour`), opacity; `ring` 0 … 1: its thin
 *  dark ring (`lifeRing`; the travelling light has none, only a soft glow). */
export interface ArenaLight {
  readonly x: number; readonly y: number; readonly z: number; readonly d: number; readonly g: number; readonly a: number; readonly ring: number;
  /** 2026-12-25 — a bar's segment or frame (a flat rectangle facing the camera): `d` its width, `h` its height; absent: a round dot. */
  readonly h?: number;
  /** The bar's frame: drawn in the ring's dark colour, under its segments. */
  readonly edge?: boolean;
  /** 2026-12-26 — a repetition's dot: whether it is put out (`g` says how well it is known); absent: `g` says it. */
  readonly taken?: boolean;
}
/** 2026-12-25 — the spark in flight (band px): its middle, its diameter, its colour (`g` as a dot's), its opacity. */
export interface ArenaSpark { readonly x: number; readonly y: number; readonly d: number; readonly g: number; readonly a: number }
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
  /** None since 2026-12-25 (a guardian who comes over stays on his plinth); kept for the pictures' shape. */
  readonly flowers: readonly ArenaFlower[];
  /** One or two water surfaces (two while it cross-fades to its new level: reduced motion). */
  readonly water: readonly ArenaWater[];
  /** 2026-12-25 — the arena's one grid of dots now (the same pitch and row length over every guardian). */
  readonly grid: LivesGrid;
  /** 2026-12-25 — the lives drawn as one segmented bar (its segments' height and the frame round them, world units); null: dots. */
  readonly bar: { readonly h: number; readonly pad: number } | null;
  /** The spark in flight (null: none now). */
  readonly spark: ArenaSpark | null;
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

/** How far along his way to the centre each guardian stands (0 on his plinth … 1 at the centre), and a fade (reduced: he cross-fades). */
function forwardOf(s: ArenaState, id: string, now: number): { readonly f: number; readonly fade: number; readonly moving: number } {
  const a = s.ask;
  const done = s.motion === 'off' || a.since <= s.skipped || !Number.isFinite(a.since);
  const fromStands = a.from !== null && a.from !== a.to && s.guardians.some((g) => g.id === a.from);
  if (id === a.from && id !== a.to) {
    const k = done ? 1 : clamp01((now - a.since) / ARENA_MS.back);
    if (s.motion === 'reduced' && !done) return { f: k >= 0.5 ? 0 : 1, fade: Math.abs(1 - 2 * k), moving: -1 };
    return { f: 1 - moMove(k), fade: 1, moving: k > 0 && k < 1 ? k : -1 };
  }
  if (id === a.to) {
    const t0 = a.since + (fromStands ? ARENA_MS.lead : 0);
    const k = done ? 1 : clamp01((now - t0) / ARENA_MS.forward);
    if (s.motion === 'reduced' && !done) return { f: k >= 0.5 ? 1 : 0, fade: now < t0 ? 1 : Math.abs(1 - 2 * k), moving: -1 };
    return { f: moOut(k), fade: 1, moving: k > 0 && k < 1 ? k : -1 };
  }
  return { f: 0, fade: 1, moving: -1 };
}

/** One dot of a life between two states (pooled per frame: the caller reads it at once). */
const DOT = { x: 0, y: 0 }, DOT_B = { x: 0, y: 0 };

/**
 * 2026-12-25 — his life over his head (centre `cx`, `cy`, the bottom row at height `cz`): before the moment `nB` dots of which `tB`
 * taken, after it `nA` / `tA`, on the arena's grid before (`GB`) and after (`GA`). Taken dots light green, first; held ones light red.
 * A dot that turns (a right answer: W4, `kTurn`) changes its colour along the way and grows and settles (full motion; reduced: only the
 * colour); a dot that comes (a wrong answer: W5, `kCome`) grows in from LIFE_NEW × and fades in (reduced: only fades); the others glide
 * to their new places (the row centred anew, or a grid that changed) within the same W5. `k` −1: not begun. Returns where dot `want`
 * stands now (the spark's target) in `hit` when given. The arena's lives after the moment a bar (`LA.bar`): a dark frame first, then
 * one segment per life (the turn grows only its height, so it never covers a neighbour). `dB`, `dA` (a repetition): the dots' own colours before
 * and after; one that sinks (a wrong answer) changes with `kCome`, without growing.
 */
function livesOver(out: ArenaLight[], cx: number, cy: number, cz: number, alpha: number, LB: ArenaLives, LA: ArenaLives,
  nB: number, tB: number, nA: number, tA: number, kTurn: number, kCome: number, motion: ArenaMotion, want = -1, hit?: [number, number, number, number], solid = false,
  dB?: readonly number[], dA?: readonly number[]): void {
  const full = motion === 'full';
  const GB = LB.grid, GA = LA.grid, bar = LA.bar > 0;
  /* A bar: everybody's the same frame (his room), his own segments in it (a long life: thinner ones). */
  const gB = bar ? barRow(LA, nB) : livesGridAs(GB, nB), gA = bar ? barRow(LA, nA) : livesGridAs(GA, nA);
  const moved = nA !== nB || gB.pitch !== gA.pitch || gB.perRow !== gA.perRow;
  const glide = !moved ? 1 : kCome < 0 ? 0 : full ? moOut(clamp01(kCome)) : kCome >= 1 ? 1 : 0;
  const pitch = gB.pitch + (gA.pitch - gB.pitch) * glide;
  const turn = kTurn < 0 ? 0 : moOut(clamp01(kTurn)), come = kCome < 0 ? 0 : moOut(clamp01(kCome));
  const n = Math.max(nA, nB);
  const gap = bar && !solid && pitch * LA.px >= BAR_GAP_FROM ? BAR_GAP_PX / LA.px : 0;
  if (bar && n > 0 && alpha > 0.003) out.push({ x: cx, y: cy, z: cz, d: LA.w, h: LA.bar + 2 * LA.pad, g: 0, a: alpha, ring: 1, edge: true });
  for (let i = 0; i < n; i += 1) {
    const inA = i < nA, inB = i < nB;
    if (inA) lifeAt(gA, i, DOT); else lifeAt(gB, i, DOT);
    if (inB) lifeAt(gB, i, DOT_B); else { DOT_B.x = DOT.x; DOT_B.y = DOT.y; }
    const x = cx + DOT_B.x + (DOT.x - DOT_B.x) * glide, z = cz + DOT_B.y + (DOT.y - DOT_B.y) * glide;
    /* The spark's target: where this dot stands (a new one: where it will come, at its full size), drawn yet or not. */
    if (i === want && hit !== undefined) { hit[0] = x; hit[1] = cy; hit[2] = z; hit[3] = bar ? 2 * LA.bar : DOT_BILL * gA.pitch; }
    const g0 = dB?.[i] ?? (i < tB ? 1 : 0), g1 = dA?.[i] ?? (i < tA ? 1 : 0);
    let g = g1, d = bar ? pitch - gap : DOT_BILL * pitch, h = LA.bar, a = alpha;
    if (inA && inB && g0 !== g1) {
      g = g0 + (g1 - g0) * (g1 > g0 ? turn : come);
      if (full && g1 > g0 && kTurn > 0 && kTurn < 1) { if (bar) h *= lifeTurnScale(kTurn); else d *= lifeTurnScale(kTurn); }
    } else if (inA && !inB) {
      /* W5: a new light red dot. */
      if (kCome < 0) continue;
      a = alpha * come;
      if (full && kCome < 1) { const s = LIFE_NEW + (1 - LIFE_NEW) * come; d *= s; h *= s; }
    } else if (!inA && inB) {
      /* A dot that goes (the life got shorter: never in a run, kept for odd input). */
      if (kCome >= 1) continue;
      g = g0; a = alpha * (1 - come);
    }
    if (a <= 0.003) continue;
    const own = dA === undefined ? {} : { taken: g >= 0.999 };
    out.push(bar ? { x, y: cy, z, d, h, g, a, ring: 1, ...own } : { x, y: cy, z, d, g, a, ring: 1, ...own });
  }
}

const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => (k <= 0 ? a : k >= 1 ? b : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const mixColours = (a: FigureColours, b: FigureColours, k: number): FigureColours =>
  (k <= 0 ? a : k >= 1 ? b : { body: mixRgb(a.body, b.body, k), head: mixRgb(a.head, b.head, k), feet: mixRgb(a.feet, b.feet, k) });

/** The spark's size where it starts (px): a small dot, then the size of the dot it flies to. */
export const SPARK_PX = 12;

/** A guardian's lives before and after the moment: dots and how many of them are taken. */
interface LivesBA { readonly nB: number; readonly tB: number; readonly nA: number; readonly tA: number; readonly b: ArenaBefore; readonly dB?: readonly number[]; readonly dA?: readonly number[] }

/**
 * 2026-12-25 (coordinator: "the dots are tiny and wrap into many rows … a readable minimum size … above some count ONE coherent
 * segmented progress bar, the same look for every guardian; never many rows of tiny dots") — a dot is never smaller on the screen than
 * DOT_MIN_PX (its ring included, at the farthest guardian: `ArenaLayout.px`); a life longer than LIFE_ROWS_ARENA rows of such dots in his
 * room makes the whole arena draw bars: one frame as wide as his room over every guardian (dark, BAR_PAD_PX round the segments), in it
 * one BAR_PX high segment per question of his (light green first), a BAR_GAP_PX gap between two of them while a segment is at least
 * BAR_GAP_FROM px wide (else they join into one filled bar: green for the share taken).
 */
export const DOT_MIN_PX = 8;
/** 2026-12-26 — the least dot on the tiers (many guardians): smaller, so that the questions can still be counted there. */
export const DOT_MIN_TIERS = 6;
export const LIFE_ROWS_ARENA = 2;
export const BAR_PX = 7, BAR_PAD_PX = 1.5, BAR_GAP_PX = 1, BAR_GAP_FROM = 4;
/** The visible share of a dot's pitch: its ring's outer edge (half of the billboard's half, `arenaScene` LIGHT_FS; ArenaFlat alike): LIFE_DISC. */
export const DOT_SEEN = 0.5 * DOT_BILL;
/** The arena's lives: its one grid (a bar: of the longest life), the bar's segments' height and the frame round them (0: dots), the
 *  room's width (world units) and the screen's px per world unit. */
export interface ArenaLives { readonly grid: LivesGrid; readonly bar: number; readonly pad: number; readonly w: number; readonly px: number }
/** One guardian's segments of a bar: `n` of them filling the frame (the same frame for everybody). */
const barRow = (Lv: ArenaLives, n: number): LivesGrid => livesGridAs({ n, pitch: (Lv.w - 2 * Lv.pad) / Math.max(1, n), perRow: Math.max(1, n), rows: 0, w: 0, h: 0 }, n);

/** The arena's one grid for the longest life `n` (in his room, at the natural pitch `u`, never under DOT_MIN_PX on the screen). */
export function arenaLives(L: Pick<ArenaLayout, 'u' | 'spots' | 'px'> & Partial<Pick<ArenaLayout, 'kind' | 'lifeRows' | 'lifeRoom'>>, n: number): ArenaLives {
  const N = Math.max(1, Number.isFinite(n) ? Math.round(n) : 1);
  const W = L.spots[0]?.lightsW ?? 1, k = L.px > 0 && Number.isFinite(L.px) ? L.px : 1e6;
  const at = (pitch: number, perRow: number): LivesGrid => livesGridAs({ n: N, pitch, perRow, rows: 0, w: 0, h: 0 }, N);
  const least = (L.kind === 'tiers' ? DOT_MIN_TIERS : DOT_MIN_PX) / DOT_SEEN / k, p0 = Math.max(L.u, least), floor = Math.max(LIFE_PITCH_MIN * L.u, least), span = N - 1 + LIFE_DISC;
  if (span * p0 <= W + 1e-9) return { grid: at(p0, N), bar: 0, pad: 0, w: W, px: k };
  if (W / span >= floor) return { grid: at(W / span, N), bar: 0, pad: 0, w: W, px: k };
  const most = Math.max(1, Math.floor(W / floor - LIFE_DISC + 1 + 1e-9)), rows = Math.ceil(N / most);
  if (rows <= (L.kind === 'tiers' ? Math.min(L.lifeRows ?? 1, 1 + Math.floor((L.lifeRoom ?? 0) / floor + 1e-6)) : LIFE_ROWS_ARENA)) return { grid: at(floor, Math.ceil(N / rows)), bar: 0, pad: 0, w: W, px: k };
  const pad = BAR_PAD_PX / k;
  return { grid: at((W - 2 * pad) / N, N), bar: BAR_PX / k, pad, w: W, px: k };
}
/**
 * 2026-12-25 (GUARDIANS-ORDER §4: "WAITING groups are dimmed (paler; lives as one short bar)") — a waiting guardian's life: one short
 * solid bar (DIM_BAR of his room, a little lower than the arena's bar), light green for what was taken, light red for what he holds. A
 * right answer that takes one of his lives turns his segment (W4, as everywhere; the light travels to him with W3).
 */
export const DIM_BAR = 0.55, DIM_K = 0.65;
const DIM_DAY: FigureColours = { body: [164, 170, 180], head: [176, 181, 190], feet: [140, 146, 156] };
const DIM_DARK: FigureColours = { body: [76, 82, 92], head: [86, 92, 102], feet: [60, 65, 74] };
export function dimLives(L: Pick<ArenaLayout, 'spots'>, Lv: ArenaLives): ArenaLives {
  const k = Lv.px, w = DIM_BAR * (L.spots[0]?.lightsW ?? 1), pad = BAR_PAD_PX / k;
  return { grid: Lv.grid, bar: (0.75 * BAR_PX) / k, pad, w, px: k };
}
/** The arena's one grid of dots (or bar segments) for the longest life `n`. */
export const arenaGrid = (L: Pick<ArenaLayout, 'u' | 'spots' | 'px'>, n: number): LivesGrid => arenaLives(L, n).grid;

/**
 * Everything the arena draws at `now`. Pure: the props (after), the moment and its plan, the asker's change, the basin's two shares,
 * the last tap, the motion choice and the spark's start decide it.
 */
export function arenaFrame(s: ArenaState, now: number): ArenaDraw {
  const L = s.layout, m = s.moment, mc = m === null ? null : momentCounts(m);
  const figures: ArenaFigure[] = [], plinths: ArenaPlinth[] = [], lights: ArenaLight[] = [];
  const sSpark = findStep(s.plan, 'spark');
  const kSpark = sSpark === undefined ? 1 : stepK(s, sSpark, now);
  const kW4a = stepK(s, mc === null ? undefined : findStep(s.plan, 'W4', mc.asker), now);
  const kW3 = stepK(s, findStep(s.plan, 'W3'), now);
  const sW4b = s.plan?.steps.find((x) => x.rule === 'W4' && mc !== null && !x.towers.includes(mc.asker));
  const kW4b = stepK(s, sW4b, now);
  const kW5 = stepK(s, findStep(s.plan, 'W5'), now);
  const kW6 = stepK(s, findStep(s.plan, 'W6'), now);
  const kW9 = stepK(s, findStep(s.plan, 'W9'), now);
  const reduced = s.motion === 'reduced';
  const heads = new Map<string, Vec3>();
  /* Before the moment: as the host says, or derived (right: the lives taken were his; wrong: one more life, one growth less). */
  const lives = new Map<string, LivesBA>();
  let maxB = 0, maxA = 0;
  for (const g of s.guardians) {
    const isAsker = mc !== null && g.id === mc.asker;
    const falls = mc !== null && mc.gave.includes(g.id);
    const outN = mc?.outOf.get(g.id) ?? 0, taken = Math.max(0, g.taken ?? 0);
    const given = m?.before?.[g.id];
    const b: ArenaBefore = given ?? (m === null ? g
      : m.kind === 'right' ? { lights: g.lights + outN, taken: Math.max(0, taken - outN), grown: g.grown, gaveWay: g.gaveWay && !falls, tone: falls ? null : g.tone ?? null }
        : m.kind === 'wrong' && isAsker ? { lights: Math.max(0, g.lights - 1), taken, grown: Math.max(0, g.grown - 1), gaveWay: g.gaveWay, tone: g.tone ?? null }
          : { ...g, gaveWay: g.gaveWay && !falls, tone: falls ? null : g.tone ?? null });
    const tA = taken, nA = Math.max(0, g.lights) + tA, tB = Math.max(0, b.taken ?? tA), nB = Math.max(0, b.lights) + tB;
    lives.set(g.id, { nB, tB, nA, tA, b, ...(g.dots === undefined ? {} : { dB: given?.dots ?? g.dots, dA: g.dots }) });
    /* The grid is the lit guardians' (a waiting one shows one short bar). */
    if (g.dim !== true) { maxB = Math.max(maxB, nB); maxA = Math.max(maxA, nA); }
  }
  /* ONE grid for the arena: the longest life fits his room; everybody's dots the same size and spacing (or everybody a bar). */
  const LB = arenaLives(L, maxB), LA = arenaLives(L, maxA), GB = LB.grid, GA = LA.grid, LD = dimLives(L, LA);
  const growOf = (k: number): number => Math.min(L.growMax, growthOf(k));
  const sparkTo = sSpark?.towers[0] ?? null;
  const hit: [number, number, number, number] = [0, 0, 0, -1];
  for (const g of s.guardians) {
    const sp = L.byId.get(g.id), lv = lives.get(g.id);
    if (sp === undefined || lv === undefined) continue;
    const falls = mc !== null && mc.gave.includes(g.id);
    const b = lv.b;
    const kG = m !== null && b.grown !== g.grown ? kW5 : 1;
    const grow = kG < 0 ? 0 : reduced ? 1 : moOut(kG);
    const scale = growOf(b.grown) + (growOf(g.grown) - growOf(b.grown)) * grow;
    /* His colours: his tone (white: never conquered). W6: he comes over — a nod (full), his colours turn to the new tone; he stays. */
    const after = guardianColour(g.hue, s.dark, g.tone ?? null);
    let side = 1, bow = 0, colours: FigureColours = after;
    if (falls) {
      const k = kW6;
      side = k < 0 ? 0 : moOut(k);
      colours = mixColours(guardianColour(g.hue, s.dark, b.tone ?? null), after, side);
      if (!reduced && k > 0 && k < 1) {
        const t = k * W6_MS;
        bow = NOD * (t < ARENA_MS.turnNod ? moOut(t / ARENA_MS.turnNod) : 1 - moOut((t - ARENA_MS.turnNod) / (W6_MS - ARENA_MS.turnNod)));
      }
    }
    /* 2026-12-25 — he waits (groups mode): paler (his colours half-way to the stage's quiet grey; nothing moves when it changes). */
    const dim = g.dim === true && !falls;
    if (dim) colours = mixColours(colours, s.dark ? DIM_DARK : DIM_DAY, DIM_K);
    plinths.push({ id: g.id, hue: g.hue, band: colours.body, shape: sp.shape, shapeKey: sp.shapeKey, x: sp.x, y: sp.y, r: L.plinthR, h: L.plinthH, sink: 0, alpha: 1, z: sp.z });
    const fw = forwardOf(s, g.id, now);
    const p = wayAt(sp, fw.f);
    /* Off his plinth onto the floor (the tiers: onto his tier, down the aisle) as he leaves it (the plinth is low). */
    const off = Math.hypot(p.x - sp.x, p.y - sp.y);
    const foot = p.z + L.plinthH * (1 - clamp01((off - 0.18) / (L.plinthR - 0.18)));
    const alpha = fw.fade;
    const step = fw.moving >= 0 && !reduced ? fw.moving : -1;
    figures.push({ id: g.id, x: p.x, y: p.y, foot, yaw: Math.PI, step, here: 1, bow, scale, alpha, hue: g.hue, side, colours, asking: s.ask.to === g.id, lives: Math.max(lv.nA, lv.nB), ...(dim ? { dim: true } : {}) });
    /* His dots over his head (they go with him): the one that turns with W4 (his own after the spark, the others' after W3), the one
       that comes with W5. */
    const tall = HEAD_TOP * L.h * scale;
    const top = foot + tall + L.lightsUp + 0.5 * L.u;
    heads.set(g.id, to3(p.x, p.y, top));
    const la = Math.min(1, alpha);
    const isAsker = mc !== null && g.id === mc.asker;
    const kTurn = lv.tA !== lv.tB ? (isAsker ? kW4a : kW4b) : 1;
    const { dB, dA } = lv;
    const sinks = dB !== undefined && dA !== undefined && dB.some((x, i) => (dA[i] ?? 1) < x);
    const kCome = lv.nA !== lv.nB || sinks || GB.pitch !== GA.pitch || GB.perRow !== GA.perRow ? kW5 : 1;
    /* The dot the spark flies to: the first that turns (a repetition: the one of this question), else the first held one. */
    const turned = dB === undefined || dA === undefined ? -1 : dB.findIndex((x, i) => x < 1 && dA[i] === 1);
    const want = g.id !== sparkTo ? -1 : m?.kind === 'right' ? (turned >= 0 ? turned : lv.tB) : lv.nA > lv.nB ? lv.nB : Math.max(0, lv.nA - 1);
    if (dim) livesOver(lights, p.x, p.y, top, la, LD, LD, lv.nB, lv.tB, lv.nA, lv.tA, kTurn, lv.nA !== lv.nB || sinks ? kW5 : 1, s.motion, want, hit, true, dB, dA);
    else livesOver(lights, p.x, p.y, top, la, LB, LA, lv.nB, lv.tB, lv.nA, lv.tA, kTurn, kCome, s.motion, want, hit, false, dB, dA);
  }
  /* W3: a small green light travels from the asker to each guardian whose easier knowledge was contained (with a short trail). */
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
        lights.push({ x: px, y: -pz, z: ph, d: 1.5 * L.u * (1 - i * 0.22), g: 1, a: Math.max(0, a), ring: 0 });
      }
    }
  }
  /* The spark (the owner's change of W4/W5): from the answer on the card to the dot that changes, `--mo-move`, in the answer's colour;
     it grows from SPARK_PX to that dot's size and is gone as the dot begins to change. */
  let spark: ArenaSpark | null = null;
  if (m?.spark !== undefined && s.spark != null && sSpark !== undefined && kSpark >= 0 && kSpark < 1 && hit[3] > 0) {
    const v = L.view, q = projectAt(v, hit[0], hit[1], hit[2]);
    const disc = 0.5 * hit[3], px = Math.abs(projectAt(v, hit[0] + disc / 2, hit[1], hit[2]).x - projectAt(v, hit[0] - disc / 2, hit[1], hit[2]).x);
    const e = moMove(kSpark), dx = q.x - s.spark.x, dy = q.y - s.spark.y, lift = Math.min(60, 0.18 * Math.hypot(dx, dy));
    spark = { x: s.spark.x + dx * e, y: s.spark.y + dy * e - lift * 4 * e * (1 - e), d: SPARK_PX + (Math.max(4, px) - SPARK_PX) * e, g: clamp01(m.spark.score), a: Math.min(1, kSpark / 0.12) };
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
  return { figures, plinths, lights, flowers: [], water, grid: GA, bar: LA.bar > 0 ? { h: LA.bar, pad: LA.pad } : null, spark };
}

/** Until when the arena needs frames (performance.now() ms); 0 or the past: it rests. */
export function arenaUntil(s: ArenaState): number {
  if (s.motion === 'off') return 0;
  let u = 0;
  if (s.moment !== null && s.plan !== null && s.moment.since > s.skipped) u = Math.max(u, s.moment.since + s.plan.total);
  const a = s.ask;
  if (a.to !== null && Number.isFinite(a.since) && a.since > s.skipped) {
    const fromStands = a.from !== null && a.from !== a.to && s.guardians.some((g) => g.id === a.from);
    u = Math.max(u, a.since + askMs(fromStands, s.motion));
  } else if (a.from !== null && a.to === null && Number.isFinite(a.since) && a.since > s.skipped) u = Math.max(u, a.since + ARENA_MS.back);
  return u;
}

/* -- What stands where on the screen (the checks, and the chip over a guardian) --------------------------------------------------- */

export interface ScreenBox { readonly id: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/**
 * Each standing guardian on the screen (px), as a few boxes stacked from his feet to his dots: his figure as tall as it is now
 * (cut in three, because seen from above a figure off the middle leans outwards, and one box round all of it would claim room he
 * does not take) and the band of his dots (his room's whole width, always reserved; as many rows as the arena's grid gives him).
 * The arena's promise: at rest and with everybody grown to the limit no two guardians meet (the one at the centre stands in front).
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
    const top = f.foot + tall + L.lightsUp + 0.5 * L.u, lw = sp.lightsW / 2, up = livesUp(d, f), r = livesHalf(L, d, f);
    const lo = top - Math.max(0.5 * L.u, r), hi = top + up + Math.max(0.85 * L.u, r);
    out.push(box(f.id, [projectAt(v, f.x - lw, f.y, lo), projectAt(v, f.x + lw, f.y, lo), projectAt(v, f.x - lw, f.y, hi), projectAt(v, f.x + lw, f.y, hi)]));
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
/** The guardian under a point of the band (px): the one who asks when it is on him, else the one whose target holds it (`hitCells`),
 *  else the nearest target within `slop` px; null: none. */
export function guardianAt(L: ArenaLayout, d: ArenaDraw, x: number, y: number, slop = 6): string | null {
  const asker = d.figures.find((f) => f.asking);
  if (asker !== undefined) {
    for (const b of figureBoxes(L, d)) if (b.id === asker.id && x >= b.x0 - slop && x <= b.x1 + slop && y >= b.y0 - slop && y <= b.y1 + slop) return asker.id;
  }
  let best: { id: string; d: number } | null = null;
  for (const c of hitCells(L, d)) {
    const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - y, 0, y - c.y1), dd = Math.hypot(dx, dy);
    if (dd <= 0) return c.id;
    if (dd <= slop && (best === null || dd < best.d)) best = { id: c.id, d: dd };
  }
  return best?.id ?? null;
}
const CELLS = new WeakMap<ArenaDraw, { readonly L: ArenaLayout; readonly cells: readonly ScreenBox[] }>();
/**
 * 2026-12-25 (GUARDIANS-ORDER §4: "hit targets are ≥ 24 CSS px, never overlap, and may be bigger than the figure") — every standing
 * guardian's target on the screen (px; the one who asks at the centre has his own, in front of all): the box round his figure and his
 * life, grown round its middle to at least HIT_PX each way; where two targets meet, the line between them runs half-way between them,
 * across the axis on which they overlap least. Where the guardians stand closer than HIT_PX (hundreds on a phone) a target is smaller.
 */
export function hitCells(L: ArenaLayout, d: ArenaDraw): readonly ScreenBox[] {
  const kept = CELLS.get(d);
  if (kept !== undefined && kept.L === L) return kept.cells;
  const own = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  const askers = new Set(d.figures.filter((f) => f.asking).map((f) => f.id));
  for (const b of figureBoxes(L, d)) {
    if (askers.has(b.id)) continue;
    const u = own.get(b.id);
    if (u === undefined) own.set(b.id, { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
    else { u.x0 = Math.min(u.x0, b.x0); u.y0 = Math.min(u.y0, b.y0); u.x1 = Math.max(u.x1, b.x1); u.y1 = Math.max(u.y1, b.y1); }
  }
  const ids = [...own.keys()], us = ids.map((id) => own.get(id)!);
  const cs = us.map((u) => {
    const cx = (u.x0 + u.x1) / 2, cy = (u.y0 + u.y1) / 2, hw = Math.max(HIT_PX, u.x1 - u.x0) / 2, hh = Math.max(HIT_PX, u.y1 - u.y0) / 2;
    return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
  });
  for (let i = 0; i < cs.length; i += 1) for (let j = i + 1; j < cs.length; j += 1) {
    const a = cs[i]!, b = cs[j]!;
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (ox <= 0 || oy <= 0) continue;
    const ua = us[i]!, ub = us[j]!;
    if (ox <= oy) {
      const [l, r, ul, ur] = ua.x0 + ua.x1 <= ub.x0 + ub.x1 ? [a, b, ua, ub] : [b, a, ub, ua];
      const mid = ul.x1 <= ur.x0 ? (ul.x1 + ur.x0) / 2 : (ul.x0 + ul.x1 + ur.x0 + ur.x1) / 4;
      l.x1 = Math.min(l.x1, mid); r.x0 = Math.max(r.x0, mid);
    } else {
      const [t, bo, ut, ubo] = ua.y0 + ua.y1 <= ub.y0 + ub.y1 ? [a, b, ua, ub] : [b, a, ub, ua];
      const mid = ut.y1 <= ubo.y0 ? (ut.y1 + ubo.y0) / 2 : (ut.y0 + ut.y1 + ubo.y0 + ubo.y1) / 4;
      t.y1 = Math.min(t.y1, mid); bo.y0 = Math.max(bo.y0, mid);
    }
  }
  const cells = ids.map((id, i) => ({ id, ...cs[i]! }));
  CELLS.set(d, { L, cells });
  return cells;
}
/** How far his top row of dots stands over the bottom one (world units): the arena's grid, his number of dots (a waiting one: 0). */
const livesUp = (d: Pick<ArenaDraw, 'grid'>, f: Pick<ArenaFigure, 'lives' | 'dim'>): number => { if (f.dim === true) return 0; const G = livesGridAs(d.grid, f.lives); return Math.max(0, G.rows - 1) * G.pitch; };
/** Half the height of one row of his life over its middle (world units): a dot's visible radius, or half the bar with its frame (a
 *  waiting one: half his short bar). */
const livesHalf = (L: Pick<ArenaLayout, 'px'>, d: Pick<ArenaDraw, 'grid' | 'bar'>, f: Pick<ArenaFigure, 'dim'>): number => {
  if (f.dim === true) { const k = L.px > 0 && Number.isFinite(L.px) ? L.px : 1e6; return (0.75 * BAR_PX) / k / 2 + BAR_PAD_PX / k; }
  return d.bar === null ? (DOT_SEEN * d.grid.pitch) / 2 : d.bar.h / 2 + d.bar.pad;
};
/** Where a chip over a guardian points (px): just over his dots (their top row). */
export function chipAnchor(L: ArenaLayout, d: ArenaDraw, id: string): { readonly x: number; readonly y: number } | null {
  const f = d.figures.find((g) => g.id === id);
  if (f === undefined) return null;
  const tall = HEAD_TOP * L.h * f.scale;
  const p = projectAt(L.view, f.x, f.y, f.foot + tall + L.lightsUp + 0.5 * L.u + livesUp(d, f) + Math.max(L.u, livesHalf(L, d, f) + 0.5 * L.u));
  return { x: p.x, y: p.y };
}
