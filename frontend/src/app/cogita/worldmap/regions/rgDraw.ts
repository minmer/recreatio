/**
 * 2026-12-18 (round 3) — THE MAP ON THE RENDERER: what `WorldPillars` draws extra when it gets a `RegionLayer`
 * (absent without it: nothing of this runs there). Everything stays where the island put it (`rgIsland.ts`); only the
 * camera moves.
 *
 * Round 4 — the detail follows the FOCUS LEVEL (`RegionLayer.level`), not the zoom:
 * <code>
 *   ground   tints of the deepest regions (stronger = more conquered) — in the ground raster, under the trees, clipped to the land
 *   borders  the region borders: top-level always, deeper ones fade in as their parent region grows on the screen; the focused
 *            region's outline stronger; a region whose conquered share rose pulses once (`drawPulse`)
 *   names    the regions named at this level (`force`: top regions at the island, the sub-regions of a focused region) with their
 *            badge (three shares summing to 100 and the situation symbols); neighbouring top regions quieter when there is room
 *   heights  per tower a target factor (flat · medium · full) that the renderer animates (rgEffort growMs / staggerMs, disc by disc)
 *   marks    one connector per pair of neighbouring regions named at this level; the layer symbols of the focus lying flat (flag,
 *            board; a laboratory is `labMark.ts`'s, from its stage); Start's roads at level 2; the routes and the stops
 * </code>
 * Opaque colours only (mixed with the land), like the rest of the map.
 */

import type { View } from '../wmCamera';
import { toScr } from '../wmCamera';
import { invertLightness, mix, rgbCss, roleColour, type Rgb, type Role } from '../wmColors';
import type { MapPalette } from '../wmDaylight';
import type { HelperState, ReliefGrid } from './rgEffort';
import { contoursOf, shadeAt } from './rgEffort';
import type { AnchorSpot, IslandEdge } from './rgIsland';
import { hubInner, hubOutline, hubShape, hubTiers, type HubRank } from './hubShape';
import { BORDER_A, BORDER_PX, GLOW_R, onGround, PALE_K, PATH_ON_TINT, PATH_PX, PATH_SOFT, pathLook2d, RING_PX, type PathLook } from '../map3d/m3Own';
import type { GuardianGather, GuardianGaveWay, GuardianLightRun, GuardianMark, WalkerTalk } from '../map3d/m3Guardians';
import { basins2D } from './basinClock';
import type { RouteNet } from './rgView';
import { drawTalk } from './rgGuardians';

export interface RegionArea {
  readonly key: string;
  readonly parent: string | null;
  readonly level: number;
  readonly leaf: boolean;
  readonly rings: readonly (readonly number[])[];
  readonly at: readonly [number, number];
  readonly radius: number;
  readonly kidRadius: number;
  /** The tint: the region's hue, how strongly (0–1, by conquest) and whether it is outside the focus / lens. */
  readonly hue: Rgb;
  readonly strength: number;
  readonly dim: boolean;
  /** Its name in lines (never cut) and the line under it (% conquered, the stage share). */
  readonly name: readonly string[];
  readonly sub: string;
  /** In the focused path (its name drawn stronger). */
  readonly on: boolean;
  /** Round 4: named at this focus level whatever the zoom (top regions at the island, sub-regions of the focused region). */
  readonly force: boolean;
  /** Round 4: its badge (shown with a forced name). */
  readonly badge: RegionBadge | null;
}

/**
 * Round 4 — A REGION'S BADGE: three shares summing to 100 (never touched / met, not conquered / conquered at any level) and the
 * situation symbols that apply (fading towers, labs open or closed, routes through it, the stage's share).
 */
export interface RegionBadge {
  readonly shares: readonly [number, number, number];
  readonly fading: number;
  readonly labsOpen: number;
  readonly labsClosed: number;
  readonly routes: number;
  /** The share (%) of the chosen stage's towers here; null: no stage lens. */
  readonly stage: number | null;
  /** Round 5: towers ready to attack now (every prerequisite conquered, itself not yet). */
  readonly ready: number;
}

/** Three counts → three whole percentages summing to 100 (largest remainder); all zero → [0, 0, 0]. */
export function sharesOf(counts: readonly [number, number, number]): [number, number, number] {
  const total = counts[0] + counts[1] + counts[2];
  if (total === 0) return [0, 0, 0];
  const raw = counts.map((c) => (c * 100) / total);
  const out = raw.map(Math.floor) as [number, number, number];
  let left = 100 - out[0] - out[1] - out[2];
  const order = [0, 1, 2].sort((a, b) => (raw[b]! - out[b]!) - (raw[a]! - out[a]!) || a - b);
  for (const i of order) { if (left <= 0) break; out[i] += 1; left -= 1; }
  return out;
}

export interface RegionConnectorMark {
  readonly key: string;
  readonly a: string;
  readonly b: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly weight: number;
  /** 1: from a to b (b builds on a), -1: from b to a, 0: both ways alike. */
  readonly dir: 1 | -1 | 0;
}

export interface RegionLayer {
  readonly areas: readonly RegionArea[];
  readonly edges: readonly IslandEdge[];
  /** Edges on the outline of the focused region (indices into `edges`). */
  readonly focusEdges: ReadonlySet<number>;
  readonly connectors: readonly RegionConnectorMark[];
  /** Layer symbols shown at this focus level (`pick`: tappable here; `low3d`: a laboratory upright, level 2 in its own region only). */
  readonly buildings: readonly RegionBuilding[];
  /** Start's roads, the harbours', and (2026-12-23) a laboratory's from each tower it needs — `overgrown` while that tower is not conquered. */
  readonly roads: readonly { readonly key: string; readonly points: readonly number[]; readonly overgrown?: boolean; readonly trail?: number }[];
  /** Routes of the layers (stories, lessons): quiet, or strong when chosen. Each from a real thing to real towers. */
  readonly routes: readonly RouteMark[];
  /** Every story's way at every level, drawn or not: the 3D map's story walkers go along them. */
  readonly wanderers?: readonly RouteMark[];
  /** Badges beside towers of the chosen layer item: its numbered stops or the role of each tower (required, taught, …). */
  readonly stops: readonly StopMark[];
  /** Round 4 — the focus level (0 island, 1 a region of regions, 2 a region of towers). */
  readonly level: 0 | 1 | 2;
  /** Round 4 — per tower its target height factor (flat · medium · full); the renderer animates towards it. Absent: flat. */
  readonly heights: ReadonlyMap<string, number>;
  /** Towers that can be tapped at this level (null: none). */
  readonly pickTowers: ReadonlySet<string> | null;
  /** Roads (flow lanes) that can be tapped. */
  readonly pickRoads: boolean;
  /** Lanes (sections) and junctions drawn at this level. */
  readonly lanesShown: ReadonlySet<string>;
  readonly junctionsShown: ReadonlySet<string>;
  /** Towers that may carry a name at this level. */
  readonly nameable: ReadonlySet<string>;
  /** Start's place (names and badges keep clear of its house); null: none. */
  readonly start: readonly [number, number] | null;
  /** Towers drawn grey (outside the focus or the lens) — still drawn, never replaced. */
  readonly dimmed: ReadonlySet<string> | null;
  /** Lanes drawn grey and thin (outside the focus). */
  readonly dimLanes: ReadonlySet<string> | null;
  /** Tower name priority (lower first; absent: 3) and how many tower names one screen shows at most. */
  readonly namePrio: ReadonlyMap<string, number>;
  readonly nameBudget: number;
  readonly onGround?: (x: number, y: number) => void;
  readonly onBuilding?: (id: string) => void;
  /** Round 4: a tower's short map name (labels above narrow towers); absent: the scene's label. */
  readonly towerLabel?: (id: string) => string;
  /** Round 5: towers ready to attack now (a bright dot on their top at levels 1–2). */
  readonly attackable: ReadonlySet<string>;
  /** Round 5: every road drawn very lightly at this level (levels 1–2); `lanesShown` are the strong ones. */
  readonly faintLanes: boolean;
  /**
   * 2026-12-25 ("these paths aren't everywhere", `rgView.trailFadeOf`) — per trail (`island.trails`: a lane's `scene.trails.laneTrail`, a
   * road's `trail`) how strongly its calm path lies: 1 in the focused region, quarter steps further away, 0 not drawn. Absent: all 1.
   */
  readonly pathFade?: readonly number[];
  /** 2026-12-25 — the calm stories' lines, each stretch once (`rgView.routeStrandsOf`): the stories on it and its fade round the focus. Absent: per route. */
  readonly routeStrands?: readonly { readonly points: readonly number[]; readonly ids: readonly string[]; readonly fade: number }[];
  /** 2026-12-25 (owner) — stories and laboratories not open to the learner yet: their own symbol with the closed badge (`drawClosedBadge`: the lock on a disc). */
  readonly closed?: ReadonlySet<string>;
  /** 2026-12-25 — where each story of the focus begins whose sign is drawn nowhere else here (drawn only while it is `closed`). */
  readonly startSigns?: readonly { readonly id: string; readonly x: number; readonly y: number; readonly colour: Rgb }[];
  /** Round 5: the chosen tower's foundation, its dependants and the helpers walking to it (null: no tower chosen). */
  readonly chain: ChainMark | null;
  /** The men at the selected region's centre (no tower, story or path chosen). */
  readonly muster?: MusterMark | null;
  /** Round 5: the terrain of effort is drawn in the ground. */
  readonly relief: boolean;
  /**
   * Round 5: what is under the pointer — hovered (a one-line hint), clicked with the mouse, or tapped with a finger (the first tap
   * hints, the second acts; the view decides). `box`: where it stands, in CSS px of the stage; null target: nothing / left.
   */
  readonly onPoint?: (target: RgTarget | null, box: ScreenBox | null, how: 'hover' | 'click' | 'touch') => void;
  /** Feedback 2026-12-19 (point 5): the tapped thing's place on the stage as the 3D map moves (the touch tooltip is pinned to it). */
  readonly onPin?: (x: number, y: number, on: boolean) => void;
  /** 2026-12-19 (map round 3) — the hubs shown at this level (empty unless the world names a hub or a look). */
  readonly hubs?: readonly HubMark[];
  /** 2026-12-19 — the chosen lab's docking lines (world points: its spot → each tower it needs or uses); only while it is chosen. */
  readonly docks?: readonly { readonly a: readonly [number, number]; readonly b: readonly [number, number]; readonly need: boolean }[];
  /** 2026-12-19 (map round 4, §5) — whose a tower's field is: held · contested (needs revision) · lost (was mine) · new; absent: the classic state. */
  readonly owner?: (id: string) => 'held' | 'contested' | 'lost' | 'new';
  /*
    2026-12-24 (order "information above the thing", §3/§5/§6) — set by MapView, drawn by both pictures:
  */
  /** The paths that answer a tap now: only those directly connected with the chosen tower (lane section ids, route ids). Absent or empty: no path is a target — the tap goes to the ground. */
  readonly pathPick?: ReadonlySet<string>;
  /** The path whose box is open (a lane section id or a route id): keeps its material, wider, with a light edge. */
  readonly chosenPath?: string | null;
  /** What the open box is about, marked on the ground (map units): a ring around it. */
  readonly mark?: { readonly x: number; readonly y: number; readonly r: number } | null;
  /** Regions whose foundations are still missing (drawn paler; name, question and entry stay). */
  readonly pale?: ReadonlySet<string>;
  /** The thing of the next step (glows and carries the arrow, also when its box is closed): a map point (map units). */
  readonly next?: { readonly x: number; readonly y: number } | null;
  /*
    2026-12-24 (GUARDIANS-ORDER §3/§4/§6) — the guardians of knowledge, set by MapView, drawn by both pictures (`map3d/m3Guardians.ts`).
    All optional; absent = nothing drawn (today's look).
  */
  /** One per tower not won, only inside a region (the host fills it only at a region of towers / the focused one). */
  readonly guardians?: readonly GuardianMark[];
  /** The members walk from their tower tops to a loose circle round (x, y), looking outwards, staggered within ~3 s. */
  readonly gather?: GuardianGather | null;
  /** A small warm light runs along the paths from tower `from` to each tower of `to` (~1.5 s). */
  readonly lightRun?: GuardianLightRun | null;
  /** He bows a little and goes; the tower sinks; small flowers come up on its land (while the entry stays). */
  readonly gaveWay?: readonly GuardianGaveWay[];
  /**
   * 2026-12-25 (the conquered look, `map3d/m3Banner.ts`) — per conquered tower how well it is held, on the guardians' scale
   * (`model/challenge.guardianTone`: 1 just won … 0.3 near its end): its banner's colour in both pictures. Absent (no learner's model):
   * from the scene (`heldOfPlace`).
   */
  readonly held?: ReadonlyMap<string, number>;
}

