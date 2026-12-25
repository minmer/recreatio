/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S INPUT FROM WHAT THE MAP ALREADY HAS, pure (main chunk): the island, the region layer
 * (`regionLayerOf`), the scene (`viewScene`) and the light. The ONLY file of `map3d/` that reads the regions model — everything else
 * reads `Map3DInput`. Meaning stays as in the concept: tower height = effort (own part + one disc per missing prerequisite) inside
 * the focused deepest region, level ring and flag = conquest, washed colour = needs refreshing; the relief = prerequisites (static).
 * <code>
 *   heights   the layer's factor per tower × the classic full height inside the focused deepest region; every other tower LOW_H
 *             (2026-12-19 evening); a conquered tower in focus is a low plinth — 2026-12-25 the pale plaza with its banner (`held`, `m3Banner.ts`)
 *   ribbons   Start's roads, the flow lanes (faint at levels 1–2, strong on the shown way), the routes of the layers (side by side
 *             where they share a stretch), the chosen tower's foundation and its whole way, the focused region's outline
 * </code>
 */

import { scoreHue } from '../../scoreColour';
import { GROUP_TINT_MAX, hslToRgb, invertLightness as ROLE_LIGHT, mix, rgbToHsl, oklch, roleColour, ROLE_HEX, type Role } from '../wmColors';
import type { MapPalette } from '../wmDaylight';
import { islandOf as groundOf } from '../wmIsland';
import { dueLevel, type Scene, type SceneLane } from '../wmScene';
import { pillarHeight } from '../wmState';
import { FLAT, inkOn, tintOf, type RegionLayer } from '../regions/rgDraw';
import { PALE_K, PATH_BACK, PATH_ON_TINT, PATH_SOFT, PATH_W, pathLook, REST_C } from './m3Own';
import { reliefFromFields, seedOf, TOWER_FLAT, type ReliefFields } from './m3Relief';
import { LAB } from './m3Model';
import { walkersOf } from './m3Walkers';
import { guardiansOf, storyRegion } from './m3Guardians';
import { heldOfPlace } from './m3Banner';
import { HUB_WALL, wallBars, wallOf } from './m3Wall';
import { HUB_SAT, SCALE, TOWER_R, type Island } from '../regions/rgIsland';
import { CELL } from '../regions/rgBuild';
import { clampStage } from '../model/labStage';
import { BEACH } from '../wmIsland';
import type { Box, M3Building, M3Fields, M3Figure, M3Hub, M3Lab, M3Level, M3Own, M3OwnState, M3PadAt, M3Region, M3Ribbon, M3Roles, M3Tower, M3TowerLight, Map3DInput, Rgb } from './m3Types';

/** The classic numbers (WorldPillars): one disc's height, at most 40 discs, a flat stub. */
export const DISC_H = 7;
export const DISC_MAX = 40;
/** 2026-12-19 (owner, evening) — every tower above the deepest level (and outside the focused deepest region): small, one height. */
export const LOW_H = 4;
/** 2026-12-19 (owner, evening, revised) — the region tints: their share of the (greyed) family colour in the land, and the grey:
    the chroma at rest (overview and the chosen region) = REST_C × the family colour's; the hover lifts it back (shader HOVER_LIFT). */
export const TINT_REST = 0.62;
export { REST_C };
/** The parts of one family: the whole run of siblings spans FAM_HUE ° and ± FAM_L lightness (OKLCh), halved per level deeper. */
export const FAM_HUE = 6, FAM_L = 0.016;
/** A sibling's colour in its family: the parent's colour, nudged a little (index i of n, at `level` ≥ 1). */
export function colourOf(parent: Rgb, i: number, n: number, level: number): Rgb {
  const [L, C, h] = toOklch(parent);
  const k = 1 / 2 ** Math.max(0, level - 1);
  const step = n <= 1 ? 0 : (FAM_HUE * k) / (n - 1);
  return oklch(Math.max(0.3, Math.min(0.85, L + (i % 2 === 0 ? FAM_L : -FAM_L) * k)), C, h + (i - (n - 1) / 2) * step);
}
/*
  Feedback 2026-12-19 (phone, point 3) — SUB-REGION VARIANTS: once a region is chosen, its direct children are told apart by small
  steps of the SAME family colour (OKLCh: lightness, chroma, a few degrees of hue — never another hue family), the same at every level.
  Neighbouring children (sharing a field border) never get the same variant: greedy over the children (largest first), each taking
  the first variant whose ground tint differs from every neighbour's already chosen by at least VARIANT_DE (OKLab ΔE) — else the
  variant with the largest smallest difference. Deeper parts take their child's variant. The hover still lifts one (shader), the
  palette's fade carries the change. Revises "discover the parts by hovering" (owner, phone feedback).
*/
/* 2026-12-24 (order §5): the paths' lean to one orange (2026-12-20) is gone — a path is earth (trodden) or stone (paved), `m3Own.pathLook`. */
/** Variant offsets: [ΔL, chroma ×, Δhue °]; the first is the family colour itself. */
export const VARIANTS: readonly (readonly [number, number, number])[] = [
  [0, 1, 0], [0.06, 0.85, 7], [-0.06, 1.15, -7], [0.03, 1.25, -12], [-0.035, 0.75, 12], [0.075, 1.1, -4], [-0.075, 0.9, 4]
];
/** The least ground-tint difference (OKLab ΔE) between two neighbouring children: distinguishable, not loud. */
export const VARIANT_DE = 0.02;
export const variantOf = (c: Rgb, v: readonly [number, number, number]): Rgb => {
  const [L, C, h] = toOklch(c);
  return oklch(Math.max(0.25, Math.min(0.9, L + v[0])), C * v[1], h + v[2]);
};
/** OKLab ΔE between two sRGB colours. */
export function deltaE(a: Rgb, b: Rgb): number {
  const [L1, C1, h1] = toOklch(a), [L2, C2, h2] = toOklch(b);
  const r1 = (h1 * Math.PI) / 180, r2 = (h2 * Math.PI) / 180;
  return Math.hypot(L1 - L2, C1 * Math.cos(r1) - C2 * Math.cos(r2), C1 * Math.sin(r1) - C2 * Math.sin(r2));
}
/**
 * The variant index per child (see above): children in the order given (largest first), `near` their neighbour pairs, `tint` the
 * ground tint a variant gives (what is compared).
 */
