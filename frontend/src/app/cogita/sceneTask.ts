/**
 * 2026-12-18 (Part C5 of the owner's spec) — TASKS ON A SCENE in the question form `interactive`. A task is graded by the
 * STATE of the scene (`pages/motion/scene/task.ts`: tapped part, cards on callouts, order, connections with signs, the
 * kernel's values), never by pixels — so every correct solution counts, not only the author's.
 *
 * <code>
 *   "sceneTask": { "kind": "point",   "answer": "r2" }                              the id of the part (or a list: any of them)
 *               { "kind": "error",   "answer": "w3" }                               find the error: the id of the wrong part
 *               { "kind": "label",   "cards": { "c1": "k1", "c2": ["k2", "k3"] } }  callout id → the card (or any of several)
 *               { "kind": "order",   "order": ["a", "b", "c"], "orders": [[…]], "cyclic": true, "of": ["a", "b", "c"] }
 *               { "kind": "connect", "goal": "abs(a1.reading - r2.through) < 0.001 && abs(r2.through) > 0.01",
 *                                    "edges": [{ "a": "x.out", "b": "y", "sort": "arrow", "sign": 1, "kind": "wynika" }],
 *                                    "solved": { "connect": [{ "kind": "przewod", "a": "a1.b", "b": "r2.a" }], "remove": ["w3"] } }
 *               { "kind": "build",   "goal": "between(period(led1.i), 0.8, 1.2) && !happened(led1.damaged)",
 *                                    "run": 6, "after": 1, "solved": { "add", "connect", "put", "write", "set", "act" … } }
 *                                    2026-12-20 — everything the hands can do, judged by the computed state: the scene runs from
 *                                    the beginning for `run` simulated seconds (what is measured counts from `after` on), then
 *                                    the goal must hold AND every place, field, part and connection that has a condition of its
 *                                    own (`accept`, `check`, `wanted`, `order` — `scene/marks.ts`) must be right
 *   "run", "after" also with the other kinds: their goal is asked after so many seconds
 *   all kinds:   "explain": "@name"   a named scene (`graphics`) for the explanation (else the question's own scene)
 * </code>
 * The learner's answer carries `given.scene = { tapped, cards }` next to `vars` and `world` (the built state: ends and order).
 * Grading replays `given.world` through the world's rules (`new Program(live, { replay })`), then reads the state.
 */

