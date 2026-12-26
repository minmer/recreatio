/**
 * 2026-12-17 — THE MAP, ITS MODEL (the regions of the world). Pure: no DOM, no React, no
 * texts. Computed live in the browser from the world the map already has, deterministic, cached per world (never per frame),
 * stored nowhere. Checked in `scripts/app-wm-map-check.mjs`.
 *
 * GEOGRAPHY FOLLOWS PREREQUISITES ONLY. Topics, people, stages, stories, labs and lessons never move a tower — they are lenses
 * (`rgLenses.ts`) drawn over this map.
 *
 * <code>
 *   Regions   top-level groups of towers. The source, per tower, in this order:
 *               0 the world's own hint (`settings.mapHints.regions`, a tower or a whole area; the deepest listing wins)
 *               1 the world part (`_part`, when the world has at least two parts)
 *               2 the top-level area (the highest entry of the `"part": "up"` / `"structure": "up"` hierarchy, when ≥ 2 areas
 *                 cover ≥ half the rest)
 *               3 a proposal from the prerequisite graph: label propagation in the world's order (a tower joins the region most
 *                 of its prerequisites are in, up to a maximum), then small groups merge with the neighbour they share most
 *                 prerequisites with; a small proposal group joins a named region (0–2) only when no proposal neighbour can take it.
 *                 Chosen over `regions.ts` for stability: there a few added towers regrouped most of the world
 *   Nesting   (2026-12-18) a region with more than LEAF_MAX towers is split again, so every level shows 3–8 parts and towers
 *             appear only where a level holds ~8–15: nested hints first, then the next level of the world's own hierarchy (areas,
 *             also area kinds linked by a `"structure": "up"` field — Chemia's "Dziedzina"), only then the prerequisites
 *   Sets      (2026-12-26) a region whose author wrote "build": "set" (`rgForm.ts`; never one that is only detected) keeps the order of
 *             its list: `RgRegion.set` tells the island (the fan, `rgPlace.ts`) and the learning (`model/advice.ts`); where nothing but
 *             the prerequisites would split it — its towers have none among themselves — it is cut along that list
 *   Order     the region most others build on lies next to Start (inside a region: next to the side it is entered from); then,
 *             one by one, the region that builds most on those placed
 *   Land      hex cells; each top region a disc-like seed next to the regions it is connected to, then all grow together (round
 *             robin) to their quota (towers × 1.45, rounded up to a multiple of 6 so small edits rarely change it). Sub-regions cut
 *             their parent's cells by recursive bisection in that order (cells per tower count), then every part is made contiguous
 *   Towers    a SLOT per tower in its deepest region (r8: the island places the tower itself freely inside the territory,
 *             `rgPlace.ts`; the slot keeps the roles below for the checks), by role: border (needs / is needed by another region) on the cells facing that region; core
 *             (most towers of the region depend on it) in the middle; edge (nobody needs it) at the outer rim; the rest by depth
 *             from the entry side
 * </code>
 */

import { fnv1a } from '../wmLayout';
import type { World } from '../wmTypes';
import { regionForm } from './rgForm';
import type { MapHints, RegionHint } from './rgHints';

/* -- Input -------------------------------------------------------------------------------------------------------------------- */

export interface RgTowerIn {
  readonly id: string;
  readonly label: string;
  readonly needs: readonly string[];
  readonly depth: number;
  /** The world part (`_part`), if any. */
  readonly part?: string;
  /** The areas above the tower, innermost first (the last is the top-level area). */
  readonly areas: readonly string[];
  /** 2026-12-19 (map round 4): how many questions it has — weighs its field (absent: 1). */
  readonly questions?: number;
}

export interface RgInput {
  /** In the world's order (foundations first). */
  readonly towers: readonly RgTowerIn[];
  readonly areaLabel: (id: string) => string;
  readonly hints: MapHints;
}

/**
 * The input from the world already built. `partOf`: the `_part` of an entry (the store has it). The area chain:
 * blocks (`"part": "up"` from the part, `"down"` from the block) and, where an entry has none, a `"structure": "up"` reference to
 * an entry that is not itself a tower (area kinds such as "Dziedzina"; prerequisite fields never count).
 */
export function rgInputOf(world: World, partOf: (id: string) => string | undefined, hints: MapHints): RgInput {
  const parent = new Map<string, string>();
  const usable = (from: string, to: string) => world.entries.has(to) && to !== from;
  for (const e of world.entries.values()) {
    for (const r of e.refs) {
      if (r.part === 'up' && r.prerequisite === undefined && usable(e.id, r.to) && !parent.has(e.id)) parent.set(e.id, r.to);
      if (r.part === 'down' && r.prerequisite === undefined && usable(e.id, r.to) && !parent.has(r.to)) parent.set(r.to, e.id);
    }
  }
  for (const e of world.entries.values()) {
    if (parent.has(e.id)) continue;
    const up = e.refs.find((r) => r.structure === 'up' && r.prerequisite === undefined && r.part === undefined && usable(e.id, r.to) && !world.places.has(r.to));
    if (up !== undefined) parent.set(e.id, up.to);
  }
  const chain = (id: string): string[] => {
    const out: string[] = [];
    let at = parent.get(id);
    while (at !== undefined && !out.includes(at) && at !== id && out.length < 16) { out.push(at); at = parent.get(at); }
    return out;
  };
  const towers = world.order.map((id): RgTowerIn => {
    const p = world.places.get(id)!;
    const part = partOf(id);
    return { id, label: p.label, needs: p.needs, depth: p.depth, ...(part === undefined || part === '' ? {} : { part }), areas: chain(id), questions: p.cards.length };
  });
  return { towers, areaLabel: (id) => world.entries.get(id)?.label ?? id, hints };
}

/* -- Output ------------------------------------------------------------------------------------------------------------------- */

export type RegionSource = 'hint' | 'part' | 'area' | 'proposal';
export type TowerRole = 'border' | 'core' | 'edge' | 'inner';

/** 2026-12-26 — a region written as a set: what it stands on (known towers; also outside it), and its towers in the order of its list,
 *  each after what it needs in the region. */
export interface RegionSet {
  readonly base: readonly string[];
  readonly order: readonly string[];
}

export interface RgRegion {
  readonly key: string;
  /** The region it lies in (null: top level). */
  readonly parent: string | null;
  /** Its sub-regions (empty: its towers are shown at this level). */
  readonly children: readonly string[];
  /** 0 for the top level. */
  readonly level: number;
  /** All towers in it (also in sub-regions), in the world's order. */
  readonly towers: readonly string[];
  readonly source: RegionSource;
  /** The given name (hint, part, area); null: named after its central tower by the view. */
  readonly name: string | null;
  /** The tower most others inside depend on. */
  readonly central: string;
  /** Share of its towers' prerequisites that stay inside (1 without prerequisites). */
  readonly inside: number;
  /** Towers whose prerequisites lie outside, most outside first: [tower, how many outside]. */
  readonly pulling: readonly (readonly [string, number])[];
  /** Regions of the same level (siblings) it builds on, most edges first. */
  readonly buildsOn: readonly string[];
  readonly centre: readonly [number, number];
  /** r8 — the side it is entered from (hex units): the regions it builds on (weighted), else its parent's entry, else Start. */
  readonly entry: readonly [number, number];
  /** Bounding box of its cells [x0, y0, x1, y1]. */
  readonly box: readonly [number, number, number, number];
  /** 2026-12-24 — the author's question of this region as a chapter (`mapHints.regions[].question`; hint regions only). */
  readonly question?: string;
  /** 2026-12-26 — it is written as a set, or it is a part the app cut from one. */
  readonly set?: RegionSet;
}

