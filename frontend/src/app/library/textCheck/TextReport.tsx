/**
 * "WHAT IS NOT RIGHT IN MY TEXTS" — `#/workspace/library/braki`: every book this account may write in, with what is missing or broken in its text; each
 * line leads to its place in the reader. It looks through the texts by itself, in the background; it can be stopped, and what it knows stays on this
 * device (`scan.ts`). Nothing is changed from here.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import type { Ring } from '../../core/keys';
import { useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { loadTex } from '../../ui/tex/Tex';
import { libraryKindOf, type OpenLibrary } from '../library';
import { workTitle } from '../libraryKinds';
import { storeOf } from '../libraryStore';
import { blockAddress } from '../figures/context';
import { LINE_KINDS, texFault, type TextLine } from './findings';
import { OTHERS } from './others';
import { lookThrough, textsIn, workOf, type TextResult, type TextRow } from './scan';
import '../figures/figures.css';
import './textCheck.css';


const FIRST = 40;

export function TextReport({ ring, libraries }: { readonly ring: Ring; readonly libraries: readonly OpenLibrary[] }) {
  const t = useT();
  const [results, setResults] = useState<ReadonlyMap<string, TextResult>>(new Map());
  const [rows, setRows] = useState<readonly TextRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState(0);
  const [running, setRunning] = useState(false);
  const [only, setOnly] = useState('');
  const [find, setFind] = useState('');
  const [noTex, setNoTex] = useState(false);
  const stop = useRef(false);
  const books = useMemo(() => libraries.filter((l) => l.writes && libraryKindOf(l) === 'books'), [libraries]);
  const look = (id: string) => { for (const l of libraries) { const e = storeOf(ring, l).own(id); if (e !== undefined) return e; } return undefined; };

  useEffect(() => {
    let alive = true;
    void (async () => {
      const stores = books.map((l) => ({ store: storeOf(ring, l), publicArea: l.areaPublic === true }));
      const done = await Promise.all(stores.map(({ store }) => store.sync().then(() => true, () => store.loaded)));
      if (!alive) return;
      setFailed(done.some((ok) => !ok));
      setRows(textsIn(stores.filter((s) => s.store.loaded)));
    })();
    return () => { alive = false; };
  }, [ring, books]);

  useEffect(() => {
    if (rows === null) return undefined;
    let alive = true;
    stop.current = false;
    setRunning(true);
    void (async () => {
      const api = await loadTex().catch(() => null);
      if (!alive) return;
      setNoTex(api === null);
      /* The rows appear in groups: with 250 books known already, one drawing for each of them would be the slowest part. */
      let waiting: TextResult[] = [], since = performance.now();
      const show = () => { const now = waiting; waiting = []; since = performance.now(); if (alive && now.length > 0) setResults((was) => { const next = new Map(was); for (const r of now) next.set(r.row.entry.id, r); return next; }); };
      for (const row of rows) {
        if (!alive || stop.current) break;
        const one = await lookThrough(row, api?.checkTex ?? null, workOf(row, look), () => !alive || stop.current).catch((): TextResult => ({ row, lines: [], unread: row.manifest.parts.length }));
        if (one !== null) waiting.push(one);
        if (performance.now() - since > 250) show();
      }
      show();
      if (alive) setRunning(false);
    })();
    return () => { alive = false; };
  }, [rows, run]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => [...results.values()].map((r) => {
    const work = workOf(r.row, look);
    return { ...r, title: work === undefined ? t('textCheck.unknownBook') : workTitle(work.data), workId: work?.id ?? r.row.manifest.work };
  }).sort((a, b) => b.lines.length - a.lines.length || a.title.localeCompare(b.title)), [results]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (kind: string): string => OTHERS.find((o) => o.id === kind)?.title() ?? t(`textCheck.kind.${kind}`);
  const counts = useMemo(() => { const c = new Map<string, number>(); for (const b of list) for (const l of b.lines) c.set(l.kind, (c.get(l.kind) ?? 0) + 1); return c; }, [list]);
  const kinds = [...LINE_KINDS, ...OTHERS.map((o) => o.id)].filter((k) => (counts.get(k) ?? 0) > 0);
  const wanted = find.trim().toLowerCase();
  const shown = list.map((b) => ({ ...b, lines: only === '' ? b.lines : b.lines.filter((l) => l.kind === only) }))
    .filter((b) => (b.lines.length > 0 || b.unread > 0) && (wanted === '' || b.title.toLowerCase().includes(wanted)));
  const good = list.filter((b) => b.lines.length === 0 && b.unread === 0).length;

  return (
    <div className="ui-page tck" data-text-report={running ? 'running' : 'still'}>
      <p><a className="wk-link" href={viewPath('library')}>← {t('library.view.allLibraries')}</a></p>
      <h1 className="wk-h1">{t('textCheck.title')}</h1>
      {failed && <p className="wk-note">{t('textCheck.someClosed')}</p>}
      {noTex && <p className="wk-note">{t('textCheck.noTex')}</p>}
      {rows !== null && rows.length === 0 && <p className="wk-empty">{t('textCheck.noTexts')}</p>}
      {(rows === null || rows.length > 0) && (
        <div className="wk-actions" role="status">
          <span data-text-report-count="">{rows === null ? t('textCheck.opening') : t(running ? 'textCheck.reading' : 'textCheck.read', { n: results.size, count: rows.length })}</span>
          {running ? <button type="button" className="wk-link-btn" data-text-report-stop="" onClick={() => { stop.current = true; }}>{t('textCheck.stop')}</button>
            : rows !== null && results.size < rows.length && <button type="button" className="wk-btn wk-btn-quiet" data-text-report-on="" onClick={() => setRun(run + 1)}>{t('textCheck.goOn')}</button>}
        </div>
      )}
      {kinds.length > 0 && (
        <div className="tck-filter" role="group" aria-label={t('textCheck.filter')}>
          <button type="button" className="tck-chip" aria-pressed={only === ''} onClick={() => setOnly('')}>{t('textCheck.all')}</button>
          {kinds.map((k) => <button key={k} type="button" className="tck-chip" aria-pressed={only === k} data-text-kind={k} onClick={() => setOnly(only === k ? '' : k)}>{nameOf(k)} <span className="lib-count">{counts.get(k)}</span></button>)}
        </div>
      )}
      {list.length > 8 && <label className="wk-field"><span>{t('textCheck.find')}</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>}
      <ul className="tck-books">
        {shown.map((b) => <Book key={b.row.entry.id} title={b.title} lines={b.lines} unread={b.unread} libraryId={b.row.store.libraryId} workId={b.workId} labelOf={(id) => b.row.manifest.parts.find((p) => p.id === id)?.label ?? ''} nameOf={nameOf} />)}
      </ul>
      {good > 0 && only === '' && wanted === '' && <p className="wk-note" data-text-good={good}>{t('textCheck.good', { count: good })}</p>}
    </div>
  );
}

