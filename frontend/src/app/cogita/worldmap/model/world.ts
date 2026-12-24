/**
 * 2026-12-18 — THE WORLD MODEL: towers and nested regions over the evidence (spec Part B3, B5, B6). Pure.
 * <code>
 *   ModelWorld   static, once per base: towers (needs, builds, question groups, effort, depth), groups (towers, `time`), regions at
 *                every nesting level under one root (ROOT = the world itself: a small world is one region), core towers per region
 *   ModelState   per learner: answers per group → GroupState → TowerState → RegionState. Nothing of it is stored
 *   effort       a tower's effort = Σ of its groups' `time` (1 each by default): "height means effort", high towers count more
 *   region       share by effort, split into nieodkryte (never) / odkryte (met, not conquered) / opanowane (conquered)
 *   core         computed: the towers most others in the region build on (transitively, inside the region) — at least CORE_MIN
 *                dependants and a quarter of the region, at most one per ten towers (1–8); plus the author's (`settings.ranks.core`)
 *   incremental  `applyAnswers` recomputes the changed groups, their towers, the direct prerequisites of a tower whose legacy evidence
 *                changed (derived evidence) and the regions above them — `state.touched` says exactly which. `advance` recomputes
 *                only towers whose `validUntil` has passed (on opening: a date comparison per tower)
 *   covers       2026-12-24 (guardians order §5) — question group → the groups a right answer to it also proves (`covers` of the
 *                questions, and cards whose facts are all asked by another card — two questions with the same `fact` count as one),
 *                followed through every step without loops (`coverClosure`). Never guessed from the towers' prerequisites. A right
 *                answer adds a covered record to every covered group (`evidence.ts`)
 *   gave         2026-12-24 — the marks of challenge runs (`~gave.<run>.<tower>` = the moment the guardian gave way, `gaveOf`): an
 *                answer of a run counts as evidence only for the groups of towers that run won, up to that moment. `applyGave`
 *                reclassifies the run's answers when a mark comes
 * </code>
 */

import { gradeOf } from '../../knowness';
import { challengeRunOf, DAY, emptyGroup, groupStateOf, KNOWING, runKey, sourceOf, type AnswerIn, type Classified, type EvidenceOptions, type GroupState, type SourceContext } from './evidence';
import { creditShare, DEFAULT_RULES, ownSignature, towerStateOf, type Credit, type LevelRuleIn, type TowerInput, type TowerState } from './towers';

/** The region that is the whole world. */
export const ROOT = '~world';
export const CORE_MIN = 2;

/* -- Input ------------------------------------------------------------------------------------------------------------------- */

export interface ModelTowerIn {
  readonly id: string;
  /** Direct prerequisites (towers). */
  readonly needs: readonly string[];
  /** Its question groups (units of its cards, suspended cards left out). */
  readonly groups: readonly string[];
  /** Prerequisite depth (0: nothing before it); default: computed from `needs`. */
  readonly depth?: number;
}

export interface ModelRegionIn {
  readonly key: string;
  readonly parent: string | null;
  /** All its towers, also those of its sub-regions. */
  readonly towers: readonly string[];
}

