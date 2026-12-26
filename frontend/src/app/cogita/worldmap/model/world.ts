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
 *   incremental  `applyAnswers` recomputes the changed groups, their towers and the regions above them — `state.touched` says exactly
 *                which. `advance` recomputes only towers whose `nextAt` has passed: a group sank below 100 % or 10 %, a warning begins,
 *                a tower falls (one number compared per tower). `changesOf` says what an answer (or the time) won and lost
 *   covers       2026-12-24 (guardians order §5) — question group → the groups a right answer to it also proves (`covers` of the
 *                questions, and cards whose facts are all asked by another card — two questions with the same `fact` count as one),
 *                followed through every step without loops (`coverClosure`). Never guessed from the towers' prerequisites. A right
 *                answer adds a covered record to every covered group (`evidence.ts`)
 *   gave         2026-12-24 — the marks of challenge runs (`~gave.<run>.<tower>` = the moment the guardian gave way, `gaveOf`): at that
 *                moment the tower is won (`towers.ts` marks). 2026-12-26: the run's answers count without it, too; and the host's own
 *                marks of the same kind (`marks.ts`: won, held when the spacing changed, seen fallen)
 *   since        2026-12-26 — THE DAY OF THE CHANGE: the learner's moment from which on knowness decides (`ModelOptions.since`, stored
 *                once as MEASURE_SINCE_KEY). What the old rules had won before it is read by `legacy.ts` (levels, seeds) and is where
 *                every tower starts. An answer, a mark or a credit from BEFORE that moment that arrives later (another device) reads
 *                it anew (`fromLists`); everything later stays incremental. Absent: no old rules, every answer is new
 * </code>
 *   other worlds 2026-12-26 (documentation/COGITA-WORLDS.md) — two doors, nothing else here knows of them: `ModelOptions.proven` (right
 *                answers given in another world that prove a question here: covered records like those of `covers`, with the time of the
 *                answer; `applyProven`) and `ModelOptions.outer` (what this learner has over there: only 'lacks' holds a tower up;
 *                `needsWith` / `hasTower` / `needsMet`; asked at the moment of reading, so a tower that falls there closes the way here
 *                without computing)
 */

import { gradeOf } from '../../knowness';
import { COUNTING, DAY, emptyGroup, groupStateOf, runKey, sourceOf, type AnswerIn, type Classified, type EvidenceOptions, type GroupState, type Source, type SourceContext } from './evidence';
import { legacyOf, type Credit, type Legacy } from './legacy';
import type { OuterState } from '../../worlds/types';
import type { BeforeCut } from '../../worlds/cut/before';
import { DEFAULT_RULES, type LevelRuleIn } from './rules';
import { markOf, towerStateOf, type TowerInput, type TowerMark, type TowerState } from './towers';

/** The region that is the whole world. */
export const ROOT = '~world';
export const CORE_MIN = 2;

/* -- Input ------------------------------------------------------------------------------------------------------------------- */

