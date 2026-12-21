/**
 * THE SOLVER OF A SCENE — any equations a kit writes down, all at once: f(x) = 0 for a few dozen unknowns x
 * (potentials, currents, temperatures, concentrations, states at the end of a small step of time). It knows nothing
 * about what they mean; `unit.ts` builds the system from the parts and their kits.
 *
 * <b>Newton with damping</b>: the equations are straightened out at the present point (derivatives by a small
 * difference, only where an equation reads an unknown), the linear system is solved (`linear.ts`), and the step is
 * shortened until it really comes closer — measured by how far the next step would go, so it does not matter in
 * which units an equation is written. While that works well the same straight lines are used again (also in the next step
 * of time): that is most of the speed. Where it gets stuck (a steep curve far away), the same equations are reached
 * on a ramp: from "satisfied as it stands" to the real ones.
 *
 * <b>When the equations do not determine everything</b> (two ideal paths side by side, a part that touches nothing) the
 * system says what is taken instead (`choose`: flows share equally, a loose part stands at 0). <b>When they contradict
 * each other</b> (an ideal battery bridged by an ideal wire) one part has to give up its equation and carries nothing;
 * which parts took part is reported (`conflicts`) — a state of the scene, never a crash.
 */

import { analyse, Factor } from './linear';

export interface System {
  readonly n: number;
  /** The present values — the solver writes them through `write`. */
  readonly x: Float64Array;
  /** A typical size of every unknown. */
  readonly scale: Float64Array;
  /** Per equation the unknowns it can depend on, per unknown the equations that depend on it. */
  readonly reads: readonly (readonly number[])[];
  readonly readBy: readonly (readonly number[])[];
  write(j: number, value: number): void;
  /** Recalculate what depends on unknown j (remembering what was there) — and put it back. */
  follow(j: number): void;
  back(j: number): void;
  /** Recalculate everything that depends on the unknowns. */
  followAll(): void;
  residual(i: number): number;
  /** How large the two sides of equation i are (to see whether a residual is nothing). */
  size(i: number): number;
  /** What is taken when the direction `z` of the unknowns is not determined: this combination is 0. */
  choose(z: Float64Array): Float64Array;
  /** Which of these equations can be given up, and the unknown that is then 0 — `null`: none of them. */
  yields(rows: readonly number[]): { readonly row: number; readonly zero: number } | null;
}

export interface Conflict { readonly rows: readonly number[]; readonly row: number; readonly zero: number }

const TOLERANCE = 1e-8;

export class Solver {
  /** Equations replaced by "this combination of unknowns is 0" — because they repeat the others, or were given up. */
  private readonly patches = new Map<number, Float64Array>();
  private readonly spare = new Set<number>();
  conflicts: Conflict[] = [];
  private factor: Factor | null = null;
  /** The factor holds the straight lines of some earlier point (good enough until it is not). */
  private ready = false;
  private readonly a: Float64Array;
  private readonly f: Float64Array;
  private readonly g: Float64Array;
  private readonly d: Float64Array;
  private readonly d2: Float64Array;
  private readonly x0: Float64Array;
  private offset: Float64Array | null = null;
  /** How often the equations were straightened out, and how many steps it took (for the checks). */
  work = { jacobians: 0, iterations: 0 };

  constructor(private readonly sys: System) {
    const n = sys.n;
    this.a = new Float64Array(n * n);
    this.f = new Float64Array(n);
    this.g = new Float64Array(n);
    this.d = new Float64Array(n);
    this.d2 = new Float64Array(n);
    this.x0 = new Float64Array(n);
  }

  /** Forget what was given up, chosen and learned (something about the parts changed). */
  forget(): void {
    if (this.patches.size > 0) { this.patches.clear(); this.spare.clear(); this.factor = null; }
    this.conflicts = [];
    this.ready = false;
  }

  /** The straight lines are no longer those of this problem (another length of step). */
  stale(): void {
    this.ready = false;
  }

  private put(j: number, v: number): void {
    this.sys.x[j] = v;
    this.sys.write(j, v);
  }

