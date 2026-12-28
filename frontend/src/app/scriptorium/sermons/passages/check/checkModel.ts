/**
 * WHAT IS ASKED ABOUT A SERMON AFTER AN IMPORT (2026-12-28; documentation/SCRIPTORIUM.md "Check") — four steps, worked out from what is not
 * answered yet. So nothing about the check itself is stored: whoever stops goes on at the same place, on any device.
 *
 * <code>
 *   subjects   the questions the sermon is about, main and side        one yes for all
 *   board      its boards, and every label, place and passage on them   one yes for all that nobody was unsure of
 *   listen     words that were misheard, passages somebody was unsure of, sentences easily misused: one after another, with the sound
 *   mine       cards nobody said in any sermon, and gaps                one after another
 * </code>
 * Pure: `scripts/app-sermon-check-view-check.mjs`.
 */

import { ADDITION_KIND } from '../../../../library/additions';
import { itemsOf, str, type EntryData, type LibEntry } from '../../../../library/libraryKinds';
import type { BoardWorld } from '../../../../cogita/boards/boardWorld';
import { proposedState } from '../../../../cogita/boards/proposal';
import { secondsOf } from '../../../sermon';
import { isContextItem } from '../../context';
import { misheardIn, type Misheard } from '../misheard';
import { boardsOfText, issuesOfText, passagesOf, type PassageMoves, type SaidPassage, type TextIssue } from '../passages';
import type { SaidAll } from '../said';
import { withAllPieces } from '../settlePieces';

/** What the check reads and writes of a collection; a `LibraryStore` is one. */
export interface CheckStore { readonly libraryId: string; all(): readonly LibEntry[]; own(id: string): LibEntry | undefined }
/** An entry with the pieces of the narrower circles laid over it. */
export interface Sheet { readonly entry: LibEntry; readonly data: EntryData }

export const sheetOf = (entry: LibEntry, stores: readonly CheckStore[]): Sheet => laid(entry, additionsOf(entry.id, stores).map((x) => x.entry.data));
/** The same for a whole archive: every entry with its pieces, the additions looked up once. */
export function sheetLook<L extends { get(id: string): LibEntry | undefined }>(store: L, stores: readonly CheckStore[]): L {
  const by = new Map<string, EntryData[]>();
  for (const s of stores) for (const e of s.all()) if (e.kind === ADDITION_KIND) { const of = str(e.data, 'of').toLowerCase(); const had = by.get(of); if (had === undefined) by.set(of, [e.data]); else had.push(e.data); }
  if (by.size === 0) return store;
  const get = (id: string): LibEntry | undefined => { const e = store.get(id); const more = e === undefined ? undefined : by.get(e.id.toLowerCase()); return e === undefined || more === undefined ? e : { ...e, data: laid(e, more).data }; };
  return Object.create(store, { get: { value: get } }) as L;
}
function laid(entry: LibEntry, all: readonly EntryData[]): Sheet {
  /* an ordinary correction in an addition has its own place (the desk) */
  const more = all.map((m): EntryData => { const items = (m.items ?? {}) as EntryData; return itemsOf(items, 'corrections').length === 0 ? m : { ...m, items: { ...items, corrections: itemsOf(items, 'corrections').filter(isContextItem) } }; });
  if (more.length === 0) return { entry, data: entry.data };
  const data: Record<string, unknown> = { ...withAllPieces(entry.data, more) };
  const points = more.flatMap((m) => itemsOf((m.items ?? {}) as EntryData, 'questions'));
  if (points.length > 0) data.questions = [...itemsOf(entry.data, 'questions'), ...points];
  if (str(entry.data, 'transcript') === '') { const words = more.map((m) => str((m.fields ?? {}) as EntryData, 'transcript')).find((x) => x !== ''); if (words !== undefined) data.transcript = words; }
  return { entry, data };
}
export const additionsOf = <S extends CheckStore>(id: string, stores: readonly S[]): { readonly store: S; readonly entry: LibEntry }[] =>
  stores.flatMap((store) => store.all().filter((e) => e.kind === ADDITION_KIND && str(e.data, 'of').toLowerCase() === id.toLowerCase()).map((entry) => ({ store, entry })));

