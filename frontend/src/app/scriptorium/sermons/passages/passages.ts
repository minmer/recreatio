/**
 * THE PASSAGES OF A DELIVERY (2026-12-27): from when to when something is said, and of what. One list, merged by `id`; they may overlap, and
 * one thought may lie in several of them. Everything else (the walk over the boards, the times of an element, the answer to a question) is
 * computed from it, nothing of that is stored.
 *
 * Pure. Knows boards only by id and item, never what a card says.
 */

import { itemsOf, SPOKEN_KINDS, str, tagsOf, type EntryData } from '../../../library/libraryKinds';

export interface PassageOn { readonly board: string; readonly item: string }
export interface PassageLink { readonly board: string; readonly link: string }
export interface PassageIssue { readonly issue: string; readonly role: 'core' | 'support' }
export interface SaidPassage {
  readonly id: string;
  /** Seconds, with decimals. */
  readonly from: number;
  readonly to: number;
  readonly quote: string;
  readonly on: readonly PassageOn[];
  readonly kinds: readonly string[];
  readonly issues: readonly PassageIssue[];
  readonly needs: readonly string[];
  readonly own: string;
  readonly links: readonly PassageLink[];
  readonly caption: string;
  /** From here on these are gone from their board, or stand back (`growth.ts`). Seldom; without them a board only grows. */
  readonly hide?: readonly PassageOn[];
  readonly back?: readonly PassageOn[];
  /** Why whoever described it was not sure: a place to listen to. */
  readonly doubt: string;
  readonly proposed: boolean;
}

/** What a passage does; several at once are normal. */
export const SPOKEN_ALL: ReadonlySet<string> = new Set(SPOKEN_KINDS.map((k) => k.value));

const number = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN);
const firstRef = (v: unknown): string => (Array.isArray(v) ? (typeof v[0] === 'string' ? v[0] : '') : typeof v === 'string' ? v : '');

const pointsOf = (raw: Readonly<Record<string, unknown>>, key: string): PassageOn[] => itemsOf(raw, key).flatMap((x) => { const board = firstRef(x.board); return board === '' ? [] : [{ board, item: str(x, 'item') }]; });
export function readPassage(raw: Readonly<Record<string, unknown>>): SaidPassage | null {
  const from = number(raw.from);
  const to = number(raw.to);
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return null;
  const hide = pointsOf(raw, 'hide'); const back = pointsOf(raw, 'back');
  return {
    ...(hide.length === 0 ? {} : { hide }), ...(back.length === 0 ? {} : { back }),
    id: str(raw, 'id'), from, to, quote: str(raw, 'quote'), kinds: tagsOf(raw, 'kinds'), needs: tagsOf(raw, 'needs'), own: str(raw, 'own').trim(), caption: str(raw, 'caption').trim(), doubt: str(raw, 'doubt').trim(),
    on: pointsOf(raw, 'on'),
    links: itemsOf(raw, 'links').flatMap((x) => { const board = firstRef(x.board); return board === '' || str(x, 'link') === '' ? [] : [{ board, link: str(x, 'link') }]; }),
    issues: itemsOf(raw, 'issues').flatMap((x) => { const issue = firstRef(x.issue); return issue === '' ? [] : [{ issue, role: str(x, 'role') === 'support' ? 'support' as const : 'core' as const }]; }),
    proposed: str(raw, 'proposed') === 'yes'
  };
}
export const passagesOf = (delivery: EntryData): SaidPassage[] => itemsOf(delivery, 'passages').flatMap((x) => { const p = readPassage(x); return p === null ? [] : [p]; }).sort((a, b) => a.from - b.from || a.to - b.to);