export interface RgTower {
  readonly id: string;
  /** Its top-level region. */
  readonly region: string;
  /** Its deepest region (where it is drawn). */
  readonly leaf: string;
  /** Its slot (hex units, a cell centre) — NOT where it is drawn since r8: that is `Island.pos` (`rgPlace.ts`). */
  readonly x: number;
  readonly y: number;
  readonly q: number;
  readonly r: number;
  readonly role: TowerRole;
  /** For a border tower: the deepest region it faces. */
  readonly faces?: string;
}

export interface RgCell {
  readonly q: number;
  readonly r: number;
  /** Its top-level region. */
  readonly region: string;
  /** The regions it lies in, top level first, the deepest last. */
  readonly path: readonly string[];
}

export interface RgMap {
  /** The top-level regions, in the order they were placed (foundation first). */
  readonly regions: readonly RgRegion[];
  /** Every region of every level. */
  readonly nodes: ReadonlyMap<string, RgRegion>;
  /** Tower → its top-level region. */
  readonly regionOf: ReadonlyMap<string, string>;
  /** Tower → its deepest region. */
  readonly leafOf: ReadonlyMap<string, string>;
  readonly towers: ReadonlyMap<string, RgTower>;
  readonly cells: readonly RgCell[];
  /** Top-level borders as segments [x1, y1, x2, y2, region] between two different regions or a region and open land. */
  readonly borders: readonly (readonly [number, number, number, number, string])[];
  /** The prerequisite edges between towers of the map: [needed, tower]. */
  readonly edges: readonly (readonly [string, string])[];
  readonly start: readonly [number, number];
  readonly box: readonly [number, number, number, number];
  /** Which sources were used (the debug overlay names them). */
  readonly sources: readonly RegionSource[];
  readonly ms: { readonly regions: number; readonly layout: number };
}

/* -- Constants ---------------------------------------------------------------------------------------------------------------- */

export const REGION_MIN = 30;
export const REGION_MAX = 60;
/** A region with more towers than this is split again by the world's own hierarchy (hints, areas)… */
export const LEAF_MAX = 15;
/** …and by prerequisites only above this (a split into parts of 5–6 towers says less than 16–20 towers on one screen). */
export const LEAF_SOFT = 20;
/** Parts per level (more are merged; hints are never merged). */
export const PARTS_MAX = 8;
const DEPTH_MAX = 5;
/** The hex cell radius (world units). */
export const CELL = 28;
const SQ3 = Math.sqrt(3);
const INSIDE_WARN = 0.8;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/* -- 1. Regions ----------------------------------------------------------------------------------------------------------------- */

interface Group {
  key: string;
  towers: Set<string>;
  fixed: boolean;
  source: RegionSource;
  name: string | null;
  rank: number;
  /** The hint it comes from (its nested regions split it). */
  hint?: RegionHint;
  /** How deep in the hint tree (0: top). */
  hintLevel?: number;
  /** Written as a set (`setOf`), or a part of one. */
  set?: RegionSet | undefined;
  merged?: boolean;
  children: Group[];
}

interface Ctx {
  readonly byId: ReadonlyMap<string, RgTowerIn>;
  readonly order: ReadonlyMap<string, number>;
  /** Per tower: the indices of the hint path (top first) of the deepest hint listing it. */
  readonly hintPath: ReadonlyMap<string, readonly number[]>;
  readonly areaLabel: (id: string) => string;
}

/** Per tower the path (indices, top first) of the DEEPEST hint region listing it (directly or by one of its areas). */
function hintPaths(input: RgInput): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const walk = (list: readonly RegionHint[], prefix: number[]) => list.forEach((h, i) => {
    const path = [...prefix, i];
    const areas = new Set(h.areas);
    const towers = new Set(h.towers);
    for (const t of input.towers) {
      if (!towers.has(t.id) && !t.areas.some((a) => areas.has(a))) continue;
      const had = out.get(t.id);
      if (had === undefined || had.length < path.length) out.set(t.id, path);
    }
    walk(h.regions, path);
  });
  walk(input.hints.regions, []);
  return out;
}

const groupOf = (key: string, source: RegionSource, name: string | null, rank: number): Group => ({ key, towers: new Set(), fixed: source !== 'proposal', source, name, rank, children: [] });

/**
 * A proposal for `list` (in the world's order) by label propagation, then merging below `min` (never above `max`). `of` holds
 * towers already placed (fixed groups): they vote for nothing, but a small group may join one of `fixedGroups` when no proposal
 * neighbour takes it. Returns the new groups; keys `<prefix>r:<first tower>`.
 */
function propose(list: readonly RgTowerIn[], min: number, max: number, prefix: string, ctx: Ctx, fixedGroups: Group[] = [], fixedOf: Map<string, string> = new Map()): Group[] {
  const groups = new Map<string, Group>();
  for (const g of fixedGroups) groups.set(g.key, g);
  const of = new Map(fixedOf);
  const size = new Map<string, number>();
  const tmp = (id: string) => `${prefix}x:${id}`;
  /* Towers nothing here builds on follow their prerequisites AFTER the rest: a new tower at the frontier never reshuffles the groups. */
  const neededHere = new Set<string>();
  const inList = new Set(list.map((t) => t.id));
  for (const t of list) for (const n of t.needs) if (inList.has(n)) neededHere.add(n);
  const pendant = (t: RgTowerIn) => !neededHere.has(t.id) && t.needs.some((n) => inList.has(n));
  for (const t of [...list.filter((x) => !pendant(x)), ...list.filter(pendant)]) {
    const votes = new Map<string, number>();
    for (const n of t.needs) { const k = of.get(n); if (k !== undefined && k.startsWith(`${prefix}x:`)) votes.set(k, (votes.get(k) ?? 0) + 1); }
    const ranked = [...votes].sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]));
    const key = ranked.find(([k]) => (size.get(k) ?? 0) < max)?.[0] ?? tmp(t.id);
    let g = groups.get(key);
    if (g === undefined) { g = groupOf(key, 'proposal', null, 3000); groups.set(key, g); }
    g.towers.add(t.id);
    of.set(t.id, key);
    size.set(key, (size.get(key) ?? 0) + 1);
  }
  /* Merging: proposal groups below `min` join their best-connected neighbour. */
  const edges = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, n: number) => { const m = edges.get(a) ?? new Map<string, number>(); m.set(b, (m.get(b) ?? 0) + n); edges.set(a, m); };
  for (const g of groups.values()) for (const id of g.towers) for (const n of ctx.byId.get(id)?.needs ?? []) {
    const a = of.get(id), b = of.get(n);
    if (a !== undefined && b !== undefined && a !== b && groups.has(b)) { link(a, b, 1); link(b, a, 1); }
  }
  const depthOf = (g: Group): number => { let s = 0; for (const id of g.towers) s += ctx.byId.get(id)!.depth; return g.towers.size === 0 ? 0 : s / g.towers.size; };
  const stuck = new Set<string>();
  for (let guard = 0; guard < 100000; guard += 1) {
    const small = [...groups.values()].filter((g) => !g.fixed && g.towers.size < min && !stuck.has(g.key)).sort((a, b) => a.towers.size - b.towers.size || byCode(a.key, b.key));
    const g = small[0];
    if (g === undefined) break;
    const near = edges.get(g.key) ?? new Map<string, number>();
    let best: Group | null = null;
    /* Proposal neighbours with room first; a fixed (named) group only when no proposal neighbour can take it. */
    for (const fixedOnes of [false, true]) {
      let bestScore = -1;
      for (const [k, w] of [...near].sort((a, b) => byCode(a[0], b[0]))) {
        const o = groups.get(k);
        if (o === undefined || o === g || w <= 0 || o.fixed !== fixedOnes) continue;
        if (!o.fixed && g.towers.size + o.towers.size > max) continue;
        const score = w / (g.towers.size + o.towers.size);
        if (score > bestScore) { best = o; bestScore = score; }
      }
      if (best !== null) break;
    }
    if (best === null) {
      const dg = depthOf(g);
      const others = [...groups.values()].filter((o) => o !== g && !o.fixed && g.towers.size + o.towers.size <= max)
        .sort((a, b) => Math.abs(depthOf(a) - dg) - Math.abs(depthOf(b) - dg) || byCode(a.key, b.key));
      best = others[0] ?? null;
    }
    if (best === null) { stuck.add(g.key); continue; }
    for (const id of g.towers) { best.towers.add(id); of.set(id, best.key); }
    groups.delete(g.key);
    const gm = edges.get(g.key) ?? new Map<string, number>();
    edges.delete(g.key);
    for (const [k, w] of gm) {
      edges.get(k)?.delete(g.key);
      if (k === best.key) continue;
      link(best.key, k, w);
      link(k, best.key, w);
    }
    edges.get(best.key)?.delete(best.key);
  }
  const out = [...groups.values()].filter((g) => !g.fixed && g.towers.size > 0);
  /* Named by content (its first tower), so the key follows what it holds, not the order of merging. */
  for (const g of out) g.key = `${prefix}r:${[...g.towers].sort((a, b) => ctx.order.get(a)! - ctx.order.get(b)!)[0]}`;
  return out;
}

