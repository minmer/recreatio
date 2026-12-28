/**
 * AN ANSWER OF THE CHECK VIEW AS ONE SAVE (2026-12-28) — which entries are written in which collection: the sermon and its deliveries, the
 * additions of narrower circles beside them, and the base with its cards and boards. Pure; `SermonCheck.tsx` sends it (`saveTogether`) and
 * keeps the way back (`undoOf`).
 */

import { additionData } from '../../../../library/additions';
import { itemsOf, str, type EntryData, type LibEntry } from '../../../../library/libraryKinds';
import type { Entry, SaveInput } from '../../../../library/libraryStore';
import { overlay, proposedState } from '../../../../cogita/boards/proposal';
import { settle, type BoardAnswer } from '../../../../cogita/boards/settle';
import type { BoardWorld } from '../../../../cogita/boards/boardWorld';
import { answerHeard, type HeardAnswer } from '../misheard';
import { issuesOfText, type PassageMoves, type SaidPassage } from '../passages';
import type { SaidAll, SaidSermon } from '../said';
import { askAgain, ordinary, pieceKey, settlePieces, type PieceAnswer, type PieceList } from '../settlePieces';
import { additionsOf, type CheckStore, type SermonCheck, type Sheet } from './checkModel';

/** A collection whose entries can be written: a `LibraryStore` is one. */
export interface WriteStore extends CheckStore { all(): readonly Entry[] }
export interface Written<S extends WriteStore = WriteStore> { readonly store: S; readonly save: readonly SaveInput[]; readonly remove: readonly string[] }

const withData = (e: LibEntry, data: EntryData): SaveInput => ({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data });

/** One list of writes per collection. */
export function together<S extends WriteStore>(parts: readonly Written<S>[]): Written<S>[] {
  const by = new Map<S, { save: SaveInput[]; remove: string[] }>();
  for (const p of parts) { const had = by.get(p.store); if (had === undefined) by.set(p.store, { save: [...p.save], remove: [...p.remove] }); else { had.save.push(...p.save); had.remove.push(...p.remove); } }
  return [...by].filter(([, x]) => x.save.length + x.remove.length > 0).map(([store, x]) => ({ store, ...x }));
}

/** The answers to pieces of one entry, wherever they lie. */
export function pieceWrites<S extends WriteStore>(entry: LibEntry, stores: readonly S[], answers: ReadonlyMap<string, PieceAnswer>): Written<S>[] {
  const home = stores.find((s) => s.own(entry.id) !== undefined);
  const live = home?.own(entry.id);
  if (home === undefined || live === undefined || answers.size === 0) return [];
  const out: Written<S>[] = [];
  let data = live.data;
  const asked = new Map(answers);
  for (const more of additionsOf(entry.id, stores)) {
    const here = new Map([...asked].filter(([key]) => { const [list = '', ...id] = key.split(':'); return itemsOf((more.entry.data.items ?? {}) as EntryData, list).some((x) => str(x, 'id') === id.join(':')); }));
    if (here.size === 0) continue;
    for (const key of here.keys()) asked.delete(key);
    const done = settlePieces(data, more.entry.data, here);
    data = { ...data, ...done.entry };
    if (done.addition === null) out.push({ store: more.store, save: [], remove: [more.entry.id] });
    else if (done.addition !== undefined) out.push({ store: more.store, save: [withData(more.entry, done.addition)], remove: [] });
  }
  if (asked.size > 0) data = { ...data, ...settlePieces(data, null, asked).entry };
  return data === live.data ? out : [{ store: home, save: [withData(live, data)], remove: [] }, ...out];
}

/** The answers to entries of a base; each base has its own proposals. */
export function baseWrites<S extends WriteStore>(bases: readonly S[], answers: ReadonlyMap<string, BoardAnswer>): Written<S>[] {
  if (answers.size === 0) return [];
  return bases.flatMap((store) => {
    const waiting = overlay(store.all()).pending;
    const here = new Map([...answers].filter(([id]) => waiting.has(id)));
    return here.size === 0 ? [] : [{ store, ...settle(store.all(), here) }];
  });
}

