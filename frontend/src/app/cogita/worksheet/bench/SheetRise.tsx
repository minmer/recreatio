/**
 * 2026-12-23 (WORKSHEET F5, F6, S5, S12, S14, R3; WORKBENCH-ORDER.md §5, §9) — WHAT RISES FROM THE TASK LINE of a worksheet's bench,
 * one at a time, the object visible above it (`Workbench`'s `rise`). The six tabs of the old shell live here, each in its place:
 *
 * <code>
 *   intro      the brief (once, at the first opening) and what is recommended before (`requires`, a link the learner may ignore)
 *   questions  the task's questions, one at a time (`ContextQuestion`: counted as everywhere, help after a mistake)
 *   write      what the task asks to write (into the notebook)
 *   read       a task to read: its texts, then "read"
 *   said       what the last Check found (what is right first, then the one thing to look at); after several Checks without
 *              progress the first step of help is offered quietly
 *   done       a task was just finished: the sign, and what can be done now (`DoneRise.tsx`)
 *   help       the steps of help (§9.4): the place, a search, a hint (also as a way to the tower and back), show me
 *   resource / method / notebook / result     the shelf's materials, methods, the notebook (with the calculator) and the deliverable
 * </code>
 */

import { useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Card } from '../../cardBasics';
import { CalcValue, useCalcDrop } from '../../calc/calcHost';
import type { ContextAnswer } from '../../layers/ContextQuestion';
import { ContextQuestion } from '../../layers/ContextQuestion';
import { contextVia } from '../../layers/layers';
import { useCtx } from '../../ui';
import type { WsTaskPlan } from '../../workspace/workspacePlan';
import { withFindings } from '../../workspace/workspaceState';
import { resourceAvailability } from '../../workspace/workspaceGraph';
import type { CheckMessage } from '../../../pages/motion/bench/verdict';
import { BriefView } from '../run/BriefView';
import { DeliverableView } from '../run/DeliverableView';
import { WsMarkup } from '../run/LabBits';
import { MethodCard } from '../run/MethodsTab';
import { Notebook } from '../run/Notebook';
import { ResourceCard } from '../run/ResourcesTab';
import { TeachPath } from '../run/TeachPath';
import type { RunCtx } from '../run/TaskRun';
import { itemLog, type ItemLog } from '../run/taskRunModel';
import type { HelpStep } from './benchSheet';
import { taskQuestions } from './benchSheet';
import { DoneRise, type DoneNext } from './DoneRise';
import { RiseFrame } from './RiseFrame';
import { numbersIn } from './sheetCheck';
import { TaskContentTexts } from './TaskTexts';

export type Rise =
  | { readonly kind: 'intro' }
  | { readonly kind: 'questions' }
  | { readonly kind: 'write' }
  | { readonly kind: 'read' }
  | { readonly kind: 'said' }
  | { readonly kind: 'done' }
  | { readonly kind: 'help' }
  | { readonly kind: 'teach' }
  | { readonly kind: 'resource'; readonly id: string }
  | { readonly kind: 'method'; readonly id: string }
  | { readonly kind: 'notebook' }
  | { readonly kind: 'result' };

type QuestionItem = ReturnType<typeof taskQuestions>['asked'][number];

/** The question asked now: the first never answered, then (where right answers are needed) one answered wrong; `null`: all through. */
export function nextQuestion(p: WsTaskPlan, log: ReadonlyMap<string, ItemLog>): QuestionItem | null {
  const asked = taskQuestions(p).asked;
  const fresh = asked.find((c) => !log.has(c.key));
  if (fresh !== undefined) return fresh;
  const pass = p.task?.pass;
  const right = asked.filter((c) => (log.get(c.key)?.best ?? 'wrong') !== 'wrong').length;
  if (pass !== undefined && right >= Math.min(Math.max(1, pass), asked.length)) return null;
  if (pass === undefined && p.complete !== 'correct') return null;
  return asked.find((c) => log.get(c.key)?.last === 'wrong') ?? null;
}

