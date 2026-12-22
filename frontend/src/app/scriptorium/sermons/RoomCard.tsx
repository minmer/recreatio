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
 * verschicken. Öffnen ist ein Schritt in der Geschichte des Browsers — „zurück" führt zur Liste, nicht von der Seite.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT, type T } from '../../core/i18n';
import { refLabel } from '../../library/libraryCite';
import { AUDIENCES, itemsOf, refTarget, SERMON_KINDS, str } from '../../library/libraryKinds';
import { excerpt, parseMarkup, walkBlocks, type Inline } from '../../library/libraryMarkup';
import { StrandView } from './archive/StrandView';
import { pictureOfPlace, readPicture } from './picture';
import { AccentScope, SeriesPicture } from './pictures/SeriesPicture';
import { strandsOf } from './strands';
import { fictionOf, originOf } from './textFacts';
import { usePageLibrary } from '../../library/libraryOpen';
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
  structuresWithStrand, viewOf, viewWord, type Group, type Room, type RoomFilter, type RoomView
} from './room';
import { momentOf, SermonPage, type SermonWays } from './SermonPage';
import { audienceLabel, hasRecording, kindLabel, positionOf, variantName, type Sermon } from './sermonModel';
import type { OpenFile } from './SermonPlayer';
import type { WorkModel, WorkNode } from '../work/workModel';

const PAGE = 40;
/** Punkte einer Liste in einer Zeile: „Wolno płakać · Przygotowane mieszkanie". */
const inOneLine = (text: string): string => text.trim().replace(/^(\d+[.)]|[-*])\s+/, '').replace(/\n+\s*(\d+[.)]|[-*])\s+/g, ' · ');
const sameWord = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

interface Where { readonly open: string | null; readonly moment: number | null; readonly delivery: string | null; readonly view: RoomView | null; readonly filter: RoomFilter }

function readWhere(): Where {
  const filter = Object.fromEntries((Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]).map((k) => [k, hashParam(FILTER_PARAMS[k]) ?? ''])) as unknown as RoomFilter;
  return { open: hashParam('lo'), moment: momentOf(hashParam('lm')), delivery: hashParam('lw'), view: viewOf(hashParam('lv')), filter };
}

/** Die Adresse dieser Seite mit diesem Zustand. */
function addressOf(w: Where): string {
  const [base, query = ''] = window.location.hash.split('?');
  const params = new URLSearchParams(query);
  const put = (key: string, value: string | null) => { if (value === null || value === '') params.delete(key); else params.set(key, value); };
  put('lo', w.open);
  put('lm', w.moment === null ? null : String(w.moment));
  put('lw', w.delivery);
  put('lv', w.view === null ? null : viewWord(w.view));
  for (const key of Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]) put(FILTER_PARAMS[key], w.filter[key]);
  const next = params.toString();
  return `${window.location.pathname}${window.location.search}${base}${next === '' ? '' : `?${next}`}`;
}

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
    const step = next.open !== was.open;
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
    const all = roomOf([...publicationsIn([{ libraryId: library, all: () => store.all() }]).values()], store);
    /* Im Seiteneditor schreibt man Worte: „Roraty“ wie „roraty“, eine Struktur nach ihrem Titel. */
    const value = (list: readonly { readonly value: string; readonly label: string }[], word: string) => list.find((o) => sameWord(o.value, word) || sameWord(o.label, word))?.value ?? word.trim();
    const series = all.structures.find((m) => m.project.id === preset.series || sameWord(str(m.project.data, 'title'), preset.series))?.project.id ?? preset.series;
    const kept = filterSermons(all.sermons, { ...NO_FILTER, kind: value(SERMON_KINDS, preset.kind), audience: value(AUDIENCES, preset.audience), topic: preset.topic, series, lang: (preset.lang ?? '').trim().toLowerCase(), strand: (preset.strand ?? '').trim() });
    return kept.length === all.sermons.length ? all : { ...all, sermons: kept };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision, library, preset.kind, preset.audience, preset.topic, preset.series, preset.lang, preset.strand]);
  const openFile = useCallback<OpenFile>((ref) => (store === null ? Promise.resolve(null) : store.openFile(ref)), [store]);
  const big = whole || size.height === 'tall';

  if (state === 'loading') return <div className="sm-room"><Head title={title} /><Loading label={t('common.loading')} /></div>;
  if (store === null || room === null) return <div className="sm-room"><Head title={title} /><p className="wk-card-text">{t('sermons.room.notPublic')}</p></div>;
  return <RoomView room={room} title={title} initial={viewOf(view) ?? 'new'} openFile={openFile} size={size} big={big} prefix={prefix} />;
}

