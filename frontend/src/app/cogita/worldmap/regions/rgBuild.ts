/**
 * 2026-12-17 — THE REGIONS VIEW, ITS MODEL (test view "regiony (test)", next to the classic world map). Pure: no DOM, no React, no
 * texts. Computed live in the browser from the world the classic map already has, deterministic, cached per world (never per frame),
 * stored nowhere. Checked in `scripts/app-wm-regions-view-check.mjs`.
 *
 * GEOGRAPHY FOLLOWS PREREQUISITES ONLY. Topics, people, stages, stories, labs and lessons never move a tower — they are lenses
 * (`rgLenses.ts`) drawn over this map.
 *
 * <code>
 *   Regions   groups of towers that need each other (typically 30–60). The source, per tower, in this order:
 *               0 the world's own hint (`settings.mapHints.regions`, a tower or a whole area)
 *               1 the world part (`_part`, when the world has at least two parts)
 *               2 the top-level area (the highest block of the `"part": "up"` hierarchy, when ≥ 2 areas cover ≥ half the rest)
 *               3 a proposal from the prerequisite graph: label propagation in the world's order (a tower joins the region most
 *                 of its prerequisites are in, up to 60), then groups below 30 merge with the neighbour they share most
 *                 prerequisites with (never above 60); a small proposal group joins a named region (0–2) only when no proposal
 *                 neighbour can take it; named regions never merge with each other. Chosen over `regions.ts` for stability:
 *                 there a few added towers regrouped most of the world
 *   Order     the region most others build on lies next to Start; then, one by one, the region that builds most on those placed
 *   Land      hex cells; each region a disc-like seed next to the regions it is connected to, then all grow together (round robin)
 *             to their quota (towers × 1.45, rounded up to a multiple of 6 so small edits rarely change it): one contiguous area
 *   Towers    by role: border (needs / is needed by another region) on the cells facing that region; core (most towers of the
 *             region depend on it) in the middle; edge (nobody needs it) at the outer rim; the rest by depth from the entry side
 * </code>
 */

import { fnv1a } from '../wmLayout';
import type { World } from '../wmTypes';
import type { MapHints } from './rgHints';

/* -- Input -------------------------------------------------------------------------------------------------------------------- */

export interface RgTowerIn {
  readonly id: string;
  readonly label: string;
  readonly needs: readonly string[];
  readonly depth: number;
  /** The world part (`_part`), if any. */
  readonly part?: string;
  /** The blocks above the tower, innermost first (the last is the top-level area). */
  readonly areas: readonly string[];
}

export interface RgInput {
  /** In the world's order (foundations first). */
  readonly towers: readonly RgTowerIn[];
  readonly areaLabel: (id: string) => string;
  readonly hints: MapHints;
}

/** The input from the world the classic map already built. `partOf`: the `_part` of an entry (the store has it). */
export function rgInputOf(world: World, partOf: (id: string) => string | undefined, hints: MapHints): RgInput {
  /* The block hierarchy from the raw entries ("part": "up" from the part, "down" from the block). */
  const parent = new Map<string, string>();
  for (const e of world.entries.values()) {
    for (const r of e.refs) {
      if (r.part === 'up' && r.prerequisite === undefined && world.entries.has(r.to) && r.to !== e.id && !parent.has(e.id)) parent.set(e.id, r.to);
      if (r.part === 'down' && r.prerequisite === undefined && world.entries.has(r.to) && r.to !== e.id && !parent.has(r.to)) parent.set(r.to, e.id);
    }
  }
  const chain = (id: string): string[] => {
    const out: string[] = [];
    let at = parent.get(id);
    while (at !== undefined && !out.includes(at) && out.length < 16) { out.push(at); at = parent.get(at); }
    return out;
  };
  const towers = world.order.map((id): RgTowerIn => {
    const p = world.places.get(id)!;
    const part = partOf(id);
    return { id, label: p.label, needs: p.needs, depth: p.depth, ...(part === undefined || part === '' ? {} : { part }), areas: chain(id) };
  });
  return { towers, areaLabel: (id) => world.entries.get(id)?.label ?? id, hints };
}