function assignTop(input: RgInput, ctx: Ctx): { groups: Group[]; sources: RegionSource[] } {
  const towers = input.towers;
  const groups = new Map<string, Group>();
  const of = new Map<string, string>();
  const put = (id: string, make: () => Group) => {
    const probe = make();
    let g = groups.get(probe.key);
    if (g === undefined) { g = probe; groups.set(g.key, g); }
    g.towers.add(id);
    of.set(id, g.key);
  };
  /* 0 — the world's own hints (the deepest listing decides the top region too). */
  for (const t of towers) {
    const path = ctx.hintPath.get(t.id);
    if (path === undefined) continue;
    const i = path[0]!;
    const h = input.hints.regions[i]!;
    put(t.id, () => ({ ...groupOf(`h:${i}`, 'hint', h.name, i), hint: h, hintLevel: 0 }));
  }
  /* 1 — the world part, when there are at least two. */
  const rest = () => towers.filter((t) => !of.has(t.id));
  const parts = [...new Set(rest().flatMap((t) => (t.part === undefined ? [] : [t.part])))].sort(byCode);
  if (parts.length >= 2) for (const t of rest()) if (t.part !== undefined) { const part = t.part; put(t.id, () => groupOf(`p:${part}`, 'part', part, 1000 + parts.indexOf(part))); }
  /* 2 — the top-level area, when at least two cover at least half of what is left. */
  const left = rest();
  const tops = new Map<string, number>();
  for (const t of left) { const top = t.areas[t.areas.length - 1]; if (top !== undefined) tops.set(top, (tops.get(top) ?? 0) + 1); }
  const covered = [...tops.values()].reduce((s, n) => s + n, 0);
  if (tops.size >= 2 && covered * 2 >= left.length) {
    const topOrder = [...tops.keys()].sort(byCode);
    for (const t of left) { const top = t.areas[t.areas.length - 1]; if (top !== undefined) put(t.id, () => groupOf(`a:${top}`, 'area', input.areaLabel(top), 2000 + topOrder.indexOf(top))); }
  }
  /* 3 — a proposal for what is left. Bigger worlds get bigger top regions, so the top level stays at most ~8 parts. */
  const n = towers.length;
  const max = Math.max(REGION_MAX, Math.ceil(n / 7));
  const min = Math.max(REGION_MIN, Math.floor(max / 2));
  const fixed = [...groups.values()];
  const proposed = propose(rest(), min, max, '', ctx, fixed, of);
  const out = [...fixed, ...proposed].filter((g) => g.towers.size > 0);
  const sources = [...new Set(out.map((g) => g.source))].sort((a, b) => ['hint', 'part', 'area', 'proposal'].indexOf(a) - ['hint', 'part', 'area', 'proposal'].indexOf(b));
  return { groups: out, sources };
}

/** The area chain of a tower, top first. */
const topDown = (t: RgTowerIn): readonly string[] => [...t.areas].reverse();

/** Leftover towers of a split: one or two join the part they share most prerequisites with; more make a part of their own. */
function withLeftovers(parent: Group, kids: Group[], leftovers: string[], ctx: Ctx, own = false): Group[] {
  if (leftovers.length === 0) return kids;
  if (!own && leftovers.length <= 2 && kids.length > 0) {
    for (const id of leftovers) {
      const t = ctx.byId.get(id)!;
      let best = kids[0]!, bs = -1;
      for (const k of kids) {
        let s = 0;
        for (const n of t.needs) if (k.towers.has(n)) s += 1;
        for (const o of k.towers) if (ctx.byId.get(o)!.needs.includes(id)) s += 1;
        if (s > bs) { bs = s; best = k; }
      }
      best.towers.add(id);
    }
    return kids;
  }
  /* A hint's own towers (listed at this level, not deeper) keep its name; any other rest is named by the view. */
  const g = groupOf(`${parent.key}/~`, own ? parent.source : 'proposal', own ? parent.name : null, 9000);
  for (const id of leftovers) g.towers.add(id);
  return [...kids, g];
}

/** The parts of a region (null: its towers are shown here). */
function childrenOf(node: Group, level: number, ctx: Ctx): Group[] | null {
  if (level >= DEPTH_MAX) return null;
  const ids = [...node.towers].sort((a, b) => ctx.order.get(a)! - ctx.order.get(b)!);
  /* 1 — nested hints. */
  if (node.hint !== undefined && node.hint.regions.length > 0) {
    const hl = (node.hintLevel ?? 0) + 1;
    const kids = new Map<number, Group>();
    const leftovers: string[] = [];
    for (const id of ids) {
      const path = ctx.hintPath.get(id);
      const i = path !== undefined && path.length > hl ? path[hl]! : -1;
      if (i < 0) { leftovers.push(id); continue; }
      const h = node.hint.regions[i]!;
      let g = kids.get(i);
      if (g === undefined) { g = { ...groupOf(`${node.key}/h:${i}`, 'hint', h.name, i), hint: h, hintLevel: hl }; kids.set(i, g); }
      g.towers.add(id);
    }
    /* What the owner listed at this level stays here (a part of its own), even when small. */
    if (kids.size > 0) return withLeftovers(node, [...kids.values()].sort((a, b) => a.rank - b.rank), leftovers, ctx, true);
  }
  if (ids.length <= LEAF_MAX) return null;
  /* 2 — the next level of the world's own hierarchy (blocks, areas): below the chain all of them share. */
  const chains = ids.map((id) => topDown(ctx.byId.get(id)!));
  const withChain = chains.filter((c) => c.length > 0);
  if (withChain.length > 0) {
    let d = 0;
    while (withChain.every((c) => c.length > d && c[d] === withChain[0]![d])) d += 1;
    const kids = new Map<string, Group>();
    const leftovers: string[] = [];
    ids.forEach((id, i) => {
      const a = chains[i]![d];
      if (a === undefined) { leftovers.push(id); return; }
      let g = kids.get(a);
      if (g === undefined) { g = groupOf(`${node.key}/a:${a}`, 'area', ctx.areaLabel(a), 0); kids.set(a, g); }
      g.towers.add(id);
    });
    if (kids.size + (leftovers.length > 2 ? 1 : 0) >= 2 && leftovers.length * 2 <= ids.length) {
      const list = [...kids.values()].sort((a, b) => ctx.order.get([...a.towers][0]!)! - ctx.order.get([...b.towers][0]!)!);
      list.forEach((g, i) => { g.rank = i; });
      return capParts(withLeftovers(node, list, leftovers, ctx), ctx);
    }
  }
  /* 3 — split by prerequisites: about 12 towers a part, 3–8 parts. */
  if (ids.length <= LEAF_SOFT) return null;
  const k = Math.max(3, Math.min(PARTS_MAX, Math.round(ids.length / 12)));
  const max = Math.ceil(ids.length / k) + 3;
  const min = Math.max(4, Math.floor(ids.length / k / 2));
  if (node.set !== undefined) {
    const { order } = node.set;
    return Array.from({ length: k }, (_, i) => order.slice(Math.round((i * order.length) / k), Math.round(((i + 1) * order.length) / k)))
      .map((list, i): Group => ({ ...groupOf(`${node.key}/r:${list[0]}`, 'proposal', null, i), towers: new Set(list) }));
  }
  const proposed = propose(ids.map((id) => ctx.byId.get(id)!), min, max, `${node.key}/`, ctx);
  return proposed.length >= 2 ? capParts(proposed, ctx) : null;
}

