/**
 * 2026-12-25 — CIRCLES: COLLECTIONS THAT BELONG TOGETHER (order „Circles", package 2).
 *
 * A circle is nothing new in the data: an ordinary collection (Library, Scriptorium, Liturgia, knowledge base) of an ordinary
 * area. A narrower collection says which wider ones it belongs to, in one sealed entry of its own (kind `circle`); the wider
 * one holds no word about it. A set is computed from these statements over the collections this tab has open.
 * <code>
 *   circle entry   { wider: [libraryId …] } — one per collection (the newest wins), only in the narrower one
 *   circleSets     every collection with its wider ones (widest first) and its narrower ones; a statement that would close
 *                  a cycle is left out and said (`cycles`)
 *   depth          0 = a widest circle (belongs to none); the widest original is the one with the smallest depth
 * </code>
 * Rights stay where they are: a circle gives nobody a right and takes none (only the area decides who reads). Collections
 * without a statement work as before: they are a set of one.
 */

import { ids, type LibEntry } from './libraryKinds';

export const CIRCLE_KIND = 'circle';

/** What a collection says about itself: the wider collections it belongs to (ids, lower case). */
export interface CircleStatement {
  readonly libraryId: string;
  readonly wider: readonly string[];
}

interface StatementSource {
  readonly libraryId: string;
  all(): readonly LibEntry[];
}

/** The statement of one collection: its newest `circle` entry (by `updatedAt` when known), or none. */
export function statementOf(store: StatementSource): CircleStatement | null {
  const own = store.all().filter((e) => e.kind === CIRCLE_KIND);
  if (own.length === 0) return null;
  const newest = [...own].sort((a, b) => String((b as { updatedAt?: string }).updatedAt ?? '').localeCompare(String((a as { updatedAt?: string }).updatedAt ?? '')))[0]!;
  const self = store.libraryId.toLowerCase();
  const wider = [...new Set(ids(newest.data, 'wider').map((x) => x.toLowerCase()))].filter((x) => x !== self);
  return { libraryId: self, wider };
}

/** The circle entry this collection keeps (the one to change), if any. */
export const statementEntry = (store: StatementSource): LibEntry | undefined => store.all().find((e) => e.kind === CIRCLE_KIND);

/** One collection in its set. */
export interface CirclePlace {
  readonly libraryId: string;
  /** The wider ones directly named (after cycles were cut). */
  readonly direct: readonly string[];
  /** Every wider one, the widest first (then by id, stable). */
  readonly wider: readonly string[];
  /** Every narrower one that is open here, the nearest first. */
  readonly narrower: readonly string[];
  /** 0: belongs to none. */
  readonly depth: number;
}

export interface CircleSets {
  readonly places: ReadonlyMap<string, CirclePlace>;
  /** Statements left out because they would close a cycle: who named whom. */
  readonly cycles: readonly { readonly from: string; readonly to: string }[];
  /** Whether a collection takes part in a set at all (it names a wider one, or one names it). */
  inSet(libraryId: string): boolean;
  /** The collection, its wider ones and its narrower ones — the whole set it belongs to, widest first. */
  setOf(libraryId: string): readonly string[];
  /** Whether `a` is wider than `b` (a lies on b's way outwards). */
  wider(a: string, b: string): boolean;
}

/**
 * THE SETS over these statements. `known`: the collections that exist for this reader (open or listed) — a statement naming
 * something else keeps the name (so nothing is lost), but it takes no part. Cycles: statements are taken in a fixed order (by
 * id) and one that would make a collection wider than itself is left out.
 */