/** F6 — THE QUESTIONS OF A TASK, one at a time; the answer goes into the learner's place at once (`onAnswer`). */
function QuestionsRise({ ctx, task, after, onAnswer, onClose }: { readonly ctx: RunCtx; readonly task: WsTaskPlan; /** The task is done: what stands here after its last answer. */ readonly after: DoneNext | null; readonly onAnswer: (item: QuestionItem, answer: ContextAnswer) => void; readonly onClose: () => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [held, setHeld] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const asked = taskQuestions(task).asked;
  const log = itemLog(ctx.position, task.id);
  const now = held === null ? nextQuestion(task, log) : asked.find((c) => c.key === held) ?? null;
  const n = now === null ? asked.length : asked.indexOf(now) + 1;
  const via = contextVia('worksheet', ctx.whole.ws.id);
  /* answered just now (never on opening a finished task's questions again) */
  if (now === null && round > 0 && after !== null) return <DoneRise next={after} onClose={onClose} />;
  return (
    <RiseFrame title={t('cogitaWorksheet.bench.questions', { n, count: asked.length })} onClose={onClose} what="questions"
      head={asked.length > 1 && (
        <ol className={`ws-dots ws-purpose-${task.phase?.purpose ?? 'core'}`} aria-hidden="true">
          {asked.map((c) => { const l = log.get(c.key); return <li key={c.key} className={l === undefined ? (c === now ? 'is-now' : '') : l.last === 'wrong' ? 'is-wrong' : 'is-right'} />; })}
        </ol>
      )}>
      {now === null || now.card == null
        ? <p className="ws-finished" role="status" data-wsb-questions-done="">{t('cogitaWorksheet.bench.questionsDone')}</p>
        : (
          <>
          {/* SCREEN-ORDER §10.5 — what the task's content explains stands with its question */}
          <TaskContentTexts ctx={ctx} task={task} />
          <ContextQuestion key={`${now.key}:${round}`} lib={lib} learner={ctx.learner} card={now.card as Card} via={via} record={ctx.mode === 'learn'}
            nextLabel={t('cogitaWorksheet.bench.nextQuestion')}
            onAnswered={(a) => { if (held !== now.key) { onAnswer(now, a); setHeld(now.key); } }}
            onDone={() => { setHeld(null); setRound((x) => x + 1); }} />
          </>
        )}
    </RiseFrame>
  );
}

/** What the task asks to write: kept as a draft while one writes, handed in with Save. */
function WriteRise({ text, was, done, onSave, onClose }: { readonly text: string; /** 2026-12-26 — written again: what stood there before ('' : nothing). */ readonly was: string; readonly done: boolean; readonly onSave: (text: string) => void; readonly onClose: () => void }) {
  const t = useT();
  const [value, setValue] = useState(text);
  return (
    <RiseFrame title={t('cogitaWorksheet.bench.write')} onClose={onClose} what="write"
      foot={<button type="button" className="wk-btn" disabled={value.trim() === ''} onClick={() => onSave(value)} data-wsb-write-save="">{done ? t('cogitaWorksheet.bench.saveAgain') : t('cogitaWorksheet.bench.save')}</button>}>
      <label className="wsb-field">
        <span className="cg-muted">{t('cogitaWorksheet.bench.writeSays')}</span>
        <textarea className="wk-input wsb-write" rows={4} value={value} onChange={(e) => setValue(e.target.value)} data-wsb-write="" />
      </label>
      {was !== '' && <details data-wsb-write-was=""><summary>{t('bench.again.before')}</summary><p>{was}</p></details>}
    </RiseFrame>
  );
}

/** A task to read: its texts (with the checked values), then "read". */
function ReadRise({ ctx, task, done, onRead, onClose }: { readonly ctx: RunCtx; readonly task: WsTaskPlan; readonly done: boolean; readonly onRead: () => void; readonly onClose: () => void }) {
  const t = useT();
  const ws = ctx.whole.ws;
  const avail = resourceAvailability(ws, ctx.state.done);
  const texts = task.items.filter((c): c is Extract<typeof c, { kind: 'text' }> => c.kind === 'text' && c.text !== '');
  return (
    <RiseFrame title={t('cogitaWorksheet.bench.read')} onClose={onClose} what="read"
      foot={done ? <p className="ws-finished" role="status">{t('cogitaWorksheet.bench.done')}</p>
        : <button type="button" className="wk-btn" onClick={onRead} data-wsb-read-done="">{t('cogitaWorksheet.bench.readDone')}</button>}>
      {texts.map((c) => <div key={c.key} className="wsp-text"><WsMarkup text={withFindings(c.text, ctx.whole, ctx.state, '…')} ws={ws} avail={avail} /></div>)}
    </RiseFrame>
  );
}

/** One question answered with the hands, as the last Check found it. */
export interface CardSaid { readonly id: string; readonly label: string; readonly right: boolean }

/** WHAT THE LAST CHECK FOUND: what is right first, then the one thing to look at; done: the way on. */
function SaidRise({ message, cards, done, stuck, next, onPlace, onClose }: {
  readonly message: CheckMessage | null; readonly cards: readonly CardSaid[]; readonly done: boolean; readonly stuck: boolean;
  readonly next: (() => void) | null; readonly onPlace: (() => void) | null; readonly onClose: () => void;
}) {
  const t = useT();
  const place = !done && stuck && onPlace !== null;
  const go = done && next !== null;
  return (
    <RiseFrame title={done ? t('cogitaWorksheet.bench.doneTitle') : t('cogitaWorksheet.bench.checked')} onClose={onClose} what="said"
      foot={(place || go) && (
        <>
          {place && <button type="button" className="wk-link-btn" onClick={onPlace} data-wsb-offer-place="">{t('cogitaWorksheet.bench.offerPlace')}</button>}
          {go && <button type="button" className="wk-btn" onClick={next} data-wsb-next="">{t('cogitaWorksheet.bench.nextTask')}</button>}
        </>
      )}>
      <div className="wsb-said" role="status" data-wsb-said={done ? 'done' : 'open'}>
        {message !== null && message.rightText !== '' && <p className="wsb-said-right">{message.rightText}</p>}
        {message !== null && message.main !== '' && <p className="wsb-said-main">{message.main}</p>}
        {message !== null && message.detail !== '' && <p>{message.detail}</p>}
        {message !== null && message.aside !== '' && <p className="cg-muted">{message.aside}</p>}
        {cards.length > 0 && (
          <ul className="wsb-said-cards">
            {cards.map((c) => (
              <li key={c.id} className={c.right ? 'is-right' : 'is-wrong'} data-wsb-card={c.id} data-wsb-card-right={c.right || undefined}>
                <Icon name={c.right ? 'check' : 'x'} label={c.right ? t('cogitaWorksheet.bench.right') : t('cogitaWorksheet.bench.notYet')} /><span>{c.label}</span>
              </li>
            ))}
          </ul>
        )}
        {done && <p className="ws-finished">{t('cogitaWorksheet.bench.done')}</p>}
      </div>
    </RiseFrame>
  );
}

/** A way of help that leads elsewhere and back (a tower), or opens something here (a method, the way to learn it). */
export interface HelpWay { readonly id: string; readonly label: string; readonly go: () => void }

/** THE STEPS OF HELP (§9.4): the learner decides about each; whatever is asked for here is help (the task's level: `taskLevels.ts`). */
function HelpRise({ steps, hints, shown, canHint, ways, solution, onStep, onHint, onClose }: {
  readonly steps: readonly HelpStep[]; readonly hints: readonly string[]; readonly shown: number; readonly canHint: boolean;
  readonly ways: readonly HelpWay[]; readonly solution: ReactNode | null;
  readonly onStep: (step: HelpStep) => void; readonly onHint: () => void; readonly onClose: () => void;
}) {
  const t = useT();
  return (
    <RiseFrame title={t('cogitaWorksheet.bench.help')} onClose={onClose} what="help">
      <ol className="wsb-help" data-wsb-help={steps.join(',')}>
        {steps.map((s, i) => (
          <li key={s} className="wsb-help-step" data-wsb-help-step={s}>
            <span className="wsb-help-n" aria-hidden="true">{i + 1}</span>
            <div className="wsb-help-main">
              {s !== 'hint' && <button type="button" className="wk-btn wk-btn-line" onClick={() => onStep(s)} data-wsb-step={s}>{t(`cogitaWorksheet.bench.step.${s}`)}</button>}
              {s === 'show' && <p className="cg-muted">{t('cogitaWorksheet.bench.showSays')}</p>}
              {s === 'show' && solution}
              {s === 'hint' && (
                <>
                  <p className="wsb-help-label">{t('cogitaWorksheet.bench.step.hint')}</p>
                  {hints.slice(0, shown).map((h, j) => <p key={j} className="ws-hint" data-wsb-hint={j + 1}><WsMarkup text={h} inline /></p>)}
                  {canHint && <button type="button" className="wk-link-btn" onClick={onHint} data-wsb-hint-more="">{t('cogitaWorksheet.bench.moreHint', { n: shown + 1, count: hints.length })}</button>}
                  {ways.map((w) => <button key={w.id} type="button" className="wk-link-btn" onClick={w.go} data-wsb-way={w.id}>{w.label}</button>)}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </RiseFrame>
  );
}

/** The learner's own notes with the numbers in them as values the calculator takes; a result dropped here is noted. */
function OwnNotes({ notes, onNote }: { readonly notes: readonly string[]; readonly onNote: (text: string) => void }) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const drop = useRef<HTMLDivElement | null>(null);
  const dropProps = useCalcDrop(drop, (value, text) => onNote(text === '' ? String(value) : text));
  return (
    <section className="wsb-notes" data-wsb-notes={notes.length}>
      <h4>{t('cogitaWorksheet.bench.ownNotes')}</h4>
      {notes.length === 0 && <p className="cg-muted">{t('cogitaWorksheet.bench.noNotes')}</p>}
      <ul>
        {notes.map((n, i) => (
          <li key={i} data-wsb-note={i}>
            {numbersIn(n).map((p, j) => (p.value === null ? <span key={j}>{p.text}</span> : <CalcValue key={j} value={p.value}>{p.text}</CalcValue>))}
          </li>
        ))}
      </ul>
      <div ref={drop} className="wsb-note-add" {...dropProps}>
        <input className="wk-input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('cogitaWorksheet.bench.notePlaceholder')} aria-label={t('cogitaWorksheet.bench.noteAdd')} data-wsb-note-input="" />
        <button type="button" className="wk-btn wk-btn-line" disabled={draft.trim() === ''} onClick={() => { onNote(draft); setDraft(''); }} data-wsb-note-save="">{t('cogitaWorksheet.bench.noteAdd')}</button>
      </div>
    </section>
  );
}

export interface SheetRiseProps {
  readonly rise: Rise;
  readonly ctx: RunCtx;
  readonly task: WsTaskPlan | null;
  readonly onClose: () => void;
  /* questions, writing, reading */
  readonly onAnswer: (item: QuestionItem, answer: ContextAnswer) => void;
  readonly written: string;
  readonly was: string;
  readonly onWrite: (text: string) => void;
  readonly onRead: () => void;
  /** The task shown is done: its sign and what comes now (`null`: it is not done). */
  readonly after: DoneNext | null;
  /* the last Check */
  readonly message: CheckMessage | null;
  readonly cards: readonly CardSaid[];
  readonly stuck: boolean;
  readonly next: (() => void) | null;
  /* help */
  readonly steps: readonly HelpStep[];
  readonly hintsShown: number;
  readonly ways: readonly HelpWay[];
  readonly solution: ReactNode | null;
  readonly onStep: (step: HelpStep) => void;
  readonly onHint: () => void;
  /* the shelf */
  readonly notes: readonly string[];
  readonly onNote: (text: string) => void;
  readonly requires: readonly { readonly ref: string; readonly name: string; readonly go: (() => void) | null }[];
  readonly leave: (() => void) | null;
}

/** THE PANEL THAT RISES, as `rise` says. */
export function SheetRise(p: SheetRiseProps) {
  const t = useT();
  const { ctx, task, rise, onClose } = p;
  const ws = ctx.whole.ws;
  const done = task !== null && ctx.state.done.has(task.id);
  switch (rise.kind) {
    case 'intro':
      return (
        <RiseFrame title={ws.name} onClose={onClose} what="intro"
          foot={<button type="button" className="wk-btn" onClick={onClose} data-wsb-start="">{t('cogitaWorksheet.bench.start')}</button>}>
          <BriefView ws={ws} />
          {p.requires.length > 0 && (
            <section className="wsb-requires" data-wsb-requires={p.requires.length}>
              <p>{t('cogitaWorksheet.bench.requires')}</p>
              <ul>{p.requires.map((r) => <li key={r.ref}>{r.go === null ? r.name : <button type="button" className="wk-link-btn" onClick={r.go} data-wsb-require={r.ref}>{r.name}</button>}</li>)}</ul>
              <p className="cg-muted">{t('cogitaWorksheet.bench.requiresSays')}</p>
            </section>
          )}
        </RiseFrame>
      );
    case 'questions':
      return task === null ? null : <QuestionsRise key={task.id} ctx={ctx} task={task} after={p.after} onAnswer={p.onAnswer} onClose={onClose} />;
    case 'write':
      return <WriteRise key={task?.id ?? ''} text={p.written} was={p.was} done={p.written !== ''} onSave={p.onWrite} onClose={onClose} />;
    case 'read':
      return task === null ? null : <ReadRise ctx={ctx} task={task} done={done} onRead={p.onRead} onClose={onClose} />;
    case 'done':
      return p.after === null ? null : <DoneRise key={task?.id ?? ''} next={p.after} onClose={onClose} />;
    case 'said':
      return <SaidRise message={p.message} cards={p.cards} done={done} stuck={p.stuck} next={p.next} onPlace={p.steps.includes('place') ? () => p.onStep('place') : null} onClose={onClose} />;
    case 'help': {
      const w = task?.task;
      const hints = w?.hints ?? [];
      return (
        <HelpRise steps={p.steps} hints={hints.map((h) => withFindings(h, ctx.whole, ctx.state, '…'))} shown={p.hintsShown} canHint={p.hintsShown < hints.length}
          ways={p.ways} solution={p.solution} onStep={p.onStep} onHint={p.onHint} onClose={onClose} />
      );
    }
    case 'teach':
      return task?.task == null ? null : (
        <RiseFrame title={t('cogitaWorksheet.bench.teach')} onClose={onClose} what="teach"><TeachPath ctx={ctx} task={task.task} onClose={onClose} /></RiseFrame>
      );
    case 'resource': {
      const r = ws.resources.find((x) => x.id === rise.id);
      return r === undefined ? null : (
        <RiseFrame title={r.name} onClose={onClose} what="resource">
          <ResourceCard resource={r} avail={ctx.ignoreLocks ? undefined : resourceAvailability(ws, ctx.state.done).get(r.id)} plan={ctx.whole} done={ctx.state.done} open onOpen={ctx.openTask} />
        </RiseFrame>
      );
    }
    case 'method': {
      const m = ws.methods.find((x) => x.id === rise.id);
      return m === undefined ? null : (
        <RiseFrame title={m.name} onClose={onClose} what="method">
          <MethodCard method={m} plan={ctx.whole} cards={ctx.cards} learner={ctx.mode === 'learn' ? ctx.learner : null} onOpenTask={ctx.openTask} />
        </RiseFrame>
      );
    }
    case 'notebook':
      return (
        <RiseFrame title={t('cogitaWorksheet.bench.notebook')} onClose={onClose} what="notebook">
          {ws.findings.length > 0 && <Notebook plan={ctx.whole} state={ctx.state} onOpenTask={ctx.openTask} />}
          <OwnNotes notes={p.notes} onNote={p.onNote} />
        </RiseFrame>
      );
    case 'result':
      return (
        <RiseFrame title={t('cogitaWorksheet.bench.result')} onClose={onClose} what="result"
          foot={p.leave !== null && <button type="button" className="wk-btn wk-btn-line" onClick={p.leave} data-wsb-leave="">{t('cogitaWorksheet.bench.leave')}</button>}>
          <DeliverableView ctx={ctx} />
        </RiseFrame>
      );
  }
}
