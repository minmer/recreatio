/**
 * 2026-12-11 — EIN ARKUSZ ZUM LÖSEN (documentation/cogita-layers/DESIGN.md §4.4, D15–D19), zuerst fürs Telefon: der Überblick (Phasen
 * in der Farbe ihres Zwecks, erledigte Aufgaben, „Dalej"), dann eine Aufgabe nach der anderen —
 * <code>
 *   Formel        aus Bausteinen gelegt (eine Frage der Art `build`, D18)
 *   Zwischenwerte je einzeln geprüft (Zahl + Einheit, Toleranz, gleichwertige Einheiten, gültige Ziffern — `check.ts`)
 *   Endwert       zuletzt; nach einem Fehler die Hilfe der Basis für genau diesen Schritt (`ContextQuestion`)
 *   Selbstkontrolle  auf Papier gelöst: nur das Ergebnis eingeben, dann mit der Musterlösung und den Zwischenwerten vergleichen (D19)
 * </code>
 * Antworten zählen für die Gruppe ihrer Frage wie jede andere (`via` = `worksheet:<id>`); erledigte Aufgaben stehen in der Stelle
 * `worksheet:<id>` des Lernenden (wachsen nur, gehen mit auf andere Geräte). `present` (Zajęcia): gezeigt, nichts gemerkt.
 */

import { useEffect, useMemo, useState } from 'react';
import { useT, type T } from '../../core/i18n';
import { FullFrame } from '../../ui/FullFrame';
import { Loading } from '../../ui/Loading';
import { TexText } from '../../ui/tex/Tex';
import type { Learner } from '../learn';
import { contextVia, type Phase, type SharedValue, type Worksheet } from '../layers/layers';
import { ContextQuestion } from '../layers/ContextQuestion';
import { Markup, useCtx } from '../ui';
import { useSheetPlan } from './useSheet';
import {
  answerable, answerText, canSelfCheck, firstFailing, positionAfter, PURPOSE_ORDER, sharedValueText, sheetProgress, stagesFor, taskVerdict,
  WORKSHEET_POSITION, type SheetPlan, type Stage, type StageResult, type TaskPlan
} from './worksheetModel';
import './worksheet.css';

export interface WorksheetRunProps {
  readonly worksheet: Worksheet;
  /** Nur diese Phase (Zajęcia, `SessionItem` `phase`); fehlt: alle der Reihe nach. */
  readonly phase?: string;
  /** `learn`: ein Lernender löst (Antworten werden gemerkt); `present`: auf der Leinwand der Zajęcia gezeigt, nichts gemerkt. */
  readonly mode: 'learn' | 'present';
  readonly learner?: Learner | null;
  readonly onClose?: () => void;
  readonly backLabel?: string;
}

/** 2026-12-13 (Wybór nauki) — ein Arkusz ist überall im ganzen Fenster zu haben (`FullFrame`); der Stand bleibt beim Wechsel. */
export function WorksheetRun(props: WorksheetRunProps) {
  return (
    <FullFrame title={props.worksheet.name} button what="worksheet">
      <WorksheetRunBody {...props} />
    </FullFrame>
  );
}

