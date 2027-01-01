/**
 * THE FOUR VIEWS OF ONE SERMON, DRAWN (2026-12-23) — Transkrypt, Artykuł and Plan (Tafla is `board/TaflaView`), the tabs between
 * them, the panel of the chosen point and the bar of what is playing. All of them stand on the plan point id and follow the page's
 * one player (`usePlayerNow`); the workspace page and the Lektorium page draw the same components (readers without notes).
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { useT, type T } from '../../../core/i18n';
import { IMPROVE_KINDS, str, type LibEntry, type Lookup } from '../../../library/libraryKinds';
import { parseMarkup, plainText, type Block } from '../../../library/libraryMarkup';
import { Blocks, countNotes, NoteList, type CiteHow, type Notes } from '../../../library/markupView';
import { dateWords, pointKindLabel, secondsOf, timeText } from '../../sermon';
import type { ImproveNote } from '../boardData';
import { SERMON_VIEWS, type SermonViewKind } from '../modes';
import { usePlayerBus, usePlayerNow } from '../playerBus';
import { correctionsOf, type Correction } from '../sermonModel';
import { isContext, passageAt } from '../context';
import { highlight, rangeOfWords } from '../wordRange';
import { placeOf } from '../transcript';
import { ContextNote, copyWithNotes, type CopySource } from './ContextNote';
import { articleChunks, excerptOf, pointNow, segmentAt, segmentPoints, type Chunk, type DeliveryAt, type PointRow } from './pageModel';
import type { PagePoint } from './pageWork';

/* -- Small pieces ------------------------------------------------------------------------------------------------------------ */

/** Markup drawn without footnote numbers (a transcript paragraph, a plan point). */
export function Markup({ source, look, prefix }: { source: string; look: Lookup; prefix: string }) {
  const blocks = useMemo(() => parseMarkup(source), [source]);
  return <Blocks blocks={blocks} look={look} notes={null} prefix={prefix} />;
}

/** Short names of deliveries for chips („Msza 11.00"); the date when there is no occasion; numbered when two are the same. */
export function deliveryNames(deliveries: readonly LibEntry[], t: T): Map<string, string> {
  const base = deliveries.map((d) => str(d.data, 'occasion').trim() || (str(d.data, 'date') === '' ? t('sermonPage.delivery.noDate') : dateWords(str(d.data, 'date'), t.lang)));
  return new Map(deliveries.map((d, i) => [d.id, base.filter((b) => b === base[i]).length > 1 ? t('sermonPage.delivery.numbered', { name: base[i]!, n: i + 1 }) : base[i]!]));
}

/** Text of a point for a line (its own words, short). */
export const pointWords = (row: PointRow | undefined): string => (row === undefined ? '' : (row.point.short || plainText(row.point.text)).replace(/\s+/g, ' ').trim());

/** The deliveries that say anything about the plan (coverage); the others get no cells. */
const markedOf = (dels: readonly DeliveryAt[]): Set<string> => new Set(dels.filter((d) => d.coverage.size > 0 || d.stretches.length > 0).map((d) => d.delivery.id));

/** A click on a paragraph that is not on a link or button inside it. */
const plainClick = (e: MouseEvent): boolean => !(e.target instanceof Element && e.target.closest('a, button, input, select, textarea, summary') !== null);

/** Scroll a row into view inside its box (the page itself does not move). */
function keepInBox(box: HTMLElement | null, row: Element | null | undefined): void {
  if (box === null || !(row instanceof HTMLElement)) return;
  if (row.offsetTop < box.scrollTop || row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, row.offsetTop - 24), behavior: 'smooth' });
}

/* -- Tabs -------------------------------------------------------------------------------------------------------------------- */

