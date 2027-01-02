/**
 * 2026-12-25 — IMPORT A SET OF CIRCLES (order „Circles", package 5): one file (JSON or ZIP) for several collections in several
 * areas. Each circle is assigned to one of my areas by hand (remembered per set on this device); one preview grouped by destination;
 * a tick for every circle other people read. 2026-12-26 (order „Before the archive comes in"): the knowledge base and every file
 * come in the same run, links without a target wait for one tick, a run that breaks off goes on where it stopped, one undo takes
 * everything back. What it does: `collectionSetRun.ts`; its record and the way back: `collectionSetUndo.ts`; the files:
 * `collectionSetFiles.ts`.
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../core/i18n';
import { isMissingPart } from '../core/missingPart';
import { useKeepPage } from '../core/useKeepPage';
import { letGo, useHeld } from '../importPage/held';
import { WorkspaceError } from '../core/session';
import type { Me } from '../core/me';
import type { AreaRow } from '../areas/area';
import { loadFiles } from '../cogita/files';
import type { Source } from '../cogita/store';
import { ask, toast } from '../ui/dialogs';
import { MessageList } from '../ui/MessageList';
import { viewPath } from '../routes';
import { openSetFiles, type OpenSet } from './collectionSetFiles';
import { inwardLine, inwardNames, PART_KIND, readSet, type CollectionSet, type SetPartDoc } from './collectionSet';
import { previewSet, runSet, SetStopped, type SetReached, type PartPreview, type SetHost, type SetPreview } from './collectionSetRun';
import { lastSetImport } from './collectionSetUndo';
import { sayError } from './CircleUi';
import { createLibrary, libraryKindOf, loadLibraries, openLibraries, type LibraryKind, type OpenLibrary } from './library';
import { storeOf } from './libraryStore';
import { useMissingGate } from './MissingLinks';
import { sizeWords, spaceNeed, type LibrarySpace } from './uploadRun';

export { pinAdditions } from './additionImport';

const lower = (s: string) => s.toLowerCase();
const REMEMBER = 'recreatio.collectionSet.';
const remembered = (name: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(REMEMBER + name) ?? '{}') as Record<string, string>; } catch { return {}; } };
const ACCEPT = '.json,.zip,application/json,application/zip,audio/*,video/*,image/*,.vtt,.pdf';
const SHOWN = 12;

/** Everything a run may load on its way (the upload, the measuring, the rights, a new base). */
const RUN_PARTS = (): Promise<unknown> => Promise.all([
  import('../cogita/media/mediaStore'), import('../cogita/media/mediaFacts'), import('../scriptorium/sermons/pictures/measure'),
  import('./rights/pictures'), import('./rights/onSave'), import('../cogita/baseDefaults')
]);

/** Why something stopped, in a sentence for people: what the service said, if it is one; `raw` is for whoever looks for the fault. */
type Why = 'part' | 'net' | 'other';
const whyOf = (e: unknown): { readonly why: Why | null; readonly says: string; readonly raw: string } => {
  const raw = e instanceof Error ? e.message : String(e);
  if (isMissingPart(e)) return { why: 'part', says: '', raw };
  /* A fault of the service carries its number in the sentence. */
  if (e instanceof WorkspaceError) return typeof (e.detail as { traceId?: unknown } | null)?.traceId === 'string' ? { why: 'other', says: '', raw } : { why: null, says: raw, raw };
  return { why: e instanceof TypeError && /fetch|network|load failed/i.test(raw) ? 'net' : 'other', says: '', raw };
};
interface Stop extends ReturnType<typeof whyOf> { readonly reached: SetReached | null }

interface Planned { readonly said: SetPreview; readonly space: ReadonlyMap<string, LibrarySpace>; readonly targets: ReadonlyMap<number, string> }
interface Loaded { readonly set: CollectionSet; readonly docs: ReadonlyMap<number, unknown>; readonly open: OpenSet }

