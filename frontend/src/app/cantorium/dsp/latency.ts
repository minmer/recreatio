/** STUB (owner: agent "codec"). Latency, clock drift and bleed — pure DSP, used by the calibration wizard and after each take. */

/** A ±1 maximal-length sequence of length 2^order − 1. */
export function mls(order: number): Float32Array { void order; throw new Error('not built yet'); }

/** A logarithmic sine sweep from f0 to f1 Hz with short fades. */
export function sweep(sr: number, seconds: number, f0: number, f1: number): Float32Array { void sr; void seconds; void f0; void f1; throw new Error('not built yet'); }

/** One measured run: the delay of `recorded` behind `played` in samples (fractional) and how clear the peak was (0..1). */
export interface LatencyRun { readonly samples: number; readonly ms: number; readonly clarity: number }

/** The delay of the played signal inside the recording (cross-correlation, sub-sample peak). */
export function estimateLatency(played: Float32Array, recorded: Float32Array, sr: number): LatencyRun { void played; void recorded; void sr; throw new Error('not built yet'); }

/** Median and spread (max − min of the middle three of five, ms) of several runs; runs with low clarity are dropped. */
export function summarizeRuns(runs: readonly LatencyRun[]): { readonly ms: number; readonly samples: number; readonly spreadMs: number; readonly used: number } { void runs; throw new Error('not built yet'); }

/** Clock drift between output and input from a long recording of a played test signal: ppm (positive: the input runs fast). */
export function estimateDrift(played: Float32Array, recorded: Float32Array, sr: number): { readonly ppm: number; readonly confidence: number } { void played; void recorded; void sr; throw new Error('not built yet'); }

/** Stretch a recording to undo a measured drift (high-quality resampling by 1 / (1 + ppm·1e-6)). */
export function correctDrift(x: Float32Array, ppm: number): Float32Array { void x; void ppm; throw new Error('not built yet'); }

/** How much of what was played (the headphone mix) leaked into the take: normalised correlation 0..1 at the best lag. */
export function bleedCorrelation(take: Float32Array, played: Float32Array, sr: number): { readonly correlation: number; readonly lagSamples: number } { void take; void played; void sr; throw new Error('not built yet'); }

/** Remove the bleed with an NLMS adaptive filter (the played mix as reference). Returns a new array; the take is untouched. */
export function removeBleed(take: Float32Array, played: Float32Array, sr: number, options?: { readonly taps?: number; readonly mu?: number }): Float32Array { void take; void played; void sr; void options; throw new Error('not built yet'); }
