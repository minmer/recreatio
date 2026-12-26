/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S CONTRACT, three-free (the main chunk may import it). One input (`Map3DInput`): everything
 * the real 3D model of the world map shows, already decided (heights, colours, what stands, what is strong, what is tappable) — the
 * 3D side never computes the model. Built from what the map already has by `m3FromRegions.ts`; drawn by `Map3D.tsx`
 * (overlay, gestures, picking) and the lazy three.js part (`gl/`).
 * <code>
 *   ground units   the island's world units: (x, y) on the ground, heights `z` up. three.js gets (x, z, -y): +y is north (screen up
 *                  with the compass reset), as on the 2D map at rotation 0
 *   levels         0 island · 1 region (of regions) · 2 region of towers · 3 a chosen tower — the camera's distances follow them
 * </code>
 * Events are the map's (`RegionLayer.onPoint`): one target under the pointer, its box in CSS px of the stage, and how.
 */

import type { HubRank } from '../regions/hubShape';
import type { M3Walker } from './m3Walkers';
import type { GuardiansDrawn } from './m3Guardians';

import type { WallPost } from './m3Wall';

export type Rgb = readonly [number, number, number];
/** Ground box [x0, y0, x1, y1] (world units). */
export type Box = readonly [number, number, number, number];
/** Screen box [x0, y0, x1, y1] (CSS px of the stage). */
export type ScreenBox = readonly [number, number, number, number];
export type M3Level = 0 | 1 | 2 | 3;
export type HelperState = 'full' | 'half' | 'hollow';
export type M3Motion = 'full' | 'reduced' | 'off';
export type M3Tier = 'phone' | 'desktop';

/** A thing on the map the pointer can be over — the same shape as the map's `RgTarget`. */
export type M3Target =
  | { readonly kind: 'region'; readonly key: string }
  | { readonly kind: 'tower'; readonly id: string }
  | { readonly kind: 'building'; readonly id: string }
  | { readonly kind: 'route'; readonly id: string }
  | { readonly kind: 'connector'; readonly key: string }
  | { readonly kind: 'lane'; readonly id: string }
  | { readonly kind: 'start' }
  | { readonly kind: 'hub'; readonly key: string }
  /** Feedback 2026-12-19 (point 9): a story's walker (id: the story). */
  | { readonly kind: 'walker'; readonly id: string }
  /** 2026-12-24 (GUARDIANS-ORDER): a guardian of knowledge (id: his tower). */
  | { readonly kind: 'guardian'; readonly id: string }
  | { readonly kind: 'ground'; readonly x: number; readonly y: number; readonly water?: true };

/** The colours of the light (a subset of `wmDaylight.MapPalette`, which fits as it is). */
export interface M3Palette {
  readonly water: Rgb; readonly sand: Rgb; readonly land: Rgb; readonly floor: Rgb; readonly surface: Rgb; readonly ink: Rgb;
  readonly lit: Rgb; readonly sky: Rgb; readonly tree: Rgb; readonly treeShade: Rgb; readonly treeLight: Rgb; readonly trunk: Rgb;
  readonly star: Rgb; readonly tint: Rgb; readonly tintK: number; readonly dark: boolean;
  readonly glow: { readonly x: number; readonly colour: Rgb; readonly a: number };
  readonly key: string;
}

/** A region's badge (three shares summing to 100 and the situation symbols) — `rgDraw.RegionBadge`. */
export interface M3Badge {
  readonly shares: readonly [number, number, number];
  readonly fading: number; readonly labsOpen: number; readonly labsClosed: number; readonly routes: number;
  readonly stage: number | null; readonly ready: number;
}