/** Every collection I read, open and in step — and the ones the circles go to. */
async function openHost(me: Me, set: CollectionSet, areaOf: (circle: string) => string, isPublic: (circle: string) => boolean): Promise<SetHost> {
  let rows: readonly OpenLibrary[] = [];
  const sources: Source[] = [];
  const read = async () => {
    rows = await openLibraries(me.ring, (await loadLibraries()).libraries);
    const wanted = new Set(set.circles.map((c) => areaOf(c.id)));
    await Promise.all(rows.map(async (row) => {
      if (sources.some((s) => lower(s.store.libraryId) === lower(row.libraryId))) return;
      const store = storeOf(me.ring, row);
      /* Where something is written the newest state is needed; what is only read may stay away. */
      if (wanted.has(row.areaId) && row.writes) await store.sync(); else await store.sync().catch(() => undefined);
      if (store.loaded && !sources.some((s) => s.store === store)) sources.push({ store, kind: libraryKindOf(row), name: row.name });
    }));
  };
  await read();
  const rowOf = (circle: string, kind: string): OpenLibrary | undefined => {
    const here = rows.filter((r) => r.areaId === areaOf(circle) && r.kind === kind && r.writes);
    const name = set.circles.find((c) => c.id === circle)?.name;
    return here.find((r) => r.name === name) ?? here[0];
  };
  const storeFor = (row: OpenLibrary | undefined) => (row === undefined ? null : sources.find((s) => lower(s.store.libraryId) === lower(row.libraryId))?.store ?? null);
  return {
    find: (circle, part) => storeFor(rowOf(circle, PART_KIND[part])),
    create: async (circle, part) => {
      const name = set.circles.find((c) => c.id === circle)?.name ?? circle;
      const id = await createLibrary(me.ring, areaOf(circle), name, PART_KIND[part] as LibraryKind);
      await read();
      const store = storeFor(rows.find((r) => lower(r.libraryId) === lower(id)));
      if (store === null) throw new WorkspaceError([name, id].join(': '));
      return store;
    },
    around: () => sources,
    isPublic,
    uploadMedium: async (lib, file, say) => (await import('../cogita/media/mediaStore')).uploadMedia(lib, file, say),
    ready: RUN_PARTS,
    accentOf: async (file) => (await import('../scriptorium/sermons/pictures/measure')).accentOfFile(file)
  };
}

