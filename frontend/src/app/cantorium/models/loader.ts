/**
 * 2026-12-25 — LOADING MODEL FILES (order "Hard constraints": offline-first, no CDN at runtime, assets from the app's own origin,
 * cached, the size said before the first download and the progress shown). A file of the registry — a model's or ONNX Runtime's —
 * is looked for in this order (`loadFileFrom`):
 *
 *   1. the browser's Cache Storage (`cantorium-models-v1`);
 *   2. the app's own origin, `${BASE_URL}cantorium/models/<name>` (an operator who deploys the models);
 *   3. the person's account: a sealed copy in a studio they can open (`AccountReader`, made by `models/studioModels.ts` on a page —
 *      a worker has none), fetched in pieces, opened in the browser;
 *   4. otherwise `notInstalled` — the panel offers "install from file" and the upload to the account.
 *
 * Whatever comes from 2 or 3 is checked by size and SHA-256 against the registry before it is kept; a file that does not match is
 * refused (`verifyFailed`) and never cached. The first file kept asks the browser to keep the storage (`navigator.storage.persist`).
 * "Install from file" takes the downloaded model files, ONNX Runtime's own files (`ort/`), the official archives the models come in
 * (a ZIP or `.tar.gz`) and the official onnxruntime-web package (`.tgz`), every file checked by SHA-256 and put into the same cache.
 * Runs in a page and in a worker (fetch, Cache Storage and `crypto.subtle` exist in both); no DOM.
 */

import { isGzip, isZip, readTar, readZip } from './archive';
import { MODELS, REGISTRY_FILES, runtimeFiles, type FileOwner, type ModelEntry, type OrtBuild, type RegistryFile, type RuntimeFile } from './registry';

const CACHE = 'cantorium-models-v1';

/** What went wrong, as a key of `cantoriumModels.loader.*`. */
export type LoadErrorKey = 'notInstalled' | 'verifyFailed' | 'network' | 'ncOff' | 'unavailable' | 'noGpu' | 'askFirst' | 'notOnPhone' | 'runtimeMissing';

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
export type Wanted = Pick<RuntimeFile, 'name' | 'bytes' | 'sha256'>;

/** A copy of a registry file in a studio of the person's account (`models/account.ts`). */
export interface AccountCopy {
  readonly libraryId: string;
  /** The studio's name (unsealed, for the panel). */
  readonly studio: string;
  readonly entryId: string;
  readonly sha256: string;
  readonly bytes: number;
}

/** Step 3 of the load order: the account's copies (a page with an account; never in a worker). */
export interface AccountReader {
  /** The first copy of this file (by SHA-256) in a studio the person can open, that may be used here — or null. */
  find(file: Wanted): Promise<AccountCopy | null>;
  /** Its bytes, opened; `onProgress(bytes, total)` while the pieces come. */
  read(copy: AccountCopy, onProgress?: (loaded: number, total: number) => void): Promise<Uint8Array>;
}

/** Where a file came from. */
export type Source = 'cache' | 'origin' | 'account';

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

/* -- Keeping the browser's copy ------------------------------------------------------------------------------------------------- */

let persistAsked = false;

/** Ask once per page that the browser keeps this site's storage (only a page may ask; a worker has no `persist`). */
export async function keepStorage(): Promise<boolean | null> {
  const s = (globalThis.navigator as Navigator | undefined)?.storage as StorageManager | undefined;
  if (s === undefined || typeof s.persisted !== 'function') return null;
  try {
    if (await s.persisted()) return true;
    if (persistAsked || typeof s.persist !== 'function') return false;
    persistAsked = true;
    return await s.persist();
  } catch {
    return null;
  }
}

/** Whether the storage is kept, and how much this site uses of what the browser allows (`null` where it does not say). */
export async function storageState(): Promise<{ readonly persisted: boolean | null; readonly usage: number | null; readonly quota: number | null }> {
  const s = (globalThis.navigator as Navigator | undefined)?.storage as StorageManager | undefined;
  let persisted: boolean | null = null, usage: number | null = null, quota: number | null = null;
  try { if (typeof s?.persisted === 'function') persisted = await s.persisted(); } catch { /* not said */ }
  try { if (typeof s?.estimate === 'function') { const e = await s.estimate(); usage = e.usage ?? null; quota = e.quota ?? null; } } catch { /* not said */ }
  return { persisted, usage, quota };
}

async function store(file: Wanted, bytes: Uint8Array): Promise<void> {
  const cache = await cacheOpen();
  if (cache === null) return;
  await cache.put(fileUrl(file.name), new Response(bytes as Uint8Array<ArrayBuffer>, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length), 'X-Sha256': file.sha256 } }));
  void keepStorage();
}

