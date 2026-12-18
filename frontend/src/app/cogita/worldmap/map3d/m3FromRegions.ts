/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S INPUT FROM WHAT THE REGIONS VIEW ALREADY HAS, pure (main chunk): the island, the region layer
 * (`regionLayerOf`), the scene (`viewScene`) and the light. The ONLY file of `map3d/` that reads the regions model — everything else
 * reads `Map3DInput`. Meaning stays as in the concept: tower height = effort (own part + one disc per missing prerequisite), level
 * ring and flag = conquest, washed colour = needs refreshing, the relief = effort.
 * <code>
 *   heights   the layer's factor per tower × the classic full height; at the island only attackable towers stand (medium), the rest
 *             are flat stubs; a conquered tower is a low plinth with its flag
 *   ribbons   Start's roads, the flow lanes (faint at levels 1–2, strong on the shown way), the routes of the layers (side by side
 *             where they share a stretch), the chosen tower's foundation and its whole way, the focused region's outline
 * </code>
 */

import { scoreHue } from '../../scoreColour';
import { mix, oklch } from '../wmColors';
import type { MapPalette } from '../wmDaylight';
import { islandOf as groundOf } from '../wmIsland';
import { dueLevel, type Scene } from '../wmScene';
import { pillarHeight } from '../wmState';
import { FLAT, MEDIUM, inkOn, tintOf, type RegionLayer } from '../regions/rgDraw';
import { reliefOf } from '../regions/rgEffort';
import type { Island } from '../regions/rgIsland';
import { BEACH } from '../wmIsland';
import type { Box, M3Building, M3Figure, M3Lab, M3Level, M3Region, M3Relief, M3Ribbon, M3Tower, Map3DInput, Rgb } from './m3Types';

/** The classic numbers (WorldPillars): one disc's height, at most 40 discs, a flat stub, the relief's reference and hill height. */
export const DISC_H = 7;
export const DISC_MAX = 40;
const FLAT_H = 2.6;
const RELIEF_REF = 150;
/** The relief's height (world units, before the height scale): high at the island and in a region of regions, lower among towers. */
export const RELIEF_HIGH = 18;
export const RELIEF_LOW = 10;
/** A conquered tower: a low plinth this high (world units). */
const PLINTH = 2;

export interface FromRegions {
  readonly island: Pick<Island, 'hash' | 'box' | 'home'>;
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
  /** A lab's seals: how many towers it needs and how many of them are conquered. */
  readonly labInfo?: (id: string) => { readonly total: number; readonly broken: number } | undefined;
}

/* Cached per object: the ground's discs and trees, the relief of a scene. */
const GROUNDS = new WeakMap<object, ReturnType<typeof groundOf>>();
const RELIEFS = new WeakMap<Scene, { readonly hs: number; readonly r: M3Relief }>();

const grey = (c: Rgb, floor: Rgb): Rgb => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return mix([l, l, l], floor, 0.45); };
const DUE_STEP = { few: 'few', some: 'some', many: 'many' } as const;

/** The relief of a scene (as the regions view's ground computes it): per tower a hill as high as its full height. */
export function reliefOfScene(scene: Scene, hs: number): M3Relief {
  const had = RELIEFS.get(scene);
  if (had !== undefined && had.hs === hs) return had.r;
  const e = scene.extent;
  const pts = scene.places.map((p) => ({ x: p.x, y: p.y, h: (pillarHeight(p.own, p.conquered) + Math.min(p.discs.length, DISC_MAX) * DISC_H) * hs }));
  const r = reliefOf(pts, [e.cx - e.radius - 40, e.cy - e.radius - 40, e.cx + e.radius + 40, e.cy + e.radius + 40], RELIEF_REF * hs);
  RELIEFS.set(scene, { hs, r });
  return r;
}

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

