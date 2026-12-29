/**
 * 2026-12-25 — THE CANTORIUM'S "O PROGRAMIE / LICENCJE" PANEL AND MODEL MANAGER (order "Hard constraints"; the account copies:
 * documentation/CANTORIUM.md "Models and licences"): every model of the registry with what it does, who made it, its licence
 * (weights and code), the NC mark and the credit line its licence asks for; for every model and for ONNX Runtime (per build)
 * whether it is in this browser, in the account (and in which studio), its size, a phone's limits; loading onto this device,
 * removal from the browser and from the account, a test on this device (which backend, how many threads); the storage line, the
 * box that stores the models in the account (`ModelsAccount.tsx`), "install from file" (checked by SHA-256; model files, `ort/`, the
 * archives and the onnxruntime-web package), the one switch that turns every non-commercial model off, the preferred backend, the
 * third-party code and the published algorithms the Cantorium implements. Lazy (default export). No movement of its own.
 */

import { useEffect, useState } from 'react';
import { useT, type T } from '../../core/i18n';
import { Segment } from '../../ui/Segment';
import { Switch } from '../../ui/Switch';
import type { OpenStudio } from '../store/studio';
import { ensureLocal, ensureRuntime, isPhone } from './fetching';
import { installFromFiles, removeCached, removeModel, type Progress } from './loader';
import { AccountBox, errorText, FilePick, holders, mb, removeFromAccount, sizeText, StorageLine, useFileStates, useTargetStudio, type FileStates } from './ModelsAccount';
import { prepareModel } from './ortClient';
import type { BackendInfo } from './ortProtocol';
import {
  CODE, MODELS, ORT_VERSION, RUNTIME_PACKAGE, filesOfOwner, modelById, modelBytes, type Fallback, type ModelEntry, type ModelId, type OrtBuild, type RegistryFile
} from './registry';
import { buildsHere, isAllowed, offeredHere, readSettings, subscribeSettings, writeSettings, type Backend, type ModelSettings } from './settings';

const BUILT_IN: Readonly<Record<'pyin' | 'tier-b' | 'spectral-gating' | 'classifier', string>> = {
  pyin: 'cantoriumModels.fallback.pyin',
  'tier-b': 'cantoriumModels.fallback.tierB',
  'spectral-gating': 'cantoriumModels.fallback.spectralGating',
  classifier: 'cantoriumModels.fallback.classifier'
};

const fallbackName = (fb: Fallback, t: T): string => (fb in BUILT_IN ? t(BUILT_IN[fb as keyof typeof BUILT_IN]) : modelById(fb as ModelId).name);

type Where = 'checking' | 'cached' | 'server' | 'account' | 'missing' | 'runtimeMissing' | 'unavailable' | 'ncOff' | 'notOnPhone';

interface Place {
  readonly where: Where;
  /** Bytes still to load with the runtime (0 when everything is in this browser). */
  readonly missing: number;
  readonly inBrowser: boolean;
  /** Studio names holding every file. */
  readonly studios: readonly string[];
  /** Runtime files that are nowhere (for the "runtime missing" note). */
  readonly runtimeLacking: readonly RegistryFile[];
}

const reachable = (f: RegistryFile, states: FileStates): boolean => {
  const s = states.get(f.sha256);
  return s !== undefined && (s.cached || s.origin || s.studios.length > 0);
};

/** Where a set of files is and what it would cost to load (pure over the looked-up states). */
function placeOf(files: readonly RegistryFile[], runtime: readonly RegistryFile[], states: FileStates | null): Place {
  if (states === null) return { where: 'checking', missing: 0, inBrowser: false, studios: [], runtimeLacking: [] };
  const cached = (f: RegistryFile) => states.get(f.sha256)?.cached === true;
  const inBrowser = files.every(cached);
  const all = [...files, ...runtime];
  const missing = all.filter((f) => !cached(f)).reduce((n, f) => n + f.bytes, 0);
  const studios = holders(files, states).map((s) => s.name);
  const runtimeLacking = runtime.filter((f) => !reachable(f, states));
  const ownReach = files.every((f) => reachable(f, states));
  let where: Where;
  if (inBrowser && runtime.every(cached)) where = 'cached';
  else if (ownReach && runtimeLacking.length > 0) where = 'runtimeMissing';
  else if (ownReach) where = all.some((f) => !cached(f) && states.get(f.sha256)?.origin !== true) ? 'account' : 'server';
  else where = 'missing';
  return { where, missing, inBrowser, studios, runtimeLacking };
}

