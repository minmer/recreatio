/**
 * BUILDING BLOCKS (2026-12-23) — how I always explain something, written once and taken by many sermons.
 *
 * <code>
 *   block       an ordinary text with a plan, marked `use: "block"` (no kind of its own)
 *   include     a plan point `{ "id": "z5", "include": "@block", "skip": ["t4"], "order": ["t1","t3","t2"] }` takes the block whole;
 *               the sermon's own deeper points after it stand inside it
 *   ids         a point of an included block is `z5/t3` everywhere: the board, coverage of a delivery, transcript stretches, links
 * </code>
 *
 * A change to the block shows in every sermon that uses it; what a sermon left out stays left out. Includes of includes are
 * followed; a cycle stops at the text that closes it (`includeCycle` names it — the import refuses it).
 */

import { str, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { planOf, type PlanPoint } from '../sermon';

export const BLOCK_USE = 'block';
export const isBlock = (entry: { readonly kind: string; readonly data: EntryData } | undefined): boolean =>
  entry !== undefined && entry.kind === 'text' && str(entry.data, 'use') === BLOCK_USE;

/** The separator of a point id inside an included block: `z5/t3`. */
export const PATH_SEP = '/';
export const joinId = (...ids: readonly string[]): string => ids.join(PATH_SEP);
export const ownId = (path: string): string => path.slice(path.lastIndexOf(PATH_SEP) + 1);

/** One point of a plan with its includes opened. */
export interface FlatPoint {
  /** `z5`, or `z5/t3` for a point of an included block. */
  readonly id: string;
  /** The id in its own text (`t3`). */
  readonly own: string;
  readonly text: string;
  readonly depth: 0 | 1 | 2;
  readonly kind: PlanPoint['kind'] | 'block';
  readonly short: string;
  /** The text the point is written in (the sermon or a block). */
  readonly from: string;
  /** The include this point comes through (the nearest), or `null` for the sermon's own points. */
  readonly block: { readonly id: string; readonly title: string; readonly via: string } | null;
  /** An include point itself: the block's text id. */
  readonly include: string | null;
  /** A point of a block that this sermon leaves out (`skip`), only with `keepSkipped`. */
  readonly skipped: boolean;
}

const depthOf = (d: number): 0 | 1 | 2 => (d >= 2 ? 2 : d >= 1 ? 1 : 0);

/** Points of a plan in `order` first (as named), the others after them in their own order; a point keeps the points below it. */
function reorder(points: readonly PlanPoint[], order: readonly string[]): PlanPoint[] {
  if (order.length === 0) return [...points];
  /* the plan as branches: a point with everything deeper after it */
  const branches: PlanPoint[][] = [];
  for (const p of points) {
    if (p.depth === 0 || branches.length === 0) branches.push([p]);
    else branches[branches.length - 1]!.push(p);
  }
  const named = order.map((id) => branches.find((b) => b[0]!.id === id)).filter((b): b is PlanPoint[] => b !== undefined);
  const rest = branches.filter((b) => !named.includes(b));
  return [...named, ...rest].flat();
}

/**
 * THE PLAN OF A TEXT WITH ITS BUILDING BLOCKS OPENED, in reading order. An include point stays as a point of kind `block`
 * (the island on the board) and its block's points follow one level deeper; skipped points (and what is below them) are left
 * out unless `keepSkipped`.
 */
export function flatPlan(text: LibEntry, look: Lookup, options: { readonly keepSkipped?: boolean } = {}): FlatPoint[] {
  const out: FlatPoint[] = [];
  const walk = (entry: LibEntry, prefix: string, base: number, via: FlatPoint['block'], seen: readonly string[], skipped: ReadonlySet<string>, order: readonly string[]): void => {
    let skippingBelow = -1;
    for (const p of reorder(planOf(entry.data), order)) {
      if (skippingBelow >= 0 && p.depth > skippingBelow) { if (options.keepSkipped === true) push(p, true); continue; }
      skippingBelow = -1;
      const off = skipped.has(p.id);
      if (off) skippingBelow = p.depth;
      if (off && options.keepSkipped !== true) continue;
      push(p, off);
    }
    function push(p: PlanPoint, off: boolean): void {
      const id = prefix === '' ? p.id : joinId(prefix, p.id);
      const block = p.include === undefined ? undefined : look.get(p.include);
      const usable = block !== undefined && block.kind === 'text' && !seen.includes(block.id);
      out.push({
        id, own: p.id, text: usable && p.text.trim() === '' ? str(block.data, 'title') : p.text, depth: depthOf(base + p.depth),
        kind: p.include === undefined ? p.kind : 'block', short: p.short ?? '', from: entry.id, block: via, include: usable ? block.id : null, skipped: off
      });
      if (usable && !off) {
        walk(block, id, base + p.depth + 1, { id: block.id, title: str(block.data, 'title'), via: id }, [...seen, block.id], new Set(p.skip ?? []), p.order ?? []);
      }
    }
  };
  walk(text, '', 0, null, [text.id], new Set(), []);
  return out;
}

/** The point ids of a text's plan with its blocks opened (for checks of coverage, groups, links, notes). */
export const pointIdsOf = (text: LibEntry, look: Lookup): Set<string> => new Set(flatPlan(text, look, { keepSkipped: true }).map((p) => p.id));

/** The texts whose plan includes this block directly. */
export function includersOf(blockId: string, look: Lookup & { all(): readonly LibEntry[]; readonly backlinks?: (id: string) => readonly LibEntry[] }): LibEntry[] {
  const from = look.backlinks?.(blockId) ?? look.all();
  return from.filter((e) => e.kind === 'text' && planOf(e.data).some((p) => p.include === blockId));
}

/**
 * A CYCLE OF INCLUDES reachable from this text: the chain of text ids (`A → B → A`), or `null`. `plans` gives the plan of a text
 * (stored, or still in an import).
 */
export function includeCycle(textId: string, plans: (id: string) => readonly PlanPoint[] | undefined): string[] | null {
  const walk = (id: string, chain: readonly string[]): string[] | null => {
    if (chain.includes(id)) return [...chain, id];
    for (const p of plans(id) ?? []) {
      if (p.include === undefined) continue;
      const found = walk(p.include, [...chain, id]);
      if (found !== null) return found;
    }
    return null;
  };
  return walk(textId, []);
}
