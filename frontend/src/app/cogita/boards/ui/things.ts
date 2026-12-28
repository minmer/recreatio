/** What stands behind an element of a board that is shown: "item" or "item/element of the child" (pure). */

import type { SaidAll, SaidPlace } from '../../../scriptorium/sermons/passages/said';
import { timeText } from '../../../scriptorium/sermon';
import type { Range } from '../../../scriptorium/sermons/passages/passages';
import { shownOf } from '../boardScheme';
import type { BoardWorld } from '../boardWorld';

/** A thing that can be asked about: a card, a board, or a piece of the text of a board. */
export interface Thing { readonly card?: string; readonly board?: string; /** Where it really stands. */ readonly at: { readonly board: string; readonly item: string }; readonly words: string }

export function thingAt(world: BoardWorld, board: string, id: string): Thing | null {
  const here = world.board(board);
  const [first = '', inner] = id.split('/');
  const x = here?.items.find((i) => i.id === first);
  if (x === undefined) return null;
  if (inner !== undefined && x.board !== undefined) {
    const child = world.board(x.board);
    const seen = here === undefined || child === undefined ? undefined : shownOf(here, x, child).find((n) => n.id === inner)?.of;
    const of = child?.items.find((i) => i.id === seen);
    if (child === undefined || of === undefined) return null;
    return { ...(of.card === undefined ? {} : { card: of.card }), ...(of.board === undefined ? {} : { board: of.board }), at: { board: child.id, item: of.id }, words: x.inside?.items.find((n) => n.id === inner)?.label ?? wordsAt(world, child.id, of.id) };
  }
  return { ...(x.card === undefined ? {} : { card: x.card }), ...(x.board === undefined ? {} : { board: x.board }), at: { board, item: first }, words: wordsAt(world, board, first) };
}

/** What an element is called on this board. */
export function wordsAt(world: BoardWorld, board: string, item: string): string {
  const x = world.board(board)?.items.find((i) => i.id === item);
  return x === undefined ? '' : x.label ?? (x.card !== undefined ? world.card(x.card)?.text : x.board !== undefined ? world.board(x.board)?.name : x.part) ?? '';
}

/** The thoughts on these boards, and on all beneath them, whose author has not answered yet. */
export function thoughtsWaiting(world: BoardWorld, roots: readonly string[]): number {
  const boards = [...new Set(roots)];
  const cards = new Set<string>();
  for (let i = 0; i < boards.length; i += 1) for (const x of world.board(boards[i]!)?.items ?? []) {
    if (x.card !== undefined && world.card(x.card)?.mark !== undefined) cards.add(x.card);
    if (x.board !== undefined && !boards.includes(x.board)) boards.push(x.board);
  }
  return cards.size;
}

export const placesOf = (said: SaidAll | null, thing: Thing, first: string | null): SaidPlace[] =>
  (said === null ? [] : thing.card !== undefined ? said.card(thing.card, first) : thing.board !== undefined ? said.board(thing.board, first) : said.item(thing.at.board, thing.at.item, first));

export const rangeText = (r: Range): string => `${timeText(Math.floor(r.from))}–${timeText(Math.ceil(r.to))}`;
export const rangesText = (list: readonly Range[], most = Infinity): string => `${list.slice(0, most).map(rangeText).join(' · ')}${list.length > most ? ' …' : ''}`;
