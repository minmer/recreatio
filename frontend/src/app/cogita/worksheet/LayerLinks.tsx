/**
 * 2026-12-11 — ARKUSZE UND ODCINKI IN DER WELT (D21): sie sind keine Orte der Karte; ein Turm nennt im Feld die, die ihn verlinken, und ein
 * Weg zu einer Frage nennt seine Schritte {worksheet} / {episode} (`wmPaths.ts` `layerSteps`) — je ein Knopf in ihren eigenen Spieler.
 */

import { useMemo } from 'react';
import { useT } from '../../core/i18n';
import { readEpisode, readWorksheet } from '../layers/layers';
import { readWorkspace } from '../workspace/workspace';
import { useCtx } from '../ui';
import { layerPosition, layerStepState, type PathCtx, type QPath } from '../worldmap/wmPaths';
import { refIs, sheetTowers } from './worksheetModel';
import './worksheet.css';

/** Im Feld eines Turms: die Arkusze und Odcinki, die ihn verlinken (2026-12-13: auch über die Methoden eines Arbeitsraums). */
export function TowerLayers({ place }: { place: string }) {
  const t = useT();
  const { lib, href } = useCtx();
  const found = useMemo(() => {
    const sheets = lib.docs('worksheet').map((e) => readWorkspace(e.id, e.data)).filter((w) => sheetTowers(w).some((r) => refIs(lib, r, place)));
    const episodes = lib.docs('episode').map((e) => readEpisode(e.id, e.data))
      .filter((ep) => [...ep.towers, ...ep.segments.flatMap((s) => s.links.towers), ...ep.markers.flatMap((m) => m.links.towers)].some((r) => refIs(lib, r, place)));
    return { sheets, episodes };
  }, [lib, lib.revision, place]); // eslint-disable-line react-hooks/exhaustive-deps
  if (found.sheets.length === 0 && found.episodes.length === 0) return null;
  return (
    <section className="ws-layer-links" aria-label={t('cogitaWorksheet.layers.title')} data-world-layers={place}>
      <h4>{t('cogitaWorksheet.layers.title')}</h4>
      {found.sheets.map((w) => <a key={w.id} className="wk-btn wk-btn-line" href={href('arkusze', w.id)} data-world-layer-worksheet={w.id}>{t('cogitaWorksheet.layers.worksheet', { name: w.name })}</a>)}
      {found.episodes.map((ep) => <a key={ep.id} className="wk-btn wk-btn-line" href={href('odcinki', ep.id)} data-world-layer-episode={ep.id}>{t('cogitaWorksheet.layers.episode', { name: ep.name })}</a>)}
    </section>
  );
}

/** Im Feld eines Weges: seine Arkusze und Odcinki mit ihrem Stand (erledigt, wenn sie in ihrem Spieler zu Ende sind). */
export function PathLayerSteps({ path, pctx }: { path: QPath; pctx: PathCtx }) {
  const t = useT();
  const { lib, href } = useCtx();
  const steps = path.layerSteps ?? [];
  if (steps.length === 0) return null;
  const nameOf = (kind: 'worksheet' | 'episode', id: string): string => {
    const e = lib.docs(kind).find((d) => d.id === id || refIs(lib, id, d.id) || (typeof d.data._ref === 'string' && `@${d.data._ref}` === id));
    return e === undefined ? id : (kind === 'worksheet' ? readWorksheet(e.id, e.data).name : readEpisode(e.id, e.data).name);
  };
  return (
    <ul className="ws-layer-steps" data-world-path-layers={steps.length}>
      {steps.map((s) => {
        const done = layerStepState(pctx, s) === 'done';
        return (
          <li key={layerPosition(s.kind, s.id)} data-done={done || undefined}>
            <a className={done ? 'wk-btn wk-btn-line' : 'wk-btn'} href={href(s.kind === 'worksheet' ? 'arkusze' : 'odcinki', s.id)} title={s.why}>
              {done ? '✓ ' : ''}{t(s.kind === 'worksheet' ? 'cogitaWorksheet.layers.worksheet' : 'cogitaWorksheet.layers.episode', { name: nameOf(s.kind, s.id) })}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
