/**
 * 2026-12-25 — OPEN POINTS (`questions` on project, node, text and delivery; the item: `libraryKinds.ts` QUESTION_ITEM).
 *
 * <code>
 *   { "id": "q1", "text": "Czy na pewno 1987?", "at": "12:40", "answer": "", "hold": "yes", "done": "no" }
 * </code>
 *
 *   - answered = it has an answer, or done is "yes";
 *   - held = hold "yes" and not done: publishing refuses and names the point (`heldPoint`, `publishRun.ts`);
 *   - THE IMPORT RULE (`mergeOpenPoints`, called by the Scriptorium planner): an import may ADD points and change the words of a
 *     point nobody answered. It never answers one (an imported `answer` or `done: yes` is dropped), never reopens or changes one
 *     that is answered, and never removes one (a point the file leaves out stays). A point is recognised by its id, else by its
 *     words; a new one without an id gets the next free id `q<n>`.
 *
 * Open points never go public (not in `PUBLIC_FIELDS`). Pure — `scripts/app-archive-data-check.mjs`.
 */

import { ADDITION_KIND } from '../library/additions';
import { itemsOf, str, type EntryData, type LibEntry } from '../library/libraryKinds';

export const OPEN_POINT_KINDS: ReadonlySet<string> = new Set(['project', 'node', 'text', 'delivery']);

type Point = Record<string, unknown>;

const words = (p: Point): string => str(p, 'text').trim().replace(/\s+/g, ' ').toLowerCase();
export const isAnswered = (p: Point): boolean => str(p, 'answer').trim() !== '' || str(p, 'done') === 'yes';
const isHeld = (p: Point): boolean => str(p, 'hold') === 'yes' && str(p, 'done') !== 'yes';

/**
 * 2026-12-26 — the points of an entry — of an addition, those it adds to its thing. ONE COUNT for the desk, the preview of an import and the
 * sermon page: `openPointsIn` (not answered, with words).
 */
export function pointsIn(kind: string, data: EntryData): Point[] {
  if (kind === ADDITION_KIND) return itemsOf((data.items ?? {}) as EntryData, 'questions');
  return OPEN_POINT_KINDS.has(kind) ? itemsOf(data, 'questions') : [];
}
export const openPointsIn = (kind: string, data: EntryData): Point[] => pointsIn(kind, data).filter((p) => !isAnswered(p) && str(p, 'text').trim() !== '');

/**
 * 2026-12-26 — what waits in a delivery's `corrections` for the author's yes (of an addition: those it adds): the corrections, and beside
 * them the context notes, which are no mistakes (`sermons/context.ts`). ONE COUNT for the desk, the preview of an import, the sermon page and
 * the panel before an area is opened.
 */
export function openCorrectionsIn(kind: string, data: EntryData): { readonly corrections: Point[]; readonly context: Point[] } {
  const all = (kind === ADDITION_KIND ? itemsOf((data.items ?? {}) as EntryData, 'corrections') : kind === 'delivery' ? itemsOf(data, 'corrections') : [])
    .filter((c) => str(c, 'proposed') === 'yes' && str(c, 'was').trim() + str(c, 'right').trim() !== '');
  return { corrections: all.filter((c) => str(c, 'kind') !== 'context'), context: all.filter((c) => str(c, 'kind') === 'context') };
}

/** The first point that keeps this entry from the public — its words, or null. */
export function heldPoint(data: EntryData): string | null {
  const held = itemsOf(data, 'questions').find(isHeld);
  return held === undefined ? null : str(held, 'text').trim() || str(held, 'id');
}

/** The points as an import may leave them: what was answered stays exactly; new points come without an answer. */
export function mergePoints(before: readonly Point[], incoming: readonly Point[]): Point[] {
  const out = before.map((p) => ({ ...p }));
  const byId = new Map(out.flatMap((p) => (str(p, 'id') === '' ? [] : [[str(p, 'id'), p] as const])));
  let next = 1 + Math.max(0, ...out.map((p) => /^q(\d+)$/.exec(str(p, 'id'))?.[1]).filter((n): n is string => n !== undefined).map(Number));
  const seen = new Set<Point>();
  for (const raw of incoming) {
    const id = str(raw, 'id');
    /* by its id — else by its words (the planner gives a point without an id a fresh one, so a second import of the same file
       recognises it here) */
    const known = (id === '' ? undefined : byId.get(id)) ?? out.find((p) => !seen.has(p) && words(p) !== '' && words(p) === words(raw));
    if (known !== undefined) seen.add(known);
    const { answer: _answer, done: _done, ...offered } = raw;
    if (known !== undefined) {
      if (isAnswered(known)) continue;
      for (const [k, v] of Object.entries(offered)) if (k !== 'id') known[k] = v;
      continue;
    }
    if (words(raw) === '') continue;
    let fresh = id;
    if (fresh === '' || byId.has(fresh)) { while (byId.has(`q${next}`)) next++; fresh = `q${next++}`; }
    const point: Point = { ...offered, id: fresh };
    out.push(point);
    byId.set(fresh, point);
  }
  return out;
}

interface Draft { readonly id: string; readonly kind: string; readonly existing: boolean; readonly data: EntryData }

/**
 * Apply the import rule to every planned entry: what is stored, and what the draft holds now (the file's list when it named
 * one, else the stored one). Run after every other merge, so that no "replace" or "remove" takes an answered point away.
 */
export function mergeOpenPoints(drafts: readonly Draft[], stored: (id: string) => LibEntry | undefined): void {
  for (const draft of drafts) {
    if (!OPEN_POINT_KINDS.has(draft.kind)) continue;
    const data = draft.data as Record<string, unknown>;
    const before = draft.existing ? itemsOf(stored(draft.id)?.data ?? {}, 'questions') : [];
    const incoming = itemsOf(data, 'questions');
    const merged = mergePoints(before, incoming);
    const had = 'questions' in data;
    if (merged.length === 0) delete data.questions; else data.questions = merged;
    /* put back where it stood, so that an unchanged entry compares unchanged */
    if (!had && merged.length > 0 && draft.existing) {
      const order = Object.keys(stored(draft.id)?.data ?? {});
      const copy = { ...data };
      for (const k of Object.keys(data)) delete data[k];
      for (const k of [...order.filter((k) => k in copy), ...Object.keys(copy).filter((k) => !order.includes(k))]) data[k] = copy[k];
    }
  }
}
