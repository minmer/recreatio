/**
 * 2026-12-23 (WORKSHEET W10, P5; WORKBENCH-ORDER.md D.6, C.4) — A LABORATORY QUESTION IS THE BENCH. There is no outside: wherever a
 * lab question is answered (a review, a story, a contest, a class) it opens as the bench, full screen at once, in the same stage, with
 * one task — no card with a button in between. Only inside a module of a page (or a presentation, slides, a widget), and where an
 * answer is shown again, it stands in its place: live when it has room, else a calm picture with Enter (`PlaceModule`).
 *
 * <code>
 *   the object      the question's scene or text with the kits of its world (`benchKitsOfWorld`; a text through `withBenchParts`),
 *                   or its code (Python on the bench: `makePythonObject`, its cases are the goal lines)
 *   the task        the prompt in the task line (the whole prompt rises once when it is long or has pictures); its goal lines tick
 *                   while one works (what the scene measures, the verdict over the bench) unless the question waits for Check
 *   Check           ONE answer, as on the card: the bench's answer (`givenOf` + `benchGiven`, the calculator's strip) goes to the
 *                   host (`onSubmit`); the host grades it with the card as its WORLD reads it (`onGraded`: the world's constraints)
 *   after           the verdict rises from the task line (the card's own `Verdict`: what was right, the replay, the explanation),
 *                   Next in the task line where the host has a next question
 *   help            the place of the first line not right, the question's hints one after another (each costs what the card says)
 *   kept            the learner's work on a named bench (or a scene) is kept while answering, as before (`benchStore.tsx`, version 2;
 *                   an old shot of version 1 is read into the object); answered on no named bench, it starts as written next time
 * </code>
 */

import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useT } from '../core/i18n';
import { InFullFrame } from '../ui/stage/inStage';
import { PlaceModule } from '../ui/stage/PlaceModule';
import { useNextQuestion } from '../ui/swap';
import { benchMemory, benchWho } from './benchSign';
import { useBenchStore, useKeptBenchState, useStoredBenchState } from './benchStore';
import { CalcButton } from './calc/calcHost';
import { calcHub, calcShown } from './calc/calcHub';
import { calcLinesOf, calcLinesWith, type CalcStrip } from './calc/calcModel';
import { ownCalcOf } from './calc/calcRule';
import type { Card } from './cardBasics';
import { CardDrawing } from './CardDrawing';
import { CardPrompt, Verdict } from './CardFace';
import type { Outcome } from './check';
import { WithTexts } from './TextSources';
import { CogitaContext } from './ui';
import { drawingName, namesOfDrawing, pointOfLine, questionObject, type SheetObject } from './worksheet/bench/benchSheet';
import { RiseFrame } from './worksheet/bench/RiseFrame';
import { gradedCard, linesOfTask, objectOf, partGoals, sceneKitsOf, worksOf, type SheetPart } from './worksheet/bench/sheetCheck';
import { codeGivenOf, givenOf, makeObject } from './worksheet/bench/sheetObjects';
import type { Address, BenchStateV2, GoalLine } from '../pages/motion/bench/benchTypes';
import { benchGiven, benchWorld, useBench, type BenchController } from '../pages/motion/bench/useBench';
import { Workbench } from '../pages/motion/bench/ui/Workbench';
import type { TaskPanelModel } from '../pages/motion/bench/ui/taskModel';
import { check, judge, measuredBy, NO_CHECK, stateSign, wordPlaces, type CheckMessage, type Judgement, type VerdictWorld } from '../pages/motion/bench/verdict';
import { benchKitsOfWorld } from '../pages/motion/bench/worldKits';
import './worksheet/bench/worksheetBench.css';

type Raw = Record<string, unknown>;
/** A module of a page, a presentation, slides or a widget (every part renderer draws its part in such an article). */
const PAGE_MODULE = '.wk-card[data-w]';
const TASK = 'q';
/** A prompt longer than the task line shows (or with pictures) rises whole once, when the bench opens. */
const LONG_PROMPT = 120;

/** The hints of the question as the card counts them: shown one after another, each one costs a share (`HINT_COST`). */
export interface QuestionHints {
  readonly all: readonly string[];
  readonly shown: number;
  readonly more: () => void;
}

/** What the bench of a lab question needs from the card around it: the verdict, the way on, the card the world grades, the hints. */
export interface LabAnswerExtras {
  readonly reveal?: { readonly outcome: Outcome; readonly given: unknown };
  readonly onNext?: () => void;
  readonly nextLabel?: string;
  readonly onGraded?: (card: Card) => void;
  readonly hints?: QuestionHints;
  readonly autoFocus?: boolean;
}

