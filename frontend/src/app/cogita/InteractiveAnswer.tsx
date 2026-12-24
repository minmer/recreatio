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
 * 2026-12-23 (WORKSHEET W10) — A LAB QUESTION IS THE BENCH (`LabQuestionBench.tsx`): a task that builds, connects or watches a goal
 * opens as the workbench, full screen at once, wherever it is answered. What stays here: a scene to set without such a task (a value
 * to find, a prediction), and an answer shown again. The helpers of the bench's sign live in `benchSign.ts` (re-exported here).
 */

import { useCallback, useMemo, useRef, useState } from 'react';

import type { Card } from './cardBasics';
import { benchTask } from './benchSign';
import { answerWorld, drawingOfText, liveWithGoals, liveWithoutGoals, solutionValues, solutionWorld, type InteractiveSpec } from './interactive';
import type { LabAnswerExtras } from './LabQuestionBench';
import { sceneGivenOf } from './sceneTask';
import { SceneExplain } from './SceneExplainView';
import { graphicLookup } from './SlideDrawing';
import type { CogitaLibrary } from './store';
import type { Program } from '../pages/motion/liveRun';
import { later } from '../ui/later';
import { Loading } from '../ui/Loading';
import { lazyShaped } from '../ui/swap';
import { useT } from '../core/i18n';
import { WithTexts } from './TextSources';

export { benchMemory, benchName, benchOf, benchTask, benchWho, shortKey } from './benchSign';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));
/* 2026-12-24 (MOTION-ORDER M7) — the bench's wait: a placeholder seen only after 200 ms, then at least 300 ms (`lazyShaped`: the bench stands bare) */
const LabQuestionBench = lazyShaped(() => import('./LabQuestionBench').then((m) => m.LabQuestionBench), 'lab:question', <Loading lines={2} />);

const specOf = (card: Card): InteractiveSpec | null => (card.answer.form === 'interactive' ? card.answer : null);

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

export function InteractiveAnswer(props: { card: Card; disabled?: boolean; onSubmit: (given: unknown) => void } & LabAnswerExtras) {
  const spec = specOf(props.card);
  /* W10 — answered at its first showing, a lab task is the bench (and stays it after the answer); an answer shown again is a picture */
  const [onBench] = useState(() => props.disabled !== true && spec !== null && benchTask(spec));
  if (onBench) return <LabQuestionBench {...props} disabled={props.disabled === true} />;
  /* 2026-12-21 — a text lab opens when its texts are here */
  return <WithTexts drawing={spec?.drawing}>{() => <Answer card={props.card} disabled={props.disabled} onSubmit={props.onSubmit} />}</WithTexts>;
}

function Answer({ card, disabled, onSubmit }: { card: Card; disabled?: boolean; onSubmit: (given: unknown) => void }) {
  const t = useT();
  const spec = specOf(card);
  const drawing = useDrawing(spec, true);
  const program = useRef<Program | null>(null);
  const onProgram = useCallback((p: Program) => { program.current = p; }, []);
  if (spec === null || drawing === null) return <p className="wk-error">{t('cogitaLearnRun.interactive.broken')}</p>;
  const submit = () => {
    const world = program.current?.worldSnapshot() ?? null;
    /* 2026-12-18 — what a scene task grades besides the world: the tapped part and the cards on callouts. */
    const scene = spec.sceneTask === undefined ? null : sceneGivenOf(program.current);
    onSubmit({ vars: program.current?.snapshot() ?? {}, ...(world === null ? {} : { world }), ...(scene === null ? {} : { scene }) });
  };
  return (
    <div className="cg-answer cg-live">
      {/* Ein Bild zum Vermuten steht still, bis die Karte geprüft wird — „Sprawdź" ist hier der Knopf der Karte. */}
      <Live drawing={drawing} identity={`${card.key}|${card.fingerprint}|${JSON.stringify(spec.fixed)}`} fixed={spec.fixed} onProgram={onProgram} locked={disabled === true} checkOutside />
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={disabled} onClick={submit}>{t('cogitaLearnRun.card.check')}</button>
      </div>
    </div>
  );
}

/** Nach der Antwort: was mit den eigenen Werten geschah — und auf Wunsch die Lösung. */
export function InteractiveReplay(props: { card: Card; given: unknown; lib?: CogitaLibrary }) {
  return <WithTexts drawing={specOf(props.card)?.drawing}>{() => <Replay {...props} />}</WithTexts>;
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