/** A misheard place: the point is answered where it lies, the word is changed where the transcript lies. `null`: it is no longer asked. */
export function heardWrites<S extends WriteStore>(sheet: Sheet, stores: readonly S[], id: string, answer: HeardAnswer): { readonly writes: Written<S>[]; readonly placed: boolean } | null {
  const home = stores.find((s) => s.own(sheet.entry.id) !== undefined);
  const live = home?.own(sheet.entry.id);
  if (home === undefined || live === undefined) return null;
  const { patch, placed } = answerHeard(sheet.data, id, answer);
  const done = itemsOf(patch, 'questions').find((q) => str(q, 'id') === id);
  if (done === undefined) return null;
  const take = (list: Record<string, unknown>[]): Record<string, unknown>[] => list.map((q) => (str(q, 'id') === id && str(q, 'heard') !== '' ? done : q));
  const words = patch.transcript;
  const here: Record<string, unknown> = {};
  if (itemsOf(live.data, 'questions').some((q) => str(q, 'id') === id)) here.questions = take(itemsOf(live.data, 'questions'));
  if (words !== undefined && str(live.data, 'transcript') !== '') here.transcript = words;
  const writes: Written<S>[] = Object.keys(here).length === 0 ? [] : [{ store: home, save: [withData(live, { ...live.data, ...here })], remove: [] }];
  for (const more of additionsOf(live.id, stores)) {
    const items = (more.entry.data.items ?? {}) as EntryData;
    const fields = (more.entry.data.fields ?? {}) as EntryData;
    const asks = itemsOf(items, 'questions').some((q) => str(q, 'id') === id && str(q, 'heard') !== '');
    const says = words !== undefined && here.transcript === undefined && str(fields, 'transcript') !== '';
    if (!asks && !says) continue;
    const { of: _of, items: _i, fields: _f, ...rest } = more.entry.data;
    const next = additionData(live.id, { fields: says ? { ...fields, transcript: words } : fields, items: (asks ? { ...items, questions: take(itemsOf(items, 'questions')) } : items) as Record<string, unknown[]> });
    writes.push({ store: more.store, save: [withData(more.entry, { ...rest, ...next, of: more.entry.data.of })], remove: [] });
  }
  return { writes, placed };
}

/* -- What a yes means in each step ------------------------------------------------------------------------------------------------------- */

const yes = <T extends string>(ids: Iterable<T>, change?: PieceAnswer['change']): Map<string, PieceAnswer> => new Map([...ids].map((id) => [id, change === undefined ? { yes: true } : { yes: true, change }]));
const keys = (sheet: Sheet, list: PieceList): string[] => ordinary(sheet.data, list).map((id) => pieceKey(list, id));

/** "Fits" for the subjects. */
export const subjectsFit = <S extends WriteStore>(c: SermonCheck, text: Sheet, writings: readonly S[], bases: readonly S[]): Written<S>[] =>
  together([...pieceWrites(text.entry, writings, yes(keys(text, 'issues'))), ...baseWrites(bases, yes([...c.issues.map((i) => i.issue), ...c.moreIssues]))]);

/** "Fits" for the board: its form, the labels, the cards that a passage carries, and all passages nobody was unsure of. */
export const boardFits = <S extends WriteStore>(c: SermonCheck, text: Sheet, deliveries: readonly Sheet[], writings: readonly S[], bases: readonly S[]): Written<S>[] =>
  together([...pieceWrites(text.entry, writings, yes(keys(text, 'boards'))), ...deliveries.flatMap((d) => pieceWrites(d.entry, writings, yes(keys(d, 'passages')))), ...baseWrites(bases, yes([...c.news.boards, ...c.news.cards]))]);

/** The cards and questions a passage names, as far as they still wait: whoever says that he said it there says that they are his. */
export function namedBy(p: Pick<SaidPassage, 'on' | 'issues'>, world: BoardWorld | null, moves: PassageMoves | null, dataOf: (id: string) => EntryData | undefined): string[] {
  const out = new Set<string>();
  const add = (id: string | undefined): void => { if (id !== undefined && proposedState(dataOf(id)) !== null && world?.card(id)?.gap !== true) out.add(id); };
  for (const i of p.issues) add(moves?.id(i.issue) ?? i.issue);
  for (const o of p.on) {
    const at = moves?.item(o.board, o.item) ?? o;
    const [first = '', inner] = at.item.split('/');
    const x = world?.board(at.board)?.items.find((i) => i.id === first);
    if (inner === undefined) { add(x?.card); continue; }
    const child = x?.board === undefined ? undefined : world?.board(x.board);
    add(child?.items.find((i) => i.id === (x?.inside?.items.find((n) => n.id === inner)?.of ?? inner))?.card);
  }
  return [...out];
}
export function passageWrites<S extends WriteStore>(sheet: Sheet, id: string, answer: PieceAnswer, named: readonly string[], writings: readonly S[], bases: readonly S[]): Written<S>[] {
  return together([...pieceWrites(sheet.entry, writings, new Map([[pieceKey('passages', id), answer]])), ...(answer.yes ? baseWrites(bases, yes(named)) : [])]);
}

