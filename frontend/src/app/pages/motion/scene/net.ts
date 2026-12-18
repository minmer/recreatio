/**
 * THE NETWORK KERNEL (scene module, Part C4.2) — one linear network for every flow schema.
 *
 * A node carries an "across" quantity (potential / pressure / temperature), a branch a signed "through" quantity
 * (current / flow / heat flow), positive = from `a` to `b`. Units and words are the kit's business, not ours:
 * water = pump `source` + pipe `resistor` (+ valve `switch`), heat = thermal `resistor` + heater `currentSource`
 * (+ fixed temperature `source`). Data paths are NOT Kirchhoff (packets take one shortest route, they do not split
 * by conductance) — they use `routePackets` below.
 *
 * Method: modified nodal analysis, dense Gaussian elimination with partial pivoting (fine up to a few hundred nodes).
 *   - conductance branches (r > 0): resistor, lamp, wire with r, closed switch with r, ammeter (r = ammeterR,
 *     default 0.01), voltmeter (r = voltmeterR, default 1e7; `Infinity` = ideal, left out);
 *   - voltage-defined branches get their current as an extra unknown: every `source` (V_b − V_a = emf − r·i, so `b`
 *     is the + terminal and a source driving its loop has positive through), and every branch with r = 0 (ideal wire,
 *     closed switch, ideal ammeter, r = 0 resistor). Missing / negative / NaN r counts as 0 (ideal); r = Infinity
 *     means no branch (open), for every resistive kind;
 *   - `currentSource`: i flows through it from a to b (into node b);
 *   - open switch (`closed !== true`): no branch at all (its drop is still reported: the voltage across the gap).
 *
 * Ideal (r = 0) voltage-defined branches are joined in a weighted union-find first:
 *   - a branch closing a loop whose emf does not add up → issue `short` (the loop's branches); that branch is left
 *     out of the solve (through 0), the rest is solved, ok = false. A source with r > 0 bridged by an ideal path
 *     is also a `short` (its values are still computed: i = emf / r);
 *   - a branch closing a loop whose emf adds up (parallel wires, equal ideal batteries in parallel) is redundant:
 *     the solve runs on the spanning forest, then the current inside each such ideal group is spread with unit
 *     weights (the limit of equal tiny resistances: parallel wires share equally). No tiny resistances anywhere.
 * Every connected component gets a reference node: the ground (`ground`, default the first node) in its own
 * component, otherwise the component's first node (in `nodes` order) → issue `floating` with the component's nodes.
 * Floating values are finite: currents are exact, potentials are relative to that component's first node (= 0).
 * A current source whose ends lie in different components has no return path: issue `open`, through 0.
 * `open` also lists every branch that lies on no closed loop (graph bridges; voltmeters do not close loops here):
 * such branches carry no current — "the circuit is open". Pivot below 1e-13 × the largest entry → `singular`
 * (all values 0, never NaN, never throws).
 *
 * SNAP RULE: after the solve, |through| ≤ 1e-10 × max|through| is reported as exactly 0 (same for across and drop
 * relative to max|across|). A balanced bridge's middle current is therefore exactly 0; any unbalance larger than
 * one part in 10¹⁰ keeps its sign. Why 1e-10, not 1e-12: a current through a small resistance is g·(V_a − V_b), a
 * difference of nearly equal potentials — with a 0.01 Ω ammeter in a 12 V circuit that costs ~4 digits (measured
 * residues ~5e-12 relative), so a balanced bridge with an ammeter in the middle would not snap at 1e-12.
 *
 * Outputs (per branch id): through (a→b), drop = V_a − V_b, power = drop × through (positive = absorbed, negative =
 * delivered), reading for meters: ammeter = through, voltmeter = drop (a is its + terminal). `ok` = no `short` and
 * no `singular` (floating and open are states of a valid solution). Node names used by branches but missing in
 * `nodes` are added. Branch ids should be unique (a later one overwrites an earlier one's values).
 *
 * Pure: no DOM, no React, no app imports. Checked in scripts/app-scene-kernel-check.mjs.
 */

