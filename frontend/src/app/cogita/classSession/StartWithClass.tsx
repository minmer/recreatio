/**
 * 2026-12-11 — ZAJĘCIA MIT DER KLASSE (documentation/cogita-layers/DESIGN.md §4.5, D27): eine gewöhnliche Stunde (`createLesson` →
 * `sessionCore.createSessionFrom`) in der Klasse der Zajęcia (`forClass`, sonst hier gewählt), deren Teile die Fragen der Zajęcia
 * sind (`lessonPartsOf`). Die Klasse stimmt dort ab wie in jeder Stunde; eine Antwort zählt nur für einen erkannten Schüler (Konto
 * oder Platz der Klasse), eine anonyme Stimme nie — das ist der Weg jeder Stunde, hier wird nichts Eigenes gezählt.
 */

import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import type { ClassSession } from '../layers/layers';
import { createLesson } from '../lesson/lessonApi';
import { useLeadAreas } from '../lesson/MapClassTools';
import { useCtx } from '../ui';
import { lessonPartsOf, type SessionWorld } from './sessionModel';

export function StartWithClass({ session, world, onClose }: { session: ClassSession; world: SessionWorld; onClose: () => void }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const areas = useLeadAreas(lib, me);
  const parts = useMemo(() => lessonPartsOf(session, world), [session, world]);
  const questions = parts.reduce((s, p) => s + p.questions.length, 0);
  const [areaId, setAreaId] = useState<string>(session.forClass ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (areas == null || areas.length === 0) return;
    if (!areas.some((a) => a.areaId.toLowerCase() === areaId.toLowerCase())) setAreaId(areas[0]!.areaId);
  }, [areas]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    if (me === null || areaId === '' || parts.length === 0) return;
    setBusy(true);
    setFailed(null);
    try {
      const id = await createLesson(lib, me, { areaId, title: session.name, parts });
      window.location.hash = href('sesje', id).replace(/^#/, '');
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cg-card cg-cs-class" data-cs-class="">
      <strong>{t('cogitaClassSession.withClass.title')}</strong>
      <p className="cg-muted">{t('cogitaClassSession.withClass.says')}</p>
      {areas === null ? <p className="cg-muted">{t('cogitaClassSession.withClass.loading')}</p>
        : areas.length === 0 ? <p className="wk-empty">{t('cogitaClassSession.withClass.noClass')}</p> : (
          <label className="wk-field">
            <span>{t('cogitaClassSession.withClass.class')}</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)} data-cs-class-pick="">
              {areas.map((a) => <option key={a.areaId} value={a.areaId}>{a.name}</option>)}
            </select>
          </label>
        )}
      <p className="cg-muted" data-cs-class-questions={questions}>
        {questions === 0 ? t('cogitaClassSession.withClass.noQuestions') : t('cogitaClassSession.withClass.questions', { count: questions })}
      </p>
      {failed !== null && <p className="wk-error">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || questions === 0 || areaId === '' || me === null} onClick={() => void start()} data-cs-class-go="">
          {t('cogitaClassSession.withClass.go')}
        </button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </div>
  );
}
