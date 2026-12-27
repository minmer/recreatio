/**
 * 2026-12-27 — BETTER, SIMILAR, NOT YET (documentation/CANTORIUM.md "Keep or discard"): one word about a new recording against what its row
 * plays now, over the places it sings. `first`: nothing plays there yet. Loaded with the analysis client.
 */

import type { LibraryStore } from '../../library/libraryStore';
import { fitPreference, weightsOf } from '../dsp/regie/prefs';
import { verdictOver, type Verdict } from '../dsp/regie/retakes';
import { studioIndex } from '../store/docs';
import type { CompSegment } from '../store/model';
import { learnedOf } from '../store/review';
import { rowTakes } from '../store/sung';
import { openAnalysis, regieFacts } from './client';

export type DraftVerdict = Verdict | 'first';
/** `value`: its points, to put several in order. */
export interface Judgement {
  readonly verdict: DraftVerdict;
  readonly value: number;
  /** Octaves the whole recording lies from what was chosen. */
  readonly octave: number;
}

export async function verdictOfDraft(store: LibraryStore, trackId: string, id: string): Promise<Judgement> {
  const index = studioIndex(store), track = index.tracks.get(trackId)?.doc, takes = rowTakes(index, trackId).filter((x) => x.id !== id);
  const only = takes.find((x) => x.id === track?.active) ?? takes[takes.length - 1];
  const comp = (track?.comp?.segments ?? []).filter((s) => takes.some((x) => x.id === s.take));
  const segments: readonly CompSegment[] = comp.length > 0 ? comp
    : only === undefined ? [] : [{ take: only.id, from: only.doc.at, to: only.doc.at + only.doc.samples / Math.max(1, only.doc.sampleRate), fadeMs: 0 }];
  const octave = (await openAnalysis(store, id)).align.octave ?? 0;
  const facts = await regieFacts(store, trackId, [...new Set(segments.map((s) => s.take)), id], { weights: weightsOf(fitPreference(learnedOf(store, trackId).comparisons)) });
  const v = verdictOver(facts, id, segments);
  return { verdict: v.verdict ?? 'first', value: v.value, octave };
}
