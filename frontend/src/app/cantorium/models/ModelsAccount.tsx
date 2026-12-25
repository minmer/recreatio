/**
 * 2026-12-25 — THE MODELS PANEL'S ACCOUNT PART (documentation/CANTORIUM.md "Models and licences"): where every registry file is —
 * in this browser, on the server, in which studios of the account (`useFileStates`) —, the storage line (kept by the browser or
 * not, how much is used), and the box that stores the models in the account: "Zapisz w koncie" uploads what this browser holds,
 * straight from its cache; "Wgraj z pliku do konta" checks picked files against the registry, keeps them here and uploads them in
 * one go. Progress, a stop that the next press continues from, the room the studio lacks. No movement of its own.
 */

import { useEffect, useMemo, useState } from 'react';
import { fmtNumber, useT, type T } from '../../core/i18n';
import type { OpenStudio } from '../store/studio';
import { AccountFull, uploadFiles, whereInAccount, type ModelStudio, type UploadItem, type UploadProgress, type UploadResult } from './account';
import { forgetPlaces } from './fetching';
import { cachedBlob, installFromFiles, isCached, keepStorage, ModelLoadError, onServer, storageState } from './loader';
import { REGISTRY_FILES, type RegistryFile } from './registry';
import { fileAllowedHere, type ModelSettings } from './settings';
import { modelStudios, modelStudiosNow, storeStudio, subscribeModelAccount } from './studioModels';

/** Megabytes in the app's language. */
export const mb = (bytes: number, t: T): string => fmtNumber(bytes / 1e6, { maximumFractionDigits: bytes < 1e7 ? 1 : 0 }, t.lang);

/** A size with its unit (MB below a gigabyte, GB above). */
export const sizeText = (bytes: number, t: T): string =>
  bytes >= 1e9 ? t('cantoriumModels.size.gb', { size: fmtNumber(bytes / 1e9, { maximumFractionDigits: 1 }, t.lang) }) : t('cantoriumModels.size.mb', { size: mb(bytes, t) });

export const errorText = (e: unknown, t: T): string =>
  e instanceof ModelLoadError ? t(`cantoriumModels.loader.${e.key}`) : t('cantoriumModels.loader.failed', { message: e instanceof Error ? e.message : String(e) });

/**
 * A button that picks files — or, with `folder`, a whole folder with its subfolders (`frontend/public/cantorium/models/`
 * holds one folder per model and `ort/`; a file dialog picks from one folder only).
 */
export function FilePick({ label, folder = false, disabled, onPick }: { label: string; folder?: boolean; disabled: boolean; onPick: (files: readonly File[]) => void }) {
  const dir = folder ? { webkitdirectory: '', directory: '' } : {};
  return (
    <label className={`wk-btn wk-btn-line${disabled ? ' is-off' : ''}`}>
      {label}
      <input type="file" multiple hidden disabled={disabled} {...dir} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length > 0) onPick(f); }} />
    </label>
  );
}

/* -- Where the files are ------------------------------------------------------------------------------------------------------- */

export interface FileState {
  readonly cached: boolean;
  /** On the app's own origin (looked at only when not cached). */
  readonly origin: boolean;
  /** The studios that hold a copy. */
  readonly studios: readonly ModelStudio[];
}

export type FileStates = ReadonlyMap<string, FileState>;

/** Every registry file's place, looked up again whenever `stamp` changes or the account's studios do. */
export function useFileStates(stamp: number): { readonly states: FileStates | null; readonly studios: readonly ModelStudio[] } {
  const [studios, setStudios] = useState<readonly ModelStudio[]>(modelStudiosNow);
  const [states, setStates] = useState<FileStates | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => subscribeModelAccount(() => { setStudios(modelStudiosNow()); setRound((n) => n + 1); }), []);
  useEffect(() => {
    let live = true;
    void (async () => {
      const all = await modelStudios().catch(() => [] as readonly ModelStudio[]);
      const where = whereInAccount(all);
      const out = new Map<string, FileState>();
      await Promise.all(REGISTRY_FILES.map(async (f) => {
        const cached = await isCached(f).catch(() => false);
        out.set(f.sha256, { cached, origin: cached ? false : await onServer(f), studios: where.get(f.sha256) ?? [] });
      }));
      if (live) { setStudios(all); setStates(out); }
    })();
    return () => { live = false; };
  }, [stamp, round]);
  return { states, studios };
}

