/**
 * 2026-12-13 — EINE AUFGABE IM ARBEITSRAUM (documentation/cogita-workspaces/DESIGN.md §2 „Tasks", §5, §8 P1), zuerst fürs Telefon:
 * <code>
 *   Kopf        Phase, Titel, Text (mit den GEPRÜFTEN Werten `{{finding:…}}`), was die Aufgabe aus früheren bekommt, ihr Material, ihre
 *               Methoden, die Hinweise (aufgedeckt = gezählt: die Antworten danach sind „mit Hilfe")
 *   Inhalt      der Reihe nach (`taskRunModel.ts` `runView`): Text, Folien, Material, ein Ablauf, Fragen (`ContextQuestion`, Hilfe der
 *               Basis nach einem Fehler), Rückmeldung je nach Antwort, Schluss; jede Antwort geht SOFORT in die Stelle
 *   Ende        wie bisher: Ergebnis je Frage mit dem richtigen Wert, wo der Fehler begann, die Musterlösung, Selbstkontrolle; dazu,
 *               was ins Heft geht (geprüft, nicht die Eingabe), „Noch einmal lösen"
 *   zu          eine Aufgabe, deren Voraussetzungen fehlen: was fehlt, was zuerst
 * </code>
 */

import { lazy, Suspense, useMemo, useState, type ReactElement } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import { TexText } from '../../../ui/tex/Tex';
import type { Card } from '../../cardBasics';
import type { FlowPosition, Learner } from '../../learn';
import { contextVia } from '../../layers/layers';
import { ContextQuestion, type ContextAnswer } from '../../layers/ContextQuestion';
import { useCtx } from '../../ui';
import type { ContentItem } from '../../workspace/workspace';
import { resourceAvailability, taskAvailability, unlockFrontier, type Availability } from '../../workspace/workspaceGraph';
import { askedItems, type PlannedItem, type WorkspacePlan, type WsTaskPlan } from '../../workspace/workspacePlan';
import { hintEvent, inputsFor, verifiedValue, withFindings, type WorkspaceState } from '../../workspace/workspaceState';
import { benchJudged, hasNote, hintsSince, repeatBegins, taskStanding, tryEvent, type TaskLevel, type TaskStanding } from '../../workspace/taskLevels';
import { LevelMark } from '../../../ui/LevelMark';
import { answerText } from '../worksheetModel';
import { againSays, levelWord } from './levelWords';
import { againResult } from './taskAgain';
import { DoFirst, LockReasons, MarkChip, SlidesView, taskName, ValueText } from './bits';
import { ResourceCard } from './ResourcesTab';
import { TeachButton, TeachPath } from './TeachPath';
import { SharedData } from './sheetBits';
import {
  firstWrong, itemLog, nextTaskAfter, offersSelfCheck, positionAfterAnswer, positionDone, positionHint, positionNote, runItems, runVerdict, runView,
  type ItemLog, type RunMode, type RunView, type WsTab
} from './taskRunModel';
import { evaluateCriteria } from '../../workspace/workspaceEvidence';
import { CriteriaResults } from './evidenceBits';
import { AddedCard, MaterialChips, noteText, OrientBlock, PictureView, WsMarkup } from './LabBits';

const FlowItem = lazy(() => import('./FlowItem'));


/** Was jede Ansicht des Raums braucht (vom `WorkspaceShell` gegeben). */
export interface RunCtx {
  /** Der ganze Raum (Stelle, Graph, Heft). */
  readonly whole: WorkspacePlan;
  /** Was gezeigt wird (mit `phase`: nur diese Phase). */
  readonly shown: WorkspacePlan;
  /** 2026-12-13 (X6) — `preview`: der Editor spielt den Raum wie ein Lernender, nichts wird gemerkt. */
  readonly mode: 'learn' | 'present' | 'preview';
  readonly learner: Learner | null;
  readonly position: FlowPosition | undefined;
  readonly state: WorkspaceState;
  /** Eine neue Stelle: beim Lernenden gemerkt oder (Vortrag, ohne Konto) nur in diesem Fenster. */
  readonly write: (position: FlowPosition) => void;
  readonly keep: boolean;
  readonly ignoreLocks: boolean;
  readonly cards: readonly Card[];
  readonly openTask: (task: string) => void;
  readonly openTab: (tab: WsTab) => void;
  readonly toList: () => void;
  /** 2026-12-24 (MAP-USE-ORDER §8.2) — a free workshop: `write` keeps nothing, `learner` is null (no answer is recorded), no task is judged. */
  readonly workshop?: boolean;
  /** 2026-12-26 — of a workshop: whose answers and place a task done AGAIN goes to (a repeat counts, the workshop around it does not). */
  readonly record?: { readonly learner: Learner | null; readonly write: (position: FlowPosition) => void };
}

