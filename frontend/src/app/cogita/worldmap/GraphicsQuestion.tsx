/**
 * 2026-12-18 — the power-saving question over the map („Pełna / Uproszczona", `wmGraphics.ts`).
 */

import type { T } from '../../core/i18n';
import type { GraphicsMode } from './wmGraphics';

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
