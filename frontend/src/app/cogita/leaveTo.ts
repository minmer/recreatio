/*
  2026-12-23 (WORKBENCH-ORDER.md C.5 "Back goes one step outwards", C.7 "the tabs are doors into the same stage") — OUT OF A PLACE THE
  WAY IT CAME: when its entry came from another address (`CogitaHome.tsx` `go` and „Ucz się" (`learnHere/LearnHere.tsx`) note
  `cgFrom`), the history goes back there — no second entry, and Back afterwards does not open the place again; opened by its own
  address, `back` takes over its entry. Left because another address came (a link inside it), that address is simply shown.
  2026-12-25 (Cogita package 4) — moved here from `CogitaHome.tsx` for the world's way back (`WorldScreen.tsx`); `expect`: go back in
  the history only when the entry came from exactly that address (else `back` takes over the entry).
*/

let leaving = false;

/**
 * 2026-12-26 — A STEP INSIDE THE SAME PLACE that has an address of its own (a task of a laboratory, `arkusze/<id>/zadania/<task>`): a new
 * entry of the history that keeps the place's own step. A plain change of the address would look like Back to the stage, and the learner
 * would stand on the map instead of in the task.
 */
export function stepInside(hash: string): void {
  if (window.location.hash === hash) return;
  window.history.pushState(window.history.state, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function leaveTo(back: string, expect?: string): void {
  if (leaving) return;
  const from = (window.history.state as { cgFrom?: unknown } | null)?.cgFrom;
  if (typeof from !== 'string' || from === '' || (expect !== undefined && from !== expect)) { window.location.replace(back); return; }
  /* Back until the address is another one: below the place's own entry may lie steps it laid before a reload (same address). */
  leaving = true;
  const own = window.location.hash;
  let left = 6;
  const done = () => { leaving = false; window.removeEventListener('popstate', on); window.clearTimeout(timer); };
  const on = () => { if (window.location.hash === own && (left -= 1) > 0) window.history.back(); else done(); };
  const timer = window.setTimeout(done, 3000);
  window.addEventListener('popstate', on);
  window.history.back();
}
