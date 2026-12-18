/**
 * 2026-12-18 — THE LAYERED GRAPH LAYOUT of the scene module (part C4.4): connection forms (procedure, transformation network,
 * influence diagram, flow network, concept network) laid out automatically. Pure, no DOM; called by `layout.ts`.
 *
 * Works in an abstract frame: `u` runs along the layers (down or right), `v` across them. Steps (Sugiyama):
 *   1. cycles broken deterministically (DFS from the sources in input order, back edges reversed);
 *   2. longest-path layering (sources pulled down next to their first successor); with a previous layout a node never
 *      climbs above its previous layer (so removing an edge moves nothing);
 *   3. long edges get dummy nodes, one per layer they cross, so their routes keep clear of nodes;
 *   4. crossing reduction: barycentric sweeps down and up, best order kept, then adjacent swaps (transpose);
 *      with a previous layout the order follows the previous positions instead (stability);
 *   5. coordinates: every layer is settled exactly (`settleLine`, isotonic regression) towards the barycentre of its
 *      neighbours — or, with a previous layout, towards the previous position, so only nodes that must make room move;
 *   6. pins: a pinned node stands exactly at its pin; its neighbours are pulled towards it;
 *   7. routes: polylines from the border of one box to the border of the other, through the dummy positions,
 *      leaving and entering a layer band vertically (no route passes through a node), ports spread along the border.
 */

export interface UV { u: number; v: number }

export interface LayeredNode {
  readonly id: string;
  /** Size along the layers (u) and across them (v). */
  readonly su: number;
  readonly sv: number;
  readonly order?: number;
  readonly pin?: UV;
  readonly prev?: UV;
  readonly prevLayer?: number;
}

export interface LayeredEdge { readonly key: string; readonly a: string; readonly b: string }

export interface LayeredInput {
  readonly nodes: readonly LayeredNode[];
  readonly edges: readonly LayeredEdge[];
  readonly box: { readonly u0: number; readonly U: number; readonly v0: number; readonly V: number };
  readonly gap: number;
  readonly hasPrevious: boolean;
  /** Previous routes in the same frame, by edge key (dummies stay where the edge ran). */
  readonly prevRoutes?: ReadonlyMap<string, readonly UV[]>;
}

export interface LayeredOutput {
  readonly pos: Map<string, UV>;
  readonly layer: Map<string, number>;
  readonly routes: Map<string, UV[]>;
  /** Edge keys reversed to break cycles. */
  readonly reversed: string[];
  /** Crossings between adjacent layers in the final order (combinatorial count). */
  readonly crossings: number;
}

export const PIN_WEIGHT = 1e9;

/**
 * ORDERED 1D PLACEMENT, EXACT: centres p[i] in the given order with p[i+1] − p[i] ≥ sep[i], minimising Σ weight·(p − desired)².
 * With c[i] the summed separations, q = p − c must be non-decreasing: an isotonic regression, solved by pooling adjacent
 * violators. A node that conflicts with nobody keeps its desired place (up to rounding) — the base of layout stability.
 */
export function settleLine(desired: readonly number[], weight: readonly number[], sep: readonly number[]): number[] {
  const n = desired.length;
  const c = new Array<number>(n);
  let acc = 0;
  for (let i = 0; i < n; i++) { c[i] = acc; acc += sep[i] ?? 0; }
  const val: number[] = [];
  const wt: number[] = [];
  const len: number[] = [];
  for (let i = 0; i < n; i++) {
    let v = desired[i] - c[i];
    let w = Math.max(weight[i], 1e-9);
    let l = 1;
    while (val.length > 0 && val[val.length - 1] > v) {
      const pv = val.pop()!, pw = wt.pop()!, pl = len.pop()!;
      v = (pv * pw + v * w) / (pw + w);
      w += pw;
      l += pl;
    }
    val.push(v); wt.push(w); len.push(l);
  }
  const out = new Array<number>(n);
  let i = 0;
  for (let b = 0; b < val.length; b++) for (let k = 0; k < len[b]; k++, i++) out[i] = val[b] + c[i];
  return out;
}

/** Weight of the box edges: stronger than any wish, weaker than a pin. */
export const BOUND_WEIGHT = 1e6;

/**
 * `settleLine` kept inside [lo, hi]: the box edges join as two heavy virtual nodes, so a row that fits stays inside
 * (it is shifted, not squeezed), and a row that does not fit hangs out evenly on both sides.
 */
