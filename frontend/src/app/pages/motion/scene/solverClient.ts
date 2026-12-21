/**
 * 2026-12-21 — THE STEPS OF TIME, SOLVED AWAY FROM THE PAGE: a scene with equations needs nearly all of its time for solving them
 * (a blinker that switches: tens of milliseconds at once on a phone). A worker (`solver.worker.ts`) holds the same scene, solves a
 * little ahead of what is shown and sends every step written down (`UnitStep`); the page plays them into its parts. Everything else —
 * the words for states, events, rules, what is measured over time, the drawing — stays where it was and sees the same values.
 *
 * <b>Whoever changes something is right away right</b>: a change (a wire, a value, „from the start") makes what was solved ahead void
 * (`Program.revision`); the page sends the state as it is now, and the worker goes on from there. Every step also says from which state
 * it began (`Unit.fits`): one that does not fit is not played.
 *
 * <b>Without a worker</b> (an old browser, a check in Node, a worker that fails or says nothing) the page solves by itself as before.
 * Checking an answer never goes this way: it runs the scene from the beginning, on its own.
 */

import { toNum } from '../expr';
import type { Live } from '../liveModel';
import type { Program, RunState } from '../liveRun';
import type { UnitStep } from './unit';

export type SolverRequest =
  | { readonly type: 'scene'; readonly live: Live; readonly fixed: Readonly<Record<string, number>> }
  | { readonly type: 'state'; readonly epoch: number; readonly state: RunState; readonly dt: number; readonly upto: number }
  | { readonly type: 'more'; readonly epoch: number; readonly upto: number };

export type SolverAnswer =
  | { readonly type: 'ready' }
  | { readonly type: 'steps'; readonly epoch: number; readonly steps: readonly UnitStep[]; readonly end: boolean }
  | { readonly type: 'failed'; readonly error: string };

/** What `Program.advance` asks: the next step, `wait` (it is being solved), or `null` — solve it here. */
export interface StepsAhead {
  next(program: Program, dt: number): UnitStep | 'wait' | null;
  /** The step was played; `before`: the program's `revision` before it (what changed in the step itself, the worker did too). */
  played(program: Program, before: number): void;
  /** The worker cannot keep up: the time goes slower than it should. */
  readonly slow: boolean;
}

/** So far ahead (seconds of the wall) — and at most so many steps. */
const AHEAD = 0.25;
const MOST = 400;
/** Waiting longer than this (ms) is slow; without any word for so long, the worker is given up. */
const SLOW = 250;
const SILENT = 6000;
/** So many scenes with a worker at once in one window (a page of many drawings: the rest is solved here). */
const WORKERS = 3;
let working = 0;

interface Port { post(message: SolverRequest): void; close(): void }
/** How a worker is made — `null`: there is none here. The checks put their own in. */
export type MakePort = (hear: (answer: SolverAnswer) => void, failed: () => void) => Port | null;

const workerPort: MakePort = (hear, failed) => {
  try {
    if (typeof Worker === 'undefined') return null;
    const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<SolverAnswer>) => hear(event.data);
    worker.onerror = failed;
    worker.onmessageerror = failed;
    return { post: (m) => worker.postMessage(m), close: () => worker.terminate() };
  } catch { return null; }
};

export class SolverClient implements StepsAhead {
  slow = false;
  /** Is the worker there and answering (for the checks and the drives)? */
  state: 'off' | 'starting' | 'on' | 'given up' = 'off';
  /** How many steps were played from the worker, how many the page solved, how often the worker began anew. */
  readonly count = { played: 0, here: 0, begun: 0 };
  private port: Port | null = null;
  private queue: UnitStep[] = [];
  private epoch = 0;
  private revision = -1;
  private dt = 0;
  private got = 0;
  private taken = 0;
  private asked = 0;
  private ended = false;
  private since = 0;
  private closed = false;

  /** `wake`: steps have come — whoever waits for them may go on. */
  constructor(private readonly live: Live, private readonly fixed: Readonly<Record<string, number>>, private readonly make: MakePort = workerPort, private readonly now: () => number = () => performance.now()) {}

  private start(): void {
    if (this.state !== 'off' || this.closed) return;
    if (working >= WORKERS) return;
    const port = this.make((a) => this.hear(a), () => this.giveUp());
    if (port === null) { this.state = 'given up'; return; }
    working += 1;
    this.port = port;
    this.state = 'starting';
    this.since = this.now();
    try { port.post({ type: 'scene', live: this.live, fixed: this.fixed }); } catch { this.giveUp(); }
  }

  private hear(a: SolverAnswer): void {
    if (this.closed) return;
    if (a.type === 'failed') { this.giveUp(); return; }
    if (a.type === 'ready') { this.state = 'on'; return; }
    if (a.epoch !== this.epoch) return;
    this.queue.push(...a.steps);
    this.got += a.steps.length;
    if (a.steps.length > 0) this.since = 0;
    if (a.end) this.ended = true;
  }

  private giveUp(): void {
    this.drop();
    this.state = 'given up';
    this.slow = false;
  }

  private drop(): void {
    if (this.port !== null) { working -= 1; try { this.port.close(); } catch { /* gone already */ } }
    this.port = null;
    this.queue = [];
  }

  close(): void {
    this.closed = true;
    this.drop();
  }

  next(program: Program, dt: number): UnitStep | 'wait' | null {
    if (this.state === 'off') this.start();
    if (this.state === 'starting' && this.now() - this.since > SILENT) this.giveUp();
    if (this.state !== 'on' || this.port === null) { this.count.here += 1; return null; }
    if (program.revision !== this.revision || dt !== this.dt || (this.queue.length > 0 && Math.abs(this.queue[0]!.t0 - toNum(program.env.t)) > dt * 1e-6)) this.begin(program, dt);
    const step = this.queue[0];
    if (step === undefined) {
      /* It stopped where the page goes on (a rule only the page can judge): one step here, then anew. */
      if (this.ended) { this.revision = -1; this.count.here += 1; return null; }
      const at = this.now();
      if (this.since === 0) this.since = at;
      this.slow = at - this.since > SLOW;
      if (at - this.since > SILENT) { this.giveUp(); this.count.here += 1; return null; }
      return 'wait';
    }
    this.slow = false;
    if (program.world?.scene?.unit?.fits(step) !== true) { this.begin(program, dt); return 'wait'; }
    this.queue.shift();
    this.taken += 1;
    this.count.played += 1;
    this.more(dt, program);
    return step;
  }

  played(program: Program, before: number): void {
    if (this.revision === before) this.revision = program.revision;
  }

  private ahead(dt: number, program: Program): number {
    const speed = (program.sim?.speed ?? 1) * program.pace;
    return Math.max(4, Math.min(MOST, Math.ceil((AHEAD * Math.max(speed, 0.01)) / dt)));
  }

  private begin(program: Program, dt: number): void {
    this.epoch += 1;
    this.queue = [];
    this.got = 0;
    this.taken = 0;
    this.ended = false;
    this.dt = dt;
    this.count.begun += 1;
    this.asked = this.ahead(dt, program);
    /* What stood still is up to date: the page settled it when it changed. */
    this.revision = program.revision;
    this.port?.post({ type: 'state', epoch: this.epoch, state: program.runState(), dt, upto: this.asked });
  }

  private more(dt: number, program: Program): void {
    const want = this.taken + this.ahead(dt, program);
    if (this.ended || want - this.asked < 4) return;
    this.asked = want;
    this.port?.post({ type: 'more', epoch: this.epoch, upto: want });
  }
}
