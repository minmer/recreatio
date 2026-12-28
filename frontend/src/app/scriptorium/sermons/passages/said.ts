/**
 * WHERE EVERYTHING WAS SAID, OVER ALL SERMONS (2026-12-28) — per delivery its passages with the things they name as they are now (joined cards
 * found again), and for one card, board, element or issue the places in every sermon. Nothing of it is stored. Each delivery is indexed the
 * first time somebody asks about it, so hundreds of them cost nothing until a board is opened.
 */

import { ADDITION_KIND } from '../../../library/additions';
import { ids, str, tagsOf, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import { readCues } from './cues';
import { answerOf, joined, movedPassages, passagesOf, saidIndex, withAir, type AnswerPiece, type BoardLook, type PassageMoves, type Range, type SaidIndex, type SaidPassage } from './passages';
import { withPieces } from './settlePieces';

export interface SaidSermon {
  /** The delivery. */
  readonly id: string;
  readonly sermon: string;
  readonly title: string;
  readonly date: string;
  readonly occasion: string;
  readonly place: string;
  readonly audience: readonly string[];
  readonly delivery: LibEntry;
  readonly passages: readonly SaidPassage[];
  /** Seconds; `Infinity`: unknown. */
  readonly length: number;
}
export interface SaidPlace { readonly of: SaidSermon; /** Joined, without air: what is written. */ readonly ranges: readonly Range[]; readonly passages: readonly SaidPassage[] }
export interface SaidAnswer { readonly of: SaidSermon; readonly core: readonly SaidPassage[]; readonly pieces: (support: boolean) => AnswerPiece[] }

export interface SaidAll {
  /** The newest first. */
  readonly sermons: readonly SaidSermon[];
  readonly get: (delivery: string) => SaidSermon | undefined;
  readonly index: (delivery: string) => SaidIndex | undefined;
  /** `first`: this delivery stands before the others. */
  readonly card: (id: string, first?: string | null) => SaidPlace[];
  readonly board: (id: string, first?: string | null) => SaidPlace[];
  readonly item: (board: string, item: string, first?: string | null) => SaidPlace[];
  readonly issue: (id: string, first?: string | null) => SaidAnswer[];
}

const lengthOf = (data: EntryData, passages: readonly SaidPassage[]): number => {
  const said = typeof data.duration === 'number' ? data.duration : Number.NaN;
  if (Number.isFinite(said) && said > 0) return said;
  const cues = readCues(str(data, 'cues'));
  const end = cues.reduce((n, c) => Math.max(n, c.end), 0) / 1000;
  return end > 0 ? end : passages.length === 0 ? Infinity : Math.max(...passages.map((p) => p.to)) + 1;
};

export interface SaidGiven { readonly text: LibEntry; readonly delivery: LibEntry; readonly added?: readonly EntryData[] }

/** Every delivery of these entries that has a passage, with its text; `extra`: the additions of narrower circles beside them. */
export function givenIn(stores: readonly { all(): readonly LibEntry[] }[]): SaidGiven[] {
  const byId = new Map<string, LibEntry>();
  const added = new Map<string, EntryData[]>();
  const said: LibEntry[] = [];
  for (const s of stores) for (const e of s.all()) {
    if (e.kind === 'text') byId.set(e.id, e);
    else if (e.kind === 'delivery') said.push(e);
    else if (e.kind === ADDITION_KIND && typeof e.data.of === 'string') { const of = e.data.of.toLowerCase(); const list = added.get(of); if (list === undefined) added.set(of, [e.data]); else list.push(e.data); }
  }
  return said.flatMap((d) => { const text = byId.get(ids(d.data, 'texts')[0] ?? ''); return text === undefined ? [] : [{ text, delivery: d, added: added.get(d.id.toLowerCase()) ?? [] }]; });
}

export function saidAll(given: readonly SaidGiven[], look: BoardLook, moves: PassageMoves): SaidAll {
  const sermons = given.flatMap((g): SaidSermon[] => {
    const data = g.added === undefined || g.added.length === 0 ? g.delivery.data : withPieces(g.delivery.data, g.added);
    const passages = movedPassages(passagesOf(data), moves);
    if (passages.length === 0) return [];
    let length: number | null = null;
    return [{
      id: g.delivery.id, sermon: g.text.id, title: str(g.text.data, 'title').trim(), date: str(g.delivery.data, 'date') || str(g.text.data, 'date'), occasion: str(g.delivery.data, 'occasion') || str(g.text.data, 'occasion'),
      place: str(g.delivery.data, 'place'), audience: tagsOf(g.delivery.data, 'audience').length > 0 ? tagsOf(g.delivery.data, 'audience') : tagsOf(g.text.data, 'audience'), delivery: { ...g.delivery, data }, passages,
      get length() { return (length ??= lengthOf(data, passages)); }
    }];
  }).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const byId = new Map(sermons.map((s) => [s.id, s]));
  const made = new Map<string, SaidIndex>();
  const index = (id: string): SaidIndex | undefined => {
    const had = made.get(id);
    if (had !== undefined) return had;
    const s = byId.get(id);
    if (s === undefined) return undefined;
    const one = saidIndex(s.passages, look);
    made.set(id, one);
    return one;
  };
  const order = (first: string | null | undefined): readonly SaidSermon[] => { const f = first === null || first === undefined ? undefined : byId.get(first); return f === undefined ? sermons : [f, ...sermons.filter((s) => s !== f)]; };
  const places = (first: string | null | undefined, take: (i: SaidIndex) => readonly SaidPassage[]): SaidPlace[] =>
    order(first).flatMap((of) => { const passages = take(index(of.id)!); return passages.length === 0 ? [] : [{ of, passages, ranges: joined(passages) }]; });
  return {
    sermons, get: (id) => byId.get(id), index,
    card: (id, first) => places(first, (i) => i.card(id)),
    board: (id, first) => places(first, (i) => i.board(id)),
    item: (board, item, first) => places(first, (i) => i.item(board, item)),
    issue: (id, first) => order(first).flatMap((of) => {
      const core = of.passages.filter((p) => p.issues.some((x) => x.issue === id && x.role === 'core'));
      return core.length === 0 && !of.passages.some((p) => p.issues.some((x) => x.issue === id)) ? [] : [{ of, core, pieces: (support: boolean) => answerOf(of.passages, id, { support, length: of.length }) }];
    })
  };
}

/** What is played for a place: with a little air on both sides. */
export const toPlay = (place: SaidPlace, only?: Range): { readonly delivery: string; readonly from: number; readonly to: number }[] =>
  joined((only === undefined ? place.ranges : [only]).map((r) => withAir(r, place.of.length))).map((r) => ({ delivery: place.of.id, ...r }));
