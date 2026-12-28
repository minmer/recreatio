/**
 * DAS LEKTORIUM (2026-12-20) — der öffentliche Raum der Kazania: lesen und hören, nach dem Kirchenjahr, der Schrift, den
 * Strukturen, den Themen — und suchen. Ein Baustein der Seite (`pages/parts/sermons.tsx`).
 *
 * <code>
 *   Streifen          das neueste Kazanie
 *   Block             die letzten
 *   hoch, Vollbild    das Ganze: Suche, Stelle der Schrift, Filter mit Zahlen, fünf Ordnungen — und das geöffnete Kazanie
 * </code>
 *
 * Der ganze Zustand steht in der Adresse (`room.ts`): ein Kazanie, eine Stelle darin und eine gefilterte Liste lassen sich
 * verschicken. 2026-12-26 — `?lv=zdanie` (or the module's setting `view`) is the page „does this sentence stand here?" (`sentence/`); the
 * words come into the address only by „Copy link". Öffnen ist ein Schritt in der Geschichte des Browsers — „zurück" führt zur Liste, nicht von der Seite.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT, type T } from '../../core/i18n';
import { AUDIENCES, itemsOf, SERMON_KINDS, str } from '../../library/libraryKinds';
import { excerpt } from '../../library/libraryMarkup';
import { StrandView } from './archive/StrandView';
import { pictureOfPlace, readPicture } from './picture';
import { AccentScope, SeriesPicture } from './pictures/SeriesPicture';
import { strandsOf } from './strands';
import { fictionOf, originOf } from './textFacts';
import { usePageLibrary } from '../../library/libraryOpen';
import { useIssues } from '../../cogita/boards/useIssues';
import type { PartSize } from '../../pages/part';
import { toast } from '../../ui/dialogs';
import { Loading } from '../../ui/Loading';
import { Segment } from '../../ui/Segment';
import { hashParam } from '../archive';
import { dateWords } from '../sermon';
import { litDayName } from './litDay';
import { publicationsIn } from './publish';
import {
  ARCHIVE_KINDS, choicesFor, FILTER_PARAMS, filterSermons, groupSermons, langName, langOfSermon, NO_FILTER, roomOf, ROOM_VIEWS, seasonOfGroup, strandName,
  structuresWithStrand, viewOf, viewWord, type Group, type Room, type RoomFilter, type RoomMode, type RoomView
} from './room';
import type { BlobOf } from './recording/RecordingFacts';
import { SentenceCheck, type SentenceGroup } from './sentence/SentenceCheck';
import { circleGroup, fromSermon, myCircles } from './sentence/sources';
import { momentOf, SermonPage, type SermonWays } from './SermonPage';
import { audienceLabel, hasRecording, kindLabel, positionOf, variantName, type Sermon } from './sermonModel';
import type { OpenFile } from './SermonPlayer';
import type { WorkModel, WorkNode } from '../work/workModel';

/* 2026-12-28 — the page of a question (`?lzg=<id>`): what was said to it in every sermon of this room */
const RoomIssue = lazy(() => import('../../cogita/boards/ui/RoomIssue'));
const ISSUE = 'lzg';

const PAGE = 40;
/** Punkte einer Liste in einer Zeile: „Wolno płakać · Przygotowane mieszkanie". */
const inOneLine = (text: string): string => text.trim().replace(/^(\d+[.)]|[-*])\s+/, '').replace(/\n+\s*(\d+[.)]|[-*])\s+/g, ' · ');
const sameWord = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

interface Where { readonly open: string | null; readonly moment: number | null; readonly delivery: string | null; readonly view: RoomMode | null; readonly issue: string | null; readonly filter: RoomFilter }

function readWhere(): Where {
  const filter = Object.fromEntries((Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]).map((k) => [k, hashParam(FILTER_PARAMS[k]) ?? ''])) as unknown as RoomFilter;
  return { open: hashParam('lo'), moment: momentOf(hashParam('lm')), delivery: hashParam('lw'), view: viewOf(hashParam('lv')), issue: hashParam(ISSUE), filter };
}

