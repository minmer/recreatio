/**
 * THE LARGE SERMON OF THE GALLERY (2026-12-28; documentation/SCRIPTORIUM.md „The gallery of sermons") — its picture or, without one, its title as the
 * picture; one sentence; the recording at one press; its question and its board one press away. The board opens in place and follows the recording.
 */

import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useIssues } from '../../../cogita/boards/useIssues';
import { useT } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import { dateWords, timeText } from '../../sermon';
import { litDayName } from '../litDay';
import { usePageBus } from '../page/pagePlayer';
import { boardsOfText, issuesOfText } from '../passages/passages';
import { pictureOfText } from '../picture';
import { PlayerBusContext } from '../playerBus';
import type { Room } from '../room';
import { addressOf, HOME } from '../roomAddress';
import { correctionsOf, type Sermon } from '../sermonModel';
import type { OpenFile } from '../SermonPlayer';
import { accentOf, ShowPicture } from './ShowPicture';
import { lengthOf, placeOf, sentenceOf } from './showcaseModel';
import { leadOfRecording, StagePlayer } from './StagePlayer';
import { GoContext, toIssue, toSeries, toSermon, Way, type Patch } from './ways';

const SermonBoards = lazy(() => import('../../../cogita/boards/ui/SermonBoards'));

export function Stage({ sermon, room, openFile, strip, newest, level, quiet }: {
  sermon: Sermon;
  /** Everything published here (the board says where else a thought was said). */
  room: Room;
  openFile: OpenFile;
  /** One line: the title, the day, play. */
  strip: boolean;
  /** It stands here because it is the newest one. */
  newest: boolean;
  level: 'h2' | 'h3';
  quiet: boolean;
}) {
  const t = useT();
  const go = useContext(GoContext);
  const { text, places } = sermon;
  const [delivery, setDelivery] = useState<string | null>(null);
  const page = usePageBus(sermon.deliveries, delivery, setDelivery, text.data);
  const data = page.delivery?.data ?? text.data;
  const lead = useMemo(() => leadOfRecording(data), [data]);
  const picture = useMemo(() => pictureOfText(text, places, room.look), [text, places, room]);
  const place = useMemo(() => placeOf(sermon, room.look), [sermon, room]);
  const [board, setBoard] = useState(false);
  useEffect(() => { setBoard(false); setDelivery(null); }, [sermon.id]);

  const asked = useMemo(() => issuesOfText(text.data).filter((x) => !x.proposed).sort((a, b) => Number(a.role === 'side') - Number(b.role === 'side')).map((x) => x.issue), [text]);
  const one = useMemo(() => [{ entry: text }], [text]);
  const named = useIssues(one);
  const questions = asked.flatMap((id) => named.filter((i) => i.id === id)).slice(0, 2);
  const hasBoard = useMemo(() => boardsOfText(text.data).some((b) => !b.proposed), [text]);
  const notes = correctionsOf(data).filter((c) => !c.proposed).length;

  const { bus } = page;
  /* who was listening goes on listening there */
  const goesOn = useCallback((): Patch => { const now = bus.now(); return now.playing && now.delivery !== null ? { moment: Math.floor(now.seconds), delivery: now.delivery } : {}; }, [bus]);
  const given = useMemo(() => (board ? room.sermons.flatMap((s) => s.deliveries.map((x) => ({ text: s.text, delivery: x }))) : []), [board, room]);
  const at = useCallback((of: { readonly id: string; readonly sermon: string }, s: number) => addressOf({ ...HOME, open: of.sermon, delivery: of.id, moment: Math.floor(s) }), []);
  const issueWay = useCallback((id: string) => addressOf({ ...HOME, ...toIssue(id) }), []);

  const title = sermon.title || t('common.untitled');
  const Title = level;
  const length = lengthOf(sermon);
  const day = sermon.litDay === '' ? sermon.occasion : litDayName(sermon.litDay, sermon.litTitle);
  const when = [sermon.date === '' ? '' : dateWords(sermon.date, t.lang), day].filter((x) => x !== '');
  const to = toSermon(sermon.id);
  const name = <Title className="ss-title"><Way to={to} at={goesOn} className="ss-title-way" mark="lead">{title}</Way></Title>;
  const player = lead?.kind === 'sound' ? <StagePlayer key={`${sermon.id}:${page.delivery?.id ?? ''}`} track={lead.track} page={page} openFile={openFile} length={length} title={title} quiet={quiet} /> : null;

  if (strip) {
    return (
      <div className="ss-stage is-strip" data-show-stage={sermon.id}>
        <div className="ss-words">{name}<p className="ss-when">{when.map((x) => <span key={x}>{x}</span>)}</p></div>
        {player}
      </div>
    );
  }

  const accent = accentOf(picture);
  const says = sentenceOf(sermon);
  const credit = picture?.picture.credit ?? '';
  return (
    <PlayerBusContext.Provider value={bus}>
      <article className={`ss-stage ${accent.className}${picture === null ? ' is-words' : ''}`} style={accent.style} data-show-stage={sermon.id}>
        {picture !== null && (
          <div className="ss-seen">
            <Way to={to} at={goesOn} className="ss-seen-way" hidden><ShowPicture key={picture.picture.file?.file ?? ''} at={picture} openFile={openFile} className="ss-picture" said /></Way>
            {credit !== '' && <p className="ss-credit">{t('sermonPictures.picture.credit', { credit })}</p>}
          </div>
        )}
        <div className="ss-words">
          {place !== null && place.series !== '' ? (
            <p className="ss-over"><Way to={toSeries(places[0]!.model.project.id)} className="ss-over-way">{place.series}</Way>
              {place.count > 1 && <span>{place.level === '' ? t('sermonShowcase.part', { index: place.index, count: place.count }) : t('sermons.page.position', { level: place.level, index: place.index, count: place.count })}</span>}</p>
          ) : newest && <p className="ss-over">{t('sermonShowcase.newest')}</p>}
          {name}
          {when.length > 0 && <p className="ss-when">{when.map((x) => <span key={x}>{x}</span>)}</p>}
          {says !== '' && <p className="ss-says">{says}</p>}
          {player}
          {lead?.kind === 'sound' && notes > 0 && <p className="ss-notes"><Way to={to} at={goesOn} className="ss-quiet">{t('sermonShowcase.notes', { count: notes })}</Way></p>}
          <p className="ss-ways">
            {lead?.kind === 'picture' && <Way to={{ ...to, moment: 0 }} className="wk-btn">{t('sermonShowcase.watch')}{length !== null && ` · ${timeText(length)}`}</Way>}
            {lead?.kind === 'outside' && <a className="wk-btn" href={lead.track.url} target="_blank" rel="noopener noreferrer">{t(lead.track.kind === 'video' ? 'sermonShowcase.watchOutside' : 'sermonShowcase.listenOutside')}</a>}
            {hasBoard && <button type="button" className="wk-btn wk-btn-line" aria-expanded={board} onClick={() => setBoard((on) => !on)} data-show-board="">{t(board ? 'sermonShowcase.boardClose' : 'sermonShowcase.board')}</button>}
            <Way to={to} at={goesOn} className={lead === null ? 'wk-btn' : 'wk-btn wk-btn-line'}>{t('sermonShowcase.whole')}</Way>
          </p>
          {/* its lines are kept from the beginning: the names of the questions come from another base, later; an open board names them itself */}
          {asked.length > 0 && !board && (
            <p className={`ss-asks${asked.length > 1 ? ' is-two' : ''}`} data-show-asks={questions.length}>
              {questions.length > 0 && <span>{t('sermonShowcase.asks', { count: questions.length })}</span>}
              {questions.map((q) => <Way key={q.id} to={toIssue(q.id)} className="ss-ask">{q.name}</Way>)}
            </p>
          )}
        </div>
        {board && (
          <section className="ss-board" aria-label={t('sermonShowcase.board')}>
            <Suspense fallback={<Loading label={t('common.loading')} />}>
              <SermonBoards text={text} deliveries={sermon.deliveries} delivery={page.delivery?.id ?? null} look={room.look} given={given} openFile={openFile} sermon={at} issue={issueWay}
                fallback={<p className="ss-calm">{t('sermonShowcase.boardGone')} <button type="button" className="wk-link-btn" onClick={() => go(to)}>{t('sermonShowcase.whole')}</button></p>} />
            </Suspense>
          </section>
        )}
      </article>
    </PlayerBusContext.Provider>
  );
}
