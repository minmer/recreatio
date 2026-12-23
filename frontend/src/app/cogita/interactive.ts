/**
 * COGITA — EINE FRAGE, DIE MAN MIT DEN HÄNDEN BEANTWORTET (2026-10-17): die
 * Antwortform `interactive`. Die Frage trägt ein Bild zum Anfassen — dasselbe
 * JSON wie der Baustein „Animacja" einer Seite (`pages/motion/liveModel.ts`):
 * einen Wurf, ein Pendel, einen Lichtstrahl —, und ihr Ziel. Geantwortet wird,
 * indem man einstellt (Schieber, Ziehen) und „Sprawdź" drückt.
 *
 * <b>Geprüft wird durch Nachrechnen</b>, nicht durch Vertrauen: gespeichert
 * werden nur die Werte, die der Lernende eingestellt hat (`given.vars`); die
 * Prüfung baut das Programm mit ihnen neu, lässt die Simulation bis zum Ende
 * laufen (`Program.runToEnd`) und sieht, ob ein Ziel erreicht wurde —
 * irgendwann unterwegs. So zählt eine Antwort auch bei der Leitung einer
 * Sitzung, die nur die Werte bekommt.
 *
 * <b>2026-10-18 — mit einer Welt</b> (die Waage, Zahnräder): dazu kommt der
 * Bau, wie ihn der Lernende hinterlassen hat (`given.world`). Die Prüfung
 * spielt ihn durch die Regeln der Welt nach (`World.replay`): was gesperrt
 * ist, bleibt gesperrt, was nicht angehängt werden darf, wird nicht angehängt
 * — eine Antwort kann nichts, was die Hand nicht konnte.
 *
 * <b>Zufall je Versuch</b>: Werte mit `random` werden beim Bauen der Karte
 * gezogen (aus ihrem Samen) und stehen in der Karte (`fixed`, für Dinge als
 * `ding.eigenschaft`) — die Anzeige und die Prüfung sehen dieselben; der
 * Lernende kann sie nicht überschreiben. Der Fingerabdruck der Karte hängt
 * nicht an ihnen: die Geschichte der Karte bleibt, auch wenn jedes Mal ein
 * anderes Ziel kommt. Darum ist eine Lösung eine RECHNUNG mit diesen Werten
 * (`v0 = sqrt(cel*g)`, `w2.pos = 5`), keine feste Zahl.
 *
 * <b>2026-10-18 — gleich schwer</b>: gezogen wird mit derselben Rechnung wie
 * auf einer Seite (`pages/motion/liveTask.ts`) — bis die Bedingungen der
 * Aufgabe (`task.require`) gelten, sie nicht schon gelöst ist und ihre
 * Lösung erreichbar ist. Ohne eigene Lösung gilt die des Bildes (`task.solve`).
 */

import { drawingOf, type Drawing, type Shape } from '../pages/motion/drawing';
import { fmt, toNum } from '../pages/motion/expr';
import { readAssignText, readLive, type Live } from '../pages/motion/liveModel';
import { Program } from '../pages/motion/liveRun';
import { readShot, type WorldShot } from '../pages/motion/liveThings';
import type { Outcome } from './check';
import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { readGoal } from '../pages/motion/scene/goal';
import { applySceneGiven, gradeBuild, gradeSceneTask, readSceneGiven, readSceneTask, runsScene, sceneGivenText, sceneTaskText, solutionGiven, type SceneTaskSpec } from './sceneTask';
import type { VerdictDefaults } from '../pages/motion/bench/verdict';

