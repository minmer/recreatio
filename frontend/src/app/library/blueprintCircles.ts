/**
 * 2026-12-25 — CIRCLES IN A GROUP TEMPLATE (order „Circles", package 7; the format of PEOPLE-AND-GROUPS.md §21). A blueprint of a
 * `recreatio/community` document may bring its circles as data:
 *
 * <code>
 *   "circles": [
 *     { "key": "everyone",     "words": { "en", "de", "pl" }, "kind": "writing", "reads": "everyone",                  "writes": ["priests"] },
 *     { "key": "participants", "words": { … },                                 "reads": ["participants", "animators", "priests"],
 *                                                                               "writes": ["animators", "priests"], "belongsTo": ["everyone"] },
 *     …
 *   ]
 * </code>
 *
 *   kind        writing (default), books or liturgy — the kind of the collection
 *   reads       "everyone", or the positions whose roles read it; `writes`: the positions that write (each also reads)
 *   belongsTo   the wider circles it belongs to (the statement of package 2); whoever reads it reads them too
 *
 * Rights stay with areas (B1): circles with the same readers share one area — the group's own when all its positions read,
 * a public one for „everyone", else one under the group for exactly those positions (`circleHomes`). Pure (only words); checked in
 * `scripts/app-circles-check.mjs`.
 */

import { t } from '../core/i18n';

export type CircleWords = Readonly<Partial<Record<'en' | 'de' | 'pl', string>>>;
export type CircleCollectionKind = 'writing' | 'books' | 'liturgy';

export interface BlueprintCircle {
  readonly key: string;
  readonly name: string;
  readonly words?: CircleWords;
  readonly kind: CircleCollectionKind;
  readonly reads: 'everyone' | readonly string[];
  readonly writes: readonly string[];
  readonly belongsTo: readonly string[];
}

export const MAX_CIRCLES = 12;
const KEY = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const KINDS: readonly CircleCollectionKind[] = ['writing', 'books', 'liturgy'];
const LANGS = ['en', 'de', 'pl'] as const;

const strOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(strOf).filter((x) => x !== '') : []);

function wordsOf(raw: unknown): CircleWords | undefined {
  if (raw === null || typeof raw !== 'object') return undefined;
  const out: Partial<Record<(typeof LANGS)[number], string>> = {};
  for (const lang of LANGS) { const v = strOf((raw as Record<string, unknown>)[lang]).slice(0, 120); if (v !== '') out[lang] = v; }
  return Object.keys(out).length === 0 ? undefined : out;
}

const readersOf = (c: Pick<BlueprintCircle, 'reads' | 'writes'>): ReadonlySet<string> | 'everyone' =>
  c.reads === 'everyone' ? 'everyone' : new Set([...c.reads, ...c.writes]);
const within = (a: ReadonlySet<string> | 'everyone', b: ReadonlySet<string> | 'everyone'): boolean =>
  b === 'everyone' || (a !== 'everyone' && [...a].every((x) => b.has(x)));

/**
 * The circles of a blueprint (`raw`: its "circles"), checked against its positions. What does not fit is left out with a
 * warning (as the rest of the community reader does); `undefined` when the blueprint names none.
 */
export function readBlueprintCircles(raw: unknown, positions: readonly string[], where: string, warnings: string[]): BlueprintCircle[] | undefined {
  if (raw === undefined) return undefined;
  const known = new Set(positions);
  const out: BlueprintCircle[] = [];
  for (const [i, one] of (Array.isArray(raw) ? raw : []).slice(0, MAX_CIRCLES).entries()) {
    const r = (one !== null && typeof one === 'object' ? one : {}) as Record<string, unknown>;
    const key = strOf(r.key);
    if (!KEY.test(key) || out.some((c) => c.key === key)) { warnings.push(t('circles.blueprint.key', { where, i })); continue; }
    const words = wordsOf(r.words);
    const name = (strOf(r.name) || words?.en || words?.de || words?.pl || key).slice(0, 120);
    const kind = KINDS.includes(strOf(r.kind) as CircleCollectionKind) ? strOf(r.kind) as CircleCollectionKind : 'writing';
    const reads = r.reads === 'everyone' ? 'everyone' as const : listOf(r.reads);
    const writes = listOf(r.writes);
    const unknown = [...(reads === 'everyone' ? [] : reads), ...writes].filter((p) => !known.has(p));
    if (unknown.length > 0) { warnings.push(t('circles.blueprint.position', { where, key, list: [...new Set(unknown)].join(', ') })); continue; }
    if (reads !== 'everyone' && reads.length === 0 && writes.length === 0) { warnings.push(t('circles.blueprint.noReaders', { where, key })); continue; }
    out.push({ key, name, ...(words === undefined ? {} : { words }), kind, reads, writes: [...new Set(writes)], belongsTo: [...new Set(listOf(r.belongsTo))] });
  }
  /* what belongs to what: known, same kind, no ring, and whoever reads the narrower one reads the wider one too */
  const kept: BlueprintCircle[] = [];
  for (const c of out) {
    const wider = c.belongsTo.filter((w) => {
      const to = out.find((x) => x.key === w);
      if (to === undefined || to.key === c.key) { warnings.push(t('circles.blueprint.belongsUnknown', { where, key: c.key, wider: w })); return false; }
      if (to.kind !== c.kind) { warnings.push(t('circles.blueprint.belongsKind', { where, key: c.key, wider: w })); return false; }
      if (!within(readersOf(c), readersOf(to))) { warnings.push(t('circles.blueprint.belongsReaders', { where, key: c.key, wider: w })); return false; }
      return true;
    });
    kept.push({ ...c, belongsTo: wider });
  }
  /* a ring is cut at the edge that would close it (in the order written), as the statements of package 2 are */
  const edges = new Map<string, string[]>();
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    from === to || (!seen.has(from) && (seen.add(from), (edges.get(from) ?? []).some((n) => reaches(n, to, seen))));
  let ring = false;
  const done = kept.map((c) => {
    const wider = c.belongsTo.filter((w) => { if (reaches(w, c.key)) { ring = true; return false; } edges.set(c.key, [...(edges.get(c.key) ?? []), w]); return true; });
    return { ...c, belongsTo: wider };
  });
  if (ring) warnings.push(t('circles.blueprint.ring', { where }));
  return done;
}

/** Where each circle lives: one area per set of readers. */
export type CircleHome = { readonly area: 'public' } | { readonly area: 'group' } | { readonly area: 'own'; readonly positions: readonly string[] };

export function circleHomes(circles: readonly BlueprintCircle[], positions: readonly string[]): ReadonlyMap<string, CircleHome> {
  const all = [...new Set(positions)].sort();
  const out = new Map<string, CircleHome>();
  for (const c of circles) {
    const readers = readersOf(c);
    if (readers === 'everyone') { out.set(c.key, { area: 'public' }); continue; }
    const mine = [...readers].sort();
    out.set(c.key, mine.length === all.length && mine.every((p, i) => p === all[i]) ? { area: 'group' } : { area: 'own', positions: mine });
  }
  return out;
}

/** The circle's name in a language (its words, else its name). */
export const circleWord = (c: Pick<BlueprintCircle, 'words' | 'name'>, lang: string): string =>
  (c.words as Record<string, string | undefined> | undefined)?.[lang] ?? c.name;
