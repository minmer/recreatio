/**
 * 2026-12-26 (documentation/COGITA-ORDER.md E) — ONE TAP ON THE CARD OF A CLASS: go on where its lesson was stopped, else start what was
 * prepared last. Below, the way to prepare one, and what was planned earlier.
 */

import { useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { TexText } from '../../../ui/tex/Tex';
import { useBusy, useCtx } from '../../ui';
import { prepOf } from './prepModel';
import { useStepNames } from './stepNames';
import { goOnWith, startPrepared, useClassWork } from './work';
import './prepare.css';

export function ClassStart({ klass }: { klass: { readonly areaId: string; readonly name: string } }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const { work } = useClassWork(lib, me, useMemo(() => [klass.areaId], [klass.areaId]));
  const { busy, failed, run } = useBusy();
  const mine = work?.get(klass.areaId.toLowerCase());
  const lesson = mine?.lessons.find((l) => l.session.state === 'running') ?? mine?.lessons[0];
  const nameAt = useStepNames(lesson !== undefined);
  if (me === null) return null;
  const plan = mine?.prepared[0];
  const to = (id: string | null) => { if (id !== null) window.location.hash = href('sesje', id).replace(/^#/, ''); };
  const at = lesson === undefined ? '' : nameAt(lesson.at);
  const units = lib.docs('unit').length > 0;
  return (
    <>
      <div className="wk-actions" data-class-start={klass.areaId}>
        {lesson !== undefined && <button type="button" className="wk-btn cg-lessons-go" disabled={busy} title={lesson.config.title} onClick={() => void run(async () => to(await goOnWith(lib, me, lesson)))} data-class-go-on="">
          {at === '' ? t('cogitaDesk.desk.goOnPlain') : <TexText text={t('cogitaDesk.desk.goOn', { name: at })} />}</button>}
        {plan !== undefined && <button type="button" className={`wk-btn cg-lessons-go${lesson === undefined ? '' : ' wk-btn-line'}`} disabled={busy} onClick={() => void run(async () => to(await startPrepared(lib, me, { ...klass, own: false }, prepOf(plan))))} data-class-start-plan="">
          <TexText text={t('cogitaLessons.card.start', { name: plan.config.title })} /></button>}
        <a className="wk-btn wk-btn-line" href={href('lekcje')} data-class-prepare=""><Icon name="flow" />{t('cogitaLessons.card.prepare')}</a>
      </div>
      {((mine?.old.length ?? 0) > 0 || units) && (
        <details className="cg-lessons-older" data-class-older=""><summary>{t('cogitaLessons.older.title')}</summary>
          <div className="wk-actions">
            {(mine?.old.length ?? 0) > 0 && <a className="wk-btn wk-btn-line" href={href('klasy', klass.areaId, 'plan')} data-class-plan={klass.areaId}><Icon name="flow" />{t('cogitaLesson.plan.cardButton')}</a>}
            {units && <a className="wk-btn wk-btn-line" href={href('klasy', klass.areaId, 'jednostki')} data-class-units={klass.areaId}><Icon name="list" />{t('cogitaUnit.start.cardButton')}</a>}
          </div>
        </details>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </>
  );
}