/** More than PARTS_MAX parts (not hints): the smallest joins the part it shares most prerequisites with. */
function capParts(kids: Group[], ctx: Ctx): Group[] {
  const list = [...kids];
  while (list.filter((g) => g.source !== 'hint').length > 0 && list.length > PARTS_MAX) {
    const small = list.filter((g) => g.source !== 'hint').sort((a, b) => a.towers.size - b.towers.size || byCode(a.key, b.key))[0]!;
    let best: Group | null = null, bs = -1;
    for (const o of list) {
      if (o === small || o.source === 'hint') continue;
      let w = 0;
      for (const id of small.towers) { for (const n of ctx.byId.get(id)!.needs) if (o.towers.has(n)) w += 1; }
      for (const id of o.towers) { for (const n of ctx.byId.get(id)!.needs) if (small.towers.has(n)) w += 1; }
      const s = w / (small.towers.size + o.towers.size) - o.towers.size * 1e-6;
      if (s > bs) { bs = s; best = o; }
    }
    if (best === null) break;
    for (const id of small.towers) best.towers.add(id);
    best.name = best.merged === true || small.merged === true || best.name === null || small.name === null ? null : `${best.name} · ${small.name}`;
    best.merged = true;
    list.splice(list.indexOf(small), 1);
  }
  return list;
}

/** The towers of a hinted region as its list names them: its own, those of its areas, then its sub-regions. */
function listedIn(h: RegionHint, inside: ReadonlySet<string>, ctx: Ctx): string[] {
  const out = h.towers.filter((id) => inside.has(id));
  const all = [...inside].sort((a, b) => ctx.order.get(a)! - ctx.order.get(b)!);
  for (const area of h.areas) out.push(...all.filter((id) => ctx.byId.get(id)!.areas.includes(area)));
  for (const r of h.regions) out.push(...listedIn(r, inside, ctx));
  return out;
}

/** 2026-12-26 — the set a hinted region is written as (`undefined`: it is none): base first, then its list, no tower before what it needs here. */
function setOf(h: RegionHint | undefined, inside: ReadonlySet<string>, ctx: Ctx): RegionSet | undefined {
  if (h?.build !== 'set') return undefined;
  const needs = (id: string): readonly string[] => ctx.byId.get(id)?.needs ?? [];
  const base = regionForm(h, inside, needs).base.filter((id) => ctx.byId.has(id));
  const order = new Set<string>();
  const put = (id: string, open: ReadonlySet<string>): void => {
    if (!inside.has(id) || order.has(id) || open.has(id)) return;
    for (const n of needs(id)) put(n, new Set([...open, id]));
    order.add(id);
  };
  for (const id of [...base, ...listedIn(h, inside, ctx), ...[...inside].sort((a, b) => ctx.order.get(a)! - ctx.order.get(b)!)]) put(id, new Set());
  return { base, order: [...order] };
}

/** Splits recursively; a split into one part goes one level deeper instead. */
function nest(node: Group, level: number, ctx: Ctx): void {
  node.set = setOf(node.hint, node.towers, ctx) ?? node.set;
  let kids = childrenOf(node, level, ctx);
  for (let guard = 0; kids !== null && kids.length === 1 && guard < DEPTH_MAX; guard += 1) {
    const only = kids[0]!;
    node.set = setOf(only.hint, only.towers, ctx) ?? node.set;
    kids = childrenOf({ ...only, key: node.key, name: node.name, set: node.set }, level, ctx);
  }
  node.children = kids ?? [];
  /* A part the app cut from a set is one, too; a hinted sub-region says for itself how it is built. */
  if (node.set !== undefined) for (const k of node.children) if (k.hint === undefined) k.set = { base: node.set.base, order: node.set.order.filter((id) => k.towers.has(id)) };
  for (const k of node.children) nest(k, level + 1, ctx);
}

/* -- 2. Hex grid ---------------------------------------------------------------------------------------------------------------- */

export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
/* Per direction of DIRS (pixel angles 0°, −60°, −120°, 180°, 120°, 60°): the two corners of the shared edge (corner j at 60j − 30°). */
export const EDGE: readonly (readonly [number, number])[] = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]];
export const cellId = (q: number, r: number): string => `${q},${r}`;
export const cellXY = (q: number, r: number): [number, number] => [CELL * SQ3 * (q + r / 2), CELL * 1.5 * r];
function hexRound(x: number, y: number): [number, number] {
  const qf = (SQ3 / 3 * x - y / 3) / CELL, rf = (2 / 3 * y) / CELL, sf = -qf - rf;
  let q = Math.round(qf), r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  return [q, r];
}
/** The cell under a world point ("q,r"), for hit tests. */
export const cellAt = (x: number, y: number): string => { const [q, r] = hexRound(x, y); return cellId(q, r); };
export const cellKeyOf = (c: Pick<RgCell, 'q' | 'r'>): string => cellId(c.q, c.r);
/** The 6 corners of a cell (pointy top), for drawing. */
export function cellCorners(q: number, r: number, k = 1): [number, number][] {
  const [cx, cy] = cellXY(q, r);
  return Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + CELL * k * Math.cos(a), cy + CELL * k * Math.sin(a)] as [number, number]; });
}
/** The neighbours of a cell ("q,r" keys). */
export const cellNeighbours = (q: number, r: number): string[] => DIRS.map(([dq, dr]) => cellId(q + dq, r + dr));

/* -- 3. Layout ------------------------------------------------------------------------------------------------------------------ */

const quotaOf = (n: number): number => Math.max(n + 2, Math.ceil((n * 1.45) / 6) * 6);
export const radiusOf = (cells: number): number => CELL * Math.sqrt(cells * 0.827);

/** The order of sibling groups: the one most others build on first, then whatever builds most on those placed. */
function orderGroups(groups: readonly Group[], groupOfTower: ReadonlyMap<string, string>, ctx: Ctx): { order: string[]; dep: (a: string, b: string) => number; conn: (a: string, b: string) => number } {
  const dep = new Map<string, Map<string, number>>();
  const keysSet = new Set(groups.map((g) => g.key));
  for (const g of groups) for (const id of g.towers) for (const n of ctx.byId.get(id)!.needs) {
    const a = groupOfTower.get(n);
    if (a === undefined || a === g.key || !keysSet.has(a)) continue;
    const m = dep.get(a) ?? new Map<string, number>();
    m.set(g.key, (m.get(g.key) ?? 0) + 1);
    dep.set(a, m);
  }
  const d = (a: string, b: string): number => dep.get(a)?.get(b) ?? 0;
  const conn = (a: string, b: string): number => d(a, b) + d(b, a);
  const gBy = new Map(groups.map((g) => [g.key, g] as const));
  const meanDepth = new Map(groups.map((g) => { let s = 0; for (const id of g.towers) s += ctx.byId.get(id)!.depth; return [g.key, s / Math.max(1, g.towers.size)] as const; }));
  const keys = groups.map((g) => g.key).sort((a, b) => gBy.get(a)!.rank - gBy.get(b)!.rank || meanDepth.get(a)! - meanDepth.get(b)! || byCode(a, b));
  const outW = (k: string): number => [...(dep.get(k)?.values() ?? [])].reduce((s, n) => s + n, 0);
  const order: string[] = [];
  const rest = new Set(keys);
  const pick = (score: (k: string) => number): string => {
    let best = '', bs = -Infinity;
    for (const k of keys) { if (!rest.has(k)) continue; const s = score(k); if (s > bs + 1e-9) { best = k; bs = s; } }
    return best;
  };
  if (keys.length > 0) {
    const first = pick((k) => outW(k) * 1000 - meanDepth.get(k)! - gBy.get(k)!.rank * 1e-3);
    order.push(first); rest.delete(first);
    while (rest.size > 0) {
      const next = pick((k) => { let on = 0, any = 0; for (const p of order) { on += d(p, k); any += conn(p, k); } return on * 1000 + any * 10 - meanDepth.get(k)! - gBy.get(k)!.rank * 1e-3; });
      order.push(next); rest.delete(next);
    }
  }
  return { order, dep: d, conn };
}