function WorksheetRunBody({ worksheet, phase, mode, learner = null, onClose, backLabel }: WorksheetRunProps) {
  const t = useT();
  const { plan, whole } = useSheetPlan(worksheet, phase);
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  const [open, setOpen] = useState<string | null>(null);
  const position = learner?.progress.positions.get(WORKSHEET_POSITION(worksheet.id));
  const progress = plan === null ? null : sheetProgress(plan, position);
  const back = onClose === undefined ? null : <button type="button" className="wk-link-btn ws-back" onClick={onClose}>← {backLabel ?? t('cogitaLayers.back')}</button>;
  if (plan === null || whole === null || progress === null) return <div className="ws-run">{back}<Loading /></div>;
  const current = open === null ? undefined : plan.tasks.find((p) => p.task.id === open);
  const keep = mode === 'learn' && learner !== null;

  if (current !== undefined) {
    const at = plan.tasks.indexOf(current);
    const following = plan.tasks.slice(at + 1).find(answerable);
    return (
      <div className="ws-run" data-worksheet-run={worksheet.id} data-worksheet-mode={mode}>
        <button type="button" className="wk-link-btn ws-back" onClick={() => setOpen(null)}>← {worksheet.name}</button>
        <TaskRun key={current.task.id} plan={current} sheet={worksheet} mode={mode} learner={learner}
          onFinished={() => { if (keep) void learner!.keepPosition(positionAfter(whole, learner!.progress.positions.get(WORKSHEET_POSITION(worksheet.id)), current.task.id, Date.now(), worksheet.ref)); }}
          next={following === undefined ? null : { label: t('cogitaWorksheet.run.nextTask', { n: following.n }), go: () => setOpen(following.task.id) }}
          onBack={() => setOpen(null)} />
      </div>
    );
  }
  return (
    <div className="ws-run" data-worksheet-run={worksheet.id} data-worksheet-mode={mode} data-worksheet-finished={progress.finished || undefined}>
      {back}
      <Overview plan={plan} done={progress.done} next={progress.next} finished={progress.finished} keep={keep} onOpen={setOpen} />
    </div>
  );
}

/* -- Überblick ----------------------------------------------------------------------------------------------------------- */