export type ListenPoint =
  | { readonly kind: 'heard'; readonly delivery: string; readonly from: number; readonly to: number; readonly key: string; readonly one: Misheard }
  | { readonly kind: 'passage'; readonly delivery: string; readonly from: number; readonly to: number; readonly key: string; readonly passage: SaidPassage; readonly raw: EntryData }
  | { readonly kind: 'context'; readonly delivery: string; readonly from: number; readonly to: number; readonly key: string; readonly note: EntryData };
export interface MinePoint { readonly key: string; readonly card: string; readonly gap: boolean }

export type CheckStep = 'subjects' | 'board' | 'listen' | 'mine';
/** The board first: "is this the way your sermon goes?" */
export const CHECK_STEPS: readonly CheckStep[] = ['board', 'subjects', 'listen', 'mine'];

export interface SermonCheck {
  readonly issues: readonly TextIssue[];
  /** Other questions that come with it: of a passage, of a board, the larger ones. */
  readonly moreIssues: readonly string[];
  /** The boards one can reach from this text, its own first. */
  readonly boards: readonly string[];
  readonly roots: readonly string[];
  readonly listen: readonly ListenPoint[];
  readonly mine: readonly MinePoint[];
  /** What a yes to the board accepts. */
  readonly news: { readonly boards: readonly string[]; readonly cards: readonly string[]; readonly passages: number };
  readonly left: Readonly<Record<CheckStep, number>>;
}

const SOON = 14;