export type { GuardianGather, GuardianGaveWay, GuardianLightRun, GuardianMark, WalkerTalk } from '../map3d/m3Guardians';

/**
 * 2026-12-19 (map round 3) — A HUB ON THE MAP: concentric rings on a plaza; the inner ring is the progress ring (shares never touched ·
 * met · conquered, the badge's order), the core brightens with conquest. Its satellites are the buildings standing on its ring
 * (`RegionBuilding.hub`) and its intro (`intro`). Spokes to the region's towers only while it is focused.
 */
export interface HubMark {
  /** The region key, or WORLD_HUB (Start). */
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly ring: number;
  /** -1 the world's hub; else the region's level. A group hub is drawn larger. */
  readonly level: number;
  /** 2026-12-19 — the rank from the bottom (region of towers 0, the world 'world'): the plinth's outline and tiers (`hubShape.ts`). */
  readonly rank: HubRank;
  readonly group: boolean;
  readonly name: string;
  readonly shares: readonly [number, number, number];
  /** Conquered towers and all towers of the region (the hover line). */
  readonly done: number;
  readonly total: number;
  /** The intro's slot (world point) and id, if any. */
  readonly intro?: { readonly id: string; readonly x: number; readonly y: number };
  readonly dim: boolean;
  readonly pick: boolean;
  readonly focused: boolean;
  /**
   * 2026-12-19 (owner, evening) — how strongly the hub shows; every hub is shown at every level: 2 the hub of the selected region
   * (the world's hub when nothing is selected), 1 its sub-regions' and the regions above it, 0 every other one (quiet, never hidden).
   */
  readonly emph?: 0 | 1 | 2;
  /** World points of the region's towers (spokes; only while focused). */
  readonly spokes: readonly (readonly [number, number])[];
}

/** Round 5 — a thing on the map the pointer can be over. */
export type RgTarget =
  | { readonly kind: 'region'; readonly key: string }
  | { readonly kind: 'tower'; readonly id: string }
  | { readonly kind: 'building'; readonly id: string }
  | { readonly kind: 'route'; readonly id: string }
  | { readonly kind: 'connector'; readonly key: string }
  | { readonly kind: 'lane'; readonly id: string }
  | { readonly kind: 'start' }
  | { readonly kind: 'hub'; readonly key: string }
  /** Feedback 2026-12-19 (point 9): a story's walker on the 3D map (id: the story). */
  | { readonly kind: 'walker'; readonly id: string }
  /** 2026-12-24 (GUARDIANS-ORDER §5/§6): a guardian of knowledge (id: his tower) — during a challenge he asks next; else his tower. */
  | { readonly kind: 'guardian'; readonly id: string }
  | { readonly kind: 'ground'; readonly x: number; readonly y: number; readonly water?: true };

/** The same thing (a hint stays while the pointer stays on it). */
export const sameTarget = (a: RgTarget | null, b: RgTarget | null): boolean => {
  if (a === null || b === null) return a === b;
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'region': return a.key === (b as typeof a).key;
    case 'connector': return a.key === (b as typeof a).key;
    case 'hub': return a.key === (b as typeof a).key;
    case 'start': return true;
    case 'ground': return false;
    default: return a.id === (b as { readonly id: string }).id;
  }
};

/**
 * A layer symbol shown at this level (`pick`: tappable here; `low3d`: a laboratory upright, level 2 in its own region only). A
 * laboratory carries nothing more: `labMark.ts` draws it from its stage (2026-12-23, ledger L1 — no state, no defenders).
 */
export type RegionBuilding = AnchorSpot & {
  readonly name: string; readonly dim: boolean; readonly pick: boolean; readonly low3d: boolean;
  /** Round 5: a route's start flag in the route's colour. */
  readonly colour?: Rgb;
};

/** Round 5 — a chosen tower's foundation on the map. */
/** One of the men: his home tower, how far it is, his way (world points, home first); `near`: needed directly. */
export interface Helper { readonly id: string; readonly state: HelperState; readonly path: readonly number[]; readonly near: boolean }
/**
 * Owner 2026-12-20 — A SELECTED REGION (or a group of regions): a man from every tower in it that is not conquered yet comes to its
 * centre, from centre to centre, and they build the wall there (`m3Wall.ts`). `near`: his tower stands in this very region.
 */
export interface MusterMark {
  readonly key: string; readonly at: readonly [number, number]; readonly ring: number; readonly helpers: readonly Helper[]; readonly per: number;
  /**
   * 2026-12-25 (the owner: "when I'm only focused on a part because I'm going through it, the persons aren't traveling to this tower or
   * to the center") — the tower looked at closely while nothing is chosen: the men of its foundation come to
   * it as to a chosen tower, without its box and without its foundation drawn. `key` is then the tower's id; `ring` is unused.
   */
  readonly tower?: string;
}

export interface ChainMark {
  readonly tower: string;
  readonly at: readonly [number, number];
  /** Prerequisite links (world points): within the foundation and to the tower (`up` false), to its dependants (`up` true). */
  readonly links: readonly { readonly a: readonly [number, number]; readonly b: readonly [number, number]; readonly up: boolean; readonly near: boolean; readonly way: boolean }[];
  /** The whole way is drawn on these links (from what is conquered, or from Start, up to the tower) — when no road leads there. */
  readonly wayOnGround: boolean;
  /** The figures walking to it: their state and their way (world points, from their tower to the chosen one). */
  readonly helpers: readonly Helper[];
  /** How many towers one figure stands for (1 unless the foundation is very large). */
  readonly per: number;
  /** Counts per state (all towers below). */
  readonly counts: { readonly full: number; readonly half: number; readonly hollow: number };
}

/** Round 4 — tower height factors: flat stubs at the island, medium in a focused region, full (classic) in a region of towers. */
export const FLAT = 0.06;
export const MEDIUM = 0.42;
export const FULL = 1;
/** Badges count up (ms); a region whose conquered share rose pulses once (ms). */
export const COUNT_MS = 600;
export const PULSE_MS = 700;
export const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** What a tower is for the chosen layer item. */
export type StopRole = 'required' | 'refreshed' | 'taught' | 'story' | 'need' | 'use';

export interface RouteMark {
  readonly id: string;
  readonly kind: 'story' | 'lesson';
  readonly colour: Rgb;
  /** 2026-12-19: the colour is a role's (dark value) — the renderer takes its light variant on light land; absent: the story's own colour. */
  readonly role?: boolean;
  /** World points: from where it starts (a harbour, gate or building) through its towers in order. */
  readonly points: readonly number[];
  /** Per segment its slot among the routes sharing it (0, ±1, …) — drawn side by side like metro lines. */
  readonly offsets: readonly number[];
  readonly strong: boolean;
  /** Checkpoints of a story (between two stations). */
  readonly checkpoints: readonly { readonly x: number; readonly y: number }[];
  /** Round 5: a small flag at its start (no symbol of its own is drawn there at this level) — never an unexplained line. */
  readonly sign?: boolean;
  /** Owner 2026-12-20: the learner still lacks required towers of this story (`rgLayers.storyWaits`) — its man sits and waits. */
  readonly waits?: { readonly done: number; readonly total: number };
  /** 2026-12-25 — a story on the stories' net (`rgView.routeNet`): the net and the stretches it runs on (its calm line is drawn from `RegionLayer.routeStrands`). */
  readonly net?: RouteNet;
  readonly segs?: readonly number[];
  /** 2026-12-24 — the letters of the story's badge over its man (m3Walkers.markOf): who he is, among many. GUARDIANS-ORDER §7: no longer drawn. */
  readonly mark?: string;
  /**
   * 2026-12-24 (GUARDIANS-ORDER §7) — her sign over her head: a speech bubble (one can talk to her now; every level) or a small lock (not
   * yet; only inside the story's region or when one is close). Absent: no sign.
   */
  readonly talk?: WalkerTalk;
  /** The story's region (the lock shows inside it); absent: the smallest region holding all its towers (`m3Guardians.storyRegion`). */
  readonly region?: string | null;
}

/** Round 5 — where routes are on the screen (hover, taps): their start flags and their segments. */
export interface RouteHits {
  readonly count: number;
  readonly signs: readonly { readonly id: string; readonly box: ScreenBox }[];
  readonly lines: readonly { readonly id: string; readonly segs: readonly (readonly [number, number, number, number])[] }[];
}

export interface StopMark {
  readonly x: number;
  readonly y: number;
  /** A number (the part of a story, the step of a path, the item of a lesson) — or a role mark. */
  readonly mark?: string;
  readonly role?: StopRole;
  /** A required / needed tower the learner has not conquered yet. */
  readonly missing?: boolean;
  readonly colour: Rgb;
}