export function subVariants(children: readonly string[], near: ReadonlyMap<string, ReadonlySet<string>>, tint: (v: number) => Rgb): Map<string, number> {
  const out = new Map<string, number>();
  const tints = VARIANTS.map((_, v) => tint(v));
  for (const c of children) {
    const ns = [...(near.get(c) ?? [])].filter((n) => out.has(n)).map((n) => tints[out.get(n)!]!);
    let best = 0, bestD = -1;
    for (let v = 0; v < VARIANTS.length; v += 1) {
      const d = ns.length === 0 ? Infinity : Math.min(...ns.map((x) => deltaE(x, tints[v]!)));
      if (d >= VARIANT_DE) { best = v; break; }
      if (d > bestD) { bestD = d; best = v; }
    }
    out.set(c, best);
  }
  return out;
}
/** Which children of `focus` touch (share a field border on the fields' grid): leaf → the child above it. */
export function childNeighbours(F: Pick<M3Fields, 'grid' | 'leaf'>, childOfLeaf: (leaf: string) => string | null): Map<string, Set<string>> {
  const g = F.grid, near = new Map<string, Set<string>>();
  const cache = new Map<number, string | null>();
  const at = (k: number): string | null => {
    const l = g.label[k]!;
    if (l < 0) return null;
    if (!cache.has(l)) cache.set(l, childOfLeaf(F.leaf[l] ?? ''));
    return cache.get(l) ?? null;
  };
  const link = (a: string | null, b: string | null) => {
    if (a === null || b === null || a === b) return;
    (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b);
    (near.get(b) ?? near.set(b, new Set()).get(b)!).add(a);
  };
  for (let j = 0; j < g.ny; j += 1) for (let i = 0; i < g.nx; i += 1) {
    const k = j * g.nx + i, a = at(k);
    if (a === null) continue;
    if (i + 1 < g.nx) link(a, at(k + 1));
    if (j + 1 < g.ny) link(a, at(k + g.nx));
  }
  return near;
}
/* The children's neighbour pairs per fields and focus. */
const NEAR = new WeakMap<object, Map<string, Map<string, Set<string>>>>();
/** A colour greyed to its rest chroma. */
export const restOf = (c: Rgb): Rgb => { const [L, C, h] = toOklch(c); return oklch(L, C * REST_C, h); };
/**
 * Owner 2026-12-20 ("the green regions blend with the grass") — how much a colour is of the grass's own hue (1 within 30° of it, 0 from
 * 55° on: every other family is untouched). Such a region lies on the ground far more opaque, hardly greyed, and by day deeper than the
 * grass; its hue stays. Smooth in the hue, so the variants of a green family keep their steps.
 */
export const GRASS_HUE = 135;
export const greenness = (c: Rgb): number => {
  const [, C, h] = toOklch(c), d = Math.abs(((h - GRASS_HUE + 540) % 360) - 180), k = Math.max(0, Math.min(1, (55 - d) / 25));
  return k * k * (3 - 2 * k) * Math.max(0, Math.min(1, C / 0.05));
};
/** A region's ground colour: its family colour, greyed to rest, laid on the land (`strength`: the area's); greens see above. */
export function groundTint(hue: Rgb, land: Rgb, dark: boolean, strength: number): Rgb {
  const w = greenness(hue), [L, C, h] = toOklch(hue), share = Math.min(0.85, TINT_REST + (strength - 0.12) * 0.4);
  const c = oklch(L - (dark ? 0 : 0.1 + 0.6 * Math.max(0, L - 0.66)) * w, C * (REST_C + (dark ? 0.05 : 0.14) * w), h);
  return mix(land, w === 0 ? restOf(hue) : c, share + ((dark ? 0.72 : 0.95) - share) * w);
}
/** A conquered tower: a low plinth this high (world units). */
const PLINTH = 2;
/** Round 3 part B: the station's relief is a low, quiet height cue (this share of the landscape's). */
export const STATION_RELIEF = 0.35;

export interface FromRegions {
  readonly island: Pick<Island, 'hash' | 'box' | 'home'> & { readonly look?: Island['look']; readonly fields?: M3Fields; readonly shape?: string; readonly scale?: number; readonly hubs?: Island['hubs']; readonly anchors?: Island['anchors'] };
  /** Round 3 part B: the "station" look is dark unless the map's light is chosen light (`MapLight` 'light': the lab mode). */
  readonly stationDark?: boolean;
  readonly layer: RegionLayer;
  readonly scene: Scene;
  readonly palette: MapPalette;
  readonly heightScale: number;
  readonly pillarWidth: number;
  /** The focused region (the view's `at`). */
  readonly focus: string | null;
  readonly chosen: string | null;
  readonly goal: string | null;
  /** Lanes of the shown way (strong) and the walked part (faint) — the view's `route` / `faint`. */
  readonly route?: readonly string[] | null;
  readonly lit?: ReadonlySet<string> | null;
  /** 2026-12-22 (order C.8) — laboratory id → its stage 0–10 (already the kept highest, `model/labStage.ts`); absent: stage 0. */
  readonly labStages?: ReadonlyMap<string, number>;
}

/* Cached per object: the ground's discs and trees. */
const GROUNDS = new WeakMap<object, ReturnType<typeof groundOf>>();

/** sRGB (0–255) → OKLCh [L, C, h°] (the inverse of `wmColors.oklch`). */
export function toOklch(c: Rgb): [number, number, number] {
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

const grey = (c: Rgb, floor: Rgb): Rgb => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return mix([l, l, l], floor, 0.45); };
const DUE_STEP = { few: 'few', some: 'some', many: 'many' } as const;

/** Offsets polyline vertices sideways (world units per vertex = slot × gap of the segments around it). */
function offsetLine(pts: readonly number[], slots: readonly number[], gap: number): number[] {
  if (slots.every((s) => s === 0)) return [...pts];
  const n = pts.length / 2;
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    let nx = 0, ny = 0, k = 0;
    for (const s of [i - 1, i]) {
      if (s < 0 || s >= n - 1) continue;
      const ax = pts[s * 2]!, ay = pts[s * 2 + 1]!, bx = pts[s * 2 + 2]!, by = pts[s * 2 + 3]!;
      const L = Math.hypot(bx - ax, by - ay) || 1;
      const o = (slots[s] ?? 0) * gap;
      nx += (-(by - ay) / L) * o; ny += ((bx - ax) / L) * o; k += 1;
    }
    out.push(pts[i * 2]! + nx / Math.max(1, k), pts[i * 2 + 1]! + ny / Math.max(1, k));
  }
  return out;
}

/**
 * 2026-12-19 (round 3 part B, §3) — THE STATION'S LIGHT: the role table as a palette — the ground `#0B0F17`, the lattice and the
 * surfaces `#131B28`, a void sea a step darker, gold for the light of choice, no trees, no sun glow, no evening tint. The light
 * variant (the lab mode) inverts the lightness of every colour and keeps its hue.
 */
export function stationPalette(dark: boolean): MapPalette {
  const R = (role: Role): Rgb => roleColour(role, 'dark');
  const L = (c: Rgb): Rgb => (dark ? c : ROLE_LIGHT(c));
  const ground = R('ground'), lattice = R('lattice'), structure = R('structure');
  return {
    floor: L(lattice), floorDeep: L(ground), surface: L(lattice), ink: L([214, 226, 242]), haze: L([20, 28, 40]), lit: L(R('choice')), casing: L(ground),
    goal: L(R('knowledge')), dark, water: L([6, 9, 14]), sand: L(ground), land: L(ground), tree: L(structure), treeShade: L(structure), treeLight: L(structure),
    trunk: L(structure), star: L(R('choice')), sky: L([4, 6, 10]), glow: { x: 0.5, colour: L([120, 160, 220]), a: 0 }, tint: [0, 0, 0], tintK: 0,
    shadow: { dx: 0, dy: 0 }, phase: null, key: dark ? 'station-dark' : 'station-light'
  };
}

