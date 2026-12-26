/**
 * 2026-12-25 — ONE TAKE BEING EDITED (documentation/CANTORIUM.md "Editor"): its edit list, its decisions on the suggestions, the undo
 * history, and the sound of the edits. Kept outside React (samples are never React state); the view reads `snapshot()` through
 * `useSyncExternalStore`.
 *
 *   change    every change is a new `EditList` (`dsp/editList.ts`), recorded in the History (a drag records one step: its `key`),
 *             written debounced with the history (`store/history.ts` `HistoryKeeper`; `flush()` when leaving and on `pagehide`) —
 *             unlimited undo that survives a reload. The accepted/rejected marks ride along in a parallel stack in memory; after
 *             a reload an undo makes them agree with the edits again (`reconcileMarks`).
 *   preview   at once (`renderPreview`, tier A): only the changed stretches come back and are laid over this tab's corrected copy
 *             in place, in order (`applyPreview`); the corrected pitch curve and time map come with it.
 *   final     4 s after the last change — and at once when a take with corrections is opened —, the final render (`renderFinal`,
 *             tiers B/C) replaces the copy; its tiers, gates,
 *             fallbacks and lowered notes are shown. Kept in the studio when leaving (`keepFinal`), so the mix finds it.
 *
 * Browser glue around pure parts.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { applyPreview, keepFinal, renderFinal, renderPreview, type CorrectedCopy, type FinalRender } from '../../analysis/renderClient';
import { takeAudio } from '../../analysis/client';
import type { Peaks } from '../../analysis/peaks';
import type { PreviewResult } from '../../analysis/protocol';
import { isEmpty, record, redo, undo, type History, type ReviewState } from '../../dsp/editList';
import type { EditList, NoteEdit, Suggestion } from '../../dsp/types';
import { HistoryKeeper, loadHistory } from '../../store/history';
import type { PreviewShape } from './rollModel';

export interface Marks {
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
}

type PreviewState = 'idle' | 'busy' | 'ready' | 'failed';
type FinalState = 'idle' | 'waiting' | 'busy' | 'ready' | 'failed';

export interface EditorSnapshot {
  readonly takeId: string;
  readonly present: EditList;
  readonly marks: Marks;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly preview: { readonly state: PreviewState; readonly ms: number; readonly incremental: boolean; readonly spans: PreviewResult['spans']; readonly gates: PreviewResult['gates']; readonly levelDb: number };
  readonly final: { readonly state: FinalState; readonly render: FinalRender | null };
  readonly saving: 'saved' | 'waiting' | 'failed';
  /** The original samples are here (playing, the waveform). */
  readonly audio: boolean;
  /** Changes with every new corrected copy. */
  readonly version: number;
}

const FINAL_AFTER = 4000;
/** On opening a take with corrections: only so late that leafing through takes starts nothing. */
const FINAL_ON_OPEN = 400;

const sameFields = (have: NoteEdit | undefined, want: NoteEdit): boolean => {
  if (have === undefined) return false;
  for (const [k, v] of Object.entries(want)) {
    if (k === 'byHand') continue;
    if (JSON.stringify((have as Record<string, unknown>)[k]) !== JSON.stringify(v)) return false;
  }
  return true;
};

/** Accepted marks that the edits no longer carry are dropped (an undo after a reload, without the marks' own stack). */
function reconcileMarks(marks: Marks, suggestions: readonly Suggestion[], edits: EditList): Marks {
  const byId = new Map(suggestions.map((s) => [s.id, s]));
  const accepted = marks.accepted.filter((id) => {
    const s = byId.get(id);
    if (s === undefined) return true;
    if (s.edit !== null && s.note !== null && !sameFields(edits.notes[s.note], s.edit)) return false;
    if (s.region !== undefined && !edits.regions.some((r) => r.id === s.region!.id)) return false;
    return true;
  });
  return accepted.length === marks.accepted.length ? marks : { accepted, rejected: marks.rejected };
}

