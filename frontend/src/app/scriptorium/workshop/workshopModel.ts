/**
 * THE WORKSHOP, COUNTED (2026-12-25, common goal package 7) — what the Scriptorium shows of the things still in the making, and
 * what the desk asks of me. Nothing here stores anything of its own; every list is read from the entries.
 *
 * <code>
 *   W toku        everything not finished (`library/finished.ts`): the next sermon first, then by the last change — running
 *                 series, books, the musical, single texts, drafts of a new version
 *   Zdecyduj      open points not answered (`questions` on text, delivery, node, project — `openPoints.ts`)
 *   Odsłuchaj     the same with a moment (`at`) in a recording
 *   Sprostowania  corrections of a transcript an import proposed (`proposed: "yes"` in a delivery's `corrections`)
 *   Kontekst      2026-12-26: context notes an import proposed (`kind: "context"`, `sermons/context.ts`) — no corrections, a list of their
 *                 own, sermon by sermon (`contextStops`, `settleNotes`)
 *   Additions     2026-12-26: the three lists also read what this collection ADDS to things of a wider circle (`library/additions.ts`): the
 *                 item shows the thing it belongs to, the answer is saved in the addition (`answerItem`, `settleItem`)
 *   Gotowe        the status that says finished; a draft with `revises` is written over its original, which keeps its id, its
 *                 name and its links (decision 10), and the draft goes
 *   Nowa wersja   a draft of its own with `revises: <id>` — the original stays on the shelf until „Gotowe"
 * </code>
 *
 * Pure — `scripts/app-workshop-check.mjs`.
 */

