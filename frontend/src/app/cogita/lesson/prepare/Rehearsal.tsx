/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — GOING THROUGH A LESSON BEFOREHAND, alone: the same desk as in class (`../desk/`), with
 * the same two pictures — the big screen and a pupil's device — and the notes. The questions can be tried as a pupil; nothing counts, and
 * nothing leaves this tab (`useRehearsal.ts`).
 *
 * <code>
 *   the two pictures   both sides of the step, small; a tap makes one large
 *   try it             at a question: the pupil's device itself, to answer; "Show the result" closes the vote as in class
 *   the notes          to read; whoever writes in the base can change them here
 *   this step          leave it out · begin the story here — both go into the preparation
 *   all steps          a tap goes there
 *   at the thumb       Back · Next
 * </code>
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { InFullFrame } from '../../../ui/FullFrame';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { StagePlace } from '../../../ui/stage/usePlace';
import { TexText } from '../../../ui/tex/Tex';
import { stepKeyOf } from '../../hostSync';
import type { CogitaLibrary } from '../../store';
import { CogitaContext, useBusy, useCtx } from '../../ui';
import { DeskNotes } from '../desk/DeskNotes';
import { DeskPictures } from '../desk/DeskPictures';
import { DeskSteps } from '../desk/DeskSteps';
import { useDeskRows } from '../desk/LessonDesk';
import { LessonPlay } from '../LessonHost';
import { isFlowPart, type LessonConfig } from '../lessonTally';
import { NotesForm } from '../NotesEditor';
import { classLessonConfig } from '../startClassLesson';
import { notesOfLesson, readTeacherNotes } from '../teacherNotes';
import { useLessonEngine, type StepTarget } from '../useLessonEngine';
import { saveNote, storedNote, withNote } from './notesSave';
import { beginsAt, lessonOf, type Prep } from './prepModel';
import { useRehearsal } from './useRehearsal';
import './prepare.css';

export interface RehearsalProps {
  readonly prep: Prep;
  /** With a code, without a class: the pupils' devices show what the big screen shows. */
  readonly own: boolean;
  /** Straight to this step. */
  readonly from: StepTarget | null;
  readonly onSkip: (key: string, out: boolean) => void;
  /** `null`: the story begins at its beginning. */
  readonly onBegin: (flow: string, step: string | null) => void;
  readonly onLeave: () => void;
}

export function Rehearsal(props: RehearsalProps) {
  const t = useT();
  return (
    <StagePlace spec={{ kind: 'lesson', name: props.prep.title, address: typeof window === 'undefined' ? '' : window.location.hash, inside: null, look: 'fill', cls: 'cg-desk-place', onLeave: props.onLeave }}>
      <Still><RehearsalIn {...props} label={t('cogitaLessons.go.title')} /></Still>
    </StagePlace>
  );
}

/** The base stands still while one goes through: a note written here is saved at once, but the player does not begin anew because of it. */
function Still({ children }: { children: ReactNode }) {
  const ctx = useCtx();
  const [lib] = useState<CogitaLibrary>(() => Object.create(ctx.lib, { revision: { value: ctx.lib.revision } }) as CogitaLibrary);
  const value = useMemo(() => ({ ...ctx, lib }), [ctx, lib]);
  return <CogitaContext.Provider value={value}>{children}</CogitaContext.Provider>;
}

