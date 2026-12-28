/**
 * A SCHEME (2026-12-27) — words in the places of a form, and the connections between them. It says WHAT is connected and how; where a thing
 * stands, how large it is and in which colour is worked out from that (`layout.ts`), so the same structure looks the same everywhere.
 *
 * Nothing here knows a subject. Who draws with it:
 * <code>
 *   the boards of a base    an item is a card or another board (`cogita/boards/boardScheme.ts`)
 *   a block in any text     ```board poles Title … (`schemeText.ts`; slides, questions, pages, paper)
 *   anything else           whatever can say its items and links hands over a `Scheme` and gets drawing, keyboard, outline and movement
 * </code>
 * The forms are data (`templates.json`), the connections too (`relations.json`).
 */

import { ARROWS, ASIDE, FALLBACK, RELATION, splitPlace, templateOf, type BoardTemplate, type Sign, type TemplateBook } from './templates';

export interface SchemeLink {
  readonly id: string;
  /** An item, or "item/inner": an element of the child that stands in it. */
  readonly from: string;
  readonly to: string;
  readonly kind: string;
  readonly label?: string;
}
/** `sign` (columns): what stands between this one and the one before it, in every row. */
export interface Axis { readonly id: string; readonly name: string; readonly sign?: '+' | '=' }

/** What a sign beside a word may say; the drawing knows only how each one looks. */
export type SchemeMark = 'new' | 'changed' | 'gap' | 'own';

export interface SchemeItem {
  readonly id: string;
  readonly place: string;
  /** The words as they stand on the board. */
  readonly text: string;
  /** What the thing IS, over all schemes ("c:<card>"): the same key travels when one scheme opens out of another. */
  readonly key?: string;
  /** A small word above it. */
  readonly role?: string;
  /** Whose words: quoted ones stand in the serif. */
  readonly quoted?: boolean;
  /** The place of a quoted word, in the note size. */
  readonly source?: string;
  readonly at?: number | readonly [number, number];
  readonly level?: number;
  readonly joint?: string;
  /** What weighs most on this board: one step larger. At most one. */
  readonly weight?: 'main';
  /** Its child is a block of this board, not a level: in the size of the parent, under a small heading. */
  readonly flat?: boolean;
  /** Another scheme that stands in this place, in its own form; `opens`: what a click goes into. */
  readonly child?: Scheme;
  readonly opens?: string;
  readonly mark?: SchemeMark;
  /** For whoever listens: what it is, beyond its words. */
  readonly spoken?: string;
}
export interface Scheme {
  readonly id: string;
  readonly key?: string;
  readonly name: string;
  readonly short?: string;
  readonly form: string;
  readonly up?: boolean;
  /** `false`: the signs a form sets between its pairs are left out. */
  readonly signs?: false;
  readonly columns: readonly Axis[];
  readonly rows: readonly Axis[];
  readonly items: readonly SchemeItem[];
  readonly links: readonly SchemeLink[];
}

/* -- What is wrong with it, and what is advised against ------------------------------------------------------------------------------ */

/** An element is a keyword: three lines of about 22 characters. */
export const ELEMENT_MAX = 66;
export const ITEMS_MAX = 7;
export const ARROW_KINDS_MAX = 3;
export const NET_MAX = 7;
/** Quiet words beside a board; blocks on it (its own form is one). */
export const ASIDE_MAX = 2; export const BLOCKS_MAX = 3;
/** Things that stand in the form itself: neither beside it nor a block of their own. */
export const ownThing = (x: { readonly place: string; readonly flat?: boolean }): boolean => x.flat !== true && x.place !== ASIDE;

/** What the check reads: a scheme, or a board before its cards are looked up. */
export interface SchemeShape {
  readonly form: string;
  readonly columns: readonly Axis[];
  readonly rows: readonly Axis[];
  readonly items: readonly { readonly id: string; readonly place: string; readonly part?: string; readonly weight?: 'main'; readonly inside?: { readonly form: string; readonly flat?: boolean } }[];
  readonly links: readonly SchemeLink[];
}
/** `key` in `scheme.check.*`; `stop`: it would be drawn wrongly without a word. */
export interface SchemeProblem { readonly key: string; readonly values: Readonly<Record<string, string | number>>; readonly stop?: boolean }

const NAMES_MAX = 8;
const some = (names: readonly string[]): string => (names.length === 0 ? '—' : `${names.slice(0, NAMES_MAX).join(', ')}${names.length > NAMES_MAX ? ` … (+${names.length - NAMES_MAX})` : ''}`);
const STRONGER: ReadonlySet<string> = new Set(['cause', 'order', 'reasoning', 'persons']);

/**
 * THE RULES OF THE FORMS, the same for a board of a base and for a block in a text. `inner`: the elements of the child in an item (for a link
 * into it), `words`: what stands on the board for an item.
 */
