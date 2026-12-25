/**
 * 2026-12-25 — "O PROGRAMIE / LICENCJE" OF THE CANTORIUM (order "Hard constraints"): what never leaves the browser (the recordings,
 * their analysis and every render — sealed in the area's studio; no cloud AI and no audio service is ever called; models are
 * downloaded once as files and run on this device), the models and the code with their licences and the model manager (the lazy
 * `models/ModelsPanel.tsx`: download with size and progress, install from file, the non-commercial switch, the code list), and the
 * size budget per tier: what a first use may download at most against what it really downloads (`models/registry.ts`).
 */

import { lazy, Suspense } from 'react';
import { fmtNumber, useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { downloadBytes, modelById, SIZE_BUDGET } from '../../models/registry';
import type { OpenStudio } from '../../store/studio';
import { studioPath } from '../paths';
import './about.css';

const ModelsPanel = lazy(() => import('../../models/ModelsPanel'));

export function AboutPage({ me, studio }: { me: Me; studio: OpenStudio }) {
  const t = useT();
  void me;
  const mb = (bytes: number): string => t('cantoriumMix.about.mb', { value: fmtNumber(bytes / 1e6, { maximumFractionDigits: bytes > 0 && bytes < 1e7 ? 1 : 0 }, t.lang) });
  return (
    <div className="ct-ab" data-ct-about="">
      <PageHeader
        title={t('cantoriumMix.about.title')} meta={studio.library.name}
        actions={<a className="wk-btn wk-btn-quiet" href={studioPath(studio.library.libraryId)}>{t('cantoriumMix.about.back')}</a>}
      />

      <section className="ct-ab-private" aria-labelledby="ct-ab-private">
        <h2 id="ct-ab-private" className="ct-ab-head">{t('cantoriumMix.about.privateTitle')}</h2>
        <p className="ct-ab-lead">{t('cantoriumMix.about.private')}</p>
        <ul className="ct-ab-list">
          <li>{t('cantoriumMix.about.privateSealed')}</li>
          <li>{t('cantoriumMix.about.privateNoCloud')}</li>
          <li>{t('cantoriumMix.about.privateModels')}</li>
          <li>{t('cantoriumMix.about.privateExports')}</li>
        </ul>
      </section>

      <div className="ct-ab-models">
        <Suspense fallback={<Loading shape="list" rows={6} />}>
          <ModelsPanel studio={studio} />
        </Suspense>
      </div>

      <section className="ct-ab-budget" aria-labelledby="ct-ab-budget">
        <h2 id="ct-ab-budget" className="ct-ab-head">{t('cantoriumMix.about.budgetTitle')}</h2>
        <p className="ct-mx-quiet">{t('cantoriumMix.about.budgetNote')}</p>
        <div className="ct-ab-scroll">
          <table className="ct-ab-table" data-ct-about-budget="">
            <thead>
              <tr>
                <th scope="col">{t('cantoriumMix.about.colTier')}</th>
                <th scope="col">{t('cantoriumMix.about.colModels')}</th>
                <th scope="col">{t('cantoriumMix.about.colBuild')}</th>
                <th scope="col" className="is-num">{t('cantoriumMix.about.colSize')}</th>
                <th scope="col" className="is-num">{t('cantoriumMix.about.colBudget')}</th>
              </tr>
            </thead>
            <tbody>
              {SIZE_BUDGET.map((row) => {
                const real = downloadBytes(row.build, row.models);
                return (
                  <tr key={row.tier} className={real > row.budget ? 'is-over' : ''}>
                    <th scope="row">{t(`cantoriumMix.about.tier.${row.tier}`)}</th>
                    <td>{row.models.length === 0 ? t('cantoriumMix.about.noModel') : row.models.map((id) => modelById(id).name).join(', ')}</td>
                    <td>{row.build === null ? t('cantoriumMix.about.noRuntime') : t(`cantoriumMix.about.build.${row.build}`)}</td>
                    <td className="is-num">{real === 0 ? t('cantoriumMix.about.nothing') : mb(real)}</td>
                    <td className="is-num">{row.budget === 0 ? t('cantoriumMix.about.nothing') : mb(row.budget)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
