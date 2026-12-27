/**
 * 2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — THE GUARDIANS OF KNOWLEDGE AND THE PEOPLE OF THE STORIES, pure (three-free, both
 * pictures): what the map draws is decided here, the 3D map (`Map3D.tsx`, `gl/models/figure.ts`) and the simple map
 * (`regions/rgGuardians.ts`) only place it. Nothing here computes the challenge — the model (`model/challenge.ts`) does; the host
 * (MapView) turns its state into `GuardianMark`s and the three moments (`gather`, `lightRun`, `gaveWay`).
 * <code>
 *   guardian      a small person of the four round forms (`figure.personSpheres`), empty hands, WHITE while his tower was never conquered,
 *                 green … yellow … orange … red once it was, by how well it is known (`guardianColour` with a tone, 2026-12-25); he stands on his tower's top, GUARD_PX on the screen (GUARD_H … GUARD_H_MAX world units)
 *   everywhere    2026-12-26 (the owner: "one on every tower as soon as single towers can be seen") — one per tower, won ones too: a won
 *                 tower's holds its banner (`banner`, `bannerInHand`) and has no dots (the circle on his tower says it,
 *                 `m3Circle.ts`); a fallen one's is full red and opaque. How much of him shows follows his tower's size on the screen
 *                 (`guardLod`): the figure · a dot of his colour · nothing; nobody on the overview of the whole world
 *   life          2026-12-25 (owner) — dots over his head, always: light green for the questions taken, light red for those he still
 *                 holds (`LIFE_*`, `lifeColour`), a thin ring; too many for his room: closer, then in up to three rows (`livesGrid`);
 *                 `bright` a slightly larger dot; lives side by side (the gathered circle)
 *                 give way to each other (`fitLives`: they wrap sooner); a dot turning green grows and settles (W4, `lifeTurnScale`)
 *   grown        a wrong answer makes him a little bigger: GROW_STEP per step, at most GROW_CAP steps (the renderer's own limit)
 *   gathering     `gatherSlots`: a loose circle round (x, y) (many: circles round each other), looking outwards, each his own start within DELAY_MAX, stepping down from
 *                 his tower (`descendMs`) and walking over the ground (WALK_*_MS) — all of them within about GATHER_MS
 *                 2026-12-27 (the owner: "when they are coming to a tower, they should build a wall as it was described before") — `builderSlots`:
 *                 each stands at his part of the wall round it (`m3Wall.wallOf`) and lays it once he is there (`builtOf`, BUILD_MS)
 *   light run     `runPaths`: from the tower of the question along the PATHS (the scene's lanes, shortest by length) to every tower whose
 *                 easier knowledge it contained; `runAt`: a small warm light on it for RUN_MS (fading in and out at the ends)
 *   gave way      `gaveAt`: he bows a little (BOW_MS) and goes (GO_MS, fading); his tower sinks a little (SINK_K); small flowers come up
 *                 on his land (`flowersOf`, FLOWER_MS)
 *   skip, motion  every moment is a function of (since, now): a tap ends them all (`skipped` = the tap's time: whatever started before
 *                 it stands at its end); reduced motion and off show the end at once
 *   people        `talkShown`: the speech bubble on every level; the lock only inside the story's region or when one is close
 * </code>
 */

import type { M3Motion, M3Tier, Rgb } from './m3Types';
import { oklch } from '../wmColors';
import { BUILD_MS, WALL_MAN, WALL_R, wallOf, type Bar, type WallSection } from './m3Wall';

/** What the host gives per guardian (`RegionLayer.guardians`; every tower of the map with questions). */
export interface GuardianMark {
  readonly tower: string;
  /** Lives he still has (light red dots, 0 … n). */
  readonly lights: number;
  /** 2026-12-25 — questions of his tower the map already knows as answered: light green dots before the red ones (absent: 0). */
  readonly taken?: number;
  /** How many of them are warm (won back by wrong answers; drawn as any other light red dot since 2026-12-25). */
  readonly warm: number;
  /** 0 … GROW_MAX of the model (the renderer caps it at GROW_CAP). */
  readonly grown: number;
  /** A fallen tower's guardian: full red (his tone is 0) and, since 2026-12-26, as solid as the others. */
  readonly faded: boolean;
  /** 2026-12-26 — his tower is won: he holds its banner in his tone's colour, and no dots hang over him. */
  readonly banner?: boolean;
  /** 2026-12-25 — his tone (`model/challenge.guardianTone`): absent or null white (never conquered), 0 … 1 green … red. */
  readonly tone?: number | null;
  /** 0 … 1: a small variation per tower (absent or NaN: derived from the tower id, `hueOf`). */
  readonly hue: number;
  readonly state: 'stand' | 'gathering' | 'gathered' | 'gaveWay';
  /** 0 … 1: a quick answer's slightly brighter light. */
  readonly bright?: number;
  /** 2026-12-24 (MOTION-ORDER §4) — when his change (a light going out, growing) starts (performance.now(); absent: at once): the host
   *  puts the steps of a moment one after another. */
  readonly since?: number;
}
/**
 * 2026-12-26 — a tower's guardian as the map draws him (`s`: the model's `StandingGuardian`): won — he holds the banner in his tone, no
 * dots; never won — pale, the arena's dots (green what is known, red everything else); fallen — full red with his dots.
 */
export function guardianMarkOf(s: { readonly tower: string; readonly phase: 'never' | 'won' | 'fallen'; readonly lights: number; readonly known: number; readonly tone: number | null; readonly faded: boolean }): GuardianMark {
  const won = s.phase === 'won';
  return {
    tower: s.tower, lights: won ? 0 : s.lights, taken: won ? 0 : s.known, warm: 0, grown: 0, faded: s.faded, hue: Number.NaN, state: 'stand', tone: s.tone,
    ...(won ? { banner: true } : {})
  };
}
/** Walk the members from their tower tops to a loose circle round (x, y); `since` = performance.now() at the start. */
export interface GuardianGather { readonly x: number; readonly y: number; readonly members: readonly string[]; readonly since: number; /** 2026-12-27 — who is needed directly (he builds the innermost ring of the wall). */ readonly near?: readonly string[] }
/** A small warm light runs along the paths from tower `from` to each tower of `to`. */
export interface GuardianLightRun { readonly from: string; readonly to: readonly string[]; readonly since: number }
/** He bows a little and goes; his tower sinks; small flowers come up on its land. */
export interface GuardianGaveWay { readonly tower: string; readonly since: number }
/** A story's person (§7): a speech bubble (one can talk to her now) or a small lock (not yet). */
export type WalkerTalk = 'bubble' | 'lock';

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const easeG = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
/** 2026-12-24 (MOTION-ORDER §1.6: never ease-in) — what appears, fades or answers starts fast and settles (the CSS `--mo-out` feel);
 *  only what travels (camera, walking, sinking) eases in and out (`easeG`). */
export const easeOut = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3);

/** A stable 0 … 1 per key (FNV-1a). */
export function hashOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100003) / 100003;
}

/* -- Size ------------------------------------------------------------------------------------------------------------------------ */

/**
 * A guardian's height (world units) and the px he keeps on the screen when zoomed out (a story's person: WALKER_H … — taller), never
 * more than GUARD_H_MAX (about four fifths of a tower's width). `unitsPerPx`: world units per screen px UPRIGHT (seen from above a
 * standing person is foreshortened: the 3D map measures it at the camera's target, the simple map from its lift).
 */
/* 2026-12-26 (the owner saw none: a pale figure of 30 px on a tower of 180) — larger: nearly as high as his tower is half wide (was 16 … 44, 16 / 14 px). */
export const GUARD_H = 26, GUARD_H_MAX = 50;
export const GUARD_PX: Readonly<Record<M3Tier, number>> = { phone: 22, desktop: 20 };
export const guardHeight = (unitsPerPx: number, tier: M3Tier): number => Math.max(GUARD_H, Math.min(GUARD_H_MAX, GUARD_PX[tier] * unitsPerPx));
/** The simple map looks steeply down (a standing person is drawn little more than half as high): close up he is this much taller there. */
export const FLAT_TALL = 1.4;
export const guardHeightFlat = (unitsPerPx: number, tier: M3Tier): number => Math.max(GUARD_H * FLAT_TALL, guardHeight(unitsPerPx, tier));
/**
 * 2026-12-26 — HOW MUCH OF HIM SHOWS, by his tower's radius on the screen (px): from GUARD_LOD.figure the figure, from GUARD_LOD.dot a dot
 * of his colour over the tower's top (a won one: the tower's own banner is that sign), below nothing. `whole`: the whole world is in the
 * picture (`wholeWorld`) — the regions are what matters there, nobody stands. `away`: he has come down to what is chosen (few, and what one
 * looks at): a figure as soon as there is anything to see of him, on the whole world too. 0 nothing · 1 the dot · 2 the figure.
 */
