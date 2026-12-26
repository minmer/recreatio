/**
 * 2026-12-25 — ONE IMPORT FOR A WHOLE SET OF CIRCLES (order „Circles", package 5): `recreatio/collection-set` v1.
 *
 * <code>
 *   { "format": "recreatio/collection-set", "version": 1, "name": "…",
 *     "circles": [ { "id": "public", "name": "…", "suggest": "public" | "members" | "private", "belongsTo": ["…"] } ],
 *     "parts":   [ { "circle": "public", "part": "library" | "scriptorium" | "liturgy" | "knowledge", "document": { … } } ] }
 * </code>
 * Every part keeps its own format, planner and rules (the document is what that part's import takes); a large part may be a
 * file of a ZIP (`"document": "parts/archive.json"`). The file never names an area: each circle is assigned to one of the
 * person's areas by hand, once, and remembered for the next import of the same set (`CollectionSetImport.tsx`).
 *
 * Names are read over the whole file (`findName` rules inside each part; here the rule between parts): a name a part uses that
 * is made only in a NARROWER circle stops the import and says where — a wider circle never points inwards (rule 4).
 *
 * Pure: reading, the order of the circles, the names between parts — `scripts/app-circles-check.mjs`.
 */

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';

export const COLLECTION_SET_FORMAT = 'recreatio/collection-set';
/** In the order they are saved within a circle: the knowledge base before the texts whose links point into it (2026-12-26). */
export const SET_PARTS = ['library', 'knowledge', 'scriptorium', 'liturgy'] as const;
export type SetPart = (typeof SET_PARTS)[number];
/** The import format each part's document is checked and planned as (`importCheck/registry.ts`). */
export const PART_FORMAT: Readonly<Record<SetPart, string>> = { library: 'library', scriptorium: 'scriptorium', liturgy: 'liturgy', knowledge: 'knowledge-base' };
/** The collection kind (`app.library.kind`) a part lands in. */
export const PART_KIND: Readonly<Record<SetPart, string>> = { library: 'books', scriptorium: 'writing', liturgy: 'liturgy', knowledge: 'knowledge' };
export const SUGGESTS = ['public', 'members', 'private'] as const;
export type Suggest = (typeof SUGGESTS)[number];

export interface SetCircle {
  readonly id: string;
  readonly name: string;
  readonly suggest: Suggest;
  readonly belongsTo: readonly string[];
}

export interface SetPartDoc {
  /** Its place in the file (for messages and for a resumed import). */
  readonly index: number;
  readonly circle: string;
  readonly part: SetPart;
  /** The document — or, in a ZIP, the path of the file that holds it (read by the caller). */
  readonly document: unknown;
}

export interface CollectionSet {
  readonly name: string;
  /** Widest first (every circle after all the circles it belongs to). */
  readonly circles: readonly SetCircle[];
  readonly parts: readonly SetPartDoc[];
}

const lower = (s: string) => s.trim().toLowerCase();

/** The set as the file says it — or every error at once. */
export function readSet(doc: unknown): { readonly set: CollectionSet } | { readonly errors: readonly string[] } {
  const errors: string[] = [];
  if (!isObject(doc) || doc.format !== COLLECTION_SET_FORMAT) return { errors: [t('collectionSet.err.format', { format: COLLECTION_SET_FORMAT })] };
  if (doc.version !== 1) errors.push(t('collectionSet.err.version'));
  const name = typeof doc.name === 'string' ? doc.name.trim() : '';
  if (name === '') errors.push(t('collectionSet.err.name'));
  const rawCircles = Array.isArray(doc.circles) ? doc.circles : [];
  if (rawCircles.length === 0) errors.push(t('collectionSet.err.noCircles'));
  const circles: SetCircle[] = [];
  const seen = new Set<string>();
  rawCircles.forEach((c, i) => {
    if (!isObject(c) || typeof c.id !== 'string' || c.id.trim() === '') { errors.push(t('collectionSet.err.circleId', { n: i + 1 })); return; }
    const id = lower(c.id);
    if (seen.has(id)) { errors.push(t('collectionSet.err.circleTwice', { id })); return; }
    seen.add(id);
    const suggest = SUGGESTS.find((s) => s === c.suggest) ?? 'members';
    const belongsTo = (Array.isArray(c.belongsTo) ? c.belongsTo : typeof c.belongsTo === 'string' ? [c.belongsTo] : []).filter((x): x is string => typeof x === 'string').map(lower);
    circles.push({ id, name: typeof c.name === 'string' && c.name.trim() !== '' ? c.name.trim() : id, suggest, belongsTo });
  });
  for (const c of circles) for (const w of c.belongsTo) if (!seen.has(w)) errors.push(t('collectionSet.err.unknownWider', { id: c.id, wider: w }));
  const ordered = orderCircles(circles);
  if (ordered === null) errors.push(t('collectionSet.err.cycle'));
  const parts: SetPartDoc[] = [];
  (Array.isArray(doc.parts) ? doc.parts : []).forEach((p, index) => {
    if (!isObject(p)) { errors.push(t('collectionSet.err.part', { n: index + 1 })); return; }
    const circle = typeof p.circle === 'string' ? lower(p.circle) : '';
    const part = SET_PARTS.find((x) => x === p.part);
    if (!seen.has(circle)) { errors.push(t('collectionSet.err.partCircle', { n: index + 1, circle })); return; }
    if (part === undefined) { errors.push(t('collectionSet.err.partKind', { n: index + 1, parts: SET_PARTS.join(', ') })); return; }
    if (p.document === undefined || p.document === null) { errors.push(t('collectionSet.err.partDoc', { n: index + 1 })); return; }
    if (parts.some((x) => x.circle === circle && x.part === part)) { errors.push(t('collectionSet.err.partTwice', { circle, part })); return; }
    parts.push({ index, circle, part, document: p.document });
  });
  if (parts.length === 0) errors.push(t('collectionSet.err.noParts'));
  if (errors.length > 0 || ordered === null) return { errors };
  const rank = new Map(ordered.map((c, i) => [c.id, i] as const));
  return { set: { name, circles: ordered, parts: [...parts].sort((a, b) => rank.get(a.circle)! - rank.get(b.circle)! || SET_PARTS.indexOf(a.part) - SET_PARTS.indexOf(b.part)) } };
}

