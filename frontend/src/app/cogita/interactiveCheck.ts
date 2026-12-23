/**
 * 2026-11-05 (Prompt 23, D3) — STIMMT EIN RYSUNEK DO PORUSZANIA, bevor er eingespielt wird? Für die Vorschau des Imports
 * (`json.ts` planImport), die Vorschau der KI (`frontend/mcp`) und `scripts/app-interactive-check.mjs`:
 * <code>
 *   JSON       ist der Rysunek JSON mit Teilen? (sonst entsteht keine Karte)
 *   Namen      jeder Ausdruck in let, sim, rules, controls und an jedem Teil übersetzt — unbekannte Namen beim Namen
 *              (`liveLint.problemsOf`); dazu das Ziel ("goal", "goals") und die Rechnungen der Lösung
 *   Lösung     mit den Werten aus "solution" gerechnet, bis zum Ende: erreicht sie das Ziel? (sonst zeigt die Karte nach
 *              einer falschen Antwort eine Lösung, die selbst falsch ist)
 * </code>
 * Rein (ohne Oberfläche); der Zufall eines Versuchs aus einem festen Samen.
 */

import { t } from '../core/i18n';
import { layoutDrawing, layoutWarnings } from '../pages/motion/drawingLayout';
import { problemsOf } from '../pages/motion/liveLint';
import { Program } from '../pages/motion/liveRun';
import { tryScene } from '../pages/motion/scene/trial';
import { missingTexts, textNames } from '../pages/motion/text/textSources';
import { runsCut, withinRuns } from '../pages/motion/scene/clock';
import { runsScene, solutionGiven } from './sceneTask';
import type { KitLookup } from '../pages/motion/scene/kitRefs';
import { planGraphicLookup, planWithKits, questionGraphicRef, questionWithKits, resolveQuestionGraphic, type GraphicLookup } from './questionGraphic';
import { checkInteractive, drawingOfText, interactiveSpec, liveWithGoals, solutionValues, solutionWorld, type InteractiveSpec } from './interactive';

interface DrawingReport {
  /** Was nicht stimmt (in Worten, mit der Stelle). */
  readonly problems: readonly string[];
  /** Die Lösung erreicht das Ziel (`null`: keine Lösung oder kein Ziel). */
  readonly solved: boolean | null;
  readonly spec: InteractiveSpec | null;
  /** 2026-12-20 — the scene could not be run to its end in the time of this check: nothing is said about the solution. */
  readonly unrun?: true;
  /** 2026-12-21 — the texts of a text lab that could not be read here (with the reason): its solution was not tried. */
  readonly away?: string;
}

/** Ein fester Same (ein Versuch, immer derselbe). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Ein Problem der Zeichnung in Worten: wo, was, und der Ausdruck, an dem es liegt. */
const problemText = (p: { readonly where: string; readonly error: string; readonly source: string }): string =>
  `${p.where}: ${p.error}${p.source === '' ? '' : ` (${t('cogitaData.import.quoted', { name: p.source })})`}`;