  private one(i: number): number {
    const patch = this.patches.get(i);
    if (patch !== undefined) { let s = 0; for (let j = 0; j < this.sys.n; j += 1) if (patch[j] !== 0) s += patch[j]! * this.sys.x[j]!; return s; }
    const v = this.sys.residual(i);
    return this.offset === null ? v : v - this.offset[i]!;
  }

  private evaluate(into: Float64Array): boolean {
    this.sys.followAll();
    let ok = true;
    for (let i = 0; i < this.sys.n; i += 1) { const v = this.one(i); into[i] = v; if (!(Math.abs(v) < 1e150)) ok = false; }
    return ok;
  }

  private jacobian(): void {
    const { n, x, scale, readBy } = this.sys;
    const { a, f } = this;
    this.work.jacobians += 1;
    a.fill(0);
    for (let j = 0; j < n; j += 1) {
      const was = x[j]!;
      const next = was + 1e-6 * Math.max(Math.abs(was), scale[j]!);
      const step = next - was;
      this.put(j, next);
      this.sys.follow(j);
      for (const i of readBy[j]!) if (!this.patches.has(i)) {
        const slope = (this.one(i) - f[i]!) / step;
        a[i * n + j] = Number.isFinite(slope) ? slope : 0;
      }
      this.put(j, was);
      this.sys.back(j);
    }
    for (const [i, patch] of this.patches) for (let j = 0; j < n; j += 1) a[i * n + j] = patch[j]!;
  }

  private makeFactor(): void {
    const reads = this.sys.reads.map((r, i) => {
      const patch = this.patches.get(i);
      return patch === undefined ? r : Array.from(patch).flatMap((v, j) => (v === 0 ? [] : [j]));
    });
    this.factor = new Factor(this.sys.n, reads, this.sys.scale);
  }

  private replace(row: number, by: Float64Array): void {
    this.patches.set(row, by);
    for (let j = 0; j < this.sys.n; j += 1) this.a[row * this.sys.n + j] = by[j]!;
    this.f[row] = this.one(row);
  }

  /** The straight lines at the present point (f is up to date), what is not determined chosen, what contradicts itself given up. */
  private linear(): boolean {
    this.jacobian();
    const { n, x, scale } = this.sys;
    if (this.factor === null) this.makeFactor();
    for (let round = 0; round <= n; round += 1) {
      if (this.factor!.factor(this.a)) { this.ready = true; return true; }
      const why = analyse(this.a, n, scale);
      if (why.rank === n) return false;
      let gave = false;
      for (const { y } of why.repeated) {
        /* J·d = −f can only be solved when every repeated combination of the equations gives 0 on the right as well. */
        let sum = 0;
        let size = 0;
        const rows: number[] = [];
        for (let i = 0; i < n; i += 1) {
          if (y[i] === 0) continue;
          rows.push(i);
          sum += y[i]! * this.f[i]!;
          let part = Math.abs(this.f[i]!);
          for (let j = 0; j < n; j += 1) part = Math.max(part, Math.abs(this.a[i * n + j]! * x[j]!));
          size += Math.abs(y[i]!) * part;
        }
        if (Math.abs(sum) <= 1e-9 * size || Math.abs(sum) < 1e-14) continue;
        const give = this.sys.yields(rows.filter((i) => !this.patches.has(i)));
        if (give === null) return false;
        const zero = new Float64Array(n);
        zero[give.zero] = 1;
        this.replace(give.row, zero);
        this.conflicts.push({ rows, row: give.row, zero: give.zero });
        gave = true;
        break;
      }
      if (!gave) {
        why.free.forEach((z, k) => {
          const { row, y } = why.repeated[k]!;
          const own = this.patches.has(row) ? [...y].findIndex((v, i) => v !== 0 && !this.patches.has(i)) : row;
          if (own < 0) return;
          this.replace(own, this.sys.choose(z));
          this.spare.add(own);
        });
      }
      this.makeFactor();
    }
    return false;
  }

  private size(d: Float64Array): number {
    const { n, x, scale } = this.sys;
    let m = 0;
    for (let j = 0; j < n; j += 1) { const v = Math.abs(d[j]!) / Math.max(Math.abs(x[j]!), scale[j]!); if (!(v <= m)) m = v; }
    return m;
  }

