/**
 * THE PAGE OF AN ARRANGEMENT — read it; and, for whoever writes here, put it together. A songbook is read the same way (`…/uklad`); it is put together on
 * its own page and nothing of it is changed here.
 *
 *   in a fixed order   from the beginning; with many places a list of them first
 *   by date            opens at today; what has no day stands on every day
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { fmtDate, useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { findableItem, findSongs, patched } from '../../scriptorium/songbook/songbook';
import { isSongbook } from '../../scriptorium/songbook/kind';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { WorkButton } from '../../ui/WorkButton';
import { libraryKindOf, openedLibraryRow, openedLibraryWrites, type OpenLibrary } from '../library';
import { str, type LibEntry } from '../libraryKinds';
import { loadedStores, type LibraryStore } from '../libraryStore';
import { isDate, todayIn } from '../liturgy/calendar';
import { roomById, storeById } from '../liturgy/rooms';
import { DEFAULT_CONTEXT } from '../liturgy/schema';
import { groundOf, type Ground } from '../versions/load';
import { storeOfEntry } from '../versions/names';
import { useOpenStores } from '../versions/useWorld';
import { answerSaves } from './answers';
import { besideDay, daysOf, rowsOf, rowsOn, type Row } from './arrangement';
import { ARRANGE, AS_FORM, DAY, formPath, isByDate, PLACE, SCREEN } from './kind';
import { PlaceView, type OnAnswer } from './PassageView';
import { nameOfPassage, readSaid } from './said';
import '../liturgy/liturgy.css';
import '../versions/versions.css';
import './forms.css';

const Arrange = lazy(() => import('./Arrange'));
const PlaceMore = lazy(() => import('./PlaceMore'));
const OutPanel = lazy(() => import('./OutPanel')), OnScreen = lazy(() => import('./OutPanel').then((m) => ({ default: m.OnScreen })));
/** So many places are drawn at once. */
const PAGE = 40;

export const nameOfRow = (row: Row, ground: Ground, words: (key: string) => string): string =>
  (row.block === 'passage' ? nameOfPassage(row, ground) : row.block === 'rubric' || row.block === 'words' ? row.line.replace(/\s+/g, ' ').slice(0, 80) : row.block === 'hour' && row.title === '' ? `${words(`liturgy.hours.${row.at.hour}`)} · ${row.at.date}` : row.title) || words('common.untitled');