export function circleSets(statements: readonly CircleStatement[], known?: ReadonlySet<string>): CircleSets {
  const sorted = [...statements].sort((a, b) => a.libraryId.localeCompare(b.libraryId));
  const edges = new Map<string, string[]>();
  const cycles: { from: string; to: string }[] = [];
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const todo = [from];
    while (todo.length > 0) {
      const one = todo.pop()!;
      if (one === to) return true;
      if (seen.has(one)) continue;
      seen.add(one);
      todo.push(...(edges.get(one) ?? []));
    }
    return false;
  };
  for (const s of sorted) {
    for (const w of [...s.wider].sort()) {
      if (known !== undefined && !known.has(w)) continue;
      if (w === s.libraryId || reaches(w, s.libraryId)) { cycles.push({ from: s.libraryId, to: w }); continue; }
      edges.set(s.libraryId, [...(edges.get(s.libraryId) ?? []), w]);
    }
  }
  const all = new Set<string>([...edges.keys(), ...[...edges.values()].flat()]);
  const depthMemo = new Map<string, number>();
  const depth = (id: string): number => {
    const had = depthMemo.get(id);
    if (had !== undefined) return had;
    const up = edges.get(id) ?? [];
    const d = up.length === 0 ? 0 : 1 + Math.max(...up.map(depth));
    depthMemo.set(id, d);
    return d;
  };
  const widerOf = (id: string): string[] => {
    const out = new Set<string>();
    const todo = [...(edges.get(id) ?? [])];
    while (todo.length > 0) { const one = todo.shift()!; if (out.has(one)) continue; out.add(one); todo.push(...(edges.get(one) ?? [])); }
    return [...out].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  };
  const places = new Map<string, CirclePlace>();
  for (const id of all) places.set(id, { libraryId: id, direct: edges.get(id) ?? [], wider: widerOf(id), narrower: [], depth: depth(id) });
  for (const id of all) {
    const narrower = [...all].filter((other) => other !== id && places.get(other)!.wider.includes(id)).sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
    places.set(id, { ...places.get(id)!, narrower });
  }
  const low = (x: string) => x.toLowerCase();
  return {
    places,
    cycles,
    inSet: (libraryId) => places.has(low(libraryId)),
    setOf: (libraryId) => {
      const p = places.get(low(libraryId));
      if (p === undefined) return [low(libraryId)];
      /* the whole connected set: everything reachable over both directions */
      const out = new Set<string>();
      const todo = [p.libraryId];
      while (todo.length > 0) {
        const one = todo.pop()!;
        if (out.has(one)) continue;
        out.add(one);
        const q = places.get(one)!;
        todo.push(...q.direct, ...q.narrower);
      }
      return [...out].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
    },
    wider: (a, b) => places.get(low(b))?.wider.includes(low(a)) === true
  };
}

/** The sets over the open stores (each store's own statement). */
export const setsOfStores = (stores: readonly StatementSource[]): CircleSets =>
  circleSets(stores.flatMap((s) => { const one = statementOf(s); return one === null ? [] : [one]; }), new Set(stores.map((s) => s.libraryId.toLowerCase())));

/**
 * What this collection may say it belongs to: the other collections of the same kind that are open, except its narrower ones
 * (that would close a cycle) and itself.
 */
export function widerChoices(libraryId: string, sameKind: readonly string[], sets: CircleSets): string[] {
  const self = libraryId.toLowerCase();
  const narrower = new Set(sets.places.get(self)?.narrower ?? []);
  return sameKind.map((x) => x.toLowerCase()).filter((x) => x !== self && !narrower.has(x));
}

/** The data of a statement (to save as the one `circle` entry of the narrower collection). */
export const statementData = (wider: readonly string[]): { wider: string[] } => ({ wider: [...new Set(wider.map((x) => x.toLowerCase()))].sort() });

/**
 * „SHOW AS …": which collections a reader of `as` reads in this set — that circle and its wider ones (never the narrower).
 * `visitor`: only the public ones of the set (`isPublic`), wherever they stand.
 */
export function readByCircle(sets: CircleSets, here: string, as: string | 'visitor', isPublic: (libraryId: string) => boolean): ReadonlySet<string> {
  const set = sets.setOf(here);
  if (as === 'visitor') return new Set(set.filter(isPublic));
  const p = sets.places.get(as.toLowerCase());
  return new Set([as.toLowerCase(), ...(p?.wider ?? [])]);
}