export type GuardLod = 0 | 1 | 2;
export const GUARD_LOD = { figure: 9, dot: 4 } as const;
export const guardLod = (towerPx: number, whole: boolean, away = false): GuardLod => ((whole && !away) || !(towerPx >= GUARD_LOD.dot) ? 0 : away || towerPx >= GUARD_LOD.figure ? 2 : 1);
/** The whole world is in the picture: outside a region of towers (`level` below 2) and the camera (nearly) as far as for all of it;
 *  `k`: how much closer than that it is (1: all of it just fits, 2: twice as large). */
export const WHOLE_K = 1.16;
export const wholeWorld = (level: number, k: number): boolean => level < 2 && !(k > WHOLE_K);
/** The dot of his colour (px, by his tower's radius). */
export const guardDotPx = (towerPx: number): number => Math.max(3, Math.min(5.5, towerPx * 0.62));
/**
 * 2026-12-26 (the owner: "he holds the banner") — THE BANNER IN HIS HAND: its pole stands beside him (`side` × his height to the east, in the
 * default view to the right), `pole` × his height long; his hand is a small round form on it, `hand` × his height up. On his won tower he
 * stands in the MIDDLE of the knowledge circle, as on every other tower (the owner, 08:55: "the person should stay at the middle with the
 * flag"; that morning he stood behind it).
 */
export const IN_HAND = { side: 0.36, pole: 1.55, hand: 0.5, handR: 0.085 } as const;
/** Where he stands on his tower in the 3D map: the crown's apex over the body's top, in tower radii (`gl/models/tower.ts` APEX; the check compares). */
export const GUARD_STAND = 0.3;
/** The top of his head for a person 1 high (the four round forms of `gl/models/figure.ts`: head at 0.84, radius 0.15). */
export const GUARD_TOP = 0.99;
/** His drawn height now (world units): `height` × growth, shrinking a little while he goes (as the 3D figure). */
export const poseHeight = (height: number, p: { readonly scale: number; readonly here: number }): number => height * p.scale * (0.55 + 0.45 * p.here);
/** A wrong answer: he grows a little — GROW_STEP per step, never more than GROW_CAP steps. */
/** 2026-12-24 (MOTION-ORDER W5) — 13 % per mistake, never more than 160 % of his size. */
export const GROW_STEP = 0.13, GROW_CAP = 5, GROW_LIMIT = 1.6;
export const growthOf = (grown: number): number => Math.min(GROW_LIMIT, 1 + GROW_STEP * Math.max(0, Math.min(GROW_CAP, Number.isFinite(grown) ? grown : 0)));
/* -- Colours --------------------------------------------------------------------------------------------------------------------- */

/** The white guardians' faint tint: OKLCh hue from blue to violet, a very low chroma (a little different per tower). */
export const GUARD_HUE = [248, 296] as const;
export const GUARD_C = 0.014;
/**
 * 2026-12-25 (owner: "normally they are white, but when … I had conquered them, he gets a colour … green, yellow, orange or red, every
 * gradient between") — the tones of a guardian who was conquered (`model/challenge.guardianTone`): OKLCh hue along these stops, from 0
 * (red: conquered, but it passed) through orange and yellow to 1 (green: well known).
 */
export const TONE_STOPS: readonly (readonly [number, number])[] = [[0, 27], [0.33, 52], [0.62, 92], [1, 146]];
export const TONE_C = 0.15;
/** A tone: null (white, never conquered) or 0 … 1. */
export type GuardTone = number | null;
const COLOURS = new Map<number, { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb }>();
/** 2026-12-26 (the owner: "his colour runs without steps") — the tones are kept in so many parts that no eye tells two neighbours apart. */
export const TONE_PARTS = 1000;
/** A tower's small variation (0 … 1): the host's, else from its id. */
export const hueOf = (g: Pick<GuardianMark, 'tower' | 'hue'>): number => (Number.isFinite(g.hue) ? clamp01(g.hue) : hashOf(g.tower));
/** The OKLCh hue of a tone (between the stops). */
export function toneHue(tone: number): number {
  const t = clamp01(tone);
  for (let i = 1; i < TONE_STOPS.length; i += 1) {
    const [a, ha] = TONE_STOPS[i - 1]!, [b, hb] = TONE_STOPS[i]!;
    if (t <= b) return ha + ((hb - ha) * (t - a)) / Math.max(1e-9, b - a);
  }
  return TONE_STOPS[TONE_STOPS.length - 1]![1];
}
/**
 * His colours: body, a lighter head, darker feet (cached). White (`tone` null): a light, nearly neutral body with grey-blue feet that
 * stand out on the light land and on the dark one, a faint tint per tower (16 steps). Conquered (`tone` 0 … 1): the tone's colour,
 * green … yellow … orange … red without steps (TONE_PARTS), a little lighter on the dark land.
 */
export function guardianColour(hue: number, dark: boolean, tone: GuardTone = null): { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb } {
  const toned = tone !== null && Number.isFinite(tone);
  const step = toned ? Math.round(clamp01(tone) * TONE_PARTS) : Math.round(clamp01(hue) * 15);
  const k = (toned ? 100 + step : step) * 2 + (dark ? 1 : 0);
  const had = COLOURS.get(k);
  if (had !== undefined) return had;
  let out: { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb };
  if (toned) {
    const h = toneHue(step / TONE_PARTS), L = dark ? 0.74 : 0.66;
    out = { body: oklch(L, TONE_C, h), head: oklch(Math.min(0.92, L + 0.18), TONE_C * 0.45, h), feet: oklch(L - 0.16, TONE_C * 0.85, h) };
  } else {
    const h = GUARD_HUE[0] + ((GUARD_HUE[1] - GUARD_HUE[0]) * step) / 15, L = dark ? 0.93 : 0.96;
    out = { body: oklch(L + (step % 2 === 0 ? 0.008 : -0.008), GUARD_C, h), head: oklch(Math.min(0.99, L + 0.03), GUARD_C * 0.5, h), feet: oklch(dark ? 0.66 : 0.56, 0.03, h) };
  }
  COLOURS.set(k, out);
  return out;
}

/* -- Life: the dots over his head ------------------------------------------------------------------------------------------------ */

/**
 * 2026-12-25 (owner: "always there should be the dots … in a light green and a light red, so that it is clear how many lives the
 * guardian had left and how many are taken … make it coherent for all") — A GUARDIAN'S LIFE IS DOTS, the same in the arena (3D and
 * flat) and on both maps: a light red dot for each question he still holds, a light green one for each question taken (the arena: taken
 * in this challenge; the map: what the map already knows as answered, `StandingGuardian.known`). The taken ones stand first, from the
 * left, as a progress bar fills; never a line (2026-12-25: in the arena, where a dot would be under 8 px or need more than two rows, one
 * segmented bar for every guardian: `arenaModel.arenaLives`). A row too wide for his room moves its dots closer down to LIFE_PITCH_MIN of
 * their pitch, then wraps into a second (third: LIFE_ROWS_MAX) row above it; only beyond that they get smaller still (`livesGrid`).
 * Colours checked for contrast (WCAG relative luminance, scratch check of 2026-12-25): the two fills differ in lightness too (light red
 * against light green 1.54 : 1 — a darker and a lighter dot without colour vision); by day each dot has a thin dark ring (the ring
 * against the arena's floor 7.7 : 1, its sky 8.7, the map's land 6.6 … 8.6; the fills against the ring 5.2 and 8.0); at night the fills
 * alone stand out (light red ≥ 4.0 : 1, light green ≥ 6.1 on the night floor, the night land and the sea), the ring a darker edge.
 */