const Head = ({ title }: { title: string }) => (title === '' ? null : <h2 className="wk-card-title">{title}</h2>);

function RoomView({ room, title, initial, openFile, size, big, prefix }: { room: Room; title: string; initial: RoomView; openFile: OpenFile; size: PartSize; big: boolean; prefix: string }) {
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
    link: (at) => `${window.location.origin}${addressOf({ ...readWhere(), moment: at })}`
  }), [go, toTop]);

  /* 2026-12-23 — the picture of a series lives in the public room: its file is the edition's copy. */
  const roomFile = useCallback<OpenFile>((ref) => openFile(room.fileOf(ref)), [openFile, room]);

  if (where.open !== null) {
    const sermon = room.sermons.find((s) => s.id === where.open);
    return (
      <div className="sm-room" ref={top}>
        <button type="button" className="wk-link-btn" onClick={() => { go({ open: null, moment: null, delivery: null }); toTop(); }}>{t('sermons.room.back')}</button>
        {sermon === undefined ? <p className="wk-note">{t('sermons.room.gone')}</p>
          : <><TextFacts sermon={sermon} room={room} /><SermonPage key={sermon.id} sermon={sermon} room={room} openFile={openFile} ways={ways} prefix={prefix} deliveryId={where.delivery} startAt={where.moment} /></>}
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

/* -- 2026-12-23: whose text, how true ------------------------------------------------------------------------------ */

/** The `source` of an adapted text in one line: its words, a cited source by its name and place. */
function sourceWords(source: string, look: Room['look']): string {
  const inline = (list: readonly Inline[]): string => list.map((x) => (x.t === 'text' ? x.v : x.t === 'br' ? ' '
    : x.t === 'cite' ? x.items.map((i) => refLabel(refTarget(look, i.key)?.id ?? i.key, i.locator, look)).join('; ')
    : x.t === 'math' ? x.tex : 'c' in x ? inline(x.c) : '')).join('');
  const parts: string[] = [];
  walkBlocks(parseMarkup(source), (b) => { if (b.t === 'p' || b.t === 'h') parts.push(inline(b.c)); }, () => undefined);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** Above an opened text: „adaptacja" with whose text it reworks, and the line about fiction. Nothing for an own, true text. */
function TextFacts({ sermon, room }: { sermon: Sermon; room: Room }) {
  const t = useT();
  const d = sermon.text.data;
  const fiction = fictionOf(d);
  const adapted = originOf(d) === 'adapted';
  if (fiction === null && !adapted) return null;
  const source = str(d, 'source').trim();
  return (
    <div className="sa-facts" data-text-facts="">
      {adapted && (
        <p className="sa-adapted-line">
          <span className="sa-adapted">{t('sermonArchive.room.adapted')}</span>
          {source !== '' && <span className="lib-meta"> {t('sermonArchive.room.adaptedFrom')} {sourceWords(source, room.look)}</span>}
        </p>
      )}
      {fiction !== null && <p className="sa-fiction">{fiction.note || t(`sermonArchive.fiction.${fiction.kind}`)}</p>}
    </div>
  );
}

/* -- Die Liste ---------------------------------------------------------------------------------------------- */

function Browse({ room, where, initial, go, ways, openFile, prefix }: { room: Room; where: Where; initial: RoomView; go: (patch: Partial<Where>) => void; ways: SermonWays; openFile: OpenFile; prefix: string }) {
  const t = useT();
  const view = where.view ?? initial;
  const f = where.filter;
  const set = (patch: Partial<RoomFilter>) => go({ filter: { ...f, ...patch } });
  const rows = useMemo(() => filterSermons(room.sermons, f), [room, f]);
  const groups = useMemo(() => groupSermons(rows, view, room.structures), [rows, view, room]);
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
              : <><h4 className="sm-group-title">{g.key === '' ? t(`sermons.room.without.${view}`) : g.title}</h4><ul className="sm-list">{g.sermons.map((s) => <Row key={s.id} sermon={s} lead onOpen={ways.open} day={view !== 'year'} openFile={openFile} />)}</ul></>}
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
