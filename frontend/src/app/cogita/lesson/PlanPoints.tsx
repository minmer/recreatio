/**
 * 2026-12-06 (Eigentümer: „im ersten Teil gebe ich ihnen die Möglichkeit, die Welt allein zu erkunden, nach einer Weile starte ich
 * eine Sitzung — ich bereite die Welt vor, die sie sehen, lege eine Sitzung an und gehe dann zum nächsten Punkt") — DIE PUNKTE
 * EINER STUNDE: planen (`PointsEditor`, in der Planung) und führen (`PlanRunView`, `…/klasy/<klasse>/plan/<planung>/lekcja`).
 *
 * <code>
 *   Erkunden   was die Klasse sieht: ein Zestaw (vorbereitet auf der Karte, „Świat klasy"), die Welt der Klasse wie jetzt, oder die
 *              ganze Welt; dazu, wie lange (nur für die Lehrerin: die Uhr läuft mit)
 *   Sitzung    das gemeinsame Formular (`SessionForm.tsx`) — live, im eigenen Tempo, Erzählung; angelegt erst beim Erreichen
 *   Stunde     die Teile darunter (Pfade, Türme, Fragen)
 *   führen     der jetzige Punkt, „Weiter: …" — die Klasse sieht die vorbereitete Welt, die Sitzung erscheint auf ihrer Seite
 * </code>
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { Icon } from '../../ui/icons';
import { classOnly, worldPresets } from '../classes/subWorld';
import { loadSessions, SESSION_KIND_LABEL, type SessionRow } from '../live';
import { draftFor, SessionFields } from '../SessionForm';
import { CLASS_POINT_KINDS } from '../sessionDraft';
import { useCtx } from '../ui';
import type { SavedPlan } from './lessonApi';
import {
  addPoint, explorePoint, LESSON_POINT, movePoint, readPlanDoc, removePoint, runActive, sessionPoint, setPoint,
  type ExploreWorld, type LessonPlanDoc, type PlanPoint, type PlanRun
} from './lessonPlan';
import { advanceRun, endRun } from './planRun';

interface Klass { readonly areaId: string; readonly name: string }

const WHOLE = '~whole';
const CLASS_NOW = '~class';

/** Wie ein Punkt in einer Zeile heisst. */
function usePointLabel(): (p: PlanPoint) => string {
  const t = useT();
  return (p) => (p.kind === 'explore' ? t('cogitaLesson.points.exploreLine', { world: p.world.label })
    : p.kind === 'session' ? t('cogitaLesson.points.sessionLine', { kind: SESSION_KIND_LABEL[p.draft.kind], title: p.draft.title.trim() || SESSION_KIND_LABEL[p.draft.kind] })
    : t('cogitaLesson.points.lessonLine'));
}

/* -- Planen ----------------------------------------------------------------------------------------------------------- */

