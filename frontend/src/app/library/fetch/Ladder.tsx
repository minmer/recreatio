/**
 * A PASSAGE, AS FAR AS THIS READER MAY HAVE IT, HERE — the one piece for every place that names one: beside each other the editions from the open libraries,
 * the ones that can be read from their websites, and for the rest the link; at the end how to find it in one's own copy.
 *
 * From a website only after a tap on "Show text", or after the switch for this device; never ahead. The words live in this component and nowhere else: they
 * are gone when it closes or the page is left, and they are drawn as plain words, never through our own markup. Nothing waits for it.
 */
import './fetch.css';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { ringHere } from '../../core/ringOf';
import { Loading } from '../../ui/Loading';
import { formatBible } from '../bible';
import type { PlaceOptions } from '../locations';
import { pageStores } from '../libraryOpen';
import { loadedStores } from '../libraryStore';
import { formsIn } from '../passage/stream';
import { Passage, readerPath } from '../SourceJump';
import { setShowsAlways, useShowsAlways } from './device';
import { rowOf, sameEdition, shelf, type Here, type Row } from './shelf';
import { ownPsalms, ownTexts } from './own';
import { fetchPassage, type Fetched } from './passage';
import { askedPlace, planWork, workThere } from './plan';
import { deviceHere, loadSources, wireOf, type Sources } from './sources';

export interface LadderProps {
  /** The place as a person writes it: "Łk 10,30-37"; for a book its chapter. */
  readonly place: string;
  /** How the cited work counts its psalms. */
  readonly psalms?: string;
  /** The edition that is quoted, by its title: any other is said to be another. */
  readonly quoted?: string;
  /** A book without verses: whose it is, and the first and last words of the passage. */
  readonly work?: { readonly title: string; readonly author: string; readonly first?: string; readonly last?: string };
  /** Editions whose words stand here already (ids of works). */
  readonly shown?: readonly string[];
  readonly use?: 'read' | 'live';
  readonly heading?: boolean;
}

const NONE: Sources = { served: false, me: false, rows: [], templates: [] };
const EMPTY: readonly string[] = [];

export function Ladder({ place, psalms: counting = '', quoted, work, shown = EMPTY, use = 'read', heading = true }: LadderProps) {
  const t = useT(), always = useShowsAlways(), options = useMemo((): PlaceOptions => (counting === 'greek' ? { psalms: 'greek' } : {}), [counting]);
  const [sources, setSources] = useState<Sources | 'coming' | 'lost'>('coming'), [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    setSources('coming');
    loadSources().then((s) => { if (alive) setSources(s); }, () => { if (alive) setSources('lost'); });
    return () => { alive = false; };
  }, [round]);
  const spans = useMemo(() => (work === undefined ? askedPlace(place, options).spans : []), [place, options, work]);
  const { texts, psalms } = useMemo(() => {
    const open = work === undefined ? loadedStores() : [];
    /* somebody signed in who comes from a tower has the shelf of the world open only for this page; a visitor sees what the page itself decides to show */
    const stores = work !== undefined || ringHere() === null ? open : [...open, ...pageStores().filter((s) => !open.some((o) => o.libraryId === s.libraryId))];
    return { texts: ownTexts(stores, spans), psalms: ownPsalms(stores, spans) };
  }, [spans, work]);
  const rows = useMemo((): Row[] => {
    const { templates, me } = typeof sources === 'string' ? NONE : sources, here: Here = { templates, me, device: deviceHere, use };
    if (work === undefined) return shelf(here, place, texts, options);
    return templates.flatMap((one) => { const there = one.of === 'work' ? workThere(one, work.title, work.author) : undefined; return there === undefined ? [] : rowOf(one, planWork(one, there, place), here, place) ?? []; });
  }, [sources, place, options, texts, work, use]);
  const here = texts.filter((x) => !shown.includes(x.id)), nothing = here.length + psalms.length + rows.length === 0, said = spans.length === 0 ? place : formatBible(spans);
  if (work !== undefined && rows.length === 0) return null;
  return (
    <section className="fch" data-fetch-ladder={said} aria-label={t('fetch.title', { place: said })}>
      {heading && <h3 className="fch-head">{t('fetch.title', { place: said })}</h3>}
      <div className="fch-list">
        {here.map((x) => (
          <article key={x.id} className="fch-one" data-fetch-step="1">
            <h4>{x.title}</h4>
            {quoted !== undefined && quoted !== '' && quoted !== x.title && <p className="fch-quiet">{t('fetch.other')}</p>}
            <div className="fch-text">{x.links.map((l, i) => <Passage key={i} look={x.look} link={l} />)}</div>
            {window.location.hash.startsWith('#/workspace') && <p className="fch-acts">{x.links.slice(0, 1).map((l) => <a key="r" className="wk-link" href={readerPath(l)}>{t('fetch.reader')}</a>)}</p>}
          </article>
        ))}
        {psalms.map((p) => (
          <article key={p.id} className="fch-one" data-fetch-step="1">
            <h4>{p.title}</h4>
            {p.name !== '' && <p className="fch-quiet">{p.name}</p>}
            <p className="fch-quiet">{t(p.more ? 'fetch.prayedWhole' : 'fetch.prayed')}</p>
            <div className="fch-text">{p.lines.map((x, i) => <p key={i}>{x}</p>)}</div>
          </article>
        ))}
        {rows.map((r) => <Source key={`${r.key}|${place}`} row={r} always={always} quoted={quoted} work={work} />)}
      </div>
      {sources === 'coming' && <Loading lines={2} label={t('fetch.loading')} />}
      {sources === 'lost' && <p className="wk-note">{t('fetch.lost')} <button type="button" className="wk-link-btn" onClick={() => setRound((n) => n + 1)}>{t('fetch.again')}</button></p>}
      {typeof sources !== 'string' && nothing && <p className="fch-quiet">{t('fetch.none')}</p>}
      {spans.length > 0 && <p className="fch-quiet" data-fetch-copy="">{t('fetch.copy', { place: said })}</p>}
      {rows.some((r) => r.fetch) && (
        <label className="fch-always"><input type="checkbox" checked={always} onChange={(e) => setShowsAlways(e.target.checked)} data-fetch-always="" /><span>{t('fetch.always')} <span className="fch-quiet">{t('fetch.alwaysSays')}</span></span></label>
      )}
    </section>
  );
}