export interface LabQuestionProps {
  readonly card: Card;
  /** Locked or answered (the card's `shut`). */
  readonly disabled: boolean;
  /** After the answer: how it was graded. */
  readonly reveal?: { readonly outcome: Outcome; readonly given: unknown };
  readonly onSubmit: (given: unknown) => void;
  readonly onNext?: () => void;
  readonly nextLabel?: string;
  /** The card as its world grades it (the world's constraints): the host grades the answer with it. */
  readonly onGraded?: (card: Card) => void;
  readonly hints?: QuestionHints;
  /** The card is the one the learner is on now (else it never takes the whole screen). */
  readonly autoFocus?: boolean;
}

const promptText = (card: Card): string => card.prompt.map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim();
const nameOf = (card: Card): string => {
  const words = card.label ?? promptText(card);
  return words.length <= 48 ? words : `${words.slice(0, 47).replace(/[\s,;:.!?–—-]+$/u, '')}…`;
};

export function LabQuestionBench(props: LabQuestionProps) {
  const spec = useMemo(() => questionObject(props.card), [props.card]);
  if (spec === null) return null;
  /* a text lab opens when its texts are here */
  return <WithTexts drawing={props.card.answer.form === 'interactive' ? props.card.answer.drawing : null}>{() => <QuestionPlace {...props} spec={spec} />}</WithTexts>;
}

/** WHERE IT STANDS: on the stage at once, or (a module of a page, an answer shown again, a card not on now) in its place with Enter. */
function QuestionPlace(p: LabQuestionProps & { readonly spec: SheetObject }) {
  const inFrame = useContext(InFullFrame);
  const probe = useRef<HTMLDivElement | null>(null);
  const [where, setWhere] = useState<'probe' | 'stage' | 'module'>('probe');
  useLayoutEffect(() => {
    if (where !== 'probe') return;
    const inModule = !inFrame && probe.current?.closest(PAGE_MODULE) != null;
    setWhere(p.disabled || p.autoFocus === false || inModule ? 'module' : 'stage');
  }, [where, inFrame, p.disabled, p.autoFocus]);
  if (where === 'probe') return <div ref={probe} className="lqb-probe" />;
  return (
    <PlaceModule kind="question" name={nameOf(p.card)} address={`question:${p.card.question}`} inside={null} startOpen={where === 'stage'} what="lab-question"
      still={() => <div className="lqb-still" data-lqb-still=""><CardPrompt parts={p.card.prompt} /></div>}>
      {() => <QuestionBench {...p} />}
    </PlaceModule>
  );
}

type Rise = 'help' | 'said';

/** The calculator's strip of this page (`null`: nothing written). */
function stripNow(): CalcStrip | null {
  const v = calcHub.view();
  return v.strip.lines.length === 0 ? null : v.strip;
}

