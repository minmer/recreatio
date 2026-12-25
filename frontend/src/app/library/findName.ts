/**
 * 2026-12-25 — A NAME FINDS ITS TARGET, OR SAYS SO (Common goal, Library & Scriptorium package 2). Pure; one rule for every
 * import of the Library and the Scriptorium (`libraryJson.ts` `planLibraryImport`, the combined import, the check on the server).
 * <code>
 *   <uuid>                  an entry in any place this import can read
 *   @name, name             a lasting name (`key`, `_ref`) — found in exactly ONE place; in two: an error that names both,
 *                           never a guess
 *   @@handle:@name          a name in the knowledge base whose lasting name is `handle` (or its id there); that base not in
 *                           reach: missing in the app (the link would be lost), "not checked" in the check on the server
 * </code>
 * A place is a store the import can read (this Scriptorium, the knowledge bases the lens opened, a planned section). What the
 * document itself names (its own keys) is looked up before, by the planner.
 */

export interface NamePlace {
  /** The library id of the place (one place is counted once, however it is reached). */
  readonly id: string;
  /** Its name, for the messages. */
  readonly name: string;
  /** A knowledge base's lasting name (`settings.handle`), for `@@handle:…`. */
  readonly handle?: string;
  /** A lasting name (without „@", any case) or an id → the id of the entry here; `undefined`: not here. */
  find(token: string): string | undefined;
}

export type NameAnswer =
  | { readonly id: string; readonly place: string }
  | { readonly twice: readonly string[] }
  | { readonly missing: true }
  | { readonly unchecked: string };

const CROSS = /^@@([a-z0-9][a-z0-9_-]{0,39}):(\S.*)$/i;

/** `@@handle:rest` → its parts; otherwise `null`. */
export function crossName(value: string): { readonly handle: string; readonly ref: string } | null {
  const m = CROSS.exec(value.trim());
  return m === null ? null : { handle: m[1]!.toLowerCase(), ref: m[2]!.trim() };
}

/**
 * Find `value` among `places`. `complete`: the places are all there could be (the app with its stores open); otherwise (the
 * check on the server, without the other bases) a name found nowhere is "not checked".
 */
export function findName(value: string, places: readonly NamePlace[], complete = true): NameAnswer {
  const v = value.trim();
  const cross = crossName(v);
  if (cross !== null) {
    const place = places.find((p) => (p.handle ?? '').toLowerCase() === cross.handle);
    /* In the app every base the import may use is open: one that is not there is missing; the server's check cannot see it. */
    if (place === undefined) return complete ? { missing: true } : { unchecked: `@@${cross.handle}` };
    const id = place.find(cross.ref.replace(/^@/, ''));
    return id === undefined ? { missing: true } : { id, place: place.name };
  }
  const token = v.replace(/^@/, '');
  if (token === '') return { missing: true };
  const hits = new Map<string, { id: string; places: string[] }>();
  for (const p of places) {
    const id = p.find(token);
    if (id === undefined) continue;
    const had = hits.get(id.toLowerCase());
    if (had === undefined) hits.set(id.toLowerCase(), { id, places: [p.name] });
    else if (!had.places.includes(p.name)) had.places.push(p.name);
  }
  if (hits.size === 0) return complete ? { missing: true } : { unchecked: v };
  if (hits.size > 1) return { twice: [...hits.values()].flatMap((h) => h.places) };
  const one = [...hits.values()][0]!;
  return { id: one.id, place: one.places[0]! };
}

/** A link that found no target, with its place in the document. `unchecked`: its base is not in reach (only said, never blocks). */
export interface MissingLink {
  readonly where: string;
  readonly ref: string;
  readonly unchecked?: true;
}

/** A name found in two places (the import stops). */
export interface TwiceLink {
  readonly where: string;
  readonly ref: string;
  readonly places: readonly string[];
}

/** Every `[[word|@@handle:@name]]` and whole `@@handle:…` value in a text (the links between bases inside a markup). */
export function crossTokensIn(text: string): string[] {
  const out: string[] = [];
  const whole = crossName(text);
  if (whole !== null) out.push(text.trim());
  if (text.includes('[[')) for (const m of text.matchAll(/\[\[[^\]|]*\|(@@[a-z0-9][a-z0-9_-]{0,39}:[^\]\s]+)\]\]/gi)) out.push(m[1]!);
  return out;
}
