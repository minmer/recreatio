/**
 * 2026-12-27 — WHAT KEEPS THE PAGE BUSY, by name. A browser tells that a task blocked the page, but not which work it was; the heavy
 * calculations therefore carry a short name (`step`), and the map's telemetry (`cogita/worldmap/wmTelemetry.ts`) reads which of them
 * ran in the blocking tasks. Only names from the code and times, kept in memory; nothing is stored or sent from here.
 * Also here: giving way (`Pace`) — a long calculation in pieces, so that the browser draws and hears taps in between.
 * Runs outside a browser too (the import check of the service): no clock and no document are asked for blindly.
 */

export interface Step { readonly name: string; readonly from: number; readonly to: number; /** without the named steps inside it */ readonly self: number }

const clock = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());
const WORTH_MS = 8;
const MOST = 600;
let steps: Step[] = [];
let inside = 0;

function keep(name: string, from: number, to: number, self: number): void {
  if (self < WORTH_MS) return;
  if (steps.length >= MOST) steps = steps.slice(MOST / 2);
  steps.push({ name, from, to, self });
}

/** Runs one synchronous calculation under its name (of an async one only the part before its first pause counts). */
export function step<R>(name: string, run: () => R): R {
  const from = clock(), outer = inside;
  inside = 0;
  try { return run(); } finally {
    const to = clock();
    keep(name, from, to, to - from - inside);
    inside = outer + (to - from);
  }
}

/** Work under a name that ends only now (what runs on by itself after a read). */
export const since = (name: string, from: number): void => { const to = clock(); keep(name, from, to, to - from); };
export const nowMs = clock;

/** The named steps that began before `until`, once (they are forgotten here). */
export function takeSteps(until: number): readonly Step[] {
  const out = steps.filter((s) => s.from <= until);
  steps = steps.filter((s) => s.from > until);
  return out;
}

/** When the person last went to another place inside the app (ms of this page; 0: this is where the page opened). */
let wentAt = 0;
export const lastWent = (): number => wentAt;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('hashchange', () => { wentAt = clock(); });

/* -- Giving way --------------------------------------------------------------------------------------------------------------- */

const later = (): Promise<void> => {
  const s = (globalThis as { readonly scheduler?: { readonly yield?: () => Promise<void> } }).scheduler;
  return s?.yield === undefined ? new Promise((go) => { setTimeout(go, 0); }) : s.yield();
};

/**
 * A long calculation in pieces of `every` ms: `if (pace.due()) await pace.rest();` in its loop. Nothing to give way to outside a
 * browser or in a hidden tab (there timers are slowed down to one a second). `aside`: it is not urgent, whatever else waits goes first.
 */
export class Pace {
  private since = clock();
  private readonly name: string;
  private readonly every: number;
  private readonly aside: boolean;
  constructor(name: string, every: number, aside = false) { this.name = name; this.every = every; this.aside = aside; }
  due(): boolean {
    return clock() - this.since >= this.every && (this.aside || (typeof document !== 'undefined' && !document.hidden));
  }
  async rest(): Promise<void> {
    this.done();
    await (this.aside ? new Promise<void>((go) => { setTimeout(go, 0); }) : later());
    this.since = clock();
  }
  /** The piece that just ended, under its name. */
  done(): void { const to = clock(); keep(this.name, this.since, to, to - this.since); this.since = to; }
}