/** Where the things a passage names are now, after cards, issues, boards or elements were joined (`cogita/boards/join.ts`). */
export interface PassageMoves {
  readonly none: boolean;
  readonly id: (id: string) => string;
  readonly item: (board: string, item: string) => PassageOn;
  readonly link: (board: string, link: string) => PassageLink;
}
export function movedPassages(list: readonly SaidPassage[], moves: PassageMoves): readonly SaidPassage[] {
  if (moves.none) return list;
  const once = <T,>(xs: readonly T[], key: (x: T) => string): T[] => xs.filter((x, i) => xs.findIndex((y) => key(y) === key(x)) === i);
  const points = (xs: readonly PassageOn[]): PassageOn[] => once(xs.map((x) => moves.item(x.board, x.item)), (x) => `${x.board} ${x.item}`);
  return list.map((p) => ({
    ...p, on: points(p.on), ...(p.hide === undefined ? {} : { hide: points(p.hide) }), ...(p.back === undefined ? {} : { back: points(p.back) }), links: once(p.links.map((x) => moves.link(x.board, x.link)), (x) => `${x.board} ${x.link}`),
    issues: once(p.issues.map((x) => ({ ...x, issue: moves.id(x.issue) })), (x) => x.issue)
  }));
}
/** The same for a passage as it is stored. */
export const movedRaw = (raw: Readonly<Record<string, unknown>>, moves: PassageMoves): Record<string, unknown> => ({
  ...raw,
  ...Object.fromEntries(['on', 'hide', 'back'].flatMap((k) => (Array.isArray(raw[k]) ? [[k, itemsOf(raw, k).map((x) => ({ ...x, ...moves.item(firstRef(x.board), str(x, 'item')) }))]] : []))),
  ...(Array.isArray(raw.links) ? { links: itemsOf(raw, 'links').map((x) => ({ ...x, ...moves.link(firstRef(x.board), str(x, 'link')) })) } : {}),
  ...(Array.isArray(raw.issues) ? { issues: itemsOf(raw, 'issues').map((x) => ({ ...x, issue: moves.id(firstRef(x.issue)) })) } : {})
});

/** The main and the side boards of a text, in their order. */
export interface TextBoard { readonly board: string; readonly role: 'main' | 'side'; readonly proposed: boolean }
export const boardsOfText = (text: EntryData): TextBoard[] => itemsOf(text, 'boards').flatMap((x) => { const board = firstRef(x.board); return board === '' ? [] : [{ board, role: str(x, 'role') === 'side' ? 'side' as const : 'main' as const, proposed: str(x, 'proposed') === 'yes' }]; });
export interface TextIssue { readonly issue: string; readonly role: 'main' | 'side'; readonly proposed: boolean }
export const issuesOfText = (text: EntryData): TextIssue[] => itemsOf(text, 'issues').flatMap((x) => { const issue = firstRef(x.issue); return issue === '' ? [] : [{ issue, role: str(x, 'role') === 'side' ? 'side' as const : 'main' as const, proposed: str(x, 'proposed') === 'yes' }]; });

/* -- Places in time ------------------------------------------------------------------------------------------------------------------ */

export interface Range { readonly from: number; readonly to: number }
/** Half a second of air on both sides, never beyond the recording. */
export const AIR = 0.5;
export const withAir = (r: Range, length = Infinity): Range => ({ from: Math.max(0, r.from - AIR), to: Math.min(length, r.to + AIR) });
/** Places that touch or overlap (closer than `gap` seconds) are one. */
export function joined(ranges: readonly Range[], gap = 0.75): Range[] {
  const out: { from: number; to: number }[] = [];
  for (const r of [...ranges].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last !== undefined && r.from <= last.to + gap) last.to = Math.max(last.to, r.to); else out.push({ from: r.from, to: r.to });
  }
  return out;
}

/** What the times need to know of a board: its items, and which board lies in which item. */
export interface BoardShape { readonly items: readonly { readonly id: string; readonly card?: string; readonly board?: string; readonly inside?: { readonly items: readonly { readonly id: string; readonly of: string }[] } }[] }
export type BoardLook = (id: string) => BoardShape | undefined;

/**
 * WHERE EACH THING IS SAID, computed once per delivery: a card gathers every passage that points at it on any board; a board gathers its own
 * passages and those of everything below it, at any depth (a board that contains itself counts once).
 */
export interface SaidIndex {
  card(id: string): readonly SaidPassage[];
  board(id: string): readonly SaidPassage[];
  /** An item of a board: its card, the board in it, or the passages that name the item itself (a part of a text). */
  item(board: string, item: string): readonly SaidPassage[];
}
const inOrder = (set: ReadonlySet<SaidPassage>): SaidPassage[] => [...set].sort((a, b) => a.from - b.from || a.to - b.to);

