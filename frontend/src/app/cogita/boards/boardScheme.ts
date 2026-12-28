/**
 * FROM A BOARD TO ITS DRAWING (2026-12-27) — a board of cards becomes a `Scheme` (words in places), which `scene/scheme/` draws without
 * knowing what a card is. Exactly two levels: what stands on the board, and within a child what this parent needs of it (`inside`).
 *
 * <code>
 *   key     "c:<card>", "b:<board>", "<board>#<item>" for a piece of a text: the same key travels when a child is opened, whatever it is called
 *   child   `inside` as it is written; without it the title, the short thought and at most four of its first elements
 *           in a `net` a child without `inside` is its name and its thought: a main board is read along its arrows
 *   flat    a block of this board: nothing opens
 *   aside   its name alone, whatever lies behind it
 *   opens   the board a tap goes into
 * </code>
 */

import type { Scheme, SchemeItem, SchemeMark } from '../../pages/motion/scene/scheme/scheme';
import { ASIDE, FALLBACK, splitPlace, templateOf, type TemplateBook } from '../../pages/motion/scene/scheme/templates';
import type { Board, BoardItem, Inside } from './boardModel';

/** What a board needs to know of a card. */
export interface CardWords {
  readonly text: string;
  /** The place of a quoted word: with it the words are a quotation. */
  readonly source?: string;
  /** What it is, for whoever listens ("objection"). */
  readonly role?: string;
  readonly mark?: SchemeMark;
}
export interface BoardLookup {
  readonly book: TemplateBook;
  readonly board: (id: string) => Board | undefined;
  readonly card: (id: string) => CardWords | undefined;
  /** A sign on a board itself ("new" for its author). */
  readonly markOf?: (board: string) => SchemeMark | undefined;
}

/** Without `inside`: so many of its first elements stand for the child. */
export const FIRST_ELEMENTS = 4;
export const cardKey = (id: string): string => `c:${id}`;
export const boardKey = (id: string): string => `b:${id}`;

/** Which elements of a child are seen on its parent, under which id: the drawing, the walk and the box of an element ask the same. */
export function shownOf(parent: Board, x: BoardItem, child: Board): readonly { readonly id: string; readonly of: string }[] {
  if (x.inside === undefined && x.place === ASIDE) return [];
  if (x.inside !== undefined) return x.inside.flat !== true && x.place === ASIDE ? [] : x.inside.items;
  if (parent.form === 'net' && child.short !== '') return [];
  return child.items.filter((c) => c.card !== undefined || c.board !== undefined).slice(0, FIRST_ELEMENTS).map((c) => ({ id: c.id, of: c.id }));
}
const keyOf = (board: string, x: BoardItem): string => (x.card !== undefined ? cardKey(x.card) : x.board !== undefined ? boardKey(x.board) : `${board}#${x.id}`);

/** The words of an item, wherever it stands: its own label, those of the variant, of the card, of the board, or the piece of text. */
function wordsOf(x: BoardItem, look: BoardLookup, label: string | undefined): Pick<SchemeItem, 'text' | 'quoted' | 'source' | 'mark' | 'spoken'> {
  if (x.board !== undefined) { const b = look.board(x.board); const mark = look.markOf?.(x.board); return { text: label ?? (b === undefined ? '…' : b.name || b.short || '…'), ...(mark === undefined ? {} : { mark }) }; }
  if (x.card !== undefined) {
    const c = look.card(x.card);
    return { text: label ?? c?.text ?? '…', ...(c?.source === undefined ? {} : { source: c.source, ...(label === undefined ? { quoted: true } : {}) }), ...(c?.mark === undefined ? {} : { mark: c.mark }), ...(c?.role === undefined ? {} : { spoken: c.role }) };
  }
  return { text: label ?? x.part ?? '…', ...(x.part === undefined ? {} : { quoted: true }) };
}

function insideScheme(parent: Board, child: Board, inside: Inside, look: BoardLookup, labels: (inner: string) => string | undefined): Scheme {
  const t = templateOf(look.book, inside.form);
  const same = inside.form === child.form;
  const first = t.places.find((p) => p.of === undefined && p.max === undefined)?.name ?? t.places[0]?.name ?? '';
  const by = new Map(child.items.map((x) => [x.id, x]));
  const inner = new Map(inside.items.map((x) => [x.of, x.id]));
  const items = inside.items.flatMap((i): SchemeItem[] => {
    const x = by.get(i.of);
    if (x === undefined) return [];
    const own = (): string => { const { name, of } = splitPlace(x.place); return of === '' ? name : inner.has(of) ? `${name}/${inner.get(of)!}` : name; };
    return [{ id: i.id, place: i.place ?? (same ? own() : first), key: keyOf(child.id, x), ...wordsOf(x, look, labels(i.id) ?? i.label ?? x.label), ...(same && x.at !== undefined ? { at: x.at } : {}) }];
  });
  const thought = inside.flat !== true && child.short !== '' && (parent.form === 'net' || items.length === 0) ? { short: child.short } : {};
  return { id: child.id, key: boardKey(child.id), name: child.name, ...thought, ...(inside.signs === false || (same && child.signs === false) ? { signs: false as const } : {}), form: t.axes === true && !same ? FALLBACK : inside.form, columns: same ? child.columns : [], rows: same ? child.rows : [], items, links: inside.links, ...(inside.up === true ? { up: true } : {}) };
}

/** A child nobody arranged for this parent: its thought in a line and its first elements, one under the other. */
function firstOf(parent: Board, at: BoardItem, child: Board, look: BoardLookup): Scheme {
  const items = shownOf(parent, at, child).map((s) => child.items.find((x) => x.id === s.of)!)
    .map((x): SchemeItem => ({ id: x.id, place: 'point', key: keyOf(child.id, x), ...wordsOf(x, look, x.label) }));
  return { id: child.id, key: boardKey(child.id), name: child.name, ...(child.short === '' ? {} : { short: child.short }), form: FALLBACK, columns: [], rows: [], items, links: [] };
}

/** `variant`: the same board in other words. */
export function schemeOf(board: Board, look: BoardLookup, variant?: string): Scheme {
  const labels = board.variants.find((v) => v.id === variant)?.labels ?? {};
  const items = board.items.map((x): SchemeItem => {
    const child = x.board === undefined || x.board === board.id ? undefined : look.board(x.board);
    const flat = child !== undefined && x.inside?.flat === true;
    /* beside the board stands a name, not what lies behind it */
    const small = child === undefined || (x.place === ASIDE && !flat) ? {} : { child: x.inside === undefined ? firstOf(board, x, child, look) : insideScheme(board, child, x.inside, look, (i) => labels[`${x.id}/${i}`]) };
    return {
      id: x.id, place: x.place, key: keyOf(board.id, x), ...wordsOf(x, look, labels[x.id] ?? x.label),
      ...(x.role === undefined ? {} : { role: x.role }), ...(x.at === undefined ? {} : { at: x.at }), ...(x.level === undefined ? {} : { level: x.level }), ...(x.joint === undefined ? {} : { joint: x.joint }), ...(x.weight === undefined ? {} : { weight: x.weight }),
      ...(flat ? { flat: true } : child === undefined ? {} : { opens: child.id }), ...small
    };
  });
  return { id: board.id, key: boardKey(board.id), name: board.name, ...(board.short === '' ? {} : { short: board.short }), form: board.form, ...(board.up ? { up: true } : {}), ...(board.signs === false ? { signs: false as const } : {}), columns: board.columns, rows: board.rows, items, links: board.links };
}
