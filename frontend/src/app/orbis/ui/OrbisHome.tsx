/** A first quiet page behind the switch (`orbis/flag.ts`); the real start of Orbis replaces it. */

import { useT } from '../../core/i18n';
import { PageHeader } from '../../ui/PageHeader';

export default function OrbisHome() {
  const t = useT();
  return (
    <div className="wk-narrow ui-page" data-orbis="home">
      <PageHeader title={t('app.view.orbis')} />
      <p className="wk-note">{t('orbisHome.soon')}</p>
    </div>
  );
}