/** Widest first; null: a cycle. */
export function orderCircles(circles: readonly SetCircle[]): SetCircle[] | null {
  const out: SetCircle[] = [];
  const done = new Set<string>();
  let left = [...circles].sort((a, b) => a.id.localeCompare(b.id));
  while (left.length > 0) {
    const ready = left.filter((c) => c.belongsTo.every((w) => done.has(w) || !circles.some((x) => x.id === w)));
    if (ready.length === 0) return null;
    for (const c of ready) { out.push(c); done.add(c.id); }
    left = left.filter((c) => !done.has(c.id));
  }
  return out;
}

/** The circles `id` lies inside of (its wider ones, all the way out). */
export function widerOf(set: Pick<CollectionSet, 'circles'>, id: string): Set<string> {
  const byId = new Map(set.circles.map((c) => [c.id, c] as const));
  const out = new Set<string>();
  const walk = (x: string) => { for (const w of byId.get(x)?.belongsTo ?? []) if (!out.has(w)) { out.add(w); walk(w); } };
  walk(id);
  return out;
}

/* -- names between parts -------------------------------------------------------------------------------------------------- */

const NAME_KEYS = new Set(['ref', 'key']);
const MARKUP_NAME = /\[\[[^\]|]*\|(?:map:\s*)?@([^\]@\s|]+)\]\]/g;

/** The names a document makes (an entry's `ref` or `key`) and the names it uses (`"@name"`, `[[words|@name]]`, `[[words|map:@name]]`). */
export function namesIn(doc: unknown): { readonly made: ReadonlySet<string>; readonly used: ReadonlySet<string> } {
  const made = new Set<string>();
  const used = new Set<string>();
  const walk = (v: unknown, key: string, depth: number): void => {
    if (depth > 60) return;
    if (typeof v === 'string') {
      if (NAME_KEYS.has(key) && !v.startsWith('@')) { if (v.trim() !== '') made.add(lower(v)); return; }
      if (v.startsWith('@') && !v.startsWith('@@') && !/\s/.test(v)) used.add(lower(v.slice(1)));
      for (const m of v.matchAll(MARKUP_NAME)) used.add(lower(m[1]!));
      return;
    }
    if (Array.isArray(v)) { for (const x of v) walk(x, key, depth + 1); return; }
    if (isObject(v)) for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
  };
  walk(doc, '', 0);
  return { made, used };
}

export interface InwardName {
  readonly name: string;
  /** The part that uses it (circle and part). */
  readonly circle: string;
  readonly part: SetPart;
  /** The narrower circles that make it. */
  readonly madeIn: readonly string[];
}

/**
 * A NAME POINTING INWARDS: a part uses a name that no part of its own circle or a wider one makes, but a narrower one does. That
 * stops the import. `docOf`: the document of a part (a ZIP part is read first).
 */
export function inwardNames(set: CollectionSet, docOf: (p: SetPartDoc) => unknown = (p) => p.document): InwardName[] {
  const made = new Map<string, Set<string>>();
  const names = set.parts.map((p) => ({ p, n: namesIn(docOf(p)) }));
  for (const { p, n } of names) for (const name of n.made) made.set(name, (made.get(name) ?? new Set()).add(p.circle));
  const out: InwardName[] = [];
  for (const { p, n } of names) {
    const reach = new Set([p.circle, ...widerOf(set, p.circle)]);
    for (const name of n.used) {
      const where = made.get(name);
      if (where === undefined || [...where].some((c) => reach.has(c))) continue;
      out.push({ name, circle: p.circle, part: p.part, madeIn: [...where].sort() });
    }
  }
  return out.sort((a, b) => a.circle.localeCompare(b.circle) || a.name.localeCompare(b.name));
}

/** The names made by the parts a part may read (its circle and the wider ones) — they are not „missing" in its own check. */
export function namesWithin(set: CollectionSet, p: SetPartDoc, docOf: (p: SetPartDoc) => unknown = (x) => x.document): Set<string> {
  const reach = new Set([p.circle, ...widerOf(set, p.circle)]);
  const out = new Set<string>();
  for (const q of set.parts) if (reach.has(q.circle) && q !== p) for (const name of namesIn(docOf(q)).made) out.add(name);
  return out;
}

export const inwardLine = (x: InwardName): string => t('collectionSet.err.inward', { name: x.name, circle: x.circle, part: x.part, madeIn: x.madeIn.join(', ') });

/** What the import of this format says beside it (and get_import_format). */
export function collectionSetDescription(): string {
  return t('collectionSet.description', { format: COLLECTION_SET_FORMAT, parts: SET_PARTS.join(', '), suggests: SUGGESTS.join(' | ') });
}
