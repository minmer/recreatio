/**
 * 2026-12-25 — CIRCLE TOOLS IN THE EDITOR (order „Circles", package 3), for an entry of a collection that takes part in a set:
 * <code>
 *   private work      in a circle others read, open points and notes to improve do not stay: one button moves them into my
 *                     narrowest circle's addition (one save over both); the box says why
 *   open place        a passage of the text becomes a named open place: the description stays here, the words go into the
 *                     chosen narrower circle — one save over both
 *   links inwards     a link to a thing that lies only in a narrower circle is named, with the ways out
 * </code>
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { ADDITION_KIND, additionData, cutPassage, freePlaceName, inwardLinks, ownAddition, placeBlock, PRIVATE_WORK, splitPrivateWork } from './additions';
import { circleName, CircleMark, sayError, useCircles } from './CircleUi';
import { openedLibraryRow, type OpenLibrary } from './library';
import { itemsOf, str, type EntryData } from './libraryKinds';
import { loadedStores, saveTogether, type Entry, type LibraryStore } from './libraryStore';
import { refsOf } from './refIndex';
import { CircleMove } from './CircleMove';
import { toast } from '../ui/dialogs';

const othersRead = (libraryId: string): boolean => openedLibraryRow(libraryId)?.areaPublic === true;
const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});

export function CircleTools({ store, library, entry }: { store: LibraryStore; library: OpenLibrary; entry: Entry }) {
  const t = useT();
  const sets = useCircles(store);
  const here = library.libraryId.toLowerCase();
  const place = sets.places.get(here);
  const [passage, setPassage] = useState('');
  const [name, setName] = useState('');
  const [says, setSays] = useState('');
  const [reason, setReason] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  if (place === undefined || !library.writes) return null;
  const narrowerStores = loadedStores().filter((s) => place.narrower.includes(s.libraryId.toLowerCase()) && openedLibraryRow(s.libraryId)?.writes === true);
  /* my narrowest circle: the last narrower one I write in and others do not read */
  const privateStore = [...narrowerStores].reverse().find((s) => !othersRead(s.libraryId));
  const split = othersRead(here) ? splitPrivateWork(entry.kind, entry.data) : null;
  const inward = inwardLinks([...new Set(refsOf(entry, (k) => store.byKey(k)?.id).map((r) => r.target))], (id) => store.homeOf(id)?.libraryId.toLowerCase(), here, sets.wider);

  const both = async (mine: EntryData, other: LibraryStore, addition: EntryData) => {
    const had = ownAddition(other, entry.id);
    const a = await store.prepareSave([{ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: mine }]);
    const b = await other.prepareSave([{ ...(had === undefined ? {} : { id: had.id }), kind: ADDITION_KIND, data: addition }]);
    await saveTogether([a, b]);
  };

  const movePrivate = async () => {
    if (split === null || privateStore === undefined) return;
    setBusy(true);
    try {
      const had = ownAddition(privateStore, entry.id);
      const items: Record<string, unknown[]> = { ...Object.fromEntries(Object.entries(record(had?.data.items)).map(([k, v]) => [k, Array.isArray(v) ? v : []])) };
      for (const [k, v] of Object.entries(split.items)) items[k] = [...(items[k] ?? []), ...v];
      await both(split.keep, privateStore, additionData(entry.id, { fields: record(had?.data.fields), items, fill: record(had?.data.fill), note: str(had?.data ?? {}, 'note') }));
      toast(t('circles.tools.privateMoved', { name: circleName(privateStore.libraryId) }));
    } catch (e) { sayError(e); } finally { setBusy(false); }
  };

  const body = str(entry.data, 'body');
  const toStore = narrowerStores.find((s) => s.libraryId.toLowerCase() === (target || narrowerStores[0]?.libraryId.toLowerCase()));
  const makePlace = async () => {
    if (toStore === undefined) return;
    const placeName = (name.trim() || freePlaceName(body)).replace(/["{}]/g, '');
    const next = cutPassage(body, passage, placeBlock(placeName, says || t('circles.tools.placeSays'), reason));
    if (next === null) { toast(t('circles.tools.notOnce')); return; }
    setBusy(true);
    try {
      const had = ownAddition(toStore, entry.id);
      const fill = { ...record(had?.data.fill), [placeName]: passage.trim() };
      await both({ ...entry.data, body: next }, toStore, additionData(entry.id, { fields: record(had?.data.fields), items: Object.fromEntries(Object.entries(record(had?.data.items)).map(([k]) => [k, itemsOf(record(had?.data.items), k)])), fill, note: str(had?.data ?? {}, 'note') }));
      setPassage(''); setName(''); setSays(''); setReason('');
      toast(othersRead(here) ? t('circles.tools.placeMadePublic', { name: circleName(toStore.libraryId) }) : t('circles.tools.placeMade', { name: circleName(toStore.libraryId) }));
    } catch (e) { sayError(e); } finally { setBusy(false); }
  };

  return (
    <section className="lib-box lib-circle-tools" data-circle-tools={entry.id}>
      <h2 className="lib-box-h">{t('circles.tools.title')}</h2>
      {split !== null && (
        <div className="wk-warn" data-circle-private={Object.keys(split.items).join(',')}>
          <p>{t('circles.tools.privateHere')}</p>
          {privateStore === undefined ? <p>{t('circles.tools.noPrivate')}</p>
            : <button type="button" className="wk-btn" disabled={busy} onClick={() => void movePrivate()} data-circle-private-move="">{t('circles.tools.privateMove', { name: circleName(privateStore.libraryId) })}</button>}
        </div>
      )}
      {othersRead(here) && split === null && PRIVATE_WORK[entry.kind] !== undefined && <p className="wk-note">{t('circles.tools.privateRule')}</p>}
      {inward.length > 0 && (
        <div className="wk-warn" data-circle-inward={inward.length}>
          <p>{t('circles.tools.inward', { count: inward.length })}</p>
          <ul>{inward.map((id) => <li key={id}>{store.get(id) === undefined ? id : store.title(store.get(id)!)} <CircleMark libraryId={store.homeOf(id)!.libraryId} /></li>)}</ul>
          <p>{t('circles.tools.inwardWays')}</p>
        </div>
      )}
      {entry.kind === 'text' && narrowerStores.length > 0 && (
        <details className="wk-fold lib-circle-place">
          <summary>{t('circles.tools.placeTitle')}</summary>
          <label className="wk-field"><span className="wk-label">{t('circles.tools.passage')}</span>
            <textarea className="wk-input" rows={4} value={passage} onChange={(e) => setPassage(e.target.value)} data-circle-passage="" /></label>
          <label className="wk-field"><span className="wk-label">{t('circles.tools.placeName')}</span>
            <input className="wk-input" value={name} placeholder={freePlaceName(body)} onChange={(e) => setName(e.target.value)} /></label>
          <label className="wk-field"><span className="wk-label">{t('circles.tools.description')}</span>
            <input className="wk-input" value={says} placeholder={t('circles.tools.placeSays')} onChange={(e) => setSays(e.target.value)} /></label>
          <label className="wk-field"><span className="wk-label">{t('circles.tools.reason')}</span>
            <input className="wk-input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <label className="wk-field"><span className="wk-label">{t('circles.tools.wordsGoTo')}</span>
            <select value={target || narrowerStores[0]!.libraryId.toLowerCase()} onChange={(e) => setTarget(e.target.value)}>
              {narrowerStores.map((s) => <option key={s.libraryId} value={s.libraryId.toLowerCase()}>{circleName(s.libraryId) || t('circles.unnamed')}</option>)}
            </select></label>
          {othersRead(here) && <p className="wk-note">{t('circles.tools.historyNote')}</p>}
          <button type="button" className="wk-btn" disabled={busy || passage.trim() === ''} onClick={() => void makePlace()} data-circle-make-place="">{t('circles.tools.makePlace')}</button>
        </details>
      )}
      <CircleMove store={store} library={library} entry={entry} />
    </section>
  );
}