/**
 * Cuts `cells` among `kids` (in their order: the first lies nearest `entry`), cells in proportion to towers: recursive bisection
 * across the longer side of the cells, then every part made contiguous (stray cells go to the neighbouring part they touch most).
 */
function partition(cells: readonly (readonly [number, number])[], kids: readonly Group[], entry: readonly [number, number]): Map<string, [number, number][]> {
  const out = new Map<string, [number, number][]>();
  const cut = (list: (readonly [number, number])[], ks: readonly Group[]) => {
    if (ks.length === 0) return;
    if (ks.length === 1) { out.set(ks[0]!.key, list.map((c) => [c[0], c[1]])); return; }
    const total = ks.reduce((s, g) => s + g.towers.size, 0);
    let half = 0, acc = 0;
    while (half < ks.length - 1 && (acc + ks[half]!.towers.size) * 2 <= total) { acc += ks[half]!.towers.size; half += 1; }
    if (half === 0) { acc = ks[0]!.towers.size; half = 1; }
    const a = ks.slice(0, half), b = ks.slice(half);
    const pts = list.map((c) => cellXY(c[0], c[1]));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = xs.reduce((s, v) => s + v, 0) / pts.length, cy = ys.reduce((s, v) => s + v, 0) / pts.length;
    const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    /* The axis across the longer side, pointing away from the entry: the first half stays on the entry side. */
    let ux = wide ? 1 : 0, uy = wide ? 0 : 1;
    if ((entry[0] - cx) * ux + (entry[1] - cy) * uy > 0) { ux = -ux; uy = -uy; }
    const idx = list.map((_, i) => i).sort((i, j) => {
      const pi = pts[i]!, pj = pts[j]!;
      const di = pi[0] * ux + pi[1] * uy, dj = pj[0] * ux + pj[1] * uy;
      if (Math.abs(di - dj) > 1e-6) return di - dj;
      const ei = -pi[0] * uy + pi[1] * ux, ej = -pj[0] * uy + pj[1] * ux;
      return ei - ej;
    });
    const n = Math.max(1, Math.min(list.length - 1, Math.round((list.length * acc) / Math.max(1, total))));
    cut(idx.slice(0, n).map((i) => list[i]!), a);
    cut(idx.slice(n).map((i) => list[i]!), b);
  };
  cut([...cells], kids);
  /*
    Compact shapes: the bisection only says roughly where each part lies (its centroid); then all parts grow together from there,
    round robin, each taking the free cell of the parent nearest its own centroid, up to its share of the cells (cells per tower).
  */
  const inParent = new Map(cells.map((c) => [cellId(c[0], c[1]), [c[0], c[1]] as [number, number]] as const));
  const seedOf = new Map<string, [number, number]>();
  for (const k of kids) {
    const list = out.get(k.key) ?? [];
    if (list.length === 0) continue;
    let x = 0, y = 0;
    for (const c of list) { const p = cellXY(c[0], c[1]); x += p[0]; y += p[1]; }
    seedOf.set(k.key, [x / list.length, y / list.length]);
  }
  const total = kids.reduce((s, g) => s + g.towers.size, 0);
  const share = new Map<string, number>();
  let given = 0;
  for (const k of kids) { const n = Math.floor((cells.length * k.towers.size) / Math.max(1, total)); share.set(k.key, n); given += n; }
  for (let i = 0; given < cells.length && kids.length > 0; i += 1) { const k = kids[i % kids.length]!; share.set(k.key, share.get(k.key)! + 1); given += 1; }
  const owner2 = new Map<string, string>();
  const grown = new Map<string, [number, number][]>(kids.map((k) => [k.key, []]));
  const front = new Map<string, Set<string>>(kids.map((k) => [k.key, new Set()]));
  const takeCell = (k: string, id: string) => {
    owner2.set(id, k);
    grown.get(k)!.push(inParent.get(id)!);
    for (const f of front.values()) f.delete(id);
    const [q, r] = inParent.get(id)!;
    for (const nb of cellNeighbours(q, r)) if (inParent.has(nb) && !owner2.has(nb)) front.get(k)!.add(nb);
  };
  const nearestFree = (to: readonly [number, number], among: Iterable<string>): string | null => {
    let best: string | null = null, bd = Infinity;
    for (const id of among) {
      if (owner2.has(id)) continue;
      const [q, r] = inParent.get(id)!;
      const [x, y] = cellXY(q, r);
      const d = Math.hypot(x - to[0], y - to[1]);
      if (d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && best !== null && id < best)) { bd = d; best = id; }
    }
    return best;
  };
  for (const k of kids) { const s = seedOf.get(k.key); if (s === undefined) continue; const id = nearestFree(s, [...inParent.keys()].sort(byCode)); if (id !== null) takeCell(k.key, id); }
  for (let round = 0; round < 100000; round += 1) {
    let grew = false;
    for (const k of kids) {
      if (grown.get(k.key)!.length >= share.get(k.key)! || !seedOf.has(k.key)) continue;
      const id = nearestFree(seedOf.get(k.key)!, [...front.get(k.key)!].sort(byCode));
      if (id === null) continue;
      takeCell(k.key, id);
      grew = true;
    }
    if (!grew) break;
  }
  /* Cells no part reached (enclosed): to the neighbouring part they touch most, until none is left. */
  for (let pass = 0; pass < 64; pass += 1) {
    let left = 0;
    for (const id of [...inParent.keys()].sort(byCode)) {
      if (owner2.has(id)) continue;
      const [q, r] = inParent.get(id)!;
      const touch = new Map<string, number>();
      for (const nb of cellNeighbours(q, r)) { const o = owner2.get(nb); if (o !== undefined) touch.set(o, (touch.get(o) ?? 0) + 1); }
      const to = [...touch].sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]))[0]?.[0];
      if (to === undefined) { left += 1; continue; }
      takeCell(to, id);
    }
    if (left === 0) break;
  }
  /* Parts that grew nothing (no seed) keep their bisection cells. */
  for (const k of kids) if (grown.get(k.key)!.length > 0) out.set(k.key, grown.get(k.key)!);
  /* Contiguity: keep each part's largest component; the rest joins the neighbouring part it touches most. */
  for (let pass = 0; pass < 12; pass += 1) {
    const owner = new Map<string, string>();
    for (const [k, list] of out) for (const c of list) owner.set(cellId(c[0], c[1]), k);
    let moved = 0;
    for (const [k, list] of [...out].sort((x, y) => byCode(x[0], y[0]))) {
      const left = new Set(list.map((c) => cellId(c[0], c[1])));
      const comps: string[][] = [];
      for (const id of [...left].sort(byCode)) {
        if (!left.has(id)) continue;
        const comp: string[] = [];
        const stack = [id];
        left.delete(id);
        while (stack.length > 0) {
          const x = stack.pop()!;
          comp.push(x);
          const [q, r] = x.split(',').map(Number) as [number, number];
          for (const nb of cellNeighbours(q, r)) if (left.has(nb)) { left.delete(nb); stack.push(nb); }
        }
        comps.push(comp);
      }
      if (comps.length <= 1) continue;
      comps.sort((x, y) => y.length - x.length || byCode(x[0]!, y[0]!));
      for (const stray of comps.slice(1)) {
        const touch = new Map<string, number>();
        for (const id of stray) { const [q, r] = id.split(',').map(Number) as [number, number]; for (const nb of cellNeighbours(q, r)) { const o = owner.get(nb); if (o !== undefined && o !== k) touch.set(o, (touch.get(o) ?? 0) + 1); } }
        const to = [...touch].sort((x, y) => y[1] - x[1] || byCode(x[0], y[0]))[0]?.[0];
        if (to === undefined) continue;
        const strays = new Set(stray);
        out.set(k, out.get(k)!.filter((c) => !strays.has(cellId(c[0], c[1]))));
        for (const id of stray) { const [q, r] = id.split(',').map(Number) as [number, number]; out.get(to)!.push([q, r]); owner.set(id, to); }
        moved += stray.length;
      }
    }
    if (moved === 0) break;
  }
  return out;
}

