/**
 * EIN KAZANIE LESEN UND HÖREN (2026-12-20) — für den Besucher und, dieselbe Zeichnung, als Vorschau vor dem Veröffentlichen.
 *
 * <code>
 *   Kopf            Titel, Tag, Czytania, Tags (jeder ein Weg zur gefilterten Liste), die Stelle in der Struktur
 *   Nagranie        Player und Transkript, die Zeiten springen; Berichtigungen stehen an ihrer Stelle im Transkript
 *   Konspekt        worum es ging
 *   Berichtigungen  alle, mit dem Weg zu ihrer Stelle
 *   Gemeinsames     was für die ganze Struktur gilt — gezeichnet als ihres, nicht als seines
 *   Materialien · Paralleles · der vorbereitete Text (zugeklappt) · Fussnoten und Quellen · weiter in der Struktur
 * </code>
 *
 * Die Fussnoten zählen über alles hinweg in genau dieser Reihenfolge (`countNotes` vor dem Zeichnen).
 *
 * 2026-12-23 — the same four views as the workspace page (Tafla, Transkrypt, Artykuł, Plan; `page/SermonViews.tsx`) without the
 * author's layers (no notes to improve, no proposals); the picture of its series as header; origin and fiction as one line under
 * the title. The page holds ONE player (`PlayerBusContext`); the views follow it. The transcript, the plan and the body now live
 * in the views (each with its own footnotes); the page counts the rest.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT, type T } from '../../core/i18n';
import { bibliography, workBehind } from '../../library/libraryCite';
import { references, yearLetters } from '../../library/cite/cite';
import { useCiteHow } from '../../library/cite/how';
import { CORRECTION_KINDS, ids, isWithheld, itemsOf, MATERIAL_KINDS, ownTitle, PARALLEL_KINDS, str, TERM_KINDS, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { parseMarkup, type Block } from '../../library/libraryMarkup';
import { Blocks, countNotes, MarkupLinks, NoteList, Segs, type MarkupLinkTo, type Notes } from '../../library/markupView';
import { mediaOf } from '../../library/music';
import { toast } from '../../ui/dialogs';
import { Loading } from '../../ui/Loading';
import { dateWords, timeText } from '../sermon';
import { OpenedEntry } from '../TextArticle';
import { flatPlan } from './blocks';
import { TaflaView } from './board/TaflaView';
import { litDayName } from './litDay';
import { isContext, notesByPoint, passageAt } from './context';
import type { SermonViewKind } from './modes';
import { ContextNote, ContextNow, type CopySource } from './page/ContextNote';
import { deliveryAt, defaultView, hasBoardsOf, pointRows, viewsOf } from './page/pageModel';
import { usePageBus } from './page/pagePlayer';
import { ArticleView, deliveryNames, Markup, NowBar, PlanView, PointPanel, TranscriptView, useArticle, ViewTabs } from './page/SermonViews';
import { TextFactsLine } from './page/TextFacts';
import { pictureOfText } from './picture';
import { AccentScope, SeriesPicture } from './pictures/SeriesPicture';
import { PlayerBusContext } from './playerBus';
import { RecordingFacts, RecordingGaps, type BlobOf } from './recording/RecordingFacts';
import type { Room, RoomFilter } from './room';
import { SermonPlayer, tracksOf, type OpenFile } from './SermonPlayer';
import { segmentsOf } from './transcript';
import { PlaceOpen } from '../../library/fetch/PlaceOpen';
import { aroundOf, audienceLabel, correctionsOf, kindLabel, sameReading, sharedAt, variantName, type Sermon, type SharedPart } from './sermonModel';

/* 2026-12-28 — the walk through the boards of a base: only for a text that names some */
const SermonBoards = lazy(() => import('../../cogita/boards/ui/SermonBoards'));

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;

/** Wohin ein Schritt auf dieser Seite führt. */
export interface SermonWays {
  readonly open: (sermonId: string) => void;
  readonly filter: (patch: Partial<RoomFilter>) => void;
  readonly delivery: (deliveryId: string) => void;
  /** Die Adresse dieses Kazanie — mit einer Stelle im Nagranie; ohne (Vorschau): kein Link zum Weitergeben. */
  readonly link?: (at: number | null) => string;
  /** 2026-12-26 — to „does this sentence stand here?" of the room; a preview has none. */
  readonly sentence?: () => void;
  /** 2026-12-28 — the addresses of a second of another sermon here, and of a question; a preview has none. */
  readonly at?: (sermonId: string, deliveryId: string, seconds: number) => string;
  readonly issue?: (id: string) => string;
}

