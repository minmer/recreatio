/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S INPUT FROM WHAT THE MAP ALREADY HAS, pure (main chunk): the island, the region layer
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
import { GROUP_TINT_MAX, hslToRgb, invertLightness as ROLE_LIGHT, mix, rgbToHsl, oklch, roleColour, ROLE_HEX, type Role } from '../wmColors';
import type { MapPalette } from '../wmDaylight';
import { islandOf as groundOf } from '../wmIsland';
import { dueLevel, type Scene } from '../wmScene';
import { pillarHeight } from '../wmState';
import { FLAT, MEDIUM, inkOn, tintOf, type RegionLayer } from '../regions/rgDraw';
import { spacingOf } from '../regions/rgEffort';
import { ampOf, reliefField, reliefFromFields, seedOf } from './m3Relief';
import type { Island } from '../regions/rgIsland';
import { BEACH } from '../wmIsland';
import type { Box, M3Building, M3Fields, M3Figure, M3Hub, M3Lab, M3Level, M3Own, M3OwnState, M3Region, M3Relief, M3Ribbon, M3Roles, M3Tower, Map3DInput, Rgb } from './m3Types';

/** The classic numbers (WorldPillars): one disc's height, at most 40 discs, a flat stub. */
export const DISC_H = 7;
export const DISC_MAX = 40;
const FLAT_H = 2.6;
/** A conquered tower: a low plinth this high (world units). */
const PLINTH = 2;

