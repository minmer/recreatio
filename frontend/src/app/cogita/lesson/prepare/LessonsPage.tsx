/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — "LESSONS", the teacher's page (teacher mode).
 *
 * <code>
 *   lekcje                      running or stopped halfway · prepared · stories to teach · "Older" (plans, units, class sessions)
 *   lekcje/<story>              prepare this story (`PreparePage.tsx`)
 *   lekcje/<story>/<prepared>   go on with a saved preparation
 * </code>
 */

import { useMemo, useState } from 'react';

import { fmtDate, useT } from '../../../core/i18n';
import { ask } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { MenuButton } from '../../../ui/Menu';
import { TexText } from '../../../ui/tex/Tex';
import { EpisodeFactsView } from '../../episode/EpisodeFactsView';
import { TeacherSign } from '../../story/WithTeacher';
import { useBusy, useCtx } from '../../ui';
import { deletePlan, type SavedPlan } from '../lessonApi';
import type { ClassLesson } from '../startClassLesson';
import { PreparePage } from './PreparePage';
import { addressOf, prepOf } from './prepModel';
import { useStepNames } from './stepNames';
import { teachStories } from './stories';
import { endLesson, goOnWith, startPrepared, useClassWork, type WhomArea } from './work';
import { useWhom } from './whom';
import './prepare.css';

/** From so many stories on there is a field to find one. */
const FIND_FROM = 9;

export function LessonsPage({ trail, go }: { trail: readonly string[]; go: (...tail: string[]) => void }) {
  const t = useT();
  const { me } = useCtx();
  const whom = useWhom();
  if (me === null) return <p className="wk-lede">{t('cogitaLessons.needAccount')}</p>;
  if (whom === null) return <Loading />;
  return trail[0] === undefined ? <Overview whom={whom} /> : <PreparePage key={trail[0]} trail={trail} whom={whom} go={go} />;
}