function Overview({ plan, done, next, finished, keep, onOpen }: { plan: SheetPlan; done: ReadonlySet<string>; next: string | null; finished: boolean; keep: boolean; onOpen: (task: string) => void }) {
  const t = useT();
  const { href } = useCtx();
  const sheet = plan.sheet;
  const nextPlan = plan.tasks.find((p) => p.task.id === next);
  const first = plan.tasks.find(answerable);
  return (
    <>
      <header className="ws-head">
        <h2 className="ws-title">{sheet.name}</h2>
        {sheet.subject !== undefined && <p className="cg-muted ws-subject">{sheet.subject}</p>}
      </header>
      {sheet.story !== undefined && <div className="ws-story"><Markup text={sheet.story} /></div>}
      <SharedData data={sheet.data} />
      <div className="ws-cta">
        {finished && <p className="ws-finished" role="status" data-worksheet-done="">{t('cogitaWorksheet.run.finished')}</p>}
        {nextPlan !== undefined
          ? <button type="button" className="wk-btn ws-wide" onClick={() => onOpen(nextPlan.task.id)} data-worksheet-next={nextPlan.task.id}>
            {done.size === 0 ? t('cogitaWorksheet.run.start') : t('cogitaWorksheet.run.continue', { n: nextPlan.n })}</button>
          : first !== undefined && <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => onOpen(first.task.id)}>{t('cogitaWorksheet.run.again')}</button>}
        {!keep && <p className="cg-muted">{t('cogitaLayers.ask.notCounted')}</p>}
      </div>
      <PurposeLegend />
      {plan.phases.map((pp) => (
        <section key={pp.phase.id} className={`ws-phase ws-purpose-${pp.phase.purpose}`} data-worksheet-phase={pp.phase.id} data-purpose={pp.phase.purpose}>
          <PhaseHead phase={pp.phase} />
          <ol className="ws-tasks">
            {pp.tasks.map((tp) => {
              const can = answerable(tp);
              const isDone = done.has(tp.task.id);
              return (
                <li key={tp.task.id} value={tp.n}>
                  <button type="button" className="ws-task-row" disabled={!can} onClick={() => onOpen(tp.task.id)} data-worksheet-task={tp.task.id} data-done={isDone || undefined}>
                    <span className="ws-task-n">{tp.n}</span>
                    <span className="ws-task-title">{tp.task.title || t('cogitaWorksheet.taskN', { n: tp.n })}</span>
                    <span className="ws-task-state">{!can ? t('cogitaWorksheet.run.noQuestions') : isDone ? `✓ ${t('cogitaWorksheet.run.done')}` : t('cogitaWorksheet.run.steps', { count: tp.stages.filter((s) => s.card !== null).length })}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {/* Auf einer Seite (Wybór nauki) gibt es keinen Weg in die Nauka — dort kein Druck. */}
      {href('arkusze') !== '#' && (
        <p className="ws-print-links">
          <a className="wk-link-btn" href={href('arkusze', sheet.id, 'druk')} data-worksheet-print="">{t('cogitaWorksheet.print.open')}</a>
          <a className="wk-link-btn" href={href('arkusze', sheet.id, 'druk', 'klucz')} data-worksheet-key="">{t('cogitaWorksheet.print.openKey')}</a>
        </p>
      )}
    </>
  );
}

/** Die drei Zwecke mit ihrer Farbe (wie im Druck). */
export function PurposeLegend() {
  const t = useT();
  return (
    <ul className="ws-legend" aria-label={t('cogitaWorksheet.purpose.legend')}>
      {PURPOSE_ORDER.map((p) => <li key={p} className={`ws-purpose-${p}`}><span className="ws-swatch" aria-hidden="true" />{t(`cogitaWorksheet.purpose.${p}`)}</li>)}
    </ul>
  );
}

export function PhaseHead({ phase }: { phase: Phase }) {
  const t = useT();
  return (
    <header className="ws-phase-head">
      <span className="ws-chip">{t(`cogitaWorksheet.purpose.${phase.purpose}`)}</span>
      <h3>{phase.name}</h3>
      {phase.intro !== undefined && <div className="ws-intro"><Markup text={phase.intro} /></div>}
    </header>
  );
}

/** Die gemeinsamen Daten des ganzen Arkusz (Stałe i dane): im Lauf aufklappbar, im Druck eine Tabelle. */
export function SharedData({ data, open = false }: { data: readonly SharedValue[]; open?: boolean }) {
  const t = useT();
  if (data.length === 0) return null;
  const table = (
    <table className="ws-data">
      <tbody>
        {data.map((v, i) => (
          <tr key={`${v.symbol}:${i}`}>
            <th scope="row"><TexText text={v.symbol} /></th>
            <td>{v.name}</td>
            <td className="ws-data-value">{sharedValueText(v)}</td>
            {v.note !== undefined && <td className="cg-muted">{v.note}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <details className="ws-data-box" open={open} data-worksheet-data={data.length}>
      <summary>{t('cogitaWorksheet.data.title', { count: data.length })}</summary>
      {table}
    </details>
  );
}

/* -- Eine Aufgabe ------------------------------------------------------------------------------------------------------- */

function TaskRun({ plan, sheet, mode, learner, onFinished, next, onBack }: {
  plan: TaskPlan; sheet: Worksheet; mode: 'learn' | 'present'; learner: Learner | null;
  onFinished: (results: readonly (StageResult | null)[]) => void;
  next: { label: string; go: () => void } | null;
  onBack: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const offerSelf = canSelfCheck(plan);
  const [how, setHow] = useState<'steps' | 'self' | null>(offerSelf ? null : 'steps');
  const stages = useMemo(() => (how === null ? [] : stagesFor(plan, how === 'self')), [plan, how]);
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<(StageResult | null)[]>([]);
  const [hinted, setHinted] = useState(0);
  const finished = how !== null && at >= stages.length;
  useEffect(() => { if (finished) onFinished(results); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  const via = contextVia('worksheet', sheet.id);
  const task = plan.task;
  const stage = stages[at];

  return (
    <article className={`ws-task ws-purpose-${plan.phase.purpose}`} data-worksheet-task-run={task.id} data-worksheet-how={how ?? 'choose'}>
      <header className="ws-task-head">
        <span className="ws-chip">{plan.phase.name} · {t(`cogitaWorksheet.purpose.${plan.phase.purpose}`)}</span>
        <h3>{t('cogitaWorksheet.taskTitle', { n: plan.n, title: task.title || t('cogitaWorksheet.taskN', { n: plan.n }) })}</h3>
      </header>
      {task.text !== '' && <div className="ws-task-text"><Markup text={task.text} /></div>}
      <SharedData data={sheet.data} />
      {task.hints.length > 0 && !finished && (
        <div className="ws-hints" data-worksheet-hints={hinted}>
          {task.hints.slice(0, hinted).map((h, i) => <p key={i} className="ws-hint"><strong>{t('cogitaWorksheet.run.hintN', { n: i + 1 })}</strong> <TexText text={h} /></p>)}
          {hinted < task.hints.length && <button type="button" className="wk-link-btn" onClick={() => setHinted((n) => n + 1)} data-worksheet-hint="">{t('cogitaWorksheet.run.showHint', { n: hinted + 1, count: task.hints.length })}</button>}
        </div>
      )}
      {how === null && (
        <div className="ws-how" role="group" aria-label={t('cogitaWorksheet.run.howTitle')}>
          <p>{t('cogitaWorksheet.run.howTitle')}</p>
          <button type="button" className="wk-btn ws-wide" onClick={() => setHow('steps')} data-worksheet-how-steps="">{t('cogitaWorksheet.run.howSteps')}</button>
          <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => setHow('self')} data-worksheet-how-self="">{t('cogitaWorksheet.run.howSelf')}</button>
        </div>
      )}
      {how !== null && !finished && stage !== undefined && (
        <>
          <StageDots stages={stages} at={at} results={results} />
          <ContextQuestion key={`${stage.kind}:${stage.index}:${stage.ref}`} lib={lib} learner={learner} card={stage.card!} via={via} record={mode === 'learn'}
            head={<p className="ws-stage-head" data-worksheet-stage={stage.kind}>{stageHead(stage, at, stages.length, how === 'self', t)}</p>}
            nextLabel={at + 1 < stages.length ? t('cogitaWorksheet.run.nextStep') : t('cogitaWorksheet.run.toSummary')}
            onAnswered={(a) => setResults((r) => { const out = r.slice(); out[at] = { correct: a.outcome.correct, correctness: a.outcome.correctness }; return out; })}
            extra={stage.kind === 'step' && at + 1 < stages.length ? <p className="cg-muted ws-carry">{t('cogitaWorksheet.run.carryOn')}</p> : undefined}
            onDone={() => setAt((n) => n + 1)} />
        </>
      )}
      {finished && <TaskSummary plan={plan} stages={stages} results={results} self={how === 'self'} next={next} onBack={onBack} />}
    </article>
  );
}

function stageHead(stage: Stage, at: number, of: number, self: boolean, t: T): string {
  if (self) return t('cogitaWorksheet.run.selfResult');
  const pos = t('cogitaWorksheet.run.stageOf', { n: at + 1, count: of });
  if (stage.kind === 'formula') return `${pos} · ${t('cogitaWorksheet.run.formula')}`;
  if (stage.kind === 'final') return `${pos} · ${t('cogitaWorksheet.run.final')}`;
  return `${pos} · ${stage.label || t('cogitaWorksheet.run.stepN', { n: stage.index + 1 })}`;
}

function StageDots({ stages, at, results }: { stages: readonly Stage[]; at: number; results: readonly (StageResult | null)[] }) {
  return (
    <ol className="ws-dots" aria-hidden="true">
      {stages.map((s, i) => {
        const r = results[i];
        const cls = r == null ? (i === at ? 'is-now' : '') : r.correct ? 'is-right' : 'is-wrong';
        return <li key={`${s.kind}:${s.index}`} className={cls} />;
      })}
    </ol>
  );
}

/** Nach der Aufgabe: jede Stufe mit ihrem Ergebnis und dem richtigen Wert, wo der Fehler begann, die Musterlösung. */
function TaskSummary({ plan, stages, results, self, next, onBack }: {
  plan: TaskPlan; stages: readonly Stage[]; results: readonly (StageResult | null)[]; self: boolean; next: { label: string; go: () => void } | null; onBack: () => void;
}) {
  const t = useT();
  const fail = firstFailing(results);
  const verdict = taskVerdict(results);
  const [compared, setCompared] = useState<'same' | 'differs' | null>(null);
  /* Selbstkontrolle: alle Zwischenwerte zum Vergleich (auch die, die nicht gefragt wurden). */
  const shown = self ? plan.stages.filter((s) => s.card !== null) : stages;
  return (
    <section className="ws-summary" data-worksheet-summary={verdict} data-worksheet-first-fail={fail ?? undefined}>
      <p className={`ws-verdict is-${verdict}`} role="status">{t(`cogitaWorksheet.run.verdict.${verdict}`)}</p>
      {fail !== null && !self && stages[fail] !== undefined && (
        <p className="ws-fail" data-worksheet-fail-stage={stages[fail]!.kind}>{t('cogitaWorksheet.run.failedAt', { step: stageName(stages[fail]!, t) })}</p>
      )}
      <h4>{self ? t('cogitaWorksheet.run.compareTitle') : t('cogitaWorksheet.run.values')}</h4>
      <ul className="ws-values">
        {shown.map((s, i) => {
          const r = self ? (s === stages[0] ? results[0] : undefined) : results[i];
          return (
            <li key={`${s.kind}:${s.index}`} className={r == null ? '' : r.correct ? 'is-right' : 'is-wrong'}>
              <span className="ws-value-label">{stageName(s, t)}</span>
              <span className="ws-value"><TexText text={answerText(s.card)} /></span>
              {r != null && <span className="ws-value-mark" aria-label={r.correct ? t('cogitaWorksheet.run.right') : t('cogitaWorksheet.run.wrong')}>{r.correct ? '✓' : '✗'}</span>}
            </li>
          );
        })}
      </ul>
      {plan.task.solution !== undefined && (
        <details className="ws-solution" open={self || verdict !== 'right'} data-worksheet-solution="">
          <summary>{t('cogitaWorksheet.run.solution')}</summary>
          <Markup text={plan.task.solution} />
        </details>
      )}
      {self && (
        <div className="ws-compare" role="group" aria-label={t('cogitaWorksheet.run.compareAsk')}>
          {compared === null ? (
            <>
              <p>{t('cogitaWorksheet.run.compareAsk')}</p>
              <button type="button" className="wk-btn wk-btn-line" onClick={() => setCompared('same')} data-worksheet-compare="same">{t('cogitaWorksheet.run.compareSame')}</button>
              <button type="button" className="wk-btn wk-btn-line" onClick={() => setCompared('differs')} data-worksheet-compare="differs">{t('cogitaWorksheet.run.compareDiffers')}</button>
            </>
          ) : <p className="cg-muted" role="status">{compared === 'same' ? t('cogitaWorksheet.run.compareSameSays') : t('cogitaWorksheet.run.compareDiffersSays')}</p>}
        </div>
      )}
      <div className="ws-actions">
        {next !== null && <button type="button" className="wk-btn ws-wide" onClick={next.go} data-worksheet-next-task="">{next.label}</button>}
        <button type="button" className={next === null ? 'wk-btn ws-wide' : 'wk-btn wk-btn-line ws-wide'} onClick={onBack} data-worksheet-back="">{t('cogitaWorksheet.run.toSheet')}</button>
      </div>
    </section>
  );
}

function stageName(s: Stage, t: T): string {
  if (s.kind === 'formula') return t('cogitaWorksheet.run.formula');
  if (s.kind === 'final') return t('cogitaWorksheet.run.final');
  return s.label || t('cogitaWorksheet.run.stepN', { n: s.index + 1 });
}