/** The warning colour of missing prerequisites (opaque). */
export const WARN: Rgb = [196, 62, 48];
/** Round 5: "ready to attack" — a bright dot on a tower's top, in the badge. */
export const READY: Rgb = [255, 196, 0];

/* Ink and halo that read on this land (at night the land is dark even in the light theme). */
const lumOf = (c: Rgb): number => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const LIGHT_INK: Rgb = [244, 239, 228];
const DARK_INK: Rgb = [26, 24, 21];
export const inkOn = (pal: Pick<MapPalette, 'land'>): Rgb => (lumOf(pal.land) < 0.4 ? LIGHT_INK : DARK_INK);
export const haloOn = (pal: Pick<MapPalette, 'land'>): Rgb => (lumOf(pal.land) < 0.4 ? mix(pal.land, DARK_INK, 0.6) : mix(pal.land, [255, 255, 255], 0.6));

/* -- Level of detail ----------------------------------------------------------------------------------------------------------- */

/** A region name is shown from NAME_FROM px (its radius on the screen) until its parts reach NAME_FROM (or, deepest, NAME_UNTIL). */
export const NAME_FROM = 60;
export const NAME_UNTIL = 1400;
export const NAME_TOP = 0;

/** How visible a region's name is at zoom `s` (0: not shown, 1: full) — continuous, so nothing jumps. */
export function nameShown(a: Pick<RegionArea, 'radius' | 'kidRadius' | 'leaf'> & { readonly parent?: string | null }, s: number): number {
  const px = a.radius * s, kid = a.kidRadius * s;
  /* A top region is named from NAME_TOP px: the whole island on a phone shows every top region's name (planNames drops collisions). */
  const from = a.parent === null ? NAME_TOP : NAME_FROM;
  const grow = clamp01((px - from) / 40);
  const hand = a.leaf ? clamp01((NAME_UNTIL - px) / 400) : clamp01((NAME_FROM - kid) / 25);
  return Math.min(grow, hand);
}

/** How visible a border between parts of a region of radius `parentR` is (top-level borders: always). */
export const borderShown = (depth: number, parentR: number, s: number): number => (depth === 0 ? 1 : clamp01((parentR * s - 90) / 160));

/** 2026-12-24 (guardians order §6, the mood: calm colours): the share of a region colour's saturation the 2D ground keeps. */
export const TINT_CALM_2D = 0.82;
/** The colour of a deepest region's tint (opaque, mixed with the land; the hue a little calmer, its lightness kept). */
export function tintOf(a: Pick<RegionArea, 'hue' | 'strength' | 'dim'>, pal: Pick<MapPalette, 'land' | 'surface' | 'ink'>): Rgb {
  const y = 0.299 * a.hue[0] + 0.587 * a.hue[1] + 0.114 * a.hue[2];
  const calm: Rgb = [y + (a.hue[0] - y) * TINT_CALM_2D, y + (a.hue[1] - y) * TINT_CALM_2D, y + (a.hue[2] - y) * TINT_CALM_2D];
  const base = mix(pal.land, calm, a.dim ? a.strength * 0.3 : a.strength);
  return a.dim ? mix(base, mix(pal.surface, pal.ink, 0.12), 0.2) : base;
}

/** A key of every tint: a new one re-rasters the ground (2026-12-24: the pale regions too). */
export const tintKey = (layer: RegionLayer): string => layer.areas.filter((a) => a.leaf).map((a) => `${a.key}:${a.hue.join(',')}:${a.strength.toFixed(2)}${paleOf(layer, a.key) ? ':p' : ''}`).join('|');

/** 2026-12-24 (order §6): does a region (or a region above it) still miss its foundations — drawn paler, still named and enterable. */
export function paleOf(layer: Pick<RegionLayer, 'areas' | 'pale'>, key: string): boolean {
  const pale = layer.pale;
  if (pale === undefined || pale.size === 0) return false;
  for (let k: string | null | undefined = key, g = 0; k != null && g < 16; g += 1) { if (pale.has(k)) return true; k = layer.areas.find((a) => a.key === k)?.parent; }
  return false;
}

/** 2026-12-24 (order §5): the look of paths and borders on this 2D land (light land: the light look). */
export const pathLookOn = (pal: Pick<MapPalette, 'land'>): PathLook => pathLook2d(pal.land, !lightLand(pal));

/* -- Labels -------------------------------------------------------------------------------------------------------------------- */

export type ScreenBox = readonly [number, number, number, number];
const meetsBox = (a: ScreenBox, b: ScreenBox): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Which tower names one screen shows: by priority (chosen 0, next 1, fading 2, rest 3), then nearest the middle of the screen;
 * never overlapping another kept name or a blocked box (a region name, a building); at most `budget`.
 */
export function towerNameSet(cands: readonly { readonly id: string; readonly box: ScreenBox }[], prio: ReadonlyMap<string, number>, budget: number, blocked: readonly ScreenBox[], mid: readonly [number, number]): Set<string> {
  const out = new Set<string>();
  const kept: ScreenBox[] = [];
  const dist = (b: ScreenBox) => Math.hypot((b[0] + b[2]) / 2 - mid[0], (b[1] + b[3]) / 2 - mid[1]);
  const order = [...cands].sort((x, y) => (prio.get(x.id) ?? 3) - (prio.get(y.id) ?? 3) || dist(x.box) - dist(y.box) || (x.id < y.id ? -1 : 1));
  for (const c of order) {
    if (out.size >= budget) break;
    if (blocked.some((b) => meetsBox(b, c.box)) || kept.some((b) => meetsBox(b, c.box))) continue;
    kept.push(c.box);
    out.add(c.id);
  }
  return out;
}

export interface PlannedName {
  readonly key: string; readonly x: number; readonly y: number; readonly lines: readonly string[]; readonly sub: string; readonly show: number; readonly on: boolean; readonly dim: boolean;
  /** The name and its badge together (what nothing else may meet). */
  readonly box: ScreenBox;
  /** Round 4: the badge under the name (null: none or dropped), where it stands, and whether it is the compact form. */
  readonly badge: RegionBadge | null;
  readonly badgeBox: ScreenBox | null;
  readonly compact: boolean;
  readonly hue: Rgb;
}

const NAME_PX = 13;
const SUB_PX = 11;
/**
 * The badge, sized to its content (never to the territory): a three-part bar of BADGE_BAR_W px (conquered · begun · not
 * discovered — the three shares), and one row: the conquered share and the situation symbols that apply. Compact: the bar and the
 * conquered share only.
 */
export const BADGE_BAR_W = 72;
const BADGE_BAR = 6;
const BADGE_ROW = 13;
export const BADGE_H = BADGE_BAR + 3 + BADGE_ROW;
const BADGE_FONT = `600 ${SUB_PX - 1}px system-ui, sans-serif`;
/** One symbol of the row: its icon (12 px) and its number, 5 px apart from the next. */
type BadgeItem = { readonly kind: string; readonly text: string; readonly warn: boolean };

function badgeItems(b: RegionBadge, s: readonly [number, number, number], pct: (n: number) => string, compact: boolean): BadgeItem[] {
  const items: BadgeItem[] = [{ kind: 'done', text: pct(Math.round(s[2])), warn: false }];
  if (compact) return items;
  if (b.ready > 0) items.push({ kind: 'ready', text: String(b.ready), warn: false });
  if (b.fading > 0) items.push({ kind: 'fading', text: String(b.fading), warn: false });
  if (b.labsOpen + b.labsClosed > 0) items.push({ kind: 'lab', text: String(b.labsOpen + b.labsClosed), warn: b.labsClosed > 0 });
  if (b.routes > 0) items.push({ kind: 'route', text: String(b.routes), warn: false });
  if (b.stage !== null) items.push({ kind: 'stage', text: pct(b.stage), warn: false });
  return items;
}
const itemW = (ctx: Pick<CanvasRenderingContext2D, 'measureText'>, it: BadgeItem): number => 12 + ctx.measureText(it.text).width + 5;
/** The badge's width: the bar or the row, whichever is wider. */
export function badgeWidth(ctx: Pick<CanvasRenderingContext2D, 'measureText' | 'font'>, b: RegionBadge, pct: (n: number) => string, compact: boolean): number {
  ctx.font = BADGE_FONT;
  return Math.max(BADGE_BAR_W, badgeItems(b, b.shares, pct, compact).reduce((sum, it) => sum + itemW(ctx, it), 0));
}

/** Where a forced name may stand, nearest its anchor first (steps of about half its width and height). */
const FORCED_TRIES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let kx = -2; kx <= 2; kx += 1) for (let ky = -3; ky <= 3; ky += 1) out.push([kx, ky]);
  return out.sort((a, b) => Math.hypot(a[0] * 1.4, a[1]) - Math.hypot(b[0] * 1.4, b[1]) || a[1] - b[1] || a[0] - b[0]);
})();

/** The connector's half length (px) — the same in `drawMarks`. */
const CONN_L = 15;
/** Round 5: a connector's width (px) by how many prerequisites cross: soft and thick, 4–16 px. */
export const connWidth = (weight: number): number => Math.min(16, 4 + 2.2 * Math.sqrt(Math.max(0, weight)));
/**
 * What names and badges keep clear of: the layer symbols, the connectors' bars and arrows, Start's house (screen boxes). The same
 * boxes the check uses.
 */
export function nameObstacles(v: View, layer: RegionLayer): ScreenBox[] {
  const out: ScreenBox[] = [];
  for (const b of layer.buildings) { const [x, y] = toScr(v, b.x, b.y, 0); out.push([x - 12, y - 14, x + 12, y + 12]); }
  for (const c of layer.connectors) { const [x, y] = toScr(v, c.x, c.y, 0); const r = CONN_L + 4 + connWidth(c.weight) / 2 + 2; out.push([x - r, y - r, x + r, y + r]); }
  if (layer.start !== null) { const [x, y] = toScr(v, layer.start[0], layer.start[1], 0); out.push([x - 18, y - 30, x + 18, y + 10]); }
  return out;
}

/**
 * The region names of this focus level: a forced name (top regions at the island, the sub-regions of the focused region) with its
 * badge is placed nearest its anchor where it meets no other name, badge, symbol, connector or Start; if the full badge fits
 * nowhere, the compact one (bar + conquered share); then the name alone (the badge's card stays reachable from the region panel).
 * Other names (neighbouring top regions) only where there is room.
 */