export interface M3Region {
  readonly key: string;
  readonly parent: string | null;
  /** 0 for a top region. */
  readonly depth: number;
  readonly leaf: boolean;
  /** Closed rings (x, y, …) of a deepest region (empty for regions with parts). */
  readonly rings: readonly (readonly number[])[];
  /** Where its name stands. */
  readonly at: readonly [number, number];
  readonly radius: number;
  /** Its colour, the opaque tint of its ground (already mixed with the land by conquest), dimmed outside the focus or lens. */
  readonly hue: Rgb;
  readonly tint: Rgb;
  readonly dim: boolean;
  /** Inside the focused region (the focus outline runs between inside and outside). */
  readonly inFocus: boolean;
  /** On the focused path (its name stronger). */
  readonly on: boolean;
  /** Its name in lines, the line under it, whether it is named at this level whatever the zoom, and its badge. */
  readonly name: readonly string[];
  readonly sub: string;
  readonly force: boolean;
  readonly badge: M3Badge | null;
}

export interface M3Tower {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Drawn radius (world units, pillar width applied). */
  readonly r: number;
  /** Its short map name (overlay). */
  readonly label: string;
  /** Target drawn height (world units: own part + discs, height scale and the level's factor applied) — animated towards. */
  readonly height: number;
  /** Discs under it (missing prerequisites, at most 40) and one disc's height (world units). */
  readonly discs: number;
  readonly discH: number;
  /** Its colour already lit for this light (region hue, washed by how little is known, tinted by the day). */
  readonly colour: Rgb;
  /** 0 full colour … 1 grey: lowers saturation (needs refreshing / never seen). */
  readonly wash: number;
  readonly conquered: boolean;
  /** Level ring: `levels` parts, `level` reached; conquered: an arc as long as `share` in colour `band`. */
  readonly levels: number;
  readonly level: number;
  readonly share: number;
  readonly band: Rgb;
  readonly perfect: boolean;
  /** 2026-12-26 — won, but not fully yet (`m3Banner.starOf`): an empty star over its banner; on the learner's own map only. */
  readonly starOpen?: true;
  /** Cards due on a conquered tower: few / some / many (2026-12-25: its banner's colour comes from `held`). */
  readonly due: 'few' | 'some' | 'many' | null;
  /**
   * 2026-12-25 (the conquered look, `m3Banner.ts`) — a conquered tower: how well it is held, on the guardians' scale (1 just won … 0.3
   * near its end) — its banner's colour. Absent: not conquered.
   */
  readonly held?: number;
  /** 2026-12-26 — a won tower's knowledge circle (`m3Circle.knowTurns`: where the green and the orange end); absent: its lit ring. */
  readonly circle?: readonly [number, number];
  /** Outside the focus, lens or chosen chain: grey. */
  readonly dim: boolean;
  /** Ready to attack (every prerequisite conquered, itself not). */
  readonly attackable: boolean;
  /** Hit by hover and taps at this level. */
  readonly pick: boolean;
  /** Name priority (lower first); null: never named at this level. */
  readonly namePrio: number | null;
  /** 2026-12-19 (round 3 part B, look "station" only): the state its light shows — outline only · dim fill · bright ring · amber pulse. */
  readonly light?: M3TowerLight;
}

/** The station's tower states, shown by light (§3): unexplored · discovered · conquered · fading. */
export type M3TowerLight = 'unexplored' | 'discovered' | 'conquered' | 'fading';

/* 2026-12-24 (GUARDIANS-ORDER §1) — the attack's shields (M3Shield) are gone: the guardians of knowledge are people (m3Guardians.ts). */

/**
 * A laboratory (2026-12-22, workbench order C.8): ONE house for every laboratory — a ruin rebuilt in ten stages (`gl/models/ruin.ts`).
 * The map gives only its stage; nothing of its content is shown.
 */
export interface M3Lab {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  /** 0 the ruin … 10 finished (`model/labStage.ts`: already the highest stage the learner reached; never decays). */
  readonly stage: number;
  readonly dim: boolean;
  readonly pick: boolean;
  /** Its name is shown (level 2, its own region — as the towers' names). 2026-12-23: one size at every level, never at a hub. */
  readonly named: boolean;
  /** 2026-12-25 (owner) — not open to the learner yet: a small lock over it (`Map3D` overlay). */
  readonly closed?: true;
}

