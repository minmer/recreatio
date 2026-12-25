/**
 * 2026-12-25 — THE CANTORIUM'S "O PROGRAMIE / LICENCJE" PANEL AND MODEL MANAGER (order "Hard constraints"): every model of the
 * registry with what it does, who made it, its licence (weights and code), the NC mark and the credit line its licence asks for;
 * whether it is on this device, ready on the server or not installed, its size before the first download, download with
 * progress, removal, "install from file" (checked by SHA-256), a test on this device (which backend, how many threads); the one
 * switch that turns every non-commercial model off and the preferred backend; the third-party code and the published algorithms
 * the Cantorium implements. Lazy (default export). No movement of its own.
 */

import { useEffect, useState } from 'react';
import { fmtNumber, useT, type T } from '../../core/i18n';
import { Segment } from '../../ui/Segment';
import { Switch } from '../../ui/Switch';
import { filesOf, installFromFiles, isCached, loadFile, missingBytes, ModelLoadError, onServer, removeModel, type Progress } from './loader';
import { prepareModel } from './ortClient';
import type { BackendInfo } from './ortProtocol';
import { CODE, MODELS, ORT_VERSION, modelById, modelBytes, runtimeFiles, type Fallback, type ModelEntry, type ModelId, type OrtBuild } from './registry';
import { isAllowed, readSettings, subscribeSettings, writeSettings, type Backend, type ModelSettings } from './settings';

const BUILT_IN: Readonly<Record<'pyin' | 'tier-b' | 'spectral-gating' | 'classifier', string>> = {
  pyin: 'cantoriumModels.fallback.pyin',
  'tier-b': 'cantoriumModels.fallback.tierB',
  'spectral-gating': 'cantoriumModels.fallback.spectralGating',
  classifier: 'cantoriumModels.fallback.classifier'
};

const mb = (bytes: number, t: T): string => fmtNumber(bytes / 1e6, { maximumFractionDigits: bytes < 1e7 ? 1 : 0 }, t.lang);

const fallbackName = (fb: Fallback, t: T): string => (fb in BUILT_IN ? t(BUILT_IN[fb as keyof typeof BUILT_IN]) : modelById(fb as ModelId).name);

const errorText = (e: unknown, t: T): string =>
  e instanceof ModelLoadError ? t(`cantoriumModels.loader.${e.key}`) : t('cantoriumModels.loader.failed', { message: e instanceof Error ? e.message : String(e) });

type Where = 'checking' | 'cached' | 'server' | 'missing';

interface Status {
  readonly where: Where;
  /** Bytes still to download with the runtime (0 when everything is cached). */
  readonly missing: number;
}

async function statusOf(m: ModelEntry, build: OrtBuild): Promise<Status> {
  if (!m.available) return { where: 'missing', missing: 0 };
  const cached = (await Promise.all(m.files.map((f) => isCached(f)))).every(Boolean);
  const missing = await missingBytes(filesOf(m, build));
  if (cached) return { where: 'cached', missing };
  const served = (await Promise.all(m.files.map((f) => onServer(f)))).every(Boolean);
  return { where: served ? 'server' : 'missing', missing };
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

function ModelRow({ m, s, build, stamp, onChanged }: { m: ModelEntry; s: ModelSettings; build: OrtBuild; stamp: number; onChanged: () => void }) {
  const t = useT();
  const [status, setStatus] = useState<Status>({ where: 'checking', missing: 0 });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<BackendInfo | null>(null);

  useEffect(() => {
    let live = true;
    void statusOf(m, build).then((st) => { if (live) setStatus(st); });
    return () => { live = false; };
  }, [m, build, stamp]);

  const allowed = isAllowed(m, s);
  const ncOff = m.nonCommercial && !s.allowNonCommercial;

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await job(); } catch (e) { setError(errorText(e, t)); } finally { setBusy(false); setProgress(null); onChanged(); }
  };
  const download = () => run(async () => { for (const f of filesOf(m, build)) await loadFile(f, setProgress); });
  const remove = () => run(async () => { setInfo(null); await removeModel(m); });
  const test = () => run(async () => { setInfo(await prepareModel(m.id, setProgress)); });
  const toggle = (on: boolean) => writeSettings({ ...s, off: on ? s.off.filter((id) => id !== m.id) : [...s.off, m.id] });

  const where = !m.available ? 'unavailable' : ncOff ? 'ncOff' : status.where;
  const tag = where === 'cached' ? 'wk-tag wk-tag-ok' : where === 'missing' || where === 'unavailable' ? 'wk-tag wk-tag-danger' : where === 'ncOff' ? 'wk-tag wk-tag-warn' : 'wk-tag';

  return (
    <li className="wk-box" data-cantorium-model={m.id}>
      <h3>{m.name} <small>{t('cantoriumModels.panel.version', { version: m.version })}</small></h3>
      <p className="wk-tags">
        <span className="wk-tag">{t(`cantoriumModels.task.${m.task}`)}</span>
        <span className={m.nonCommercial ? 'wk-tag wk-tag-warn' : 'wk-tag wk-tag-ok'}>{t(m.nonCommercial ? 'cantoriumModels.tag.nc' : 'cantoriumModels.tag.commercial')}</span>
        <span className={tag}>{t(`cantoriumModels.status.${where}`)}</span>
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
          <Switch on={!s.off.includes(m.id)} onChange={toggle} label={t('cantoriumModels.panel.use')} disabled={ncOff} />
          <p>
            {status.where === 'cached'
              ? t('cantoriumModels.panel.onDevice', { size: mb(modelBytes(m), t) })
              : t('cantoriumModels.panel.firstDownload', { size: mb(status.missing, t) })}
          </p>
          {status.where === 'missing' && <p className="wk-note">{t('cantoriumModels.loader.notInstalled')}</p>}
          {ncOff && <p className="wk-note">{t('cantoriumModels.loader.ncOff')}</p>}
          <p className="wk-actions">
            {status.where === 'server' && (
              <button type="button" className="wk-btn" disabled={busy || !allowed} onClick={() => void download()}>
                {t('cantoriumModels.action.download', { size: mb(status.missing, t) })}
              </button>
            )}
            {(status.where === 'cached' || status.where === 'server') && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy || !allowed} onClick={() => void test()}>{t('cantoriumModels.action.test')}</button>
            )}
            {status.where === 'cached' && (
              <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void remove()}>{t('cantoriumModels.action.remove')}</button>
            )}
          </p>
          {progress !== null && (
            <p role="status">
              <progress className="wk-progress" value={progress.loaded} max={Math.max(1, progress.total)} aria-label={t('cantoriumModels.loader.progressBar')} />
              <span>{t('cantoriumModels.loader.progress', { file: progress.file, loaded: mb(progress.loaded, t), total: mb(progress.total, t) })}</span>
            </p>
          )}
          {info !== null && (
            <p className="wk-note" role="status">
              {t('cantoriumModels.panel.tested', { count: info.threads, build: t(`cantoriumModels.build.${info.build}`) })}
            </p>
          )}
          {error !== null && <p className="wk-error" role="alert">{error}</p>}
        </>
      )}
    </li>
  );
}