export const LIFE_LEFT: Rgb = oklch(0.78, 0.12, 27);
export const LIFE_TAKEN: Rgb = oklch(0.88, 0.13, 146);
export const LIFE_RING_DAY: Rgb = oklch(0.36, 0.03, 60);
export const LIFE_RING_NIGHT: Rgb = oklch(0.3, 0.02, 270);
/** The ring round every dot on this ground. */
export const lifeRing = (dark: boolean): Rgb => (dark ? LIFE_RING_NIGHT : LIFE_RING_DAY);
/** Steps of the way between the two (cached colours; 2026-12-26: so many that no step is seen — a repetition colours every dot by how well it is known). */
export const LIFE_STEPS = 256;
const LIFE_COLOURS: Rgb[] = [];
/**
 * A dot's colour: `g` 0 (a life he still has: light red) … 1 (taken: light green), on the tones' way through orange and yellow
 * (`toneHue`: OKLCh hue 27° … 146°, lightness 0.78 … 0.88). A partly right answer's spark flies in the colour between. Cached.
 */
export function lifeColour(g: number): Rgb {
  const i = Math.round(clamp01(Number.isFinite(g) ? g : 0) * LIFE_STEPS);
  const had = LIFE_COLOURS[i];
  if (had !== undefined) return had;
  const k = i / LIFE_STEPS;
  const c: Rgb = i === 0 ? LIFE_LEFT : i === LIFE_STEPS ? LIFE_TAKEN : oklch(0.78 + 0.1 * k, 0.12 + 0.01 * k, toneHue(k));
  LIFE_COLOURS[i] = c;
  return c;
}
/** Kept for older callers; no life is drawn in these any more (2026-12-25: light red and light green dots). */
export const LIGHT_COOL: Rgb = [255, 244, 214];
export const LIGHT_WARM: Rgb = [255, 206, 140];

/** A dot's visible width with its ring (share of the pitch; the rest is the gap), the closest pitch (share of the natural one), the
 *  most rows. */
export const LIFE_DISC = 0.8, LIFE_PITCH_MIN = 0.62, LIFE_ROWS_MAX = 3;
export interface LivesGrid {
  /** Dots; the distance between two dot middles (in a row and from row to row); dots per row (the last may hold fewer); rows. */
  readonly n: number; readonly pitch: number; readonly perRow: number; readonly rows: number;
  /** What the visible dots take: the widest row, all rows (in the caller's units). */
  readonly w: number; readonly h: number;
}
const gridOf = (n: number, pitch: number, perRow: number): LivesGrid => {
  const rows = n <= 0 ? 0 : Math.ceil(n / perRow);
  return { n, pitch, perRow, rows, w: n <= 0 ? 0 : (Math.min(n, perRow) - 1 + LIFE_DISC) * pitch, h: n <= 0 ? 0 : (rows - 1 + LIFE_DISC) * pitch };
};
/**
 * `n` dots in a room `maxW` wide, `u` their natural pitch: one row at that pitch while it fits; else one row with the dots closer, down to
 * LIFE_PITCH_MIN·u; else rows of that pitch (as many as fit in a row, the rows evened out: 20 → 10 + 10), at most LIFE_ROWS_MAX; beyond
 * that the dots get smaller until three rows fit. The arena uses ONE grid for all its guardians (`livesGridAs`): the same size and
 * spacing everywhere, chosen so the longest life fits.
 */
export function livesGrid(n: number, maxW: number, u: number): LivesGrid {
  const N = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  const pu = u > 0 && Number.isFinite(u) ? u : 1;
  if (N === 0) return gridOf(0, pu, 1);
  const W = maxW > 0 ? maxW : 0, span = N - 1 + LIFE_DISC, pmin = LIFE_PITCH_MIN * pu;
  if (span * pu <= W + 1e-9) return gridOf(N, pu, N);
  if (W / span >= pmin) return gridOf(N, W / span, N);
  const most = Math.max(1, Math.floor(W / pmin - LIFE_DISC + 1 + 1e-9));
  const rows = Math.ceil(N / most);
  if (rows <= LIFE_ROWS_MAX) return gridOf(N, pmin, Math.ceil(N / rows));
  const per = Math.ceil(N / LIFE_ROWS_MAX);
  return gridOf(N, Math.max(1e-6, W / (per - 1 + LIFE_DISC)), per);
}
/** Another guardian's `n` dots on the same grid (same pitch, same dots per row: his rows follow). */
export const livesGridAs = (G: LivesGrid, n: number): LivesGrid => gridOf(Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0, G.pitch, Math.max(1, G.perRow));
/** Dot `i` of a grid: its middle from the middle of the bottom row (`x` to the right, `y` UP, in the grid's units); the rows are
 *  centred; the first dots (the taken ones) in the bottom row from the left. */
export function lifeAt(G: LivesGrid, i: number, out: { x: number; y: number }): { x: number; y: number } {
  const per = Math.max(1, G.perRow), r = Math.floor(i / per), c = i - r * per, k = Math.min(per, G.n - r * per);
  out.x = (c - (k - 1) / 2) * G.pitch; out.y = r * G.pitch;
  return out;
}

/** One light unit (px) for a guardian `headPx` high on the screen: never smaller than readable, never wider than his neighbours. */
/* 2026-12-26 — close up the dots grow with him (was at most 5 px): on a large tower they were specks. */
export const LIGHT_UNIT_MAX = 8;
export const lightUnit = (figPx: number): number => Math.max(3, Math.min(LIGHT_UNIT_MAX, figPx * 0.2));
/** The widest a life gets at unit `u` (px): LIGHTS_MAX_PX up to 5 px a dot, then wider with the dots. */
export const lightsMax = (u: number): number => LIGHTS_MAX_PX * Math.max(1, u / 5);
/** How far the life hangs over his head (px: its bottom row's middle). */
export const LIGHTS_UP = 6;
/** The maps' dots: their natural pitch in light units (a dot 3 … 5 px wide with its ring), the widest a life gets (px; 20 questions
 *  stand in two rows of ten). */
export const LIFE_MAP_PITCH = 1.25, LIGHTS_MAX_PX = 64;
/** A life's natural width (px) at unit `u`: one row of its `n` dots (whole), never wider than LIGHTS_MAX_PX (it wraps there). */
export function lightsWidth(n: number, u: number): number {
  const N = Number.isFinite(n) ? Math.ceil(n - 1e-9) : 0;
  return N <= 0 ? 0 : Math.min(lightsMax(u), (N - 1 + LIFE_DISC) * LIFE_MAP_PITCH * u);
}
/** The maps' grid of a life of `n` dots at unit `u` in `maxW` px (its rows go up from the bottom row). */
export const mapLives = (n: number, u: number, maxW = Infinity): LivesGrid => livesGrid(Math.ceil(n - 1e-9), Math.min(maxW, lightsMax(u)), LIFE_MAP_PITCH * u);
/** How far a life reaches up from its bottom row's middle (px): its rows and half a dot. */
export const lightsTop = (n: number, u: number, maxW = Infinity): number => { const G = mapLives(n, u, maxW); return G.rows === 0 ? 0 : G.h - (LIFE_DISC * G.pitch) / 2; };
/** How far a life may give way to its neighbours (share of its own width: then it wraps), the gap (px) that keeps two lives in a row
 *  two (a smaller one reads as one long row). */
export const FIT_MIN = 0.5, FIT_GAP = 7;
/** Where a life hangs on the screen (centre, unit, natural width) and the width it may take (`fit`, set by `fitLives`). */
export interface LifeSpot { x: number; y: number; u: number; w: number; fit: number }
/**
 * Lives side by side never cross (owner: "never a crowd", the gathered circle): two on one row (their heights overlap) closer than
 * their half widths share the room between them in proportion to their widths; none gives way below FIT_MIN of its own (it wraps into
 * rows). Sets `fit` (≤ w) on the first `n` spots; pure, O(n²), allocates nothing.
 */
