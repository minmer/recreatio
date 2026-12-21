/**
 * COGITA — DIE ANTWORT MIT DEN HÄNDEN (`interactive.ts` sagt, wie geprüft
 * wird): das Bild zum Anfassen der Frage, darunter „Sprawdź". Abgegeben werden
 * die Werte, die gerade eingestellt sind — und, 2026-10-18, der Bau einer
 * Welt, wie er gerade steht. Nach der Antwort läuft dasselbe Bild mit diesen
 * Werten noch einmal ab (der Bau so, wie die Prüfung ihn nachgespielt hat) —
 * man sieht, was geschah —, und wer daneben lag, kann die Lösung ablaufen
 * lassen.
 *
 * Ein Bild zum Vermuten (`predict`) steht beim Antworten still — nichts verrät
 * das Ergebnis, bis die Karte geprüft ist; danach wird es losgelassen.
 *
 * Das Bild selbst (`LiveDrawing`) kommt erst, wenn eine solche Karte gezeigt
 * wird.
 *
 * 2026-12-21 (A1, A4) — a lab task (a scene that is built or connected, or one with a goal) stands on a workbench
 * (`scene/SceneBench.tsx`): the box of parts, the inspector and the goal line by line beside the scene. In a worksheet the task
 * already stands on one (`worksheet/run/LabBench.tsx`): then this question only tells it the goal.
 */

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import type { Card } from './cardBasics';
import { answerWorld, drawingOfText, liveWithGoals, liveWithoutGoals, solutionValues, solutionWorld, type InteractiveSpec } from './interactive';
import { sceneGivenOf } from './sceneTask';
import { SceneExplain } from './SceneExplainView';
import { graphicLookup } from './SlideDrawing';
import type { CogitaLibrary } from './store';
import type { Program } from '../pages/motion/liveRun';
import { later } from '../ui/later';
import { useT } from '../core/i18n';
import { CardPrompt } from './CardFace';
import { SceneBenchContext, useBench, type BenchGoal } from '../pages/motion/scene/benchContext';
import type { WorldShot } from '../pages/motion/liveThings';
import { useBenchStore } from './benchStore';
import { CogitaContext } from './ui';
import { WithTexts } from './TextSources';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));
const Bench = later(() => import('../pages/motion/scene/SceneBench').then((m) => m.SceneBench));

/** A short key of a text (FNV-1a): the learner in the key of what this device remembers. */
export const shortKey = (text: string): string => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
};

/** Does this task stand on a workbench? One builds or connects, or the scene has a goal to watch. */
export const benchTask = (spec: InteractiveSpec | null): boolean =>
  spec?.sceneTask !== undefined && (spec.sceneTask.kind === 'connect' || spec.sceneTask.kind === 'build' || spec.sceneTask.goalParts.length > 0);

/** Where the learner's own graphs of a question are remembered on this device: per learner and question. */
export const benchMemory = (learner: string, question: string): string => `${shortKey(learner)}|${question}`;

const specOf = (card: Card): InteractiveSpec | null => (card.answer.form === 'interactive' ? card.answer : null);

/**
 * 2026-12-21 — WHICH BENCH a scene stands on: the one it names (`"world": {"bench": "migacz"}`), else the scene as written (its
 * parts with their names). The learner's state of a bench is taken over only by the same bench.
 */
export function benchOf(drawingText: string): { readonly name: string; readonly sign: string } {
  try {
    const world = (JSON.parse(drawingText) as { world?: { bench?: unknown; things?: unknown; texts?: unknown } }).world;
    const name = typeof world?.bench === 'string' ? world.bench.trim() : '';
    /* a text lab counts words in its texts: the learner's state belongs to these texts only */
    const over = (Array.isArray(world?.texts) ? world.texts : []).map((x) => (typeof x === 'object' && x !== null ? [(x as { id?: unknown }).id, (x as { work?: unknown }).work, (x as { loc?: unknown }).loc] : null));
    const texts = over.length === 0 ? '' : `+${shortKey(JSON.stringify(over))}`;
    return { name, sign: `${name !== '' ? `bench:${name}` : `scene:${shortKey(JSON.stringify(world?.things ?? []))}`}${texts}` };
  } catch { return { name: '', sign: '' }; }
}

