/**
 * „Stare wpisy" → the Temat entrance (2026-12-25, package 8): old `topic` entries of this Library become nodes of an index by
 * theme in a Scriptorium I write in — a preview first, then one button (`topicIndex.ts`). The old entries stay.
 */

import { useMemo, useState } from 'react';

import type { Ring } from '../core/keys';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { toast } from '../ui/dialogs';
import { libraryKindOf, openedLibraryNames, openedLibraryRows, type OpenLibrary } from './library';
import { storeOf, type LibraryStore } from './libraryStore';
import { OLD_TOPIC, topicPlan } from './topicIndex';

export function TopicsToIndex({ ring, store, library }: { ring: Ring; store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const topics = store.all().filter((e) => e.kind === OLD_TOPIC);
  const targets = useMemo(() => openedLibraryRows().filter((r) => libraryKindOf(r) === 'writing' && r.writes)
    .sort((a, b) => Number(b.areaId === library.areaId) - Number(a.areaId === library.areaId)), [library.areaId]);
  const [target, setTarget] = useState(targets[0]?.libraryId ?? '');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ReturnType<typeof topicPlan> | null>(null);
  if (topics.length === 0 || !library.writes) return null;
  const row = targets.find((r) => r.libraryId === target);

  const look = async () => {
    if (row === undefined) return;
    setBusy(true);
    try {
      const writing = storeOf(ring, row);
      if (!writing.loaded) await writing.sync();
      setPreview(topicPlan(topics, writing.all(), t('libraryData.topics.indexName')));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('common.failed'), { kind: 'error' });
    } finally { setBusy(false); }
  };
  const make = async () => {
    if (row === undefined || preview === null) return;
    setBusy(true);
    try {
      await storeOf(ring, row).saveAll(preview.inputs);
      toast(t('libraryData.topics.done', { count: preview.made.length }), { kind: 'ok' });
      setPreview(null);
      setOpen(false);
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('common.failed'), { kind: 'error' });
    } finally { setBusy(false); }
  };

  return (
    <section className="wk-form" data-topics-to-index={topics.length}>
      <h2 className="wk-h2">{t('libraryData.topics.title', { count: topics.length })}</h2>
      <p>{t('libraryData.topics.lede')}</p>
      {targets.length === 0 ? <p className="wk-note">{t('libraryData.topics.noScriptorium')}</p> : !open ? (
        <p className="wk-actions"><button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen(true)}>{t('libraryData.topics.start')}</button></p>
      ) : (
        <>
          {targets.length > 1 && (
            <label className="wk-field"><span>{t('libraryData.topics.into')}</span>
              <select value={target} onChange={(e) => { setTarget(e.target.value); setPreview(null); }}>{targets.map((r) => <option key={r.libraryId} value={r.libraryId}>{openedLibraryNames().get(r.libraryId) ?? r.libraryId}</option>)}</select>
            </label>
          )}
          {preview === null ? (
            <p className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy || row === undefined} onClick={() => void look()} data-topics-preview="">{t('libraryData.topics.preview')}</button></p>
          ) : (
            <>
              <p>{preview.index === null ? t('libraryData.topics.newIndex') : t('libraryData.topics.intoIndex')}</p>
              {preview.made.length > 0 && <ul className="lib-list">{preview.made.map((m) => <li key={m.topic} className="lib-row-meta">{m.title}</li>)}</ul>}
              {preview.skipped.length > 0 && <p className="lib-row-meta">{t('libraryData.topics.skipped', { titles: preview.skipped.map((s) => s.title).join(', ') })}</p>}
              <p className="lib-row-meta">{t('libraryData.topics.stay')}</p>
              <p className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy || preview.made.length === 0} onClick={() => void make()} data-topics-make="">{t('libraryData.topics.make', { count: preview.made.length })}</button>
                <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setPreview(null); setOpen(false); }}>{t('common.cancel')}</button>
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
