/**
 * 2026-12-25 — IMPORT A SET OF CIRCLES (order „Circles", package 5): one file (JSON or ZIP) for several collections in several
 * areas. Each circle is assigned to one of my areas by hand (remembered per set on this device); a missing collection is made
 * in that area with its belongs-to statement; one preview grouped by destination; a tick for every circle other people read.
 * Saved widest circle first, each part with its own planner and rules (a narrower part finds the names of the wider ones
 * already saved). A broken-off import is simply run again: what is saved is unchanged the second time. One undo for the whole
 * set: its record lies in the narrowest circle (`importlog` with `undo.set`).
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { newId } from '../core/ids';
import { WorkspaceError } from '../core/session';
import type { Me } from '../core/me';
import type { AreaRow } from '../areas/area';
import { readZip } from '../cogita/media/zipRead';
import { ADDITION_KIND, ownAddition } from './additions';
import { CIRCLE_KIND, statementData, statementEntry, statementOf } from './circles';
import { inwardLine, inwardNames, PART_KIND, readSet, type CollectionSet, type SetPartDoc } from './collectionSet';
import { sayError } from './CircleUi';
import { createLibrary, loadLibraries, openedLibraryRows, openLibraries, type LibraryKind } from './library';
import { planLibraryImport } from './libraryJson';
import { str, type EntryData } from './libraryKinds';
import { loadedStores, storeOf, type LibraryStore } from './libraryStore';
import { commitImport } from './liturgy/persistence';
import { placedBase } from './namePlaces';
import { saveImport } from './importSave';
import { IMPORTLOG_KIND } from './forget';
import { runScriptoriumImport } from '../scriptorium/work/workImport';
import { scriptoriumFormat } from '../scriptorium/format';
import type { ScriptoriumImportPlan } from '../scriptorium/scriptoriumJson';
import { toast } from '../ui/dialogs';
import { viewPath } from '../routes';

const lower = (s: string) => s.toLowerCase();
const REMEMBER = 'recreatio.collectionSet.';
const remembered = (name: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(REMEMBER + name) ?? '{}') as Record<string, string>; } catch { return {}; } };

/** What one part will do, for the preview. */
interface PartPreview { readonly part: SetPartDoc; readonly target: string | null; readonly lines: readonly string[]; readonly warnings: readonly string[]; readonly error?: string }

/** One entry as it was before the set import (null: the import made it). */
interface Before { readonly id: string; readonly kind?: string; readonly key?: string; readonly data?: EntryData }

/** An addition without an id is matched to this collection's addition of the same thing: a second import changes it in place. */
export function pinAdditions(doc: unknown, store: Pick<LibraryStore, 'all' | 'byKey' | 'get' | 'libraryId'>): unknown {
  const list = Array.isArray((doc as { entries?: unknown })?.entries) ? (doc as { entries: unknown[] }).entries : null;
  if (list === null) return doc;
  const entries = list.map((raw) => {
    if (typeof raw !== 'object' || raw === null) return raw;
    const e = raw as Record<string, unknown>;
    const data = (e.data ?? {}) as Record<string, unknown>;
    if (e.kind !== ADDITION_KIND || typeof e.id === 'string' || typeof data.of !== 'string') return raw;
    const of = data.of.startsWith('@') ? store.byKey(data.of.slice(1))?.id : store.get(data.of)?.id;
    const had = of === undefined ? undefined : ownAddition(store, of);
    return had === undefined ? raw : { ...e, id: had.id };
  });
  return { ...(doc as object), entries };
}

