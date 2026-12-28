/**
 * THE ONE REVIEW QUEUE, COUNTED (2026-12-23) — everything that still needs the author's eye, structure by structure, sermon by
 * sermon. Built on the C56 marks (`proposals.ts`: `aiUnchecked`/`aiFields` on an entry, `proposed: "yes"` on a list item);
 * nothing here stores anything of its own.
 *
 * <code>
 *   proposal   a field or list item an import changed and nobody checked (text, delivery, node, structure)
 *   coverage   a delivery with recording or transcript but no marks which plan points were said
 *   note       an open note "to improve" (the board's layer), not proposed
 *   heard, card   2026-12-28 — the check of a sermon with boards (`passages/check/`)
 * </code>
 *
 * A stop is one place to look at: a structure (its own and its nodes' proposals) or a sermon (the text and all its deliveries).
 */

import { itemsOf, str, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import type { WorkModel } from '../../work/workModel';
import { notesOf, type ImproveNote } from '../boardData';
import { isContextItem } from '../context';
import { misheardIn } from '../passages/misheard';
import { PIECE_LISTS } from '../passages/settlePieces';
import { uncheckedOf } from '../proposals';
import type { Sermon, SermonLook } from '../sermonModel';
import { lacksCoverage, structureTree, treeRows } from '../home/homeModel';

/** 2026-12-28 — `heard`: a word that was probably misheard; `card`: a card on its boards that nobody said (`passages/check/`). */
export type TaskKind = 'field' | 'item' | 'coverage' | 'note' | 'heard' | 'card';

export interface ReviewTask {
  readonly kind: TaskKind;
  /** The entry the task is on (text, delivery, node, project). */
  readonly entry: LibEntry;
  readonly field?: string;
  readonly list?: string;
  readonly item?: string;
  readonly note?: ImproveNote;
}

export interface ReviewStop {
  /** A text id (a sermon) or a project id (the structure itself). */
  readonly id: string;
  readonly sermon: Sermon | null;
  readonly structure: WorkModel | null;
  readonly tasks: readonly ReviewTask[];
}

export interface ReviewGroup {
  /** `null`: sermons in no structure. */
  readonly structure: WorkModel | null;
  readonly stops: readonly ReviewStop[];
  readonly left: number;
}

const proposalTasks = (entry: LibEntry): ReviewTask[] => {
  const u = uncheckedOf(entry.kind, entry.data);
  return [...u.fields.map((field): ReviewTask => ({ kind: 'field', entry, field })), ...u.items.map((i): ReviewTask => ({ kind: 'item', entry, list: i.list, item: i.id }))];
};

/** What one sermon still needs: proposals on the text and every delivery, deliveries without coverage, open notes. */
export function sermonTasks(s: Sermon, look: SermonLook, cards = 0): ReviewTask[] {
  const text = look.get(s.id) ?? s.text;
  const deliveries = s.deliveries.map((d) => look.get(d.id) ?? d);
  return [
    ...proposalTasks(text),
    ...deliveries.flatMap(proposalTasks),
    ...deliveries.flatMap((entry) => misheardIn(entry.data).map((m): ReviewTask => ({ kind: 'heard', entry, item: m.id }))),
    ...Array.from({ length: cards }, (): ReviewTask => ({ kind: 'card', entry: text })),
    ...deliveries.filter((d) => lacksCoverage(text, d)).map((entry): ReviewTask => ({ kind: 'coverage', entry })),
    ...notesOf(text.data).filter((n) => n.state === 'open' && !n.proposed).map((note): ReviewTask => ({ kind: 'note', entry: text, note }))
  ];
}

/** Whether a task belongs to the check view of a sermon (`passages/check/SermonCheck.tsx`), not to the list. */
export const inCheck = (task: ReviewTask): boolean => task.kind === 'heard' || task.kind === 'card'
  || (task.kind === 'item' && ((PIECE_LISTS as readonly string[]).includes(task.list ?? '') || (task.list === 'corrections' && itemsOf(task.entry.data, 'corrections').some((c) => str(c, 'id') === task.item && isContextItem(c)))));

/** The queue: each structure (its own proposals, then its sermons in reading order), then the single sermons, newest first. */
export function reviewQueue(sermons: readonly Sermon[], structures: readonly WorkModel[], look: SermonLook, cards: ReadonlyMap<string, number> = new Map()): ReviewGroup[] {
  const byId = new Map(sermons.map((s) => [s.id, s]));
  const placed = new Set<string>();
  const groups: ReviewGroup[] = [];
  for (const model of structures) {
    const project = look.get(model.project.id) ?? model.project;
    const own = [...proposalTasks(project), ...[...model.nodes.values()].flatMap((n) => { const e = look.get(n.id); return e === undefined ? [] : proposalTasks(e); })];
    const stops: ReviewStop[] = own.length === 0 ? [] : [{ id: project.id, sermon: null, structure: model, tasks: own }];
    for (const row of treeRows(structureTree(model, look, byId))) {
      if (row.sermon === null || placed.has(row.sermon.id)) continue;
      placed.add(row.sermon.id);
      const tasks = sermonTasks(row.sermon, look, cards.get(row.sermon.id));
      if (tasks.length > 0) stops.push({ id: row.sermon.id, sermon: row.sermon, structure: model, tasks });
    }
    if (stops.length > 0) groups.push({ structure: model, stops, left: stops.reduce((n, x) => n + x.tasks.length, 0) });
  }
  const loose: ReviewStop[] = sermons.filter((s) => !placed.has(s.id)).flatMap((s) => { const tasks = sermonTasks(s, look, cards.get(s.id)); return tasks.length === 0 ? [] : [{ id: s.id, sermon: s, structure: null, tasks }]; });
  if (loose.length > 0) groups.push({ structure: null, stops: loose, left: loose.reduce((n, x) => n + x.tasks.length, 0) });
  return groups;
}

export const stopsOf = (groups: readonly ReviewGroup[]): ReviewStop[] => groups.flatMap((g) => g.stops);
export const tasksLeft = (groups: readonly ReviewGroup[]): number => groups.reduce((n, g) => n + g.left, 0);

/** Where the queue starts for an address: that stop, the first stop of that structure, the stop of a delivery's sermon, else the first. */
export function stopIndex(stops: readonly ReviewStop[], at: string): number {
  if (at === '') return 0;
  const direct = stops.findIndex((s) => s.id === at);
  if (direct >= 0) return direct;
  const inStructure = stops.findIndex((s) => s.structure?.project.id === at);
  if (inStructure >= 0) return inStructure;
  const byDelivery = stops.findIndex((s) => s.sermon?.deliveries.some((d) => d.id === at) ?? false);
  return byDelivery >= 0 ? byDelivery : 0;
}

/** The value a proposal stands for, short enough for one line or a small box. */
export function proposedValue(task: ReviewTask): string {
  const d: EntryData = task.entry.data;
  if (task.kind === 'field' && task.field !== undefined) {
    const v = d[task.field];
    if (typeof v === 'string') return v;
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v.join(', ');
    return v === undefined ? '' : JSON.stringify(v).slice(0, 600);
  }
  if (task.kind === 'item' && task.list !== undefined) {
    const item = itemsOf(d, task.list).find((x) => str(x, 'id') === task.item) ?? {};
    const parts = ['at', 'quote', 'was', 'right', 'label', 'url', 'kind', 'relation', 'role', 'text', 'sentence', 'note'].map((k) => str(item, k).trim()).filter((x) => x !== '');
    return parts.join(' · ').slice(0, 600);
  }
  return '';
}
