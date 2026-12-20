/**
 * 2026-12-20 — WHAT LOADS RIGHT NOW, as data, for every part of the app (first built for the world map, `cogita/worldmap/worldLoad.ts`,
 * 2026-12-19). A load is a few PHASES, each read from what really happens — never a timer, never an invented percentage:
 * <code>
 *   status     waiting / now / done / failed / not needed
 *   fraction   a real part (0..1) where something is counted (messages opened, entries opened), otherwise `null`
 * </code>
 * A SESSION per screen (`sessionOf`) keeps when the load began — a load under `SHOW_AFTER_MS` shows nothing at all —, whether the
 * panel is already up (a hand-over between two components never flashes it again) and each phase's measured time.
 * Drawn by `ui/LoadPanel.tsx`. Pure apart from the small session table.
 */

export type PhaseStatus = 'wait' | 'now' | 'done' | 'failed' | 'skip';

/** What the session needs to know of a phase. */
export interface PhaseLike<Id extends string = string> { readonly id: Id; readonly status: PhaseStatus }

/** The panel shows only when a load takes longer than this (ms). */
export const SHOW_AFTER_MS = 300;
/** Its fade-out (ms; reduced motion: none). */
export const FADE_MS = 250;

export const allDone = (phases: readonly PhaseLike[]): boolean => phases.every((p) => p.status === 'done' || p.status === 'skip');
/** The phase to speak of: what failed first, otherwise what loads now. */
export const currentPhase = <P extends PhaseLike>(phases: readonly P[]): P | null =>
  phases.find((p) => p.status === 'failed') ?? phases.find((p) => p.status === 'now') ?? null;
/** A counted part, or `null` when there is nothing to count. */
export const partOf = (done: number, total: number | null): number | null => (total === null || total <= 0 ? null : Math.max(0, Math.min(1, done / total)));

export interface LoadSession {
  readonly startedAt: number;
  /** The panel became visible (a later mount of it shows at once, without the delay and without fading in again). */
  shown: boolean;
  /** The load is over: the next mount begins a new session. */
  finished: boolean;
  /** When each phase was first seen `now` and first seen done (ms since the epoch) — the measured times of the panel. */
  readonly times: Record<string, { from: number; to: number | null } | undefined>;
  mounted: number;
  lastSeen: number;
}

const SESSIONS = new Map<string, LoadSession>();
/** A hand-over between two loading components (one unmounts, the next mounts) stays one session for this long. */
const HANDOVER_MS = 1500;

/** The session of `id` now (a new one after a finished load or when nothing showed it for a while). */
export function sessionOf(id: string, now: number = Date.now()): LoadSession {
  const had = SESSIONS.get(id);
  if (had !== undefined && !had.finished && (had.mounted > 0 || now - had.lastSeen < HANDOVER_MS)) return had;
  const made: LoadSession = { startedAt: now, shown: false, finished: false, times: {}, mounted: 0, lastSeen: now };
  SESSIONS.set(id, made);
  return made;
}

/** Note the phases as they stand (first `now`, first done) — the measured times. */
export function notePhases(s: LoadSession, phases: readonly PhaseLike[], now: number = Date.now()): void {
  for (const p of phases) {
    const t = s.times[p.id];
    if (p.status === 'now' && t === undefined) s.times[p.id] = { from: now, to: null };
    if ((p.status === 'done' || p.status === 'skip') && (t === undefined || t.to === null)) s.times[p.id] = { from: t?.from ?? now, to: now };
  }
}

/** The measured time of a phase (ms) once it is done; null otherwise or when it was done before it was ever seen loading. */
export function phaseMs(s: LoadSession, id: string): number | null {
  const t = s.times[id];
  return t === undefined || t.to === null ? null : t.to - t.from;
}

/** Whether the panel is visible at `now`: already shown, or the load runs longer than `SHOW_AFTER_MS`. */
export const layerVisible = (s: LoadSession, now: number = Date.now()): boolean => s.shown || now - s.startedAt >= SHOW_AFTER_MS;

/** For checks: forget every session. */
export const resetSessions = (): void => { SESSIONS.clear(); };
