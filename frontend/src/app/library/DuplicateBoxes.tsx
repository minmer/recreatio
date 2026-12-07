/**
 * 2026-12-08 — DOPPELTE EINTRÄGE: der Reiter „Duplikaty" (alle Vorschläge dieser Bibliothek) und der Kasten am Eintrag (seine
 * Vorschläge und „mit einem anderen zusammenführen"). Zusammenführen: `LibraryStore.mergeInto` — der gewählte bleibt, der andere
 * geht in ihm auf, jeder Verweis zeigt danach auf den Bleibenden.
 */

import { useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { askText, toast } from '../ui/dialogs';
import { viewPath } from '../routes';
import { isbnDisplay } from './isbn';
import { duplicatePairs, type DupPair } from './libraryDuplicates';
import { str } from './libraryKinds';
import type { Entry, LibraryStore } from './libraryStore';

/** Die Vorschläge dieser Bibliothek (nur eigene Einträge). */
export function useDuplicates(store: LibraryStore): DupPair[] {
  return useMemo(() => duplicatePairs(store.all().filter((e) => e.kind === 'work' || e.kind === 'person')), [store, store.revision]); // eslint-disable-line react-hooks/exhaustive-deps
}

function whyText(t: ReturnType<typeof useT>, p: DupPair): string {
  if (p.why === 'isbn') return t('library.dup.why.isbn', { value: isbnDisplay(p.value) });
  return t(`library.dup.why.${p.why}`, { value: p.value });
}

/** Was man zum Vergleichen braucht: Titel, Schlüssel, Jahr, ISBN, wie viele auf ihn zeigen. */
function Side({ store, libraryId, entry }: { store: LibraryStore; libraryId: string; entry: Entry }) {
  const t = useT();
  const facts = [str(entry.data, 'year'), str(entry.data, 'publisher'), str(entry.data, 'edition'), str(entry.data, 'isbn'), str(entry.data, 'years')].filter((x) => x !== '');
  return (
    <div className="lib-dup-side">
      <a href={viewPath('library', libraryId, entry.id)} className="lib-dup-title">{store.title(entry)}</a>
      {entry.key !== undefined && <code className="lib-dup-key">{entry.key}</code>}
      {facts.length > 0 && <span className="wk-muted">{facts.join(' · ')}</span>}
      <span className="wk-muted">{t('library.dup.pointing', { count: store.backlinks(entry.id).length })}</span>
    </div>
  );
}

async function runMerge(store: LibraryStore, keep: Entry, drop: Entry, t: ReturnType<typeof useT>): Promise<boolean> {
  if (!(await askText(t('library.dup.ask', { keep: store.title(keep), drop: store.title(drop), count: store.backlinks(drop.id).length })))) return false;
  const { rewritten, failed } = await store.mergeInto(keep.id, drop.id);
  toast(failed > 0 ? t('library.dup.doneSome', { count: rewritten, failed }) : t('library.dup.done', { count: rewritten }));
  return true;
}

function PairRow({ store, libraryId, pair, writes, onError }: { store: LibraryStore; libraryId: string; pair: DupPair; writes: boolean; onError: (m: string | null) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const a = store.own(pair.a);
  const b = store.own(pair.b);
  if (a === undefined || b === undefined) return null;
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    onError(null);
    try { await work(); } catch (e) { onError(e instanceof WorkspaceError ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <li className={`lib-dup${pair.sure ? ' is-sure' : ''}`} data-library-dup={`${pair.a}|${pair.b}`}>
      <p className="lib-dup-why">{pair.sure ? t('library.dup.sure') : t('library.dup.likely')} — {whyText(t, pair)}</p>
      <div className="lib-dup-sides">
        <Side store={store} libraryId={libraryId} entry={a} />
        <Side store={store} libraryId={libraryId} entry={b} />
      </div>
      {writes && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy} onClick={() => void act(() => runMerge(store, a, b, t))}>{t('library.dup.keepLeft')}</button>
          <button type="button" className="wk-btn" disabled={busy} onClick={() => void act(() => runMerge(store, b, a, t))}>{t('library.dup.keepRight')}</button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void act(() => store.markDistinct(a.id, b.id))}>{t('library.dup.notSame')}</button>
        </div>
      )}
    </li>
  );
}

/** Der Reiter „Duplikaty". */
export function Duplicates({ store, libraryId, writes }: { store: LibraryStore; libraryId: string; writes: boolean }) {
  const t = useT();
  const pairs = useDuplicates(store);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <section className="lib-dups" data-library-dups={pairs.length}>
      <p className="wk-lede">{t('library.dup.lede')}</p>
      {pairs.length === 0 ? <p className="wk-empty">{t('library.dup.none')}</p> : (
        <ul className="lib-dup-list">{pairs.map((p) => <PairRow key={`${p.a}|${p.b}`} store={store} libraryId={libraryId} pair={p} writes={writes} onError={setFailed} />)}</ul>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

/** Am Eintrag: seine Vorschläge, und mit einem beliebigen anderen derselben Art zusammenführen (dieser bleibt). */
export function MergeBox({ store, libraryId, entry }: { store: LibraryStore; libraryId: string; entry: Entry }) {
  const t = useT();
  const all = useDuplicates(store);
  const mine = all.filter((p) => p.a === entry.id || p.b === entry.id);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const found = query.trim() === '' ? [] : store.ownSearch(query, [entry.kind]).filter((e) => e.id !== entry.id).slice(0, 8);
  const merge = async (other: Entry) => {
    setBusy(true);
    setFailed(null);
    try { if (await runMerge(store, entry, other, t)) setQuery(''); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <section className="lib-box lib-merge" data-library-merge={mine.length}>
      <h2 className="lib-box-h">{t('library.dup.boxTitle')}</h2>
      {mine.map((p) => {
        const other = store.own(p.a === entry.id ? p.b : p.a);
        if (other === undefined) return null;
        return (
          <div key={other.id} className={`lib-merge-hint${p.sure ? ' is-sure' : ''}`}>
            <p>{whyText(t, p)}: <a href={viewPath('library', libraryId, other.id)}>{store.title(other)}</a></p>
            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={busy} onClick={() => void merge(other)}>{t('library.dup.mergeHere')}</button>
              <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void store.markDistinct(entry.id, other.id)}>{t('library.dup.notSame')}</button>
            </div>
          </div>
        );
      })}
      <label className="wk-field">
        <span>{t('library.dup.pickOther')}</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('library.dup.pickPlaceholder')} />
      </label>
      {found.length > 0 && (
        <ul className="lib-merge-found">
          {found.map((e) => <li key={e.id}><span>{store.title(e)}</span> <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void merge(e)}>{t('library.dup.mergeHere')}</button></li>)}
        </ul>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}