const NO_WAY = new Set(['net', 'slow', 'device']), WORTH = new Set(['app', 'counting', 'unsure', 'long']);

function Source({ row, always, quoted, work }: { row: Row; always: boolean; quoted?: string; work?: LadderProps['work'] }) {
  const t = useT(), { template: one, plan } = row, box = useRef<HTMLElement>(null);
  const [state, setState] = useState<'closed' | 'coming' | Fetched>('closed'), [closed, setClosed] = useState(false), run = useRef<AbortController | null>(null);
  const stop = (): void => { run.current?.abort(); run.current = null; };
  const show = (): void => {
    stop();
    const mine = new AbortController();
    run.current = mine;
    setState('coming');
    void (async () => {
      const got = await fetchPassage(one, plan, await wireOf(one), mine.signal, { first: formsIn(work?.first ?? '').slice(0, 12), last: formsIn(work?.last ?? '').slice(-12) }).catch((): Fetched => ({ ok: false, why: 'net' }));
      if (run.current === mine) setState(got);
    })();
  };
  /* Gone with the page, also from what a browser keeps of it to go back to. */
  useEffect(() => {
    const away = (): void => { stop(); setState('closed'); };
    window.addEventListener('pagehide', away);
    return () => { window.removeEventListener('pagehide', away); stop(); };
  }, []);
  /* The switch counts only for what somebody can see. */
  useEffect(() => {
    const e = box.current;
    if (!always || !row.fetch || closed || state !== 'closed' || e === null) return undefined;
    if (typeof IntersectionObserver === 'undefined') { show(); return undefined; }
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); show(); } });
    eye.observe(e);
    return () => eye.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [always, closed, row.fetch, state]);

  const got = typeof state === 'string' ? null : state, why = row.why !== undefined && WORTH.has(row.why) ? row.why : null, theres = [...new Set(plan.pages.flatMap((p) => p.there ?? []))];
  const link = (l: { url: string; says: string }, i: number) => (
    <a key={i} className="wk-link" href={l.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-fetch-link="">{t(one.listen ? 'fetch.listen' : 'fetch.link', { name: one.name })}{plan.links.length > 1 ? ` (${l.says})` : ''}</a>
  );
  return (
    <article ref={box} className="fch-one" data-fetch-source={one.key} data-fetch-step={got?.ok === true ? '3' : row.fetch && got === null ? '3' : '4'} data-fetch-state={typeof state === 'string' ? state : state.ok ? 'shown' : 'failed'} aria-busy={state === 'coming'}>
      <h4>{one.edition}</h4>
      <p className="fch-quiet">{one.name}{theres.length > 0 && ` · ${t('fetch.there', { place: theres.join('; ') })}`}</p>
      {quoted !== undefined && quoted !== '' && !one.listen && !sameEdition(one, { id: '', title: quoted, isbn: '' }) && <p className="fch-quiet">{t('fetch.other')}</p>}
      {why !== null && <p className="fch-quiet" data-fetch-why={why}>{t(`fetch.only.${why}`)}</p>}
      {state === 'coming' && <Loading lines={3} label={t('fetch.coming', { name: one.name })} />}
      {got?.ok === false && <p role="status" data-fetch-failed={got.why}>{t(NO_WAY.has(got.why) ? 'fetch.failed.net' : 'fetch.failed.not')}</p>}
      {got?.ok === true && <>
        {got.wholeVerse && <p className="fch-quiet" data-fetch-whole="">{t('fetch.wholeVerse')}</p>}
        <div className="fch-text" lang={one.lang} dir="ltr" data-print={one.rights.print ? 'yes' : 'no'} data-fetch-text="">
          {got.pieces.map((p, i) => (
            <div key={i}>
              {got.pieces.length > 1 && p.chapter > 0 && <p className="fch-quiet">{p.chapter}</p>}
              {p.verses.map((v) => <p key={v.n} className="fch-verse"><span>{v.n}</span><span>{v.lines.map((x, k) => <span key={k}>{x}</span>)}</span></p>)}
              {p.lines.map((x, k) => <p key={k}>{x}</p>)}
            </div>
          ))}
        </div>
        {!one.rights.print && <p className="fch-noprinted">{t('fetch.notPrinted')}</p>}
        <p className="fch-quiet">{t('fetch.from', { name: one.name })} {one.rights.says}</p>
      </>}
      <p className="fch-acts">
        {row.fetch && state !== 'coming' && got?.ok !== true && <button type="button" className="wk-btn" onClick={() => { setClosed(false); show(); }} data-fetch-show="">{t(got === null ? 'fetch.show' : 'fetch.again')}</button>}
        {(got?.ok === true || state === 'coming') && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { stop(); setClosed(true); setState('closed'); }} data-fetch-hide="">{t('fetch.hide')}</button>}
        {plan.links.map(link)}
      </p>
    </article>
  );
}