export function planNames(ctx: Pick<CanvasRenderingContext2D, 'measureText' | 'font'>, v: View, layer: RegionLayer, w: number, h: number, pct: (n: number) => string = String): PlannedName[] {
  const cand: { a: RegionArea; show: number; x: number; y: number }[] = [];
  for (const a of layer.areas) {
    const show = a.force ? 1 : layer.level > 0 && a.parent === null ? Math.min(0.55, nameShown(a, v.s)) : 0;
    if (show <= 0.02) continue;
    const [x, y] = toScr(v, a.at[0], a.at[1], 0);
    if (x < -200 || y < -100 || x > w + 200 || y > h + 100) continue;
    cand.push({ a, show, x, y });
  }
  cand.sort((p, q) => Number(q.a.force) - Number(p.a.force) || Number(q.a.on) - Number(p.a.on) || q.a.radius - p.a.radius || (p.a.key < q.a.key ? -1 : 1));
  const out: PlannedName[] = [];
  const kept: ScreenBox[] = [...nameObstacles(v, layer)];
  for (const c of cand) {
    ctx.font = `700 ${NAME_PX}px system-ui, sans-serif`;
    let textW = 0;
    for (const l of c.a.name) textW = Math.max(textW, ctx.measureText(l).width);
    ctx.font = `600 ${SUB_PX}px system-ui, sans-serif`;
    if (c.a.sub !== '') textW = Math.max(textW, ctx.measureText(c.a.sub).width);
    const textH = c.a.name.length * NAME_PX * 1.2 + (c.a.sub === '' ? 0 : SUB_PX * 1.25);
    const place = (bdg: RegionBadge | null, compact: boolean) => {
      const bw = bdg === null ? 0 : badgeWidth(ctx, bdg, pct, compact);
      const wd = Math.max(textW, bw);
      const hgt = textH + (bdg === null ? 0 : BADGE_H + 3);
      const tries = c.a.force ? FORCED_TRIES : [[0, 0] as const];
      for (const [kx, ky] of tries) {
        const x = Math.max(wd / 2 + 4, Math.min(w - wd / 2 - 4, c.x + kx * (wd * 0.55 + 4)));
        const y = Math.max(hgt / 2 + 4, Math.min(h - hgt / 2 - 4, c.y + ky * (hgt * 0.6 + 4)));
        if (!c.a.force && (Math.abs(x - c.x) > wd / 2 + 40 || Math.abs(y - c.y) > hgt / 2 + 40)) continue;
        const box: ScreenBox = [x - wd / 2 - 3, y - hgt / 2 - 2, x + wd / 2 + 3, y + hgt / 2 + 2];
        if (kept.some((b) => meetsBox(b, box))) continue;
        const by = y - hgt / 2 + textH + 3;
        return { x, y, box, badgeBox: bdg === null ? null : [x - bw / 2 - 2, by - 2, x + bw / 2 + 2, by + BADGE_H + 2] as ScreenBox };
      }
      return null;
    };
    const full = c.a.force ? c.a.badge : null;
    let badge = full, compact = false;
    let placed = place(badge, false);
    if (placed === null && full !== null) { compact = true; placed = place(full, true); }
    if (placed === null && full !== null) { badge = null; compact = false; placed = place(null, false); }
    if (placed === null) continue;
    kept.push(placed.box);
    out.push({ key: c.a.key, x: placed.x, y: placed.y, lines: c.a.name, sub: c.a.sub, show: c.show, on: c.a.on, dim: c.a.dim, box: placed.box, badge, badgeBox: placed.badgeBox, compact, hue: c.a.hue });
  }
  return out;
}

/* The badge's symbols (line art, opaque): conquered (full disc), fading (drop), lab (house, red when one is closed), route (flag),
   stage (star). */
function badgeSymbol(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, col: string, warn: boolean): void {
  const r = 4;
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.3;
  ctx.beginPath();
  switch (kind) {
    case 'done': ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); break;
    case 'ready': ctx.arc(x, y, r - 1, 0, Math.PI * 2); ctx.fillStyle = rgbCss(READY); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke(); break;
    case 'fading': ctx.moveTo(x, y - r - 1); ctx.quadraticCurveTo(x + r, y + 1, x, y + r); ctx.quadraticCurveTo(x - r, y + 1, x, y - r - 1); ctx.stroke(); break;
    case 'lab': ctx.moveTo(x - r, y + r); ctx.lineTo(x - r, y - 1); ctx.lineTo(x, y - r - 1); ctx.lineTo(x + r, y - 1); ctx.lineTo(x + r, y + r); ctx.closePath(); if (warn) { ctx.fillStyle = rgbCss(WARN); ctx.fill(); } else ctx.stroke(); break;
    case 'route': ctx.moveTo(x - r + 1, y + r); ctx.lineTo(x - r + 1, y - r); ctx.lineTo(x + r, y - r / 2); ctx.lineTo(x - r + 1, y); ctx.stroke(); break;
    default: for (let i = 0; i < 5; i += 1) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } ctx.closePath(); ctx.fill();
  }
}

/**
 * The names and, under a forced one, its badge. `shown(key, target)`: the shares as they stand now (they count up to the target
 * after a change); `pct(n)`: a share as text (localized by the view).
 */
export function drawNames(ctx: CanvasRenderingContext2D, names: readonly PlannedName[], pal: MapPalette, shown: (key: string, b: RegionBadge) => readonly [number, number, number] = (_k, b) => b.shares, pct: (n: number) => string = String): void {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  for (const n of names) {
    const ink = mix(pal.land, inkOn(pal), (n.dim ? 0.5 : 0.9) * Math.sqrt(n.show) + 0.1);
    const halo = rgbCss(haloOn(pal));
    const textH = n.lines.length * NAME_PX * 1.2 + (n.sub === '' ? 0 : SUB_PX * 1.25);
    const hgt = textH + (n.badge === null ? 0 : BADGE_H + 3);
    let y = n.y - hgt / 2 + NAME_PX * 0.6;
    ctx.font = `${n.on ? 800 : 700} ${NAME_PX}px system-ui, sans-serif`;
    for (const l of n.lines) {
      ctx.lineWidth = 3.5; ctx.strokeStyle = halo; ctx.strokeText(l, n.x, y);
      ctx.fillStyle = rgbCss(ink); ctx.fillText(l, n.x, y);
      y += NAME_PX * 1.2;
    }
    if (n.sub !== '') {
      ctx.font = `600 ${SUB_PX}px system-ui, sans-serif`;
      y += (SUB_PX * 1.25 - NAME_PX * 1.2) / 2;
      ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(n.sub, n.x, y);
      ctx.fillStyle = rgbCss(mix(pal.land, inkOn(pal), 0.7 * Math.sqrt(n.show) + 0.1)); ctx.fillText(n.sub, n.x, y);
    }
    const b = n.badge, bb = n.badgeBox;
    if (b === null || bb === null) continue;
    const s = shown(n.key, b);
    /* No card (it would hide the towers behind it): the bar with a thin halo — conquered in the region's colour, begun lighter,
       never touched in the land — centred under the name, then the row of symbols with haloed numbers. */
    const top = bb[1] + 2;
    const x0 = n.x - BADGE_BAR_W / 2;
    ctx.strokeStyle = halo; ctx.lineWidth = 3; ctx.strokeRect(x0, top, BADGE_BAR_W, BADGE_BAR);
    const w0 = (BADGE_BAR_W * s[2]) / 100, w1 = (BADGE_BAR_W * s[1]) / 100;
    ctx.fillStyle = rgbCss(mix(pal.land, inkOn(pal), 0.18)); ctx.fillRect(x0, top, BADGE_BAR_W, BADGE_BAR);
    /* 2026-12-19 (§4): knowledge is one hue — conquered in the knowledge colour, met dimmer (never the region's colour). */
    const know = roleOn('knowledge', pal);
    ctx.fillStyle = rgbCss(mix(pal.land, know, 0.45)); ctx.fillRect(x0 + w0, top, w1, BADGE_BAR);
    ctx.fillStyle = rgbCss(know); ctx.fillRect(x0, top, w0, BADGE_BAR);
    ctx.font = BADGE_FONT;
    const items = badgeItems(b, s, pct, n.compact);
    const rowW = items.reduce((sum, it) => sum + itemW(ctx, it), 0) - 5;
    const ry = top + BADGE_BAR + 3 + BADGE_ROW / 2;
    ctx.textAlign = 'left';
    const col = rgbCss(mix(pal.land, inkOn(pal), 0.85));
    let cx = n.x - rowW / 2 + 4;
    for (const it of items) {
      ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.beginPath(); ctx.arc(cx, ry, 5, 0, Math.PI * 2); ctx.stroke();
      badgeSymbol(ctx, it.kind, cx, ry, it.kind === 'done' ? rgbCss(know) : col, it.warn);
      ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(it.text, cx + 7, ry + 0.5);
      ctx.fillStyle = col; ctx.fillText(it.text, cx + 7, ry + 0.5);
      cx += itemW(ctx, it);
    }
    ctx.textAlign = 'center';
  }
}

/* -- Ground (raster) ------------------------------------------------------------------------------------------------------------- */

/** The tints of the deepest regions, clipped to the land (`land`: the island's discs), in world units. */
export function paintTints(g: CanvasRenderingContext2D, layer: RegionLayer, pal: MapPalette, land: readonly (readonly [number, number, number])[], calm: (c: Rgb) => Rgb): void {
  g.save();
  g.beginPath();
  for (const d of land) { g.moveTo(d[0] + d[2], d[1]); g.arc(d[0], d[1], d[2], 0, Math.PI * 2); }
  g.clip();
  for (const a of layer.areas) {
    if (!a.leaf || a.rings.length === 0) continue;
    const tint = tintOf({ hue: a.hue, strength: a.strength, dim: false }, pal);
    g.fillStyle = rgbCss(calm(paleOf(layer, a.key) ? mix(tint, pal.land, PALE_K) : tint));
    g.beginPath();
    for (const ring of a.rings) {
      for (let i = 0; i < ring.length; i += 2) { if (i === 0) g.moveTo(ring[0]!, ring[1]!); else g.lineTo(ring[i]!, ring[i + 1]!); }
      g.closePath();
    }
    g.fill();
  }
  g.restore();
}

/* -- Per frame, on the ground ---------------------------------------------------------------------------------------------------- */

const screenPath = (path: Path2D, v: View, pts: readonly number[]) => {
  for (let i = 0; i < pts.length; i += 2) { const [x, y] = toScr(v, pts[i]!, pts[i + 1]!, 0); if (i === 0) path.moveTo(x, y); else path.lineTo(x, y); }
};