/** Whose bench it is (a short key of the account or the seat), and which of theirs, for `benchStore.tsx` — '': none. */
export const benchWho = (learner: string): string => shortKey(learner);
export function benchName(drawingText: string): string {
  const { name, sign } = benchOf(drawingText);
  return sign === '' ? '' : name !== '' ? name : sign;
}

/** Das Bild der Karte, mit dem Ziel der Frage als Regel — so meldet es das Treffen schon beim Ausprobieren. */
function useDrawing(spec: InteractiveSpec | null, answering = false) {
  return useMemo(() => {
    if (spec === null) return null;
    const d = drawingOfText(spec.drawing);
    if (d === null) return null;
    /* 2026-11-05 (Prompt 23, D2) — "check": "submit": beim Ausprobieren verrät nichts das Ziel (gewertet wird bei „Sprawdź“). */
    if (answering && spec.check === 'submit') return { ...d, live: liveWithoutGoals(d.live) };
    return { ...d, live: liveWithGoals(d.live, spec) };
  }, [spec, answering]);
}

export function InteractiveAnswer(props: { card: Card; disabled?: boolean; onSubmit: (given: unknown) => void }) {
  /* 2026-12-21 — a text lab opens when its texts are here */
  return <WithTexts drawing={specOf(props.card)?.drawing}>{() => <Answer {...props} />}</WithTexts>;
}

function Answer({ card, disabled, onSubmit }: { card: Card; disabled?: boolean; onSubmit: (given: unknown) => void }) {
  const t = useT();
  const spec = specOf(card);
  const drawing = useDrawing(spec, true);
  const program = useRef<Program | null>(null);
  const onProgram = useCallback((p: Program) => { program.current = p; }, []);
  const outer = useBench();
  const ctx = useContext(CogitaContext);
  const task = spec?.sceneTask;
  const asked = card.prompt;
  const goal = useMemo((): BenchGoal | null => (task === undefined && asked.length === 0 ? null
    : { parts: task?.goalParts ?? [], run: task?.run ?? 0, after: task?.after ?? 0, ...(asked.length === 0 ? {} : { ask: <CardPrompt parts={asked} /> }) }), [task, asked]);
  /* 2026-12-21 — the learner's own bench: this scene starts from it (unless the task is fresh), and keeps it while one builds */
  const learner = ctx?.who?.accountId ?? ctx?.seat ?? '';
  const onBenchHere = outer !== null || benchTask(spec);
  const where = useMemo(() => (spec === null ? { name: '', sign: '' } : benchOf(spec.drawing)), [spec]);
  const store = useBenchStore(benchWho(learner));
  const scope = outer?.scope ?? '';
  const keyOfBench = onBenchHere && disabled !== true && spec !== null ? benchName(spec.drawing) : '';
  const [startFrom] = useState(() => (keyOfBench === '' || outer?.fresh === true ? null : store.read(scope, keyOfBench, where.sign)?.shot ?? null));
  const saving = useRef<number>(0);
  const onWorld = useCallback((shot: WorldShot) => {
    if (keyOfBench === '') return;
    window.clearTimeout(saving.current);
    saving.current = window.setTimeout(() => store.write(scope, keyOfBench, where.sign, shot), 400);
  }, [store, scope, keyOfBench, where.sign]);
  useEffect(() => () => window.clearTimeout(saving.current), []);
  /* „Check" of the thumb bar is this card's „Sprawdź" */
  const submitRef = useRef<() => void>(() => undefined);
  const checkNow = useCallback(() => submitRef.current(), []);
  const setCheck = outer?.setCheck;
  useEffect(() => {
    if (setCheck === undefined || disabled === true) return undefined;
    setCheck(checkNow);
    return () => setCheck(null);
  }, [setCheck, checkNow, disabled]);
  /* answered: a phone's bench makes room for the verdict under the scene */
  const setDone = outer?.setDone;
  useEffect(() => { setDone?.(disabled === true); return () => setDone?.(false); }, [setDone, disabled]);
  /* on a bench of a worksheet: this question tells it its goal */
  const setGoal = outer?.setGoal;
  useEffect(() => {
    if (setGoal === undefined || goal === null) return undefined;
    setGoal(goal);
    return () => setGoal(null);
  }, [setGoal, goal]);
  if (spec === null || drawing === null) return <p className="wk-error">{t('cogitaLearnRun.interactive.broken')}</p>;
  const submit = () => {
    const world = program.current?.worldSnapshot() ?? null;
    /* 2026-12-18 — what a scene task grades besides the world: the tapped part and the cards on callouts. */
    const scene = spec.sceneTask === undefined ? null : sceneGivenOf(program.current);
    if (world !== null && keyOfBench !== '') {
      window.clearTimeout(saving.current);
      /* one question alone, on no named bench: asked again (a review), it starts as written — never from the solved state */
      store.write(scope, keyOfBench, where.sign, outer === null && where.name === '' ? null : world, true);
    }
    onSubmit({ vars: program.current?.snapshot() ?? {}, ...(world === null ? {} : { world }), ...(scene === null ? {} : { scene }) });
  };
  submitRef.current = submit;
  const body = (
    <div className="cg-answer cg-live">
      {/* Ein Bild zum Vermuten steht still, bis die Karte geprüft wird — „Sprawdź" ist hier der Knopf der Karte. */}
      <Live drawing={drawing} identity={`${card.key}|${card.fingerprint}|${JSON.stringify(spec.fixed)}`} fixed={spec.fixed} onProgram={onProgram} locked={disabled === true} checkOutside
        startFrom={startFrom} onWorld={keyOfBench === '' ? undefined : onWorld} />
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={disabled} onClick={submit}>{t('cogitaLearnRun.card.check')}</button>
      </div>
    </div>
  );
  if (outer !== null || !benchTask(spec)) return body;
  return <Bench goal={goal} memory={benchMemory(learner, card.key)} check={disabled === true ? null : checkNow} done={disabled === true}>{body}</Bench>;
}