export function map3DInputOf(o: FromRegions): Map3DInput {
  const { layer, scene, palette: pal, heightScale: hs } = o;
  const level: M3Level = o.chosen !== null ? 3 : layer.level;
  const ink = inkOn(pal);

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
  const regions: M3Region[] = layer.areas.map((a) => ({
    key: a.key, parent: a.parent, depth: a.level, leaf: a.leaf, rings: a.rings, at: a.at, radius: a.radius,
    hue: a.hue, tint: tintOf(a, pal), dim: a.dim, inFocus: o.focus !== null && under(a.key, o.focus), on: a.on,
    /* The bar reads conquered · begun · not yet (the 2D badge's order is the reverse); the counts that the 2D row draws as symbols stand in the line under the name. */
    name: a.name, sub: a.badge === null ? a.sub : [a.sub, a.badge.ready > 0 ? `▲${a.badge.ready}` : '', a.badge.fading > 0 ? `◇${a.badge.fading}` : ''].filter((x) => x !== '').join(' · '),
    force: a.force, badge: a.badge === null ? null : { ...a.badge, shares: [a.badge.shares[2], a.badge.shares[1], a.badge.shares[0]] }
  }));

  /* -- Towers ------------------------------------------------------------------------------------------------------------------- */
  const towers: M3Tower[] = [];
  for (const p of scene.places) {
    const nD = Math.min(p.discs.length, DISC_MAX);
    const full = (pillarHeight(p.own, p.conquered) + nD * DISC_H) * hs;
    let f = layer.heights.get(p.id) ?? FLAT;
    /* Part F: on the whole island only the attackable towers stand. */
    if (layer.level === 0 && layer.attackable.has(p.id)) f = Math.max(f, MEDIUM);
    const target = f >= 0.999 ? full : f <= FLAT + 1e-6 ? Math.min(full, FLAT_H * hs) : full * f;
    const height = Math.max(target, p.conquered ? PLINTH * hs : 0.8 * hs);
    const satMix = p.sat === 'never' ? 0.65 : p.sat === 'partly' ? 0.35 : 0;
    const dim = (layer.dimmed?.has(p.id) ?? false) || (o.lit != null && !o.lit.has(p.id));
    const lit = mix(mix(p.color, pal.floor, satMix), pal.tint, pal.tintK);
    const share = Math.max(0, Math.min(1, p.share));
    const prio = !layer.nameable.has(p.id) && p.id !== o.chosen ? null : p.id === o.chosen ? 0 : layer.namePrio.get(p.id) ?? 3;
    towers.push({
      id: p.id, x: p.x, y: p.y, r: p.r * o.pillarWidth, label: layer.towerLabel?.(p.id) ?? p.label, height,
      discs: f >= 0.999 ? nD : 0, discH: DISC_H * hs, colour: dim ? grey(lit, pal.floor) : lit, wash: satMix,
      conquered: p.conquered, levels: p.levels, level: p.level, share, band: oklch(0.7, 0.17, scoreHue(share)),
      perfect: p.perfect, due: p.due ? DUE_STEP[dueLevel(p.dueShare)] : null, dim,
      attackable: layer.attackable.has(p.id), pick: layer.level > 0, namePrio: prio
    });
  }

  /* -- Labs and buildings --------------------------------------------------------------------------------------------------------- */
  const labs: M3Lab[] = [];
  const buildings: M3Building[] = [];
  for (const b of layer.buildings) {
    if (b.kind === 'lab') {
      const info = o.labInfo?.(b.id);
      const total = info?.total ?? (b.defenders?.length ?? 0);
      const broken = info?.broken ?? (b.state === 'closed' ? 0 : total);
      labs.push({ id: b.id, x: b.x, y: b.y, name: b.name, state: b.state ?? 'closed', seals: Math.max(total, 1), broken: Math.min(broken, Math.max(total, 1)), defenders: b.defenders ?? [], dim: b.dim, pick: b.pick, big: b.low3d });
      continue;
    }
    const kind = b.kind === 'lesson' ? 'lesson' : b.kind === 'path' ? 'path' : 'story';
    buildings.push({ id: b.id, kind, x: b.x, y: b.y, colour: b.colour ?? pal.lit, dim: b.dim, pick: b.pick, name: b.name, target: { kind: 'building', id: b.id } });
  }
  /* r7 phase 2 — a route whose start has no symbol at this level gets its gate there (the 2D map's start flag): never a line without a sign. */
  for (const rt of layer.routes) {
    if (rt.sign !== true || rt.points.length < 2) continue;
    buildings.push({ id: `~sign:${rt.id}`, kind: 'story', x: rt.points[0]!, y: rt.points[1]!, colour: rt.colour, dim: false, pick: true, name: '', target: { kind: 'route', id: rt.id } });
  }
  if (layer.start !== null) buildings.push({ id: '~start', kind: 'start', x: layer.start[0], y: layer.start[1], colour: pal.surface, dim: false, pick: true, name: '', target: { kind: 'start' } });
  const chain = layer.chain;
  if (chain !== null && chain.helpers.length > 0) {
    const t = scene.byId.get(chain.tower);
    const r = (t?.r ?? 28) * o.pillarWidth;
    buildings.push({ id: `~fire:${chain.tower}`, kind: 'campfire', x: chain.at[0] + r + 16, y: chain.at[1] - r * 0.4, colour: [255, 170, 60], dim: false, pick: false, name: '', target: null });
  }

  /* -- Ribbons ----------------------------------------------------------------------------------------------------------------------- */
  const ribbons: M3Ribbon[] = [];
  const faintInk = mix(pal.land, ink, 0.22);
  for (const r of layer.roads) ribbons.push({ key: `road:${r.key}`, kind: 'road', points: r.points, colour: faintInk, width: 3.2, style: 'solid', strength: 0.5, casing: false, rank: 0, target: null });
  if (layer.level > 0) {
    const strongSet = new Set([...layer.lanesShown, ...(o.route ?? [])]);
    for (const l of scene.lanes) {
      const strong = l.sections.some((s) => strongSet.has(s));
      if (!strong && !layer.faintLanes) continue;
      if (layer.dimLanes !== null && l.sections.every((s) => layer.dimLanes!.has(s)) && !strong) continue;
      ribbons.push({
        key: `lane:${l.section}`, kind: 'lane', points: l.points, colour: strong ? l.color : mix(pal.land, l.color, 0.45), width: strong ? 5 : 2.2,
        style: !strong && l.style === 'new' ? 'dash' : 'solid', strength: strong ? 1 : 0.4, casing: strong, rank: strong ? 5 : 1,
        target: layer.pickRoads ? { kind: 'lane', id: l.section } : null
      });
    }
  }
  for (const rt of layer.routes) {
    if (rt.points.length < 4) continue;
    ribbons.push({
      key: `route:${rt.id}`, kind: 'route', points: offsetLine(rt.points, rt.offsets, rt.strong ? 7 : 4.5), colour: rt.strong ? rt.colour : mix(pal.land, rt.colour, 0.6),
      width: rt.strong ? 6.5 : 3, style: rt.dotted ? 'dot' : 'solid', strength: rt.strong ? 1 : 0.6, casing: rt.strong, rank: rt.strong ? 6 : 2, target: { kind: 'route', id: rt.id }
    });
  }
  if (chain !== null) {
    chain.links.forEach((l, i) => {
      const pts = [l.a[0], l.a[1], l.b[0], l.b[1]];
      if (l.up) ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: mix(pal.land, ink, 0.45), width: 2.4, style: 'dash', strength: 0.7, casing: false, rank: 3, target: null });
      else ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: mix(pal.land, ink, l.near ? 0.6 : 0.32), width: l.near ? 3.6 : 2.2, style: 'solid', strength: l.near ? 0.9 : 0.6, casing: l.near, rank: l.near ? 4 : 3, target: null });
      if (chain.wayOnGround && l.way) ribbons.push({ key: `way:${i}`, kind: 'way', points: pts, colour: pal.lit, width: 6, style: 'solid', strength: 1, casing: true, rank: 7, target: null });
    });
  }
  for (const i of layer.focusEdges) {
    const e = layer.edges[i];
    if (e !== undefined) ribbons.push({ key: `focus:${i}`, kind: 'focus', points: e.points, colour: mix(pal.land, ink, 0.7), width: 2.6, style: 'solid', strength: 1, casing: false, rank: 4, target: null });
  }

  /* -- Figures, ground, relief -------------------------------------------------------------------------------------------------- */
  const figures: M3Figure[] = chain === null ? [] : chain.helpers.map((h, i) => ({ key: `${chain.tower}:${h.id}:${i}`, state: h.state, path: h.path, delay: Math.min(700, i * 28) }));
  let g = GROUNDS.get(scene.ground);
  if (g === undefined) { g = groundOf(scene.ground); GROUNDS.set(scene.ground, g); }
  const relief = layer.relief ? reliefOfScene(scene, hs) : null;
  const box: Box = o.island.box;
  const focusBox = o.focus === null ? null : boxes.get(o.focus) ?? null;
  return {
    hash: o.island.hash, box, level, focus: o.focus, focusBox, palette: pal,
    land: g.land, beach: BEACH, relief, reliefAmp: relief === null ? 0 : (layer.level <= 1 && o.chosen === null ? RELIEF_HIGH : RELIEF_LOW) * hs,
    regions, towers, labs, buildings, ribbons,
    connectors: layer.connectors.map((c) => ({ key: c.key, x: c.x, y: c.y, angle: c.angle, weight: c.weight, dir: c.dir })),
    figures, gather: chain?.tower ?? null, stops: layer.stops, trees: g.trees, start: layer.start, nameBudget: layer.nameBudget,
    chosen: o.chosen, goal: o.goal
  };
}
