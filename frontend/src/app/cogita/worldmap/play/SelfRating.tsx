/**
 * 2026-12-18 — THE SELF-RATING AT THE FIRST ENTRY INTO A REGION (spec B5: "Placement is an attack. No separate test"): three
 * choices; the host writes `selfRatingWrite(region, rating)` and starts the attack at that height.
 */

import { useT } from '../../../core/i18n';
import { SELF_RATINGS, type SelfRating as Rating } from '../model';
import './play.css';

export function SelfRating({ name, onPick, onBack }: { readonly name: string; readonly onPick: (rating: Rating) => void; readonly onBack?: () => void }) {
  const t = useT();
  return (
    <section className="cg-play-panel cg-play-self" data-play-self="" aria-label={t('cogitaPlay.self.title', { name })}>
      <h3 className="cg-play-name">{t('cogitaPlay.self.title', { name })}</h3>
      <p className="cg-play-note">{t('cogitaPlay.self.says')}</p>
      <div className="cg-play-choices">
        {SELF_RATINGS.map((r) => (
          <button key={r} type="button" className="wk-btn wk-btn-line" onClick={() => onPick(r)} data-play-self-pick={r}>{t(`cogitaPlay.self.${r}`)}</button>
        ))}
      </div>
      {onBack !== undefined && <p><button type="button" className="wk-link-btn" onClick={onBack} data-play-back="">{t('cogitaPlay.back')}</button></p>}
    </section>
  );
}