/** Small buildings: Start, the gate or harbour of a route, a lesson's board, stations. */
export interface M3Building {
  readonly id: string;
  readonly kind: 'start' | 'story' | 'lesson' | 'station';
  readonly x: number;
  readonly y: number;
  readonly colour: Rgb;
  readonly dim: boolean;
  readonly pick: boolean;
  readonly name: string;
  /** What a tap on it is (a route's start: the building; Start: `start`). */
  readonly target: M3Target | null;
  /** 2026-12-19 — the hub it stands at (a gate / board on that hub's ring); absent: free-standing. */
  readonly hub?: string;
  /** 2026-12-25 (owner) — a story not open to the learner yet: a small lock over it (`Map3D` overlay). */
  readonly closed?: true;
}

/**
 * 2026-12-19 (map round 3) — A HUB: the centre of a region (a place, never a tower) — concentric rings on a plaza, the inner ring the
 * progress ring, the core brightening with conquest. Its satellites are the labs and buildings with `hub` = its key (their x, y on its
 * ring) and its intro. Three sizes: the world's (Start, level -1) and a group's (`group`) larger than a region of towers'.
 */
export interface M3Hub {
  /** The region key, or '~start' (the world's hub at Start). */
  readonly key: string;
  readonly x: number;
  readonly y: number;
  /** Plaza radius and the radius of the ring the satellites stand on (world units). */
  readonly r: number;
  readonly ring: number;
  /** -1 the world's hub; else the region's level (0 top). */
  readonly level: number;
  /** 2026-12-19 — the hub's rank from the bottom (`regions/hubShape.ts`): its plinth's outline and tiers. */
  readonly rank: HubRank;
  readonly group: boolean;
  readonly name: string;
  /** Progress ring: conquered · met · never touched (whole %, sum 100) and the counts behind it. */
  readonly shares: readonly [number, number, number];
  readonly done: number;
  readonly total: number;
  /** The intro's slot on the ring (a flow or slides), if any. */
  readonly intro: { readonly id: string; readonly x: number; readonly y: number } | null;
  readonly dim: boolean;
  readonly pick: boolean;
  /** Focused (a region of towers in focus): thin spokes to `spokes` (its towers, ground points). */
  readonly focused: boolean;
  /** 2026-12-19 (owner, evening): every hub shows — 2 the selected region's, 1 its sub-regions' and those above it, 0 the rest (quiet). */
  readonly emph: 0 | 1 | 2;
  /** Owner 2026-12-20: 2 the selected region, 1 a region above it (Start too), else 0/absent — how large and high its gem floats. */
  readonly lift?: 0 | 1 | 2;
  /** The region's own full colour for a lifted gem (absent: the choice colour). */
  readonly gem?: Rgb;
  readonly spokes: readonly (readonly [number, number])[];
  readonly target: M3Target;
}

/** 2026-12-19 — the colour roles of the map (§4 of round 3), already resolved for this light (dark values, or lightness inverted). */
export interface M3Roles {
  readonly ground: Rgb; readonly lattice: Rgb; readonly structure: Rgb; readonly chain: Rgb; readonly knowledge: Rgb; readonly choice: Rgb;
  readonly attention: Rgb; readonly obstacle: Rgb; readonly klass: Rgb; readonly story: Rgb; readonly story2: Rgb;
  readonly mine: Rgb; readonly losing: Rgb;
}

