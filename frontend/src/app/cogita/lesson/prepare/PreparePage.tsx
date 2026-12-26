/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — PREPARING A LESSON: for whom, which stories, what is left out, where it begins; whether
 * something is missing; going through it as in class (`Rehearsal.tsx`); saving it; starting it; printing it (`LessonSheet.tsx`).
 *
 * <b>Saved</b> as a paused session of the class's area (`../lessonApi.ts` `savePlan`), sealed under its key: prepared at home on one device,
 * started in class on another. Once saved, every change is kept by itself. For another class a preparation of its own is made; the first stays.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { TexText } from '../../../ui/tex/Tex';
import { classWorldEmpty } from '../../classes/classModel';
import { countStudents } from '../../classes/classes';
import { classOnly } from '../../classes/subWorld';
import { contentOfLibrary } from '../../FlowPlayer';
import { PUPILS_FRONT_BUILT, PUPILS_SHOWS, type PupilsShow } from '../../follow/followModel';
import { useAsync, useAsyncKeep, useBusy, useCtx } from '../../ui';
import { DeskSteps } from '../desk/DeskSteps';
import { useDeskRows } from '../desk/LessonDesk';
import { savePlan, type SavedPlan } from '../lessonApi';
import { isFlowPart, skipKey, type LessonPart, type ShowVotes } from '../lessonTally';
import { keepLeadArea } from '../MapClassTools';
import { NEW_TOGETHER } from '../together';
import { TogetherFields } from '../TogetherFields';
import type { StepTarget } from '../useLessonEngine';
import { LessonSheet, type SheetFor } from './LessonSheet';
import { readySteps } from './prepFacts';
import { addPart, beginWith, dropPart, leaveOut, lessonOf, movePart, newPrep, prepOf, samePrep, showPupils, type Prep } from './prepModel';
import { lessonReady, type ReadyLine } from './ready';
import { Rehearsal } from './Rehearsal';
import { teachStories, teachStory } from './stories';
import { firstWhom } from './whom';
import { forgetWork, loadClassWork, startPrepared, type WhomArea } from './work';
import './prepare.css';

/** So long after the last change a saved preparation is saved again. */
const KEEP_AFTER = 900;

export function PreparePage({ trail, whom }: { trail: readonly string[]; whom: readonly WhomArea[] }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const [storyId, planId] = trail;
  /* A saved one is looked for in all my classes: the address knows only the story. Opened once; what is saved here gets its address without a step in the history. */
  const [first] = useState(planId);
  const plan = useAsync(first === undefined || me === null ? null : async () => {
    for (const w of whom) { const found = (await loadClassWork(lib, me, w.areaId)).prepared.find((p) => p.sessionId === first); if (found !== undefined) return found; }
    throw new Error('gone');
  }, [lib, me, first]);
  const story = teachStory(lib, storyId ?? '');
  const back = <a className="wk-link-btn cg-prep-tap" href={href('lekcje')} data-prep-back="">‹ {t('cogitaLessons.title')}</a>;
  if (first !== undefined && plan === undefined) return <Loading />;
  if (plan === null || (first === undefined && story === null)) return <div className="cg">{back}<p className="wk-error" data-prep-gone="">{t('cogitaLessons.prepare.gone')}</p></div>;
  const begun = plan === undefined ? newPrep(story!.name, story!.part, firstWhom(whom, lib.libraryId)) : prepOf(plan);
  return <Preparing begun={begun} plan={plan ?? null} whom={whom} back={back} emptyStory={plan === undefined && story!.part === null ? story!.name : null} onSaved={(id) => window.history.replaceState(window.history.state, '', href('lekcje', storyId!, id))} />;
}

