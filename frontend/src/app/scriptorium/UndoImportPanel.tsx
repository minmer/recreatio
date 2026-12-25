/**
 * „COFNIJ TEN IMPORT" (2026-12-23) — one import back, whole (`importUndo.ts`): what it removed comes back from the trash, what it
 * changed gets its old values, what it created goes to the trash. Where the author worked on an entry after the import, the panel
 * asks per entry: keep the later edit, or take the old value. One save; the records of the import are marked undone in it.
 */

import { useMemo, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { kindOf } from '../library/libraryKinds';
import type { LibraryStore } from '../library/libraryStore';
import { toast } from '../ui/dialogs';
import { planUndo, undoItemsIn, type ImportRun, type UndoChoice } from './importUndo';
import { restorePlan, trashEntriesFor } from './trash';

export async function runUndo(store: LibraryStore, run: ImportRun, choices: ReadonlyMap<string, UndoChoice>): Promise<{ restored: number; written: number; trashed: number; taken: number }> {
  const plan = planUndo(undoItemsIn(run.logs), store.all(), choices);
  const at = new Date().toISOString();
  const back = restorePlan(plan.restore, (id) => store.own(id) !== undefined);
  const trash = trashEntriesFor({ get: (id) => store.get(id), filesOf: (id) => store.filesOf(id), title: (e) => store.title(e) }, plan.toTrash.map((e) => e.id), { at, importId: run.importId, reason: 'undo' });
  const logs = run.logs.map((l) => ({ id: l.id, kind: l.kind, data: { ...l.data, undoneAt: at } }));
  await store.saveAll([...back.inputs, ...plan.saves, ...trash.inputs, ...logs], undefined, [...plan.toTrash.map((e) => e.id), ...back.remove], undefined, { keepFiles: true });
  return { restored: back.inputs.length, written: plan.saves.length, trashed: plan.toTrash.length, taken: back.taken.length };
}

export function ImportUndo({ store, run, writes, onDone }: { store: LibraryStore; run: ImportRun; writes: boolean; onDone?: () => void }) {
  const t = useT();
  const [choices, setChoices] = useState<ReadonlyMap<string, UndoChoice>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = useMemo(() => undoItemsIn(run.logs), [run]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planUndo(items, store.all(), choices), [items, store, store.revision, choices]);
  const when = run.at === '' ? '' : fmtDate(new Date(run.at), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang);
  const nothing = plan.saves.length + plan.toTrash.length + plan.restore.length === 0;
  const choose = (id: string, c: UndoChoice) => setChoices(new Map([...choices, [id, c]]));
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const done = await runUndo(store, run, choices);
      toast(t('scriptoriumFix.undo.done', { restored: done.restored, written: done.written, trashed: done.trashed }));
      onDone?.();
    } catch (e) {
      setError(e instanceof WorkspaceError || e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wk-form sp-undo" data-import-undo={run.importId}>
      <p className="wk-json-h">{t('scriptoriumFix.undo.head', { when })}</p>
      {run.undoneAt !== '' && <p className="wk-note">{t('scriptoriumFix.undo.undoneAt', { when: fmtDate(new Date(run.undoneAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang) })}</p>}
      <ul>
        {plan.restore.length > 0 && <li>{t('scriptoriumFix.undo.restore', { count: plan.restore.length })}</li>}
        {plan.saves.length > 0 && <li>{t('scriptoriumFix.undo.write', { count: plan.saves.length })}</li>}
        {plan.toTrash.length > 0 && <li>{t('scriptoriumFix.undo.toTrash', { count: plan.toTrash.length })}</li>}
        {plan.unchanged > 0 && <li>{t('scriptoriumFix.undo.unchanged', { count: plan.unchanged })}</li>}
        {plan.missing.map((m, i) => <li key={`m${i}`} className="wk-error">{t(m.why === 'trashEmptied' ? 'scriptoriumFix.undo.trashEmptied' : 'scriptoriumFix.undo.goneSince', { title: m.title })}</li>)}
      </ul>
      {plan.conflicts.length > 0 && (
        <fieldset className="sp-undo-conflicts">
          <legend>{t('scriptoriumFix.undo.conflicts', { count: plan.conflicts.length })}</legend>
          {/* 2026-12-25 — after a later import (recordings on 252 deliveries) one choice for all, instead of 252 clicks. */}
          {plan.conflicts.length > 1 && (
            <div className="wk-actions">
              <button type="button" className="wk-btn wk-btn-line" data-undo-all="later" onClick={() => setChoices(new Map())}>{t('scriptoriumFix.undo.allLater')}</button>
              <button type="button" className="wk-btn wk-btn-line" data-undo-all="old" onClick={() => setChoices(new Map(plan.conflicts.map((c) => [c.id, 'old'] as const)))}>{t('scriptoriumFix.undo.allOld')}</button>
            </div>
          )}
          {plan.conflicts.map((c) => (
            <div key={c.id} className="sp-undo-conflict">
              <p>
                <strong>{c.title || kindOf(c.kind)?.label || c.kind}</strong>{' '}
                {c.created ? t('scriptoriumFix.undo.createdChanged') : t('scriptoriumFix.undo.fieldsChanged', { fields: c.fields.join(', ') })}
              </p>
              <label className="pe-check">
                <input type="radio" name={`undo-${c.id}`} checked={choices.get(c.id) !== 'old'} onChange={() => choose(c.id, 'later')} />
                <span>{c.created ? t('scriptoriumFix.undo.keepCreated') : t('scriptoriumFix.undo.keepLater')}</span>
              </label>
              <label className="pe-check">
                <input type="radio" name={`undo-${c.id}`} checked={choices.get(c.id) === 'old'} onChange={() => choose(c.id, 'old')} />
                <span>{c.created ? t('scriptoriumFix.undo.trashCreated') : t('scriptoriumFix.undo.takeOld')}</span>
              </label>
            </div>
          ))}
        </fieldset>
      )}
      {error !== null && <p className="wk-error">{error}</p>}
      {writes && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || nothing} onClick={() => void go()}>{busy ? t('scriptoriumFix.undo.busy') : t('scriptoriumFix.undo.button')}</button>
        </div>
      )}
      {nothing && <p className="wk-empty">{t('scriptoriumFix.undo.nothing')}</p>}
    </div>
  );
}
