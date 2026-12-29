/** In the frame: a document from the import page is on its way to the import field of a part, or others still wait there. */

import { useT } from '../core/i18n';
import { IMPORT_ADDRESS, letGo, useHeld, useLeft } from './held';
import { PLACES } from './places';

export function HeldBar() {
  const t = useT();
  const held = useHeld();
  const left = useLeft();
  if ((held === null && left === 0) || window.location.hash.startsWith(IMPORT_ADDRESS)) return null;
  return (
    <div className="wk-note imp-held" role="status" data-imp-held={held?.id ?? 'rest'}>
      <span>{held !== null ? t('importPage.held.says', { what: t(`importPage.kind.${held.id}`) }) : t('importPage.held.left', { count: left })}</span>
      {/* The way to the field, step by step. */}
      {held !== null && (PLACES[held.id]?.way === 'go' || PLACES[held.id]?.way === 'pick') && <span data-imp-way="">{t(`importPage.where.${held.id}`)}</span>}
      <a className="wk-link-btn imp-tap" href={IMPORT_ADDRESS}>{t('importPage.held.back')}</a>
      {held !== null && <button type="button" className="wk-link-btn imp-tap" onClick={() => letGo()}>{t('importPage.held.drop')}</button>}
    </div>
  );
}