function RehearsalIn({ prep, own, from, onSkip, onBegin, onLeave, label }: RehearsalProps & { readonly label: string }) {
  const t = useT();
  const { lib, writes } = useCtx();
  /* What is prepared, as the class would get it — with a hand on every step: no clock, nothing goes on by itself. */
  const [config] = useState<LessonConfig>(() => {
    const { together: _t, ...lesson } = lessonOf(prep);
    const made = classLessonConfig(lesson, { areaId: prep.areaId }, lib.libraryId);
    if (!own) return made;
    const { follow: _f, classArea: _c, library: _l, ...alone } = made;
    return alone;
  });
  const { session, opened, slots, sent, send, answer } = useRehearsal(config, prep.areaId, lib.libraryId);
  const engine = useLessonEngine({ session, opened, send, quiet: true });
  const { content, stepNow, latestStep, open, atStep, busy } = engine;
  const { rows, aside, notesAt } = useDeskRows(content, engine.config, opened, engine.partName);
  const { busy: saving, failed, run } = useBusy();

  const at = latestStep !== null && (latestStep.kind === 'end' || latestStep.step !== '') ? latestStep : stepNow;
  const ended = at !== null && at.kind === 'end';
  const atKey = at === null || at.kind === 'end' ? null : stepKeyOf(at);
  const flow = at?.flow ?? '';
  const step = at !== null && at.kind !== 'end' && 'step' in at ? at.step ?? '' : '';
  const row = rows.find((r) => r.row === 'step' && r.key === atKey);

  /* Straight to a step, once the class (nobody) stands at the first one. */
  const aim = useRef(from);
  const arrived = engine.synced && latestStep !== null && latestStep.flow !== '';
  useEffect(() => {
    if (!arrived || aim.current === null) return;
    const to = aim.current;
    aim.current = null;
    engine.goTo(to);
  }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => { if (page.current !== null) page.current.scrollTop = 0; }, [atKey, ended]);

  /* -- The notes: read, and written by whoever writes in the base -------------------------------------------------------------- */
  const [edits, setEdits] = useState<ReadonlyMap<string, unknown>>(new Map());
  const [draft, setDraft] = useState<{ readonly flow: string; readonly step: string; readonly value: unknown } | null>(null);
  const doc = lib.docs('flow').find((d) => d.id === flow);
  const rawOf = (of: string): unknown => { const key = `${flow}:${of}`; return edits.has(key) ? edits.get(key) : doc === undefined ? undefined : storedNote(doc.data, of); };
  const mayWrite = (of: string): boolean => writes && doc !== undefined && withNote(doc.data, of, undefined) !== null;
  const notes = edits.has(`${flow}:${step}`) ? readTeacherNotes(edits.get(`${flow}:${step}`)) : notesAt(flow, step);
  const whole = edits.has(`${flow}:`) ? readTeacherNotes(edits.get(`${flow}:`)) : notesOfLesson(doc?.data);
  const keepNote = (d: { readonly flow: string; readonly step: string; readonly value: unknown }) => {
    setDraft(null);
    if (JSON.stringify(d.value ?? null) === JSON.stringify(rawOf(d.step) ?? null)) return;
    setEdits((m) => new Map(m).set(`${d.flow}:${d.step}`, d.value));
    void run(() => saveNote(lib, d.flow, d.step, d.value));
  };
  /* Going to another step (or out) keeps what was being written. */
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const keepRef = useRef(keepNote);
  keepRef.current = keepNote;
  useEffect(() => () => { if (draftRef.current !== null) keepRef.current(draftRef.current); }, [atKey]);
  const writer = (of: string) => (draft !== null && draft.flow === flow && draft.step === of ? (
    <div className="cg-prep-notes" data-prep-notes-edit={of}>
      <NotesForm id={of} value={draft.value} writes onChange={(value) => setDraft({ flow, step: of, value })} />
      <button type="button" className="wk-btn wk-btn-line" onClick={() => keepNote(draft)} data-prep-notes-done="">{t('cogitaLessons.go.notesDone')}</button>
    </div>
  ) : mayWrite(of) && (
    <button type="button" className="wk-link-btn cg-prep-tap" onClick={() => setDraft({ flow, step: of, value: rawOf(of) })} data-prep-notes-write={of}>
      {readTeacherNotes(rawOf(of)) === null ? t('cogitaLessons.go.notesNew') : t('cogitaLessons.go.notesChange')}</button>
  ));

  if (engine.config === null) return <p className="wk-error">{t('cogitaLessons.ready.noFlow')}</p>;
  if (!engine.loaded) return <Loading label={t('cogitaLesson.host.loading')} />;

  const vote = atStep ? open : null;
  const ways = stepNow !== null && (stepNow.kind === 'choice' || stepNow.kind === 'chapters') ? stepNow.options : null;
  const last = stepNow !== null && stepNow.kind === 'end' && engine.partAt + 1 >= engine.config.parts.length;
  const left = atKey !== null && prep.skipped.includes(atKey);
  const begins = beginsAt(prep, flow);
  const canBegin = row !== undefined && row.row === 'step' && prep.parts.some((p) => isFlowPart(p) && p.flow === flow);

  return (
    <div className="cg-desk cg-prep-go" data-prep-go="" data-desk={session.sessionId} data-desk-at={atKey ?? (ended ? 'end' : '')} data-desk-synced={engine.synced ? '1' : '0'} aria-label={label}>
      <div ref={page} className="cg-desk-page" data-desk-page="">
        <div className="cg-desk-seen">
          <p className="cg-muted">{t('cogitaLessons.go.says')}</p>
          <DeskPictures session={session} opened={opened} slots={slots} title={prep.title} there={0} />
          {vote !== null && vote.kind === 'question' && (
            <section className="cg-desk-vote cg-prep-try" data-prep-try={vote.index} data-prep-tried={sent.has(vote.index) ? '1' : '0'} data-prep-closed={vote.closed ? '1' : '0'}>
              <p><strong>{t('cogitaLessons.go.try')}</strong> <span className="cg-muted">{t('cogitaLessons.go.nothingCounts')}</span></p>
              <div className="cg-prep-device"><LessonPlay sessionId={session.sessionId} opened={opened} slots={slots} learner={null} sent={sent} onVote={answer} /></div>
            </section>
          )}
          {ways !== null && (
            <section className="cg-desk-vote" data-desk-ways={ways.length}>
              <p><strong>{t('cogitaLessons.go.ways')}</strong></p>
              {ways.map((o) => (
                <button key={o.exit} type="button" className="cg-desk-choose" disabled={!o.open} data-desk-choose={o.exit} aria-label={t('cogitaDesk.desk.wayFor', { name: o.label })} onClick={() => engine.choose(o.exit)}>
                  <span className="cg-desk-name"><TexText text={o.label} /></span>
                </button>
              ))}
            </section>
          )}
          {(engine.failed ?? failed) !== null && <p className="wk-error" role="alert">{engine.failed ?? failed}</p>}
        </div>
        <div className="cg-desk-read">
          {ended ? <p className="cg-desk-over" data-desk-end="">{t('cogitaDesk.desk.over')}</p> : <>{draft !== null && draft.step === step && draft.flow === flow ? null : <DeskNotes key={atKey ?? ''} notes={notes} lib={lib} />}{writer(step)}</>}
          {row !== undefined && row.row === 'step' && (
            <div className="cg-prep-step" data-prep-step={row.key}>
              {row.canLeave && <button type="button" className="wk-btn wk-btn-line" aria-pressed={left} onClick={() => { engine.skip(row.key, !left); onSkip(row.key, !left); }} data-prep-leave="">
                <Icon name={left ? 'plus' : 'x'} />{left ? t('cogitaLessons.go.putBack') : t('cogitaLessons.go.leaveOut')}</button>}
              {canBegin && (begins === step
                ? <button type="button" className="wk-btn wk-btn-line" onClick={() => onBegin(flow, null)} data-prep-begin="off">{t('cogitaLessons.go.beginFirst')}</button>
                : <button type="button" className="wk-btn wk-btn-line" onClick={() => onBegin(flow, step)} data-prep-begin="on">{t('cogitaLessons.go.beginHere')}</button>)}
              {left && <p className="cg-muted" role="status">{t('cogitaLessons.go.isLeft')}</p>}
              {begins === step && <p className="cg-muted" role="status">{t('cogitaLessons.go.beginsHere')}</p>}
            </div>
          )}
          {(whole !== null || (draft !== null && draft.step === '') || mayWrite('')) && (
            <details className="cg-desk-whole" data-desk-whole=""><summary>{t('cogitaDesk.notes.whole')}</summary>
              {draft?.step === '' ? null : <DeskNotes notes={whole} lib={lib} quiet />}{step !== '' || ended ? writer('') : null}
            </details>
          )}
          <h3 className="cg-desk-h">{t('cogitaDesk.desk.steps')}</h3>
          <DeskSteps rows={rows} aside={aside} onGo={(s) => engine.goTo({ flow: s.flow, step: s.step })} onLeave={(key, out) => { engine.skip(key, out); onSkip(key, out); }} />
        </div>
      </div>
      <div className="cg-desk-nav" data-desk-nav="">
        {vote !== null && !vote.closed && vote.kind === 'question' && (
          <button type="button" className={`wk-btn cg-desk-close${sent.has(vote.index) ? '' : ' wk-btn-line'}`} disabled={busy} onClick={engine.close} data-desk-close="">{t('cogitaLessons.go.show')}</button>
        )}
        <div className="cg-desk-keys">
          <button type="button" className="wk-btn wk-btn-line" disabled={engine.backStep === null || !engine.synced} onClick={engine.back} data-desk-back="">{t('cogitaDesk.desk.back')}</button>
          {last ? <button type="button" className="wk-btn" onClick={onLeave} data-prep-finish="">{t('cogitaLessons.go.finish')}</button>
            : <button type="button" className="wk-btn" disabled={!engine.synced || stepNow === null || saving} onClick={engine.forward} data-desk-next="">
              {stepNow !== null && stepNow.kind === 'end' ? t('cogitaLesson.host.nextPart', { name: engine.partName(engine.config.parts[engine.partAt + 1]) }) : t('cogitaDesk.desk.next')}<Icon name="next" />
            </button>}
        </div>
      </div>
      <div className="cg-desk-player" hidden aria-hidden="true"><InFullFrame.Provider value>{engine.player}</InFullFrame.Provider></div>
    </div>
  );
}
