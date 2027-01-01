/**
 * QUOTATIONS IN MY OWN TEXTS THAT COULD BE CONNECTED (`#/workspace/library/polaczenia[/<text>]`): words of mine that also stand in a source. What lies
 * here is looked through at once, the full texts of the books when somebody asks for it. One by one a person says yes or no; a yes writes a version
 * beside the text that names the place, the text itself stays as it is.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import { kindOf, str, type LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { openStores, storesNotOpen } from '../pointsAt';
import { carrierPath, entryTextPath } from '../versions/address';
import { groundOf } from '../versions/load';
import { firstWords, nameOf, placeWords } from '../versions/names';
import { NO_PLACE } from '../versions/page';
import { pointingAt, useOpenStores } from '../versions/useWorld';
import { asWording } from '../versions/version';
import { viewPath } from '../../routes';
import { addTo, around, connection, isConnected, noKey, ownText, seedsOf, type Hit, type OwnText, type Proposal, type Seeds } from './connect';
import { privateShelf, saidNo, sayNo, withoutWords } from './confirm';
import { KeepIn } from './KeepIn';
import type { Reach } from './editions';
import { booksIn, partsIn, throughBooks, throughThings } from './lookThrough';
import '../versions/versions.css';

const FIRST = 20, SOURCES = 5;
type Now = 'things' | 'books' | 'still';

export default function ConnectPage({ only = '' }: { only?: string }) {
  const t = useT(), { stores } = useOpenStores(), open = stores.map((s) => s.libraryId).sort().join('|');
  const [found, setFound] = useState<readonly Proposal[]>([]), [now, setNow] = useState<Now>('things'), [step, setStep] = useState<readonly [number, number]>([0, 0]), [closed, setClosed] = useState(0), [done, setDone] = useState(false);
  const [many, setMany] = useState(FIRST), [written, setWritten] = useState<ReadonlySet<string>>(new Set()), [no, setNo] = useState(saidNo), [failed, setFailed] = useState('');
  const run = useRef(0), seeds = useRef<Seeds | null>(null);
  const ground = useMemo(() => groundOf(undefined), []);
  const reach = useMemo((): Reach => ({ look: { get: (id) => ground.get(id), byKey: (key) => loadedStores().map((s) => s.ownByKey(key)).find((e) => e !== undefined) }, pointing: (id) => pointingAt(id, ground) }), [ground]);

  /** Finds are drawn in groups; what is on the page already keeps its place. */
  const collect = (mine: number) => {
    let waiting: { readonly text: OwnText; readonly mine: Proposal['mine']; readonly hit: Hit }[] = [], since = performance.now();
    const show = () => { const news = waiting; waiting = []; since = performance.now(); if (news.length > 0 && run.current === mine) setFound((was) => news.reduce<readonly Proposal[]>((all, one) => addTo(all, one.text, one.mine, one.hit), was)); };
    return { show, onFound: (text: OwnText, f: { readonly mine: Proposal['mine'] }, hit: Hit) => { if (!isConnected({ text, mine: f.mine }, hit, reach)) waiting.push({ text, mine: f.mine, hit }); }, onStep: (n: number, all: number) => { if (performance.now() - since > 250) { show(); if (run.current === mine) setStep([n, all]); } } };
  };
  useEffect(() => {
    const mine = run.current += 1, into = collect(mine);
    setFound([]); setNow('things'); setStep([0, 0]); setDone(false); setClosed(0);
    void (async () => {
      const all = loadedStores().flatMap((s) => s.all()).filter((e) => !NO_PLACE.has(e.kind));
      const texts: OwnText[] = [];
      for (const e of all) if (e.kind === 'text' || e.kind === 'delivery') { if (only !== '' && e.id !== only) continue; const one = ownText(e); if (one !== null) texts.push(one); if (texts.length % 20 === 0) await new Promise((next) => { setTimeout(next, 0); }); if (run.current !== mine) return; }
      seeds.current = seedsOf(texts);
      await throughThings(seeds.current, all, { stopped: () => run.current !== mine, onFound: into.onFound, onStep: into.onStep });
      into.show();
      if (run.current === mine) setNow('still');
    })();
    return () => { run.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, only]);

  const books = useMemo(() => booksIn(stores.flatMap((s) => s.all()), ground), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = async () => {
    const mine = run.current += 1, into = collect(mine);
    setNow('books'); setStep([0, partsIn(books)]);
    const got = await throughBooks(seeds.current!, books, ground, { stopped: () => run.current !== mine, onFound: into.onFound, onStep: (n, all) => { into.onStep(n, all); if (run.current === mine) setStep([n, all]); } });
    into.show();
    if (run.current === mine) { setNow('still'); setDone(true); setClosed(got.closed); }
  };
  const stop = () => { run.current += 1; setNow('still'); };

  const yes = async (p: Proposal, hit: Hit) => {
    setFailed('');
    const saves = connection(p, hit, reach, firstWords(p.words)), store = privateShelf(loadedStores());
    if (store === undefined || saves.length === 0) { setFailed(t('ownWorks.nowhere')); throw new Error('nowhere'); }
    const home = loadedStores().find((s) => s.own(p.text.entry.id) !== undefined)?.libraryId ?? '', known = (id: string) => loadedStores().some((s) => s.own(id) !== undefined);
    for (const one of withoutWords(saves, home, store.libraryId, known)) await (loadedStores().find((s) => s.own(one.id ?? '') !== undefined) ?? store).save(one);
    setWritten((had) => new Set([...had, noKey(p, hit)]));
  };
  const shown = found.map((p) => ({ ...p, hits: p.hits.filter((h) => !no.has(noKey(p, h))) })).filter((p) => p.hits.length > 0), text = only === '' ? undefined : ground.get(only), waiting = storesNotOpen(['books', 'liturgy', 'writing']).length;
  return (
    <div className="ver-page" data-own="connect" data-now={now}>
      <p className="sh-crumbs"><a href={viewPath('library')}>{t('library.list.title')}</a></p>
      <h1 className="wk-h1">{t('ownWorks.connect.title')}</h1>
      <p className="wk-lede">{t('ownWorks.connect.lead')}</p>
      {text !== undefined && <p>{t('ownWorks.connect.only')} <a className="wk-link" href={entryTextPath(text.id)}>{nameOf(text)}</a> · <a className="wk-link" href={viewPath('library', 'polaczenia')}>{t('ownWorks.connect.all')}</a></p>}
      <p role="status" className="ver-fact">{now === 'things' ? t('ownWorks.connect.things') : now === 'books' ? t('ownWorks.connect.books', { n: step[0], total: step[1] }) : t(done ? 'ownWorks.connect.doneAll' : 'ownWorks.connect.done', { count: shown.length })}{closed > 0 && ` ${t('ownWorks.connect.closed', { count: closed })}`}</p>
      <div className="wk-actions">
        {now === 'books' && <button type="button" className="wk-btn wk-btn-quiet" onClick={stop}>{t('ownWorks.connect.stop')}</button>}
        {now === 'still' && !done && books.length > 0 && <button type="button" className="wk-btn" onClick={() => void look().catch(() => { stop(); setFailed(t('common.failed')); })}>{t('ownWorks.connect.lookBooks', { count: books.length })}</button>}
        {now === 'still' && waiting > 0 && <WorkButton className="wk-btn wk-btn-quiet" label={t('versions.openMore', { count: waiting })} run={() => openStores(storesNotOpen(['books', 'liturgy', 'writing']))} />}
      </div>
      {now === 'still' && !done && books.length > 0 && <p className="ver-fact">{t('ownWorks.connect.booksSay')}</p>}
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
      {shown.length > 0 && <KeepIn />}
      <ul className="ver-list" data-proposals={shown.length}>{shown.slice(0, many).map((p) => <One key={p.id} p={p} written={written} onYes={yes} onNo={(h) => { sayNo(noKey(p, h)); setNo(saidNo()); }} ground={ground} />)}</ul>
      {shown.length > many && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setMany(many + FIRST)}>{t('ownWorks.more', { count: shown.length - many })}</button>}
    </div>
  );
}