/** Borders: top-level always, deeper ones fading in with their parent's size on the screen; the focused outline on top. */
export function drawBorders(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, parentR: readonly number[], boxes: readonly ScreenBox[], seen: ScreenBox, pal: MapPalette): number {
  const groups = new Map<string, { path: Path2D; width: number; colour: string }>();
  let n = 0;
  layer.edges.forEach((e, i) => {
    if (e.coast || e.a === '~start' || e.b === '~start') return;
    if (!meetsBox(boxes[i]!, seen)) return;
    const focusEdge = layer.focusEdges.has(i);
    const k = focusEdge ? 1 : borderShown(e.depth, parentR[i]!, v.s);
    if (k <= 0.02) return;
    const kq = Math.round(k * 4) / 4;
    const key = focusEdge ? 'focus' : e.depth === 0 ? 'top' : `sub:${kq}`;
    let gr = groups.get(key);
    if (gr === undefined) {
      /* 2026-12-24 (order §5): one continuous cool slate line on every ground — the top level stronger than sub-regions (which fade in
         with their parent's size); never brown, stone or orange; no decoration. Opaque like the rest of the map (mixed with the land). */
      const L = pathLookOn(pal);
      gr = focusEdge ? { path: new Path2D(), width: BORDER_PX.focus, colour: rgbCss(L.border) }
        : e.depth === 0 ? { path: new Path2D(), width: BORDER_PX.top, colour: rgbCss(onGround(L.border, pal.land, BORDER_A.top)) }
          : { path: new Path2D(), width: BORDER_PX.sub * (0.6 + 0.4 * kq), colour: rgbCss(onGround(L.borderSub, pal.land, BORDER_A.sub * (0.5 + 0.5 * kq))) };
      groups.set(key, gr);
    }
    screenPath(gr.path, v, e.points);
    n += 1;
  });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  for (const key of [...groups.keys()].sort((a, b) => (a === 'focus' ? 1 : b === 'focus' ? -1 : a === 'top' ? 1 : b === 'top' ? -1 : a < b ? -1 : 1))) {
    const gr = groups.get(key)!;
    ctx.strokeStyle = gr.colour; ctx.lineWidth = gr.width; ctx.stroke(gr.path);
  }
  return n;
}

/** Start's roads and the lens line (on the ground, under the pillars). */
export function drawRoads(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): void {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (layer.roads.length > 0) {
    /* 2026-12-24 (order §5): roads are paths of the two states — paved (Start's, a laboratory's open road), trodden (a laboratory's road
       from a tower not yet conquered, 2026-12-23 "overgrown"). */
    /* 2026-12-25: along the trails (`rgTrails.ts`), fading with their distance from the focus like the lanes (`layer.pathFade`). */
    const byFade = new Map<number, { readonly paved: Path2D; readonly trodden: Path2D }>();
    for (const r of layer.roads) {
      const fade = r.trail === undefined ? 1 : layer.pathFade?.[r.trail] ?? 1;
      if (fade <= 0) continue;
      let g = byFade.get(fade);
      if (g === undefined) { g = { paved: new Path2D(), trodden: new Path2D() }; byFade.set(fade, g); }
      screenPath(r.overgrown === true ? g.trodden : g.paved, v, r.points);
    }
    for (const [fade, g] of [...byFade].sort((a, b) => a[0] - b[0])) strokePaths(ctx, pal, g.trodden, g.paved, pathWeight(layer) * fade);
  }
}

/** 2026-12-24 (order §5): how strongly the paths lie — on the 2D land the group colours always show (PATH_ON_TINT); once something is chosen the rest steps back. */
export const pathWeight = (layer: Pick<RegionLayer, 'chain' | 'lanesShown' | 'routes'>): number =>
  layer.chain !== null || layer.lanesShown.size > 0 || layer.routes.some((r) => r.strong) ? Math.min(PATH_ON_TINT, 0.35) * 0.8 : PATH_ON_TINT * PATH_SOFT;

/**
 * 2026-12-24 (order §5) — THE TWO PATH MATERIALS in the 2D picture (screen paths; the same numbers as the 3D ribbons, `m3Own.pathLook`):
 * trodden earth, paved stone over its darker kerb; `chosen` (its box open): wider, with a light edge. Opaque: laid on the land with
 * `weight`. 2026-12-25 (the owner's photo): the trodden path is sand (`m3Own.pathLook2d`) with a FEATHERED edge — a wide faint
 * band, a narrower half-strong one, the core — no outline; the paved one keeps its firm kerb.
 */
/** 2026-12-25 — the trodden path's feathered edge: the outer band's and the inner band's share of the path's weight. */
export const TRAIL_FEATHER = [0.2, 0.55] as const;
/** 2026-12-25 — a 2D trunk (a strand several paths share) is this much wider, as in 3D (`m3FromRegions` TRUNK_K). */
export const TRUNK_2D = 1.2;
export function strokePaths(ctx: CanvasRenderingContext2D, pal: MapPalette, trodden: Path2D | null, paved: Path2D | null, weight: number, chosen = false, wide = 1): void {
  const L = pathLookOn(pal), k = (chosen ? PATH_PX.chosenK : 1) * wide, w = chosen ? 1 : weight;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (chosen) {
    ctx.strokeStyle = rgbCss(L.chosenEdge); ctx.lineWidth = PATH_PX.paved * k + 3;
    if (trodden !== null) ctx.stroke(trodden);
    if (paved !== null) ctx.stroke(paved);
  }
  /* 2026-12-24 (guardians order §6, the mood): paths belong to the ground — a faint wider underlay gives them a soft edge; 2026-12-25:
     the trodden one in two steps (feathered, like trodden grass at a footpath's sides). */
  if (!chosen) {
    if (trodden !== null) {
      ctx.strokeStyle = rgbCss(onGround(L.trodden, pal.land, w * TRAIL_FEATHER[0])); ctx.lineWidth = PATH_PX.trodden * k + 4.2; ctx.stroke(trodden);
      ctx.strokeStyle = rgbCss(onGround(L.trodden, pal.land, w * TRAIL_FEATHER[1])); ctx.lineWidth = PATH_PX.trodden * k + 1.8; ctx.stroke(trodden);
    }
    if (paved !== null) { ctx.strokeStyle = rgbCss(onGround(L.kerb, pal.land, w * 0.28)); ctx.lineWidth = PATH_PX.paved * k + 2 * PATH_PX.kerb + 2.4; ctx.stroke(paved); }
  }
  if (trodden !== null) { ctx.strokeStyle = rgbCss(onGround(L.trodden, pal.land, w)); ctx.lineWidth = PATH_PX.trodden * k; ctx.stroke(trodden); }
  if (paved !== null) {
    ctx.strokeStyle = rgbCss(onGround(L.kerb, pal.land, w)); ctx.lineWidth = PATH_PX.paved * k + 2 * PATH_PX.kerb; ctx.stroke(paved);
    ctx.strokeStyle = rgbCss(onGround(L.paved, pal.land, w)); ctx.lineWidth = PATH_PX.paved * k; ctx.stroke(paved);
  }
}

/**
 * 2026-12-24 (order §3, §7) — ON THE GROUND (both pictures alike; the 3D ground shader draws the same): the soft glow at the thing of
 * the next step (still — no frame is drawn for it) and a clear ring round the thing whose box is open (light, with a dark casing).
 * Call after the borders and paths, before the things standing on them.
 */