export type BranchKind = 'wire' | 'resistor' | 'source' | 'switch' | 'ammeter' | 'voltmeter' | 'lamp' | 'currentSource';
export interface NetBranch { id: string; a: string; b: string; kind: BranchKind; r?: number; emf?: number; i?: number; closed?: boolean; }
export interface NetInput { nodes: readonly string[]; branches: readonly NetBranch[]; ground?: string; meters?: { ammeterR?: number; voltmeterR?: number }; }
export type NetIssue = { kind: 'floating'; nodes: string[] } | { kind: 'short'; branches: string[] } | { kind: 'open'; branches: string[] } | { kind: 'singular' };
export interface NetResult {
  ok: boolean;
  issues: NetIssue[];
  across: Record<string, number>;
  through: Record<string, number>;
  drop: Record<string, number>;
  power: Record<string, number>;
  /** Meters only: ammeter = through, voltmeter = drop. */
  reading: Record<string, number>;
  /** The node every value is measured against (0). */
  ground: string;
}

export const NET_DEFAULTS = { ammeterR: 0.01, voltmeterR: 1e7, snap: 1e-10, pivot: 1e-13 } as const;

const fin = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);

type Mode = 'off' | 'g' | 'v' | 'i';
type Role = 'mna' | 'loop' | 'short' | 'self' | 'open' | 'none';
interface Item {
  readonly br: NetBranch;
  readonly a: number;
  readonly b: number;
  readonly mode: Mode;
  readonly g: number;
  readonly r: number;
  readonly emf: number;
  readonly i0: number;
  /** Voltage-defined with r = 0. */
  readonly ideal: boolean;
  readonly voltmeter: boolean;
  role: Role;
  through: number;
}

function classify(br: NetBranch, a: number, b: number, meters: { ammeterR: number; voltmeterR: number }): Item {
  const base = { br, a, b, g: 0, r: 0, emf: 0, i0: 0, ideal: false, voltmeter: false, role: 'none' as Role, through: 0 };
  /* r = Infinity: no branch (open); r ≤ 0, NaN or missing: ideal; otherwise a conductance. */
  const resistive = (raw: unknown, d = 0): Item => {
    if (raw === Infinity) return { ...base, mode: 'off' };
    const r = fin(raw, d);
    const g = r > 0 ? 1 / r : Infinity;
    return Number.isFinite(g) ? { ...base, mode: 'g', g } : { ...base, mode: 'v', ideal: true };
  };
  switch (br.kind) {
    case 'switch':
      return br.closed === true ? resistive(br.r) : { ...base, mode: 'off' };
    case 'source': {
      const r = Math.max(0, fin(br.r, 0));
      return { ...base, mode: 'v', r, emf: fin(br.emf, 0), ideal: r === 0 };
    }
    case 'currentSource':
      return { ...base, mode: 'i', i0: fin(br.i, 0) };
    case 'ammeter':
      return resistive(typeof br.r === 'number' ? br.r : meters.ammeterR);
    case 'voltmeter':
      return { ...resistive(typeof br.r === 'number' && !Number.isNaN(br.r) ? br.r : meters.voltmeterR), voltmeter: true };
    default:
      return resistive(br.r);
  }
}

/** Solves A·x = rhs in place (dense, partial pivoting). null when a pivot is below `tol`. */
function solveDense(A: Float64Array[], rhs: Float64Array, tol: number): Float64Array | null {
  const n = rhs.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    let best = Math.abs(A[c]![c]!);
    for (let r = c + 1; r < n; r++) {
      const v = Math.abs(A[r]![c]!);
      if (v > best) { best = v; p = r; }
    }
    if (!(best > tol)) return null;
    if (p !== c) {
      const t = A[p]!; A[p] = A[c]!; A[c] = t;
      const s = rhs[p]!; rhs[p] = rhs[c]!; rhs[c] = s;
    }
    const row = A[c]!;
    const piv = row[c]!;
    for (let r = c + 1; r < n; r++) {
      const other = A[r]!;
      const f = other[c]! / piv;
      if (f === 0) continue;
      for (let k = c; k < n; k++) other[k] = other[k]! - f * row[k]!;
      rhs[r] = rhs[r]! - f * rhs[c]!;
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    const row = A[r]!;
    let s = rhs[r]!;
    for (let k = r + 1; k < n; k++) s -= row[k]! * x[k]!;
    x[r] = s / row[r]!;
  }
  return x;
}

