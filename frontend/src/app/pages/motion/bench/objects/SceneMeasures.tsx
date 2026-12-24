/**
 * 2026-12-24 (SCREEN §9) — THE MEASUREMENTS OF A SCENE in the bench's one box (`MeasureView` of `sceneObject.ts`): what its readouts and
 * the measurements switched on show now, as a table, and the scene's graphs (the author's and the learner's own, `SceneScopes`). The
 * scene never lays these over itself on the bench; the bench draws this component where it has room (`size`). Words come from the kit
 * (the labels of the readouts and quantities) and from `scene.json`.
 */

import { useEffect, useReducer } from 'react';

import { useT } from '../../../../core/i18n';
import type { Program } from '../../liveRun';
import { SceneScopes } from '../../scene/SceneScope';
import type { Listeners } from '../../scene/tools';
import type { BenchObject, MeasureValue } from '../benchTypes';

export interface SceneMeasuresProps {
  readonly object: BenchObject;
  readonly size: { readonly width: number; readonly height: number };
  readonly program: Program;
  readonly listeners: Listeners;
  /** All it measures now (not only the first three). */
  readonly rows: () => readonly MeasureValue[];
}

export function SceneMeasures({ object, size, program, listeners, rows }: SceneMeasuresProps) {
  const t = useT();
  const [, force] = useReducer((n: number) => n + 1, 0);
  /* the values change while the scene runs: the table follows (the object tells at most every 100 ms) */
  useEffect(() => object.subscribe(force), [object]);
  const scene = program.world?.scene ?? null;
  const shown = rows();
  const graphs = scene !== null && (scene.spec.scopes.length > 0 || scene.mine.length > 0);
  /* side by side when the box is wide; its height is the box's (`size`), the box scrolls */
  const wide = size.width >= 560;
  return (
    <div className={`so-measures${wide ? ' is-wide' : ''}`}>
      {shown.length === 0 && !graphs && <p className="so-measures-none">{t('scene.object.none')}</p>}
      {shown.length > 0 && (
        <table className="so-measures-table">
          <caption className="rv-visually-hidden">{t('scene.object.measures')}</caption>
          <thead>
            <tr><th scope="col">{t('scene.object.what')}</th><th scope="col">{t('scene.object.value')}</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} data-so-measure={r.id}><th scope="row">{r.label}</th><td>{r.value}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {graphs && scene !== null && (
        <div className="so-measures-graphs">
          <SceneScopes scene={scene} listeners={listeners} />
          {program.sim !== null && !(program.status === 'running' || program.sleeping) && <p className="so-measures-hint">{t('scene.object.graphsLater')}</p>}
        </div>
      )}
    </div>
  );
}
