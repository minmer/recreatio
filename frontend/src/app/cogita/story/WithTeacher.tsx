/** 2026-12-26 (D6) — the small sign "with a teacher", and what an address to such a story says to a learner (never an error). */

import { useT } from '../../core/i18n';

export function TeacherSign() {
  const t = useT();
  return <span className="wk-tag wk-tag-new" data-story-teacher="">{t('cogitaEpisode.withTeacher.sign')}</span>;
}

export function WithTeacherOnly({ onBack, backLabel }: { onBack: () => void; backLabel: string }) {
  const t = useT();
  return (
    <div className="cg wk-narrow" data-story-lesson-only="">
      <p className="wk-note">{t('cogitaEpisode.withTeacher.only')}</p>
      <div className="wk-actions"><button type="button" className="wk-btn" onClick={onBack}>{backLabel}</button></div>
    </div>
  );
}