export interface InteractiveSpec {
  readonly form: 'interactive';
  /** Das Bild als JSON-Text — so steht es in der Frage, so geht es in den Fingerabdruck. */
  readonly drawing: string;
  /** Ein eigenes Ziel (Ausdruck) — `null`: die Regeln des Bildes mit `"goal": true`. */
  readonly goal: string | null;
  /** Was für diesen Versuch feststeht (der gezogene Zufall; für Dinge `ding.eigenschaft`). */
  readonly fixed: Readonly<Record<string, number>>;
  /** Was das Rätsel löst: Wert (oder `ding.eigenschaft`) → Rechnung — gezeigt nach einer falschen Antwort. */
  readonly solution: Readonly<Record<string, string>> | null;
  /**
   * 2026-11-05 (Prompt 23, D2) — Ziele NACHEINANDER (`"goals": ["x > 3", "y < 1"]`): richtig erst, wenn das erste erreicht
   * wurde und danach das zweite … (statt eines `goal`). Leer: wie bisher.
   */
  readonly goals?: readonly string[];
  /**
   * 2026-11-05 (Prompt 23, D2) — wann sich das Ziel zeigt: "live" (Vorgabe) — schon beim Ausprobieren meldet das Bild das
   * Treffen, gewertet wird bei „Sprawdź"; "submit" — beim Ausprobieren verrät nichts das Ziel, erst „Sprawdź" wertet.
   */
  readonly check?: 'live' | 'submit';
  /**
   * 2026-12-18 (Part C5) — a TASK ON A SCENE (point, label, order, connect, find the error), graded by the scene's state
   * through the kernel (`sceneTask.ts`). Optional and additive: without it the question is graded as before.
   */
  readonly sceneTask?: SceneTaskSpec;
}

/** 2026-11-05 (Prompt 23, D2) — der versteckte Zähler der Ziele nacheinander (wie weit die Reihe ist). */
const GOAL_STEP = 'cg_goal_step';

/**
 * 2026-11-05 (Prompt 23, D2) — DIE ZIELE DER FRAGE ALS REGELN: eines (`goal`) wie bisher; mehrere (`goals`) nacheinander —
 * jedes erst, wenn das vorige erreicht wurde (ein versteckter Zähler), das Ziel ist das letzte.
 */
export function liveWithGoals(live: Live | null, spec: Pick<InteractiveSpec, 'goal' | 'goals'>): Live | null {
  const goals = (spec.goals ?? []).filter((g) => g.trim() !== '');
  if (goals.length === 0) return liveWithGoal(live, spec.goal);
  const rules = [
    ...goals.map((g, i) => ({ when: `${GOAL_STEP} >= ${i} && (${g})`, set: { [GOAL_STEP]: `max(${GOAL_STEP}, ${i + 1})` }, once: true })),
    { when: `${GOAL_STEP} >= ${goals.length}`, goal: true }
  ];
  const own = readLive({ vars: [{ name: GOAL_STEP, value: 0 }], rules });
  if (own === null) return live;
  if (live === null) return own;
  return { ...live, vars: live.vars.some((v) => v.name === GOAL_STEP) ? live.vars : [...live.vars, ...own.vars], rules: [...live.rules, ...own.rules] };
}

/** 2026-11-05 (Prompt 23, D2) — „submit": das Bild beim Ausprobieren ohne seine Ziele (nichts meldet ein Treffen). */
export function liveWithoutGoals(live: Live | null): Live | null {
  return live === null ? null : { ...live, rules: live.rules.filter((r) => !r.goal) };
}

/** Das Bild aus dem Text der Frage — `null`: keines (oder keines mit Teilen). */
export function drawingOfText(text: string): Drawing | null {
  try {
    const value = JSON.parse(text) as unknown;
    if (!isObject(value)) return null;
    const drawing = drawingOf(value);
    return drawing.elements.length === 0 ? null : drawing;
  } catch {
    return null;
  }
}

/** Eine Lösung: „kat = 45; v0 = sqrt(cel*g); w2.pos = 5" (oder ein Objekt) — je Wert eine Rechnung. */
export function readSolution(value: unknown): Record<string, string> | null {
  const out = readAssignText(value);
  return Object.keys(out).length === 0 ? null : out;
}

