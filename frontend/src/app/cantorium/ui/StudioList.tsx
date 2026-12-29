/**
 * 2026-12-25 — THE STUDIOS OF MY AREAS (documentation/CANTORIUM.md "Data model": one studio per area): every studio this account can
 * read, each with its area's name, and "Załóż Cantorium" for an area where I may write and none exists yet — the personal area
 * ("Tylko ja") is made when needed (`calendar/agenda.ts` `ensurePrivateArea`), as the Scriptorium does. A service older than
 * migration 0160 refuses the new kind with 400: that is said in words (`errors.ts`), never a crash.
 */

import { useState } from 'react';
import type { AreaRow } from '../../areas/area';
import { AreaPick } from '../../areas/AreaPick';
import { ensurePrivateArea } from '../../calendar/agenda';
import { fmtDate, useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import type { OpenLibrary } from '../../library/library';
import { PageHeader } from '../../ui/PageHeader';
import { WorkButton } from '../../ui/WorkButton';
import { openStudio } from '../store/studio';
import { errorWords } from './errors';
import { DEVICES, studioPath } from './paths';

export function StudioList({ me, studios, areas, onCreated }: {
  me: Me;
  studios: readonly OpenLibrary[];
  areas: readonly AreaRow[];
  onCreated: () => void;
}) {
  const t = useT();
  const taken = new Set(studios.map((s) => s.areaId.toLowerCase()));
  const personal = areas.find((a) => a.personal === true);
  const privateFree = personal === undefined || !taken.has(personal.areaId.toLowerCase());
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0 && a.personal !== true && !taken.has(a.areaId.toLowerCase()));
  const [areaId, setAreaId] = useState(privateFree ? '' : writable[0]?.areaId ?? '');
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const areaName = (id: string): string => {
    const a = areas.find((x) => x.areaId.toLowerCase() === id.toLowerCase());
    return a?.personal === true ? t('cantorium.studios.onlyYou') : a?.name ?? t('cantorium.studios.area');
  };
  const canCreate = privateFree || writable.length > 0;

  const create = async () => {
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const made = await openStudio(me.ring, area, { create: true, name: name.trim() === '' ? t('app.view.cantorium') : name.trim() });
      onCreated();
      if (made !== null) window.location.hash = studioPath(made.library.libraryId);
    } catch (e) {
      setFailed(errorWords(e, t, true));
      throw e;
    }
  };

  return (
    <div className="ct-page">
      <PageHeader title={t('app.view.cantorium')} meta={studios.length === 0 ? t('cantorium.studios.lede') : undefined} />
      {studios.length === 0 && <p className="wk-empty">{t('cantorium.studios.none')}</p>}
      {studios.length > 0 && (
        <ul className="ct-studios" data-ct="studios">
          {studios.map((s) => (
            <li key={s.libraryId}>
              <a className="ct-card" href={studioPath(s.libraryId)}>
                <span className="ct-card-title">{s.name || t('app.view.cantorium')}</span>
                <span className="ct-card-meta">
                  {t('cantorium.studios.rowMeta', { area: areaName(s.areaId), date: fmtDate(new Date(s.updatedAt), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) })}
                  {s.writes ? '' : ` · ${t('cantorium.studios.readOnly')}`}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {canCreate && (
        <form className="wk-form ct-new-studio" onSubmit={(e) => e.preventDefault()}>
          <h2 className="wk-h2">{studios.length === 0 ? t('cantorium.studios.createFirst') : t('cantorium.studios.createAnother')}</h2>
          <p className="wk-note">{t('cantorium.studios.onePerArea')}</p>
          <label className="wk-field">
            <span>{t('common.name')}</span>
            <input value={name} placeholder={t('app.view.cantorium')} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="wk-field">
            <span>{t('cantorium.studios.whoSees')}</span>
            <AreaPick
              label={t('cantorium.studios.whoSees')} value={areaId} onChange={setAreaId} areas={areas} only={writable}
              extras={privateFree ? [{ value: '', label: personal === undefined ? t('cantorium.studios.onlyMeNew') : t('cantorium.studios.onlyMe') }] : []}
            />
          </label>
          {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
          <div className="wk-actions">
            <WorkButton label={t('cantorium.studios.create')} icon="plus" run={create} disabled={areaId === '' && !privateFree} />
          </div>
        </form>
      )}
      {studios.length > 0 && <p className="wk-note ct-footer"><a href={studioPath(studios[0]!.libraryId, DEVICES)}>{t('cantorium.home.devices')}</a></p>}
    </div>
  );
}
