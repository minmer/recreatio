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
import { EpisodeFactsView } from './EpisodeFactsView';
import { durationIn, episodeFacts, episodeFlowOf, episodesOf, mediaOf, walkModelOf } from './episodeLib';
import { groupLookup, heardShare, pending, positionRef, readState, readWalk, timelineOf, walkPending, walkShare } from './episodeModel';
import { isFlowEpisode } from '../story/storyCore';
import { needsTeacher, storyFits, storyUse } from '../story/storyMode';
import { TeacherSign, WithTeacherOnly } from '../story/WithTeacher';
import { GoalButton } from '../learnNext/GoalPick';
import { NextStepCard } from '../learnNext/NextStepCard';
import { useTeachChoice } from '../lesson/teachChoice';
import { PictureView } from '../worksheet/run/LabBits';
import './episode.css';

const EpisodeEditor = lazy(() => import('./EpisodeEditor').then((m) => ({ default: m.EpisodeEditor })));

export interface EpisodeTabProps {
  /** Der Weg nach `odcinki`: `[]` die Liste, `[<odcinek>]` der Spieler, `[<odcinek>, 'edytuj']` der Editor, `[<odcinek>, 'powtorka']` gleich die Wahl der Fragen nach der Geschichte. */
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
  /* 2026-12-26 (D6) — whoever writes finds every story here (with its sign); a learner those of their mode. */
  const teaching = useTeachChoice(lib.libraryId) === 'lead';
  const listed = writes ? episodes : episodes.filter((e) => storyFits(storyUse(lib, e), teaching));
  const { busy, failed, run } = useBusy();
  const make = () => run(async () => {
    const made = await lib.saveDoc('episode', { name: t('cogitaEpisode.newName'), kind: 'story', towers: [], segments: [{ id: 's1', name: t('cogitaEpisode.edit.newSegment', { n: 1 }) }], markers: [], checkpoints: [], questions: [] });
    go(made.id, 'edytuj');
  });

  if (chosen !== undefined && trail[1] === 'edytuj' && writes) {
    return <Suspense fallback={<Loading />}><EpisodeEditor id={chosen.id} onClose={() => go(chosen.id)} onRemoved={() => go()} /></Suspense>;
  }
  if (chosen !== undefined && !writes && needsTeacher(storyUse(lib, chosen), teaching)) {
    return <div className="cg wk-narrow"><WithTeacherOnly onBack={() => go()} backLabel={t('cogitaLayers.episode.title')} /><NextStepCard learner={learner} /></div>;
  }
  if (chosen !== undefined) {
    return (
      <div className="cg" data-layer-tab="episodes">
        {writes && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line is-small" onClick={() => go(chosen.id, 'edytuj')} data-ep-edit=""><Icon name="edit" />{t('common.edit')}</button></div>}
        <EpisodePlayer key={`${chosen.id}:${trail[1] ?? ''}`} episode={chosen} mode="learn" learner={learner} onClose={() => go()} backLabel={t('cogitaLayers.episode.title')} revision={trail[1] === REVISION_WORD} />
      </div>
    );
  }
  return (
    <div className="cg" data-layer-tab="episodes" data-episodes={listed.length}>
      <div className="cg-row-between">
        <p className="cg-muted">{t('cogitaEpisode.listHint')}</p>
        {writes && <button type="button" className="wk-btn" disabled={busy} onClick={() => void make()} data-ep-new=""><Icon name="plus" />{t('cogitaEpisode.add')}</button>}
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {listed.length === 0 ? <p className="wk-empty">{t('cogitaLayers.episode.empty')}</p> : <EpisodeList episodes={listed} learner={learner} goals onOpen={(id, revision) => (revision ? go(id, REVISION_WORD) : go(id))} />}
    </div>
  );
}

/** Das Wort im Weg, das ein beendetes Odcinek gleich bei der Wahl der Fragen öffnet (ein Weg, kein gezeigter Text). */
const REVISION_WORD = 'powtorka';

/** 2026-12-13 — auch im Seitenbaustein „Wybór nauki" (die Liste im ganzen Fenster). */
export function EpisodeList({ episodes, learner, goals = false, onOpen }: { episodes: readonly Episode[]; learner: Learner | null; /** 2026-12-26 — in the base itself: a story can be made the goal. */ goals?: boolean; onOpen: (id: string, revision?: boolean) => void }) {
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
        /* 2026-12-13 — ein Odcinek auf einem Ablauf: der gegangene Weg statt der Zeitleiste. */
        const flow = isFlowEpisode(e) ? episodeFlowOf(lib, e) : null;
        const walk = flow === null ? null : (() => {
          const m = walkModelOf(lib, e, flow);
          const fpos = learner === null ? undefined : positionFor(learner.progress.positions, { id: flow.id, ...(flow.ref === undefined ? {} : { ref: flow.ref }) });
          const w = readWalk(m, pos, fpos);
          return { share: walkShare(m, w), open: walkPending(m, w).length, done: w.done };
        })();
        const s = readState(tl, pos);
        const heard = Math.round((walk?.share ?? heardShare(tl, s)) * 100);
        const open = set === undefined ? 0 : walk?.open ?? pending(tl, s, groupOf).length;
        const done = walk?.done ?? s.done;
        return (
          <div key={e.id} className="cg-card cg-ep-item" data-ep-item={e.id} data-ep-heard={heard} data-ep-open={open}>
            {e.image !== undefined && <PictureView picture={{ ref: e.image, ...(e.alt === undefined ? {} : { alt: e.alt }) }} className="cg-ep-cover" />}
            <strong>{e.name}</strong>
            {storyUse(lib, e) === 'lesson' && <TeacherSign />}
            <span className="cg-muted">
              {t(`cogitaEpisode.kind.${e.kind}`)} · {flow !== null ? t('cogitaEpisode.flow.steps', { count: flow.graph.nodes.length }) : t('cogitaEpisode.segments', { count: e.segments.length })}{flow !== null || tl.total === null || tl.mode === 'story' ? '' : ` · ${timeText(tl.total)}`}
            </span>
            {e.description !== '' && <p className="cg-ep-desc">{e.description}</p>}
            <EpisodeFactsView facts={episodeFacts(lib, e, flow)} />
            {pos !== undefined && (
              <span className="cg-muted">
                {done ? t('cogitaEpisode.doneMark') : flow !== null ? t('cogitaEpisode.flow.walked', { percent: heard }) : t('cogitaEpisode.heard', { percent: heard })}{open > 0 ? ` · ${t('cogitaEpisode.openMark', { count: open })}` : ''}
              </span>
            )}
            <button type="button" className="wk-btn" onClick={() => onOpen(e.id)} data-ep-open-btn="">
              {pos === undefined ? t('cogitaEpisode.start') : done ? t('cogitaEpisode.again') : t('cogitaEpisode.continue')}
            </button>
            {/* Ein beendetes Odcinek: noch einmal die Wahl der Fragen, ohne die Geschichte. */}
            {pos !== undefined && done && (
              <button type="button" className="wk-btn wk-btn-line" title={t('cogitaEpisode.revisionHint')} onClick={() => onOpen(e.id, true)} data-ep-revision-btn="">{t('cogitaEpisode.revision')}</button>
            )}
            {goals && learner !== null && !done && <GoalButton learner={learner} libraryId={lib.libraryId} goal={{ kind: 'story', id: e.id }} />}
          </div>
        );
      })}
    </div>
  );
}