/** Round 3 part B: a polyline simplified (Douglas–Peucker, `tol` world units) — the traces' corners come from it, not from every vertex. */
export function simplify(pts: readonly number[], tol: number): number[] {
  const n = pts.length / 2;
  if (n <= 2) return [...pts];
  const keep = new Uint8Array(n); keep[0] = 1; keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [i, j] = stack.pop()!;
    const ax = pts[i * 2]!, ay = pts[i * 2 + 1]!, bx = pts[j * 2]!, by = pts[j * 2 + 1]!;
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, far = tol;
    for (let k = i + 1; k < j; k += 1) { const d = Math.abs((bx - ax) * (ay - pts[k * 2 + 1]!) - (ax - pts[k * 2]!) * (by - ay)) / L; if (d > far) { far = d; best = k; } }
    if (best >= 0) { keep[best] = 1; stack.push([i, best], [best, j]); }
  }
  const out: number[] = [];
  for (let k = 0; k < n; k += 1) if (keep[k] === 1) out.push(pts[k * 2]!, pts[k * 2 + 1]!);
  return out;
}

/**
 * Round 3 part B (§3) — A CIRCUIT TRACE: every segment of the simplified polyline becomes a straight run (along x or y) and a 45° run,
 * so every piece is at 0, 45 or 90 degrees; the end points stay where they were (towers, hubs, gates).
 */
export function octilinear(pts: readonly number[], tol: number): number[] {
  const s = simplify(pts, tol);
  const out: number[] = s.length >= 2 ? [s[0]!, s[1]!] : [];
  for (let i = 0; i + 3 < s.length; i += 2) {
    const ax = s[i]!, ay = s[i + 1]!, bx = s[i + 2]!, by = s[i + 3]!;
    const dx = bx - ax, dy = by - ay, adx = Math.abs(dx), ady = Math.abs(dy), diag = Math.min(adx, ady);
    if (diag > 1e-6 && Math.abs(adx - ady) > 1e-6) {
      const cx = ax + Math.sign(dx) * (adx - diag), cy = ay + Math.sign(dy) * (ady - diag);
      out.push(cx, cy);
    }
    out.push(bx, by);
  }
  return out;
}

