/**
 * 2026-12-18 (Part C4.8) — THE SCENE IN THE EXPLANATION: after the answer the question's scene shows the solution state
 * (replaying: the kernel runs, the dots flow); where the learner built, connected, ordered or labelled something, their
 * version stands beside the correct one — differences highlighted (`sceneExplain.ts` computes what). Phone first: the two
 * pictures stack under 480 px; reduced motion is the drawing's own (dots stand still, arrows show).
 */

import { useCallback, useMemo } from 'react';

import { useT } from '../core/i18n';
import { later } from '../ui/later';
import type { Program } from '../pages/motion/liveRun';
import { drawingOfText, type InteractiveSpec } from './interactive';
import { explainScene, type ExplainSide } from './sceneExplain';
import { applySceneGiven } from './sceneTask';
import type { Drawing } from '../pages/motion/drawing';
import './sceneExplain.css';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

function Side({ drawing, side, identity }: { drawing: Drawing; side: ExplainSide; identity: string }) {
  const onProgram = useCallback((p: Program) => applySceneGiven(p, side.scene), [side.scene]);
  return <Live drawing={drawing} identity={identity} fixed={side.vars} replay={side.world} marks={side.marks} onProgram={onProgram} start locked graded />;
}

/** `named`: the drawing of a named scene (`graphics` "@name") when the question points to one — else the question's own. */
export function SceneExplain({ spec, given, identity, named }: { spec: InteractiveSpec; given: unknown; identity: string; named?: Drawing | null }) {
  const t = useT();
  const drawing = useMemo(() => named ?? drawingOfText(spec.drawing), [named, spec.drawing]);
  const ex = useMemo(() => (drawing === null ? null : explainScene(spec, given, drawing)), [spec, given, drawing]);
  if (drawing === null || ex === null) return null;
  const sideOf = (side: ExplainSide, key: string, label: string, right: boolean) => (
    <figure className={`cg-scene-side${right ? ' is-right' : ''}`} data-scene-side={key}>
      <figcaption>{label}</figcaption>
      <Side drawing={drawing} side={side} identity={`${identity}|scene|${key}`} />
    </figure>
  );
  return (
    <div className="cg-scene-explain" data-scene-explain={ex.sideBySide ? 'pair' : 'one'}>
      {ex.sideBySide && ex.right !== null ? (
        <div className="cg-scene-pair">
          {sideOf(ex.mine, 'mine', t('cogitaScene.mine'), false)}
          {sideOf(ex.right, 'right', t('cogitaScene.right'), true)}
        </div>
      ) : ex.right !== null ? sideOf(ex.right, 'right', t('cogitaScene.solution'), true) : sideOf(ex.mine, 'mine', t('cogitaScene.mine'), false)}
      {ex.sideBySide && ex.differences.length > 0 && <p className="cg-scene-legend">{t('cogitaScene.legend')}</p>}
    </div>
  );
}