export interface ModelTowerIn {
  readonly id: string;
  /** Direct prerequisites (towers). */
  readonly needs: readonly string[];
  /** 2026-12-26 — what comes before it in another world ("@@mathe:@fractions"), as written. */
  readonly outer?: readonly string[];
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
  /** 2026-12-26 — it is written as a set (`RgRegion.set`): what it stands on (also outside it), and the order its towers are learned in. */
  readonly set?: { readonly base: readonly string[]; readonly order: readonly string[] };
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
  /** 2026-12-26 — the level from which on a tower is won and its ways go on (`wmRuns.ts` winLevelOf: the base's `openAt`). Absent: 1. */
  readonly win?: number;
  /** 2026-12-24 — group → the groups a right answer to it also proves, one step (`fromWorld.ts` coversIn); followed transitively here. */
  readonly covers?: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-24 — question entry id → its groups (a person's `needs` may name questions). */
  readonly questionGroups?: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-26 — a world that was cut (`worlds/cut/from.ts`): class sessions and own paths that live in another world now. */
  readonly before?: BeforeCut;
}

/* -- Static model ------------------------------------------------------------------------------------------------------------ */

export interface ModelTower {
  readonly id: string;
  readonly needs: readonly string[];
  /** 2026-12-26 — what comes before it in another world ("@@…"); absent: nothing. Never in `needs`. */
  readonly outer?: readonly string[];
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
  /** 2026-12-26 — a region written as a set: its base, its towers in the order of its list (known towers only). */
  readonly set?: { readonly base: readonly string[]; readonly order: readonly string[] };
}

export interface ModelWorld {
  readonly towers: ReadonlyMap<string, ModelTower>;
  readonly groups: ReadonlyMap<string, ModelGroup>;
  readonly regions: ReadonlyMap<string, ModelRegion>;
  readonly root: string;
  readonly order: readonly string[];
  readonly rules: readonly LevelRuleIn[];
  /** 2026-12-26 — won from this level on (1 … rules.length). */
  readonly win: number;
  readonly cardGroup: ReadonlyMap<string, string>;
  readonly pathTargets: ReadonlyMap<string, ReadonlySet<string>>;
  /** 2026-12-24 — group → every group a right answer to it also proves (transitive, without itself, nearest first). */
  readonly covers: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-24 — question entry id → its groups. */
  readonly questionGroups: ReadonlyMap<string, readonly string[]>;
  readonly before?: BeforeCut;
  /** 2026-12-26 — after a cut: a group that lives elsewhere now → every group here that a right answer to it proved (transitive). */
  readonly farCovers?: ReadonlyMap<string, readonly string[]>;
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
      id: t.id, needs: [...new Set(t.needs.filter((n) => known.has(n) && n !== t.id))], ...(t.outer === undefined || t.outer.length === 0 ? {} : { outer: [...new Set(t.outer)] }), builds: builds.get(t.id) ?? [], groups: gs,
      effort: gs.length === 0 ? 0 : gs.reduce((s, g) => s + time(g), 0), depth: depth.get(t.id) ?? 0, path: paths.get(t.id)!
    });
  }
  const marked = new Set((input.core ?? []).filter((t) => known.has(t)));
  const regions = new Map<string, ModelRegion>();
  const setAt = new Map(given.flatMap((r) => (r.set === undefined ? [] : [[r.key, { base: r.set.base.filter((t) => known.has(t)), order: r.set.order.filter((t) => known.has(t)) }] as const])));
  for (const k of allKeys) {
    const list = towersOf.get(k)!;
    const set = setAt.get(k);
    regions.set(k, {
      key: k, parent: k === ROOT ? null : parentOf.get(k)!, children: children.get(k) ?? [], towers: list, level: k === ROOT ? 0 : levelOf(k), below: below(k),
      effort: list.reduce((s, id) => s + towers.get(id)!.effort, 0), core: coreOf(list, (id) => towers.get(id)?.builds ?? [], marked), ...(set === undefined ? {} : { set })
    });
  }
  const pathTargets = new Map<string, ReadonlySet<string>>([...(input.pathTargets ?? new Map<string, readonly string[]>())].map(([f, ts]) => [f, new Set(ts)] as const));
  const rules: readonly LevelRuleIn[] = input.rules === undefined ? DEFAULT_RULES : input.rules.length > 0 ? input.rules : [{ pct: 100, attempts: 'any' }];
  const win = Math.max(1, Math.min(rules.length, Math.round(input.win ?? 1)));
  let covers = input.covers === undefined ? new Map<string, string[]>() : coverClosure(input.covers, (g) => groups.has(g));
  /* 2026-12-26 — after a cut also the chains that lead through questions of another world: for what was answered before it. */
  let farCovers: ReadonlyMap<string, readonly string[]> | undefined;
  if (input.before !== undefined && input.before.covers.size > 0) {
    const far = new Set(input.before.cards.values());
    const direct = new Map<string, readonly string[]>(input.covers);
    for (const [g, l] of input.before.covers) direct.set(g, [...new Set([...direct.get(g) ?? [], ...l])]);
    const all = [...coverClosure(direct, (g) => groups.has(g) || far.has(g))].map(([g, l]) => [g, l.filter((x) => groups.has(x))] as const).filter(([, l]) => l.length > 0);
    covers = new Map(all.filter(([g]) => groups.has(g)));
    farCovers = new Map(all.filter(([g]) => !groups.has(g)));
  }
  const questionGroups = new Map<string, readonly string[]>();
  for (const [q, gs] of input.questionGroups ?? []) { const l = [...new Set(gs.filter((g) => groups.has(g)))]; if (l.length > 0) questionGroups.set(q, l); }
  return { towers, groups, regions, root: ROOT, order, rules, win, cardGroup: input.cardGroup, pathTargets, covers, questionGroups, ...(input.before === undefined ? {} : { before: input.before }), ...(farCovers === undefined ? {} : { farCovers }) };
}