function Book({ title, lines, unread, libraryId, workId, labelOf, nameOf }: {
  readonly title: string; readonly lines: readonly TextLine[]; readonly unread: number; readonly libraryId: string; readonly workId: string; readonly labelOf: (part: string) => string; readonly nameOf: (kind: string) => string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [most, setMost] = useState(FIRST);
  const hrefOf = (l: TextLine): string => l.href ?? viewPath('library', libraryId, workId, 'tekst', ...(l.part === '' ? [] : [blockAddress(l.part, l.index ?? 0)]));
  return (
    <li data-text-book={workId}>
      <button type="button" className="tck-book" aria-expanded={open} onClick={() => setOpen(!open)}><span>{title}</span> <span className="lib-count">{lines.length}</span></button>
      {open && (
        <>
          <ul className="tck-lines">
            {lines.slice(0, most).map((l, i) => (
              <li key={i} data-text-line={l.kind}>
                <a href={hrefOf(l)}>{nameOf(l.kind)}{l.what === '' ? '' : `: ${l.what}`}</a>
                {l.part !== '' && l.what !== labelOf(l.part) && <span className="fig-note"> {labelOf(l.part)}</span>}
                {l.why !== undefined && l.why !== '' && (l.kind === 'formula'
                  ? <details className="fig-note tck-why" data-text-tex=""><summary>{t(`textCheck.tex.${texFault(l.why)}`)}</summary><code lang="en">{l.why}</code></details>
                  : <span className="fig-note tck-why">{l.why}</span>)}
              </li>
            ))}
          </ul>
          {lines.length > most && <button type="button" className="wk-link-btn" onClick={() => setMost(most + 200)}>{t('textCheck.more', { count: lines.length - most })}</button>}
          {unread > 0 && <p className="wk-note">{t('textCheck.unread', { count: unread })}</p>}
        </>
      )}
    </li>
  );
}
