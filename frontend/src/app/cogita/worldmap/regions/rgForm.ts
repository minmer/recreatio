/**
 * 2026-12-26 (owner) — HOW A REGION IS BUILT. Pure: no DOM, no React, no texts.
 * <code>
 *   chain   the towers build on each other; each needs the one before to be understood
 *   set     the towers stand side by side on a shared foundation and do not need each other (the scenes of a part after its overview)
 * </code>
 * The author says it on the region (`mapHints.regions[].build`, with `base` for a set); what he says always wins. Without a word it is
 * detected, in this order:
 * <code>
 *   a  enough prerequisites stay inside (LOOSE_PER_TOWER per tower — the test of `regionLoose`)   chain
 *   b  else at least SET_SHARE of its towers share one common DIRECT prerequisite                  set, that tower is its base
 *      (a transitive common ancestor never counts: in a chain every tower shares the overview transitively)
 *   c  else                                                                                        chain (and `regionLoose`)
 * </code>
 * A region that holds its own overview passes (a): its towers' links to the overview lie inside. So it is a chain until it says "set".
 * What is only detected changes the checks (`rgChecks.ts`) and the count in `world.dimensions`; the fan on the map (`rgPlace.ts`) and the
 * order of learning (`model/advice.ts`) follow the written "set" alone: a world without the key looks and teaches as before.
 */

import type { RegionHint } from './rgHints';

/** From this share of its towers on a common direct prerequisite makes a region a set. */
export const SET_SHARE = 0.8;
/** A region is loose when fewer than this many prerequisites per tower stay inside it. */
export const LOOSE_PER_TOWER = 0.2;

export interface RegionForm {
  readonly build: 'chain' | 'set';
  /** What a set stands on: as written, else the direct prerequisite its towers share; empty: none (always for a chain). */
  readonly base: readonly string[];
  /** Prerequisites between its towers. */
  readonly edges: number;
}

/** The direct prerequisite shared by most of these towers (itself not counted among them), when at least SET_SHARE of them have it. */
export function sharedBase(towers: Iterable<string>, needs: (id: string) => readonly string[]): string | null {
  const list = [...new Set(towers)];
  const count = new Map<string, number>();
  for (const t of list) for (const n of new Set(needs(t))) if (n !== t) count.set(n, (count.get(n) ?? 0) + 1);
  let best: string | null = null, share = 0;
  for (const [id, n] of count) {
    const of = list.length - (list.includes(id) ? 1 : 0);
    if (of >= 2 && n / of > share) { best = id; share = n / of; }
  }
  return share >= SET_SHARE - 1e-9 ? best : null;
}

/** `inside`: all towers of the region, also of the regions in it. */
export function regionForm(hint: Pick<RegionHint, 'build' | 'base'>, inside: ReadonlySet<string>, needs: (id: string) => readonly string[]): RegionForm {
  let edges = 0;
  for (const t of inside) for (const n of needs(t)) if (inside.has(n)) edges += 1;
  if (hint.build === 'chain') return { build: 'chain', base: [], edges };
  if (hint.build === undefined && inside.size > 0 && edges / inside.size >= LOOSE_PER_TOWER) return { build: 'chain', base: [], edges };
  const shared = sharedBase(inside, needs);
  if (hint.build === 'set') return { build: 'set', base: hint.base ?? (shared === null ? [] : [shared]), edges };
  return shared === null ? { build: 'chain', base: [], edges } : { build: 'set', base: [shared], edges };
}