/**
 * 2026-12-23 (WORKSHEET W10; KITS) — THE WORLD'S OWN CONSTRAINTS AND THE BENCH'S DEFAULTS for the task of a scene: the `checks` kits of
 * the world by lasting name (`ReadKits.checks`) and fit/slack/closeShare (`ReadKits.defaults`). Left out: the original `checks-base` and
 * the fallback defaults (a question read where no bench of its world is known).
 */
export interface SceneKits {
  readonly checks?: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  readonly defaults?: VerdictDefaults;
}

/** The task of the scene and the goal asked by the question, read as `interactiveSpec` reads them. */
function sceneTaskOf(data: Readonly<Record<string, unknown>>, kits?: SceneKits): { readonly sceneTask: SceneTaskSpec | null; readonly goal: string | null } {
  const task = readSceneTask(data.sceneTask, kits?.checks, kits?.defaults);
  const asked = typeof data.goal === 'string' && data.goal.trim() !== '' ? data.goal.trim().replace(/^=\s*/, '') : null;
  /* 2026-12-20 — what a scene must DO is asked after a run from the beginning (`gradeBuild`), never as a rule while the learner builds. */
  const sceneTask = task !== null && runsScene(task) && task.goal === null && asked !== null ? { ...task, goal: asked, goalParts: readGoal(asked).parts } : task;
  const goal = runsScene(sceneTask) ? null : asked ?? sceneTask?.goal ?? null;
  return { sceneTask, goal };
}

/**
 * 2026-12-23 (W10) — THE CARD READ AGAIN WITH THE KITS OF ITS WORLD: a card is built without the bench of its world (a review, a story),
 * so a constraint the world names (`"check": { "use": "@world/…" }`) is unknown there. The bench a lab question opens as reads the
 * question's task again with the world's `checks` kits and the bench's defaults; everything else of the card stays (its drawn values,
 * its drawing — `sceneTask` and `goal` are never filled with parameters).
 */
export function withSceneKits(spec: InteractiveSpec, data: Readonly<Record<string, unknown>>, kits: SceneKits): InteractiveSpec {
  if (spec.sceneTask === undefined) return spec;
  const { sceneTask, goal } = sceneTaskOf(data, kits);
  if (sceneTask === null) return spec;
  return { ...spec, goal, sceneTask };
}

/**
 * DIE KARTE AUS DER FRAGE: das Bild (als Text), das Ziel, der gezogene Zufall
 * (`rng` — der Same der Karte), die Lösung. `null`: kein brauchbares Bild.
 * Gezogen wird wie auf einer Seite (die Bedingungen der Aufgabe gelten) —
 * und festgehalten: Werte beim Namen, Dinge als `ding.eigenschaft`.
 */
export function interactiveSpec(data: Readonly<Record<string, unknown>>, rng: () => number, kits?: SceneKits): InteractiveSpec | null {
  const text = typeof data.drawing === 'string' ? data.drawing.trim() : isObject(data.drawing) ? JSON.stringify(data.drawing) : '';
  const drawing = drawingOfText(text);
  if (drawing === null) return null;
  const fixed = new Program(drawing.live, { random: rng }).drawn();
  const { sceneTask, goal } = sceneTaskOf(data, kits);
  const own = readSolution(data.solution);
  const solve = drawing.live?.task?.solve ?? {};
  /* 2026-11-05 (Prompt 23, D2) — Ziele nacheinander und wann gewertet wird. */
  const goals = Array.isArray(data.goals) ? data.goals.filter((g): g is string => typeof g === 'string' && g.trim() !== '').map((g) => g.trim().replace(/^=\s*/, '')) : [];
  return {
    form: 'interactive', drawing: text, goal, fixed, solution: own ?? (Object.keys(solve).length === 0 ? null : solve),
    ...(goals.length === 0 ? {} : { goals }), ...(data.check === 'submit' || (data.check !== 'live' && runsScene(sceneTask)) ? { check: 'submit' as const } : {}),
    ...(sceneTask === null ? {} : { sceneTask })
  };
}