/* -- The cache ------------------------------------------------------------------------------------------------------------------ */

/** Is the file in the cache (its size as registered)? */
export async function isCached(file: Wanted): Promise<boolean> {
  const cache = await cacheOpen();
  const hit = await cache?.match(fileUrl(file.name));
  return hit !== undefined && hit.headers.get('X-Sha256') === file.sha256;
}

/** The cached bytes of a file as a Blob (for the upload to the account), or null. */
export async function cachedBlob(file: Wanted): Promise<Blob | null> {
  const cache = await cacheOpen();
  const hit = await cache?.match(fileUrl(file.name));
  if (hit === undefined || hit.headers.get('X-Sha256') !== file.sha256) return null;
  const blob = await hit.blob();
  return blob.size === file.bytes ? blob : null;
}

/** Does the app's own origin serve the file (the operator ran `scripts/cantorium-models.mjs`)? */
export async function onServer(file: Wanted): Promise<boolean> {
  try {
    const res = await fetch(fileUrl(file.name), { method: 'HEAD', cache: 'no-store' });
    if (!res.ok || (res.headers.get('Content-Type') ?? '').startsWith('text/html')) return false;
    return Number(res.headers.get('Content-Length') ?? file.bytes) === file.bytes;
  } catch { return false; }
}

/* -- The load order ------------------------------------------------------------------------------------------------------------- */

/** The bytes of a response, at most `total`, with progress. */
async function readBody(res: Response, file: Wanted, onProgress?: (p: Progress) => void): Promise<Uint8Array> {
  const bytes = new Uint8Array(file.bytes);
  let loaded = 0;
  const reader = res.body?.getReader();
  if (reader === undefined) {
    const all = new Uint8Array(await res.arrayBuffer());
    if (all.length !== file.bytes) throw new ModelLoadError('verifyFailed', file.name);
    return all;
  }
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.length > bytes.length) { void reader.cancel(); throw new ModelLoadError('verifyFailed', file.name); }
    bytes.set(value, loaded);
    loaded += value.length;
    onProgress?.({ file: file.name, loaded, total: file.bytes });
  }
  if (loaded !== file.bytes) throw new ModelLoadError('verifyFailed', file.name);
  return bytes;
}

/** Checked by size and SHA-256 against the registry, then kept; otherwise refused and not kept. */
async function verifiedKept(file: Wanted, bytes: Uint8Array): Promise<ArrayBuffer> {
  if (bytes.length !== file.bytes || (await sha256Hex(bytes as Uint8Array<ArrayBuffer>)) !== file.sha256) throw new ModelLoadError('verifyFailed', file.name);
  await store(file, bytes);
  return bytes.buffer.byteLength === bytes.length ? bytes.buffer as ArrayBuffer : bytes.slice().buffer as ArrayBuffer;
}

/**
 * The bytes of one file and where they came from: the cache, else the own origin, else the account (`account`, when given) — what
 * came from the network checked and kept. `onProgress` reports a download. Throws `ModelLoadError`: `notInstalled` (nowhere),
 * `network` (the origin did not answer and the account has no copy or did not answer), `verifyFailed` (not the registered file).
 */
export async function loadFileFrom(file: Wanted, onProgress?: (p: Progress) => void, account?: AccountReader | null): Promise<{ readonly bytes: ArrayBuffer; readonly from: Source }> {
  const cache = await cacheOpen();
  const url = fileUrl(file.name);
  const hit = await cache?.match(url);
  if (hit !== undefined && hit.headers.get('X-Sha256') === file.sha256) {
    const bytes = await hit.arrayBuffer();
    if (bytes.byteLength === file.bytes) return { bytes, from: 'cache' };
  }
  let offline = false;
  let res: Response | null = null;
  try { res = await fetch(url); } catch { offline = true; }
  /* Some static servers answer an unknown path with the app's index page. */
  if (res !== null && res.ok && !(res.headers.get('Content-Type') ?? '').startsWith('text/html')) {
    return { bytes: await verifiedKept(file, await readBody(res, file, onProgress)), from: 'origin' };
  }
  if (account !== undefined && account !== null) {
    let copy: AccountCopy | null;
    try { copy = await account.find(file); } catch { throw new ModelLoadError('network', file.name); }
    if (copy !== null) {
      let bytes: Uint8Array;
      try {
        bytes = await account.read(copy, (loaded, total) => onProgress?.({ file: file.name, loaded, total }));
      } catch (e) {
        if (e instanceof ModelLoadError) throw e;
        throw new ModelLoadError('network', file.name);
      }
      return { bytes: await verifiedKept(file, bytes), from: 'account' };
    }
  }
  throw new ModelLoadError(offline ? 'network' : 'notInstalled', file.name);
}

