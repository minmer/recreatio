/**
 * 2026-12-25 — ONNX RUNTIME WEB IN A MODULE WORKER (order §2.1 "Runtime": inference never on the main thread). On the first job
 * it loads ORT from the app's own origin (through the model cache, `loader.ts`): the WebGPU build when the device has a WebGPU
 * adapter and the settings allow it, else the WASM build (SIMD; threads only when the page is cross-origin isolated). ORT's
 * module and glue are imported from blob URLs of the cached bytes and its WebAssembly binary handed over directly, so nothing is
 * fetched from anywhere else and it works offline once cached. Sessions are kept per model; heavy models (vocoder, robust f0,
 * aligner) ask for WebGPU and fall back to WASM when a session cannot be built there. The jobs run the model integrations
 * (`swiftf0.ts`, `salience.ts`, `nsfHifigan.ts`, `denoise.ts`, `mms.ts`) here, next to the sessions. No DOM.
 */

import type * as OrtNs from 'onnxruntime-web';
import { fileUrl, loadFile, ModelLoadError, type Progress } from './loader';
import { modelById, RUNTIME, type ModelId, type OrtBuild, type RuntimeFile } from './registry';
import type { Backend } from './settings';
import type { Feeds, ModelRunner, Outputs, TensorData } from './runner';
import type { BackendInfo, OrtReply, OrtRequest } from './ortProtocol';
import { trackSwiftF0 } from './swiftf0';
import { trackSalience } from './salience';
import { renderNsf } from './nsfHifigan';
import { denoiseDfn } from './denoise';
import { alignSyllables } from './mms';

type Ort = typeof OrtNs;

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<OrtRequest>) => void) | null;
  postMessage(m: OrtReply, transfer: Transferable[]): void;
  crossOriginIsolated?: boolean;
  navigator: Navigator & { readonly gpu?: { requestAdapter(): Promise<unknown> } };
};

let ortNow: Promise<Ort> | null = null;
let build: OrtBuild = 'wasm';
let gpu = false;
let threads = 1;
const sessions = new Map<ModelId, Promise<Readonly<Record<string, ModelRunner>>>>();
const providers: Partial<Record<ModelId, 'webgpu' | 'wasm'>> = {};

const blobUrl = (bytes: ArrayBuffer): string => URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));

/**
 * The runtime: the build the page chose (`fetching.ts` `runtimeBuild`, whose files it made local — from the account too, which a
 * worker cannot read), else by the settings and the adapter.
 */
async function loadRuntime(backend: Backend, chosen: OrtBuild | undefined, progress: (p: Progress) => void): Promise<Ort> {
  if (chosen !== 'wasm' && backend !== 'wasm' && scope.navigator.gpu !== undefined) {
    try { gpu = (await scope.navigator.gpu.requestAdapter()) !== null; } catch { gpu = false; }
  }
  build = chosen ?? (gpu ? 'webgpu' : 'wasm');
  gpu = gpu && build === 'webgpu';
  const files: RuntimeFile[] = [RUNTIME[build].main, RUNTIME[build].glue, RUNTIME[build].wasm];
  const [main, glue, wasm] = await Promise.all(files.map((f) => loadFile(f, progress)));
  let ort: Ort;
  try {
    ort = await import(/* @vite-ignore */ blobUrl(main!)) as Ort;
  } catch {
    ort = await import(/* @vite-ignore */ fileUrl(RUNTIME[build].main.name)) as Ort;
  }
  threads = scope.crossOriginIsolated === true ? Math.max(1, Math.min(4, scope.navigator.hardwareConcurrency || 1)) : 1;
  ort.env.wasm.wasmPaths = { mjs: blobUrl(glue!) };
  ort.env.wasm.wasmBinary = wasm!;
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.proxy = false;
  return ort;
}

/** An ORT session as a `ModelRunner`. */
function runnerOf(ort: Ort, session: OrtNs.InferenceSession): ModelRunner {
  return async (feeds: Feeds): Promise<Outputs> => {
    const input: Record<string, OrtNs.Tensor> = {};
    for (const [name, t] of Object.entries(feeds)) input[name] = new ort.Tensor(t.type, t.data, t.dims);
    const got = await session.run(input);
    const out: Record<string, TensorData> = {};
    for (const [name, t] of Object.entries(got)) out[name] = { type: t.type as TensorData['type'], data: t.data as TensorData['data'], dims: t.dims };
    return out;
  };
}

