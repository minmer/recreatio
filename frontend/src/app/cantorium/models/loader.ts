/**
 * 2026-12-25 — LOADING MODEL FILES (order "Hard constraints": offline-first, no CDN at runtime, assets from the app's own origin,
 * cached, the size said before the first download and the progress shown). A file is read from Cache Storage
 * (`cantorium-models-v1`) when it is there; otherwise from `${BASE_URL}cantorium/models/<name>` on the app's own origin, checked by
 * SHA-256 against the registry and kept in the cache. When the operator has not put the models on the server, the person installs
 * them from a file: the downloaded model (or the official archive it comes in — a ZIP or `.tar.gz`) is checked by SHA-256 and put
 * into the same cache. Runs in a page and in a worker (fetch, Cache Storage and `crypto.subtle` exist in both); no DOM.
 */

import { isGzip, isZip, readTar, readZip } from './archive';
import { MODELS, runtimeFiles, type ModelEntry, type ModelId, type OrtBuild, type RuntimeFile } from './registry';

const CACHE = 'cantorium-models-v1';

/** What went wrong, as a key of `cantoriumModels.loader.*`. */
export type LoadErrorKey = 'notInstalled' | 'verifyFailed' | 'network' | 'ncOff' | 'unavailable' | 'noGpu';

export class ModelLoadError extends Error {
  constructor(readonly key: LoadErrorKey, readonly file: string) {
    super(`cantorium models: ${key} (${file})`);
  }
}

export interface Progress {
  readonly file: string;
  readonly loaded: number;
  readonly total: number;
}

/** A file the loader can fetch: a model file or a runtime file (same shape). */
type Wanted = Pick<RuntimeFile, 'name' | 'bytes' | 'sha256'>;

export const fileUrl = (name: string): string =>
  new URL(`${import.meta.env.BASE_URL}cantorium/models/${name}`, globalThis.location?.origin ?? 'http://localhost').href;

export async function sha256Hex(bytes: BufferSource): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let s = '';
  for (const b of d) s += b.toString(16).padStart(2, '0');
  return s;
}

const cacheOpen = async (): Promise<Cache | null> => {
  try { return typeof caches === 'undefined' ? null : await caches.open(CACHE); } catch { return null; }
};

async function store(file: Wanted, bytes: Uint8Array): Promise<void> {
  const cache = await cacheOpen();
  if (cache === null) return;
  await cache.put(fileUrl(file.name), new Response(bytes as Uint8Array<ArrayBuffer>, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length), 'X-Sha256': file.sha256 } }));
}

/** Is the file in the cache (its size as registered)? */
export async function isCached(file: Wanted): Promise<boolean> {
  const cache = await cacheOpen();
  const hit = await cache?.match(fileUrl(file.name));
  return hit !== undefined && hit.headers.get('X-Sha256') === file.sha256;
}

/** Does the app's own origin serve the file (the operator ran `scripts/cantorium-models.mjs`)? */
export async function onServer(file: Wanted): Promise<boolean> {
  try {
    const res = await fetch(fileUrl(file.name), { method: 'HEAD', cache: 'no-store' });
    return res.ok && Number(res.headers.get('Content-Length') ?? file.bytes) === file.bytes;
  } catch { return false; }
}

/**
 * The bytes of one file: from the cache, else from the own origin (checked and cached). `onProgress` reports the download.
 * Throws `ModelLoadError` `notInstalled` (not on the server), `network`, `verifyFailed` (not the registered file).
 */