const labelOf = (list: readonly { readonly value: string; readonly label: string }[], value: string): string => list.find((x) => x.value === value)?.label ?? '';
const hasRecordingHere = (data: EntryData): boolean => tracksOf(data).length > 0;
const titleOf = (id: string | null | undefined, room: Room): string => (id === null || id === undefined ? '' : room.sermons.find((s) => s.id === id)?.title ?? '');


export function SermonPage({ sermon, room, openFile, blobOf, ways, prefix, deliveryId = null, startAt = null, heading = 'h2', view = null, point = null, onWhere }: {
  sermon: Sermon;
  room: Room;
  openFile: OpenFile;
  /** The whole file, to be saved as it is; without it the player's address is read. */
  blobOf?: BlobOf;
  ways: SermonWays;
  prefix: string;
  deliveryId?: string | null;
  startAt?: number | null;
  heading?: 'h1' | 'h2';
  /** 2026-12-23 — the view and the chosen point, when the page that holds this one keeps them (else kept here). */
  view?: SermonViewKind | null;
  point?: string | null;
  onWhere?: (where: { readonly view: SermonViewKind; readonly point: string | null }) => void;
}) {
  const t = useT();
  const { look } = room;
  const revision = look.revision ?? 0;
  const d = sermon.text.data;
  const delivery = sermon.deliveries.find((x) => x.id === deliveryId) ?? sermon.main;
  const file = useCallback((ref: MediaRef) => openFile(room.fileOf(ref)), [openFile, room]);
  const choose = useCallback((id: string) => ways.delivery(id), [ways]);
  const pb = usePageBus(sermon.deliveries, delivery?.id ?? null, choose, d);
  const said = pb.delivery?.data ?? d;
  const player = pb.player;
  const [time, setTime] = useState<number | null>(startAt);
  const [opened, setOpened] = useState<LibEntry | null>(null);
  useEffect(() => { setOpened(null); }, [sermon.id]);
  /* 2026-12-26 — corrections first, then the context notes: two headings, never one count. A link near a note starts at its passage. */
  const corrections = useMemo(() => { const all = correctionsOf(said); return [...all.filter((c) => !isContext(c)), ...all.filter(isContext)]; }, [said]);
  const contexts = useMemo(() => corrections.filter(isContext), [corrections]);
  const passage = useMemo(() => (startAt === null ? null : passageAt(contexts, segmentsOf(str(said, 'transcript')), startAt)), [startAt, contexts, said]);
  const from = passage?.from ?? null;
  /* Ein Link auf eine Stelle: das Nagranie wird geholt und beginnt dort (eine fremde Seite öffnet sich nie von selbst). */
  const asked = useRef('');
  const hosted = tracksOf(said).some((x) => x.file !== null);
  const seekTo = player.seek;
  useEffect(() => {
    const key = `${sermon.id}:${startAt ?? ''}`;
    if (startAt === null || asked.current === key || !hosted) return;
    asked.current = key;
    seekTo(from ?? startAt);
  }, [sermon.id, startAt, from, hosted, seekTo]);
  const onTime = useCallback((s: number) => { pb.onTime(s); setTime(s); }, [pb]);

  /* 2026-12-23 — the four views on the point ids: the chosen view and point (kept by the holder when it says so). */
  const [ownView, setOwnView] = useState<SermonViewKind | null>(null);
  const [ownPoint, setOwnPoint] = useState<string | null>(null);
  useEffect(() => { setOwnView(null); setOwnPoint(null); }, [sermon.id]);
  const shown: SermonViewKind = view ?? ownView ?? (startAt !== null ? 'transkrypt' : defaultView(sermon.text, sermon.deliveries));
  const chosen = point ?? ownPoint;
  const setView = (v: SermonViewKind) => { setOwnView(v); onWhere?.({ view: v, point: chosen }); };
  const setPoint = useCallback((p: string | null) => { setOwnPoint(p); onWhere?.({ view: shown, point: p }); }, [onWhere, shown]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const flat = useMemo(() => flatPlan(sermon.text, look, { keepSkipped: true }), [sermon.text, look, revision]);
  const dels = useMemo(() => { const order = flat.map((p) => p.id); return sermon.deliveries.map((x) => deliveryAt(x, order)); }, [flat, sermon.deliveries]);
  const rows = useMemo(() => pointRows(flat, dels), [flat, dels]);
  const rowMap = useMemo(() => new Map(rows.map((r) => [r.point.id, r])), [rows]);
  const names = useMemo(() => deliveryNames(sermon.deliveries, t), [sermon.deliveries, t]);
  const how = useCiteHow(sermon.text, look);
  const art = useArticle(str(d, 'body'), look, how);
  const current = dels.find((x) => x.delivery.id === pb.delivery?.id) ?? null;
  const row = chosen === null ? undefined : rowMap.get(chosen);
  const contextPoints = useMemo(() => notesByPoint(dels, (id) => correctionsOf(dels.find((x) => x.delivery.id === id)?.delivery.data ?? {}).filter(isContext)), [dels]);
  const source: CopySource = { title: sermon.title, date: dateWords(str(said, 'date') || sermon.date, t.lang), link: (s) => ways.link?.(s) ?? '' };
  const picture = pictureOfText(sermon.text, sermon.places, look);
  const noHref = useCallback(() => null, []);

  const given = useMemo(() => room.sermons.flatMap((s) => s.deliveries.map((x) => ({ text: s.text, delivery: x }))), [room]);
  const sermonAt = useCallback((of: { readonly id: string; readonly sermon: string }, s: number) => ways.at?.(of.sermon, of.id, s) ?? null, [ways]);
  const withBoards = (tafla: ReactNode): ReactNode => (!hasBoardsOf(sermon.text) ? tafla : (
    <Suspense fallback={<Loading />}>
      <SermonBoards text={sermon.text} deliveries={sermon.deliveries} delivery={pb.delivery?.id ?? null} look={look} given={given} openFile={file} sermon={sermonAt} {...(ways.issue === undefined ? {} : { issue: ways.issue })} fallback={tafla} />
    </Suspense>
  ));

  const shared = useMemo(() => {
    const seen = new Set<string>();
    return sermon.places.flatMap((p) => sharedAt(p, look)).filter((s) => { if (seen.has(s.id)) return false; seen.add(s.id); return true; });
  }, [sermon, look]);

  /* EINMAL gelesen: die Fussnoten hängen an genau diesen Bäumen — in der Reihenfolge der Seite (Transkript, Plan und Treść
     zählen in ihren Ansichten). */
  const parsed = useMemo(() => ({
    konspekt: parseMarkup(str(d, 'konspekt')), corrections: corrections.map((c) => (isContext(c) ? [] : parseMarkup(c.right))),
    shared: shared.map((s) => ({ part: s, intro: parseMarkup(s.intro), konspekt: parseMarkup(s.konspekt), terms: s.terms.map((x) => parseMarkup(x.says)), materials: s.materials.map((m) => parseMarkup(str(m, 'note'))) })),
    materials: itemsOf(d, 'materials').map((m) => parseMarkup(str(m, 'note'))),
    further: parseMarkup(str(d, 'further'))
  }), [d, corrections, shared]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notes = useMemo(() => countNotes([
    parsed.konspekt, ...parsed.corrections, ...parsed.shared.flatMap((s) => [s.intro, s.konspekt, ...s.terms, ...s.materials]),
    ...parsed.materials, parsed.further
  ], look, how), [parsed, look, revision, how]);
  const sources = useMemo(() => {
    const named = [...itemsOf(d, 'materials'), ...shared.flatMap((s) => s.materials)].flatMap((m) => ids(m, 'ref')).map((id) => workBehind(look.get(id), look)).filter((w): w is LibEntry => w !== undefined);
    const works = [...notes.works, ...art.notes.works, ...named];
    return references(notes.how.style ?? 'notes', works, look, notes.how.style === 'authorYear' ? { ...notes.how, letters: yearLetters(works, look) } : notes.how);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, art, look, d, shared, revision]);

  const canJump = hasRecordingHere(said);
  const seek = canJump ? (seconds: number) => { player.seek(seconds); } : undefined;
  const links = useMemo<MarkupLinkTo>(() => ({ open: (e) => { if (e.kind === 'text' && room.has(e.id)) ways.open(e.id); else setOpened(e); } }), [room, ways]);
  const copy = (at: number | null) => {
    const href = ways.link?.(at);
    if (href === undefined) return;
    void navigator.clipboard?.writeText(href).then(() => toast(at === null ? t('sermons.page.linkCopied') : t('sermons.page.momentCopied', { time: timeText(at) }), { kind: 'ok' }), () => toast(href));
  };
  const H = heading;
  const day = sermon.litDay === '' ? '' : litDayName(sermon.litDay, sermon.litTitle);
  const draw = (blocks: readonly Block[], numbered: Notes | null = notes): ReactNode => <Blocks blocks={blocks} look={look} notes={numbered} prefix={prefix} />;
  const summary = str(said, 'summary') || str(d, 'summary');
  const projectLang = sermon.places.map((p) => str(look.get(p.model.project.id)?.data ?? p.model.project.data, 'lang')).find((x) => x !== '') ?? '';
  const hasViews = hasBoardsOf(sermon.text) || rows.length > 0 || dels.some((x) => x.segments.length > 0) || art.chunks.length > 0;

  return (
    <PlayerBusContext.Provider value={pb.bus}>
    <MarkupLinks.Provider value={links}>
      <AccentScope at={picture}>
      <article className="lib-article sm-page" data-sermon={sermon.id}>
        <header className="lib-article-head">
          {picture !== null && <SeriesPicture at={picture} size="header" openFile={file} title={sermon.title} />}
          <PlaceLines sermon={sermon} room={room} ways={ways} />
          <H className="lib-title">{sermon.title || t('common.untitled')}</H>
          {str(d, 'subtitle') !== '' && <p className="lib-subtitle">{str(d, 'subtitle')}</p>}
          <p className="lib-meta">{[str(said, 'date') === '' ? '' : dateWords(str(said, 'date'), t.lang), str(said, 'occasion') || sermon.occasion, str(said, 'place') || sermon.where].filter((x) => x !== '').join(' · ')}</p>
          <Marks sermon={sermon} day={day} ways={ways} />
          <TextFactsLine data={d} look={look} prefix={`${prefix}f-`} fallbackLang={projectLang} />
          {sermon.deliveries.length > 1 && (
            <label className="sm-which">
              <span>{t('sermons.page.which')}</span>
              <select value={pb.delivery?.id ?? ''} onChange={(e) => ways.delivery(e.target.value)}>
                {sermon.deliveries.map((x) => <option key={x.id} value={x.id}>{[names.get(x.id) ?? '', str(x.data, 'place')].filter(Boolean).join(' · ')}</option>)}
              </select>
            </label>
          )}
        </header>

        {canJump && (
          <section className="sm-said" aria-label={t('sermons.page.said')} data-sermon-part="recording">
            <SermonPlayer data={said} player={player} openFile={file} onTime={onTime} onPlaying={pb.onPlaying} />
            <ContextNow d={current} notes={contexts} passage={passage} look={look} prefix={`${prefix}x-`} />
            <RecordingGaps data={said} onSeek={(s) => { player.seek(s); }} />
            <RecordingFacts data={said} openFile={file} fileOf={room.fileOf} {...(blobOf === undefined ? {} : { blobOf })} />
            {ways.link !== undefined && (
              <p className="sm-links">
                <button type="button" className="wk-link-btn" onClick={() => copy(null)}>{t('sermons.page.copyLink')}</button>
                {ways.sentence !== undefined && <button type="button" className="wk-link-btn" onClick={ways.sentence} data-sermon-sentence="">{t('sentence.entrance')}</button>}
                {time !== null && time > 0 && <button type="button" className="wk-link-btn" onClick={() => copy(Math.floor(time))}>{t('sermons.page.copyMoment', { time: timeText(Math.floor(time)) })}</button>}
              </p>
            )}
          </section>
        )}

        {!canJump && ways.sentence !== undefined && <p className="sm-links"><button type="button" className="wk-link-btn" onClick={ways.sentence} data-sermon-sentence="">{t('sentence.entrance')}</button></p>}

        {hasViews && (
          <section className="sm-part sm-pg-middle" aria-label={t('sermonPage.views.label')} data-sermon-views="">
            <ViewTabs view={shown} onView={setView} only={viewsOf(sermon.text, sermon.deliveries)} />
            <NowBar dels={dels} names={names} rows={rowMap} onPoint={setPoint} />
            <div className={shown === 'tafla' ? 'sm-pg-view is-tafla' : row === undefined ? 'sm-pg-view' : 'sm-pg-view has-panel'}>
              <div className="sm-pg-view-main">
                {shown === 'tafla' ? (
                  withBoards(<TaflaView text={sermon.text} look={look} deliveries={sermon.deliveries} point={chosen} onPoint={setPoint} author={false} openFile={file} hrefOf={noHref} contexts={contextPoints} />)
                ) : shown === 'transkrypt' ? (
                  <TranscriptView d={current} rows={rowMap} chosen={chosen} onPoint={setPoint} hit={startAt} look={look} prefix={`${prefix}t-`} source={source} empty={<p className="wk-empty">{t('sermonPage.transcript.empty')}</p>} />
                ) : shown === 'artykul' ? (
                  <ArticleView art={art} rows={rowMap} dels={dels} chosen={chosen} onPoint={setPoint} look={look} prefix={`${prefix}a-`} empty={<p className="wk-empty">{t('sermonPage.article.emptyPublic')}</p>} />
                ) : (
                  <PlanView rows={rows} dels={dels} names={names} chosen={chosen} onPoint={setPoint} drawPoint={(r) => <Markup source={r.point.text} look={look} prefix={`${prefix}p-${r.point.id}-`} />} contexts={contextPoints} look={look}
                    empty={<p className="wk-empty">{t('sermonPage.plan.emptyPublic')}</p>} />
                )}
              </div>
              {shown !== 'tafla' && row !== undefined && (
                <PointPanel row={row} dels={dels} names={names} art={art} notes={null} contexts={contextPoints.get(row.point.id) ?? []} look={look} block={null} onClose={() => setPoint(null)} />
              )}
            </div>
          </section>
        )}

        {parsed.konspekt.length > 0 ? (
          <section className="sm-part" data-sermon-part="konspekt">
            <h3 className="lib-section">{t('sermons.page.konspekt')}</h3>
            <div className="lib-body">{draw(parsed.konspekt)}</div>
          </section>
        ) : summary !== '' && (
          <section className="sm-part" data-sermon-part="konspekt"><h3 className="lib-section">{t('sermons.page.summary')}</h3><p>{summary}</p></section>
        )}

        {contexts.length > 0 && (
          <section className="sm-part sm-corrections" data-sermon-part="context">
            <h3 className="lib-section">{t('sermons.page.context')}</h3>
            <ul>
              {contexts.map((c, i) => (
                <li key={c.id}>
                  {c.at !== null && (seek === undefined ? <span className="lib-mark-time">{timeText(c.at)}</span>
                    : <button type="button" className="lib-mark-time" onClick={() => seek(c.at!)} aria-label={t('scriptorium.sermon.playFrom', { time: timeText(c.at) })}>▶ {timeText(c.at)}</button>)}
                  <ContextNote note={c} look={look} prefix={`${prefix}cx${i}-`} quote />
                </li>
              ))}
            </ul>
          </section>
        )}

        {corrections.length > contexts.length && (
          <section className="sm-part sm-corrections" data-sermon-part="corrections">
            <h3 className="lib-section">{t('sermons.page.corrections')}</h3>
            <ul>
              {corrections.map((c, i) => !isContext(c) && (
                <li key={c.id}>
                  <p className="sm-correction-head">
                    {c.at !== null && (seek === undefined ? <span className="lib-mark-time">{timeText(c.at)}</span>
                      : <button type="button" className="lib-mark-time" onClick={() => seek(c.at!)} aria-label={t('scriptorium.sermon.playFrom', { time: timeText(c.at) })}>▶ {timeText(c.at)}</button>)}
                    {c.kind !== '' && <span className="sm-correction-kind">{labelOf(CORRECTION_KINDS, c.kind)}</span>}
                    {c.quote !== '' && <q>{c.quote}</q>}
                  </p>
                  {c.was !== '' && <p className="sm-was">{c.was}</p>}
                  <div className="sm-right">{draw(parsed.corrections[i]!)}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {parsed.shared.map((s) => (
          <SharedSection key={s.part.id} part={s.part} t={t} openFile={file} room={room} ways={ways}
            intro={s.intro.length > 0 ? draw(s.intro) : null} konspekt={s.konspekt.length > 0 ? draw(s.konspekt) : null} term={(i) => draw(s.terms[i]!)} note={(i) => draw(s.materials[i]!)} />
        ))}

        {itemsOf(d, 'materials').length > 0 && (
          <section className="sm-part" data-sermon-part="materials">
            <h3 className="lib-section">{t('sermons.page.materials')}</h3>
            <Materials items={itemsOf(d, 'materials')} room={room} ways={ways} openFile={file} note={(i) => draw(parsed.materials[i]!)} />
          </section>
        )}

        <Parallels sermon={sermon} room={room} ways={ways} />

        {parsed.further.length > 0 && <section className="sm-part lib-further" data-sermon-part="further">{draw(parsed.further)}</section>}

        {opened !== null && <OpenedEntry entry={opened} look={look} prefix={`${prefix}op-`} onClose={() => setOpened(null)} />}
        <NoteList notes={notes} prefix={prefix} />
        {sources.length > 0 && (
          <section className="lib-sources" data-sermon-part="sources">
            <h3 className="lib-section">{t('scriptorium.article.sources')}</h3>
            <ul>
              {sources.map(({ work, segs }) => (
                <li key={work.id}><Segs segs={segs} />{!isWithheld(work) && <> <button type="button" className="src-jump" onClick={() => setOpened(work)}>{t('librarySource.openSource')}</button></>}</li>
              ))}
            </ul>
          </section>
        )}
        <MoveBar sermon={sermon} room={room} ways={ways} />
      </article>
      </AccentScope>
    </MarkupLinks.Provider>
    </PlayerBusContext.Provider>
  );
}

/* -- Kopf ------------------------------------------------------------------------------------------------ */

/** „Rekolekcje … › Tag 2 von 4" — jede Struktur, in der das Kazanie steht. */
function PlaceLines({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  return (
    <>
      {sermon.places.map((p) => {
        const at = aroundOf(p, room.look, room.has).position;
        return (
          <p key={p.node.id} className="lib-eyebrow sm-place">
            <button type="button" className="sm-way" onClick={() => ways.filter({ series: p.model.project.id })}>{str(p.model.project.data, 'title') || t('common.untitled')}</button>
            {at !== null && <> › {t('sermons.page.position', { level: at.level || t('sermons.page.part'), index: at.index, count: at.count })}{at.node.title !== '' && at.node.title !== sermon.title ? `: ${at.node.title}` : ''}</>}
          </p>
        );
      })}
    </>
  );
}

function Marks({ sermon, day, ways }: { sermon: Sermon; day: string; ways: SermonWays }) {
  const t = useT();
  const mark = (key: string, label: string, patch: Partial<RoomFilter>) => <button key={key} type="button" className="ui-tag" onClick={() => ways.filter(patch)}>{label}</button>;
  return (
    <div className="sm-marks" role="group" aria-label={t('sermons.page.tags')}>
      {day !== '' && mark('day', day, { day: sermon.litDay })}
      {sermon.litCycle !== '' && mark('cycle', t('sermons.page.cycle', { cycle: sermon.litCycle }), { cycle: sermon.litCycle })}
      {sermon.readings.split(/;\s*/).filter((r) => r.trim() !== '').map((r) => mark(`r-${r}`, r.trim(), { bible: r.trim() }))}
      {sermon.kinds.map((k) => mark(`k-${k}`, kindLabel(k), { kind: k }))}
      {sermon.audience.map((k) => mark(`a-${k}`, audienceLabel(k), { audience: k }))}
      {sermon.topics.map((k) => mark(`t-${k}`, k, { topic: k.toLowerCase() }))}
    </div>
  );
}

/* -- Gemeinsames -------------------------------------------------------------------------------------------- */

function SharedSection({ part, intro, konspekt, term, note, room, ways, openFile, t }: {
  part: SharedPart;
  intro: ReactNode;
  konspekt: ReactNode;
  term: (i: number) => ReactNode;
  note: (i: number) => ReactNode;
  room: Room;
  ways: SermonWays;
  openFile: OpenFile;
  t: T;
}) {
  return (
    <section className="sm-part sm-shared" data-sermon-shared={part.id} data-sermon-part="shared">
      <p className="sm-shared-of">{part.kind === 'project' ? t('sermons.page.sharedWhole') : t('sermons.page.sharedPart')}</p>
      <h3 className="lib-section">{part.title || t('common.untitled')}</h3>
      {part.readings !== '' && <p className="lib-readings"><span>{t('scriptorium.article.readings')}</span> {part.readings}</p>}
      {part.readings !== '' && <PlaceOpen text={part.readings} />}
      {intro !== null && <div className="lib-body">{intro}</div>}
      {konspekt !== null && <><h4 className="lib-h">{t('sermons.page.konspekt')}</h4><div className="lib-body">{konspekt}</div></>}
      {part.terms.length > 0 && (
        <dl className="sm-terms">
          {part.terms.map((x, i) => <div key={x.term}><dt>{x.term}{labelOf(TERM_KINDS, x.kind) !== '' && <small> {labelOf(TERM_KINDS, x.kind)}</small>}</dt><dd>{term(i)}</dd></div>)}
        </dl>
      )}
      {part.materials.length > 0 && <><h4 className="lib-h">{t('sermons.page.materials')}</h4><Materials items={part.materials} room={room} ways={ways} openFile={openFile} note={note} /></>}
    </section>
  );
}

/* -- Materialien --------------------------------------------------------------------------------------------- */

function Materials({ items, room, ways, openFile, note }: { items: readonly Record<string, unknown>[]; room: Room; ways: SermonWays; openFile: OpenFile; note: (i: number) => ReactNode }) {
  return (
    <ul className="sm-materials">
      {items.map((m, i) => (
        <li key={str(m, 'id') || i}>
          <Material item={m} room={room} ways={ways} openFile={openFile} />
          {str(m, 'note') !== '' && <div className="sm-material-note">{note(i)}</div>}
        </li>
      ))}
    </ul>
  );
}

function Material({ item, room, ways, openFile }: { item: Record<string, unknown>; room: Room; ways: SermonWays; openFile: OpenFile }) {
  const t = useT();
  const file = mediaOf(item.file);
  const picture = file !== null && (file.mime ?? '').startsWith('image');
  const [shown, setShown] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!picture || file === null) return undefined;
    let alive = true;
    openFile(file).then((url) => { if (alive) { setShown(url); setFailed(url === null); } }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.file, picture, openFile]);
  const target = room.look.get(ids(item, 'ref')[0] ?? '');
  const url = str(item, 'url').trim();
  const source = target !== undefined && target.kind !== 'text';
  /* Bei einer Quelle sagt ihre Angabe den Titel schon — ein eigener Name steht davor, wenn er etwas anderes sagt. */
  const own = str(item, 'label').trim();
  const name = source && target !== undefined && own === ownTitle(target, room.look) ? '' : own || (source ? '' : target !== undefined ? ownTitle(target, room.look) : file?.name ?? url);
  const kind = labelOf(MATERIAL_KINDS, str(item, 'kind'));
  const open = () => {
    if (file === null) return;
    void openFile(file).then((blob) => {
      if (blob === null) { setFailed(true); return; }
      const a = document.createElement('a');
      a.href = blob;
      a.download = file.name ?? name;
      a.click();
    }, () => setFailed(true));
  };
  return (
    <>
      {kind !== '' && <span className="sm-material-kind">{kind}</span>}{' '}
      {/^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer noopener">{name} ↗</a>
        : target?.kind === 'text' && room.has(target.id) ? <button type="button" className="sm-way" onClick={() => ways.open(target.id)}>{name}</button>
        : file !== null && !picture ? <button type="button" className="sm-way" onClick={open}>{name} ↓</button>
        : name !== '' && <span>{name}</span>}
      {/* Eine Quelle: ihre Angabe, auch wenn der Eintrag selbst nicht zu lesen ist. */}
      {source && target !== undefined && <>{name !== '' && ' — '}<SourceLine entry={target} locator={str(item, 'locator')} room={room} /></>}
      {picture && shown !== null && <img className="sm-picture" src={shown} alt={name} loading="lazy" />}
      {failed && <span className="wk-error">{t('sermons.page.fileFailed')}</span>}
    </>
  );
}

function SourceLine({ entry, locator, room }: { entry: LibEntry; locator: string; room: Room }) {
  const work = workBehind(entry, room.look);
  const line = work === undefined ? undefined : bibliography([work], room.look)[0];
  if (line === undefined) return null;
  const at = locator.trim() || (entry.kind === 'quote' ? str(entry.data, 'locator') : '');
  return <span className="sm-source"><Segs segs={line.segs} />{at === '' ? '' : `, ${at}`}</span>;
}

/* -- Paralleles und der Weg in der Struktur --------------------------------------------------------------------- */

/** Was er selbst nennt — und andere Kazania zur selben Stelle der Schrift, gerechnet. */
function Parallels({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  const named = itemsOf(sermon.text.data, 'parallels').flatMap((p) => ids(p, 'ref').filter(room.has).map((id) => ({ id, relation: labelOf(PARALLEL_KINDS, str(p, 'relation')), note: str(p, 'note') })));
  const known = new Set([sermon.id, ...named.map((n) => n.id)]);
  const reading = sameReading(sermon, room.sermons).filter((s) => !known.has(s.id)).slice(0, 8);
  if (named.length + reading.length === 0) return null;
  const row = (id: string, says: string, note = '') => {
    const s = room.sermons.find((x) => x.id === id);
    return s === undefined ? null : (
      <li key={`${id}-${says}`}>
        <span className="sm-material-kind">{says}</span>{' '}
        <button type="button" className="sm-way" onClick={() => ways.open(id)}>{s.title || t('common.untitled')}</button>{' '}
        <span className="lib-meta">{[s.date === '' ? '' : dateWords(s.date, t.lang), note].filter(Boolean).join(' · ')}</span>
      </li>
    );
  };
  return (
    <section className="sm-part" data-sermon-part="parallels">
      <h3 className="lib-section">{t('sermons.page.parallels')}</h3>
      <ul className="sm-materials">
        {named.map((n) => row(n.id, n.relation, n.note))}
        {reading.map((s) => row(s.id, s.date < sermon.date ? t('sermons.page.sameReadingEarlier') : t('sermons.page.sameReadingLater')))}
      </ul>
    </section>
  );
}

function MoveBar({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  if (sermon.places.length === 0) return null;
  return (
    <nav className="sm-moves" aria-label={t('sermons.page.inStructure')}>
      {sermon.places.map((p) => {
        const a = aroundOf(p, room.look, room.has);
        const back = a.previous?.text ?? null;
        const next = a.next?.text ?? null;
        return (
          <div key={p.node.id} className="sm-moves-one">
            <p><button type="button" className="sm-way" onClick={() => ways.filter({ series: p.model.project.id })}>{t('sermons.page.whole', { title: str(p.model.project.data, 'title') || t('common.untitled') })}</button></p>
            {(back !== null || next !== null) && (
              <p className="sm-moves-row">
                {back !== null && <button type="button" className="sm-move is-back" onClick={() => ways.open(back)}><small>{t('sermons.page.previous')}</small> ‹ {titleOf(back, room) || t('common.untitled')}</button>}
                {next !== null && <button type="button" className="sm-move is-next" onClick={() => ways.open(next)}><small>{t('sermons.page.next')}</small> {titleOf(next, room) || t('common.untitled')} ›</button>}
              </p>
            )}
            {a.sameStep.length > 0 && (
              <p className="sm-moves-row">
                <span>{t('sermons.page.otherAudience')}</span>
                {a.sameStep.map((n) => <button key={n.id} type="button" className="ui-tag" onClick={() => ways.open(n.text!)}>{variantName({ model: p.model, node: n }) || titleOf(n.text, room)}</button>)}
              </p>
            )}
          </div>
        );
      })}
    </nav>
  );
}
