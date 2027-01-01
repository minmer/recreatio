/**
 * THE ONE SERMON PAGE IN THE WORKSPACE (2026-12-23) — opening a sermon from anywhere lands here.
 *
 * <code>
 *   header         the series picture (`pictureOfText`), where it belongs (structure › day › audience), title, date, liturgical
 *                  day and cycle, readings, audience, kinds, topics; origin / fiction / language; previous · next in the
 *                  structure; the same day for other audiences
 *   Konspekt
 *   deliveries     each a block (date, occasion, place — derived from the station when not written —, coverage); the chosen one
 *                  holds the ONE player of the page, its corrections at their times
 *   four views     Tafla · Transkrypt · Artykuł · Plan, on the same point ids; the chosen point and delivery stay in the
 *                  address (`sermonPath`) when the view changes; a moment rides after it (`?t=372`, `pageModel.ts`)
 *   materials, parallels · „Na ten dzień" (companions) · shared parts of the structure and the building blocks it takes ·
 *   the prepared plan and body (open only when written)
 * </code>
 *
 * Provides the `PlayerBus`: every view follows the one player (`usePlayerNow`) and asks it to play a stretch.
 */

import { useCiteHow } from '../../../library/cite/how';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Me } from '../../../core/me';
import type { Who } from '../../../core/session';
import { useT } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import type { MediaRef } from '../../../cogita/schema';
import { CORRECTION_KINDS, ids, itemsOf, MATERIAL_KINDS, PARALLEL_KINDS, str, TERM_KINDS, type LibEntry } from '../../../library/libraryKinds';
import { mediaOf } from '../../../library/music';
import type { SaveInput } from '../../../library/libraryStore';
import { viewPath } from '../../../routes';
import { countsLine, dateWords, timeText } from '../../sermon';
import { flatPlan, includersOf } from '../blocks';
import { TaflaView } from '../board/TaflaView';
import { companionsOf, type Companion } from '../companions';
import { litDayName } from '../litDay';
import { blockPath, sermonPath, sermonsPath, structurePath, topicPath, type SermonViewKind } from '../modes';
import { pictureOfText } from '../picture';
import { AccentScope, SeriesPicture } from '../pictures/SeriesPicture';
import { PlayerBusContext, usePlayerBus } from '../playerBus';
import { aroundOf, audienceLabel, kindLabel, sameReading, sermonOf, sharedAt, variantName, type Place, type Sermon } from '../sermonModel';
import { SermonPlayer } from '../SermonPlayer';
import { RecordingFacts, RecordingGaps } from '../recording/RecordingFacts';
import { measureRecordings, unmeasured } from '../recording/facts';
import { whereOf } from '../stations';
import type { SermonDesk } from '../useSermonDesk';
import { deliveryAt, defaultView, hasBoardsOf, momentInHash, pointRows, viewsOf, withMoment, type DeliveryAt, type PointRow } from './pageModel';
import { usePageBus } from './pagePlayer';
import { ArticleView, deliveryNames, Markup, NowBar, PlanView, PointPanel, TranscriptView, useArticle, ViewTabs } from './SermonViews';
import { TextFactsLine } from './TextFacts';
import { FinishBar } from '../../workshop/FinishBar';
import { AdditionsBox, CircleFills, CircleMark, readableNow, useCircles, useCombinedAll, useShowAs, writesIn } from '../../../library/CircleUi';
import { visitorData } from '../../../library/visitorSees';
import { PlaceOpen } from '../../../library/fetch/PlaceOpen';
import { isAnswered } from '../../openPoints';
import { DESK_WORDS } from '../../workshop/workshopModel';
import { isContext, notesByPoint, passageAt } from '../context';
import { ContextNote, ContextNow, type CopySource } from './ContextNote';
import { noteDelivery, notePlaced, pageWork, withNotes, type PageWork } from './pageWork';

/* 2026-12-28 — the walk through the boards of a base: a part of its own, only for a text that names some */
const SermonBoards = lazy(() => import('../../../cogita/boards/ui/SermonBoards'));

/** The page as another reader sees it („Show as …”): nothing to change; for a visitor what `visitorSees.ts` decides. */
const asVisitor = (e: LibEntry): LibEntry => ({ ...e, data: visitorData(e.kind, e.data) });

