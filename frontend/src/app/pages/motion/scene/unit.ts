/**
 * 2026-12-20 — THE COMPUTATION UNIT OF A SCENE, RUNNING: from the parts (their ports, the equations of their kits) and
 * the connections between them one system of equations, solved as a whole (`solve.ts`) — still, or step by step in time.
 * Nothing here knows a subject: which quantities there are, what flows and how a part behaves says the kit.
 *
 * <code>
 *   joint        ports joined by connections without a behaviour of their own: they share the value `across`, and what
 *                flows into them adds up to 0
 *   unknowns     the value at every joint, what flows through every branch (and into every port an equation names), the
 *                part's own unknowns, its states at the end of a step
 *   equations    the kit's, one balance per joint, one per state (backward Euler after a jump, else TR-BDF2 with a step
 *                as long as the error allows)
 * </code>
 *
 * The results go into every part: its own names, `plus.v`, `plus.i` at its ports, and for every kit the same words
 * `through`, `across`, `power`, `level`, `reading`. Not an error but a state of the scene (`issues`): a short circuit,
 * an open one, a part that touches nothing. Flows spread over ideal connections side by side equally.
 */

import { toNum, truth, type Env, type Expr } from '../expr';
import { Solver, type Conflict, type System } from './solve';
import type { DomainSpec, ModelSpec } from './unitModel';

export interface ModelRun {
  readonly spec: ModelSpec;
  readonly branches: readonly { readonly from: string; readonly to: string; readonly through: string; readonly across: string; readonly closes: Expr | null }[];
  readonly unknowns: readonly { readonly name: string; readonly start: Expr; readonly scale: number }[];
  readonly equations: readonly { readonly left: Expr; readonly right: Expr }[];
  readonly reading: Expr | null;
}

interface UnitPort { readonly name: string; readonly ref: string; readonly sort: string }

/** A part as the unit sees it: an element or a connection. */
export interface UnitPart {
  readonly id: string;
  readonly env: Env;
  readonly link: boolean;
  /** Where it docks: its ports — for a connection its two ends, `a` and `b`. */
  readonly ports: readonly UnitPort[];
  readonly model: ModelRun | null;
  readonly states: readonly { readonly name: string; readonly rate: Expr; readonly scale: number }[];
}

export interface UnitHost {
  readonly domains: readonly DomainSpec[];
  /** The environment with the clock `t`. */
  readonly clock: Env;
  /** The calculations (`let`) of all parts, in an order in which each stands after what it reads. */
  readonly lets: readonly { readonly env: Env; readonly name: string; readonly expr: Expr }[];
  /** Where a path of a calculation leads (`content>temp` → the environments of what lies in it). */
  reach(env: Env, path: readonly string[]): readonly Env[];
  /** Everything that depends on the time and the states, again (before a step is solved at another time). */
  refresh(): void;
  report(part: string, what: 'equations' | 'noSolution', numbers: Readonly<Record<string, number>>): void;
}

/**
 * 2026-12-21 — ONE STEP OF TIME, WRITTEN DOWN: what a worker solved (`solver.worker.ts`), so that the page only writes it into the
 * parts (`play`) instead of solving it again. `mark` says from which state it began — a step is played only by a unit that stands there.
 */
export interface UnitStep {
  readonly t0: number;
  readonly dt: number;
  readonly mark: readonly unknown[];
  /** The values after every piece of the step (the last one: its end). */
  readonly pieces: readonly { readonly t: number; readonly x: Float64Array }[];
  readonly h: number;
  readonly moved: number;
  readonly ok: boolean;
  /** What the solver chose and gave up (which joints are the zero, what shares its flow, what contradicts itself). */
  readonly loose: readonly number[];
  readonly shared: readonly number[];
  readonly conflicts: readonly Conflict[];
}

export interface UnitIssue { readonly kind: 'short' | 'open' | 'floating' | 'singular'; readonly ids: readonly string[] }

const GAMMA = 2 - Math.SQRT2;
/** Both stages of TR-BDF2 weigh the new rate the same (so the same straight lines serve both). */
const WEIGHT = GAMMA / 2;
const ERROR = (-3 * GAMMA * GAMMA + 4 * GAMMA - 2) / (12 * (2 - GAMMA));
/**
 * The first step after a jump, as a part of a whole one. So short that something standing on an edge (two parts that each
 * want to switch the other off) falls to one side as it does in reality — long steps of this method would hold it there.
 */
const FIRST = 1e-5;
/** How exactly a state is followed in time (of its size). */
const ACCURACY = 2e-3;
/** A value this much smaller than the largest of its kind is rounding: shown as exactly 0. */
const SNAP = 1e-10;
/** The name of what "flows" where a kit says nothing flows. */
const SILENT = '$flow';

type Row =
  | { readonly k: 'joint'; readonly node: number; readonly js: Int32Array; readonly signs: Float64Array }
  | { readonly k: 'equation'; readonly part: number; readonly left: Expr; readonly right: Expr; readonly env: Env }
  | { readonly k: 'state'; readonly part: number; readonly j: number; readonly s: number; readonly rate: Expr; readonly env: Env }
  | { readonly k: 'zero'; readonly part: number; readonly j: number };

interface Branch { readonly part: number; readonly j: number; readonly from: number; readonly to: number; readonly fromRef: number; readonly toRef: number; readonly through: string; readonly across: string; readonly closes: Expr | null; readonly domain: number }

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** Sets that grow together. */
class Groups {
  private readonly up: number[] = [];
  add(): number { this.up.push(this.up.length); return this.up.length - 1; }
  of(a: number): number { const { up } = this; let x = a; while (up[x] !== x) { up[x] = up[up[x]!]!; x = up[x]!; } return x; }
  join(a: number, b: number): void { const x = this.of(a); const y = this.of(b); if (x !== y) this.up[Math.max(x, y)] = Math.min(x, y); }
}

