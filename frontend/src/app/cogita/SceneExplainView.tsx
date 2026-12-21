/**
 * 2026-12-18 (Part C4.8) — THE SCENE IN THE EXPLANATION: after the answer the question's scene shows the solution state
 * (replaying: the kernel runs, the dots flow); where the learner built, connected, ordered or labelled something, their
 * version stands beside the correct one — or, 2026-12-21, LIES OVER IT (one picture, the correct one as a quiet shadow under the
 * learner's; the way a small screen starts) — — differences highlighted (`sceneExplain.ts` computes what). Phone first: the two
 * pictures stack under 480 px; reduced motion is the drawing's own (dots stand still, arrows show).
 */

import { useCallback, useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { later } from '../ui/later';
import type { Program } from '../pages/motion/liveRun';
import { drawingOfText, type InteractiveSpec } from './interactive';
import { explainScene, type ExplainSide } from './sceneExplain';
import { applySceneGiven } from './sceneTask';
import type { Drawing } from '../pages/motion/drawing';
import './sceneExplain.css';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

function Side({ drawing, side, identity, ghost = null }: { drawing: Drawing; side: ExplainSide; identity: string; ghost?: ExplainSide['world'] }) {
  const onProgram = useCallback((p: Program) => applySceneGiven(p, side.scene), [side.scene]);
  return <Live drawing={drawing} identity={identity} fixed={side.vars} replay={side.world} marks={side.marks} onProgram={onProgram} ghost={ghost} start locked graded />;
}

/** `named`: the drawing of a named scene (`graphics` "@name") when the question points to one — else the question's own. */
export function SceneExplain({ spec, given, identity, named }: { spec: InteractiveSpec; given: unknown; identity: string; named?: Drawing | null }) {
  const t = useT();
  const drawing = useMemo(() => named ?? drawingOfText(spec.drawing), [named, spec.drawing]);
  const ex = useMemo(() => (drawing === null ? null : explainScene(spec, given, drawing)), [spec, given, drawing]);
  const [over, setOver] = useState(() => typeof matchMedia === 'function' && matchMedia('(max-width: 45rem)').matches);
  if (drawing === null || ex === null) return null;
  /* a text: the other reading is drawn into the same words, not laid over them as a picture */
  const inText = ex.text && over && ex.right !== null;
  const sideOf = (side: ExplainSide, key: string, label: string, right: boolean) => (
    <figure className={`cg-scene-side${right ? ' is-right' : ''}`} data-scene-side={key}>
      <figcaption>{label}</figcaption>
      <Side drawing={drawing} side={side} identity={`${identity}|scene|${key}`} ghost={inText ? ex.right?.world : null} />
    </figure>
  );
  return (
    <div className="cg-scene-explain" data-scene-explain={ex.sideBySide ? 'pair' : 'one'}>
      {ex.sideBySide && ex.right !== null && (
        <div className="cg-scene-how" role="radiogroup" aria-label={t('cogitaScene.how')}>
          {([true, false] as const).map((x) => (
            <button key={String(x)} type="button" role="radio" aria-checked={over === x} className={`wk-btn wk-btn-line${over === x ? ' is-on' : ''}`} onClick={() => setOver(x)} data-scene-how={x ? 'over' : 'beside'}>
              {t(x ? 'cogitaScene.over' : 'cogitaScene.beside')}
            </button>
          ))}
        </div>
      )}
      {ex.sideBySide && inText ? sideOf(ex.mine, 'mine', t('cogitaScene.mine'), false) : ex.sideBySide && ex.right !== null ? (
        <div className={`cg-scene-pair${over ? ' is-over' : ''}`}>
          {sideOf(ex.mine, 'mine', t('cogitaScene.mine'), false)}
          {sideOf(ex.right, 'right', t(ex.text ? 'cogitaScene.reading' : 'cogitaScene.right'), true)}
        </div>
      ) : ex.right !== null ? sideOf(ex.right, 'right', t(ex.text ? 'cogitaScene.reading' : 'cogitaScene.solution'), true) : sideOf(ex.mine, 'mine', t('cogitaScene.mine'), false)}
      {ex.sideBySide && ex.text && <p className="cg-scene-legend">{t(over ? 'cogitaScene.legendText' : 'cogitaScene.readingNote')}</p>}
      {ex.sideBySide && !ex.text && ex.differences.length > 0 && <p className="cg-scene-legend">{t(over && ex.right !== null ? 'cogitaScene.legendOver' : 'cogitaScene.legend')}</p>}
    </div>
  );
}