export function PointsEditor({ points, onChange, klass, parts, href }: {
  points: readonly PlanPoint[];
  onChange: (next: PlanPoint[]) => void;
  klass: Klass;
  /** Wie viele Teile die Stunde unten spielt (der Punkt „Stunde" braucht welche). */
  parts: number;
  href: (...tail: readonly string[]) => string;
}) {
  const t = useT();
  const { lib, writes } = useCtx();
  const label = usePointLabel();
  const presets = useMemo(() => worldPresets(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const worldChoice = (value: string): ExploreWorld => {
    if (value === WHOLE) return { label: t('cogitaLesson.points.worldWhole'), preset: null, only: null };
    if (value === CLASS_NOW) return { label: t('cogitaLesson.points.worldClass', { name: klass.name }), preset: null, only: classOnly(lib, klass.areaId) };
    const p = presets.find((x) => x.id === value);
    return p === undefined ? { label: t('cogitaLesson.points.worldWhole'), preset: null, only: null } : { label: p.name, preset: p.id, only: p.only };
  };
  const worldValue = (w: ExploreWorld): string => (w.preset !== null ? w.preset : w.only === null ? WHOLE : CLASS_NOW);
  const addExplore = () => onChange(addPoint(points, explorePoint(newId(), presets[0] !== undefined ? worldChoice(presets[0].id) : worldChoice(CLASS_NOW), 10)));
  const addSession = () => onChange(addPoint(points, sessionPoint(newId(), draftFor(lib, { kind: 'live', classId: klass.areaId }))));
  const addLesson = () => onChange(addPoint(points, { kind: 'lesson', key: LESSON_POINT }));
  return (
    <section className="cg-plan-points" data-plan-points={points.length}>
      <h3 className="wk-h3">{t('cogitaLesson.points.title')}</h3>
      <p className="cg-muted">{t('cogitaLesson.points.lede')}</p>
      {points.length > 0 && (
        <ol className="cg-plan-pointlist">
          {points.map((p, i) => (
            <li key={p.key} className={`cg-plan-point is-${p.kind}`} data-plan-point={p.kind} data-plan-point-key={p.key}>
              <div className="cg-plan-pointhead">
                <span className="cg-tag">{t(`cogitaLesson.points.kind.${p.kind}`)}</span>
                <strong>{label(p)}</strong>
                <span className="cg-plan-move">
                  <button type="button" className="wk-link-btn" disabled={i === 0} onClick={() => onChange(movePoint(points, p.key, -1))} aria-label={t('cogitaLesson.plan.up')} data-plan-point-up={p.key}>↑</button>
                  <button type="button" className="wk-link-btn" disabled={i === points.length - 1} onClick={() => onChange(movePoint(points, p.key, 1))} aria-label={t('cogitaLesson.plan.down')} data-plan-point-down={p.key}>↓</button>
                  <button type="button" className="wk-link-btn" onClick={() => onChange(removePoint(points, p.key))} aria-label={t('cogitaLesson.plan.remove')} data-plan-point-remove={p.key}>×</button>
                </span>
              </div>
              {p.kind === 'explore' && (
                <div className="cg-plan-pointbody">
                  <label className="wk-field"><span>{t('cogitaLesson.points.world')}</span>
                    <select value={worldValue(p.world)} onChange={(e) => onChange(setPoint(points, { ...p, world: worldChoice(e.target.value) }))} data-plan-point-world={p.key}>
                      {presets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      <option value={CLASS_NOW}>{t('cogitaLesson.points.worldClass', { name: klass.name })}</option>
                      <option value={WHOLE}>{t('cogitaLesson.points.worldWhole')}</option>
                    </select>
                  </label>
                  <label className="wk-field cg-plan-minutes"><span>{t('cogitaLesson.points.minutes')}</span>
                    <input type="number" min={1} max={240} inputMode="numeric" value={p.minutes ?? ''}
                      onChange={(e) => { const n = Number(e.target.value); onChange(setPoint(points, { ...p, minutes: e.target.value === '' || !Number.isFinite(n) ? null : Math.max(1, Math.min(240, Math.round(n))) })); }} data-plan-point-minutes={p.key} />
                  </label>
                  <p className="cg-muted">{presets.length === 0 ? t('cogitaLesson.points.noPresets') : t('cogitaLesson.points.worldSays')}{' '}
                    <a className="wk-link" href={href('klasy', klass.areaId, 'swiat')} target="_blank" rel="noreferrer" data-plan-point-prepare="">{t('cogitaLesson.points.prepare')}</a></p>
                  {!writes && <p className="wk-note">{t('cogitaLesson.run.noWrite')}</p>}
                </div>
              )}
              {p.kind === 'session' && (
                <details className="cg-plan-pointmore" open={p.draft.title.trim() === '' ? true : undefined}>
                  <summary>{t('cogitaLesson.points.sessionEdit')}</summary>
                  <SessionFields value={p.draft} onChange={(draft) => onChange(setPoint(points, { ...p, draft }))} kinds={CLASS_POINT_KINDS} classes={[klass]} needClass join="choose"
                    titleData="plan-point-title" />
                  <p className="cg-muted">{t('cogitaLesson.points.sessionSays')}</p>
                </details>
              )}
              {p.kind === 'lesson' && <p className={parts === 0 ? 'cg-plan-warn' : 'cg-muted'}>{parts === 0 ? t('cogitaLesson.points.lessonEmpty') : t('cogitaLesson.plan.partsSays', { count: parts })}</p>}
            </li>
          ))}
        </ol>
      )}
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" onClick={addExplore} data-plan-add-explore=""><Icon name="map" />{t('cogitaLesson.points.addExplore')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={addSession} data-plan-add-session=""><Icon name="users" />{t('cogitaLesson.points.addSession')}</button>
        {!points.some((p) => p.kind === 'lesson') && <button type="button" className="wk-btn wk-btn-line" onClick={addLesson} data-plan-add-lesson=""><Icon name="flow" />{t('cogitaLesson.points.addLesson')}</button>}
      </div>
    </section>
  );
}

/* -- Führen ----------------------------------------------------------------------------------------------------------- */

const mmss = (ms: number): string => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Die Sitzungen, die während der Stunde entstanden — ihr Zustand, alle 5 s. */
function useMadeRows(areaId: string, libraryId: string, made: Readonly<Record<string, string>>): ReadonlyMap<string, SessionRow> {
  const [rows, setRows] = useState<ReadonlyMap<string, SessionRow>>(new Map());
  const ids = Object.values(made).sort().join(',');
  useEffect(() => {
    if (ids === '') { setRows(new Map()); return undefined; }
    let alive = true;
    const look = () => void loadSessions(areaId, libraryId).then((r) => {
      if (alive) setRows(new Map(r.sessions.filter((s) => ids.includes(s.sessionId)).map((s) => [s.sessionId, s] as const)));
    }, () => undefined);
    look();
    const timer = window.setInterval(look, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [areaId, libraryId, ids]);
  return rows;
}

export function PlanRunView({ plan, klass, back, onChanged }: { plan: SavedPlan; klass: Klass; back: ReactNode; onChanged: () => void }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const label = usePointLabel();
  const doc = useMemo<LessonPlanDoc | null>(() => readPlanDoc(plan.config.plan), [plan]);
  const points = doc?.points ?? [];
  const [run, setRun] = useState<PlanRun | null>(plan.run);
  /* Ein neuerer Stand von aussen (eben gestartet, ein anderes Gerät der Lehrerin): er gilt. */
  useEffect(() => { if (plan.run !== null && (run === null || plan.run.run !== run.run || plan.run.since > run.since)) setRun(plan.run); }, [plan.run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const rows = useMadeRows(klass.areaId, lib.libraryId, run?.made ?? {});
  if (doc === null || points.length === 0) return <div className="cg">{back}<p className="wk-error">{t('cogitaLesson.plan.noSuch')}</p></div>;
  const active = runActive(run, points);
  const at = active ? run!.at : -1;
  const current = at >= 0 ? points[at]! : null;
  const next = points[at + 1] ?? null;
  const act = (work: () => Promise<PlanRun>) => {
    if (me === null || busy) return;
    setBusy(true);
    setFailed(null);
    void work().then((r) => { setRun(r); onChanged(); }, (e: unknown) => setFailed(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false));
  };
  const step = () => act(() => advanceRun(lib, me!, klass, plan, doc, active ? run : null));
  const stop = () => act(() => endRun(me!, plan, doc, run!));
  const madeId = current === null ? undefined : run?.made[current.key];
  const madeRow = madeId === undefined ? undefined : rows.get(madeId);
  const elapsed = active ? now - run!.since : 0;
  return (
    <div className="cg cg-plan cg-plan-run" data-plan-run={active ? at : run?.ended ? 'ended' : 'idle'}>
      {back}
      <h2 className="wk-h2">{t('cogitaLesson.run.title', { title: plan.config.title, name: klass.name })}</h2>
      <ol className="cg-plan-runlist">
        {points.map((p, i) => (
          <li key={p.key} className={`cg-plan-runpoint${i === at ? ' is-now' : i < at || run?.ended === true ? ' is-done' : ''}`} data-run-point={i} data-run-point-state={i === at ? 'now' : i < at || run?.ended === true ? 'done' : 'next'}>
            <span className="cg-tag">{t(`cogitaLesson.points.kind.${p.kind}`)}</span> {label(p)}
            {i < at && <Icon name="check" />}
          </li>
        ))}
      </ol>
      {current !== null && (
        <section className="cg-plan-now" data-run-now={current.kind}>
          <p className="cg-muted">{t('cogitaLesson.run.now', { n: at + 1, total: points.length })}</p>
          <h3 className="wk-h3">{label(current)}</h3>
          {current.kind === 'explore' && (
            <>
              <p>{t('cogitaLesson.run.exploreSays', { name: klass.name, world: current.world.label })}</p>
              <p className={current.minutes !== null && elapsed > current.minutes * 60_000 ? 'cg-plan-warn' : 'cg-muted'} data-run-clock="">
                {current.minutes === null ? t('cogitaLesson.run.clock', { time: mmss(elapsed) }) : t('cogitaLesson.run.clockOf', { time: mmss(elapsed), minutes: current.minutes })}
              </p>
              <a className="wk-link" href={href('klasy', klass.areaId, 'swiat')} target="_blank" rel="noreferrer">{t('cogitaLesson.run.showWorld')}</a>
            </>
          )}
          {(current.kind === 'session' || current.kind === 'lesson') && madeId !== undefined && (
            <>
              <p data-run-session={madeId} data-run-session-state={madeRow?.state ?? ''}>{current.kind === 'session' ? t('cogitaLesson.run.sessionSays', { name: klass.name }) : t('cogitaLesson.run.lessonSays', { name: klass.name })}
                {madeRow !== undefined && <> <span className={`cg-tag${madeRow.state === 'running' ? ' is-ok' : ''}`}>{t(`cogitaViewsStats.sess.state.${madeRow.state}`)}</span></>}</p>
              <a className="wk-btn" href={href('sesje', madeId)} target="_blank" rel="noreferrer" data-run-open={madeId}><Icon name="external" />{t('cogitaLesson.run.open')}</a>
            </>
          )}
        </section>
      )}
      {run?.ended === true && <p className="wk-done" role="status" data-run-ended="">{t('cogitaLesson.run.ended')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions cg-plan-runacts">
        {!active && <button type="button" className="wk-btn" disabled={busy || me === null} onClick={step} data-run-start=""><Icon name="play" />{run?.ended === true ? t('cogitaLesson.run.again') : t('cogitaLesson.run.start', { first: label(points[0]!) })}</button>}
        {active && next !== null && <button type="button" className="wk-btn" disabled={busy} onClick={step} data-run-next=""><Icon name="next" />{t('cogitaLesson.run.next', { next: label(next) })}</button>}
        {active && next === null && <button type="button" className="wk-btn" disabled={busy} onClick={step} data-run-finish=""><Icon name="check" />{t('cogitaLesson.run.finish')}</button>}
        {active && next !== null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={stop} data-run-end="">{t('cogitaLesson.run.end')}</button>}
      </div>
      {busy && <p className="cl-busy" role="status"><span className="cl-spin" aria-hidden="true" />{t('cogitaLesson.run.working')}</p>}
    </div>
  );
}