/* -- Output ------------------------------------------------------------------------------------------------------------------- */

export type RegionSource = 'hint' | 'part' | 'area' | 'proposal';
export type TowerRole = 'border' | 'core' | 'edge' | 'inner';

export interface RgRegion {
  readonly key: string;
  /** The towers, in the world's order. */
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
  /** Regions it builds on (prerequisites of its towers lie there), most edges first. */
  readonly buildsOn: readonly string[];
  readonly centre: readonly [number, number];
  /** Bounding box of its cells [x0, y0, x1, y1]. */
  readonly box: readonly [number, number, number, number];
}

export interface RgTower {
  readonly id: string;
  readonly region: string;
  readonly x: number;
  readonly y: number;
  readonly role: TowerRole;
  /** For a border tower: the region it faces. */
  readonly faces?: string;
}

export interface RgCell { readonly q: number; readonly r: number; readonly region: string }

export interface RgMap {
  readonly regions: readonly RgRegion[];
  readonly regionOf: ReadonlyMap<string, string>;
  readonly towers: ReadonlyMap<string, RgTower>;
  readonly cells: readonly RgCell[];
  /** Region borders as segments [x1, y1, x2, y2] between two different regions or a region and open land. */
  readonly borders: readonly (readonly [number, number, number, number, string])[];
  readonly start: readonly [number, number];
  readonly box: readonly [number, number, number, number];
  /** Which sources were used (the debug overlay names them). */
  readonly sources: readonly RegionSource[];
  readonly ms: { readonly regions: number; readonly layout: number };
}

/* -- Constants ---------------------------------------------------------------------------------------------------------------- */

export const REGION_MIN = 30;
export const REGION_MAX = 60;
/** The hex cell radius (world units). */
export const CELL = 28;
const SQ3 = Math.sqrt(3);
const INSIDE_WARN = 0.8;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/* -- 1. Regions ----------------------------------------------------------------------------------------------------------------- */

interface Group { key: string; towers: Set<string>; fixed: boolean; source: RegionSource; name: string | null; rank: number }

