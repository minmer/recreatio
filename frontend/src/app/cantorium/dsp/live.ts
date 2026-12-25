/** STUB (owner: agent "pitch"). */

/** A light streaming pitch tracker for the live view while recording: push blocks, read frames (time s, cents or NaN, confidence). */
export class LiveTracker {
  constructor(readonly sr: number, readonly a4 = 440) {}
  push(block: Float32Array): readonly { readonly t: number; readonly cents: number; readonly conf: number }[] { void block; throw new Error('not built yet'); }
}
