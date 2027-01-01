/**
 * 2026-12-25 — ADDITIONS AND OPEN PLACES (order „Circles", package 3).
 *
 * A thing stands once: its original lies in the widest circle that may read it. A narrower circle holds only what it adds, in
 * one entry of kind `addition` per thing and collection — an ordinary sealed entry (versions, search, trash, undo).
 * <code>
 *   { of: "<id of the thing>",
 *     fields: { "<field>": value },              what this circle adds to a field (shown beside a filled one, never instead)
 *     items:  { "<list field>": [ item … ] },     list items it adds (materials, files, recordings, open points …)
 *     fill:   { "<place>": "markup" | {file …} } what it puts into a named open place
 *     note:   "markup" }                          its own remark on the thing
 * </code>
 * The narrower circle points outwards (`of` names the thing); the wider one holds no word of it. An addition never changes the
 * words of the wider circle: it adds, or it fills a place left open. A place that disappeared keeps its filling: the addition
 * lists it under „without a place" (`placeless`).
 *
 * WHAT AN ADDITION MAY CARRY is one table (`ADDABLE`): the forms, the import and the checks read it. PRIVATE_WORK: what never
 * lies in a circle other people read (notes to improve, open points, conversation, decisions) — saved in a circle others read,
 * it goes into my private addition instead.
 *
 * Pure — `scripts/app-circles-check.mjs`.
 */

import { KIND as LIT } from './liturgy/names';
import { itemsOf, str, type EntryData, type LibEntry } from './libraryKinds';
import { markupPlaces } from './libraryMarkup';

export const ADDITION_KIND = 'addition';

/** Per kind: the fields an addition may add to, the list fields it may add items to, the markup fields that may hold places. */
export interface Addable {
  readonly fields: readonly string[];
  readonly items: readonly string[];
  /** Fields whose markup may name open places (`::: pominięte {miejsce="…"}`). */
  readonly places: readonly string[];
  /** List fields whose items may be a place (`{ place: "…" }`): the filling completes the item. */
  readonly itemPlaces: readonly string[];
  /**
   * 2026-12-25 (package 4) — fields that never leave for a wider circle (not in PUBLIC_FIELDS): when the thing moves outwards they
   * stay behind in this addition, and the reader of this circle sees them there.
   */
  readonly kept?: readonly string[];
}

export const ADDABLE: Readonly<Record<string, Addable>> = {
  text: { fields: ['summary', 'konspekt', 'further', 'source', 'fictionNote', 'body'], items: ['materials', 'parallels', 'improve', 'questions', 'boards', 'issues'], places: ['body', 'further', 'konspekt', 'source'], itemPlaces: ['materials'],
    kept: ['textType', 'project', 'status', 'targetWords', 'revises'] },
  delivery: { fields: ['summary', 'transcript', 'audio', 'video', 'cues'], items: ['recordings', 'corrections', 'gaps', 'questions', 'passages'], places: ['transcript'], itemPlaces: ['recordings'],
    kept: ['classArea', 'state', 'homework'] },
  node: { fields: ['purpose', 'synopsis', 'notes', 'why', 'intro', 'konspekt'], items: ['materials', 'terms', 'thread', 'decisions', 'questions', 'sources'], places: ['intro', 'konspekt'], itemPlaces: ['materials'],
    kept: ['role', 'brings', 'targetWords', 'targetMinutes', 'targetPages', 'status', 'skip', 'template', 'marks', 'review', 'passages', 'about', 'revises'] },
  project: { fields: ['description', 'purpose', 'synopsis', 'approach', 'intro', 'konspekt'], items: ['materials', 'terms', 'thread', 'decisions', 'questions', 'sources'], places: ['intro', 'konspekt'], itemPlaces: ['materials'],
    kept: ['outline', 'status', 'deadline', 'targetWords', 'classes', 'paths', 'roles', 'knowledge', 'latexClass', 'citationStyle', 'audience', 'marks', 'review', 'wordForms', 'passageKinds', 'defaultKind', 'workTemplate', 'knowledgeProblem', 'entrance', 'revises'] },
  work: { fields: ['libraryNumber', 'url'], items: ['files', 'tracks'], places: [], itemPlaces: ['files', 'tracks'] },
  quote: { fields: ['translation'], items: [], places: ['text'], itemPlaces: [] },
  /* a narrower circle knows one more place where these words stand */
  wording: { fields: [], items: ['places'], places: [], itemPlaces: [] },
  passage: { fields: [], items: ['editions'], places: [], itemPlaces: [] },
  person: { fields: ['description', 'url'], items: [], places: ['description'], itemPlaces: [] },
  [LIT.text_resource]: { fields: [], items: [], places: ['text'], itemPlaces: [] }
};

