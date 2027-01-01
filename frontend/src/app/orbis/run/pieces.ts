/** ORBIS — LONG WORK IN SMALL PIECES, so that the page never stutters: after a few milliseconds the browser gets its turn. */

import type { Steps } from '../core/filters';

/** Milliseconds of work in a row. */
export const PIECE = 6;

export const breathe = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

/** `await piece.rest()` after every small step: it waits only when the time is used up. */
export class Piece {
  private from = performance.now();
  get over(): boolean { return performance.now() - this.from > PIECE; }
  async rest(): Promise<void> {
    if (!this.over) return;
    await breathe();
    this.from = performance.now();
  }
}

/** `false`: it was no longer wanted and stopped. */
export async function inPieces<T>(items: Iterable<T>, work: (item: T) => void, wanted: () => boolean = () => true): Promise<boolean> {
  const piece = new Piece();
  for (const item of items) {
    if (!wanted()) return false;
    work(item);
    if (piece.over) await piece.rest();
  }
  return wanted();
}

/** Goes through the steps, `first` milliseconds of them at once: what is short is done before this returns, and then it is no promise. `undefined`: no longer wanted. */
export function inSteps<T>(steps: Steps<T>, wanted: () => boolean = () => true, first = PIECE): T | undefined | Promise<T | undefined> {
  const from = performance.now();
  while (performance.now() - from <= first) { const one = steps.next(); if (one.done === true) return one.value; }
  return (async () => {
    for (;;) {
      await breathe();
      if (!wanted()) return undefined;
      const piece = new Piece();
      do { const one = steps.next(); if (one.done === true) return one.value; } while (!piece.over);
    }
  })();
}
