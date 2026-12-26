/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F4) — "LOOK TO THE FRONT": between the questions, when a big screen is there, a pupil's device is
 * quiet. A question comes by itself and goes away again; "Show it here" takes the big screen onto the own device, to look closer or to move
 * it there — nobody else's picture changes. What one's own answer was stands under it (only on this device).
 */

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';

export function PupilFront({ title, last, onShow }: {
  title: string;
  /** The own answer to the question that was just closed; absent: none. */
  last?: 'right' | 'partly' | 'wrong' | null;
  /** Take the big screen onto the own device; absent: a picture of this page (the desk). */
  onShow?: () => void;
}) {
  const t = useT();
  return (
    <div className="cg-front" data-pupil-front="">
      <h2 className="cg-front-say">{t('cogitaFollow.front.look')}</h2>
      {title !== '' && <p className="cg-front-title"><TexText text={title} /></p>}
      {last != null && <p className={`cg-front-last is-${last}`} role="status" data-front-last={last}>{t(`cogitaFollow.front.${last}`)}</p>}
      <p className="cg-front-says">{t('cogitaFollow.front.says')}</p>
      {onShow !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onShow} data-front-show="">{t('cogitaFollow.front.show')}</button>}
    </div>
  );
}