import { appLang, t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { truth, type Expr, type KitFunction } from '../pages/motion/expr';
import { Program } from '../pages/motion/liveRun';
import type { Live } from '../pages/motion/liveModel';
import { readShot, type ThingShot, type WorldShot } from '../pages/motion/liveThings';
import type { Address, BenchGroup, BenchMember, CalcLineView, GoalLine } from '../pages/motion/bench/benchTypes';
import checksBase from '../pages/motion/bench/kits/checks-base.json';
import { calcLinesOf, calcLinesWith, readStrip, type CalcStrip } from './calc/calcModel';
import {
  checksOf, expandCheck, judge, readCheckUses, readSamples, readTargets, sampleNotes, VERDICT_FALLBACK,
  type BenchLink, type CheckUse, type Judgement, type ReadTarget, type Sample, type SampleNote, type VerdictDefaults, type VerdictWorld
} from '../pages/motion/bench/verdict';
import { readSolved, solvedState, type SolvedSpec } from '../pages/motion/scene/solved';
import { edgeKey, placeCard, sceneState, type SceneEdge } from '../pages/motion/scene/task';
import { isExtendedGoal, programGoal, readGoal, readGoalLines, usesBench, type GoalPart } from '../pages/motion/scene/goal';

export const SCENE_TASK_KINDS = ['point', 'label', 'order', 'connect', 'error', 'build'] as const;
export type SceneTaskKind = (typeof SCENE_TASK_KINDS)[number];

export interface ExpectedEdge {
  readonly a: string;
  readonly b: string;
  readonly sort: string | null;
  readonly sign: number | null;
  /** The kind of connection to draw (for the solution shown in the explanation). */
  readonly kind: string | null;
}

export interface SceneTaskSpec {
  readonly kind: SceneTaskKind;
  /** point, error: the accepted ids. */
  readonly answer: readonly string[];
  /** label: callout id → accepted card ids. */
  readonly cards: Readonly<Record<string, readonly string[]>>;
  /** order: the accepted orders (the first is shown as the solution). */
  readonly orders: readonly (readonly string[])[];
  readonly cyclic: boolean;
  /** order: which elements count (default: those of the first order). */
  readonly of: readonly string[];
  /** connect: the connections the learner has to add (when the goal alone is not enough). */
  readonly edges: readonly ExpectedEdge[];
  /** connect: a condition over the kernel's values — any correct circuit passes. */
  readonly goal: string | null;
  /** 2026-12-21 (A4, B3) — the goal line by line (its top-level `&&`, or the author's list with labels) for the checklist. */
  readonly goalParts: readonly GoalPart[];
  /** connect, build: how the author's solution is built (shown in the explanation); without it `edges` with a `kind`. */
  readonly solved: SolvedSpec | null;
  /** 2026-12-20 — for how many simulated seconds the scene runs before the goal is asked (0: as it stands), and from when on is measured. */
  readonly run: number;
  readonly after: number;
  /** The named scene of the explanation ("@name"). */
  readonly explain: string | null;
  /**
   * 2026-12-22 (order §7) — judged LINE BY LINE (`bench/verdict.ts`): a goal with levels, points, `close`, `about` or bench functions,
   * `targets`, or a constraint used by name (`check`). Old tasks have `extended: false` and are graded exactly as before.
   */
  readonly extended: boolean;
  /** The goal's lines, with the constraints of `check` expanded (old lines: `must`, one point). */
  readonly lines: readonly GoalLine[];
  readonly targets: readonly ReadTarget[];
  /** Small states with the verdicts expected — replayed by the import check (`replaySamples`). */
  readonly samples: readonly Sample[];
  /** The constraints used by name, and what could not be expanded (`unknown:<name>`, `param:<name>.<param>`). */
  readonly uses: readonly CheckUse[];
  readonly problems: readonly string[];
}

/** What the learner left in the scene besides the world: the tapped part and the cards. */
export interface SceneGiven {
  readonly tapped: string | null;
  readonly cards: Readonly<Record<string, string>>;
  /** 2026-12-22 — the bench's groups, members, links and calculator lines of the answer (`readBenchGiven`), when it has them. */
  readonly bench?: BenchGiven | null;
}

const str = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strings = (v: unknown, max = 60): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map((x) => str(x, 40)).filter((x) => x !== '').slice(0, max);

/**
 * The constraints a task may use by name when the bench gives none of its world (a question outside a laboratory, a check): the
 * original `checks-base` — decision WB-VERDICT-3 (as WB-0-4: an old laboratory falls back to the originals).
 */
const ORIGINAL_CHECKS = checksOf([checksBase as Readonly<Record<string, unknown>>]);

/**
 * The task of a question (`data.sceneTask`) — `null`: none or not understood. `checks`: the constraints of the world's `checks`
 * kits by lasting name (`BenchKitSet.checks`); `defaults`: the bench's (`bench-base`: fit, slack, the share of a close line).
 */
export function readSceneTask(value: unknown, checks?: ReadonlyMap<string, Readonly<Record<string, unknown>>>, defaults: VerdictDefaults = VERDICT_FALLBACK): SceneTaskSpec | null {
  if (!isObject(value)) return null;
  const kind = str(value.kind) as SceneTaskKind;
  if (!(SCENE_TASK_KINDS as readonly string[]).includes(kind)) return null;
  const cards: Record<string, string[]> = {};
  if (isObject(value.cards)) for (const [k, v] of Object.entries(value.cards).slice(0, 40)) { const list = strings(v); if (list.length > 0) cards[k] = list; }
  const orders = [Array.isArray(value.order) ? strings(value.order, 80) : [], ...(Array.isArray(value.orders) ? value.orders.map((o) => strings(o, 80)) : [])].filter((o) => o.length > 0);
  const edges = (Array.isArray(value.edges) ? value.edges : []).slice(0, 60).flatMap((raw): ExpectedEdge[] => {
    if (!isObject(raw) || str(raw.a) === '' || str(raw.b) === '') return [];
    return [{ a: str(raw.a), b: str(raw.b), sort: str(raw.sort) || null, sign: typeof raw.sign === 'number' ? Math.sign(raw.sign) : null, kind: str(raw.kind) || null }];
  });
  const seconds = (v: unknown, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : 0);
  const run = seconds(value.run, 120);
  /* 2026-12-21 (B3) — a text, or a list of { when, label } joined by && — graded the same. */
  const goal = readGoal(value.goal);
  /* 2026-12-22 (order §7) — targets, lines with levels and points, constraints by name, samples */
  let targets = readTargets(value.targets, defaults);
  const uses = readCheckUses(value.check);
  const extended = isExtendedGoal(value.goal) || targets.length > 0 || uses.length > 0;
  const problems: string[] = [];
  let lines: GoalLine[] = extended ? readGoalLines(value.goal) : [];
  for (const use of uses) {
    const x = expandCheck(use, checks ?? ORIGINAL_CHECKS, targets);
    if (x.problem !== '') { problems.push(x.problem); continue; }
    lines = [...lines, ...x.lines.map((l) => (lines.some((y) => y.id === l.id) ? { ...l, id: `${l.id}_` } : l))];
    targets = x.targets;
  }
  const program = extended ? programGoal(lines) : goal.text;
  const parts = extended ? lines.filter((l) => l.level !== 'never' && !usesBench(l.when) && (l.about === null || !usesBench(l.about))).map((l) => ({ when: l.about === null ? l.when : `(${l.about}) && (${l.when})`, label: l.label })) : goal.parts;
  const task: SceneTaskSpec = {
    kind, answer: strings(value.answer), cards, orders, cyclic: value.cyclic === true, of: strings(value.of, 80), edges, goal: program, goalParts: parts,
    solved: readSolved(value.solved), run, after: Math.min(run, seconds(value.after, 120)),
    explain: str(value.explain) || null,
    extended, lines, targets, samples: readSamples(value.samples), uses, problems
  };
  const usable = kind === 'point' || kind === 'error' ? task.answer.length > 0
    : kind === 'label' ? Object.keys(cards).length > 0
      : kind === 'order' ? orders.length > 0
        : kind === 'build' || task.goal !== null || edges.length > 0 || lines.length > 0;
  return usable ? task : null;
}

/** The scene part of an answer (`given.scene`) — nothing tapped, no cards when missing. */
export function readSceneGiven(given: unknown): SceneGiven {
  const s = isObject(given) && isObject(given.scene) ? given.scene : {};
  const cards: Record<string, string> = {};
  if (isObject(s.cards)) for (const [k, v] of Object.entries(s.cards).slice(0, 40)) if (typeof v === 'string') cards[k] = v;
  const bench = readBenchGiven(given);
  return { tapped: typeof s.tapped === 'string' ? s.tapped : null, cards, ...(bench === null ? {} : { bench }) };
}

/** What the grader found: the share right, and what to mark in the learner's version. */
export interface TaskGrade {
  readonly correct: boolean;
  readonly correctness: number;
  /** Ids (things) that are wrong in the learner's version — for the highlight in the explanation. */
  readonly wrong: readonly string[];
}

const rotations = (list: readonly string[]): string[][] => list.map((_x, i) => [...list.slice(i), ...list.slice(0, i)]);

/** Does the connection fit what the author expects (ends — wires without direction —, sort and sign where given)? */
function edgeFits(want: ExpectedEdge, have: SceneEdge): boolean {
  const directed = have.sort !== 'wire' && have.sort !== 'pipe' && have.sort !== 'bond';
  const same = want.a === have.a && want.b === have.b;
  const swapped = want.a === have.b && want.b === have.a;
  return (same || (!directed && swapped)) && (want.sort === null || want.sort === have.sort) && (want.sign === null || want.sign === have.sign);
}

/**
 * GRADE THE STATE. `program`: the learner's world replayed (`new Program(live, { replay })`, settled); `start`: the same
 * drawing without the replay (the connections that were there from the beginning do not count).
 */
export function gradeSceneTask(task: SceneTaskSpec, program: Program, start: Program, given: SceneGiven): TaskGrade {
  const scene = program.world?.scene ?? null;
  if (scene === null) return { correct: false, correctness: 0, wrong: [] };
  program.settle();
  switch (task.kind) {
    case 'point':
    case 'error': {
      const ok = given.tapped !== null && task.answer.includes(given.tapped);
      return { correct: ok, correctness: ok ? 1 : 0, wrong: ok || given.tapped === null ? [] : [given.tapped] };
    }
    case 'label': {
      const slots = Object.keys(task.cards);
      let right = 0;
      const wrong: string[] = [];
      for (const slot of slots) {
        if (task.cards[slot]!.includes(given.cards[slot] ?? '')) right += 1;
        else { const to = scene.spec.callouts.find((c) => c.id === slot)?.to; if (to !== undefined) wrong.push(to); }
      }
      return { correct: right === slots.length, correctness: right / slots.length, wrong };
    }
    case 'order': {
      const of = task.of.length > 0 ? task.of : task.orders[0]!;
      const have = sceneState(program).order.filter((id) => of.includes(id));
      let best = -1;
      let bestOrder: readonly string[] = of;
      for (const want of task.orders) {
        for (const o of task.cyclic ? rotations(want) : [[...want]]) {
          const share = o.filter((id, i) => have[i] === id).length;
          if (share > best) { best = share; bestOrder = o; }
        }
      }
      const wrong = have.filter((id, i) => bestOrder[i] !== id);
      const ok = have.length === bestOrder.length && wrong.length === 0;
      return { correct: ok, correctness: ok ? 1 : best / Math.max(1, bestOrder.length), wrong };
    }
    case 'build': return { correct: true, correctness: 1, wrong: [] };
    case 'connect': {
      if (task.edges.length === 0) return { correct: true, correctness: 1, wrong: [] };
      /* The connections that were not there at the start — the learner's. */
      const left = new Map<string, number>();
      for (const e of sceneState(start).edges) left.set(edgeKey(e), (left.get(edgeKey(e)) ?? 0) + 1);
      const added = sceneState(program).edges.filter((e) => { const k = edgeKey(e); const n = left.get(k) ?? 0; if (n > 0) { left.set(k, n - 1); return false; } return true; });
      const free = [...added];
      let matched = 0;
      for (const want of task.edges) {
        const at = free.findIndex((h) => edgeFits(want, h));
        if (at >= 0) { matched += 1; free.splice(at, 1); }
      }
      const total = Math.max(task.edges.length, added.length);
      const ok = matched === task.edges.length && free.length === 0;
      return { correct: ok, correctness: ok ? 1 : matched / Math.max(1, total), wrong: free.map((e) => e.id) };
    }
  }
}

/** Is this task judged by running the scene (`gradeBuild`)? */
export const runsScene = (task: SceneTaskSpec | null | undefined): boolean => task != null && (task.kind === 'build' || task.run > 0);

/**
 * 2026-12-20 — WHAT WAS BUILT, JUDGED BY WHAT IT DOES: the learner's build from the beginning with whole parts, what was done
 * (poured, replaced) done again in its time, for `run` seconds — then the goal, and everything that has a condition of its own.
 * `correctness` is the share of all these that is right.
 */
export function gradeBuild(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>, replay: WorldShot | null, given: SceneGiven, bench?: BenchGiven | null): { readonly grade: TaskGrade; readonly program: Program; readonly judgement?: Judgement } {
  const program = new Program(live, { fixed, replay, ...(task.goal === null ? {} : { goal: task.goal }) });
  applySceneGiven(program, given);
  const marks = program.world?.scene?.marks ?? null;
  if (program.broken() !== null) return { program, grade: { correct: false, correctness: 0, wrong: [] } };
  /* 2026-12-22 — the lines the run answers are compiled before it, so that what looks back over time follows the whole run */
  const measured = task.extended ? measuredLines(task, program) : null;
  if (task.run > 0) program.runFor(task.run, task.after); else program.settle();
  marks?.update();
  const total = marks?.total() ?? { right: 0, wrong: 0, open: 0, all: 0 };
  if (measured !== null) {
    /* line by line (`verdict.ts`): points of must and should lines (bonus beside), every mark of the scene one point more */
    const judgement = judge({ lines: task.lines, targets: task.targets, world: verdictWorld(program, bench ?? given.bench ?? null, measured, replay) });
    const all = judgement.score.of + total.all;
    const got = judgement.score.points + total.right;
    const correct = judgement.done && total.right === total.all;
    const wrong = (marks?.list ?? []).filter((m) => m.done !== 'right' && m.item !== 'missing' && m.item !== 'callout').map((m) => m.id);
    return { program, judgement, grade: { correct, correctness: all === 0 ? (correct ? 1 : 0) : Math.min(1, got / all), wrong } };
  }
  const reached = task.goal === null || program.goalHolds() === true;
  const all = total.all + (task.goal === null ? 0 : 1);
  const right = total.right + (task.goal !== null && reached ? 1 : 0);
  const wrong = [
    ...(marks?.list ?? []).filter((m) => m.done !== 'right' && m.item !== 'missing' && m.item !== 'callout').map((m) => m.id),
    ...(reached ? [] : (program.world?.ordered() ?? []).filter((th) => Number(th.env.damaged) > 0).map((th) => th.id))
  ];
  return { program, grade: { correct: all > 0 && right === all, correctness: all === 0 ? 0 : right / all, wrong: [...new Set(wrong)] } };
}

/* -- 2026-12-22: the bench in an answer, judged line by line (order §7) ----------------------------------------------------- */

/**
 * WHAT THE BENCH ADDS TO AN ANSWER (beside `vars`, `world`, `scene`): the registry of groups, the members of every object
 * (`BenchObject.members()`), links with both ends, and the calculator's lines (`calcLinesOf`). An old answer has none of it: then
 * the members are read from the text's coloured segments (a category is a group), the links from its links.
 */
export interface BenchGiven {
  readonly groups: readonly BenchGroup[];
  readonly members: readonly BenchMember[];
  readonly links: readonly BenchLink[] | null;
  readonly calc: readonly CalcLineView[];
  /** The calculator's strip as kept with the answer (`given.strip`): its lines, and computed again with one value replaced (R11). */
  readonly strip: CalcStrip | null;
}

const isAddress = (v: unknown): v is Address => isObject(v) && typeof v.object === 'string' && isObject(v.at);

/** The bench part of an answer (`given.groups`, `given.members`, `given.links`, `given.calc` or `given.strip`) — `null`: none of it. */
export function readBenchGiven(given: unknown): BenchGiven | null {
  if (!isObject(given)) return null;
  const groups = (Array.isArray(given.groups) ? given.groups : []).slice(0, 24).flatMap((g): BenchGroup[] => (isObject(g) && str(g.id, 40) !== ''
    ? [{ id: str(g.id, 40), kind: str(g.kind, 80), name: str(g.name, 80) || str(g.id, 40), color: str(g.color, 40), letter: str(g.letter, 4), ...(g.prepared === true ? { prepared: true } : {}) }] : []));
  const members = (Array.isArray(given.members) ? given.members : []).slice(0, 800).flatMap((m): BenchMember[] => (isObject(m) && str(m.group, 40) !== '' && isAddress(m.at)
    ? [{ group: str(m.group, 40), at: m.at, ...(isObject(m.fields) ? { fields: Object.fromEntries(Object.entries(m.fields).filter(([, v]) => typeof v === 'string')) as Record<string, string> } : {}) }] : []));
  const links = Array.isArray(given.links) ? given.links.slice(0, 240).flatMap((l): BenchLink[] => (isObject(l) && isAddress(l.a) && isAddress(l.b) ? [{ kind: str(l.kind, 40), a: l.a, b: l.b }] : [])) : null;
  const strip = readStrip(given.strip);
  const calc = strip !== null ? calcLinesOf(strip, appLang()) : (Array.isArray(given.calc) ? given.calc : []).slice(0, 200).flatMap((l): CalcLineView[] => (isObject(l) && typeof l.n === 'number'
    ? [{ n: l.n, name: str(l.name, 80), shown: str(l.shown, 400), value: typeof l.value === 'number' && Number.isFinite(l.value) ? l.value : null, error: str(l.error, 200) || null,
      uses: Array.isArray(l.uses) ? l.uses.filter((u): u is number => typeof u === 'number') : [], ...(typeof l.expr === 'string' ? { expr: l.expr.slice(0, 600) } : {}) }] : []));
  return groups.length === 0 && members.length === 0 && links === null && calc.length === 0 && strip === null ? null : { groups, members, links, calc, strip };
}

/** The lines (when, close, about) a run answers by itself, compiled on the program before it runs (what looks back follows the run). */
function measuredLines(task: SceneTaskSpec, program: Program): Map<string, Expr | null> {
  const out = new Map<string, Expr | null>();
  for (const l of task.lines) for (const source of [l.when, l.close, l.about]) {
    if (source === null || out.has(source) || usesBench(source)) continue;
    out.set(source, program.compile(source, `sceneTask.goal.${l.id}`, [], true));
  }
  return out;
}

/** What a verdict reads from a program (the learner's build replayed) and the bench part of the answer. */
function verdictWorld(program: Program, bench: BenchGiven | null, measured: ReadonlyMap<string, Expr | null>, replay: WorldShot | null): VerdictWorld {
  const text = program.text;
  const segs = text?.state().segs ?? [];
  const at = (id: string): Address | null => { const g = segs.find((s) => s.id === id); return g === undefined ? null : { object: 'text', at: { mark: g.id, g: g.cat, t: g.t, a: g.a, b: g.b } }; };
  const members: BenchMember[] = bench !== null && bench.members.length > 0 ? [...bench.members]
    : segs.flatMap((g) => (g.cat === null ? [] : [{ group: g.cat, at: { object: 'text', at: { mark: g.id, g: g.cat, t: g.t, a: g.a, b: g.b } }, ...(g.fields === undefined ? {} : { fields: g.fields }) }]));
  const prepared = text?.world.kit.categories ?? [];
  const groups: BenchGroup[] = bench !== null && bench.groups.length > 0 ? [...bench.groups]
    : [...new Set(members.map((m) => m.group))].map((id) => { const c = prepared.find((x) => x.id === id); return { id, kind: '', name: c?.label ?? id, color: c?.color ?? '', letter: c?.letter ?? '', prepared: c !== undefined }; });
  /* the text names the groups as the bench does (its own `groups()` goes first in a line) */
  text?.setGroups(() => groups.map((g) => ({ id: g.id, name: g.name, letter: g.letter, kind: g.kind })));
  const links: BenchLink[] = bench?.links != null ? [...bench.links]
    : (text?.state().links ?? []).flatMap((l) => { const a = at(l.a); const b = at(l.b); return a === null || b === null ? [] : [{ kind: l.kind, a, b }]; });
  const functions: ReadonlyMap<string, KitFunction> = text?.functions() ?? new Map();
  const strip = bench?.strip ?? null;
  return {
    groups, members, links, names: program.env, functions, calc: bench?.calc ?? [], byUnit: text?.world.kit.unit === 'verse',
    ...(strip === null ? {} : { recalc: (n: number, value: number) => calcLinesWith(strip, n, value, appLang()) }),
    measured: (source) => { const e = measured.get(source); return e == null ? null : truth(e.run(program.env)); },
    extra: JSON.stringify((replay?.things ?? []).map((th) => [th.id, th.kind, th.props])).slice(0, 4000)
  };
}

/**
 * THE BENCH JUDGED as an answer is: the learner's build replayed and run as when it is graded, then every line (`verdict.ts`).
 * `null`: the task is not judged line by line (an old task) or there is no scene.
 */
export function judgeAnswer(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>, given: unknown): Judgement | null {
  if (!task.extended) return null;
  return gradeBuild(task, live, fixed, isObject(given) ? readShot(given.world) : null, readSceneGiven(given)).judgement ?? null;
}

/** A sample's state as an answer: a text's deeds (`text`, as in `solved.text`), a world, or the bench's groups and members. */
function sampleGiven(sample: Sample, live: Live | null, fixed: Readonly<Record<string, number>>): Record<string, unknown> {
  const s = sample.state;
  let world: WorldShot | null = isObject(s.world) ? readShot(s.world) : null;
  if (isObject(s.text)) {
    const p = new Program(live, { fixed, replay: world });
    p.settle();
    p.text?.apply(s.text);
    world = p.worldSnapshot();
  }
  return { ...s, vars: {}, ...(world === null ? {} : { world }) };
}

export interface SampleReplay {
  readonly judged: readonly Judgement[];
  readonly solved: Judgement | null;
  readonly notes: readonly SampleNote[];
}

/**
 * THE AUTHOR'S SAMPLES REPLAYED (order §7.6; the import dialog in the browser and the node checks): each sample's verdicts against
 * what it expects, a target without a sample that is only nearly right, and `solved` reaching the full score.
 */
export function replaySamples(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>): SampleReplay {
  if (!task.extended) return { judged: [], solved: null, notes: [] };
  const judged = task.samples.map((s) => judgeAnswer(task, live, fixed, sampleGiven(s, live, fixed))).filter((j): j is Judgement => j !== null);
  const sol = solutionGiven(task, live, fixed);
  const solved = sol === null ? null : judgeAnswer(task, live, fixed, { vars: sol.vars ?? {}, world: sol.world, scene: sol.scene });
  return { judged, solved, notes: sampleNotes(task.targets, task.samples, judged, solved) };
}

/** A note of the samples in words (the import dialog). */
export function sampleNoteText(n: SampleNote): string {
  return t(`benchVerdict.samples.${n.code}`, { name: n.name, detail: n.detail });
}

/** Put what the learner left (tapped part, cards) into a program's scene — for grading and for showing. */
export function applySceneGiven(program: Program, given: SceneGiven): void {
  const scene = program.world?.scene ?? null;
  if (scene === null) return;
  scene.tapped = given.tapped;
  for (const [callout, card] of Object.entries(given.cards)) placeCard(program, card, callout);
}

/** The scene state of a program as an answer's `scene` part (what the learner tapped and labelled). */
export function sceneGivenOf(program: Program | null): SceneGiven | null {
  if (program === null || program.world?.scene == null) return null;
  const s = sceneState(program);
  return { tapped: s.tapped, cards: s.cards };
}

/* -- the solution -------------------------------------------------------------------------------------------------------- */

const withFixed = (live: Live | null, fixed: Readonly<Record<string, number>>): Program => new Program(live, { fixed });

/**
 * THE AUTHOR'S SOLUTION AS AN ANSWER (`vars`, `world`, `scene`): a tap, cards on callouts, the elements in order, wires
 * drawn (`solved`, or `edges` with a `kind`). `null`: the task has no solution that can be built (a goal alone).
 */
export function solutionGiven(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>): { readonly world: WorldShot | null; readonly scene: SceneGiven; readonly vars?: Readonly<Record<string, number>> } | null {
  const none: SceneGiven = { tapped: null, cards: {} };
  switch (task.kind) {
    case 'point':
    case 'error': return { world: null, scene: { tapped: task.answer[0] ?? null, cards: {} } };
    case 'label': return { world: null, scene: { tapped: null, cards: Object.fromEntries(Object.entries(task.cards).map(([k, v]) => [k, v[0]!])) } };
    case 'order': {
      const p = withFixed(live, fixed);
      const shot = p.worldSnapshot();
      if (shot === null) return null;
      const want = task.orders[0]!;
      const elements = shot.things.filter((s) => s.ends === undefined);
      const sorted: ThingShot[] = [...elements].sort((a, b) => {
        const ia = want.indexOf(a.id);
        const ib = want.indexOf(b.id);
        return (ia < 0 ? 1e6 : ia) - (ib < 0 ? 1e6 : ib);
      });
      return { world: { things: [...sorted, ...shot.things.filter((s) => s.ends !== undefined)] }, scene: none };
    }
    case 'connect':
    case 'build': {
      const plan: SolvedSpec | null = task.solved ?? (task.edges.length > 0 && task.edges.every((e) => e.kind !== null)
        ? { remove: [], add: [], connect: task.edges.map((e) => ({ kind: e.kind!, a: e.a, b: e.b })), put: [], write: {}, set: {}, order: [], act: [] } : null);
      const cards = Object.fromEntries((live?.world?.scene?.callouts ?? []).flatMap((c) => (c.blank && c.accept.length > 0 ? [[c.id, c.accept[0]!] as const] : [])));
      const scene: SceneGiven = { tapped: null, cards };
      if (plan === null) return Object.keys(cards).length > 0 ? { world: null, scene } : null;
      const built = solvedState(live, fixed, plan);
      return built.world === null ? null : { world: built.world, scene, ...(Object.keys(built.vars).length === 0 ? {} : { vars: built.vars }) };
    }
  }
}

/* -- words --------------------------------------------------------------------------------------------------------------- */

/** The solution of a task in words ("Odpowiedź: …") — the names of the parts are their own words. */
export function sceneTaskText(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>): string {
  const p = withFixed(live, fixed);
  const scene = p.world?.scene ?? null;
  const name = (id: string): string => { const th = p.world?.get(id); return th === undefined || scene === null ? id : scene.textOf(th); };
  const card = (id: string): string => scene?.spec.cards.find((c) => c.id === id)?.text ?? id;
  switch (task.kind) {
    case 'point':
    case 'error': return task.answer.map(name).join(' / ');
    case 'label': return Object.entries(task.cards).map(([slot, cs]) => `${name(scene?.spec.callouts.find((c) => c.id === slot)?.to ?? slot)} = ${card(cs[0]!)}`).join('; ');
    case 'order': return task.orders[0]!.map(name).join(' → ');
    case 'build': return t('cogitaScene.buildGoal');
    case 'connect': {
      if (task.edges.length > 0) return task.edges.map((e) => `${name(e.a.split('.')[0]!)} ${e.sign === null || e.sign === 0 ? '→' : e.sign > 0 ? '+' : '−'} ${name(e.b.split('.')[0]!)}`).join('; ');
      return t('cogitaScene.connectGoal');
    }
  }
}


/** What the learner answered, in words (tapped part, cards, order) — connections are described by the world's changes. */
export function sceneGivenText(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>, given: unknown, world: WorldShot | null): string {
  const seen = readSceneGiven(given);
  const p = new Program(live, { fixed, replay: world });
  const scene = p.world?.scene ?? null;
  if (scene === null) return '';
  const name = (id: string): string => { const th = p.world?.get(id); return th === undefined ? id : scene.textOf(th); };
  switch (task.kind) {
    case 'point':
    case 'error': return seen.tapped === null ? '' : name(seen.tapped);
    case 'label': return Object.entries(seen.cards).map(([slot, c]) => `${name(scene.spec.callouts.find((x) => x.id === slot)?.to ?? slot)} = ${scene.spec.cards.find((x) => x.id === c)?.text ?? c}`).join('; ');
    case 'order': { const of = task.of.length > 0 ? task.of : task.orders[0]!; return sceneState(p).order.filter((id) => of.includes(id)).map(name).join(' → '); }
    case 'build':
    case 'connect': return Object.entries(seen.cards).map(([slot, c]) => `${name(scene.spec.callouts.find((x) => x.id === slot)?.to ?? slot)} = ${scene.spec.cards.find((x) => x.id === c)?.text ?? c}`).join('; ');
  }
}