/** Die Adresse dieser Seite mit diesem Zustand. */
function addressOf(w: Where): string {
  const [base, query = ''] = window.location.hash.split('?');
  const params = new URLSearchParams(query);
  const put = (key: string, value: string | null) => { if (value === null || value === '') params.delete(key); else params.set(key, value); };
  put('lo', w.open);
  put('lm', w.moment === null ? null : String(w.moment));
  put('lw', w.delivery);
  put(ISSUE, w.issue);
  put('lv', w.view === null ? null : viewWord(w.view));
  for (const key of Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]) put(FILTER_PARAMS[key], w.filter[key]);
  const next = params.toString();
  /* a page opened without `#…`: what follows a bare "?" would belong to the server, and nobody would read it */
  return `${window.location.pathname}${window.location.search}${base === '' && next !== '' ? '#/' : base}${next === '' ? '' : `?${next}`}`;
}

/** 2026-12-26 — the words of a link to „a sentence": put there by „Copy link", taken out as soon as somebody writes. */
const WORDS = 'lz';
const WORDS_DAY = 'lzd';
const withWords = (address: string, text: string, when: string): string => {
  /* the part behind `#`: what stands before it („?fbclid=…“) is not ours */
  const at = address.indexOf('?', Math.max(0, address.indexOf('#')));
  const [base, query] = at < 0 || !address.includes('#') ? [address, ''] : [address.slice(0, at), address.slice(at + 1)];
  const params = new URLSearchParams(query);
  if (text === '') params.delete(WORDS); else params.set(WORDS, text);
  if (text === '' || when === '') params.delete(WORDS_DAY); else params.set(WORDS_DAY, when);
  const next = params.toString();
  return next === '' ? base : `${base}?${next}`;
};

/** Der Zustand in der Adresse. Ein anderes Kazanie ist ein Schritt, ein Filter keiner. */
function useWhere(): [Where, (patch: Partial<Where>) => void] {
  const [where, setWhere] = useState<Where>(readWhere);
  useEffect(() => {
    const back = () => setWhere(readWhere());
    window.addEventListener('popstate', back);
    window.addEventListener('hashchange', back);
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('hashchange', back); };
  }, []);
  const go = useCallback((patch: Partial<Where>) => {
    const was = readWhere();
    const next = { ...was, ...patch };
    const step = next.open !== was.open || next.issue !== was.issue || (next.view === 'sentence') !== (was.view === 'sentence');
    window.history[step ? 'pushState' : 'replaceState'](window.history.state, '', addressOf(next));
    setWhere(next);
  }, []);
  return [where, go];
}

/** Was die Seite fest wählt (im Seiteneditor) — der Besucher filtert darin weiter. */
export interface RoomPreset {
  readonly kind: string; readonly audience: string; readonly topic: string; readonly series: string;
  /** 2026-12-23 — only texts in this language (`de`), only days written in this strand. */
  readonly lang?: string; readonly strand?: string;
}