export function map3DInputOf(o: FromRegions): Map3DInput {
  const { layer, scene, heightScale: hs } = o;
  /* Round 3 part B: the station look has its own light (dark by default, the lab mode inverted); every other world keeps the day's. */
  const station = o.island.look === 'station';
  const pal = station ? stationPalette(o.stationDark !== false) : o.palette;
  const level: M3Level = o.chosen !== null ? 3 : layer.level;
  const ink = inkOn(pal);
  /* 2026-12-19 (map round 3, §4) — the colour roles for this light: one hue = one meaning. */
  const theme = pal.dark ? 'dark' : 'light';
  const roles = Object.fromEntries((Object.keys(ROLE_HEX) as Role[]).map((k) => [k, roleColour(k, theme)])) as unknown as M3Roles;
  /** A role colour given in its dark value (routes of the story palette, paths, lessons) on this light. */
  const onLight = (c: Rgb, role: boolean | undefined): Rgb => (role === true && !pal.dark ? ROLE_LIGHT(c) : c);

  /* -- Regions ------------------------------------------------------------------------------------------------------------------ */
  const parent = new Map(layer.areas.map((a) => [a.key, a.parent] as const));
  const under = (key: string, top: string): boolean => { let k: string | null | undefined = key; for (let g = 0; g < 16 && k != null; g += 1) { if (k === top) return true; k = parent.get(k); } return false; };
  const boxes = new Map<string, [number, number, number, number]>();
  for (const a of layer.areas) {
    if (!a.leaf) continue;
    const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of a.rings) for (let i = 0; i < ring.length; i += 2) { b[0] = Math.min(b[0], ring[i]!); b[1] = Math.min(b[1], ring[i + 1]!); b[2] = Math.max(b[2], ring[i]!); b[3] = Math.max(b[3], ring[i + 1]!); }
    if (!Number.isFinite(b[0])) continue;
    for (let k: string | null | undefined = a.key, g = 0; k != null && g < 16; k = parent.get(k), g += 1) {
      const u = boxes.get(k);
      if (u === undefined) boxes.set(k, [...b]); else { u[0] = Math.min(u[0], b[0]); u[1] = Math.min(u[1], b[1]); u[2] = Math.max(u[2], b[2]); u[3] = Math.max(u[3], b[3]); }
    }
  }
  /*
    2026-12-19 (map round 3, §4) — region colour touches the ground only: four desaturated group tints (by top region), the parts of a
    group varying in lightness only (`RegionArea.hue` from the view: `wmColors.groupTint`), at most GROUP_TINT_MAX into the land —
    a little more inside the focus and with conquest, never another hue. (r9 spread OKLCh hues per sub-region: replaced.)
  */
  const kids = new Map<string | null, string[]>();
  for (const a of layer.areas) { const l = kids.get(a.parent) ?? []; l.push(a.key); kids.set(a.parent, l); }
  /*
    2026-12-19 (owner, evening, revised) — COLOUR BY FAMILY, ground by focus (`colourOf`):
      overview      every region in its top region's family colour, a little greyed (REST_C); parts of one family very close
                    (FAM_HUE ° and ± FAM_L lightness over a whole run of siblings, halved per level) — the hover lifts one (shader);
      a region      chosen: it keeps its family colour, greyed the same; its parts are not spread — the hover reveals the one under the
                    pointer (shader: fuller chroma and a little light); one level deeper the same;
      the rest      after a choice everything outside it is plain TERRAIN: the land colour (the ground shader adds its calm texture).
    Rejected: a rainbow of sub-region hues (owner: "you can't see which areas form one region"); spreading the chosen region's children
    at once (owner: discover the parts by hovering).
  */
  const own = new Map<string, Rgb>();
  const hueOfArea = (a: (typeof layer.areas)[number]): Rgb => {
    const had = own.get(a.key);
    if (had !== undefined) return had;
    const up = a.parent === null ? undefined : layer.areas.find((x) => x.key === a.parent);
    /* The group tints are given in their dark values; the station's lab mode shows them with the lightness inverted. */
    let c: Rgb = station && !pal.dark ? ROLE_LIGHT(a.hue) : a.hue;
    if (up !== undefined && !station) c = colourOf(hueOfArea(up), (kids.get(a.parent) ?? [a.key]).indexOf(a.key), (kids.get(a.parent) ?? [a.key]).length, a.level);
    else if (up !== undefined) {
      /* Siblings: the parent's colour, each a step lighter or darker (hue and saturation kept), the run kept inside 6–94 % lightness. */
      const sib = kids.get(a.parent) ?? [a.key];
      const i = sib.indexOf(a.key), n = sib.length;
      const [h, sat, L] = rgbToHsl(hueOfArea(up));
      const step = n <= 1 ? 0 : Math.min(0.07, 0.6 / (n - 1));
      let lo = L - (step * (n - 1)) / 2;
      if (lo < 0.06) lo = 0.06; else if (lo + step * (n - 1) > 0.94) lo = 0.94 - step * (n - 1);
      c = hslToRgb(h, sat, lo + step * i);
    }
    own.set(a.key, c);
    return c;
  };
  /* Point 3: the chosen region's direct children in variants of the family colour (deeper parts: their child's variant). */
  const focusKids = o.focus === null || station ? [] : (kids.get(o.focus) ?? []);
  const childOf = (key: string): string | null => { let k: string | null | undefined = key; for (let g = 0; g < 16 && k != null; g += 1) { const up = parent.get(k); if (up === o.focus) return k; k = up; } return null; };
  const restTint = (hue: Rgb, strength: number): Rgb => groundTint(hue, pal.land, pal.dark, strength);
  const variant = new Map<string, Rgb>();
  const FF = o.island.fields;
  if (focusKids.length > 1 && FF !== undefined) {
    const nk = NEAR.get(FF) ?? new Map<string, Map<string, Set<string>>>();
    NEAR.set(FF, nk);
    const near = nk.get(o.focus!) ?? childNeighbours(FF, (leaf) => childOf(leaf));
    nk.set(o.focus!, near);
    const byKey = new Map(layer.areas.map((a) => [a.key, a] as const));
    const size = (k: string) => (near.get(k)?.size ?? 0) * 1000 + (boxes.get(k) === undefined ? 0 : (boxes.get(k)![2] - boxes.get(k)![0]) * (boxes.get(k)![3] - boxes.get(k)![1]) / 1e6);
    const order = [...focusKids].sort((p, q) => size(q) - size(p) || (p < q ? -1 : 1));
    const fam = hueOfArea(byKey.get(focusKids[0]!)!);
    const strength = byKey.get(focusKids[0]!)!.strength;
    const pick = subVariants(order, near, (v) => restTint(variantOf(fam, VARIANTS[v]!), strength));
    for (const [k, v] of pick) variant.set(k, variantOf(fam, VARIANTS[v]!));
  }
  const hueShown = (a: (typeof layer.areas)[number]): Rgb => { const c = childOf(a.key); return (c === null ? undefined : variant.get(c)) ?? hueOfArea(a); };
  const tintIn = (a: (typeof layer.areas)[number], inFocus: boolean): Rgb => {
    const hue = hueShown(a);
    /* station: strength ≤ GROUP_TINT_MAX (rgView); the focus adds a third, still capped. */
    if (station) return a.dim ? tintOf({ ...a, hue }, pal) : mix(pal.land, hue, Math.min(GROUP_TINT_MAX, inFocus ? a.strength * 1.35 : a.strength));
    /* Outside a chosen region: plain terrain. */
    if (o.focus !== null && !inFocus) return pal.land;
    return restTint(hue, a.strength);
  };
  /* 2026-12-24 (order §6): a region whose foundations are still missing (or one inside it) lies paler — a share of the way back to the
     land; its name, question and entry stay. Plain terrain stays plain. */
  const pale = layer.pale !== undefined && layer.pale.size > 0 ? layer.pale : null;
  const paleIn = (key: string): boolean => { if (pale === null) return false; for (let k: string | null | undefined = key, g = 0; k != null && g < 16; k = parent.get(k), g += 1) if (pale.has(k)) return true; return false; };
  const tintShown = (a: (typeof layer.areas)[number], inFocus: boolean): Rgb => {
    const c = tintIn(a, inFocus);
    return c === pal.land || !paleIn(a.key) ? c : mix(c, pal.land, PALE_K);
  };
  const regions: M3Region[] = layer.areas.map((a) => ({
    key: a.key, parent: a.parent, depth: a.level, leaf: a.leaf, rings: a.rings, at: a.at, radius: a.radius,
    hue: hueShown(a), tint: tintShown(a, o.focus !== null && under(a.key, o.focus)), dim: a.dim, inFocus: o.focus !== null && under(a.key, o.focus), on: a.on,
    /* The bar reads conquered · begun · not yet (the 2D badge's order is the reverse); the counts that the 2D row draws as symbols stand in the line under the name. */
    name: a.name, sub: a.badge === null ? a.sub : [a.sub, a.badge.ready > 0 ? `▲${a.badge.ready}` : '', a.badge.fading > 0 ? `◇${a.badge.fading}` : ''].filter((x) => x !== '').join(' · '),
    force: a.force, badge: a.badge === null ? null : { ...a.badge, shares: [a.badge.shares[2], a.badge.shares[1], a.badge.shares[0]] }
  }));

  /* -- Towers ------------------------------------------------------------------------------------------------------------------- */
  const towers: M3Tower[] = [];
  for (const p of scene.places) {
    const nD = Math.min(p.discs.length, DISC_MAX);
    const full = (pillarHeight(p.own, p.conquered) + nD * DISC_H) * hs;
    /* 2026-12-19 (owner, evening): work heights only inside the focused deepest region (`rgView.heightsOf`); every other tower is
       small and of one height (LOW_H), whatever its progress — the regions are what matters above the deepest level. */
    const f = layer.heights.get(p.id) ?? FLAT;
    const low = f <= FLAT + 1e-6;
    const height = low ? LOW_H * hs : Math.max(f >= 0.999 ? full : full * f, p.conquered ? PLINTH * hs : 0.8 * hs);
    const satMix = p.sat === 'never' ? 0.65 : p.sat === 'partly' ? 0.35 : 0;
    const dim = (layer.dimmed?.has(p.id) ?? false) || (o.lit != null && !o.lit.has(p.id));
    const lit = mix(mix(p.color, pal.floor, satMix), pal.tint, pal.tintK);
    const share = Math.max(0, Math.min(1, p.share));
    const prio = !layer.nameable.has(p.id) && p.id !== o.chosen ? null : p.id === o.chosen ? 0 : layer.namePrio.get(p.id) ?? 3;
    towers.push({
      id: p.id, x: p.x, y: p.y, r: p.r * o.pillarWidth, label: layer.towerLabel?.(p.id) ?? p.label, height,
      discs: !low && f >= 0.999 ? nD : 0, discH: DISC_H * hs, colour: dim ? grey(lit, pal.floor) : lit, wash: satMix,
      conquered: p.conquered, levels: p.levels, level: p.level, share, band: oklch(0.7, 0.17, scoreHue(share)),
      perfect: p.perfect, due: p.due ? DUE_STEP[dueLevel(p.dueShare)] : null, dim,
      /* 2026-12-25 (the conquered look): how well it is held — its banner's colour (`m3Banner.ts`). */
      ...(p.conquered ? { held: layer.held?.get(p.id) ?? heldOfPlace(p) } : {}),
      attackable: layer.attackable.has(p.id), pick: layer.pickTowers?.has(p.id) === true, namePrio: prio,
      ...(station ? { light: lightOf(p.conquered, p.due || layer.owner?.(p.id) === 'contested', p.sat) } : {})
    });
  }

  /* -- Labs and buildings --------------------------------------------------------------------------------------------------------- */
  const labs: M3Lab[] = [];
  const buildings: M3Building[] = [];
  /* 2026-12-25 (owner) — a story or laboratory not open yet keeps its own building and gets a small lock (`Map3D` overlay). */
  const shut = (id: string): { closed?: true } => (layer.closed?.has(id) === true ? { closed: true } : {});
  for (const b of layer.buildings) {
    if (b.kind === 'lab') {
      /* 2026-12-22 (order C.8): every laboratory the same house; only its stage (what the learner has rebuilt) differs. */
      labs.push({ id: b.id, x: b.x, y: b.y, name: b.name, stage: clampStage(o.labStages?.get(b.id) ?? 0), dim: b.dim, pick: b.pick, named: b.low3d, ...shut(b.id) });
      continue;
    }
    const kind = b.kind === 'lesson' ? 'lesson' : 'story';
    const colour = kind === 'lesson' ? roles.klass : b.colour ?? roles.story;
    buildings.push({ id: b.id, kind, x: b.x, y: b.y, colour, dim: b.dim, pick: b.pick, name: b.name, target: { kind: 'building', id: b.id }, ...(b.hub === undefined ? {} : { hub: b.hub }), ...shut(b.id) });
  }
  /* r7 phase 2 — a route whose start has no symbol at this level gets its gate there (the 2D map's start flag): never a line without a sign. */
  for (const rt of layer.routes) {
    if (rt.sign !== true || rt.points.length < 2) continue;
    buildings.push({ id: `~sign:${rt.id}`, kind: 'story', x: rt.points[0]!, y: rt.points[1]!, colour: onLight(rt.colour, rt.role), dim: false, pick: layer.pickRoads, name: '', target: { kind: 'route', id: rt.id }, ...shut(rt.id) });
  }
  /* 2026-12-25 — a closed story whose sign stands nowhere else here: its gate with the lock where it begins (a tap opens its box). */
  for (const sg of layer.startSigns ?? []) {
    if (layer.closed?.has(sg.id) !== true || station) continue;
    buildings.push({ id: `~begin:${sg.id}`, kind: 'story', x: sg.x, y: sg.y, colour: sg.colour, dim: false, pick: true, name: '', target: { kind: 'building', id: sg.id }, closed: true });
  }
  /* Round 3 part B: with hubs the world's hub IS Start (drawn as a hub; its tap is Start's). */
  const worldHub = (layer.hubs ?? []).some((h) => h.key === '~start');
  if (layer.start !== null && !worldHub) buildings.push({ id: '~start', kind: 'start', x: layer.start[0], y: layer.start[1], colour: pal.surface, dim: false, pick: true, name: '', target: { kind: 'start' } });
  const chain = layer.chain;

  /* -- Ribbons ----------------------------------------------------------------------------------------------------------------------- */
  /*
    2026-12-24 (order "information above the thing", §5) — PATHS HAVE TWO STATES (`m3Own.pathLook`, the same numbers as the 2D picture):
      trodden   not walked yet — brown earth (a laboratory's road from a tower not yet conquered too)
      paved     walked (`SceneLane.style === 'walked'`; an attack-conquest never paves) — light stone with a kerb (Start's roads, a
                laboratory's open road)
    Nothing chosen: every path in full, stepping back only where the ground still shows group colours (`onTint`: on grass and on what
    is mine fully). Once something is chosen (a tower, a route, a flow) the paths that are not part of it step back (PATH_BACK); the
    shown way keeps its material, full and a little wider, with a gold edge; the chosen path (`layer.chosenPath`, its box open) keeps
    its material, wider, with a light edge. The station keeps its own colours (traces), the two states as dashed and solid.
    Replaces r9's see-through paths (QUIET 0.25) and the lean to one orange (2026-12-20).
  */
  const strongSet = new Set([...layer.lanesShown, ...(o.route ?? [])]);
  const chosenSome = chain !== null || strongSet.size > 0 || layer.routes.some((rt) => rt.strong);
  const look = pathLook(pal.dark);
  const calm = chosenSome ? PATH_BACK : PATH_SOFT;
  const chosenPath = layer.chosenPath ?? null;
  /* 2026-12-24 (§5): a line is a pick target only while it is one of the chosen tower's own paths (`pathPick`); a host without
     `pathPick` keeps the older rule (`pickRoads`: lines only in a deepest region). */
  const pickable = (id: string): boolean => (layer.pathPick !== undefined ? layer.pathPick.has(id) : layer.pickRoads === true);
  const ribbons: M3Ribbon[] = [];
  /** 2026-12-25: a strand several paths share is this much wider (a trunk). */
  const TRUNK_K = 1.2;
  /** One path ribbon of either material (`strong`: on the shown way; `chosen`: its box is open). */
  const path = (key: string, kind: M3Ribbon['kind'], points: readonly number[], paved: boolean, strong: boolean, chosen: boolean, rank: number, target: M3Ribbon['target'], fade = 1, wide = 1): M3Ribbon => {
    const w = (paved ? PATH_W.paved : PATH_W.trodden) * (chosen ? PATH_W.chosenK : strong ? 1.25 : 1) * wide;
    const lit = strong || chosen;
    if (station) {
      return { key, kind, points, colour: paved ? mix(roles.chain, ink, 0.35) : mix(pal.land, roles.structure, 0.85), width: w * 0.8, style: paved ? 'solid' : 'dash',
        strength: lit ? 1 : paved ? Math.max(calm * 0.9, 0.04) : calm * 0.5, casing: lit, ...(chosen ? { edge: look.chosenEdge } : strong ? { edge: roles.choice } : {}), rank, target };
    }
    return { key, kind, points, colour: paved ? look.paved : look.trodden, width: w, style: 'solid', material: paved ? 'paved' : 'trodden', strength: lit ? 1 : calm * fade,
      casing: lit, ...(chosen ? { edge: look.chosenEdge } : strong ? { edge: roles.choice } : {}), ...(lit ? {} : { onTint: PATH_ON_TINT }), rank: chosen ? rank + 4 : rank, target };
  };
  /*
    2026-12-25 (owner: "these three paths are next to each other, then combine them … these paths aren't everywhere") — THE TRAILS. With
    `scene.trails` (the region map, `rgTrails.ts`) every strand of ground is ONE ribbon for every road and lane on it: a shared trunk
    never darkens by overlapping see-through ribbons, and it is a little wider (TRUNK_K) where several paths share it. A strand takes
    the strongest of what runs on it — shown or chosen if any is (a chosen tower's own path keeps its whole trunk in full), paved if
    any is walked, the least faded (`layer.pathFade`: calm paths fade away from the focus) — and is tapped as the chosen pickable
    lane, else the shown one, else the first. The station and hosts without trails draw every road and lane as its own ribbon.
    Start's roads and the harbours' are paved; a laboratory's road from a tower not yet conquered is trodden (2026-12-23, ledger L9).
  */
  type Item = { readonly id: string; readonly kind: 'road' | 'lane'; readonly points: readonly number[]; readonly trail: number; readonly paved: boolean; readonly strong: boolean; readonly chosen: boolean; readonly rank: number; readonly target: M3Ribbon['target']; readonly fade: number };
  const items: Item[] = [];
  const fadeOf = (trail: number): number => (trail < 0 ? 1 : layer.pathFade?.[trail] ?? 1);
  for (const r of layer.roads) items.push({ id: `road:${r.key}`, kind: 'road', points: r.points, trail: r.trail ?? -1, paved: r.overgrown !== true, strong: false, chosen: false, rank: 0, target: null, fade: fadeOf(r.trail ?? -1) });
  if (layer.level > 0) {
    scene.lanes.forEach((l: SceneLane, i) => {
      const strong = l.sections.some((s) => strongSet.has(s));
      if (!strong && !layer.faintLanes) return;
      if (layer.dimLanes !== null && l.sections.every((s) => layer.dimLanes!.has(s)) && !strong) return;
      const chosen = chosenPath !== null && (l.section === chosenPath || l.sections.includes(chosenPath));
      const trail = scene.trails?.laneTrail[i] ?? -1;
      items.push({ id: l.section, kind: 'lane', points: l.points, trail, paved: l.style === 'walked', strong, chosen, rank: strong ? 5 : 1, target: pickable(l.section) ? { kind: 'lane', id: l.section } : null, fade: strong || chosen ? 1 : fadeOf(trail) });
    });
  }
  const trails = station ? undefined : scene.trails;
  const onTrail = new Map<number, Item[]>();
  for (const it of items) {
    if (trails !== undefined && it.trail >= 0) { const l = onTrail.get(it.trail); if (l === undefined) onTrail.set(it.trail, [it]); else l.push(it); continue; }
    if (it.fade <= 0) continue;
    ribbons.push(path(it.kind === 'road' ? it.id : `lane:${it.id}`, it.kind, it.points, it.paved, it.strong, it.chosen, it.rank, it.target, it.fade));
  }
  if (trails !== undefined && onTrail.size > 0) {
    trails.strands.forEach((st, n) => {
      const on: Item[] = [];
      let carried = 0;
      for (const m of st.members) { const l = onTrail.get(m); if (l !== undefined) { on.push(...l); carried += 1; } }
      if (on.length === 0) return;
      const strong = on.some((x) => x.strong), chosen = on.some((x) => x.chosen), fade = Math.max(...on.map((x) => x.fade));
      if (fade <= 0) return;
      const target = (on.find((x) => x.chosen && x.target !== null) ?? on.find((x) => x.strong && x.target !== null) ?? on.find((x) => x.target !== null))?.target ?? null;
      const r = path(`trail:${n}`, on.every((x) => x.kind === 'road') ? 'road' : 'lane', st.points, on.some((x) => x.paved), strong, chosen, Math.max(...on.map((x) => x.rank)), target, fade, carried > 1 ? TRUNK_K : 1);
      ribbons.push({ ...r, paths: on.map((x) => x.id) });
    });
  }
  /* 2026-12-25: the calm stories from their net (`layer.routeStrands`), every stretch once — faded round the focus, a shared trunk wider;
     tapped as the first story on it that answers a tap now. The station keeps one ribbon per route. */
  const byStrands = !station && layer.routeStrands !== undefined;
  if (byStrands) layer.routeStrands!.forEach((st, n) => {
    const id = st.ids.find((x) => pickable(x));
    const r = path(`rstrand:${n}`, 'route', st.points, false, false, false, 2, id === undefined ? null : { kind: 'route', id }, st.fade, st.ids.length > 1 ? TRUNK_K : 1);
    ribbons.push({ ...r, paths: st.ids });
  });
  for (const rt of layer.routes) {
    if (rt.points.length < 4) continue;
    const chosen = chosenPath !== null && rt.id === chosenPath;
    if (byStrands && !rt.strong && !chosen && rt.net !== undefined) continue;
    const pts = offsetLine(rt.points, rt.offsets, rt.strong ? 7 : 4.5), target = pickable(rt.id) ? { kind: 'route' as const, id: rt.id } : null;
    /* A route not chosen is a path like every other (trodden: a story's way says nothing of what was walked); a strong one shows its own colour. */
    if (!rt.strong) { ribbons.push(path(`route:${rt.id}`, 'route', pts, false, false, chosen, 2, target)); continue; }
    ribbons.push({ key: `route:${rt.id}`, kind: 'route', points: pts, colour: onLight(rt.colour, rt.role), width: chosen ? 6.5 * PATH_W.chosenK : 6.5, style: 'solid', strength: 1, casing: true, ...(chosen ? { edge: look.chosenEdge } : {}), rank: 6, target });
  }
  if (chain !== null) {
    chain.links.forEach((l, i) => {
      const pts = [l.a[0], l.a[1], l.b[0], l.b[1]];
      if (l.up) ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: roles.chain, width: 2.4, style: 'dash', strength: 0.45, casing: false, rank: 3, target: null });
      else ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: l.near ? mix(roles.chain, ink, 0.25) : roles.chain, width: l.near ? 4 : 3, style: 'solid', strength: l.near ? 1 : 0.85, casing: true, rank: l.near ? 4 : 3, target: null });
      if (chain.wayOnGround && l.way) ribbons.push({ key: `way:${i}`, kind: 'way', points: pts, colour: roles.choice, width: 6, style: 'solid', strength: 1, casing: true, rank: 7, target: null });
    });
  }
  /*
    Round 3 part B — the chosen lab's docking lines (to what it needs solid, to what it uses dashed): only while it is chosen (the
    layer has none otherwise). The focused hub's spokes: thin lines to its region's towers, under the plaza.
  */
  (layer.docks ?? []).forEach((d, i) => ribbons.push({ key: `dock:${i}`, kind: 'chain', points: [d.a[0], d.a[1], d.b[0], d.b[1]], colour: mix(roles.chain, ink, 0.2), width: 2.2, style: d.need ? 'solid' : 'dash', strength: 0.9, casing: false, rank: 4, target: null }));
  for (const h of layer.hubs ?? []) if (h.focused) h.spokes.forEach((p, i) => ribbons.push({ key: `spoke:${h.key}:${i}`, kind: 'chain', points: [h.x, h.y, p[0], p[1]], colour: mix(pal.land, roles.chain, 0.8), width: 1.1, style: 'solid', strength: 0.55, casing: false, rank: 0, target: null }));
  /* Round 3 part B (§3): in the station every trace runs at 0, 45 or 90 degrees, thinner (circuit-board style). */
  const traces = !station ? ribbons : ribbons.map((r) => ({ ...r, points: r.kind === 'chain' && r.points.length === 4 && !r.key.startsWith('spoke:') ? octilinear(r.points, 0) : r.key.startsWith('spoke:') ? r.points : octilinear(r.points, 9), width: r.width * (r.kind === 'way' ? 0.62 : 0.55) }));
  /* r9: no outline strip round the focused region — its parts' own colours and the ground's border lines (drawn in the terrain itself,
     never broken by the relief) mark it; the strip floated and broke into pieces on the terraces. */

  /* -- 2026-12-19: hubs (fields only; the 3D side draws them) ----------------------------------------------------------------- */
  const areaAt = new Map(layer.areas.map((a) => [a.key, a] as const));
  const above = new Set<string>(o.focus === null ? [] : ['~start']);
  for (let k = o.focus, g = 0; k != null && g < 16; k = parent.get(k) ?? null, g += 1) above.add(k);
  const vivid = (c: Rgb): Rgb => { const [h, s, l] = rgbToHsl(c); return hslToRgb(h, Math.max(s, 0.75), Math.max(0.45, Math.min(0.6, l))); };
  const hubs: M3Hub[] = (layer.hubs ?? []).map((h) => ({
    ...(!above.has(h.key) ? {} : { lift: h.key === o.focus ? 2 as const : 1 as const, ...(areaAt.has(h.key) ? { gem: vivid(hueShown(areaAt.get(h.key)!)) } : {}) }),
    key: h.key, x: h.x, y: h.y, r: h.r, ring: h.ring, level: h.level, rank: h.rank, group: h.group, name: h.name,
    shares: [h.shares[2], h.shares[1], h.shares[0]], done: h.done, total: h.total, intro: h.intro ?? null, dim: h.dim, pick: h.pick,
    focused: h.focused, emph: h.emph ?? (h.dim ? 0 : 1), spokes: h.spokes, target: h.key === '~start' ? { kind: 'start' } : { kind: 'hub', key: h.key }
  }));

  /* -- Figures, ground, relief -------------------------------------------------------------------------------------------------- */
  /* Who comes, and round what they build: the chosen tower — or the selected region's centre (round its ring and what stands on it);
     2026-12-25 (the owner) — or the tower looked at closely, nothing chosen (`MusterMark.tower`): round that tower, as when chosen. */
  const muster = chain === null ? layer.muster ?? null : null, come = chain ?? muster;
  const toTower = chain !== null ? chain.tower : muster?.tower ?? null;
  const at = toTower === null ? undefined : towers.find((x) => x.id === toTower);
  const gather = toTower !== null ? toTower : muster !== null ? `hub:${muster.key}` : null;
  const wallR = toTower === null && muster !== null ? muster.ring + HUB_WALL : at?.r ?? TOWER_R;
  const posts = come === null ? [] : wallOf({ x: come.at[0], y: come.at[1], r: wallR }, come.helpers.map((h) => ({ x: h.path[0]!, y: h.path[1]!, near: h.near, state: h.state })), come.per,
    wallBars(come.at, wallR, [...towers.filter((x) => x.id !== toTower).map((x) => [x.x, x.y, x.r] as const), ...(layer.hubs ?? []).filter((h) => h.key !== muster?.key).map((h) => [h.x, h.y, h.r] as const)]));
  const figures: M3Figure[] = come === null ? [] : come.helpers.map((h, i) => ({ post: posts[i]!, key: `${gather}:${h.id}:${i}`, home: h.id, state: h.state, path: h.path, delay: Math.min(700, i * 28) }));
  let g = GROUNDS.get(scene.ground);
  if (g === undefined) { g = groundOf(scene.ground); GROUNDS.set(scene.ground, g); }
  /* Round 4 (§4): the relief is the prerequisites' (static, every learner the same). 2026-12-19 (owner, evening): nothing of the
     learner's progress reaches the terrain — the effort lens (the relief of tower heights) was removed; no fields: no relief. */
  const F = o.island.fields;
  const relief0 = !layer.relief || F === undefined ? null : reliefFromFields(keptFields(F, o.island), reliefBoxOf(scene, F.spacing), hs, seedOf(o.island.shape ?? o.island.hash), !station);
  /* Owner 2026-12-19: ONE amplitude per world, the same for every focus and zoom (was ampOf(ampRef, level): calmer hills and a higher
     massif at the island). Station: the whole relief scaled down (reference and amplitude together: low, quiet). */
  const relief = relief0 === null || !station ? relief0 : { ...relief0, ampRef: relief0.ampRef * STATION_RELIEF };
  const ownership = F === undefined ? undefined : ownOf(F, scene, layer.owner, o.labStages);
  const box: Box = o.island.box;
  const focusBox = o.focus === null ? null : boxes.get(o.focus) ?? null;
  /* Point 9: a walker per story with towers in this view — the focused region and about half its size round it, what the camera
     shows (at most the desktop's number; the phone draws fewer). */
  const seen: Box | null = focusBox === null ? null : (() => { const e = 0.5 * Math.max(focusBox[2] - focusBox[0], focusBox[3] - focusBox[1]); return [focusBox[0] - e, focusBox[1] - e, focusBox[2] + e, focusBox[3] + e]; })();
  const towerAt = new Set(scene.places.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
  /* 2026-12-24 (GUARDIANS-ORDER §7): a person's lock shows at any distance while the focus lies inside her story's region (`storyHere`). */
  const walkers = station ? [] : walkersOf(layer.wanderers ?? layer.routes, (x, y) => towerAt.has(`${Math.round(x)},${Math.round(y)}`), seen, 'desktop', storyHere(layer, scene, F, o.focus));
  /* 2026-12-24 (GUARDIANS-ORDER §3–§6): the guardians on the towers here, their gathering, the light along the paths, who gave way. */
  const guardians = station ? undefined : guardiansFor(layer, scene, towers, F);
  return {
    hash: o.island.hash, ...(o.island.shape === undefined ? {} : { shape: o.island.shape }), box, level, focus: o.focus, focusBox, palette: pal,
    land: g.land, ...(g.territory.length === 0 ? {} : { territory: g.territory }), beach: BEACH, relief, reliefAmp: relief === null ? 0 : relief.ampRef,
    regions, towers, labs, buildings, ribbons: traces, laneLines: new Map(items.filter((x) => x.kind === 'lane').map((x) => [x.id, x.points] as const)),
    connectors: layer.connectors.map((c) => ({ key: c.key, x: c.x, y: c.y, angle: c.angle, weight: c.weight, dir: c.dir })),
    figures, ...(walkers.length === 0 ? {} : { walkers }), gather, stops: layer.stops, trees: station ? [] : g.trees, start: layer.start, nameBudget: layer.nameBudget,
    chosen: o.chosen, goal: o.goal,
    ...(o.island.look === undefined ? {} : { look: o.island.look }), ...(station ? { lattice: (o.island.scale ?? SCALE) * CELL } : {}), hubs, roles,
    /* Owner 2026-12-19: the ground is flat under every hub and thing of the island at every focus (one ground for every level). */
    ...(o.island.hubs === undefined || o.island.anchors === undefined ? {} : { padsAt: [
      ...[...o.island.hubs.values()].map((h): M3PadAt => ({ x: h.x, y: h.y, kind: 'hub', r: h.ring })),
      ...[...o.island.anchors.values()].map((a): M3PadAt => ({ x: a.x, y: a.y, kind: a.hub !== undefined ? 'sat' : a.kind === 'lab' ? 'lab' : 'building' }))
    ] }),
    ...(F === undefined ? {} : { fields: F }), ...(ownership === undefined ? {} : { own: ownership }),
    /* 2026-12-24 (order §3, §7): the ring round the thing whose box is open, the glow at the thing of the next step (both on the ground). */
    ...(layer.mark == null ? {} : { mark: { x: layer.mark.x, y: layer.mark.y, r: layer.mark.r } }), ...(layer.next == null ? {} : { next: { x: layer.next.x, y: layer.next.y } }),
    ...(guardians === undefined ? {} : { guardians })
  };
}