/** Das Bild mit dem Ziel der Frage als weitere Regel — so erreicht es die Prüfung wie jedes andere Ziel. */
function liveWithGoal(live: Live | null, goal: string | null): Live | null {
  if (goal === null) return live;
  const withGoal = readLive({ vars: [], rules: [{ when: goal, goal: true }] });
  if (withGoal === null) return live;
  return live === null ? withGoal : { ...live, rules: [...live.rules, ...withGoal.rules] };
}

/**
 * WAS DER LERNENDE EINSTELLEN KANN: Werte mit einer Bedienung (Schieber, Wahl,
 * Knopf), einem Griff oder einem Teil zum Antippen — ohne den Zufall dieses
 * Versuchs. Nur sie gehören in die Antwort und in ihre Worte.
 */
export function adjustable(drawing: Drawing, fixed: Readonly<Record<string, number>> = {}): Set<string> {
  const out = new Set<string>();
  for (const c of drawing.live?.controls ?? []) {
    if ('var' in c) out.add(c.var);
    if (c.type === 'button') for (const name of Object.keys(c.set)) out.add(name);
  }
  const walk = (list: readonly Shape[], depth: number) => {
    if (depth > 8) return;
    for (const s of list) {
      if (s.drag !== null) {
        if (s.drag.x !== null) out.add(s.drag.x);
        if (s.drag.y !== null) out.add(s.drag.y);
        for (const name of Object.keys(s.drag.set)) out.add(name);
      }
      if (s.tap !== null) for (const name of Object.keys(s.tap.set)) out.add(name);
      walk(s.type === 'use' ? drawing.symbols.get(s.use ?? '') ?? [] : s.children, depth + 1);
    }
  };
  walk(drawing.elements, 0);
  const vars = new Set((drawing.live?.vars ?? []).map((v) => v.name));
  return new Set([...out].filter((name) => vars.has(name) && !(name in fixed)));
}