function useSettings(): ModelSettings {
  const [s, setS] = useState<ModelSettings>(readSettings);
  useEffect(() => subscribeSettings(() => setS(readSettings())), []);
  return s;
}

/** Does this device offer a WebGPU adapter (`null` while asking)? */
function useGpu(): boolean | null {
  const [gpu, setGpu] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const nav = navigator as Navigator & { readonly gpu?: { requestAdapter(): Promise<unknown> } };
    if (nav.gpu === undefined) { setGpu(false); return; }
    nav.gpu.requestAdapter().then((a) => { if (live) setGpu(a !== null); }, () => { if (live) setGpu(false); });
    return () => { live = false; };
  }, []);
  return gpu;
}

const tagOf = (where: Where): string =>
  where === 'cached' ? 'wk-tag wk-tag-ok' : where === 'missing' || where === 'unavailable' || where === 'runtimeMissing' ? 'wk-tag wk-tag-danger' : where === 'ncOff' || where === 'notOnPhone' ? 'wk-tag wk-tag-warn' : 'wk-tag';

/** The two lines every model and runtime build shows: in this browser, in the account (which studios), the size. */
function PlaceLines({ place, bytes }: { place: Place; bytes: number }) {
  const t = useT();
  if (place.where === 'checking') return null;
  return (
    <p data-cantorium-place={`${place.inBrowser ? 'browser' : 'no-browser'} ${place.studios.length > 0 ? 'account' : 'no-account'}`}>
      {t(place.inBrowser ? 'cantoriumModels.where.browserYes' : 'cantoriumModels.where.browserNo')}
      {' · '}
      {place.studios.length > 0 ? t('cantoriumModels.where.accountYes', { studios: place.studios.join(', ') }) : t('cantoriumModels.where.accountNo')}
      {' · '}
      {sizeText(bytes, t)}
    </p>
  );
}

/** The note when a model is here (or reachable) but its runtime build is nowhere: exactly which files to pick. */
function RuntimeMissing({ build, files, own = false }: { build: OrtBuild; files: readonly RegistryFile[]; own?: boolean }) {
  const t = useT();
  return (
    <p className="wk-note" data-cantorium-runtime-missing={build}>
      {t(own ? 'cantoriumModels.runtime.pick' : 'cantoriumModels.runtime.missing', { build: t(`cantoriumModels.runtime.buildName.${build}`), files: files.map((f) => f.name).join(', '), package: RUNTIME_PACKAGE.name })}
    </p>
  );
}

function ProgressLine({ progress }: { progress: Progress }) {
  const t = useT();
  return (
    <p role="status">
      <progress className="wk-progress" value={progress.loaded} max={Math.max(1, progress.total)} aria-label={t('cantoriumModels.loader.progressBar')} />
      <span>{t('cantoriumModels.loader.progress', { file: progress.file, loaded: mb(progress.loaded, t), total: mb(progress.total, t) })}</span>
    </p>
  );
}

/** One job of a row at a time, with its progress and error. */
function useJob(onChanged: () => void) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const run = async (job: () => Promise<string | void>) => {
    setBusy(true); setError(null); setSaid(null);
    try { const words = await job(); if (typeof words === 'string') setSaid(words); } catch (e) { setError(errorText(e, t)); } finally { setBusy(false); setProgress(null); onChanged(); }
  };
  return { busy, progress, setProgress, error, said, run };
}