export function sermonCheck(input: { readonly text: Sheet; readonly deliveries: readonly Sheet[]; readonly world: BoardWorld | null; /** An entry of the base as its author sees it (`seenOf`). */ readonly dataOf: (id: string) => EntryData | undefined; readonly moves: PassageMoves | null; readonly said: SaidAll | null }): SermonCheck {
  const { text, deliveries, world, dataOf, moves, said } = input;
  const now = (id: string): string => moves?.id(id) ?? id;
  const mark = (id: string): boolean => proposedState(dataOf(id)) !== null;
  const waits = (id: string): boolean => dataOf(id)?._waits === true;

  /* the boards of this text and everything below them */
  const roots = [...new Set(boardsOfText(text.data).map((b) => now(b.board)))].filter((id) => world?.board(id) !== undefined);
  const passages = deliveries.map((d) => ({ d, list: passagesOf(d.data) }));
  const boards: string[] = [];
  const queue = [...roots, ...passages.flatMap((x) => x.list.flatMap((p) => p.on.map((o) => now(o.board))))];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    const b = seen.has(id) ? undefined : world?.board(id);
    seen.add(id);
    if (b === undefined) continue;
    boards.push(id);
    for (const x of b.items) if (x.board !== undefined) queue.push(x.board);
  }
  const cards = [...new Set(boards.flatMap((id) => world!.board(id)!.items.flatMap((x) => (x.card === undefined ? [] : [x.card]))))];

  /* a card is carried by a passage nobody was unsure of, in any sermon */
  const sure = (card: string): boolean => said !== null && said.card(card).some((p) => p.passages.some((x) => x.doubt === '' || !x.proposed));
  const asked = new Set(passages.flatMap((x) => x.list.filter((p) => p.proposed && p.doubt !== '').map((p) => p.id)));
  const doubted = (card: string): boolean => said !== null && deliveries.some((d) => (said.index(d.entry.id)?.card(card) ?? []).some((p) => asked.has(p.id)));

  const issues = issuesOfText(text.data).map((i) => ({ ...i, issue: now(i.issue) }));
  const own = new Set(issues.map((i) => i.issue));
  const more = new Set<string>();
  const addIssue = (id: string): void => { if (own.has(id) || more.has(id) || !mark(id) || world?.issues.has(id) !== true) return; more.add(id); };
  for (const x of passages) for (const p of x.list) for (const i of p.issues) addIssue(now(i.issue));
  for (const id of boards) for (const a of world!.boards.get(id)?.about ?? []) addIssue(a);
  const upward = [...own, ...more];
  for (let i = 0; i < upward.length; i += 1) for (const up of world?.issues.get(upward[i]!)?.within ?? []) if (!own.has(up) && !more.has(up)) { addIssue(up); if (more.has(up)) upward.push(up); }

  const listen = passages.flatMap(({ d, list }): ListenPoint[] => {
    const delivery = d.entry.id;
    const raw = new Map(itemsOf(d.data, 'passages').map((x) => [str(x, 'id'), x]));
    return [
      ...misheardIn(d.data).map((one): ListenPoint => ({ kind: 'heard', delivery, from: one.from, to: one.to, key: `${delivery}:h:${one.id}`, one })),
      ...list.filter((p) => p.proposed && p.doubt !== '').map((passage): ListenPoint => ({ kind: 'passage', delivery, from: passage.from, to: passage.to, key: `${delivery}:p:${passage.id}`, passage, raw: raw.get(passage.id) ?? {} })),
      ...itemsOf(d.data, 'corrections').flatMap((note): ListenPoint[] => {
        if (str(note, 'proposed') !== 'yes' || !isContextItem(note) || str(note, 'was').trim() + str(note, 'right').trim() === '') return [];
        const at = secondsOf(str(note, 'at')) ?? 0;
        return [{ kind: 'context', delivery, from: at, to: at + SOON, key: `${delivery}:c:${str(note, 'id')}`, note }];
      })
    ].sort((a, b) => a.from - b.from);
  });

  const mine = cards.flatMap((card): MinePoint[] => {
    const info = world!.card(card);
    if (info === undefined) return [];
    if (info.gap) return [{ key: `m:${card}`, card, gap: true }];
    return mark(card) && !sure(card) && !doubted(card) ? [{ key: `m:${card}`, card, gap: false }] : [];
  });

  const news = {
    boards: boards.filter((id) => mark(id) && !waits(id)),
    cards: cards.filter((id) => mark(id) && world!.card(id)?.gap !== true && sure(id)),
    passages: passages.reduce((n, x) => n + x.list.filter((p) => p.proposed && p.doubt === '').length, 0)
  };
  const rows = (data: EntryData, list: string): number => itemsOf(data, list).filter((x) => str(x, 'proposed') === 'yes').length;
  return {
    issues, moreIssues: [...more], boards, roots, listen, mine, news,
    left: {
      subjects: rows(text.data, 'issues') + [...own].filter(mark).length + more.size,
      board: rows(text.data, 'boards') + news.boards.length + news.cards.length + news.passages,
      listen: listen.length, mine: mine.length
    }
  };
}

/** For a whole archive: how many cards nobody said yet lie on the boards of each text, and wait. Gaps are not counted: they may stay open. */
export function cardsWaiting(texts: readonly LibEntry[], world: BoardWorld, dataOf: (id: string) => EntryData | undefined, moves: PassageMoves, said: SaidAll): Map<string, number> {
  const open = new Set(world.cards().filter((id) => proposedState(dataOf(id)) !== null && world.card(id)?.gap !== true && said.card(id).length === 0));
  const out = new Map<string, number>();
  if (open.size === 0) return out;
  const on = new Map<string, ReadonlySet<string>>();
  const under = (id: string): ReadonlySet<string> => {
    const had = on.get(id);
    if (had !== undefined) return had;
    const all = new Set<string>();
    const seen = new Set<string>();
    const walk = (b: string): void => { if (seen.has(b)) return; seen.add(b); for (const x of world.board(b)?.items ?? []) { if (x.card !== undefined && open.has(x.card)) all.add(x.card); if (x.board !== undefined) walk(x.board); } };
    walk(id);
    on.set(id, all);
    return all;
  };
  for (const t of texts) { const n = new Set(boardsOfText(t.data).flatMap((b) => [...under(moves.id(b.board))])).size; if (n > 0) out.set(t.id, n); }
  return out;
}
