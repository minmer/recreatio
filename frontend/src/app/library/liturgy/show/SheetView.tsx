/**
 * 2026-12-28 (documentation/LITURGY.md, „Sheet music on the screen") — PAGES OF NOTES, in two views over the same `SheetBook`: on the big screen as many as fit
 * (two side by side, one, or a page in slices where the screen is low), and on a page of its own one below the other. White paper in both.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { useT } from '../../../core/i18n';
import type { SheetBook, SheetInfo } from './sheetBook';
import './show.css';
import './together.css';

const vars = (all: Readonly<Record<`--${string}`, string | number>>) => all as CSSProperties;

export const sheetName = (book: SheetBook, sheet: number): string => { const n = book.names[sheet]; return n === undefined ? '' : [n.title, n.label].filter((x) => x !== undefined && x !== '').join(' · '); };

/** What a sheet is — again, when one of its pages turned out not to be drawable (`again`). */
export function useSheet(book: SheetBook | null | undefined, sheet: number | undefined): { readonly info: SheetInfo | null; readonly failed: boolean; readonly again: () => void } {
  const [found, set] = useState<{ of: SheetBook; sheet: number; info: SheetInfo | null } | null>(null), [turn, setTurn] = useState(0);
  useEffect(() => {
    if (book == null || sheet === undefined) return undefined;
    let here = true;
    book.open(sheet).then((info) => { if (here) set({ of: book, sheet, info }); }, () => { if (here) set({ of: book, sheet, info: null }); });
    return () => { here = false; };
  }, [book, sheet, turn]);
  const mine = found !== null && found.of === book && found.sheet === sheet ? found : null;
  return { info: mine?.info ?? null, failed: mine !== null && mine.info === null, again: () => setTurn((n) => n + 1) };
}

/** One page. The picture takes no clicks, so nothing offers to save it. */
function Page({ book, sheet, page, of, onFailed, style }: { book: SheetBook; sheet: number; page: number; of: number; onFailed?: () => void; style?: CSSProperties }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  const say = useRef(onFailed);
  say.current = onFailed;
  useEffect(() => {
    let here = true;
    setFailed(false);
    book.page(sheet, page).then((u) => { if (here) setUrl(u); }, () => { if (here) { setFailed(true); say.current?.(); } });
    return () => { here = false; };
  }, [book, sheet, page, turn]);
  const label = t('liturgy.sheet.page', { page: page + 1, of });
  const waiting = failed ? <button type="button" className="wk-btn wk-btn-quiet" onClick={(e) => { e.stopPropagation(); setTurn(turn + 1); }}>{t('liturgy.sheet.again')}</button> : <span role="status">{label}</span>;
  return <div className="lit-page" style={style} data-sheet-page={page} data-loaded={url === null ? undefined : ''}>{url === null ? waiting : <img src={url} alt={label} draggable={false} />}</div>;
}
/** A file the app cannot draw: the browser's own view of it. */
function Raw({ book, sheet }: { book: SheetBook; sheet: number }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let here = true; book.page(sheet, 0).then((u) => { if (here) setUrl(u); }, () => undefined); return () => { here = false; }; }, [book, sheet]);
  return url === null ? <span role="status">{t('liturgy.sheet.opening')}</span> : <object className="lit-sheet-raw" data={url} type="application/pdf" aria-label={sheetName(book, sheet)}><p>{t('liturgy.sheet.noView')}</p></object>;
}

/* -- On the big screen ------------------------------------------------------------------------------------- */

/** What stands on the screen at one time: one page, two, or a part of one (`top`: how much of the page is above). */
export interface Stop { readonly pages: readonly number[]; readonly top: number; readonly wide: boolean }
const GAP = 0.012;
export function stopsOf(pages: readonly { readonly w: number; readonly h: number }[], width: number, height: number, slices: boolean): Stop[] {
  const out: Stop[] = [];
  for (let i = 0; i < pages.length;) {
    const p = pages[i], q = pages[i + 1], w = (height * p.w) / p.h;
    const tall = (width * p.h) / p.w, low = slices && height < 520 && w < width * 0.6 && tall > height;
    /* On a phone on its side two whole pages would fit — too small to sing from. */
    if (!low && q !== undefined && w + (height * q.w) / q.h + width * GAP <= width) { out.push({ pages: [i, i + 1], top: 0, wide: false }); i += 2; continue; }
    if (low) { const n = Math.ceil((tall - height) / (height * 0.86)) + 1; for (let k = 0; k < n; k += 1) out.push({ pages: [i], top: ((tall - height) * k) / (n - 1) / tall, wide: true }); }
    else out.push({ pages: [i], top: 0, wide: false });
    i += 1;
  }
  return out;
}
export function SheetStage({ book, sheet, info, stop, width, height, onFailed }: { book: SheetBook; sheet: number; info: SheetInfo | null; stop: Stop | undefined; width: number; height: number; onFailed: () => void }) {
  const t = useT();
  /* The next page a little earlier than it is asked for. */
  const next = stop === undefined ? -1 : stop.pages[stop.pages.length - 1] + 1, count = info === null || info.raw ? 0 : info.pages.length;
  useEffect(() => { if (next < 1 || next >= count) return undefined; const timer = window.setTimeout(() => void book.page(sheet, next).catch(() => undefined), 400); return () => window.clearTimeout(timer); }, [book, sheet, next, count]);
  if (info?.raw === true) return <Raw book={book} sheet={sheet} />;
  if (info === null || stop === undefined) return <span role="status">{t('liturgy.sheet.opening')}</span>;
  const size = (i: number): CSSProperties => { const p = info.pages[i]; const k = stop.wide ? width / p.w : Math.min(height / p.h, width / p.w); return { width: `${p.w * k}px`, height: `${p.h * k}px`, ...(stop.wide ? { marginTop: `${-stop.top * p.h * k}px` } : {}) }; };
  return <div className={`lit-sheet-stage${stop.wide ? ' is-wide' : ''}`} style={vars({ '--stage-w': `${width}px`, '--stage-h': `${height}px`, '--stage-gap': `${width * GAP}px` })}>{stop.pages.map((i) => <Page key={`${sheet}/${i}`} book={book} sheet={sheet} page={i} of={info.pages.length} onFailed={onFailed} style={size(i)} />)}</div>;
}