/** Die Werte des Lernenden — nur Zahlen, nur die des Bildes; was feststeht, gewinnt. */
function answerValues(spec: InteractiveSpec, given: unknown): Record<string, number> | null {
  const vars = isObject(given) && isObject(given.vars) ? given.vars : null;
  if (vars === null) return null;
  const drawing = drawingOfText(spec.drawing);
  const names = new Set((drawing?.live?.vars ?? []).map((v) => v.name));
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(vars)) if (names.has(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return { ...out, ...spec.fixed };
}

/** 2026-10-18 — der Bau des Lernenden (`null`: keiner — dann gilt der Anfang). */
export function answerWorld(given: unknown): WorldShot | null {
  return isObject(given) ? readShot(given.world) : null;
}

/** Die Rechnungen der Lösung, mit dem Zufall dieses Versuchs gerechnet — Werte des Bildes und Eigenschaften der Dinge. */
function solved(spec: InteractiveSpec): { readonly drawing: Drawing; readonly program: Program; readonly values: Record<string, number> } | null {
  if (spec.solution === null) return null;
  const drawing = drawingOfText(spec.drawing);
  if (drawing === null) return null;
  const program = new Program(drawing.live, { fixed: spec.fixed });
  const values: Record<string, number> = {};
  for (const [name, source] of Object.entries(spec.solution)) {
    const e = program.compile(source, `solution „${name}"`);
    const v = e === null ? NaN : toNum(e.run(program.env));
    if (Number.isFinite(v)) values[name] = v;
  }
  return { drawing, program, values };
}

/** Die Lösung als Zahlen (die Werte des Bildes). `null`: keine Lösung angegeben. */
export function solutionValues(spec: InteractiveSpec): Record<string, number> | null {
  const s = solved(spec);
  if (s === null) return null;
  const out = Object.fromEntries(Object.entries(s.values).filter(([k]) => !k.includes('.')));
  return Object.keys(out).length === 0 ? null : out;
}

/** 2026-10-18 — die Lösung als Bau der Welt: der Anfang, mit den Eigenschaften, die die Lösung nennt. `null`: keine. */
export function solutionWorld(spec: InteractiveSpec): WorldShot | null {
  const s = solved(spec);
  const start = s?.program.worldSnapshot() ?? null;
  if (s === null || start === null) return null;
  const keys = Object.keys(s.values).filter((k) => k.includes('.'));
  if (keys.length === 0) return null;
  return {
    things: start.things.map((t) => {
      const props = { ...t.props };
      for (const key of keys) if (key.startsWith(`${t.id}.`)) props[key.slice(t.id.length + 1)] = s.values[key];
      return { ...t, props };
    })
  };
}

/**
 * DIE PRÜFUNG: mit den Werten (und dem Bau) des Lernenden neu rechnen, bis
 * zum Ende. Richtig, wenn ein Ziel erreicht wurde. Ohne Ziel im Bild und in
 * der Frage gibt es nichts zu prüfen — dann zählt jede abgegebene Antwort als
 * richtig (ein Ausprobieren, keine Aufgabe).
 */
export function checkInteractive(spec: InteractiveSpec, given: unknown): Outcome {
  const values = answerValues(spec, given);
  const drawing = drawingOfText(spec.drawing);
  const task = spec.sceneTask ?? null;
  const expected = (task !== null && drawing !== null ? sceneTaskText(task, drawing.live, spec.fixed) : solutionText(spec)) ?? t('cogitaData.interactive.goalReached');
  if (values === null) return { correct: false, correctness: 0, answered: false, expected };
  if (drawing === null) return { correct: false, correctness: 0, answered: true, expected };
  /* 2026-12-20 — a task on what the scene DOES: run from the beginning, then the goal and everything with a condition of its own. */
  const runs = runsScene(task);
  const program = new Program(runs ? liveWithoutGoals(drawing.live) : liveWithGoals(drawing.live, spec), { fixed: values, replay: answerWorld(given) });
  /* 2026-12-18 — a task on a scene: graded by the state (tapped part, cards, order, connections), for "connect" then the goal through the kernel. */
  let share = 1;
  if (task !== null) {
    const seen = readSceneGiven(given);
    applySceneGiven(program, seen);
    const grade = gradeSceneTask(task, program, new Program(drawing.live, { fixed: values }), seen);
    if (!grade.correct) return { correct: false, correctness: grade.correctness, answered: true, expected };
    share = grade.correctness;
    if (runs) { const { grade: done } = gradeBuild(task, liveWithoutGoals(drawing.live), values, answerWorld(given), seen); return { correct: done.correct, correctness: done.correctness, answered: true, expected }; }
  }
  if (!program.hasGoal()) return { correct: true, correctness: share, answered: true, expected };
  /* Eine Regel der Welt gebrochen (zu viele Züge): falsch, gleich, wohin es führt. */
  if (program.broken() !== null) return { correct: false, correctness: 0, answered: true, expected };
  const reached = program.runToEnd();
  return { correct: reached, correctness: reached ? 1 : 0, answered: true, expected };
}

/**
 * 2026-12-20 — A VALUE OF WHAT WAS BUILT (a finding of a workspace takes it): `source` asked after the same run the answer is judged
 * by. `given`: the learner's answer — `null`: the author's solution. `null`: it cannot be read there.
 */
export function takenValue(spec: InteractiveSpec, given: unknown, source: string): number | string | null {
  const drawing = drawingOfText(spec.drawing);
  if (drawing === null) return null;
  const task = spec.sceneTask ?? null;
  const own = given !== null;
  const sol = own || task === null ? null : solutionGiven(task, drawing.live, spec.fixed);
  if (!own && sol === null && (task !== null || spec.solution === null)) return null;
  const vars = own ? answerValues(spec, given) : { ...(sol?.vars ?? solutionValues(spec) ?? {}), ...spec.fixed };
  if (vars === null) return null;
  const replay = own ? answerWorld(given) : sol !== null ? sol.world : solutionWorld(spec);
  const program = new Program(liveWithoutGoals(drawing.live), { fixed: vars, replay, measure: [source] });
  if (runsScene(task)) program.runFor(task!.run, task!.after); else if (drawing.live?.sim != null) program.runToEnd(); else program.settle();
  const v = program.measured()[0] ?? null;
  if (v === null || !namesThere(program, source)) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Number(v.toPrecision(4)) : null;
  return typeof v === 'string' ? (v.trim() === '' ? null : v) : toNum(v);
}

/** Is every part named in `source` ("led1.i") really there? (An expression itself reads 0 of a part that is not built yet.) */
function namesThere(program: Program, source: string): boolean {
  const { world } = program;
  if (world === null) return true;
  /* 2026-12-21 — a text lab: `tower.levels`, `it.cat` are values of the texts, not parts */
  const textNames = new Set(['it', ...(program.text?.names() ?? [])]);
  for (const m of source.replace(/'[^']*'|"[^"]*"/g, '').matchAll(/(?<![\p{L}\p{N}_.])([\p{L}_][\p{L}\p{N}_]*)\.(?=[\p{L}_])/gu)) if (!textNames.has(m[1]!) && world.get(m[1]!) === undefined) return false;
  return true;
}

/** Does this drawing know every name in `source` (without running it)? */
export function takeReadable(spec: InteractiveSpec, source: string): boolean {
  const drawing = drawingOfText(spec.drawing);
  if (drawing === null) return false;
  const task = spec.sceneTask ?? null;
  /* A part that only the solution puts there (`r1.R`) is known there. */
  const world = task === null ? null : solutionGiven(task, drawing.live, spec.fixed)?.world ?? null;
  const p = new Program(liveWithoutGoals(drawing.live), { fixed: spec.fixed, replay: world, measure: [source] });
  return p.measured()[0] !== null && !p.problems.some((x) => x.where.startsWith('measure[')) && namesThere(p, source);
}

/** Wie viele Stellen ein Schritt hat (0,25 → zwei, 0,5 → eine, 1 → keine). */
const stepDigits = (step: number | null): number => {
  if (step === null) return 2;
  for (let d = 0; d < 4; d += 1) if (Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-9) return d;
  return 4;
};

/** Wie eine Zahl geschrieben wird: so viele Stellen, wie ihr Schritt hat, mit Einheit — `trim`: ohne Nullen am Ende (6 m, 5,25 m). */
const valueText = (value: number, step: number | null, unit: string, trim = false): string => {
  const digits = stepDigits(step);
  const n = fmt(value, digits);
  const number = trim && n.includes(',') ? n.replace(/0+$/, '').replace(/,$/, '') : n;
  /* Zwischen Zahl und Einheit ein fester Abstand (U+00A0): „9,9 m/s" bricht nicht um. */
  return `${number}${unit === '' ? '' : /^[°%′″]/.test(unit) ? unit : ` ${unit}`}`;
};

/** Werte in Worten, mit den Namen und Einheiten des Bildes: „Kąt = 45°; Ciężarek w2 · Miejsce = 5 m" — `only`: nur diese. */
export function describeValues(drawingText: string, values: Readonly<Record<string, number>>, only?: ReadonlySet<string>): string {
  const live = drawingOfText(drawingText)?.live ?? null;
  const by = new Map((live?.vars ?? []).map((v) => [v.name, v]));
  const world = live?.world ?? null;
  return Object.entries(values).flatMap(([name, value]) => {
    if (only !== undefined && !only.has(name)) return [];
    const v = by.get(name);
    if (v !== undefined) return [`${v.label || name} = ${valueText(value, v.step, v.unit)}`];
    const dot = name.indexOf('.');
    if (dot < 0 || world === null) return [];
    const id = name.slice(0, dot);
    const kind = world.kinds.find((k) => k.name === world.things.find((t) => t.id === id)?.kind);
    const prop = kind?.props.find((p) => p.name === name.slice(dot + 1));
    return kind === undefined || prop === undefined ? [] : [`${kind.label} ${id} · ${prop.label || prop.name} = ${valueText(value, prop.step, prop.unit, true)}`];
  }).join('; ');
}

/** Die Lösung in Worten — mit dem Zufall dieses Versuchs gerechnet. */
export function solutionText(spec: InteractiveSpec): string | null {
  const s = solved(spec);
  return s === null || Object.keys(s.values).length === 0 ? null : describeValues(spec.drawing, s.values);
}

/** Was der Lernende am Bau geändert hat, in Worten — verglichen mit dem Anfang dieses Versuchs. */
function worldChangesText(spec: InteractiveSpec, drawing: Drawing, world: WorldShot): string {
  const start = new Program(drawing.live, { fixed: spec.fixed }).worldSnapshot();
  const spec0 = drawing.live?.world ?? null;
  if (start === null || spec0 === null) return '';
  const label = (kind: string) => spec0.kinds.find((k) => k.name === kind)?.label ?? kind;
  /* 2026-12-20 — in a scene the parts have words: what is written on a card, else the kind. */
  const called = new Map([...start.things, ...world.things].map((t) => [t.id, t.data?.text ?? (spec0.things.find((s) => s.id === t.id)?.text || label(t.kind))]));
  /* Several parts of the same name („Resistor”, „Cell”) are numbered — in the order of the world; what is drawn new keeps its name. */
  const same = new Map<string, string[]>();
  for (const t of start.things) if (t.ends === undefined) { const w = called.get(t.id)!; same.set(w, [...(same.get(w) ?? []), t.id]); }
  for (const [w, ids] of same) if (ids.length > 1) ids.forEach((id, i) => called.set(id, `${w} ${i + 1}`));
  const nameAt = (ref: string) => called.get(ref.split('.')[0]!) ?? ref;
  const before = new Map(start.things.map((t) => [t.id, t]));
  const after = new Map(world.things.map((t) => [t.id, t]));
  const out: string[] = [];
  for (const t of world.things) {
    const was = before.get(t.id);
    if (t.place !== undefined && t.place !== was?.place) out.push(`${nameAt(t.place)} ← ${called.get(t.id) ?? t.id}`);
    else if (was?.place !== undefined && t.place === undefined) out.push(`${nameAt(was.place)} ← –`);
    if (was === undefined) { if (t.place === undefined) out.push(t.ends === undefined ? `+ ${called.get(t.id) ?? label(t.kind)}` : `${nameAt(t.ends[0])} – ${nameAt(t.ends[1])}`); continue; }
    const kind = spec0.kinds.find((k) => k.name === t.kind);
    for (const f of kind?.scene?.fields ?? []) if ((t.fields?.[f.name] ?? '') !== (was.fields?.[f.name] ?? '')) out.push(`${called.get(t.id) ?? t.id}: ${t.fields?.[f.name] ?? '–'}`);
    for (const p of kind?.props ?? []) {
      if (kind?.scene != null && (p.name === 'x' || p.name === 'y' || p.name === 'turn')) continue;
      const a = was.props[p.name];
      const b = t.props[p.name];
      if (typeof b === 'number' && (typeof a !== 'number' || Math.abs(a - b) > 1e-9)) out.push(`${label(t.kind)} ${t.id} · ${p.label || p.name} = ${valueText(b, p.step, p.unit, true)}`);
    }
  }
  for (const t of start.things) if (!after.has(t.id)) out.push(`− ${label(t.kind)} ${t.id}`);
  /* What was done with the parts (poured, dripped, heated …) — in the order it was done. */
  const actions = new Map((spec0.scene?.unit?.actions ?? []).map((a) => [a.name, a]));
  for (const act of world.acts ?? []) {
    const spec1 = actions.get(act.name);
    if (spec1 === undefined) continue;
    const much = act.value === undefined || spec1.ask === null ? '' : ` · ${valueText(act.value, spec1.ask.step ?? 0.1, spec1.ask.unit)}`;
    out.push(`${nameAt(act.a)}: ${spec1.label.replace(/\s*…$/, '')}${act.b === undefined ? '' : ` ${nameAt(act.b)}`}${much}`);
  }
  return out.length > 8 ? [...out.slice(0, 8), t('cogitaData.interactive.more', { count: out.length - 8 })].join('; ') : out.join('; ');
}

/** Die Antwort in Worten: nur, was der Lernende einstellen konnte — und was er am Bau geändert hat. */
export function givenValuesText(spec: InteractiveSpec, given: unknown): string {
  const vars = isObject(given) && isObject(given.vars) ? given.vars as Record<string, number> : null;
  const drawing = drawingOfText(spec.drawing);
  if (vars === null || drawing === null) return '';
  const world = answerWorld(given);
  const taskText = spec.sceneTask === undefined ? '' : sceneGivenText(spec.sceneTask, drawing.live, spec.fixed, given, world);
  return [taskText, describeValues(spec.drawing, vars, adjustable(drawing, spec.fixed)), world === null || spec.sceneTask?.kind === 'order' ? '' : worldChangesText(spec, drawing, world)]
    .filter((x) => x !== '').join('; ');
}

/** 2026-12-20 — a scene without what is right in it: which card belongs where, what is to be written, which connections there should be. */
function withoutAnswers(world: Record<string, unknown>): Record<string, unknown> {
  const bare = (v: unknown): unknown => { if (!isObject(v)) return v; const { accept: _a, check: _c, tolerance: _t, ...rest } = v; return rest; };
  const fields = (v: unknown): unknown => (isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, f]) => [k, isObject(f) ? bare(f) : undefined])) : v);
  const things = Array.isArray(world.things) ? world.things.map((x) => { const one = bare(x); return isObject(one) && one.fields !== undefined ? { ...one, fields: fields(one.fields) } : one; }) : world.things;
  const { wanted: _w, order: _o, ...rest } = world;
  return { ...rest, things, ...(Array.isArray(world.callouts) ? { callouts: world.callouts.map(bare) } : {}), marks: 'off' };
}

