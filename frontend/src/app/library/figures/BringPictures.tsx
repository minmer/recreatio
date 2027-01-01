/**
 * BRINGING THE PICTURES OF A TEXT IN AFTERWARDS: an e-book, a ZIP, a folder or single files. The text itself is not touched and nothing is imported
 * again. First everything is laid out — what fits (and by what), what is missing, what fits nowhere, what is too large, what is there already — with the
 * room it needs; then one press. Stopped or broken off, the same package goes on where it was (`put.ts`).
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';

import { LIMITS_MB } from '../../cogita/media/fileLimit';
import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { Loading } from '../../ui/Loading';
import type { LibraryStore } from '../libraryStore';
import type { TextManifest } from '../sourceText';
import { progressText, sizeWords, spaceNeed, useLibrarySpace } from '../uploadRun';
import { namesOfText, withNames, type FigurePlace } from './figures';
import { isBigScan, matchPictures, maybeFormula, maybeFormulaInText, pictureSize } from './match';
import { picturesMayStand } from './mayHold';
import { anotherBook, openPack, type OpenPack } from './open';
import { figuresOfText, itemsNow, partsOf, putPictures, PutStopped } from './put';
import type { PictureRight } from '../rights/pictures';
import './figures.css';

const PictureRightBox = lazy(() => import('../rights/PictureRightBox').then((m) => ({ default: m.PictureRightBox })));

const SHOWN = 12;

export function BringPictures({ store, textId, manifest, publicArea, book, start, placeHref }: {
  readonly store: LibraryStore; readonly textId: string; readonly manifest: TextManifest; readonly publicArea: boolean;
  /** The book the text belongs to, as this account names it. */
  readonly book: { readonly title: string; readonly isbn: string };
  /** A package that is there already (the import brought text and pictures together). */
  readonly start?: OpenPack;
  /** Where a figure stands in the reader. */
  readonly placeHref: (p: FigurePlace) => string;
}) {
  const t = useT();
  const [parts, setParts] = useState<Awaited<ReturnType<typeof partsOf>> | null>(null);
  const [pack, setPack] = useState<OpenPack | null>(start ?? null);
  const [sizes, setSizes] = useState<ReadonlyMap<string, { readonly w: number; readonly h: number } | null>>(new Map());
  const [smaller, setSmaller] = useState(false);
  const [over, setOver] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<readonly string[] | null>(null);
  const [measured, setMeasured] = useState(true);
  /* In a public collection: on what right (`null`: nobody said it, or it keeps no rights; then nothing goes up). */
  const [right, setRight] = useState<PictureRight | null>(null), may = picturesMayStand(publicArea) || right !== null;
  const stop = useRef(false);
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement | null>(null);
  useEffect(() => () => { stop.current = true; }, []);
  useEffect(() => { let alive = true; void partsOf(store, manifest).then((x) => { if (alive) setParts(x); }, () => { if (alive) setFailed(t('sourceFigures.bring.textFailed')); }); return () => { alive = false; }; }, [store, manifest]); // eslint-disable-line react-hooks/exhaustive-deps

  const revision = store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const text = useMemo(() => (parts === null ? null : figuresOfText(parts, itemsNow(store, textId))), [parts, store, textId, revision]);
  const has = (p: FigurePlace) => text?.has(p)?.file !== undefined;
  /* A name inside sentences that has its picture, or a formula instead, needs none. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const known = useMemo(() => new Set(namesOfText(store.all(), textId).map((x) => x.name)), [store, textId, revision]);
  const plan = useMemo(() => (text === null || pack === null ? null : matchPictures(withNames(text.places, text.has), pack.files, (p) => text.has(p)?.file !== undefined, pack.hints, text.inText, known)), [text, pack, known]);
  const held = useRef(plan);
  /* While it runs, what was laid out stays laid out. */
  if (stage === null) held.current = plan;
  const shown = stage === null ? plan : held.current;

  /* The size of what fits, out of the first bytes: which scans are big, which "pictures" may be formulas. */
  const paths = plan === null ? '' : [...plan.fits, ...plan.inText].map((x) => x.path).join('\n');
  useEffect(() => {
    if (pack === null || plan === null || plan.fits.length + plan.inText.length === 0) { setSizes(new Map()); setMeasured(true); return undefined; }
    let alive = true;
    setMeasured(false);
    void (async () => {
      const out = new Map<string, { w: number; h: number } | null>();
      for (const { path } of [...plan.fits, ...plan.inText]) {
        if (!alive) return;
        if (out.has(path)) continue;
        try { out.set(path, pictureSize(new Uint8Array(await (await pack.take(path)).slice(0, 262144).arrayBuffer()))); } catch { out.set(path, null); }
      }
      if (alive) { setSizes(out); setMeasured(true); }
    })();
    return () => { alive = false; };
  }, [pack, paths]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (list: readonly File[]) => {
    if (list.length === 0) return;
    setFailed(null); setDone(null); setSmaller(false);
    try { setPack(await openPack(list)); } catch (e) { setPack(null); setFailed(e instanceof WorkspaceError ? e.message : t('sourceFigures.zip.broken')); }
  };
  const sizeOf = useMemo(() => new Map((pack?.files ?? []).map((f) => [f.path, f.size])), [pack]);
  const bytesOf = (x: { readonly path: string }): number => sizeOf.get(x.path) ?? 0;
  const run = async () => {
    if (pack === null || shown === null || text === null) return;
    stop.current = false;
    setFailed(null);
    setStage(t('sourceFigures.bring.starting'));
    try {
      const result = await putPictures({
        store, textId, take: pack.take, smaller, ...(right === null ? {} : { right }), has: text.has, stopped: () => stop.current,
        put: [...shown.fits.map((x) => ({ place: x.place, path: x.path, bytes: bytesOf(x), ...(x.more === undefined ? {} : { more: x.more }) })), ...shown.inText.map((x) => ({ inText: x.name, path: x.path, bytes: bytesOf(x) }))],
        say: (n, total, bytes, all) => setStage(progressText(Math.min(n + 1, total), total, bytes, all))
      });
      setDone([t('sourceFigures.bring.put', { count: result.put }), ...(result.unreadable.length === 0 ? [] : [t('sourceFigures.bring.unreadable', { list: result.unreadable.slice(0, SHOWN).join(', ') })]), ...(result.stopped ? [t('sourceFigures.bring.goOn')] : [])]);
    } catch (e) {
      const cause = e instanceof PutStopped ? e.cause : e;
      setFailed(t('sourceFigures.bring.broke', { count: e instanceof PutStopped ? e.put : 0, reason: cause instanceof WorkspaceError ? cause.message : t('common.failed') }));
    } finally { setStage(null); }
  };

  const total = shown === null ? 0 : shown.fits.length + shown.inText.length;
  const need = shown === null ? 0 : [...new Set([...shown.fits.flatMap((x) => [x.path, ...(x.more ?? [])]), ...shown.inText.map((x) => x.path)])].reduce((n, path) => n + bytesOf({ path }), 0);
  const space = useLibrarySpace(store.libraryId, pack === null ? 0 : revision);
  const room = space === null || need === 0 ? null : spaceNeed(need, space);
  const scans = shown?.fits.filter((x) => isBigScan(x.path, bytesOf(x), sizes.get(x.path) ?? null)) ?? [];
  const small = shown?.fits.filter((x) => maybeFormula(x.place, sizes.get(x.path) ?? null)) ?? [];
  const smallInText = shown?.inText.filter((x) => maybeFormulaInText(sizes.get(x.path) ?? null)) ?? [];
  const other = pack !== null && anotherBook(pack.book, book.title, book.isbn);
  const partOf = (p: FigurePlace): string => parts?.find((x) => x.id === p.part)?.label ?? '';
  const nameOf = (p: FigurePlace): string => p.label ?? (p.caption === '' ? t('sourceFigures.bring.unnamed', { n: p.n }) : p.caption.slice(0, 60));
  const Place = ({ p }: { p: FigurePlace }) => <><a href={placeHref(p)}>{nameOf(p)}</a> <span className="fig-note">{partOf(p)}</span></>;

  const ask = picturesMayStand(publicArea) ? null : <Suspense fallback={null}><PictureRightBox store={store} disabled={stage !== null} onRight={setRight} /></Suspense>;
  if (!may) return ask;
  if (text === null) return failed !== null ? <p className="wk-error" role="alert">{failed}</p> : <Loading lines={3} label={t('sourceFigures.bring.reading')} />;
  const working = stage !== null;
  const count = text.places.filter(has).length;
  return (
    <div className="fig-bring" data-bring="">
      {ask}
      <p>{text.places.length + text.inText.length === 0 ? t('sourceFigures.bring.noFigures') : t('sourceFigures.bring.have', { have: count, count: text.places.length })}</p>
      <div className="fig-drop" data-over={over || undefined}
        onDragOver={(e: DragEvent) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); if (!working) void choose([...e.dataTransfer.files]); }}>
        <p>{t('sourceFigures.bring.lead')}</p>
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={working} onClick={() => files.current?.click()}>{t('sourceFigures.bring.files')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" disabled={working} onClick={() => folder.current?.click()}>{t('sourceFigures.bring.folder')}</button>
          <input ref={files} type="file" multiple hidden accept=".epub,.zip,image/*" data-bring-files="" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void choose(list); }} />
          <input ref={(el) => { folder.current = el; el?.setAttribute('webkitdirectory', ''); }} type="file" multiple hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void choose(list); }} />
        </div>
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {done !== null && <div role="status" data-bring-done="">{done.map((line, i) => <p key={i} className={i === 0 ? 'wk-done' : 'wk-note'}>{line}</p>)}</div>}

      {pack !== null && shown !== null && (
        <section aria-label={pack.name} data-bring-plan="">
          <h3 className="fig-pack">{pack.name}</h3>
          {pack.book !== undefined && pack.book.title !== '' && <p className={other ? 'wk-warn' : 'fig-note'} data-bring-book={other ? 'other' : 'same'}>{t(other ? 'sourceFigures.bring.otherBook' : 'sourceFigures.bring.book', { title: pack.book.title, mine: book.title })}</p>}
          <Some name="fits" title={t('sourceFigures.bring.fits', { count: shown.fits.length })} open={shown.fits.length <= SHOWN}>{shown.fits.map((x) => <li key={`${x.place.part}-${x.place.index}`}><Place p={x.place} /> ← {x.path} <span className="fig-note">{t(`sourceFigures.bring.by.${x.by}`)}</span></li>)}</Some>
          <Some name="inText" title={t('sourceFigures.bring.inText', { count: shown.inText.length })}>{shown.inText.map((x) => <li key={x.name}>{x.name} <span className="fig-note">{t('sourceFigures.bring.times', { count: x.count })}</span></li>)}</Some>
          <Some name="there" title={t('sourceFigures.bring.there', { count: shown.there.length })}>{shown.there.map((p) => <li key={`${p.part}-${p.index}`}><Place p={p} /></li>)}</Some>
          <Some name="missing" title={t('sourceFigures.bring.missing', { count: shown.missing.length })}>{shown.missing.map((p) => <li key={`${p.part}-${p.index}`}><Place p={p} /></li>)}</Some>
          <Some name="missingInText" title={t('sourceFigures.bring.missingInText', { count: shown.missingInText.length })}>{shown.missingInText.map((x) => <li key={x.name}>{x.name}</li>)}</Some>
          <Some name="loose" title={t('sourceFigures.bring.loose', { count: shown.loose.length })}>{shown.loose.map((f) => <li key={f.path}>{f.path}</li>)}</Some>
          <Some name="tooBig" title={t('sourceFigures.bring.tooBig', { count: shown.tooBig.length, mb: LIMITS_MB.whole })}>{shown.tooBig.map((f) => <li key={f.path}>{f.path} ({sizeWords(f.size)})</li>)}</Some>
          <Some name="small" title={t('sourceFigures.bring.small', { count: small.length + smallInText.length })}>{[...small.map((x) => <li key={x.path}><Place p={x.place} /></li>), ...smallInText.map((x) => <li key={x.name}>{x.name}</li>)]}</Some>
          {small.length + smallInText.length > 0 && <p className="fig-note">{t('sourceFigures.bring.smallSays')}</p>}
          {scans.length > 0 && <label><input type="checkbox" checked={smaller} disabled={working} data-bring-smaller="" onChange={(e) => setSmaller(e.currentTarget.checked)} /> {t('sourceFigures.bring.smaller', { count: scans.length, size: sizeWords(scans.reduce((n, x) => n + bytesOf(x), 0)) })}</label>}
          {room !== null && <p className={room.fits ? 'fig-note' : 'wk-warn'} data-bring-room={room.fits ? 'fits' : 'short'}>{room.text}</p>}
          <div className="wk-actions">
            {total > 0 && <button type="button" className="wk-btn" data-bring-run="" disabled={working || !measured || (room?.fits === false && !smaller)} onClick={() => void run()}>{stage ?? t('sourceFigures.bring.run', { count: total })}</button>}
            {working && <button type="button" className="wk-link-btn" data-bring-stop="" onClick={() => { stop.current = true; }}>{t('sourceFigures.bring.stop')}</button>}
          </div>
        </section>
      )}
    </div>
  );
}

function Some({ name, title, open, children }: { readonly name: string; readonly title: string; readonly open?: boolean; readonly children: readonly ReactNode[] }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (children.length === 0) return null;
  return (
    <details className="fig-list" open={open} data-bring-list={name}>
      <summary>{title}</summary>
      <ul>{all ? children : children.slice(0, 50)}</ul>
      {!all && children.length > 50 && <button type="button" className="wk-link-btn" onClick={() => setAll(true)}>{t('sourceFigures.bring.all', { count: children.length })}</button>}
    </details>
  );
}
