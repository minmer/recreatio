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

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { Program } from '../pages/motion/liveRun';
import type { Live } from '../pages/motion/liveModel';
import type { ThingShot, WorldShot } from '../pages/motion/liveThings';
import { readSolved, solvedState, type SolvedSpec } from '../pages/motion/scene/solved';
import { edgeKey, placeCard, sceneState, type SceneEdge } from '../pages/motion/scene/task';
import { readGoal, type GoalPart } from '../pages/motion/scene/goal';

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
}

/** What the learner left in the scene besides the world: the tapped part and the cards. */
export interface SceneGiven {
  readonly tapped: string | null;
  readonly cards: Readonly<Record<string, string>>;
}

const str = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strings = (v: unknown, max = 60): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map((x) => str(x, 40)).filter((x) => x !== '').slice(0, max);

/** The task of a question (`data.sceneTask`) — `null`: none or not understood. */
export function readSceneTask(value: unknown): SceneTaskSpec | null {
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
  const task: SceneTaskSpec = {
    kind, answer: strings(value.answer), cards, orders, cyclic: value.cyclic === true, of: strings(value.of, 80), edges, goal: goal.text, goalParts: goal.parts,
    solved: readSolved(value.solved), run, after: Math.min(run, seconds(value.after, 120)),
    explain: str(value.explain) || null
  };
  const usable = kind === 'point' || kind === 'error' ? task.answer.length > 0
    : kind === 'label' ? Object.keys(cards).length > 0
      : kind === 'order' ? orders.length > 0
        : kind === 'build' || task.goal !== null || edges.length > 0;
  return usable ? task : null;
}

/** The scene part of an answer (`given.scene`) — nothing tapped, no cards when missing. */
export function readSceneGiven(given: unknown): SceneGiven {
  const s = isObject(given) && isObject(given.scene) ? given.scene : {};
  const cards: Record<string, string> = {};
  if (isObject(s.cards)) for (const [k, v] of Object.entries(s.cards).slice(0, 40)) if (typeof v === 'string') cards[k] = v;
  return { tapped: typeof s.tapped === 'string' ? s.tapped : null, cards };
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
export function gradeBuild(task: SceneTaskSpec, live: Live | null, fixed: Readonly<Record<string, number>>, replay: WorldShot | null, given: SceneGiven): { readonly grade: TaskGrade; readonly program: Program } {
  const program = new Program(live, { fixed, replay, ...(task.goal === null ? {} : { goal: task.goal }) });
  applySceneGiven(program, given);
  const marks = program.world?.scene?.marks ?? null;
  if (program.broken() !== null) return { program, grade: { correct: false, correctness: 0, wrong: [] } };
  if (task.run > 0) program.runFor(task.run, task.after); else program.settle();
  marks?.update();
  const total = marks?.total() ?? { right: 0, wrong: 0, open: 0, all: 0 };
  const reached = task.goal === null || program.goalHolds() === true;
  const all = total.all + (task.goal === null ? 0 : 1);
  const right = total.right + (task.goal !== null && reached ? 1 : 0);
  const wrong = [
    ...(marks?.list ?? []).filter((m) => m.done !== 'right' && m.item !== 'missing' && m.item !== 'callout').map((m) => m.id),
    ...(reached ? [] : (program.world?.ordered() ?? []).filter((th) => Number(th.env.damaged) > 0).map((th) => th.id))
  ];
  return { program, grade: { correct: all > 0 && right === all, correctness: all === 0 ? 0 : right / all, wrong: [...new Set(wrong)] } };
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
