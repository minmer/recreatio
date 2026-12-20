/**
 * 2026-12-20 — WAS MAN VOR EINEM ODCINEK WISSEN SOLL (Eigentümer: eine Geschichte hat Voraussetzungen und führt Neues ein, wie ein Turm):
 * „dla każdego" oder „najpierw: …" — ein Hinweis, nie ein Schloss —, was sie einführt, und ob sie unterwegs fragt. Ein Odcinek, das
 * nichts davon angibt, zeigt nur das Letzte. In der Liste, unter ⓘ der Wahl und vor dem Anfang im Spieler (`needsOnly`).
 */

import { useT } from '../../core/i18n';
import type { EpisodeFacts } from './episodeLib';

export function EpisodeFactsView({ facts, needsOnly = false }: { readonly facts: EpisodeFacts; readonly needsOnly?: boolean }) {
  const t = useT();
  const { needs, introduces } = facts;
  if (needsOnly && needs === undefined) return null;
  return (
    <ul className="cg-ep-facts" data-ep-facts="">
      {needs !== undefined && <li data-ep-needs={needs.length}>{needs.length === 0 ? t('cogitaEpisode.facts.forAll') : t('cogitaEpisode.facts.needs', { list: needs.join(', ') })}</li>}
      {!needsOnly && introduces !== undefined && introduces.length > 0 && <li data-ep-introduces={introduces.length}>{t('cogitaEpisode.facts.introduces', { list: introduces.join(', ') })}</li>}
      {!needsOnly && <li data-ep-asks-on-way={facts.asksOnWay}>{facts.asksOnWay ? t('cogitaEpisode.facts.asksOnWay') : t('cogitaEpisode.facts.inOneGo')}</li>}
    </ul>
  );
}
