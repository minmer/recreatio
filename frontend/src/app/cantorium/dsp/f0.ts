/** STUB (owner: agent "pitch"). */
import type { F0Candidates, F0Prior, F0Track } from './types';

/** Fuse trackers weighted by confidence; with a prior, repair octave errors by a Viterbi pass over the candidates. Unvoiced stays unvoiced. */
export function fuseF0(tracks: readonly F0Track[], candidates: F0Candidates | null, prior?: F0Prior | null): F0Track { void tracks; void candidates; void prior; throw new Error('not built yet'); }
