/** Runs `go` after the next painted frame (a hidden tab paints none: after a moment then). Returns the way to stop. */
export const afterPaint = (go: () => void): (() => void) => {
  let done = false, tm = 0;
  const run = () => { if (done) return; done = true; window.clearTimeout(tm); go(); };
  const frame = window.requestAnimationFrame(() => { window.setTimeout(run, 0); });
  tm = window.setTimeout(run, 250);
  return () => { done = true; window.cancelAnimationFrame(frame); window.clearTimeout(tm); };
};