function QuestionBench({ card, spec, disabled, reveal, onSubmit, onNext, nextLabel, onGraded, hints }: LabQuestionProps & { readonly spec: SheetObject }) {
  const t = useT();
  const cg = useContext(CogitaContext);
  const lib = cg?.lib ?? null;
  const learner = cg?.who?.accountId ?? cg?.seat ?? '';
  const store = useBenchStore(benchWho(learner));
  /*
    2026-12-24 (MOTION-ORDER M9) — the next question of a review rises in (`.mo-next`, 6 px, 180 ms). The bench stands on the stage (a
    portal), outside the card's rising frame, so it lifts its own root — unless it stands in that frame (a module): then it lifts once.
  */
  const next = useNextQuestion();
  const root = useRef<HTMLDivElement | null>(null);
  const [rises, setRises] = useState(next);
  useLayoutEffect(() => { if (rises && root.current?.parentElement?.closest('.mo-next') != null) setRises(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- the kits of its world, and the card as the world grades it -- */
  const kitDocs = useMemo(() => (lib === null ? [] : lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Raw }))), [lib, lib?.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const kits = useMemo(() => benchKitsOfWorld({
    docs: kitDocs, sorts: [spec.sort === 'python' ? 'program' : spec.sort],
    ...(spec.sort === 'scene' ? { scenes: [objectOf(lib === null ? spec.raw : lib.withKits(spec.raw))?.world].filter((w) => w !== undefined) } : {}),
    lang: t.lang
  }), [kitDocs, spec, lib, t.lang]);
  const sceneKits = useMemo(() => sceneKitsOf(kits), [kits]);
  const graded = useMemo(() => gradedCard(card, objectOf(lib?.entity(card.question)?.data) ?? null, sceneKits), [card, lib, sceneKits]);
  useEffect(() => { onGraded?.(graded); }, [graded, onGraded]);
  const part = useMemo((): SheetPart => {
    const task = graded.answer.form === 'interactive' ? graded.answer.sceneTask : undefined;
    return { id: TASK, record: card.question, item: null, lines: linesOfTask(task), targets: task?.targets ?? [], card: graded, code: graded.answer.form === 'code' };
  }, [graded, card.question]);
  const lines: readonly GoalLine[] = part.lines;
  const waitsForCheck = graded.answer.form === 'interactive' && graded.answer.check === 'submit';

  /* -- the object, made once with the kits it found first (a change of the kits gives the tools, never a new object) -- */
  const kitsAtStart = useRef(kits);
  const made = useMemo(() => makeObject(spec, spec.name || drawingName(spec.raw) || nameOf(card), kitsAtStart.current, lib === null ? undefined : (d) => lib.withKits(d)), [spec]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { try { made?.object.dispose?.(); } catch { /* gone */ } }, [made]);
  const objects = useMemo(() => (made === null ? [] : [made.object]), [made]);

  /* -- the learner's work while answering, kept as before (a named bench, or this scene) -- */
  const keeps = spec.old !== undefined && !disabled;
  const placeName = spec.old?.bench ?? '';
  const sign = spec.old?.sign ?? spec.sign;
  const readStored = useCallback((): BenchStateV2 | null => (keeps ? store.readState('', placeName, sign, spec.id) : null), [keeps, store, placeName, sign, spec.id]);
  const stored = useStoredBenchState(store, readStored);
  const keepState = useKeptBenchState(store, '', placeName, sign);
  const [changes, setChanges] = useState(0);
  const answered = useRef(false);
  const onState = useCallback((s: BenchStateV2) => { if (keeps && !answered.current) keepState(s); setChanges((n) => n + 1); }, [keeps, keepState]);

  const doCheckRef = useRef<() => void>(() => undefined);
  const [submitted, setSubmitted] = useState(false);
  const done = submitted || reveal !== undefined;
  const bench = useBench({
    objects, kits, sign, state: stored, onState,
    tasks: { order: [TASK], open: done ? [] : [TASK], done: done ? [TASK] : [] },
    steps: { check: () => doCheckRef.current(), calculate: () => calcHub.open() },
    memory: benchMemory(learner, card.key)
  });
  const benchRef = useRef<BenchController>(bench);
  benchRef.current = bench;

  /* -- the lines tick while one works (what the scene measures at once, the rest over the bench) -- */
  const measured = useMemo(() => measuredBy(objects, lines), [objects, lines]);
  const worldOf = useCallback((b: BenchController): VerdictWorld => {
    const strip = stripNow();
    return { ...benchWorld(b), calc: strip === null ? [] : calcLinesOf(strip, t.lang), ...(strip === null ? {} : { recalc: (n: number, v: number) => calcLinesWith(strip, n, v, t.lang) }), measured, ownRuns: [] };
  }, [measured, t.lang]);
  const [live, setLive] = useState<{ readonly j: Judgement; readonly state: string } | null>(null);
  const runningNow = bench.running.size > 0;
  useEffect(() => {
    if (lines.length === 0 || waitsForCheck || done) return undefined;
    const run = () => {
      const world = worldOf(benchRef.current);
      try { setLive({ j: judge({ lines, targets: part.targets, world, defaults: kits.defaults }), state: stateSign(world) }); } catch { /* not judged */ }
    };
    const first = window.setTimeout(run, 120);
    const tick = runningNow ? window.setInterval(run, 700) : null;
    return () => { window.clearTimeout(first); if (tick !== null) window.clearInterval(tick); };
  }, [lines, part.targets, waitsForCheck, done, changes, runningNow, worldOf, kits.defaults]);

  /* -- Check: ONE answer, as on the card -- */
  const [rise, setRiseNow] = useState<{ readonly rise: Rise; readonly n: number } | null>(null);
  const setRise = useCallback((r: Rise | null) => setRiseNow((was) => (r === null ? null : { rise: r, n: (was?.n ?? 0) + 1 })), []);
  /* SCREEN §5 — a long question (or one with a picture) opens in the task panel, unfolded, at the start */
  const longAsk = !disabled && (promptText(card).length > LONG_PROMPT || card.drawing !== undefined || card.prompt.some((x) => x.markup !== undefined || x.media !== undefined));
  useEffect(() => { if (longAsk) window.setTimeout(() => benchRef.current.openPanel({ kind: 'tasks', unfold: TASK }), 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [message, setMessage] = useState<CheckMessage | null>(null);
  const [checked, setChecked] = useState<Judgement | null>(null);
  const [busy, setBusy] = useState(false);
  const doCheck = useCallback(async () => {
    const b = benchRef.current;
    if (made === null || disabled || done || busy) return;
    setBusy(true);
    try {
      if (made.python !== null && made.python.pending()) b.onDirect(() => made.python!.commit());
      let given: unknown;
      if (made.python !== null) {
        /* Python could not start: said, never counted (it can be tried again) */
        const run = await codeGivenOf(made);
        if (run === null || run.problem !== null) { b.say(run?.problem || t('cogitaLearnRun.code.startFailed')); return; }
        given = run.given;
      } else {
        const strip = stripNow();
        given = { ...givenOf(made), ...benchGiven(b), ...(strip === null ? {} : { strip }) };
      }
      if (lines.length > 0) {
        const j = judge({ lines, targets: part.targets, world: worldOf(b), defaults: kits.defaults });
        setChecked(j);
        setMessage(j.done ? null : check(NO_CHECK, j, lines, part.targets).message);
      }
      answered.current = true;
      /* answered on no named bench: asked again (a review), it starts as written — never from the solved state */
      if (keeps && spec.name === '') keepState({ v: 2, sign, at: Date.now(), objects: {}, groups: [] });
      setSubmitted(true);
      b.openPanel(null);
      setRise('said');
      onSubmit(given);
    } finally {
      setBusy(false);
    }
  }, [made, disabled, done, busy, lines, part.targets, worldOf, kits.defaults, keeps, spec.name, keepState, sign, onSubmit, t]);
  doCheckRef.current = () => { void doCheck(); };

  /* -- help: the place of the first line not right, the hints one after another -- */
  const place = useCallback(() => {
    const b = benchRef.current;
    const j = checked ?? live?.j ?? null;
    const at = message?.asidePiece ?? placeOf(message, j, lines, b, spec);
    if (at === null) { b.say(t('cogitaWorksheet.bench.noPlace')); return; }
    b.openPanel(null);
    window.setTimeout(() => { b.pulseAt(at); }, 0);
  }, [checked, live, message, lines, spec, t]);
  const allHints = hints?.all ?? [];
  const canHelp = !done && (lines.length > 0 || allHints.length > 0);

  /* -- the task line -- */
  const goals = partGoals(part, done ? null : live?.j ?? null, checked, done ? null : live?.state ?? null,
    { whole: nameOf(card), line: (n) => t('cogitaWorksheet.bench.line', { n }) }, reveal === undefined ? null : reveal.outcome.correct ? 'right' : 'wrong');
  const works = worksOf(goals);
  const prompt = (
    <div className="lqb-prompt" data-lqb-prompt="">
      {card.drawing !== undefined && <CardDrawing text={card.drawing} identity={card.key} />}
      <CardPrompt parts={card.prompt} />
    </div>
  );
  const model: TaskPanelModel = {
    tasks: [{
      id: TASK, title: nameOf(card), text: '', state: done ? 'done' : 'open', goals, more: prompt,
      ...(works.all > 0 && part.lines.length > 0 && !done ? { progress: { ok: works.ok, all: works.all } } : {}),
      actions: { ...(done || disabled || made === null ? {} : { check: () => { void doCheck(); } }), ...(canHelp ? { help: () => setRise('help') } : {}) }
    }],
    brief: null, materials: []
  };
  const calcOpen = useSyncExternalStore(calcHub.subscribe, () => calcShown(calcHub.view()), () => false);
  const ownCalc = ownCalcOf(card) ?? lib?.entity(card.question)?.data.calculator;

  const riseBody = rise === null ? null : rise.rise === 'help' ? (
    <RiseFrame title={t('cogitaWorksheet.bench.help')} onClose={() => benchRef.current.openPanel(null)} what="help">
      <ol className="wsb-help" data-wsb-help={lines.length > 0 ? 'place,hint' : 'hint'}>
        {lines.length > 0 && (
          <li className="wsb-help-step" data-wsb-help-step="place">
            <span className="wsb-help-n" aria-hidden="true">1</span>
            <div className="wsb-help-main"><button type="button" className="wk-btn wk-btn-line" onClick={place} data-wsb-step="place">{t('cogitaWorksheet.bench.step.place')}</button></div>
          </li>
        )}
        {allHints.length > 0 && (
          <li className="wsb-help-step" data-wsb-help-step="hint">
            <span className="wsb-help-n" aria-hidden="true">{lines.length > 0 ? 2 : 1}</span>
            <div className="wsb-help-main">
              <p className="wsb-help-label">{t('cogitaWorksheet.bench.step.hint')}</p>
              {allHints.slice(0, hints?.shown ?? 0).map((h, j) => <p key={j} className="ws-hint" data-wsb-hint={j + 1}>{h}</p>)}
              {(hints?.shown ?? 0) < allHints.length && (
                <button type="button" className="wk-link-btn" onClick={() => hints?.more()} data-wsb-hint-more="">{t('cogitaLearnRun.card.hintOf', { n: (hints?.shown ?? 0) + 1, all: allHints.length })}</button>
              )}
            </div>
          </li>
        )}
      </ol>
    </RiseFrame>
  ) : (
    <RiseFrame title={reveal === undefined ? t('cogitaWorksheet.labQuestion.given') : reveal.outcome.correct ? t('cogitaWorksheet.bench.doneTitle') : t('cogitaWorksheet.bench.checked')} onClose={() => benchRef.current.openPanel(null)} what="said"
      foot={onNext !== undefined && <button type="button" className="wk-btn" onClick={onNext} data-lqb-next="">{nextLabel ?? t('common.next')}</button>}>
      <div className="wsb-said lqb-answered" data-lqb-said={reveal === undefined ? 'given' : reveal.outcome.correct ? 'right' : 'wrong'}>
        {reveal !== undefined && message !== null && !reveal.outcome.correct && message.main !== '' && <p className="wsb-said-main">{message.main}</p>}
        {reveal !== undefined && message !== null && !reveal.outcome.correct && message.detail !== '' && <p>{message.detail}</p>}
        {reveal !== undefined && <Verdict card={graded} outcome={reveal.outcome} given={reveal.given} {...(lib === null ? {} : { lib })} showGiven={false} marked />}
        {reveal === undefined && <p className="cg-muted">{t('cogitaWorksheet.labQuestion.givenSays')}</p>}
      </div>
    </RiseFrame>
  );

  const riseNode = rise === null || riseBody === null ? null : { key: `${rise.rise}:${rise.n}`, node: riseBody, onClose: () => setRiseNow(null) };
  /* the line's action while nothing else is offered: Check, then (answered) the way on; Help when stuck is in the panel */
  const calmAction = !done && !disabled && made !== null ? { label: t('bench.tasks.check'), run: () => { void doCheck(); } }
    : done && onNext !== undefined ? { label: nextLabel ?? t('common.next'), run: onNext } : canHelp ? { label: t('bench.help'), run: () => setRise('help') } : null;
  if (made === null) return <p className="wk-error">{t('cogitaLearnRun.interactive.broken')}</p>;
  return (
    <div ref={root} className={rises ? 'lqb mo-next' : 'lqb'} data-lqb={card.key} data-lqb-sort={spec.sort} data-lqb-rise={rise?.rise ?? ''} data-lqb-done={done || undefined}>
      <Workbench bench={bench} tasks={model} label={nameOf(card)} rise={riseNode} calmAction={calmAction}
        calc={<CalcButton {...(ownCalc === undefined ? {} : { own: ownCalc })} asks={false} name={nameOf(card)} qkey={card.key} />} calcOpen={calcOpen} />
    </div>
  );
}

type Place = Parameters<ReturnType<typeof wordPlaces>['place']>[0];

/** Where the check points, else the first line that is not right, on the bench (a text's words, a part of the scene). */
function placeOf(message: CheckMessage | null, j: Judgement | null, lines: readonly GoalLine[], b: BenchController, spec: SheetObject): Address | null {
  const wordsAt = (p: Place): Address | null => {
    if (p.part !== undefined) return { object: spec.id, at: { part: p.part } };
    const span = wordPlaces(benchWorld(b).functions).place(p);
    const colon = span === null ? -1 : span.key.indexOf(':');
    return span === null || span.key.slice(0, colon) !== 'text' ? null : { object: spec.id, at: { t: span.key.slice(colon + 1), a: span.a, b: span.b } };
  };
  const pointed = message?.reveal == null ? null : wordsAt(message.reveal);
  if (pointed !== null) return pointed;
  const names = namesOfDrawing(spec.raw);
  const texts = new Set(names.texts);
  const parts = new Set(names.parts);
  for (const l of lines) {
    if (j?.lines.find((x) => x.id === l.id)?.verdict === 'right') continue;
    const at = pointOfLine(l.when, texts, parts);
    if (at === null) continue;
    return wordsAt('part' in at ? { id: 'p', part: at.part } : { id: 'p', text: at.text, ...(at.loc === '' ? {} : { loc: at.loc }) });
  }
  return null;
}
