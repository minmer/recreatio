/**
 * A BOARD (2026-12-27, documentation/COGITA.md "Boards") — a structure that arranges cards (entries of the base) and other boards. It
 * says WHAT is connected and how; never where it stands, how large or in which colour: that is worked out from the structure, so the
 * same structure looks the same everywhere (`pages/motion/scene/board`).
 *
 * <code>
 *   items    each with a lasting `id`, a `place` of the form, and a `card`, a `board` or a `part` (a piece of the text of the board)
 *   inside   how the child looks WITHIN THIS PARENT: a form of its own, fewer elements (`of`: an item of the child), other words
 *   links    between items of this board, also into a child ("jak/potem"); kinds: `relations.json`
 *   weight   "main" on at most one item: what weighs most, one step larger
 *   aside    a place of every form: a quiet word beneath the board that points to something behind it (examples)
 *   flat     in `inside`: the child is a block of this board, not a level (its place says nothing)
 *   about    the issues (or any entry) it treats; `depth` 1 simple, 2 closer, 3 in full
 * </code>
 *
 * Pure: read by the import check in the service as well.
 */

import { isObject, trimmed as str } from '../../core/jsonKit';
import type { Axis, SchemeLink } from '../../pages/motion/scene/scheme/scheme';
import { isTemplateRow, readTemplate, templateBook, type BoardTemplate, type TemplateBook } from '../../pages/motion/scene/scheme/templates';

export interface InnerItem {
  readonly id: string;
  /** The item of the child it stands for. */
  readonly of: string;
  readonly label?: string;
  readonly place?: string;
}
export interface Inside {
  readonly form: string;
  readonly items: readonly InnerItem[];
  readonly links: readonly BoardLink[];
  readonly up?: boolean;
  /** A block of the parent, not a level: no way in, as large as the parent. */
  readonly flat?: boolean;
  /** Without the signs the form sets between its pairs. */
  readonly signs?: false;
}
export interface BoardItem {
  readonly id: string;
  readonly place: string;
  readonly card?: string;
  readonly board?: string;
  /** A piece of the text itself (forms `words`, `callout`, `phrases` …). */
  readonly part?: string;
  readonly label?: string;
  /** A word above it: what it is here ("the way out"). */
  readonly role?: string;
  /** On a scale or a line of time: where (one number, or two in a `field`). */
  readonly at?: number | readonly [number, number];
  /** In `phrases`: how deep, and the small word in front. */
  readonly level?: number;
  readonly joint?: string;
  readonly weight?: 'main';
  readonly inside?: Inside;
}
export type BoardLink = SchemeLink;
export interface Variant { readonly id: string; readonly name: string; readonly labels: Readonly<Record<string, string>> }
export interface Board {
  readonly id: string;
  readonly name: string;
  readonly short: string;
  readonly about: readonly string[];
  readonly depth: number;
  readonly form: string;
  /** A stair that rises. */
  readonly up: boolean;
  /** `false`: without the signs the form sets between its pairs (≙ in `match`). */
  readonly signs?: false;
  readonly columns: readonly Axis[];
  readonly rows: readonly Axis[];
  readonly items: readonly BoardItem[];
  readonly links: readonly BoardLink[];
  readonly variants: readonly Variant[];
}

/** The keys of a board in a file; anything else is named by the import. */
export const BOARD_KEYS: ReadonlySet<string> = new Set(['name', 'short', 'about', 'depth', 'form', 'up', 'signs', 'columns', 'rows', 'items', 'links', 'variants', 'note']);
export const ITEM_KEYS: ReadonlySet<string> = new Set(['id', 'place', 'card', 'board', 'part', 'label', 'role', 'at', 'level', 'joint', 'weight', 'inside']);
export const LINK_KEYS: ReadonlySet<string> = new Set(['id', 'from', 'to', 'kind', 'label']);
export const AXIS_KEYS: ReadonlySet<string> = new Set(['id', 'name', 'sign']);
export const INSIDE_KEYS: ReadonlySet<string> = new Set(['form', 'items', 'links', 'up', 'flat', 'signs']);
export const INNER_KEYS: ReadonlySet<string> = new Set(['id', 'of', 'label', 'place']);

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const words = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
const said = <K extends string>(key: K, v: unknown): Partial<Record<K, string>> => (str(v) === '' ? {} : { [key]: str(v) } as Record<K, string>);

const readLinks = (v: unknown): BoardLink[] => list(v).flatMap((l, i) => (str(l.from) === '' || str(l.to) === '' ? [] : [{ id: str(l.id) || `l${i + 1}`, from: str(l.from), to: str(l.to), kind: str(l.kind) || 'belongs', ...said('label', l.label) }]));

function readInside(v: unknown): Inside | undefined {
  if (!isObject(v)) return undefined;
  const items = list(v.items).flatMap((x): InnerItem[] => { const of = str(x.of) || str(x.id); return of === '' ? [] : [{ id: str(x.id) || of, of, ...said('label', x.label), ...said('place', x.place) }]; });
  return { form: str(v.form) || 'row', items, links: readLinks(v.links), ...(v.up === true ? { up: true } : {}), ...(v.flat === true ? { flat: true } : {}), ...(v.signs === false ? { signs: false as const } : {}) };
}

function readAt(v: unknown): Pick<BoardItem, 'at'> {
  if (typeof v === 'number' && Number.isFinite(v)) return { at: v };
  return Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? { at: [v[0] as number, v[1] as number] } : {};
}