const matrix = (n: number): Float64Array[] => Array.from({ length: n }, () => new Float64Array(n));
const maxEntry = (A: readonly Float64Array[]): number => {
  let m = 0;
  for (const row of A) for (const v of row) { const x = Math.abs(v); if (x > m) m = x; }
  return m;
};

/** Plain union-find. */
function unionFind(n: number) {
  const p = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => { while (p[x] !== x) { p[x] = p[p[x]!]!; x = p[x]!; } return x; };
  const join = (x: number, y: number): void => { const rx = find(x), ry = find(y); if (rx !== ry) p[Math.max(rx, ry)] = Math.min(rx, ry); };
  return { find, join };
}

export function solveNetwork(n: NetInput): NetResult {
  const names: string[] = [];
  const index = new Map<string, number>();
  const node = (s: string): number => {
    let k = index.get(s);
    if (k === undefined) { k = names.length; index.set(s, k); names.push(s); }
    return k;
  };
  for (const s of n.nodes) node(String(s));
  const meters = {
    ammeterR: Math.max(0, fin(n.meters?.ammeterR, NET_DEFAULTS.ammeterR)),
    voltmeterR: n.meters?.voltmeterR === Infinity ? Infinity : Math.max(0, fin(n.meters?.voltmeterR, NET_DEFAULTS.voltmeterR))
  };
  const items: Item[] = n.branches.map((br) => classify(br, node(String(br.a)), node(String(br.b)), meters));
  const N = names.length;
  const groundName = n.ground !== undefined && index.has(n.ground) ? n.ground : names[0] ?? '';
  const ground = index.get(groundName) ?? 0;
  const issues: NetIssue[] = [];
  const shorts: string[][] = [];

  /* 1. Self-loops. */
  for (const it of items) {
    if (it.a !== it.b || it.mode === 'off') continue;
    it.role = 'self';
    if (it.mode === 'i') it.through = it.i0;
    if (it.mode === 'v' && it.emf !== 0) {
      shorts.push([it.br.id]);
      it.through = it.ideal ? 0 : it.emf / it.r;
    }
  }

  /* 2. Ideal voltage-defined branches: weighted union-find (w[x] = V_x − V_parent[x]), forest + loops. */
  const up = Array.from({ length: N }, (_, i) => i);
  const w = new Float64Array(N);
  const findW = (x: number): number => {
    if (up[x] === x) return x;
    const px = up[x]!;
    const r = findW(px);
    w[x] = w[x]! + w[px]!;
    up[x] = r;
    return r;
  };
  const forest: Item[][] = Array.from({ length: N }, () => []);
  const pathIn = (from: number, to: number): Item[] => {
    const via = new Map<number, Item>([[from, undefined as unknown as Item]]);
    const queue = [from];
    while (queue.length > 0) {
      const x = queue.shift()!;
      if (x === to) break;
      for (const e of forest[x]!) {
        const y = e.a === x ? e.b : e.a;
        if (!via.has(y)) { via.set(y, e); queue.push(y); }
      }
    }
    const out: Item[] = [];
    for (let x = to; x !== from && via.get(x) !== undefined;) {
      const e = via.get(x)!;
      out.push(e);
      x = e.a === x ? e.b : e.a;
    }
    return out.reverse();
  };
  for (const it of items) {
    if (it.role !== 'none' || it.mode !== 'v' || !it.ideal) continue;
    const ra = findW(it.a), rb = findW(it.b);
    if (ra !== rb) {
      up[rb] = ra;
      w[rb] = it.emf + w[it.a]! - w[it.b]!;
      forest[it.a]!.push(it);
      forest[it.b]!.push(it);
      it.role = 'mna';
      continue;
    }
    const mismatch = w[it.b]! - w[it.a]! - it.emf;
    const scale = 1 + Math.abs(it.emf) + Math.abs(w[it.a]!) + Math.abs(w[it.b]!);
    if (Math.abs(mismatch) > 1e-12 * scale) {
      it.role = 'short';
      shorts.push([...pathIn(it.a, it.b).map((e) => e.br.id), it.br.id]);
    } else {
      it.role = 'loop';
    }
  }
  /* A source with r > 0 whose terminals an ideal path joins: shorted (values still computed). */
  for (const it of items) {
    if (it.role !== 'none' || it.mode !== 'v') continue;
    it.role = 'mna';
    if (findW(it.a) === findW(it.b)) shorts.push([it.br.id, ...pathIn(it.a, it.b).map((e) => e.br.id)]);
  }
  for (const it of items) if (it.role === 'none' && it.mode === 'g') it.role = 'mna';

  /* 3. Components through everything that conducts (not current sources, not open switches). */
  const comp = unionFind(N);
  for (const it of items) if (it.mode === 'g' || it.mode === 'v') comp.join(it.a, it.b);
  const refOf = new Map<number, number>();
  const members = new Map<number, number[]>();
  for (let k = 0; k < N; k++) {
    const r = comp.find(k);
    if (!members.has(r)) members.set(r, []);
    members.get(r)!.push(k);
  }
  const groundRoot = comp.find(ground);
  for (const [r, list] of members) {
    refOf.set(r, r === groundRoot ? ground : list[0]!);
    if (r !== groundRoot) issues.push({ kind: 'floating', nodes: list.map((k) => names[k]!) });
  }
  const openCs: Item[] = [];
  for (const it of items) {
    if (it.mode !== 'i' || it.role === 'self') continue;
    if (comp.find(it.a) !== comp.find(it.b)) { it.role = 'open'; openCs.push(it); } else it.role = 'mna';
  }

  /* 4. Modified nodal analysis. */
  const nodeVar = new Int32Array(N).fill(-1);
  let size = 0;
  for (let k = 0; k < N; k++) if (refOf.get(comp.find(k)) !== k) nodeVar[k] = size++;
  const extra = new Map<Item, number>();
  for (const it of items) if (it.role === 'mna' && it.mode === 'v') extra.set(it, size++);
  const A = matrix(size);
  const rhs = new Float64Array(size);
  const add = (r: number, c: number, v: number): void => { if (r >= 0 && c >= 0) A[r]![c] = A[r]![c]! + v; };
  for (const it of items) {
    if (it.role !== 'mna') continue;
    const va = nodeVar[it.a]!, vb = nodeVar[it.b]!;
    if (it.mode === 'g') {
      add(va, va, it.g); add(vb, vb, it.g); add(va, vb, -it.g); add(vb, va, -it.g);
    } else if (it.mode === 'v') {
      const k = extra.get(it)!;
      add(va, k, 1); add(vb, k, -1);
      add(k, vb, 1); add(k, va, -1); add(k, k, it.r);
      rhs[k] = it.emf;
    } else if (it.mode === 'i') {
      if (va >= 0) rhs[va] = rhs[va]! - it.i0;
      if (vb >= 0) rhs[vb] = rhs[vb]! + it.i0;
    }
  }
  const V = new Float64Array(N);
  let singular = false;
  if (size > 0) {
    const x = solveDense(A, rhs, NET_DEFAULTS.pivot * Math.max(maxEntry(A), 1e-300));
    if (x === null || x.some((v) => !Number.isFinite(v))) singular = true;
    else {
      for (let k = 0; k < N; k++) if (nodeVar[k]! >= 0) V[k] = x[nodeVar[k]!]!;
      for (const [it, k] of extra) it.through = x[k]!;
    }
  }
  if (!singular) {
    for (const it of items) {
      if (it.role !== 'mna') continue;
      if (it.mode === 'g') it.through = it.g * (V[it.a]! - V[it.b]!);
      else if (it.mode === 'i') it.through = it.i0;
    }
    spreadLoops(items, findW);
  }

  /* 5. Dead branches: on no closed loop (voltmeters do not close one). */
  const dead = new Set<Item>(openCs);
  for (const it of bridges(items.filter((it) => !it.voltmeter && (it.role === 'mna' || it.role === 'loop' || it.role === 'short')), N)) dead.add(it);

  /* 6. Results with the snap rule. */
  const across: Record<string, number> = {};
  const through: Record<string, number> = {};
  const drop: Record<string, number> = {};
  const power: Record<string, number> = {};
  const reading: Record<string, number> = {};
  if (singular) {
    V.fill(0);
    for (const it of items) it.through = 0;
  }
  let maxV = 0, maxI = 0;
  for (let k = 0; k < N; k++) maxV = Math.max(maxV, Math.abs(V[k]!));
  for (const it of items) maxI = Math.max(maxI, Math.abs(it.through));
  const snap = (v: number, scale: number): number => (Math.abs(v) <= NET_DEFAULTS.snap * scale || !Number.isFinite(v) ? 0 : v);
  for (let k = 0; k < N; k++) across[names[k]!] = snap(V[k]!, maxV);
  for (const it of items) {
    const id = it.br.id;
    const i = snap(it.through, maxI);
    const d = it.a === it.b ? (it.mode === 'v' && !it.ideal ? -(it.emf - it.r * it.through) : 0) : snap(V[it.a]! - V[it.b]!, maxV);
    through[id] = i;
    drop[id] = d;
    power[id] = d * i === 0 ? 0 : d * i;
    if (it.br.kind === 'ammeter') reading[id] = i;
    else if (it.br.kind === 'voltmeter') reading[id] = d;
  }

  if (shorts.length > 0) issues.unshift(...shorts.map((branches) => ({ kind: 'short' as const, branches })));
  if (singular) issues.unshift({ kind: 'singular' });
  if (dead.size > 0) issues.push({ kind: 'open', branches: items.filter((it) => dead.has(it)).map((it) => it.br.id) });
  return { ok: !singular && shorts.length === 0, issues, across, through, drop, power, reading, ground: groundName };
}

