import type { Report } from './findings';

/**
 * ORBIS IMPORT — THE ORDER OF A NAMED LIST (FORMAT.md, "Partial documents"). The things named that stand here already take the places they had
 * among each other, in the order of the document; so one named alone stays where it is. A new one stands behind the one named before it. New ones
 * named before every known one stand right before that one, and at the end when the document names no known one: then the same document finds
 * everything in its own order the second time.
 */
export function arrange<T>(had: readonly T[], named: readonly T[], key: (one: T) => string | number): T[] {
  const here = new Set(had.map(key));
  const once = [...new Map(named.map((x) => [key(x), x])).values()];
  const known = once.filter((x) => here.has(key(x)));
  const moving = new Set(known.map(key));
  /** By the known one they follow; `null`: named before all of them. */
  const behind = new Map<string | number | null, T[]>();
  let last: string | number | null = null;
  for (const x of once) if (here.has(key(x))) last = key(x); else behind.set(last, [...(behind.get(last) ?? []), x]);
  const lead = behind.get(null) ?? [];
  let i = 0;
  const out = had.flatMap((x): T[] => {
    if (!moving.has(key(x))) return [x];
    const now = known[i]!;
    i += 1;
    return [...(i === 1 ? lead : []), now, ...(behind.get(key(now)) ?? [])];
  });
  return known.length === 0 ? [...out, ...lead] : out;
}

/**
 * Which of the things that exist an item means: by `was`, else by its name. After a renaming the same document finds the thing under
 * its new name; a name that becomes free in the same list may be taken by another one. Two that exchange their names are refused: nobody could tell
 * the document from the same one a second time.
 */
export function pair<T, D extends { readonly name: string; readonly was?: string; readonly at: string }>(had: ReadonlyMap<string, T>, items: readonly { readonly doc: number; readonly d: D }[], report: Report): (T | undefined)[] {
  const named = new Map(items.map((i) => [i.d.name, i.d]));
  const inCircle = (d: D): boolean => { let at = named.get(d.was!); for (let n = 0; at !== undefined && at !== d && n < items.length; n += 1) at = at.was === undefined ? undefined : named.get(at.was); return at === d; };
  const freed = (name: string): boolean => items.some((i) => i.d.was === name && i.d.name !== name && !had.has(i.d.name));
  return items.map(({ doc, d }) => {
    const here = had.get(d.name);
    if (d.was === undefined || d.was === d.name) return here;
    const before = had.get(d.was);
    if (before === undefined) { if (here === undefined) report.warn(doc, `${d.at}.was`, 'wasMissing', { was: d.was, name: d.name }); return here; }
    if (here === undefined || freed(d.name)) return before;
    if (!named.has(d.was) || inCircle(d)) report.error(doc, `${d.at}.name`, 'renameTaken', { was: d.was, name: d.name });
    return here;
  });
}
