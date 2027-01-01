/** ORBIS TOWN — WHICH CITY IS PLANNED NEXT: always the one that is asked for first now, in a worker; where none can be had or it fails, here instead. */

import type { TownWorld } from './cities';
import { askFor, planFor, type Ask, type KeptTown } from './kept';
import type { TownPlan } from './plan';
import type { PlanAsked, PlanMade } from './plan.worker';
import { planWorker } from './spawn';

/** Every house has its place already: nothing is to be planned. */
const stands = (a: Ask): boolean => a.kept !== undefined && a.quarters.every((q) => q.towers.every((t) => a.kept!.plan.at.has(t.id)));

export class Planner {
  private readonly workers: { readonly w: Worker; busy: number }[] = [];
  private readonly under = new Set<number>();
  private readonly done = new Set<number>();
  private alone = typeof Worker === 'undefined'; private timer: ReturnType<typeof setTimeout> | 0 = 0; private over = false;
  constructor(private readonly job: (n: number) => Ask, private readonly made: (n: number, plan: TownPlan) => void, private readonly most: number) {}

  /** These are wanted, the most urgent first. Called for every picture, so it has to be cheap. */
  ask(list: readonly number[]): void {
    if (this.over) return;
    for (const n of list) {
      if (this.done.has(n) || this.under.has(n)) continue;
      const job = this.job(n);
      if (this.alone || stands(job)) { if (this.timer === 0) this.timer = setTimeout(() => { this.timer = 0; if (!this.over && !this.done.has(n)) this.take(n, planFor(job)); }, stands(job) ? 0 : 30); return; }
      let free = this.workers.find((o) => o.busy < 0);
      if (free === undefined) { if (this.workers.length >= this.most) return; const made = this.start(); if (made === null) { this.alone = true; this.ask(list); return; } free = made; }
      free.busy = n; this.under.add(n); free.w.postMessage({ n, ask: job } satisfies PlanAsked);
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
  end(): void { this.over = true; clearTimeout(this.timer); for (const o of this.workers) o.w.terminate(); this.workers.length = 0; }
}

/** All cities of a world, for keeping them. `say`: how many are done. Ends with `null` when `stop` says so. */
export function planAll(town: TownWorld, kept: KeptTown | null, variant: number, say: (done: number) => void = () => undefined, stop?: AbortSignal): Promise<ReadonlyMap<number, TownPlan> | null> {
  return new Promise((done) => {
    const plans = new Map<number, TownPlan>(), all = town.cities.map((c) => c.n).sort((a, b) => town.cities[b]!.houses - town.cities[a]!.houses);
    const end = (got: ReadonlyMap<number, TownPlan> | null): void => { planner.end(); done(got); };
    const planner = new Planner((n) => askFor(town, n, kept, variant), (n, plan) => { if (n >= 0) { plans.set(n, plan); say(plans.size); } if (plans.size === all.length) end(plans); else planner.ask(all.filter((k) => !plans.has(k))); }, Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 2)));
    stop?.addEventListener('abort', () => end(null));
    if (all.length === 0) end(plans); else planner.ask(all);
  });
}