/**
 * Ideal groups with redundant loops: the forest currents give each node's net outflow; spread it over all the
 * group's ideal branches with unit weights (a small Laplacian solve per group).
 */
function spreadLoops(items: Item[], findW: (x: number) => number): void {
  const groups = new Map<number, Item[]>();
  for (const it of items) if (it.role === 'loop') {
    const r = findW(it.a);
    if (!groups.has(r)) groups.set(r, []);
  }
  if (groups.size === 0) return;
  for (const it of items) {
    if (!it.ideal || !(it.role === 'loop' || (it.role === 'mna' && it.mode === 'v'))) continue;
    groups.get(findW(it.a))?.push(it);
  }
  for (const edges of groups.values()) {
    const local = new Map<number, number>();
    for (const e of edges) for (const k of [e.a, e.b]) if (!local.has(k)) local.set(k, local.size);
    const m = local.size;
    const out = new Float64Array(m);
    for (const e of edges) if (e.role === 'mna') { out[local.get(e.a)!] += e.through; out[local.get(e.b)!] -= e.through; }
    /* Unknown φ of every node but the first; L φ = out. */
    const L = matrix(m - 1);
    const rhs = new Float64Array(m - 1);
    for (let k = 1; k < m; k++) rhs[k - 1] = out[k]!;
    for (const e of edges) {
      const a = local.get(e.a)! - 1, b = local.get(e.b)! - 1;
      if (a >= 0) L[a]![a] = L[a]![a]! + 1;
      if (b >= 0) L[b]![b] = L[b]![b]! + 1;
      if (a >= 0 && b >= 0) { L[a]![b] = L[a]![b]! - 1; L[b]![a] = L[b]![a]! - 1; }
    }
    const phi = m > 1 ? solveDense(L, rhs, 1e-12) : new Float64Array(0);
    if (phi === null) continue;
    const at = (k: number): number => (local.get(k)! === 0 ? 0 : phi[local.get(k)! - 1]!);
    for (const e of edges) e.through = at(e.a) - at(e.b);
  }
}