export function CollectionSetImport({ me, areas }: { me: Me; areas: readonly AreaRow[] }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [errors, setErrors] = useState<readonly string[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [ticks, setTicks] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<Planned | null>(null);
  const [stage, setStage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ readonly text: string; readonly warnings: readonly string[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [stopped, setStopped] = useState<Stop | null>(null);
  const chosen = useRef<readonly File[]>([]);
  const gate = useMissingGate();
  useKeepPage(loaded !== null || busy);

  const set = loaded?.set ?? null;
  const writable = areas.filter((a) => a.myLevel === 'write' || a.myLevel === 'admin');
  const areaRow = (areaId: string | undefined) => areas.find((x) => x.areaId === areaId);
  const othersRead = (areaId: string): boolean => { const a = areaRow(areaId); return a === undefined || a.publicLevel !== 'none' || a.personal !== true; };
  const isPublic = (circle: string): boolean => (areaRow(assigned[circle])?.publicLevel ?? 'none') !== 'none';
  const ready = set !== null && set.circles.every((c) => (assigned[c.id] ?? '') !== '');
  const docOf = (from: Loaded) => (p: SetPartDoc): unknown => from.docs.get(p.index) ?? p.document;

  const load = async (files: readonly File[]): Promise<Loaded | null> => {
    const open = await openSetFiles(files);
    const r = readSet(open.doc);
    if ('errors' in r) { setErrors(r.errors); return null; }
    const docs = new Map<number, unknown>();
    for (const p of r.set.parts) {
      if (typeof p.document !== 'string') continue;
      const doc = await open.read(p.document);
      if (doc === null) { setErrors([t('collectionSet.ui.zipMissing', { path: p.document })]); return null; }
      docs.set(p.index, doc);
    }
    const inward = inwardNames(r.set, (p) => docs.get(p.index) ?? p.document);
    if (inward.length > 0) { setErrors(inward.map(inwardLine)); return null; }
    return { set: r.set, docs, open };
  };

  const choose = async (files: readonly File[], beside: boolean) => {
    if (files.length === 0) return;
    const again = beside && preview !== null;
    setErrors([]); setDone(null); setFailed(null); setStopped(null); setPreview(null); setBusy(true); setStage(t('collectionSet.files.reading'));
    try {
      if (!beside) { setLoaded(null); setTicks(new Set()); }
      const all = beside ? [...chosen.current, ...files] : files;
      const next = await load(all);
      if (next === null) return;
      chosen.current = all;
      setLoaded(next);
      const areasNow = beside ? assigned : remembered(next.set.name);
      if (!beside) setAssigned(areasNow);
      if (again) await plan(next);
    } catch (e) { setErrors([e instanceof Error ? e.message : String(e)]); } finally { setBusy(false); setStage(''); }
  };

  /* A set from the import page: opened here, read as if its file had been chosen. */
  const held = useHeld();
  const fold = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (held?.id !== 'collection-set' || busy) return;
    letGo(held);
    if (fold.current !== null) fold.current.open = true;
    void choose([new File([held.text], 'set.json', { type: 'application/json' })], false); // i18n-ignore: file name
  }, [held, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const plan = async (from: Loaded): Promise<Planned | null> => {
    setBusy(true); setDone(null); setFailed(null); setStopped(null); setStage(t('collectionSet.ui.planning'));
    try {
      localStorage.setItem(REMEMBER + from.set.name, JSON.stringify(assigned));
      const host = await openHost(me, from.set, (c) => assigned[c]!, isPublic);
      const said = await previewSet({ set: from.set, docOf: docOf(from), open: from.open }, host);
      const targets = new Map<number, string>();
      const space = new Map<string, LibrarySpace>();
      for (const x of said.parts) {
        const id = host.find(x.part.circle, x.part.part)?.libraryId;
        if (id === undefined) continue;
        targets.set(x.part.index, id);
        if (x.files.count > 0) await loadFiles(id).then((f) => { space.set(id, { total: f.total, quota: f.quota }); }, () => undefined);
      }
      const next = { said, space, targets };
      setPreview(next);
      return next;
    } catch (e) { const w = whyOf(e); if (w.why === null) sayError(e); else setStopped({ ...w, reached: null }); return null; } finally { setBusy(false); setStage(''); }
  };

  const save = async (preview: Planned | null) => {
    if (loaded === null || preview === null) return;
    try { gate.guard(preview.said); } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); return; }
    setBusy(true); setFailed(null); setStopped(null); setDone(null); setStage(t('collectionSet.ui.starting'));
    try {
      const host = await openHost(me, loaded.set, (c) => assigned[c]!, isPublic);
      const r = await runSet({ set: loaded.set, docOf: docOf(loaded), open: loaded.open }, preview.said, host, setStage);
      const left = preview.said.parts.flatMap((x) => [...x.files.missing.map((m) => t('collectionSet.files.missingLine', { path: m.path, title: m.title || '—' })), ...x.files.tooBig.map((m) => t('collectionSet.files.tooBig', { path: m.path, size: sizeWords(m.size), limit: sizeWords(m.limit) }))]);
      setDone({ text: t(r.changed ? 'collectionSet.ui.saved' : 'collectionSet.ui.nothingNew', { name: loaded.set.name }), warnings: [...r.warnings, ...left] });
      setPreview(null);
    } catch (e) {
      setStopped({ ...whyOf(e instanceof SetStopped ? e.cause : e), reached: e instanceof SetStopped ? e.reached : null });
      setPreview(null);
    } finally { setBusy(false); setStage(''); }
  };

  /* The same files again, from where it stopped; what would have to be looked at first is shown instead. */
  const goOn = async () => {
    if (loaded === null) return;
    const next = await plan(loaded);
    if (next === null) return;
    if (next.said.nothing) { setPreview(null); setDone({ text: t('collectionSet.ui.saved', { name: loaded.set.name }), warnings: [] }); return; }
    if (ticked && !next.said.failed && fitsIn(next)) await save(next);
  };

  const undo = async () => {
    setBusy(true); setFailed(null); setStopped(null); setStage(t('collectionSet.undo.reading'));
    try {
      const rows = await openLibraries(me.ring, (await loadLibraries()).libraries);
      const stores = await Promise.all(rows.filter((r) => r.writes).map(async (r) => { const s = storeOf(me.ring, r); await s.sync().catch(() => undefined); return s; }));
      const last = lastSetImport(stores.filter((s) => s.loaded));
      setStage('');
      if (last === null) { toast(t('collectionSet.ui.nothingToUndo')); return; }
      if (last.closed > 0) { setFailed(t('collectionSet.undo.closed', { count: last.closed })); return; }
      const sure = await ask({ title: t('collectionSet.undo.title', { name: last.name }), body: t('collectionSet.undo.body', { removes: last.removes, restores: last.restores }), confirm: t('collectionSet.undo.confirm'), danger: true });
      if (!sure) return;
      const all = last.later.length > 0 && await ask({ title: t('collectionSet.undo.later', { count: last.later.length }), list: last.later.slice(0, SHOWN), confirm: t('collectionSet.undo.laterToo'), cancel: t('collectionSet.undo.laterKeep'), danger: true });
      setStage(t('collectionSet.undo.running'));
      await last.run(all);
      setPreview(null);
      setDone({ text: t('collectionSet.ui.undone', { name: last.name }), warnings: last.later.length > 0 && !all ? [t('collectionSet.undo.kept', { count: last.later.length })] : [] });
    } catch (e) { sayError(e); } finally { setBusy(false); setStage(''); }
  };

  const needTicks = set === null ? [] : set.circles.filter((c) => (assigned[c.id] ?? '') !== '' && othersRead(assigned[c.id]!));
  const ticked = needTicks.every((c) => ticks.has(c.id));
  /* What goes up into one collection, against its free space. */
  const needIn = (p: Planned, x: PartPreview) => { const id = p.targets.get(x.part.index); const space = id === undefined ? undefined : p.space.get(id); return space === undefined || x.files.count === 0 ? null : spaceNeed(x.files.bytes, space); };
  const fitsIn = (p: Planned): boolean => p.said.parts.every((x) => needIn(p, x)?.fits !== false);
  const fits = preview === null || fitsIn(preview);

  return (
    <details ref={fold} className="wk-fold lib-set-import" data-collection-set="">
      <summary>{t('collectionSet.ui.title')}</summary>
      <div className="lib-fold-body">
      <p className="wk-note">{t('collectionSet.ui.lede')}</p>
      <label className="wk-field"><span className="wk-label">{t('collectionSet.ui.file')}</span>
        <input type="file" multiple accept={ACCEPT} disabled={busy} onChange={(e) => { const list = [...(e.target.files ?? [])]; void choose(list, false); }} data-collection-set-file="" /></label>
      {errors.length > 0 && <ul className="wk-warn" role="alert" data-collection-set-errors={errors.length}>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      {set !== null && loaded !== null && (
        <>
          <h3 className="wk-h3">{set.name}</h3>
          {set.circles.map((c) => (
            <label key={c.id} className="wk-field"><span className="wk-label">{t('collectionSet.ui.circleArea', { name: c.name, suggest: c.suggest === 'public' ? t('collectionSet.suggest.public') : c.suggest === 'private' ? t('collectionSet.suggest.private') : t('collectionSet.suggest.members') })}</span>
              <select className="wk-input" value={assigned[c.id] ?? ''} disabled={busy} onChange={(e) => { setAssigned({ ...assigned, [c.id]: e.target.value }); setPreview(null); }} data-collection-set-area={c.id}>
                <option value="">{t('collectionSet.ui.chooseArea')}</option>
                {writable.map((a) => <option key={a.areaId} value={a.areaId}>{a.name}</option>)}
              </select></label>
          ))}
          <p className="wk-note"><a href={viewPath('areas')}>{t('collectionSet.ui.newArea')}</a></p>
          <label className="wk-field"><span className="wk-label">{t('collectionSet.files.add')}</span>
            <input type="file" multiple accept={ACCEPT} disabled={busy} onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void choose(list, true); }} data-collection-set-more="" /></label>
          <p className="wk-note">{t('collectionSet.files.chosen', { count: loaded.open.files.length, size: sizeWords(loaded.open.files.reduce((n, f) => n + f.size, 0)) })}</p>
          <button type="button" className="wk-btn" disabled={!ready || busy} onClick={() => void plan(loaded)} data-collection-set-plan="">{t('collectionSet.ui.preview')}</button>
        </>
      )}
      {set !== null && preview !== null && (
        <div className="lib-circle-preview" data-collection-set-preview={preview.said.parts.length} data-collection-set-nothing={preview.said.nothing || undefined}>
          {set.circles.map((c) => (
            <section key={c.id}>
              <h4 className="wk-h4">{c.name} · {othersRead(assigned[c.id]!) ? t('collectionSet.ui.othersRead') : t('collectionSet.ui.onlyMe')}</h4>
              {preview.said.parts.filter((x) => x.part.circle === c.id).map((x) => <PartView key={x.part.index} said={x} need={needIn(preview, x)} />)}
              {othersRead(assigned[c.id]!) && (
                <label className="wk-check"><input type="checkbox" checked={ticks.has(c.id)} onChange={(e) => setTicks((s) => { const n = new Set(s); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n; })} data-collection-set-tick={c.id} />{' '}{t('collectionSet.ui.tick', { name: c.name })}</label>
              )}
            </section>
          ))}
          {preview.said.nobody.length > 0 && (
            <details className="wk-fold" data-collection-set-nobody={preview.said.nobody.length}>
              <summary>{t('collectionSet.files.nobody', { count: preview.said.nobody.length })}</summary>
              <ul className="wk-list">{preview.said.nobody.map((p) => <li key={p}><code>{p}</code></li>)}</ul>
            </details>
          )}
          {gate.options(preview.said)}
          <button type="button" className="wk-btn" disabled={busy || !ticked || !fits || preview.said.failed || preview.said.nothing} onClick={() => void save(preview)} data-collection-set-save="">{preview.said.nothing ? t('collectionSet.ui.nothingToSave') : t('collectionSet.ui.save')}</button>
        </div>
      )}
      <p className={stage === '' ? undefined : 'wk-note'} role="status" aria-live="polite" data-collection-set-stage="">{stage}</p>
      {failed !== null && <p className="wk-error" role="alert" data-collection-set-failed="">{failed}</p>}
      {stopped !== null && !busy && <StoppedView stop={stopped} onGoOn={() => void goOn()} />}
      {done !== null && <div role="status" data-collection-set-done=""><p className="wk-done">{done.text}</p>{done.warnings.length > 0 && <MessageList className="wk-json-warn" lines={done.warnings} />}</div>}
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void undo()} data-collection-set-undo="">{t('collectionSet.ui.undo')}</button>
      </div>
    </details>
  );
}