/** What never lies in a circle other people read — kept in my private addition when I work in a wider circle. */
export const PRIVATE_WORK: Readonly<Record<string, readonly string[]>> = {
  text: ['improve', 'questions'],
  /* 2026-12-27 — `cues`: the words as they were heard, before anything was corrected or taken out. */
  delivery: ['questions', 'cues'],
  node: ['notes', 'thread', 'decisions', 'questions', 'why'],
  project: ['thread', 'decisions', 'questions']
};

export const mayAddTo = (kind: string): boolean => ADDABLE[kind] !== undefined;

/** A named open place of a thing. */
export interface Place {
  readonly name: string;
  /** Where it stands: a markup field, or a list field (with the item's index). */
  readonly field: string;
  readonly item?: number;
  /** What the wider circle says about it (the description everyone reads); may be empty (a silent place). */
  readonly says: string;
}

/** Every named open place of a thing: in its markup fields, and list items that are places. */
export function placesOf(entry: Pick<LibEntry, 'kind' | 'data'>): Place[] {
  const table = ADDABLE[entry.kind];
  if (table === undefined) return [];
  const out: Place[] = [];
  for (const field of table.places) for (const p of markupPlaces(str(entry.data, field))) out.push({ name: p.name, field, says: p.says });
  for (const field of table.itemPlaces) {
    itemsOf(entry.data, field).forEach((item, i) => {
      const name = str(item, 'place').trim();
      if (name !== '') out.push({ name, field, item: i, says: str(item, 'label') || str(item, 'title') || str(item, 'text') });
    });
  }
  return out;
}

/** Names that stand twice in one thing (a place name is unique in its thing). */
export function twicePlaces(entry: Pick<LibEntry, 'kind' | 'data'>): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const p of placesOf(entry)) { const k = p.name.toLowerCase(); if (seen.has(k)) twice.add(p.name); seen.add(k); }
  return [...twice];
}

/** An addition as read: whose thing, from which collection. */
export interface AdditionOf {
  readonly entry: LibEntry;
  readonly libraryId: string;
  readonly of: string;
}

interface Readable { readonly libraryId: string; all(): readonly LibEntry[] }

/** Every addition to `thingId` in these collections (one per collection: the newest, if a collection holds two by mistake). */
export function additionsTo(thingId: string, stores: readonly Readable[]): AdditionOf[] {
  const id = thingId.toLowerCase();
  const out: AdditionOf[] = [];
  for (const store of stores) {
    const mine = store.all().filter((e) => e.kind === ADDITION_KIND && str(e.data, 'of').toLowerCase() === id);
    if (mine.length === 0) continue;
    const newest = [...mine].sort((a, b) => String((b as { updatedAt?: string }).updatedAt ?? '').localeCompare(String((a as { updatedAt?: string }).updatedAt ?? '')))[0]!;
    out.push({ entry: newest, libraryId: store.libraryId.toLowerCase(), of: id });
  }
  return out;
}

/** The one addition of this collection to a thing (to change), if any. */
export const ownAddition = (store: Readable, thingId: string): LibEntry | undefined =>
  store.all().find((e) => e.kind === ADDITION_KIND && str(e.data, 'of').toLowerCase() === thingId.toLowerCase());

/** One thing with what the circles add — each piece with the circle it comes from. */
export interface Combined {
  readonly fields: readonly { readonly key: string; readonly value: unknown; readonly from: string }[];
  readonly items: readonly { readonly key: string; readonly item: Record<string, unknown>; readonly from: string }[];
  readonly fills: ReadonlyMap<string, readonly { readonly value: unknown; readonly from: string }[]>;
  readonly notes: readonly { readonly text: string; readonly from: string }[];
  /** Fillings whose place is gone — kept, listed under „without a place". */
  readonly placeless: readonly { readonly name: string; readonly value: unknown; readonly from: string }[];
}

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});

/**
 * THE THING AS ONE, for a reader of these additions: `order` is the order of the circles (widest first, `CirclePlace.wider`),
 * so several circles filling one place show the widest first. Only what the table allows is taken — an addition that carries
 * more (an older file, a hand-made import) shows nothing of the rest.
 */
