/**
 * 2026-12-18 — WHAT A CHOSEN TOWER OR A LENS LINE LIGHTS, as the classic `RouteFocus` (the classic renderer greys the rest). Pure.
 * <code>
 *   towerFocus   a chosen tower: its direct prerequisites and dependents as arcs (optionally the chain it is entered by)
 *   lineFocus    a lens line: arcs only between CONSECUTIVE stops both inside the given set
 * </code>
 * (Round 2's reduced per-region scene, labels and outlines are gone: round 3 draws the whole island with the classic scene.)
 */

import type { RouteFocus } from '../wmFocus';
import type { RgMap } from './rgBuild';
import type { LensLine } from './rgLenses';

const EMPTY: ReadonlySet<string> = new Set();
const focusOf = (shown: Iterable<string>, arcs: (readonly [string, string])[]): RouteFocus => ({
  missing: new Set(shown), passed: EMPTY, remaining: EMPTY, done: EMPTY, nodes: EMPTY, gates: EMPTY, current: null, arcs
});

/**
 * A chosen tower: arcs from its direct prerequisites and to its direct dependents inside `inside`; with `way`, also the chain it
 * is entered by (each step the first prerequisite inside, in the world's order). The rest fades.
 */
export function towerFocus(map: RgMap, inside: ReadonlySet<string>, chosen: string, way: boolean, order: ReadonlyMap<string, number>): RouteFocus {
  const needs = new Map<string, string[]>();
  const builds = new Map<string, string[]>();
  for (const [n, t] of map.edges) {
    if (!inside.has(n) || !inside.has(t)) continue;
    (needs.get(t) ?? needs.set(t, []).get(t)!).push(n);
    (builds.get(n) ?? builds.set(n, []).get(n)!).push(t);
  }
  const shown = new Set<string>([chosen]);
  const arcs: [string, string][] = [];
  for (const n of needs.get(chosen) ?? []) { shown.add(n); arcs.push([n, chosen]); }
  for (const b of builds.get(chosen) ?? []) { shown.add(b); arcs.push([chosen, b]); }
  if (way) {
    let at = chosen;
    const visited = new Set([chosen]);
    for (let guard = 0; guard < 64; guard += 1) {
      const prev = [...(needs.get(at) ?? [])].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))[0];
      if (prev === undefined || visited.has(prev)) break;
      if (!arcs.some(([a, b]) => a === prev && b === at)) arcs.push([prev, at]);
      visited.add(prev);
      shown.add(prev);
      at = prev;
    }
  }
  return focusOf(shown, arcs);
}

/** A lens line: arcs only between CONSECUTIVE stops that are both inside; its stops inside stay lit. */
export function lineFocus(line: LensLine, inside: ReadonlySet<string>): RouteFocus {
  const arcs: [string, string][] = [];
  const stops = line.stops.map((s) => s.tower);
  for (let i = 0; i + 1 < stops.length; i += 1) if (inside.has(stops[i]!) && inside.has(stops[i + 1]!)) arcs.push([stops[i]!, stops[i + 1]!]);
  return focusOf(stops.filter((s) => inside.has(s)), arcs);
}