/* -- Learner state ----------------------------------------------------------------------------------------------------------- */

/** 2026-12-24 — the marks of challenge runs: run (`runKey`) → tower → the moment its guardian gave way in that run. */
export type Gave = ReadonlyMap<string, ReadonlyMap<string, number>>;

export const GAVE_PREFIX = '~gave.';
/** The learner value that marks a tower won in the arena (`challenge.ts` gaveWayWrites writes it; never taken back). */
export const gaveKey = (run: string, tower: string): string => `${GAVE_PREFIX}${runKey(run)}.${tower}`;
/** 2026-12-24 — the learner's cut-over to the guardians' rules; since 2026-12-26 no longer written, only `legacy.ts` reads it. */
export const RULES_SINCE_KEY = '~rules.since';
/**
 * 2026-12-26 — THE DAY OF THE CHANGE of this learner: when he first opened a world under the rule "knowness wins and keeps towers"
 * (`ModelOptions.since`). Written once, the earliest stays (`learn.ts`: every `~rules.` value).
 */
export const MEASURE_SINCE_KEY = '~rules.measure';
/** The day the rule came: nobody's day of the change is earlier (UTC). */
export const MEASURE_FROM = Date.UTC(2026, 11, 26);

/**
 * THE DAY TO STORE NOW (`null`: nothing). A device whose clock stands before the rule came stores none — the earliest value stays for ever,
 * and everything won before would be judged by the new rule alone, without its day. A stored day that is still ahead (a clock that ran
 * ahead) is replaced: else the old rules would go on counting until it comes.
 */
export function measureDayOf(values: Readonly<Record<string, number>> | undefined, opened: number): number | null {
  const v = values?.[MEASURE_SINCE_KEY];
  const stored = typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= opened + DAY;
  return stored || opened < MEASURE_FROM ? null : Math.floor(opened);
}

/** The two moments of a learner for `ModelOptions`; until the day is stored: `opened`, the moment his world was opened now. */
export function rulesSinceOf(values: Readonly<Record<string, number>> | undefined, opened: number): { readonly since: number; readonly guardians: number } {
  const read = (k: string): number => { const v = values?.[k]; return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, opened) : opened; };
  const since = read(MEASURE_SINCE_KEY);
  return { since, guardians: Math.min(read(RULES_SINCE_KEY), since) };
}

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

/**
 * 2026-12-26 — WHAT ANOTHER WORLD PROVES HERE: question entry id → the right answers given there that prove it, each with its moment (ms) and
 * where it was given (the other library's id). Collected by `worlds/proofs.ts`; a wrong answer never gets here.
 */
export type Proven = ReadonlyMap<string, readonly { readonly at: number; readonly source: string }[]>;
/** The `via` of such a record begins with this (it belongs to no run and to no round here). */
export const OUTER_VIA = 'outer:';

/** 2026-12-26 — WHAT THIS LEARNER HAS IN ANOTHER WORLD (`ref` as written, "@@…"; `by`: the tower that needs it). Must not compute. */
export type OuterLook = (ref: string, now: number, by?: string) => OuterState;