function InstallFromFile({ onChanged }: { onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ installed: number; unmatched: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = async (files: readonly File[]) => {
    setResult(null); setError(null);
    try {
      const r = await installFromFiles(files, (p) => setBusy(p.file));
      setResult({ installed: r.installed.length, unmatched: r.unmatched });
    } catch (e) { setError(errorText(e, t)); } finally { setBusy(null); onChanged(); }
  };
  return (
    <section className="wk-box" data-cantorium-install="">
      <h3>{t('cantoriumModels.install.title')}</h3>
      <p>{t('cantoriumModels.install.lede')}</p>
      <p className="wk-actions">
        <label className="wk-btn wk-btn-line">
          {t('cantoriumModels.install.pick')}
          <input type="file" multiple hidden disabled={busy !== null} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length > 0) void pick(f); }} />
        </label>
      </p>
      {busy !== null && <p role="status">{t('cantoriumModels.install.working', { file: busy })}</p>}
      {result !== null && (
        <p role="status" className="wk-note">
          {t('cantoriumModels.install.done', { count: result.installed })}
          {result.unmatched > 0 && <> {t('cantoriumModels.install.unmatched', { count: result.unmatched })}</>}
        </p>
      )}
      {error !== null && <p className="wk-error" role="alert">{error}</p>}
    </section>
  );
}

export default function ModelsPanel() {
  const t = useT();
  const s = useSettings();
  const gpu = useGpu();
  const [stamp, setStamp] = useState(0);
  const build: OrtBuild = s.backend !== 'wasm' && gpu === true ? 'webgpu' : 'wasm';
  const changed = () => setStamp((n) => n + 1);
  const runtime = (b: OrtBuild) => mb(runtimeFiles(b).reduce((n, f) => n + f.bytes, 0), t);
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
        <p className="wk-field">
          <span>{t('cantoriumModels.panel.backend')}</span>
          <Segment now={s.backend} options={backends} busy={false} onPick={(backend) => writeSettings({ ...s, backend })} />
        </p>
        <p>
          {gpu === null ? t('cantoriumModels.device.checking') : gpu ? t('cantoriumModels.device.gpu') : t('cantoriumModels.device.noGpu')}
        </p>
        <p><small>{t('cantoriumModels.panel.runtime', { version: ORT_VERSION, wasm: runtime('wasm'), webgpu: runtime('webgpu') })}</small></p>
      </section>
      <section>
        <h2>{t('cantoriumModels.panel.models')}</h2>
        <ul className="wk-list">
          {MODELS.map((m) => <ModelRow key={m.id} m={m} s={s} build={build} stamp={stamp} onChanged={changed} />)}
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