export interface ModelWorldInput {
  /** Foundation first (the world's order). */
  readonly towers: readonly ModelTowerIn[];
  /** Nested regions (`fromWorld.ts` `regionsIn(RgMap)`); absent: the world is one region. */
  readonly regions?: readonly ModelRegionIn[];
  /** Card key → its group (bound variants included). */
  readonly cardGroup: ReadonlyMap<string, string>;
  /** Group → its `time` factor (mean of its cards; absent: 1). */
  readonly groupTime?: ReadonlyMap<string, number>;
  /** Flow id → the towers its sections lead to (own explanation paths). */
  readonly pathTargets?: ReadonlyMap<string, readonly string[]>;
  /** Towers the author marks as core (`settings.ranks.core`). */
  readonly core?: readonly string[];
  /** The level rules (`EffectiveWorld.rules`; 0 levels → one rule from knownShare). Absent: DEFAULT_RULES. */
  readonly rules?: readonly LevelRuleIn[];
  /** 2026-12-24 — group → the groups a right answer to it also proves, one step (`fromWorld.ts` coversIn); followed transitively here. */
  readonly covers?: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-24 — question entry id → its groups (a person's `needs` may name questions). */
  readonly questionGroups?: ReadonlyMap<string, readonly string[]>;
}

/* -- Static model ------------------------------------------------------------------------------------------------------------ */

export interface ModelTower {
  readonly id: string;
  readonly needs: readonly string[];
  readonly builds: readonly string[];
  readonly groups: readonly string[];
  readonly effort: number;
  readonly depth: number;
  /** The regions it lies in, ROOT first, its deepest region last. */
  readonly path: readonly string[];
}

export interface ModelGroup {
  readonly id: string;
  readonly towers: readonly string[];
  readonly time: number;
}

export interface ModelRegion {
  readonly key: string;
  readonly parent: string | null;
  readonly children: readonly string[];
  /** All towers inside (sub-regions included), in the world's order. */
  readonly towers: readonly string[];
  /** 0 for ROOT. */
  readonly level: number;
  /** Nesting levels below it (0: its parts are towers). */
  readonly below: number;
  readonly effort: number;
  /** Core towers (computed and marked), most dependants first. */
  readonly core: readonly string[];
}

export interface ModelWorld {
  readonly towers: ReadonlyMap<string, ModelTower>;
  readonly groups: ReadonlyMap<string, ModelGroup>;
  readonly regions: ReadonlyMap<string, ModelRegion>;
  readonly root: string;
  readonly order: readonly string[];
  readonly rules: readonly LevelRuleIn[];
  readonly cardGroup: ReadonlyMap<string, string>;
  readonly pathTargets: ReadonlyMap<string, ReadonlySet<string>>;
  /** 2026-12-24 — group → every group a right answer to it also proves (transitive, without itself, nearest first). */
  readonly covers: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-24 — question entry id → its groups. */
  readonly questionGroups: ReadonlyMap<string, readonly string[]>;
}

/**
 * 2026-12-24 — COVERS, FOLLOWED THROUGH EVERY STEP WITHOUT LOOPS: per group the groups reachable over `direct` (breadth first:
 * the nearest first), itself never, only `known` groups. A loop (a covers b covers a) makes them cover each other — never endless.
 */
export function coverClosure(direct: ReadonlyMap<string, readonly string[]>, known?: (group: string) => boolean): Map<string, string[]> {
  const ok = known ?? (() => true);
  const out = new Map<string, string[]>();
  for (const g of direct.keys()) {
    if (!ok(g)) continue;
    const seen = new Set<string>([g]);
    const list: string[] = [];
    const walk = [...(direct.get(g) ?? [])];
    for (let i = 0; i < walk.length; i += 1) {
      const x = walk[i]!;
      if (seen.has(x)) continue;
      seen.add(x);
      if (!ok(x)) continue;
      list.push(x);
      for (const y of direct.get(x) ?? []) if (!seen.has(y)) walk.push(y);
    }
    if (list.length > 0) out.set(g, list);
  }
  return out;
}

/** Core towers of one region: transitive dependants inside the region, counted with bit sets in reverse world order. */
function coreOf(towers: readonly string[], builds: (id: string) => readonly string[], marked: ReadonlySet<string>): string[] {
  const n = towers.length;
  const index = new Map(towers.map((id, i) => [id, i] as const));
  const words = (n + 31) >> 5;
  const below = new Array<Uint32Array>(n);
  const count = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    const bits = new Uint32Array(words);
    for (const b of builds(towers[i]!)) {
      const j = index.get(b);
      if (j === undefined || j === i) continue;
      bits[j >> 5]! |= 1 << (j & 31);
      const sub = below[j];
      if (sub !== undefined) for (let w = 0; w < words; w += 1) bits[w]! |= sub[w]!;
    }
    below[i] = bits;
    let c = 0;
    for (let w = 0; w < words; w += 1) { let x = bits[w]!; while (x !== 0) { x &= x - 1; c += 1; } }
    count[i] = c;
  }
  const need = Math.max(CORE_MIN, Math.ceil(0.25 * (n - 1)));
  const most = Math.max(1, Math.min(8, Math.ceil(n / 10)));
  const ranked = towers.map((id, i) => [id, count[i]!] as const).filter(([, c]) => c >= need).sort((a, b) => b[1] - a[1] || index.get(a[0])! - index.get(b[0])!);
  const out = ranked.slice(0, most).map(([id]) => id);
  for (const id of towers) if (marked.has(id) && !out.includes(id)) out.push(id);
  return out;
}