export function regionMapOf(input: RgInput): RgMap {
  const t0 = now();
  const order = new Map(input.towers.map((t, i) => [t.id, i] as const));
  const ctx: Ctx = { byId: new Map(input.towers.map((t) => [t.id, t] as const)), order, hintPath: hintPaths(input), areaLabel: input.areaLabel };
  const { groups, sources } = assignTop(input, ctx);
  for (const g of groups) nest(g, 1, ctx);
  const t1 = now();
  const towers = input.towers;
  const byId = ctx.byId;
  const regionOf = new Map<string, string>();
  for (const g of groups) for (const id of g.towers) regionOf.set(id, g.key);
  const gByKey = new Map(groups.map((g) => [g.key, g] as const));
  const top = orderGroups(groups, regionOf, ctx);
  const placedOrder = top.order;
  const d = top.dep, conn = top.conn;

  /* Seeds: discs next to the regions they are connected to. Start at the origin. */
  const quota = new Map(groups.map((g) => [g.key, quotaOf(g.towers.size)] as const));
  const rad = new Map(groups.map((g) => [g.key, radiusOf(quota.get(g.key)!)] as const));
  const centre = new Map<string, [number, number]>();
  const gap = CELL * 1.2;
  placedOrder.forEach((k, i) => {
    const r = rad.get(k)!;
    if (i === 0) { centre.set(k, [0, -(r + CELL * 1.6)]); return; }
    const placed = placedOrder.slice(0, i);
    const linked = placed.filter((p) => conn(p, k) > 0);
    const around = linked.length > 0 ? linked : placed;
    const total = placed.reduce((s, p) => s + conn(p, k), 0);
    let best: [number, number] | null = null;
    let bs = Infinity;
    for (let widen = 0; widen < 6 && best === null; widen += 1) {
      for (const p of around) {
        const [px, py] = centre.get(p)!;
        const dist = rad.get(p)! + r + gap + widen * CELL * 2;
        for (let a = 0; a < 24; a += 1) {
          const th = (Math.PI * 2 * a) / 24 - Math.PI / 2;
          const c: [number, number] = [px + dist * Math.cos(th), py + dist * Math.sin(th)];
          if (placed.some((q) => Math.hypot(c[0] - centre.get(q)![0], c[1] - centre.get(q)![1]) < rad.get(q)! + r + gap * 0.5)) continue;
          if (Math.hypot(c[0], c[1]) < r + CELL * 1.5) continue;
          let s = 0.35 * Math.hypot(c[0], c[1]);
          if (total > 0) for (const q of placed) s += (conn(q, k) / total) * Math.hypot(c[0] - centre.get(q)![0], c[1] - centre.get(q)![1]);
          s += (fnv1a(`${k}|${p}|${a}`) % 1000) * 1e-6;
          if (s < bs) { bs = s; best = c; }
        }
      }
    }
    centre.set(k, best ?? [0, -(r + CELL * 4) * (i + 1)]);
  });

  /* Growth: all top regions together, one cell per round each, the free cell nearest to the region's own centre. */
  const owner = new Map<string, string>();
  owner.set(cellId(0, 0), '~start');
  const cellsOf = new Map<string, [number, number][]>(groups.map((g) => [g.key, []]));
  const frontier = new Map<string, Map<string, [number, number]>>(groups.map((g) => [g.key, new Map()]));
  const take = (k: string, q: number, r: number) => {
    const id = cellId(q, r);
    owner.set(id, k);
    cellsOf.get(k)!.push([q, r]);
    for (const f of frontier.values()) f.delete(id);
    for (const [dq, dr] of DIRS) { const nq = q + dq, nr = r + dr, nid = cellId(nq, nr); if (!owner.has(nid)) frontier.get(k)!.set(nid, [nq, nr]); }
  };
  for (const k of placedOrder) {
    const [cx, cy] = centre.get(k)!;
    let [q, r] = hexRound(cx, cy);
    if (owner.has(cellId(q, r))) {
      let found: [number, number] | null = null;
      for (let ring = 1; ring < 64 && found === null; ring += 1) {
        let bq = 0, br = 0, bd = Infinity;
        for (let dq = -ring; dq <= ring; dq += 1) for (let dr = Math.max(-ring, -dq - ring); dr <= Math.min(ring, -dq + ring); dr += 1) {
          const nq = q + dq, nr = r + dr;
          if (owner.has(cellId(nq, nr))) continue;
          const [x, y] = cellXY(nq, nr);
          const dd = Math.hypot(x - cx, y - cy);
          if (dd < bd) { bd = dd; bq = nq; br = nr; }
        }
        if (bd < Infinity) found = [bq, br];
      }
      [q, r] = found ?? [q, r];
    }
    take(k, q, r);
  }
  for (let round = 0; round < 100000; round += 1) {
    let grew = false;
    for (const k of placedOrder) {
      if (cellsOf.get(k)!.length >= quota.get(k)!) continue;
      const [cx, cy] = centre.get(k)!;
      let best: [number, number] | null = null;
      let bd = Infinity;
      let bid = '';
      for (const [id, c] of frontier.get(k)!) {
        if (owner.has(id)) continue;
        const [x, y] = cellXY(c[0], c[1]);
        const dd = Math.hypot(x - cx, y - cy);
        if (dd < bd - 1e-6 || (Math.abs(dd - bd) <= 1e-6 && id < bid)) { bd = dd; best = c; bid = id; }
      }
      if (best === null) continue;
      take(k, best[0], best[1]);
      grew = true;
    }
    if (!grew) break;
  }

  /* -- Nested territories ------------------------------------------------------------------------------------------------------ */
  const nodeCells = new Map<string, [number, number][]>();
  const leafOf = new Map<string, string>();
  const parentOf = new Map<string, string | null>();
  const levelOf = new Map<string, number>();
  const nodeGroup = new Map<string, Group>();
  const entryOf = new Map<string, [number, number]>();
  const centreOfCells = (cs: readonly (readonly [number, number])[]): [number, number] => {
    if (cs.length === 0) return [0, 0];
    let x = 0, y = 0;
    for (const c of cs) { const p = cellXY(c[0], c[1]); x += p[0]; y += p[1]; }
    return [x / cs.length, y / cs.length];
  };
  const siblingsBuildOn = new Map<string, string[]>();
  const descend = (g: Group, parent: string | null, level: number, cells: [number, number][], entry: [number, number]) => {
    nodeCells.set(g.key, cells);
    parentOf.set(g.key, parent);
    levelOf.set(g.key, level);
    nodeGroup.set(g.key, g);
    entryOf.set(g.key, entry);
    if (g.children.length === 0) { for (const id of g.towers) leafOf.set(id, g.key); return; }
    const kidOf = new Map<string, string>();
    for (const k of g.children) for (const id of k.towers) kidOf.set(id, k.key);
    const ord = orderGroups(g.children, kidOf, ctx);
    const kids = ord.order.map((k) => g.children.find((x) => x.key === k)!);
    const parts = partition(cells, kids, entry);
    for (const k of kids) siblingsBuildOn.set(k.key, kids.filter((o) => o !== k && ord.dep(o.key, k.key) > 0).sort((a, b) => ord.dep(b.key, k.key) - ord.dep(a.key, k.key) || byCode(a.key, b.key)).map((o) => o.key));
    for (const k of kids) {
      const own = parts.get(k.key) ?? [];
      /* The side it is entered from: the siblings it builds on (weighted), else the parent's entry. */
      let ex = 0, ey = 0, ew = 0;
      for (const o of kids) { const w = ord.dep(o.key, k.key); if (w <= 0) continue; const c = centreOfCells(parts.get(o.key) ?? []); ex += c[0] * w; ey += c[1] * w; ew += w; }
      descend(k, g.key, level + 1, own, ew > 0 ? [ex / ew, ey / ew] : entry);
    }
  };
  for (const k of placedOrder) {
    const ins = placedOrder.filter((o) => d(o, k) > 0);
    let ex = 0, ey = 0, ew = 0;
    for (const o of ins) { const w = d(o, k); ex += centre.get(o)![0] * w; ey += centre.get(o)![1] * w; ew += w; }
    siblingsBuildOn.set(k, ins.sort((a, b) => d(b, k) - d(a, k) || byCode(a, b)));
    descend(gByKey.get(k)!, null, 0, cellsOf.get(k)!, ew > 0 ? [ex / ew, ey / ew] : [0, 0]);
  }
  const leafCentre = new Map<string, [number, number]>();
  for (const [k, cs] of nodeCells) leafCentre.set(k, centreOfCells(cs));

  /* -- Towers by role, in their deepest region ---------------------------------------------------------------------------------- */
  const out = new Map<string, RgTower>();
  const neededAnywhere = new Set<string>();
  for (const t of towers) for (const n of t.needs) neededAnywhere.add(n);
  const cellOwnerLeaf = new Map<string, string>();
  for (const [k, cs] of nodeCells) if (nodeGroup.get(k)!.children.length === 0) for (const c of cs) cellOwnerLeaf.set(cellId(c[0], c[1]), k);
  for (const [leaf, cells] of nodeCells) {
    const g = nodeGroup.get(leaf)!;
    if (g.children.length > 0) continue;
    const list = [...g.towers].sort((a, b) => order.get(a)! - order.get(b)!);
    const [mx, my] = leafCentre.get(leaf)!;
    const inside = new Set(list);
    const buildsIn = new Map<string, string[]>();
    for (const id of list) for (const n of byId.get(id)!.needs) if (inside.has(n)) { const l = buildsIn.get(n) ?? []; l.push(id); buildsIn.set(n, l); }
    const dependents = new Map<string, number>();
    for (const id of list) {
      const seen = new Set<string>();
      const stack = [...(buildsIn.get(id) ?? [])];
      while (stack.length > 0) { const x = stack.pop()!; if (seen.has(x)) continue; seen.add(x); stack.push(...(buildsIn.get(x) ?? [])); }
      dependents.set(id, seen.size);
    }
    const crossCount = new Map<string, Map<string, number>>();
    const cross = (id: string, other: string) => { const m = crossCount.get(id) ?? new Map<string, number>(); m.set(other, (m.get(other) ?? 0) + 1); crossCount.set(id, m); };
    for (const id of list) for (const n of byId.get(id)!.needs) { const o = leafOf.get(n); if (o !== undefined && o !== leaf) cross(id, o); }
    for (const t of towers) { const o = leafOf.get(t.id); if (o === leaf || o === undefined) continue; for (const n of t.needs) if (inside.has(n)) cross(n, o); }
    const facing = new Map<string, string>();
    for (const [id, m] of crossCount) facing.set(id, [...m].sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]))[0]![0]);
    const depList = list.map((id) => dependents.get(id)!).sort((a, b) => b - a);
    const coreAt = Math.max(3, depList[Math.floor(list.length * 0.15)] ?? 3);
    const roleOf = (id: string): TowerRole => (facing.has(id) ? 'border' : dependents.get(id)! >= coreAt ? 'core' : !neededAnywhere.has(id) ? 'edge' : 'inner');
    const entry = entryOf.get(leaf)!;
    const free = new Set(cells.map((c) => cellId(c[0], c[1])));
    const cellOf = new Map(cells.map((c) => [cellId(c[0], c[1]), c] as const));
    const rim = (c: readonly [number, number]) => DIRS.some(([dq, dr]) => cellOwnerLeaf.get(cellId(c[0] + dq, c[1] + dr)) !== leaf);
    const choose = (score: (c: readonly [number, number], x: number, y: number) => number): string | null => {
      let best: string | null = null;
      let bs = Infinity;
      for (const id of [...free].sort(byCode)) {
        const c = cellOf.get(id)!;
        const [x, y] = cellXY(c[0], c[1]);
        const s = score(c, x, y);
        if (s < bs - 1e-9) { bs = s; best = id; }
      }
      return best;
    };
    const place = (id: string, score: (c: readonly [number, number], x: number, y: number) => number) => {
      const at = choose(score);
      if (at === null) return;
      free.delete(at);
      const c = cellOf.get(at)!;
      const [x, y] = cellXY(c[0], c[1]);
      const role = roleOf(id);
      out.set(id, { id, region: regionOf.get(id)!, leaf, x, y, q: c[0], r: c[1], role, ...(role === 'border' ? { faces: facing.get(id)! } : {}) });
    };
    const byRole = (r: TowerRole) => list.filter((id) => roleOf(id) === r);
    for (const id of byRole('border')) { const f = leafCentre.get(facing.get(id)!)!; place(id, (_c, x, y) => Math.hypot(x - f[0], y - f[1])); }
    for (const id of byRole('core').sort((a, b) => dependents.get(b)! - dependents.get(a)! || order.get(a)! - order.get(b)!)) place(id, (_c, x, y) => Math.hypot(x - mx, y - my));
    for (const id of byRole('edge')) place(id, (c, x, y) => (rim(c) ? 0 : 1e6) - Math.hypot(x - entry[0], y - entry[1]));
    for (const id of byRole('inner').sort((a, b) => byId.get(a)!.depth - byId.get(b)!.depth || order.get(a)! - order.get(b)!)) place(id, (_c, x, y) => Math.hypot(x - entry[0], y - entry[1]));
    /* Too few cells (never on the tested worlds): the rest stands at the centre. */
    for (const id of list) if (!out.has(id)) { const [q, r] = hexRound(mx, my); out.set(id, { id, region: regionOf.get(id)!, leaf, x: mx, y: my, q, r, role: roleOf(id) }); }
  }

  /* -- Regions of every level -------------------------------------------------------------------------------------------------- */
  const nodes = new Map<string, RgRegion>();
  for (const [k, g] of nodeGroup) {
    const list = [...g.towers].sort((a, b) => order.get(a)! - order.get(b)!);
    const inside = new Set(list);
    let all = 0, kept = 0;
    const pulling: [string, number][] = [];
    const dependents = new Map<string, number>(list.map((id) => [id, 0]));
    for (const id of list) {
      let outside = 0;
      for (const n of byId.get(id)!.needs) {
        if (!byId.has(n)) continue;
        all += 1;
        if (inside.has(n)) { kept += 1; dependents.set(n, (dependents.get(n) ?? 0) + 1); } else outside += 1;
      }
      if (outside > 0) pulling.push([id, outside]);
    }
    pulling.sort((a, b) => b[1] - a[1] || order.get(a[0])! - order.get(b[0])!);
    const central = [...list].sort((a, b) => dependents.get(b)! - dependents.get(a)! || byId.get(a)!.depth - byId.get(b)!.depth || order.get(a)! - order.get(b)!)[0] ?? list[0]!;
    const cs = nodeCells.get(k) ?? [];
    const pts = cs.map((c) => cellXY(c[0], c[1]));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    nodes.set(k, {
      key: k, parent: parentOf.get(k) ?? null, children: g.children.map((c) => c.key), level: levelOf.get(k)!, towers: list, source: g.source, name: g.name,
      central, inside: all === 0 ? 1 : kept / all, pulling, buildsOn: siblingsBuildOn.get(k) ?? [], centre: leafCentre.get(k)!, entry: entryOf.get(k) ?? [0, 0],
      box: pts.length === 0 ? [-CELL, -CELL, CELL, CELL] : [Math.min(...xs) - CELL, Math.min(...ys) - CELL, Math.max(...xs) + CELL, Math.max(...ys) + CELL],
      ...(g.source === 'hint' && g.hint?.question !== undefined ? { question: g.hint.question } : {}), ...(g.set === undefined ? {} : { set: g.set })
    });
  }
  const regions = placedOrder.map((k) => nodes.get(k)!);

  /* Cells with their path; top-level borders. */
  const pathOf = new Map<string, string[]>();
  for (const [k, cs] of nodeCells) for (const c of cs) { const id = cellId(c[0], c[1]); const p = pathOf.get(id) ?? []; p.push(k); pathOf.set(id, p); }
  const cellsAll: RgCell[] = [];
  const borders: [number, number, number, number, string][] = [];
  for (const k of placedOrder) for (const [q, r] of cellsOf.get(k)!) {
    const path = (pathOf.get(cellId(q, r)) ?? [k]).slice().sort((a, b) => levelOf.get(a)! - levelOf.get(b)!);
    cellsAll.push({ q, r, region: k, path });
    const corners = cellCorners(q, r);
    DIRS.forEach(([dq, dr], i) => {
      if (owner.get(cellId(q + dq, r + dr)) === k) return;
      const [a, b] = EDGE[i]!;
      borders.push([corners[a]![0], corners[a]![1], corners[b]![0], corners[b]![1], k]);
    });
  }
  const edges: [string, string][] = [];
  for (const t of towers) for (const n of t.needs) if (byId.has(n)) edges.push([n, t.id]);
  const xs = cellsAll.map((c) => cellXY(c.q, c.r)[0]), ys = cellsAll.map((c) => cellXY(c.q, c.r)[1]);
  const box: [number, number, number, number] = cellsAll.length === 0 ? [-100, -100, 100, 100]
    : [Math.min(0, ...xs) - CELL * 2, Math.min(0, ...ys) - CELL * 2, Math.max(0, ...xs) + CELL * 2, Math.max(0, ...ys) + CELL * 2];
  const t2 = now();
  return { regions, nodes, regionOf, leafOf, towers: out, cells: cellsAll, borders, edges, start: [0, 0], box, sources, ms: { regions: t1 - t0, layout: t2 - t1 } };
}