export interface ModelOptions extends EvidenceOptions, Omit<SourceContext, 'pathTargets'> {
  /** Towers met elsewhere (own path travelled, a story stop) — they count as "odkryte" even without an answer. */
  readonly seen?: (tower: string) => boolean;
  /** Placement credits and the levels of stored runs, per tower (`fromWorld.ts` creditsOf; read by `legacy.ts`). */
  readonly credits?: ReadonlyMap<string, readonly Credit[]>;
  /** 2026-12-24 — the marks of challenge runs (`gaveOf(values)`); absent: no run won anything. */
  readonly gave?: Gave;
  /** 2026-12-26 — the learner's day of the change (`rulesSinceOf`); absent: every answer is new, the old rules are never read. */
  readonly since?: number;
  /** Before it answers sampled and derived (`~rules.since`); absent: until `since`. Only `legacy.ts` reads it. */
  readonly guardians?: number;
  /** A base without levels: before the day its towers were also won by their firm cards. Only `legacy.ts` reads it. */
  readonly byCards?: boolean;
  /** 2026-12-26 — right answers of other worlds that count here (`applyProven` when they change). */
  readonly proven?: Proven;
  /** 2026-12-26 — what this learner has in other worlds (`applyOuter` when it changes); absent: nothing there holds anybody up. */
  readonly outer?: OuterLook;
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
  /** Won once and fallen (phase 'fallen'). */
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
  /** What the old rules had won before the day of the change (`null`: no such day, or nothing). */
  readonly legacy: Legacy | null;
  readonly groups: ReadonlyMap<string, GroupState>;
  readonly towers: ReadonlyMap<string, TowerState>;
  readonly regions: ReadonlyMap<string, RegionState>;
  /** Grows with every change (a memo key for the UI). */
  readonly version: number;
  /** What the last build / change / advance recomputed. */
  readonly touched: Touched;
}

const ctxOf = (world: ModelWorld, o: ModelOptions): SourceContext => ({
  pathTargets: world.pathTargets, ...(o.isVote === undefined ? {} : { isVote: o.isVote }), ...(o.isTask === undefined ? {} : { isTask: o.isTask }),
  ...(o.classOnly === undefined ? {} : { classOnly: o.classOnly })
});

const groupOf = (groups: ReadonlyMap<string, GroupState>, g: string): GroupState => groups.get(g) ?? emptyGroup(g);

/** 2026-12-26 — … after a cut also what this world can no longer see: a vote of a session, a tower's own path that live elsewhere now. */
function sourceIn(world: ModelWorld, ctx: SourceContext, a: AnswerIn, g: ModelGroup): Source {
  const via = world.before === undefined ? '' : (a.via ?? '').trim();
  if (via !== '' && world.before!.votes.has(via)) return 'vote';
  const source = sourceOf(a, g.towers, ctx);
  return via !== '' && COUNTING.has(source) && world.before!.own.get(via)?.has(g.id) === true ? 'own' : source;
}

/**
 * Classifies one answer into the lists (`add`): its own group, and — a right answer of a counting source — a covered record for every
 * group it covers (classified with THAT group's towers: on a tower's own path nothing counts for it, also not through another question).
 */
function classifyInto(world: ModelWorld, ctx: SourceContext, a: AnswerIn, add: (group: string, c: Classified) => void): void {
  const g = a.group ?? world.cardGroup.get(a.key);
  const mg = g === undefined ? undefined : world.groups.get(g);
  const via = a.via ?? '';
  if (mg === undefined) {
    /* After a cut: a question that lives in another world now. The old rules read it (`legacyWorld`), and what it proved here stays proven. */
    const b = world.before, far = b?.cards.get(a.key);
    if (b === undefined || far === undefined || b.votes.has(via.trim()) || b.own.get(via.trim())?.has(far) === true) return;
    const source = sourceOf(a, [], ctx);
    add(far, { at: a.at, correctness: a.correctness, source, via });
    if (COUNTING.has(source) && gradeOf(a.correctness) === 'correct') prove(world, ctx, a, world.farCovers?.get(far) ?? [], add);
    return;
  }
  const source = sourceIn(world, ctx, a, mg);
  add(mg.id, { at: a.at, correctness: a.correctness, source, via });
  if (!COUNTING.has(source) || gradeOf(a.correctness) !== 'correct') return;
  prove(world, ctx, a, world.covers.get(mg.id) ?? [], add);
}
function prove(world: ModelWorld, ctx: SourceContext, a: AnswerIn, covered: readonly string[], add: (group: string, c: Classified) => void): void {
  for (const p of covered) {
    const mp = world.groups.get(p);
    if (mp === undefined) continue;
    const ps = sourceIn(world, ctx, a, mp);
    if (COUNTING.has(ps)) add(p, { at: a.at, correctness: 1, source: ps, via: a.via ?? '', covered: true });
  }
}

