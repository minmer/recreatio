/**
 * 2026-12-19 (map round 3) — THE HUB OF EVERY REGION: which hub each lab, story, question path and lesson belongs to. Pure.
 *
 * A hub is a PLACE, not a tower (no prerequisites, never conquered, gates nothing). Every region of every level has one; the world's
 * hub is Start. Hubs exist only when the world asks for them (`hubsWanted`: a `hub` in any region of `mapHints`, or `look`) — a world
 * without them is drawn exactly as before.
 * <code>
 *   explicit   `regions[].hub.things` (any depth, list order): the first hub listing a thing wins (`rgChecks` hubTwice reports the rest)
 *   pinned     `at` in the hints wins over every hub: the thing stands at its tower as before
 *   start      a story whose hint names a start tower: the deepest region of that tower; `start: "edge"`: the world hub (Start)
 *   default    the towers that decide (`core`: a lab's needed towers, a story's taught ones; else all its towers): the deepest region
 *              holding MORE THAN HALF of them; otherwise the lowest region containing all of them (a group hub), else the world hub.
 *              Rejected: "the region holding most, ties to the first" alone — a lab needing one tower in each of two regions would
 *              stand in one of them, where nobody looks for what applies to both
 * </code>
 * Things are listed per hub in a fixed order of kinds (labs, stories, paths, lessons), then by id — the picture is stable.
 */

import type { MapHints, RegionHint } from './rgHints';

/** The key of the world's hub (it stands at Start). */
export const WORLD_HUB = '~start';
/** The order of the satellites on a hub's ring (the intro comes last). */
export const HUB_KINDS = ['lab', 'story', 'path', 'lesson'] as const;
export type HubKind = (typeof HUB_KINDS)[number];

export interface HubAnchor {
  readonly id: string;
  readonly kind: HubKind;
  readonly towers: readonly string[];
  readonly at?: string;
  readonly core?: readonly string[];
  readonly pinned?: boolean;
  readonly start?: string;
  readonly edge?: boolean;
}

export interface HubTreeNode { readonly parent: string | null }

export interface HubsInput {
  /** Every region of the map (`RgMap.nodes`). */
  readonly nodes: ReadonlyMap<string, HubTreeNode>;
  /** Tower → its deepest region (`RgMap.leafOf`). */
  readonly leafOf: ReadonlyMap<string, string>;
  readonly hints: MapHints;
  readonly anchors: readonly HubAnchor[];
}

export interface HubPlan {
  /** Thing → the hub it stands at (a region key or WORLD_HUB); things pinned to a tower are absent. */
  readonly of: ReadonlyMap<string, string>;
  /** Hub → its intro (a flow or slides id) from the hints. */
  readonly intro: ReadonlyMap<string, string>;
  /** Hub → its things in the fixed order (kinds, then id). */
  readonly things: ReadonlyMap<string, readonly { readonly id: string; readonly kind: HubKind }[]>;
}

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The region key `rgBuild.ts` gives a hint region at this path (indices, top first): `h:0/h:2`. */
export const hintKey = (path: readonly number[]): string => path.map((i) => `h:${i}`).join('/');

/** The regions from a key up to the top (the key first). */
function chainOf(nodes: ReadonlyMap<string, HubTreeNode>, key: string): string[] {
  const out: string[] = [];
  for (let k: string | null = key; k !== null && out.length < 16; k = nodes.get(k)?.parent ?? null) out.push(k);
  return out;
}

/** The lowest region containing all these deepest regions (null: only the world). */
export function lowestCommon(nodes: ReadonlyMap<string, HubTreeNode>, leaves: readonly string[]): string | null {
  if (leaves.length === 0) return null;
  let common = chainOf(nodes, leaves[0]!);
  for (const l of leaves.slice(1)) { const c = new Set(chainOf(nodes, l)); common = common.filter((k) => c.has(k)); }
  return common[0] ?? null;
}

/** The hub a thing stands at by default (see the header). */
export function defaultHub(input: Pick<HubsInput, 'nodes' | 'leafOf'>, a: HubAnchor): string {
  if (a.kind === 'story' && a.start !== undefined) return input.leafOf.get(a.start) ?? WORLD_HUB;
  if (a.kind === 'story' && a.edge === true) return WORLD_HUB;
  const deciding = (a.core !== undefined && a.core.some((t) => input.leafOf.has(t)) ? a.core : a.towers).filter((t) => input.leafOf.has(t));
  if (deciding.length === 0) return WORLD_HUB;
  const count = new Map<string, number>();
  const first = new Map<string, number>();
  deciding.forEach((t, i) => { const l = input.leafOf.get(t)!; count.set(l, (count.get(l) ?? 0) + 1); if (!first.has(l)) first.set(l, i); });
  const [best, n] = [...count].sort((x, y) => y[1] - x[1] || first.get(x[0])! - first.get(y[0])!)[0]!;
  if (n * 2 > deciding.length) return best;
  return lowestCommon(input.nodes, [...count.keys()]) ?? WORLD_HUB;
}

/** Which hub every thing stands at, the intros, and each hub's things in their fixed order. */
export function hubPlanOf(input: HubsInput): HubPlan {
  const known = new Map(input.anchors.map((a) => [a.id, a] as const));
  const of = new Map<string, string>();
  const intro = new Map<string, string>();
  const walk = (list: readonly RegionHint[], prefix: readonly number[]) => list.forEach((r, i) => {
    const path = [...prefix, i];
    const key = hintKey(path);
    if (r.hub !== undefined && input.nodes.has(key)) {
      if (r.hub.intro !== undefined && !intro.has(key)) intro.set(key, r.hub.intro);
      for (const th of r.hub.things) if (known.has(th) && !of.has(th)) of.set(th, key);
    }
    walk(r.regions, path);
  });
  walk(input.hints.regions, []);
  for (const a of [...input.anchors].sort((x, y) => byCode(x.id, y.id))) {
    if (of.has(a.id)) continue;
    if (a.pinned === true) continue;
    of.set(a.id, defaultHub(input, a));
  }
  const things = new Map<string, { id: string; kind: HubKind }[]>();
  for (const [id, hub] of of) { const l = things.get(hub) ?? []; l.push({ id, kind: known.get(id)!.kind }); things.set(hub, l); }
  for (const l of things.values()) l.sort((x, y) => HUB_KINDS.indexOf(x.kind) - HUB_KINDS.indexOf(y.kind) || byCode(x.id, y.id));
  return { of, intro, things };
}
