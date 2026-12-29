/** ORBIS — the author's view of a world. Until it is built, it says so. */

import { useT } from '../../../core/i18n';
import type { Session } from '../../run/session';

export default function AuthorView({ go }: { readonly session: Session; readonly trail: readonly string[]; readonly go: (path: string) => void }) {
  const t = useT();
  return (
    <div className="wk-narrow ui-page">
      <p className="wk-note" role="status">{t('orbisMap.page.authorSoon')}</p>
      <div className="wk-actions"><button type="button" className="wk-btn" onClick={() => go('')}>{t('orbisMap.page.toMap')}</button></div>
    </div>
  );
}