export function SermonView({ desk: given, textId, view, point, delivery }: { desk: SermonDesk; me: Me; who: Who; textId: string; view: SermonViewKind | null; point: string | null; delivery: string | null }) {
  const t = useT();
  const { store } = given;
  const revision = store.revision;
  const sets = useCircles(store);
  const show = useShowAs();
  const here = given.library.libraryId;
  const as = show !== null && sets.setOf(here).includes(show.here.toLowerCase()) ? show.as : null;
  const desk = useMemo<SermonDesk>(() => (as === null ? given : { ...given, library: { ...given.library, writes: false } }), [given, as]);
  const entry = store.get(textId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sermon = useMemo(() => desk.byId.get(textId) ?? (entry?.kind === 'text' ? sermonOf(entry, store, desk.dayOf) : null), [desk.byId, textId, entry, store, revision, desk.dayOf]);
  const seen = useMemo<Sermon | null>(() => {
    if (sermon === null || as === null) return sermon;
    if (!readableNow(sets, here, show)((sermon.text as { libraryId?: string }).libraryId ?? here)) return null;
    if (as !== 'visitor') return sermon;
    return { ...sermon, text: asVisitor(sermon.text), deliveries: sermon.deliveries.map(asVisitor), main: sermon.main === null ? null : asVisitor(sermon.main) };
  }, [sermon, as, sets, here, show]);
  if (seen === null) {
    return (
      <div className="sm-pg sm-pg-missing">
        <p className="wk-empty">{t('sermonPage.missing')}</p>
        <p><a className="wk-link" href={viewPath('scriptorium', desk.library.libraryId, 'kazania')}>{t('sermonPage.toHome')}</a></p>
      </div>
    );
  }
  return <Page key={textId} desk={desk} sermon={seen} view={view} point={point} delivery={delivery} visitor={as === 'visitor'} />;
}

function Page({ desk, sermon, view, point, delivery, visitor }: { desk: SermonDesk; sermon: Sermon; view: SermonViewKind | null; point: string | null; delivery: string | null; visitor: boolean }) {
  const t = useT();
  const { store, library } = desk;
  const lib = library.libraryId;
  const revision = store.revision;
  const text = sermon.text;

  /* The chosen point and delivery: from the address, changed here without a new history step. */
  const [chosen, setChosen] = useState<string | null>(point);
  const [said, setSaid] = useState<string | null>(delivery);
  useEffect(() => { setChosen(point); }, [point]);
  useEffect(() => { setSaid(delivery); }, [delivery]);
  const [hit, setHit] = useState<number | null>(() => (typeof window === 'undefined' ? null : momentInHash(window.location.hash)));
  useEffect(() => {
    const on = () => setHit(momentInHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const shown: SermonViewKind = view ?? (hit !== null ? 'transkrypt' : defaultView(text, sermon.deliveries));
  const at = useCallback((v: SermonViewKind | null, p: string | null, d: string | null) => sermonPath(lib, text.id, v, p, d), [lib, text.id]);
  const remember = (p: string | null, d: string | null) => { try { window.history.replaceState(window.history.state, '', at(view, p, d)); } catch { /* the address stays */ } };
  const choosePoint = useCallback((p: string | null) => { setChosen(p); setHit(null); remember(p, said); }, // eslint-disable-line react-hooks/exhaustive-deps
    [said, view, at]);
  const chooseDelivery = useCallback((d: string) => { setSaid(d); remember(chosen, d); }, // eslint-disable-line react-hooks/exhaustive-deps
    [chosen, view, at]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const flat = useMemo(() => flatPlan(text, store, { keepSkipped: true }), [text, store, revision]);
  const dels = useMemo(() => { const order = flat.map((p) => p.id); return sermon.deliveries.map((d) => deliveryAt(d, order)); }, [flat, sermon.deliveries]);
  const rows = useMemo(() => pointRows(flat, dels), [flat, dels]);
  const rowMap = useMemo(() => new Map(rows.map((r) => [r.point.id, r])), [rows]);
  const names = useMemo(() => deliveryNames(sermon.deliveries, t), [sermon.deliveries, t]);
  const art = useArticle(str(text.data, 'body'), store, useCiteHow(text, store));
  const pb = usePageBus(sermon.deliveries, said, chooseDelivery);
  const current = dels.find((d) => d.delivery.id === pb.delivery?.id) ?? null;
  const openFile = useCallback((ref: MediaRef) => store.openFile(ref), [store]);
  const blobOf = useCallback((ref: MediaRef) => store.fileBlob(ref), [store]);
  /*
   * 2026-12-26 — length and SHA-256 of a recording that lay here before: counted when its author plays it, and written at its file where the
   * recording lies (a measure of the file, no word of anybody). Not while the device saves data; the button does it at once.
   */
  const said1 = pb.delivery;
  const saidHome = ((said1 as { libraryId?: string } | null)?.libraryId ?? lib);
  const measures = said1 !== null && library.writes && (saidHome === lib || writesIn(saidHome));
  const measureNow = useCallback((d: LibEntry) => {
    const at = store.homeOf(d.id);
    return at === undefined ? Promise.resolve(false) : import('../../../cogita/media/mediaFacts').then((m) => measureRecordings(at, d.id, (blob, name) => m.mediaFacts(blob, name)));
  }, [store]);
  const heard = pb.onPlaying;
  const onPlaying = useCallback((on: boolean) => {
    heard(on);
    const saves = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (on && measures && said1 !== null && !saves && unmeasured(said1.data).length > 0) void measureNow(said1).catch(() => undefined);
  }, [heard, measures, said1, measureNow]);


  /* 2026-12-26 — written only where it lies: a text of a wider circle is read here, never saved here (rule 2) */
  const home = ((text as { libraryId?: string }).libraryId ?? lib).toLowerCase();
  const author = library.writes && store.own(text.id) !== undefined;
  const things = useMemo(() => [text, ...sermon.deliveries], [text, sermon.deliveries]);
  const added = useCombinedAll(things, lib, store);
  const work = useMemo(() => pageWork(text, sermon.deliveries, home, library.writes && (author || writesIn(home)), added), [text, sermon.deliveries, home, library.writes, author, added]);
  const contexts = useMemo(() => new Map([...work.corrections].map(([id, list]) => [id, list.map((c) => c.what).filter(isContext)])), [work]);
  const contextPoints = useMemo(() => notesByPoint(dels, (id) => contexts.get(id) ?? []), [dels, contexts]);
  /* a search hit's moment: the recording is fetched and starts there — near a context note at the beginning of its passage */
  const pbDelivery = pb.delivery?.id ?? null;
  const play = pb.bus.play;
  const passage = useMemo(() => (hit === null || current === null ? null : passageAt(contexts.get(current.delivery.id) ?? [], current.segments, hit)), [hit, current, contexts]);
  const from = passage?.from ?? hit;
  useEffect(() => { if (from !== null && pbDelivery !== null) play(pbDelivery, from); }, [from, pbDelivery, play]);
  const source: CopySource = {
    title: sermon.title, date: dateWords(str(current?.delivery.data ?? {}, 'date') || sermon.date, t.lang),
    link: (s) => `${window.location.origin}${window.location.pathname}${withMoment(at('transkrypt', null, current?.delivery.id ?? null), s)}`
  };
  const fromOf = useMemo(() => new Map<object, string>([...work.notes, ...work.points, ...[...work.corrections.values()].flat()].map((m) => [m.what, m.from])), [work]);
  const mark = useCallback((what: object): ReactNode => { const from = fromOf.get(what); return from === undefined || from === home ? null : <CircleMark libraryId={from} />; }, [fromOf, home]);
  /* the notes of every circle are drawn on the board of a text that is only read here; on my own only its own (the board saves) */
  const boardText = useMemo(() => (author || work.notes.length === 0 ? text : withNotes(text, work.notes)), [author, text, work.notes]);
  const save = useCallback((inputs: readonly SaveInput[]) => desk.save(inputs), [desk]);
  const hrefOf = useCallback((what: { readonly kind: 'text' | 'block' | 'entry'; readonly id: string; readonly point?: string }) =>
    (what.kind === 'block' ? blockPath(lib, what.id) : what.kind === 'text' ? sermonPath(lib, what.id, null, what.point ?? null) : null), [lib]);
  const row = chosen === null ? undefined : rowMap.get(chosen);
  const blockOf = (r: PointRow) => {
    const id = r.point.include ?? r.point.block?.id ?? null;
    if (id === null) return null;
    return { title: r.point.include !== null ? r.point.text : r.point.block?.title ?? '', href: blockPath(lib, id), used: includersOf(id, store).length };
  };
  const notes = row === undefined ? null : work.notes.map((n) => n.what).filter((n) => n.point === row.point.id);
  const rowPoints = row === undefined ? [] : work.points.map((p) => p.what).filter((p) => p.at !== null && row.cells.some((c) => c.delivery === p.delivery && c.stretch !== null && p.at! >= c.stretch.from && (c.stretch.to === null || p.at! < c.stretch.to)));
  const saidHere = current?.delivery.id ?? null;
  const transcriptWork = {
    corrections: (work.corrections.get(saidHere ?? '') ?? []).map((c) => c.what),
    points: work.points.map((p) => p.what).filter((p) => p.delivery === saidHere),
    notes: work.notes.map((n) => n.what).filter((n) => noteDelivery(n, sermon.deliveries) === saidHere),
    mark
  };
  /* what stands at its place on this page is not said a second time in „Added in other circles" */
  const placed = (key: string, item: Record<string, unknown>): boolean =>
    key === 'questions' ? !isAnswered(item) : key === 'corrections' ? true : key === 'improve' && (str(item, 'state') === 'done' || str(item, 'state') === 'dropped' || notePlaced({ point: str(item, 'point').trim(), at: str(item, 'at').trim(), delivery: str(item, 'delivery').trim() }, (id) => rowMap.has(id), sermon.deliveries));
  const sermonAt = useCallback((of: { readonly id: string; readonly sermon: string }, s: number) => withMoment(sermonPath((store.homeOf(of.sermon) ?? store).libraryId, of.sermon, 'tafla', null, of.id), s), [store]);
  const withBoards = (tafla: ReactNode): ReactNode => (!hasBoardsOf(text) ? tafla : (
    <Suspense fallback={<Loading />}>
      <SermonBoards text={text} deliveries={sermon.deliveries} delivery={pbDelivery} store={store} look={store} sermon={sermonAt} visitor={visitor} fallback={tafla} />
    </Suspense>
  ));
  const empty = (words: string, write: boolean): ReactNode => (
    <>
      <p className="wk-empty">{words}</p>
      {write && author && <p><a className="wk-link" href={viewPath('scriptorium', lib, text.id)}>{t('sermonPage.prepared.write')}</a></p>}
    </>
  );

  return (
    <PlayerBusContext.Provider value={pb.bus}>
      <AccentScope at={pictureOfText(text, sermon.places, store)} className="sm-pg">
        <article className="sm-pg-page" data-sermon-page={text.id} data-sermon-view={shown}>
          {/* 2026-12-25 (Circles) — what the readable narrower circles put into the named places of this text */}
          <CircleFills entry={text} here={desk.library.libraryId} store={store}>
          <Header desk={desk} sermon={sermon} openFile={openFile} />

          <Konspekt sermon={sermon} desk={desk} />

          <StillOpen groups={work.groups} home={home} />

          <Deliveries desk={desk} sermon={sermon} work={work} mark={mark} leaveOut={placed} dels={dels} names={names} pointCount={flat.filter((p) => !p.skipped && p.kind !== 'block').length}
            chosenId={pb.delivery?.id ?? null} onChoose={chooseDelivery} transcriptHref={(d) => at('transkrypt', chosen, d)}
            player={pb.delivery === null ? null : <><SermonPlayer data={pb.delivery.data} player={pb.player} openFile={openFile} onTime={pb.onTime} onPlaying={onPlaying} /><ContextNow d={current} notes={contexts.get(pb.delivery.id) ?? []} passage={passage} look={store} prefix="spg-x-" />
              <RecordingGaps data={pb.delivery.data} onSeek={(s) => { pb.player.seek(s); }} />
              <RecordingFacts data={pb.delivery.data} openFile={openFile} blobOf={blobOf} {...(measures ? { measure: () => measureNow(pb.delivery!) } : {})} />
              <p className="sm-links"><a className="wk-link" href={viewPath('library', 'polka', 'zdanie')} data-sermon-sentence="">{t('sentence.entrance')}</a></p></>} />

          <section className="sm-pg-middle" aria-label={t('sermonPage.views.label')} data-sermon-part="views">
            <ViewTabs view={shown} href={(v) => at(v, chosen, said)} only={viewsOf(text, sermon.deliveries)} />
            <NowBar dels={dels} names={names} rows={rowMap} onPoint={choosePoint} />
            <div className={shown === 'tafla' ? 'sm-pg-view is-tafla' : row === undefined ? 'sm-pg-view' : 'sm-pg-view has-panel'}>
              <div className="sm-pg-view-main">
                {shown === 'tafla' ? (
                  withBoards(<TaflaView text={boardText} look={store} deliveries={sermon.deliveries} point={chosen} onPoint={choosePoint} author={author || work.notes.length > 0}
                    {...(author ? { save } : {})} openFile={openFile} hrefOf={hrefOf} contexts={contextPoints} />)
                ) : shown === 'transkrypt' ? (
                  <>
                    {sermon.deliveries.length > 1 && <DeliverySwitch dels={dels} names={names} chosenId={current?.delivery.id ?? null} href={(d) => at('transkrypt', chosen, d)} />}
                    <TranscriptView d={current} rows={rowMap} chosen={chosen} onPoint={choosePoint} hit={hit} look={store} prefix="spg-t-" work={transcriptWork} source={source} empty={empty(t('sermonPage.transcript.empty'), false)} />
                  </>
                ) : shown === 'artykul' ? (
                  <ArticleView art={art} rows={rowMap} dels={dels} chosen={chosen} onPoint={choosePoint} look={store} prefix="spg-a-" author={author} empty={empty(t('sermonPage.article.empty'), true)} />
                ) : (
                  <PlanView rows={rows} dels={dels} names={names} chosen={chosen} onPoint={choosePoint} drawPoint={(r) => <Markup source={r.point.text} look={store} prefix={`spg-p-${r.point.id}-`} />} contexts={contextPoints} look={store}
                    empty={empty(sermon.deliveries.length > 0 ? t('sermonPage.plan.emptyRecorded') : t('sermonPage.plan.empty'), true)} />
                )}
              </div>
              {shown !== 'tafla' && row !== undefined && (
                <PointPanel row={row} dels={dels} names={names} art={art} notes={notes} points={rowPoints} mark={mark} contexts={contextPoints.get(row.point.id) ?? []} look={store} block={blockOf(row)} onClose={() => choosePoint(null)} />
              )}
            </div>
          </section>

          <AdditionsBox entry={text} here={desk.library.libraryId} store={store} leaveOut={placed} />
          <MaterialsAndParallels desk={desk} sermon={sermon} openFile={openFile} />
          <Companions desk={desk} sermon={sermon} openFile={openFile} />
          <SharedParts desk={desk} sermon={sermon} blocks={flat.filter((p) => p.include !== null).map((p) => ({ id: p.include!, title: p.text, point: p.id }))} />
          <Prepared desk={desk} sermon={sermon} points={flat.length} />
          </CircleFills>
        </article>
      </AccentScope>
    </PlayerBusContext.Provider>
  );
}

/* -- Header ---------------------------------------------------------------------------------------------------------------------- */

function Header({ desk, sermon, openFile }: { desk: SermonDesk; sermon: Sermon; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const { store, library } = desk;
  const lib = library.libraryId;
  const text = sermon.text;
  const d = text.data;
  const picture = pictureOfText(text, sermon.places, store);
  const setPicture = (owner: string, value: Record<string, unknown> | null) => {
    const e = store.get(owner);
    if (e === undefined) return;
    const data: Record<string, unknown> = { ...e.data };
    if (value === null) delete data.picture; else data.picture = value;
    void desk.save([{ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data }]);
  };
  const day = sermon.litDay === '' ? '' : litDayName(sermon.litDay, sermon.litTitle);
  const dates = [...new Set(sermon.deliveries.map((x) => str(x.data, 'date')).filter((x) => x !== ''))];
  const when = (dates.length === 0 ? [sermon.date].filter((x) => x !== '') : dates).map((x) => dateWords(x, t.lang)).join(' · ');
  const projectLang = sermon.places.map((p) => str(store.get(p.model.project.id)?.data ?? p.model.project.data, 'lang')).find((x) => x !== '') ?? '';
  return (
    <header className="sm-pg-head">
      {picture !== null && <SeriesPicture at={picture} size="header" openFile={openFile} title={sermon.title} {...(library.writes ? { onSet: setPicture } : {})} />}
      {sermon.places.map((p) => <Crumbs key={p.node.id} place={p} desk={desk} />)}
      <h1 className="lib-title sm-pg-title">{sermon.title || t('sermonPage.untitled')}</h1>
      {str(d, 'subtitle') !== '' && <p className="lib-subtitle">{str(d, 'subtitle')}</p>}
      <p className="lib-meta sm-pg-when">
        {[when, day, sermon.litCycle === '' ? '' : t('sermonPage.head.cycle', { cycle: sermon.litCycle })].filter((x) => x !== '').join(' · ')}
      </p>
      {sermon.readings !== '' && <p className="lib-readings sm-pg-readings"><span>{t('sermonPage.head.readings')}</span> {sermon.readings}</p>}
      {sermon.readings !== '' && <PlaceOpen text={sermon.readings} />}
      {(sermon.audience.length + sermon.kinds.length + sermon.topics.length) > 0 && (
        <div className="sm-marks sm-pg-chips" role="group" aria-label={t('sermonPage.head.tags')}>
          {sermon.audience.map((a) => <span key={`a-${a}`} className="ui-tag sm-pg-chip is-audience">{audienceLabel(a)}</span>)}
          {sermon.kinds.map((k) => <span key={`k-${k}`} className="ui-tag sm-pg-chip">{kindLabel(k)}</span>)}
          {sermon.topics.map((k) => <a key={`t-${k}`} className="ui-tag sm-pg-chip is-topic" href={topicPath(lib, k)}>{k}</a>)}
        </div>
      )}
      <TextFactsLine data={d} look={store} prefix="spg-h-" fallbackLang={projectLang} />
      {sermon.places.map((p) => <Around key={p.node.id} place={p} desk={desk} />)}
      {/* 2026-12-25 — „Gotowe" and „Nowa wersja" (workshop/FinishBar.tsx) */}
      {library.writes && <p className="sm-pg-quiet"><a className="wk-link" href={viewPath('scriptorium', lib, text.id)} data-sermon-edit="">{t('workshop.page.edit')}</a></p>}
      <FinishBar ring={desk.me.ring} store={store} library={library} entry={store.get(text.id) ?? text} />
    </header>
  );
}

/** Where it belongs: the structure › its day › its audience. */
function Crumbs({ place, desk }: { place: Place; desk: SermonDesk }) {
  const t = useT();
  const project = desk.store.get(place.model.project.id) ?? place.model.project;
  const steps = place.path.map((n) => {
    const up = n.parent === null ? undefined : place.model.nodes.get(n.parent);
    return up !== undefined && up.split !== '' && n.variant !== '' ? variantName({ model: place.model, node: n }) : n.title;
  }).filter((x) => x !== '');
  return (
    <nav className="sm-pg-crumbs" aria-label={t('sermonPage.head.where')}>
      <a className="wk-link" href={structurePath(desk.library.libraryId, project.id)}>{str(project.data, 'title') || t('sermonPage.untitled')}</a>
      {steps.map((s, i) => <span key={i} className="sm-pg-crumb"><span aria-hidden="true"> › </span>{s}</span>)}
    </nav>
  );
}

/** Previous / next in the structure, the same day for other audiences. */
function Around({ place, desk }: { place: Place; desk: SermonDesk }) {
  const t = useT();
  const lib = desk.library.libraryId;
  const a = aroundOf(place, desk.store, (id) => desk.store.get(id) !== undefined);
  const title = (id: string | null) => (id === null ? '' : str(desk.store.get(id)?.data ?? {}, 'title') || t('sermonPage.untitled'));
  const back = a.previous?.text ?? null;
  const next = a.next?.text ?? null;
  if (back === null && next === null && a.sameStep.length === 0 && a.position === null) return null;
  return (
    <div className="sm-pg-around">
      {a.position !== null && <span className="lib-meta">{t('sermonPage.head.position', { level: a.position.level || t('sermonPage.head.part'), index: a.position.index, count: a.position.count })}</span>}
      {(back !== null || next !== null) && (
        <p className="sm-pg-moves">
          {back !== null && <a className="sm-move is-back" href={sermonPath(lib, back)}><small>{t('sermonPage.head.previous')}</small> ‹ {title(back)}</a>}
          {next !== null && <a className="sm-move is-next" href={sermonPath(lib, next)}><small>{t('sermonPage.head.next')}</small> {title(next)} ›</a>}
        </p>
      )}
      {a.sameStep.length > 0 && (
        <p className="sm-pg-same">
          <span>{t('sermonPage.head.sameDay')}</span>{' '}
          {a.sameStep.map((n, i) => <span key={n.id}>{i > 0 && ' · '}<a className="wk-link" href={sermonPath(lib, n.text!)}>{variantName({ model: place.model, node: n }) || title(n.text)}</a></span>)}
        </p>
      )}
    </div>
  );
}

/* -- Konspekt -------------------------------------------------------------------------------------------------------------------- */

function Konspekt({ sermon, desk }: { sermon: Sermon; desk: SermonDesk }) {
  const t = useT();
  const k = str(sermon.text.data, 'konspekt').trim();
  const summary = str(sermon.text.data, 'summary').trim() || str(sermon.main?.data ?? {}, 'summary').trim();
  if (k === '' && summary === '') {
    return desk.library.writes ? <p className="sm-pg-part sm-pg-quiet"><a className="wk-link" href={sermonsPath(desk.library.libraryId, 'describe', sermon.id)}>{t('sermonPage.konspekt.add')}</a></p> : null;
  }
  return (
    <section className="sm-pg-part" data-sermon-part="konspekt">
      <h2 className="lib-section">{k === '' ? t('sermonPage.konspekt.summary') : t('sermonPage.konspekt.title')}</h2>
      {k === '' ? <p>{summary}</p> : <div className="lib-body"><Markup source={k} look={desk.store} prefix="spg-k-" /></div>}
    </section>
  );
}

/* -- Still open ------------------------------------------------------------------------------------------------------------------ */

/** What is open on this sermon, per circle, with the numbers of that circle's desk — and the way there. */
function StillOpen({ groups, home }: { groups: PageWork['groups']; home: string }) {
  const t = useT();
  const bus = usePlayerBus();
  if (groups.length === 0) return null;
  return (
    <section className="sm-pg-part" data-sermon-part="open">
      <h2 className="lib-section">{t('sermonPage.work.title')}</h2>
      {groups.map((g) => (
        <details key={g.from} className="wk-fold" data-sermon-open={`${g.points.length}:${g.check}`} data-sermon-open-context={g.context}>
          <summary>
            {[g.points.length === 0 ? '' : t('sermonPage.work.points', { count: g.points.length }), g.check === 0 ? '' : t('sermonPage.work.check', { count: g.check }), g.context === 0 ? '' : t('sermonPage.work.context', { count: g.context })].filter((x) => x !== '').join(' · ')}
            {g.from !== home && <> <CircleMark libraryId={g.from} /></>}
          </summary>
          <div className="sm-pg-notes"><ul>
            {g.points.map((p, i) => (
              <li key={`${p.id}-${i}`}>
                {p.at !== null && p.delivery !== null && <button type="button" className="lib-mark-time" onClick={() => bus?.play(p.delivery!, p.at!)} aria-label={t('sermonPage.transcript.playFrom', { time: timeText(p.at) })}>▶ {timeText(p.at)}</button>}{' '}{p.text}
              </li>
            ))}
          </ul></div>
          <p><a className="wk-link" href={viewPath('scriptorium', g.from, 'warsztat', g.points.length > 0 ? DESK_WORDS.decide : g.check > 0 ? DESK_WORDS.corrections : DESK_WORDS.context)}>{t('sermonPage.work.desk')}</a></p>
        </details>
      ))}
    </section>
  );
}

/* -- Deliveries ------------------------------------------------------------------------------------------------------------------ */

function Deliveries({ desk, sermon, work, mark, leaveOut, dels, names, pointCount, chosenId, onChoose, transcriptHref, player }: {
  desk: SermonDesk;
  sermon: Sermon;
  work: PageWork;
  mark: (what: object) => ReactNode;
  leaveOut: (key: string, item: Record<string, unknown>) => boolean;
  dels: readonly DeliveryAt[];
  names: ReadonlyMap<string, string>;
  pointCount: number;
  chosenId: string | null;
  onChoose: (id: string) => void;
  transcriptHref: (deliveryId: string) => string;
  player: ReactNode;
}) {
  const t = useT();
  const bus = usePlayerBus();
  const lib = desk.library.libraryId;
  if (dels.length === 0) {
    return (
      <section className="sm-pg-part" data-sermon-part="deliveries">
        <h2 className="lib-section">{t('sermonPage.delivery.title', { count: 0 })}</h2>
        <p className="wk-empty">{t('sermonPage.delivery.none')}</p>
        {desk.library.writes && <p><a className="wk-link" href={sermonsPath(lib, 'describe', sermon.id)}>{t('sermonPage.delivery.add')}</a></p>}
      </section>
    );
  }
  return (
    <section className="sm-pg-part" data-sermon-part="deliveries">
      <h2 className="lib-section">{t('sermonPage.delivery.title', { count: dels.length })}</h2>
      <ul className="sm-pg-dels">
        {dels.map((d) => {
          const data = d.delivery.data;
          const on = d.delivery.id === chosenId;
          const where = whereOf(data, desk.stations, { date: str(data, 'date') });
          const counts = countsOf(d, pointCount);
          const all = (work.corrections.get(d.delivery.id) ?? []).map((c) => c.what);
          const corrections = all.filter((c) => !isContext(c));
          const context = all.filter(isContext);
          const hasText = d.segments.length > 0;
          return (
            <li key={d.delivery.id} className={on ? 'sm-pg-del is-on' : 'sm-pg-del'} data-sermon-delivery={d.delivery.id}>
              <div className="sm-pg-del-head">
                <strong className="sm-pg-del-name">{names.get(d.delivery.id)}</strong>
                <span className="lib-meta">
                  {[str(data, 'date') === '' ? '' : dateWords(str(data, 'date'), t.lang), where.place === '' ? '' : where.derived ? t('sermonPage.delivery.derived', { place: where.place }) : where.place,
                    str(data, 'lang') === '' ? '' : str(data, 'lang').toUpperCase(), str(data, 'duration')].filter((x) => x !== '').join(' · ')}
                </span>
                {counts !== '' && <span className="sm-pg-del-counts">{counts}</span>}
              </div>
              {on ? (
                <div className="sm-pg-del-open">
                  {player}
                  {hasText && <p className="sm-pg-del-links"><a className="wk-link" href={transcriptHref(d.delivery.id)}>{t('sermonPage.delivery.transcript')}</a></p>}
                  {corrections.length > 0 && (
                    <div className="sm-pg-fixes">
                      <h3 className="lib-h">{t('sermonPage.delivery.corrections', { count: corrections.length })}</h3>
                      <ul>
                        {corrections.map((c, i) => (
                          <li key={`${c.id}-${i}`}>
                            {c.at !== null && <button type="button" className="lib-mark-time" onClick={() => bus?.play(d.delivery.id, c.at!)} aria-label={t('sermonPage.transcript.playFrom', { time: timeText(c.at) })}>▶ {timeText(c.at)}</button>}{' '}
                            {c.kind !== '' && <span className="sm-correction-kind">{CORRECTION_KINDS.find((k) => k.value === c.kind)?.label ?? c.kind}</span>}{' '}
                            {c.was !== '' && <span className="sm-was">{c.was}</span>}{c.was !== '' && c.right !== '' && ' → '}{c.right !== '' && <span className="sm-right">{c.right}</span>}
                            {c.proposed && <span className="lib-meta"> · {t('sermonPage.work.toCheck')}</span>} {mark(c)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {context.length > 0 && (
                    <div className="sm-pg-fixes" data-sermon-contexts={context.length}>
                      <h3 className="lib-h">{t('sermonPage.delivery.context', { count: context.length })}</h3>
                      <ul>
                        {context.map((c, i) => (
                          <li key={`${c.id}-${i}`}>
                            {c.at !== null && <button type="button" className="lib-mark-time" onClick={() => bus?.play(d.delivery.id, c.at!)} aria-label={t('sermonPage.transcript.playFrom', { time: timeText(c.at) })}>▶ {timeText(c.at)}</button>}
                            <ContextNote note={c} look={desk.store} prefix={`spg-dc-${i}-`} extra={<>{c.proposed && <> · {t('sermonPage.work.toCheck')}</>} {mark(c)}</>} quote />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <AdditionsBox entry={d.delivery} here={lib} store={desk.store} leaveOut={leaveOut} />
                </div>
              ) : (
                <p className="sm-pg-del-links">
                  <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => onChoose(d.delivery.id)}>{t('sermonPage.delivery.choose')}</button>
                  {hasText && <a className="wk-link" href={transcriptHref(d.delivery.id)}>{t('sermonPage.delivery.transcript')}</a>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** „12 z 17 punktów · 3 krótko · 1 pominięty · 1 dodany". */
function countsOf(d: DeliveryAt, points: number): string {
  let said = 0; let short = 0; let skipped = 0;
  for (const c of d.coverage.values()) { if (c.state === 'said') said += 1; else if (c.state === 'short') short += 1; else if (c.state === 'skipped') skipped += 1; }
  const added = itemsOf(d.delivery.data, 'added').length;
  return countsLine({ points, said, short, skipped, open: Math.max(0, points - said - short - skipped), added });
}

/** In the Transkrypt view with several deliveries: which one. */
function DeliverySwitch({ dels, names, chosenId, href }: { dels: readonly DeliveryAt[]; names: ReadonlyMap<string, string>; chosenId: string | null; href: (id: string) => string }) {
  const t = useT();
  return (
    <nav className="wk-seg sm-pg-which" aria-label={t('sermonPage.delivery.which')}>
      {dels.map((d) => <a key={d.delivery.id} className={d.delivery.id === chosenId ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={d.delivery.id === chosenId ? 'true' : undefined} href={href(d.delivery.id)}>{names.get(d.delivery.id)}</a>)}
    </nav>
  );
}

/* -- Materials, parallels, companions ------------------------------------------------------------------------------------------------- */

const isCompanionItem = (m: Record<string, unknown>, desk: SermonDesk): boolean => {
  if (str(m, 'role').trim() !== '') return true;
  const target = desk.store.get(ids(m, 'ref')[0] ?? '');
  return target !== undefined && (target.kind === 'text' || target.kind === 'node');
};

function FileLink({ file, name, openFile }: { file: NonNullable<ReturnType<typeof mediaOf>>; name: string; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const open = () => {
    void openFile(file).then((url) => {
      if (url === null) { setFailed(true); return; }
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name ?? name;
      a.click();
    }, () => setFailed(true));
  };
  return <><button type="button" className="sm-way" onClick={open}>{name || file.name} ↓</button>{failed && <span className="wk-error"> {t('sermonPage.fileFailed')}</span>}</>;
}

function textHref(desk: SermonDesk, id: string): string {
  return desk.byId.has(id) || desk.texts.some((e) => e.id === id) ? sermonPath(desk.library.libraryId, id) : viewPath('scriptorium', desk.library.libraryId, id);
}

function MaterialsAndParallels({ desk, sermon, openFile }: { desk: SermonDesk; sermon: Sermon; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const { store } = desk;
  const materials = itemsOf(sermon.text.data, 'materials').filter((m) => !isCompanionItem(m, desk));
  const named = itemsOf(sermon.text.data, 'parallels').flatMap((p) => ids(p, 'ref').map((id) => ({ id, relation: PARALLEL_KINDS.find((k) => k.value === str(p, 'relation'))?.label ?? '', note: str(p, 'note') })));
  const known = new Set([sermon.id, ...named.map((n) => n.id)]);
  const reading = sameReading(sermon, desk.sermons).filter((s) => !known.has(s.id)).slice(0, 8);
  if (materials.length + named.length + reading.length === 0) return null;
  const titleOf = (id: string) => str(store.get(id)?.data ?? {}, 'title') || t('sermonPage.untitled');
  return (
    <section className="sm-pg-part" data-sermon-part="materials">
      {materials.length > 0 && (
        <>
          <h2 className="lib-section">{t('sermonPage.materials.title')}</h2>
          <ul className="sm-materials">
            {materials.map((m, i) => {
              const file = mediaOf(m.file);
              const target = store.get(ids(m, 'ref')[0] ?? '');
              const url = str(m, 'url').trim();
              const name = str(m, 'label').trim() || (target === undefined ? file?.name ?? url : store.title?.(target) ?? str(target.data, 'title'));
              const kind = MATERIAL_KINDS.find((k) => k.value === str(m, 'kind'))?.label ?? '';
              return (
                <li key={str(m, 'id') || i}>
                  {kind !== '' && <span className="sm-material-kind">{kind}</span>}{' '}
                  {/^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer noopener">{name} ↗</a>
                    : file !== null ? <FileLink file={file} name={name} openFile={openFile} />
                    : target !== undefined ? <a className="wk-link" href={viewPath('scriptorium', desk.library.libraryId, target.id)}>{name}</a>
                    : <span>{name}</span>}
                  {str(m, 'note') !== '' && <span className="lib-meta"> — {str(m, 'note')}</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {named.length + reading.length > 0 && (
        <>
          <h2 className="lib-section">{t('sermonPage.parallels.title')}</h2>
          <ul className="sm-materials">
            {named.map((n) => (
              <li key={`n-${n.id}`}>{n.relation !== '' && <span className="sm-material-kind">{n.relation}</span>} <a className="wk-link" href={textHref(desk, n.id)}>{titleOf(n.id)}</a>{n.note !== '' && <span className="lib-meta"> · {n.note}</span>}</li>
            ))}
            {reading.map((s) => (
              <li key={`r-${s.id}`}><span className="sm-material-kind">{s.date < sermon.date ? t('sermonPage.parallels.earlier') : t('sermonPage.parallels.later')}</span> <a className="wk-link" href={sermonPath(desk.library.libraryId, s.id)}>{s.title || t('sermonPage.untitled')}</a>
                {s.date !== '' && <span className="lib-meta"> · {dateWords(s.date, t.lang)}</span>}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** „Na ten dzień": what hangs on the day with a role — the booklet day, the card, the picture, the leaflet, the article. */
function Companions({ desk, sermon, openFile }: { desk: SermonDesk; sermon: Sermon; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const list = useMemo<Companion[]>(() => {
    const seen = new Set<string>();
    return (sermon.places.length === 0 ? [null] : sermon.places).flatMap((p) => companionsOf(sermon.text, p, desk.store)).filter((c) => { if (seen.has(c.key)) return false; seen.add(c.key); return true; });
  }, [sermon, desk.store]);
  if (list.length === 0) return null;
  return (
    <section className="sm-pg-part sm-pg-companions" data-sermon-part="companions">
      <h2 className="lib-section">{t('sermonPage.companions.title')}</h2>
      <ul className="sm-pg-comp-list">
        {list.map((c) => (
          <li key={c.key} className={c.proposed ? 'sm-pg-comp is-proposed' : 'sm-pg-comp'} data-sermon-companion={c.role}>
            {c.roleName !== '' && <span className="sm-material-kind">{c.roleName}</span>}{' '}
            {c.textId !== null ? <a className="wk-link" href={textHref(desk, c.textId)}>{c.label || t('sermonPage.untitled')}</a>
              : /^https?:\/\//i.test(c.url) ? <a href={c.url} target="_blank" rel="noreferrer noopener">{c.label || c.url} ↗</a>
              : c.file !== null ? <FileLink file={c.file} name={c.label} openFile={openFile} />
              : <span>{c.label}</span>}
            {c.ownerLevel !== 'text' && <span className="lib-meta"> · {c.ownerLevel === 'node' ? t('sermonPage.companions.ofDay') : t('sermonPage.companions.ofWhole')}</span>}
            {c.note !== '' && <span className="lib-meta"> — {c.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* -- Shared parts and blocks ------------------------------------------------------------------------------------------------------ */

function SharedParts({ desk, sermon, blocks }: { desk: SermonDesk; sermon: Sermon; blocks: readonly { readonly id: string; readonly title: string; readonly point: string }[] }) {
  const t = useT();
  const lib = desk.library.libraryId;
  const parts = useMemo(() => {
    const seen = new Set<string>();
    return sermon.places.flatMap((p) => sharedAt(p, desk.store).map((s) => ({ s, project: p.model.project.id }))).filter(({ s }) => { if (seen.has(s.id)) return false; seen.add(s.id); return true; });
  }, [sermon, desk.store]);
  if (parts.length === 0 && blocks.length === 0) return null;
  return (
    <section className="sm-pg-part sm-pg-sharedparts" data-sermon-part="shared">
      <h2 className="lib-section">{t('sermonPage.shared.title')}</h2>
      {parts.map(({ s, project }) => (
        <div key={s.id} className="sm-shared sm-pg-shared" data-sermon-shared={s.id}>
          <p className="sm-shared-of">{s.kind === 'project' ? t('sermonPage.shared.whole') : t('sermonPage.shared.part')} · <a className="wk-link" href={sermonsPath(lib, 'organize', project)}>{t('sermonPage.shared.edit')}</a></p>
          <h3 className="lib-h">{s.title || t('sermonPage.untitled')}</h3>
          {s.readings !== '' && <p className="lib-readings"><span>{t('sermonPage.head.readings')}</span> {s.readings}</p>}
          {s.readings !== '' && <PlaceOpen text={s.readings} />}
          {s.intro !== '' && <div className="lib-body"><Markup source={s.intro} look={desk.store} prefix={`spg-si-${s.id}-`} /></div>}
          {s.konspekt !== '' && <details className="wk-fold"><summary>{t('sermonPage.konspekt.title')}</summary><div className="lib-body"><Markup source={s.konspekt} look={desk.store} prefix={`spg-sk-${s.id}-`} /></div></details>}
          {s.terms.length > 0 && (
            <dl className="sm-terms">
              {s.terms.map((x) => <div key={x.term}><dt>{x.term}{(TERM_KINDS.find((k) => k.value === x.kind)?.label ?? '') !== '' && <small> {TERM_KINDS.find((k) => k.value === x.kind)?.label}</small>}</dt><dd>{x.says}</dd></div>)}
            </dl>
          )}
          {s.materials.length > 0 && <p className="lib-meta">{t('sermonPage.shared.materials', { count: s.materials.length })}</p>}
        </div>
      ))}
      {blocks.length > 0 && (
        <div className="sm-pg-blocks" data-sermon-part="blocks">
          <h3 className="lib-h">{t('sermonPage.shared.blocks')}</h3>
          <ul className="sm-materials">
            {blocks.map((b) => (
              <li key={`${b.point}-${b.id}`} data-sermon-block={b.id}>
                <a className="wk-link" href={blockPath(lib, b.id)}>{b.title || t('sermonPage.untitled')}</a>
                <span className="lib-meta"> · {t('sermonPage.panel.usedIn', { count: includersOf(b.id, desk.store).length })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* -- Prepared plan and body --------------------------------------------------------------------------------------------------------- */

/** Prominent only when written; a recorded sermon never opens on an empty plan. */
function Prepared({ desk, sermon, points }: { desk: SermonDesk; sermon: Sermon; points: number }) {
  const t = useT();
  const lib = desk.library.libraryId;
  const body = str(sermon.text.data, 'body').trim();
  const words = body === '' ? 0 : body.split(/\s+/).length;
  const written = points > 0 || words > 0;
  if (!written && !desk.library.writes) return null;
  return (
    <details className="sm-pg-part sm-pg-prepared" data-sermon-part="prepared" open={written}>
      <summary className="lib-section">{t('sermonPage.prepared.title')}</summary>
      <p className="lib-meta">{written ? [points > 0 ? t('sermonPage.prepared.points', { count: points }) : '', words > 0 ? t('sermonPage.prepared.words', { count: words }) : ''].filter((x) => x !== '').join(' · ') : t('sermonPage.prepared.none')}</p>
      {desk.library.writes && (
        <p className="sm-pg-del-links">
          <a className="wk-link" href={viewPath('scriptorium', lib, sermon.id)}>{t('sermonPage.prepared.write')}</a>
          <a className="wk-link" href={sermonsPath(lib, 'describe', sermon.id)}>{t('sermonPage.prepared.describe')}</a>
          <a className="wk-link" href={sermonsPath(lib, 'publish', sermon.id)}>{t('sermonPage.prepared.publish')}</a>
        </p>
      )}
    </details>
  );
}