export class Unit {
  issues: readonly UnitIssue[] = [];
  /** Nothing could be found at this moment (the values are those before). */
  stuck = false;
  /** By how much of itself a value changed in the last step, at most — nothing moves any more: the time may stand. */
  moved = 0;
  /** The names whose values change with every solve (what the drawing has to write again). */
  readonly names = new Set<string>();
  readonly hasStates: boolean;
  private readonly nodes: { readonly domain: number; readonly refs: number[]; level: number }[] = [];
  private readonly refs: string[] = [];
  private readonly refIndex = new Map<string, number>();
  private readonly nodeOf: number[] = [];
  private readonly branches: Branch[] = [];
  private readonly rows: Row[] = [];
  private readonly x: Float64Array;
  private readonly scale: Float64Array;
  /** Where the value of an unknown goes: names in the environments of the parts. */
  private readonly outs: { readonly env: Env; readonly key: string; readonly sign: number }[][] = [];
  /** Which branches hang at a joint: their difference follows the joint's value. */
  private readonly touching: { readonly env: Env; readonly key: string; readonly from: number; readonly to: number }[][] = [];
  private readonly isFlow: boolean[] = [];
  /** The joint whose value this unknown is (−1: none). */
  private readonly nodeAt: number[] = [];
  private readonly states: { readonly j: number; readonly part: number; readonly env: Env; readonly name: string; readonly rate: Expr }[] = [];
  private readonly solver: Solver;
  private readonly active: { readonly env: Env; readonly name: string; readonly expr: Expr }[] = [];
  private readonly after: Int32Array[] = [];
  private readonly kept: unknown[] = [];
  /** What the equations, rates and calculations read that is no unknown (and not the time): the parts as they are. */
  private readonly inputs: { readonly env: Env; readonly key: string }[] = [];
  /** The equation of a state: x − base − coef·rate = 0 (coef 0: it stands still). */
  private readonly base: Float64Array;
  private coef = 0;
  private readonly rate0: Float64Array;
  private jump = true;
  private leaped = false;
  /** The length of step that suits at the moment. */
  private h = 0;
  private last: Float64Array | null = null;
  private readonly alone: ReadonlySet<number>;
  private loose: Set<number>;
  private readonly shared = new Set<number>();
  private readonly wires: { readonly part: number; readonly a: number; readonly b: number }[] = [];
  private readonly spreads = new Map<string, { readonly edges: readonly { readonly branch: Branch | null; readonly wire: number }[]; readonly m: Float64Array }>();
  private readonly portFlows: { readonly env: Env; readonly key: string; readonly ref: number }[] = [];
  private issueKey = '';
  private steps = 0;
  /** Is every step written down (in the worker)? The last one. */
  recording = false;
  recorded: UnitStep | null = null;