export function readItem(x: Readonly<Record<string, unknown>>, i: number): BoardItem {
  const inside = readInside(x.inside);
  return {
    id: str(x.id) || `i${i + 1}`, place: str(x.place), ...said('card', x.card), ...said('board', x.board), ...said('part', x.part), ...said('label', x.label), ...said('role', x.role), ...readAt(x.at),
    ...(typeof x.level === 'number' && x.level >= 0 ? { level: Math.min(6, Math.floor(x.level)) } : {}), ...said('joint', x.joint), ...(x.weight === 'main' ? { weight: 'main' as const } : {}), ...(inside === undefined ? {} : { inside })
  };
}

const readAxis = (v: unknown): Axis[] => list(v).map((a, i) => ({ id: str(a.id) || `${i + 1}`, name: str(a.name), ...(a.sign === '+' || a.sign === '=' ? { sign: a.sign } : {}) }));

export function readBoard(id: string, raw: unknown): Board {
  const d = isObject(raw) ? raw : {};
  return {
    id, name: str(d.name), short: str(d.short), about: words(d.about), depth: typeof d.depth === 'number' ? Math.max(1, Math.min(3, Math.round(d.depth))) : 1,
    form: str(d.form) || 'outline', up: d.up === true, ...(d.signs === false ? { signs: false as const } : {}), columns: readAxis(d.columns), rows: readAxis(d.rows), items: list(d.items).map(readItem), links: readLinks(d.links),
    variants: list(d.variants).flatMap((v, i) => (isObject(v.labels) ? [{ id: str(v.id) || `v${i + 1}`, name: str(v.name), labels: Object.fromEntries(Object.entries(v.labels).filter((e): e is [string, string] => typeof e[1] === 'string')) }] : []))
  };
}

/** What can be pointed at on a board: its items (also "item/element of inside") and its connections. */
export const boardNames = (b: Board, data?: Readonly<Record<string, unknown>>): { readonly name: string; readonly items: ReadonlySet<string>; readonly links: ReadonlySet<string> } => {
  const out = [...goneFrom(data), ...movedFrom(data)];
  return { name: b.name || b.id, items: new Set([...b.items.flatMap((x) => [x.id, ...(x.inside?.items.map((i) => `${x.id}/${i.id}`) ?? [])]), ...out]), links: new Set([...b.links.map((l) => l.id), ...out]) };
};
/** Items and connections that left a board with a card the author said no to (`_out`): a passage may still name them, it only finds nothing there. */
export const goneFrom = (data: Readonly<Record<string, unknown>> | undefined): readonly string[] => (Array.isArray(data?._out) ? data._out.filter((x): x is string => typeof x === 'string') : []);

/** Elements and connections that became one with another (`join.ts`): a passage may still name them. */
const movedFrom = (data: Readonly<Record<string, unknown>> | undefined): string[] => (isObject(data?._moved) ? [data._moved.items, data._moved.links].flatMap((m) => (isObject(m) ? Object.keys(m) : [])) : []);

/** The boards and the own templates among the documents `board` of a base. */
export function boardsOf(docs: readonly { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[]): { readonly boards: ReadonlyMap<string, Board>; readonly book: TemplateBook; readonly templates: readonly BoardTemplate[] } {
  const boards = new Map<string, Board>();
  const own: BoardTemplate[] = [];
  for (const d of docs) {
    if (isTemplateRow(d.data)) { const one = readTemplate(d.data); if (one !== null) own.push(one); } else boards.set(d.id, readBoard(d.id, d.data));
  }
  return { boards, book: templateBook(own), templates: own };
}

/* -- An import changes only what it names ------------------------------------------------------------------------------------ */

const BY_ID = ['items', 'links', 'variants', 'columns', 'rows'] as const;
/** The keys of a file that say how a list is taken ("items$": "replace"). */
export const isHow = (key: string): boolean => key.endsWith('$');

/**
 * A BOARD FROM A FILE OVER THE STORED ONE: what the file does not name stays, `null` clears; the lists are merged by `id` in the order
 * they have (new ones after them), `{ "id", "remove": true }` takes one out, "items$": "replace" takes the file's list alone.
 */
export function mergeBoard(before: Readonly<Record<string, unknown>> | undefined, file: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(before ?? {}) };
  for (const [key, value] of Object.entries(file)) {
    if (isHow(key)) continue;
    if (value === null) { delete out[key]; continue; }
    if (!(BY_ID as readonly string[]).includes(key) || !Array.isArray(value)) { out[key] = value; continue; }
    const rows = list(value);
    const old = file[`${key}$`] === 'replace' ? [] : list(out[key]);
    const named = new Map(rows.filter((r) => str(r.id) !== '').map((r) => [str(r.id), r]));
    const kept = old.flatMap((o) => { const r = named.get(str(o.id)); return r === undefined ? [o] : r.remove === true ? [] : [mergeRow(o, r)]; });
    const had = new Set(old.map((o) => str(o.id)));
    const next = [...kept, ...rows.filter((r) => r.remove !== true && !had.has(str(r.id)))];
    if (next.length === 0) delete out[key]; else out[key] = next;
  }
  return out;
}
/** One item over the stored one: named keys win; a new target (`card`, `board`, `part`) takes the place of the old. */
function mergeRow(o: Record<string, unknown>, r: Record<string, unknown>): Record<string, unknown> {
  const targets = ['card', 'board', 'part'] as const;
  const base = targets.some((k) => r[k] !== undefined) ? Object.fromEntries(Object.entries(o).filter(([k]) => !(targets as readonly string[]).includes(k))) : o;
  return Object.fromEntries(Object.entries({ ...base, ...r }).filter(([, v]) => v !== null));
}
