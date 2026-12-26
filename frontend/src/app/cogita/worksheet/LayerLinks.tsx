/**
 * 2026-12-11 — ARKUSZE UND ODCINKI IN DER WELT (D21): sie sind keine Orte der Karte; ein Turm nennt im Feld die, die ihn verlinken — je ein
 * Knopf in ihren eigenen Spieler. 2026-12-20: bei einer Geschichte auch, WIE sie zu ihm steht — sie erklärt ihn ("introduces"), sie setzt
 * ihn voraus ("needs"), oder er kommt nur in ihr vor; zuerst die, die ihn erklären.
 */

import { useMemo } from 'react';
import { useT } from '../../core/i18n';
import { episodeTowerRefs, readEpisode, type Episode } from '../layers/layers';
import { readWorkspace } from '../workspace/workspace';
import { useCtx } from '../ui';
import { useTeachChoice } from '../lesson/teachChoice';
import { storyFits, storyUse } from '../story/storyMode';
import { TeacherSign } from '../story/WithTeacher';
import { refIs, sheetTowers } from './worksheetModel';
import './worksheet.css';

/** Im Feld eines Turms: die Arkusze und Odcinki, die ihn verlinken (2026-12-13: auch über die Methoden eines Arbeitsraums). */
export function TowerLayers({ place }: { place: string }) {
  const t = useT();
  const { lib, href } = useCtx();
  const teaching = useTeachChoice(lib.libraryId) === 'lead';
  const found = useMemo(() => {
    const sheets = lib.docs('worksheet').map((e) => readWorkspace(e.id, e.data)).filter((w) => sheetTowers(w).some((r) => refIs(lib, r, place)));
    const names = (refs: readonly string[] | undefined) => (refs ?? []).some((r) => refIs(lib, r, place));
    const episodes = lib.docs('episode').map((e) => readEpisode(e.id, e.data)).filter((ep) => storyFits(storyUse(lib, ep), teaching)).flatMap((ep): { ep: Episode; how: 'introduces' | 'mentions' | 'needs' }[] =>
      (names(ep.introduces) ? [{ ep, how: 'introduces' }] : names(ep.needs) ? [{ ep, how: 'needs' }] : names(episodeTowerRefs(ep)) ? [{ ep, how: 'mentions' }] : []));
    const order = ['introduces', 'mentions', 'needs'];
    return { sheets, episodes: [...episodes].sort((a, b) => order.indexOf(a.how) - order.indexOf(b.how)) };
  }, [lib, lib.revision, place, teaching]); // eslint-disable-line react-hooks/exhaustive-deps
  if (found.sheets.length === 0 && found.episodes.length === 0) return null;
  return (
    <section className="ws-layer-links" aria-label={t('cogitaWorksheet.layers.title')} data-world-layers={place}>
      <h4>{t('cogitaWorksheet.layers.title')}</h4>
      {found.sheets.map((w) => <a key={w.id} className="wk-btn wk-btn-line" href={href('arkusze', w.id)} data-world-layer-worksheet={w.id}>{t('cogitaWorksheet.layers.worksheet', { name: w.name })}</a>)}
      {found.episodes.map(({ ep, how }) => <a key={ep.id} className="wk-btn wk-btn-line" href={href('odcinki', ep.id)} data-world-layer-episode={ep.id} data-world-layer-how={how}>{t(`cogitaWorksheet.layers.story.${how}`, { name: ep.name })}{storyUse(lib, ep) === 'lesson' && <TeacherSign />}</a>)}
    </section>
  );
}
