/** STUB (owner: agent "mix"). */
import type { TrackRole } from '../types';
import type { BusChain, TrackChain } from './types';

export function defaultChain(role: TrackRole): TrackChain { void role; throw new Error('not built yet'); }
export function defaultBus(): BusChain { throw new Error('not built yet'); }

export interface TrackContext { readonly sr: number; readonly roomTone?: Float32Array; readonly breaths?: readonly (readonly [number, number])[] }
export interface TrackOut { readonly left: Float32Array; readonly right: Float32Array; readonly reverbSend: Float32Array; readonly delaySend: Float32Array }

/** A track through its chain (mono in); the processed signal panned to stereo, and its sends. */
export function processTrack(x: Float32Array, chain: TrackChain, ctx: TrackContext): TrackOut { void x; void chain; void ctx; throw new Error('not built yet'); }
/** The bus: tracks summed, sends returned, glue and limiter; measures loudness. */
export function processBus(tracks: readonly TrackOut[], bus: BusChain, sr: number): { readonly left: Float32Array; readonly right: Float32Array; readonly lufs: number; readonly truePeakDb: number } { void tracks; void bus; void sr; throw new Error('not built yet'); }