export class TakeEditor {
  private present: EditList;
  private history: History;
  private marks: Marks;
  private markPast: Marks[] = [];
  private markFuture: Marks[] = [];
  private readonly keeper: HistoryKeeper | null;
  private saving: EditorSnapshot['saving'] = 'saved';
  private snap: EditorSnapshot;
  private readonly listeners = new Set<() => void>();
  private disposed = false;
  private finalTimer: ReturnType<typeof setTimeout> | null = null;
  private savedTimer: ReturnType<typeof setTimeout> | null = null;
  private finalFor: EditList | null = null;
  private finalRender: FinalRender | null = null;
  private finalState: FinalState = 'idle';
  private previewState: EditorSnapshot['preview'] = { state: 'idle', ms: 0, incremental: false, spans: [], gates: [], levelDb: 0 };
  private version = 0;
  /** The original take and its waveform. */
  original: Float32Array | null = null;
  sr = 48000;
  peaks: Peaks | null = null;
  /** The corrected copy (null: nothing corrected yet — the original plays on both sides). */
  copy: CorrectedCopy | null = null;
  /** What the last preview says about drawing (corrected curve, time map, notes after splits). */
  shape: PreviewShape | null = null;
  /** Level of the corrected copy against the original, dB. */
  levelDb = 0;

  constructor(
    private readonly store: LibraryStore,
    readonly takeId: string,
    private readonly writable: boolean,
    private readonly suggestions: () => readonly Suggestion[],
    marks: Marks
  ) {
    const h = loadHistory(store, takeId);
    this.present = h.present;
    this.history = { past: h.past, future: h.future };
    this.marks = marks;
    this.keeper = writable ? new HistoryKeeper(store, takeId, 1500, () => { this.saving = 'failed'; this.emit(); }) : null;
    if (!isEmpty(this.present)) { this.preview(); this.scheduleFinal(FINAL_ON_OPEN); }
    this.snap = this.build();
    void this.loadAudio();
  }

  private async loadAudio(): Promise<void> {
    try {
      const a = await takeAudio(this.store, this.takeId);
      if (this.disposed) return;
      this.original = a.audio;
      this.sr = a.sr;
      this.peaks = a.peaks;
      /* The preview came before the samples: lay it over them now. */
      if (this.copy === null && this.previewState.state === 'ready' && !isEmpty(this.present)) this.preview(true);
      this.emit();
    } catch {
      /* The take cannot be read here (offline, damaged): the editor still shows the analysis. */
    }
  }

  private build(): EditorSnapshot {
    return {
      takeId: this.takeId,
      present: this.present,
      marks: this.marks,
      canUndo: this.history.past.length > 0,
      canRedo: this.history.future.length > 0,
      preview: this.previewState,
      final: { state: this.finalState, render: this.finalRender },
      saving: this.saving,
      audio: this.original !== null,
      version: this.version
    };
  }

  private emit(): void {
    this.snap = this.build();
    for (const fn of [...this.listeners]) fn();
  }

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  readonly snapshot = (): EditorSnapshot => this.snap;

  get edits(): EditList { return this.present; }
  get writableNow(): boolean { return this.writable && !this.disposed; }

  /* -- changes --------------------------------------------------------------------------------------------------------------- */

  private commit(next: EditList, marks: Marks, key?: string): void {
    if (!this.writableNow) return;
    if (next === this.present && marks === this.marks) return;
    const before = this.history.past.length;
    const h = record(this.history, this.present, key === undefined ? {} : { key });
    if (h.past.length > before) this.markPast.push(this.marks);
    else if (h.past.length < before) this.markPast = this.markPast.slice(this.markPast.length - h.past.length);
    /* Compaction dropped old steps: the marks' stack keeps as many as the history. */
    if (this.markPast.length > h.past.length) this.markPast = this.markPast.slice(this.markPast.length - h.past.length);
    this.markFuture = [];
    this.history = h;
    this.present = next;
    this.marks = marks;
    this.changed();
  }

  /** A new edit list; `key` coalesces the steps of one gesture (a drag) into one undo step. */
  apply(next: EditList, key?: string): void {
    this.commit(next, this.marks, key);
  }

  /** A review decision (accepting or rejecting suggestions): the edits and the marks together. */
  review(next: ReviewState): void {
    this.commit(next.edits, { accepted: next.accepted, rejected: next.rejected });
  }

  undo(): void {
    if (!this.writableNow) return;
    const r = undo(this.history, this.present);
    if (r === null) return;
    this.markFuture.push(this.marks);
    /* The marks' stack holds the newest steps (those made in this tab). */
    const known = this.markPast.pop();
    this.history = r.history;
    this.present = r.edits;
    this.marks = known ?? reconcileMarks(this.marks, this.suggestions(), r.edits);
    this.changed();
  }

  redo(): void {
    if (!this.writableNow) return;
    const r = redo(this.history, this.present);
    if (r === null) return;
    this.markPast.push(this.marks);
    this.history = r.history;
    this.present = r.edits;
    this.marks = this.markFuture.pop() ?? reconcileMarks(this.marks, this.suggestions(), r.edits);
    this.changed();
  }