export default function ArrangementView({ me, store, library, project, trail }: { me: Me; store: LibraryStore; library: OpenLibrary; project: LibEntry; trail: readonly string[] }) {
  const t = useT(), { stamp } = useOpenStores(), book = isSongbook(project), byDate = !book && isByDate(project);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ground = useMemo(() => groundOf(store), [store, stamp]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => rowsOf(project, store, roomById, (libraryId, id) => storeById(libraryId)?.all().find((e) => e.kind === 'lit_text' && e.data.id === id)?.id), [project, store, stamp]);
  const here = (...rest: string[]) => formPath(library.libraryId, project.id, ...(book ? [AS_FORM] : []), ...rest), title = str(project.data, 'title').trim() || t('common.untitled');
  const writes = !book && library.writes && store.own(project.id) !== undefined;
  const [failed, setFailed] = useState(''), [out, setOut] = useState(false);
  /* the old words go to the library of the text they come from, or to one where this person writes */
  const onAnswer: OnAnswer | undefined = !writes ? undefined : async (row, how, old, now) => {
    if (row.block !== 'passage') return;
    setFailed('');
    const from = row.from, target = from.in === 'source' ? from.work : from.entry, node = store.own(row.id);
    const saves = node === undefined ? null : answerSaves(node, from, how, old, now, from.in === 'source' ? undefined : ground.get(target));
    if (saves === null) return;
    if (saves.wording !== undefined) {
      const near = storeOfEntry(target), books = [...(near === undefined ? [] : [near]), ...loadedStores()].find((s) => { const r = openedLibraryRow(s.libraryId); return r !== undefined && libraryKindOf(r) === 'books' && openedLibraryWrites(s.libraryId); });
      if (books === undefined) { setFailed(t('versions.keep.nowhere')); return; }
      await books.save(saves.wording);
    }
    await store.save(saves.node);
  };
  const [page, at] = trail, day = page !== PLACE && isDate(at ?? '') ? at! : todayIn(DEFAULT_CONTEXT.time_zone);
  /* what is shown, shared or printed: all of it, or the day that is open; a songbook has its own page for that */
  const its = useMemo(() => (byDate ? rowsOn(rows, day) : rows), [byDate, rows, day]), going = { title, rows: its, ground, nameOf: (r: Row) => nameOfRow(r, ground, t) };
  const common = { ground, here, rows, ...(onAnswer === undefined ? {} : { onAnswer }) };
  if (page === ARRANGE && writes) return <Suspense fallback={<Loading />}><Arrange me={me} store={store} library={library} project={project} rows={rows} ground={ground} here={here} /></Suspense>;
  if (page === PLACE) {
    const i = rows.findIndex((r) => r.id === at);
    if (i >= 0) return <OnePlace {...common} at={i} title={title} stamp={stamp} />;
  }
  if (page === SCREEN && !book) return <Suspense fallback={<Loading />}><OnScreen {...going} back={byDate ? here(DAY, day) : here()} /></Suspense>;
  const loose = rows.filter((r) => r.block === 'passage' && r.loose === true);
  return (
    <section className="arr" data-arrangement={rows.length}>
      <header className="brv-head">
        <h1 className="wk-h1">{title}</h1>
        {str(project.data, 'description').trim() !== '' && <p className="arr-about">{str(project.data, 'description')}</p>}
        {(writes || book || rows.length > 0) && <div className="brv-row">
          {writes && <a className="wk-btn wk-btn-quiet" href={here(ARRANGE)}>{t('arrangements.page.arrange')}</a>}
          {book && <a className="wk-btn wk-btn-quiet" href={formPath(library.libraryId, project.id)}>{t('arrangements.page.songbook')}</a>}
          {!book && going.rows.length > 0 && <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={out} onClick={() => setOut(!out)}>{t('arrangements.out.open')}</button>}
        </div>}
        {out && !book && <Suspense fallback={<Loading lines={2} />}><OutPanel {...going} me={me} store={store} writes={library.writes} href={byDate ? here(SCREEN, day) : here(SCREEN)} /></Suspense>}
      </header>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
      {writes && loose.length > 0 && <div className="wk-note"><p>{t('arrangements.page.loose', { count: loose.length })}</p>
        <WorkButton className="wk-btn wk-btn-quiet" label={t('arrangements.page.settle')} run={async () => {
          const settled = await Promise.all(loose.map(async (r) => { const node = store.own(r.id), it = r.block === 'passage' ? await readSaid(r.from, ground, true) : null; return node === undefined || it === null || it.words.state !== 'same' ? [] : [patched(node, { from: it.from })]; }));
          await store.saveAll(settled.flat());
        }} /></div>}
      {rows.length === 0 && <p className="wk-empty">{t(writes ? 'arrangements.page.emptyMine' : 'arrangements.page.empty')}</p>}
      {byDate ? <ByDate {...common} day={day} /> : <InOrder {...common} />}
    </section>
  );
}

interface Shown { readonly rows: readonly Row[]; readonly ground: Ground; readonly here: (...rest: string[]) => string; readonly onAnswer?: OnAnswer }

function InOrder({ rows, ground, here, onAnswer }: Shown) {
  const t = useT(), [shown, setShown] = useState(PAGE), [query, setQuery] = useState(''), long = rows.length > 12;
  const names = useMemo(() => (long ? rows.filter((r) => r.block !== 'rubric' && r.block !== 'words') : []), [rows, long]);
  const hits = useMemo(() => findSongs(query, names, (r) => ({ ...findableItem(r.item), title: nameOfRow(r, ground, t) })), [query, names, ground, t]);
  return (
    <>
      {long && <details className="arr-list">
        <summary>{t('arrangements.page.contents', { count: names.length })}</summary>
        <input type="search" className="sb-find" value={query} placeholder={t('arrangements.page.find')} aria-label={t('arrangements.page.find')} onChange={(e) => setQuery(e.target.value)} />
        <ul>{hits.slice(0, 200).map(({ of: r }) => <li key={r.id} className={r.block === 'heading' ? 'is-heading' : undefined}><a href={here(PLACE, r.id)}>{r.number !== '' && <b>{r.number} </b>}{nameOfRow(r, ground, t)}</a></li>)}</ul>
      </details>}
      <div className="arr-body">{rows.slice(0, shown).map((r) => <PlaceView key={r.id} row={r} ground={ground} href={here(PLACE, r.id)} onAnswer={onAnswer} />)}</div>
      {rows.length > shown && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setShown(shown + PAGE)}>{t('arrangements.page.further', { count: Math.min(PAGE, rows.length - shown) })}</button>}
    </>
  );
}