  constructor(private readonly parts: readonly UnitPart[], private readonly host: UnitHost) {
    const { domains } = host;
    const domainOf = (sort: string): number => domains.findIndex((d) => d.sorts.length === 0 || d.sorts.includes(sort));
    const joined = new Groups();
    const domainAt: number[] = [];
    const refOf = (p: UnitPort): number => {
      const d = domainOf(p.sort);
      if (d < 0) return -1;
      let k = this.refIndex.get(p.ref);
      if (k === undefined) { k = joined.add(); this.refs.push(p.ref); this.refIndex.set(p.ref, k); domainAt.push(d); }
      return k;
    };

    /* 1. The joints: ports of parts with a behaviour, and what ideal connections join. */
    const portRefs = parts.map((p) => p.ports.map((q) => (p.model === null && !p.link && !domains.some((d) => d.sorts.includes(q.sort)) ? -1 : refOf(q))));
    parts.forEach((p, i) => {
      if (!p.link || p.model !== null) return;
      const [a, b] = portRefs[i]!;
      if (a === undefined || b === undefined || a < 0 || b < 0 || domainAt[a] !== domainAt[b]) return;
      joined.join(a, b);
      this.wires.push({ part: i, a, b });
    });
    const nodeOfRoot = new Map<number, number>();
    this.refs.forEach((_r, k) => {
      const root = joined.of(k);
      let n = nodeOfRoot.get(root);
      if (n === undefined) { n = this.nodes.length; nodeOfRoot.set(root, n); this.nodes.push({ domain: domainAt[k]!, refs: [], level: 0 }); }
      this.nodes[n]!.refs.push(k);
      this.nodeOf.push(n);
    });

    /* 2. Which joints hang together through parts — each group of a relative quantity has one joint that is the zero. */
    const group = new Groups();
    this.nodes.forEach(() => group.add());
    parts.forEach((p, i) => {
      if (p.model === null) return;
      const own = portRefs[i]!.filter((r) => r >= 0).map((r) => this.nodeOf[r]!);
      own.forEach((a, k) => own.slice(k + 1).forEach((b) => { if (this.nodes[a]!.domain === this.nodes[b]!.domain) group.join(a, b); }));
    });
    const zero = new Map<number, number>();
    for (const key of ['ground', 'reference'] as const) parts.forEach((p, i) => {
      const at = p.model === null ? -1 : p.ports.findIndex((q) => q.name === p.model!.spec[key]);
      const r = at < 0 ? -1 : portRefs[i]![at]!;
      if (r >= 0 && !zero.has(group.of(this.nodeOf[r]!))) zero.set(group.of(this.nodeOf[r]!), this.nodeOf[r]!);
    });
    const alone = new Set<number>();
    this.nodes.forEach((n, k) => {
      if (!domains[n.domain]!.relative) return;
      const g = group.of(k);
      if (!zero.has(g)) { zero.set(g, k); this.nodes.forEach((_n, m) => { if (group.of(m) === g) alone.add(m); }); }
    });
    const reference = new Set([...zero.values()].filter((k) => domains[this.nodes[k]!.domain]!.relative));
    this.alone = alone;
    this.loose = new Set(alone);

    /* 3. The unknowns and the equations of the parts. */
    const start: number[] = [];
    const scale: number[] = [];
    const unknown = (value: number, size: number, flow: boolean): number => { start.push(value); scale.push(size); this.outs.push([]); this.touching.push([]); this.isFlow.push(flow); this.nodeAt.push(-1); return start.length - 1; };
    const flows: { j: number; sign: number }[][] = this.nodes.map(() => []);
    parts.forEach((p, i) => {
      const m = p.model;
      if (m !== null) {
        const js: number[] = [];
        const refAt = (name: string) => { const k = p.ports.findIndex((q) => q.name === name); return k < 0 ? -1 : portRefs[i]![k]!; };
        const covered = new Set<string>();
        for (const b of m.branches) {
          const from = refAt(b.from);
          const to = refAt(b.to);
          if (from < 0 || to < 0) continue;
          const d = this.nodes[this.nodeOf[from]!]!.domain;
          const t = domains[d]!.through?.name ?? SILENT;
          const j = unknown(num(p.env[b.through]), domains[d]!.through?.scale ?? 1e-3, true);
          js.push(j);
          covered.add(b.from);
          covered.add(b.to);
          this.outs[j]!.push({ env: p.env, key: b.through, sign: 1 }, { env: p.env, key: `${b.from}.${t}`, sign: 1 }, { env: p.env, key: `${b.to}.${t}`, sign: -1 });
          flows[this.nodeOf[from]!]!.push({ j, sign: 1 });
          flows[this.nodeOf[to]!]!.push({ j, sign: -1 });
          this.branches.push({ part: i, j, from: this.nodeOf[from]!, to: this.nodeOf[to]!, fromRef: from, toRef: to, through: b.through, across: b.across, closes: b.closes, domain: d });
        }
        /* What flows in at a port is unknown when something of the part reads it — or when an equation says the value there. */
        const reads = new Set([...m.equations.flatMap((e) => [...e.left.reads, ...e.right.reads]), ...p.states.flatMap((s) => s.rate.reads), ...host.lets.filter((l) => l.env === p.env).flatMap((l) => l.expr.reads)]);
        const said = new Set(m.equations.flatMap((e) => [e.left.source.trim(), e.right.source.trim()]));
        p.ports.forEach((q, k) => {
          const r = portRefs[i]![k]!;
          if (r < 0 || covered.has(q.name)) return;
          const dom = domains[this.nodes[this.nodeOf[r]!]!.domain]!;
          const key = `${q.name}.${dom.through?.name ?? SILENT}`;
          const free = said.has(`${q.name}.${dom.across.name}`) || (dom.through !== null && reads.has(key));
          if (!free) { p.env[key] = 0; return; }
          const j = unknown(num(p.env[key]), dom.through?.scale ?? 1e-3, true);
          js.push(j);
          this.outs[j]!.push({ env: p.env, key, sign: 1 });
          flows[this.nodeOf[r]!]!.push({ j, sign: 1 });
        });
        for (const u of m.unknowns) {
          const now = num(p.env[u.name]);
          const first = toNum(u.start.run(p.env));
          const j = unknown(now !== 0 ? now : Number.isFinite(first) ? first : 0, u.scale, false);
          js.push(j);
          this.outs[j]!.push({ env: p.env, key: u.name, sign: 1 });
        }
        if (js.length !== m.equations.length) host.report(p.id, 'equations', { unknowns: js.length, equations: m.equations.length });
        for (const e of m.equations.slice(0, js.length)) this.rows.push({ k: 'equation', part: i, left: e.left, right: e.right, env: p.env });
        for (let k = m.equations.length; k < js.length; k += 1) this.rows.push({ k: 'zero', part: i, j: js[k]! });
      }
      for (const s of p.states) {
        const j = unknown(num(p.env[s.name]), s.scale, false);
        this.outs[j]!.push({ env: p.env, key: s.name, sign: 1 });
        this.rows.push({ k: 'state', part: i, j, s: this.states.length, rate: s.rate, env: p.env });
        this.states.push({ j, part: i, env: p.env, name: s.name, rate: s.rate });
      }
    });
    this.hasStates = this.states.length > 0;

    /* 4. The joints: their value (but the zeros), and the balance of what flows into them. */
    const nodeVar = this.nodes.map((n, k): number => {
      const dom = domains[n.domain]!;
      const own = flows[k]!;
      if (reference.has(k) || own.length === 0) { n.level = reference.has(k) ? 0 : dom.across.start; return -1; }
      const before = parts.flatMap((p, i) => (p.model === null ? [] : p.ports.flatMap((q, m) => (portRefs[i]![m]! >= 0 && this.nodeOf[portRefs[i]![m]!] === k ? [num(p.env[`${q.name}.${dom.across.name}`])] : []))));
      const j = unknown(before.find((v) => v !== 0) ?? dom.across.start, 1, false);
      this.nodeAt[j] = k;
      n.level = start[j]!;
      this.rows.push({ k: 'joint', node: k, js: Int32Array.from(own.map((f) => f.j)), signs: Float64Array.from(own.map((f) => f.sign)) });
      return j;
    });
    parts.forEach((p, i) => {
      if (p.model === null) return;
      p.ports.forEach((q, m) => {
        const r = portRefs[i]![m]!;
        if (r < 0) return;
        const k = this.nodeOf[r]!;
        const dom = domains[this.nodes[k]!.domain]!;
        const key = `${q.name}.${dom.across.name}`;
        if (nodeVar[k]! >= 0) this.outs[nodeVar[k]!]!.push({ env: p.env, key, sign: 1 });
        p.env[key] = this.nodes[k]!.level;
        this.portFlows.push({ env: p.env, key: `${q.name}.${dom.through?.name ?? SILENT}`, ref: r });
      });
    });
    for (const b of this.branches) {
      const env = parts[b.part]!.env;
      env[b.across] = this.nodes[b.from]!.level - this.nodes[b.to]!.level;
      for (const k of new Set([b.from, b.to])) if (nodeVar[k]! >= 0) this.touching[nodeVar[k]!]!.push({ env, key: b.across, from: b.from, to: b.to });
    }

    const n = start.length;
    this.x = Float64Array.from(start);
    this.scale = Float64Array.from(scale);
    this.base = new Float64Array(this.states.length);
    this.rate0 = new Float64Array(this.states.length);
    for (let j = 0; j < n; j += 1) this.write(j, this.x[j]!);

    /* 5. What depends on which unknown — through the calculations of the parts. */
    const depends = new Map<Env, Map<string, Set<number>>>();
    const mark = (env: Env, key: string, js: Iterable<number>) => {
      const own = depends.get(env) ?? new Map<string, Set<number>>();
      depends.set(env, own);
      const set = own.get(key) ?? new Set<number>();
      own.set(key, set);
      for (const j of js) set.add(j);
      this.names.add(key);
    };
    this.outs.forEach((list, j) => list.forEach((o) => mark(o.env, o.key, [j])));
    this.touching.forEach((list, j) => list.forEach((o) => mark(o.env, o.key, [j])));
    const readsOf = (env: Env, expr: Expr): Set<number> => {
      const out = new Set<number>();
      for (const link of expr.links) {
        const path = link.split('>');
        const key = path.pop()!;
        for (const e of path.length === 0 ? [env] : host.reach(env, path)) for (const j of depends.get(e)?.get(key) ?? []) out.add(j);
      }
      return out;
    };
    const letReads: Set<number>[] = [];
    for (const l of host.lets) {
      const js = readsOf(l.env, l.expr);
      if (js.size === 0) continue;
      mark(l.env, l.name, js);
      this.active.push(l);
      letReads.push(js);
      this.kept.push(0);
    }
    for (let j = 0; j < n; j += 1) this.after.push(Int32Array.from(letReads.flatMap((js, i) => (js.has(j) ? [i] : []))));
    const reads = this.rows.map((r): number[] => {
      switch (r.k) {
        case 'joint': return [...new Set(r.js)];
        case 'zero': return [r.j];
        case 'equation': return [...new Set([...readsOf(r.env, r.left), ...readsOf(r.env, r.right)])];
        default: return [...new Set([r.j, ...readsOf(r.env, r.rate)])];
      }
    });
    const seen = new Map<Env, Set<string>>();
    const given = (env: Env, expr: Expr) => {
      for (const link of expr.links) {
        const path = link.split('>');
        const key = path.pop()!;
        if (key === 't') continue;
        for (const e of path.length === 0 ? [env] : host.reach(env, path)) {
          if (depends.get(e)?.has(key) === true || seen.get(e)?.has(key) === true) continue;
          seen.set(e, (seen.get(e) ?? new Set<string>()).add(key));
          this.inputs.push({ env: e, key });
        }
      }
    };
    for (const r of this.rows) if (r.k === 'equation') { given(r.env, r.left); given(r.env, r.right); } else if (r.k === 'state') given(r.env, r.rate);
    for (const l of this.active) given(l.env, l.expr);
    const readBy: number[][] = Array.from({ length: n }, () => []);
    reads.forEach((js, i) => js.forEach((j) => readBy[j]!.push(i)));
    for (const name of ['through', 'across', 'power', 'level', 'reading']) this.names.add(name);

    const system: System = {
      n, x: this.x, scale: this.scale, reads, readBy,
      write: (j, v) => this.write(j, v),
      follow: (j) => { const own = this.after[j]!; for (let i = 0; i < own.length; i += 1) { const l = this.active[own[i]!]!; this.kept[i] = l.env[l.name]; l.env[l.name] = l.expr.run(l.env); } },
      back: (j) => { const own = this.after[j]!; for (let i = 0; i < own.length; i += 1) { const l = this.active[own[i]!]!; l.env[l.name] = this.kept[i] as number; } },
      followAll: () => this.follow(),
      residual: (i) => this.residual(i),
      size: (i) => this.sizeOf(i),
      choose: (z) => this.choose(z),
      yields: (rows) => this.yields(rows)
    };
    this.solver = new Solver(system);
  }