/** Graph bridges of a multigraph (Tarjan, iterative); parallel branches are never bridges. */
function bridges(edges: readonly Item[], N: number): Item[] {
  const adj: { to: number; e: number }[][] = Array.from({ length: N }, () => []);
  edges.forEach((it, e) => {
    if (it.a === it.b) return;
    adj[it.a]!.push({ to: it.b, e });
    adj[it.b]!.push({ to: it.a, e });
  });
  const tin = new Int32Array(N).fill(-1);
  const low = new Int32Array(N);
  const out: Item[] = [];
  let timer = 0;
  for (let s = 0; s < N; s++) {
    if (tin[s] !== -1) continue;
    const stack: { v: number; via: number; next: number }[] = [{ v: s, via: -1, next: 0 }];
    tin[s] = low[s] = timer++;
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const list = adj[top.v]!;
      if (top.next < list.length) {
        const { to, e } = list[top.next++]!;
        if (e === top.via) continue;
        if (tin[to] === -1) {
          tin[to] = low[to] = timer++;
          stack.push({ v: to, via: e, next: 0 });
        } else low[top.v] = Math.min(low[top.v]!, tin[to]!);
      } else {
        stack.pop();
        const parent = stack[stack.length - 1];
        if (parent !== undefined) {
          low[parent.v] = Math.min(low[parent.v]!, low[top.v]!);
          if (low[top.v]! > tin[parent.v]!) out.push(edges[top.via]!);
        }
      }
    }
  }
  return out;
}

