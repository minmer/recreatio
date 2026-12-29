/**
 * 2026-12-29 — WHAT A TAB REMEMBERS OF ONE ACCOUNT, FORGOTTEN WHEN IT LEAVES.
 *
 * A module that keeps opened answers in memory says here how to forget them. `App.tsx` calls `forgetHeld` when somebody signs out and
 * when another account signs in. A session that only ran out forgets nothing (unsaved takes and notes wait for the same person). So nobody keeps a list of caches by hand, and a module that was never loaded has nothing to forget.
 */
const held = new Set<() => void>();

/** Call once, at the top level of the module that keeps something. */
export function forgetOnLeaving(forget: () => void): void {
  held.add(forget);
}

/** Everything kept of the account that goes. One that fails does not stop the others. */
export function forgetHeld(): void {
  for (const forget of held) {
    try { forget(); } catch { /* the next one */ }
  }
}