function assignRegions(input: RgInput): { groups: Group[]; sources: RegionSource[] } {
  const towers = input.towers;
  const ids = towers.map((t) => t.id);
  const has = new Set(ids);
  const byId = new Map(towers.map((t) => [t.id, t] as const));
  const groups = new Map<string, Group>();
  const of = new Map<string, string>();
  const put = (id: string, key: string, source: RegionSource, name: string | null, rank: number) => {
    let g = groups.get(key);
    if (g === undefined) { g = { key, towers: new Set(), fixed: source !== 'proposal', source, name, rank }; groups.set(key, g); }
    g.towers.add(id);
    of.set(id, key);
  };
  /* 0 — the world's own hints (first hint wins per tower). */
  input.hints.regions.forEach((h, i) => {
    const areas = new Set(h.areas);
    for (const t of towers) if (!of.has(t.id) && (h.towers.includes(t.id) || t.areas.some((a) => areas.has(a)))) put(t.id, `h:${i}`, 'hint', h.name, i);
  });
  /* 1 — the world part, when there are at least two. */
  const rest = () => towers.filter((t) => !of.has(t.id));
  const parts = [...new Set(rest().flatMap((t) => (t.part === undefined ? [] : [t.part])))].sort(byCode);
  if (parts.length >= 2) for (const t of rest()) if (t.part !== undefined) put(t.id, `p:${t.part}`, 'part', t.part, 1000 + parts.indexOf(t.part));
  /* 2 — the top-level area, when at least two cover at least half of what is left. */
  const left = rest();
  const tops = new Map<string, number>();
  for (const t of left) { const top = t.areas[t.areas.length - 1]; if (top !== undefined) tops.set(top, (tops.get(top) ?? 0) + 1); }
  const covered = [...tops.values()].reduce((s, n) => s + n, 0);
  if (tops.size >= 2 && covered * 2 >= left.length) {
    const topOrder = [...tops.keys()].sort(byCode);
    for (const t of left) { const top = t.areas[t.areas.length - 1]; if (top !== undefined) put(t.id, `a:${top}`, 'area', input.areaLabel(top), 2000 + topOrder.indexOf(top)); }
  }
  /*
    3 — a proposal from the prerequisites for whatever is left: deterministic label propagation in the world's order (foundations
    first) — a tower joins the region most of its prerequisites are in (while it has room), otherwise it starts one. Local by design:
    a tower added later changes nothing before it in the order (`regions.ts` regroups globally and moved most towers on a small edit).
  */
  const size = new Map<string, number>();
  for (const t of rest()) {
    const votes = new Map<string, number>();
    for (const n of t.needs) { const k = of.get(n); if (k !== undefined && k.startsWith('x:')) votes.set(k, (votes.get(k) ?? 0) + 1); }
    const ranked = [...votes].sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]));
    const key = ranked.find(([k]) => (size.get(k) ?? 0) < REGION_MAX)?.[0] ?? `x:${t.id}`;
    put(t.id, key, 'proposal', null, 3000);
    size.set(key, (size.get(key) ?? 0) + 1);
  }

  /* Merging: proposal groups below REGION_MIN join their best-connected neighbour (named regions only absorb). */
  const edges = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, n: number) => { const m = edges.get(a) ?? new Map<string, number>(); m.set(b, (m.get(b) ?? 0) + n); edges.set(a, m); };
  for (const t of towers) for (const n of t.needs) {
    if (!has.has(n)) continue;
    const a = of.get(t.id)!, b = of.get(n)!;
    if (a !== b) { link(a, b, 1); link(b, a, 1); }
  }
  const depthOf = (g: Group): number => { let s = 0; for (const id of g.towers) s += byId.get(id)!.depth; return g.towers.size === 0 ? 0 : s / g.towers.size; };
  const stuck = new Set<string>();
  for (let guard = 0; guard < 100000; guard += 1) {
    const small = [...groups.values()].filter((g) => !g.fixed && g.towers.size < REGION_MIN && !stuck.has(g.key)).sort((a, b) => a.towers.size - b.towers.size || byCode(a.key, b.key));
    const g = small[0];
    if (g === undefined) break;
    const near = edges.get(g.key) ?? new Map<string, number>();
    let best: Group | null = null;
    /* Proposal neighbours with room first; a named region only when no proposal neighbour can take it. */
    for (const fixedOnes of [false, true]) {
      let bestScore = -1;
      for (const [k, w] of [...near].sort((a, b) => byCode(a[0], b[0]))) {
        const o = groups.get(k);
        if (o === undefined || w <= 0 || o.fixed !== fixedOnes) continue;
        if (!o.fixed && g.towers.size + o.towers.size > REGION_MAX) continue;
        const score = w / (g.towers.size + o.towers.size);
        if (score > bestScore) { best = o; bestScore = score; }
      }
      if (best !== null) break;
    }
    if (best === null) {
      /* Not connected (or every neighbour is full): the closest proposal group by depth that still has room. */
      const dg = depthOf(g);
      const others = [...groups.values()].filter((o) => o !== g && !o.fixed && g.towers.size + o.towers.size <= REGION_MAX)
        .sort((a, b) => Math.abs(depthOf(a) - dg) - Math.abs(depthOf(b) - dg) || byCode(a.key, b.key));
      best = others[0] ?? null;
    }
    if (best === null) { stuck.add(g.key); continue; }
    /* Merge g into best. */
    for (const id of g.towers) { best.towers.add(id); of.set(id, best.key); }
    groups.delete(g.key);
    const gm = edges.get(g.key) ?? new Map<string, number>();
    edges.delete(g.key);
    for (const [k, w] of gm) {
      const m = edges.get(k);
      if (m !== undefined) m.delete(g.key);
      if (k === best.key) continue;
      link(best.key, k, w);
      link(k, best.key, w);
    }
    edges.get(best.key)?.delete(best.key);
  }
  const order = new Map(ids.map((id, i) => [id, i] as const));
  const out = [...groups.values()].filter((g) => g.towers.size > 0);
  /* A proposal region is named by its content (its first tower), so its key follows what it holds, not the order of merging. */
  for (const g of out) if (g.source === 'proposal') g.key = `r:${[...g.towers].sort((a, b) => order.get(a)! - order.get(b)!)[0]}`;
  const sources = [...new Set(out.map((g) => g.source))].sort((a, b) => ['hint', 'part', 'area', 'proposal'].indexOf(a) - ['hint', 'part', 'area', 'proposal'].indexOf(b));
  return { groups: out, sources };
}