/* -- Data paths: packets take one shortest route (not Kirchhoff) ------------------------------------------------- */

export interface Packet { id: string; from: string; to: string; }
export interface PacketRoute {
  id: string;
  /** False when there is no route (then nodes/branches are empty and latency is Infinity). */
  ok: boolean;
  nodes: string[];
  branches: string[];
  /** Per branch on the route: +1 travelled a→b, −1 b→a. */
  dirs: number[];
  latency: number;
}
export interface RouteResult { routes: Record<string, PacketRoute>; load: Record<string, number>; }

/**
 * Every packet takes the route of least latency (branch `r` ≥ 0 = its latency; missing = 1, one hop); ties go to
 * fewer hops, then to the branch listed first. Open switches cut a link; every other kind passes packets both ways.
 * `load` = signed count of packets per branch (positive a→b). Deterministic.
 */
export function routePackets(n: NetInput, packets: readonly Packet[]): RouteResult {
  const names: string[] = [];
  const index = new Map<string, number>();
  const node = (s: string): number => {
    let k = index.get(s);
    if (k === undefined) { k = names.length; index.set(s, k); names.push(s); }
    return k;
  };
  for (const s of n.nodes) node(String(s));
  const adj: { to: number; br: NetBranch; dir: number; cost: number }[][] = [];
  const links = n.branches.filter((br) => !(br.kind === 'switch' && br.closed !== true)).map((br) => ({ br, a: node(br.a), b: node(br.b) }));
  for (let k = 0; k < names.length; k++) adj.push([]);
  for (const { br, a, b } of links) {
    const cost = typeof br.r === 'number' && Number.isFinite(br.r) && br.r >= 0 ? br.r : 1;
    adj[a]!.push({ to: b, br, dir: 1, cost });
    adj[b]!.push({ to: a, br, dir: -1, cost });
  }
  const load: Record<string, number> = {};
  for (const br of n.branches) load[br.id] = 0;
  const routes: Record<string, PacketRoute> = {};
  const N = names.length;
  for (const p of packets) {
    const s = index.get(p.from), t = index.get(p.to);
    const none: PacketRoute = { id: p.id, ok: false, nodes: [], branches: [], dirs: [], latency: Infinity };
    if (s === undefined || t === undefined) { routes[p.id] = none; continue; }
    const dist = new Float64Array(N).fill(Infinity);
    const hops = new Float64Array(N).fill(Infinity);
    const via: ({ from: number; br: NetBranch; dir: number } | undefined)[] = new Array(N);
    const done = new Uint8Array(N);
    dist[s] = 0; hops[s] = 0;
    for (;;) {
      let u = -1;
      for (let k = 0; k < N; k++) {
        if (done[k] || dist[k] === Infinity) continue;
        if (u < 0 || dist[k]! < dist[u]! || (dist[k] === dist[u] && hops[k]! < hops[u]!)) u = k;
      }
      if (u < 0 || u === t) break;
      done[u] = 1;
      for (const e of adj[u]!) {
        const d = dist[u]! + e.cost, h = hops[u]! + 1;
        if (d < dist[e.to]! || (d === dist[e.to] && h < hops[e.to]!)) { dist[e.to] = d; hops[e.to] = h; via[e.to] = { from: u, br: e.br, dir: e.dir }; }
      }
    }
    if (dist[t] === Infinity) { routes[p.id] = none; continue; }
    const route: PacketRoute = { id: p.id, ok: true, nodes: [names[t]!], branches: [], dirs: [], latency: dist[t]! };
    for (let x = t; x !== s;) {
      const v = via[x]!;
      route.branches.unshift(v.br.id);
      route.dirs.unshift(v.dir);
      route.nodes.unshift(names[v.from]!);
      load[v.br.id] = (load[v.br.id] ?? 0) + v.dir;
      x = v.from;
    }
    routes[p.id] = route;
  }
  return { routes, load };
}