export function drawGroundMarks(ctx: CanvasRenderingContext2D, v: View, layer: Pick<RegionLayer, 'mark' | 'next'>, pal: MapPalette): void {
  const L = pathLookOn(pal);
  if (layer.next != null) {
    const [x, y] = toScr(v, layer.next.x, layer.next.y, 0), R = Math.max(14, GLOW_R * v.s);
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(${L.glow.map(Math.round).join(',')},0.6)`); g.addColorStop(0.55, `rgba(${L.glow.map(Math.round).join(',')},0.22)`); g.addColorStop(1, `rgba(${L.glow.map(Math.round).join(',')},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, R, R * Math.max(0.3, v.fore), 0, 0, Math.PI * 2); ctx.fill();
  }
  if (layer.mark != null) {
    const [x, y] = toScr(v, layer.mark.x, layer.mark.y, 0), R = Math.max(6, layer.mark.r * v.s), ry = R * Math.max(0.3, v.fore);
    ctx.setLineDash([]);
    ctx.strokeStyle = rgbCss(L.ringCasing); ctx.lineWidth = RING_PX + 3;
    ctx.beginPath(); ctx.ellipse(x, y, R, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = rgbCss(L.ring); ctx.lineWidth = RING_PX;
    ctx.beginPath(); ctx.ellipse(x, y, R, ry, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

/**
 * The routes of the layers, on the ground: quiet ones thin in their colour mixed with the land, the chosen one strong with a casing.
 * Routes sharing a stretch run side by side. Checkpoints of a strong story as small flags.
 */
export function drawRoutes(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): RouteHits {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let n = 0;
  const signs: { id: string; box: ScreenBox }[] = [];
  const lines: { id: string; segs: [number, number, number, number][] }[] = [];
  const order = [...layer.routes].sort((a, b) => Number(a.strong) - Number(b.strong));
  /* 2026-12-25: the calm stories from their net, every stretch once — fading round the focus, a shared trunk a little wider. */
  if (layer.routeStrands !== undefined) {
    const groups = new Map<string, { readonly path: Path2D; readonly fade: number; readonly wide: number }>();
    for (const st of layer.routeStrands) {
      const wide = st.ids.length > 1 ? TRUNK_2D : 1, key = `${st.fade}|${wide}`;
      let g = groups.get(key);
      if (g === undefined) { g = { path: new Path2D(), fade: st.fade, wide }; groups.set(key, g); }
      screenPath(g.path, v, st.points);
    }
    for (const g of [...groups.values()].sort((a, b) => a.fade - b.fade || a.wide - b.wide)) strokePaths(ctx, pal, g.path, null, pathWeight(layer) * g.fade, false, g.wide);
  }
  for (const rt0 of order) {
    const rt = rt0.role === true ? { ...rt0, colour: darkOn(rt0.colour, pal) } : rt0;
    if (rt.points.length < 4) continue;
    const gap = rt.strong ? 5 : 3;
    const segs: [number, number, number, number][] = [];
    for (let i = 2; i < rt.points.length; i += 2) {
      const [ax, ay] = toScr(v, rt.points[i - 2]!, rt.points[i - 1]!, 0);
      const [bx, by] = toScr(v, rt.points[i]!, rt.points[i + 1]!, 0);
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const off = (rt.offsets[i / 2 - 1] ?? 0) * gap;
      const nx = (-(by - ay) / len) * off, ny = ((bx - ax) / len) * off;
      segs.push([ax + nx, ay + ny, bx + nx, by + ny]);
    }
    const path = new Path2D();
    segs.forEach(([ax, ay, bx, by], i) => { if (i === 0 || Math.hypot(ax - segs[i - 1]![2], ay - segs[i - 1]![3]) > 0.5) path.moveTo(ax, ay); else path.lineTo(ax, ay); path.lineTo(bx, by); });
    lines.push({ id: rt.id, segs });
    ctx.setLineDash([]);
    const chosen = layer.chosenPath != null && layer.chosenPath === rt.id;
    if (rt.strong) {
      ctx.strokeStyle = rgbCss(chosen ? pathLookOn(pal).chosenEdge : haloOn(pal)); ctx.lineWidth = chosen ? 10 : 7.5; ctx.stroke(path);
      ctx.strokeStyle = rgbCss(rt.colour); ctx.lineWidth = chosen ? 5.5 : 4; ctx.stroke(path);
    } else if (chosen || layer.routeStrands === undefined || rt.net === undefined) {
      /* 2026-12-24 (order §5): a route not chosen is a path like every other — trodden earth (a story's way says nothing of what was walked). */
      strokePaths(ctx, pal, path, null, pathWeight(layer), chosen);
    }
    n += 1;
    if (rt.sign === true && segs.length > 0) {
      /* Round 5: its start flag (pole and pennant in its colour) — a route is never a line without a sign. */
      ctx.setLineDash([]);
      const [x, y] = [segs[0]![0], segs[0]![1]];
      ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 15); ctx.stroke();
      ctx.strokeStyle = rgbCss(inkOn(pal)); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 15); ctx.stroke();
      ctx.fillStyle = rgbCss(rt.colour); ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 15); ctx.lineTo(x + 10, y - 11.5); ctx.lineTo(x, y - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      const shut = layer.closed?.has(rt.id) === true;
      if (shut) drawClosedBadge(ctx, x + 18, y - 14, pal, false);
      signs.push({ id: rt.id, box: [x - 4, y - 18, x + (shut ? 27 : 13), y + 3] });
    }
    if (!rt.strong) continue;
    ctx.setLineDash([]);
    for (const cp of rt.checkpoints) {
      const [x, y] = toScr(v, cp.x, cp.y, 0);
      ctx.strokeStyle = rgbCss(inkOn(pal)); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 14); ctx.stroke();
      ctx.fillStyle = rgbCss(rt.colour);
      ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + 9, y - 11); ctx.lineTo(x, y - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  return { count: n, signs, lines };
}

/** Connectors at the shown level, buildings (not laboratories: `labMark.ts`), gates and harbours; returns where they stand on the screen (for taps, names). */
export function drawMarks(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, shownArea: ReadonlyMap<string, number>, pal: MapPalette, w: number, h: number, conns: { key: string; x: number; y: number; r: number }[] = []): { readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[] {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  /*
    Round 5 — A CONNECTOR: prerequisites crossing the border between two regions, as a SOFT THICK BAND across it (its width: how
    many), with a chevron inside pointing the way the knowledge flows (from the region needed to the region that needs it).
  */
  for (const c of layer.connectors) {
    const show = Math.max(shownArea.get(c.a) ?? 0, shownArea.get(c.b) ?? 0);
    if (show <= 0.05) continue;
    const [x, y] = toScr(v, c.x, c.y, 0);
    if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
    const [x2, y2] = toScr(v, c.x + Math.cos(c.angle), c.y + Math.sin(c.angle), 0);
    const an = Math.atan2(y2 - y, x2 - x), ux = Math.cos(an), uy = Math.sin(an);
    const L = CONN_L, wd = connWidth(c.weight);
    ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.1 + 0.12 * show)); ctx.lineWidth = wd + 2;
    ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke();
    ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.18 + 0.14 * show)); ctx.lineWidth = wd;
    ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke();
    const col = rgbCss(mix(pal.land, inkOn(pal), 0.45 + 0.3 * show));
    const chevron = (d: 1 | -1, off: number) => {
      const s = Math.min(wd * 0.42, 6), cx = x + ux * off, cy = y + uy * off;
      ctx.beginPath(); ctx.moveTo(cx - ux * d * s - uy * s, cy - uy * d * s + ux * s); ctx.lineTo(cx + ux * d * s * 0.6, cy + uy * d * s * 0.6); ctx.lineTo(cx - ux * d * s + uy * s, cy - uy * d * s - ux * s); ctx.stroke();
    };
    ctx.strokeStyle = col; ctx.lineWidth = 1.6;
    if (c.dir !== 0) { chevron(c.dir, -L * 0.35); chevron(c.dir, L * 0.35); } else { chevron(1, L * 0.4); chevron(-1, -L * 0.4); }
    conns.push({ key: c.key, x, y, r: L + 3 });
  }
  const out: { id: string; box: ScreenBox; pick: boolean }[] = [];
  const closed = layer.closed;
  /* Levels 1–2 otherwise: a FLAT symbol lying on the ground — a disc with the icon (flag = start of an
     episode, board = start of a lesson). Nothing stands up, nothing hides a tower. */
  const R = 8.5, ry = (R + 1.5) * Math.max(0.55, v.fore);
  const ground = (b: Pick<RegionBuilding, 'kind' | 'dim' | 'colour'>, x: number, y: number): void => {
    const ink = rgbCss(b.dim ? mix(pal.land, inkOn(pal), 0.45) : inkOn(pal));
    const fill = rgbCss(b.dim ? mix(pal.land, pal.surface, 0.4) : pal.surface);
    ctx.lineWidth = 1.4; ctx.strokeStyle = ink; ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(x, y, R + 1.5, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
    const q = 4.2, cy = y;
    ctx.beginPath(); ctx.lineWidth = 1.5;
    if (b.kind === 'lesson') {
      ctx.rect(x - q, cy - q * 0.8, 2 * q, q * 1.3); ctx.moveTo(x - q * 0.5, cy + q * 0.5); ctx.lineTo(x - q * 0.8, cy + q); ctx.moveTo(x + q * 0.5, cy + q * 0.5); ctx.lineTo(x + q * 0.8, cy + q); ctx.stroke();
    } else {
      ctx.moveTo(x - q * 0.6, cy + q); ctx.lineTo(x - q * 0.6, cy - q); ctx.lineTo(x + q, cy - q * 0.5); ctx.lineTo(x - q * 0.6, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - q * 0.6, cy - q); ctx.lineTo(x + q, cy - q * 0.5); ctx.lineTo(x - q * 0.6, cy); ctx.closePath();
      ctx.fillStyle = rgbCss(b.dim ? mix(pal.land, inkOn(pal), 0.35) : b.colour ?? pal.lit); ctx.fill();
    }
  };
  for (const b of layer.buildings) {
    /* A laboratory is `labMark.ts`'s, drawn from its stage alone (2026-12-23, ledger L1; `WorldPillars` hands this layer without them). */
    if (b.kind === 'lab') continue;
    const [x, y] = toScr(v, b.x, b.y, 0);
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    const lock = closed?.has(b.id) === true;
    /* 2026-12-19: a thing standing at a hub is a satellite on its ring (its shape says its kind). */
    if (b.hub !== undefined) {
      out.push({ id: b.id, box: drawSatellite(ctx, b, x, y, pal), pick: b.pick });
      if (lock) drawClosedBadge(ctx, x + SATELLITE_S + 4, y - SATELLITE_S - 4, pal, b.dim);
      continue;
    }
    ground(b, x, y);
    if (lock) drawClosedBadge(ctx, x + R + 4, y - ry - 5, pal, b.dim);
    out.push({ id: b.id, box: [x - R - 3, y - R - 3, x + R + 3, y + R + 3], pick: b.pick });
  }
  /* 2026-12-25 (owner) — a closed story whose sign stands nowhere else here: its flag with the lock where it begins (a tap opens its box). */
  for (const sg of layer.startSigns ?? []) {
    if (closed?.has(sg.id) !== true) continue;
    const [x, y] = toScr(v, sg.x, sg.y, 0);
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    ground({ kind: 'story', dim: false, colour: sg.colour }, x, y);
    drawClosedBadge(ctx, x + R + 4, y - ry - 5, pal, false);
    out.push({ id: sg.id, box: [x - R - 3, y - R - 3, x + R + 3, y + R + 3], pick: true });
  }
  return out;
}

/**
 * 2026-12-25 (owner: "a sign that it's closed") — a story or laboratory not open to the learner yet: the people's lock
 * (`rgGuardians.drawTalk`, the same sign as over a person who asks first) at the top right of its own symbol, centred at (x, y).
 */
export function drawClosedBadge(ctx: CanvasRenderingContext2D, x: number, y: number, pal: MapPalette, dim: boolean): void {
  drawLockBadge(ctx, x, y, inkOn(pal), pal.surface, dim ? 0.6 : 1);
}

/** The closed badge's radius on the screen (px, the same at every zoom: it reads wherever the symbol shows). */
export const BADGE_R = 8.5;

/** The badge itself (2D and 3D): a disc of the surface with an ink ring and a soft shadow, the lock inside. */
export function drawLockBadge(ctx: CanvasRenderingContext2D, x: number, y: number, ink: Rgb, surface: Rgb, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20,18,14,0.22)';
  ctx.beginPath(); ctx.arc(x + 0.6, y + 1.2, BADGE_R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgbCss(surface); ctx.strokeStyle = rgbCss(ink); ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(x, y, BADGE_R, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = alpha * 0.75; ctx.stroke();
  ctx.restore();
  drawTalk(ctx, x, y - 0.6, 'lock', ink, surface, alpha);
}

/** Round 4 — a region whose conquered share just rose: its outline in its colour, widening and fading into the land once. */
export function drawPulse(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pulses: ReadonlyMap<string, number>, now: number, pal: MapPalette): void {
  const parent = new Map(layer.areas.map((a) => [a.key, a.parent] as const));
  const inside = (key: string, top: string): boolean => { let k: string | null | undefined = key; for (let g = 0; g < 12 && k != null; g += 1) { if (k === top) return true; k = parent.get(k); } return false; };
  ctx.lineJoin = 'round'; ctx.setLineDash([]);
  for (const [top, t0] of pulses) {
    const q = clamp01((now - t0) / PULSE_MS);
    const hue = layer.areas.find((a) => a.key === top)?.hue;
    if (hue === undefined) continue;
    const path = new Path2D();
    for (const a of layer.areas) if (a.leaf && inside(a.key, top)) for (const ring of a.rings) { screenPath(path, v, ring); path.closePath(); }
    /* 2026-12-24 (the mood: light small, no flashes): a fine line that fades (was 7 px shrinking to 2). */
    ctx.strokeStyle = rgbCss(mix(hue, pal.land, q)); ctx.lineWidth = 1.5 + 2 * (1 - q); ctx.stroke(path);
  }
}

/** Badges beside the towers of the chosen item (over the pillars): numbers, or the role of each tower; returns their boxes. */
export function drawStops(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): ScreenBox[] {
  const out: ScreenBox[] = [];
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.setLineDash([]);
  const ink = rgbCss(inkOn(pal)), halo = rgbCss(haloOn(pal));
  for (const st of layer.stops) {
    const [x0, y0] = toScr(v, st.x, st.y, 0);
    const x = x0 + 14, y = y0 + 8, R = 7;
    ctx.lineWidth = 1.6;
    if (st.mark !== undefined) {
      ctx.fillStyle = rgbCss(st.missing === true ? WARN : pal.lit); ctx.strokeStyle = halo;
      ctx.beginPath(); ctx.arc(x, y, R + 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgbCss(st.missing === true ? [255, 255, 255] : DARK_INK); ctx.fillText(st.mark, x, y + 0.5);
    } else {
      const col = rgbCss(st.missing === true ? WARN : st.colour);
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.fillStyle = col;
      switch (st.role) {
        case 'required': ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, y, R - 1, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); break;
        case 'taught': ctx.beginPath(); ctx.arc(x, y, R - 1, 0, Math.PI * 2); ctx.fill(); break;
        case 'refreshed': ctx.beginPath(); ctx.arc(x, y, R - 1, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - R + 1); ctx.arc(x, y, R - 1, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); break;
        case 'story': ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, R - 3, 0, Math.PI * 2); ctx.stroke(); break;
        case 'need': ctx.lineWidth = 2.4; ctx.strokeRect(x - R + 1.5, y - R + 1.5, 2 * R - 3, 2 * R - 3); break;
        default: ctx.beginPath(); ctx.moveTo(x, y - R + 1); ctx.lineTo(x + R - 1, y); ctx.lineTo(x, y + R - 1); ctx.lineTo(x - R + 1, y); ctx.closePath(); ctx.stroke();
      }
      ctx.strokeStyle = ink; ctx.lineWidth = 1;
    }
    out.push([x - R - 2, y - R - 2, x + R + 2, y + R + 2]);
  }
  return out;
}

/** Where `drawStops` will put its badges (tower names keep clear of them). */
export const stopBoxes = (v: View, layer: RegionLayer): ScreenBox[] => layer.stops.map((st) => { const [x0, y0] = toScr(v, st.x, st.y, 0); return [x0 + 5, y0 - 1, x0 + 23, y0 + 17] as const; });

/* -- Round 5: figures, the foundation of a chosen tower, the terrain of effort ------------------------------------------------- */

/**
 * THE FIGURE of a helper (a tower sending help to a chosen tower): a small pawn — full (conquered), half (begun) or hollow
 * (untouched) — in `colour`.
 */
export function drawFigure(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, state: HelperState, colour: Rgb, pal: Pick<MapPalette, 'land' | 'surface'>, alpha = 1): void {
  const ink = rgbCss(mix(inkOn(pal), pal.land, 1 - alpha)), fill = rgbCss(mix(colour, pal.land, 1 - alpha)), empty = rgbCss(mix(pal.surface, pal.land, 1 - alpha));
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x - size * 0.62, y);
    ctx.quadraticCurveTo(x - size * 0.5, y - size * 0.85, x, y - size * 0.9);
    ctx.quadraticCurveTo(x + size * 0.5, y - size * 0.85, x + size * 0.62, y);
    ctx.closePath();
    ctx.moveTo(x + size * 0.42, y - size * 1.25);
    ctx.arc(x, y - size * 1.25, size * 0.42, 0, Math.PI * 2);
  };
  ctx.setLineDash([]);
  body(); ctx.fillStyle = state === 'full' ? fill : empty; ctx.fill();
  if (state === 'half') { ctx.save(); ctx.beginPath(); ctx.rect(x - size, y - size * 2, size, size * 2.2); ctx.clip(); body(); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); }
  body(); ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
}

