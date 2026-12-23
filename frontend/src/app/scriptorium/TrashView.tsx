/**
 * „KOSZ" (2026-12-23) — the trash of the Scriptorium and its imports (`trash.ts`, `importUndo.ts`):
 *
 *   Importy   every import that can be undone, newest first: when, how many new / changed / removed / merged; „Cofnij ten import"
 *   Kosz      what an import removed (or an undo took back), with its kind, when, why and the days it has left; restore it under its
 *             own id, or empty the trash — the only real deletion (its files go with it, unless an entry still holds them)
 *
 * Entries older than 30 days are emptied when someone who writes here opens the trash; the page says how many.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { kindOf } from '../library/libraryKinds';
import type { LibraryStore } from '../library/libraryStore';
import { ask, toast } from '../ui/dialogs';
import { ImportUndo } from './UndoImportPanel';
import { importRuns } from './importUndo';
import { daysLeft, expired, filesIn, restorePlan, trashOf, TRASH_KIND, type TrashItem } from './trash';

/** Emptying: the trash entries go; their files too, unless an entry that stays still holds them (a material moved by a merge). */
export async function emptyTrash(store: LibraryStore, items: readonly TrashItem[]): Promise<number> {
  if (items.length === 0) return 0;
  const going = new Set(items.map((x) => x.trashId));
  const held = new Set(store.all().filter((e) => !going.has(e.id)).flatMap((e) => (e.kind === TRASH_KIND ? (trashOf([e])[0]?.files ?? []) : filesIn(e.kind, e.data)).map((f) => f.file)));
  const files = items.flatMap((x) => x.files).filter((f) => !held.has(f.file));
  const ids = [...going];
  for (let i = 0; i < ids.length; i += 400) await store.saveAll([], undefined, ids.slice(i, i + 400), undefined, { keepFiles: true });
  await store.removeFiles(files);
  return ids.length;
}

export async function restoreFromTrash(store: LibraryStore, items: readonly TrashItem[]): Promise<{ restored: number; taken: number }> {
  const plan = restorePlan(items, (id) => store.own(id) !== undefined);
  if (plan.inputs.length > 0) await store.saveAll(plan.inputs, undefined, plan.remove, undefined, { keepFiles: true });
  return { restored: plan.inputs.length, taken: plan.taken.length };
}

export function TrashView({ store, writes }: { store: LibraryStore; writes: boolean }) {
  const t = useT();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [purged, setPurged] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => trashOf(store.all()), [store, store.revision]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runs = useMemo(() => importRuns(store.all()), [store, store.revision]);
  const now = new Date();

  /* older than 30 days: emptied once, when someone who writes opens the trash */
  const purging = useRef(false);
  useEffect(() => {
    if (!writes || purging.current) return;
    const old = expired(items, new Date());
    if (old.length === 0) return;
    purging.current = true;
    void emptyTrash(store, old).then((n) => setPurged(n), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [writes, items, store]);

  const act = async (what: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try { toast(await what()); setPicked(new Set()); } catch (e) { setError(e instanceof WorkspaceError || e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const chosen = items.filter((x) => picked.has(x.trashId));
  const restore = () => act(async () => {
    const done = await restoreFromTrash(store, chosen);
    return done.taken > 0 ? t('scriptoriumFix.trash.restoredTaken', { count: done.restored, taken: done.taken }) : t('scriptoriumFix.trash.restored', { count: done.restored });
  });
  const empty = async () => {
    const which = chosen.length > 0 ? chosen : items;
    const yes = await ask({ title: t('scriptoriumFix.trash.emptyAsk', { count: which.length }), body: t('scriptoriumFix.trash.emptyBody'), list: which.slice(0, 20).map((x) => x.title), confirm: t('scriptoriumFix.trash.emptyConfirm'), danger: true });
    if (!yes) return;
    await act(async () => t('scriptoriumFix.trash.emptied', { count: await emptyTrash(store, which) }));
  };
  const when = (iso: string) => (iso === '' || Number.isNaN(new Date(iso).getTime()) ? '' : fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang));

  return (
    <section className="wk-form" data-trash="">
      <h2 className="wk-h2">{t('scriptoriumFix.runs.title', { count: runs.length })}</h2>
      {runs.length === 0 ? <p className="wk-empty">{t('scriptoriumFix.runs.none')}</p> : (
        <ul className="lib-list">
          {runs.slice(0, 30).map((r) => (
            <li key={r.importId}>
              <span className="lib-row">
                <span className="lib-row-title">
                  {when(r.at)}{' '}
                  {r.undoneAt !== '' && <span className="lib-badge is-implicit">{t('scriptoriumFix.runs.undone')}</span>}
                </span>
                <span className="lib-row-meta">{t('scriptoriumFix.runs.counts', { created: r.counts.new, changed: r.counts.changed, removed: r.counts.removed, merged: r.counts.merged })}</span>
              </span>
              <button type="button" className="wk-link-btn" aria-expanded={open === r.importId} onClick={() => setOpen(open === r.importId ? null : r.importId)}>{t('scriptoriumFix.undo.button')}</button>
              {open === r.importId && <ImportUndo store={store} run={r} writes={writes} onDone={() => setOpen(null)} />}
            </li>
          ))}
        </ul>
      )}

      <h2 className="wk-h2">{t('scriptoriumFix.trash.title', { count: items.length })}</h2>
      {purged > 0 && <p className="wk-note">{t('scriptoriumFix.trash.purged', { count: purged })}</p>}
      {error !== null && <p className="wk-error">{error}</p>}
      {items.length === 0 ? <p className="wk-empty">{t('scriptoriumFix.trash.none')}</p> : (
        <ul className="lib-list">
          {items.map((x) => (
            <li key={x.trashId} className="has-pick">
              {writes && (
                <label className="lib-pick">
                  <input type="checkbox" checked={picked.has(x.trashId)} aria-label={t('library.picked.pick', { label: x.title })}
                    onChange={() => { const next = new Set(picked); if (next.has(x.trashId)) next.delete(x.trashId); else next.add(x.trashId); setPicked(next); }} />
                </label>
              )}
              <span className="lib-row">
                <span className="lib-row-title">{x.title || x.entry.id} <span className="lib-badge is-implicit">{kindOf(x.entry.kind)?.label ?? x.entry.kind}</span></span>
                <span className="lib-row-meta">
                  {t(`scriptoriumFix.trash.reason.${x.reason}`)} · {when(x.removedAt)} · {t('scriptoriumFix.trash.daysLeft', { count: daysLeft(x, now) })}
                  {x.files.length > 0 && <> · {t('scriptoriumFix.trash.files', { count: x.files.length })}</>}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {writes && items.length > 0 && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || chosen.length === 0} onClick={() => void restore()}>{t('scriptoriumFix.trash.restore', { count: chosen.length })}</button>
          <button type="button" className="wk-btn lib-danger-link" disabled={busy} onClick={() => void empty()}>{chosen.length > 0 ? t('scriptoriumFix.trash.emptyPicked', { count: chosen.length }) : t('scriptoriumFix.trash.empty')}</button>
        </div>
      )}
    </section>
  );
}
