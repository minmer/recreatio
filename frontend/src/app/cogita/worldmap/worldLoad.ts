/**
 * 2026-12-19 (owner: „show that the world itself is loading, then what the person has; say what loads right now; no way into the
 * world before everything is there") — THE WORLD SCREEN'S LOADING, as data. Four real phases, each read from what really happens
 * (never a timer, never a fake percentage):
 * <code>
 *   world      the base's entries (the store: the kept copy, the server, opening every entry — counted) and the questions made of them
 *   map        the map's program (a lazy bundle), then the world, its lines and the island laid out (one synchronous block, timed)
 *   progress   the person's answers (the learner: counted pages), then read into the world model (needs the map: regions, levels)
 *   draw       the first picture actually drawn: the 2D canvas, and with full graphics the first verified GPU frame of the 3D map
 * </code>
 * `phasesOf` turns the facts into the four lines the layer shows (`WorldLoading.tsx`); the gate opens when every phase is done or
 * not needed (`allDone`). A session per world screen (`sessionOf`) keeps when the load began (no layer for fast loads: `SHOW_AFTER_MS`),
 * whether the layer is already visible (a hand-over between the components that load never flashes it again) and each phase's
 * measured time. Pure apart from the small session table; `scripts/app-wm-loading-check.mjs` reads it directly.
 */

export type PhaseId = 'world' | 'map' | 'progress' | 'draw';
export type PhaseStatus = 'wait' | 'now' | 'done' | 'failed' | 'skip';
export const PHASES: readonly PhaseId[] = ['world', 'map', 'progress', 'draw'];

/** The layer shows only when a load takes longer than this (ms). */
export const SHOW_AFTER_MS = 300;
/** The layer's fade-out (ms; reduced motion: none). */
export const FADE_MS = 250;

/** What one producer knows (each level of the screen fills what it can; the rest stays at its default). */
export interface LoadFacts {
  /** The store of the base: still opening (`step`), failed before anything was there, the number of entries once open. */
  readonly store: { readonly loaded: boolean; readonly opening: { readonly step: 'copy' | 'fetch' | 'open'; readonly done: number; readonly total: number } | null; readonly failed: string | null; readonly entries: number };
  /** The questions of the base: not asked yet, being made, their number, or failed. */
  readonly cards: 'wait' | 'busy' | 'failed' | number;
  /** The map's program (the lazy bundle of the world screen). */
  readonly code: 'wait' | 'busy' | 'done' | 'failed';
  /** The world, its lines and the island: towers and regions once built; `ms` the measured time of the build. */
  readonly map: 'wait' | 'busy' | 'failed' | { readonly towers: number; readonly regions: number; readonly ms: number };
  /** The person's progress. `none`: nobody learns here (an author's preview, the directory, a class's choice). */
  readonly learner:
    | { readonly status: 'none' }
    /** Not started yet (the store opens first). */
    | { readonly status: 'wait' }
    | { readonly status: 'class' }
    | { readonly status: 'loading'; readonly done: number; readonly total: number | null }
    | { readonly status: 'ready'; readonly answers: number }
    | { readonly status: 'failed'; readonly error: string };
  /** The world model has read the person's answers (it needs the built map: regions and levels). */
  readonly model: 'wait' | 'ready';
  /** The picture: nothing yet, the 2D canvas painted while the 3D map still loads, or a first frame that stays. */
  readonly draw: 'wait' | 'gpu' | 'done';
  /** No network: the kept copies are used. */
  readonly offline: boolean;
}

export const NO_FACTS: LoadFacts = {
  store: { loaded: false, opening: null, failed: null, entries: 0 }, cards: 'wait', code: 'wait', map: 'wait',
  learner: { status: 'wait' }, model: 'wait', draw: 'wait', offline: false
};

/** A text of the layer: a key of `cogitaWorldLoad` and its values. */
export interface Line { readonly key: string; readonly vars?: Readonly<Record<string, string | number>> }

export interface Phase {
  readonly id: PhaseId;
  readonly status: PhaseStatus;
  /** What loads right now (or what was loaded, or what failed). */
  readonly line: Line;
  /** A real fraction (0..1) where the loader counts; null: an indeterminate bar while `now`. */
  readonly fraction: number | null;
}

const frac = (done: number, total: number | null): number | null => (total === null || total <= 0 ? null : Math.max(0, Math.min(1, done / total)));