export function fitLives(s: readonly LifeSpot[], n: number): void {
  for (let i = 0; i < n; i += 1) s[i]!.fit = s[i]!.w;
  for (let i = 0; i < n; i += 1) {
    const a = s[i]!;
    if (!(a.w > 0)) continue;
    for (let j = i + 1; j < n; j += 1) {
      const b = s[j]!;
      if (!(b.w > 0) || Math.abs(a.y - b.y) >= 1.2 * (a.u + b.u)) continue;
      const room = Math.abs(a.x - b.x) - FIT_GAP;
      if (room * 2 >= a.w + b.w) continue;
      const k = (Math.max(0, room) * 2) / (a.w + b.w);
      a.fit = Math.min(a.fit, Math.max(FIT_MIN * a.w, a.w * k));
      b.fit = Math.min(b.fit, Math.max(FIT_MIN * b.w, b.w * k));
    }
  }
}

/**
 * How long a dot takes to change (ms) and a growth step (ms). 2026-12-25 (the owner's change of W4 and W5, documentation/COGITA.md
 * "Motion and rewards"): W4 a dot turns from light red to light green while it grows to LIFE_PEAK × its size and settles again
 * (`lifeTurnScale`); W5 a new light red dot comes, from LIFE_NEW × its size, fading in — both LIGHT_FADE_MS.
 */
export const LIGHT_FADE_MS = 600, GROW_MS = 600, LIFE_PEAK = 1.4, LIFE_NEW = 0.6;
/** W4's size factor at its progress `k` (0 … 1): up to LIFE_PEAK in its first 30 % (`--mo-out`), back to 1 by its end (soft). */
export const lifeTurnScale = (k: number): number => {
  const t = clamp01(k);
  if (t <= 0 || t >= 1) return 1;
  return 1 + (LIFE_PEAK - 1) * (t < 0.3 ? easeOut(t / 0.3) : 1 - easeG((t - 0.3) / 0.7));
};

/**
 * What changes per guardian between two inputs, eased: his lives (a dot turning green, a new red one) and his growth. Pure in
 * (inputs, times); one entry per tower, no allocation per frame.
 */
export class GuardianTrack {
  private readonly m = new Map<string, { l0: number; l1: number; lt: number; g0: number; g1: number; gt: number }>();
  /**
   * The host's marks now (call when the input changes). `arrive`: towers the light on the paths is running to, and when it gets there —
   * their lights go out only then (one sees where it comes from), not when the host already counts them out.
   */
  update(marks: readonly GuardianMark[], now: number, motion: M3Motion, arrive?: ReadonlyMap<string, number>): void {
    const seen = new Set<string>();
    for (const g of marks) {
      seen.add(g.tower);
      const e = this.m.get(g.tower);
      const grown = Math.min(GROW_CAP, Math.max(0, g.grown));
      if (e === undefined) { this.m.set(g.tower, { l0: g.lights, l1: g.lights, lt: 0, g0: grown, g1: grown, gt: 0 }); continue; }
      if (e.l1 !== g.lights) {
        const cur = this.lightsAt(g.tower, now), at = g.lights < cur ? g.since ?? arrive?.get(g.tower) ?? now : g.since ?? now;
        e.l0 = motion === 'full' ? cur : g.lights; e.l1 = g.lights; e.lt = motion === 'full' ? Math.max(now, at) : 0;
      }
      if (e.g1 !== grown) { const cur = this.grownAt(g.tower, now); e.g0 = motion === 'full' ? cur : grown; e.g1 = grown; e.gt = motion === 'full' ? Math.max(now, g.since ?? now) : 0; }
    }
    for (const k of [...this.m.keys()]) if (!seen.has(k)) this.m.delete(k);
  }
  lightsAt(tower: string, now: number): number {
    const e = this.m.get(tower);
    if (e === undefined) return 0;
    if (e.lt === 0) return e.l1;
    return e.l0 + (e.l1 - e.l0) * easeOut((now - e.lt) / LIGHT_FADE_MS);
  }
  grownAt(tower: string, now: number): number {
    const e = this.m.get(tower);
    if (e === undefined) return 0;
    if (e.gt === 0) return e.g1;
    return e.g0 + (e.g1 - e.g0) * easeOut((now - e.gt) / GROW_MS);
  }
  /** Until when something still changes (frames until then). */
  until(): number {
    let u = 0;
    for (const e of this.m.values()) u = Math.max(u, e.lt === 0 ? 0 : e.lt + LIGHT_FADE_MS, e.gt === 0 ? 0 : e.gt + GROW_MS);
    return u;
  }
  /** A tap: every change stands at its end. */
  skip(): void { for (const e of this.m.values()) { e.l0 = e.l1; e.lt = 0; e.g0 = e.g1; e.gt = 0; } }
}

/* -- Gathering --------------------------------------------------------------------------------------------------------------------- */

/**
 * 2026-12-24 (MOTION-ORDER W2) — they step down in 400 ms, then walk at most 1.7 s, each 120 ms after the one before (closer together
 * when there are many: the last one never starts later than DELAY_MAX); all of them stand within GATHER_MS = 3.3 s.
 */
export const GATHER_MS = 3300, STAGGER_MS = 120, DELAY_MAX = 1200, WALK_MIN_MS = 650, WALK_MAX_MS = 1700, GATHER_SPEED = 150, DESCEND_MS = 400;
/** Stepping down from his tower's top to its foot (ms): always DESCEND_MS (`h` kept for the callers). */
export const descendMs = (h: number): number => (Number.isFinite(h) ? DESCEND_MS : DESCEND_MS);
/** The start of the `k`-th of `n` (ms after the gathering began). */
export const gatherDelay = (k: number, n: number): number => Math.round(k * Math.min(STAGGER_MS, n <= 1 ? STAGGER_MS : DELAY_MAX / (n - 1)));
/** World units per step of the feet. */
export const GUARD_STRIDE = 5;

export interface GatherMember { readonly tower: string; readonly x: number; readonly y: number; readonly r: number; readonly h: number }
export interface GatherSlot {
  readonly tower: string;
  readonly x: number; readonly y: number;
  /** Facing outwards (radians clockwise from north). */
  readonly yaw: number;
  /** His start after `since` (ms), stepping down (ms), walking (ms) — and where he leaves his tower (its foot towards his place). */
  readonly delay: number; readonly descend: number; readonly walk: number;
  readonly ex: number; readonly ey: number;
  /** His tower: its middle and radius (he goes back there). */
  readonly hx: number; readonly hy: number; readonly hr: number;
  /** 2026-12-26 — how much of the way down is still before him when he starts (absent: 1, his tower's top; 0: he stands on the ground at `ex`, `ey`). */
  readonly lift?: number;
  /** 2026-12-27 — the part of the wall he builds when he is there. */
  readonly wall?: WallSection;
}

/**
 * The places of a gathering: a loose circle round (cx, cy) — at least `minR` from it (what stands there: a tower, a hub), wide enough
 * that nobody stands on another (`figW`: one person's width) — each looking outwards. The members keep their order round the centre (no
 * crossing ways); one alone stands in front (towards the south: the default camera). Slightly irregular (stable per tower), never two
 * starting at the same moment.
 * 2026-12-26 — more than fit into a circle of ONE_RING_K × `minR` (a high tower's whole foundation, a large region) stand in several circles
 * round each other, the nearest towers' in the inner one: they stay with what they gather round instead of running round half the region.
 */