  /* -- the system ------------------------------------------------------------------------------------------------- */

  private follow(): void {
    for (const l of this.active) l.env[l.name] = l.expr.run(l.env);
  }

  private write(j: number, v: number): void {
    const outs = this.outs[j]!;
    for (let i = 0; i < outs.length; i += 1) { const o = outs[i]!; o.env[o.key] = o.sign === 1 ? v : -v; }
    const k = this.nodeAt[j]!;
    if (k < 0) return;
    this.nodes[k]!.level = v;
    const touching = this.touching[j]!;
    for (let i = 0; i < touching.length; i += 1) { const b = touching[i]!; b.env[b.key] = this.nodes[b.from]!.level - this.nodes[b.to]!.level; }
  }

  private residual(i: number): number {
    const r = this.rows[i]!;
    switch (r.k) {
      case 'joint': { let s = 0; for (let k = 0; k < r.js.length; k += 1) s += r.signs[k]! * this.x[r.js[k]!]!; return s; }
      case 'equation': return toNum(r.left.run(r.env)) - toNum(r.right.run(r.env));
      case 'zero': return this.x[r.j]!;
      default: return this.x[r.j]! - this.base[r.s]! - (this.coef === 0 ? 0 : this.coef * toNum(r.rate.run(r.env)));
    }
  }

  private sizeOf(i: number): number {
    const r = this.rows[i]!;
    switch (r.k) {
      case 'joint': { let s = 0; for (let k = 0; k < r.js.length; k += 1) s += Math.abs(this.x[r.js[k]!]!); return s; }
      case 'equation': return Math.abs(toNum(r.left.run(r.env))) + Math.abs(toNum(r.right.run(r.env)));
      default: return Math.abs(this.x[r.j]!);
    }
  }

