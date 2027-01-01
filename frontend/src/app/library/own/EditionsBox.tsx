/**
 * MY OWN WORKS — on the page of a text (`versions/VersionPage.tsx`):
 *   of a text of mine   written, spoken on a day, published; which passages of it are connected with sources
 *   of anything else    in which of my texts it stands, as far as somebody has confirmed it
 * Where the text behind a public edition cannot be opened, there is only the edition, and nothing is said about a text.
 */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { dateWords } from '../../scriptorium/sermon';
import { sermonPath } from '../../scriptorium/sermons/modes';
import { ids, PUBLICATION_KIND, str, type LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { carrierPath, entryTextPath } from '../versions/address';
import type { Ground } from '../versions/load';
import { hrefOf, nameOf, placeWords } from '../versions/names';
import { placesMeet, type TextPage, type World } from '../versions/page';
import { readCarrier } from '../versions/types';
import { readPlaces, WORDING_KIND } from '../versions/version';
import { connectPath } from './address';
import { pairKey, saidNo } from './confirm';
import { connectedFrom, editionsOf, likely, ownIndex, saidSame, workOf, type Edition, type Held, type Reach } from './editions';
import { KeepIn } from './KeepIn';
import { SameWork } from './SameWork';

const MINE = new Set(['text', 'delivery', PUBLICATION_KIND]);
export const booksHere = (): Held[] => loadedStores().flatMap((s) => s.ofKind('work').map((entry) => ({ entry, libraryId: s.libraryId })));

export default function Editions({ page, world, ground, stamp }: { page: TextPage; world: World; ground: Ground; stamp: string }) {
  const entry = page.main.entry;
  return entry !== undefined && MINE.has(entry.kind) ? <Mine entry={entry} world={world} ground={ground} stamp={stamp} /> : <InMine page={page} world={world} ground={ground} />;
}

function Mine({ entry, world, ground, stamp }: { entry: LibEntry; world: World; ground: Ground; stamp: string }) {
  const t = useT(), [no, setNo] = useState(saidNo), reach: Reach = world;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const index = useMemo(() => ownIndex(loadedStores()), [stamp]);
  const id = workOf(entry, index), text = id === '' ? undefined : index.home.get(id)?.entry, editions = editionsOf(id, index), said = useMemo(() => (id === '' ? { texts: [], books: [], by: [] } : saidSame(id, reach)), [id, reach]);
  const maybe = useMemo(() => (text === undefined || str(text.data, 'use') === 'block' ? [] : likely(text, index, booksHere(), new Set([...said.texts, ...said.books].map((e) => e.id))).filter((l) => !no.has(pairKey(id, l.entry.id)))), [text, index, said, no, id]);
  const links = useMemo(() => (id === '' ? [] : connectedFrom(id, reach)), [id, reach]);
  /* only the edition can be opened: that is all there is to say */
  if (text === undefined) return null;
  return (
    <>
      <section className="lib-box" data-ver="editions">
        <h2 className="lib-box-h">{t('ownWorks.editions')}</h2>
        <ul className="ver-list">{editions.map((e) => <Row key={e.entry.id} e={e} id={id} here={e.entry.id === entry.id} />)}</ul>
        {[...said.texts, ...said.books].length > 0 && <p>{t('ownWorks.same.also')} {[...said.texts, ...said.books].map((e, i) => <span key={e.id}>{i > 0 ? ', ' : ''}<a className="wk-link" href={hrefOf(e) ?? '#'}>{nameOf(e)}</a></span>)}</p>}
        <SameWork text={text} found={maybe} reach={reach} onNo={() => setNo(saidNo())} />
        {maybe.length > 0 && <KeepIn />}
      </section>
      <section className="lib-box" data-ver="connected">
        <h2 className="lib-box-h">{t('ownWorks.connected.title')}</h2>
        {links.length === 0 ? <p className="ver-fact">{t('ownWorks.connected.none')}</p> : <ul className="ver-list">{links.map((w) => {
          const { book, at } = placeWords(readPlaces(w.data)[0]!, ground);
          return <li key={w.id}><a className="wk-link" href={entryTextPath(w.id)}>{str(w.data, 'title') || nameOf(w)}</a> <small className="ver-fact">· {[book, at].filter((x) => x !== '').join(', ')}</small></li>;
        })}</ul>}
        <p><a className="wk-link-btn" href={connectPath(id)}>{t('ownWorks.connected.find')}</a></p>
      </section>
    </>
  );
}

function Row({ e, id, here }: { e: Edition; id: string; here: boolean }) {
  const t = useT(), open = e.step === 'written' ? hrefOf(e.entry) : e.step === 'spoken' ? sermonPath(e.libraryId, id, 'transkrypt', null, e.entry.id) : null;
  return (
    <li className="ver-other" data-step={e.step} data-here={here}>
      <p><span className="lib-badge is-implicit">{t(`ownWorks.step.${e.step}`)}</span> {[e.date === '' ? '' : dateWords(e.date), e.where, e.recorded ? t('ownWorks.recorded') : '', here ? t('ownWorks.here') : ''].filter((x) => x !== '').join(' · ')}</p>
      <div className="wk-actions">
        {e.words && !here && <a className="wk-link" href={entryTextPath(e.entry.id)}>{t('ownWorks.words')}</a>}
        {open !== null && <a className="wk-link" href={open}>{t('ownWorks.open')}</a>}
      </div>
    </li>
  );
}

/** My texts that somebody has connected with this very text, or with its place in the book. */
function InMine({ page, world, ground }: { page: TextPage; world: World; ground: Ground }) {
  const t = useT();
  const rows = useMemo(() => {
    const from = (w: LibEntry) => { const c = w.kind === WORDING_KIND ? readCarrier(w.data.from) : null; return c?.in === 'text' && c.words !== undefined && ['text', 'delivery'].includes(ground.get(c.entry)?.kind ?? '') ? c : null; };
    const beside = page.places.filter((p) => p.locator !== '').flatMap((p) => world.pointing(p.work).filter((w) => readPlaces(w.data).some((x) => x.work === p.work && placesMeet(x.locator, p.locator, ground.get(p.work)))));
    const kin = page.texts.flatMap((e) => world.pointing(e.id).filter((w) => ids(w.data, 'of').includes(e.id)));
    const all = new Map([...beside, ...kin].filter((w) => w.id !== page.main.entry?.id).map((w) => [w.id, w]));
    return [...all.values()].flatMap((w) => { const c = from(w); return c === null ? [] : [{ id: w.id, carrier: c, title: str(w.data, 'title') }]; });
  }, [page, world, ground]);
  if (rows.length === 0) return null;
  return (
    <section className="lib-box" data-ver="in-mine">
      <h2 className="lib-box-h">{t('ownWorks.inMine')}</h2>
      <ul className="ver-list">{rows.map((r) => <li key={r.id}><a className="wk-link" href={carrierPath(r.carrier)}>{nameOf(ground.get(r.carrier.entry)!)}</a>{r.title === '' ? '' : <small className="ver-fact"> · {r.title}</small>}</li>)}</ul>
    </section>
  );
}