export function buildModelWorld(input: ModelWorldInput): ModelWorld {
  const known = new Set(input.towers.map((t) => t.id));
  const builds = new Map<string, string[]>();
  for (const t of input.towers) for (const n of t.needs) if (known.has(n) && n !== t.id) { const l = builds.get(n) ?? []; if (!l.includes(t.id)) l.push(t.id); builds.set(n, l); }
  const time = (g: string): number => { const v = input.groupTime?.get(g); return v !== undefined && Number.isFinite(v) && v > 0 ? v : 1; };
  /* Depth from needs when not given (foundation-first order). */
  const depth = new Map<string, number>();
  for (const t of input.towers) depth.set(t.id, t.depth ?? Math.max(-1, ...t.needs.filter((n) => known.has(n) && n !== t.id).map((n) => depth.get(n) ?? 0)) + 1);
  const order = input.towers.map((t) => t.id);
  const orderIx = new Map(order.map((id, i) => [id, i] as const));

  /* Regions: ROOT over everything; given regions under it (unknown parents → ROOT). */
  const given = (input.regions ?? []).filter((r) => r.key !== ROOT);
  const keys = new Set(given.map((r) => r.key));
  const parentOf = new Map<string, string>(given.map((r) => [r.key, r.parent !== null && keys.has(r.parent) && r.parent !== r.key ? r.parent : ROOT] as const));
  const towersOf = new Map<string, string[]>([[ROOT, order.slice()]]);
  for (const r of given) towersOf.set(r.key, [...new Set(r.towers.filter((t) => known.has(t)))].sort((a, b) => orderIx.get(a)! - orderIx.get(b)!));
  const levelOf = (k: string): number => { let l = 0; let at = k; for (let g = 0; g < 32 && at !== ROOT; g += 1) { at = parentOf.get(at) ?? ROOT; l += 1; } return l; };
  const children = new Map<string, string[]>();
  for (const r of given) { const p = parentOf.get(r.key)!; const l = children.get(p) ?? []; l.push(r.key); children.set(p, l); }
  const allKeys = [ROOT, ...given.map((r) => r.key)];
  const belowOf = new Map<string, number>();
  const below = (k: string): number => { const b = belowOf.get(k); if (b !== undefined) return b; const kids = children.get(k) ?? []; const v = kids.length === 0 ? 0 : 1 + Math.max(...kids.map(below)); belowOf.set(k, v); return v; };

  /* Tower paths: ROOT, then every region holding it by level. */
  const paths = new Map<string, string[]>(order.map((id) => [id, [ROOT]] as const));
  for (const k of given.map((r) => r.key).sort((a, b) => levelOf(a) - levelOf(b))) for (const t of towersOf.get(k)!) paths.get(t)!.push(k);

  const groupTowers = new Map<string, string[]>();
  for (const t of input.towers) for (const g of new Set(t.groups)) { const l = groupTowers.get(g) ?? []; l.push(t.id); groupTowers.set(g, l); }
  const groups = new Map<string, ModelGroup>([...groupTowers].map(([id, towers]) => [id, { id, towers, time: time(id) }] as const));
  const towers = new Map<string, ModelTower>();
  for (const t of input.towers) {
    const gs = [...new Set(t.groups)];
    towers.set(t.id, {
      id: t.id, needs: [...new Set(t.needs.filter((n) => known.has(n) && n !== t.id))], builds: builds.get(t.id) ?? [], groups: gs,
      effort: gs.length === 0 ? 0 : gs.reduce((s, g) => s + time(g), 0), depth: depth.get(t.id) ?? 0, path: paths.get(t.id)!
    });
  }
  const marked = new Set((input.core ?? []).filter((t) => known.has(t)));
  const regions = new Map<string, ModelRegion>();
  for (const k of allKeys) {
    const list = towersOf.get(k)!;
    regions.set(k, {
      key: k, parent: k === ROOT ? null : parentOf.get(k)!, children: children.get(k) ?? [], towers: list, level: k === ROOT ? 0 : levelOf(k), below: below(k),
      effort: list.reduce((s, id) => s + towers.get(id)!.effort, 0), core: coreOf(list, (id) => towers.get(id)?.builds ?? [], marked)
    });
  }
  const pathTargets = new Map<string, ReadonlySet<string>>([...(input.pathTargets ?? new Map<string, readonly string[]>())].map(([f, ts]) => [f, new Set(ts)] as const));
  const rules = input.rules !== undefined ? input.rules : DEFAULT_RULES;
  const covers = input.covers === undefined ? new Map<string, string[]>() : coverClosure(input.covers, (g) => groups.has(g));
  const questionGroups = new Map<string, readonly string[]>();
  for (const [q, gs] of input.questionGroups ?? []) { const l = [...new Set(gs.filter((g) => groups.has(g)))]; if (l.length > 0) questionGroups.set(q, l); }
  return { towers, groups, regions, root: ROOT, order, rules, cardGroup: input.cardGroup, pathTargets, covers, questionGroups };
}