/** A draped ribbon: roads, lanes, routes, story trails, the chosen tower's foundation and its whole way. */
export interface M3Ribbon {
  readonly key: string;
  readonly kind: 'road' | 'lane' | 'route' | 'chain' | 'way' | 'focus';
  /** Ground points (x, y, …). */
  readonly points: readonly number[];
  readonly colour: Rgb;
  /** World units. */
  readonly width: number;
  readonly style: 'solid' | 'dash' | 'dot';
  /** 0 faint (mixed into the land) … 1 strong. */
  readonly strength: number;
  /** A casing under it (the chosen way, a strong route). */
  readonly casing: boolean;
  /** Stack order (higher on top). */
  readonly rank: number;
  /** What a tap on it is; null: not tappable. */
  readonly target: M3Target | null;
  /**
   * 2026-12-24 (order §5) — a path's material: `trodden` (not walked yet: brown earth) or `paved` (walked: light stone with a kerb,
   * cobbles close up, plain stone far away). Absent: a plain line (chains, docks, spokes, the station's traces).
   */
  readonly material?: 'trodden' | 'paved';
  /** The colour of its casing (absent: the neutral casing) — a chosen path's light edge, the shown way's gold. */
  readonly edge?: Rgb;
  /** How opaque it lies where the ground still shows group colours (on grass and on what is mine: fully); absent: everywhere alike. */
  readonly onTint?: number;
  /**
   * 2026-12-25 — a strand of the trails (`regions/rgTrails.ts`, key `trail:<n>`): the paths that run on it — lane section ids and
   * `road:<key>` — drawn once for all of them.
   */
  readonly paths?: readonly string[];
}

/** One connector per pair of neighbouring regions named at this level: a soft band across the border with a chevron. */
export interface M3Connector { readonly key: string; readonly x: number; readonly y: number; readonly angle: number; readonly weight: number; readonly dir: 1 | -1 | 0 }

/** A helper walking to the chosen tower (along `path`, ground points from his home tower `home`, after `delay` ms). */
export interface M3Figure { readonly key: string; readonly home: string; readonly state: HelperState; readonly path: readonly number[]; readonly delay: number;
  /** His place at the chosen tower and his section of the wall (`m3Wall.ts`). */
  readonly post: WallPost }

/** A badge beside a tower of the chosen layer item (number or role) — overlay. */
export interface M3Stop {
  readonly x: number; readonly y: number; readonly mark?: string;
  readonly role?: 'required' | 'refreshed' | 'taught' | 'story' | 'need' | 'use';
  readonly missing?: boolean; readonly colour: Rgb;
}

/**
 * The terrain of effort on a grid (`m3Relief.reliefField`, r8 Part 3): two channels, `h` the hills (one per tower) and `m` the massif
 * (the smoothed effort), each 0 … ~0.5; the tower spacing it was built for, the reference amplitude (world units: the hills' and the
 * massif's amplitude at the region levels) and the highest amplitude any level gives a channel (culling bounds).
 */
export interface M3Relief {
  readonly x0: number; readonly y0: number; readonly cell: number; readonly nx: number; readonly ny: number; readonly h: Float32Array; readonly key: string;
  readonly m: Float32Array; readonly spacing: number; readonly ampRef: number; readonly ampMax: number;
}