  /** A direction that is not determined: flows side by side share equally; a loose group stands with one joint at 0. */
  private choose(z: Float64Array): Float64Array {
    const out = new Float64Array(z.length);
    const joints: number[] = [];
    const own: number[] = [];
    z.forEach((v, j) => { if (v === 0) return; if (this.nodeAt[j]! >= 0) joints.push(j); else if (this.isFlow[j]) own.push(j); });
    if (joints.length > 0) {
      for (const j of joints) this.loose.add(this.nodeAt[j]!);
      out[joints.find((j) => this.wantsZero(this.nodeAt[j]!)) ?? joints[0]!] = 1;
      return out;
    }
    if (own.length === 0) { z.forEach((v, j) => { out[j] = v; }); return out; }
    const most = Math.max(...own.map((j) => Math.abs(z[j]!)));
    for (const j of own) out[j] = z[j]! / most;
    /* A way whose two ends are one joint anyway (a closed switch beside a wire) shares with the wires there. */
    if (own.length === 1 && this.branches.some((b) => b.j === own[0] && b.from === b.to)) this.shared.add(own[0]!);
    return out;
  }

  /** Is this joint the zero some part would like to be (a battery's minus)? */
  private wantsZero(node: number): boolean {
    return this.parts.some((p) => {
      const q = p.model === null ? undefined : p.ports.find((one) => one.name === p.model!.spec.reference);
      return q !== undefined && this.nodeOf[this.refIndex.get(q.ref) ?? -1] === node;
    });
  }

  /** Who gives way when equations contradict each other: the last part that drives (its equation does not hold when nothing flows). */
  private yields(rows: readonly number[]): { row: number; zero: number } | null {
    const own = rows.flatMap((i) => {
      const r = this.rows[i]!;
      const b = r.k === 'equation' ? this.branches.find((one) => one.part === r.part) : undefined;
      if (b === undefined || r.k !== 'equation') return [];
      const was = [r.env[b.through]!, r.env[b.across]!];
      r.env[b.through] = 0;
      r.env[b.across] = 0;
      const rest = this.residual(i);
      r.env[b.through] = was[0]!;
      r.env[b.across] = was[1]!;
      return [{ row: i, zero: b.j, drives: rest !== 0 }];
    });
    return own.filter((o) => o.drives).pop() ?? own.pop() ?? null;
  }

  /* -- solving ------------------------------------------------------------------------------------------------------ */

  /** Something about the parts changed by a jump (a switch, a burnt part): the next step starts anew. */
  restart(): void {
    this.jump = true;
    this.last = null;
  }

  private hold(): void {
    this.coef = 0;
    this.states.forEach((s, i) => { const v = num(s.env[s.name]); this.base[i] = v; this.x[s.j] = v; });
  }

  /** Is everything still as it was solved (nothing a part reads has changed)? */
  private same(): boolean {
    if (this.last === null) return false;
    for (let i = 0; i < this.rows.length; i += 1) { const v = this.residual(i); if (v !== this.last[i] && !(Number.isNaN(v) && Number.isNaN(this.last[i]!))) return false; }
    return true;
  }

  /** Remember how exactly the equations hold now — as long as that does not change, nothing has to be solved again. */
  private keep(): void {
    this.hold();
    this.follow();
    this.last ??= new Float64Array(this.rows.length);
    for (let i = 0; i < this.rows.length; i += 1) this.last[i] = this.residual(i);
  }

  /** NOW, with the states as they are. Gives whether anything had to be solved again. */
  still(): boolean {
    this.hold();
    this.follow();
    if (this.same()) return false;
    this.loose = new Set(this.alone);
    this.shared.clear();
    this.solver.forget();
    this.stuck = !this.solver.solve(true);
    if (this.stuck) this.host.report('', 'noSolution', { t: num(this.host.clock.t) });
    this.jump = true;
    this.results();
    this.keep();
    return true;
  }

  /** From where a step begins: every value the equations read besides the unknowns (a resistance, "burnt"), then the states. */
  private mark(): unknown[] {
    return [...this.inputs.map((o) => o.env[o.key]), ...this.states.map((s) => s.env[s.name])];
  }

  /** Does this step begin where the parts stand now? */
  fits(step: UnitStep): boolean {
    const own = this.mark();
    if (own.length !== step.mark.length || step.pieces.some((p) => p.x.length !== this.x.length)) return false;
    return own.every((a, i) => {
      const b = step.mark[i];
      if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return true;
      if (i < this.inputs.length || typeof a !== 'number' || typeof b !== 'number') return false;
      return Math.abs(a - b) <= 1e-6 * (Math.abs(a) + this.scale[this.states[i - this.inputs.length]!.j]!);
    });
  }

  /** ONE STEP OF TIME THAT IS SOLVED ALREADY: its values into the parts, as `advance` leaves them. */
  play(step: UnitStep, passed?: () => void): boolean {
    const n = this.x.length;
    const last = step.pieces.length - 1;
    this.loose = new Set(step.loose);
    this.shared.clear();
    for (const j of step.shared) this.shared.add(j);
    this.solver.conflicts = [...step.conflicts];
    step.pieces.forEach((p, k) => {
      this.host.clock.t = p.t;
      for (let j = 0; j < n; j += 1) { this.x[j] = p.x[j]!; this.write(j, p.x[j]!); }
      this.host.refresh();
      this.follow();
      if (k < last && passed !== undefined) { this.results(false); passed(); }
    });
    this.stuck = !step.ok;
    this.moved = step.moved;
    this.h = step.h;
    this.jump = true;
    this.solver.stale();
    this.results();
    this.keep();
    return step.ok;
  }

  private to(t: number): void {
    this.host.clock.t = t;
    this.host.refresh();
  }

  private ratesInto(out: Float64Array): void {
    for (let i = 0; i < this.states.length; i += 1) { const s = this.states[i]!; out[i] = toNum(s.rate.run(s.env)); }
  }

