/**
 * ONE PICTURE BY HAND, in the reader: put, change, take away; whose it is; its ground; and, for a "picture" that is a formula, write the formula that is
 * read instead of it. `FigureEdit` stands under its figure, `NameEdit` opens for a picture inside a sentence. Only for whoever may write in the library
 * of the text.
 */

import { lazy, Suspense, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import type { TexMacros } from '../../core/tex';
import type { MediaRef } from '../../cogita/schema';
import { ask, toast } from '../../ui/dialogs';
import { Modal } from '../../ui/Modal';
import { Tex, useTexApi } from '../../ui/tex/Tex';
import type { LibraryStore } from '../libraryStore';
import type { SourceBlock } from '../sourceText';
import { sizeWords } from '../uploadRun';
import { said, type FigureItem, type FigurePlace, type NamedPicture } from './figures';
import { formulaIn, plainTex, texOf } from './formula';
import { isBigScan, isPicture, maybeFormula, maybeFormulaInText, pictureSize } from './match';
import { picturesMayStand } from './mayHold';
import type { PictureRight } from '../rights/pictures';
import { change, itemFor, putFormula, putPictures, PutStopped, takeAway, takeAwayName, type PutOne } from './put';

const PictureRightBox = lazy(() => import('../rights/PictureRightBox').then((m) => ({ default: m.PictureRightBox })));
const PICTURES = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml';

const reason = (e: unknown, other: string): string => { const x = e instanceof PutStopped ? e.cause : e; return x instanceof WorkspaceError ? x.message : other; };

/** Runs one change after another and says what went wrong. */
function useRun(): readonly [boolean, (what: () => Promise<unknown>) => Promise<void>] {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return [busy, async (what) => {
    setBusy(true);
    try { await what(); } catch (e) { toast(reason(e, t('common.failed'))); } finally { setBusy(false); }
  }];
}

/** Choosing a file: a big scan asks first whether it is to be made smaller, everything else goes in at once. */
function Choose({ has, busy, publicArea, home, put }: { readonly has: boolean; readonly busy: boolean; readonly publicArea: boolean; readonly home: LibraryStore; readonly put: (file: File, smaller: boolean, right: PictureRight | null) => Promise<void> }) {
  const t = useT();
  const [scan, setScan] = useState<File | null>(null);
  const [smaller, setSmaller] = useState(false), [right, setRight] = useState<PictureRight | null>(null);
  const choose = async (file: File | undefined) => {
    if (file === undefined) return;
    if (!isPicture(file.name)) { toast(t('sourceFigures.edit.unreadable', { name: file.name })); return; }
    setSmaller(false);
    if (isBigScan(file.name, file.size, pictureSize(new Uint8Array(await file.slice(0, 262144).arrayBuffer())))) setScan(file); else await put(file, false, right);
  };
  const question = picturesMayStand(publicArea) ? null : <Suspense fallback={null}><PictureRightBox store={home} disabled={busy} onRight={setRight} /></Suspense>;
  if (question !== null && right === null) return question;
  return (
    <>
      {question}
      <div className="wk-actions">
        <label className="wk-btn wk-btn-line" aria-disabled={busy || undefined}>
          {t(has ? 'sourceFigures.edit.other' : 'sourceFigures.edit.choose')}
          <input type="file" hidden accept={PICTURES} disabled={busy} data-figure-file="" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f); }} />
        </label>
        {busy && <span role="status">{t('sourceFigures.edit.working')}</span>}
      </div>
      {scan !== null && (
        <div>
          <label><input type="checkbox" checked={smaller} disabled={busy} onChange={(e) => setSmaller(e.currentTarget.checked)} /> {t('sourceFigures.edit.smaller', { size: sizeWords(scan.size) })}</label>
          <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} onClick={() => void put(scan, smaller, right).then(() => setScan(null))}>{t('sourceFigures.edit.put')}</button><button type="button" className="wk-link-btn" onClick={() => setScan(null)}>{t('common.cancel')}</button></div>
        </div>
      )}
    </>
  );
}

const putOne = async (home: LibraryStore, textId: string, one: Omit<PutOne, 'path' | 'bytes'>, was: FigureItem | undefined, file: File, smaller: boolean, right: PictureRight | null, unreadable: string): Promise<void> => {
  const result = await putPictures({ store: home, textId, put: [{ ...one, path: file.name, bytes: file.size }], take: async () => file, has: () => was, over: true, smaller, ...(right === null ? {} : { right }) });
  if (result.unreadable.length > 0) toast(unreadable);
};