function One({ p, written, onYes, onNo, ground }: { p: Proposal; written: ReadonlySet<string>; onYes: (p: Proposal, hit: Hit) => Promise<void>; onNo: (hit: Hit) => void; ground: ReturnType<typeof groundOf> }) {
  const t = useT(), [all, setAll] = useState(false), here = useMemo(() => around(p.text.pieces, p.mine), [p]);
  const mine = carrierPath({ in: 'text', entry: p.text.entry.id, field: p.text.field, words: p.mine, rev: '' });
  return (
    <li className="lib-box" data-proposal={p.id}>
      <p className="ver-fact"><a className="wk-link" href={mine}>{nameOf(p.text.entry)}</a></p>
      <p>{here.before !== '' && <span className="ver-fact">… {here.before}</span>}<strong>{p.words}</strong>{here.after !== '' && <span className="ver-fact">{here.after} …</span>}</p>
      <ul className="ver-list">{p.hits.slice(0, all ? undefined : SOURCES).map((h) => {
        const key = noKey(p, h), { name, href } = sourceName(h, ground), other = h.words.replace(/\s+/g, ' ') !== p.words.replace(/\s+/g, ' ');
        return (
          <li key={`${h.entry.id}/${h.place?.locator ?? ''}/${h.place?.part ?? ''}`} className="ver-other" data-hit={h.entry.id}>
            <p>{t('ownWorks.connect.stands')} <a className="wk-link" href={href}>{name}</a></p>
            {other && <p className="ver-original">{h.words}</p>}
            {written.has(key) ? <p role="status">{t('ownWorks.connect.written')}</p> : (
              <div className="wk-actions">
                <WorkButton className="wk-btn wk-btn-quiet" label={t('ownWorks.connect.yes')} run={() => onYes(p, h)} />
                <button type="button" className="wk-link-btn" onClick={() => onNo(h)}>{t('ownWorks.connect.no')}</button>
              </div>
            )}
          </li>
        );
      })}</ul>
      {!all && p.hits.length > SOURCES && <button type="button" className="wk-link-btn ver-left" onClick={() => setAll(true)}>{t('ownWorks.more', { count: p.hits.length - SOURCES })}</button>}
    </li>
  );
}
/** The book with its place; else what it is and what it is called. */
function sourceName(h: Hit, ground: ReturnType<typeof groundOf>): { readonly name: string; readonly href: string } {
  if (h.place !== undefined) { const { book, at } = placeWords(h.place, ground); return { name: [book, at].filter((x) => x !== '').join(', '), href: carrierPath(h.place) }; }
  const e: LibEntry = h.entry, stands = asWording(e)?.places[0], placed = stands === undefined ? { book: '', at: '' } : placeWords(stands, ground);
  const own = e.kind === 'quote' ? '' : str(e.data, 'title') || nameOf(e);
  return { name: `${[own, [placed.book, placed.at].filter((x) => x !== '').join(', ')].filter((x) => x !== '').join(' · ') || nameOf(e)} (${kindOf(e.kind)?.label.toLowerCase() ?? e.kind})`, href: entryTextPath(e.id, e.kind === 'work') };
}