function Overview({ whom }: { whom: readonly WhomArea[] }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const { work, again } = useClassWork(lib, me, useMemo(() => whom.map((w) => w.areaId), [whom]));
  const { busy, failed, run } = useBusy();
  const [find, setFind] = useState('');
  const stories = useMemo(() => teachStories(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const wanted = find.trim().toLowerCase();
  const shown = wanted === '' ? stories : stories.filter((s) => s.name.toLowerCase().includes(wanted));
  const to = (id: string) => { window.location.hash = href('sesje', id).replace(/^#/, ''); };
  const all = <T,>(pick: (w: { readonly lessons: readonly ClassLesson[]; readonly prepared: readonly SavedPlan[] }) => readonly T[], at: (x: T) => string): { readonly of: WhomArea; readonly one: T }[] =>
    whom.flatMap((w) => { const mine = work?.get(w.areaId.toLowerCase()); return mine === undefined ? [] : pick(mine).map((one) => ({ of: w, one })); }).sort((a, b) => (at(a.one) < at(b.one) ? 1 : -1));
  const lessons = all((w) => w.lessons, (l) => `${l.session.state === 'running' ? 1 : 0}${l.session.updatedAt}`);
  const nameAt = useStepNames(lessons.length > 0);
  const prepared = all((w) => w.prepared, (p) => p.updatedAt);
  const day = (iso: string) => fmtDate(new Date(iso), { dateStyle: 'medium' }, t.lang);
  const whomName = (w: WhomArea) => (w.own ? t('cogitaLessons.withCode') : w.name);

  const start = (w: WhomArea, p: SavedPlan) => void run(async () => { const id = me === null ? null : await startPrepared(lib, me, w, prepOf(p)); if (id !== null) to(id); });
  const goOn = (l: ClassLesson) => void run(async () => { if (me !== null) to(await goOnWith(lib, me, l)); });
  const end = (l: ClassLesson) => void ask({ title: t('cogitaLessons.now.endAsk', { name: l.config.title }), body: t('cogitaLessons.now.endSays'), confirm: t('cogitaLessons.now.end') })
    .then((yes) => { if (yes) void run(async () => { await endLesson(l); again(); }); });
  const remove = (p: SavedPlan) => void ask({ title: t('cogitaLessons.prepared.deleteAsk', { name: p.config.title }), body: t('cogitaLessons.prepared.deleteSays'), confirm: t('common.delete'), danger: true })
    .then((yes) => { if (yes) void run(async () => { await deletePlan(p.sessionId); again(); }); });

  return (
    <div className="cg cg-lessons" data-lessons="">
      <h2 className="wk-h2">{t('cogitaLessons.title')}</h2>
      <p className="wk-lede">{t('cogitaLessons.lede')}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {work === null ? <Loading lines={2} /> : (
        <>
          {lessons.length > 0 && (
            <section data-lessons-now={lessons.length}>
              <h3 className="wk-h3">{t('cogitaLessons.now.title')}</h3>
              <ul className="cg-lessons-list">
                {lessons.map(({ of, one: l }) => {
                  const at = nameAt(l.at);
                  const runs = l.session.state === 'running';
                  return (
                    <li key={l.session.sessionId} className="cg-card cg-lessons-card" data-lessons-lesson={l.session.sessionId} data-lessons-state={l.session.state}>
                      <p className="cg-lessons-name"><strong><TexText text={l.config.title} /></strong> <span className={`cg-tag${runs ? ' is-ok' : ''}`}>{runs ? t('cogitaLessons.now.running') : t('cogitaLessons.now.stopped', { date: day(l.session.updatedAt) })}</span></p>
                      <p className="cg-muted">{whomName(of)}</p>
                      <div className="wk-actions">
                        <button type="button" className="wk-btn cg-lessons-go" disabled={busy} onClick={() => goOn(l)} data-lessons-goon="">{at === '' ? t('cogitaDesk.desk.goOnPlain') : <TexText text={t('cogitaDesk.desk.goOn', { name: at })} />}</button>
                        <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => end(l)} data-lessons-end="">{t('cogitaLessons.now.end')}</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section data-lessons-prepared={prepared.length}>
            <h3 className="wk-h3">{t('cogitaLessons.prepared.title')}</h3>
            {prepared.length === 0 ? <p className="wk-empty">{t('cogitaLessons.prepared.none')}</p> : (
              <ul className="cg-lessons-list">
                {prepared.map(({ of, one: p }) => (
                  <li key={p.sessionId} className="cg-card cg-lessons-card" data-lessons-plan={p.sessionId}>
                    <div className="cg-lessons-top">
                      <p className="cg-lessons-name"><strong><TexText text={p.config.title} /></strong></p>
                      <MenuButton label={t('cogitaLessons.prepared.more', { name: p.config.title })} items={[{ label: t('common.delete'), icon: 'trash', danger: true, onSelect: () => remove(p) }]} className="wk-icon-btn cg-lessons-more" />
                    </div>
                    <p className="cg-muted">{whomName(of)} · {t('cogitaLessons.prepared.saved', { date: day(p.updatedAt) })}</p>
                    <div className="wk-actions">
                      <button type="button" className="wk-btn" disabled={busy} onClick={() => start(of, p)} data-lessons-start="">{t('cogitaLessons.start')}</button>
                      <a className="wk-btn wk-btn-line" href={href('lekcje', addressOf(p.config.parts), p.sessionId)} data-lessons-open="">{t('cogitaLessons.prepared.open')}</a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      <section data-lessons-stories={stories.length}>
        <h3 className="wk-h3">{t('cogitaLessons.stories.title')}</h3>
        {stories.length === 0 && <p className="wk-empty">{t('cogitaLessons.stories.none')}</p>}
        {stories.length >= FIND_FROM && <label className="wk-field"><span>{t('cogitaLessons.stories.find')}</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} data-lessons-find="" /></label>}
        {wanted !== '' && shown.length === 0 && <p className="cg-muted" role="status">{t('cogitaLessons.stories.notFound')}</p>}
        <ul className="cg-lessons-list">
          {shown.map((s) => (
            <li key={s.id} className="cg-card cg-lessons-card" data-lessons-story={s.id}>
              <p className="cg-lessons-name"><strong><TexText text={s.name} /></strong> {s.lessonOnly && <TeacherSign />}</p>
              {s.facts !== null && <EpisodeFactsView facts={s.facts} />}
              <div className="wk-actions"><a className="wk-btn wk-btn-line" href={href('lekcje', s.id)} data-lessons-prepare="">{t('cogitaLessons.stories.prepare')}</a></div>
            </li>
          ))}
        </ul>
      </section>
      <Older whom={whom} plans={new Map([...(work ?? [])].map(([area, w]) => [area, w.old.length]))} />
    </div>
  );
}

/** What was planned before this page: it opens, plays and can be changed as ever; nothing new needs it. */
function Older({ whom, plans }: { whom: readonly WhomArea[]; plans: ReadonlyMap<string, number> }) {
  const t = useT();
  const { lib, href } = useCtx();
  const units = lib.docs('unit').length > 0;
  const planned = whom.filter((w) => (plans.get(w.areaId.toLowerCase()) ?? 0) > 0);
  const classes = whom.filter((w) => !w.own);
  const sessions = lib.docs('classsession').length > 0;
  if (planned.length === 0 && !(units && classes.length > 0) && !sessions) return null;
  return (
    <details className="cg-card cg-lessons-older" data-lessons-older="">
      <summary>{t('cogitaLessons.older.title')}</summary>
      <p className="cg-muted">{t('cogitaLessons.older.says')}</p>
      <ul className="cg-lessons-links">
        {planned.map((w) => <li key={`p:${w.areaId}`}><a className="wk-link" href={href('klasy', w.areaId, 'plan')} data-lessons-old-plan={w.areaId}><Icon name="flow" />{t('cogitaLessons.older.plans', { class: w.name })}</a></li>)}
        {units && classes.map((w) => <li key={`u:${w.areaId}`}><a className="wk-link" href={href('klasy', w.areaId, 'jednostki')} data-lessons-old-units={w.areaId}><Icon name="list" />{t('cogitaLessons.older.units', { class: w.name })}</a></li>)}
        {sessions && <li><a className="wk-link" href={href('zajecia')} data-lessons-old-sessions=""><Icon name="list" />{t('cogitaLessons.older.classSessions')}</a></li>}
      </ul>
    </details>
  );
}