/**
 * FÜR DIE TEILNEHMER EINER SITZUNG [L3]: die Karte ohne das, was die Antwort
 * verrät — kein eigenes Ziel, keine Lösung, und im Bild keine Regel mit
 * `"goal": true` (sie würde das Treffen schon vor der Abgabe melden). Das
 * Bild selbst bleibt: ohne es lässt sich nicht antworten.
 */
export function stripInteractive(spec: InteractiveSpec): InteractiveSpec {
  let drawing = spec.drawing;
  try {
    const value = JSON.parse(spec.drawing) as Record<string, unknown>;
    const world = isObject(value.world) ? withoutAnswers(value.world) : null;
    if (Array.isArray(value.rules) || world !== null) drawing = JSON.stringify({ ...value, ...(Array.isArray(value.rules) ? { rules: value.rules.filter((r) => !(isObject(r) && r.goal === true)) } : {}), ...(world === null ? {} : { world }) });
  } catch { /* bleibt, wie es ist — es zeichnet dann eben nichts */ }
  const { sceneTask: _hidden, ...open } = spec;
  return { ...open, drawing, goal: null, solution: null };
}

/** Was der Fingerabdruck sieht: das Bild, das Ziel, die Lösung — nicht den Zufall dieses Versuchs. */
export const interactiveExpected = (spec: InteractiveSpec): unknown => ({ f: 'interactive', d: spec.drawing, g: spec.goal, s: spec.solution, ...(spec.sceneTask === undefined ? {} : { k: spec.sceneTask }) });