function RuntimeRow({ build, states, phone, onChanged }: { build: OrtBuild; states: FileStates | null; phone: boolean; onChanged: () => void }) {
  const t = useT();
  const files = filesOfOwner('runtime', build);
  const place = placeOf(files, [], states);
  const job = useJob(onChanged);
  const offered = buildsHere(phone).includes(build);
  const bytes = files.reduce((n, f) => n + f.bytes, 0);
  const where: Where = !offered ? 'notOnPhone' : place.where;
  const writable = files.some((f) => states?.get(f.sha256)?.studios.some((s) => s.writes) === true);
  return (
    <li className="wk-box" data-cantorium-runtime={build}>
      <h3>{t('cantoriumModels.runtime.title', { version: ORT_VERSION })} <small>{t(`cantoriumModels.runtime.buildName.${build}`)}</small></h3>
      <p className="wk-tags"><span className={tagOf(where)}>{t(`cantoriumModels.status.${where}`)}</span></p>
      <PlaceLines place={place} bytes={bytes} />
      {!offered && <p className="wk-note">{t('cantoriumModels.runtime.phone')}</p>}
      {offered && place.where === 'missing' && <RuntimeMissing own build={build} files={files.filter((f) => states?.get(f.sha256)?.cached !== true)} />}
      <p className="wk-actions">
        {offered && (place.where === 'server' || place.where === 'account') && (
          <button type="button" className="wk-btn" disabled={job.busy} onClick={() => void job.run(() => ensureRuntime(build, job.setProgress))}>
            {t('cantoriumModels.action.load', { size: mb(place.missing, t) })}
          </button>
        )}
        {place.inBrowser && (
          <button type="button" className="wk-btn wk-btn-quiet" disabled={job.busy} onClick={() => void job.run(() => removeCached(files))}>{t('cantoriumModels.action.remove')}</button>
        )}
        {writable && (
          <button type="button" className="wk-btn wk-btn-quiet" disabled={job.busy} onClick={() => void job.run(async () => t('cantoriumModels.account.removed', { count: await removeFromAccount(files, states) }))}>
            {t('cantoriumModels.action.removeAccount')}
          </button>
        )}
      </p>
      {job.progress !== null && <ProgressLine progress={job.progress} />}
      {job.said !== null && <p className="wk-note" role="status">{job.said}</p>}
      {job.error !== null && <p className="wk-error" role="alert">{job.error}</p>}
    </li>
  );
}

