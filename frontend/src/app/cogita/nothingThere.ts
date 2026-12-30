/**
 * "NOTHING WAS LEARNED THERE": what Orbis was told about a learner and an earlier world, kept for a day on this device, so that the service is not asked
 * again and again (`orbis/run/whoHere.ts`). The first answer given there takes it back (`learn.ts`).
 */
const DAY = 86_400_000;
const place = (library: string, line: string): string => `recreatio.orbis.carry-none:${library.toLowerCase()}:${line}`;

export function nothingThere(library: string, line: string, now: number): boolean {
  try { const since = Number(globalThis.localStorage?.getItem(place(library, line)) ?? NaN); return now >= since && now - since < DAY; } catch { return false; }
}
export function noteNothing(library: string, line: string, at: number | null): void {
  try { if (at === null) globalThis.localStorage?.removeItem(place(library, line)); else globalThis.localStorage?.setItem(place(library, line), String(at)); } catch { /* asked again */ }
}