export interface Map3DInput {
  /** The layout hash: the same hash, the same geometry (cached). */
  readonly hash: string;
  /** Round 4: the island's shape hash (no question counts) — seeds the coast; absent: `hash`. */
  readonly shape?: string;
  readonly box: Box;
  readonly level: M3Level;
  /** The focused region and its ground box (null: the island). */
  readonly focus: string | null;
  readonly focusBox: Box | null;
  readonly palette: M3Palette;
  /** The island's land as discs (x, y, r); the beach lies `beach` wide outside them. */
  readonly land: readonly (readonly [number, number, number])[];
  /**
   * 2026-12-19 (the natural island) — the territories as hex-cell discs (x, y, circumradius): a soft, strongly blurred land field bent
   * by the island's warp (`m3Terrain.landGridOf`). Absent: the land is the discs alone.
   */
  readonly territory?: readonly (readonly [number, number, number])[];
  readonly beach: number;
  readonly relief: M3Relief | null;
  /** How high the relief's hills stand (world units) — eased towards; the massif's height follows from it (`m3Relief.massifAmp`). */
  readonly reliefAmp: number;
  readonly regions: readonly M3Region[];
  readonly towers: readonly M3Tower[];
  readonly labs: readonly M3Lab[];
  readonly buildings: readonly M3Building[];
  readonly ribbons: readonly M3Ribbon[];
  /** 2026-12-25 — every drawn lane's own line (its section id → world points): the ribbons are strands of the trails now (`M3Ribbon.paths`). */
  readonly laneLines?: ReadonlyMap<string, readonly number[]>;
  readonly connectors: readonly M3Connector[];
  readonly figures: readonly M3Figure[];
  /** Feedback 2026-12-19 (point 9): one walker per story whose towers this view shows (`m3Walkers.walkersOf`). */
  readonly walkers?: readonly M3Walker[];
  /** What the figures gather at: the chosen tower's id, or `hub:<region>` (the selected region's centre). */
  readonly gather: string | null;
  readonly stops: readonly M3Stop[];
  /** Trees (x, y, size), never on a tower, building or road. */
  readonly trees: readonly (readonly [number, number, number])[];
  readonly start: readonly [number, number] | null;
  /** How many tower names one screen shows at most. */
  readonly nameBudget: number;
  readonly chosen: string | null;
  readonly goal: string | null;
  /**
   * 2026-12-19 (map round 3) — NEW, drawn by the 3D side later:
   *   look   'station' (the abstract research-station look of §3: dark blue-grey ground with a faint hex lattice and contours, hex glass
   *          towers with an emissive top ring, circuit-style traces, no trees / figures) or undefined (today's landscape)
   *   hubs   the hubs shown at this level (every world with regions); their satellites are `labs` /
   *          `buildings` with `hub` set
   *   roles  the colour roles for this light (one hue = one meaning)
   */
  readonly look?: 'station';
  /** Round 3 part B (station): the hex lattice's circumradius (world units: the island's cells, pointy-top, centred on the origin). */
  readonly lattice?: number;
  readonly hubs: readonly M3Hub[];
  readonly roles: M3Roles;
  /**
   * 2026-12-19 (map round 4) — THE TERRITORY: every tower's field and the one graph of border arcs (the island's, the same object
   * for the same hash — the raster is rebuilt only when it changes) and the learner's ownership of every field (`own`: rebuilt only
   * when `own.key` changes, never per frame). Absent: the region rings as before.
   */
  readonly fields?: M3Fields;
  readonly own?: M3Own;
  /**
   * Owner 2026-12-19 — the flat pads of EVERYTHING that may stand on the island at any focus (every hub, every lab, building and
   * satellite), the same for every level: the ground never changes when the focus does. Absent: the pads of what is shown.
   */
  readonly padsAt?: readonly M3PadAt[];
  /** 2026-12-24 (order §3) — the thing whose box is open, as a ring on the ground (world units: centre and radius); absent: none. */
  readonly mark?: { readonly x: number; readonly y: number; readonly r: number };
  /** 2026-12-24 (order §7) — the thing of the next step: a soft glow on the ground there; absent: none. */
  readonly next?: { readonly x: number; readonly y: number };
  /** 2026-12-24 (GUARDIANS-ORDER §3–§6) — the guardians of knowledge and their moments (`m3FromRegions` from the layer); absent: none. */
  readonly guardians?: M3Guardians;
}

/**
 * 2026-12-24 (GUARDIANS-ORDER) — THE GUARDIANS as the 3D map draws them (`m3Guardians.ts` decides the look): the layer's marks whose
 * tower stands here, a gathering with its places already laid out, the light's ways along the paths, who gave way (and the flowers on
 * his land). `key` changes exactly when one of them changes.
 */
export type M3Guardians = GuardiansDrawn;

/** A footprint the ground is flat under (`Map3DInput.padsAt`); `r`: a hub's ring. */
export interface M3PadAt { readonly x: number; readonly y: number; readonly kind: 'hub' | 'lab' | 'sat' | 'building'; readonly r?: number }