/* -- 2026-12-24 (GUARDIANS-ORDER) — the guardians and the people's locks ------------------------------------------------------------ */

/** Field index per tower (one map per fields object). */
const FIELD_OF = new WeakMap<object, Map<string, number>>();
const fieldIndex = (F: M3Fields): Map<string, number> => { let m = FIELD_OF.get(F); if (m === undefined) { m = new Map(F.towers.map((id, i) => [id, i] as const)); FIELD_OF.set(F, m); } return m; };

/**
 * Whether the focus lies inside a story's region (her lock shows at any distance there): the host's `RouteMark.region`, else the
 * smallest region holding all the towers on her way (`m3Guardians.storyRegion`, the towers' deepest regions from the fields).
 */
export function storyHere(layer: RegionLayer, scene: Scene, F: M3Fields | undefined, focus: string | null): (id: string) => boolean {
  if (focus === null) return () => false;
  const parent = new Map(layer.areas.map((a) => [a.key, a.parent] as const));
  const under = (key: string, top: string): boolean => { for (let k: string | null | undefined = key, g = 0; k != null && g < 16; k = parent.get(k), g += 1) if (k === top) return true; return false; };
  const idAt = new Map(scene.places.map((p) => [`${Math.round(p.x)},${Math.round(p.y)}`, p.id] as const));
  const fi = F === undefined ? null : fieldIndex(F);
  const routes = layer.wanderers ?? layer.routes;
  return (id) => {
    const rt = routes.find((r) => r.id === id);
    if (rt === undefined) return false;
    let reg = rt.region;
    if (reg === undefined) {
      if (F === undefined || fi === null) return false;
      const ids: string[] = [];
      for (let i = 0; i + 1 < rt.points.length; i += 2) { const t = idAt.get(`${Math.round(rt.points[i]!)},${Math.round(rt.points[i + 1]!)}`); if (t !== undefined) ids.push(t); }
      reg = storyRegion(ids, (t) => { const k = fi.get(t); return k === undefined ? null : F.leaf[k]; }, (k) => parent.get(k));
    }
    return reg != null && under(focus, reg);
  };
}

