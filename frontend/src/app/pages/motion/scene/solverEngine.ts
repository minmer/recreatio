/**
 * 2026-12-21 — WHAT THE WORKER DOES (`solver.worker.ts`, asked by `solverClient.ts`): the same scene once more, without anything to
 * see; it takes over a state and solves on from there, a few milliseconds at a time, so that a newer state never waits long.
 */

import { Program } from '../liveRun';
import type { UnitStep } from './unit';
import type { SolverAnswer, SolverRequest } from './solverClient';

/** So long (ms) it solves before it sends what it has and looks whether something else was asked. */
const SLICE = 8;

export class SolverEngine {
  private program: Program | null = null;
  private shape = '';
  private epoch = 0;
  private dt = 0;
  private done = 0;
  private upto = 0;
  private runs = false;
  private going = false;

  /** `later`: go on in a moment (after the messages that wait). */
  constructor(private readonly say: (answer: SolverAnswer) => void, private readonly later: (work: () => void) => void, private readonly now: () => number = () => performance.now()) {}

  hear(m: SolverRequest): void {
    try {
      if (m.type === 'scene') {
        this.program = new Program(m.live, { fixed: m.fixed });
        this.shape = '';
        this.say({ type: 'ready' });
        return;
      }
      if (this.program === null) return;
      if (m.type === 'more') { if (m.epoch === this.epoch) this.upto = Math.max(this.upto, m.upto); } else {
        this.epoch = m.epoch;
        this.dt = m.dt;
        this.upto = m.upto;
        this.done = 0;
        this.runs = true;
        this.program.takeState(m.state, m.state.shape === this.shape);
        this.shape = m.state.shape;
      }
      if (!this.going) { this.going = true; this.go(); }
    } catch (e) { this.fail(e); }
  }

  private fail(e: unknown): void {
    this.going = false;
    this.say({ type: 'failed', error: e instanceof Error ? e.message : String(e) });
  }

  private readonly go = (): void => {
    const { program } = this;
    if (program === null) { this.going = false; return; }
    try {
      const steps: UnitStep[] = [];
      const begun = this.now();
      let end = false;
      while (this.runs && this.done < this.upto && this.now() - begun < SLICE) {
        const had = program.world!.revision;
        const { step, runs } = program.recordStep(this.dt);
        if (step === null) { this.runs = false; end = true; break; }
        steps.push(step);
        this.done += 1;
        /* Something about the parts themselves is others now (a rule made one): the next state is taken over whole. */
        if (program.world!.revision !== had) this.shape = '';
        if (!runs) { this.runs = false; end = true; }
      }
      if (steps.length > 0 || end) this.say({ type: 'steps', epoch: this.epoch, steps, end });
      if (this.runs && this.done < this.upto) this.later(this.go); else this.going = false;
    } catch (e) { this.fail(e); }
  };
}