function Preparing({ begun, plan, whom, back, emptyStory, onSaved }: {
  begun: Prep; plan: SavedPlan | null; whom: readonly WhomArea[]; back: ReactNode; emptyStory: string | null; onSaved: (id: string) => void;
}) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const [prep, setPrep] = useState<Prep>(begun);
  const [saved, setSaved] = useState<{ readonly id: string; readonly prep: Prep } | null>(plan === null ? null : { id: plan.sessionId, prep: begun });
  const [walk, setWalk] = useState<{ readonly from: StepTarget | null } | null>(null);
  const [sheet, setSheet] = useState<SheetFor | null>(null);
  const { busy, failed, run } = useBusy();
  const area = whom.find((w) => w.areaId.toLowerCase() === prep.areaId.toLowerCase()) ?? null;
  /** Saved for this class? For another one a preparation of its own is made. */
  const mine = saved !== null && saved.prep.areaId.toLowerCase() === prep.areaId.toLowerCase() ? saved : null;
  const dirty = mine === null || !samePrep(mine.prep, prep);

  /* -- What the lesson consists of -------------------------------------------------------------------------------------------- */
  const [cards] = useAsyncKeep(() => lib.cards('flow').then((r) => r.cards), [lib, lib.revision]);
  const content = useMemo(() => (cards == null ? null : contentOfLibrary(lib, cards)), [lib, cards]);
  const stories = useMemo(() => teachStories(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const partName = (p: LessonPart | undefined): string => (p === undefined ? '' : isFlowPart(p) ? content?.flow(p.flow)?.name ?? '' : t('cogitaLesson.round.questions', { count: p.questions.length }));
  const { rows, notesAt } = useDeskRows(content, prep, NO_EVENTS, partName);
  const nameOf = (key: string): string => { const r = rows.find((x) => x.row === 'step' && x.key === key); return r === undefined || r.row !== 'step' ? '' : r.name; };

  /* -- Is it ready? ------------------------------------------------------------------------------------------------------------ */
  const pupils = useAsync(area === null || area.own || me === null ? null : () => countStudents(me, lib.libraryId, area.areaId), [me, area?.areaId, area?.own]);
  const lines = useMemo(() => {
    if (content === null) return null;
    const needs = [...new Set(prep.parts.flatMap((p) => { const s = isFlowPart(p) && p.episode !== undefined ? stories.find((x) => x.id === p.episode) : undefined; return s?.facts?.needs ?? []; }))];
    return lessonReady({
      steps: readySteps(lib, content, rows, prep.skipped), needs,
      empty: emptyStory !== null && prep.parts.length === 0 ? [emptyStory] : prep.parts.flatMap((p) => (isFlowPart(p) && (content.flow(p.flow)?.graph.nodes.length ?? 0) === 0 ? [partName(p)] : [])),
      klass: area === null ? null : { own: area.own, pupils: pupils ?? null, world: area.own || !classWorldEmpty(classOnly(lib, area.areaId)) }
    });
  }, [content, rows, prep, area, pupils, stories, lib, emptyStory]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Saving ------------------------------------------------------------------------------------------------------------------ */
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const save = (what: Prep, to: string | null): Promise<string> => {
    const next = chain.current.catch(() => undefined).then(async () => {
      if (me === null) throw new Error(t('cogitaLessons.needAccount'));
      const id = await savePlan(lib, me, { ...lessonOf(what), areaId: what.areaId }, to);
      forgetWork();
      setSaved({ id, prep: what });
      return id;
    });
    chain.current = next;
    return next;
  };
  const late = useRef<{ readonly prep: Prep; readonly id: string } | null>(null);
  late.current = mine !== null && dirty && prep.title.trim() !== '' && prep.parts.length > 0 ? { prep, id: mine.id } : null;
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (late.current === null) return undefined;
    const tm = window.setTimeout(() => { const l = late.current; if (l !== null) void run(() => saveRef.current(l.prep, l.id)); }, KEEP_AFTER);
    return () => window.clearTimeout(tm);
  }, [prep]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Leaving the page, or putting the phone away, does not lose the last change. */
  useEffect(() => {
    const flush = () => { const l = late.current; if (l !== null) { late.current = null; void saveRef.current(l.prep, l.id).catch(() => undefined); } };
    const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); flush(); };
  }, []);

  const whomOk = area !== null && prep.parts.length > 0 && prep.title.trim() !== '';
  const keep = () => void run(async () => { const id = await save(prep, mine?.id ?? null); onSaved(id); });
  const start = () => void run(async () => {
    if (me === null || area === null) return;
    if (mine !== null && dirty) await save(prep, mine.id);
    const id = await startPrepared(lib, me, area, prep);
    if (id !== null) window.location.hash = href('sesje', id).replace(/^#/, '');
  });
  const choose = (areaId: string) => { setPrep((p) => ({ ...p, areaId })); if (areaId !== '') keepLeadArea(lib.libraryId, areaId); };
  const flowNames = prep.parts.map((p) => partName(p));
  const more = stories.filter((s) => s.part !== null && !prep.parts.some((p) => isFlowPart(p) && p.flow === s.part!.flow));

  if (sheet !== null && content !== null) return <LessonSheet of={sheet} title={prep.title} whom={area === null || area.own ? '' : area.name} prep={prep} rows={rows} content={content} notesAt={notesAt} onBack={() => setSheet(null)} />;
  return (
    <div className="cg cg-prep" data-prepare={mine?.id ?? ''} data-prep-saved={mine === null ? 'no' : dirty ? 'late' : 'yes'}>
      {back}
      <h2 className="wk-h2">{t('cogitaLessons.prepare.title')}</h2>
      <section className="cg-card cg-prep-head">
        <label className="wk-field"><span>{t('cogitaLessons.prepare.name')}</span>
          <input value={prep.title} maxLength={120} onChange={(e) => setPrep((p) => ({ ...p, title: e.target.value }))} data-prep-title="" /></label>
        <label className="wk-field"><span>{t('cogitaLessons.prepare.whom')}</span>
          <select value={area?.areaId ?? ''} onChange={(e) => choose(e.target.value)} data-prep-whom="">
            {area === null && <option value="">{t('cogitaLessons.prepare.choose')}</option>}
            {whom.map((w) => <option key={w.areaId} value={w.areaId}>{w.own ? t('cogitaLessons.withCode') : w.name}</option>)}
          </select></label>
        {area !== null && <p className="cg-muted">{area.own ? t('cogitaLessons.prepare.codeSays') : t('cogitaLessons.prepare.classSays', { class: area.name })}</p>}
        <div className="wk-actions cg-prep-acts">
          <button type="button" className="wk-btn" disabled={busy || !whomOk || content === null} onClick={start} data-prep-start="">{t('cogitaLessons.prepare.start')}</button>
          <button type="button" className="wk-btn wk-btn-line" disabled={content === null || rows.length === 0} onClick={() => setWalk({ from: null })} data-prep-walk="">{t('cogitaLessons.prepare.walk')}</button>
          {mine === null && <button type="button" className="wk-btn wk-btn-line" disabled={busy || !whomOk} onClick={keep} data-prep-save="">{t('cogitaLessons.prepare.save')}</button>}
        </div>
        <p className="cg-muted" role="status" data-prep-says="">{mine === null ? t('cogitaLessons.prepare.notSaved') : dirty ? t('cogitaLessons.prepare.saving') : t('cogitaLessons.prepare.saved')}</p>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </section>

      <Ready lines={lines} area={area} worldHref={area === null ? '' : href('klasy', area.areaId, 'swiat')} progressHref={area === null ? '' : href('postepy', area.areaId)}
        onStep={(key) => { const r = rows.find((x) => x.row === 'step' && x.key === key); if (r !== undefined && r.row === 'step') setWalk({ from: { flow: r.flow, step: r.step } }); }} />

      <section className="cg-card">
        <h3 className="wk-h3">{t('cogitaLessons.prepare.stories')}</h3>
        <ol className="cg-prep-parts">
          {prep.parts.map((p, i) => (
            <li key={isFlowPart(p) ? p.flow : `q${i}`} data-prep-part={i}>
              <span className="cg-desk-name"><TexText text={flowNames[i] ?? ''} /></span>
              {prep.parts.length > 1 && (
                <span className="cg-prep-partacts">
                  <button type="button" className="wk-icon-btn cg-prep-icon" disabled={i === 0} aria-label={t('cogitaLessons.prepare.earlier', { name: flowNames[i] ?? '' })} title={t('cogitaLessons.prepare.earlier', { name: flowNames[i] ?? '' })} onClick={() => setPrep((x) => movePart(x, i, -1))} data-prep-up=""><Icon name="up" /></button>
                  <button type="button" className="wk-icon-btn cg-prep-icon" aria-label={t('cogitaLessons.prepare.drop', { name: flowNames[i] ?? '' })} title={t('cogitaLessons.prepare.drop', { name: flowNames[i] ?? '' })} onClick={() => setPrep((x) => dropPart(x, i))} data-prep-drop=""><Icon name="x" /></button>
                </span>
              )}
              {isFlowPart(p) && p.start !== undefined && (
                <span className="cg-muted cg-prep-start"><span>{t('cogitaLessons.prepare.beginsWith', { name: nameOf(skipKey(p.flow, p.start.step)) })}</span>
                  <button type="button" className="wk-link-btn cg-prep-tap" onClick={() => setPrep((x) => beginWith(x, p.flow, null))} data-prep-from-first="">{t('cogitaLessons.go.beginFirst')}</button></span>
              )}
            </li>
          ))}
        </ol>
        {more.length > 0 && (
          <label className="wk-field"><span>{t('cogitaLessons.prepare.add')}</span>
            <select value="" onChange={(e) => { const s = more.find((x) => x.id === e.target.value); if (s?.part != null) { const part = s.part; setPrep((x) => addPart(x, part)); } }} data-prep-add="">
              <option value="">{t('cogitaLessons.prepare.addNone')}</option>
              {more.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></label>
        )}
      </section>

      {rows.length > 0 && (
        <section className="cg-card" data-prep-steps="">
          <h3 className="wk-h3">{t('cogitaDesk.desk.steps')}</h3>
          <p className="cg-muted">{t('cogitaLessons.prepare.stepsSays')}</p>
          <DeskSteps rows={rows} onGo={(s) => setWalk({ from: { flow: s.flow, step: s.step } })} onLeave={(key, out) => setPrep((p) => leaveOut(p, key, out))} />
        </section>
      )}

      <details className="cg-card" data-prep-more="">
        <summary>{t('cogitaLessons.prepare.more')}</summary>
        <div className="cg-prep-fields">
          {PUPILS_FRONT_BUILT && area !== null && !area.own && (
            <label className="wk-field"><span>{t('cogitaDesk.desk.pupils')}</span>
              <select value={prep.pupils ?? ''} onChange={(e) => { const show = e.target.value as PupilsShow | ''; setPrep((p) => showPupils(p, show === '' ? null : show)); }} data-prep-pupils="">
                <option value="">{t('cogitaLessons.prepare.pupilsAuto')}</option>
                {PUPILS_SHOWS.map((s) => <option key={s} value={s}>{t(`cogitaDesk.desk.show.${s}`)}</option>)}</select></label>
          )}
          <label className="wk-field"><span>{t('cogitaLesson.host.showVotes')}</span>
            <select value={prep.showVotes} onChange={(e) => setPrep((p) => ({ ...p, showVotes: e.target.value as ShowVotes }))} data-prep-votes="">
              {(['after', 'live', 'never'] as const).map((v) => <option key={v} value={v}>{t(`cogitaLesson.showVotes.${v}`)}</option>)}</select></label>
          <TogetherFields value={prep.together ?? { ...NEW_TOGETHER, seconds: 0 }} onChange={(together) => setPrep((p) => ({ ...p, together }))} />
          {area !== null && !area.own && (
            <p><a className="wk-link" href={href('klasy', area.areaId, 'swiat')} data-prep-world="">{t('cogitaLessons.prepare.world', { class: area.name })}</a> <span className="cg-muted">{t('cogitaLessons.prepare.worldSays')}</span></p>
          )}
        </div>
      </details>

      <section className="cg-card" data-prep-print="">
        <h3 className="wk-h3">{t('cogitaLessons.sheet.print')}</h3>
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-line" disabled={rows.length === 0} onClick={() => setSheet('teacher')} data-prep-sheet="teacher">{t('cogitaLessons.sheet.forTeacher')}</button>
          <button type="button" className="wk-btn wk-btn-line" disabled={rows.length === 0} onClick={() => setSheet('pupils')} data-prep-sheet="pupils">{t('cogitaLessons.sheet.forPupils')}</button>
        </div>
        <p className="cg-muted">{t('cogitaLessons.sheet.says')}</p>
      </section>

      {walk !== null && <Rehearsal prep={prep} own={area?.own ?? false} from={walk.from} onLeave={() => setWalk(null)}
        onSkip={(key, out) => setPrep((p) => leaveOut(p, key, out))} onBegin={(flow, step) => setPrep((p) => beginWith(p, flow, step))} />}
    </div>
  );
}

const NO_EVENTS: readonly never[] = [];
/** So many steps are named in one line of the list. */
const NAMED = 4;

/** What `ready.ts` found, the serious first; a step leads into it. */
function Ready({ lines, area, worldHref, progressHref, onStep }: { lines: readonly ReadyLine[] | null; area: WhomArea | null; worldHref: string; progressHref: string; onStep: (key: string) => void }) {
  const t = useT();
  if (lines === null) return <Loading lines={2} />;
  const open = lines.filter((l) => l.weight !== 'info').length;
  const list = (names: readonly string[]) => names.join(', ');
  return (
    <section className="cg-card cg-prep-ready" data-prep-ready={open}>
      <h3 className="wk-h3">{open === 0 ? t('cogitaLessons.ready.all') : t('cogitaLessons.ready.title')}</h3>
      {lines.length > 0 && (
        <ul>
          {lines.map((l) => (
            <li key={l.code} className={`is-${l.weight}`} data-prep-line={l.code} data-prep-weight={l.weight}>
              <span><TexText text={t(`cogitaLessons.ready.${l.code}`, { list: list(l.names ?? []), class: area?.name ?? '' })} /></span>
              {(l.steps ?? []).slice(0, NAMED).map((s) => <button key={s.key} type="button" className="wk-link-btn cg-prep-tap" onClick={() => onStep(s.key)} data-prep-line-step={s.key}><TexText text={s.name} /></button>)}
              {(l.steps ?? []).length > NAMED && <span className="cg-muted">{t('cogitaLessons.ready.more', { count: l.steps!.length - NAMED })}</span>}
              {l.code === 'noWorld' && <a className="wk-link cg-prep-tap" href={worldHref}>{t('cogitaLessons.ready.toWorld')}</a>}
              {l.code === 'needs' && area !== null && !area.own && <a className="wk-link cg-prep-tap" href={progressHref}>{t('cogitaLessons.ready.toProgress')}</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