/**
 * The guardians of the 3D input (`m3Guardians.guardiansOf`): the towers here, a gathering's centre kept clear (a tower, a hub's ring).
 * The simple map builds its own with the same call (its towers: radius and height in the same units, no fields).
 */
export function guardiansFor(layer: RegionLayer, scene: Scene, towers: readonly Pick<M3Tower, 'id' | 'x' | 'y' | 'r' | 'height'>[], F: M3Fields | undefined): Map3DInput['guardians'] {
  if (layer.guardians === undefined && layer.gaveWay === undefined && layer.lightRun == null) return undefined;
  const byId = new Map(towers.map((t) => [t.id, t] as const));
  const fi = F === undefined ? null : fieldIndex(F);
  return guardiansOf(layer, (id) => { const t = byId.get(id); return t === undefined ? null : { x: t.x, y: t.y, r: t.r, h: t.height }; }, scene.lanes,
    (x, y) => {
      const t = towers.find((q) => Math.hypot(q.x - x, q.y - y) < 4);
      if (t !== undefined) return t.r * 1.5 + 4;
      const h = (layer.hubs ?? []).find((q) => Math.hypot(q.x - x, q.y - y) < 4);
      return h !== undefined ? h.ring + HUB_SAT + 6 : 34;
    },
    F === undefined || fi === null ? undefined : (id) => { const k = fi.get(id); return k === undefined ? null : F.rings[k] ?? null; });
}