function ModelRow({ m, s, build, states, phone, onChanged }: { m: ModelEntry; s: ModelSettings; build: OrtBuild; states: FileStates | null; phone: boolean; onChanged: () => void }) {
  const t = useT();
  const job = useJob(onChanged);
  const [info, setInfo] = useState<BackendInfo | null>(null);
  const files = filesOfOwner(m.id);
  const place = placeOf(files, filesOfOwner('runtime', build), states);

  const allowed = isAllowed(m, s);
  const ncOff = m.nonCommercial && !s.allowNonCommercial;
  const offered = offeredHere(m, phone);
  const where: Where = !m.available ? 'unavailable' : ncOff ? 'ncOff' : !offered ? 'notOnPhone' : place.where;
  const usable = m.available && allowed && offered;
  const writable = files.some((f) => states?.get(f.sha256)?.studios.some((x) => x.writes) === true);

  const load = () => job.run(() => ensureLocal(m.id, build, job.setProgress, true));
  const remove = () => job.run(async () => { setInfo(null); await removeModel(m); });
  const test = () => job.run(async () => { setInfo(await prepareModel(m.id, job.setProgress, true)); });
  const unAccount = () => job.run(async () => t('cantoriumModels.account.removed', { count: await removeFromAccount(files, states) }));
  const toggle = (on: boolean) => writeSettings({ ...s, off: on ? s.off.filter((id) => id !== m.id) : [...s.off, m.id] });

  return (
    <li className="wk-box" data-cantorium-model={m.id} data-cantorium-where={where}>
      <h3>{m.name} <small>{t('cantoriumModels.panel.version', { version: m.version })}</small></h3>
      <p className="wk-tags">
        <span className="wk-tag">{t(`cantoriumModels.task.${m.task}`)}</span>
        <span className={m.nonCommercial ? 'wk-tag wk-tag-warn' : 'wk-tag wk-tag-ok'}>{t(m.nonCommercial ? 'cantoriumModels.tag.nc' : 'cantoriumModels.tag.commercial')}</span>
        <span className={tagOf(where)}>{t(`cantoriumModels.status.${where}`)}</span>
      </p>
      <p>{t(`${m.text}.about`)}</p>
      {!m.available && <p className="wk-note">{t(`${m.text}.reason`)}</p>}
      <p><small>{t('cantoriumModels.panel.licence', { weights: m.licence, code: m.codeLicence })} · {t('cantoriumModels.panel.by', { by: m.by })}</small></p>
      <p><small>{t(`${m.text}.attribution`)}</small></p>
      <p>{t('cantoriumModels.panel.fallback', { name: fallbackName(m.fallback, t) })}</p>
      <p className="wk-actions">
        <a className="wk-link-btn" href={m.homepage} target="_blank" rel="noopener noreferrer">{t('cantoriumModels.action.homepage')}</a>
        <a className="wk-link-btn" href={m.licenceUrl} target="_blank" rel="noopener noreferrer">{t('cantoriumModels.action.licence')}</a>
      </p>
      {m.available && (
        <>
          <Switch on={!s.off.includes(m.id)} onChange={toggle} label={t('cantoriumModels.panel.use')} disabled={ncOff || !offered} />
          <PlaceLines place={place} bytes={modelBytes(m)} />
          {usable && place.where !== 'checking' && place.where !== 'cached' && place.missing > 0 && (
            <p>{t('cantoriumModels.panel.firstDownload', { size: mb(place.missing, t) })}</p>
          )}
          {!offered && <p className="wk-note">{t('cantoriumModels.loader.notOnPhone')}</p>}
          {offered && place.where === 'missing' && <p className="wk-note">{t('cantoriumModels.loader.notInstalled')}</p>}
          {offered && place.where === 'runtimeMissing' && <RuntimeMissing build={build} files={place.runtimeLacking} />}
          {ncOff && <p className="wk-note">{t('cantoriumModels.loader.ncOff')}</p>}
          <p className="wk-actions">
            {usable && (place.where === 'server' || place.where === 'account') && (
              <button type="button" className="wk-btn" disabled={job.busy} onClick={() => void load()}>
                {t('cantoriumModels.action.load', { size: mb(place.missing, t) })}
              </button>
            )}
            {usable && (place.where === 'cached' || place.where === 'server' || place.where === 'account') && (
              <button type="button" className="wk-btn wk-btn-line" disabled={job.busy} onClick={() => void test()}>{t('cantoriumModels.action.test')}</button>
            )}
            {place.inBrowser && (
              <button type="button" className="wk-btn wk-btn-quiet" disabled={job.busy} onClick={() => void remove()}>{t('cantoriumModels.action.remove')}</button>
            )}
            {writable && (
              <button type="button" className="wk-btn wk-btn-quiet" disabled={job.busy} onClick={() => void unAccount()}>{t('cantoriumModels.action.removeAccount')}</button>
            )}
          </p>
          {job.progress !== null && <ProgressLine progress={job.progress} />}
          {info !== null && (
            <p className="wk-note" role="status">
              {t('cantoriumModels.panel.tested', { count: info.threads, build: t(`cantoriumModels.build.${info.build}`) })}
            </p>
          )}
          {job.said !== null && <p className="wk-note" role="status">{job.said}</p>}
          {job.error !== null && <p className="wk-error" role="alert">{job.error}</p>}
        </>
      )}
    </li>
  );
}

