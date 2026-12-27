/**
 * 2026-12-25 — WHAT THE EDITOR READS ACROSS THE SESSION (documentation/CANTORIUM.md "Editor"): the analyses of the takes it shows
 * (cached, or analysed now with progress per stage — `analysis/client.ts`), the written notes of every track (session time), the
 * free-mode targets of a take, and the ensemble intonation once two or more voices are analysed. Kept outside React (analyses hold
 * large arrays); the view redraws on `subscribe`. Leaving the editor drops what waits only for it; the analysis running goes on. Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { studioIndex } from '../../store/docs';
import { againstOf, sungAs, sungOf } from '../../store/sung';
import { analyseFirst, ensembleOf, freeTargets, openAnalysis, takeTargets, trackTargets } from '../../analysis/client';
import type { Suggestion, TakeAnalysis, TargetNote } from '../../dsp/types';

export type SlotState = 'waiting' | 'running' | 'ready' | 'failed';

interface AnalysisSlot {
  readonly state: SlotState;
  /** What is worked on now (`cantoriumEdit.stage.<stage>`) and how far the whole run is, 0..1. */
  readonly stage: string;
  readonly fraction: number;
  readonly analysis: TakeAnalysis | null;
}

const WAITING: AnalysisSlot = { state: 'waiting', stage: '', fraction: 0, analysis: null };

export class EditDesk {
  private readonly slots = new Map<string, AnalysisSlot>();
  private readonly targets = new Map<string, readonly TargetNote[] | null>();
  private readonly free = new Map<string, readonly TargetNote[] | null>();
  private ensembleKey = '';
  private ensembleMap: ReadonlyMap<string, readonly Suggestion[]> = new Map();
  private readonly abort = new AbortController();
  private readonly listeners = new Set<() => void>();
  private tick = 0;
  private emitting = false;

  constructor(private readonly store: LibraryStore) {}

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  /** Changes whenever anything here changed (the view's snapshot). */
  readonly version = (): number => this.tick;

  private emit(): void {
    this.tick += 1;
    if (this.emitting) return;
    this.emitting = true;
    /* Many answers arrive together (cached analyses): one redraw per task. */
    queueMicrotask(() => {
      this.emitting = false;
      for (const fn of [...this.listeners]) fn();
    });
  }

  /** Ask for the analyses of these takes (the first ones first); known ones are not asked again. */
  want(takeIds: readonly string[]): void {
    for (const id of takeIds) {
      if (this.slots.has(id)) continue;
      this.slots.set(id, WAITING);
      openAnalysis(this.store, id, {
        signal: this.abort.signal,
        onProgress: (stage, fraction) => {
          const now = this.slots.get(id);
          if (now?.state === 'ready') return;
          this.slots.set(id, { state: 'running', stage, fraction, analysis: null });
          this.emit();
        }
      }).then(
        (analysis) => { this.slots.set(id, { state: 'ready', stage: 'done', fraction: 1, analysis }); this.emit(); },
        () => { if (!this.abort.signal.aborted) { this.slots.set(id, { state: 'failed', stage: '', fraction: 0, analysis: null }); this.emit(); } }
      );
    }
  }

  /** The take on screen: before the others that wait. */
  first(takeId: string): void {
    analyseFirst(takeId);
    this.want([takeId]);
  }

  /** Analyse a take again (after a failure). */
  retry(takeId: string): void {
    this.slots.delete(takeId);
    this.want([takeId]);
  }

  slot(takeId: string): AnalysisSlot { return this.slots.get(takeId) ?? WAITING; }

  analysis(takeId: string): TakeAnalysis | null { return this.slots.get(takeId)?.analysis ?? null; }

  /** The written notes of a row, or of a take of it as it was sung (session time); null while they are read. */
  written(trackId: string, takeId: string | null = null): readonly TargetNote[] | null {
    const { tracks, takes } = studioIndex(this.store), track = tracks.get(trackId)?.doc, take = takeId === null ? undefined : takes.get(takeId)?.doc;
    const key = `${trackId}|${track === undefined ? '' : againstOf(take === undefined ? sungAs(track) : sungOf(take, track))}`;
    if (!this.targets.has(key)) {
      this.targets.set(key, null);
      (takeId === null || take === undefined ? trackTargets(this.store, trackId) : takeTargets(this.store, takeId)).then(
        (t) => { this.targets.set(key, t); this.emit(); },
        () => { this.targets.set(key, []); this.emit(); }
      );
    }
    return this.targets.get(key) ?? null;
  }

  /** The free-mode targets of an analysed take (matched by note id); null while they are computed. */
  freeOf(takeId: string): readonly TargetNote[] | null {
    if (this.analysis(takeId) === null) return null;
    if (!this.free.has(takeId)) {
      this.free.set(takeId, null);
      freeTargets(this.store, takeId).then(
        (t) => { this.free.set(takeId, t); this.emit(); },
        () => { this.free.set(takeId, []); this.emit(); }
      );
    }
    return this.free.get(takeId) ?? null;
  }

  /** The ensemble suggestions per track for these voices (computed once per set of analysed voices). */
  ensemble(sessionId: string, voices: readonly { readonly track: string; readonly take: string }[]): ReadonlyMap<string, readonly Suggestion[]> {
    const ready = voices.filter((v) => this.analysis(v.take) !== null);
    if (ready.length < 2) return new Map();
    const key = JSON.stringify(ready);
    if (key !== this.ensembleKey) {
      this.ensembleKey = key;
      ensembleOf(this.store, sessionId, ready).then(
        (m) => { if (this.ensembleKey === key) { this.ensembleMap = m; this.emit(); } },
        () => undefined
      );
    }
    return this.ensembleMap;
  }

  dispose(): void {
    this.abort.abort();
    this.listeners.clear();
  }
}