/** Regions whose prerequisites leave too often (< 80 % inside) — the debug overlay warns about them. */
export const leaky = (r: RgRegion): boolean => r.inside < INSIDE_WARN;

/* -- Levels: what one screen shows ------------------------------------------------------------------------------------------------ */

/** The parts shown at a level: the top regions (null) or the children of a region. */
export const partsAt = (map: RgMap, at: string | null): readonly RgRegion[] =>
  at === null ? map.regions : (map.nodes.get(at)?.children ?? []).map((k) => map.nodes.get(k)!).filter((x) => x !== undefined);

/** The region of a level a cell belongs to (null: outside `at`). */
export function partOfCell(map: RgMap, c: RgCell, at: string | null): string | null {
  if (at === null) return c.path[0] ?? c.region;
  const lv = map.nodes.get(at)?.level;
  if (lv === undefined || c.path[lv] !== at) return null;
  return c.path[lv + 1] ?? null;
}

/** The path from the top to a region (inclusive). */
export function pathTo(map: RgMap, key: string | null): string[] {
  const out: string[] = [];
  let at = key;
  while (at !== null && at !== undefined && out.length < 12) { out.unshift(at); at = map.nodes.get(at)?.parent ?? null; }
  return out;
}

/** Borders between the parts of a level (and between a part and anything else), as segments. */
export function bordersAt(map: RgMap, at: string | null): [number, number, number, number][] {
  const partOf = new Map<string, string | null>();
  for (const c of map.cells) partOf.set(cellKeyOf(c), partOfCell(map, c, at));
  const out: [number, number, number, number][] = [];
  for (const c of map.cells) {
    const mine = partOf.get(cellKeyOf(c));
    if (mine === null || mine === undefined) continue;
    const corners = cellCorners(c.q, c.r);
    DIRS.forEach(([dq, dr], i) => {
      if (partOf.get(cellId(c.q + dq, c.r + dr)) === mine) return;
      const [a, b] = EDGE[i]!;
      out.push([corners[a]![0], corners[a]![1], corners[b]![0], corners[b]![1]]);
    });
  }
  return out;
}