export const ONE_RING_K = 1.9, RING_GAP = 1.75;
export function gatherSlots(cx: number, cy: number, members: readonly GatherMember[], minR: number, figW: number): GatherSlot[] {
  const n = members.length;
  if (n === 0) return [];
  if ((n * figW * 1.9) / (2 * Math.PI) <= Math.max(minR * ONE_RING_K, 60)) return ringSlots(cx, cy, members, minR, figW, 0, n);
  const near = members.map((m, i) => ({ m, i, d: Math.hypot(m.x - cx, m.y - cy) })).sort((a, b) => a.d - b.d || (a.m.tower < b.m.tower ? -1 : 1));
  const out: GatherSlot[] = new Array(n);
  for (let at = 0, R = minR; at < n; R += figW * RING_GAP) {
    const room = Math.max(1, Math.floor((2 * Math.PI * R) / (figW * 1.6)));
    const ring = near.slice(at, at + room);
    ringSlots(cx, cy, ring.map((x) => x.m), R, figW * 0.8, at, n).forEach((s, k) => { out[ring[k]!.i] = s; });
    at += ring.length;
  }
  return out;
}
/** One circle of a gathering: `from` have started before them, `all` gather. */
function ringSlots(cx: number, cy: number, members: readonly GatherMember[], minR: number, figW: number, from: number, all: number): GatherSlot[] {
  const n = members.length;
  const step = (2 * Math.PI) / n;
  const R = Math.max(minR, (n * figW * 1.9) / (2 * Math.PI));
  const ang = (m: GatherMember): number => (Math.hypot(m.x - cx, m.y - cy) < 1 ? -Math.PI / 2 : Math.atan2(m.y - cy, m.x - cx));
  const order = members.map((m, i) => ({ m, i, a: ang(m) })).sort((p, q) => p.a - q.a || (p.m.tower < q.m.tower ? -1 : 1));
  /* The ring turned so the members walk as little as possible (the mean of their angle offsets). */
  let sx = 0, sy = 0;
  order.forEach((o, k) => { const d = o.a - k * step; sx += Math.cos(d); sy += Math.sin(d); });
  const base = n === 1 ? -Math.PI / 2 : Math.atan2(sy, sx);
  const out: GatherSlot[] = new Array(n);
  order.forEach((o, k) => {
    const h = hashOf(o.m.tower);
    /* Loose: ±16 % of a step round, ±6 % out (never closer than figW to the next: the check measures it). */
    const a = base + k * step + (n === 1 ? 0 : (h - 0.5) * 0.32 * step), rr = R * (1 + (hashOf(`${o.m.tower}~r`) - 0.5) * 0.12);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    const dir = Math.atan2(x - o.m.x, y - o.m.y);
    const ex = o.m.x + Math.sin(dir) * (o.m.r + 2), ey = o.m.y + Math.cos(dir) * (o.m.r + 2);
    const far = Math.hypot(x - ex, y - ey);
    out[o.i] = {
      tower: o.m.tower, x, y, yaw: Math.atan2(x - cx, y - cy),
      /* W2: one after the other round the ring, STAGGER_MS apart (never the same moment). */
      delay: gatherDelay(from + k, all), descend: descendMs(o.m.h),
      walk: walkMsOf(far), ex, ey, hx: o.m.x, hy: o.m.y, hr: o.m.r
    };
  });
  return out;
}
/** What the wall is built round: the radius of what stands there, and what stands in the wall's way. */
export interface WallRound { readonly r: number; readonly bars: readonly Bar[] }
/**
 * 2026-12-27 (the owner) — THE WALL OF THE GUARDIANS, as the helpers' of a chosen tower was (`m3Wall.ts`: who is needed directly in the
 * innermost ring, one even part each on the side he comes from, higher the more of them, pale stone where something is known already): their
 * places are the wall's posts, each looking at his part. More than its rings hold stand round it in circles (`gatherSlots`).
 */
export function builderSlots(cx: number, cy: number, members: readonly GatherMember[], round: WallRound, figW: number, near: ReadonlySet<string>, begun: (tower: string) => boolean): GatherSlot[] {
  const far = (m: GatherMember): number => Math.hypot(m.x - cx, m.y - cy);
  const order = [...members].sort((a, b) => Number(near.has(b.tower)) - Number(near.has(a.tower)) || far(a) - far(b) || (a.tower < b.tower ? -1 : 1));
  const outer = round.r + WALL_R[WALL_R.length - 1]! + WALL_MAN;
  const build = order.slice(0, 14 + Math.floor((2 * Math.PI * outer) / figW)), rest = order.slice(build.length);
  const posts = wallOf({ x: cx, y: cy, r: round.r }, build.map((m) => ({ x: m.x, y: m.y, near: near.has(m.tower), state: begun(m.tower) ? 'half' as const : 'hollow' as const })), 1, round.bars);
  /* W2: one after the other round the ring. */
  const turn = posts.map((p, i) => ({ i, a: Math.atan2(p.y - cy, p.x - cx) })).sort((p, q) => p.a - q.a || p.i - q.i);
  const at = new Map(turn.map((x, k) => [x.i, k] as const));
  const out = build.map((m, i): GatherSlot => {
    const { x, y, wall } = posts[i]!, dir = Math.atan2(x - m.x, y - m.y), ex = m.x + Math.sin(dir) * (m.r + 2), ey = m.y + Math.cos(dir) * (m.r + 2);
    return { tower: m.tower, x, y, yaw: Math.atan2(cx - x, cy - y), delay: gatherDelay(at.get(i) ?? i, members.length), descend: descendMs(m.h), walk: walkMsOf(Math.hypot(x - ex, y - ey)), ex, ey, hx: m.x, hy: m.y, hr: m.r, wall };
  });
  return rest.length === 0 ? out : [...out, ...gatherSlots(cx, cy, rest, outer + figW * 1.5, figW).map((s, k) => ({ ...s, delay: gatherDelay(build.length + k, members.length) }))];
}
/** How much of his part stands (0 … 1), `t` ms after the gathering's start: he begins when he is there. */
export const builtOf = (s: GatherSlot, t: number): number => (s.wall === undefined ? 0 : clamp01((t - s.delay - s.descend - s.walk) / BUILD_MS));

/** A walk of `far` map units (ms). */
const walkMsOf = (far: number): number => Math.round(Math.max(WALK_MIN_MS, Math.min(WALK_MAX_MS, (far / GATHER_SPEED) * 1000)));
/** When the last of them stands (ms after `since`). */
export const gatherEnd = (slots: Iterable<GatherSlot>): number => { let m = 0; for (const s of slots) m = Math.max(m, s.delay + s.descend + s.walk); return m; };

/* -- 2026-12-26 (the owner: "they are disappearing from their tower, going to the tower they want to defend") — ON, AND BACK HOME ---- */

/**
 * Where somebody is who is not on his tower's top: on the ground (`lift` 0) at (x, y), or on his way down or up (`lift` 1 … 0: the share
 * of the steps still under him) beside (ex, ey), his tower's foot; `yaw` where he looks; `moving`: he is walking or stepping now.
 */
export interface GuardPlace { readonly x: number; readonly y: number; readonly lift: number; readonly ex: number; readonly ey: number; readonly yaw: number; readonly moving: boolean; readonly hx: number; readonly hy: number; readonly hr: number }
/** The way back to his tower: he walks from (x, y) to its foot (ex, ey), then steps up to its top (`lift`: as much of the steps he has already). */
export interface HomeWay { readonly tower: string; readonly x: number; readonly y: number; readonly yaw: number; readonly delay: number; readonly walk: number; readonly climb: number; readonly lift: number; readonly ex: number; readonly ey: number;
  readonly hx: number; readonly hy: number; readonly hr: number }