/* -- Learner state ----------------------------------------------------------------------------------------------------------- */

/** 2026-12-24 — the marks of challenge runs: run (`runKey`) → tower → the moment its guardian gave way in that run. */
export type Gave = ReadonlyMap<string, ReadonlyMap<string, number>>;

export const GAVE_PREFIX = '~gave.';
/** The learner value that marks a tower won in a challenge run (`challenge.ts` gaveWayWrites writes it; never taken back). */
export const gaveKey = (run: string, tower: string): string => `${GAVE_PREFIX}${runKey(run)}.${tower}`;
/** 2026-12-24 — the learner's cut-over to the guardian rules (`EvidenceOptions.legacyUntil`): written once, the earliest stays. */
export const RULES_SINCE_KEY = '~rules.since';

/** The run marks among the learner values (`~gave.<run>.<tower>` = moment > 0). */
export function gaveOf(values: Readonly<Record<string, number>> | undefined): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const [k, v] of Object.entries(values ?? {})) {
    if (!k.startsWith(GAVE_PREFIX) || typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    const rest = k.slice(GAVE_PREFIX.length);
    const dot = rest.indexOf('.');
    if (dot <= 0 || dot === rest.length - 1) continue;
    const run = rest.slice(0, dot), tower = rest.slice(dot + 1);
    const m = out.get(run) ?? new Map<string, number>();
    m.set(tower, Math.max(m.get(tower) ?? 0, v));
    out.set(run, m);
  }
  return out;
}

/** A short signature of the marks (what changed between two readings). */
export const gaveSignature = (gave: Gave | undefined): string =>
  gave === undefined ? '' : [...gave].map(([r, m]) => `${r}:${[...m].map(([t, v]) => `${t}=${v}`).sort().join(',')}`).sort().join('|');