/** One connector per pair of NEIGHBOURING parts of a level: how many prerequisites cross between them, where on their border. */
export interface Connector { readonly a: string; readonly b: string; readonly weight: number; readonly x: number; readonly y: number; readonly angle: number }

export function connectorsAt(map: RgMap, at: string | null): Connector[] {
  const parts = partsAt(map, at);
  const partOfTower = new Map<string, string>();
  for (const p of parts) for (const id of p.towers) partOfTower.set(id, p.key);
  const weight = new Map<string, number>();
  const pk = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);
  for (const [n, t] of map.edges) {
    const a = partOfTower.get(n), b = partOfTower.get(t);
    if (a === undefined || b === undefined || a === b) continue;
    weight.set(pk(a, b), (weight.get(pk(a, b)) ?? 0) + 1);
  }
  /* Shared border edges per pair (neighbours only). */
  const partOf = new Map<string, string | null>();
  for (const c of map.cells) partOf.set(cellKeyOf(c), partOfCell(map, c, at));
  const shared = new Map<string, [number, number][]>();
  for (const c of map.cells) {
    const mine = partOf.get(cellKeyOf(c));
    if (mine === null || mine === undefined) continue;
    const corners = cellCorners(c.q, c.r);
    DIRS.forEach(([dq, dr], i) => {
      const o = partOf.get(cellId(c.q + dq, c.r + dr));
      if (o === null || o === undefined || o === mine || mine > o) return;
      const [a, b] = EDGE[i]!;
      const l = shared.get(pk(mine, o)) ?? [];
      l.push([(corners[a]![0] + corners[b]![0]) / 2, (corners[a]![1] + corners[b]![1]) / 2]);
      shared.set(pk(mine, o), l);
    });
  }
  const out: Connector[] = [];
  for (const [k, w] of [...weight].sort((x, y) => byCode(x[0], y[0]))) {
    const mids = shared.get(k);
    if (mids === undefined || mids.length === 0) continue;
    const [a, b] = k.split('\n') as [string, string];
    const mx = mids.reduce((s, p) => s + p[0], 0) / mids.length, my = mids.reduce((s, p) => s + p[1], 0) / mids.length;
    /* On the border: the shared edge nearest the mean. */
    const at2 = [...mids].sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my))[0]!;
    const ca = map.nodes.get(a)!.centre, cb = map.nodes.get(b)!.centre;
    out.push({ a, b, weight: w, x: at2[0], y: at2[1], angle: Math.atan2(cb[1] - ca[1], cb[0] - ca[0]) });
  }
  return out;
}