export function settleBounded(desired: readonly number[], weight: readonly number[], sep: readonly number[], sizes: readonly number[], lo: number, hi: number): number[] {
  const n = desired.length;
  if (!n) return [];
  const placed = settleLine([lo, ...desired, hi], [BOUND_WEIGHT, ...weight, BOUND_WEIGHT], [sizes[0] / 2, ...sep, sizes[n - 1] / 2]);
  return placed.slice(1, n + 1);
}

interface Item {
  readonly id: string;
  readonly idx: number;
  readonly dummy: boolean;
  readonly su: number;
  readonly sv: number;
  readonly order: number;
  readonly pin?: UV;
  readonly prev?: UV;
  /** For a dummy: its edge chain and the place in it. */
  readonly chain?: number;
  layer: number;
  pos: number;
  u: number;
  v: number;
  preds: number[];
  succs: number[];
}

interface Chain { readonly key: string; readonly reversed: boolean; readonly nodes: number[] }

const median = (xs: number[]): number | undefined => {
  if (xs.length === 0) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Crossings between two adjacent layers: edges as (position above, position below), inversions counted. */
function crossingsBetween(items: readonly Item[], upper: readonly number[]): number {
  const pairs: [number, number][] = [];
  for (const i of upper) for (const s of items[i].succs) pairs.push([items[i].pos, items[s].pos]);
  pairs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let count = 0;
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) if (pairs[j][1] < pairs[i][1] && pairs[j][0] > pairs[i][0]) count++;
  return count;
}