/** Round 3 part B: a station tower's light — conquered (fading while it needs revision), else outline only until it was ever seen. */
export function lightOf(conquered: boolean, fading: boolean, sat: 'never' | 'partly' | string): M3TowerLight {
  if (conquered) return fading ? 'fading' : 'conquered';
  return sat === 'never' ? 'unexplored' : 'discovered';
}

/* Feedback 2026-12-19 (point 11): the fields with what stands on them (the slope strips keep clear of it) — one object per fields. */
const KEPT = new WeakMap<object, ReliefFields>();
function keptFields(F: M3Fields, island: FromRegions['island']): ReliefFields {
  let k = KEPT.get(F);
  if (k === undefined) {
    /* 2026-12-23: a laboratory's seat keeps its whole plot flat (one size, `LAB.flat`), a tower's its own disc. */
    const lab0 = F.firstLab ?? Infinity;
    const keep: [number, number, number][] = F.seat.map((p, i) => [p[0], p[1], i >= lab0 ? LAB.flat : TOWER_R * TOWER_FLAT]);
    for (const h of island.hubs?.values() ?? []) keep.push([h.x, h.y, h.ring + 26]);
    for (const a of island.anchors?.values() ?? []) keep.push([a.x, a.y, a.kind === 'lab' && a.hub === undefined ? LAB.flat : 34]);
    k = { ...F, keep };
    KEPT.set(F, k);
  }
  return k;
}

