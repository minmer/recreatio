/**
 * 2026-12-25 — THE CLEAN-UP AND MIX CHAIN as data (documentation/CANTORIUM.md §6): one `TrackChain` per track, one `BusChain` for the
 * mix bus. Every stage can be bypassed (`on`) and most have a dry/wet `mix` (0..1). Defaults by role in `chain.ts`. Pure types.
 */

import type { TrackRole } from '../types';

export interface EqBand {
  readonly type: 'lowshelf' | 'highshelf' | 'peak' | 'highpass' | 'lowpass';
  readonly hz: number;
  readonly db: number;
  readonly q: number;
}

export interface CompStage {
  readonly thresholdDb: number;
  readonly ratio: number;
  readonly attackMs: number;
  readonly releaseMs: number;
  readonly kneeDb: number;
  readonly makeupDb: number;
}

export interface TrackChain {
  readonly role: TrackRole;
  readonly gainDb: number;
  /** −1 (left) … 1 (right). */
  readonly pan: number;
  readonly mute: boolean;
  readonly solo: boolean;
  readonly highpass: { readonly on: boolean; readonly hz: number };
  /** Spectral gating from the session's room tone; never more than `maxDb` reduction. `model`: the mixer uses the denoise model
   *  instead (DeepFilterNet3, `models/`), worked out on the main thread; the chain's own code ignores it. */
  readonly denoise: { readonly on: boolean; readonly maxDb: number; readonly mix: number; readonly model?: boolean };
  readonly declick: { readonly on: boolean; readonly mix: number };
  /** Breaths found and lowered by `db` (never removed). */
  readonly breath: { readonly on: boolean; readonly db: number };
  readonly deess: { readonly on: boolean; readonly lowHz: number; readonly highHz: number; readonly thresholdDb: number; readonly maxDb: number };
  /** Phrase gain envelope before compression, at most ±`maxDb`. */
  readonly leveling: { readonly on: boolean; readonly maxDb: number; readonly amount: number };
  readonly eq: { readonly on: boolean; readonly preset: string; readonly bands: readonly EqBand[] };
  readonly comp: { readonly on: boolean; readonly stages: readonly CompStage[] };
  readonly saturation: { readonly on: boolean; readonly drive: number; readonly mix: number };
  /** Send levels in dB (−∞ = off is written as −120). */
  readonly sends: { readonly reverb: number; readonly delay: number };
  /** VP only: grid timing correction %, transient shaper, kick enhancement. */
  readonly vp?: { readonly gridPercent: number; readonly grid: number; readonly attack: number; readonly sustain: number; readonly kick: { readonly on: boolean; readonly db: number; readonly hz: number } };
  /** Bass voice only: a sub-octave layer from the corrected pitch. */
  readonly sub?: { readonly on: boolean; readonly db: number };
}

export interface BusChain {
  readonly reverb: { readonly ir: string; readonly preDelayMs: number; readonly returnDb: number };
  readonly delay: { readonly ms: number; readonly feedback: number; readonly highpassHz: number; readonly lowpassHz: number; readonly returnDb: number };
  readonly glue: { readonly on: boolean } & CompStage;
  readonly limiter: { readonly on: boolean; readonly ceilingDb: number };
  /** Export target: `demo` = −14 LUFS integrated, −1 dBTP; `master` = no limiting. */
  readonly target: 'demo' | 'master';
  readonly gainDb: number;
}
