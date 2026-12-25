/**
 * 2026-12-25 — THE SAVED UNDO/REDO HISTORY OF A TAKE (documentation/CANTORIUM.md "Data model", order §4.3: unlimited undo and redo,
 * the history saved).
 *
 * <b>Where it lives — decided by size.</b> An edit list is small (a 3-minute lead with every note corrected: ~20–40 kB of JSON); two
 * hundred whole edit lists are not (several MB — beyond one sealed entry, and written again with every step). So the history is NOT
 * a field of the take but an entry of its own, kind `history` (`HISTORY` in `model.ts`), one per take, and it is stored as steps:
 * the oldest edit list whole (`base`) and then, per step, only what changed — per note the new `NoteEdit` (or `null`: gone), per
 * other field of the edit list its new value (or `null`). A typical step (one note moved, one macro on a phrase) is tens to hundreds of
 * bytes, so thousands of steps fit; only when the entry would outgrow one envelope are the oldest steps folded into `base`.
 *
 * The take's own `edits` stays the truth of what plays: `saveEdits` writes the take and its history in one write. On opening, a
 * history whose present differs from the take (edited on another device without it) keeps its states as undo steps before the
 * take's edits. Saves while editing are debounced (`HistoryKeeper`).
 */

import type { LibraryStore } from '../../library/libraryStore';
import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import type { EditList, NoteEdit } from '../dsp/types';
import type { History } from '../dsp/editList';
import { HISTORY, TAKE, type TakeDoc } from './model';
import { docBytes, editsOf, ENTRY_MAX, mustGet, saveOf, studioIndex, StudioError } from './docs';

/** One step: per note its new edit (`null`: none any more), per other field of the edit list its new value (`null`: absent). */
interface EditStep {
  readonly n?: Readonly<Record<string, NoteEdit | null>>;
  readonly k?: Readonly<Record<string, unknown>>;
}

/** The stored history: the oldest state whole, then one step per change; `at` is the index of the present among the states. */
export interface HistoryDoc {
  readonly v: 1;
  readonly take: string;
  readonly session: string;
  readonly base: EditList;
  readonly steps: readonly EditStep[];
  readonly at: number;
  readonly savedAt: string;
}

/** JSON with sorted keys and no `undefined` — the same value always gives the same text. Pure. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

const same = (a: unknown, b: unknown): boolean => a === b || canonicalJson(a) === canonicalJson(b);

/** What changed from one edit list to the next. Pure. */
function diffEdits(a: EditList, b: EditList): EditStep {
  const n: Record<string, NoteEdit | null> = {};
  for (const id of new Set([...Object.keys(a.notes), ...Object.keys(b.notes)])) {
    const x = a.notes[id];
    const y = b.notes[id];
    if (!same(x, y)) n[id] = y ?? null;
  }
  const k: Record<string, unknown> = {};
  const fields = new Set([...Object.keys(a), ...Object.keys(b)].filter((f) => f !== 'v' && f !== 'notes'));
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  for (const f of fields) if (!same(ra[f], rb[f])) k[f] = rb[f] ?? null;
  return { ...(Object.keys(n).length === 0 ? {} : { n }), ...(Object.keys(k).length === 0 ? {} : { k }) };
}

/** The next edit list from a step. Pure. */
function applyStep(a: EditList, step: EditStep): EditList {
  const notes: Record<string, NoteEdit> = { ...a.notes };
  for (const [id, edit] of Object.entries(step.n ?? {})) { if (edit === null) delete notes[id]; else notes[id] = edit; }
  const out: Record<string, unknown> = { ...a, notes };
  for (const [f, value] of Object.entries(step.k ?? {})) { if (value === null) delete out[f]; else out[f] = value; }
  return editsOf(out);
}

/**
 * The history as stored: the states in time order — the undo stack, the present, the redo stack from the nearest on (both stacks of
 * `dsp/editList.ts` keep their next element last) —, the oldest whole, the rest as steps; folded to fit one entry. Pure.
 */
export function encodeHistory(take: string, session: string, present: EditList, history: History, max = ENTRY_MAX): HistoryDoc {
  const states = [...history.past, present, ...[...history.future].reverse()];
  let steps = states.slice(1).map((s, i) => diffEdits(states[i]!, s));
  let base = states[0]!;
  let at = history.past.length;
  let doc: HistoryDoc = { v: 1, take, session, base, steps, at, savedAt: new Date().toISOString() };
  /* Too big for one envelope: fold the oldest eighth of the undo steps into the base, then (if still) drop the farthest redo states. */
  while (docBytes(doc) > max) {
    if (at > 0) {
      const fold = Math.max(1, Math.ceil(at / 8));
      for (let i = 0; i < fold; i++) base = applyStep(base, steps[i]!);
      steps = steps.slice(fold);
      at -= fold;
    } else if (steps.length > at) {
      steps = steps.slice(0, Math.max(at, steps.length - Math.max(1, Math.ceil((steps.length - at) / 8))));
    } else throw new StudioError('tooBig', { bytes: docBytes(doc), max });
    doc = { ...doc, base, steps, at };
  }
  return doc;
}