  private use(coef: number): void {
    if (Math.abs(coef - this.coef) > 0.3 * coef) this.solver.stale();
    this.coef = coef;
  }

  /**
   * ONE STEP OF TIME: dt seconds further, in as many pieces as the accuracy needs. `false`: nothing was found (the clock
   * stands where it got to). `passed`: looks on after every piece (what swings faster than the step is measured as well).
   */
  advance(dt: number, passed?: () => void): boolean {
    const n = this.x.length;
    const m = this.states.length;
    const { base, rate0 } = this;
    const t0 = num(this.host.clock.t);
    const end = t0 + dt;
    const least = dt * 1e-7;
    const mark = this.recording ? this.mark() : null;
    const pieces: { t: number; x: Float64Array }[] = [];
    const written = (ok: boolean) => {
      if (mark === null) return;
      if (pieces.length === 0 || !ok) pieces.push({ t: num(this.host.clock.t), x: Float64Array.from(this.x) });
      this.recorded = { t0, dt, mark, pieces, h: this.h, moved: this.moved, ok, loose: [...this.loose], shared: [...this.shared], conflicts: this.solver.conflicts.map((c) => ({ ...c })) };
    };
    const x0 = new Float64Array(n);
    const r1 = new Float64Array(m);
    const r2 = new Float64Array(m);
    for (const s of this.states) this.x[s.j] = num(s.env[s.name]);
    const from = Float64Array.from(this.x);
    if (!this.jump) this.ratesInto(rate0);
    let want = this.h > 0 ? Math.min(this.h, dt) : dt;
    let t = t0;
    while (end - t > least) {
      if (this.jump) want = Math.min(want, dt * (m === 0 ? 1 / 16 : FIRST));
      const whole = end - t <= want * 1.01;
      const h = whole ? end - t : want;
      x0.set(this.x);
      this.steps += 1;
      let grow = 2;
      let ok: boolean;
      if (this.jump || m === 0) {
        this.use(h);
        for (let i = 0; i < m; i += 1) base[i] = x0[this.states[i]!.j]!;
        this.to(t + h);
        ok = this.solver.solve(m === 0);
        if (ok) this.ratesInto(rate0); else grow = 0.25;
      } else {
        this.use(WEIGHT * h);
        for (let i = 0; i < m; i += 1) base[i] = x0[this.states[i]!.j]! + WEIGHT * h * rate0[i]!;
        this.to(t + GAMMA * h);
        ok = this.solver.solve(false);
        if (ok) {
          this.ratesInto(r1);
          for (let i = 0; i < m; i += 1) { const j = this.states[i]!.j; base[i] = (this.x[j]! - (1 - GAMMA) * (1 - GAMMA) * x0[j]!) / (GAMMA * (2 - GAMMA)); }
          this.to(t + h);
          ok = this.solver.solve(false);
        }
        if (ok) {
          this.ratesInto(r2);
          let error = 0;
          for (let i = 0; i < m; i += 1) {
            const j = this.states[i]!.j;
            const off = 2 * ERROR * h * (rate0[i]! / GAMMA - r1[i]! / (GAMMA * (1 - GAMMA)) + r2[i]! / (1 - GAMMA));
            error = Math.max(error, Math.abs(off) / (ACCURACY * Math.max(Math.abs(this.x[j]!), Math.abs(x0[j]!), this.scale[j]! * 0.1)));
          }
          grow = error === 0 ? 2 : Math.max(0.2, Math.min(2, 0.9 / Math.cbrt(error)));
          if (error > 4 && h > least * 100) ok = false; else rate0.set(r2);
        } else grow = 0.25;
      }
      if (ok) {
        this.leaped = false;
        this.jump = false;
        t = whole ? end : t + h;
        want = Math.min(dt, h < want ? Math.max(want, h * grow) : h * grow);
        if (mark !== null) pieces.push({ t, x: Float64Array.from(this.x) });
        if (passed !== undefined && !whole) { this.results(false); passed(); }
        continue;
      }
      for (let j = 0; j < n; j += 1) { this.x[j] = x0[j]!; this.write(j, x0[j]!); }
      this.to(t);
      this.follow();
      want = h * grow;
      if (want >= least) continue;
      /* No way on in small steps: from here the parts may stand quite differently (with the states as they are). */
      this.hold();
      this.solver.forget();
      if (!this.leaped && this.solver.solve(true)) { this.leaped = true; this.jump = true; continue; }
      this.leaped = false;
      this.stuck = true;
      this.h = 0;
      this.results();
      this.keep();
      this.host.report('', 'noSolution', { t });
      written(false);
      return false;
    }
    this.h = want;
    this.host.clock.t = end;
    this.stuck = false;
    this.moved = 0;
    for (let j = 0; j < n; j += 1) this.moved = Math.max(this.moved, Math.abs(this.x[j]! - from[j]!) / Math.max(Math.abs(this.x[j]!), this.scale[j]!));
    written(true);
    this.results();
    this.keep();
    return true;
  }

  /* -- the results ---------------------------------------------------------------------------------------------------- */

