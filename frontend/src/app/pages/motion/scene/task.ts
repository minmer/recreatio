/**
 * 2026-12-18 — THE STATE OF A SCENE FOR TASKS (Part C5): a task on a schema is graded through the kernel and the
 * structure, never through pixels. These accessors give everything a grader needs — point (`tapped`), label (`cards`),
 * order (`order`), connect (`edges` with signs, or a computed goal through `values`), find the error (`tapped`) — and
 * compare two built states (a learner's and the solution's: `diffShots`, for the explanation shown side by side).
 *
 * Hook for the question tasks (Cogita: point / label / order / connect / find-the-error): read `sceneState(program)`
 * after the learner's „Sprawdź"; store `program.worldSnapshot()` (it keeps ends and order) plus `cards` as the answer;
 * replay with `new Program(live, { replay })` (connections and order go through the world's rules) and grade with a
 * goal expression (`a1.reading`, `r2.through`, `state`) or with `sameEdges` / the order / the card map.
 */

import { toNum } from '../expr';
import type { Program } from '../liveRun';
import type { WorldShot } from '../liveThings';
import type { SceneIssue } from './run';

export interface SceneEdge {
  readonly id: string;
  readonly kind: string;
  readonly sort: string;
  /** "id.port" or "id". */
  readonly a: string;
  readonly b: string;
  /** +1 / −1 for a signed arrow (sort plus / minus, or a prop `sign`), 0 otherwise. */
  readonly sign: number;
}

export interface SceneValues {
  readonly through: number;
  readonly across: number;
  readonly reading: number;
  readonly level: number;
  readonly power: number;
  readonly state: string;
}

export interface SceneState {
  /** The last part the learner tapped (point, find the error). */
  readonly tapped: string | null;
  /** Cards on blank callouts: callout id → card id. */
  readonly cards: Readonly<Record<string, string>>;
  /** The elements in their order (ring, grid, layers: as the learner ordered them). */
  readonly order: readonly string[];
  /** Every connection with its ends and sign. */
  readonly edges: readonly SceneEdge[];
  /** The kernel's results per thing. */
  readonly values: Readonly<Record<string, SceneValues>>;
  /** States of the whole: short circuit, open, floating. */
  readonly issues: readonly SceneIssue[];
  /** The scene's overall state (the network's worst issue, or the rule kernel's state). */
  readonly state: string;
}

const EMPTY: SceneState = { tapped: null, cards: {}, order: [], edges: [], values: {}, issues: [], state: '' };

export function sceneState(program: Program): SceneState {
  const world = program.world;
  const scene = world?.scene ?? null;
  if (world === null || scene === null) return EMPTY;
  const edges = scene.links().map((l): SceneEdge => {
    const sort = l.kind.spec.scene?.link?.sort ?? 'wire';
    const own = l.kind.props.has('sign') ? Math.sign(toNum(l.env.sign)) : 0;
    return { id: l.id, kind: l.kind.spec.name, sort, a: l.ends![0], b: l.ends![1], sign: sort === 'plus' ? 1 : sort === 'minus' ? -1 : own };
  });
  const values: Record<string, SceneValues> = {};
  for (const t of world.ordered()) {
    const e = t.env;
    values[t.id] = { through: toNum(e.through), across: toNum(e.across), reading: toNum(e.reading), level: toNum(e.level), power: toNum(e.power), state: typeof e.state === 'string' ? e.state : '' };
  }
  return {
    tapped: scene.tapped,
    cards: Object.fromEntries(scene.cards),
    order: scene.elements().filter((t) => t.parent === null).map((t) => t.id),
    edges,
    values,
    issues: scene.issues,
    state: typeof program.env.state === 'string' ? program.env.state : ''
  };
}