/** A run that broke off: what is saved, what is not, why, and one button that goes on. */
function StoppedView({ stop, onGoOn }: { stop: Stop; onGoOn: () => void }) {
  const t = useT();
  const { reached } = stop;
  const list = (names: readonly string[]) => names.join(', ');
  const none = reached === null || (reached.saved.length === 0 && reached.half === null);
  return (
    <div className="wk-warn" role="alert" data-collection-set-failed={stop.why ?? 'said'}>
      <p><strong>{t(none ? 'collectionSet.stop.nothing' : 'collectionSet.stop.partly')}</strong> {stop.why === null ? stop.says : t(`collectionSet.stop.why.${stop.why}`)}</p>
      {!none && (
        <ul className="wk-list">
          {reached.saved.length > 0 && <li>{t('collectionSet.stop.saved', { list: list(reached.saved) })}</li>}
          {reached.half !== null && <li>{t('collectionSet.stop.half', { name: reached.half })}</li>}
          {reached.left.length > 0 && <li>{t('collectionSet.stop.left', { list: list(reached.left) })}</li>}
        </ul>
      )}
      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={onGoOn} data-collection-set-on="">{t('collectionSet.stop.goOn')}</button>
        {stop.why === 'part' && <button type="button" className="wk-btn wk-btn-line" onClick={() => window.location.reload()} data-collection-set-reload="">{t('collectionSet.stop.reload')}</button>}
      </div>
      {stop.raw !== stop.says && <details className="wk-fold"><summary>{t('collectionSet.stop.technical')}</summary><p className="lib-fold-body"><code>{stop.raw}</code></p></details>}
    </div>
  );
}