  /** What flows through every connection, nothing that is only rounding, and the words every kit shares. */
  private results(whole = true): void {
    const { domains } = this.host;
    const most = domains.map(() => 0);
    const high = domains.map(() => 0);
    for (const b of this.branches) most[b.domain] = Math.max(most[b.domain]!, Math.abs(this.x[b.j]!));
    for (const n of this.nodes) high[n.domain] = Math.max(high[n.domain]!, Math.abs(n.level));
    for (const b of this.branches) {
      const env = this.parts[b.part]!.env;
      if (Math.abs(this.x[b.j]!) <= SNAP * most[b.domain]!) env[b.through] = 0;
      if (Math.abs(num(env[b.across])) <= SNAP * high[b.domain]!) env[b.across] = 0;
    }
    this.spread(most);
    const own = new Map<number, Branch[]>();
    for (const b of this.branches) own.set(b.part, [...(own.get(b.part) ?? []), b]);
    this.parts.forEach((p, i) => {
      if (p.model === null) return;
      const { env } = p;
      const list = own.get(i);
      let power = 0;
      if (list !== undefined) {
        const b = list[0]!;
        env.through = num(env[b.through]);
        env.across = num(env[b.across]);
        env.level = p.link ? (this.nodes[b.from]!.level + this.nodes[b.to]!.level) / 2 : this.nodes[b.from]!.level;
        for (const one of list) power += num(env[one.across]) * num(env[one.through]);
      } else {
        for (const q of p.ports) {
          const r = this.refIndex.get(q.ref);
          if (r === undefined) continue;
          const node = this.nodes[this.nodeOf[r]!]!;
          const d = domains[node.domain]!;
          if (d.through !== null && d.relative) power += num(env[`${q.name}.${d.across.name}`]) * num(env[`${q.name}.${d.through.name}`]);
          if (q === p.ports[0]) env.level = node.level;
        }
      }
      env.power = power;
      env.reading = p.model.reading === null ? 0 : toNum(p.model.reading.run(env));
    });
    if (whole) this.findIssues(most);
  }

  private spread(most: readonly number[]): void {
    if (this.wires.length === 0) return;
    const need = new Map<number, number>();
    const take = (ref: number, v: number) => need.set(ref, (need.get(ref) ?? 0) + v);
    for (const f of this.portFlows) take(f.ref, num(f.env[f.key]));
    for (const b of this.branches) if (this.shared.has(b.j)) { take(b.fromRef, -this.x[b.j]!); take(b.toRef, this.x[b.j]!); }
    this.nodes.forEach((n, k) => {
      if (n.refs.length < 2) return;
      const loops = this.branches.filter((b) => this.shared.has(b.j) && b.from === k);
      const key = `${k}|${loops.map((b) => b.j).join(',')}`;
      const plan = this.spreads.get(key) ?? this.spreadPlan(k, loops);
      this.spreads.set(key, plan);
      const size = n.refs.length;
      plan.edges.forEach((e, i) => {
        let v = 0;
        for (let r = 0; r < size; r += 1) v += plan.m[i * size + r]! * (need.get(n.refs[r]!) ?? 0);
        if (Math.abs(v) <= SNAP * most[n.domain]!) v = 0;
        if (e.branch !== null) { this.parts[e.branch.part]!.env[e.branch.through] = v; return; }
        const { env } = this.parts[this.wires[e.wire]!.part]!;
        env.through = v;
        env.across = 0;
        env.power = 0;
        env.level = n.level;
      });
    });
  }

  /** How what the ports of a joint need spreads over the connections there: as over equal, tiny resistances. */
  private spreadPlan(node: number, loops: readonly Branch[]): { edges: { branch: Branch | null; wire: number }[]; m: Float64Array } {
    const refs = this.nodes[node]!.refs;
    const at = new Map(refs.map((r, i) => [r, i]));
    const edges: { branch: Branch | null; wire: number; a: number; b: number }[] = [];
    this.wires.forEach((w, i) => { if (this.nodeOf[w.a] === node) edges.push({ branch: null, wire: i, a: at.get(w.a)!, b: at.get(w.b)! }); });
    for (const b of loops) edges.push({ branch: b, wire: -1, a: at.get(b.fromRef)!, b: at.get(b.toRef)! });
    const k = refs.length;
    const l = Array.from({ length: k }, () => new Float64Array(k));
    const inv = Array.from({ length: k }, (_v, i) => { const row = new Float64Array(k); if (i > 0) row[i] = 1; return row; });
    for (const e of edges) { if (e.a === e.b) continue; l[e.a]![e.a]! += 1; l[e.b]![e.b]! += 1; l[e.a]![e.b]! -= 1; l[e.b]![e.a]! -= 1; }
    /* The first port is the zero; the inverse of the rest by elimination (it is small). */
    for (let c = 1; c < k; c += 1) {
      let p = c;
      for (let r = c + 1; r < k; r += 1) if (Math.abs(l[r]![c]!) > Math.abs(l[p]![c]!)) p = r;
      const d = l[p]![c]!;
      if (Math.abs(d) < 1e-12) continue;
      [l[p], l[c]] = [l[c]!, l[p]!];
      [inv[p], inv[c]] = [inv[c]!, inv[p]!];
      for (let q = 0; q < k; q += 1) { l[c]![q]! /= d; inv[c]![q]! /= d; }
      for (let r = 1; r < k; r += 1) { const f = l[r]![c]!; if (r === c || f === 0) continue; for (let q = 0; q < k; q += 1) { l[r]![q]! -= f * l[c]![q]!; inv[r]![q]! -= f * inv[c]![q]!; } }
    }
    const m = new Float64Array(edges.length * k);
    /* A port that takes 1 pulls its place down by one: the flow a → b is (place a − place b). */
    edges.forEach((e, i) => { for (let r = 1; r < k; r += 1) m[i * k + r] = inv[e.b]![r]! - inv[e.a]![r]!; });
    return { edges: edges.map(({ branch, wire }) => ({ branch, wire })), m };
  }

  /** The value at a port ("id.port") — `undefined`: no joint of the unit. */
  levelAt(ref: string): number | undefined {
    const r = this.refIndex.get(ref);
    return r === undefined ? undefined : this.nodes[this.nodeOf[r]!]!.level;
  }

  /** The connections on the way from one port to another. */
  private path(from: number, to: number): number[] {
    const via = new Map<number, number>([[from, -1]]);
    const queue = [from];
    for (let q = 0; q < queue.length && !via.has(to); q += 1) this.wires.forEach((w, i) => {
      const next = w.a === queue[q] ? w.b : w.b === queue[q] ? w.a : -1;
      if (next >= 0 && !via.has(next)) { via.set(next, i); queue.push(next); }
    });
    const out: number[] = [];
    for (let at = to; at !== from && via.has(at);) { const w = this.wires[via.get(at)!]!; out.push(w.part); at = w.a === at ? w.b : w.a; }
    return out;
  }