export function combine(thing: Pick<LibEntry, 'kind' | 'data'>, additions: readonly AdditionOf[], order: readonly string[] = []): Combined {
  const table = ADDABLE[thing.kind];
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const sorted = [...additions].sort((a, b) => rank(a.libraryId) - rank(b.libraryId) || a.libraryId.localeCompare(b.libraryId));
  const fields: { key: string; value: unknown; from: string }[] = [];
  const items: { key: string; item: Record<string, unknown>; from: string }[] = [];
  const fills = new Map<string, { value: unknown; from: string }[]>();
  const notes: { text: string; from: string }[] = [];
  const placeless: { name: string; value: unknown; from: string }[] = [];
  const known = new Map(placesOf(thing).map((p) => [p.name.toLowerCase(), p.name] as const));
  if (table === undefined) return { fields, items, fills, notes, placeless };
  for (const a of sorted) {
    const d = a.entry.data;
    const f = record(d.fields);
    for (const key of [...table.fields, ...(table.kept ?? [])]) if (f[key] !== undefined && f[key] !== '') fields.push({ key, value: f[key], from: a.libraryId });
    const it = record(d.items);
    for (const key of table.items) for (const item of Array.isArray(it[key]) ? it[key] as unknown[] : []) if (typeof item === 'object' && item !== null) items.push({ key, item: item as Record<string, unknown>, from: a.libraryId });
    for (const [name, value] of Object.entries(record(d.fill))) {
      const at = known.get(name.toLowerCase());
      if (at === undefined) { placeless.push({ name, value, from: a.libraryId }); continue; }
      fills.set(at, [...(fills.get(at) ?? []), { value, from: a.libraryId }]);
    }
    const note = str(d, 'note').trim();
    if (note !== '') notes.push({ text: note, from: a.libraryId });
  }
  return { fields, items, fills, notes, placeless };
}

/** What an addition carries that the table does not allow (for the import and the check). */
export function notAllowed(kind: string, data: EntryData): string[] {
  const table = ADDABLE[kind];
  if (table === undefined) return ['*'];
  const out: string[] = [];
  for (const key of Object.keys(record(data.fields))) if (!table.fields.includes(key) && !(table.kept ?? []).includes(key) && key !== 'aiUnchecked' && key !== 'aiFields') out.push(`fields.${key}`);
  for (const key of Object.keys(record(data.items))) if (!table.items.includes(key)) out.push(`items.${key}`);
  return out;
}

/** The data of an addition after a change (empty parts dropped). */
export function additionData(of: string, parts: { fields?: Record<string, unknown>; items?: Record<string, unknown[]>; fill?: Record<string, unknown>; note?: string }): EntryData {
  const clean = (o: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)));
  const fields = clean(parts.fields);
  const items = clean(parts.items);
  const fill = clean(parts.fill);
  return {
    of: of.toLowerCase(),
    ...(Object.keys(fields).length > 0 ? { fields } : {}),
    ...(Object.keys(items).length > 0 ? { items } : {}),
    ...(Object.keys(fill).length > 0 ? { fill } : {}),
    ...(parts.note !== undefined && parts.note.trim() !== '' ? { note: parts.note.trim() } : {})
  };
}

/**
 * SAVING IN A CIRCLE OTHERS READ: the private work of an entry (`PRIVATE_WORK`) is taken out of it and goes into my private
 * addition (items of the same name). Returns what stays in the entry and what goes into the addition; nothing to move → null.
 */
export function splitPrivateWork(kind: string, data: EntryData): { readonly keep: EntryData; readonly items: Record<string, unknown[]> } | null {
  const fields = PRIVATE_WORK[kind];
  if (fields === undefined) return null;
  const items: Record<string, unknown[]> = {};
  const keep: EntryData = { ...data };
  for (const f of fields) {
    const v = data[f];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    items[f] = Array.isArray(v) ? v : [{ text: String(v) }];
    delete keep[f];
  }
  return Object.keys(items).length === 0 ? null : { keep, items };
}

/** A link from a wider circle to a thing that lies only in a narrower one (never saved as an id, rule 4). */
export function inwardLinks(targets: readonly string[], homeOf: (id: string) => string | undefined, here: string, isWider: (a: string, b: string) => boolean): string[] {
  return targets.filter((id) => { const home = homeOf(id); return home !== undefined && home !== here.toLowerCase() && isWider(here.toLowerCase(), home); });
}

/** The open place as markup: its name, the source in words, the reason; inside the description everyone reads. */
export function placeBlock(name: string, says: string, reason: string): string {
  const q = (v: string) => v.replace(/"/g, '\u201d');
  return [`::: pominięte {miejsce="${q(name)}"${reason.trim() === '' ? '' : ` powód="${q(reason.trim())}"`}}`, says.trim(), ':::'].filter((x) => x !== '').join('\n'); // i18n-ignore — markup words
}

/** A free name for a new place in this text („miejsce-2"). */
export function freePlaceName(body: string): string {
  for (let n = 1; ; n++) { const name = `miejsce-${n}`; if (!body.includes(`"${name}"`)) return name; } // i18n-ignore — markup word
}

/** The passage replaced by its place (null: the passage does not stand exactly once). */
export function cutPassage(body: string, passage: string, block: string): string | null {
  const p = passage.trim();
  if (p === '' || body.split(p).length !== 2) return null;
  return body.replace(p, () => `\n\n${block}\n\n`).replace(/\n{3,}/g, '\n\n').trim();
}