  private changed(): void {
    if (this.keeper !== null) {
      this.keeper.schedule(this.present, this.history, this.marks);
      this.saving = 'waiting';
      if (this.savedTimer !== null) clearTimeout(this.savedTimer);
      const keeper = this.keeper;
      /* The keeper writes after its own quiet time; then the mark says so (a failure said it already). */
      this.savedTimer = setTimeout(() => {
        this.savedTimer = null;
        void keeper.flush().then(() => { if (!this.disposed && this.saving === 'waiting' && !keeper.waiting) { this.saving = 'saved'; this.emit(); } });
      }, 1700);
    }
    this.preview();
    this.scheduleFinal();
    this.emit();
  }

  /* -- sound ----------------------------------------------------------------------------------------------------------------- */

  private preview(fresh = false): void {
    const edits = this.present;
    this.previewState = { ...this.previewState, state: 'busy' };
    renderPreview(this.store, this.takeId, edits, { fresh }).then(
      (p) => { if (p !== null) this.takePreview(p); },
      () => { if (!this.disposed) { this.previewState = { ...this.previewState, state: 'failed' }; this.emit(); } }
    );
  }

  private takePreview(p: PreviewResult): void {
    if (this.disposed) return;
    this.shape = { delta: p.delta, map: p.map, notes: p.notes, shapes: p.shapes };
    if (this.finalState === 'ready' && this.finalFor === this.present && this.copy !== null) {
      /* The final render of these very edits is there already (a kept one is faster than the preview): it stays. */
      this.previewState = { state: 'ready', ms: p.ms, incremental: p.incremental, spans: p.spans, gates: p.gates, levelDb: p.levelDb };
      this.emit();
      return;
    }
    if (this.original !== null) {
      if (isEmpty(this.present) && p.patches !== null && p.patches.length === 0 && !p.incremental) {
        this.copy = null;
      } else {
        const next = applyPreview(this.original, this.copy, p);
        if (next === null) { this.preview(true); return; }
        this.copy = next;
      }
      this.version += 1;
    } else {
      /* No samples yet: the next preview after they arrive starts from the original again. */
      this.copy = null;
    }
    this.levelDb = p.levelDb;
    this.previewState = { state: 'ready', ms: p.ms, incremental: p.incremental, spans: p.spans, gates: p.gates, levelDb: p.levelDb };
    this.emit();
  }

  private scheduleFinal(after = FINAL_AFTER): void {
    if (this.finalTimer !== null) clearTimeout(this.finalTimer);
    this.finalRender = null;
    if (isEmpty(this.present)) { this.finalState = 'idle'; return; }
    this.finalState = 'waiting';
    this.finalTimer = setTimeout(() => { this.finalTimer = null; void this.runFinal(); }, after);
  }

  /** Render the final quality now (the render panel's button; otherwise 4 s after the last change). */
  async runFinal(): Promise<void> {
    if (this.finalTimer !== null) { clearTimeout(this.finalTimer); this.finalTimer = null; }
    const edits = this.present;
    if (isEmpty(edits)) return;
    this.finalFor = edits;
    this.finalState = 'busy';
    this.emit();
    try {
      const f = await renderFinal(this.store, this.takeId, { edits, keep: false });
      if (this.disposed || this.present !== edits) return;
      this.finalRender = f;
      this.finalState = 'ready';
      if (f.from !== 'original') {
        this.copy = { audio: f.audio, patched: [[0, f.audio.length]] };
        this.levelDb = f.result?.levelDb ?? this.levelDb;
        this.version += 1;
      }
      this.emit();
    } catch {
      if (this.disposed || this.present !== edits) return;
      this.finalState = 'failed';
      this.emit();
    }
  }

  /* -- leaving --------------------------------------------------------------------------------------------------------------- */

  /** Write what waits (leaving the mode, closing the tab); the final render of the present edits is kept for the mix. */
  async flush(): Promise<void> {
    if (this.keeper === null) return;
    const waiting = this.keeper.waiting;
    await this.keeper.flush();
    if (waiting && this.saving === 'waiting') this.saving = 'saved';
    const f = this.finalRender;
    if (f !== null && this.finalFor === this.present) {
      try { await keepFinal(this.store, this.takeId, f); } catch { /* only a cache */ }
    }
    if (!this.disposed) this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    void this.flush();
    this.disposed = true;
    if (this.finalTimer !== null) clearTimeout(this.finalTimer);
    if (this.savedTimer !== null) clearTimeout(this.savedTimer);
    this.listeners.clear();
  }
}