export function saidIndex(passages: readonly SaidPassage[], look: BoardLook): SaidIndex {
  const cards = new Map<string, Set<SaidPassage>>();
  const own = new Map<string, Set<SaidPassage>>();
  const items = new Map<string, Set<SaidPassage>>();
  const put = (map: Map<string, Set<SaidPassage>>, key: string, p: SaidPassage) => { let s = map.get(key); if (s === undefined) map.set(key, s = new Set()); s.add(p); };
  for (const p of passages) {
    for (const { board, item } of p.on) {
      put(own, board, p);
      if (item === '') continue;
      const [first = '', inner] = item.split('/');
      const x = look(board)?.items.find((i) => i.id === first);
      const child = inner === undefined || x?.board === undefined ? undefined : look(x.board)?.items.find((i) => i.id === (x.inside?.items.find((n) => n.id === inner)?.of ?? inner));
      if (child !== undefined && x?.board !== undefined) { put(items, `${x.board} ${child.id}`, p); if (child.card !== undefined) put(cards, child.card, p); if (child.board !== undefined) put(own, child.board, p); } else {
        put(items, `${board} ${first}`, p);
        if (x?.card !== undefined) put(cards, x.card, p);
        if (x?.board !== undefined) put(own, x.board, p);
      }
    }
  }
  const boards = new Map<string, readonly SaidPassage[]>();
  const none: readonly SaidPassage[] = [];
  const card = (id: string): readonly SaidPassage[] => { const s = cards.get(id); return s === undefined ? none : inOrder(s); };
  const under = (id: string): readonly SaidPassage[] => {
    const had = boards.get(id);
    if (had !== undefined) return had;
    const all = new Set<SaidPassage>();
    const seen = new Set<string>();
    const walk = (b: string): void => {
      if (seen.has(b)) return;
      seen.add(b);
      for (const p of own.get(b) ?? []) all.add(p);
      for (const x of look(b)?.items ?? []) { if (x.card !== undefined) for (const p of cards.get(x.card) ?? []) all.add(p); if (x.board !== undefined) walk(x.board); }
    };
    walk(id);
    const list = inOrder(all);
    boards.set(id, list);
    return list;
  };
  return {
    card, board: under,
    item: (board, item) => {
      const [first = '', inner] = item.split('/');
      const x = look(board)?.items.find((i) => i.id === first);
      const target = inner === undefined || x?.board === undefined ? { board, x } : { board: x.board, x: look(x.board)?.items.find((i) => i.id === (x.inside?.items.find((n) => n.id === inner)?.of ?? inner)) };
      const all = new Set<SaidPassage>(items.get(`${target.board} ${target.x?.id ?? first}`) ?? []);
      if (target.x?.card !== undefined) for (const p of card(target.x.card)) all.add(p);
      if (target.x?.board !== undefined) for (const p of under(target.x.board)) all.add(p);
      return inOrder(all);
    }
  };
}

/* -- The answer to one question --------------------------------------------------------------------------------------------------------- */

/** One piece that is played without a break; `jump`: something was left out before it. */
export interface AnswerPiece extends Range { readonly passages: readonly SaidPassage[]; readonly jump: boolean }

/**
 * WHAT TO PLAY FOR AN ISSUE: its core passages and everything they need, on and on, in the order they were said; `support` adds those that
 * only help. Pieces that lie closer than two seconds are played through.
 */
export const answerOf = (passages: readonly SaidPassage[], issue: string, options: { readonly support?: boolean; readonly length?: number } = {}): AnswerPiece[] =>
  withNeeds(passages, passages.filter((p) => p.issues.some((i) => i.issue === issue && (i.role === 'core' || options.support === true))), options.length);
/** These passages of a sermon and everything they need. */
export function withNeeds(passages: readonly SaidPassage[], wanted: readonly SaidPassage[], length?: number): AnswerPiece[] {
  const byId = new Map(passages.map((p) => [p.id, p]));
  const take = new Set<SaidPassage>();
  const add = (p: SaidPassage): void => { if (take.has(p)) return; take.add(p); for (const id of p.needs) { const n = byId.get(id); if (n !== undefined) add(n); } };
  for (const p of wanted) add(p);
  return piecesOf(inOrder(take), length);
}
/** The same for one card or board: only the passages that deal with it. */
export function piecesOf(list: readonly SaidPassage[], length = Infinity): AnswerPiece[] {
  const out: { from: number; to: number; passages: SaidPassage[]; jump: boolean }[] = [];
  for (const p of list) {
    const r = withAir(p, length);
    const last = out[out.length - 1];
    if (last !== undefined && r.from <= last.to + 2) { last.to = Math.max(last.to, r.to); last.passages.push(p); } else out.push({ ...r, passages: [p], jump: out.length > 0 });
  }
  return out;
}