/** The studio a page shows, as the account's model studio (the same object when the account lists it). */
export function useTargetStudio(studio: OpenStudio | undefined): ModelStudio | null {
  const [, setRound] = useState(0);
  useEffect(() => subscribeModelAccount(() => setRound((n) => n + 1)), []);
  const listed = studio === undefined ? undefined : modelStudiosNow().find((s) => s.libraryId === studio.library.libraryId);
  return useMemo(
    () => (studio === undefined ? null : listed ?? storeStudio(studio.store, { libraryId: studio.library.libraryId, name: studio.library.name, writes: studio.library.writes })),
    [studio, listed]
  );
}

/** The names of the studios that hold EVERY one of these files. */
export function holders(files: readonly RegistryFile[], states: FileStates | null): readonly ModelStudio[] {
  if (states === null || files.length === 0) return [];
  const first = states.get(files[0]!.sha256)?.studios ?? [];
  return first.filter((s) => files.every((f) => states.get(f.sha256)?.studios.includes(s) === true));
}

/** Every copy of these files out of the studios where the person may write; how many entries went. */
export async function removeFromAccount(files: readonly RegistryFile[], states: FileStates | null): Promise<number> {
  const studios = new Set<ModelStudio>();
  for (const f of files) for (const s of states?.get(f.sha256)?.studios ?? []) if (s.writes) studios.add(s);
  const shas = new Set(files.map((f) => f.sha256));
  let n = 0;
  for (const s of studios) n += await s.remove(shas);
  forgetPlaces();
  return n;
}

/* -- The storage line ---------------------------------------------------------------------------------------------------------- */

export function StorageLine({ stamp }: { stamp: number }) {
  const t = useT();
  const [state, setState] = useState<Awaited<ReturnType<typeof storageState>> | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let live = true;
    void storageState().then((s) => { if (live) setState(s); });
    return () => { live = false; };
  }, [stamp, asked]);
  if (state === null) return null;
  return (
    <div data-cantorium-storage={state.persisted === true ? 'kept' : state.persisted === false ? 'not-kept' : 'unknown'}>
      <p>
        {t(state.persisted === true ? 'cantoriumModels.storage.kept' : state.persisted === false ? 'cantoriumModels.storage.notKept' : 'cantoriumModels.storage.unknown')}
        {state.usage !== null && state.quota !== null && <> {t('cantoriumModels.storage.used', { used: sizeText(state.usage, t), quota: sizeText(state.quota, t) })}</>}
      </p>
      {state.persisted === false && (
        <p className="wk-actions">
          <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void keepStorage().then(() => setAsked((n) => n + 1))}>{t('cantoriumModels.storage.keep')}</button>
        </p>
      )}
    </div>
  );
}

/* -- Storing in the account ----------------------------------------------------------------------------------------------------- */

function uploadError(e: unknown, t: T): string {
  if (e instanceof AccountFull) {
    if (e.needed > 0) {
      return t('cantoriumModels.account.full', {
        needed: sizeText(e.needed, t), free: sizeText(Math.max(0, e.quota - e.used), t), used: sizeText(e.used, t),
        quota: sizeText(e.quota, t), min: sizeText(e.used + e.needed, t)
      });
    }
    return t('cantoriumModels.account.fullService', { used: sizeText(e.used, t), quota: sizeText(e.quota, t) });
  }
  if (e instanceof DOMException && e.name === 'AbortError') return t('cantoriumModels.account.stopped');
  return errorText(e, t);
}

