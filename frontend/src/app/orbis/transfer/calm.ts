/**
 * TRANSFER INTO ORBIS — LONG WORK IN SHORT PIECES, so that the page answers while a big world is looked through: after `SLICE` ms the browser gets
 * its turn. Not by a timer: those are held back in a tab nobody looks at.
 */

export const SLICE = 12;
/** How much is done, 0 to 1. */
export type Told = (share: number) => void;

const turn = (): Promise<void> => new Promise((done) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); done(); };
  c.port2.postMessage(0);
});

/** `await pause(share)` in a loop: lets the browser in when its time has come, else goes straight on. */
export function calmly(told: Told = () => undefined): (share: number) => Promise<void> | undefined {
  let since = performance.now();
  return (share) => {
    if (performance.now() - since < SLICE) return undefined;
    told(share);
    return turn().then(() => { since = performance.now(); });
  };
}

/** Work written as a generator that says between its steps how far it is: at once, or in short pieces. */
export function atOnce<X>(work: Generator<number, X, void>): X {
  for (;;) { const step = work.next(); if (step.done === true) return step.value; }
}
export async function inPieces<X>(work: Generator<number, X, void>, told?: Told): Promise<X> {
  const pause = calmly(told);
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
    const wait = pause(step.value);
    if (wait !== undefined) await wait;
  }
}
