/**
 * 2026-12-18 — the power-saving question over the map („Pełna / Uproszczona", `wmGraphics.ts`) and the one-line notice when
 * the full graphics could not run (no WebGL, context lost, GPU blocked) — it fades out by CSS.
 */

import type { T } from '../../core/i18n';
import type { GlFailure, GraphicsMode } from './wmGraphics';

export function GraphicsQuestion({ t, onAnswer }: { t: T; onAnswer: (m: GraphicsMode) => void }) {
  return (
    <div className="cg-wm-gfxask" role="dialog" aria-label={t('cogitaWorld.graphics.askLabel')} data-world-graphics-ask="">
      <p className="cg-wm-gfxask-text">{t('cogitaWorld.graphics.ask')}</p>
      <div className="cg-wm-gfxask-btns">
        <button type="button" className="wk-btn" onClick={() => onAnswer('full')} data-world-graphics-answer="full">{t('cogitaWorld.graphics.answerFull')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => onAnswer('simple')} data-world-graphics-answer="simple">{t('cogitaWorld.graphics.answerSimple')}</button>
      </div>
    </div>
  );
}

export function GraphicsNotice({ t, why }: { t: T; why: GlFailure }) {
  return (
    <p className="cg-wm-gfxnote" role="status" data-world-graphics-notice={why}>{t(`cogitaWorld.graphics.notice.${why}`)}</p>
  );
}
