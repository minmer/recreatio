/** STUB (owner: agent "render"). */
import type { Alignment, EditList, Features, F0Track, NoteShape, Tier } from '../types';

/** A segment rendered by one tier: `cents` the original pitch per hop, `target` the wanted pitch per hop. */
export type TierRenderer = (segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number) => Float32Array;
/** Tier C (a neural vocoder through ONNX Runtime) answers later. */
export type AsyncTierRenderer = (segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number) => Promise<Float32Array>;

export interface RenderJob {
  readonly audio: Float32Array;
  readonly sr: number;
  readonly f0: F0Track;
  readonly features: Features;
  readonly align: Alignment;
  readonly shapes: readonly NoteShape[];
  readonly edits: EditList;
  /** `preview`: tier A everywhere (instant); `final`: the chosen tier per note. */
  readonly quality: 'preview' | 'final';
  /** Tiers B and C, when loaded. */
  readonly tiers?: Partial<Record<Tier, TierRenderer>>;
}

export interface GateResult { readonly note: string; readonly gate: 'splice' | 'level' | 'phasiness' | 'formant'; readonly value: number; readonly ok: boolean }

export interface RenderResult {
  readonly audio: Float32Array;
  readonly spans: readonly { readonly from: number; readonly to: number; readonly note: string | null; readonly tier: Tier }[];
  readonly gates: readonly GateResult[];
}

/** Apply an edit list: only edited notes are rendered and spliced into the untouched original. An empty list gives the original back exactly. */
export function renderEdits(job: RenderJob): RenderResult { void job; throw new Error('not built yet'); }

/** The same with tiers that answer later (tier C); notes whose tier is missing fall back to the next lower tier. */
export async function renderEditsAsync(job: Omit<RenderJob, 'tiers'> & { readonly tiers?: Partial<Record<Tier, TierRenderer | AsyncTierRenderer>> }): Promise<RenderResult> { void job; throw new Error('not built yet'); }
