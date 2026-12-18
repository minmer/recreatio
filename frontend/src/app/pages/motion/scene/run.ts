/**
 * 2026-12-18 — THE SCENE OF A WORLD, RUNNING (`model.ts` says what is in it; the world (`liveWorld.ts`) holds the things;
 * the drawing (`liveBuild.tsx`, `LiveDrawing.tsx`) shows it).
 *
 * Elements are the world's things, connections are things of a `link` kind with two ends. What this file adds:
 * <code>
 *   ports        where every element docks (its own `ports`, or the element itself as one port)
 *   connect      may a connection of this kind join these two ports? (pairs per kit, max per port, permissions)
 *   place        the space: `layout.ts` puts every element that is not pinned, routes the connections; x, y (and x2, y2
 *                of a connection) are written into the things
 *   compute      the kernel — `net.ts` (whole network at once) or `rules.ts` (states, transformations, dates) — and
 *                its results written back into every thing: through, across (= drop a→b), reading, level (potential at
 *                end a), power, state (a word: short / open / floating, or the rule kernel's state)
 *   order        in a ring, a grid or layers the learner orders the elements (the order of the world's things)
 *   learner      the tapped part, cards on blank callouts, history of values — for tasks (`task.ts`) and the panel
 * </code>
 * The kernel runs again only when its input changed (a signature of the input), so a settle per frame costs nothing.
 */

import { toNum, truth, type Env, type Expr } from '../expr';
import type { World } from '../liveWorld';
import type { Thing } from '../liveThings';
import type { WorldSpec } from '../liveModel';
import { layoutScene, type LayoutEdge, type LayoutNode, type LayoutResult, type Placed, type SpaceSpec } from './layout';
import { solveNetwork, type BranchKind, type NetBranch, type NetResult } from './net';
import { run as runRules, type Rules, type RuleState } from './rules';
import type { KindScene, WorldScene } from './model';

/** A port where it stands now (drawing or world units, like the element's x, y). */
export interface PortAt {
  /** "id.port" — or "id" for an element without ports. */
  readonly ref: string;
  readonly id: string;
  readonly name: string;
  readonly sort: string;
  readonly max: number;
  readonly x: number;
  readonly y: number;
}

/** A state of the scene that is not an error of the author: a short circuit, an open branch, a floating part. */
export interface SceneIssue {
  readonly kind: 'short' | 'open' | 'floating' | 'singular';
  readonly ids: readonly string[];
}

/** Why a connection cannot be made — a key of `scene.json` (`connect.*`). */
export type ConnectRefusal = 'noKind' | 'notAllowed' | 'samePort' | 'unknownPort' | 'pair' | 'full' | 'twice' | 'locked';

/** Names of words (`data`) of the things and of what the rule kernel makes — they become names of every thing. */
export function sceneDataNames(spec: WorldSpec): string[] {
  const out = new Set<string>();
  for (const t of spec.things) for (const k of Object.keys(t.data)) out.add(k);
  const rules = spec.scene?.kernel?.rules;
  const scan = (list: readonly Record<string, unknown>[] | undefined, keys: readonly string[]) => {
    for (const r of list ?? []) {
      for (const holder of keys.flatMap((k) => (Array.isArray(r[k]) ? r[k] as unknown[] : [r[k]]))) {
        if (typeof holder !== 'object' || holder === null) continue;
        const h = holder as Record<string, unknown>;
        for (const part of ['props', 'set', 'dates']) {
          const o = h[part];
          if (typeof o === 'object' && o !== null) for (const k of Object.keys(o)) if (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(k) && k !== 'kind') out.add(k);
        }
      }
    }
  };
  scan(rules?.transforms, ['make', 'change']);
  return [...out].slice(0, 40);
}

const ORDERED = new Set(['ring', 'grid', 'layers']);
const KERNEL_OUT = ['through', 'across', 'reading', 'level', 'power', 'state'] as const;

interface RoleRun {
  readonly value: Expr | null;
  readonly r: Expr | null;
}