/** Another thing is chosen while he is away: he walks on from where he is — never over his tower, never a jump; one on his way goes at once. */
export function slotFrom(s: GatherSlot, p: GuardPlace): GatherSlot {
  const ex = p.lift > 0 ? p.ex : p.x, ey = p.lift > 0 ? p.ey : p.y;
  return { ...s, ex, ey, lift: p.lift, delay: p.moving ? 0 : s.delay, descend: Math.round(DESCEND_MS * p.lift), walk: walkMsOf(Math.hypot(s.x - ex, s.y - ey)) };
}
/** Nothing is chosen any more: the way home (W2 backwards), `delay` ms after the choice ended (one on his way turns at once). */
export function homeWay(tower: string, p: GuardPlace, delay: number): HomeWay {
  const home = { tower, x: p.x, y: p.y, yaw: p.yaw, lift: p.lift, hx: p.hx, hy: p.hy, hr: p.hr };
  if (p.lift > 0) return { ...home, delay: 0, walk: 0, climb: Math.round(DESCEND_MS * (1 - p.lift)), ex: p.ex, ey: p.ey };
  const dir = Math.atan2(p.x - p.hx, p.y - p.hy), ex = p.hx + Math.sin(dir) * (p.hr + 2), ey = p.hy + Math.cos(dir) * (p.hr + 2);
  return { ...home, delay: p.moving ? 0 : delay, walk: walkMsOf(Math.hypot(p.x - ex, p.y - ey)), climb: DESCEND_MS, ex, ey };
}
/** When he is home (ms after the choice ended). */
export const homeMs = (h: HomeWay): number => h.delay + h.walk + h.climb;
/** Where he is on his way to a gathering's place `t` ms after its start; null: still on his tower's top. */
export function placeOnWay(s: GatherSlot, t: number): GuardPlace | null {
  const u = t - s.delay, L = s.lift ?? 1, at = { ex: s.ex, ey: s.ey, hx: s.hx, hy: s.hy, hr: s.hr };
  if (u >= s.descend + s.walk) return { ...at, x: s.x, y: s.y, lift: 0, yaw: s.yaw, moving: false };
  const yaw = Math.atan2(s.x - s.ex, s.y - s.ey);
  if (u >= s.descend) { const k = walkK((u - s.descend) / s.walk); return { ...at, x: s.ex + (s.x - s.ex) * k, y: s.ey + (s.y - s.ey) * k, lift: 0, yaw, moving: true }; }
  if (L <= 0) return { ...at, x: s.ex, y: s.ey, lift: 0, yaw, moving: false };
  if (u <= 0 && L >= 1) return null;
  return { ...at, x: s.ex, y: s.ey, lift: L * (1 - Math.max(0, u) / Math.max(1, s.descend)), yaw, moving: true };
}
/** Where he is on his way home; null: he is there. */
export function placeOnHome(h: HomeWay, t: number): GuardPlace | null {
  const u = t - h.delay, at = { ex: h.ex, ey: h.ey, hx: h.hx, hy: h.hy, hr: h.hr };
  if (u >= h.walk + h.climb) return null;
  if (u >= h.walk) return { ...at, x: h.ex, y: h.ey, lift: h.lift + (1 - h.lift) * ((u - h.walk) / Math.max(1, h.climb)), yaw: Math.atan2(h.hx - h.ex, h.hy - h.ey), moving: true };
  if (u <= 0) return { ...at, x: h.x, y: h.y, lift: h.lift, yaw: h.yaw, moving: false };
  const k = walkK(u / h.walk);
  return { ...at, x: h.x + (h.ex - h.x) * k, y: h.y + (h.ey - h.y) * k, lift: 0, yaw: Math.atan2(h.ex - h.x, h.ey - h.y), moving: true };
}

/* -- Gave way: bow, go, sink, flowers ------------------------------------------------------------------------------------------- */

/**
 * 2026-12-24 (MOTION-ORDER W6) — he bows and fades in GO_MS = 800 ms (the bow in the first BOW_MS); SINK_AFTER ms after he began, his
 * tower sinks for SINK_MS (the land changes its colour with it); then the flowers come up within FLOWERS_IN ms. All of it: FLOWER_MS.
 */
export const BOW_MS = 350, GO_MS = 800, SINK_AFTER = 200, SINK_MS = 900, SINK_K = 0.12, FLOWERS_IN = 600, FLOWER_MS = SINK_AFTER + SINK_MS + FLOWERS_IN;
/** The whole of W6 (ms): he is gone, the tower has sunk, the flowers stand. */
export const GAVE_MS = Math.max(GO_MS, FLOWER_MS);

/** He gave way `t` ms ago: how far he bows (0 … 1), how much he is still there (1 … 0), how far he stepped back (world units). */
export function gaveAt(t: number): { readonly bow: number; readonly here: number; readonly back: number } {
  if (t >= GO_MS) return { bow: 0, here: 0, back: 3 };
  if (t <= BOW_MS) return { bow: easeOut(t / BOW_MS), here: 1, back: 0 };
  const u = (t - BOW_MS) / (GO_MS - BOW_MS);
  return { bow: 1 - 0.4 * easeOut(u), here: 1 - easeOut(u), back: 3 * easeOut(u) };
}
/** How far his tower has sunk (share of its height: 0 … SINK_K). */
export const sinkAt = (t: number): number => SINK_K * easeG((t - SINK_AFTER) / SINK_MS);
/** How far the land under him has taken its new colour (0 … 1): with the sink. */
export const landAt = (t: number): number => easeG((t - SINK_AFTER) / SINK_MS);

/** One small flower on his land. */
export interface Flower { readonly x: number; readonly y: number; readonly size: number; readonly tone: number; readonly delay: number }
/** Petal tones (quiet: white, a pale yellow, a soft lilac, a pale rose). */
export const FLOWER_TONES: readonly Rgb[] = [[246, 242, 232], [242, 222, 140], [206, 190, 232], [236, 196, 204]];
const FLOWERS = new Map<string, readonly Flower[]>();
/**
 * The flowers coming up on a tower's land: FLOWERS_N spots inside its field (`inside`: the field's ring test; absent: a ring round the
 * tower), never on the tower itself, stable per tower (cached), each its own delay.
 */
export const FLOWERS_N = 16;
export function flowersOf(tower: string, x: number, y: number, r: number, inside?: (px: number, py: number) => boolean): readonly Flower[] {
  const k = `${tower}|${Math.round(x)},${Math.round(y)}`;
  const had = FLOWERS.get(k);
  if (had !== undefined) return had;
  const out: Flower[] = [];
  for (let i = 0, tries = 0; out.length < FLOWERS_N && tries < FLOWERS_N * 6; tries += 1) {
    const a = hashOf(`${tower}:${tries}:a`) * Math.PI * 2, d = r * (1.3 + 2.2 * Math.sqrt(hashOf(`${tower}:${tries}:d`)));
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (inside !== undefined && !inside(px, py)) continue;
    out.push({ x: px, y: py, size: 0.75 + 0.5 * hashOf(`${tower}:${tries}:s`), tone: Math.floor(hashOf(`${tower}:${tries}:t`) * FLOWER_TONES.length) % FLOWER_TONES.length, delay: Math.round(SINK_AFTER + SINK_MS + FLOWER_SPREAD * (0.7 * (i / FLOWERS_N) + 0.3 * hashOf(`${tower}:${tries}:w`))) });
    i += 1;
  }
  if (FLOWERS.size > 400) FLOWERS.clear();
  FLOWERS.set(k, out);
  return out;
}
/** W6: the flowers start one after another within FLOWER_SPREAD ms; each comes up in FLOWERS_IN − FLOWER_SPREAD. */
const FLOWER_SPREAD = 240;
/** How far a flower has come up (0 … 1). */
export const flowerAt = (f: Flower, t: number): number => easeOut((t - f.delay) / (FLOWERS_IN - FLOWER_SPREAD));

/* -- The pose of a guardian now ------------------------------------------------------------------------------------------------- */

/** Where a guardian is and how (reused per frame: `poseOf` fills it). */
export interface GuardianPose {
  tower: string;
  x: number; y: number;
  /** His feet's height (world units; the tower's top while he stands on it). */
  foot: number;
  yaw: number;
  /** The feet's step phase 0 … 1, −1 standing. */
  step: number;
  /** 1 … 0: still there (0: not drawn). */
  here: number;
  bow: number;
  /** Size factor (growth). */
  scale: number;
  alpha: number;
  /** On his tower (not walking, not gathered): the tower answers under him. */
  onTop: boolean;
}
export const newPose = (): GuardianPose => ({ tower: '', x: 0, y: 0, foot: 0, yaw: Math.PI, step: -1, here: 1, bow: 0, scale: 1, alpha: 1, onTop: true });

/** A moment's time since its start, or Infinity when it stands at its end (reduced motion, off, or a tap after it began). */
export const momentT = (since: number, now: number, motion: M3Motion, skipped: number): number =>
  motion !== 'full' || since <= skipped ? Infinity : Math.max(0, now - since);

/**
 * A guardian now: on his tower (`top`: the top's height), or on his way to his place of a gathering (`slot`, `t` ms after its start),
 * or there; giving way `gave` ms ago (null: not). `ground(x, y)`: the ground's height (the simple map: 0). `home` (no `slot` then): on
 * his way back, `t` ms after the choice ended.
 */
