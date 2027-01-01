/**
 * REFERENCES — PUBLIC THINGS POINT ONLY AT PUBLIC THINGS (2026-12-29, order section 6). A visitor of a public collection would find a dead
 * end where it points into one that is not public. Here is only what is found (`hiddenIn`, `newlyHidden`); what is refused and what is
 * only said decides `guard.ts` (D70). A target nobody here knows (not open, gone) is not judged.
 *
 * The Scriptorium is left out: it saves while one writes, and a refusal there could cost words. Moving an entry to another collection has
 * its own preview, which names what cannot be followed (`library/CircleMove.tsx`, `cogita/BaseWho.tsx`). Pure.
 */

import { refsOf, SKIP_KINDS } from '../library/refIndex';
import { passageIdsIn } from '../library/passage/idsIn';

type Data = Readonly<Record<string, unknown>>;
export interface Home { readonly libraryId: string; readonly name: string; readonly title: string }
export interface PublicWorld {
  readonly resolve: (token: string) => string | undefined;
  /** Where a target lies, if this browser knows. */
  readonly homeOf: (id: string) => Home | undefined;
  /** `undefined`: not known. */
  readonly isPublic: (libraryId: string) => boolean | undefined;
}
export interface Hidden extends Home { readonly target: string; readonly field: string }

/** Read by everybody: the area is public, and somebody has agreed that this collection is (0122). */
export const readByAll = (row: { readonly areaPublic?: boolean; readonly areaRuleAt?: string | null } | undefined): boolean | undefined =>
  row === undefined ? undefined : row.areaPublic === true && row.areaRuleAt != null;
/** Collections whose saves are checked. */
export const CHECKED_COLLECTIONS: ReadonlySet<string> = new Set(['books', 'knowledge', 'liturgy']);

const sourceIds = (data: Data | undefined): { readonly id: string; readonly name: string }[] =>
  (Array.isArray(data?.sources) ? data.sources : []).flatMap((s: unknown) => { const o = s as { id?: unknown; name?: unknown } | null; return typeof o?.id === 'string' ? [{ id: o.id, name: typeof o.name === 'string' ? o.name : '' }] : []; });

/** Everything in this entry that leads out of a public collection into a hidden one. */
export function hiddenIn(kind: string, data: Data, world: PublicWorld): Hidden[] {
  const out: Hidden[] = [];
  if (kind === 'settings') {
    for (const s of sourceIds(data)) if (world.isPublic(s.id) === false) out.push({ target: s.id, field: 'sources', libraryId: s.id, name: s.name, title: s.name });
    return out;
  }
  if (SKIP_KINDS.has(kind)) return out;
  const seen = new Set<string>();
  /* the lasting address of a passage names an entry too */
  for (const r of [...refsOf({ data }, world.resolve), ...passageIdsIn(JSON.stringify(data)).map((target) => ({ target, field: 'address' }))]) {
    if (seen.has(r.target)) continue;
    seen.add(r.target);
    const home = world.homeOf(r.target);
    if (home !== undefined && world.isPublic(home.libraryId) === false) out.push({ ...home, target: r.target, field: r.field });
  }
  return out;
}

/** Only what `data` brings that `before` did not have. */
export function newlyHidden(kind: string, data: Data, before: Data | undefined, world: PublicWorld): Hidden[] {
  const found = hiddenIn(kind, data, world);
  if (found.length === 0 || before === undefined) return found;
  const had = new Set(hiddenIn(kind, before, world).map((h) => h.target));
  return found.filter((h) => !had.has(h.target));
}
