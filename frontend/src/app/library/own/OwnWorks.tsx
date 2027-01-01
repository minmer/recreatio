/**
 * THE SHELF — MY OWN WORKS (`#/workspace/library/polka/moje`): every finished text and book of the Scriptoria I read, each once, with what has become
 * of it: written, spoken on a day, published. A line leads to the same page as in the Scriptorium. Somebody who may not open a Scriptorium finds
 * nothing of it here, not even that it is there.
 */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { dateWords } from '../../scriptorium/sermon';
import { fold } from '../../scriptorium/sermons/transcript';
import { openedLibraryNames } from '../library';
import { loadedStores } from '../libraryStore';
import { entryTextPath } from '../versions/address';
import { hrefOf } from '../versions/names';
import { pointingAt, useOpenStores } from '../versions/useWorld';
import { groundOf } from '../versions/load';
import { connectPath } from './address';
import { pairKey, saidNo } from './confirm';
import { booksHere } from './EditionsBox';
import { likely, ownIndex, ownWorks, saidSame, type OwnSort, type OwnWork, type Reach } from './editions';
import { KeepIn } from './KeepIn';
import { SameWork } from './SameWork';
import '../versions/versions.css';

const SORTS = ['all', 'text', 'block', 'project'] as const;
const FIRST = 60;

export default function OwnWorks() {
  const t = useT(), { stamp } = useOpenStores(), names = openedLibraryNames();
  const [sort, setSort] = useState<'all' | OwnSort>('all'), [find, setFind] = useState(''), [many, setMany] = useState(FIRST), [no, setNo] = useState(saidNo);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { index, works, reach } = useMemo(() => {
    const shelves = loadedStores(), made = ownIndex(shelves), ground = groundOf(undefined);
    return { index: made, works: ownWorks(made), reach: { look: { get: (id: string) => ground.get(id), byKey: () => undefined }, pointing: (id: string) => pointingAt(id, ground) } satisfies Reach };
  }, [stamp]);
  const same = useMemo(() => {
    const books = booksHere(), told = new Set<string>();
    return works.filter((w) => w.sort === 'text').flatMap((w) => {
      const maybe = likely(w.entry, index, books);
      if (maybe.length === 0) return [];
      const said = saidSame(w.entry.id, reach), known = new Set([...said.texts, ...said.books].map((e) => e.id));
      /* two texts are asked about once, not from both sides */
      const left = maybe.filter((l) => { const key = pairKey(w.entry.id, l.entry.id); if (known.has(l.entry.id) || no.has(key) || told.has(key)) return false; told.add(key); return true; });
      return left.length === 0 ? [] : [{ work: w, left }];
    });
  }, [works, index, reach, no]);
  const wanted = fold(find).trim(), shown = works.filter((w) => (sort === 'all' || w.sort === sort) && (wanted === '' || fold(w.title).includes(wanted)));
  const libraries = new Set(works.map((w) => w.libraryId)).size;
  return (
    <div className="sh-body ver-page" data-own="works">
      <h1 className="wk-h1">{t('ownWorks.title')}</h1>
      <p className="wk-lede">{t('ownWorks.lead')}</p>
      <div className="ver-tools">
        <div className="wk-seg" role="group" aria-label={t('ownWorks.sort.label')}>{SORTS.filter((s) => s === 'all' || works.some((w) => w.sort === s)).map((s) => <button key={s} type="button" className={s === sort ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-pressed={s === sort} onClick={() => { setSort(s); setMany(FIRST); }}>{t(`ownWorks.sort.${s}`)}</button>)}</div>
        <label className="wk-field"><span>{t('ownWorks.find')}</span><input type="search" value={find} onChange={(e) => { setFind(e.target.value); setMany(FIRST); }} /></label>
      </div>
      {shown.length === 0 ? <p className="wk-empty">{t(works.length === 0 ? 'ownWorks.none' : 'ownWorks.nothing')}</p> : (
        <ul className="sh-rows" data-own-count={shown.length}>{shown.slice(0, many).map((w) => <Row key={w.entry.id} work={w} where={libraries > 1 ? names.get(w.libraryId) ?? '' : ''} />)}</ul>
      )}
      {shown.length > many && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setMany(many + 200)}>{t('ownWorks.more', { count: shown.length - many })}</button>}
      {same.length > 0 && (
        <section className="lib-box" data-own="maybe">
          <h2 className="lib-box-h">{t('ownWorks.same.many')}</h2>
          <p className="ver-fact">{t('ownWorks.same.says')}</p>
          <KeepIn />
          {same.slice(0, 30).map(({ work, left }) => <div key={work.entry.id} className="ver-other"><h3 className="lib-box-sub">{work.title || t('common.untitled')}</h3><SameWork text={work.entry} found={left} reach={reach} onNo={() => setNo(saidNo())} /></div>)}
        </section>
      )}
      {works.length > 0 && <p className="sh-links"><a className="wk-link" href={connectPath()}>{t('ownWorks.connected.findAll')}</a></p>}
    </div>
  );
}

function Row({ work, where }: { work: OwnWork; where: string }) {
  const t = useT(), spoken = work.editions.filter((e) => e.step === 'spoken'), editions = work.editions.filter((e) => e.step === 'published'), published = editions[editions.length - 1], heard = spoken.filter((e) => e.recorded).length;
  const last = spoken[spoken.length - 1], words = work.editions.find((e) => e.words);
  const steps = [
    work.editions[0]!.words ? t('ownWorks.step.written') : '',
    last === undefined ? '' : spoken.length === 1 ? t('ownWorks.spokenOn', { date: last.date === '' ? '—' : dateWords(last.date) }) : t('ownWorks.spokenTimes', { count: spoken.length }),
    heard === 0 ? '' : t('ownWorks.recorded'),
    published === undefined ? '' : t('ownWorks.publishedOn', { date: published.date === '' ? '—' : dateWords(published.date) }), where
  ].filter((x) => x !== '');
  return (
    <li data-own-work={work.entry.id}>
      <a className="sh-row" href={hrefOf(work.entry) ?? '#'}>
        <span className="sh-row-title">{work.title || t('common.untitled')}</span>
        <span className="sh-row-meta">{[work.sort === 'text' ? '' : t(`ownWorks.one.${work.sort}`), ...steps].filter((x) => x !== '').join(' · ')}</span>
      </a>
      {words !== undefined && <p className="sh-links"><a className="wk-link" href={entryTextPath(words.entry.id)}>{t('versions.link')}</a></p>}
    </li>
  );
}
