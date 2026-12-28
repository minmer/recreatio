/**
 * THE AUTHOR'S ANSWER TO BOARDS, ISSUES AND PASSAGES OF A SERMON (2026-12-27) — pure. A piece may lie in the entry itself or in the addition
 * of a narrower circle (what waits never lies in a public one, `library/heldAside.ts`); it is the same piece by its id. Accepted, it stands in
 * the entry and leaves the addition; refused, it goes, and `refused` of the entry remembers a short sign of it, so the same file does not
 * ask again.
 */

import { additionData } from '../../../library/additions';
import { itemsOf, str, tagsOf, type EntryData } from '../../../library/libraryKinds';
import { bareItem } from '../proposals';

export const PIECE_LISTS = ['boards', 'issues', 'passages'] as const;
/** 2026-12-28 — what one yes or no settles: the pieces, and a note or correction that waits. */
const SETTLED_LISTS = [...PIECE_LISTS, 'corrections'] as const;
export type PieceList = (typeof SETTLED_LISTS)[number];
type Item = Record<string, unknown>;

export interface PieceAnswer { readonly yes: boolean; /** What the author changed on it. */ readonly change?: Readonly<Record<string, unknown>> }
export const pieceKey = (list: PieceList, id: string): string => `${list}:${id}`;

const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
const added = (addition: EntryData | null | undefined, list: string): Item[] => itemsOf(record(addition?.items) as EntryData, list);
const inOrder = (list: string, items: Item[]): Item[] => (list === 'passages' ? [...items].sort((a, b) => Number(a.from) - Number(b.from)) : items);

/** An entry as its author sees it: what the additions hold under the same id stands over the accepted piece, which it keeps as `before`. */
export const withPieces = (data: EntryData, additions: readonly (EntryData | null | undefined)[]): EntryData => laidOver(data, additions, PIECE_LISTS);
/** … with the notes that wait there as well. */
export const withAllPieces = (data: EntryData, additions: readonly (EntryData | null | undefined)[]): EntryData => laidOver(data, additions, SETTLED_LISTS);
function laidOver(data: EntryData, additions: readonly (EntryData | null | undefined)[], lists: readonly PieceList[]): EntryData {
  const out: Record<string, unknown> = { ...data };
  for (const list of lists) {
    const more = additions.flatMap((a) => added(a, list));
    if (more.length === 0) continue;
    const own = itemsOf(data, list);
    const over = new Map(more.map((m) => [str(m, 'id'), m]));
    const kept = own.map((o) => { const m = over.get(str(o, 'id')); if (m === undefined) return o; over.delete(str(o, 'id')); return { ...m, ...(str(m, 'proposed') === 'yes' && m.before === undefined ? { before: o } : {}) }; });
    out[list] = inOrder(list, [...kept, ...over.values()]);
  }
  for (const a of additions) { const cues = record(a?.fields).cues; if (str(data, 'cues') === '' && typeof cues === 'string') out.cues = cues; }
  return out;
}

/** What a refused piece is remembered by: list, id and a short sign of what it said. */
export function refusedMark(list: string, item: Item): string {
  let h = 5381;
  for (const c of bareItem(item)) h = ((h * 33) ^ c.codePointAt(0)!) >>> 0;
  return `${list}:${str(item, 'id')}:${h.toString(36)}`;
}

const undoubted = ({ doubt: _d, ...x }: Item): Item => x;
/** The accepted words stand under a question, not under other words. */
export const asAccepted = (x: Item): boolean => typeof x.before === 'object' && x.before !== null && bareItem(undoubted(x)) === bareItem(undoubted(x.before as Item));

/**
 * ACCEPTED PASSAGES THAT ARE ASKED AGAIN (2026-12-28), because what they point at became one with something else or two (`boards/join.ts`):
 * they wait like a proposal, with the accepted words beside them, so for everybody else they stay as they were. `null`: none of them is here.
 */
export function askAgain(data: EntryData, ids: ReadonlySet<string>, why: string, now: (raw: Item) => Item = (x) => x): EntryData | null {
  let hit = false;
  const passages = itemsOf(data, 'passages').map((x) => {
    if (!ids.has(str(x, 'id'))) return x;
    hit = true;
    if (str(x, 'proposed') === 'yes') return { ...now(x), doubt: str(x, 'doubt').trim() === '' ? why : `${str(x, 'doubt').trim()} ${why}` };
    return { ...now(x), proposed: 'yes', doubt: why, before: now(x) };
  });
  return hit ? { ...data, passages } : null;
}

export interface SettledPieces { /** Fields of the entry to change; empty: none. */ readonly entry: EntryData; /** The addition afterwards; `null`: nothing is left of it; `undefined`: untouched. */ readonly addition: EntryData | null | undefined }

export function settlePieces(data: EntryData, addition: EntryData | null | undefined, answers: ReadonlyMap<string, PieceAnswer>): SettledPieces {
  const entry: Record<string, unknown> = {};
  const left: Record<string, unknown[]> = {};
  const marks = new Set(tagsOf(data, 'refused'));
  const had = marks.size;
  for (const list of SETTLED_LISTS) {
    const own = itemsOf(data, list);
    const more = added(addition, list);
    const seen = itemsOf(withAllPieces(data, [addition]), list);
    const touched = seen.filter((x) => answers.has(pieceKey(list, str(x, 'id'))));
    if (touched.length === 0) continue;
    const now = new Map(own.map((o) => [str(o, 'id'), o]));
    for (const x of touched) {
      const id = str(x, 'id');
      const a = answers.get(pieceKey(list, id))!;
      if (a.yes) { const { proposed: _p, before: _b, doubt: _d, ...rest } = x; now.set(id, Object.fromEntries(Object.entries({ ...rest, ...a.change }).filter(([, v]) => v !== undefined))); continue; }
      marks.add(refusedMark(list, x));
      /* asked again although nothing changed on it (`askAgain`): the no is to the passage itself */
      if (typeof x.before === 'object' && x.before !== null && !asAccepted(x)) now.set(id, x.before as Item); else now.delete(id);
    }
    const next = inOrder(list, [...now.values()]);
    if (JSON.stringify(next) !== JSON.stringify(own)) entry[list] = next;
    const gone = new Set(touched.map((x) => str(x, 'id')));
    if (more.some((m) => gone.has(str(m, 'id')))) left[list] = more.filter((m) => !gone.has(str(m, 'id')));
  }
  if (marks.size > had) entry.refused = [...marks].slice(-400);
  if (addition === null || addition === undefined || Object.keys(left).length === 0) return { entry, addition: undefined };
  const { of: _of, items, fields, fill, note, ...rest } = addition;
  const after = additionData(str(addition, 'of'), { fields: record(fields), fill: record(fill), ...(typeof note === 'string' ? { note } : {}), items: { ...record(items), ...left } as Record<string, unknown[]> });
  return { entry, addition: Object.keys(after).length === 1 ? null : { ...rest, ...after } };
}

/** The ordinary pieces of a sermon, for one yes to all of them: not those somebody was unsure of. */
export const ordinary = (data: EntryData, list: PieceList): string[] => itemsOf(data, list).filter((x) => str(x, 'proposed') === 'yes' && str(x, 'doubt').trim() === '').map((x) => str(x, 'id'));
export const doubtful = (data: EntryData): Item[] => itemsOf(data, 'passages').filter((x) => str(x, 'proposed') === 'yes' && str(x, 'doubt').trim() !== '');