type QuestionItem = Extract<PlannedItem, { kind: 'question' }>;

/** Der Name einer Stufe/Frage (wie bisher: Formel, Zwischenwert mit Namen, Ergebnis; neu: die Beschriftung, sonst „Pytanie n"). */
function itemName(item: QuestionItem, items: readonly PlannedItem[], t: T): string {
  if (item.role === 'formula') return t('cogitaWorksheet.run.formula');
  if (item.role === 'final') return t('cogitaWorksheet.run.final');
  if (item.label !== '') return item.label;
  const same = items.filter((c): c is QuestionItem => c.kind === 'question' && c.role === item.role);
  const n = same.indexOf(item) + 1;
  return item.role === 'step' ? t('cogitaWorksheet.run.stepN', { n }) : t('cogitaWorkspace.run.questionN', { n });
}

/** Der Stand der Fragen eines Laufs: eben beantwortet (bis „Dalej"), der wievielte Versuch (eine Wiederholung zeigt eine frische Karte). */
export function useRunState() {
  const [held, setHeld] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  return { held, round, hold: (key: string) => setHeld(key), release: () => { setHeld(null); setRound((n) => n + 1); }, reset: () => { setHeld(null); setRound((n) => n + 1); } };
}

/** DIE STÜCKE EINES LAUFS der Reihe nach (für eine Aufgabe und für das Ergebnis gleich). */
export function RunEntries({ ctx, task, items, view, log, logAll, since, hints, round, held, self, onHold, onRelease }: {
  ctx: RunCtx; task: WsTaskPlan; items: readonly PlannedItem[]; view: RunView; log: ReadonlyMap<string, ItemLog>; logAll: ReadonlyMap<string, ItemLog>;
  since: number; hints: number; round: number; held: string | null; self: boolean; onHold: (key: string) => void; onRelease: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const via = contextVia('worksheet', ctx.whole.ws.id);
  const asked = items.filter((c): c is QuestionItem & { card: Card } => c.kind === 'question' && c.card != null);
  const resAvail = useMemo(() => resourceAvailability(ctx.whole.ws, ctx.state.done), [ctx.whole.ws, ctx.state.done]);
  const answer = (item: QuestionItem, a: ContextAnswer) => {
    const now = Date.now();
    const open = item.finding !== undefined && ctx.whole.findings.get(item.finding)?.key === null;
    const prior = logAll.get(item.key);
    ctx.write(positionAfterAnswer(ctx.whole, ctx.position, {
      task: task.id, item, outcome: a.outcome, given: a.given, now, taskHints: hints, open, items, since,
      ...(prior === undefined ? {} : { prior }), ...(ctx.whole.ws.ref === undefined ? {} : { ref: ctx.whole.ws.ref })
    }));
    onHold(item.key);
  };
  const textOf = (c: Extract<ContentItem, { kind: 'text' }>) => withFindings(c.text, ctx.whole, ctx.state, '…');
  const ws = ctx.whole.ws;
  /* L5 — ein Stück darf ein Bild tragen (auch nur ein Bild). */
  const pic = (c: Extract<ContentItem, { kind: 'text' }>) => (c.image === undefined ? null : <PictureView picture={c.image} />);
  const body = (c: Extract<ContentItem, { kind: 'text' }>) => (c.text === '' ? null : <WsMarkup text={textOf(c)} ws={ws} avail={resAvail} />);
  return (
    <div className="wsp-items" data-wsp-items={view.entries.length} data-wsp-current={view.current ?? undefined}>
      {asked.length > 1 && (
        <ol className="ws-dots" aria-hidden="true">
          {asked.map((c) => {
            const l = log.get(c.key);
            const cls = l === undefined ? (c.key === view.current || c.key === held ? 'is-now' : '') : l.last === 'wrong' ? 'is-wrong' : 'is-right';
            return <li key={c.key} className={cls} />;
          })}
        </ol>
      )}
      {view.entries.map((e) => {
        const c = e.item;
        if (c.kind === 'text') {
          if (c.role === 'feedback') return <div key={c.key} className={`wsp-feedback${c.when === undefined ? '' : ` is-${c.when}`}`} data-wsp-feedback={c.when ?? 'any'}>{pic(c)}{body(c)}</div>;
          if (c.role === 'conclusion') return <div key={c.key} className="wsp-conclusion" data-wsp-conclusion=""><strong>{t('cogitaWorkspace.run.conclusion')}</strong>{pic(c)}{body(c)}</div>;
          return <div key={c.key} className="wsp-text" data-wsp-text="">{pic(c)}{body(c)}</div>;
        }
        if (c.kind === 'slide') return <SlidesView key={c.key} slides={c.slides} />;
        if (c.kind === 'resource') {
          const r = ctx.whole.ws.resources.find((x) => x.id === c.resource);
          if (r === undefined) return <p key={c.key} className="cg-muted">{t('cogitaWorkspace.missing', { ref: c.resource })}</p>;
          return <ResourceCard key={c.key} resource={r} avail={ctx.ignoreLocks ? undefined : resAvail.get(r.id)} plan={ctx.whole} done={ctx.state.done} open onOpen={ctx.openTask} />;
        }
        if (c.kind === 'flow') {
          return <Suspense key={c.key} fallback={<Loading />}><FlowItem flowRef={c.flow} owner={ctx.whole.ws.id} cards={ctx.cards} learner={ctx.mode === 'learn' ? ctx.learner : null} /></Suspense>;
        }
        if (c.kind !== 'question' || c.card == null) return null;
        const name = itemName(c, items, t);
        if (e.state === 'answered') {
          return (
            <div key={c.key} className="wsp-answered" data-wsp-answered={c.key} data-wsp-mark={e.log?.last}>
              <span className="wsp-answered-name">{name}</span>
              {e.log !== undefined && <MarkChip mark={e.log.last} />}
            </div>
          );
        }
        const n = asked.indexOf(c as QuestionItem & { card: Card }) + 1;
        const head = self ? t('cogitaWorksheet.run.selfResult') : `${t('cogitaWorksheet.run.stageOf', { n, count: asked.length })} · ${name}`;
        const last = n >= asked.length;
        const retrying = e.state === 'current' && e.retry === true;
        return (
          <div key={`${c.key}:${round}`} className="wsp-question" data-wsp-question={c.key} data-wsp-question-state={e.state}>
            {retrying && <p className="wsp-retry" role="status" data-wsp-retry="">{t('cogitaWorkspace.run.retry')}</p>}
            {/* L18/L19 — das Material dieser Frage ("uses" am Stück, sonst das der Aufgabe) als Chips: öffnet über der Karte, nichts springt. */}
            {ws.extended && <MaterialChips ids={c.uses ?? task.task?.uses ?? []} ws={ws} {...(ctx.ignoreLocks ? {} : { avail: resAvail })} />}
            <ContextQuestion lib={lib} learner={ctx.learner} card={c.card} via={via} record={ctx.mode === 'learn'}
              head={<p className="ws-stage-head" data-worksheet-stage={c.role === 'question' ? 'step' : c.role}>{head}</p>}
              nextLabel={last && task.complete !== 'correct' ? t('cogitaWorksheet.run.toSummary') : t('cogitaWorksheet.run.nextStep')}
              onAnswered={(a) => { if (held !== c.key) answer(c, a); }}
              {...(c.finding === undefined || !ws.extended ? {} : { after: () => <AddedCard plan={ctx.whole} state={ctx.state} finding={c.finding!} onOpen={() => ctx.openTab('notatnik')} /> })}
              extra={c.role === 'step' && !last ? <p className="cg-muted ws-carry">{t('cogitaWorksheet.run.carryOn')}</p> : undefined}
              onDone={onRelease} />
          </div>
        );
      })}
    </div>
  );
}

/** Was die Aufgabe aus früheren bekommt: die GEPRÜFTEN Werte ihrer Voraussetzungen (nie die eigene Eingabe). */
function Inputs({ ctx, task }: { ctx: RunCtx; task: string }) {
  const t = useT();
  const list = inputsFor(ctx.whole, ctx.state, task);
  if (list.length === 0) return null;
  return (
    <section className="wsp-inputs" data-wsp-inputs={list.length}>
      <h4>{t('cogitaWorkspace.run.inputs')}</h4>
      <ul>
        {list.map(({ finding, verified }) => (
          <li key={finding.id} data-wsp-input={finding.id} data-wsp-input-ready={verified !== null || undefined}>
            <span>{finding.name}</span>
            {verified === null ? <span className="cg-muted">{t('cogitaWorkspace.notebook.pending')}</span> : <ValueText value={verified.value} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Eine Aufgabe, die noch zu ist: was fehlt, was zuerst. */
function LockedTask({ ctx, task, avail, onTeach }: { ctx: RunCtx; task: WsTaskPlan; avail: Availability; onTeach: () => void }) {
  const t = useT();
  return (
    <article className={`ws-task ws-purpose-${task.phase?.purpose ?? 'core'} is-locked`} data-worksheet-task-run={task.id} data-wsp-locked="">
      <header className="ws-task-head">
        <h3 className="wsp-locked-head">{taskName(t, ctx.whole, task.id)}</h3>
      </header>
      <p>{t('cogitaWorkspace.lock.taskSays')}</p>
      <LockReasons reasons={avail.reasons} plan={ctx.whole} onOpen={ctx.openTask} />
      <DoFirst tasks={unlockFrontier(ctx.whole.ws, ctx.state.done, task.id)} plan={ctx.whole} onOpen={ctx.openTask} />
      {task.task !== null && <TeachButton ctx={ctx} task={task.task} onOpen={onTeach} hint="locked" />}
      <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={ctx.toList} data-worksheet-back="">{t('cogitaWorksheet.run.toSheet')}</button>
    </article>
  );
}

/**
 * EINE AUFGABE: offen → ihr Lauf; erledigt → ihre Zusammenfassung (mit „Noch einmal"); zu → was fehlt.
 *
 * 2026-12-26 (night order, part 2 point 16) — jede Runde ist ein Versuch mit seiner Stufe (`workspace/taskLevels.ts`): erledigt, ohne Hilfe,
 * ohne Hilfe und ohne Fehler; eine Wiederholung beginnt ohne die alten Hinweise und zählt 24 Stunden nach dem letzten gezählten Versuch.
 */
export function TaskRun({ ctx: given, task }: { ctx: RunCtx; task: WsTaskPlan }) {
  const t = useT();
  const id = task.id;
  const isDone = given.state.done.has(id);
  const [since, setSince] = useState(0);
  const repeat = isDone && since > 0;
  const ctx = useMemo((): RunCtx => (repeat && given.record !== undefined ? { ...given, ...given.record } : given), [given, repeat]);
  const logAll = useMemo(() => itemLog(ctx.position, id), [ctx.position, id]);
  const log = useMemo(() => (since === 0 ? logAll : itemLog(ctx.position, id, since)), [ctx.position, id, since, logAll]);
  const offerSelf = offersSelfCheck(task);
  const [how, setHow] = useState<RunMode | null>(() => (offerSelf && logAll.size === 0 && !isDone ? null : 'steps'));
  const [summary, setSummary] = useState(isDone);
  const run = useRunState();
  const items = useMemo(() => runItems(task, how ?? 'steps'), [task, how]);
  const view = runView(items, log, { held: run.held, complete: task.complete });
  const hints = repeat ? hintsSince(ctx.position, id, since) : ctx.state.hints.get(id) ?? 0;
  const w = task.task!;
  const ws = ctx.whole.ws;
  const next = nextTaskAfter(ctx.whole, ctx.shown, ctx.state, id, ctx.ignoreLocks);
  const nextAct = next === null ? null : { label: t('cogitaWorksheet.run.nextTask', { n: next.n }), go: () => ctx.openTask(next.id) };
  const showSummary = summary || (view.complete && run.held === null && view.asked > 0);
  const levelTask = { id, judged: benchJudged(w, ctx.position) };
  const again = () => {
    const now = Date.now();
    const freeze = repeatBegins(given.position, levelTask);
    if (freeze.length > 0) (given.record?.write ?? given.write)(positionNote(given.whole, given.position, freeze, now, ws.ref));
    setSince(now); setHow(offerSelf ? null : 'steps'); setSummary(false); run.reset();
  };
  const showHint = () => { const now = Date.now(); ctx.write(positionHint(ctx.whole, ctx.position, repeat ? tryEvent(id, now, 'hint') : hintEvent(id, hints + 1), now, ws.ref)); };
  const uses = w.uses.map((u) => ws.resources.find((r) => r.id === u.trim())).filter((r) => r !== undefined);
  const methods = w.methods.map((m) => ws.methods.find((x) => x.id === m)).filter((m) => m !== undefined);
  const resAvail = useMemo(() => resourceAvailability(ws, ctx.state.done), [ws, ctx.state.done]);
  const avail = useMemo(() => taskAvailability(ws, ctx.state.done), [ws, ctx.state.done]);
  /* 2026-12-13 (T5) — „Teach me how to solve this task": der Lernweg legt sich darüber, die Aufgabe bleibt eingehängt (nur verborgen). */
  const [teaching, setTeaching] = useState(false);
  const teach = () => {
    /* step by step is help: noted for the level of this try, once */
    if ((!isDone || repeat) && ctx.workshop !== true && !hasNote(ctx.position, id, since, 'help')) { const now = Date.now(); ctx.write(positionNote(ctx.whole, ctx.position, [tryEvent(id, now, 'help')], now, ws.ref)); }
    setTeaching(true);
  };
  const lastWrong = useMemo(() => [...logAll.values()].sort((a, b) => b.at - a.at)[0]?.last === 'wrong', [logAll]);
  /* 2026-12-23 (WORKSHEET F1) — a lab task stands on the worksheet's one bench (`WorksheetBench.tsx`); this shell runs worksheets without one */
  const withTeach = (body: ReactElement) => (!teaching ? body : (
    <>
      <TeachPath ctx={ctx} task={w} onClose={() => setTeaching(false)} />
      <div hidden data-wsp-teach-kept={id}>{body}</div>
    </>
  ));

  const lock = isDone || ctx.ignoreLocks ? undefined : avail.get(id);
  if (lock !== undefined && lock.state === 'locked') return withTeach(<LockedTask ctx={ctx} task={task} avail={lock} onTeach={teach} />);

  return withTeach(
    <article className={`ws-task ws-purpose-${task.phase?.purpose ?? 'core'}`} data-worksheet-task-run={id} data-worksheet-how={how ?? 'choose'} data-wsp-summary={showSummary || undefined}>
      <header className="ws-task-head">
        {task.phase !== null && <span className="ws-chip">{task.phase.name} · {t(`cogitaWorksheet.purpose.${task.phase.purpose}`)}</span>}
        <h3>{taskName(t, ctx.whole, id)}</h3>
      </header>
      {w.image !== undefined && <PictureView picture={w.image} className="wsp-task-image" />}
      {w.text !== '' && <div className="ws-task-text"><WsMarkup text={withFindings(w.text, ctx.whole, ctx.state, '…')} ws={ws} avail={resAvail} /></div>}
      {ws.extended ? <OrientBlock plan={ctx.whole} state={ctx.state} task={id} /> : <Inputs ctx={ctx} task={id} />}
      {!ws.extended && <SharedData data={ws.data} />}
      {uses.length > 0 && (
        <section className="wsp-uses" data-wsp-uses={uses.length}>
          <h4>{t('cogitaWorkspace.run.uses')}</h4>
          {uses.map((r) => <ResourceCard key={r.id} resource={r} avail={ctx.ignoreLocks ? undefined : resAvail.get(r.id)} plan={ctx.whole} done={ctx.state.done} onOpen={ctx.openTask} />)}
        </section>
      )}
      {methods.length > 0 && (
        <p className="wsp-methods-line" data-wsp-task-methods={methods.length}>
          <span className="cg-muted">{t('cogitaWorkspace.run.methods')}</span>
          {methods.map((m) => <button key={m.id} type="button" className="wsp-chip is-method" onClick={() => ctx.openTab('metody')} data-wsp-method-link={m.id}>{m.name}</button>)}
        </p>
      )}
      {!showSummary && !lastWrong && <TeachButton ctx={ctx} task={w} onOpen={teach} />}
      {w.hints.length > 0 && !showSummary && (
        <div className="ws-hints" data-worksheet-hints={hints}>
          {w.hints.slice(0, hints).map((h, i) => <p key={i} className="ws-hint"><strong>{t('cogitaWorksheet.run.hintN', { n: i + 1 })}</strong> <WsMarkup text={withFindings(h, ctx.whole, ctx.state, '…')} ws={ws} avail={resAvail} inline /></p>)}
          {hints < w.hints.length && <button type="button" className="wk-link-btn" onClick={showHint} data-worksheet-hint="">{t('cogitaWorksheet.run.showHint', { n: hints + 1, count: w.hints.length })}</button>}
        </div>
      )}
      {how === null && !showSummary && (
        <div className="ws-how" role="group" aria-label={t('cogitaWorksheet.run.howTitle')}>
          <p>{t('cogitaWorksheet.run.howTitle')}</p>
          <button type="button" className="wk-btn ws-wide" onClick={() => setHow('steps')} data-worksheet-how-steps="">{t('cogitaWorksheet.run.howSteps')}</button>
          <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => setHow('self')} data-worksheet-how-self="">{t('cogitaWorksheet.run.howSelf')}</button>
        </div>
      )}
      {how !== null && !showSummary && (
        <RunEntries ctx={ctx} task={task} items={items} view={view} log={log} logAll={logAll} since={since} hints={hints} round={run.round} held={run.held}
          self={how === 'self'} onHold={run.hold} onRelease={run.release} />
      )}
      {how !== null && !showSummary && lastWrong && <TeachButton ctx={ctx} task={w} onOpen={teach} hint="wrong" />}
      {how !== null && !showSummary && view.complete && run.held === null && view.asked === 0 && (
        <div className="ws-actions">
          {!isDone
            ? <button type="button" className="wk-btn ws-wide" onClick={() => ctx.write(positionDone(ctx.whole, ctx.position, id, Date.now(), ws.ref))} data-wsp-read-done="">{t('cogitaWorkspace.run.readDone')}</button>
            : <p className="ws-finished" role="status">{t('cogitaWorkspace.list.done')}</p>}
          {isDone && nextAct !== null && <button type="button" className="wk-btn ws-wide" onClick={nextAct.go} data-worksheet-next-task="">{nextAct.label}</button>}
          <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={ctx.toList} data-worksheet-back="">{t('cogitaWorksheet.run.toSheet')}</button>
        </div>
      )}
      {showSummary && <TaskSummary ctx={ctx} task={task} items={items} log={log} self={how === 'self'} next={nextAct} onAgain={again} standing={taskStanding(ctx.position, levelTask, isDone)} since={repeat ? since : 0} />}
    </article>
  );
}

/** 2026-12-26 — die Stufe der Aufgabe in Worten; nach einer Wiederholung, was sie ergab; und ab wann eine Wiederholung zählt. */
function TryLevel({ standing, round, again }: { standing: TaskStanding; round: { readonly level: TaskLevel; readonly counted: boolean } | null; again: boolean }) {
  const t = useT();
  if (standing.level === 0) return null;
  return (
    <div className="wsp-try" data-wsp-level={standing.level} data-wsp-round={round?.level}>
      {round !== null && <p>{t('bench.again.thisTime')} <LevelMark level={round.level} label={levelWord(round.level, t)} shown />{!round.counted && <span className="cg-muted"> {t('bench.again.practised')}</span>}</p>}
      <p>{t('bench.again.reached')} <LevelMark level={standing.level} label={levelWord(standing.level, t)} shown /></p>
      {again && <p className="cg-muted">{againSays(standing, Date.now(), t)}</p>}
    </div>
  );
}

/** Nach der Aufgabe: jede Frage mit ihrem Ergebnis und dem richtigen Wert, wo der Fehler begann, was ins Heft geht, die Musterlösung. */
function TaskSummary({ ctx, task, items, log, self, next, onAgain, standing, since }: {
  ctx: RunCtx; task: WsTaskPlan; items: readonly PlannedItem[]; log: ReadonlyMap<string, ItemLog>; self: boolean; next: { label: string; go: () => void } | null; onAgain: () => void;
  /** Where the task stands, and when the round just finished began (0: its first, or looked at again). */
  standing: TaskStanding; since: number;
}) {
  const t = useT();
  const all = askedItems(task);
  /* Selbstkontrolle: alle Werte zum Vergleich (auch die, die nicht gefragt wurden). */
  const shown = self ? all : all.filter((c) => items.includes(c));
  const verdict = runVerdict(shown, log);
  const fail = self ? null : firstWrong(shown, log);
  const failItem = fail === null ? undefined : shown.find((c) => c.key === fail);
  const [compared, setCompared] = useState<'same' | 'differs' | null>(null);
  const findings = ctx.whole.ws.findings.filter((f) => f.task === task.id);
  const conclusions = task.items.filter((c): c is Extract<ContentItem, { kind: 'text' }> => c.kind === 'text' && c.role === 'conclusion');
  const solution = task.task?.solution;
  return (
    <section className="ws-summary" data-worksheet-summary={verdict} data-worksheet-first-fail={fail ?? undefined}>
      {verdict !== 'open' && <p className={`ws-verdict is-${verdict}`} role="status">{t(`cogitaWorksheet.run.verdict.${verdict}`)}</p>}
      <TryLevel standing={standing} round={since === 0 ? null : againResult(ctx.position, { task: task.id, since })} again={all.length > 0} />
      <CriteriaResults result={evaluateCriteria(ctx.whole, ctx.state, task.id)} ws={ctx.whole.ws} />
      {failItem !== undefined && <p className="ws-fail" data-worksheet-fail-stage={failItem.role === 'question' ? 'step' : failItem.role}>{t('cogitaWorksheet.run.failedAt', { step: itemName(failItem, all, t) })}</p>}
      {shown.length > 0 && <h4>{self ? t('cogitaWorksheet.run.compareTitle') : t('cogitaWorksheet.run.values')}</h4>}
      {shown.length > 0 && (
        <ul className="ws-values">
          {shown.map((c) => {
            const l = log.get(c.key);
            return (
              <li key={c.key} className={l === undefined ? '' : l.last === 'wrong' ? 'is-wrong' : 'is-right'}>
                <span className="ws-value-label">{itemName(c, all, t)}</span>
                <span className="ws-value"><TexText text={answerText(c.card)} /></span>
                {l !== undefined && <span className="ws-value-mark" aria-label={l.last === 'wrong' ? t('cogitaWorksheet.run.wrong') : t('cogitaWorksheet.run.right')}>{l.last === 'wrong' ? '✗' : '✓'}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {conclusions.length > 0 && !self && conclusions.map((c) => (
        <div key={c.key} className="wsp-conclusion" data-wsp-conclusion=""><strong>{t('cogitaWorkspace.run.conclusion')}</strong><WsMarkup text={withFindings(c.text, ctx.whole, ctx.state, '…')} ws={ctx.whole.ws} /></div>
      ))}
      {findings.length > 0 && (
        <section className="wsp-to-notebook" data-wsp-to-notebook={findings.length}>
          <h4>{t('cogitaWorkspace.run.toNotebook')}</h4>
          <ul>
            {findings.map((f) => {
              const v = verifiedValue(ctx.whole, ctx.state, f.id);
              /* L3 — mit Aussage: der Satz, wie er im Notizbuch steht (die eigene Antwort klein darunter). */
              const note = v === null ? null : noteText(ctx.whole, ctx.state, f.id);
              return (
                <li key={f.id} data-wsp-verified={f.id}>
                  {note !== null && note.statement
                    ? <span className="wsp-note-text is-statement" data-wsp-statement=""><WsMarkup text={note.text} ws={ctx.whole.ws} /></span>
                    : <><span>{f.name}</span>{v === null ? <span className="cg-muted">{t('cogitaWorkspace.notebook.pending')}</span> : <ValueText value={v.value} />}</>}
                </li>
              );
            })}
          </ul>
          <button type="button" className="wk-link-btn" onClick={() => ctx.openTab('notatnik')} data-wsp-to-notebook-open="">{t('cogitaWorkspace.run.openNotebook')}</button>
        </section>
      )}
      {solution !== undefined && (
        <details className="ws-solution" open={self || verdict === 'partly' || verdict === 'wrong'} data-worksheet-solution="">
          <summary>{t('cogitaWorksheet.run.solution')}</summary>
          <WsMarkup text={withFindings(solution, ctx.whole, ctx.state, '…')} ws={ctx.whole.ws} />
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
        <button type="button" className={next === null ? 'wk-btn ws-wide' : 'wk-btn wk-btn-line ws-wide'} onClick={ctx.toList} data-worksheet-back="">{t('cogitaWorksheet.run.toSheet')}</button>
        {all.length > 0 && <button type="button" className="wk-link-btn" onClick={onAgain} data-wsp-again="">{t('cogitaWorksheet.run.again')}</button>}
      </div>
    </section>
  );
}