function ByDate({ rows, ground, here, onAnswer, day }: Shown & { readonly day: string }) {
  const t = useT(), days = useMemo(() => daysOf(rows), [rows]), beside = besideDay(days, day), today = todayIn(DEFAULT_CONTEXT.time_zone), mine = rowsOn(rows, day);
  const say = (d: string) => fmtDate(new Date(`${d}T12:00:00`), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, t.lang), short = (d: string) => fmtDate(new Date(`${d}T12:00:00`), { day: 'numeric', month: 'short' }, t.lang);
  const go = (d: string) => { window.location.hash = here(DAY, d).replace(/^#/, ''); };
  return (
    <>
      <nav className="brv-days" aria-label={t('arrangements.breviary.days')}>
        {beside.before !== undefined && <a className="wk-btn wk-btn-quiet" href={here(DAY, beside.before)} aria-label={t('arrangements.page.before', { date: say(beside.before) })}><Icon name="prev" /> {short(beside.before)}</a>}
        <input type="date" value={day} aria-label={t('arrangements.breviary.days')} onChange={(e) => { if (e.target.value !== '') go(e.target.value); }} />
        {beside.after !== undefined && <a className="wk-btn wk-btn-quiet" href={here(DAY, beside.after)} aria-label={t('arrangements.page.after', { date: say(beside.after) })}>{short(beside.after)} <Icon name="next" /></a>}
        {day !== today && <a className="brv-hour" href={here()}>{t('arrangements.breviary.backToday')}</a>}
      </nav>
      <h2 className="arr-day">{day === today ? t('arrangements.breviary.today', { date: say(day) }) : say(day)}</h2>
      {!days.includes(day) && rows.length > 0 && <p className="brv-quiet">{t('arrangements.page.nothing')}</p>}
      <div className="arr-body">{mine.map((r) => <PlaceView key={r.id} row={r} ground={ground} href={here(PLACE, r.id)} onAnswer={onAnswer} />)}</div>
    </>
  );
}

function OnePlace({ rows, ground, here, onAnswer, at, title, stamp }: Shown & { readonly at: number; readonly title: string; readonly stamp: string }) {
  const t = useT(), row = rows[at]!, beside = (by: 1 | -1) => { for (let i = at + by; rows[i] !== undefined; i += by) if (rows[i]!.block === 'passage' || rows[i]!.block === 'hour') return rows[i]; return undefined; };
  useEffect(() => { window.scrollTo(0, 0); }, [row.id]);
  const link = (to: Row | undefined, name: 'prev' | 'next') => (to === undefined ? <span /> : <a className="wk-btn wk-btn-quiet" href={here(PLACE, to.id)}>{name === 'prev' && <Icon name="prev" />} {[to.number, nameOfRow(to, ground, t)].filter((x) => x !== '').join(' ')} {name === 'next' && <Icon name="next" />}</a>);
  return (
    <section className="arr" data-arrangement-place={row.id}>
      <p className="lit-eyebrow"><a href={here()}>{title}</a></p>
      <h1 className="wk-h1">{row.number !== '' && <span className="arr-number">{row.number} </span>}{nameOfRow(row, ground, t)}</h1>
      <PlaceView row={row} ground={ground} onAnswer={onAnswer} single />
      {row.block === 'passage' && <Suspense fallback={null}><PlaceMore row={row} ground={ground} stamp={stamp} /></Suspense>}
      <nav className="arr-beside" aria-label={t('songbook.beside')}>{link(beside(-1), 'prev')}{link(beside(1), 'next')}</nav>
    </section>
  );
}