/**
 * 2026-12-26 — the proofs of other worlds as covered records per group: the groups of the proven question and everything they cover here.
 * Always the same list for the same proofs (the full build and `applyProven` both take it).
 */
function provenLists(world: ModelWorld, proven: Proven | undefined): Map<string, Classified[]> {
  const out = new Map<string, Classified[]>();
  for (const [question, list] of proven ?? []) {
    const direct = world.questionGroups.get(question) ?? [];
    const groups = new Set(direct.flatMap((g) => [g, ...(world.covers.get(g) ?? [])]));
    for (const g of groups) {
      const l = out.get(g) ?? [];
      for (const p of list) l.push({ at: p.at, correctness: 1, source: 'review', via: `${OUTER_VIA}${p.source}`, covered: true });
      if (l.length > 0) out.set(g, l);
    }
  }
  return out;
}
const isOuter = (c: Classified): boolean => c.covered === true && c.via.startsWith(OUTER_VIA);
/** 2026-12-26 — the towers with a question that another world proves here (`marks.ts` byItself). */
export function leaningOn(world: ModelWorld, state: Pick<ModelState, 'answers'>): ReadonlySet<string> {
  const out = new Set<string>();
  for (const [g, list] of state.answers) if (list.some(isOuter)) for (const t of world.groups.get(g)?.towers ?? []) out.add(t);
  return out;
}

const MARKS = new WeakMap<Gave, ReadonlyMap<string, readonly TowerMark[]>>();
/** Tower → its marks (`towers.ts` TowerMark), oldest first (cached per marks). */
export function marksOf(gave: Gave | undefined): ReadonlyMap<string, readonly TowerMark[]> {
  if (gave === undefined) return new Map();
  let m = MARKS.get(gave);
  if (m === undefined) {
    const out = new Map<string, TowerMark[]>();
    for (const [run, towers] of gave) for (const [t, at] of towers) { const m = markOf(run, at), l = out.get(t); if (l === undefined) out.set(t, [m]); else l.push(m); }
    for (const l of out.values()) l.sort((a, b) => a.at - b.at || (a.kind === 'fell' ? 0 : 1) - (b.kind === 'fell' ? 0 : 1));
    m = out;
    MARKS.set(gave, m);
  }
  return m;
}

const sameMark = (a: TowerMark, b: TowerMark | undefined): boolean => b !== undefined && a.at === b.at && a.kind === b.kind && a.level === b.level;

/** What a tower is computed from (`towers.ts` towerStateOf). */
export function towerInputOf(world: ModelWorld, state: Pick<ModelState, 'groups' | 'legacy' | 'options'>, id: string): TowerInput {
  const t = world.towers.get(id);
  if (t === undefined) return { groups: [] };
  const groups = t.groups.map((g) => groupOf(state.groups, g));
  const marks = marksOf(state.options.gave).get(id);
  const since = state.options.since;
  return { groups, ...(marks === undefined ? {} : { marks }), ...(since === undefined ? {} : { start: { at: since, level: state.legacy?.levels.get(id) ?? 0 } }) };
}

const towerAt = (world: ModelWorld, state: Pick<ModelState, 'groups' | 'legacy' | 'options'>, id: string, now: number): TowerState =>
  towerStateOf(id, towerInputOf(world, state, id), world.rules, world.win, now, state.options.seen?.(id) === true);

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

type LegacyWorld = Parameters<typeof legacyOf>[0];
type LegacyTower = LegacyWorld['towers'] extends ReadonlyMap<string, infer T> ? T : never;
const LEGACY = new WeakMap<ModelWorld, LegacyWorld>();
/** 2026-12-26 — the world the old rules read: after a cut also the towers that built on those here and live elsewhere now (`before`). */
function legacyWorld(world: ModelWorld): LegacyWorld {
  const b = world.before;
  if (b === undefined || b.towers.size === 0) return world;
  let made = LEGACY.get(world);
  if (made === undefined) {
    const towers = new Map<string, LegacyTower>(world.towers);
    const holders = new Map<string, string[]>();
    for (const [id, t] of b.towers) {
      if (world.towers.has(id)) continue;
      towers.set(id, { groups: t.groups, needs: [], builds: t.builds });
      for (const g of t.groups) { const l = holders.get(g); if (l === undefined) holders.set(g, [id]); else l.push(id); }
    }
    for (const [id, more] of b.builds) { const t = towers.get(id); if (t !== undefined) towers.set(id, { groups: t.groups, needs: t.needs, builds: [...new Set([...t.builds, ...more])] }); }
    const groups = new Map<string, { readonly towers: readonly string[] }>(world.groups);
    for (const [g, l] of holders) groups.set(g, { towers: [...groups.get(g)?.towers ?? [], ...l] });
    made = { towers, groups, rules: world.rules, win: world.win };
    LEGACY.set(world, made);
  }
  return made;
}