/** Which questions a text is about, chosen by hand: the author's own words, nothing of it waits. `words`: other names for questions that waited. */
export function subjectsWrites<S extends WriteStore>(text: Sheet, to: readonly { readonly issue: string; readonly role: 'main' | 'side' }[], writings: readonly S[], bases: readonly S[], words: ReadonlyMap<string, EntryData> = new Map()): Written<S>[] {
  const home = writings.find((s) => s.own(text.entry.id) !== undefined);
  const live = home?.own(text.entry.id);
  if (home === undefined || live === undefined) return [];
  /* first everything that waits is answered, then the list is what was chosen */
  const wanted = new Set(to.map((x) => x.issue));
  const seen = itemsOf(text.data, 'issues');
  const issueOf = (raw: Record<string, unknown>): string => issuesOfText({ issues: [raw] })[0]?.issue ?? '';
  const settled = pieceWrites(text.entry, writings, new Map(seen.filter((x) => str(x, 'proposed') === 'yes').map((x) => [pieceKey('issues', str(x, 'id')), { yes: wanted.has(issueOf(x)) }])));
  const at = settled.find((w) => w.store === home && w.save.some((x) => x.id === live.id));
  const data = at?.save.find((x) => x.id === live.id)?.data ?? live.data;
  const had = new Map(itemsOf(data, 'issues').map((x) => [issueOf(x), x]));
  const taken = new Set(itemsOf(data, 'issues').map((x) => str(x, 'id')));
  const next = to.map((x) => {
    const was = had.get(x.issue);
    if (was !== undefined) return { ...was, issue: x.issue, role: x.role };
    let n = 1;
    while (taken.has(`i${n}`)) n += 1;
    taken.add(`i${n}`);
    return { id: `i${n}`, issue: x.issue, role: x.role };
  });
  const row = withData(live, { ...data, issues: next });
  const others = settled.map((w) => (w === at ? { ...w, save: w.save.filter((x) => x.id !== live.id) } : w));
  return together([{ store: home, save: [row], remove: [] }, ...others, ...baseWrites(bases, new Map(to.map((x) => { const own = words.get(x.issue); return [x.issue, own === undefined ? { yes: true } : { yes: true, words: own }]; })))]);
}

/* -- The way back ------------------------------------------------------------------------------------------------------------------------ */

/** What puts everything back as it was before `writes`, worked out before they are sent. */
export function undoOf<S extends WriteStore>(writes: readonly Written<S>[]): Written<S>[] {
  return writes.map((w) => {
    const save: SaveInput[] = [];
    const remove: string[] = [];
    for (const id of [...w.save.flatMap((x) => (x.id === undefined ? [] : [x.id])), ...w.remove]) { const was = w.store.own(id); if (was === undefined) remove.push(id); else save.push(withData(was, was.data)); }
    return { store: w.store, save, remove };
  });
}

/* -- After two became one, or one became two ----------------------------------------------------------------------------------------------- */

export interface Pointing { readonly delivery: string; readonly passages: readonly SaidPassage[] }
/** The passages that point at one of these cards or boards themselves (not at something below them). */
export function pointingAt(said: SaidAll | null, ids: readonly string[], world: BoardWorld): (Pointing & { readonly of: SaidSermon })[] {
  const wanted = new Set(ids);
  const hits = (p: SaidPassage): boolean => p.on.some((o) => {
    if (wanted.has(o.board)) return true;
    const [first = '', inner] = o.item.split('/');
    const x = world.board(o.board)?.items.find((i) => i.id === first);
    if (inner === undefined) return (x?.card !== undefined && wanted.has(x.card)) || (x?.board !== undefined && wanted.has(x.board));
    const child = x?.board === undefined ? undefined : world.board(x.board);
    const at = child?.items.find((i) => i.id === (x?.inside?.items.find((n) => n.id === inner)?.of ?? inner));
    return at?.card !== undefined && wanted.has(at.card);
  });
  return (said?.sermons ?? []).flatMap((of) => { const passages = of.passages.filter(hits); return passages.length === 0 ? [] : [{ of, delivery: of.id, passages }]; });
}

/** Those passages are asked again, wherever they lie, and no others. */
export function askAgainWrites<S extends WriteStore>(writings: readonly S[], list: readonly Pointing[], why: string): Written<S>[] {
  return together(list.flatMap((x) => {
    const home = writings.find((s) => s.own(x.delivery) !== undefined);
    const live = home?.own(x.delivery);
    if (home === undefined || live === undefined) return [];
    const wanted = new Set(x.passages.map((p) => p.id));
    const out: Written<S>[] = [];
    for (const more of additionsOf(live.id, writings)) {
      const items = (more.entry.data.items ?? {}) as Record<string, unknown[]>;
      const next = askAgain(items as EntryData, wanted, why);
      if (next === null) continue;
      for (const p of itemsOf(items as EntryData, 'passages')) wanted.delete(str(p, 'id'));
      out.push({ store: more.store, save: [withData(more.entry, { ...more.entry.data, items: next })], remove: [] });
    }
    const own = wanted.size === 0 ? null : askAgain(live.data, wanted, why);
    if (own !== null) out.push({ store: home, save: [withData(live, own)], remove: [] });
    return out;
  }));
}
