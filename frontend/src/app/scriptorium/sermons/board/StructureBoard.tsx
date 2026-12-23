/**
 * THE BOARD OF A STRUCTURE (2026-12-23): each sermon an island around the theme of the whole (`boardScene.ts`
 * `structureScene`), the series picture as faded background; a tap on a sermon opens it (`hrefOf`). „Po kolei" draws (and plays)
 * the line through the sermons in the order of the structure. Upright on a phone. Nothing to draw: one short line.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { MediaRef } from '../../../cogita/schema';
import { LiveDrawing } from '../../../pages/motion/LiveDrawing';
import { useWidth } from '../../../ui/useWidth';
import { pictureOfPlace } from '../picture';
import { SeriesPicture } from '../pictures/SeriesPicture';
import type { SermonLook } from '../sermonModel';
import type { WorkModel } from '../../work/workModel';
import { structureScene, wayOf } from './boardScene';
import { SceneRefLook } from './sceneRef';
import { hasStructureBoard, textOfNode } from './structureModel';
import { LANDSCAPE, PORTRAIT } from './taflaModel';

const NARROW = 640;

export function StructureBoard({ model, look, author: _author, hrefOf, openFile }: { model: WorkModel; look: SermonLook; author: boolean; hrefOf: (textId: string) => string; openFile?: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const [box, width] = useWidth();
  const narrow = width > 0 && width < NARROW;
  const size = narrow ? PORTRAIT : LANDSCAPE;
  const revision = look.revision ?? 0;
  const has = hasStructureBoard(model, look);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => (has ? structureScene(model, look, { size }) : null), [has, model, look, revision, size]);
  const picture = useMemo(() => pictureOfPlace({ model, path: [] }, look), [model, look, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const [order, setOrder] = useState(false);
  const [play, setPlay] = useState(false);
  const [step, setStep] = useState(0);
  if (scene === null) return <p className="wk-empty tf-structure-empty">{t('sermonBoard.structure.empty')}</p>;
  const way = wayOf(scene, 'order');
  const onThing = (id: string | null) => {
    if (id === null) return;
    const textId = textOfNode(model, scene.pointOf[id]);
    if (textId !== null) window.location.hash = hrefOf(textId);
  };
  return (
    <SceneRefLook.Provider value={look}>
      <div className="tf-tafla tf-structure" ref={box} data-narrow={narrow ? '' : undefined} role="region" aria-label={t('sermonBoard.structure.label')}>
        <div className="tf-bar">
          <p className="tf-hint">{t('sermonBoard.structure.openSays')}</p>
          {way !== undefined && (
            <div className="tf-acts">
              <button type="button" className="tf-chip" aria-pressed={order} title={t('sermonBoard.structure.orderSays')} onClick={() => { setOrder(!order); if (order) setPlay(false); }}>{t('sermonBoard.structure.order')}</button>
              {play
                ? <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => setPlay(false)}>■ {t('sermonBoard.ways.stop')}</button>
                : <button type="button" className="wk-btn wk-btn-small" title={t('sermonBoard.ways.playSays')} onClick={() => { setOrder(true); setPlay(true); setStep(0); }}>▶ {t('sermonBoard.ways.play')}</button>}
            </div>
          )}
        </div>
        <div className="tf-stage">
          {openFile !== undefined && <SeriesPicture at={picture} size="background" openFile={openFile} />}
          <LiveDrawing drawing={scene.drawing} identity={scene.identity} roam locked bare={!play}
            ways={order && way !== undefined ? [way.id] : []} play={play && way !== undefined ? way.id : null} step={play ? step : null} onStep={setStep}
            onThing={onThing} />
        </div>
      </div>
    </SceneRefLook.Provider>
  );
}