/** The old rules once more, for what was given before the day of the change (`legacy.ts`); a credit given later only seeds. */
const legacyIn = (world: ModelWorld, lists: ReadonlyMap<string, readonly Classified[]>, o: ModelOptions): Legacy | null => {
  if (o.since === undefined && (o.credits === undefined || o.credits.size === 0)) return null;
  const since = o.since ?? 0;
  return legacyOf(legacyWorld(world), lists, { since, guardians: o.guardians ?? since, ...(o.gave === undefined ? {} : { gave: o.gave }), ...(o.credits === undefined ? {} : { credits: o.credits }),
    ...(o.byCards === true ? { byCards: true } : {}), ...(o.spacing === undefined ? {} : { spacing: o.spacing }) });
};

/** The whole state from the answers by group. */
function fromLists(world: ModelWorld, lists: ReadonlyMap<string, readonly Classified[]>, now: number, options: ModelOptions, version: number): ModelState {
  const legacy = legacyIn(world, lists, options);
  const groups = new Map<string, GroupState>();
  for (const [g, l] of lists) if (world.groups.has(g)) groups.set(g, groupStateOf(g, l, options, legacy?.seeds.get(g)));
  for (const [g, s] of legacy?.seeds ?? []) if (!groups.has(g) && world.groups.has(g)) groups.set(g, groupStateOf(g, [], options, s));
  const part = { groups, legacy, options };
  const towers = new Map<string, TowerState>();
  for (const id of world.order) towers.set(id, towerAt(world, part, id, now));
  return {
    now, options, answers: lists, legacy, groups, towers, regions: regionsFrom(world, towers), version,
    touched: { groups: [...groups.keys()], towers: world.order, regions: [...world.regions.keys()] }
  };
}

/** The whole state from all answers (on load). */
export function buildModel(world: ModelWorld, answers: Iterable<AnswerIn>, now: number, options: ModelOptions = {}): ModelState {
  const ctx = ctxOf(world, options);
  const lists = new Map<string, Classified[]>();
  const add = (g: string, c: Classified) => { const l = lists.get(g); if (l === undefined) lists.set(g, [c]); else l.push(c); };
  for (const a of answers) classifyInto(world, ctx, a, add);
  for (const [g, list] of provenLists(world, options.proven)) for (const c of list) add(g, c);
  return fromLists(world, lists, now, options, 1);
}

