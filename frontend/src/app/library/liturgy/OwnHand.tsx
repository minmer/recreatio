/**
 * 2026-12-27 — WHAT ONLY THE OWNER'S HAND CHANGES (documentation/LITURGY.md): whether an edition may be shown live to invited people, and what a part of an
 * hour is (`explanation` of a slot). Both are saved like every other change of the Liturgia (`commitImport`: checked, sealed, with its receipt).
 */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { Switch } from '../../ui/Switch';
import type { OpenLibrary } from '../library';
import type { LibraryStore } from '../libraryStore';
import { LITURGY_FORMAT, LITURGY_VERSION } from './liturgyJson';
import { commitImport } from './persistence';
import { LIVE_DEVICES, type OfType } from './schema';
import { slotTitle } from './slotTitle';
import { editionIn, grantLive } from './show/ShowActions';

interface Around { readonly before?: () => Promise<unknown>; readonly after?: () => Promise<unknown> }
const useSave = (store: LibraryStore, library: OpenLibrary) => {
  const t = useT();
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null), [saved, setSaved] = useState(false);
  const run = async (entity: Record<string, unknown>, provenance: string, around: Around = {}) => {
    setBusy(true); setFailed(null); setSaved(false);
    try {
      await around.before?.();
      await commitImport(store, { format: LITURGY_FORMAT, version: LITURGY_VERSION, provenance, entities: [entity] }, library.areaPublic === true, { live: true });
      await around.after?.();
      setSaved(true);
    } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  return { busy, failed, saved, run };
};

export function EditionLive({ edition, store, library }: { edition: OfType<'text_edition'>; store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const { busy, failed, run } = useSave(store, library);
  const on = edition.permitted_usage.includes('live'), devices = edition.live_devices ?? LIVE_DEVICES;
  const [count, setCount] = useState(String(devices));
  const entry = editionIn(store, edition.id);
  if (entry === null) return null;
  const others = edition.permitted_usage.filter((u) => u !== 'live');
  /* The service first when it is taken back, the collection first when it is given: in between nobody may more than both say. */
  const give = (n: number) => void run({ id: edition.id, permitted_usage: [...others, 'live'], live_devices: n }, t('liturgy.live.title'), { after: () => grantLive(store.libraryId, entry.entryId, n) });
  const take = () => void run({ id: edition.id, permitted_usage: others.length > 0 ? others : ['private'], live_devices: null }, t('liturgy.live.title'), { before: () => grantLive(store.libraryId, entry.entryId, null) });
  const wanted = Math.round(Number(count)), fits = Number.isFinite(wanted) && wanted >= 1 && wanted <= 500;
  return (
    <section className="lit-own" data-lit-live={on ? 'on' : 'off'}>
      <Switch on={on} disabled={busy || !library.writes} onChange={(next) => (next ? give(fits ? wanted : LIVE_DEVICES) : take())} label={t('liturgy.live.title')} note={t('liturgy.live.note')} />
      {on && <div className="lit-controls">
        <label className="wk-field"><span>{t('liturgy.live.devices')}</span><input type="number" min={1} max={500} value={count} disabled={busy || !library.writes} onChange={(e) => setCount(e.target.value)} /></label>
        {library.writes && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy || !fits} onClick={() => give(wanted)}>{t('liturgy.live.save')}</button>}
      </div>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}

/** What each part of this hour is, in the owner's words — shown to somebody who prays it for the first time. Empty: nothing is shown. */
export function SlotWords({ template, store, library }: { template: OfType<'liturgical_template'>; store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const { busy, failed, saved, run } = useSave(store, library);
  const [words, setWords] = useState<Record<string, string>>(() => Object.fromEntries(template.slots.map((s) => [s.name, s.explanation ?? ''])));
  const changed = template.slots.some((s) => (words[s.name] ?? '').trim() !== (s.explanation ?? ''));
  const save = () => void run({ id: template.id, slots: template.slots.map(({ explanation: _was, ...s }) => { const said = (words[s.name] ?? '').trim(); return said === '' ? s : { ...s, explanation: said }; }) }, t('liturgy.explain.title'));
  return (
    <details className="lit-own" data-lit-explain="">
      <summary>{t('liturgy.explain.title')}</summary>
      <p className="lit-meta">{t('liturgy.explain.note')}</p>
      {template.slots.map((s) => <label key={s.name} className="wk-field"><span>{slotTitle(s.label, t)} · {s.name}</span><textarea rows={2} maxLength={4000} value={words[s.name] ?? ''} onChange={(e) => setWords({ ...words, [s.name]: e.target.value })} /></label>)}
      <button type="button" className="wk-btn" disabled={busy || !changed} onClick={save}>{t('liturgy.explain.save')}</button>
      {saved && !changed && <p className="wk-note" role="status">{t('liturgy.explain.saved')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </details>
  );
}