/** The four views. With `href` they are links (the workspace keeps view, point and delivery in the address), else buttons. */
export function ViewTabs({ view, href, onView, has, only }: { view: SermonViewKind; href?: (v: SermonViewKind) => string; onView?: (v: SermonViewKind) => void; has?: (v: SermonViewKind) => boolean; only?: readonly SermonViewKind[] }) {
  const t = useT();
  /* 2026-12-25 — only the views this text has (`viewsOf`), and the one shown */
  return (
    <nav className="wk-seg sm-pg-views" aria-label={t('sermonPage.views.label')}>
      {SERMON_VIEWS.filter((v) => only === undefined || only.includes(v) || v === view).map((v) => {
        const cls = `wk-seg-opt${v === view ? ' wk-seg-on' : ''}${has !== undefined && !has(v) ? ' is-empty' : ''}`;
        return href !== undefined
          ? <a key={v} className={cls} href={href(v)} aria-current={v === view ? 'page' : undefined} title={t(`sermonPage.views.says.${v}`)} data-sermon-view={v}>{t(`sermonPage.views.${v}`)}</a>
          : <button key={v} type="button" className={cls} aria-pressed={v === view} title={t(`sermonPage.views.says.${v}`)} data-sermon-view={v} onClick={() => onView?.(v)}>{t(`sermonPage.views.${v}`)}</button>;
      })}
    </nav>
  );
}

/* -- Now playing --------------------------------------------------------------------------------------------------------------- */

/** One line while a recording plays: which delivery, the time, the point being spoken; pause. Stays in view while scrolling. */
export function NowBar({ dels, names, rows, onPoint }: { dels: readonly DeliveryAt[]; names: ReadonlyMap<string, string>; rows: ReadonlyMap<string, PointRow>; onPoint: (id: string) => void }) {
  const t = useT();
  const now = usePlayerNow();
  const bus = usePlayerBus();
  if (!now.playing || now.delivery === null || bus === null) return null;
  const point = pointNow(dels.find((d) => d.delivery.id === now.delivery), now.seconds);
  const row = point === null ? undefined : rows.get(point);
  return (
    <div className="sm-pg-now" role="status" data-sermon-now={point ?? ''}>
      <span className="sm-pg-now-time">{names.get(now.delivery) ?? ''} · {timeText(now.seconds)}</span>
      {row !== undefined && <button type="button" className="wk-link-btn sm-pg-now-point" onClick={() => onPoint(row.point.id)}>{row.number} {pointWords(row)}</button>}
      <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => bus.pause()}>{t('sermonPage.now.pause')}</button>
    </div>
  );
}

/* -- Plan ---------------------------------------------------------------------------------------------------------------------- */

/**
 * PLAN — the outliner list with, per point, every delivery: ▶ plays exactly its stretch, „pominięte" when it was left out, its place
 * in the spoken order and ↺ when it was moved. The point being spoken is marked; a click chooses a point (and, while a recording
 * plays, jumps to where the point starts in it).
 */
