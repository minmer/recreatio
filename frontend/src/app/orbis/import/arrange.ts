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