/* -- 2. Hex grid ---------------------------------------------------------------------------------------------------------------- */

const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
/* Per direction of DIRS (pixel angles 0°, −60°, −120°, 180°, 120°, 60°): the two corners of the shared edge (corner j at 60j − 30°). */
const EDGE: readonly (readonly [number, number])[] = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]];
const cellId = (q: number, r: number): string => `${q},${r}`;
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

/* -- 3. Layout ------------------------------------------------------------------------------------------------------------------ */

const quotaOf = (n: number): number => Math.max(n + 2, Math.ceil((n * 1.45) / 6) * 6);
const radiusOf = (cells: number): number => CELL * Math.sqrt(cells * 0.827);

export function regionMapOf(input: RgInput): RgMap {
  const t0 = now();
  const { groups, sources } = assignRegions(input);
  const t1 = now();
  const towers = input.towers;
  const byId = new Map(towers.map((t) => [t.id, t] as const));
  const regionOf = new Map<string, string>();
  for (const g of groups) for (const id of g.towers) regionOf.set(id, g.key);
  const gByKey = new Map(groups.map((g) => [g.key, g] as const));
  const worldOrder = new Map(towers.map((t, i) => [t.id, i] as const));

  /* Directed region edges: dep[a][b] = towers in b needing towers in a (b builds on a). */
  const dep = new Map<string, Map<string, number>>();
  const addDep = (a: string, b: string) => { const m = dep.get(a) ?? new Map<string, number>(); m.set(b, (m.get(b) ?? 0) + 1); dep.set(a, m); };
  for (const t of towers) for (const n of t.needs) { const a = regionOf.get(n), b = regionOf.get(t.id); if (a !== undefined && b !== undefined && a !== b) addDep(a, b); }
  const d = (a: string, b: string): number => dep.get(a)?.get(b) ?? 0;
  const conn = (a: string, b: string): number => d(a, b) + d(b, a);
  const meanDepth = new Map(groups.map((g) => { let s = 0; for (const id of g.towers) s += byId.get(id)!.depth; return [g.key, s / Math.max(1, g.towers.size)] as const; }));
  const keys = groups.map((g) => g.key).sort((a, b) => gByKey.get(a)!.rank - gByKey.get(b)!.rank || meanDepth.get(a)! - meanDepth.get(b)! || byCode(a, b));
  /* The order: foundation first (most others build on it), then whatever builds most on the placed ones. */
  const outW = (k: string): number => [...(dep.get(k)?.values() ?? [])].reduce((s, n) => s + n, 0);
  const placedOrder: string[] = [];
  const rest = new Set(keys);
  const pick = (score: (k: string) => number): string => {
    let best = '';
    let bs = -Infinity;
    for (const k of keys) {
      if (!rest.has(k)) continue;
      const s = score(k);
      if (s > bs + 1e-9) { best = k; bs = s; }
    }
    return best;
  };
  if (keys.length > 0) {
    const first = pick((k) => outW(k) * 1000 - meanDepth.get(k)! - gByKey.get(k)!.rank * 1e-3);
    placedOrder.push(first); rest.delete(first);
    while (rest.size > 0) {
      const next = pick((k) => { let on = 0, any = 0; for (const p of placedOrder) { on += d(p, k); any += conn(p, k); } return on * 1000 + any * 10 - meanDepth.get(k)! - gByKey.get(k)!.rank * 1e-3; });
      placedOrder.push(next); rest.delete(next);
    }
  }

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
          /* Tie-break: a stable tiny nudge per region and angle. */
          s += (fnv1a(`${k}|${p}|${a}`) % 1000) * 1e-6;
          if (s < bs) { bs = s; best = c; }
        }
      }
    }
    centre.set(k, best ?? [0, -(r + CELL * 4) * (i + 1)]);
  });

  /* Growth: all regions together, one cell per round each, the free cell nearest to the region's own centre. */
  const owner = new Map<string, string>();
  const START = cellId(0, 0);
  owner.set(START, '~start');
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
    /* Occupied: the nearest free cell (spiral by rings). */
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

  /* -- Towers by role ---------------------------------------------------------------------------------------------------------- */
  const out = new Map<string, RgTower>();
  const regions: RgRegion[] = [];
  const cellCentre = (c: readonly [number, number]) => cellXY(c[0], c[1]);
  for (const k of placedOrder) {
    const g = gByKey.get(k)!;
    const list = [...g.towers].sort((a, b) => worldOrder.get(a)! - worldOrder.get(b)!);
    const cells = cellsOf.get(k)!;
    const pts = cells.map(cellCentre);
    const mx = pts.reduce((s, p) => s + p[0], 0) / Math.max(1, pts.length), my = pts.reduce((s, p) => s + p[1], 0) / Math.max(1, pts.length);
    /* In-region dependents (transitive) and the role of each tower. */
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
    const neededAnywhere = new Set<string>();
    for (const t of towers) for (const n of t.needs) neededAnywhere.add(n);
    const facing = new Map<string, string>();
    const crossCount = new Map<string, Map<string, number>>();
    const cross = (id: string, other: string) => { const m = crossCount.get(id) ?? new Map<string, number>(); m.set(other, (m.get(other) ?? 0) + 1); crossCount.set(id, m); };
    for (const id of list) for (const n of byId.get(id)!.needs) { const o = regionOf.get(n); if (o !== undefined && o !== k) cross(id, o); }
    for (const t of towers) { const o = regionOf.get(t.id); if (o === k) continue; for (const n of t.needs) if (inside.has(n) && o !== undefined) cross(n, o); }
    for (const [id, m] of crossCount) facing.set(id, [...m].sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]))[0]![0]);
    const depList = list.map((id) => dependents.get(id)!).sort((a, b) => b - a);
    const coreAt = Math.max(3, depList[Math.floor(list.length * 0.15)] ?? 3);
    const roleOf = (id: string): TowerRole => (facing.has(id) ? 'border' : dependents.get(id)! >= coreAt ? 'core' : !neededAnywhere.has(id) ? 'edge' : 'inner');
    /* Cells: free while placing. The entry point: the regions it builds on (weighted), the foundation: Start. */
    const ins = [...(groups.map((x) => x.key))].filter((o) => d(o, k) > 0);
    let ex = 0, ey = 0, ew = 0;
    for (const o of ins) { const w = d(o, k); ex += centre.get(o)![0] * w; ey += centre.get(o)![1] * w; ew += w; }
    const entry: [number, number] = ew > 0 ? [ex / ew, ey / ew] : [0, 0];
    const free = new Set(cells.map((c) => cellId(c[0], c[1])));
    const cellOf = new Map(cells.map((c) => [cellId(c[0], c[1]), c] as const));
    const rim = (c: readonly [number, number]) => DIRS.some(([dq, dr]) => !owner.has(cellId(c[0] + dq, c[1] + dr)));
    const choose = (score: (c: readonly [number, number], x: number, y: number) => number): string | null => {
      let best: string | null = null;
      let bs = Infinity;
      for (const id of [...free].sort(byCode)) {
        const c = cellOf.get(id)!;
        const [x, y] = cellCentre(c);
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
      const [x, y] = cellCentre(c);
      const role = roleOf(id);
      out.set(id, { id, region: k, x, y, role, ...(role === 'border' ? { faces: facing.get(id)! } : {}) });
    };
    const byRole = (r: TowerRole) => list.filter((id) => roleOf(id) === r);
    for (const id of byRole('border')) { const f = centre.get(facing.get(id)!)!; place(id, (_c, x, y) => Math.hypot(x - f[0], y - f[1])); }
    for (const id of byRole('core').sort((a, b) => dependents.get(b)! - dependents.get(a)! || worldOrder.get(a)! - worldOrder.get(b)!)) place(id, (_c, x, y) => Math.hypot(x - mx, y - my));
    for (const id of byRole('edge')) place(id, (c, x, y) => (rim(c) ? 0 : 1e6) - Math.hypot(x - entry[0], y - entry[1]));
    for (const id of byRole('inner').sort((a, b) => byId.get(a)!.depth - byId.get(b)!.depth || worldOrder.get(a)! - worldOrder.get(b)!)) place(id, (_c, x, y) => Math.hypot(x - entry[0], y - entry[1]));
    /* A region with too few cells (enclosed): the rest stands at its centre (never happens on the tested worlds). */
    for (const id of list) if (!out.has(id)) out.set(id, { id, region: k, x: mx, y: my, role: roleOf(id) });

    /* Statistics: how many prerequisites stay inside; who pulls outward. */
    let all = 0, kept = 0;
    const pulling: [string, number][] = [];
    for (const id of list) {
      let outside = 0;
      for (const n of byId.get(id)!.needs) { if (!regionOf.has(n)) continue; all += 1; if (inside.has(n)) kept += 1; else outside += 1; }
      if (outside > 0) pulling.push([id, outside]);
    }
    pulling.sort((a, b) => b[1] - a[1] || worldOrder.get(a[0])! - worldOrder.get(b[0])!);
    const central = [...list].sort((a, b) => dependents.get(b)! - dependents.get(a)! || byId.get(a)!.depth - byId.get(b)!.depth || worldOrder.get(a)! - worldOrder.get(b)!)[0] ?? list[0]!;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    regions.push({
      key: k, towers: list, source: g.source, name: g.name, central, inside: all === 0 ? 1 : kept / all, pulling,
      buildsOn: ins.sort((a, b) => d(b, k) - d(a, k) || byCode(a, b)),
      centre: [mx, my], box: [Math.min(...xs) - CELL, Math.min(...ys) - CELL, Math.max(...xs) + CELL, Math.max(...ys) + CELL]
    });
  }

  /* Borders: an edge of a cell whose neighbour belongs elsewhere. */
  const cellsAll: RgCell[] = [];
  const borders: [number, number, number, number, string][] = [];
  for (const k of placedOrder) for (const [q, r] of cellsOf.get(k)!) {
    cellsAll.push({ q, r, region: k });
    const corners = cellCorners(q, r);
    DIRS.forEach(([dq, dr], i) => {
      if (owner.get(cellId(q + dq, r + dr)) === k) return;
      const [a, b] = EDGE[i]!;
      borders.push([corners[a]![0], corners[a]![1], corners[b]![0], corners[b]![1], k]);
    });
  }
  const xs = cellsAll.map((c) => cellXY(c.q, c.r)[0]), ys = cellsAll.map((c) => cellXY(c.q, c.r)[1]);
  const box: [number, number, number, number] = cellsAll.length === 0 ? [-100, -100, 100, 100]
    : [Math.min(0, ...xs) - CELL * 2, Math.min(0, ...ys) - CELL * 2, Math.max(0, ...xs) + CELL * 2, Math.max(0, ...ys) + CELL * 2];
  const t2 = now();
  return { regions, regionOf, towers: out, cells: cellsAll, borders, start: [0, 0], box, sources, ms: { regions: t1 - t0, layout: t2 - t1 } };
}

/** Regions whose prerequisites leave too often (< 80 % inside) — the debug overlay warns about them. */
export const leaky = (r: RgRegion): boolean => r.inside < INSIDE_WARN;