export interface FromRegions {
  readonly island: Pick<Island, 'hash' | 'box' | 'home'> & { readonly look?: Island['look']; readonly fields?: M3Fields; readonly shape?: string };
  /** 2026-12-19 (map round 4, §4): the ground's relief — prerequisites (default, static) or the learner's effort (a lens). */
  readonly reliefBy?: 'prerequisites' | 'effort';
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

/**
 * The relief of a scene (r8 Part 3, `m3Relief`): the effort of every tower (its full height) as a massif and one continuous landscape
 * of hills, at the island's tower spacing, shaped a little by the island's hash (`seed`).
 */
export function reliefOfScene(scene: Scene, hs: number, seed = 0): M3Relief {
  const had = RELIEFS.get(scene);
  if (had !== undefined && had.hs === hs) return had.r;
  const e = scene.extent;
  const pts = scene.places.map((p) => ({ x: p.x, y: p.y, h: (pillarHeight(p.own, p.conquered) + Math.min(p.discs.length, DISC_MAX) * DISC_H) * hs }));
  const S = spacingOf(pts), pad = 40 + 2 * S;
  const r = reliefField(pts, [e.cx - e.radius - pad, e.cy - e.radius - pad, e.cx + e.radius + pad, e.cy + e.radius + pad], S, hs, seed);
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
  const station = o.island.look === 'station';
  const kids = new Map<string | null, string[]>();
  for (const a of layer.areas) { const l = kids.get(a.parent) ?? []; l.push(a.key); kids.set(a.parent, l); }
  const own = new Map<string, Rgb>();
  const hueOfArea = (a: (typeof layer.areas)[number]): Rgb => {
    const had = own.get(a.key);
    if (had !== undefined) return had;
    const up = a.parent === null ? undefined : layer.areas.find((x) => x.key === a.parent);
    let c: Rgb = a.hue;
    if (up !== undefined && !station) {
      /* Round 2 (every look but station): siblings spread round the parent hue in OKLCh, alternating a little in lightness. */
      const sib = kids.get(a.parent) ?? [a.key];
      const i = sib.indexOf(a.key), n = sib.length;
      const [L, C, h] = toOklch(hueOfArea(up));
      const spread = Math.min(26, 80 / Math.max(1, n - 1)) / Math.max(1, a.level);
      c = oklch(Math.max(0.35, Math.min(0.82, L + (i % 2 === 0 ? 0.045 : -0.045))), Math.max(0.08, C), h + (i - (n - 1) / 2) * spread);
    } else if (up !== undefined) {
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
  const tintIn = (a: (typeof layer.areas)[number], inFocus: boolean): Rgb => {
    const hue = hueOfArea(a);
    if (a.dim) return tintOf({ ...a, hue }, pal);
    /* station: strength ≤ GROUP_TINT_MAX (rgView); the focus adds a third, still capped. */
    if (station) return mix(pal.land, hue, Math.min(GROUP_TINT_MAX, inFocus ? a.strength * 1.35 : a.strength));
    /* Round 2: strength = 0.12 + 0.28 × conquered share (rgView), stronger inside the focus. */
    return mix(pal.land, hue, Math.min(0.75, inFocus ? 0.36 + (a.strength - 0.12) * 1.1 : a.strength + 0.06));
  };
  const regions: M3Region[] = layer.areas.map((a) => ({
    key: a.key, parent: a.parent, depth: a.level, leaf: a.leaf, rings: a.rings, at: a.at, radius: a.radius,
    hue: hueOfArea(a), tint: tintIn(a, o.focus !== null && under(a.key, o.focus)), dim: a.dim, inFocus: o.focus !== null && under(a.key, o.focus), on: a.on,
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
    /* r9: a chosen tower's whole foundation stands wherever it lies in the world (the paths to it end at towers, not at stubs). */
    if (layer.chain !== null && !(layer.dimmed?.has(p.id) ?? true)) f = Math.max(f, MEDIUM);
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
      attackable: layer.attackable.has(p.id), pick: layer.pickTowers?.has(p.id) === true, namePrio: prio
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
      labs.push({ id: b.id, x: b.x, y: b.y, name: b.name, state: b.state ?? 'closed', seals: Math.max(total, 1), broken: Math.min(broken, Math.max(total, 1)), defenders: b.defenders ?? [], dim: b.dim, pick: b.pick, big: b.low3d, ...(b.hub === undefined ? {} : { hub: b.hub }) });
      continue;
    }
    const kind = b.kind === 'lesson' ? 'lesson' : b.kind === 'path' ? 'path' : 'story';
    const colour = kind === 'path' ? roles.path : kind === 'lesson' ? roles.klass : b.colour ?? roles.story;
    buildings.push({ id: b.id, kind, x: b.x, y: b.y, colour, dim: b.dim, pick: b.pick, name: b.name, target: { kind: 'building', id: b.id }, ...(b.hub === undefined ? {} : { hub: b.hub }) });
  }
  /* r7 phase 2 — a route whose start has no symbol at this level gets its gate there (the 2D map's start flag): never a line without a sign. */
  for (const rt of layer.routes) {
    if (rt.sign !== true || rt.points.length < 2) continue;
    buildings.push({ id: `~sign:${rt.id}`, kind: 'story', x: rt.points[0]!, y: rt.points[1]!, colour: onLight(rt.colour, rt.role), dim: false, pick: layer.pickRoads, name: '', target: { kind: 'route', id: rt.id } });
  }
  if (layer.start !== null) buildings.push({ id: '~start', kind: 'start', x: layer.start[0], y: layer.start[1], colour: pal.surface, dim: false, pick: true, name: '', target: { kind: 'start' } });
  const chain = layer.chain;
  if (chain !== null && chain.helpers.length > 0) {
    const t = scene.byId.get(chain.tower);
    const r = (t?.r ?? 28) * o.pillarWidth;
    buildings.push({ id: `~fire:${chain.tower}`, kind: 'campfire', x: chain.at[0] + r + 16, y: chain.at[1] - r * 0.4, colour: [255, 170, 60], dim: false, pick: false, name: '', target: null });
  }

  /* -- Ribbons ----------------------------------------------------------------------------------------------------------------------- */
  /*
    r9 — the paths lie on the ground (draped strips) and are see-through while nothing is chosen (`QUIET`, about half the alpha):
    the island's roads and lanes and the routes of the layers. Once something is chosen (a tower, a route, a flow) the paths that
    are not part of it step back further (`BACK`) and the chosen tower's WHOLE foundation stands strong — every prerequisite link
    of the whole world, not only of the region in view — with the way to it on top.
  */
  const strongSet = new Set([...layer.lanesShown, ...(o.route ?? [])]);
  const chosenSome = chain !== null || strongSet.size > 0 || layer.routes.some((rt) => rt.strong);
  const QUIET = 0.25, BACK = 0.04;
  const calm = chosenSome ? BACK : QUIET;
  const ribbons: M3Ribbon[] = [];
  /* §4: roads and lanes neutral (structure), the way to the chosen tower one gold line. */
  const faintInk = mix(pal.land, roles.structure, 0.85);
  for (const r of layer.roads) ribbons.push({ key: `road:${r.key}`, kind: 'road', points: r.points, colour: faintInk, width: 3.2, style: 'solid', strength: calm, casing: false, rank: 0, target: null });
  if (layer.level > 0) {
    for (const l of scene.lanes) {
      const strong = l.sections.some((s) => strongSet.has(s));
      if (!strong && !layer.faintLanes) continue;
      if (layer.dimLanes !== null && l.sections.every((s) => layer.dimLanes!.has(s)) && !strong) continue;
      ribbons.push({
        key: `lane:${l.section}`, kind: 'lane', points: l.points, colour: strong ? roles.choice : mix(pal.land, roles.structure, 0.85), width: strong ? 5 : 2.6,
        style: !strong && l.style === 'new' ? 'dash' : 'solid', strength: strong ? 1 : calm, casing: strong, rank: strong ? 5 : 1,
        target: layer.pickRoads ? { kind: 'lane', id: l.section } : null
      });
    }
  }
  for (const rt of layer.routes) {
    if (rt.points.length < 4) continue;
    ribbons.push({
      key: `route:${rt.id}`, kind: 'route', points: offsetLine(rt.points, rt.offsets, rt.strong ? 7 : 4.5), colour: rt.strong ? onLight(rt.colour, rt.role) : mix(pal.land, onLight(rt.colour, rt.role), 0.85),
      width: rt.strong ? 6.5 : 3, style: rt.dotted ? 'dot' : 'solid', strength: rt.strong ? 1 : calm, casing: rt.strong, rank: rt.strong ? 6 : 2, target: layer.pickRoads ? { kind: 'route', id: rt.id } : null
    });
  }
  if (chain !== null) {
    chain.links.forEach((l, i) => {
      const pts = [l.a[0], l.a[1], l.b[0], l.b[1]];
      if (l.up) ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: roles.chain, width: 2.4, style: 'dash', strength: 0.45, casing: false, rank: 3, target: null });
      else ribbons.push({ key: `chain:${i}`, kind: 'chain', points: pts, colour: l.near ? mix(roles.chain, ink, 0.25) : roles.chain, width: l.near ? 4 : 3, style: 'solid', strength: l.near ? 1 : 0.85, casing: true, rank: l.near ? 4 : 3, target: null });
      if (chain.wayOnGround && l.way) ribbons.push({ key: `way:${i}`, kind: 'way', points: pts, colour: roles.choice, width: 6, style: 'solid', strength: 1, casing: true, rank: 7, target: null });
    });
  }
  /* r9: no outline strip round the focused region — its parts' own colours and the ground's border lines (drawn in the terrain itself,
     never broken by the relief) mark it; the strip floated and broke into pieces on the terraces. */

  /* -- 2026-12-19: hubs (fields only; the 3D side draws them) ----------------------------------------------------------------- */
  const hubs: M3Hub[] = (layer.hubs ?? []).map((h) => ({
    key: h.key, x: h.x, y: h.y, r: h.r, ring: h.ring, level: h.level, group: h.group, name: h.name,
    shares: [h.shares[2], h.shares[1], h.shares[0]], done: h.done, total: h.total, intro: h.intro ?? null, dim: h.dim, pick: h.pick,
    focused: h.focused, spokes: h.spokes, target: h.key === '~start' ? { kind: 'start' } : { kind: 'hub', key: h.key }
  }));

  /* -- Figures, ground, relief -------------------------------------------------------------------------------------------------- */
  const figures: M3Figure[] = chain === null ? [] : chain.helpers.map((h, i) => ({ key: `${chain.tower}:${h.id}:${i}`, state: h.state, path: h.path, delay: Math.min(700, i * 28) }));
  let g = GROUNDS.get(scene.ground);
  if (g === undefined) { g = groundOf(scene.ground); GROUNDS.set(scene.ground, g); }
  /* Round 4 (§4): the relief is the prerequisites' (static, every learner the same); the effort only as a lens. */
  const F = o.island.fields;
  const relief = !layer.relief ? null : F !== undefined && o.reliefBy !== 'effort' ? reliefFromFields(F, reliefBoxOf(scene, F.spacing), hs, seedOf(o.island.shape ?? o.island.hash)) : reliefOfScene(scene, hs, seedOf(o.island.shape ?? o.island.hash));
  const ownership = F === undefined ? undefined : ownOf(F, scene, layer.owner);
  const box: Box = o.island.box;
  const focusBox = o.focus === null ? null : boxes.get(o.focus) ?? null;
  return {
    hash: o.island.hash, ...(o.island.shape === undefined ? {} : { shape: o.island.shape }), box, level, focus: o.focus, focusBox, palette: pal,
    land: g.land, ...(g.territory.length === 0 ? {} : { territory: g.territory }), beach: BEACH, relief, reliefAmp: relief === null ? 0 : ampOf(relief.ampRef, level),
    regions, towers, labs, buildings, ribbons,
    connectors: layer.connectors.map((c) => ({ key: c.key, x: c.x, y: c.y, angle: c.angle, weight: c.weight, dir: c.dir })),
    figures, gather: chain?.tower ?? null, stops: layer.stops, trees: g.trees, start: layer.start, nameBudget: layer.nameBudget,
    chosen: o.chosen, goal: o.goal,
    ...(o.island.look === undefined ? {} : { look: o.island.look }), hubs, roles,
    ...(F === undefined ? {} : { fields: F }), ...(ownership === undefined ? {} : { own: ownership })
  };
}

/** The box the relief grid covers: the scene's extent plus a margin (as the relief of effort). */
function reliefBoxOf(scene: Scene, spacing: number): Box {
  const e = scene.extent, pad = 40 + 2 * spacing;
  return [e.cx - e.radius - pad, e.cy - e.radius - pad, e.cx + e.radius + pad, e.cy + e.radius + pad];
}

/**
 * 2026-12-19 (map round 4, §5) — THE LEARNER'S OWNERSHIP of every field: the view's word (`RegionLayer.owner`, from the world model:
 * held / contested = needs revision / lost = was mine / new), else the classic state (conquered → held, with cards due → contested).
 * The plot before conquest = the share of the tower's own questions mastered (in twentieths, so a tiny change rebuilds nothing).
 */
export function ownOf(F: M3Fields, scene: Scene, owner: ((id: string) => M3OwnState) | undefined): M3Own {
  const state: M3OwnState[] = F.towers.map((id) => {
    const w = owner?.(id);
    if (w !== undefined) return w;
    const p = scene.byId.get(id);
    return p === undefined ? 'new' : p.conquered ? (p.due ? 'contested' : 'held') : 'new';
  });
  const share = F.towers.map((id, i) => {
    if (state[i] === 'held' || state[i] === 'contested') return 1;
    const p = scene.byId.get(id);
    if (p === undefined) return 0;
    const k = p.knowledge, all = k.known + k.learning + k.faded;
    return all > 0 ? Math.round((k.known / all) * 20) / 20 : 0;
  });
  return { key: `${state.map((s) => s[0]).join('')}|${share.map((v) => Math.round(v * 20).toString(36)).join('')}`, state, share };
}