export class SceneRun {
  /** Elements that stand where the author or the learner put them (the layout goes around them). */
  readonly pinned = new Set<string>();
  /** The space's box when the document gives none: the drawing (set by the builder). */
  frameBox: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 360, h: 240 };
  /** Drawing units per CSS pixel at 330 px width (texts stay ≥ 11 px): `drawing width / 330`. */
  unit = 1;
  layout: LayoutResult | null = null;
  net: NetResult | null = null;
  issues: SceneIssue[] = [];
  /** Potentials of the ports ("id.port" → across), for the inspector. */
  readonly levels = new Map<string, number>();
  /** What the rule kernel fired last, and its problems. */
  fired: readonly string[] = [];
  problems: readonly string[] = [];
  /** The last tapped part (a point / find-the-error task). */
  tapped: string | null = null;
  /** Cards on blank callouts: callout id → card id. */
  readonly cards = new Map<string, string>();
  /** The kind of connection the learner draws next (several may be drawable: + and − arrows). */
  drawKind: string | null = null;
  /** History of the values in `history` (time or change number, value). */
  readonly history: { at: number; v: number }[][];
  private readonly historyExprs: readonly (Expr | null)[];
  private readonly roles = new Map<string, RoleRun>();
  private readonly lookExprs: Partial<Record<'flow' | 'color' | 'width' | 'number', Expr | null>> = {};
  private readonly calloutShows: readonly (Expr | null)[];
  private signature = '';
  private dirty = true;
  private changes = 0;

  constructor(
    readonly world: World,
    readonly spec: WorldScene,
    compile: (source: string, where: string) => Expr | null,
    private readonly global: Env
  ) {
    for (const k of world.spec.kinds) {
      const role = k.scene?.net ?? null;
      if (role !== null) {
        this.roles.set(k.name, {
          value: role.value === null ? null : compile(role.value, `world.kinds „${k.name}".net.value`),
          r: role.r === null ? null : compile(role.r, `world.kinds „${k.name}".net.r`)
        });
      }
    }
    for (const key of ['flow', 'color', 'width', 'number'] as const) {
      const m = spec.look[key];
      if (m !== null) this.lookExprs[key] = compile(m.value, `world.look.${key}.value`);
    }
    this.historyExprs = spec.history.map((h, i) => compile(h.value, `world.history[${i}].value`));
    this.history = spec.history.map(() => []);
    this.calloutShows = spec.callouts.map((c, i) => (c.show === null ? null : compile(c.show, `world.callouts[${i}].show`)));
    for (const t of world.spec.things) if (t.ends === null && 'x' in t.props && 'y' in t.props) this.pinned.add(t.id);
    const drawable = this.drawKinds();
    this.drawKind = drawable[0] ?? null;
  }

  /* -- what is what ------------------------------------------------------------------------------------------------ */

  sceneOf(t: Thing): KindScene | null {
    return t.kind.spec.scene;
  }

  isLink(t: Thing): boolean {
    return t.ends !== null;
  }

  elements(): Thing[] {
    return this.world.ordered().filter((t) => t.ends === null);
  }

  links(): Thing[] {
    return this.world.ordered().filter((t) => t.ends !== null);
  }

  /** Is the order of the elements meaningful (ring, grid, layers — the learner orders them)? */
  ordered(): boolean {
    return ORDERED.has(this.spec.space?.kind ?? 'free');
  }

  /** The words of an element or a connection: its `text`, else its kind's label. */
  textOf(t: Thing): string {
    const own = t.data.text ?? '';
    if (own !== '') return own;
    const spec = this.world.spec.things.find((s) => s.id === t.id);
    return spec?.text || t.kind.spec.label;
  }

  /** The font size of scene words (drawing units): at least 11 px at 330 px drawing width. */
  fontSize(): number {
    return Math.max(11.5 * this.unit, 1);
  }

  /** The box of an element (its card, or its kind's `box`). */
  sizeOf(t: Thing): readonly [number, number] {
    const sc = this.sceneOf(t);
    const box = sc?.box ?? [96, 30];
    const placed = this.layout?.at[t.id];
    if (placed?.rect !== undefined) return [placed.rect.w, placed.rect.h];
    if (t.kind.spec.shapes.length > 0) return box;
    const fs = this.fontSize();
    const w = Math.max(box[0], this.textOf(t).length * fs * 0.56 + fs * 1.4);
    return [w, Math.max(box[1], fs * 2.2)];
  }

  /** The ports of an element where they stand now. */
  portsOf(t: Thing): PortAt[] {
    if (t.ends !== null) return [];
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    const sc = this.sceneOf(t);
    if (sc === null || sc.ports.length === 0) return [{ ref: t.id, id: t.id, name: '', sort: sc?.port ?? 'node', max: 0, x, y }];
    return sc.ports.map((p) => ({ ref: `${t.id}.${p.name}`, id: t.id, name: p.name, sort: p.sort, max: p.max, x: x + p.x, y: y + p.y }));
  }

  port(ref: string): PortAt | null {
    const id = ref.split('.')[0];
    const t = this.world.get(id);
    if (t === undefined) return null;
    return this.portsOf(t).find((p) => p.ref === ref) ?? null;
  }

  /** How many connections a port has now. */
  used(ref: string): number {
    return this.links().filter((l) => l.ends!.includes(ref)).length;
  }

  /* -- connecting ------------------------------------------------------------------------------------------------- */

  /** The connection kinds the learner may draw (kind `can.connect` and the world's `allow.connect`). */
  drawKinds(): string[] {
    if (!this.spec.connect) return [];
    return this.world.spec.kinds.filter((k) => k.scene?.link != null && k.scene.connect).map((k) => k.name);
  }

  /** May the learner dock new connections at this element? */
  connectable(t: Thing): boolean {
    return t.ends === null && t.lock !== true && (this.sceneOf(t)?.connect ?? false) && this.drawKinds().length > 0;
  }

  /** Why a connection of kind `kindName` from `a` to `b` cannot be made — `null`: it can. */
  cannotConnect(kindName: string, a: string, b: string, via: 'hand' | 'rule'): ConnectRefusal | null {
    const kind = this.world.spec.kinds.find((k) => k.name === kindName);
    const link = kind?.scene?.link ?? null;
    if (kind === undefined || link === null) return 'noKind';
    if (a === b || a.split('.')[0] === b.split('.')[0]) return 'samePort';
    const pa = this.port(a);
    const pb = this.port(b);
    if (pa === null || pb === null) return 'unknownPort';
    if (via === 'hand') {
      if (!this.drawKinds().includes(kindName)) return 'notAllowed';
      const ta = this.world.get(pa.id)!;
      const tb = this.world.get(pb.id)!;
      if (!this.connectable(ta) || !this.connectable(tb)) return 'locked';
    }
    if (link.pairs.length > 0 && !link.pairs.some(([x, y]) => (x === pa.sort && y === pb.sort) || (x === pb.sort && y === pa.sort))) return 'pair';
    if ((pa.max > 0 && this.used(a) >= pa.max) || (pb.max > 0 && this.used(b) >= pb.max)) return 'full';
    if (this.links().some((l) => l.kind.spec.name === kindName && ((l.ends![0] === a && l.ends![1] === b) || (l.ends![0] === b && l.ends![1] === a)))) return 'twice';
    return null;
  }

  /* -- place ------------------------------------------------------------------------------------------------------ */

  /** The structure changed (a thing more or less, another order): place everything again. */
  relinked(): void {
    this.dirty = true;
    this.place();
  }

  /** The drawing's box and scale (from the builder) — a new box places again. */
  frame(box: { x: number; y: number; w: number; h: number }, unit: number): void {
    const same = box.x === this.frameBox.x && box.y === this.frameBox.y && box.w === this.frameBox.w && box.h === this.frameBox.h && unit === this.unit;
    if (same) return;
    this.frameBox = box;
    this.unit = unit;
    this.layout = null;
    this.place();
  }

  /** An element was moved by hand and let go: in an ordered space it takes the nearest place in the order. */
  dropped(t: Thing): boolean {
    if (!this.ordered() || t.ends !== null) { this.place(); return false; }
    const els = this.elements().filter((e) => e.parent === null);
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    let best = els.indexOf(t);
    let dist = Infinity;
    els.forEach((e, i) => {
      const p = this.layout?.at[e.id];
      if (p === undefined) return;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < dist) { dist = d; best = i; }
    });
    this.pinned.delete(t.id);
    const moved = this.world.moveTo(t, best);
    if (!moved) this.place();
    return moved;
  }

  private space(): SpaceSpec {
    const s = this.spec.space;
    const b = s?.box ?? null;
    const f = this.frameBox;
    const pad = 8 * this.unit;
    const box = b !== null ? { x: b[0], y: b[1], w: b[2], h: b[3] } : { x: f.x + pad, y: f.y + pad, w: Math.max(10, f.w - 2 * pad), h: Math.max(10, f.h - 2 * pad) };
    return { ...(s?.options ?? {}), kind: s?.kind ?? 'free', box } as SpaceSpec;
  }

  /** Where every element stands (layout) and where every connection runs — written into the things. */
  place(): void {
    const els = this.elements();
    const ordered = this.ordered();
    const nodes: LayoutNode[] = els.map((t, i) => {
      const [w, h] = this.sizeOf(t);
      const node: LayoutNode = { id: t.id, w, h };
      if (this.pinned.has(t.id)) node.pin = { x: toNum(t.env.x), y: toNum(t.env.y) };
      if (t.parent !== null) node.parent = t.parent.id;
      node.order = !ordered && t.kind.props.has('order') ? toNum(t.env.order) : i;
      for (const key of ['value', 'from', 'to', 'row', 'col'] as const) if (t.kind.props.has(key)) node[key] = toNum(t.env[key]);
      const role = t.data.role;
      if (role === 'station' || role === 'input' || role === 'output' || role === 'centre') node.role = role;
      return node;
    });
    const edges: LayoutEdge[] = this.links().map((l) => ({ id: l.id, a: l.ends![0].split('.')[0], b: l.ends![1].split('.')[0] }));
    let result: LayoutResult;
    try {
      result = layoutScene(this.space(), nodes, edges, this.layout ?? undefined);
    } catch {
      result = { at: {}, edges: {}, issues: [] };
    }
    this.layout = result;
    for (const t of els) {
      const p = result.at[t.id];
      if (p === undefined || this.pinned.has(t.id)) continue;
      t.env.x = p.x;
      t.env.y = p.y;
    }
    this.dirty = false;
    this.geometry();
    this.world.touchAll();
  }

  /** The placed result of an element (section rect, ring angle …) — `undefined`: none. */
  placed(id: string): Placed | undefined {
    return this.layout?.at[id];
  }

  /** The route of a connection: its points (first and last on its ports or element borders). */
  route(l: Thing): [number, number][] {
    if (l.ends === null) return [];
    const pa = this.port(l.ends[0]);
    const pb = this.port(l.ends[1]);
    if (pa === null || pb === null) return [];
    const named = pa.name !== '' || pb.name !== '';
    const routed = this.layout?.edges[l.id]?.points;
    if (!named && routed !== undefined && routed.length >= 2 && !this.moved(l)) return routed.map((p) => [p[0], p[1]] as [number, number]);
    const a: [number, number] = [pa.x, pa.y];
    const b: [number, number] = [pb.x, pb.y];
    return [pa.name === '' ? this.border(pa.id, a, b) : a, pb.name === '' ? this.border(pb.id, b, a) : b];
  }

  /** Has an end of this connection left the place the layout routed it from (dragged)? */
  private moved(l: Thing): boolean {
    return l.ends!.some((e) => {
      const t = this.world.get(e.split('.')[0]);
      const p = this.layout?.at[e.split('.')[0]];
      return t === undefined || p === undefined || Math.abs(p.x - toNum(t.env.x)) > 0.01 || Math.abs(p.y - toNum(t.env.y)) > 0.01;
    });
  }

  /** Where the line from `from` towards `to` leaves the box of element `id`. */
  private border(id: string, from: [number, number], to: [number, number]): [number, number] {
    const t = this.world.get(id);
    if (t === undefined) return from;
    const [w, h] = this.sizeOf(t);
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    if (dx === 0 && dy === 0) return from;
    const k = Math.min(dx === 0 ? Infinity : (w / 2 + 2) / Math.abs(dx), dy === 0 ? Infinity : (h / 2 + 2) / Math.abs(dy));
    return k >= 1 ? from : [from[0] + dx * k, from[1] + dy * k];
  }

  /** The ends of every connection into its env (x, y → x2, y2) — cheap, after every move. */
  geometry(): void {
    if (this.dirty) { this.place(); return; }
    for (const l of this.links()) {
      const pts = this.route(l);
      if (pts.length < 2) continue;
      const [x, y] = pts[0];
      const [x2, y2] = pts[pts.length - 1];
      if (l.env.x !== x || l.env.y !== y || l.env.x2 !== x2 || l.env.y2 !== y2) {
        l.env.x = x; l.env.y = y; l.env.x2 = x2; l.env.y2 = y2;
        for (const n of ['x', 'y', 'x2', 'y2']) this.world.touch(n);
      }
    }
  }

  /* -- the kernel ------------------------------------------------------------------------------------------------- */

  /**
   * THE KERNEL, AGAIN — after every change (the program's settle). Gives whether any value changed (then the lets of
   * the things run again). Without a kernel: only the places of the connections.
   */
  compute(): boolean {
    this.geometry();
    const kernel = this.spec.kernel;
    if (kernel === null) return false;
    return kernel.type === 'network' ? this.computeNetwork() : this.computeRules();
  }

  private write(t: Thing, name: (typeof KERNEL_OUT)[number], value: number | string): boolean {
    if (t.env[name] === value) return false;
    t.env[name] = value;
    this.world.touch(name);
    return true;
  }

  /** The network as `net.ts` reads it: a branch per element with a role and per connection. */
  netInput(): { input: { nodes: string[]; branches: NetBranch[]; ground?: string }; nodesOf: Map<string, readonly [string, string]> } {
    const nodes: string[] = [];
    const branches: NetBranch[] = [];
    const nodesOf = new Map<string, readonly [string, string]>();
    const seen = new Set<string>();
    const node = (n: string) => { if (!seen.has(n)) { seen.add(n); nodes.push(n); } };
    let ground: string | undefined;
    const branchOf = (t: Thing, type: BranchKind, a: string, b: string): NetBranch => {
      const run = this.roles.get(t.kind.spec.name);
      const value = run?.value == null ? null : toNum(run.value.run(t.env));
      const r = run?.r == null ? undefined : toNum(run.r.run(t.env));
      const br: NetBranch = { id: t.id, a, b, kind: type };
      switch (type) {
        case 'source': br.emf = value ?? 0; br.r = r ?? 0; if (ground === undefined) ground = a; break;
        case 'currentSource': br.i = value ?? 0; break;
        case 'switch': br.closed = value === null ? true : value !== 0 && Number.isFinite(value); if (r !== undefined) br.r = r; break;
        case 'ammeter': case 'voltmeter': if (value !== null) br.r = value; else if (r !== undefined) br.r = r; break;
        default: br.r = value ?? r ?? 0;
      }
      return br;
    };
    for (const t of this.elements()) {
      const role = this.sceneOf(t)?.net ?? null;
      if (role === null) continue;
      const ports = this.sceneOf(t)!.ports;
      const a = role.a ?? ports[0]?.name ?? 'a';
      const b = role.b ?? ports[1]?.name ?? 'b';
      const na = `${t.id}.${a}`;
      const nb = `${t.id}.${b}`;
      node(na); node(nb);
      nodesOf.set(t.id, [na, nb]);
      branches.push(branchOf(t, role.type, na, nb));
    }
    for (const l of this.links()) {
      const [a, b] = l.ends!;
      node(a); node(b);
      nodesOf.set(l.id, [a, b]);
      const role = this.sceneOf(l)?.net ?? null;
      branches.push(branchOf(l, role?.type ?? 'wire', a, b));
    }
    return { input: { nodes, branches, ...(ground === undefined ? {} : { ground }) }, nodesOf };
  }

  private computeNetwork(): boolean {
    const { input, nodesOf } = this.netInput();
    const sig = JSON.stringify(input);
    if (sig === this.signature && this.net !== null) return false;
    this.signature = sig;
    let res: NetResult;
    try { res = solveNetwork(input); } catch { res = { ok: false, issues: [{ kind: 'singular' }], across: {}, through: {}, drop: {}, power: {}, reading: {}, ground: '' }; }
    this.net = res;
    this.levels.clear();
    for (const [n, v] of Object.entries(res.across)) this.levels.set(n, v);
    const issues: SceneIssue[] = [];
    const stateOf = new Map<string, string>();
    const mark = (id: string, word: string) => { if (!stateOf.has(id)) stateOf.set(id, word); };
    for (const issue of res.issues) {
      if (issue.kind === 'short') { issues.push({ kind: 'short', ids: issue.branches }); issue.branches.forEach((b) => mark(b, 'short')); }
    }
    for (const issue of res.issues) {
      if (issue.kind === 'open') { issues.push({ kind: 'open', ids: issue.branches }); issue.branches.forEach((b) => mark(b, 'open')); }
    }
    for (const issue of res.issues) {
      if (issue.kind === 'floating') {
        const ids = [...nodesOf].filter(([, ns]) => ns.some((n) => issue.nodes.includes(n))).map(([id]) => id);
        issues.push({ kind: 'floating', ids });
        ids.forEach((id) => mark(id, 'floating'));
      }
      if (issue.kind === 'singular') issues.push({ kind: 'singular', ids: [] });
    }
    this.issues = issues;
    let changed = false;
    for (const t of this.world.ordered()) {
      const ns = nodesOf.get(t.id);
      if (ns === undefined) continue;
      const la = res.across[ns[0]] ?? 0;
      const lb = res.across[ns[1]] ?? 0;
      if (this.write(t, 'through', res.through[t.id] ?? 0)) changed = true;
      if (this.write(t, 'across', res.drop[t.id] ?? la - lb)) changed = true;
      if (this.write(t, 'reading', res.reading[t.id] ?? 0)) changed = true;
      if (this.write(t, 'power', res.power[t.id] ?? 0)) changed = true;
      if (this.write(t, 'level', t.ends === null ? la : (la + lb) / 2)) changed = true;
      if (this.write(t, 'state', stateOf.get(t.id) ?? '')) changed = true;
    }
    const overall = issues.some((i) => i.kind === 'short') ? 'short' : issues.some((i) => i.kind === 'singular') ? 'singular' : issues.some((i) => i.kind === 'floating') ? 'floating' : issues.some((i) => i.kind === 'open') ? 'open' : '';
    if (this.global.state !== overall) { this.global.state = overall; this.world.touch('state'); changed = true; }
    if (changed) this.sample();
    return changed;
  }

  /** The rule kernel's state of the scene: the elements as records (kind, text, props, words) and the state. */
  ruleState(): RuleState {
    const elements: Record<string, Record<string, unknown>> = {};
    for (const t of this.elements()) {
      const props: Record<string, unknown> = { kind: t.kind.spec.name, text: this.textOf(t) };
      for (const p of t.kind.spec.props) if (p.name !== 'x' && p.name !== 'y') props[p.name] = toNum(t.env[p.name]);
      Object.assign(props, t.data);
      elements[t.id] = props;
    }
    const state = typeof this.global.state === 'string' ? this.global.state : '';
    return { elements, ...(state === '' ? {} : { state }) };
  }

  private computeRules(): boolean {
    const before = this.ruleState();
    const sig = JSON.stringify(before);
    if (sig === this.signature) return false;
    const rules = this.spec.kernel!.rules as unknown as Rules;
    let out: ReturnType<typeof runRules>;
    try { out = runRules(before, rules, undefined, 40); } catch { this.signature = sig; return false; }
    this.fired = out.fired;
    this.problems = out.problems;
    let changed = false;
    /* Removed, changed, made — in that order (a made element may take the place of one that went). */
    for (const t of this.elements()) if (!(t.id in out.state.elements)) { this.world.drop(t); changed = true; }
    for (const [id, props] of Object.entries(out.state.elements)) {
      const t = this.world.get(id);
      const nums: Record<string, number> = {};
      const words: Record<string, string> = {};
      for (const [k, v] of Object.entries(props)) {
        if (k === 'kind' || k === 'text') continue;
        if (typeof v === 'number' && Number.isFinite(v)) nums[k] = v;
        else if (typeof v === 'string') words[k] = v;
      }
      if (typeof props.text === 'string' && props.text !== (t === undefined ? '' : this.textOf(t))) words.text = props.text;
      if (t === undefined) {
        const kind = typeof props.kind === 'string' ? props.kind : '';
        if (this.world.spawn(id, kind, nums, words) !== null) changed = true;
        continue;
      }
      for (const [k, v] of Object.entries(nums)) if (t.kind.props.has(k) && t.env[k] !== v) { t.env[k] = v; this.world.touch(k); changed = true; }
      const newWords = Object.entries(words).filter(([k, v]) => t.data[k] !== v);
      if (newWords.length > 0) { this.world.setData(t, Object.fromEntries(newWords)); changed = true; }
    }
    const state = out.state.state ?? '';
    if (this.global.state !== state) { this.global.state = state; this.world.touch('state'); changed = true; }
    this.signature = JSON.stringify(this.ruleState());
    if (changed) this.sample();
    return changed;
  }

  /* -- the look ---------------------------------------------------------------------------------------------------- */

  /** Does a look mapping apply to this thing (`on`: links, elements, all, or kind names)? */
  applies(on: readonly string[], t: Thing): boolean {
    return on.some((o) => o === 'all' || (o === 'links' && t.ends !== null) || (o === 'elements' && t.ends === null) || o === t.kind.spec.name);
  }

  /** The value a look mapping shows at a thing — `null`: the mapping is absent or does not apply. */
  lookValue(key: 'flow' | 'color' | 'width' | 'number', t: Thing): number | null {
    const m = this.spec.look[key];
    const e = this.lookExprs[key];
    if (m === null || e === null || e === undefined || !this.applies(m.on, t)) return null;
    const v = toNum(e.run(t.env));
    return Number.isFinite(v) ? v : null;
  }

  /** The state of the whole scene (the network's worst issue, or the rule kernel's state) — '' when none. */
  overall(): string {
    return typeof this.global.state === 'string' ? this.global.state : '';
  }

  calloutShown(i: number): boolean {
    const e = this.calloutShows[i];
    return e === null || e === undefined || truth(e.run(this.global));
  }

  /* -- history ----------------------------------------------------------------------------------------------------- */

  /** Remember the history values now (after a change of the kernel, or a step of the simulation). */
  sample(): void {
    if (this.historyExprs.length === 0) return;
    this.changes += 1;
    const t = toNum(this.global.t);
    const at = t > 0 ? t : this.changes;
    this.historyExprs.forEach((e, i) => {
      if (e === null) return;
      const v = toNum(e.run(this.global));
      if (!Number.isFinite(v)) return;
      const list = this.history[i];
      const last = list[list.length - 1];
      if (last !== undefined && last.v === v && last.at === at) return;
      list.push({ at, v });
      if (list.length > 80) list.splice(0, list.length - 80);
    });
  }
}