export interface ModelOptions extends EvidenceOptions, Omit<SourceContext, 'pathTargets' | 'challengeWon'> {
  /** Towers met elsewhere (own path travelled, a story stop) — they count as "odkryte" even without an answer. */
  readonly seen?: (tower: string) => boolean;
  /** Levels reached before the model, per tower (`fromWorld.ts` creditsOf: placement credits, stored runs). */
  readonly credits?: ReadonlyMap<string, readonly Credit[]>;
  /** 2026-12-24 — the marks of challenge runs (`gaveOf(values)`); absent: no run won anything. */
  readonly gave?: Gave;
}

export type Category = 'never' | 'met' | 'conquered';
export const categoryOf = (t: TowerState): Category => (t.conquered ? 'conquered' : t.met ? 'met' : 'never');

export interface RegionState {
  readonly key: string;
  readonly effort: number;
  /** Effort per part: nieodkryte / odkryte / opanowane. */
  readonly never: number;
  readonly met: number;
  readonly conquered: number;
  /** conquered / effort (0–1; an empty region: 0). */
  readonly share: number;
  readonly towers: number;
  readonly conqueredTowers: number;
  readonly metTowers: number;
  readonly fadedTowers: number;
}

export interface Touched {
  readonly groups: readonly string[];
  readonly towers: readonly string[];
  readonly regions: readonly string[];
}

export interface ModelState {
  readonly now: number;
  readonly options: ModelOptions;
  readonly answers: ReadonlyMap<string, readonly Classified[]>;
  readonly groups: ReadonlyMap<string, GroupState>;
  readonly towers: ReadonlyMap<string, TowerState>;
  readonly regions: ReadonlyMap<string, RegionState>;
  /** Grows with every change (a memo key for the UI). */
  readonly version: number;
  /** What the last build / change / advance recomputed. */
  readonly touched: Touched;
}

const ctxOf = (world: ModelWorld, o: ModelOptions): SourceContext => {
  const gave = o.gave;
  return {
    pathTargets: world.pathTargets, ...(o.isVote === undefined ? {} : { isVote: o.isVote }), ...(o.isTask === undefined ? {} : { isTask: o.isTask }),
    ...(o.classOnly === undefined ? {} : { classOnly: o.classOnly }),
    ...(gave === undefined || gave.size === 0 ? {} : { challengeWon: (run: string, towers: readonly string[], at: number) => { const m = gave.get(run); return m !== undefined && towers.some((t) => (m.get(t) ?? -Infinity) >= at); } })
  };
};

const groupOf = (groups: ReadonlyMap<string, GroupState>, g: string): GroupState => groups.get(g) ?? emptyGroup(g);

/**
 * Classifies one answer into the lists (`add`): its own group, and — a right answer of a source people know — a covered record for
 * every group it covers (classified with THAT group's towers: a run's covered record counts where the run won that group's tower).
 */
function classifyInto(world: ModelWorld, ctx: SourceContext, a: AnswerIn, add: (group: string, c: Classified) => void): void {
  const g = a.group ?? world.cardGroup.get(a.key);
  const mg = g === undefined ? undefined : world.groups.get(g);
  if (mg === undefined) return;
  const via = a.via ?? '';
  const source = sourceOf(a, mg.towers, ctx);
  add(mg.id, { at: a.at, correctness: a.correctness, source, via });
  if (!KNOWING.has(source) || gradeOf(a.correctness) !== 'correct') return;
  for (const p of world.covers.get(mg.id) ?? []) {
    const mp = world.groups.get(p);
    if (mp === undefined) continue;
    const ps = sourceOf(a, mp.towers, ctx);
    if (KNOWING.has(ps)) add(p, { at: a.at, correctness: 1, source: ps, via, covered: true });
  }
}