/** The foundation of the chosen tower on the ground: its prerequisite links (direct ones stronger) and those to its dependants. */
export function drawChain(ctx: CanvasRenderingContext2D, v: View, chain: ChainMark, pal: MapPalette): number {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const down = new Path2D(), near = new Path2D(), up = new Path2D();
  for (const l of chain.links) {
    const [ax, ay] = toScr(v, l.a[0], l.a[1], 0), [bx, by] = toScr(v, l.b[0], l.b[1], 0);
    const p = l.up ? up : l.near ? near : down;
    p.moveTo(ax, ay); p.lineTo(bx, by);
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.32)); ctx.lineWidth = 1.3; ctx.stroke(down);
  ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = 4; ctx.stroke(near);
  ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.6)); ctx.lineWidth = 2; ctx.stroke(near);
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = rgbCss(mix(pal.land, inkOn(pal), 0.45)); ctx.lineWidth = 1.4; ctx.stroke(up);
  ctx.setLineDash([]);
  if (chain.wayOnGround) {
    /* No road leads there: the whole way along the foundation — one clear line like the classic way (casing, then the light). */
    const way = new Path2D();
    for (const l of chain.links) { if (!l.way) continue; const [ax, ay] = toScr(v, l.a[0], l.a[1], 0), [bx, by] = toScr(v, l.b[0], l.b[1], 0); way.moveTo(ax, ay); way.lineTo(bx, by); }
    ctx.strokeStyle = rgbCss(pal.casing); ctx.lineWidth = 6; ctx.stroke(way);
    ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 3.2; ctx.stroke(way);
  }
  return chain.links.length;
}

/** Helpers: how long one walks (ms), the delay between two, the most any waits. */
export const HELPER_WALK_MS = 1100;
export const HELPER_STEP_MS = 28;
export const HELPER_WAIT_MAX = 700;

/** Where helper `i` of `n` stands when it has arrived: rings round the tower's foot (screen px), the front first. */
export function helperSlot(i: number, X: number, Yb: number, rx: number, ry: number): readonly [number, number] {
  let ring = 0, first = 0, R = rx + 8;
  for (;;) {
    const cap = Math.max(6, Math.floor((2 * Math.PI * R) / 11));
    if (i < first + cap) {
      const k = i - first;
      const a = Math.PI / 2 + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((2 * Math.PI) / cap);
      return [X + Math.cos(a) * R, Yb + Math.sin(a) * R * Math.max(0.35, ry / Math.max(1, rx))];
    }
    first += cap; ring += 1; R += 10;
    if (ring > 6) return [X, Yb];
  }
}

/**
 * The helpers walking (`t` ms after the tower was chosen; reduced motion: `t` = Infinity, they stand there) along their ways
 * to the foot of the chosen tower (`foot`: X, Yb, rx, ry on the screen). Returns whether any is still walking.
 * `figures` false (full graphics): the GPU walks the figures; here only the "×N" label.
 */
export function drawHelpers(ctx: CanvasRenderingContext2D, v: View, chain: ChainMark, t: number, foot: readonly [number, number, number, number], pal: MapPalette, figures = true): boolean {
  const [X, Yb, rx, ry] = foot;
  let walking = false;
  chain.helpers.forEach((hp, i) => {
    const slot = helperSlot(i, X, Yb, rx, ry);
    const u0 = (t - Math.min(HELPER_WAIT_MAX, i * HELPER_STEP_MS)) / HELPER_WALK_MS;
    if (u0 < 1) walking = true;
    if (u0 <= 0 || !figures) return;
    const u = ease(u0);
    let x = slot[0], y = slot[1];
    if (u < 1) {
      /* Along the way on the screen; its last point is the slot at the foot. */
      const pts: [number, number][] = [];
      for (let k = 0; k + 1 < hp.path.length; k += 2) pts.push(toScr(v, hp.path[k]!, hp.path[k + 1]!, 0));
      if (pts.length > 0) pts[pts.length - 1] = [slot[0], slot[1]];
      else pts.push([slot[0], slot[1]]);
      let len = 0;
      for (let k = 1; k < pts.length; k += 1) len += Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]);
      let go = u * len;
      [x, y] = pts[0]!;
      for (let k = 1; k < pts.length; k += 1) {
        const d = Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]);
        if (go <= d) { const q = d === 0 ? 1 : go / d; x = pts[k - 1]![0] + (pts[k]![0] - pts[k - 1]![0]) * q; y = pts[k - 1]![1] + (pts[k]![1] - pts[k - 1]![1]) * q; break; }
        go -= d; [x, y] = pts[k]!;
      }
    }
    drawFigure(ctx, x, y, 4.6, hp.state, pal.lit, pal);
  });
  if (chain.per > 1) {
    ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const txt = `×${chain.per}`;
    ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.strokeText(txt, X + rx + 12, Yb + ry + 10);
    ctx.fillStyle = rgbCss(inkOn(pal)); ctx.fillText(txt, X + rx + 12, Yb + ry + 10);
  }
  return walking;
}

/** The terrain's colours: shadow, light, high land (a hiking map's brown) and the contour lines. */
const HILL: Rgb = [140, 104, 62];
const CONTOURS: readonly number[] = [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84];

/**
 * THE TERRAIN OF EFFORT in the ground raster (world units, clipped to the land): the high land browner, the hills shaded from the
 * north-west, contour lines like a hiking map. `px`: world units per screen pixel of the raster (line widths).
 */
export function paintRelief(g: CanvasRenderingContext2D, grid: ReliefGrid, pal: MapPalette, land: readonly (readonly [number, number, number])[], px: number): void {
  if (typeof document === 'undefined') return;
  const { nx, ny } = grid;
  const shade = document.createElement('canvas');
  shade.width = nx; shade.height = ny;
  const sg = shade.getContext('2d');
  if (sg === null) return;
  const img = sg.createImageData(nx, ny);
  const dark = mix(pal.land, inkOn(pal), 0.85), light = mix(pal.land, [255, 255, 255], 0.85);
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i, o = k * 4;
      const hn = grid.h[k]!;
      const sh = shadeAt(grid, i, j);
      /* High land browner (alpha by height), then the shading over it — one pixel, composed here. */
      const ah = 0.2 * Math.pow(hn, 0.85);
      let r = HILL[0], gg = HILL[1], b = HILL[2], a = ah;
      const as = sh < 0 ? Math.min(0.3, -sh * 0.5) : Math.min(0.22, sh * 0.35);
      const sc = sh < 0 ? dark : light;
      const aOut = as + a * (1 - as);
      if (aOut > 0) { r = (sc[0] * as + r * a * (1 - as)) / aOut; gg = (sc[1] * as + gg * a * (1 - as)) / aOut; b = (sc[2] * as + b * a * (1 - as)) / aOut; a = aOut; }
      img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = Math.round(255 * Math.min(1, a));
    }
  }
  sg.putImageData(img, 0, 0);
  g.save();
  g.beginPath();
  for (const d of land) { g.moveTo(d[0] + d[2], d[1]); g.arc(d[0], d[1], d[2], 0, Math.PI * 2); }
  g.clip();
  g.imageSmoothingEnabled = true;
  g.drawImage(shade, grid.x0 - grid.cell / 2, grid.y0 - grid.cell / 2, nx * grid.cell, ny * grid.cell);
  const lines = contoursOf(grid, CONTOURS);
  lines.forEach((segs, k) => {
    if (segs.length === 0) return;
    g.beginPath();
    for (let q = 0; q < segs.length; q += 4) { g.moveTo(segs[q]!, segs[q + 1]!); g.lineTo(segs[q + 2]!, segs[q + 3]!); }
    g.strokeStyle = rgbCss(mix(pal.land, HILL, k % 3 === 2 ? 0.5 : 0.32));
    g.lineWidth = (k % 3 === 2 ? 1.3 : 0.8) * px;
    g.stroke();
  });
  g.restore();
}

