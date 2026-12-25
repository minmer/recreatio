/**
 * 2026-12-25 — TAKES THIS TAB IS STILL RECORDING OR SAVING (documentation/CANTORIUM.md "Recording engine"): their chunks lie in the
 * recording folder like a crashed take's, so the recovery prompt (`ui/Recovery.tsx`) leaves them alone until the record mode has
 * saved them (or given them up). Module state of this tab.
 */

const busy = new Set<string>();

export const holdTake = (takeId: string): void => { busy.add(takeId.toLowerCase()); };
export const releaseTake = (takeId: string): void => { busy.delete(takeId.toLowerCase()); };
export const takeInFlight = (takeId: string): boolean => busy.has(takeId.toLowerCase());
