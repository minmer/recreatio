/**
 * WHAT IS STILL TO DO ON A SERMON, AT ITS PLACE (2026-12-26, order „Before the archive comes in", gap 3) — notes to improve, open points
 * and corrections of the text and its deliveries, and those a narrower circle adds (`library/additions.ts`), each with the circle it lies in.
 *
 * <code>
 *   a note         at its plan point (the panel of the point, the board), else at its moment in the transcript
 *   an open point  at its moment in the transcript and in the panel of the point being spoken then; without a moment: in „Still open"
 *   a correction   in the transcript and at its delivery
 *   a context note the same places as a correction, and at the plan point spoken then; never counted as one (`../context.ts`)
 *   groups         „Still open", per circle — the numbers of that circle's desk for this sermon (`workshopModel.deskLists`)
 * </code>
 *
 * Only for display: nothing of it is ever saved into the entry it is shown at. Pure — `scripts/app-set-import-check.mjs`.
 */

import type { Combined } from '../../../library/additions';
import { str, type LibEntry } from '../../../library/libraryKinds';
import { openPointsIn } from '../../openPoints';
import { secondsOf } from '../../sermon';
import { notesOf, type ImproveNote } from '../boardData';
import { isContext } from '../context';
import { correctionsOf, hasRecording, type Correction } from '../sermonModel';

export interface PagePoint {
  readonly id: string;
  readonly text: string;
  readonly at: number | null;
  /** The delivery whose recording holds the moment. */
  readonly delivery: string | null;
}

/** Something to do, and the collection it lies in (lower case). */
export interface WorkMark<W> { readonly what: W; readonly from: string }

export interface PageWork {
  /** Open notes to improve. */
  readonly notes: readonly WorkMark<ImproveNote>[];
  readonly points: readonly WorkMark<PagePoint>[];
  readonly corrections: ReadonlyMap<string, readonly WorkMark<Correction>[]>;
  readonly groups: readonly { readonly from: string; readonly points: readonly PagePoint[]; readonly check: number; /** Context notes not accepted yet — no corrections. */ readonly context: number }[];
}

/** The delivery whose recording a moment of the text means: the newest with one (as on the desk, `placeOf`). */
const newestSaid = (deliveries: readonly LibEntry[]): string | null =>
  [...deliveries].filter(hasRecording).sort((a, b) => str(b.data, 'date').localeCompare(str(a.data, 'date')))[0]?.id ?? null;

/**
 * `home`: the collection of the text; `mine`: whether its own notes and points are shown (its author reads); `added`: what the readable
 * narrower circles add, by the id of the thing.
 */
export function pageWork(text: LibEntry, deliveries: readonly LibEntry[], home: string, mine: boolean, added: ReadonlyMap<string, Combined>): PageWork {
  const own = home.toLowerCase();
  const notes: WorkMark<ImproveNote>[] = mine ? notesOf(text.data).map((what) => ({ what, from: own })) : [];
  const points: WorkMark<PagePoint>[] = [];
  const corrections = new Map<string, WorkMark<Correction>[]>();
  const main = newestSaid(deliveries);
  const pointsAt = (kind: string, data: LibEntry['data'], delivery: string | null, from: string): void => {
    for (const p of openPointsIn(kind, data)) {
      const at = str(p, 'at').trim();
      points.push({ what: { id: str(p, 'id'), text: str(p, 'text').trim(), at: at === '' ? null : secondsOf(at), delivery }, from });
    }
  };
  if (mine) pointsAt('text', text.data, main, own);
  for (const d of deliveries) {
    if (mine) pointsAt('delivery', d.data, d.id, own);
    corrections.set(d.id, correctionsOf(d.data).map((what) => ({ what, from: own })));
  }
  for (const thing of [text, ...deliveries]) {
    const more = added.get(thing.id);
    if (more === undefined) continue;
    for (const from of [...new Set(more.items.map((i) => i.from))]) {
      const list = (key: string) => more.items.filter((i) => i.key === key && i.from === from).map((i) => i.item);
      if (thing.kind === 'text') notes.push(...notesOf({ improve: list('improve') }).map((what) => ({ what, from })));
      pointsAt(thing.kind, { questions: list('questions') }, thing.kind === 'text' ? main : thing.id, from);
      if (thing.kind === 'delivery') corrections.set(thing.id, [...(corrections.get(thing.id) ?? []), ...correctionsOf({ corrections: list('corrections') }).map((what) => ({ what, from }))]);
    }
  }
  const circles = [...new Set([own, ...points.map((p) => p.from), ...[...corrections.values()].flat().map((c) => c.from)])];
  const groups = circles.map((from) => {
    const waiting = from === own && !mine ? [] : [...corrections.values()].flat().filter((c) => c.from === from && c.what.proposed);
    const context = waiting.filter((c) => isContext(c.what)).length;
    return { from, points: points.filter((p) => p.from === from).map((p) => p.what), check: waiting.length - context, context };
  }).filter((g) => g.points.length + g.check + g.context > 0);
  return { notes: notes.filter((n) => n.what.state === 'open'), points, corrections, groups };
}

/** The text with the notes of every circle, for the board to draw — never to save. */
export function withNotes(text: LibEntry, notes: readonly WorkMark<ImproveNote>[]): LibEntry {
  const taken = new Set<string>();
  const improve = notes.map(({ what }) => {
    let id = what.id;
    for (let n = 2; taken.has(id); n += 1) id = `${what.id}-${n}`;
    taken.add(id);
    return { id, kind: what.kind, point: what.point, after: what.after, text: what.text, sentence: what.sentence, delivery: what.delivery, at: what.at, state: what.state, public: what.public ? 'yes' : 'no', proposed: what.proposed ? 'yes' : 'no' };
  });
  return { ...text, data: { ...text.data, improve } };
}

/** Whether a note stands at a place of the page: at a point of the plan, or at a moment of a recording. */
export const notePlaced = (note: Pick<ImproveNote, 'point' | 'at' | 'delivery'>, hasPoint: (id: string) => boolean, deliveries: readonly LibEntry[]): boolean =>
  (note.point !== '' && hasPoint(note.point)) || (secondsOf(note.at) !== null && deliveries.some((d) => (note.delivery === '' ? d.id === newestSaid(deliveries) : d.id === note.delivery) && str(d.data, 'transcript').trim() !== ''));
/** The delivery a note's moment belongs to. */
export const noteDelivery = (note: Pick<ImproveNote, 'delivery'>, deliveries: readonly LibEntry[]): string | null => (note.delivery !== '' ? note.delivery : newestSaid(deliveries));
