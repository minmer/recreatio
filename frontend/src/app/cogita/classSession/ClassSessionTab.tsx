/**
 * 2026-12-11 — DER REITER „Zajęcia" der Nauka (documentation/cogita-layers/DESIGN.md §4.5, SPEC §5):
 * <code>
 *   …/zajecia                     die Liste (Schreibende: „Nowe zajęcia")
 *   …/zajecia/nowe                neue Zajęcia
 *   …/zajecia/<zajecia>           die Leinwand (`Presenter`, present — nichts wird gemerkt)
 *   …/zajecia/<zajecia>/sam       selbst durchgehen (learn — Antworten zählen für den erkannten Lernenden)
 *   …/zajecia/<zajecia>/edytuj    bearbeiten (`SessionEditor`)
 * </code>
 */

import { useMemo } from 'react';
import { useT } from '../../core/i18n';
import type { Learner } from '../learn';
import { readClassSession } from '../layers/layers';
import { useCtx } from '../ui';
import { Presenter } from './Presenter';
import { FullFrame } from '../../ui/FullFrame';
import { SessionEditor } from './SessionEditor';
import './classSession.css';

export interface ClassSessionTabProps {
  /** Der Weg nach `zajecia`: `[]` die Liste, `[<zajecia>]` die Leinwand, `[<zajecia>, 'sam' | 'edytuj']`, `['nowe']`. */
  readonly trail: readonly string[];
  readonly learner: Learner | null;
  readonly go: (...tail: string[]) => void;
}

export function ClassSessionTab({ trail, learner, go }: ClassSessionTabProps) {
  const t = useT();
  const { lib, writes } = useCtx();
  const sessions = useMemo(() => lib.docs('classsession').map((e) => readClassSession(e.id, e.data)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  if (trail[0] === 'nowe' && writes) return <SessionEditor session={null} onSaved={(id) => go(id, 'edytuj')} onClose={() => go()} onDeleted={() => go()} />;
  const chosen = sessions.find((s) => s.id === trail[0]);
  if (chosen !== undefined) {
    if (trail[1] === 'edytuj' && writes) return <SessionEditor key={chosen.id} session={chosen} onSaved={() => go(chosen.id)} onClose={() => go(chosen.id)} onDeleted={() => go()} />;
    /* 2026-12-22 (STAGE, W7/W9/W17) — a lesson (alone: a lesson place; on the screen of the class: a class place without flights) opens on the one stage at once. */
    return (
      <FullFrame key={`${chosen.id}:${trail[1] ?? ''}`} title={chosen.name} startOpen onExit={() => go()} what="lesson" kind={trail[1] === 'sam' ? 'lesson' : 'class'}>
        <Presenter session={chosen} mode={trail[1] === 'sam' ? 'learn' : 'present'} learner={learner} onClose={() => go()}
          {...(writes ? { onEdit: () => go(chosen.id, 'edytuj') } : {})} />
      </FullFrame>
    );
  }
  return (
    <div className="cg" data-layer-tab="class-sessions">
      <p className="cg-muted">{t('cogitaClassSession.list.says')}</p>
      {writes && <div className="wk-actions"><button type="button" className="wk-btn" onClick={() => go('nowe')} data-cs-new="">{t('cogitaClassSession.list.new')}</button></div>}
      {trail[0] !== undefined && <p className="wk-error">{t('cogitaClassSession.list.missing')}</p>}
      {sessions.length === 0 ? <p className="wk-empty">{t('cogitaLayers.session.empty')}</p> : (
        <div className="cg-grid">
          {sessions.map((s) => (
            <div key={s.id} className="cg-card" data-cs-list-item={s.id}>
              <strong>{s.name}</strong>
              <span className="cg-muted">{t('cogitaClassSession.list.items', { count: s.items.length })}</span>
              <div className="wk-actions">
                <button type="button" className="wk-btn" onClick={() => go(s.id)} data-cs-present="">{t('cogitaClassSession.list.present')}</button>
                <button type="button" className="wk-btn wk-btn-line" onClick={() => go(s.id, 'sam')} data-cs-self="">{t('cogitaClassSession.list.self')}</button>
                {writes && <button type="button" className="wk-btn wk-btn-line" onClick={() => go(s.id, 'edytuj')} data-cs-edit="">{t('cogitaClassSession.edit')}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