export function FigureEdit({ textId, macros, block, names, place, item, loose, home, publicArea }: {
  readonly textId: string; readonly macros: TexMacros | undefined; readonly block: SourceBlock; readonly names: ReadonlyMap<string, NamedPicture>;
  readonly place: FigurePlace; readonly item: FigureItem | undefined; readonly loose: readonly FigureItem[]; readonly home: LibraryStore; readonly publicArea: boolean;
}) {
  const t = useT();
  const [busy, run] = useRun();
  const [credit, setCredit] = useState(item?.credit ?? '');
  const tex = texOf(place, item, names);
  const [formula, setFormula] = useState(tex !== undefined);
  useEffect(() => { setCredit(item?.credit ?? ''); }, [item?.credit]);
  const notes = [place.own ?? '', said(block.text).note, said(block.alt).note, item?.file === undefined ? item?.name ?? '' : ''].filter((x) => x !== '');
  const has = item?.file !== undefined;
  const set = (next: Partial<FigureItem>, drop: readonly (keyof FigureItem)[] = []) => change(home, textId, (items) => items.map((x) => {
    if (x.id !== item?.id) return x;
    const merged: Record<string, unknown> = { ...x, ...next };
    for (const k of drop) delete merged[k];
    return merged as unknown as FigureItem;
  }));
  /* A picture that lost its figure when the text was corrected: put back by hand with one press. */
  const take = (x: FigureItem) => run(() => change(home, textId, (items) => [...items.filter((y) => y.id !== x.id && y.id !== item?.id), itemFor(place, { ...x })]));
  const write = (next: string) => run(async () => {
    const name = place.names[0];
    if (name !== undefined) await putFormula(home, textId, name, next);
    else if (item !== undefined) await set(next === '' ? {} : { tex: next }, next === '' ? ['tex'] : []);
    else await change(home, textId, (items) => [...items, itemFor(place, { tex: next })]);
  });

  return (
    <div className="fig-edit" data-figure-panel="">
      {notes.length > 0 && <p className="fig-note"><strong>{t('sourceFigures.edit.note')}</strong> {notes.join(' · ')}</p>}
      <Choose has={has} busy={busy} publicArea={publicArea} home={home} put={(file, smaller, right) => run(() => putOne(home, textId, { place }, item, file, smaller, right, t('sourceFigures.edit.unreadable', { name: file.name })))} />
      {!has && loose.some((x) => x.file !== undefined) && (
        <details>
          <summary>{t('sourceFigures.edit.loose')}</summary>
          <ul className="fig-loose">{loose.filter((x) => x.file !== undefined).map((x) => <li key={x.id}><Small home={home} file={x.file} /> <span>{[x.label, x.name].filter(Boolean).join(' · ')}</span> <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void take(x)}>{t('sourceFigures.edit.here')}</button></li>)}</ul>
        </details>
      )}
      {has && (
        <>
          <form className="wk-actions" onSubmit={(e) => { e.preventDefault(); const c = credit.trim(); void run(() => set(c === '' ? {} : { credit: c }, c === '' ? ['credit'] : [])); }}>
            <label className="wk-field"><span>{t('sourceFigures.edit.credit')}</span><input value={credit} onChange={(e) => setCredit(e.target.value)} /></label>
            {credit.trim() !== (item.credit ?? '') && <button type="submit" className="wk-btn wk-btn-quiet" disabled={busy}>{t('common.save')}</button>}
          </form>
          <label><input type="checkbox" checked={item.ground === 'none'} disabled={busy} onChange={(e) => { const own = e.currentTarget.checked; void run(() => set(own ? { ground: 'none' } : {}, own ? [] : ['ground'])); }} /> {t('sourceFigures.edit.ownGround')}</label>
          <div className="wk-actions">
            <button type="button" className="wk-link-btn" disabled={busy} data-figure-remove="" onClick={() => void run(async () => {
              if (await ask({ title: t('sourceFigures.edit.removeAsk'), body: t('sourceFigures.edit.removeBody'), confirm: t('sourceFigures.edit.remove'), danger: true })) await takeAway(home, textId, item);
            })}>{t('sourceFigures.edit.remove')}</button>
          </div>
        </>
      )}
      {(place.key === null || tex !== undefined) && (
        <>
          <button type="button" className="wk-link-btn" aria-expanded={formula} data-figure-formula="" onClick={() => setFormula(!formula)}>{t('sourceFigures.formula.open')}</button>
          {has && !formula && maybeFormula(place, item.w === undefined || item.h === undefined ? null : { w: item.w, h: item.h }) && <p className="fig-note">{t('sourceFigures.formula.maybe')}</p>}
          {formula && <Formula tex={tex} start={formulaIn(block)} macros={macros} busy={busy} write={write} everywhere={place.names.length > 0} />}
        </>
      )}
    </div>
  );
}