export function towerInputOf(world: ModelWorld, groups: ReadonlyMap<string, GroupState>, id: string, options: ModelOptions = {}): TowerInput {
  const t = world.towers.get(id);
  if (t === undefined) return { groups: [], dependants: [] };
  const own = t.groups.map((g) => groupOf(groups, g));
  const dependants = t.builds.map((b) => (world.towers.get(b)?.groups ?? []).map((g) => groupOf(groups, g)));
  const list = (options.credits?.get(id) ?? []).filter((c) => Number.isFinite(c.at) && c.at > 0 && Number.isFinite(c.level) && c.level >= 1);
  if (list.length === 0) return { groups: own, dependants };
  const floor = Math.max(0, options.freshFloor ?? DAY);
  const credits = list.map((c) => ({ at: c.at, share: creditShare(world.rules, c.level), until: own.map((g) => Math.max(g.due ?? 0, c.at + floor)) }));
  return { groups: own, dependants, credits };
}

const regionOf = (key: string, s: { effort: number; never: number; met: number; conquered: number; towers: number; conqueredTowers: number; metTowers: number; fadedTowers: number }): RegionState => ({ key, ...s, share: s.effort > 0 ? s.conquered / s.effort : 0 });

function regionsFrom(world: ModelWorld, towers: ReadonlyMap<string, TowerState>): Map<string, RegionState> {
  const out = new Map<string, RegionState>();
  for (const r of world.regions.values()) {
    const s = { effort: 0, never: 0, met: 0, conquered: 0, towers: r.towers.length, conqueredTowers: 0, metTowers: 0, fadedTowers: 0 };
    for (const id of r.towers) {
      const ts = towers.get(id)!;
      const e = world.towers.get(id)!.effort;
      s.effort += e;
      const c = categoryOf(ts);
      s[c] += e;
      if (c === 'conquered') s.conqueredTowers += 1; else if (c === 'met') s.metTowers += 1;
      if (ts.faded) s.fadedTowers += 1;
    }
    out.set(r.key, regionOf(r.key, s));
  }
  return out;
}

/** The whole state from all answers (on load). */
export function buildModel(world: ModelWorld, answers: Iterable<AnswerIn>, now: number, options: ModelOptions = {}): ModelState {
  const ctx = ctxOf(world, options);
  const lists = new Map<string, Classified[]>();
  const add = (g: string, c: Classified) => { const l = lists.get(g); if (l === undefined) lists.set(g, [c]); else l.push(c); };
  for (const a of answers) classifyInto(world, ctx, a, add);
  const groups = new Map<string, GroupState>();
  for (const [g, l] of lists) groups.set(g, groupStateOf(g, l, options));
  const towers = new Map<string, TowerState>();
  for (const id of world.order) towers.set(id, towerStateOf(id, towerInputOf(world, groups, id, options), world.rules, now, options.seen?.(id) === true));
  return {
    now, options, answers: lists, groups, towers, regions: regionsFrom(world, towers), version: 1,
    touched: { groups: [...lists.keys()], towers: world.order, regions: [...world.regions.keys()] }
  };
}

/** Recompute `ids` (towers) at `now` and the regions above them; returns the new maps and what was touched. */
function recompute(world: ModelWorld, state: ModelState, groups: ReadonlyMap<string, GroupState>, ids: ReadonlySet<string>, now: number): { towers: Map<string, TowerState>; regions: Map<string, RegionState>; regionKeys: string[] } {
  const towers = new Map(state.towers);
  const regions = new Map(state.regions);
  const touchedRegions = new Set<string>();
  const delta = new Map<string, { effort: number; never: number; met: number; conquered: number; towers: number; conqueredTowers: number; metTowers: number; fadedTowers: number }>();
  for (const id of ids) {
    const mt = world.towers.get(id);
    if (mt === undefined) continue;
    const before = towers.get(id)!;
    const after = towerStateOf(id, towerInputOf(world, groups, id, state.options), world.rules, now, state.options.seen?.(id) === true);
    towers.set(id, after);
    for (const k of mt.path) touchedRegions.add(k);
    const cb = categoryOf(before), ca = categoryOf(after);
    if (cb === ca && before.faded === after.faded) continue;
    for (const k of mt.path) {
      const d = delta.get(k) ?? { effort: 0, never: 0, met: 0, conquered: 0, towers: 0, conqueredTowers: 0, metTowers: 0, fadedTowers: 0 };
      d[cb] -= mt.effort; d[ca] += mt.effort;
      if (cb === 'conquered') d.conqueredTowers -= 1; else if (cb === 'met') d.metTowers -= 1;
      if (ca === 'conquered') d.conqueredTowers += 1; else if (ca === 'met') d.metTowers += 1;
      d.fadedTowers += (after.faded ? 1 : 0) - (before.faded ? 1 : 0);
      delta.set(k, d);
    }
  }
  for (const [k, d] of delta) {
    const r = regions.get(k)!;
    regions.set(k, regionOf(k, {
      effort: r.effort, never: r.never + d.never, met: r.met + d.met, conquered: r.conquered + d.conquered, towers: r.towers,
      conqueredTowers: r.conqueredTowers + d.conqueredTowers, metTowers: r.metTowers + d.metTowers, fadedTowers: r.fadedTowers + d.fadedTowers
    }));
  }
  return { towers, regions, regionKeys: [...touchedRegions] };
}