export function RoomCard({ library, title, view, preset, size, whole = false, prefix }: {
  library: string;
  title: string;
  /** Womit es beginnt: „nowe", „rok", „czytania", „cykle", „tematy". */
  view: string;
  preset: RoomPreset;
  size: PartSize;
  whole?: boolean;
  prefix: string;
}) {
  const t = useT();
  const { store, revision, state } = usePageLibrary(library === '' ? null : library);
  const room = useMemo(() => {
    if (store === null) return null;
    const all = roomOf([...publicationsIn([{ libraryId: library, all: () => store.all() }]).values()], store, store.all());
    /* Im Seiteneditor schreibt man Worte: „Roraty“ wie „roraty“, eine Struktur nach ihrem Titel. */
    const value = (list: readonly { readonly value: string; readonly label: string }[], word: string) => list.find((o) => sameWord(o.value, word) || sameWord(o.label, word))?.value ?? word.trim();
    const series = all.structures.find((m) => m.project.id === preset.series || sameWord(str(m.project.data, 'title'), preset.series))?.project.id ?? preset.series;
    const kept = filterSermons(all.sermons, { ...NO_FILTER, kind: value(SERMON_KINDS, preset.kind), audience: value(AUDIENCES, preset.audience), topic: preset.topic, series, lang: (preset.lang ?? '').trim().toLowerCase(), strand: (preset.strand ?? '').trim() });
    return { whole: all, kept: kept.length === all.sermons.length ? all : { ...all, sermons: kept } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision, library, preset.kind, preset.audience, preset.topic, preset.series, preset.lang, preset.strand]);
  const openFile = useCallback<OpenFile>((ref) => (store === null ? Promise.resolve(null) : store.openFile(ref)), [store]);
  const blobOf = useCallback<BlobOf>((ref) => (store === null ? Promise.resolve(null) : store.fileBlob(ref)), [store]);
  const big = whole || size.height === 'tall';

  if (state === 'loading') return <div className="sm-room"><Head title={title} /><Loading label={t('common.loading')} /></div>;
  if (store === null || room === null) return <div className="sm-room"><Head title={title} /><p className="wk-card-text">{t('sermons.room.notPublic')}</p></div>;
  return <RoomView room={room.kept} whole={room.whole} library={library} title={title} initial={viewOf(view) ?? 'new'} openFile={openFile} blobOf={blobOf} size={size} big={big} prefix={prefix} />;
}

const Head = ({ title }: { title: string }) => (title === '' ? null : <h2 className="wk-card-title">{title}</h2>);

function RoomView({ room, whole, library, title, initial, openFile, blobOf, size, big, prefix }: { room: Room; /** Everything published here, whatever the page chose. */ whole: Room; library: string; title: string; initial: RoomMode; openFile: OpenFile; blobOf: BlobOf; size: PartSize; big: boolean; prefix: string }) {
  const t = useT();
  const [where, go] = useWhere();
  const top = useRef<HTMLDivElement | null>(null);
  const toTop = useCallback(() => window.requestAnimationFrame(() => {
    const el = top.current;
    if (el !== null && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }), []);
  const ways = useMemo<SermonWays>(() => ({
    open: (id) => { go({ open: id, moment: null, delivery: null }); toTop(); },
    filter: (patch) => { go({ open: null, moment: null, delivery: null, filter: { ...NO_FILTER, ...patch } }); toTop(); },
    delivery: (id) => go({ delivery: id, moment: null }),
    link: (at) => `${window.location.origin}${withWords(addressOf({ ...readWhere(), moment: at }), '', '')}`,
    at: (id, delivery, seconds) => withWords(addressOf({ ...readWhere(), issue: null, open: id, delivery, moment: Math.floor(seconds) }), '', ''),
    issue: (id) => withWords(addressOf({ ...readWhere(), open: null, moment: null, delivery: null, issue: id }), '', ''),
    sentence: () => { go({ open: null, moment: null, delivery: null, view: 'sentence' }); toTop(); }
  }), [go, toTop]);

  /* 2026-12-23 — the picture of a series lives in the public room: its file is the edition's copy. */
  const roomFile = useCallback<OpenFile>((ref) => openFile(room.fileOf(ref)), [openFile, room]);

  const given = useMemo(() => (where.issue === null ? [] : whole.sermons.flatMap((s) => s.deliveries.map((delivery) => ({ text: s.text, delivery })))), [where.issue, whole]);
  const sermonAt = useCallback((of: { readonly id: string; readonly sermon: string }, s: number) => ways.at!(of.sermon, of.id, s), [ways]);
  if (where.issue !== null && where.open === null) {
    return (
      <div className="sm-room" ref={top}>
        <button type="button" className="wk-link-btn" onClick={() => { go({ issue: null }); toTop(); }}>{t('sermons.room.back')}</button>
        <Suspense fallback={<Loading label={t('common.loading')} />}>
          <RoomIssue key={where.issue} issue={where.issue} given={given} look={whole.look} openFile={roomFile} sermon={sermonAt} issueWay={ways.issue!} />
        </Suspense>
      </div>
    );
  }

  if (where.open !== null) {
    /* a sentence is looked for in everything that is published — its sermon opens also where the page shows only some */
    const sermon = room.sermons.find((s) => s.id === where.open) ?? whole.sermons.find((s) => s.id === where.open);
    return (
      <div className="sm-room" ref={top}>
        <button type="button" className="wk-link-btn" onClick={() => { go({ open: null, moment: null, delivery: null }); toTop(); }}>{t('sermons.room.back')}</button>
        {sermon === undefined ? <p className="wk-note">{t('sermons.room.gone')}</p>
          : <SermonPage key={sermon.id} sermon={sermon} room={room} openFile={openFile} blobOf={blobOf} ways={ways} prefix={prefix} deliveryId={where.delivery} startAt={where.moment} />}
      </div>
    );
  }
  if ((where.view ?? initial) === 'sentence') {
    return (
      <div className="sm-room" ref={top}>
        <Head title={title} />
        {big && <p><button type="button" className="wk-link-btn" onClick={() => { go({ view: initial === 'sentence' ? 'new' : initial }); toTop(); }} data-room-list="">{t('sentence.toList')}</button></p>}
        <SentenceHere room={whole} library={library} openFile={openFile} prefix={`${prefix}z-`} />
      </div>
    );
  }
  if (!big) {
    const rows = room.sermons.slice(0, size.height === 'strip' ? 1 : size.width === 'narrow' ? 3 : 6);
    return (
      <div className="sm-room" ref={top}>
        <Head title={title} />
        {rows.length === 0 ? <p className="wk-card-text">{t('sermons.room.empty')}</p> : <ul className="sm-list">{rows.map((s) => <Row key={s.id} sermon={s} lead={size.height !== 'strip' && size.width !== 'narrow'} onOpen={ways.open} openFile={roomFile} />)}</ul>}
      </div>
    );
  }
  return (
    <div className="sm-room" ref={top}>
      <Head title={title} />
      <Browse room={room} where={where} initial={initial} go={go} ways={ways} openFile={roomFile} prefix={prefix} />
    </div>
  );
}

/* -- 2026-12-26: does this sentence stand here? ------------------------------------------------------------------- */

const linkedWords = (): { text: string; when: string } | null => { const text = hashParam(WORDS); return text === null ? null : { text, when: hashParam(WORDS_DAY) ?? '' }; };

function SentenceHere({ room, library, openFile, prefix }: { room: Room; library: string; openFile: OpenFile; prefix: string }) {
  const open = useMemo<SentenceGroup>(() => ({
    key: library, sources: room.sermons.map((s) => fromSermon(s)), look: () => room.look, openFile: () => (ref) => openFile(room.fileOf(ref)),
    href: (f) => withWords(addressOf({ ...readWhere(), open: f.source.id, moment: f.delivery === null ? null : f.at, delivery: f.delivery?.id ?? null }), '', '')
  }), [room, library, openFile]);
  /* My circles that are not public: only when I am signed in, after the public answer, in a list of their own. A visitor asks for nothing here. */
  const [mine, setMine] = useState<readonly SentenceGroup[]>([]);
  useEffect(() => {
    let alive = true;
    void myCircles(library).then((all) => { if (alive) setMine(all.map((c) => circleGroup(c.library, c.store))); }, () => undefined);
    return () => { alive = false; };
  }, [library]);
  const [start, setStart] = useState(linkedWords);
  useEffect(() => {
    /* another link to this page while it is open */
    const on = () => { const next = linkedWords(); if (next !== null) setStart(next); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return (
    <SentenceCheck key={start === null ? '' : `${start.text}|${start.when}`} open={open} mine={mine} start={start} keep={library} prefix={prefix}
      linkOf={(a) => `${window.location.origin}${withWords(addressOf({ ...readWhere(), open: null, moment: null, delivery: null, view: 'sentence', filter: NO_FILTER }), a.text, a.when)}`}
      onTyped={() => { if (hashParam(WORDS) !== null) window.history.replaceState(window.history.state, '', withWords(addressOf(readWhere()), '', '')); }} />
  );
}

/* -- Die Liste ---------------------------------------------------------------------------------------------- */

function Browse({ room, where, initial, go, ways, openFile, prefix }: { room: Room; where: Where; initial: RoomMode; go: (patch: Partial<Where>) => void; ways: SermonWays; openFile: OpenFile; prefix: string }) {
  const t = useT();
  const mode = where.view ?? initial;
  const view: RoomView = mode === 'sentence' ? 'new' : mode;
  const f = where.filter;
  const set = (patch: Partial<RoomFilter>) => go({ filter: { ...f, ...patch } });
  const rows = useMemo(() => filterSermons(room.sermons, f), [room, f]);
  const asked = useMemo(() => (view === 'topics' ? room.sermons.map((s) => ({ entry: s.text })) : []), [view, room]);
  const issues = useIssues(asked);
  const groups = useMemo(() => groupSermons(rows, view, room.structures, issues), [rows, view, room, issues]);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [view, f]);
  const active = (Object.keys(f) as (keyof RoomFilter)[]).filter((k) => f[k] !== '');

  const series = f.series === '' ? undefined : room.structures.find((m) => m.project.id === f.series);
  /* 2026-12-23 — a strand chosen: read it straight through a structure (the whole story, every „Słowa Mszy"). */
  const strandHomes = useMemo(() => (f.strand === '' ? [] : structuresWithStrand(room, f.strand)), [room, f.strand]);
  const reading = f.strand !== '' && series !== undefined && strandHomes.includes(series);
  let left = shown;
  const pages = groups.flatMap((g) => { if (left <= 0) return []; const take = g.sermons.slice(0, left); left -= take.length; return [{ ...g, sermons: take }]; });

  return (
    <>
      <div className="sm-find">
        <input type="search" value={f.query} placeholder={t('sermons.room.search')} aria-label={t('sermons.room.search')} onChange={(e) => set({ query: e.target.value })} />
        <input type="search" className="sm-bible" value={f.bible} placeholder={t('sermons.room.bible')} aria-label={t('sermons.room.bible')} onChange={(e) => set({ bible: e.target.value })} />
      </div>
      <p className="sm-links"><button type="button" className="wk-link-btn" onClick={() => go({ view: 'sentence' })} data-room-sentence="">{t('sentence.entrance')}</button></p>
      <details className="sm-filters" open={active.some((k) => k !== 'query' && k !== 'bible') || undefined}>
        <summary>{t('sermons.room.filters')}</summary>
        <div className="lib-filters">
          {(['day', 'cycle', 'kind', 'audience', 'series', 'topic', 'lang', 'strand'] as const).map((key) => {
            const list = choicesFor(room.sermons, f, key, room.structures);
            if (list.length === 0 && f[key] === '') return null;
            /* 2026-12-23 — one language only is no choice. */
            if (key === 'lang' && list.length < 2 && f.lang === '') return null;
            return (
              <label key={key} className="lib-filter">
                <span>{key === 'lang' || key === 'strand' ? t(`sermonArchive.room.filter.${key}`) : t(`sermons.room.filter.${key}`)}</span>
                <select value={f[key]} onChange={(e) => set({ [key]: e.target.value })}>
                  <option value="">{t('sermons.room.any')}</option>
                  {list.map((c) => <option key={c.value} value={c.value}>{c.label || t('common.untitled')} ({c.count})</option>)}
                  {f[key] !== '' && !list.some((c) => c.value === f[key]) && <option value={f[key]}>{wordOf(key, f[key], room)}</option>}
                </select>
              </label>
            );
          })}
        </div>
      </details>
      <div className="sm-views">
        <Segment now={view} options={ROOM_VIEWS.map((v) => ({ value: v, label: t(`sermons.room.views.${v}`) }))} busy={false} onPick={(v) => go({ view: v })} />
      </div>
      <p className="lib-results" role="status">
        {t('sermons.count', { count: rows.length })}
        {active.length > 0 && <> · <button type="button" className="wk-link-btn" onClick={() => go({ filter: NO_FILTER })}>{t('sermons.room.clear')}</button>{' '}
          <button type="button" className="wk-link-btn" onClick={() => { const href = window.location.href; void navigator.clipboard?.writeText(href).then(() => toast(t('sermons.page.linkCopied'), { kind: 'ok' }), () => toast(href)); }}>{t('sermons.room.copyList')}</button></>}
      </p>
      {f.strand !== '' && !reading && strandHomes.length > 0 && (
        <p className="sa-strand-ways" data-strand-ways="">
          {strandHomes.map((m) => (
            <button key={m.project.id} type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => go({ filter: { ...f, series: m.project.id } })}>
              {t('sermonArchive.room.readThrough', { strand: strandName(f.strand, room.structures), series: str(m.project.data, 'title') || t('common.untitled') })}
            </button>
          ))}
        </p>
      )}
      {rows.length === 0 && <p className="wk-card-text">{room.sermons.length === 0 ? t('sermons.room.empty') : t('sermons.room.none')}</p>}
      {reading && series !== undefined ? <StrandView model={series} strand={f.strand} look={room.look} hrefOf={(id) => addressOf({ ...where, open: id, moment: null, delivery: null })} prefix={`${prefix}st-`} />
        : series !== undefined ? <Series model={series} room={room} rows={rows} onOpen={ways.open} openFile={openFile} open onStrand={(id, key) => go({ filter: { ...f, series: id, strand: key } })} />
        : pages.map((g, i) => (
          <section key={g.key || '-'} className="sm-group">
            {view === 'year' && g.key !== '' && seasonOfGroup(g) !== (i === 0 ? '' : seasonOfGroup(pages[i - 1]!)) && <h3 className="sm-season">{t(`sermons.seasons.${seasonOfGroup(g)}`)}</h3>}
            {view === 'series' && g.model !== undefined
              ? <Series model={g.model} room={room} rows={g.sermons} onOpen={ways.open} openFile={openFile} onWhole={() => ways.filter({ series: g.key })} />
              : <><h4 className="sm-group-title">{g.key === '' ? t(`sermons.room.without.${view}`) : g.issue !== undefined && ways.issue !== undefined ? <a className="wk-link" href={ways.issue(g.issue)} data-room-issue={g.issue}>{g.title}</a> : g.title}</h4><ul className="sm-list">{g.sermons.map((s) => <Row key={s.id} sermon={s} lead onOpen={ways.open} day={view !== 'year'} openFile={openFile} />)}</ul></>}
          </section>
        ))}
      {series === undefined && groups.reduce((n, g) => n + g.sermons.length, 0) > shown && <p><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setShown((n) => n + PAGE)}>{t('sermons.room.more')}</button></p>}
    </>
  );
}

const wordOf = (key: keyof RoomFilter, value: string, room: Room): string => (key === 'kind' ? kindLabel(value) : key === 'audience' ? audienceLabel(value) : key === 'day' ? litDayName(value)
  : key === 'lang' ? langName(value) : key === 'strand' ? strandName(value, room.structures) : value);

const metaOf = (s: Sermon, t: T, day: boolean): string => [
  s.date === '' ? '' : dateWords(s.date, t.lang), day && s.litDay !== '' ? litDayName(s.litDay, s.litTitle) : '', s.readings, s.occasion
].filter((x) => x !== '').join(' · ');

export function Row({ sermon: s, lead, onOpen, day = true, name = '', openFile }: { sermon: Sermon; lead: boolean; onOpen: (id: string) => void; day?: boolean; name?: string; openFile?: OpenFile }) {
  const t = useT();
  const says = lead ? excerpt(inOneLine(str(s.text.data, 'konspekt') || str(s.text.data, 'summary') || str(s.main?.data ?? {}, 'summary')), 180) : '';
  /* 2026-12-23 — the rest of the archive: its kind, „adaptacja", the language when it is not the reader's, the line about fiction. */
  const kinds = s.kinds.filter((k) => ARCHIVE_KINDS.includes(k)).map(kindLabel);
  const lang = langOfSermon(s);
  const fiction = fictionOf(s.text.data);
  /* Only a picture of its own: the series' picture stands once on the series, not on twenty rows. */
  const own = readPicture(s.text.data);
  return (
    <li>
      <button type="button" className={own !== null && openFile !== undefined ? 'sm-row has-thumb' : 'sm-row'} onClick={() => onOpen(s.id)} data-sermon-row={s.id}>
        {own !== null && openFile !== undefined && <span className="sa-row-thumb"><SeriesPicture at={{ picture: own, owner: s.id, level: 'text' }} size="thumb" openFile={openFile} /></span>}
        <span className="sm-row-title">{name !== '' && <span className="sm-row-name">{name}</span>}{s.title || t('common.untitled')}</span>
        <span className="lib-meta">{[metaOf(s, t, day), ...kinds, lang !== '' && lang !== t.lang ? langName(lang) : '', s.deliveries.some(hasRecording) ? t('sermons.room.recorded') : ''].filter((x) => x !== '').join(' · ')}
          {originOf(s.text.data) === 'adapted' && <> <span className="sa-adapted" data-adapted="">{t('sermonArchive.room.adapted')}</span></>}
        </span>
        {fiction !== null && <span className="sa-fiction">{fiction.note || t(`sermonArchive.fiction.${fiction.kind}`)}</span>}
        {says !== '' && <span className="sm-row-lead">{says}</span>}
      </button>
    </li>
  );
}

/** 2026-12-23 — the strands of a booklet, each one tap from being read straight through. */
function StrandLinks({ strands, onPick }: { strands: readonly { readonly key: string; readonly name: string }[]; onPick: (key: string) => void }) {
  const t = useT();
  return (
    <p className="sa-strand-ways" data-strand-links="">
      <span className="lib-meta">{t('sermonArchive.room.strands')}</span>{' '}
      {strands.map((s) => <button key={s.key} type="button" className="ui-tag" onClick={() => onPick(s.key)}>{s.name || s.key}</button>)}
    </p>
  );
}

/** Eine Struktur: ihr Anfang, und ihre Kazania dort, wo sie stehen — Tag für Tag, je Tag nebeneinander die Hörer. */
function Series({ model, room, rows, onOpen, onWhole, open = false, openFile, onStrand }: {
  model: WorkModel; room: Room; rows: Group['sermons']; onOpen: (id: string) => void; onWhole?: () => void; open?: boolean; openFile: OpenFile;
  onStrand?: (series: string, strand: string) => void;
}) {
  const t = useT();
  const p = model.project.data;
  const byId = new Map(rows.map((s) => [s.id, s]));
  const under = (n: WorkNode): boolean => (n.text !== null && byId.has(n.text)) || n.children.some(under);
  const draw = (n: WorkNode): React.ReactNode => {
    if (!under(n)) return null;
    const s = n.text === null ? undefined : byId.get(n.text);
    const place = s?.places.find((x) => x.node.id === n.id);
    const at = place === undefined ? null : positionOf(place, room.look);
    const kids = n.children.map(draw).filter((x) => x !== null);
    const name = n.variant !== '' || s === undefined ? variantName({ model, node: n }) : at !== null && at.node.id === n.id ? t('sermons.page.positionShort', { level: at.level || t('sermons.page.part'), index: at.index }) : '';
    if (kids.length === 0) return s === undefined ? null : <Row key={n.id} sermon={s} lead={open} onOpen={onOpen} name={name} />;
    const seq = room.look.get(n.id)?.data.seq;
    return (
      <li key={n.id} className="sm-step">
        <p className="sm-step-title">{Array.isArray(seq) ? `${t('sermons.page.positionShort', { level: model.levels[n.depth]?.name || t('sermons.page.part'), index: Number(seq[0]) })}${n.title === '' ? '' : `: ${n.title}`}` : n.title}</p>
        <ul className="sm-list">{s !== undefined && <Row sermon={s} lead={false} onOpen={onOpen} />}{kids}</ul>
      </li>
    );
  };
  const says = excerpt(inOneLine(str(p, 'intro') || str(p, 'konspekt')), open ? 600 : 220);
  /* 2026-12-23 — the ONE picture of the series as its card, its accent on the headings. */
  const picture = pictureOfPlace({ model, path: [] }, room.look);
  const strands = strandsOf(p).filter((s) => structuresWithStrand(room, s.key).includes(model));
  return (
    <AccentScope at={picture}>
      <section className={picture === null ? 'sm-series' : 'sm-series has-picture'} data-sermon-series={model.project.id}>
        {picture !== null && <div className="sa-series-picture"><SeriesPicture at={picture} size="card" openFile={openFile} title={str(p, 'title')} /></div>}
        <h3 className="sm-group-title">{onWhole === undefined ? str(p, 'title') : <button type="button" className="sm-way" onClick={onWhole}>{str(p, 'title') || t('common.untitled')}</button>}</h3>
        {str(p, 'subtitle') !== '' && <p className="lib-subtitle">{str(p, 'subtitle')}</p>}
        {says !== '' && <p className="sm-row-lead">{says}</p>}
        {open && itemsOf(p, 'terms').length > 0 && <p className="lib-meta">{itemsOf(p, 'terms').map((x) => str(x, 'term')).filter(Boolean).join(' · ')}</p>}
        {open && strands.length > 0 && onStrand !== undefined && <StrandLinks strands={strands} onPick={(key) => onStrand(model.project.id, key)} />}
        <ul className="sm-list">{model.roots.map(draw)}</ul>
      </section>
    </AccentScope>
  );
}