/** The bytes of one file (see `loadFileFrom`). */
export async function loadFile(file: Wanted, onProgress?: (p: Progress) => void, account?: AccountReader | null): Promise<ArrayBuffer> {
  return (await loadFileFrom(file, onProgress, account)).bytes;
}

/** The bytes still to download of these files (those not in the cache). */
export async function missingBytes(files: readonly Wanted[]): Promise<number> {
  let n = 0;
  for (const f of files) if (!(await isCached(f))) n += f.bytes;
  return n;
}

/** The runtime files and the model's files, in the order the worker needs them. */
export const filesOf = (m: ModelEntry, build: OrtBuild): readonly Wanted[] => [...runtimeFiles(build), ...m.files];

/** Take files out of the cache. */
export async function removeCached(files: readonly Wanted[]): Promise<void> {
  const cache = await cacheOpen();
  if (cache === null) return;
  for (const f of files) await cache.delete(fileUrl(f.name));
}

/** Take a model out of the cache (the runtime stays; it is shared). */
export const removeModel = (m: ModelEntry): Promise<void> => removeCached(m.files);

/* -- Install from file ---------------------------------------------------------------------------------------------------------- */

const inflate = (format: 'deflate-raw' | 'gzip') => async (b: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer());

const baseName = (name: string): string => name.slice(name.lastIndexOf('/') + 1);

/**
 * What "install from file" did: the registry files put into the cache (with their owner, and the picked file itself when it was
 * the registry file and not an archive holding it) and how many picked files matched none.
 */
export interface Installed {
  readonly installed: readonly { readonly owner: FileOwner; readonly file: RegistryFile; readonly source?: Blob }[];
  readonly unmatched: number;
}

/**
 * "Install from file": the person picks downloaded files — model files, ONNX Runtime's own files (`ort/`: a site built without
 * models serves neither), the official archives a model comes in, or the onnxruntime-web package (`.tgz`). Every registry file whose
 * SHA-256 matches — the picked file itself, or an entry of an archive — goes into the cache. An archive the registry does not name
 * is still looked into: its entries named like a registry file count when their SHA-256 matches. Returns what was installed and
 * how many picked files matched nothing.
 */
export async function installFromFiles(picked: readonly Blob[], onProgress?: (p: Progress) => void): Promise<Installed> {
  const installed: { owner: FileOwner; file: RegistryFile; source?: Blob }[] = [];
  const have = new Set<string>();
  const put = async (file: RegistryFile, bytes: Uint8Array, source?: Blob): Promise<boolean> => {
    if (bytes.length !== file.bytes || (await sha256Hex(bytes as Uint8Array<ArrayBuffer>)) !== file.sha256) return false;
    await store(file, bytes);
    if (!have.has(file.sha256)) { have.add(file.sha256); installed.push({ owner: file.owner, file, ...(source === undefined ? {} : { source }) }); }
    return true;
  };
  let unmatched = 0;
  for (const blob of picked) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    onProgress?.({ file: (blob as File).name ?? '', loaded: bytes.length, total: bytes.length });
    const hash = await sha256Hex(bytes);
    let found = false;
    for (const file of REGISTRY_FILES) if (file.sha256 === hash && await put(file, bytes, blob)) found = true;
    if (!found && (isZip(bytes) || isGzip(bytes))) {
      /* The archive's entries: those the registry names for this archive, else any entry named like a registry file. */
      const named = MODELS.flatMap((m) => m.files.filter((f) => f.from.archive?.sha256 === hash).map((f) => ({ entry: f.from.archive!.entry, name: f.name })));
      const bases = new Set(REGISTRY_FILES.map((f) => baseName(f.name)));
      const wanted = (entry: string): boolean => named.some((n) => n.entry === entry) || bases.has(baseName(entry));
      let entries: Map<string, Uint8Array>;
      try {
        entries = isZip(bytes) ? await readZip(bytes, wanted, inflate('deflate-raw')) : readTar(await inflate('gzip')(bytes), wanted);
      } catch {
        entries = new Map();
      }
      for (const [entry, data] of entries) {
        const want = named.find((n) => n.entry === entry);
        const candidates = REGISTRY_FILES.filter((f) => (want !== undefined ? f.name === want.name : baseName(f.name) === baseName(entry)) && f.bytes === data.length);
        for (const file of candidates) if (await put(file, data)) found = true;
      }
    }
    if (!found) unmatched += 1;
  }
  return { installed, unmatched };
}