/** Towers whose level held until a moment now passed: recompute them (and the regions above). */
export function advance(world: ModelWorld, state: ModelState, now: number): ModelState {
  if (now <= state.now) return state;
  const due = new Set<string>();
  for (const [id, t] of state.towers) if (t.validUntil !== null && t.validUntil <= now) due.add(id);
  if (due.size === 0) return { ...state, now, touched: { groups: [], towers: [], regions: [] } };
  const r = recompute(world, state, state.groups, due, now);
  return { ...state, now, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [], towers: [...due], regions: r.regionKeys } };
}

/**
 * New answers (one or a few): their groups, the towers holding those groups, the direct prerequisites of a tower whose own evidence
 * changed (they read it as derived evidence), and the regions above all of them. `now`: default the latest answer (never earlier
 * than the state's own time); the state is advanced to it first.
 */
export function applyAnswers(world: ModelWorld, state0: ModelState, answers: readonly AnswerIn[], now?: number): ModelState {
  const latest = Math.max(state0.now, now ?? Math.max(state0.now, ...answers.map((a) => (Number.isFinite(a.at) ? a.at : 0))));
  const state = advance(world, state0, latest);
  const ctx = ctxOf(world, state.options);
  const lists = new Map(state.answers);
  const changed = new Set<string>();
  const add = (g: string, c: Classified) => { lists.set(g, [...(lists.get(g) ?? []), c]); changed.add(g); };
  for (const a of answers) classifyInto(world, ctx, a, add);
  if (changed.size === 0) return state;
  return withLists(world, state, lists, changed, latest);
}

/** The groups `changed` from `lists` (state.options), their towers, the prerequisites whose derived input changed, the regions. */
function withLists(world: ModelWorld, state: ModelState, lists: ReadonlyMap<string, readonly Classified[]>, changed: ReadonlySet<string>, latest: number): ModelState {
  const groups = new Map(state.groups);
  for (const g of changed) groups.set(g, groupStateOf(g, lists.get(g) ?? [], state.options));
  const ids = new Set<string>();
  for (const g of changed) for (const t of world.groups.get(g)?.towers ?? []) ids.add(t);
  for (const t of [...ids]) {
    const mt = world.towers.get(t)!;
    const before = ownSignature(mt.groups.map((g) => groupOf(state.groups, g)));
    const after = ownSignature(mt.groups.map((g) => groupOf(groups, g)));
    if (before !== after) for (const n of mt.needs) ids.add(n);
  }
  const r = recompute(world, state, groups, ids, latest);
  return {
    ...state, now: latest, answers: lists, groups, towers: r.towers, regions: r.regions, version: state.version + 1,
    touched: { groups: [...changed], towers: [...ids], regions: r.regionKeys }
  };
}

/**
 * 2026-12-24 (guardians order §5) — THE MARKS OF CHALLENGE RUNS CHANGED (a guardian gave way: `gaveWayWrites` was stored): the
 * answers of the runs whose marks differ are classified anew (challenge where that run won the group's tower up to that moment,
 * else trial), and only their groups, towers and regions are recomputed. `gave` replaces the marks.
 */
