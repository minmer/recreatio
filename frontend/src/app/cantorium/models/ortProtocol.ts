/**
 * 2026-12-25 — THE MESSAGES BETWEEN THE PAGE AND THE ORT WORKER (`ortClient.ts` ↔ `ort.worker.ts`): one job per message, the
 * answer names the job; long jobs send progress first. Audio goes over as transferred buffers. Pure types.
 */

import type { F0Candidates, F0Track } from '../dsp/types';
import type { LoadErrorKey, Progress } from './loader';
import type { SyllableSpan } from './mms';
import type { ModelId, OrtBuild } from './registry';
import type { Backend } from './settings';

export type OrtJob =
  /** `build`: the runtime build the page made local (`fetching.ts`); an older page leaves it out and the worker chooses. */
  | { readonly op: 'prepare'; readonly model: ModelId; readonly backend: Backend; readonly build?: OrtBuild }
  | { readonly op: 'f0'; readonly model: ModelId; readonly audio: Float32Array; readonly sr: number; readonly a4: number }
  | {
    readonly op: 'vocode'; readonly segment: Float32Array; readonly sr: number; readonly hop: number; readonly cents: Float32Array;
    readonly target: Float32Array; readonly formantSemitones: number; readonly a4: number;
  }
  | { readonly op: 'denoise'; readonly audio: Float32Array; readonly sr: number; readonly attenLimDb: number }
  | { readonly op: 'align'; readonly audio: Float32Array; readonly sr: number; readonly syllables: readonly string[] };

export type OrtRequest = OrtJob & { readonly id: number };

/** Which runtime the worker loaded and where each prepared model runs. */
export interface BackendInfo {
  readonly build: OrtBuild;
  readonly gpu: boolean;
  readonly threads: number;
  readonly providers: Readonly<Partial<Record<ModelId, 'webgpu' | 'wasm'>>>;
}

export interface OrtReply {
  readonly id: number;
  /** A download step of `prepare` (more messages follow). */
  readonly progress?: Progress;
  readonly info?: BackendInfo;
  readonly track?: F0Track;
  readonly candidates?: F0Candidates;
  readonly audio?: Float32Array;
  readonly spans?: readonly SyllableSpan[];
  readonly score?: number;
  readonly error?: { readonly key: LoadErrorKey | null; readonly message: string };
}