/** Recompute `ids` (towers) of `state` at `now` and the regions above them; returns the new maps and what was touched. */
function recompute(world: ModelWorld, state: ModelState, ids: ReadonlySet<string>, now: number): { towers: Map<string, TowerState>; regions: Map<string, RegionState>; regionKeys: string[] } {
  const towers = new Map(state.towers);
  const regions = new Map(state.regions);
  const touchedRegions = new Set<string>();
  const delta = new Map<string, { effort: number; never: number; met: number; conquered: number; towers: number; conqueredTowers: number; metTowers: number; fadedTowers: number }>();
  for (const id of ids) {
    const mt = world.towers.get(id);
    if (mt === undefined) continue;
    const before = towers.get(id)!;
    const after = towerAt(world, state, id, now);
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

/** Time went on without an answer: only the towers with something that changed meanwhile (`nextAt`), and the regions above. */
export function advance(world: ModelWorld, state: ModelState, now: number): ModelState {
  if (now <= state.now) return state;
  const due = new Set<string>();
  for (const [id, t] of state.towers) if (t.nextAt <= now) due.add(id);
  if (due.size === 0) return { ...state, now, touched: { groups: [], towers: [], regions: [] } };
  const r = recompute(world, state, due, now);
  return { ...state, now, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [], towers: [...due], regions: r.regionKeys } };
}

/**
 * New answers (one or a few): their groups (and those they cover), the towers holding those groups and the regions above. `now`:
 * default the latest answer (never earlier than the state's own time); the state is advanced to it first. An answer from before the
 * day of the change (another device was offline) is read by the old rules, too: then everything is computed anew.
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
  if (state.options.since !== undefined && answers.some((a) => a.at < state.options.since!)) return fromLists(world, lists, latest, state.options, state.version + 1);
  const groups = new Map(state.groups);
  for (const g of changed) if (world.groups.has(g)) groups.set(g, groupStateOf(g, lists.get(g) ?? [], state.options, state.legacy?.seeds.get(g)));
  const ids = new Set<string>();
  for (const g of changed) for (const t of world.groups.get(g)?.towers ?? []) ids.add(t);
  const next: ModelState = { ...state, answers: lists, groups };
  const r = recompute(world, next, ids, latest);
  return { ...next, now: latest, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [...changed], towers: [...ids], regions: r.regionKeys } };
}

/**
 * THE MARKS OF CHALLENGE RUNS CHANGED (a guardian gave way: `gaveWayWrites` was stored): only the towers whose marks differ are
 * recomputed. `gave` replaces the marks. A mark from before the day of the change: the old rules read it, everything anew.
 */
export function applyGave(world: ModelWorld, state0: ModelState, gave: Gave, now?: number): ModelState {
  const state = advance(world, state0, Math.max(state0.now, now ?? state0.now));
  const was = marksOf(state.options.gave), is = marksOf(gave);
  const ids = new Set<string>();
  let early = false;
  for (const t of new Set([...was.keys(), ...is.keys()])) {
    const a = was.get(t) ?? [], b = is.get(t) ?? [];
    if (a.length === b.length && a.every((x, k) => sameMark(x, b[k]))) continue;
    ids.add(t);
    const since = state.options.since;
    if (since !== undefined && [...a.filter((x) => !b.some((y) => sameMark(x, y))), ...b.filter((x) => !a.some((y) => sameMark(x, y)))].some((x) => x.at < since)) early = true;
  }
  const next: ModelState = { ...state, options: { ...state.options, gave } };
  if (ids.size === 0) return next;
  if (early) return fromLists(world, state.answers, state.now, next.options, state.version + 1);
  const r = recompute(world, next, ids, next.now);
  return { ...next, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [], towers: [...ids], regions: r.regionKeys } };
}

/**
 * 2026-12-26 — WHAT OTHER WORLDS PROVE HERE CHANGED (an answer given there, a neighbour read for the first time): `proven` replaces what was
 * there; only the groups whose proofs differ are computed anew. A proof from before the day of the change: the old rules read it, everything
 * anew.
 */
export function applyProven(world: ModelWorld, state0: ModelState, proven: Proven | undefined, now?: number): ModelState {
  const state = advance(world, state0, Math.max(state0.now, now ?? state0.now));
  const { proven: was, ...rest } = state.options;
  const next: ModelState = { ...state, options: proven === undefined ? rest : { ...rest, proven } };
  const before = provenLists(world, was), after = provenLists(world, proven);
  const lists = new Map(state.answers);
  const changed = new Set<string>();
  let early = false;
  const since = state.options.since;
  for (const g of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(g) ?? [], b = after.get(g) ?? [];
    if (a.length === b.length && a.every((x, k) => x.at === b[k]!.at && x.via === b[k]!.via)) continue;
    changed.add(g);
    if (since !== undefined && [...a, ...b].some((x) => x.at < since)) early = true;
    const list = [...(lists.get(g) ?? []).filter((c) => !isOuter(c)), ...b];
    if (list.length === 0) lists.delete(g); else lists.set(g, list);
  }
  if (changed.size === 0) return next;
  if (early) return fromLists(world, lists, state.now, next.options, state.version + 1);
  const groups = new Map(state.groups);
  const ids = new Set<string>();
  for (const g of changed) {
    const list = lists.get(g) ?? [], seeds = state.legacy?.seeds.get(g);
    if (list.length === 0 && seeds === undefined) groups.delete(g); else groups.set(g, groupStateOf(g, list, state.options, seeds));
    for (const t of world.groups.get(g)?.towers ?? []) ids.add(t);
  }
  const part: ModelState = { ...next, answers: lists, groups };
  const r = recompute(world, part, ids, state.now);
  return { ...part, towers: r.towers, regions: r.regions, version: state.version + 1, touched: { groups: [...changed], towers: [...ids], regions: r.regionKeys } };
}