import { isFinished, isRevisionDraft, REVISES, REVISING_KINDS } from '../../library/finished';
import { ADDITION_KIND, additionData } from '../../library/additions';
import { ids, itemsOf, str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { isBlock } from '../sermons/blocks';
import { hasRecording, structuresOf, type SermonLook } from '../sermons/sermonModel';
import { secondsOf } from '../sermon';
import { openCorrectionsIn, openPointsIn } from '../openPoints';
import { bareItem } from '../sermons/proposals';

/** An entry as a store holds it — `updatedAt` when the store knows it. */
export type Stamped = LibEntry & { readonly updatedAt?: string };

/* -- W toku ------------------------------------------------------------------------------------------------------------------------ */

export type InProgressKind = 'next' | 'series' | 'book' | 'musical' | 'text' | 'draft';

export interface InProgress {
  readonly entry: LibEntry;
  readonly kind: InProgressKind;
  readonly title: string;
  /** The last change of the thing or anything in it (ISO), '' when unknown. */
  readonly lastAt: string;
}

const stamp = (e: LibEntry | undefined): string => (e as Stamped | undefined)?.updatedAt ?? '';
const later = (...at: readonly string[]): string => at.reduce((a, b) => (b > a ? b : a), '');

/**
 * Everything in the making, the next sermon first (the unfinished one with the nearest date from today on), then what I worked on
 * last. Blocks are tools, never "in the making"; an index is an entrance, always finished.
 */
export function inProgress(look: SermonLook, today: string): InProgress[] {
  const all = look.all() as readonly Stamped[];
  const delivered = new Set<string>();
  for (const e of all) if (e.kind === 'delivery') for (const id of ids(e.data, 'texts')) delivered.add(id);
  const done = (e: LibEntry): boolean => isFinished(e, look, delivered);
  const series = new Set(structuresOf(look).map((m) => m.project.id));
  /* what lies under a project: its texts (by `project` and by node) and its nodes — the project shows them */
  const under = new Map<string, string[]>();
  const add = (project: string, id: string): void => { const list = under.get(project); if (list === undefined) under.set(project, [id]); else list.push(id); };
  for (const e of all) {
    if (e.kind === 'text') for (const p of ids(e.data, 'project')) add(p, e.id);
    if (e.kind === 'node') { const p = ids(e.data, 'project')[0]; if (p !== undefined) { add(p, e.id); for (const t of ids(e.data, 'text')) add(p, t); } }
  }
  const out: InProgress[] = [];
  const held = new Set<string>();
  for (const e of all) {
    if (e.kind !== 'project' || str(e.data, 'projectType') === 'index' || done(e)) continue;
    const inside = under.get(e.id) ?? [];
    for (const id of inside) held.add(id);
    const kind: InProgressKind = isRevisionDraft(e) ? 'draft' : series.has(e.id) ? 'series' : str(e.data, 'projectType') === 'musical' ? 'musical' : 'book';
    out.push({ entry: e, kind, title: str(e.data, 'title'), lastAt: later(stamp(e), ...inside.map((id) => stamp(look.get(id)))) });
  }
  const texts = all.filter((e) => e.kind === 'text' && !isBlock(e) && !done(e) && !held.has(e.id));
  for (const e of texts) out.push({ entry: e, kind: isRevisionDraft(e) ? 'draft' : 'text', title: str(e.data, 'title'), lastAt: stamp(e) });
  /* the next sermon: dated today or later, the nearest first */
  const next = texts.filter((e) => !isRevisionDraft(e) && str(e.data, 'date') >= today && str(e.data, 'date') !== '')
    .sort((a, b) => str(a.data, 'date').localeCompare(str(b.data, 'date')))[0];
  const rest = out.filter((x) => x.entry.id !== next?.id).sort((a, b) => b.lastAt.localeCompare(a.lastAt) || a.title.localeCompare(b.title));
  return next === undefined ? rest : [{ entry: next, kind: 'next', title: str(next.data, 'title'), lastAt: stamp(next) }, ...rest];
}

/* -- The desk ---------------------------------------------------------------------------------------------------------------------- */

export interface DeskPoint {
  /** The thing it is about (of a point in an addition: the thing added to — or the addition itself, when that thing is not open here). */
  readonly entry: LibEntry;
  /** The addition that holds it. */
  readonly addition?: LibEntry;
  readonly id: string;
  readonly text: string;
  /** The moment in a recording, in seconds — `null` without one. */
  readonly at: number | null;
}

export interface DeskCorrection {
  readonly delivery: LibEntry;
  readonly addition?: LibEntry;
  readonly id: string;
  readonly was: string;
  readonly right: string;
  readonly quote: string;
  readonly at: number | null;
}

export interface DeskLists {
  /** Context notes, not among the corrections. */
  readonly context: readonly DeskCorrection[];
  readonly decide: readonly DeskPoint[];
  readonly listen: readonly DeskPoint[];
  readonly corrections: readonly DeskCorrection[];
}

export const DESK_LISTS = ['decide', 'listen', 'corrections', 'context'] as const;
export type DeskList = (typeof DESK_LISTS)[number];
/** The words of the address (`warsztat/<word>`). */
export const DESK_WORDS: Readonly<Record<DeskList, string>> = { decide: 'zdecyduj', listen: 'odsluchaj', corrections: 'sprostowania', context: 'kontekst' };
export const deskListOf = (word: string | undefined): DeskList | null => DESK_LISTS.find((l) => DESK_WORDS[l] === word) ?? null;

const order = (e: LibEntry): string => str(e.data, 'date') || stamp(e);

const itemsIn = (addition: EntryData): EntryData => (typeof addition.items === 'object' && addition.items !== null ? addition.items as EntryData : {});
/** The thing an entry of a list is about, and the addition that says it. */
const whose = (e: LibEntry, look: SermonLook): { readonly entry: LibEntry; readonly addition?: LibEntry } =>
  (e.kind === ADDITION_KIND ? { entry: look.get(str(e.data, 'of')) ?? e, addition: e } : { entry: e });

/** The lists of the desk, the newest thing first; drafts of a new version are left out (their original asks). */
export function deskLists(look: SermonLook): DeskLists {
  const all = look.all().filter((e) => !isRevisionDraft(e));
  const decide: DeskPoint[] = [];
  for (const e of all) {
    for (const p of openPointsIn(e.kind, e.data)) {
      const at = str(p, 'at').trim();
      decide.push({ ...whose(e, look), id: str(p, 'id'), text: str(p, 'text').trim(), at: at === '' ? null : secondsOf(at) });
    }
  }
  const corrections: DeskCorrection[] = [];
  const context: DeskCorrection[] = [];
  for (const d of all) {
    const waiting = openCorrectionsIn(d.kind, d.data);
    if (waiting.corrections.length + waiting.context.length === 0) continue;
    const { entry: delivery, ...by } = whose(d, look);
    for (const c of [...waiting.corrections, ...waiting.context]) {
      const at = str(c, 'at').trim();
      (waiting.context.includes(c) ? context : corrections).push({ delivery, ...by, id: str(c, 'id'), was: str(c, 'was'), right: str(c, 'right'), quote: str(c, 'quote'), at: at === '' ? null : secondsOf(at) });
    }
  }
  decide.sort((a, b) => order(b.entry).localeCompare(order(a.entry)));
  for (const list of [corrections, context]) list.sort((a, b) => order(b.delivery).localeCompare(order(a.delivery)));
  return { decide, listen: decide.filter((p) => p.at !== null), corrections, context };
}

/** The patch that answers a point (an empty answer: done without words). */
export function answerPatch(data: EntryData, pointId: string, answer: string): EntryData {
  return {
    questions: itemsOf(data, 'questions').map((p) => (str(p, 'id') !== pointId ? p : answer.trim() === '' ? { ...p, done: 'yes' } : { ...p, answer: answer.trim(), done: 'yes' }))
  };
}

/** The patch that takes a proposed correction (`proposed` goes) or refuses it (the item goes). */
export function correctionPatch(data: EntryData, id: string, take: boolean): EntryData {
  const list = itemsOf(data, 'corrections');
  return {
    corrections: take
      ? list.map((c) => { if (str(c, 'id') !== id) return c; const { proposed: _p, ...rest } = c; return rest; })
      : list.filter((c) => str(c, 'id') !== id)
  };
}

/* -- An answer that lies in an addition (2026-12-26) ----------------------------------------------------------------------------------- */

/** The addition with one of its lists changed; `null`: nothing is left of it. */
function withList(addition: EntryData, list: string, items: readonly unknown[]): EntryData | null {
  const { of: _of, items: _items, fields, fill, note, ...rest } = addition;
  const next = additionData(str(addition, 'of'), {
    fields: fields as Record<string, unknown> | undefined, fill: fill as Record<string, unknown> | undefined, note: typeof note === 'string' ? note : undefined,
    items: { ...itemsIn(addition), [list]: [...items] } as Record<string, unknown[]>
  } as Parameters<typeof additionData>[1]);
  return Object.keys(next).length === 1 ? null : { ...rest, ...next };
}

/** The addition after its point is answered. */
export const answerAdded = (addition: EntryData, pointId: string, answer: string): EntryData =>
  withList(addition, 'questions', itemsOf(answerPatch(itemsIn(addition), pointId, answer), 'questions')) ?? addition;

export interface SettledCorrection {
  /** The addition afterwards; `null`: it is empty and goes. */
  readonly addition: EntryData | null;
  /** The delivery of the wider circle afterwards — only for a correction that may be shown there. */
  readonly delivery: EntryData | null;
}

/**
 * A correction that lies in an addition: refused, it goes; taken for this circle, it stays there without its mark; let out, it leaves the
 * addition and stands in the delivery of the wider circle, taken. Nothing else of the wider delivery changes.
 */
export function settleAdded(addition: EntryData, id: string, how: 'refuse' | 'here' | 'out', delivery?: EntryData): SettledCorrection {
  if (how !== 'out' || delivery === undefined) return { addition: withList(addition, 'corrections', itemsOf(correctionPatch(itemsIn(addition), id, how !== 'refuse'), 'corrections')), delivery: null };
  const list = itemsOf(itemsIn(addition), 'corrections');
  const one = list.find((c) => str(c, 'id') === id);
  if (one === undefined) return { addition, delivery: null };
  const { proposed: _p, ...said } = one;
  const there = itemsOf(delivery, 'corrections');
  const twin = there.find((c) => bareItem(c) === bareItem(said));
  let free = str(said, 'id') || 'c1';
  for (let n = 1; there.some((c) => str(c, 'id') === free); n += 1) free = `c${n}`;
  return {
    addition: withList(addition, 'corrections', list.filter((c) => c !== one)),
    delivery: { ...delivery, corrections: twin === undefined ? [...there, { ...said, id: free }] : there.map((c) => { if (c !== twin) return c; const { proposed: _q, ...rest } = c; return rest; }) }
  };
}

/* -- Context notes, sermon by sermon (2026-12-26) ---------------------------------------------------------------------------------------- */

export interface ContextStop {
  /** The text (or the delivery, when its text is not open here): the word of the address. */
  readonly id: string;
  /** What it is called by: the text, else the delivery. */
  readonly entry: LibEntry;
  /** In the order they are heard. */
  readonly notes: readonly DeskCorrection[];
}

/** The context notes grouped by their sermon, the newest sermon first. */
export function contextStops(notes: readonly DeskCorrection[], look: SermonLook): ContextStop[] {
  const by = new Map<string, DeskCorrection[]>();
  for (const n of notes) { const id = ids(n.delivery.data, 'texts')[0] ?? n.delivery.id; by.set(id, [...(by.get(id) ?? []), n]); }
  return [...by].map(([id, list]) => ({
    id, entry: look.get(id) ?? list[0]!.delivery,
    notes: [...list].sort((a, b) => order(a.delivery).localeCompare(order(b.delivery)) || a.delivery.id.localeCompare(b.delivery.id) || (a.at ?? 0) - (b.at ?? 0))
  }));
}

export const noteKey = (n: DeskCorrection): string => `${n.addition?.id ?? n.delivery.id}:${n.id}`;

export interface NoteWords { readonly was: string; readonly right: string; /** Not wanted at all: it goes. */ readonly refuse?: boolean }

/**
 * ONE SERMON'S NOTES ACCEPTED AT ONCE, with the words as I left them: what every touched entry holds afterwards (`null`: an addition that is
 * empty and goes). `out`: may this delivery take them (everyone may see them)? `read`: the data as it is now.
 */
export function settleNotes(notes: readonly DeskCorrection[], words: ReadonlyMap<string, NoteWords>, out: (deliveryId: string) => boolean, read: (id: string) => EntryData | undefined): Map<string, EntryData | null> {
  const after = new Map<string, EntryData | null>();
  const now = (id: string): EntryData | undefined => (after.has(id) ? after.get(id) ?? undefined : read(id));
  for (const n of notes) {
    const said = words.get(noteKey(n)) ?? { was: n.was, right: n.right };
    const reworded = (list: readonly Record<string, unknown>[]) => list.map((c) => (str(c, 'id') === n.id && str(c, 'kind') === 'context' ? { ...c, was: said.was.trim(), right: said.right.trim() } : c));
    if (n.addition === undefined) {
      const data = now(n.delivery.id);
      if (data === undefined) continue;
      const next = { ...data, corrections: reworded(itemsOf(data, 'corrections')) };
      after.set(n.delivery.id, { ...next, ...correctionPatch(next, n.id, said.refuse !== true) });
      continue;
    }
    const data = now(n.addition.id);
    if (data === undefined) continue;
    const there = said.refuse !== true && out(n.delivery.id) ? now(n.delivery.id) : undefined;
    const next = settleAdded({ ...data, items: { ...itemsIn(data), corrections: reworded(itemsOf(itemsIn(data), 'corrections')) } }, n.id, said.refuse === true ? 'refuse' : there === undefined ? 'here' : 'out', there);
    after.set(n.addition.id, next.addition);
    if (next.delivery !== null) after.set(n.delivery.id, next.delivery);
  }
  return after;
}

/** The text a delivery or a point belongs to, and the delivery whose recording holds its moment. */
export function placeOf(entry: LibEntry, look: SermonLook): { readonly text: string | null; readonly delivery: string | null } {
  if (entry.kind === 'delivery') return { text: ids(entry.data, 'texts')[0] ?? null, delivery: entry.id };
  if (entry.kind === 'text') {
    const newest = (look.backlinks?.(entry.id) ?? []).filter((d) => d.kind === 'delivery' && hasRecording(d))
      .sort((a, b) => str(b.data, 'date').localeCompare(str(a.data, 'date')))[0];
    return { text: entry.id, delivery: newest?.id ?? null };
  }
  return { text: null, delivery: null };
}

/* -- Gotowe and Nowa wersja ----------------------------------------------------------------------------------------------------------- */

/** The status that says finished, per kind. */
export const DONE_STATUS: Readonly<Record<string, string>> = { text: 'final', project: 'done', node: 'done', work: 'final' };

export const mayFinish = (e: LibEntry): boolean => DONE_STATUS[e.kind] !== undefined && !(e.kind === 'project' && str(e.data, 'projectType') === 'index');
/** May a new version be made of it? Only of something finished, never of a draft. */
export const mayRevise = (e: LibEntry, look: SermonLook): boolean => REVISING_KINDS.has(e.kind) && !isRevisionDraft(e) && isFinished(e, look);

export interface Input { readonly id?: string; readonly kind: string; readonly key?: string; readonly data: EntryData }

export interface FinishPlan {
  /** Saved in the store of the original (or of the entry itself). */
  readonly save: readonly Input[];
  /** The id the result keeps — the original's for a draft. */
  readonly id: string;
  /** The draft that goes (in its own store), `null` for a plain „Gotowe". */
  readonly drop: string | null;
}

/**
 * „Gotowe": the status set; a draft is written over its original (its data without `revises`, the original's id and key), and
 * whatever named the draft (a delivery's `texts`, a node's `text`) names the original. `original`: the entry `revises` names, from
 * whichever store holds it.
 */
export function finishPlan(entry: LibEntry, original: LibEntry | undefined, look: SermonLook): FinishPlan | null {
  if (!mayFinish(entry)) return null;
  const status = DONE_STATUS[entry.kind]!;
  if (!isRevisionDraft(entry)) return { save: [{ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: { ...entry.data, status } }], id: entry.id, drop: null };
  if (original === undefined || original.kind !== entry.kind) return null;
  const { [REVISES]: _r, ...data } = entry.data;
  const save: Input[] = [{ id: original.id, kind: original.kind, ...(original.key === undefined ? {} : { key: original.key }), data: { ...data, status } }];
  for (const e of look.all()) {
    const field = e.kind === 'delivery' ? 'texts' : e.kind === 'node' ? 'text' : null;
    if (field === null || !ids(e.data, field).includes(entry.id)) continue;
    const next = [...new Set(ids(e.data, field).map((id) => (id === entry.id ? original.id : id)))];
    save.push({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: { ...e.data, [field]: field === 'text' ? next[0] ?? '' : next } });
  }
  return { save, id: original.id, drop: entry.id };
}

/** The draft of a new version: the same words, no key of its own (an import gives it one), `revises` the original. */
export function newVersionInput(original: LibEntry): Input {
  const data: EntryData = { ...original.data, [REVISES]: original.id };
  if (original.kind === 'text') data.status = 'revision';
  else if (original.kind === 'project') data.status = 'editing';
  return { kind: original.kind, data };
}

/** A draft of this original that already exists — opened again instead of a second one. */
export const draftOf = (originalId: string, all: readonly LibEntry[]): LibEntry | undefined =>
  all.find((e) => isRevisionDraft(e) && str(e.data, REVISES) === originalId);