export function checkScheme(s: SchemeShape, book: TemplateBook, words: (id: string) => string, inner: (id: string) => readonly string[]): SchemeProblem[] {
  const out: SchemeProblem[] = [];
  const stop = (key: string, values: SchemeProblem['values'] = {}) => { out.push({ key, values, stop: true }); };
  const hint = (key: string, values: SchemeProblem['values'] = {}) => { out.push({ key, values }); };
  const template = templateOf(book, s.form);
  const known = book(s.form) !== undefined;
  if (!known) hint('formUnknown', { form: s.form, fallback: FALLBACK });
  const ids = new Set<string>();
  const counts = new Map<string, number>();
  const own = s.items.filter((x) => ownThing({ place: x.place, ...(x.inside?.flat === true ? { flat: true } : {}) }));
  for (const x of s.items) {
    if (ids.has(x.id)) stop('itemTwice', { item: x.id });
    ids.add(x.id);
    if (!own.includes(x)) continue;
    const name = splitPlace(x.place).name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const x of s.items) {
    if (known && own.includes(x)) placeOf(s, template, x, ids, hint);
    const text = words(x.id);
    if (text.length > ELEMENT_MAX && x.part === undefined) hint('long', { item: x.id, text: text.slice(0, 40), count: text.length, max: ELEMENT_MAX });
  }
  if (known) for (const p of template.places) { const n = counts.get(p.name) ?? 0; if (p.max !== undefined && n > p.max) hint('placeFull', { place: p.name, count: n, max: p.max, form: s.form }); }
  const count = own.filter((x) => x.part === undefined).length;
  if (count > ITEMS_MAX && template.axes !== true) hint('many', { count, max: ITEMS_MAX });
  const [asides, flats, weights] = [s.items.filter((x) => x.place === ASIDE), s.items.filter((x) => x.inside?.flat === true), s.items.filter((x) => x.weight === 'main')];
  if (asides.length > ASIDE_MAX) hint('asideMany', { count: asides.length, max: ASIDE_MAX });
  if (flats.length + (own.length > 0 ? 1 : 0) > BLOCKS_MAX) hint('blocksMany', { count: flats.length + (own.length > 0 ? 1 : 0), max: BLOCKS_MAX });
  if (weights.length > 1) hint('weightTwice', { list: some(weights.map((x) => x.id)) });
  if (s.items.length === 0) hint('empty');
  /* the connections */
  const there = (end: string): boolean => { if (ids.has(end)) return true; const { name, of } = splitPlace(end); return of !== '' && ids.has(name) && inner(name).includes(of); };
  const seen = new Set<string>();
  const signs = new Set<Sign>();
  for (const l of s.links) {
    if (seen.has(l.id)) stop('linkTwice', { link: l.id });
    seen.add(l.id);
    for (const end of [l.from, l.to]) if (!there(end)) stop('linkEnd', { link: l.id, end });
    const r = RELATION.get(l.kind);
    if (r === undefined) { hint('linkKind', { link: l.id, kind: l.kind }); continue; }
    if (ARROWS.has(r.sign)) { signs.add(r.sign); if (template.template === 'table' || template.template === 'row') hint('arrowInTable', { link: l.id, form: s.form }); }
    if (r.sign === 'verb' && l.label === undefined) hint('verbMissing', { link: l.id });
  }
  if (signs.size > ARROW_KINDS_MAX) hint('arrows', { count: signs.size, max: ARROW_KINDS_MAX });
  if (template.layout === 'around' && s.links.some((l) => STRONGER.has(RELATION.get(l.kind)?.family ?? ''))) hint('centreWeak');
  if (template.template === 'net' && s.links.length > NET_MAX) hint('netFull', { count: s.links.length, max: NET_MAX });
  return out;
}

function placeOf(s: SchemeShape, template: BoardTemplate, x: SchemeShape['items'][number], ids: ReadonlySet<string>, hint: (key: string, values: SchemeProblem['values']) => void): void {
  const { name, of } = splitPlace(x.place);
  if (template.axes === true) {
    if (!s.rows.some((r) => r.id === name) || !s.columns.some((c) => c.id === of)) hint('cell', { item: x.id, place: x.place || '—', rows: some(s.rows.map((r) => r.id)), columns: some(s.columns.map((c) => c.id)) });
    return;
  }
  const places = template.places.map((p) => (p.of === undefined ? p.name : `${p.name}/<${p.of}>`)).join(', ');
  if (x.place === '') { if (template.places.length > 1) hint('placeMissing', { item: x.id, places }); return; }
  const place = template.places.find((p) => p.name === name);
  if (place === undefined) { hint('placeUnknown', { item: x.id, place: x.place, form: s.form, places }); return; }
  if (place.of !== undefined && !ids.has(of)) hint('placeOf', { item: x.id, place: x.place, of: place.of });
}