/* -- 2026-12-19 (map round 3): hubs, satellites, docking lines, the colour roles on this light -------------------------------- */

/** Is this light a light one (land bright)? The roles then take their light variant (lightness inverted, hue kept). */
export const lightLand = (pal: Pick<MapPalette, 'land'>): boolean => lumOf(pal.land) >= 0.4;
/** A role's colour on this light. */
export const roleOn = (role: Role, pal: Pick<MapPalette, 'land'>): Rgb => roleColour(role, lightLand(pal) ? 'light' : 'dark');
/** A colour given in the dark variant (a role's), shown on this light. */
export const darkOn = (c: Rgb, pal: Pick<MapPalette, 'land'>): Rgb => (lightLand(pal) ? invertLightness(c) : c);

/**
 * The hubs: the satellites' ring, the plinth in its rank's shape (outline + concentric tiers, `hubShape.ts`), progress ring (conquered knowledge-bright, met dim, never touched structure), core brightening with
 * conquest, the intro as a small ring, spokes to the region's towers while focused. Returns where each tappable hub stands on screen.
 */
export function drawHubs(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette, w: number, h: number): { readonly key: string; readonly box: ScreenBox }[] {
  const out: { key: string; box: ScreenBox }[] = [];
  const know = roleOn('knowledge', pal), struct = roleOn('structure', pal), chain = roleOn('chain', pal);
  ctx.setLineDash([]); ctx.lineCap = 'round';
  for (const hb of layer.hubs ?? []) {
    const [x, y] = toScr(v, hb.x, hb.y, 0);
    const R = Math.max(hb.group ? 9 : 7, hb.r * v.s), Rr = Math.max(R + 4, hb.ring * v.s);
    if (x < -Rr - 20 || y < -Rr - 20 || x > w + Rr + 20 || y > h + Rr + 20) continue;
    const sq = Math.max(0.55, v.fore);
    const fade = (c: Rgb) => (hb.dim ? mix(c, pal.land, 0.6) : c);
    if (hb.focused) {
      ctx.strokeStyle = rgbCss(fade(mix(pal.land, chain, 0.7))); ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (const p of hb.spokes) { const [tx, ty] = toScr(v, p[0], p[1], 0); ctx.moveTo(x, y); ctx.lineTo(tx, ty); }
      ctx.stroke();
    }
    /* 2026-12-19 — the satellites' ring (round, outermost), then the plinth by the hub's rank (`hubShape.ts`): its outline in
       `rings` concentric tiers, each inner one brighter. */
    const shape = hubShape(hb.rank), outline = hubOutline(shape), inner = hubInner(shape);
    const P = Math.max(R + 6, (hb.ring + 4) * v.s) * shape.sizeK;
    ctx.beginPath(); ctx.ellipse(x, y, Rr, Rr * sq, 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgbCss(fade(mix(pal.land, struct, 0.7))); ctx.lineWidth = 1; ctx.stroke();
    /* 2026-12-19 (owner, evening): the selected region's hub carries the choice colour round its ring. */
    if (hb.emph === 2) { ctx.beginPath(); ctx.ellipse(x, y, Rr + 2, (Rr + 2) * sq, 0, 0, Math.PI * 2); ctx.strokeStyle = rgbCss(roleOn('choice', pal)); ctx.lineWidth = 2.2; ctx.stroke(); }
    hubTiers(shape).forEach((tk, i) => {
      ctx.beginPath();
      for (let j = 0; j < outline.length; j += 2) { const px = x + outline[j]! * P * tk, py = y + outline[j + 1]! * P * tk * sq; if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath();
      ctx.fillStyle = rgbCss(fade(mix(pal.land, struct, 0.22 + 0.09 * i))); ctx.fill();
      ctx.strokeStyle = rgbCss(fade(struct)); ctx.lineWidth = i === 0 ? (hb.group ? 1.8 : 1.3) : 1; ctx.lineJoin = 'round'; ctx.stroke();
    });
    /* The progress ring: never touched · met · conquered (shares sum to 100), conquered first from the top, clockwise. */
    const ri = Math.max(3, P * inner.progress - (hb.group ? 2 : 1.5));
    const parts: [number, Rgb][] = [[hb.shares[2], know], [hb.shares[1], mix(pal.land, know, 0.45)], [hb.shares[0], mix(pal.land, struct, 0.8)]];
    let a0 = -Math.PI / 2;
    ctx.lineWidth = hb.group ? 4 : 3; ctx.lineCap = 'butt';
    for (const [pct, col] of parts) {
      if (pct <= 0) continue;
      const a1 = a0 + (2 * Math.PI * pct) / 100;
      ctx.beginPath(); ctx.ellipse(x, y, ri, ri * sq, 0, a0, a1); ctx.strokeStyle = rgbCss(fade(col)); ctx.stroke();
      a0 = a1;
    }
    if (hb.total === 0) { ctx.beginPath(); ctx.ellipse(x, y, ri, ri * sq, 0, 0, Math.PI * 2); ctx.strokeStyle = rgbCss(fade(mix(pal.land, struct, 0.8))); ctx.stroke(); }
    ctx.lineCap = 'round';
    /* The core: brighter with conquest. */
    const k = hb.total === 0 ? 0 : hb.done / hb.total;
    const rc = Math.max(2, P * inner.core);
    ctx.beginPath(); ctx.ellipse(x, y, rc, rc * sq, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgbCss(fade(mix(mix(pal.land, struct, 0.9), know, 0.15 + 0.85 * k))); ctx.fill();
    /* 2026-12-24 (MOTION-ORDER W9) — the basin in the core: water, its area the share of won towers; a new share fades in over the old
       one (the simple map shows the same with fading). */
    if (hb.total > 0) {
      const now = performance.now(), mo = typeof document === 'undefined' ? 'full' : document.documentElement.dataset.motion ?? 'full';
      basins2D.water(hb.key, k, now, mo === 'off' ? 'off' : 'full');
      const f = basins2D.fade(hb.key, now), wcol = fade(pal.water);
      const disc = (share: number, a: number) => {
        if (share <= 0.005 || a <= 0.01) return;
        const wr = rc * 0.9 * Math.sqrt(share);
        ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(x, y, wr, wr * sq, 0, 0, Math.PI * 2); ctx.fillStyle = rgbCss(wcol); ctx.fill(); ctx.globalAlpha = 1;
      };
      if (f.k < 1) { disc(f.from, 1 - f.k); disc(f.to, f.k); } else disc(f.to, 1);
    }
    if (hb.intro !== undefined) {
      const [ix, iy] = toScr(v, hb.intro.x, hb.intro.y, 0);
      ctx.beginPath(); ctx.ellipse(ix, iy, 4, 4 * sq, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgbCss(fade(pal.surface)); ctx.fill(); ctx.strokeStyle = rgbCss(fade(know)); ctx.lineWidth = 1.4; ctx.stroke();
    }
    if (hb.pick) out.push({ key: hb.key, box: [x - R, y - R * sq, x + R, y + R * sq] });
  }
  return out;
}

/** A satellite's half size on the screen (px). */
const SATELLITE_S = 6.5;

/** A satellite on a hub's ring: story = gate, lesson = square board (a laboratory never stands at a hub: WB-RUIN-15). */
export function drawSatellite(ctx: CanvasRenderingContext2D, b: RegionBuilding, x: number, y: number, pal: MapPalette): ScreenBox {
  const s = SATELLITE_S;
  const fade = (c: Rgb) => (b.dim ? mix(c, pal.land, 0.55) : c);
  const ink = rgbCss(fade(inkOn(pal)));
  ctx.setLineDash([]); ctx.lineWidth = 1.4; ctx.strokeStyle = ink;
  if (b.kind === 'story') {
    const c = b.colour ?? roleOn('story', pal);
    ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.8); ctx.lineTo(x - s, y - s * 0.2); ctx.arc(x, y - s * 0.2, s, Math.PI, 0); ctx.lineTo(x + s, y + s * 0.8);
    ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(fade(c)); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = ink; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6);
    ctx.fillStyle = rgbCss(fade(roleOn('klass', pal))); ctx.fill(); ctx.stroke();
  }
  return [x - s - 3, y - s - 3, x + s + 3, y + s + 3];
}

/** The chosen lab's docking lines (to what it needs: solid; to what it uses: dashed) — never while nothing is chosen. */
export function drawDocks(ctx: CanvasRenderingContext2D, v: View, layer: RegionLayer, pal: MapPalette): number {
  const docks = layer.docks ?? [];
  if (docks.length === 0) return 0;
  const need = new Path2D(), use = new Path2D();
  for (const d of docks) { const [ax, ay] = toScr(v, d.a[0], d.a[1], 0), [bx, by] = toScr(v, d.b[0], d.b[1], 0); const p = d.need ? need : use; p.moveTo(ax, ay); p.lineTo(bx, by); }
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgbCss(roleOn('chain', pal)); ctx.lineWidth = 1.6;
  ctx.setLineDash([]); ctx.stroke(need);
  ctx.setLineDash([4, 4]); ctx.stroke(use);
  ctx.setLineDash([]);
  return docks.length;
}

/** 2026-12-19 (owner): the hovered unit's border, lit — the same arcs as the borders, brighter and wider, faded by `alpha`. */
export function drawOutline(ctx: CanvasRenderingContext2D, v: View, lines: readonly (readonly number[])[], alpha: number, pal: MapPalette): void {
  if (alpha <= 0.01 || lines.length === 0) return;
  const path = new Path2D();
  for (const pts of lines) screenPath(path, v, pts);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.lineWidth = 5.2; ctx.stroke(path);
  ctx.strokeStyle = rgbCss(mix(inkOn(pal), roleOn('knowledge', pal), 0.35)); ctx.lineWidth = 3; ctx.stroke(path);
  ctx.restore();
}