export async function loadFile(file: Wanted, onProgress?: (p: Progress) => void): Promise<ArrayBuffer> {
  const cache = await cacheOpen();
  const url = fileUrl(file.name);
  const hit = await cache?.match(url);
  if (hit !== undefined && hit.headers.get('X-Sha256') === file.sha256) {
    const bytes = await hit.arrayBuffer();
    if (bytes.byteLength === file.bytes) return bytes;
  }
  let res: Response;
  try { res = await fetch(url); } catch { throw new ModelLoadError('network', file.name); }
  if (res.status === 404 || !res.ok) throw new ModelLoadError('notInstalled', file.name);
  /* Some static servers answer an unknown path with the app's index page. */
  if ((res.headers.get('Content-Type') ?? '').startsWith('text/html')) throw new ModelLoadError('notInstalled', file.name);
  const bytes = new Uint8Array(file.bytes);
  let loaded = 0;
  const reader = res.body?.getReader();
  if (reader === undefined) {
    const all = new Uint8Array(await res.arrayBuffer());
    if (all.length !== file.bytes) throw new ModelLoadError('verifyFailed', file.name);
    bytes.set(all);
    loaded = all.length;
  } else {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (loaded + value.length > bytes.length) throw new ModelLoadError('verifyFailed', file.name);
      bytes.set(value, loaded);
      loaded += value.length;
      onProgress?.({ file: file.name, loaded, total: file.bytes });
    }
  }
  if (loaded !== file.bytes || (await sha256Hex(bytes)) !== file.sha256) throw new ModelLoadError('verifyFailed', file.name);
  await store(file, bytes);
  return bytes.buffer;
}

/** The runtime files and the model's files, in the order the worker needs them, with the bytes still to download. */
export async function missingBytes(files: readonly Wanted[]): Promise<number> {
  let n = 0;
  for (const f of files) if (!(await isCached(f))) n += f.bytes;
  return n;
}

export const filesOf = (m: ModelEntry, build: OrtBuild): readonly Wanted[] => [...runtimeFiles(build), ...m.files];

/** Take a model out of the cache (the runtime stays; it is shared). */
export async function removeModel(m: ModelEntry): Promise<void> {
  const cache = await cacheOpen();
  if (cache === null) return;
  for (const f of m.files) await cache.delete(fileUrl(f.name));
}

const inflate = (format: 'deflate-raw' | 'gzip') => async (b: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer());

/**
 * "Install from file": the person picks downloaded files — model files, the official archives they come in, or ONNX Runtime's
 * own files (`ort/`: a site built without models serves neither). Every registry file whose SHA-256 matches (directly or as an
 * archive entry) goes into the cache. Returns what was installed and which picked files matched nothing.
 */
export async function installFromFiles(picked: readonly Blob[], onProgress?: (p: Progress) => void): Promise<{ readonly installed: readonly { readonly model: ModelId | 'runtime'; readonly file: string }[]; readonly unmatched: number }> {
  const all = MODELS.flatMap((m) => m.files.map((f) => ({ model: m.id, file: f })));
  const runtime = (['wasm', 'webgpu'] as const).flatMap((build) => runtimeFiles(build));
  const installed: { model: ModelId | 'runtime'; file: string }[] = [];
  let unmatched = 0;
  for (const blob of picked) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    onProgress?.({ file: (blob as File).name ?? '', loaded: bytes.length, total: bytes.length });
    const hash = await sha256Hex(bytes);
    let found = false;
    for (const one of all) {
      if (one.file.sha256 !== hash) continue;
      await store(one.file, bytes);
      installed.push({ model: one.model, file: one.file.name });
      found = true;
    }
    for (const f of runtime) {
      if (f.sha256 !== hash) continue;
      await store(f, bytes);
      installed.push({ model: 'runtime', file: f.name });
      found = true;
    }
    const inArchive = all.filter((one) => one.file.from.archive?.sha256 === hash);
    if (inArchive.length > 0 && (isZip(bytes) || isGzip(bytes))) {
      const names = new Set(inArchive.map((one) => one.file.from.archive!.entry));
      const entries = isZip(bytes) ? await readZip(bytes, (n) => names.has(n), inflate('deflate-raw')) : readTar(await inflate('gzip')(bytes), (n) => names.has(n));
      for (const one of inArchive) {
        const entry = entries.get(one.file.from.archive!.entry);
        if (entry === undefined || entry.length !== one.file.bytes || (await sha256Hex(entry as Uint8Array<ArrayBuffer>)) !== one.file.sha256) continue;
        await store(one.file, entry);
        installed.push({ model: one.model, file: one.file.name });
        found = true;
      }
    }
    if (!found) unmatched += 1;
  }
  return { installed, unmatched };
}