export function phasesOf(f: LoadFacts): Phase[] {
  /* 1. The world: the store, then the questions made of its entries. */
  const s = f.store;
  const world: Phase = s.failed !== null && !s.loaded ? { id: 'world', status: 'failed', line: { key: 'line.storeFailed', vars: { error: s.failed } }, fraction: null }
    : f.cards === 'failed' ? { id: 'world', status: 'failed', line: { key: 'line.cardsFailed' }, fraction: null }
    : !s.loaded ? (s.opening?.step === 'open'
      ? { id: 'world', status: 'now', line: { key: 'line.opening', vars: { done: s.opening.done, total: s.opening.total } }, fraction: frac(s.opening.done, s.opening.total) }
      : { id: 'world', status: 'now', line: { key: s.opening?.step === 'copy' ? 'line.copy' : 'line.fetch' }, fraction: null })
    : typeof f.cards === 'number' ? { id: 'world', status: 'done', line: { key: 'line.worldDone', vars: { entries: s.entries, cards: f.cards } }, fraction: 1 }
    : { id: 'world', status: 'now', line: { key: 'line.cards', vars: { entries: s.entries } }, fraction: null };

  /* 2. The map: its program (in parallel with the world), then the build — which needs the questions. */
  const m = f.map;
  const map: Phase = f.code === 'failed' ? { id: 'map', status: 'failed', line: { key: 'line.codeFailed' }, fraction: null }
    : m === 'failed' ? { id: 'map', status: 'failed', line: { key: 'line.mapFailed' }, fraction: null }
    : typeof m === 'object' ? { id: 'map', status: 'done', line: { key: 'line.mapDone', vars: { towers: m.towers, regions: m.regions } }, fraction: 1 }
    : m === 'busy' ? { id: 'map', status: 'now', line: { key: 'line.island' }, fraction: null }
    : f.code === 'busy' ? { id: 'map', status: 'now', line: { key: 'line.code' }, fraction: null }
    : f.code === 'done' ? (world.status === 'done' ? { id: 'map', status: 'now', line: { key: 'line.island' }, fraction: null } : { id: 'map', status: 'now', line: { key: 'line.codeDone' }, fraction: null })
    : { id: 'map', status: 'wait', line: { key: 'line.mapWait' }, fraction: null };

  /* 3. The person's progress: the answers, then read into the world model (which needs the map). */
  const l = f.learner;
  const progress: Phase = l.status === 'none' ? { id: 'progress', status: 'skip', line: { key: 'line.noLearner' }, fraction: null }
    : l.status === 'failed' ? { id: 'progress', status: 'failed', line: { key: 'line.learnerFailed', vars: { error: l.error } }, fraction: null }
    : l.status === 'wait' ? { id: 'progress', status: 'wait', line: { key: 'line.progressWait' }, fraction: null }
    : l.status === 'class' ? { id: 'progress', status: 'now', line: { key: 'line.class' }, fraction: null }
    : l.status === 'loading' ? { id: 'progress', status: 'now', line: l.total === null ? { key: 'line.answersOpen', vars: { done: l.done } } : { key: 'line.answers', vars: { done: Math.min(l.done, l.total), total: l.total } }, fraction: frac(l.done, l.total) }
    : f.model === 'ready' ? { id: 'progress', status: 'done', line: { key: 'line.progressDone', vars: { count: l.answers } }, fraction: 1 }
    : map.status === 'done' ? { id: 'progress', status: 'now', line: { key: 'line.model' }, fraction: null }
    : { id: 'progress', status: 'now', line: { key: 'line.modelWait', vars: { count: l.answers } }, fraction: null };

  /* 4. The picture: only once the map is built. */
  const draw: Phase = f.draw === 'done' ? { id: 'draw', status: 'done', line: { key: 'line.drawn' }, fraction: 1 }
    : map.status !== 'done' ? { id: 'draw', status: 'wait', line: { key: 'line.drawWait' }, fraction: null }
    : f.draw === 'gpu' ? { id: 'draw', status: 'now', line: { key: 'line.gpu' }, fraction: null }
    : { id: 'draw', status: 'now', line: { key: 'line.canvas' }, fraction: null };
  return [world, map, progress, draw];
}

export const allDone = (phases: readonly Phase[]): boolean => phases.every((p) => p.status === 'done' || p.status === 'skip');

/* -- The session of one world screen ------------------------------------------------------------------------------------------- */

export interface LoadSession {
  readonly startedAt: number;
  /** The layer became visible (a later mount of it shows at once, without the delay and without fading in again). */
  shown: boolean;
  /** The gate opened: the next mount begins a new session. */
  finished: boolean;
  /** When each phase was first seen `now` and first seen done (ms since the epoch) — the measured times of the layer. */
  readonly times: Partial<Record<PhaseId, { from: number; to: number | null }>>;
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
export function notePhases(s: LoadSession, phases: readonly Phase[], now: number = Date.now()): void {
  for (const p of phases) {
    const t = s.times[p.id];
    if (p.status === 'now' && t === undefined) s.times[p.id] = { from: now, to: null };
    if ((p.status === 'done' || p.status === 'skip') && (t === undefined || t.to === null)) s.times[p.id] = { from: t?.from ?? now, to: now };
  }
}

/** The measured time of a phase (ms) once it is done; null otherwise or when it was done before it was ever seen loading. */
export function phaseMs(s: LoadSession, id: PhaseId): number | null {
  const t = s.times[id];
  return t === undefined || t.to === null ? null : t.to - t.from;
}

/** Whether the layer is visible at `now`: already shown, or the load runs longer than `SHOW_AFTER_MS`. */
export const layerVisible = (s: LoadSession, now: number = Date.now()): boolean => s.shown || now - s.startedAt >= SHOW_AFTER_MS;

/** For checks: forget every session. */
export const resetSessions = (): void => { SESSIONS.clear(); };

/** The session id of a base's world screen (`#/workspace/learn/<base>/swiat`): one for every level that loads it. */
export const worldScreenLoadId = (libraryId: string): string => `${libraryId.toLowerCase()}:world`;
