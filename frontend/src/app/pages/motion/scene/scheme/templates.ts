/**
 * THE TEMPLATES OF BOARDS (2026-12-27, order "Boards, and a sermon that walks through them") — which relation a board says, its places,
 * how it stands small in a parent. All of it is DATA (`templates.json`): the drawing, the import check and the guide for the AI
 * (`guide-boards`) read the same list, so a template added here stands in all three. A base may bring its own by an import: a row of
 * `boards` with `template` and `layout` (`readTemplate`).
 *
 * The relations between things (`relations.json`) say how a connection is drawn; the names of both are words of the format, not of the UI.
 */

import { isObject, trimmed as str } from '../../../../core/jsonKit';
import RELATIONS from './relations.json';
import BUILT_IN from './templates.json';

export const LAYOUTS = ['line', 'axis', 'ring', 'branch', 'grid', 'facing', 'nest', 'around', 'text', 'net', 'list'] as const;
export type LayoutName = (typeof LAYOUTS)[number];

/** How a connection is drawn: part 4 of the guide. */
export const SIGNS = ['line', 'arrow', 'double', 'dashed', 'angle', 'verb', 'both', 'match', 'equal', 'unequal', 'plus', 'bar', 'broken', 'bracket', 'arc', 'dot'] as const;
export type Sign = (typeof SIGNS)[number];
/** Signs with a head (what happens or follows): at most three kinds of them on one board, none in a table. */
export const ARROWS: ReadonlySet<Sign> = new Set<Sign>(['arrow', 'double', 'dashed', 'verb', 'both', 'bar', 'broken']);

export interface Relation {
  readonly kind: string;
  readonly family: string;
  readonly sign: Sign;
  readonly says: string;
  /** Said from the later thing to the earlier one ("because of"): the head stands at `from`. */
  readonly reverse?: boolean;
}

export interface TemplatePlace {
  readonly name: string;
  readonly max?: number;
  /** Written "name/<id>": this place belongs to one item of that place. */
  readonly of?: string;
  /** The order of its items says nothing: the drawing may put a connected one beside its partner. */
  readonly free?: boolean;
}

/** The families of the forms, in the order of the page that shows them all. */
export const FORM_FAMILIES = ['order', 'cause', 'comparison', 'belonging', 'reasoning', 'persons', 'text'] as const;
export type FormFamily = (typeof FORM_FAMILIES)[number];

export interface BoardTemplate {
  readonly template: string;
  readonly layout: LayoutName;
  readonly options: Readonly<Record<string, unknown>>;
  readonly places: readonly TemplatePlace[];
  /** Its cells are "row/column" of the board's own `rows` and `columns`. */
  readonly axes?: boolean;
  /** "place>place" → the relation drawn without being written. */
  readonly relation: Readonly<Record<string, string>>;
  readonly inside: readonly string[];
  /** Places (or "rows", "columns") whose words stand there from the beginning, where a board is built up: without them one does not know what is being built (`standing.ts`). */
  readonly bones?: readonly string[];
  readonly narrow: string;
  readonly movement: string;
  /** The kind of relation it says (`FORM_FAMILIES`): where it stands in "The language of the boards". */
  readonly family: FormFamily;
  readonly says: string;
  readonly small: string;
  readonly shows: string;
  /** Its name in the UI, when a base brought it (the built-in ones stand in `scheme.form.*`). */
  readonly name?: string;
}

export const RELATION: ReadonlyMap<string, Relation> = new Map((RELATIONS as Relation[]).map((r) => [r.kind, r]));
export const BUILT_IN_TEMPLATES = BUILT_IN as unknown as readonly BoardTemplate[];
const KNOWN: ReadonlyMap<string, BoardTemplate> = new Map(BUILT_IN_TEMPLATES.map((t) => [t.template, t]));

/** Anything the app does not know is drawn as this one (with a warning at the import), never refused. */
export const FALLBACK = 'outline';
/** The place every form has: a quiet word beneath the board that points to something behind it (examples, a comparison). */
export const ASIDE = 'aside';
export const isBuiltIn = (name: string): boolean => KNOWN.has(name);

/** The templates of a base: the built-in ones and those an import added (`own`, by name; a built-in name is never replaced). */
export type TemplateBook = (name: string) => BoardTemplate | undefined;
export const templateBook = (own: readonly BoardTemplate[]): TemplateBook => {
  const mine = new Map(own.map((t) => [t.template, t]));
  return (name) => KNOWN.get(name) ?? mine.get(name);
};
export const builtInBook: TemplateBook = templateBook([]);
export const templateOf = (book: TemplateBook, name: string): BoardTemplate => book(name) ?? KNOWN.get(FALLBACK)!;

const NAME = /^[a-z][a-z0-9-]{1,39}$/;
/** Whether a row of `boards` is a template, not a board. */
export const isTemplateRow = (raw: Readonly<Record<string, unknown>>): boolean => typeof raw.template === 'string' && raw.items === undefined;

/** A template as data, `null` with a name or layout that cannot be drawn. */
export function readTemplate(raw: unknown): BoardTemplate | null {
  if (!isObject(raw)) return null;
  const template = str(raw.template);
  const layout = LAYOUTS.find((l) => l === raw.layout);
  if (!NAME.test(template) || layout === undefined) return null;
  const places = (Array.isArray(raw.places) ? raw.places : []).flatMap((p): TemplatePlace[] => (isObject(p) && str(p.name) !== ''
    ? [{ name: str(p.name), ...(typeof p.max === 'number' && p.max > 0 ? { max: Math.floor(p.max) } : {}), ...(str(p.of) === '' ? {} : { of: str(p.of) }), ...(p.free === true ? { free: true } : {}) }] : []));
  const relation = isObject(raw.relation) ? Object.fromEntries(Object.entries(raw.relation).filter((r): r is [string, string] => typeof r[1] === 'string' && RELATION.has(r[1]))) : {};
  const words = (key: string): string => str(raw[key]).slice(0, 300);
  const says = [raw.family, ...Object.values(relation).map((k) => RELATION.get(k)?.family)];
  /* What a layout needs to know comes from its nearest built-in template, unless the row says otherwise. */
  const known = BUILT_IN_TEMPLATES.filter((t) => t.layout === layout);
  const alike = (t: BoardTemplate): number => t.places.filter((p) => places.some((q) => q.name === p.name)).length;
  const near = known.reduce((a, b) => (alike(b) > alike(a) ? b : a));
  return {
    template, layout, options: isObject(raw.options) ? raw.options : near.options, places: places.length > 0 ? places : near.places,
    ...(raw.axes === true || (places.length === 0 && near.axes === true) ? { axes: true } : {}),
    relation, inside: Array.isArray(raw.inside) ? raw.inside.filter((x): x is string => typeof x === 'string') : [], ...((list) => (list === undefined ? {} : { bones: list }))(Array.isArray(raw.bones) ? raw.bones.filter((x): x is string => typeof x === 'string') : near.bones), narrow: words('narrow'), movement: words('movement') || near.movement, family: says.flatMap((f) => FORM_FAMILIES.find((x) => x === f) ?? [])[0] ?? near.family, says: words('says'), small: words('small'), shows: words('shows'),
    ...(str(raw.name) === '' ? {} : { name: str(raw.name).slice(0, 80) })
  };
}

/** A place as written ("good", "under/p1", "what/secure") taken apart. */
export const splitPlace = (place: string): { readonly name: string; readonly of: string } => {
  const i = place.indexOf('/');
  return i < 0 ? { name: place, of: '' } : { name: place.slice(0, i), of: place.slice(i + 1) };
};