/** A picture inside sentences: what is set here holds for every place of the text that writes this file name. */
export function NameEdit({ textId, macros, name, count, picture, home, publicArea, onClose }: {
  readonly textId: string; readonly macros: TexMacros | undefined; readonly name: string; readonly count: number; readonly picture: NamedPicture | undefined;
  readonly home: LibraryStore; readonly publicArea: boolean; readonly onClose: () => void;
}) {
  const t = useT();
  const [busy, run] = useRun();
  const has = picture?.file !== undefined;
  return (
    <Modal title={t('sourceFigures.inText.title')} onClose={onClose}>
      <div className="fig-edit is-plain" data-name-panel={name}>
        <p className="fig-note"><strong>{t('sourceFigures.edit.note')}</strong> {name}</p>
        {has && <span className="fig-large"><Small home={home} file={picture.file} /></span>}
        <p>{count > 1 ? t('sourceFigures.inText.places', { count }) : t('sourceFigures.inText.everywhere')}</p>
        <Formula tex={picture?.tex} start="" macros={macros} busy={busy} write={(tex) => run(() => putFormula(home, textId, name, tex))} everywhere
          maybe={has && picture.tex === undefined && maybeFormulaInText(picture.w === undefined || picture.h === undefined ? null : { w: picture.w, h: picture.h })} />
        <Choose has={has} busy={busy} publicArea={publicArea} home={home} put={(file, smaller, right) => run(() => putOne(home, textId, { inText: name }, undefined, file, smaller, right, t('sourceFigures.edit.unreadable', { name: file.name })))} />
        {has && <div className="wk-actions"><button type="button" className="wk-link-btn" disabled={busy} data-figure-remove="" onClick={() => void run(async () => {
          if (await ask({ title: t('sourceFigures.edit.removeAsk'), body: t('sourceFigures.edit.removeBody'), confirm: t('sourceFigures.edit.remove'), danger: true })) await takeAwayName(home, textId, name);
        })}>{t('sourceFigures.edit.remove')}</button></div>}
      </div>
    </Modal>
  );
}

/** A picture so small that one only recognises it. */
function Small({ home, file }: { readonly home: LibraryStore; readonly file: MediaRef | undefined }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let alive = true; if (file !== undefined) void home.openFile(file).then((u) => { if (alive) setUrl(u); }, () => undefined); return () => { alive = false; }; }, [home, file?.file]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="fig-small">{url !== null && <img src={url} alt="" />}</span>;
}

function Formula({ tex, start, macros = {}, busy, write, everywhere, maybe = false }: {
  readonly tex: string | undefined; readonly start: string; readonly macros?: TexMacros; readonly busy: boolean; readonly write: (tex: string) => Promise<void>; readonly everywhere: boolean; readonly maybe?: boolean;
}) {
  const t = useT();
  const [typed, setTyped] = useState(tex ?? start);
  const api = useTexApi();
  const body = plainTex(typed);
  const fault = body === '' || api === null || api === undefined ? null : api.checkTex(body, false, macros);
  return (
    <div className="fig-formula">
      {maybe && <p className="fig-note">{t('sourceFigures.formula.maybe')}</p>}
      <label className="wk-field"><span>{t('sourceFigures.formula.write')}</span><input value={typed} spellCheck={false} data-figure-tex="" onChange={(e) => setTyped(e.target.value)} /></label>
      <p>{body !== '' && fault === null && <Tex tex={body} />}{fault !== null && <span className="wk-error">{t('sourceFigures.formula.fault', { fault })}</span>}</p>
      <p className="fig-note">{t(everywhere ? 'sourceFigures.formula.everywhere' : 'sourceFigures.formula.says')}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || body === '' || body === tex || fault !== null} data-figure-write="" onClick={() => void write(body)}>{t('sourceFigures.formula.do')}</button>
        {tex !== undefined && <button type="button" className="wk-link-btn" disabled={busy} data-figure-unwrite="" onClick={() => void write('').then(() => setTyped(''))}>{t('sourceFigures.formula.back')}</button>}
      </div>
    </div>
  );
}