/** 2026-12-26 — what this learner has in other worlds changed: no tower here is computed anew, only what stands open is read anew. */
export function applyOuter(state: ModelState, outer: OuterLook | undefined): ModelState {
  if (state.options.outer === outer) return state;
  const { outer: _was, ...rest } = state.options;
  return { ...state, options: outer === undefined ? rest : { ...rest, outer }, version: state.version + 1, touched: { groups: [], towers: [], regions: [] } };
}

/** Credits changed (a placement credited or withdrew a tower): `credits` replaces them all; the seeds are laid anew. */
export function applyCredits(world: ModelWorld, state0: ModelState, credits: ReadonlyMap<string, readonly Credit[]>, now?: number): ModelState {
  return fromLists(world, state0.answers, Math.max(state0.now, now ?? state0.now), { ...state0.options, credits }, state0.version + 1);
}

/* -- What changed ------------------------------------------------------------------------------------------------------------- */

/** What happened to the towers between two states: won (also won back), fallen, a higher level without a win, a warning that began. */
export interface TowerChanges {
  readonly won: readonly string[];
  readonly fallen: readonly string[];
  readonly raised: readonly { readonly tower: string; readonly from: number; readonly to: number }[];
  readonly warned: readonly string[];
}

/**
 * 2026-12-26 — WHAT THIS ANSWER (OR THE TIME) HAS WON AND LOST: the towers that differ between two states of one learner, in the world's
 * order. The map celebrates `won` when it is free (outside the arena a tower is won by itself, wherever the answer was given).
 */
export function changesOf(world: ModelWorld, before: ModelState | null, after: ModelState): TowerChanges {
  const won: string[] = [], fallen: string[] = [], warned: string[] = [];
  const raised: { tower: string; from: number; to: number }[] = [];
  if (before === null || before === after) return { won, fallen, raised, warned };
  for (const id of world.order) {
    const a = before.towers.get(id), b = after.towers.get(id);
    if (a === undefined || b === undefined || a === b) continue;
    if (b.conquered && !a.conquered) won.push(id);
    else if (b.faded && !a.faded) fallen.push(id);
    else if (b.level > a.level) raised.push({ tower: id, from: a.level, to: b.level });
    if (b.warns && !a.warns) warned.push(id);
  }
  return { won, fallen, raised, warned };
}

/* -- Reading ----------------------------------------------------------------------------------------------------------------- */

/** 2026-12-26 — what comes directly before a tower, here (ids) and in other worlds ("@@…"). */
export function needsWith(world: ModelWorld, id: string): readonly string[] {
  const t = world.towers.get(id);
  return t === undefined ? [] : t.outer === undefined ? t.needs : [...t.needs, ...t.outer];
}

/**
 * 2026-12-26 — DOES THIS LEARNER HAVE IT, so that the way goes on? A tower here: conquered. A tower (or question) of another world ("@@…",
 * needed by `by`): everything but 'lacks' — what is not looked at yet, or not readable, holds nobody up. The one place that decides it.
 */
export const hasTower = (state: Pick<ModelState, 'towers' | 'options' | 'now'>, id: string, by?: string): boolean =>
  id.startsWith('@@') ? state.options.outer?.(id, state.now, by) !== 'lacks' : state.towers.get(id)?.conquered === true;

/** 2026-12-26 — is everything before this tower won, here and in the other worlds? */
export const needsMet = (world: ModelWorld, state: Pick<ModelState, 'towers' | 'options' | 'now'>, id: string): boolean => needsWith(world, id).every((n) => hasTower(state, n, id));

/** Towers of a region that are not conquered and whose prerequisites all are ("gotowe do ataku"). */
export function attackableIn(world: ModelWorld, state: ModelState, region: string): string[] {
  const r = world.regions.get(region);
  if (r === undefined) return [];
  return r.towers.filter((id) => state.towers.get(id)?.conquered === false && needsMet(world, state, id));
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
