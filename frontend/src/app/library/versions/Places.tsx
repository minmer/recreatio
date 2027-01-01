/** VERSIONS — WHERE IT STANDS: the original, who quotes it, who prints it. Where the book is here, the app looks whether the words really stand there. */
import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import { RefPicker } from '../LibraryPick';
import type { LibraryStore } from '../libraryStore';
import { passagePath } from './address';
import { CompareView } from './CompareView';
import { readVersion, type Ground } from './load';
import { bookHref, placeWords } from './names';
import type { PlaceRow } from './page';
import { whatStands, type There } from './there';
import { PLACE_ROLES, type PlaceRole, type VPlace } from './version';

function Row({ row, text: here, ground, onPrinted }: { row: PlaceRow; text: string | null; ground: Ground; onPrinted: ((there: There) => Promise<void>) | null }) {
  const t = useT(), [there, setThere] = useState<There | null>(null), [open, setOpen] = useState(false);
  /* at the place of the original stand the words of the original */
  const [text, setText] = useState(row.original === undefined ? here : row.original.text);
  useEffect(() => {
    let alive = true;
    if (row.original === undefined) setText(here); else void readVersion(row.original, ground).then((w) => { if (alive) setText(w.state === 'same' ? w.text : null); });
    return () => { alive = false; };
  }, [row, here, ground]);
  useEffect(() => {
    let alive = true;
    setThere(null);
    if (text !== null) void whatStands(text, row, ground).then((x) => { if (alive) setThere(x); });
    return () => { alive = false; };
  }, [row, text, ground]);
  const { book, at, counted } = placeWords(row, ground), via = row.via === undefined ? null : placeWords(row.via, ground), work = ground.get(row.work);
  const name = book === '' ? t('versions.place.closed') : book, words = there !== null && 'words' in there ? there.words : row.words;
  return (
    <li className="ver-place" data-role={row.role} data-there={there?.state}>
      <p>
        <span className="lib-badge is-implicit">{t(`versions.place.role.${row.role}`)}</span>{' '}
        {work === undefined ? name : <a className="wk-link" href={passagePath(row.work, row.locator, words, row.part ?? '')}>{name}{at === '' ? '' : `, ${at}`}</a>}
        {counted && at !== '' && <small className="ver-fact"> {t('versions.place.counted')}</small>}
        {via !== null && <span> · {t('versions.place.after', { place: [via.book || t('versions.place.closed'), via.at].filter(Boolean).join(', ') })}</span>}
        {work !== undefined && bookHref(row, ground) !== null && <> · <a className="wk-link-btn" href={bookHref(row, ground)!}>{t('versions.place.book')}</a></>}
      </p>
      {row.note !== undefined && <p className="ver-fact">{row.note}</p>}
      {there !== null && there.state !== 'unread' && (
        <p className={there.state === 'differs' && row.asPrinted !== true ? 'wk-warn' : 'ver-fact'}>{t(row.asPrinted === true && there.state !== 'same' ? 'versions.place.there.printed' : `versions.place.there.${there.state}`)}
          {(there.state === 'differs' || there.state === 'signs') && <> <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{t('versions.place.show')}</button></>}</p>
      )}
      {open && there !== null && 'now' in there && text !== null && <CompareView a={{ text }} b={{ text: there.now }} nameA={t('versions.changed.here')} nameB={name} />}
      {open && there?.state === 'differs' && row.asPrinted !== true && onPrinted !== null && <WorkButton className="wk-btn wk-btn-quiet" label={t('versions.changed.print')} run={() => onPrinted(there)} />}
    </li>
  );
}

export function Places({ rows, text, ground, onPlace, store }: { rows: readonly PlaceRow[]; text: string | null; ground: Ground; /** `null`: nothing can be written here. */ onPlace: ((p: VPlace) => Promise<void>) | null; store: LibraryStore | undefined }) {
  const t = useT(), [adding, setAdding] = useState(false);
  return (
    <section className="lib-box" data-ver="places">
      <h2 className="lib-box-h">{t('versions.place.title')}</h2>
      {rows.length === 0 && <p className="ver-fact">{t('versions.place.none')}</p>}
      <ul className="ver-list">{rows.map((r) => (
        <Row key={`${r.from}/${r.id}/${r.work}`} row={r} text={text} ground={ground} onPrinted={onPlace === null || r.original !== undefined ? null : async (there) => {
          if (!('now' in there)) return;
          const { from: _, via: __, differs: ___, original: ____, ...place } = r;
          await onPlace({ ...place, words: there.words, rev: there.rev, asPrinted: true });
        }} />
      ))}</ul>
      {onPlace !== null && store !== undefined && (adding ? <AddPlace rows={rows} ground={ground} store={store} onAdd={async (p) => { await onPlace(p); setAdding(false); }} onClose={() => setAdding(false)} />
        : <button type="button" className="wk-link-btn ver-left" onClick={() => setAdding(true)}>{t('versions.place.add')}</button>)}
    </section>
  );
}

function AddPlace({ rows, ground, store, onAdd, onClose }: { rows: readonly PlaceRow[]; ground: Ground; store: LibraryStore; onAdd: (p: VPlace) => Promise<void>; onClose: () => void }) {
  const t = useT();
  const [work, setWork] = useState(''), [locator, setLocator] = useState(''), [role, setRole] = useState<PlaceRole>('quoted'), [after, setAfter] = useState(''), [failed, setFailed] = useState('');
  return (
    <div className="ver-form">
      <div className="wk-field"><span>{t('versions.place.which')}</span><RefPicker store={store} kinds={['work']} value={work === '' ? [] : [work]} multiple={false} canMake={false} onChange={(next) => setWork(next[0] ?? '')} /></div>
      <label className="wk-field"><span>{t('versions.place.where')}</span><input type="text" maxLength={120} value={locator} placeholder={t('versions.place.whereHint')} onChange={(e) => setLocator(e.target.value)} /></label>
      <label className="wk-field"><span>{t('versions.place.what')}</span><select value={role} onChange={(e) => setRole(e.target.value as PlaceRole)}>{PLACE_ROLES.map((r) => <option key={r} value={r}>{t(`versions.place.role.${r}`)}</option>)}</select></label>
      {rows.length > 0 && <label className="wk-field"><span>{t('versions.place.via')}</span><select value={after} onChange={(e) => setAfter(e.target.value)}><option value="">{t('versions.place.seen')}</option>{rows.map((r) => { const p = placeWords(r, ground); return <option key={r.id} value={r.id}>{[p.book, p.at].filter(Boolean).join(', ')}</option>; })}</select></label>}
      <div className="wk-actions">
        <WorkButton label={t('versions.place.add')} disabled={work === ''} onError={(e) => setFailed(e instanceof Error ? e.message : t('common.failed'))} run={() => onAdd({ id: '', work, locator: locator.trim(), role, ...(after === '' ? {} : { after }) })} />
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.cancel')}</button>
      </div>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
