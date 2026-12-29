/**
 * ORBIS — THE REPETITION INTERVALS of this learner in this world. The default is what the author suggests; an own choice is made with the
 * same picker as in the earlier worlds and goes with the learner to every device.
 */

import { spacingName, SpacingPicker } from '../../../cogita/SpacingSettings';
import '../../../cogita/cogita.css';
import { spacingWords } from '../../../cogita/lang';
import { PRESET_SPACING } from '../../../cogita/spacing';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import type { Session } from '../../run/session';
import { suggestedSpacing } from '../../world/suggested';

export default function Intervals({ session, onClose }: { readonly session: Session; readonly onClose: () => void }) {
  const t = useT();
  const W = spacingWords(t.lang);
  const { spacing, from, changeable } = session.spacing;
  const suggested = suggestedSpacing(session.world);
  const how = spacingName(suggested ?? PRESET_SPACING.standard, W);
  const own = from === 'own';
  return (
    <Modal title={t('orbisSpacing.title')} onClose={onClose}>
      {!changeable ? <p data-orb-intervals="locked">{t('orbisSpacing.locked', { how })}</p> : (
        <div className="wk-form orb-intervals" data-orb-intervals={from}>
          <label className="pe-check orb-choice">
            <input type="radio" name="orb-intervals" checked={!own} onChange={() => session.setSpacing(null)} data-orb-interval="author" />
            <span>{t(suggested === null ? 'orbisSpacing.app' : 'orbisSpacing.author', { how })}</span>
          </label>
          <label className="pe-check orb-choice">
            <input type="radio" name="orb-intervals" checked={own} onChange={() => session.setSpacing(spacing)} data-orb-interval="own" />
            <span>{t('orbisSpacing.own')}</span>
          </label>
          {own && <SpacingPicker value={spacing} onChange={(sp) => session.setSpacing(sp)} W={W} />}
          <p className="wk-note">{t('orbisSpacing.anew')}</p>
        </div>
      )}
    </Modal>
  );
}