  private direction(from: Float64Array, into: Float64Array): number {
    const { n } = this.sys;
    for (let i = 0; i < n; i += 1) into[i] = -from[i]!;
    this.factor!.solve(into, into === this.d ? this.d : this.d2);
    return this.size(into);
  }

  private newton(max: number): boolean {
    const { n, x } = this.sys;
    const { f, g, d, d2, x0 } = this;
    if (!this.evaluate(f)) return false;
    let fresh = false;
    if (!this.ready) { if (!this.linear()) return false; fresh = true; }
    let far = this.direction(f, d);
    let lambda = 1;
    for (let it = 0; it < max; it += 1) {
      this.work.iterations += 1;
      if (!Number.isFinite(far)) { if (fresh || !this.linear()) return false; fresh = true; far = this.direction(f, d); if (!Number.isFinite(far)) return false; }
      for (let j = 0; j < n; j += 1) x0[j] = x[j]!;
      if (far < TOLERANCE) {
        for (let j = 0; j < n; j += 1) this.put(j, x0[j]! + d[j]!);
        if (this.evaluate(f)) return true;
        for (let j = 0; j < n; j += 1) this.put(j, x0[j]!);
        return this.evaluate(f);
      }
      lambda = Math.min(1, lambda * 4);
      for (;;) {
        for (let j = 0; j < n; j += 1) this.put(j, x0[j]! + lambda * d[j]!);
        const near = this.evaluate(g) ? this.direction(g, d2) : Infinity;
        if (near <= (1 - lambda / 4) * far) {
          f.set(g);
          if (near <= 0.2 * far) { d.set(d2); far = near; fresh = false; }
          else { if (!this.linear()) return false; fresh = true; far = this.direction(f, d); }
          break;
        }
        if (!fresh) {
          /* The old straight lines no longer help: new ones at the point before. */
          for (let j = 0; j < n; j += 1) this.put(j, x0[j]!);
          this.evaluate(f);
          if (!this.linear()) return false;
          fresh = true;
          far = this.direction(f, d);
          break;
        }
        lambda /= lambda > 0.1 ? 2 : 4;
        if (lambda < 1e-7) {
          for (let j = 0; j < n; j += 1) this.put(j, x0[j]!);
          this.evaluate(f);
          return far < 1e-6;
        }
      }
    }
    return false;
  }

  /** Are the equations that were left out (they repeated the others) still true? Else the parts hang together differently now. */
  private spareHold(): boolean {
    for (const i of this.spare) if (Math.abs(this.sys.residual(i)) > 1e-7 * this.sys.size(i) + 1e-14) return false;
    return true;
  }

  private direct(max: number): boolean {
    if (this.conflicts.length > 0) this.forget();
    if (this.newton(max) && this.spareHold()) return true;
    if (this.patches.size === 0) return false;
    this.forget();
    return this.newton(max) && this.spareHold();
  }

  /** Solve from the present values. `patient`: also on a ramp when the direct way gets stuck. `false`: nothing found (the values are as before). */
  solve(patient: boolean): boolean {
    const { n, x } = this.sys;
    if (n === 0) return true;
    const start = Float64Array.from(x);
    this.offset = null;
    if (this.direct(patient ? 80 : 20)) return true;
    const restore = () => { for (let j = 0; j < n; j += 1) this.put(j, start[j]!); };
    restore();
    this.forget();
    if (!patient) { this.sys.followAll(); return false; }
    const gap = new Float64Array(n);
    if (!this.evaluate(gap)) { this.sys.followAll(); return false; }
    const offset = new Float64Array(n);
    let s = 0;
    let step = 0.25;
    for (let k = 0; k < 400 && s < 1; k += 1) {
      const to = Math.min(1, s + step);
      const before = Float64Array.from(x);
      for (let i = 0; i < n; i += 1) offset[i] = (1 - to) * gap[i]!;
      this.offset = offset;
      if (this.newton(25)) { s = to; step *= 2; continue; }
      for (let j = 0; j < n; j += 1) this.put(j, before[j]!);
      this.ready = false;
      step /= 4;
      if (step < 1e-7) break;
    }
    this.offset = null;
    if (s >= 1) { this.evaluate(this.f); return true; }
    restore();
    this.forget();
    this.sys.followAll();
    return false;
  }
}