export function PlanView({ rows, dels, names, chosen, onPoint, drawPoint, empty, contexts, look }: {
  rows: readonly PointRow[];
  dels: readonly DeliveryAt[];
  names: ReadonlyMap<string, string>;
  chosen: string | null;
  onPoint: (id: string | null) => void;
  drawPoint: (row: PointRow) => ReactNode;
  empty: ReactNode;
  /** 2026-12-26 — context notes by the point spoken then (`notesByPoint`): a small mark, a tap opens them. */
  contexts?: ReadonlyMap<string, readonly Correction[]>;
  look: Lookup;
}) {
  const t = useT();
  const now = usePlayerNow();
  const bus = usePlayerBus();
  const loaded = dels.find((d) => d.delivery.id === now.delivery);
  const speaking = now.playing || now.seconds > 0 ? pointNow(loaded, now.seconds) : null;
  const marked = markedOf(dels);
  const [noted, setNoted] = useState<string | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  useEffect(() => {
    if (chosen === null) return;
    const row = list.current?.querySelector(`[data-point="${CSS.escape(chosen)}"]`);
    if (row instanceof HTMLElement && typeof row.scrollIntoView === 'function') {
      const r = row.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [chosen]);
  if (rows.length === 0) return <div className="sm-pg-empty">{empty}</div>;
  const choose = (row: PointRow) => {
    const id = row.point.id;
    onPoint(chosen === id ? null : id);
    if (bus !== null && now.playing && loaded !== undefined) { const s = loaded.byPoint.get(id); if (s !== undefined) bus.play(loaded.delivery.id, s.from); }
  };
  return (
    <div className="sm-pg-planview" data-sermon-part="plan-view">
      {marked.size > 0 && <p className="sm-pg-legend">{t('sermonPage.plan.legend')}</p>}
      <ol className="sm-pg-plan" ref={list}>
        {rows.map((row) => {
          const id = row.point.id;
          const cls = ['sm-pg-pt', `is-d${row.point.depth}`, row.point.skipped ? 'is-skipped' : '', row.point.kind === 'block' ? 'is-block' : '', id === chosen ? 'is-chosen' : '', id === speaking ? 'is-now' : ''].filter(Boolean).join(' ');
          return (
            <li key={id} className={cls} data-point={id} {...(id === speaking ? { 'data-now': '' } : {})}>
              <button type="button" className="sm-pg-no" aria-pressed={id === chosen} aria-label={t('sermonPage.plan.choose', { number: row.number })} onClick={() => choose(row)}>{row.number}</button>
              <div className="sm-pg-pt-main">
                {/* a mouse shortcut; the number button is the keyboard way */}
                <div className="sm-pg-pt-text" onClick={(e) => { if (plainClick(e)) choose(row); }}>
                  {row.point.kind !== 'thought' && row.point.kind !== 'quote' && row.point.kind !== 'block' && <span className="sm-pg-kind">{pointKindLabel(row.point.kind)}</span>}
                  {row.point.kind === 'block' && <span className="sm-pg-kind is-block">{t('sermonPage.plan.block')}</span>}
                  {row.point.skipped && <span className="sm-pg-kind is-skipped">{t('sermonPage.plan.skipped')}</span>}
                  {drawPoint(row)}
                </div>
                {(contexts?.get(id)?.length ?? 0) > 0 && (
                  <div className="sm-context-point">
                    <button type="button" className="sm-context-mark" aria-expanded={noted === id} onClick={() => setNoted(noted === id ? null : id)} data-context-point={id}>{t('sermonPage.context.mark', { count: contexts!.get(id)!.length })}</button>
                    {noted === id && contexts!.get(id)!.map((n, i) => <ContextNote key={n.id} note={n} look={look} prefix={`pc-${id}-${i}-`} quote />)}
                  </div>
                )}
                {marked.size > 0 && !row.point.skipped && row.point.kind !== 'block' && (
                  <ul className="sm-pg-cells" aria-label={t('sermonPage.plan.cells')}>
                    {row.cells.filter((c) => marked.has(c.delivery)).map((cell) => {
                      const name = names.get(cell.delivery) ?? '';
                      const s = cell.stretch;
                      if (s !== null) {
                        return (
                          <li key={cell.delivery}>
                            <button type="button" className={`sm-pg-cell is-${cell.state || 'said'}${cell.moved ? ' is-moved' : ''}`} data-sermon-stretch={`${cell.delivery}:${s.from}`}
                              aria-label={t('sermonPage.plan.playStretch', { delivery: name, from: timeText(s.from), to: s.to === null ? '…' : timeText(s.to) })}
                              onClick={() => bus?.play(cell.delivery, s.from, s.to)}>
                              <span aria-hidden="true">▶</span> {name} <span className="sm-pg-cell-time">{timeText(s.from)}</span>
                              <span className="sm-pg-cell-n" title={t('sermonPage.plan.spoken', { n: s.n })}>#{s.n}</span>
                              {cell.state === 'short' && <span className="sm-pg-cell-state">{t('sermonPage.plan.short')}</span>}
                              {cell.moved && <span className="sm-pg-cell-moved" title={t('sermonPage.plan.movedSays')}>↺ {t('sermonPage.plan.moved')}</span>}
                            </button>
                          </li>
                        );
                      }
                      return (
                        <li key={cell.delivery}>
                          <span className={`sm-pg-cell is-${cell.state === 'skipped' ? 'skipped' : 'open'}`}>
                            {name}: {cell.state === 'skipped' ? t('sermonPage.plan.skipped') : t('sermonPage.plan.unmarked')}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* -- Transkrypt ---------------------------------------------------------------------------------------------------------------- */

/**
 * TRANSKRYPT — the chosen delivery's transcript with its times: the paragraph sounding now and the point being spoken are marked,
 * the plan points stand as headings in the margin where they begin, corrections stand in the text. A search hit (`?t=`) is marked.
 * 2026-12-26 — a context note stands open before its paragraph, its words marked in it; copying them takes the note along.
 */
/** What stands at its moment in the transcript besides the delivery's own corrections (2026-12-26); `mark`: the circle a piece lies in. */
export interface TranscriptWork {
  readonly corrections: readonly Correction[];
  readonly points: readonly PagePoint[];
  readonly notes: readonly ImproveNote[];
  readonly mark: (what: object) => ReactNode;
}

export function TranscriptView({ d, rows, chosen, onPoint, hit, look, prefix, empty, work, source }: {
  d: DeliveryAt | null;
  rows: ReadonlyMap<string, PointRow>;
  chosen: string | null;
  onPoint: (id: string | null) => void;
  hit: number | null;
  look: Lookup;
  prefix: string;
  empty: ReactNode;
  work?: TranscriptWork;
  /** What copied words with a context note say about where they come from. */
  source: CopySource;
}) {
  const t = useT();
  const now = usePlayerNow();
  const bus = usePlayerBus();
  const box = useRef<HTMLDivElement | null>(null);
  const segments = useMemo(() => d?.segments ?? [], [d]);
  const marks = useMemo(() => (d === null ? [] : segmentPoints(d.segments, d.stretches)), [d]);
  const corrections = useMemo(() => work?.corrections ?? (d === null ? [] : correctionsOf(d.delivery.data)), [d, work]);
  const asides = useMemo(() => [
    ...(work?.points ?? []).filter((p) => p.at !== null).map((p) => ({ what: p as object, key: `p-${p.id}`, kind: 'point' as const, text: p.text, at: p.at! })),
    ...(work?.notes ?? []).flatMap((n) => { const at = secondsOf(n.at); return at === null ? [] : [{ what: n as object, key: `n-${n.id}`, kind: 'note' as const, text: n.text || n.sentence, at }]; })
  ].map((a) => ({ ...a, i: Math.max(0, segmentAt(segments, a.at)) })), [work, segments]);
  const placed = useMemo(() => corrections.map((c) => placeOf(c, segments)), [corrections, segments]);
  const here = d !== null && now.delivery === d.delivery.id;
  const current = here && (now.playing || now.seconds > 0) ? segmentAt(segments, now.seconds) : -1;
  const speaking = here ? pointNow(d ?? undefined, now.seconds) : null;
  /* 2026-12-26 — a link near a context note leads to the whole passage from its beginning */
  const passage = useMemo(() => (hit === null ? null : passageAt(corrections.filter(isContext), segments, hit)), [hit, corrections, segments]);
  const hitAt = hit === null ? -1 : segmentAt(segments, hit);
  const words = (i: number): Element | null => box.current?.querySelector(`[data-words="${i}"]`) ?? null;
  useEffect(() => highlight('sm-context', corrections.flatMap((c, j) => {
    const el = isContext(c) && placed[j] !== null ? words(placed[j]!) : null;
    const range = el === null ? null : rangeOfWords(el, c.quote);
    return range === null ? [] : [range];
  })), [corrections, placed, segments]);

  useEffect(() => { keepInBox(box.current, box.current?.querySelector('[data-now]')); }, [current]);
  useEffect(() => { if (chosen !== null) keepInBox(box.current, box.current?.querySelector(`[data-mark="${CSS.escape(chosen)}"]`)); }, [chosen]);
  useEffect(() => { if (hitAt >= 0) keepInBox(box.current, box.current?.querySelector('[data-hit]')); }, [hitAt, passage]);

  if (d === null || segments.length === 0) return <div className="sm-pg-empty">{empty}</div>;
  const id = d.delivery.id;
  const noteExtra = (c: Correction): ReactNode => (work === undefined ? null : <>{c.proposed && <> · {t('sermonPage.work.toCheck')}</>} {work.mark(c)}</>);
  return (
    <div className="sm-pg-transcript" data-sermon-part="transcript"
      onCopy={(e) => copyWithNotes(e, segments.flatMap((_, i) => { const notes = corrections.filter((c, j) => isContext(c) && placed[j] === i); return notes.length === 0 ? [] : [{ el: words(i), notes, d, whole: true }]; }), source)}>
      {corrections.map((c, j) => isContext(c) && placed[j] === null && <ContextNote key={c.id} note={c} look={look} prefix={`${prefix}u${j}-`} extra={noteExtra(c)} quote />)}
      <div className="sm-pg-tr-box lib-body" ref={box} tabIndex={0} role="region" aria-label={t('sermonPage.views.transkrypt')}>
        {segments.map((s, i) => {
          const p = marks[i] ?? null;
          const starts = p !== null && p !== (marks[i - 1] ?? null);
          const row = p === null ? undefined : rows.get(p);
          const cls = ['sm-pg-seg', i === current ? 'is-now' : '', p !== null && p === chosen ? 'is-chosen' : '', p !== null && p === speaking ? 'is-speaking' : '', passage !== null && i >= passage.first && i <= passage.last && i >= 0 ? 'is-hit' : ''].filter(Boolean).join(' ');
          return (
            <div key={i} className={cls} {...(i === current ? { 'data-now': '' } : {})} {...(passage !== null && i === passage.first ? { 'data-hit': '' } : {})} {...(starts ? { 'data-mark': p } : {})}>
              <div className="sm-pg-seg-side">
                {starts && row !== undefined && (
                  <button type="button" className="sm-pg-mark" aria-pressed={p === chosen} onClick={() => onPoint(p === chosen ? null : p)}>
                    <span className="sm-pg-mark-no">{row.number}</span> {pointWords(row)}
                  </button>
                )}
                {s.at !== null && (
                  <button type="button" className="lib-mark-time" onClick={() => bus?.play(id, s.at!)} aria-label={t('sermonPage.transcript.playFrom', { time: timeText(s.at) })}>{timeText(s.at)}</button>
                )}
              </div>
              <div className="sm-pg-seg-text">
                {corrections.map((c, j) => isContext(c) && placed[j] === i && <ContextNote key={c.id} note={c} look={look} prefix={`${prefix}x${j}-`} extra={noteExtra(c)} />)}
                <div className="sm-pg-seg-words" data-words={i}><Markup source={s.text} look={look} prefix={`${prefix}s${i}-`} /></div>
                {corrections.map((c, j) => !isContext(c) && placed[j] === i && (
                  <aside key={c.id} className="sm-fix" data-sermon-fix={c.id}>
                    <span className="sm-correction-kind">{t('sermonPage.transcript.correction')}{c.proposed && work !== undefined && <> · {t('sermonPage.work.toCheck')}</>} {work?.mark(c)}</span>
                    {c.was !== '' && <p className="sm-was">{c.was}</p>}
                    <div className="sm-right"><Markup source={c.right} look={look} prefix={`${prefix}c${j}-`} /></div>
                  </aside>
                ))}
                {asides.map((a, j) => a.i === i && (
                  <aside key={`${a.key}-${j}`} className="sm-fix" data-sermon-aside={a.kind}>
                    <span className="sm-correction-kind">{t(`sermonPage.work.${a.kind}`)} · {timeText(a.at)} {work?.mark(a.what)}</span>
                    <div><Markup source={a.text} look={look} prefix={`${prefix}w${j}-`} /></div>
                  </aside>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -- Artykuł ------------------------------------------------------------------------------------------------------------------- */

export interface Article {
  readonly chunks: readonly Chunk[];
  readonly trees: readonly (readonly Block[])[];
  readonly notes: Notes;
}

/** The body read once: paragraphs with their points, their trees, their footnotes. */
export function useArticle(body: string, look: Lookup, how?: CiteHow): Article {
  const revision = look.revision ?? 0;
  const chunks = useMemo(() => articleChunks(body), [body]);
  const trees = useMemo(() => chunks.map((c) => parseMarkup(c.markup)), [chunks]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notes = useMemo(() => countNotes(trees, look, how), [trees, look, revision, how]);
  return { chunks, trees, notes };
}

/**
 * ARTYKUŁ — the body as a reading text; each paragraph belongs to the point its marker names (`{point=z3}`); a click on a paragraph
 * chooses its point; the chosen point's paragraphs (and the one being spoken) are marked.
 */
export function ArticleView({ art, rows, dels, chosen, onPoint, look, prefix, empty, author = false }: {
  art: Article;
  rows: ReadonlyMap<string, PointRow>;
  dels: readonly DeliveryAt[];
  chosen: string | null;
  onPoint: (id: string | null) => void;
  look: Lookup;
  prefix: string;
  empty: ReactNode;
  /** The author sees the hint how to mark paragraphs; readers never. */
  author?: boolean;
}) {
  const t = useT();
  const now = usePlayerNow();
  const speaking = now.playing ? pointNow(dels.find((d) => d.delivery.id === now.delivery), now.seconds) : null;
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (chosen === null) return;
    const row = box.current?.querySelector(`[data-point="${CSS.escape(chosen)}"]`);
    if (row instanceof HTMLElement && typeof row.scrollIntoView === 'function') {
      const r = row.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [chosen]);
  if (art.chunks.length === 0) return <div className="sm-pg-empty">{empty}</div>;
  const marked = art.chunks.some((c) => c.point !== null);
  return (
    <div className="sm-pg-article lib-body" ref={box} data-sermon-part="article-view">
      {!marked && author && <p className="sm-pg-legend">{t('sermonPage.article.unmarked')}</p>}
      {art.chunks.map((c, i) => {
        const tree = art.trees[i]!;
        if (c.heading) return <Blocks key={i} blocks={tree} look={look} notes={art.notes} prefix={prefix} />;
        const first = c.point !== null && art.chunks[i - 1]?.point !== c.point;
        const row = c.point === null ? undefined : rows.get(c.point);
        const cls = ['sm-pg-para', c.point !== null && c.point === chosen ? 'is-chosen' : '', c.point !== null && c.point === speaking ? 'is-now' : '', c.point !== null ? 'has-point' : ''].filter(Boolean).join(' ');
        return (
          <div key={i} className={cls} {...(c.point !== null ? { 'data-point': c.point } : {})}>
            {first && <button type="button" className="sm-pg-no" aria-pressed={c.point === chosen} title={pointWords(row)} onClick={() => onPoint(c.point === chosen ? null : c.point)}>{row?.number ?? c.point}</button>}
            {/* a mouse shortcut; the number button is the keyboard way */}
            <div className="sm-pg-para-text" onClick={(e) => { if (c.point !== null && plainClick(e)) onPoint(c.point); }}>
              <Blocks blocks={tree} look={look} notes={art.notes} prefix={prefix} />
            </div>
          </div>
        );
      })}
      <NoteList notes={art.notes} prefix={prefix} />
    </div>
  );
}

/* -- The chosen point ------------------------------------------------------------------------------------------------------------ */

/**
 * THE PANEL OF A POINT — for each delivery the transcript excerpt and ▶ for exactly this stretch (or „pominięte"), the article's
 * paragraph, the building block it comes from („used in N sermons"), and — for the author only — open notes to improve.
 */
export function PointPanel({ row, dels, names, art, notes, block, onClose, points = [], mark, contexts = [], look }: {
  row: PointRow;
  dels: readonly DeliveryAt[];
  names: ReadonlyMap<string, string>;
  art: Article | null;
  /** Open notes to improve at this point; `null` for readers. */
  notes: readonly ImproveNote[] | null;
  block: { readonly title: string; readonly href: string | null; readonly used: number } | null;
  onClose: () => void;
  /** 2026-12-26 — open points whose moment falls into this point's stretch; `mark`: the circle a piece lies in. */
  points?: readonly PagePoint[];
  mark?: (what: object) => ReactNode;
  /** The context notes of this point's stretch. */
  contexts?: readonly Correction[];
  look: Lookup;
}) {
  const t = useT();
  const bus = usePlayerBus();
  const paragraphs = art === null ? [] : art.chunks.filter((c) => !c.heading && c.point === row.point.id).map((c) => plainText(c.markup).replace(/\s+/g, ' ').trim()).filter((p) => p !== '');
  const marked = markedOf(dels);
  const kindName = (kind: string) => IMPROVE_KINDS.find((k) => k.value === kind)?.label ?? kind;
  return (
    <aside className="sm-pg-panel" aria-label={t('sermonPage.panel.label')} data-sermon-panel={row.point.id}>
      <header className="sm-pg-panel-head">
        <h3 className="sm-pg-panel-title"><span className="sm-pg-mark-no">{row.number}</span> {pointWords(row)}</h3>
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('sermonPage.panel.close')}</button>
      </header>
      {contexts.map((n, i) => <ContextNote key={n.id} note={n} look={look} prefix={`pp-${row.point.id}-${i}-`} extra={mark === undefined ? null : <> {mark(n)}</>} quote />)}
      {marked.size > 0 && (
        <ul className="sm-pg-panel-said">
          {row.cells.filter((c) => marked.has(c.delivery)).map((cell) => {
            const d = dels.find((x) => x.delivery.id === cell.delivery);
            const s = cell.stretch;
            return (
              <li key={cell.delivery} data-sermon-said={cell.delivery}>
                <p className="sm-pg-panel-who">
                  <strong>{names.get(cell.delivery)}</strong>{' '}
                  {s !== null ? (
                    <button type="button" className="lib-mark-time" onClick={() => bus?.play(cell.delivery, s.from, s.to)}
                      aria-label={t('sermonPage.plan.playStretch', { delivery: names.get(cell.delivery) ?? '', from: timeText(s.from), to: s.to === null ? '…' : timeText(s.to) })}>
                      ▶ {timeText(s.from)}{s.to === null ? '' : `–${timeText(s.to)}`}
                    </button>
                  ) : <span className="sm-pg-cell is-skipped">{cell.state === 'skipped' ? t('sermonPage.plan.skipped') : t('sermonPage.plan.unmarked')}</span>}
                  {cell.moved && <span className="sm-pg-cell-moved"> ↺ {t('sermonPage.plan.moved')}</span>}
                </p>
                {s !== null && d !== undefined && excerptOf(d.segments, s) !== '' && <p className="sm-pg-excerpt">{excerptOf(d.segments, s)}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {paragraphs.length > 0 && (
        <div className="sm-pg-panel-part">
          <h4 className="lib-h">{t('sermonPage.panel.article')}</h4>
          {paragraphs.slice(0, 2).map((p, i) => <p key={i} className="sm-pg-excerpt">{p.length > 320 ? `${p.slice(0, 319)}…` : p}</p>)}
        </div>
      )}
      {block !== null && (
        <p className="sm-pg-panel-part">
          {t('sermonPage.panel.fromBlock')}{' '}
          {block.href === null ? <strong>{block.title || t('sermonPage.untitled')}</strong> : <a className="wk-link" href={block.href}>{block.title || t('sermonPage.untitled')}</a>}
          {' · '}{t('sermonPage.panel.usedIn', { count: block.used })}
        </p>
      )}
      {notes !== null && notes.length > 0 && (
        <div className="sm-pg-panel-part sm-pg-notes">
          <h4 className="lib-h">{t('sermonPage.panel.notes')}</h4>
          <ul>
            {notes.map((n) => (
              <li key={n.id} className={n.proposed ? 'is-proposed' : undefined}>
                <span className="sm-pg-kind">{kindName(n.kind)}</span> {n.text}
                {n.sentence !== '' && <q className="sm-pg-sentence">{n.sentence}</q>}
                {n.at !== '' && <span className="lib-meta"> · {n.delivery !== '' ? `${names.get(n.delivery) ?? ''} ` : ''}{n.at}</span>} {mark?.(n)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {points.length > 0 && (
        <div className="sm-pg-panel-part sm-pg-notes" data-sermon-panel-points={points.length}>
          <h4 className="lib-h">{t('sermonPage.work.title')}</h4>
          <ul>
            {points.map((p, i) => (
              <li key={`${p.id}-${i}`}>
                {p.at !== null && p.delivery !== null && <button type="button" className="lib-mark-time" onClick={() => bus?.play(p.delivery!, p.at!)} aria-label={t('sermonPage.transcript.playFrom', { time: timeText(p.at) })}>▶ {timeText(p.at)}</button>}{' '}
                {p.text} {mark?.(p)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
