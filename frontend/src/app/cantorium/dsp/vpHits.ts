/** STUB (owner: agent "pitch"). */
import type { Features, VpKind } from './types';

export interface VpHit {
  /** Onset (s), end of the hit's body (s), what it sounds like, and its strength (peak dBFS). */
  readonly at: number;
  readonly end: number;
  readonly kind: VpKind;
  readonly strength: number;
}

/** The hits of a vocal-percussion take: onsets (SuperFlux) and a kick/snare/hat classification from band energies. */
export function detectHits(x: Float32Array, sr: number, features: Features): VpHit[] { void x; void sr; void features; throw new Error('not built yet'); }
