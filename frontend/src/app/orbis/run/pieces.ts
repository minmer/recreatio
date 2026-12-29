/** ORBIS — LONG WORK IN SMALL PIECES, so that the page never stutters: after a few milliseconds the browser gets its turn. */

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