/** Put a card on a blank callout (or, `card` null, take it off). A card stands on one callout at most. */
export function placeCard(program: Program, card: string | null, callout: string): boolean {
  const scene = program.world?.scene ?? null;
  if (scene === null) return false;
  const slot = scene.spec.callouts.find((c) => c.id === callout && c.blank);
  if (slot === undefined) return false;
  if (card === null) { const had = scene.cards.delete(callout); if (had) program.touch('#cards'); return had; }
  if (!scene.spec.cards.some((c) => c.id === card)) return false;
  for (const [k, v] of scene.cards) if (v === card) scene.cards.delete(k);
  scene.cards.set(callout, card);
  program.touch('#cards');
  return true;
}

/** A connection as words that do not depend on its id: "a>b:sort:sign" (relations, arrows) — direction counts. */
export function edgeKey(e: SceneEdge): string {
  const directed = e.sort !== 'wire' && e.sort !== 'pipe' && e.sort !== 'bond';
  const [a, b] = directed || e.a <= e.b ? [e.a, e.b] : [e.b, e.a];
  return `${a}>${b}:${e.sort}:${e.sign}`;
}

/** Are two sets of connections the same (ids and order do not matter; wires have no direction)? */
export function sameEdges(a: readonly SceneEdge[], b: readonly SceneEdge[]): boolean {
  const ka = a.map(edgeKey).sort();
  const kb = b.map(edgeKey).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i]);
}

/**
 * WHAT DIFFERS between two built states (the learner's and the solution's): ids of things that are only in one of them,
 * connected differently, set to other values, lying elsewhere, with other words in their fields. For the explanation: both
 * side by side, these highlighted. A part out of the box has another id than the author's: the same kind with the same
 * values in the same place is the same part — and its connections then are the same too.
 */
export function diffShots(a: WorldShot, b: WorldShot): string[] {
  const out = new Set<string>();
  type Shot = WorldShot['things'][number];
  const UNSEEN = new Set(['x', 'y', 'turn']);
  const values = (t: Shot) => JSON.stringify(Object.entries(t.props).filter(([k]) => !UNSEEN.has(k)));
  const same = (t: Shot, u: Shot) => t.kind === u.kind && values(t) === values(u) && (t.place ?? '') === (u.place ?? '') && (t.tray ?? false) === (u.tray ?? false) && JSON.stringify(t.fields ?? {}) === JSON.stringify(u.fields ?? {});
  const elements = (w: WorldShot) => w.things.filter((t) => t.ends === undefined);
  const byB = new Map(elements(b).map((t) => [t.id, t]));
  const free = new Set(byB.keys());
  for (const t of elements(a)) free.delete(t.id);
  /* Whose part in the solution is this one of the learner's. */
  const twin = new Map<string, string>();
  for (const t of elements(a)) {
    const u = byB.get(t.id);
    if (u !== undefined) { twin.set(t.id, t.id); if (!same(t, u)) out.add(t.id); continue; }
    const id = [...free].find((x) => same(t, byB.get(x)!));
    if (id === undefined) out.add(t.id); else { twin.set(t.id, id); free.delete(id); }
  }
  for (const id of free) out.add(id);
  /* Connections are matched by kind and ends (a wire drawn by the learner has another id than the author's). */
  const linkKey = (t: Shot, own: boolean) => `${t.kind}|${t.ends!.map((e) => { const [id, ...port] = e.split('.'); return [own ? twin.get(id!) ?? id : id, ...port].join('.'); }).sort().join('|')}|${values(t)}`;
  const linksB = new Map<string, string[]>();
  for (const t of b.things) if (t.ends !== undefined) linksB.set(linkKey(t, false), [...(linksB.get(linkKey(t, false)) ?? []), t.id]);
  for (const t of a.things) {
    if (t.ends === undefined) continue;
    const list = linksB.get(linkKey(t, true));
    if (list === undefined || list.length === 0) out.add(t.id); else list.shift();
  }
  for (const ids of linksB.values()) for (const id of ids) out.add(id);
  return [...out];
}