export function layered(input: LayeredInput): LayeredOutput {
  const { gap } = input;
  const items: Item[] = [];
  const byId = new Map<string, number>();
  input.nodes.forEach((n, idx) => {
    byId.set(n.id, items.length);
    items.push({ id: n.id, idx, dummy: false, su: n.su, sv: n.sv, order: n.order ?? Infinity, pin: n.pin, prev: input.hasPrevious ? n.prev : undefined,
      layer: 0, pos: 0, u: 0, v: 0, preds: [], succs: [] });
  });
  const realCount = items.length;

  /* 1. cycles: DFS from the sources first, then everything else, in input order; an edge to a node on the stack is reversed. */
  const edges = input.edges.map((e) => ({ key: e.key, a: byId.get(e.a)!, b: byId.get(e.b)! })).filter((e) => e.a !== undefined && e.b !== undefined);
  const out: number[][] = items.map(() => []);
  const indeg = new Array<number>(realCount).fill(0);
  edges.forEach((e, k) => { if (e.a !== e.b) { out[e.a].push(k); indeg[e.b]++; } });
  const state = new Uint8Array(realCount);
  const reversedEdge = new Set<number>();
  const roots = [...items.keys()].filter((i) => indeg[i] === 0).concat([...items.keys()].filter((i) => indeg[i] !== 0));
  for (const root of roots) {
    if (state[root]) continue;
    const stack: [number, number][] = [[root, 0]];
    state[root] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const list = out[top[0]];
      if (top[1] >= list.length) { state[top[0]] = 2; stack.pop(); continue; }
      const k = list[top[1]++];
      const t = edges[k].b;
      if (state[t] === 1) reversedEdge.add(k);
      else if (state[t] === 0) { state[t] = 1; stack.push([t, 0]); }
    }
  }
  const dag = edges.map((e, k) => (e.a === e.b ? null : reversedEdge.has(k) ? { key: e.key, s: e.b, t: e.a, rev: true } : { key: e.key, s: e.a, t: e.b, rev: false }));

  /* 2. layering: longest path in topological order (smallest index first). */
  const dout: number[][] = items.map(() => []);
  const din: number[][] = items.map(() => []);
  const deg = new Array<number>(realCount).fill(0);
  dag.forEach((d, k) => { if (d) { dout[d.s].push(k); din[d.t].push(k); deg[d.t]++; } });
  const topo: number[] = [];
  const ready = new Set<number>();
  for (let i = 0; i < realCount; i++) if (deg[i] === 0) ready.add(i);
  while (ready.size) {
    const i = Math.min(...ready);
    ready.delete(i);
    topo.push(i);
    for (const k of dout[i]) if (--deg[dag[k]!.t] === 0) ready.add(dag[k]!.t);
  }
  const floor = (i: number): number => (input.hasPrevious ? Math.max(0, Math.round(input.nodes[i].prevLayer ?? 0)) : 0);
  for (const i of topo) items[i].layer = floor(i);
  for (const i of topo) for (const k of dout[i]) { const t = dag[k]!.t; items[t].layer = Math.max(items[t].layer, items[i].layer + 1); }
  if (!input.hasPrevious) {
    // a source feeding only deeper nodes sits right above its nearest successor (fewer long edges)
    for (const i of [...topo].reverse()) {
      if (din[i].length > 0 || dout[i].length === 0) continue;
      const nearest = Math.min(...dout[i].map((k) => items[dag[k]!.t].layer));
      items[i].layer = Math.max(items[i].layer, nearest - 1);
    }
  }

  /* 3. dummies for long edges. */
  const chains: Chain[] = [];
  dag.forEach((d) => {
    if (!d) return;
    const nodes = [d.s];
    const span = items[d.t].layer - items[d.s].layer;
    for (let j = 1; j < span; j++) {
      const di = items.length;
      items.push({ id: `\u0000${d.key}:${j}`, idx: di, dummy: true, su: 0, sv: 0, order: Infinity, chain: chains.length, layer: items[d.s].layer + j,
        pos: 0, u: 0, v: 0, preds: [], succs: [] });
      nodes.push(di);
    }
    nodes.push(d.t);
    for (let j = 0; j + 1 < nodes.length; j++) { items[nodes[j]].succs.push(nodes[j + 1]); items[nodes[j + 1]].preds.push(nodes[j]); }
    chains.push({ key: d.key, reversed: d.rev, nodes });
  });
  const L = items.reduce((m, it) => Math.max(m, it.layer + 1), 0);
  const layers: number[][] = Array.from({ length: L }, () => []);
  for (const it of items) layers[it.layer].push(it.idx);

  /* u: one band per layer, as thick as its thickest node. */
  const minG = Math.max(2 * gap, 16);
  const maxG = minG * 3;
  const { u0, U, v0, V } = input.box;
  const thick = layers.map((ids) => ids.reduce((m, i) => (items[i].dummy || items[i].pin ? m : Math.max(m, items[i].su)), 0));
  const sumThick = thick.reduce((a, b) => a + b, 0);
  const fillGap = L > 1 ? Math.min(maxG, Math.max(minG, (U - sumThick) / (L - 1))) : 0;
  const band: number[] = new Array<number>(L);
  if (!input.hasPrevious) {
    const total = sumThick + fillGap * (L - 1);
    let at = u0 + Math.max(0, (U - total) / 2);
    for (let k = 0; k < L; k++) { band[k] = at + thick[k] / 2; at += thick[k] + fillGap; }
  } else {
    let bottom = -Infinity;
    for (let k = 0; k < L; k++) {
      const want = median(layers[k].filter((i) => !items[i].dummy && items[i].prev && !items[i].pin).map((i) => items[i].prev!.u));
      const lowest = bottom === -Infinity ? -Infinity : bottom + minG + thick[k] / 2;
      const fallback = bottom === -Infinity ? u0 + thick[k] / 2 : bottom + fillGap + thick[k] / 2;
      band[k] = Math.max(want ?? fallback, lowest);
      bottom = band[k] + thick[k] / 2;
    }
  }
  for (const it of items) it.u = it.pin ? it.pin.u : band[it.layer];

  /* 4. order in the layers. */
  const sortLayer = (k: number, key: (i: number) => number): void => {
    layers[k].sort((a, b) => key(a) - key(b) || items[a].order - items[b].order || items[a].idx - items[b].idx);
    layers[k].forEach((i, p) => { items[i].pos = p; });
  };
  const countAll = (): number => {
    let c = 0;
    for (let k = 0; k + 1 < L; k++) c += crossingsBetween(items, layers[k]);
    return c;
  };
  /** With a previous layout: where a node (or a dummy of a kept edge) stood; NaN for new things. */
  const anchor = new Array<number>(items.length).fill(NaN);
  /** With a previous layout: the first guess for every node (anchors, new nodes between their neighbours). */
  let seed: number[] = [];
  if (!input.hasPrevious) {
    const bary =(i: number, nbrs: number[]): number => (nbrs.length ? nbrs.reduce((s, n) => s + items[n].pos, 0) / nbrs.length : items[i].pos);
    if (L > 0) sortLayer(0, () => 0);
    for (let k = 1; k < L; k++) sortLayer(k, (i) => bary(i, items[i].preds));
    let best = layers.map((l) => [...l]);
    let bestCount = countAll();
    for (let it = 0; it < 24 && bestCount > 0; it++) {
      if (it % 2 === 0) for (let k = 1; k < L; k++) sortLayer(k, (i) => bary(i, items[i].preds));
      else for (let k = L - 2; k >= 0; k--) sortLayer(k, (i) => bary(i, items[i].succs));
      const c = countAll();
      if (c < bestCount) { bestCount = c; best = layers.map((l) => [...l]); }
    }
    best.forEach((l, k) => { layers[k] = l; l.forEach((i, p) => { items[i].pos = p; }); });
    // transpose: swap neighbours while it lowers the crossings around their layer
    const local = (k: number): number => (k > 0 ? crossingsBetween(items, layers[k - 1]) : 0) + (k + 1 < L ? crossingsBetween(items, layers[k]) : 0);
    for (let pass = 0, improved = true; pass < 12 && improved; pass++) {
      improved = false;
      for (let k = 0; k < L; k++) {
        for (let p = 0; p + 1 < layers[k].length; p++) {
          const before = local(k);
          const a = layers[k][p], b = layers[k][p + 1];
          layers[k][p] = b; layers[k][p + 1] = a; items[a].pos = p + 1; items[b].pos = p;
          if (local(k) < before) improved = true;
          else { layers[k][p] = a; layers[k][p + 1] = b; items[a].pos = p; items[b].pos = p + 1; }
        }
      }
    }
  } else {
    // stability: the previous positions decide; new nodes and dummies go where their neighbours are
    for (const it of items) {
      if (it.pin) anchor[it.idx] = it.pin.v;
      else if (it.prev) anchor[it.idx] = it.prev.v;
      else if (it.dummy) {
        const route = input.prevRoutes?.get(chains[it.chain!].key);
        let bestD = minG;
        for (const p of route ?? []) { const d = Math.abs(p.u - band[it.layer]); if (d < bestD) { bestD = d; anchor[it.idx] = p.v; } }
      }
    }
    const key = [...anchor];
    for (let round = 0; round < 4; round++) {
      for (const it of items) {
        if (!Number.isNaN(anchor[it.idx])) continue;
        const known = [...it.preds, ...it.succs].map((n) => key[n]).filter((x) => !Number.isNaN(x));
        if (known.length) key[it.idx] = known.reduce((a, b) => a + b, 0) / known.length;
      }
    }
    for (let k = 0; k < L; k++) sortLayer(k, (i) => (Number.isNaN(key[i]) ? Infinity : key[i]));
    seed = key;
  }

  /* 5. coordinates across the layers. */
  const sepOf = (a: Item, b: Item): number => (a.sv + b.sv) / 2 + (a.dummy || b.dummy ? gap / 2 : gap);
  const pull = (a: Item, b: Item): number => (a.dummy && b.dummy ? 8 : a.dummy || b.dummy ? 2 : 1);
  const settle = (k: number, want: (it: Item) => number): void => {
    const ids = layers[k];
    if (!ids.length) return;
    const desired = ids.map((i) => (items[i].pin ? items[i].pin!.v : want(items[i])));
    const weight = ids.map((i) => (items[i].pin ? PIN_WEIGHT : 1));
    const sep = ids.slice(0, -1).map((i, p) => sepOf(items[i], items[ids[p + 1]]));
    const placed = settleBounded(desired, weight, sep, ids.map((i) => items[i].sv), v0, v0 + V);
    ids.forEach((i, p) => { items[i].v = placed[p]; });
  };
  const toward = (it: Item, nbrs: number[]): number => {
    let s = 0, w = 0;
    for (const n of nbrs) { const k = pull(it, items[n]); s += items[n].v * k; w += k; }
    return w ? s / w : it.v;
  };
  const vc = v0 + V / 2;
  for (const ids of layers) {
    const width = ids.reduce((s, i, p) => s + (p ? sepOf(items[ids[p - 1]], items[i]) : 0), 0);
    ids.forEach((i, p) => { items[i].v = p === 0 ? vc - width / 2 : items[ids[p - 1]].v + sepOf(items[ids[p - 1]], items[i]); });
  }
  for (const it of items) if (!Number.isNaN(seed[it.idx] ?? NaN)) it.v = seed[it.idx];
  if (!input.hasPrevious) {
    for (let it = 0; it < 12; it++) {
      const mode = it % 3;
      if (mode === 0) for (let k = 1; k < L; k++) settle(k, (x) => toward(x, x.preds));
      else if (mode === 1) for (let k = L - 2; k >= 0; k--) settle(k, (x) => toward(x, x.succs));
      else for (let k = 0; k < L; k++) settle(k, (x) => toward(x, [...x.preds, ...x.succs]));
    }
    for (let k = 0; k < L; k++) settle(k, (x) => toward(x, [...x.preds, ...x.succs]));
    if (!items.some((it) => it.pin)) {
      let lo = Infinity, hi = -Infinity;
      for (const it of items) { lo = Math.min(lo, it.v - it.sv / 2); hi = Math.max(hi, it.v + it.sv / 2); }
      if (Number.isFinite(lo)) { const shift = vc - (lo + hi) / 2; for (const it of items) it.v += shift; }
    }
  } else {
    for (let round = 0; round < 3; round++) {
      for (let k = 0; k < L; k++) settle(k, (x) => (Number.isNaN(anchor[x.idx]) ? toward(x, [...x.preds, ...x.succs]) : anchor[x.idx]));
    }
  }
  for (const it of items) if (it.pin) { it.u = it.pin.u; it.v = it.pin.v; }

  /* 7. routes. */
  const bandTop = (k: number): number => band[k] - thick[k] / 2;
  const bandBottom = (k: number): number => band[k] + thick[k] / 2;
  const inBand = (it: Item): boolean => !it.pin;
  const portsDown = new Map<number, number[]>();
  const portsUp = new Map<number, number[]>();
  chains.forEach((ch, c) => {
    const s = ch.nodes[0], t = ch.nodes[ch.nodes.length - 1];
    (portsDown.get(s) ?? portsDown.set(s, []).get(s)!).push(c);
    (portsUp.get(t) ?? portsUp.set(t, []).get(t)!).push(c);
  });
  const portOffset = new Map<string, number>();
  const spread = (node: number, list: number[], next: (c: number) => number, tag: string): void => {
    list.sort((a, b) => items[next(a)].v - items[next(b)].v || a - b);
    const m = list.length;
    const span = Math.min(items[node].sv * 0.6, (m - 1) * 10);
    list.forEach((c, i) => portOffset.set(`${tag}${c}`, m === 1 ? 0 : -span / 2 + (i * span) / (m - 1)));
  };
  for (const [s, list] of portsDown) spread(s, list, (c) => chains[c].nodes[1], 'd');
  for (const [t, list] of portsUp) spread(t, list, (c) => chains[c].nodes[chains[c].nodes.length - 2], 'p');

  const routes = new Map<string, UV[]>();
  chains.forEach((ch, c) => {
    const s = items[ch.nodes[0]], t = items[ch.nodes[ch.nodes.length - 1]];
    const sp = s.v + (portOffset.get(`d${c}`) ?? 0);
    const tp = t.v + (portOffset.get(`p${c}`) ?? 0);
    const pts: UV[] = [{ u: s.u + s.su / 2, v: sp }];
    if (inBand(s) && bandBottom(s.layer) > s.u + s.su / 2 + 0.01) pts.push({ u: bandBottom(s.layer), v: sp });
    for (let j = 1; j + 1 < ch.nodes.length; j++) {
      const d = items[ch.nodes[j]];
      pts.push({ u: bandTop(d.layer), v: d.v });
      if (thick[d.layer] > 0) pts.push({ u: bandBottom(d.layer), v: d.v });
    }
    if (inBand(t) && bandTop(t.layer) < t.u - t.su / 2 - 0.01) pts.push({ u: bandTop(t.layer), v: tp });
    pts.push({ u: t.u - t.su / 2, v: tp });
    const clean = simplify(pts);
    routes.set(ch.key, ch.reversed ? clean.reverse() : clean);
  });
  edges.forEach((e) => {
    if (e.a !== e.b) return;
    const n = items[e.a];
    const side = n.v + n.sv / 2;
    routes.set(e.key, [{ u: n.u - n.su / 4, v: side }, { u: n.u - n.su / 4, v: side + gap }, { u: n.u + n.su / 4, v: side + gap }, { u: n.u + n.su / 4, v: side }]);
  });

  const pos = new Map<string, UV>();
  const layer = new Map<string, number>();
  for (let i = 0; i < realCount; i++) { pos.set(items[i].id, { u: items[i].u, v: items[i].v }); layer.set(items[i].id, items[i].layer); }
  return { pos, layer, routes, reversed: [...reversedEdge].map((k) => edges[k].key), crossings: countAll() };
}

/** Drops repeated points and middle points on a straight line. */
export function simplify(pts: UV[]): UV[] {
  const out: UV[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.u - p.u) < 1e-6 && Math.abs(last.v - p.v) < 1e-6) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2], b = last!;
      const cross = (b.u - a.u) * (p.v - a.v) - (b.v - a.v) * (p.u - a.u);
      if (Math.abs(cross) < 1e-6) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}
