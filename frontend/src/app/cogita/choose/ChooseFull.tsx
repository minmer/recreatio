/**
 * 2026-12-13 — „WYBÓR NAUKI" IM GANZEN FENSTER (Seitenbaustein `cogita-choose`, `pages/parts/chooseViews.tsx`): Opowieści oder
 * Karty pracy — erst die Liste (mit dem eigenen Stand), dann der gewählte Eintrag; nachgeladen, erst wenn eine Kachel geöffnet wird.
 *
 * <code>
 *   Liste     die Odcinki wie im Reiter „Odcinki" (gehört/gegangen, offen, fertig, Powtórka) · die Arkusze wie im Reiter „Arkusze"
 *   Eintrag   der Spieler / der Lauf — im selben Fenster (`InFullFrame`: kein zweites); „‹" zur Liste, kam er ohne sie: zur Seite
 *   zurück    der Browser nimmt zuerst den Eintrag (wenn er aus der Liste kam), dann das Fenster
 * </code>
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { useBackStep } from '../../chat/backStep';
import { FullFrame, InFullFrame } from '../../ui/FullFrame';
import { EpisodePlayer } from '../episode/EpisodePlayer';
import { EpisodeList } from '../episode/EpisodeTab';
import { episodesOf } from '../episode/episodeLib';
import { readWorksheet } from '../layers/layers';
import type { Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { WorksheetRun } from '../worksheet/WorksheetRun';
import { WorksheetList } from '../worksheet/WorksheetTab';
import type { Open } from './chooseModel';
import '../episode/episode.css';
import '../worksheet/worksheet.css';

function BackStep({ onBack }: { onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

export interface ChooseFullProps {
  readonly lib: CogitaLibrary;
  readonly learner: Learner | null;
  readonly open: Open;
  /** Der Titel der Kachel (eigener oder der der App). */
  readonly title: string;
  /** Ein Eintrag aus der Liste (mit `revision`: gleich seine Powtórka). */
  readonly onOpen: (item: string, revision?: boolean) => void;
  /** „‹" eines Eintrags. */
  readonly onBackItem: () => void;
  /** Das Fenster wurde verlassen. */
  readonly onClose: () => void;
}

export function ChooseFull({ lib, learner, open, title, onOpen, onBackItem, onClose }: ChooseFullProps) {
  const t = useT();
  const episodes = useMemo(() => episodesOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useMemo(() => lib.docs('worksheet').map((d) => readWorksheet(d.id, d.data)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const episode = open.tile === 'stories' && open.item !== null ? episodes.find((e) => e.id === open.item) : undefined;
  const sheet = open.tile === 'worksheets' && open.item !== null ? sheets.find((w) => w.id === open.item) : undefined;
  const name = episode?.name ?? sheet?.name ?? title;
  const itemBack = open.direct ? t('cogitaChoose.full.toPage') : title;

  return (
    <FullFrame title={name} startOpen onExit={onClose} backLabel={t('cogitaChoose.full.toPage')} what={`choose-${open.tile}`}>
      <InFullFrame.Provider value>
        <div className="cg cg-choose-full" data-choose-full={open.tile} data-choose-full-item={open.item ?? ''}>
          {/* Aus der Liste geöffnet: „zurück" nimmt erst den Eintrag. */}
          {open.item !== null && !open.direct && (episode !== undefined || sheet !== undefined) && <BackStep key={open.item} onBack={onBackItem} />}
          {episode !== undefined ? (
            <EpisodePlayer key={`${episode.id}:${open.revision === true ? 'r' : ''}`} episode={episode} mode="learn" learner={learner} onClose={onBackItem} backLabel={itemBack} revision={open.revision === true} />
          ) : sheet !== undefined ? (
            <WorksheetRun key={sheet.id} worksheet={sheet} mode="learn" learner={learner} onClose={onBackItem} backLabel={itemBack} />
          ) : open.tile === 'stories' ? (
            <>
              <p className="cg-muted">{t('cogitaEpisode.listHint')}</p>
              {episodes.length === 0 ? <p className="wk-empty">{t('cogitaLayers.episode.empty')}</p>
                : <EpisodeList episodes={episodes} learner={learner} onOpen={(id, revision) => onOpen(id, revision)} />}
            </>
          ) : (
            sheets.length === 0 ? <p className="wk-empty">{t('cogitaLayers.worksheet.empty')}</p>
              : <WorksheetList sheets={sheets} learner={learner} onOpen={(id) => onOpen(id)} />
          )}
        </div>
      </InFullFrame.Provider>
    </FullFrame>
  );
}