/** The box the relief grid covers: the scene's extent plus a margin (as the relief of effort). */
function reliefBoxOf(scene: Scene, spacing: number): Box {
  const e = scene.extent, pad = 40 + 3 * spacing;
  return [e.cx - e.radius - pad, e.cy - e.radius - pad, e.cx + e.radius + pad, e.cy + e.radius + pad];
}

/**
 * 2026-12-19 (map round 4, §5) — THE LEARNER'S OWNERSHIP of every field: the view's word (`RegionLayer.owner`, from the world model:
 * held / contested = needs revision / lost = was mine / new), else the classic state (conquered → held, with cards due → contested).
 * The plot before conquest = the share of the tower's own questions mastered (in twentieths, so a tiny change rebuilds nothing).
 */
export function ownOf(F: M3Fields, scene: Scene, owner: ((id: string) => M3OwnState) | undefined, labStages?: ReadonlyMap<string, number>): M3Own {
  /* 2026-12-23: a laboratory's field is held once the house is finished; before, its plot is the share of the ten stages rebuilt. */
  const lab0 = F.firstLab ?? Infinity;
  const stageOf = (i: number): number => clampStage(labStages?.get(F.towers[i]!) ?? 0);
  const state: M3OwnState[] = F.towers.map((id, i) => {
    if (i >= lab0) return stageOf(i) >= 10 ? 'held' : 'new';
    const w = owner?.(id);
    if (w !== undefined) return w;
    const p = scene.byId.get(id);
    return p === undefined ? 'new' : p.conquered ? (p.due ? 'contested' : 'held') : 'new';
  });
  const share = F.towers.map((id, i) => {
    if (state[i] === 'held' || state[i] === 'contested') return 1;
    if (i >= lab0) return Math.round((stageOf(i) / 10) * 20) / 20;
    const p = scene.byId.get(id);
    if (p === undefined) return 0;
    const k = p.knowledge, all = k.known + k.learning + k.faded;
    return all > 0 ? Math.round((k.known / all) * 20) / 20 : 0;
  });
  return { key: `${state.map((s) => s[0]).join('')}|${share.map((v) => Math.round(v * 20).toString(36)).join('')}`, state, share };
}