/** Nach der Antwort: was mit den eigenen Werten geschah — und auf Wunsch die Lösung. */
export function InteractiveReplay(props: { card: Card; given: unknown; lib?: CogitaLibrary }) {
  /* 2026-12-21 — what is shown after the answer is no object of the workbench (one bench, one object) */
  return <SceneBenchContext.Provider value={null}><WithTexts drawing={specOf(props.card)?.drawing}>{() => <Replay {...props} />}</WithTexts></SceneBenchContext.Provider>;
}

function Replay({ card, given, lib }: { card: Card; given: unknown; lib?: CogitaLibrary }) {
  const t = useT();
  const spec = specOf(card);
  const drawing = useDrawing(spec);
  const [showSolution, setShowSolution] = useState(false);
  /* 2026-12-18 — a task on a scene: the scene itself shows the solution, side by side with the learner's version (SceneExplain). */
  const named = useMemo(() => {
    const ref = spec?.sceneTask?.explain ?? null;
    const hit = ref === null || lib === undefined ? null : graphicLookup(lib)(ref);
    return hit === null ? null : drawingOfText(JSON.stringify(hit.drawing));
  }, [spec, lib]);
  if (spec !== null && spec.sceneTask !== undefined) return <SceneExplain spec={spec} given={given} identity={`${card.key}|${card.fingerprint}`} named={named} />;
  const mine = typeof given === 'object' && given !== null && typeof (given as { vars?: unknown }).vars === 'object'
    ? (given as { vars: Record<string, number> }).vars : {};
  if (spec === null || drawing === null) return null;
  const solvedVars = spec.solution === null ? null : solutionValues(spec);
  const solvedWorld = spec.solution === null ? null : solutionWorld(spec);
  const values = { ...(showSolution && solvedVars !== null ? solvedVars : mine), ...spec.fixed };
  const world = showSolution && solvedWorld !== null ? solvedWorld : answerWorld(given);
  return (
    <div className="cg-live-replay">
      <Live drawing={drawing} identity={`${card.key}|replay|${JSON.stringify(values)}`} fixed={values} replay={world} start locked />
      {spec.solution !== null && (
        <button type="button" className="wk-link-btn" onClick={() => setShowSolution((was) => !was)}>
          {showSolution ? t('cogitaLearnRun.interactive.showMine') : t('cogitaLearnRun.build.showSolution')}
        </button>
      )}
    </div>
  );
}
