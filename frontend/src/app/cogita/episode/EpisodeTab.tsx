/**
 * 2026-12-11 — DER REITER „Odcinki" der Nauka (`…/learn/<baza>/odcinki[/<odcinek>[/edytuj]]`, documentation/cogita-layers/DESIGN.md
 * §4.2): die Liste der Odcinki mit dem Gehörten und dem Offenen des Lernenden, der Spieler (`EpisodePlayer`) und für Schreibende
 * der Editor (`EpisodeEditor`).
 */

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { positionFor, type Learner } from '../learn';
import { EPISODE_POSITION, timeText, type Episode } from '../layers/layers';
import { useAsync, useBusy, useCtx } from '../ui';
import { EpisodePlayer } from './EpisodePlayer';
import { durationIn, episodesOf, mediaOf } from './episodeLib';
import { groupLookup, heardShare, pending, positionRef, readState, timelineOf } from './episodeModel';
import './episode.css';

const EpisodeEditor = lazy(() => import('./EpisodeEditor').then((m) => ({ default: m.EpisodeEditor })));

export interface EpisodeTabProps {
  /** Der Weg nach `odcinki`: `[]` die Liste, `[<odcinek>]` der Spieler, `[<odcinek>, 'edytuj']` der Editor. */
  readonly trail: readonly string[];
  readonly learner: Learner | null;
  /** Ein Weg innerhalb des Reiters (`go()` die Liste, `go(id)` ein Odcinek). */
  readonly go: (...tail: string[]) => void;
}

export function EpisodeTab({ trail, learner, go }: EpisodeTabProps) {
  const t = useT();
  const { lib, writes } = useCtx();
  const episodes = useMemo(() => episodesOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = episodes.find((e) => e.id === trail[0]);
  const { busy, failed, run } = useBusy();
  const make = () => run(async () => {
    const made = await lib.saveDoc('episode', { name: t('cogitaEpisode.newName'), kind: 'story', towers: [], segments: [{ id: 's1', name: t('cogitaEpisode.edit.newSegment', { n: 1 }) }], markers: [], checkpoints: [], questions: [] });
    go(made.id, 'edytuj');
  });

  if (chosen !== undefined && trail[1] === 'edytuj' && writes) {
    return <Suspense fallback={<Loading />}><EpisodeEditor id={chosen.id} onClose={() => go(chosen.id)} onRemoved={() => go()} /></Suspense>;
  }
  if (chosen !== undefined) {
    return (
      <div className="cg" data-layer-tab="episodes">
        {writes && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line is-small" onClick={() => go(chosen.id, 'edytuj')} data-ep-edit=""><Icon name="edit" />{t('common.edit')}</button></div>}
        <EpisodePlayer key={chosen.id} episode={chosen} mode="learn" learner={learner} onClose={() => go()} backLabel={t('cogitaLayers.episode.title')} />
      </div>
    );
  }
  return (
    <div className="cg" data-layer-tab="episodes" data-episodes={episodes.length}>
      <div className="cg-row-between">
        <p className="cg-muted">{t('cogitaEpisode.listHint')}</p>
        {writes && <button type="button" className="wk-btn" disabled={busy} onClick={() => void make()} data-ep-new=""><Icon name="plus" />{t('cogitaEpisode.add')}</button>}
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {episodes.length === 0 ? <p className="wk-empty">{t('cogitaLayers.episode.empty')}</p> : <EpisodeList episodes={episodes} learner={learner} onOpen={(id) => go(id)} />}
    </div>
  );
}

function EpisodeList({ episodes, learner, onOpen }: { episodes: readonly Episode[]; learner: Learner | null; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const media = useMemo(() => mediaOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupOf = useMemo(() => groupLookup([...(set?.context ?? []), ...(set?.cards ?? [])]), [set]);
  return (
    <div className="cg-grid">
      {episodes.map((e) => {
        const tl = timelineOf(e, durationIn(media));
        const pos = learner === null ? undefined : positionFor(learner.progress.positions, { id: EPISODE_POSITION(e.id), ...(e.ref === undefined ? {} : { ref: positionRef(e.ref) }) });
        const s = readState(tl, pos);
        const heard = Math.round(heardShare(tl, s) * 100);
        const open = set === undefined ? 0 : pending(tl, s, groupOf).length;
        return (
          <div key={e.id} className="cg-card cg-ep-item" data-ep-item={e.id} data-ep-heard={heard} data-ep-open={open}>
            <strong>{e.name}</strong>
            <span className="cg-muted">
              {t(`cogitaEpisode.kind.${e.kind}`)} · {t('cogitaEpisode.segments', { count: e.segments.length })}{tl.total === null || tl.mode === 'story' ? '' : ` · ${timeText(tl.total)}`}
            </span>
            {e.description !== '' && <p className="cg-ep-desc">{e.description}</p>}
            {pos !== undefined && (
              <span className="cg-muted">
                {s.done ? t('cogitaEpisode.doneMark') : t('cogitaEpisode.heard', { percent: heard })}{open > 0 ? ` · ${t('cogitaEpisode.openMark', { count: open })}` : ''}
              </span>
            )}
            <button type="button" className="wk-btn" onClick={() => onOpen(e.id)} data-ep-open-btn="">
              {pos === undefined ? t('cogitaEpisode.start') : s.done ? t('cogitaEpisode.again') : t('cogitaEpisode.continue')}
            </button>
          </div>
        );
      })}
    </div>
  );
}
