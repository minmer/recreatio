/**
 * 2026-12-25 — TIDY UP WHAT WAS THERE BEFORE (order „Circles", package 6). One view over all my collections (name, area, who
 * reads, how much, last change, what links into it); „Compare with …" one of them with another or with all others
 * (`tidyPlan.ts`). Per entry or for all: take over fields of the old twin, let links go to the kept twin, move, remove. Nothing is
 * chosen in advance; a preview says what will happen; one undo. Things leave a collection others read at once and completely —
 * there is no trash there; the undo copy lies in a private collection I choose. At the end the empty collection can be deleted,
 * and with it its area when nothing else is in it.
 */

import { useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { newId } from '../core/ids';
import type { Me } from '../core/me';
import { deleteArea, loadAreaDeletion, type AreaDeletionPlan, type AreaRow } from '../areas/area';
import { toast } from '../ui/dialogs';
import { sayError } from './CircleUi';
import { IMPORTLOG_KIND } from './forget';
import { deleteLibrary, libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from './library';
import { audienceWords } from './LibraryAreaBox';
import { kindOf, str, type EntryData } from './libraryKinds';
import { loadedStores, storeOf, type Entry, type LibraryStore } from './libraryStore';
import { BuildsOnThis } from '../refs/BuildsOnThis';
import { pointsAt } from './pointsAt';
import {
  areaHoldsNothing, BOOKKEEPING, compareCollections, emptyButBookkeeping, keptAfter, mayTakeOver, redirectPlan,
  type Comparison, type TidyCollection, type Twin
} from './tidyPlan';

/** One entry as it was, for the undo copy. */
interface Was { readonly libraryId: string; readonly id: string; readonly kind: string; readonly key?: string; readonly data: EntryData; readonly version?: number; readonly forgotten?: boolean }
interface UndoPart { readonly saved: Was[]; readonly removed: Was[]; readonly moved: { id: string; from: string; to: string }[] }

type OnlyAct = { readonly act: 'keep' } | { readonly act: 'remove' } | { readonly act: 'move'; readonly to: string };
interface TwinChoice { readonly take: ReadonlySet<string>; readonly redirect: boolean; readonly remove: boolean }
const NO_TWIN: TwinChoice = { take: new Set(), redirect: false, remove: false };

const ALL = '*';
const CHUNK = 100;
const publicRow = (r: Pick<OpenLibrary, 'areaPublic'> | undefined): boolean => r?.areaPublic === true;
const asCollection = (s: LibraryStore): TidyCollection => ({ libraryId: s.libraryId, entries: s.all() });
const wasOf = (e: Entry): Was => ({ libraryId: e.libraryId, id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.data, version: e.version });
const day = (iso: string): string => iso.slice(0, 10);

export function TidyUp({ me, areas }: { me: Me; areas: readonly AreaRow[] }) {
  const t = useT();
  const [rows, setRows] = useState<readonly OpenLibrary[] | null>(null);
  const [tick, setTick] = useState(0);
  const [oldId, setOldId] = useState('');
  const [withId, setWithId] = useState('');
  const [cmp, setCmp] = useState<Comparison | null>(null);
  const [twins, setTwins] = useState<Readonly<Record<string, TwinChoice>>>({});
  const [only, setOnly] = useState<Readonly<Record<string, OnlyAct>>>({});
  const [home, setHome] = useState('');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState('');
  const [areaPlan, setAreaPlan] = useState<AreaDeletionPlan | null>(null);
  const [typed, setTyped] = useState('');
  const [sure, setSure] = useState(false);

  const load = async () => {
    try { setRows(await openLibraries(me.ring, (await loadLibraries()).libraries)); } catch (e) { sayError(e); }
  };
  const shown = (rows ?? []).filter((r) => libraryKindOf(r) !== 'knowledge');
  const rowOf = (id: string) => shown.find((r) => r.libraryId === id);
  const storeHere = (id: string): LibraryStore | undefined => loadedStores().find((s) => s.libraryId.toLowerCase() === id.toLowerCase());
  const areaName = (areaId: string) => { const a = areas.find((x) => x.areaId === areaId); return a === undefined ? '—' : a.personal === true ? t('circles.tidy.onlyMe') : a.name; };
  const allOpen = shown.every((r) => storeHere(r.libraryId) !== undefined);

  /* links into each collection from other collections — only over what is open */
  const linksIn = useMemo(() => {
    const out = new Map<string, number>();
    if (!allOpen) return out;
    for (const r of shown) {
      const s = storeHere(r.libraryId);
      if (s === undefined) continue;
      const hits = pointsAt(s.all().map((e) => e.id)).hits.filter((h) => h.store.libraryId.toLowerCase() !== r.libraryId.toLowerCase());
      out.set(r.libraryId, new Set(hits.map((h) => h.thing.id)).size);
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tick, allOpen]);

  const openAll = async () => {
    setBusy(t('circles.tidy.opening'));
    try { await Promise.all(shown.map((r) => storeOf(me.ring, r).ready())); } catch (e) { sayError(e); } finally { setBusy(''); setTick((n) => n + 1); }
  };

  const oldRow = rowOf(oldId);
  const oldStore = oldId === '' ? undefined : storeHere(oldId);
  const writable = shown.filter((r) => r.writes);
  const homes = writable.filter((r) => !publicRow(r) && r.libraryId !== oldId && areas.find((a) => a.areaId === r.areaId)?.personal === true);
  const moveTargets = writable.filter((r) => r.libraryId !== oldId && libraryKindOf(r) === (oldRow === undefined ? '' : libraryKindOf(oldRow)) && (publicRow(oldRow) || !publicRow(r)));

  const compare = async () => {
    if (oldRow === undefined || withId === '') return;
    setBusy(t('circles.tidy.opening'));
    try {
      const others = withId === ALL ? shown.filter((r) => r.libraryId !== oldId) : shown.filter((r) => r.libraryId === withId);
      await Promise.all([oldRow, ...others].map((r) => storeOf(me.ring, r).ready()));
      const o = storeHere(oldId)!;
      setCmp(compareCollections(asCollection(o), others.map((r) => storeHere(r.libraryId)).filter((s): s is LibraryStore => s !== undefined).map(asCollection)));
      setTwins({}); setOnly({}); setPreview(false); setAreaPlan(null);
    } catch (e) { sayError(e); } finally { setBusy(''); setTick((n) => n + 1); }
  };

  const choice = (id: string): TwinChoice => twins[id] ?? NO_TWIN;
  const setChoice = (id: string, next: Partial<TwinChoice>) => { setTwins((c) => ({ ...c, [id]: { ...choice(id), ...next } })); setPreview(false); };
  const allTwins = (on: boolean) => { const n: Record<string, TwinChoice> = {}; for (const tw of cmp?.twins ?? []) n[tw.old.id] = { ...choice(tw.old.id), redirect: on, remove: on }; setTwins(n); setPreview(false); };
  const allOnly = (act: OnlyAct) => { const n: Record<string, OnlyAct> = {}; for (const e of cmp?.onlyHere ?? []) n[e.id] = act; setOnly(n); setPreview(false); };

  /* -- what will happen -- */
  const plan = useMemo(() => {
    if (cmp === null || oldStore === undefined) return null;
    const pairs = (cmp.twins).filter((tw) => choice(tw.old.id).redirect).map((tw) => ({ from: tw.old.id, to: tw.kept.id }));
    const removeIds = new Set<string>([
      ...cmp.twins.filter((tw) => choice(tw.old.id).remove).map((tw) => tw.old.id.toLowerCase()),
      ...cmp.onlyHere.filter((e) => only[e.id]?.act === 'remove').map((e) => e.id.toLowerCase())
    ]);
    const takes: { twin: Twin; go: readonly string[]; stay: readonly string[]; redirect: boolean }[] = [];
    for (const tw of cmp.twins) {
      const c = choice(tw.old.id);
      const outward = publicRow(rowOf(tw.keptIn)) && !publicRow(oldRow);
      const { go, stay } = mayTakeOver(tw.old, [...c.take], outward);
      if (go.length > 0 || c.redirect) takes.push({ twin: tw, go, stay, redirect: c.redirect });
    }
    const redirect = redirectPlan(loadedStores().map(asCollection), pairs, removeIds).filter((r) => !takes.some((x) => x.twin.kept.id === r.entry.id));
    const moves = cmp.onlyHere.flatMap((e) => { const a = only[e.id]; return a?.act === 'move' ? [{ id: e.id, to: a.to }] : []; });
    return { pairs, removeIds, takes, redirect, moves, fields: takes.reduce((n, x) => n + x.go.length, 0) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmp, twins, only, oldStore, tick]);

  const anything = plan !== null && (plan.fields > 0 || plan.redirect.length > 0 || plan.removeIds.size > 0 || plan.moves.length > 0 || plan.takes.length > 0);
  const missingLinks = plan === null || allOpen ? 0 : shown.filter((r) => storeHere(r.libraryId) === undefined).length;

  const run = async () => {
    if (plan === null || oldStore === undefined || oldRow === undefined) return;
    const homeStore = storeHere(home) ?? (home === '' ? undefined : storeOf(me.ring, rowOf(home)!));
    if (homeStore === undefined) return;
    setBusy(t('circles.tidy.working'));
    try {
      await homeStore.ready();
      /* 1. the undo copy first: everything as it is now */
      const part: UndoPart = { saved: [], removed: [], moved: [] };
      for (const x of plan.takes) { const k = storeHere(x.twin.keptIn)?.get(x.twin.kept.id); if (k !== undefined) part.saved.push(wasOf(k)); }
      for (const r of plan.redirect) { const e = storeHere(r.libraryId)?.get(r.entry.id); if (e !== undefined) part.saved.push(wasOf(e)); }
      const forgetting = publicRow(oldRow);
      for (const id of plan.removeIds) { const e = oldStore.all().find((x) => x.id.toLowerCase() === id); if (e !== undefined) part.removed.push({ ...wasOf(e), forgotten: forgetting }); }
      for (const m of plan.moves) part.moved.push({ id: m.id, from: oldStore.libraryId, to: m.to });
      const tidyId = newId();
      const items = [...part.saved.map((w) => ({ s: w })), ...part.removed.map((w) => ({ r: w })), ...part.moved.map((m) => ({ m }))];
      for (let at = 0, n = 0; at < Math.max(1, items.length); at += CHUNK, n += 1) {
        const slice = items.slice(at, at + CHUNK);
        await homeStore.save({ kind: IMPORTLOG_KIND, data: { at: new Date().toISOString(), importId: tidyId, changes: [], undo: {
          tidy: oldRow.name, tidyId, piece: n,
          saved: slice.flatMap((x) => ('s' in x ? [x.s] : [])), removed: slice.flatMap((x) => ('r' in x ? [x.r] : [])), moved: slice.flatMap((x) => ('m' in x ? [x.m] : []))
        } } });
      }
      /* 2. take over and learn the old names */
      for (const x of plan.takes) {
        const kept = storeHere(x.twin.keptIn);
        const now = kept?.get(x.twin.kept.id);
        if (kept === undefined || now === undefined) continue;
        let fields: EntryData = {};
        for (const f of x.go) fields[f] = x.twin.old.data[f];
        const copied = await oldStore.copyFilesTo(x.twin.old.kind, fields, kept);
        fields = copied.data;
        const data = keptAfter({ old: { ...x.twin.old, data: { ...x.twin.old.data, ...fields } }, kept: now }, x.go, plan.pairs, x.redirect);
        await kept.save({ id: now.id, kind: now.kind, ...(now.key === undefined ? {} : { key: now.key }), data });
      }
      /* 3. links go to the kept twins */
      const byStore = new Map<string, typeof plan.redirect>();
      for (const r of plan.redirect) byStore.set(r.libraryId, [...(byStore.get(r.libraryId) ?? []), r]);
      let failed = 0;
      for (const [libraryId, list] of byStore) {
        const s = storeHere(libraryId);
        if (s === undefined) { failed += list.length; continue; }
        try { await s.saveAll(list.map((r) => ({ id: r.entry.id, kind: r.entry.kind, ...(r.entry.key === undefined ? {} : { key: r.entry.key }), data: r.data }))); } catch { failed += list.length; }
      }
      /* 4. moves */
      for (const m of plan.moves) {
        const target = storeHere(m.to) ?? storeOf(me.ring, rowOf(m.to)!);
        await target.ready();
        try { await oldStore.moveTo(m.id, target); } catch { failed += 1; }
      }
      /* 5. removal: from a collection others read at once and completely */
      const gone = [...plan.removeIds].map((id) => oldStore.all().find((e) => e.id.toLowerCase() === id)?.id).filter((x): x is string => x !== undefined);
      if (gone.length > 0) {
        if (forgetting) for (let at = 0; at < gone.length; at += 200) await oldStore.forget(gone.slice(at, at + 200));
        else await oldStore.removeMany(gone);
      }
      toast(failed > 0 ? t('circles.tidy.doneWithFailed', { count: failed }) : t('circles.tidy.done'));
      await compare();
    } catch (e) { sayError(e); } finally { setBusy(''); setTick((n) => n + 1); }
  };

  const undo = async () => {
    const logs = loadedStores().flatMap((s) => s.all().filter((e) => e.kind === IMPORTLOG_KIND && typeof (e.data.undo as { tidyId?: unknown } | undefined)?.tidyId === 'string' && str(e.data, 'undoneAt') === '').map((e) => ({ s, e })));
    if (logs.length === 0) { toast(t('circles.tidy.nothingToUndo')); return; }
    const newest = logs.reduce((a, b) => (str(a.e.data, 'at') >= str(b.e.data, 'at') ? a : b));
    const tidyId = (newest.e.data.undo as { tidyId: string }).tidyId;
    const pieces = logs.filter((l) => (l.e.data.undo as { tidyId: string }).tidyId === tidyId);
    const parts = pieces.map((l) => l.e.data.undo as unknown as UndoPart);
    setBusy(t('circles.tidy.undoing'));
    try {
      if (rows === null) await load();
      for (const w of parts.flatMap((p) => p.saved)) {
        const s = storeHere(w.libraryId);
        if (s !== undefined) await s.save({ id: w.id, kind: w.kind, ...(w.key === undefined ? {} : { key: w.key }), data: w.data });
      }
      for (const w of parts.flatMap((p) => p.removed)) {
        const s = storeHere(w.libraryId);
        const into = s ?? newest.s;
        await into.save({ id: w.id, kind: w.kind, ...(w.key === undefined ? {} : { key: w.key }), data: w.data, ...(s !== undefined && w.forgotten !== true && w.version !== undefined ? { restoreVersion: w.version + 1 } : {}) });
      }
      for (const m of parts.flatMap((p) => p.moved)) {
        const at = storeHere(m.to);
        const back = storeHere(m.from);
        if (at !== undefined && back !== undefined && at.get(m.id)?.libraryId === at.libraryId) await at.moveTo(m.id, back);
      }
      for (const l of pieces) await l.s.save({ id: l.e.id, kind: IMPORTLOG_KIND, data: { ...l.e.data, undoneAt: new Date().toISOString() } });
      toast(t('circles.tidy.undone', { name: String((newest.e.data.undo as { tidy: string }).tidy) }));
      if (cmp !== null) await compare();
    } catch (e) { sayError(e); } finally { setBusy(''); setTick((n) => n + 1); }
  };

  /* -- the end: the empty collection, and its area -- */
  const emptyNow = oldStore !== undefined && emptyButBookkeeping(oldStore.all(), oldStore.heavyIds().length);
  const deleteOld = async () => {
    if (oldRow === undefined) return;
    setBusy(t('circles.tidy.working'));
    try {
      await deleteLibrary(oldRow.libraryId);
      const a = areas.find((x) => x.areaId === oldRow.areaId);
      if (a !== undefined && a.personal !== true) {
        const p = await loadAreaDeletion(oldRow.areaId).catch(() => null);
        if (p !== null && p.mayDelete && p.needsLetGo !== true && p.needsLetGoLinks !== true && areaHoldsNothing(p.counts)) setAreaPlan(p);
      }
      toast(t('circles.tidy.collectionGone', { name: oldRow.name }));
      setCmp(null); setOldId(''); setSure(false);
      await load();
    } catch (e) { sayError(e); } finally { setBusy(''); }
  };
  const deleteOldArea = async () => {
    if (areaPlan === null) return;
    setBusy(t('circles.tidy.working'));
    try { await deleteArea(areaPlan.areaId, typed); toast(t('circles.tidy.areaGone', { name: areaPlan.name })); setAreaPlan(null); setTyped(''); } catch (e) { sayError(e); } finally { setBusy(''); }
  };

  const label = (kind: string, field: string): string => { const f = kindOf(kind)?.fields.find((x) => x.key === field); return f === undefined ? field : t(f.label); };
  const titleOf = (libraryId: string, e: { id: string; kind: string; data: EntryData }): string => storeHere(libraryId)?.title(e) ?? (str(e.data, 'title') || e.id);
  const whyWords = (tw: Twin): string => tw.why === 'day' ? t('circles.tidy.why.day', { value: tw.value }) : tw.why === 'start' ? t('circles.tidy.why.start', { value: tw.value }) : t('circles.tidy.why.isbn', { value: tw.value });

  return (
    <details className="wk-fold lib-tidy" data-tidy="" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && rows === null) void load(); }}>
      <summary>{t('circles.tidy.title')}</summary>
      <p className="wk-note">{t('circles.tidy.lede')}</p>
      {rows === null ? <p className="wk-note">{t('circles.tidy.loading')}</p> : (
        <>
          <div className="wk-table-wrap">
            <table className="wk-table" data-tidy-table={shown.length}>
              <thead><tr>
                <th scope="col">{t('circles.tidy.col.name')}</th><th scope="col">{t('circles.tidy.col.area')}</th><th scope="col">{t('circles.tidy.col.readers')}</th>
                <th scope="col">{t('circles.tidy.col.count')}</th><th scope="col">{t('circles.tidy.col.changed')}</th><th scope="col">{t('circles.tidy.col.linksIn')}</th><th scope="col"><span className="ui-sr">{t('circles.tidy.col.act')}</span></th>
              </tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.libraryId} data-tidy-row={r.libraryId}>
                    <td>{r.name}</td><td>{areaName(r.areaId)}</td><td>{audienceWords(r)}</td><td>{r.entries}</td><td>{day(r.updatedAt)}</td>
                    <td>{linksIn.has(r.libraryId) ? linksIn.get(r.libraryId) : '—'}</td>
                    <td>{r.writes && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy !== ''} aria-pressed={oldId === r.libraryId} onClick={() => { setOldId(r.libraryId); setWithId(''); setCmp(null); setAreaPlan(null); }}>{t('circles.tidy.compare')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!allOpen && <p className="wk-note">{t('circles.tidy.linksNotCounted')} <button type="button" className="wk-btn wk-btn-quiet" disabled={busy !== ''} onClick={() => void openAll()}>{t('circles.tidy.openAll')}</button></p>}
        </>
      )}

      {oldRow !== undefined && (
        <section className="lib-circle-preview" data-tidy-old={oldRow.libraryId}>
          <h3 className="wk-h3">{t('circles.tidy.compareHead', { name: oldRow.name })}</h3>
          <label className="wk-field"><span className="wk-label">{t('circles.tidy.with')}</span>
            <select className="wk-input" value={withId} onChange={(e) => { setWithId(e.target.value); setCmp(null); }} data-tidy-with="">
              <option value="">{t('circles.tidy.choose')}</option>
              <option value={ALL}>{t('circles.tidy.allOthers')}</option>
              {shown.filter((r) => r.libraryId !== oldId).map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}
            </select></label>
          <button type="button" className="wk-btn" disabled={withId === '' || busy !== ''} onClick={() => void compare()} data-tidy-compare="">{t('circles.tidy.compareRun')}</button>
        </section>
      )}

      {cmp !== null && oldRow !== undefined && (
        <section className="lib-circle-preview" data-tidy-result={`${cmp.twins.length}/${cmp.onlyHere.length}`}>
          <p>{t('circles.tidy.summary', { twins: cmp.twins.length, only: cmp.onlyHere.length, bookkeeping: cmp.bookkeeping })}</p>
          {cmp.twins.length > 0 && (
            <>
              <h4 className="wk-h4">{t('circles.tidy.twinsHead')}</h4>
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => allTwins(true)} data-tidy-all-twins="">{t('circles.tidy.allTwins')}</button>
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => allTwins(false)}>{t('circles.tidy.noTwins')}</button>
              </div>
              <ul className="wk-list">
                {cmp.twins.map((tw) => {
                  const c = choice(tw.old.id);
                  return (
                    <li key={tw.old.id} data-tidy-twin={tw.old.id}>
                      <p>{t('circles.tidy.twinLine', { old: titleOf(oldRow.libraryId, tw.old), kept: titleOf(tw.keptIn, tw.kept), where: rowOf(tw.keptIn)?.name ?? '' })} · {whyWords(tw)}</p>
                      {tw.only.length > 0 && (
                        <fieldset className="lib-tidy-fields"><legend>{t('circles.tidy.onlyOld')}</legend>
                          {tw.only.map((f) => (
                            <label key={f} className="wk-check"><input type="checkbox" checked={c.take.has(f)} onChange={(e) => { const n = new Set(c.take); if (e.target.checked) n.add(f); else n.delete(f); setChoice(tw.old.id, { take: n }); }} data-tidy-take={`${tw.old.id}:${f}`} />{' '}{t('circles.tidy.takeOver', { field: label(tw.old.kind, f) })}</label>
                          ))}
                        </fieldset>
                      )}
                      <label className="wk-check"><input type="checkbox" checked={c.redirect} onChange={(e) => setChoice(tw.old.id, { redirect: e.target.checked })} data-tidy-redirect={tw.old.id} />{' '}{t('circles.tidy.redirect')}</label>
                      <label className="wk-check"><input type="checkbox" checked={c.remove} onChange={(e) => setChoice(tw.old.id, { remove: e.target.checked })} data-tidy-remove={tw.old.id} />{' '}{t('circles.tidy.removeOld')}</label>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {cmp.onlyHere.length > 0 && (
            <>
              <h4 className="wk-h4">{t('circles.tidy.onlyHead')}</h4>
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => allOnly({ act: 'keep' })}>{t('circles.tidy.allKeep')}</button>
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => allOnly({ act: 'remove' })}>{t('circles.tidy.allRemove')}</button>
                {moveTargets.length > 0 && (
                  <select className="wk-input" value="" onChange={(e) => { if (e.target.value !== '') allOnly({ act: 'move', to: e.target.value }); }} aria-label={t('circles.tidy.allMove')}>
                    <option value="">{t('circles.tidy.allMove')}</option>
                    {moveTargets.map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}
                  </select>
                )}
              </div>
              <ul className="wk-list">
                {cmp.onlyHere.map((e) => {
                  const a = only[e.id] ?? { act: 'keep' as const };
                  const value = a.act === 'move' ? `move:${a.to}` : a.act;
                  return (
                    <li key={e.id} data-tidy-only={e.id}>
                      <label className="wk-field"><span className="wk-label">{titleOf(oldRow.libraryId, e)}</span>
                        <select className="wk-input" value={value} onChange={(ev) => { const v = ev.target.value; setOnly((o) => ({ ...o, [e.id]: v.startsWith('move:') ? { act: 'move', to: v.slice(5) } : v === 'remove' ? { act: 'remove' } : { act: 'keep' } })); setPreview(false); }} data-tidy-only-act={e.id}>
                          <option value="keep">{t('circles.tidy.keep')}</option>
                          <option value="remove">{t('circles.tidy.remove')}</option>
                          {moveTargets.map((r) => <option key={r.libraryId} value={`move:${r.libraryId}`}>{t('circles.tidy.moveTo', { name: r.name })}</option>)}
                        </select></label>
                    </li>
                  );
                })}
              </ul>
              {publicRow(oldRow) ? null : <p className="wk-note">{t('circles.tidy.moveNotOutwards')}</p>}
            </>
          )}

          {anything && plan !== null && (
            <>
              <label className="wk-field"><span className="wk-label">{t('circles.tidy.home')}</span>
                <select className="wk-input" value={home} onChange={(e) => setHome(e.target.value)} data-tidy-home="">
                  <option value="">{t('circles.tidy.choose')}</option>
                  {homes.map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}
                </select></label>
              {homes.length === 0 && <p className="wk-warn">{t('circles.tidy.noHome')}</p>}
              <button type="button" className="wk-btn wk-btn-quiet" disabled={busy !== ''} onClick={() => setPreview(true)} data-tidy-preview="">{t('circles.tidy.preview')}</button>
              {preview && (
                <div className="wk-note" role="status" data-tidy-plan="">
                  <ul className="wk-list">
                    {plan.fields > 0 && <li>{t('circles.tidy.plan.take', { count: plan.fields, entries: plan.takes.filter((x) => x.go.length > 0).length })}</li>}
                    {plan.takes.some((x) => x.stay.length > 0) && <li>{t('circles.tidy.plan.stay', { list: plan.takes.flatMap((x) => x.stay.map((f) => label(x.twin.old.kind, f))).join(', ') })}</li>}
                    {plan.pairs.length > 0 && <li>{t('circles.tidy.plan.redirect', { count: plan.redirect.length, twins: plan.pairs.length })}</li>}
                    {plan.moves.length > 0 && <li>{t('circles.tidy.plan.move', { count: plan.moves.length })}</li>}
                    {plan.removeIds.size > 0 && <li className={publicRow(oldRow) ? 'wk-warn' : undefined}>{publicRow(oldRow) ? t('circles.tidy.plan.forget', { count: plan.removeIds.size, name: oldRow.name }) : t('circles.tidy.plan.remove', { count: plan.removeIds.size })}</li>}
                    {missingLinks > 0 && <li>{t('circles.tidy.plan.notOpen', { count: missingLinks })}</li>}
                    <li>{t('circles.tidy.plan.undo')}</li>
                  </ul>
                  <button type="button" className="wk-btn" disabled={busy !== '' || home === ''} onClick={() => void run()} data-tidy-run="">{t('circles.tidy.run')}</button>
                </div>
              )}
            </>
          )}

          {emptyNow && (
            <div className="wk-note" data-tidy-empty="">
              <p>{t('circles.tidy.emptyNow', { name: oldRow.name })}</p>
              <label className="wk-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />{' '}{t('circles.tidy.deleteSure', { name: oldRow.name, count: oldStore?.all().filter((e) => BOOKKEEPING.has(e.kind)).length ?? 0 })}</label>
              {sure && <BuildsOnThis targets={{ collections: [oldRow.libraryId] }} />}
              <button type="button" className="wk-btn wk-btn-danger" disabled={!sure || busy !== ''} onClick={() => void deleteOld()} data-tidy-delete="">{t('circles.tidy.deleteCollection')}</button>
            </div>
          )}
        </section>
      )}

      {areaPlan !== null && (
        <div className="wk-note" data-tidy-area={areaPlan.areaId}>
          <p>{t('circles.tidy.areaEmpty', { name: areaPlan.name })}</p>
          <label className="wk-field"><span className="wk-label">{t('circles.tidy.typeName')}</span><input className="wk-input" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          <button type="button" className="wk-btn wk-btn-danger" disabled={typed.trim() !== areaPlan.name.trim() || busy !== ''} onClick={() => void deleteOldArea()}>{t('circles.tidy.deleteArea')}</button>
        </div>
      )}

      {busy !== '' && <p className="wk-note" aria-live="polite">{busy}</p>}
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy !== ''} onClick={() => void undo()} data-tidy-undo="">{t('circles.tidy.undo')}</button>
    </details>
  );
}