/** One part of one circle: what it writes, its files, what is missing. */
function PartView({ said, need }: { said: PartPreview; need: { readonly text: string; readonly fits: boolean } | null }) {
  const t = useT();
  const { files } = said;
  return (
    <div data-collection-set-part={`${said.part.circle}:${said.part.part}`}>
      <p className="wk-label">{t(`collectionSet.part.${said.part.part}`)}</p>
      {said.error !== undefined && <p className="wk-warn" role="alert">{said.error}</p>}
      <ul className="wk-list">
        {said.created && <li>{t('collectionSet.ui.willCreate')}</li>}
        {said.nothing && !said.created && <li>{t('collectionSet.ui.nothingHere')}</li>}
        {said.lines.slice(0, SHOWN).map((l, i) => <li key={i}>{l}</li>)}
        {said.lines.length > SHOWN && <li>{t('collectionSet.ui.more', { count: said.lines.length - SHOWN })}</li>}
        {files.count > 0 && <li data-collection-set-files={files.count}>{t('collectionSet.files.goUp', { count: files.count, size: sizeWords(files.bytes) })}</li>}
        {files.kept > 0 && <li>{t('collectionSet.files.kept', { count: files.kept })}</li>}
      </ul>
      {need !== null && <p className={need.fits ? 'wk-note' : 'wk-warn'}>{need.text}</p>}
      {files.missing.length > 0 && (
        <details className="wk-fold" data-collection-set-missing={files.missing.length}>
          <summary>{t('collectionSet.files.missing', { count: files.missing.length })}</summary>
          <div className="lib-fold-body">
            <p>{t('collectionSet.files.missingSays')}</p>
            <ul className="wk-list">{files.missing.map((m, i) => <li key={i}><code>{m.path}</code> · {m.title || '—'}</li>)}</ul>
          </div>
        </details>
      )}
      {files.tooBig.length > 0 && <ul className="wk-warn">{files.tooBig.map((m, i) => <li key={i}>{t('collectionSet.files.tooBig', { path: m.path, size: sizeWords(m.size), limit: sizeWords(m.limit) })}</li>)}</ul>}
      {said.warnings.length > 0 && <MessageList className="wk-json-warn" lines={said.warnings} />}
    </div>
  );
}