export function poseOf(out: GuardianPose, tower: { readonly id: string; readonly x: number; readonly y: number; readonly top: number }, slot: GatherSlot | null, t: number, gave: number | null,
  grown: number, ground: (x: number, y: number) => number, home: HomeWay | null = null): GuardianPose {
  out.tower = tower.id; out.x = tower.x; out.y = tower.y; out.foot = tower.top; out.yaw = Math.PI; out.step = -1; out.here = 1; out.bow = 0;
  out.scale = growthOf(grown); out.alpha = 1; out.onTop = true;
  if (slot !== null) {
    const u = t - slot.delay;
    if (u >= slot.descend + slot.walk) { out.x = slot.x; out.y = slot.y; out.foot = ground(slot.x, slot.y); out.yaw = slot.yaw; out.onTop = false; }
    else if (u >= slot.descend) {
      const k = walkK((u - slot.descend) / slot.walk), x = slot.ex + (slot.x - slot.ex) * k, y = slot.ey + (slot.y - slot.ey) * k;
      out.x = x; out.y = y; out.foot = ground(x, y); out.yaw = Math.atan2(slot.x - slot.ex, slot.y - slot.ey); out.onTop = false;
      out.step = ((Math.hypot(x - slot.ex, y - slot.ey) / GUARD_STRIDE) % 1 + 1) % 1;
    } else {
      const L = slot.lift ?? 1;
      if (L <= 0) { out.x = slot.ex; out.y = slot.ey; out.foot = ground(slot.ex, slot.ey); out.yaw = Math.atan2(slot.x - slot.ex, slot.y - slot.ey); out.onTop = false; }
      else if (u > 0 || L < 1) onSteps(out, tower, slot.ex, slot.ey, 1 - L + L * clamp01(u / slot.descend), ground);
    }
  } else if (home !== null) {
    /* 2026-12-26 — W2 backwards: to his tower's foot, up its steps; there he stands on its top again. */
    const u = t - home.delay;
    if (u < home.walk || (u <= 0 && home.lift <= 0)) {
      const k = walkK(Math.max(0, u) / Math.max(1, home.walk)), x = home.x + (home.ex - home.x) * k, y = home.y + (home.ey - home.y) * k;
      out.x = x; out.y = y; out.foot = ground(x, y); out.yaw = u <= 0 ? home.yaw : Math.atan2(home.ex - home.x, home.ey - home.y); out.onTop = false;
      if (u > 0) out.step = ((Math.hypot(x - home.x, y - home.y) / GUARD_STRIDE) % 1 + 1) % 1;
    } else if (u < home.walk + home.climb) {
      onSteps(out, tower, home.ex, home.ey, (1 - home.lift) * (1 - clamp01((u - home.walk) / home.climb)), ground);
      out.yaw = Math.atan2(tower.x - home.ex, tower.y - home.ey);
    }
  }
  if (gave !== null) {
    const g = gaveAt(gave);
    out.bow = g.bow; out.here = g.here; out.alpha *= g.here > 0 ? Math.min(1, 0.25 + g.here) : 0; out.onTop = false;
    if (g.back > 0) { out.x -= Math.sin(out.yaw) * g.back; out.y -= Math.cos(out.yaw) * g.back; }
  }
  return out;
}
/** On the steps beside his tower, `k` 0 (its top) … 1 (its foot at `ex`, `ey`): out to the top's edge first, down beside it (softly at both ends). */
function onSteps(out: GuardianPose, tower: { readonly x: number; readonly y: number; readonly top: number }, ex: number, ey: number, k: number, ground: (x: number, y: number) => number): void {
  const kx = easeG(Math.min(1, k * 1.6)), kz = easeG(Math.max(0, (k - 0.25) / 0.75));
  out.x = tower.x + (ex - tower.x) * kx; out.y = tower.y + (ey - tower.y) * kx;
  out.foot = tower.top + (ground(ex, ey) - tower.top) * kz; out.yaw = Math.atan2(ex - tower.x, ey - tower.y); out.onTop = false;
  out.step = (k * 2.4) % 1;
}
/** An even walk, soft at both ends. */
const walkK = (u: number): number => { const v = clamp01(u); return v < 0.2 ? (v * v) / 0.4 * 1.25 : v > 0.8 ? 1 - ((1 - v) * (1 - v)) / 0.4 * 1.25 : (v - 0.1) * 1.25; };

/* -- The light along the paths ----------------------------------------------------------------------------------------------------- */

/** How long the light runs to its towers (ms; all of them at once). 2026-12-24 (MOTION-ORDER W3): 1000 ms for every path, however long. */
export const RUN_MS = 1000;
export interface RunPath { readonly to: string; readonly points: readonly number[]; readonly length: number; readonly onPaths: boolean }

interface LaneLike { readonly fromId: string; readonly toId: string; readonly points: readonly number[] }
const GRAPHS = new WeakMap<readonly LaneLike[], Map<string, { readonly to: string; readonly lane: LaneLike; readonly fwd: boolean; readonly len: number }[]>>();
const lenOf = (p: readonly number[]): number => { let L = 0; for (let i = 2; i + 1 < p.length; i += 2) L += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return L; };

/**
 * The ways of the light: from `from` to every tower of `to`, along the paths (lanes, both directions, the shortest by length —
 * Dijkstra over the towers), through the towers' middles between two paths. Where no path leads there, straight over the ground
 * (`onPaths` false). `pos`: a tower's (or Start's) middle.
 */
export function runPaths(lanes: readonly LaneLike[], pos: (id: string) => readonly [number, number] | null, from: string, to: readonly string[]): RunPath[] {
  let g = GRAPHS.get(lanes);
  if (g === undefined) {
    g = new Map();
    for (const l of lanes) {
      if (l.points.length < 4) continue;
      const len = lenOf(l.points);
      (g.get(l.fromId) ?? g.set(l.fromId, []).get(l.fromId)!).push({ to: l.toId, lane: l, fwd: true, len });
      (g.get(l.toId) ?? g.set(l.toId, []).get(l.toId)!).push({ to: l.fromId, lane: l, fwd: false, len });
    }
    GRAPHS.set(lanes, g);
  }
  const start = pos(from);
  if (start === null) return [];
  /* Dijkstra from `from` (the graph is small: a region's towers). */
  const dist = new Map<string, number>([[from, 0]]), prev = new Map<string, { at: string; lane: LaneLike; fwd: boolean }>();
  const open = new Set<string>([from]), done = new Set<string>();
  const want = new Set(to);
  while (open.size > 0 && [...want].some((w) => !done.has(w))) {
    let u: string | null = null, best = Infinity;
    for (const k of open) { const d = dist.get(k)!; if (d < best) { best = d; u = k; } }
    if (u === null) break;
    open.delete(u); done.add(u);
    for (const e of g.get(u) ?? []) {
      if (done.has(e.to)) continue;
      const nd = best + e.len;
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, { at: u, lane: e.lane, fwd: e.fwd }); open.add(e.to); }
    }
  }
  const out: RunPath[] = [];
  for (const id of to) {
    if (id === from) continue;
    const end = pos(id);
    if (end === null) continue;
    if (!prev.has(id)) { const points = [start[0], start[1], end[0], end[1]]; out.push({ to: id, points, length: lenOf(points), onPaths: false }); continue; }
    const legs: { lane: LaneLike; fwd: boolean }[] = [];
    for (let k: string = id, guard = 0; k !== from && guard < 400; guard += 1) { const p = prev.get(k)!; legs.push({ lane: p.lane, fwd: p.fwd }); k = p.at; }
    legs.reverse();
    const points: number[] = [start[0], start[1]];
    for (const { lane, fwd } of legs) {
      const P = lane.points, n = P.length / 2;
      for (let i = 0; i < n; i += 1) { const j = fwd ? i : n - 1 - i; points.push(P[j * 2]!, P[j * 2 + 1]!); }
      const at = pos(fwd ? lane.toId : lane.fromId);
      if (at !== null) points.push(at[0], at[1]);
    }
    out.push({ to: id, points, length: lenOf(points), onPaths: true });
  }
  return out;
}

/** The light on its way `t` ms after the start: where (world point) and how strong (fades in and out); null: not (yet / any more). */
export function runAt(p: RunPath, t: number, outXY: [number, number]): number | null {
  if (!(t >= 0) || t >= RUN_MS || p.points.length < 4) return null;
  const k = easeG(t / RUN_MS), d = p.length * k;
  let rest = d;
  for (let i = 2; i + 1 < p.points.length; i += 2) {
    const ax = p.points[i - 2]!, ay = p.points[i - 1]!, bx = p.points[i]!, by = p.points[i + 1]!, s = Math.hypot(bx - ax, by - ay);
    if (rest <= s || i + 2 >= p.points.length) { const u = s < 1e-9 ? 0 : Math.min(1, rest / s); outXY[0] = ax + (bx - ax) * u; outXY[1] = ay + (by - ay) * u; break; }
    rest -= s;
  }
  const u = t / RUN_MS;
  return Math.min(1, u / 0.12, (1 - u) / 0.15);
}