/* -- On a page of its own ------------------------------------------------------------------------------------- */

/** Whether the reader went somewhere else by their own movement: a finger, a wheel, a key — not what the app scrolls. */
export function useLeft(watch: boolean): [boolean, (left: boolean) => void] {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!watch) return undefined;
    const left = () => setAway(true);
    const key = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !(e.target instanceof HTMLButtonElement)) left(); };
    window.addEventListener('wheel', left, { passive: true }); window.addEventListener('touchmove', left, { passive: true }); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('wheel', left); window.removeEventListener('touchmove', left); window.removeEventListener('keydown', key); };
  }, [watch]);
  return [away, setAway];
}

/** All pages of a sheet, one below the other. `at`: the page the leader is on; `onPage`: this is the leader's own page; without both everybody goes for themselves. */
export function SheetPages({ book, sheet, at = null, zoom = 1, onPage, onCount }: { book: SheetBook; sheet: number; at?: number | null; zoom?: number; onPage?: (page: number) => void; onCount?: (count: number) => void }) {
  const t = useT();
  const { info, failed, again } = useSheet(book, sheet);
  const box = useRef<HTMLDivElement | null>(null);
  const [away, setAway] = useLeft(at !== null && onPage === undefined);
  const [near, setNear] = useState<ReadonlySet<number>>(new Set());
  const count = info === null ? 0 : info.raw ? 1 : info.pages.length;
  useEffect(() => { if (count > 0) onCount?.(count); }, [count, onCount]);
  useEffect(() => {
    setNear(new Set());
    const root = box.current;
    if (root === null || count === 0) return undefined;
    const watch = new IntersectionObserver((seen) => { const came = seen.filter((s) => s.isIntersecting).map((s) => Number((s.target as HTMLElement).dataset.n)); if (came.length > 0) setNear((was) => new Set([...was, ...came])); }, { rootMargin: '100% 0px' });
    root.querySelectorAll('[data-n]').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [book, sheet, count]);
  useEffect(() => {
    if (at === null || away || count === 0) return;
    box.current?.querySelector(`[data-n="${at}"]`)?.scrollIntoView({ block: 'start' });
  }, [at, away, count, sheet]);
  if (failed) return <p className="wk-note" role="status">{t('liturgy.sheet.lost')} <button type="button" className="wk-link-btn" onClick={again}>{t('liturgy.sheet.again')}</button></p>;
  if (info === null) return <p className="wk-note" role="status">{t('liturgy.sheet.opening')}</p>;
  if (info.raw) return <Raw book={book} sheet={sheet} />;
  return (
    <div ref={box} className="lit-sheet" data-sheet={sheet} style={vars({ '--sheet-zoom': zoom })}>
      {info.pages.map((p, i) => {
        const shape = vars({ '--page-shape': `${p.w} / ${p.h}` });
        const inside = near.has(i) || i === at ? <Page book={book} sheet={sheet} page={i} of={info.pages.length} onFailed={again} style={shape} /> : <div className="lit-page" style={shape} />;
        return onPage === undefined ? <div key={i} data-n={i} className="lit-sheet-one">{inside}</div>
          : <button key={i} type="button" data-n={i} className="lit-sheet-one" aria-current={i === at ? 'page' : undefined} aria-label={t('liturgy.sheet.page', { page: i + 1, of: info.pages.length })} onClick={() => onPage(i)}>{inside}</button>;
      })}
      {away && at !== null && <button type="button" className="wk-btn lit-doc-back" data-together-back="" onClick={() => setAway(false)}>{t('liturgy.together.back')}</button>}
    </div>
  );
}