/** Der Bericht über die Daten einer Frage der Form "interactive" (oder `null`: keine solche). */
export function drawingReport(data: Readonly<Record<string, unknown>>, seed = 7): DrawingReport | null {
  if (data.form !== 'interactive') return null;
  const spec = interactiveSpec(data, seeded(seed));
  if (spec === null) return { problems: [t('cogitaData.interactive.emptyDrawing')], solved: null, spec: null };
  const drawing = drawingOfText(spec.drawing)!;
  const problems: string[] = [];
  for (const p of problemsOf(drawing)) problems.push(problemText(p));
  /* Das Ziel und die Lösung mit denselben Namen wie die Zeichnung. */
  const over = runsScene(spec.sceneTask) ? spec.sceneTask?.goal ?? null : null;
  const program = new Program(liveWithGoals(drawing.live, spec), { fixed: spec.fixed, ...(over === null ? {} : { goal: over }) });
  for (const p of program.problems) problems.push(problemText(p));
  for (const [name, source] of Object.entries(spec.solution ?? {})) {
    const e = program.compile(source, `solution ${t('cogitaData.import.quoted', { name })}`);
    if (e === null) { const p = program.problems[program.problems.length - 1]; problems.push(p === undefined ? t('cogitaData.interactive.cannotCompute', { name, source }) : `${p.where}: ${p.error}`); }
  }
  const hasGoal = program.hasGoal();
  /* 2026-12-21 — a text lab whose texts lie in the Library and cannot be read here: its names are checked, its solution is not tried — and that is said */
  const away = missingTexts(spec.drawing);
  if (away.length > 0) return { problems: [...new Set(problems)], solved: null, spec, away: textNames(away) };
  /* Ein Ziel, das sich nicht übersetzen lässt (ein unbekannter Name), ist schon gemeldet — dann keine zweite Meldung zur Lösung. */
  const probe = new Program(drawing.live, { fixed: spec.fixed });
  const goalsCompile = (over === null || new Program(drawing.live, { fixed: spec.fixed, goal: over }).goalHolds() !== null) && [spec.goal, ...(spec.goals ?? [])].filter((g): g is string => g !== null).every((g) => probe.compile(g, 'goal') !== null);
  let solved: boolean | null = null;
  if (spec.solution !== null && hasGoal && goalsCompile) {
    const vars = solutionValues(spec) ?? {};
    const world = solutionWorld(spec);
    solved = checkInteractive(spec, { vars, ...(world === null ? {} : { world }) }).correct;
  }
  /* 2026-12-18 — a task on a scene: the author's solution (a tap, cards, order, wires) must pass its own grader. */
  const before = runsCut();
  const cutOff = (): boolean => runsCut() > before;
  if (spec.sceneTask !== undefined && goalsCompile) {
    const sol = solutionGiven(spec.sceneTask, drawing.live, spec.fixed);
    if (sol === null) solved = null;
    else solved = checkInteractive(spec, { vars: sol.vars ?? {}, ...(sol.world === null ? {} : { world: sol.world }), scene: sol.scene }).correct;
    if (cutOff()) solved = null;
    if (solved === false) {
      problems.push(t('cogitaScene.notSolved'));
      /* 2026-12-20 — why: which step cannot be done, which element is not right, what the goal says after the run. */
      const task = spec.sceneTask;
      const why = runsScene(task) ? tryScene(drawing.live, spec.fixed, { seconds: Math.max(task.run, 0.05), after: task.after, measure: [], goal: task.goal, solved: task.solved }, 6000) : null;
      problems.push(...(why?.problems ?? []));
    } else if (runsScene(spec.sceneTask) && solved === true && checkInteractive(spec, { vars: {} }).correct && !cutOff()) problems.push(t('pageMotion.layout.scene.run.already'));
    /* 2026-12-20 — building: without a solution nobody can say whether it can be reached; without a condition nothing is judged. */
    if (spec.sceneTask.kind === 'build') {
      /* 2026-12-23 — lines judged on the bench (order §7) check too, also when none of them is left for the scene's own goal; so do targets alone. */
      if (spec.sceneTask.goal === null && spec.sceneTask.lines.length === 0 && spec.sceneTask.targets.length === 0 && program.world?.scene?.marks.any !== true) problems.push(t('cogitaScene.nothingToCheck'));
      else if (sol === null) problems.push(t('cogitaScene.noSolution'));
    }
  } else if (spec.sceneTask === undefined && data.sceneTask !== undefined) problems.push(t('cogitaScene.unreadable'));
  return { problems: [...new Set(problems)], solved, spec, ...(cutOff() ? { unrun: true as const } : {}) };
}

/** 2026-11-05 (Prompt 23, D3) — ein Rysunek für die Vorschau der KI: was nicht stimmt und was die Lösung ergibt. */
export interface DrawingSample {
  readonly id: string;
  readonly ref: string | null;
  readonly name: string;
  readonly goal: string | null;
  readonly goals: readonly string[];
  readonly check: 'live' | 'submit';
  /** Die Werte der Lösung (gerechnet mit dem Zufall eines Versuchs). */
  readonly solution: Readonly<Record<string, number>> | null;
  /** Erreicht die Lösung das Ziel (`null`: keine Lösung oder kein Ziel)? */
  readonly solved: boolean | null;
  readonly problems: readonly string[];
  /** Was der Lernende einstellen kann (Bedienung, Griffe). */
  readonly controls: number;
}