/** The runtime and the sessions of a model (one per `.onnx` file, keyed by its base name). */
function sessionsOf(id: ModelId, backend: Backend, progress: (p: Progress) => void, chosen?: OrtBuild): Promise<Readonly<Record<string, ModelRunner>>> {
  const known = sessions.get(id);
  if (known !== undefined) return known;
  const made = (async () => {
    if (ortNow === null) {
      const loading = loadRuntime(backend, chosen, progress);
      ortNow = loading;
      /* A runtime that could not load (not installed yet) is tried again by the next job. */
      loading.catch(() => { if (ortNow === loading) ortNow = null; });
    }
    const ort = await ortNow;
    const m = modelById(id);
    if (!m.available) throw new ModelLoadError('unavailable', id);
    const out: Record<string, ModelRunner> = {};
    for (const f of m.files) {
      if (!f.name.endsWith('.onnx')) continue;
      const bytes = new Uint8Array(await loadFile(f, progress));
      const wantGpu = gpu && m.backend === 'webgpu';
      let session: OrtNs.InferenceSession;
      try {
        session = await ort.InferenceSession.create(bytes, { executionProviders: wantGpu ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'all' });
        providers[id] = wantGpu ? 'webgpu' : 'wasm';
      } catch (error) {
        if (!wantGpu) throw error;
        session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        providers[id] = 'wasm';
      }
      out[f.name.slice(f.name.lastIndexOf('/') + 1).replace(/\.onnx$/, '')] = runnerOf(ort, session);
    }
    return out;
  })();
  sessions.set(id, made);
  made.catch(() => sessions.delete(id));
  return made;
}

const info = (): BackendInfo => ({ build, gpu, threads, providers: { ...providers } });

/** The single session of a one-file model. */
async function one(id: ModelId): Promise<ModelRunner> {
  const all = await sessionsOf(id, 'auto', () => undefined);
  const run = Object.values(all)[0];
  if (run === undefined) throw new ModelLoadError('notInstalled', id);
  return run;
}

async function handle(req: OrtRequest): Promise<void> {
  const reply = (m: Omit<OrtReply, 'id'>, transfer: Transferable[] = []) => scope.postMessage({ id: req.id, ...m }, transfer);
  switch (req.op) {
    case 'prepare': {
      let last = 0;
      await sessionsOf(req.model, req.backend, (p) => {
        const now = Date.now();
        if (now - last < 100 && p.loaded < p.total) return;
        last = now;
        reply({ progress: p });
      }, req.build);
      reply({ info: info() });
      return;
    }
    case 'f0': {
      const run = await one(req.model);
      if (req.model === 'swiftf0') {
        const track = await trackSwiftF0(run, req.audio, req.sr, { a4: req.a4 });
        reply({ track }, [track.cents.buffer, track.voiced.buffer, track.conf.buffer]);
      } else if (req.model === 'fcpe' || req.model === 'rmvpe' || req.model === 'crepe-tiny') {
        const { track, candidates } = await trackSalience(req.model, run, req.audio, req.sr, req.a4);
        reply({ track, candidates }, [track.cents.buffer, track.voiced.buffer, track.conf.buffer]);
      } else throw new ModelLoadError('unavailable', req.model);
      return;
    }
    case 'vocode': {
      const audio = await renderNsf(await one('pc-nsf-hifigan'), req.segment, req.sr, req.hop, req.cents, req.target, req.formantSemitones, { a4: req.a4 });
      reply({ audio }, [audio.buffer]);
      return;
    }
    case 'denoise': {
      const all = await sessionsOf('deepfilternet3', 'auto', () => undefined);
      const { enc, erb_dec: erbDec, df_dec: dfDec } = all;
      if (enc === undefined || erbDec === undefined || dfDec === undefined) throw new ModelLoadError('notInstalled', 'deepfilternet3');
      const audio = await denoiseDfn({ enc, erbDec, dfDec }, req.audio, req.sr, { attenLimDb: req.attenLimDb });
      reply({ audio }, [audio.buffer]);
      return;
    }
    case 'align': {
      const got = await alignSyllables(await one('mms-fa'), req.audio, req.sr, req.syllables);
      reply(got === null ? { spans: [], score: -Infinity } : { spans: got.spans, score: got.score });
    }
  }
}

scope.onmessage = (e) => {
  const req = e.data;
  handle(req).catch((error: unknown) => {
    scope.postMessage({
      id: req.id,
      error: { key: error instanceof ModelLoadError ? error.key : null, message: error instanceof Error ? error.message : String(error) }
    }, []);
  });
};