  /** What would still carry nothing if every switch were closed: there the circuit itself is not complete. */
  openAnyway(): string[] {
    const dead = this.deadEnds(this.branches.map((b) => b.closes === null || b.closes.reads.length > 0 || truth(b.closes.run(this.parts[b.part]!.env))));
    return dead.map((i) => this.parts[i]!.id);
  }

  private findIssues(most: readonly number[]): void {
    const { conflicts } = this.solver;
    const closed = this.branches.map((b) => b.closes === null || truth(b.closes.run(this.parts[b.part]!.env)));
    const driven = this.branches.map((b) => b.from === b.to && !this.shared.has(b.j) && Math.abs(this.x[b.j]!) > SNAP * most[b.domain]! && !conflicts.some((c) => c.zero === b.j));
    /* Without a zero of its own and nothing flowing there: such a part touches nothing (a loop driven by a flow is a circuit). */
    const still = new Set(this.loose);
    for (const b of this.branches) if (Math.abs(this.x[b.j]!) > SNAP * most[b.domain]!) { still.delete(b.from); still.delete(b.to); }
    const key = JSON.stringify([closed.map(Number), driven.map(Number), conflicts.map((c) => c.rows), [...still], this.stuck]);
    if (key === this.issueKey) return;
    this.issueKey = key;
    const idsOf = (parts: Iterable<number>) => [...new Set(parts)].sort((a, b) => a - b).map((i) => this.parts[i]!.id);
    const shorts: string[][] = [];
    const dead = new Set<number>(this.deadEnds(closed));
    for (const c of conflicts) {
      const rows = c.rows.map((i) => this.rows[i]!);
      const given = this.rows[c.row]!;
      /* A balance among them: something flows that has no way on. Else: a loop whose values do not add up. */
      if (rows.some((r) => r.k === 'joint')) { if (given.k === 'equation') dead.add(given.part); continue; }
      shorts.push(idsOf(rows.flatMap((r) => (r.k === 'joint' ? [] : [r.part, ...this.branches.filter((b) => b.part === r.part && b.from === b.to).flatMap((b) => this.path(b.fromRef, b.toRef))]))));
    }
    this.branches.forEach((b, i) => { if (driven[i]) shorts.push(idsOf([b.part, ...this.path(b.fromRef, b.toRef)])); });
    const out: UnitIssue[] = shorts.map((ids) => ({ kind: 'short', ids }));
    if (dead.size > 0) out.push({ kind: 'open', ids: idsOf(dead) });
    const floating = still.size === 0 ? [] : this.parts.filter((p) => {
      const own = p.ports.map((q) => this.refIndex.get(q.ref)).filter((r): r is number => r !== undefined);
      return (p.model !== null || p.link) && own.length > 0 && own.every((r) => still.has(this.nodeOf[r]!));
    }).map((p) => p.id);
    if (floating.length > 0) out.push({ kind: 'floating', ids: floating });
    if (this.stuck) out.push({ kind: 'singular', ids: [] });
    this.issues = out;
  }

  /** The parts and connections that lie on no closed way (they carry nothing). */
  private deadEnds(closed: readonly boolean[]): number[] {
    let count = this.refs.length;
    const edges: { a: number; b: number; part: number }[] = this.wires.map((w) => ({ a: w.a, b: w.b, part: w.part }));
    this.branches.forEach((b, i) => { if (closed[i]) edges.push({ a: b.fromRef, b: b.toRef, part: b.part }); });
    /* A quantity that counts by itself (a temperature): whoever takes it in or gives it off closes the way — no way back is needed. */
    const ground = count;
    count += 1;
    this.parts.forEach((p) => {
      if (p.model === null) return;
      for (const q of p.ports) {
        const r = this.refIndex.get(q.ref);
        if (r !== undefined && !this.host.domains[this.nodes[this.nodeOf[r]!]!.domain]!.relative) edges.push({ a: r, b: ground, part: -1 });
      }
    });
    this.parts.forEach((p, i) => {
      if (p.model === null || this.branches.some((b) => b.part === i)) return;
      const own = p.ports.map((q) => this.refIndex.get(q.ref)).filter((r): r is number => r !== undefined);
      if (own.length < 2) return;
      const centre = count;
      count += 1;
      for (const r of own) edges.push({ a: r, b: centre, part: i });
    });
    const at: number[][] = Array.from({ length: count }, () => []);
    edges.forEach((e, i) => { at[e.a]!.push(i); if (e.b !== e.a) at[e.b]!.push(i); });
    const low = new Array<number>(count).fill(0);
    const seen = new Array<number>(count).fill(0);
    const bridge = new Array<boolean>(edges.length).fill(false);
    let time = 0;
    const walk = (u: number, via: number) => {
      time += 1;
      seen[u] = time;
      low[u] = time;
      for (const i of at[u]!) {
        const e = edges[i]!;
        const v = e.a === u ? e.b : e.a;
        if (i === via || v === u) continue;
        if (seen[v] !== 0) { low[u] = Math.min(low[u]!, seen[v]!); continue; }
        walk(v, i);
        low[u] = Math.min(low[u]!, low[v]!);
        if (low[v]! > seen[u]!) bridge[i] = true;
      }
    };
    for (let u = 0; u < count; u += 1) if (seen[u] === 0) walk(u, -1);
    const all = new Map<number, boolean>();
    edges.forEach((e, i) => { if (e.part >= 0) all.set(e.part, (all.get(e.part) ?? true) && bridge[i]!); });
    return [...all].filter(([, only]) => only).map(([part]) => part);
  }

  /** For the checks: how much there was to do. */
  effort(): { readonly unknowns: number; readonly steps: number; readonly jacobians: number; readonly iterations: number } {
    return { unknowns: this.x.length, steps: this.steps, ...this.solver.work };
  }
}