/** … and back: the undo stack, the present, the redo stack (next element last, as `dsp/editList.ts` keeps them). Pure. */
export function decodeHistory(doc: HistoryDoc): History & { readonly present: EditList } {
  const states: EditList[] = [editsOf(doc.base)];
  for (const step of doc.steps) states.push(applyStep(states[states.length - 1]!, step));
  const at = Math.max(0, Math.min(states.length - 1, Math.round(doc.at)));
  return { past: states.slice(0, at), present: states[at]!, future: states.slice(at + 1).reverse() };
}

function readHistory(data: Readonly<Record<string, unknown>>): HistoryDoc | null {
  if (data.v !== 1 || typeof data.take !== 'string' || !isObject(data.base)) return null;
  const steps = Array.isArray(data.steps) ? data.steps.filter(isObject) as EditStep[] : [];
  return { ...(data as unknown as HistoryDoc), base: editsOf(data.base), steps, at: typeof data.at === 'number' ? data.at : steps.length };
}

/* -- In the store ---------------------------------------------------------------------------------------------------------------- */

/**
 * THE EDITS OF A TAKE, SAVED — with their history in the same write when given (and the accepted/rejected suggestions when given).
 * The take's audio is untouched (only `edits`, `accepted`, `rejected` change).
 */
export async function saveEdits(
  store: LibraryStore, takeId: string, present: EditList, history?: History,
  marks?: { readonly accepted: readonly string[]; readonly rejected: readonly string[] }
): Promise<TakeDoc> {
  const index = studioIndex(store);
  const take = mustGet(index.takes, takeId);
  const doc: TakeDoc = { ...take.doc, edits: present, ...(marks === undefined ? {} : { accepted: [...marks.accepted], rejected: [...marks.rejected] }) };
  const saves = [saveOf(takeId, TAKE, doc)];
  if (history !== undefined) saves.push(saveOf(index.histories.get(takeId) ?? newId(), HISTORY, encodeHistory(takeId, take.doc.session, present, history)));
  await store.saveAll(saves);
  return doc;
}

/**
 * THE HISTORY OF A TAKE, OPENED, around the take's own edits (the present). No saved history: nothing to undo. A saved history whose
 * present is not the take's edits keeps all its states as undo steps before them (nothing to redo).
 */
export function loadHistory(store: LibraryStore, takeId: string): History & { readonly present: EditList } {
  const index = studioIndex(store);
  const take = mustGet(index.takes, takeId);
  const id = index.histories.get(takeId);
  const doc = id === undefined ? null : readHistory(store.own(id)?.data ?? {});
  if (doc === null) return { past: [], present: take.doc.edits, future: [] };
  const h = decodeHistory(doc);
  if (same(h.present, take.doc.edits)) return { ...h, present: take.doc.edits };
  return { past: [...h.past, h.present], present: take.doc.edits, future: [] };
}

/**
 * SAVING WHILE EDITING, DEBOUNCED: every change `schedule`s; after `delayMs` of quiet the latest state is written (take + history,
 * one write). `flush` writes now (leaving the editor, closing the tab); a failed write goes to `onError` and is tried again with the
 * next change.
 */
export class HistoryKeeper {
  private pending: { present: EditList; history: History; marks?: { accepted: readonly string[]; rejected: readonly string[] } } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> = Promise.resolve();
  private saved = '';

  constructor(
    private readonly store: LibraryStore,
    private readonly takeId: string,
    private readonly delayMs = 1500,
    private readonly onError: (error: unknown) => void = () => undefined
  ) {}

  /** Whether a change waits to be written. */
  get waiting(): boolean { return this.pending !== null; }

  schedule(present: EditList, history: History, marks?: { readonly accepted: readonly string[]; readonly rejected: readonly string[] }): void {
    this.pending = { present, history, ...(marks === undefined ? {} : { marks }) };
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, this.delayMs);
  }

  flush(): Promise<void> {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    const job = this.pending;
    this.pending = null;
    if (job === null) return this.running;
    this.running = this.running.then(async () => {
      const { past, future } = job.history;
      const mark = canonicalJson([job.present, past.length, past[past.length - 1] ?? null, future.length, future[future.length - 1] ?? null, job.marks ?? null]);
      if (mark === this.saved) return;
      try {
        await saveEdits(this.store, this.takeId, job.present, job.history, job.marks);
        this.saved = mark;
      } catch (e) {
        this.onError(e);
      }
    });
    return this.running;
  }
}
