/**
 * 2026-12-25 — A STUDIO'S HOME (documentation/CANTORIUM.md "Where it lives", order §9 "sessions grouped by work and number"): the
 * sessions by work (a musical) and number („Nr 1”, „Nr 2” … in natural order; `store/sessions.ts` `sessionRows`, `groupSessions`),
 * each with its tracks and takes and when it last changed; "Nowa sesja" (`NewSession.tsx`), the session import (`exports/
 * SessionImport.tsx`, the mix screen's), the links to the devices wizard, practice and the licences; the state of this computer's
 * calibration; and the takes a crash left behind (`Recovery.tsx`). Works on phones.
 */

import { lazy, Suspense, useState } from 'react';
import { fmtDate, useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { ask, toast } from '../../ui/dialogs';
import { MenuButton } from '../../ui/Menu';
import { PageHeader } from '../../ui/PageHeader';
import { deleteSession, groupSessions, sessionRows, type SessionRow } from '../store/sessions';
import type { OpenStudio } from '../store/studio';
import { useStudioIndex } from './modeProps';
import { profileOfChoice, loadChoice } from './devices/choice';
import { errorWords } from './errors';
import { NewSession } from './NewSession';
import { DEVICES, LICENCES, PRACTICE, sessionPath, studioPath, studiosPath } from './paths';
import { RecoveryBox } from './Recovery';

const SessionImport = lazy(() => import('./exports/SessionImport').then((m) => ({ default: m.SessionImport })));

export function StudioHome({ me, studio, areaName, canWrite }: { me: Me; studio: OpenStudio; areaName: string; canWrite: boolean }) {
  const t = useT();
  useStudioIndex(studio.store);
  const [making, setMaking] = useState(false);
  const rows = sessionRows(studio.store);
  const groups = groupSessions(rows);
  const id = studio.library.libraryId;
  const stored = profileOfChoice(loadChoice());

  const remove = async (row: SessionRow) => {
    const yes = await ask({
      title: t('cantorium.home.deleteTitle', { title: row.doc.title }), body: t('cantorium.home.deleteBody', { count: row.takes }),
      confirm: t('common.delete'), danger: true
    });
    if (!yes) return;
    try { await deleteSession(studio.store, row.id); } catch (e) { toast(errorWords(e, t), { kind: 'error' }); }
  };

  return (
    <div className="ct-page" data-ct="studio-home">
      <PageHeader
        title={studio.library.name || t('app.view.cantorium')}
        meta={t('cantorium.home.meta', { area: areaName, count: rows.length })}
        actions={(
          <>
            {canWrite && <button type="button" className="wk-btn" data-ct="new-session" onClick={() => setMaking(true)}>{t('cantorium.home.newSession')}</button>}
            {canWrite && <Suspense fallback={null}><SessionImport studio={studio} onImported={(sid) => { window.location.hash = sessionPath(id, sid); }} /></Suspense>}
            <MenuButton
              label={t('cantorium.home.more')}
              items={[
                { label: t('cantorium.home.devices'), icon: 'mic', onSelect: () => { window.location.hash = studioPath(id, DEVICES); } },
                { label: t('cantorium.home.practice'), icon: 'music', onSelect: () => { window.location.hash = studioPath(id, PRACTICE); } },
                { label: t('cantorium.home.licences'), icon: 'info', onSelect: () => { window.location.hash = studioPath(id, LICENCES); } },
                { label: t('cantorium.home.allStudios'), icon: 'list', onSelect: () => { window.location.hash = studiosPath(true); } }
              ]}
            />
          </>
        )}
      />

      <p className="wk-note ct-ready-line" data-ct="ready-line">
        {stored === null
          ? <>{t('cantorium.home.notCalibrated')} <a href={studioPath(id, DEVICES)}>{t('cantorium.home.toDevices')}</a></>
          : <>{t('cantorium.home.calibrated', { ms: Math.round(stored.profile.latencyMs * 10) / 10 })} <a href={studioPath(id, DEVICES)}>{t('cantorium.home.toDevices')}</a></>}
      </p>

      <RecoveryBox studio={studio} canWrite={canWrite} />

      {rows.length === 0 && (
        <div className="wk-empty ct-empty">
          <p>{t('cantorium.home.empty')}</p>
          {canWrite && <button type="button" className="wk-btn" onClick={() => setMaking(true)}>{t('cantorium.home.newSession')}</button>}
        </div>
      )}

      <div className="ct-groups" data-ct="groups">
        {groups.map((g) => (
          <section key={g.work ?? ''} className="ct-group">
            <h2 className="wk-h2 ct-group-h">{g.work ?? t('cantorium.home.noWork')}</h2>
            {g.numbers.map((n) => (
              <div key={n.number ?? ''} className="ct-number">
                {(n.number !== null || g.numbers.length > 1) && <h3 className="wk-h3 ct-number-h">{n.number ?? t('cantorium.home.noNumber')}</h3>}
                <ul className="ct-sessions">
                  {n.sessions.map((row) => (
                    <li key={row.id} className="ct-session-row" data-ct="session-row">
                      <a className="ct-session-link" href={sessionPath(id, row.id, row.takes > 0 ? 'regie' : 'record')}>
                        <span className="ct-session-title">{row.doc.title || t('cantorium.session.untitled')}</span>
                        <span className="ct-session-meta">
                          {row.doc.mode === 'score' ? (row.doc.score?.fileName ?? t('cantorium.home.withScore')) : t('cantorium.home.free')}
                          {' · '}{t('cantorium.home.tracks', { count: row.tracks })}
                          {' · '}{t('cantorium.home.takes', { count: row.takes })}
                          {' · '}{t('cantorium.home.changed', { date: fmtDate(new Date(row.updatedAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang) })}
                        </span>
                      </a>
                      {canWrite && (
                        <MenuButton
                          label={t('cantorium.home.sessionMenu', { title: row.doc.title })}
                          items={[
                            { label: t('cantorium.session.modes.edit'), icon: 'edit', onSelect: () => { window.location.hash = sessionPath(id, row.id, 'edit'); } },
                            { label: t('cantorium.session.modes.mix'), icon: 'layers', onSelect: () => { window.location.hash = sessionPath(id, row.id, 'mix'); } },
                            { label: t('common.delete'), icon: 'trash', danger: true, onSelect: () => { void remove(row); } }
                          ]}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>

      {making && <NewSession me={me} studio={studio} onClose={() => setMaking(false)} onMade={(sid) => { setMaking(false); window.location.hash = sessionPath(id, sid); }} />}
    </div>
  );
}