function InstallFromFile({ onChanged }: { onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ installed: number; runtime: number; unmatched: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = async (files: readonly File[]) => {
    setResult(null); setError(null);
    try {
      const r = await installFromFiles(files, (p) => setBusy(p.file));
      setResult({ installed: r.installed.length, runtime: r.installed.filter((i) => i.owner === 'runtime').length, unmatched: r.unmatched });
    } catch (e) { setError(errorText(e, t)); } finally { setBusy(null); onChanged(); }
  };
  return (
    <section className="wk-box" data-cantorium-install="">
      <h3>{t('cantoriumModels.install.title')}</h3>
      <p>{t('cantoriumModels.install.lede', { package: RUNTIME_PACKAGE.name })}</p>
      <p className="wk-actions">
        <FilePick label={t('cantoriumModels.install.pick')} disabled={busy !== null} onPick={(f) => void pick(f)} />
        <FilePick folder label={t('cantoriumModels.install.pickFolder')} disabled={busy !== null} onPick={(f) => void pick(f)} />
        <a className="wk-link-btn" href={RUNTIME_PACKAGE.url} rel="noopener noreferrer">{t('cantoriumModels.install.package', { package: RUNTIME_PACKAGE.name, size: mb(RUNTIME_PACKAGE.bytes, t) })}</a>
      </p>
      {busy !== null && <p role="status">{t('cantoriumModels.install.working', { file: busy })}</p>}
      {result !== null && (
        <p role="status" className="wk-note">
          {t('cantoriumModels.install.done', { count: result.installed })}
          {result.runtime > 0 && <> {t('cantoriumModels.install.runtime', { count: result.runtime })}</>}
          {result.unmatched > 0 && <> {t('cantoriumModels.install.unmatched', { count: result.unmatched })}</>}
        </p>
      )}
      {error !== null && <p className="wk-error" role="alert">{error}</p>}
    </section>
  );
}

export default function ModelsPanel({ studio }: { studio?: OpenStudio }) {
  const t = useT();
  const s = useSettings();
  const gpu = useGpu();
  const phone = isPhone();
  const [stamp, setStamp] = useState(0);
  const build: OrtBuild = s.backend !== 'wasm' && gpu === true && !phone ? 'webgpu' : 'wasm';
  const changed = () => setStamp((n) => n + 1);
  const { states } = useFileStates(stamp);
  const target = useTargetStudio(studio);
  const backends: readonly { value: Backend; label: string }[] = [
    { value: 'auto', label: t('cantoriumModels.backend.auto') },
    { value: 'webgpu', label: t('cantoriumModels.backend.webgpu') },
    { value: 'wasm', label: t('cantoriumModels.backend.wasm') }
  ];
  return (
    <div className="wk-stack" data-cantorium-models="">
      <section className="wk-box">
        <h2>{t('cantoriumModels.panel.title')}</h2>
        <p>{t('cantoriumModels.panel.lede')}</p>
        <Switch
          on={s.allowNonCommercial}
          onChange={(on) => writeSettings({ ...s, allowNonCommercial: on })}
          label={t('cantoriumModels.panel.ncLabel')}
          note={t('cantoriumModels.panel.ncNote')}
        />
        <div className="wk-field">
          <span>{t('cantoriumModels.panel.backend')}</span>
          <Segment now={s.backend} options={backends} busy={false} onPick={(backend) => writeSettings({ ...s, backend })} />
        </div>
        <p>
          {gpu === null ? t('cantoriumModels.device.checking') : gpu ? t('cantoriumModels.device.gpu') : t('cantoriumModels.device.noGpu')}
        </p>
        {phone && <p className="wk-note" data-cantorium-phone="">{t('cantoriumModels.phone.note')}</p>}
        <StorageLine stamp={stamp} />
      </section>
      <AccountBox target={target} states={states} settings={s} phone={phone} onChanged={changed} />
      <section>
        <h2>{t('cantoriumModels.runtime.heading')}</h2>
        <p>{t('cantoriumModels.runtime.lede')}</p>
        <ul className="wk-list">
          {(['wasm', 'webgpu'] as const).map((b) => <RuntimeRow key={b} build={b} states={states} phone={phone} onChanged={changed} />)}
        </ul>
      </section>
      <section>
        <h2>{t('cantoriumModels.panel.models')}</h2>
        <ul className="wk-list">
          {MODELS.map((m) => <ModelRow key={m.id} m={m} s={s} build={build} states={states} phone={phone} onChanged={changed} />)}
        </ul>
      </section>
      <InstallFromFile onChanged={changed} />
      <section className="wk-box">
        <h2>{t('cantoriumModels.code.title')}</h2>
        <p>{t('cantoriumModels.code.lede')}</p>
        <ul className="wk-list">
          {CODE.map((c) => (
            <li key={c.id} className="wk-row" data-cantorium-code={c.id}>
              <span>
                <strong>{c.name}</strong>{c.version !== '—' && <> {c.version}</>}
                <small> · {t(`cantoriumModels.code.${c.kind}`)} · {c.licence === 'own' ? t('cantoriumModels.code.own') : t('cantoriumModels.code.licence', { licence: c.licence })}</small>
              </span>
              <span className="wk-row-side">
                {c.ref} · <a href={c.url} target="_blank" rel="noopener noreferrer">{t('cantoriumModels.code.source')}</a>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
