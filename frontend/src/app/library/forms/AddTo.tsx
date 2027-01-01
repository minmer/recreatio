/** FORMS — "Put into an arrangement": from the page of a text and from the reader. What goes in is where the words stand and which ones they are, not the words. */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import { ids, num, str } from '../libraryKinds';
import { libraryKindOf, openedLibraryNames, openedLibraryRow, openedLibraryWrites } from '../library';
import { loadedStores } from '../libraryStore';
import { todayIn } from '../liturgy/calendar';
import { DEFAULT_CONTEXT } from '../liturgy/schema';
import { openStores, storesNotOpen } from '../pointsAt';
import type { Carrier } from '../versions/types';
import { formPath, isByDate, isForm, newForm, passageData, PLACE, placeInput } from './kind';

const NEW = 'new';
/** `from`: where the words stand, or how to find that out (marked words in a book); `null` then says that they are no running text. */
export default function AddTo({ from, division }: { from: Carrier | (() => Promise<Carrier | null>); division?: string }) {
  const t = useT(), [open, setOpen] = useState<'no' | 'opening' | 'yes'>('no'), [pick, setPick] = useState(''), [title, setTitle] = useState(''), [byDate, setByDate] = useState(false), [day, setDay] = useState(() => todayIn(DEFAULT_CONTEXT.time_zone));
  const [failed, setFailed] = useState(''), [done, setDone] = useState<{ readonly href: string; readonly title: string } | null>(null);
  if (open !== 'yes') return <button type="button" className="wk-btn wk-btn-quiet" disabled={open === 'opening'} onClick={() => { setOpen('opening'); void openStores(storesNotOpen(['writing'])).finally(() => setOpen('yes')); }}>{t('arrangements.add.open')}</button>;
  const shelves = loadedStores().filter((s) => { const row = openedLibraryRow(s.libraryId); return row !== undefined && libraryKindOf(row) === 'writing' && openedLibraryWrites(s.libraryId); });
  const forms = shelves.flatMap((s) => s.ofKind('project').filter(isForm).map((project) => ({ store: s, project }))).sort((a, b) => str(a.project.data, 'title').localeCompare(str(b.project.data, 'title')));
  const value = pick !== '' ? pick : forms[0]?.project.id ?? (shelves[0] === undefined ? '' : `${NEW}:${shelves[0].libraryId}`), into = forms.find((f) => f.project.id === value), dated = into === undefined ? byDate : isByDate(into.project);
  const add = async () => {
    setFailed('');
    const it = typeof from === 'function' ? await from() : from;
    if (it === null) { setFailed(t('versions.reader.none')); return; }
    const store = into?.store ?? shelves.find((s) => `${NEW}:${s.libraryId}` === value);
    if (store === undefined) return;
    const made = into === undefined ? newForm(title, byDate) : null, project = made?.id ?? into!.project.id;
    const order = made !== null ? 1 : store.ofKind('node').reduce((max, n) => (ids(n.data, 'project').includes(project) ? Math.max(max, num(n.data, 'order') ?? 0) : max), 0) + 1;
    const place = placeInput(project, order, { ...passageData(it, division), ...(dated && day !== '' ? { day } : {}) });
    await store.saveAll([...(made === null ? [] : [made]), place]);
    setDone({ href: formPath(store.libraryId, project, PLACE, place.id), title: made === null ? str(into!.project.data, 'title') : title });
  };
  if (shelves.length === 0) return <p className="wk-note">{t('arrangements.add.nowhere')}</p>;
  return (
    <section className="arr-add" data-add-to="">
      <label className="wk-field"><span>{t('arrangements.add.into')}</span><select value={value} onChange={(e) => { setPick(e.target.value); setDone(null); }}>
        {forms.map((f) => <option key={f.project.id} value={f.project.id}>{str(f.project.data, 'title') || t('common.untitled')}</option>)}
        {shelves.map((s) => <option key={s.libraryId} value={`${NEW}:${s.libraryId}`}>{shelves.length === 1 ? t('arrangements.add.new') : t('arrangements.add.newIn', { name: openedLibraryNames().get(s.libraryId) ?? '' })}</option>)}
      </select></label>
      {into === undefined && <>
        <label className="wk-field"><span>{t('arrangements.list.name')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="wk-field"><span>{t('arrangements.order.label')}</span><select value={byDate ? 'date' : 'fixed'} onChange={(e) => setByDate(e.target.value === 'date')}><option value="fixed">{t('arrangements.order.fixed')}</option><option value="date">{t('arrangements.order.date')}</option></select></label>
      </>}
      {dated && <label className="wk-field"><span>{t('arrangements.arrange.day')}</span><input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>}
      <div className="wk-actions">
        <WorkButton label={t('arrangements.add.put')} disabled={into === undefined && title.trim() === ''} onError={(e) => setFailed(e instanceof Error ? e.message : t('common.failed'))} run={add} />
        <button type="button" className="wk-link-btn" onClick={() => { setOpen('no'); setDone(null); setFailed(''); }}>{t(done === null ? 'common.cancel' : 'common.close')}</button>
      </div>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
      {done !== null && <p role="status">{t('arrangements.add.done')} <a className="wk-link" href={done.href}>{done.title || t('common.untitled')}</a></p>}
    </section>
  );
}