/** Alle Rysunki do poruszania einer Baza (Fragen der Form "interactive"). */
export function drawingSamples(entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[], refOf: (id: string) => string | null = () => null): DrawingSample[] {
  const out: DrawingSample[] = [];
  for (const e of entities) {
    if (!e.kinds.includes('question') || e.data.form !== 'interactive') continue;
    const r = drawingReport(e.data);
    if (r === null) continue;
    const prompt = typeof e.data.prompt === 'string' ? e.data.prompt.trim() : '';
    const drawing = r.spec === null ? null : drawingOfText(r.spec.drawing);
    out.push({
      id: e.id, ref: refOf(e.id), name: prompt === '' ? e.id : prompt, goal: r.spec?.goal ?? null, goals: r.spec?.goals ?? [], check: r.spec?.check ?? 'live',
      solution: r.spec === null ? null : solutionValues(r.spec), solved: r.solved, problems: r.problems, controls: drawing?.live?.controls.length ?? 0
    });
  }
  return out;
}

/** DIE WARNUNGEN der Rysunki eines geplanten Imports — leer: alles gut (oder keine). */
export function interactiveImportWarnings(plan: {
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[];
  /** 2026-12-18 — the imported document's own graphics (a question may point to one: "drawing": "@name"), and the library's as a fallback. */
  readonly docs?: readonly { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>> }[];
  readonly graphic?: GraphicLookup;
  /** 2026-12-20 — the kits of the library (those of the imported document go first). */
  readonly kit?: KitLookup;
}): string[] {
  return withinRuns(RUNS_IN_IMPORT, () => importWarnings(plan));
}

/** 2026-12-20 — so long (ms) the scenes of an import may compute together; the rest is named and tried one by one (`check_drawing` with "run"). */
const RUNS_IN_IMPORT = 30_000;

function importWarnings(plan: Parameters<typeof interactiveImportWarnings>[0]): string[] {
  const out: string[] = [];
  const unrun: string[] = [];
  const lookup = planGraphicLookup(plan.docs, plan.graphic, plan.kit);
  const put = planWithKits(plan.docs, plan.kit);
  for (const e of plan.entities) {
    if (!e.kinds.includes('question') || e.data.form !== 'interactive') continue;
    const ref = questionGraphicRef(e.data.drawing);
    const data = questionWithKits(resolveQuestionGraphic(e.data, lookup), put);
    const r = drawingReport(data);
    if (r === null) continue;
    const prompt = typeof e.data.prompt === 'string' && e.data.prompt.trim() !== '' ? e.data.prompt.trim() : e.id;
    const name = t('cogitaData.interactive.question', { name: prompt.length > 60 ? `${prompt.slice(0, 59)}…` : prompt });
    if (ref !== null && lookup(ref) === null) { out.push(`${name}: ${t('cogitaScene.unknownGraphic', { name: ref })}`); continue; }
    if (r.unrun === true) unrun.push(e.id === prompt || prompt.length <= 40 ? prompt : `${prompt.slice(0, 39)}…`);
    for (const p of r.problems.slice(0, 6)) out.push(`${name}: ${p}.`);
    if (r.problems.length > 6) out.push(t('cogitaData.interactive.moreErrors', { name, count: r.problems.length - 6 }));
    if (r.solved === false) out.push(t('cogitaData.interactive.notSolved', { name }));
    if (r.away !== undefined) out.push(`${name}: ${t('cogitaScene.textsAway', { texts: r.away })}`);
    /* 2026-12-06 — die Lage (`drawingLayout.ts`): Texte übereinander, auf einem Achsentitel, über den Rand — ohne die Masse des Telefons. */
    if (r.spec !== null) {
      const report = layoutDrawing(r.spec.drawing, { devices: [], maxBoxes: 0, quick: true, ...(r.spec.sceneTask?.solved == null ? {} : { solved: r.spec.sceneTask.solved }) });
      /* A "connect" task starts open and with a part lying outside — that is the task, not a mistake of the picture. */
      const open = r.spec.sceneTask?.kind === 'connect' || r.spec.sceneTask?.kind === 'build';
      const lay = layoutWarnings(open ? { ...report, problems: report.problems.filter((p) => p.code !== 'scene.net.open' && p.code !== 'scene.net.floating') } : report, { slide: false });
      for (const w of lay.slice(0, 4)) out.push(`${name}: ${w}`);
      if (lay.length > 4) out.push(t('pageMotion.layout.more', { name, count: lay.length - 4 }));
    }
  }
  if (unrun.length > 0) out.push(t('cogitaScene.notRun', { count: unrun.length, names: unrun.slice(0, 8).map((n) => t('cogitaData.import.quoted', { name: n })).join(', ') + (unrun.length > 8 ? ', …' : '') }));
  return out;
}
