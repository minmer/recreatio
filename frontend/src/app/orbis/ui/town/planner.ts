/** ORBIS TOWN — WHICH CITY IS PLANNED NEXT: always the one that is asked for first now, in a worker; where none can be had or it fails, here instead. */

import { layTown, type TownPlan, type TownQuarter } from './plan';
import type { PlanAsked, PlanMade } from './plan.worker';
import { planWorker } from './spawn';

export class Planner {
  private readonly workers: { readonly w: Worker; busy: number }[] = [];
  private readonly under = new Set<number>();
  private readonly done = new Set<number>();
  private alone = typeof Worker === 'undefined'; private timer = 0; private over = false;
  constructor(private readonly quarters: (n: number) => readonly TownQuarter[], private readonly made: (n: number, plan: TownPlan) => void, private readonly most: number) {}

  /** These are wanted, the most urgent first. Called for every picture, so it has to be cheap. */
  ask(list: readonly number[]): void {
    if (this.over) return;
    for (const n of list) {
      if (this.done.has(n) || this.under.has(n)) continue;
      if (this.alone) { if (this.timer === 0) this.timer = window.setTimeout(() => { this.timer = 0; if (!this.over && !this.done.has(n)) this.take(n, layTown(this.quarters(n))); }, 30); return; }
      let free = this.workers.find((o) => o.busy < 0);
      if (free === undefined) { if (this.workers.length >= this.most) return; const made = this.start(); if (made === null) { this.alone = true; this.ask(list); return; } free = made; }
      free.busy = n; this.under.add(n); free.w.postMessage({ n, quarters: this.quarters(n) } satisfies PlanAsked);
    }
  }
  private start(): { readonly w: Worker; busy: number } | null {
    try {
      const o = { w: planWorker(), busy: -1 }; this.workers.push(o);
      o.w.onmessage = (e: MessageEvent<PlanMade>) => { o.busy = -1; this.take(e.data.n, e.data.plan); };
      const fail = (): void => { this.alone = true; for (const k of this.workers) k.w.terminate(); this.workers.length = 0; this.under.clear(); this.made(-1, null as never); };
      o.w.onerror = (e) => { e.preventDefault(); fail(); }; o.w.onmessageerror = fail;
      return o;
    } catch { return null; }
  }
  private take(n: number, plan: TownPlan): void { if (this.over) return; this.under.delete(n); this.done.add(n); this.made(n, plan); }
  end(): void { this.over = true; window.clearTimeout(this.timer); for (const o of this.workers) o.w.terminate(); this.workers.length = 0; }
}