export function CollectionSetImport({ me, areas }: { me: Me; areas: readonly AreaRow[] }) {
  const t = useT();
  const [set, setSet] = useState<CollectionSet | null>(null);
  const [docs, setDocs] = useState<ReadonlyMap<number, unknown>>(new Map());
  const [errors, setErrors] = useState<readonly string[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [ticks, setTicks] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<readonly PartPreview[] | null>(null);
  const [stage, setStage] = useState('');
  const [busy, setBusy] = useState(false);

  const writable = areas.filter((a) => a.myLevel === 'write' || a.myLevel === 'admin');
  const othersRead = (areaId: string): boolean => { const a = areas.find((x) => x.areaId === areaId); return a === undefined || a.publicLevel !== 'none' || a.personal !== true; };
  const docOf = (p: SetPartDoc): unknown => docs.get(p.index) ?? p.document;
  const rowFor = (areaId: string, kind: string) => openedLibraryRows().find((r) => r.areaId === areaId && r.kind === kind && r.writes);

  const read = async (file: File) => {
    setPreview(null); setErrors([]); setSet(null);
    try {
      let doc: unknown;
      const files = /\.zip$/i.test(file.name) ? await readZip(file) : null;
      if (files === null) doc = JSON.parse(await file.text());
      else {
        const head = [...files.entries()].find(([name]) => /(^|\/)collection-set\.json$/i.test(name)) ?? [...files.entries()].find(([name]) => /\.json$/i.test(name));
        if (head === undefined) throw new WorkspaceError(t('collectionSet.ui.noHead'));
        doc = JSON.parse(await head[1].text());
      }
      const r = readSet(doc);
      if ('errors' in r) { setErrors(r.errors); return; }
      const loaded = new Map<number, unknown>();
      for (const p of r.set.parts) {
        if (typeof p.document !== 'string') continue;
        const f = files?.get(p.document) ?? files?.get(p.document.replace(/^\.?\//, ''));
        if (f === undefined) { setErrors([t('collectionSet.ui.zipMissing', { path: p.document })]); return; }
        loaded.set(p.index, JSON.parse(await f.text()));
      }
      const inward = inwardNames(r.set, (p) => loaded.get(p.index) ?? p.document);
      if (inward.length > 0) { setErrors(inward.map(inwardLine)); return; }
      setDocs(loaded);
      setSet(r.set);
      setAssigned(remembered(r.set.name));
    } catch (e) { setErrors([e instanceof Error ? e.message : String(e)]); }
  };

  const ready = set !== null && set.circles.every((c) => assigned[c.id] !== undefined && assigned[c.id] !== '');

  /** The open store of a part's destination (null: it does not exist yet). */
  const storeFor = async (p: SetPartDoc): Promise<LibraryStore | null> => {
    const row = rowFor(assigned[p.circle]!, PART_KIND[p.part]);
    if (row === undefined) return null;
    const store = storeOf(me.ring, row);
    await store.ready();
    return store;
  };

  const planPart = (p: SetPartDoc, store: LibraryStore): { lines: string[]; warnings: string[]; run: (say: (s: string) => void) => Promise<Before[]> } | { error: string } => {
    const doc = pinAdditions(docOf(p), store);
    const ownBefore = (ids: readonly string[]): Before[] => ids.map((id) => { const e = store.own(id); return e === undefined ? { id } : { id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.data }; });
    if (p.part === 'library') {
      const plan = planLibraryImport(doc, placedBase(store));
      if ('error' in plan) return plan;
      const inputs = plan.drafts.map((d) => ({ id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data }));
      return { lines: [...plan.lines], warnings: [...plan.warnings], run: async (say) => { const before = ownBefore(inputs.map((i) => i.id)); await saveImport(store, inputs, say, (n, total) => t('library.json.saving', { n, total })); return before; } };
    }
    if (p.part === 'scriptorium') {
      const plan = scriptoriumFormat(store, '', null, othersRead(assigned[p.circle]!)).plan(doc);
      if ('error' in plan) return plan;
      const sp = plan as ScriptoriumImportPlan;
      return { lines: [...sp.lines], warnings: [...sp.warnings], run: async (say) => { const before = ownBefore([...sp.drafts.map((d) => d.id), ...sp.remove]); await runScriptoriumImport(store, sp, say); return before; } };
    }
    if (p.part === 'liturgy') {
      return { lines: [t('collectionSet.ui.liturgyLine')], warnings: [], run: async () => { const ids = store.all().map((e) => e.id); const before = ownBefore(ids); await commitImport(store, doc, othersRead(assigned[p.circle]!)); return before; } };
    }
    return { error: t('collectionSet.ui.knowledgeApart') };
  };

  const plan = async () => {
    if (set === null) return;
    setBusy(true);
    try {
      localStorage.setItem(REMEMBER + set.name, JSON.stringify(assigned));
      const out: PartPreview[] = [];
      for (const p of set.parts) {
        const store = await storeFor(p);
        if (store === null) { out.push({ part: p, target: null, lines: [t('collectionSet.ui.willCreate')], warnings: [] }); continue; }
        const planned = planPart(p, store);
        out.push('error' in planned ? { part: p, target: store.libraryId, lines: [], warnings: [], error: planned.error } : { part: p, target: store.libraryId, lines: planned.lines, warnings: planned.warnings });
      }
      setPreview(out);
    } catch (e) { sayError(e); } finally { setBusy(false); }
  };

  const save = async () => {
    if (set === null) return;
    setBusy(true);
    const importId = newId();
    const record: { libraryId: string; created: string[]; before: Before[] }[] = [];
    try {
      for (const c of set.circles) {
        for (const p of set.parts.filter((x) => x.circle === c.id)) {
          const kind = PART_KIND[p.part] as LibraryKind;
          let store = await storeFor(p);
          if (store === null) {
            setStage(t('collectionSet.ui.creating', { name: c.name }));
            const id = await createLibrary(me.ring, assigned[c.id]!, c.name, kind);
            /* the new collection into the list of open ones, then its store */
            const rows = await openLibraries(me.ring, (await loadLibraries()).libraries);
            const row = rows.find((r) => lower(r.libraryId) === lower(id));
            if (row === undefined) throw new WorkspaceError(t('collectionSet.ui.reopen', { name: c.name }));
            store = storeOf(me.ring, row);
            await store.ready();
          }
          /* the belongs-to statement: the collections of the same part in the wider circles */
          const wider = c.belongsTo.flatMap((w) => { const row = rowFor(assigned[w]!, kind); return row === undefined ? [] : [row.libraryId]; });
          const want = statementData(wider);
          const had = statementOf(store);
          if (wider.length > 0 && JSON.stringify([...(had?.wider ?? [])].sort()) !== JSON.stringify(want.wider)) {
            const entry = statementEntry(store);
            await store.save({ ...(entry === undefined ? {} : { id: entry.id }), kind: CIRCLE_KIND, data: want });
          }
          const planned = planPart(p, store);
          if ('error' in planned) { if (p.part === 'knowledge') continue; throw new WorkspaceError(planned.error); }
          setStage(`${c.name} · ${p.part}`);
          const before = await planned.run(setStage);
          record.push({ libraryId: store.libraryId, created: before.filter((b) => b.data === undefined).map((b) => b.id), before: before.filter((b) => b.data !== undefined) });
        }
      }
      /* one undo for the whole set, in the narrowest circle */
      const narrowest = [...set.circles].reverse().map((c) => set.parts.find((p) => p.circle === c.id)).find((p) => p !== undefined);
      const home = narrowest === undefined ? null : await storeFor(narrowest);
      if (home !== null) await home.save({ kind: IMPORTLOG_KIND, data: { at: new Date().toISOString(), importId, changes: [], undo: { set: set.name, parts: record } } });
      toast(t('collectionSet.ui.saved', { name: set.name }));
      setPreview(null);
    } catch (e) { sayError(e); toast(t('collectionSet.ui.again')); } finally { setBusy(false); setStage(''); }
  };

  const undo = async () => {
    const logs = loadedStores().flatMap((s) => s.all().filter((e) => e.kind === IMPORTLOG_KIND && typeof (e.data.undo as { set?: unknown } | undefined)?.set === 'string' && str(e.data, 'undoneAt') === '').map((e) => ({ s, e })));
    const last = logs.sort((a, b) => str(b.e.data, 'at').localeCompare(str(a.e.data, 'at')))[0];
    if (last === undefined) { toast(t('collectionSet.ui.nothingToUndo')); return; }
    setBusy(true);
    try {
      const parts = ((last.e.data.undo as { parts?: unknown }).parts ?? []) as { libraryId: string; created: string[]; before: Before[] }[];
      for (const part of [...parts].reverse()) {
        const store = loadedStores().find((s) => lower(s.libraryId) === lower(part.libraryId));
        if (store === undefined) continue;
        for (const id of part.created) if (store.own(id) !== undefined) await store.remove(id);
        for (const b of part.before) if (b.kind !== undefined && b.data !== undefined) await store.save({ id: b.id, kind: b.kind, ...(b.key === undefined ? {} : { key: b.key }), data: b.data });
      }
      await last.s.save({ id: last.e.id, kind: IMPORTLOG_KIND, data: { ...last.e.data, undoneAt: new Date().toISOString() } });
      toast(t('collectionSet.ui.undone', { name: String((last.e.data.undo as { set: string }).set) }));
    } catch (e) { sayError(e); } finally { setBusy(false); }
  };

  const needTicks = set === null ? [] : set.circles.filter((c) => assigned[c.id] !== undefined && othersRead(assigned[c.id]!));
  const ticked = needTicks.every((c) => ticks.has(c.id));

  return (
    <details className="wk-fold lib-set-import" data-collection-set="">
      <summary>{t('collectionSet.ui.title')}</summary>
      <p className="wk-note">{t('collectionSet.ui.lede')}</p>
      <label className="wk-field"><span className="wk-label">{t('collectionSet.ui.file')}</span>
        <input type="file" accept=".json,.zip,application/json,application/zip" onChange={(e) => { const f = e.target.files?.[0]; if (f !== undefined) void read(f); }} data-collection-set-file="" /></label>
      {errors.length > 0 && <ul className="wk-warn" data-collection-set-errors={errors.length}>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      {set !== null && (
        <>
          <h3 className="wk-h3">{set.name}</h3>
          {set.circles.map((c) => (
            <label key={c.id} className="wk-field"><span className="wk-label">{t('collectionSet.ui.circleArea', { name: c.name, suggest: c.suggest === 'public' ? t('collectionSet.suggest.public') : c.suggest === 'private' ? t('collectionSet.suggest.private') : t('collectionSet.suggest.members') })}</span>
              <select className="wk-input" value={assigned[c.id] ?? ''} onChange={(e) => { setAssigned({ ...assigned, [c.id]: e.target.value }); setPreview(null); }} data-collection-set-area={c.id}>
                <option value="">{t('collectionSet.ui.chooseArea')}</option>
                {writable.map((a) => <option key={a.areaId} value={a.areaId}>{a.name}</option>)}
              </select></label>
          ))}
          <p className="wk-note"><a href={viewPath('areas')}>{t('collectionSet.ui.newArea')}</a></p>
          <button type="button" className="wk-btn" disabled={!ready || busy} onClick={() => void plan()} data-collection-set-plan="">{t('collectionSet.ui.preview')}</button>
        </>
      )}
      {set !== null && preview !== null && (
        <div className="lib-circle-preview" data-collection-set-preview={preview.length}>
          {set.circles.map((c) => (
            <section key={c.id}>
              <h4 className="wk-h4">{c.name} · {othersRead(assigned[c.id]!) ? t('collectionSet.ui.othersRead') : t('collectionSet.ui.onlyMe')}</h4>
              {preview.filter((x) => x.part.circle === c.id).map((x) => (
                <div key={x.part.index}>
                  <p className="wk-label">{x.part.part}</p>
                  {x.error !== undefined && <p className="wk-warn">{x.error}</p>}
                  <ul className="wk-list">{x.lines.slice(0, 12).map((l, i) => <li key={i}>{l}</li>)}{x.lines.length > 12 && <li>{t('collectionSet.ui.more', { count: x.lines.length - 12 })}</li>}</ul>
                  {x.warnings.length > 0 && <ul className="wk-note">{x.warnings.slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}</ul>}
                </div>
              ))}
              {othersRead(assigned[c.id]!) && (
                <label className="wk-check"><input type="checkbox" checked={ticks.has(c.id)} onChange={(e) => setTicks((s) => { const n = new Set(s); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n; })} data-collection-set-tick={c.id} />{' '}{t('collectionSet.ui.tick', { name: c.name })}</label>
              )}
            </section>
          ))}
          <button type="button" className="wk-btn" disabled={busy || !ticked} onClick={() => void save()} data-collection-set-save="">{t('collectionSet.ui.save')}</button>
        </div>
      )}
      {stage !== '' && <p className="wk-note" aria-live="polite">{stage}</p>}
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void undo()} data-collection-set-undo="">{t('collectionSet.ui.undo')}</button>
    </details>
  );
}