export function AccountBox({ target, states, settings, phone, onChanged }: {
  target: ModelStudio | null; states: FileStates | null; settings: ModelSettings; phone: boolean; onChanged: () => void;
}) {
  const t = useT();
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [abort, setAbort] = useState<AbortController | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [result, setResult] = useState<(UploadResult & { readonly installed?: number; readonly unmatched?: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = abort !== null || checking !== null;

  if (target === null) return null;
  const rules = { settings, phone };
  const halfway = REGISTRY_FILES.filter((f) => target.halfway(f.sha256));

  const upload = async (items: readonly UploadItem[], before?: { installed: number; unmatched: number }): Promise<void> => {
    const stop = new AbortController();
    setAbort(stop); setError(null); setProgress(null);
    try {
      const r = await uploadFiles(target, items, rules, setProgress, stop.signal);
      setResult({ ...r, ...(before ?? {}) });
    } catch (e) {
      setError(uploadError(e, t));
      if (before !== undefined) setResult({ uploaded: [], already: [], unreadable: [], ...before });
    } finally {
      setAbort(null); setProgress(null); onChanged();
    }
  };

  const fromBrowser = (): void => {
    setResult(null);
    const items = REGISTRY_FILES.filter((f) => states?.get(f.sha256)?.cached === true && fileAllowedHere(f, settings, phone))
      .map((file) => ({ file, blob: () => cachedBlob(file) }));
    if (items.length === 0) { setError(t('cantoriumModels.account.nothing')); return; }
    void upload(items);
  };

  const fromFiles = async (picked: readonly File[]): Promise<void> => {
    setResult(null); setError(null);
    let installed;
    try {
      installed = await installFromFiles(picked, (p) => setChecking(p.file));
    } catch (e) {
      setError(errorText(e, t));
      return;
    } finally {
      setChecking(null);
    }
    const items = installed.installed.map((i) => ({ file: i.file, blob: async () => (await cachedBlob(i.file)) ?? i.source ?? null }));
    await upload(items, { installed: installed.installed.length, unmatched: installed.unmatched });
  };

  return (
    <section className="wk-box" data-cantorium-account={target.libraryId}>
      <h3>{t('cantoriumModels.account.title')}</h3>
      <p>{t('cantoriumModels.account.lede', { studio: target.name || t('cantoriumModels.account.unnamed') })}</p>
      {!target.writes && <p className="wk-note">{t('cantoriumModels.account.readOnly')}</p>}
      <p className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || !target.writes} onClick={fromBrowser} data-cantorium-save-account="">
          {t('cantoriumModels.account.save')}
        </button>
        <FilePick label={t('cantoriumModels.account.fromFile')} disabled={busy || !target.writes} onPick={(f) => void fromFiles(f)} />
        <FilePick folder label={t('cantoriumModels.account.fromFolder')} disabled={busy || !target.writes} onPick={(f) => void fromFiles(f)} />
        {abort !== null && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => abort.abort()}>{t('cantoriumModels.account.stop')}</button>}
      </p>
      <p><small>{t('cantoriumModels.account.saveNote')} {t('cantoriumModels.account.fromFileNote')}</small></p>
      {halfway.length > 0 && abort === null && <p className="wk-note">{t('cantoriumModels.account.halfway', { count: halfway.length })}</p>}
      {checking !== null && <p role="status">{t('cantoriumModels.install.working', { file: checking })}</p>}
      {progress !== null && (
        <p role="status">
          <progress className="wk-progress" value={progress.allDone} max={Math.max(1, progress.allTotal)} aria-label={t('cantoriumModels.account.progressBar')} />
          <span>{t('cantoriumModels.account.progress', { file: progress.file, done: mb(progress.done, t), total: mb(progress.total, t), allDone: mb(progress.allDone, t), allTotal: mb(progress.allTotal, t) })}</span>
        </p>
      )}
      {result !== null && (
        <p role="status" className="wk-note">
          {result.installed !== undefined && <>{t('cantoriumModels.install.done', { count: result.installed })} </>}
          {result.unmatched !== undefined && result.unmatched > 0 && <>{t('cantoriumModels.install.unmatched', { count: result.unmatched })} </>}
          {t('cantoriumModels.account.uploaded', { count: result.uploaded.length })}
          {result.already.length > 0 && <> {t('cantoriumModels.account.already', { count: result.already.length })}</>}
          {result.unreadable.length > 0 && <> {t('cantoriumModels.account.unreadable', { count: result.unreadable.length })}</>}
        </p>
      )}
      {error !== null && <p className="wk-error" role="alert">{error}</p>}
    </section>
  );
}