/** 2026-12-19 (map round 4) — one border arc between two labels (field index; -1 the sea; -2 Start). */
export interface M3Arc {
  readonly points: readonly number[];
  readonly left: number;
  readonly right: number;
  /** coast · start · region (between deepest regions; `depth` 0 = the top regions) · field (two towers of one deepest region). */
  readonly kind: 'coast' | 'start' | 'region' | 'field';
  readonly depth: number;
}

/** 2026-12-19 (map round 4) — the fields of an island (`rgFields.IslandFields` fits as it is). */
export interface M3Fields {
  /** Field index → tower id, its deepest region (a key of `regions`), its seat. */
  readonly towers: readonly string[];
  readonly leaf: readonly string[];
  readonly seat: readonly (readonly [number, number])[];
  readonly rings: readonly (readonly (readonly number[])[])[];
  readonly arcs: readonly M3Arc[];
  /** Per field 0 … 1: static, the same for every learner (prerequisites below it). */
  readonly elevation: readonly number[];
  readonly regionElevation: ReadonlyMap<string, number>;
  readonly grid: { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number; readonly label: Int32Array };
  readonly spacing: number;
  /** 2026-12-23 — from this field on the fields are laboratories' (`towers` names the laboratory); absent: none. */
  readonly firstLab?: number;
}

/** Ownership of a field: held · contested (needs revision) · lost (was mine) · not won yet. */
export type M3OwnState = 'held' | 'contested' | 'lost' | 'new';

/** 2026-12-19 (map round 4) — the learner's ownership per field (same order as `M3Fields.towers`). */
export interface M3Own {
  /** Changes exactly when a state or a plot changes (the ownership texture is rebuilt then, and only then). */
  readonly key: string;
  readonly state: readonly M3OwnState[];
  /** The plot around the seat before conquest: the share of mastered questions (0 … 1); 1 once held. */
  readonly share: readonly number[];
}

/** What the host gets when the first GPU frame is verified, or why the 3D map gave up. */
export interface M3Ready { readonly tier: M3Tier; readonly compileMs: number; readonly firstFrameMs: number; readonly pixels: number }
/** `detached`: the canvas left the page while a frame was due (a remount after async data) — the host shows the simple map. */
export type M3FailReason = 'nowebgl' | 'blocked' | 'lost' | 'compile' | 'draw' | 'blank' | 'load' | 'detached';

/** Per-frame numbers (checks, `?wmdebug=1`). */
export interface M3Stats {
  readonly frames: number; readonly calls: number; readonly triangles: number; readonly ms: number; readonly tier: M3Tier; readonly dpr: number;
  readonly level: M3Level; readonly lost: boolean; readonly lastError: string;
  /** r7 phase 2 (`?wmdebug=1`): loading / ready / failed, the GL canvas in the page, its backing store (device px). */
  readonly status: 'loading' | 'ready' | 'failed'; readonly connected: boolean; readonly backingW: number; readonly backingH: number;
  /** r8 Part 4: why this tier (touch / memory / cores / default / forced), MSAA samples, ms of the last moving and resting frame (CPU), the finer patch. */
  readonly tierWhy?: string; readonly samples?: number; readonly msMoving?: number; readonly msSharp?: number; readonly fine?: boolean;
}

/** Buttons over the chosen tower (the map's tower actions). */
export interface M3Button { readonly key: string; readonly label: string; readonly onClick: () => void; readonly line?: boolean; readonly small?: boolean; readonly title?: string }

/** The imperative handle (`PillarsHandle.flyTo` and friends). */
export interface Map3DHandle {
  /** Fly so the ground box fills the picture (cut with reduced motion). */
  flyTo(box: Box): void;
  /** The whole island. */
  fit(): void;
  /** North up and the default tilt. */
  compass(): void;
  stats(): M3Stats;
  /**
   * r7 phase 2 — where a tower (its top) or a lane (its middle) stands on the screen now, in viewport px (getBoundingClientRect);
   * null when it is outside the picture or unknown.
   */
  spot(kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null;
  /** Fly to a tower (with its neighbourhood `r` world units around it) — the guided way's glide. */
  glideTo(x: number, y: number, r: number): void;
}
