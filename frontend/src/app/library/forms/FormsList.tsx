/** FORMS — the arrangements of a Scriptorium, under its works, and a new one. Behind the switch for the new sources. */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import type { OpenLibrary } from '../library';
import type { LibraryStore } from '../libraryStore';
import { ARRANGE, formPath, isByDate, isForm, newForm } from './kind';

export default function FormsList({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const t = useT(), [title, setTitle] = useState(''), [byDate, setByDate] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  const forms = store.ofKind('project').filter(isForm);
  if (forms.length === 0 && !library.writes) return null;
  const make = async () => {
    setBusy(true); setFailed('');
    try { const form = newForm(title, byDate); await store.save(form); window.location.hash = formPath(library.libraryId, form.id, ARRANGE); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); setBusy(false); }
  };
  return (
    <section data-arrangements={forms.length}>
      <h2 className="wk-h2">{t('arrangements.list.title')}</h2>
      {forms.length > 0 && <ul className="works-list">{forms.map((f) => <li key={f.id} className="works-item"><a className="works-title" href={formPath(library.libraryId, f.id)}>{store.title(f)}</a>{isByDate(f) && <small>{t('arrangements.order.date')}</small>}</li>)}</ul>}
      {library.writes && <form className="lib-toolbar" onSubmit={(e) => { e.preventDefault(); if (title.trim() !== '' && !busy) void make(); }}>
        <input value={title} placeholder={t('arrangements.list.name')} aria-label={t('arrangements.list.name')} onChange={(e) => setTitle(e.target.value)} />
        <select value={byDate ? 'date' : 'fixed'} aria-label={t('arrangements.order.label')} onChange={(e) => setByDate(e.target.value === 'date')}><option value="fixed">{t('arrangements.order.fixed')}</option><option value="date">{t('arrangements.order.date')}</option></select>
        <button type="submit" className="wk-btn wk-btn-quiet" disabled={busy || title.trim() === ''}>{t('arrangements.list.make')}</button>
      </form>}
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