export function applyGave(world: ModelWorld, state0: ModelState, gave: Gave, now?: number): ModelState {
  const state = advance(world, state0, Math.max(state0.now, now ?? state0.now));
  const was = state.options.gave;
  const runs = new Set<string>();
  for (const [r, m] of gave) { const o = was?.get(r); if (o === undefined || o.size !== m.size || [...m].some(([t, v]) => o.get(t) !== v)) runs.add(r); }
  for (const r of was?.keys() ?? []) if (!gave.has(r)) runs.add(r);
  const next: ModelState = { ...state, options: { ...state.options, gave } };
  if (runs.size === 0) return next;
  const ctx = ctxOf(world, next.options);
  const lists = new Map(state.answers);
  const changed = new Set<string>();
  for (const [g, list] of state.answers) {
    const mg = world.groups.get(g);
    if (mg === undefined) continue;
    let any = false;
    const out = list.map((c) => {
      const run = challengeRunOf(c.via);
      if (run === null || !runs.has(run) || (c.source !== 'challenge' && c.source !== 'trial')) return c;
      const source = sourceOf({ key: '', via: c.via, at: c.at }, mg.towers, ctx);
      if (source === c.source) return c;
      any = true;
      return { ...c, source };
    });
    if (any) { lists.set(g, out); changed.add(g); }
  }
  if (changed.size === 0) return next;
  return withLists(world, next, lists, changed, next.now);
}

/**
 * Credits changed (a placement credited or withdrew a tower, a run was stored): `changes` replaces the credits of the towers it
 * names (an empty list removes them); those towers and the regions above are recomputed at `now` (default: the state's time).
 */
export function applyCredits(world: ModelWorld, state0: ModelState, changes: ReadonlyMap<string, readonly Credit[]>, now?: number): ModelState {
  const state = advance(world, state0, Math.max(state0.now, now ?? state0.now));
  const credits = new Map(state.options.credits ?? []);
  const ids = new Set<string>();
  for (const [t, list] of changes) {
    if (!world.towers.has(t)) continue;
    if (list.length === 0) credits.delete(t); else credits.set(t, list);
    ids.add(t);
  }
  if (ids.size === 0) return state;
  const next: ModelState = { ...state, options: { ...state.options, credits } };
  const r = recompute(world, next, next.groups, ids, next.now);
  return { ...next, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [], towers: [...ids], regions: r.regionKeys } };
}

/* -- Reading ----------------------------------------------------------------------------------------------------------------- */

/** Towers of a region that are not conquered and whose prerequisites all are ("gotowe do ataku"). */
export function attackableIn(world: ModelWorld, state: ModelState, region: string): string[] {
  const r = world.regions.get(region);
  if (r === undefined) return [];
  return r.towers.filter((id) => state.towers.get(id)?.conquered === false && world.towers.get(id)!.needs.every((n) => state.towers.get(n)?.conquered === true));
}

/** The regions above a region (ROOT first), without itself. */
export function ancestorsOf(world: ModelWorld, region: string): string[] {
  const out: string[] = [];
  let at = world.regions.get(region)?.parent ?? null;
  for (let g = 0; g < 32 && at !== null; g += 1) { out.unshift(at); at = world.regions.get(at)?.parent ?? null; }
  return out;
}

/** The deepest region of a tower. */
export const leafOf = (world: ModelWorld, tower: string): string => { const p = world.towers.get(tower)?.path ?? [ROOT]; return p[p.length - 1]!; };

/** The child of `region` that holds `tower` (null: the tower stands in `region` directly, or outside). */
export function childHolding(world: ModelWorld, region: string, tower: string): string | null {
  const p = world.towers.get(tower)?.path ?? [];
  const i = p.indexOf(region);
  return i < 0 || i + 1 >= p.length ? null : p[i + 1]!;
}