/* -- Story people: bubble and lock ------------------------------------------------------------------------------------------------- */

/** How large a person must stand on the screen (px of his figure) for the lock to show outside his story's region ("when one is close"). */
export const LOCK_NEAR_PX = 34;
/**
 * Whether a person's sign shows: the speech bubble always (every level); the lock only inside the story's region (`here`) or when she
 * stands close (`figPx` ≥ LOCK_NEAR_PX) or the mouse is near her.
 */
export const talkShown = (talk: WalkerTalk | undefined, here: boolean, figPx: number, mouseNear: boolean): boolean =>
  talk === 'bubble' || (talk === 'lock' && (here || figPx >= LOCK_NEAR_PX || mouseNear));
/** The sign over a person's head: its size (px) and how far its middle stands over the head. */
export const TALK_W = 14, TALK_H = 11, TALK_UP = 11;

/**
 * The region a story belongs to: the smallest region holding all its towers (`leafOf`: a tower's deepest region, `parentOf`: one up);
 * null when they lie in different top regions.
 */
export function storyRegion(towers: readonly string[], leafOf: (id: string) => string | null | undefined, parentOf: (key: string) => string | null | undefined): string | null {
  let chain: string[] | null = null;
  for (const t of towers) {
    const leaf = leafOf(t);
    if (leaf == null) continue;
    const up: string[] = [];
    for (let k: string | null | undefined = leaf, g = 0; k != null && g < 16; k = parentOf(k), g += 1) up.push(k);
    if (chain === null) { chain = up; continue; }
    const s = new Set(up);
    chain = chain.filter((k) => s.has(k));
    if (chain.length === 0) return null;
  }
  return chain === null || chain.length === 0 ? null : chain[0]!;
}

/* -- From the layer: what both pictures draw ---------------------------------------------------------------------------------------- */

/** Inside closed rings (x, y, …; even–odd). */
export function inRings(rings: readonly (readonly number[])[], x: number, y: number): boolean {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i + 1 < r.length; j = i, i += 2) {
    const xi = r[i]!, yi = r[i + 1]!, xj = r[j]!, yj = r[j + 1]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The guardians as a picture draws them (the 3D input's `guardians`; the simple map builds the same). */
export interface GuardiansDrawn {
  readonly marks: readonly GuardianMark[];
  readonly gather: { readonly since: number; readonly slots: readonly GatherSlot[] } | null;
  readonly run: { readonly since: number; readonly paths: readonly RunPath[] } | null;
  readonly gaveWay: readonly GuardianGaveWay[];
  readonly flowers: ReadonlyMap<string, readonly Flower[]>;
  readonly key: string;
}

/**
 * The layer's guardians for a picture: only those whose tower stands here (`tower`: its middle, radius and target height; null: not
 * here), the gathering's places (`minR`: what stands at the centre keeps them this far), the light's ways along `lanes`, the flowers of
 * who gave way (`field`: his field's rings, absent: round his tower). Undefined: nothing to draw.
 */
export function guardiansOf(layer: { readonly guardians?: readonly GuardianMark[]; readonly gather?: GuardianGather | null; readonly lightRun?: GuardianLightRun | null; readonly gaveWay?: readonly GuardianGaveWay[] },
  tower: (id: string) => { readonly x: number; readonly y: number; readonly r: number; readonly h: number } | null, lanes: readonly LaneLike[],
  minR: (x: number, y: number) => number, field?: (id: string) => readonly (readonly number[])[] | null, figW = GUARD_H * 0.62, wallRound?: (x: number, y: number) => WallRound | null): GuardiansDrawn | undefined {
  const marks = (layer.guardians ?? []).filter((g) => tower(g.tower) !== null);
  const gaveWay = (layer.gaveWay ?? []).filter((g) => tower(g.tower) !== null);
  const ga = layer.gather ?? null, lr = layer.lightRun ?? null;
  if (marks.length === 0 && gaveWay.length === 0 && lr === null) return undefined;
  let gather: GuardiansDrawn['gather'] = null;
  if (ga !== null) {
    const ms: GatherMember[] = [];
    for (const id of ga.members) { const t = tower(id); if (t !== null) ms.push({ tower: id, x: t.x, y: t.y, r: t.r, h: t.h }); }
    const round = ms.length === 0 ? null : wallRound?.(ga.x, ga.y) ?? null;
    if (round !== null) { const known = new Set(marks.filter((g) => (g.taken ?? 0) > 0).map((g) => g.tower)); gather = { since: ga.since, slots: builderSlots(ga.x, ga.y, ms, round, figW, new Set(ga.near ?? []), (id) => known.has(id)) }; }
    else if (ms.length > 0) gather = { since: ga.since, slots: gatherSlots(ga.x, ga.y, ms, minR(ga.x, ga.y), figW) };
  }
  const pos = (id: string): readonly [number, number] | null => { const t = tower(id); return t === null ? null : [t.x, t.y]; };
  const run = lr === null ? null : { since: lr.since, paths: runPaths(lanes, pos, lr.from, lr.to) };
  const flowers = new Map<string, readonly Flower[]>();
  for (const g of gaveWay) {
    const t = tower(g.tower)!, rings = field?.(g.tower) ?? null;
    flowers.set(g.tower, flowersOf(g.tower, t.x, t.y, t.r, rings === null || rings.length === 0 ? undefined : (x, y) => inRings(rings, x, y)));
  }
  const key = [
    marks.map((g) => `${g.tower}:${g.lights}:${g.taken ?? 0}:${g.warm}:${g.grown}:${g.faded ? 1 : 0}:${g.state}:${Math.round((g.bright ?? 0) * 10)}:${g.tone == null ? '' : Math.round(g.tone * TONE_PARTS)}${g.banner === true ? 'b' : ''}`).join(','),
    ga === null ? '' : `${Math.round(ga.since)}@${ga.members.join(',')}`, lr === null ? '' : `${Math.round(lr.since)}@${lr.from}>${lr.to.join(',')}`,
    gaveWay.map((g) => `${g.tower}@${Math.round(g.since)}`).join(',')
  ].join('|');
  return { marks, gather, run, gaveWay, flowers, key };
}

/** When every moment of these guardians stands at its end (performance.now() ms; 0: none). */
/** Until when frames are needed. `skipped`: one tap put everything begun before it at its end (MOTION-ORDER §4) — those need no frame
 *  (2026-12-25, browser check 9: a skipped gathering kept drawing a still picture for 3 s under the question). */
export function guardiansUntil(g: GuardiansDrawn | undefined, skipped = -Infinity): number {
  if (g === undefined) return 0;
  let u = 0;
  if (g.gather !== null && g.gather.since > skipped) u = Math.max(u, g.gather.since + gatherEnd(g.gather.slots) + 50);
  if (g.run !== null && g.run.since > skipped) u = Math.max(u, g.run.since + RUN_MS + 50);
  for (const w of g.gaveWay) if (w.since > skipped) u = Math.max(u, w.since + GAVE_MS + 50);
  return u;
}

/* -- Picking ------------------------------------------------------------------------------------------------------------------------ */

/** How close the pointer must come to a guardian (px round his body and his lights): he stands on his tower, the tower answers beyond. */
export const GUARD_REACH = { touch: 16, mouse: 7 } as const;

/**
 * 2026-12-24 (GUARDIANS-ORDER §4, §6; found in the browser check) — while they gather or stand gathered (a challenge runs) they stand
 * round the region's middle, where its name stands too: then a guardian under the pointer goes before the names (a tap on him makes
 * him ask next). Otherwise the name, drawn over him, wins.
 */
export const guardiansFirst = (marks: readonly GuardianMark[] | undefined): boolean =>
  marks !== undefined && marks.some((g) => g.state === 'gathering' || g.state === 'gathered');
