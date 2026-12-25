/**
 * 2026-12-25 — CHECKS OF THE MODEL COPIES IN THE ACCOUNT (area `models-account`, documentation/CANTORIUM.md "Models and licences"):
 * in Node with a stand-in Cache Storage, a stand-in `fetch` for the app's own origin and studios over the real adapter
 * (`models/studioModels.ts` `storeStudio` on a memory store, its pieces in a memory "service") — the runtime files of both builds
 * and the package archive install from file; the load order (cache, then origin, then account); a wrong hash is refused and never
 * kept; the sealed round trip (several pieces, resumed after an interruption, parts the service lost sent again); no file twice in
 * one studio; the NC switch hides and blocks the account's copies; a phone is offered no WebGPU model; the first download above
 * 20 MB asks; with the network off the cached model loads. Then, in headless Edge (`NO_BROWSER=1` skips): with nothing on the
 * origin, SwiftF0 whose runtime came from a file and whose weights came from the account runs in the models' worker, and a new
 * worker runs it again with the network off and no request at all.
 * Run: `node scripts/app-cantorium-check.mjs models-account`. `ORT_PACKAGE=<onnxruntime-web-1.31.1.tgz>` adds the official package.
 */
import { build } from 'esbuild';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { findBrowser } from '../harness/cdp.mjs';

const AREA = 'models-account';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MB = (n) => Math.round(n / 1e4) / 100;

/** A ustar archive of these entries (what npm packs). */
function tar(entries) {
  const blocks = [];
  for (const { name, data } of entries) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 100, 'utf8');
    h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write(`${Math.floor(Date.UTC(2026, 11, 25) / 1000).toString(8).padStart(11, '0')}\0`, 136);
    h.write('        ', 148); h.write('0', 156); h.write('ustar\0', 257); h.write('00', 263);
    let sum = 0;
    for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

/* -- Stand-ins for the browser in Node ----------------------------------------------------------------------------------------- */

function fakeCaches() {
  const store = new Map();
  const cache = {
    async match(url) { const e = store.get(String(url)); return e === undefined ? undefined : new Response(e.body.slice(), { headers: e.headers }); },
    async put(url, res) { store.set(String(url), { body: new Uint8Array(await res.arrayBuffer()), headers: [...res.headers] }); },
    async delete(url) { return store.delete(String(url)); }
  };
  return { caches: { open: async () => cache }, store };
}

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear() };
}

/** The app's own origin: `files` path → bytes (or `{ head: size }`: answers HEAD only); every request is counted. */
function fakeOrigin() {
  const files = new Map();
  const hits = [];
  const state = { offline: false };
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    const method = init.method ?? 'GET';
    hits.push({ path: u.pathname, method });
    if (state.offline) throw new TypeError('Failed to fetch');
    const f = files.get(u.pathname);
    if (f === undefined || (f.head !== undefined && method !== 'HEAD')) return new Response('<!doctype html><title>app</title>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    const size = f.head ?? f.length;
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) } });
    return new Response(f.slice(), { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
  };
  return { files, hits, state, fetch, gets: (prefix) => hits.filter((h) => h.method === 'GET' && h.path.startsWith(prefix)).length };
}

/** The service's pieced routes in memory (what the service would hold: sealed bytes and sizes). */
function memService() {
  const parts = new Map();
  const files = new Map();
  const ctl = { puts: 0, failAt: null, drop: new Set() };
  const t = {
    async putPart(fileId, n, sealed) {
      ctl.puts += 1;
      if (ctl.failAt !== null && ctl.puts === ctl.failAt) { ctl.failAt = null; throw new TypeError('the network went away'); }
      if (files.has(fileId)) return;
      if (ctl.drop.has(n)) { ctl.drop.delete(n); return; }
      if (!parts.has(fileId)) parts.set(fileId, new Map());
      parts.get(fileId).set(n, sealed.slice());
    },
    async finish(fileId, _epoch, count) {
      if (files.has(fileId)) return { missing: [] };
      const p = parts.get(fileId) ?? new Map();
      const missing = [];
      for (let n = 0; n < count; n += 1) if (!p.has(n)) missing.push(n);
      if (missing.length > 0) return { missing };
      const all = Buffer.concat([...Array(count).keys()].map((n) => p.get(n)));
      files.set(fileId, new Uint8Array(all));
      parts.delete(fileId);
      return { missing: [] };
    },
    async range(fileId, from, length) {
      const f = files.get(fileId);
      if (f === undefined) throw new Error('no such file');
      return f.slice(from, from + length);
    }
  };
  return { t, files, ctl, used: () => [...files.values()].reduce((s, f) => s + f.length, 0) };
}

/* -- The area ------------------------------------------------------------------------------------------------------------------ */

export async function run(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  const M = `${kit.APP}cantorium/models/`;
  const m = await kit.bundle(`
    export * from '${M}loader';
    export * from '${M}registry';
    export * from '${M}settings';
    export * from '${M}account';
    export * from '${M}sealedPieces';
    export * from '${M}fetching';
    export { storeStudio } from '${M}studioModels';
    export { readModelFile, studioIndex, saveOf } from '${kit.APP}cantorium/store/docs';
    export { MODEL } from '${kit.APP}cantorium/store/model';
    import { MemoryStore } from '${kit.APP}cogita/memoryBase';
    import type { MediaRef } from '${kit.APP}cogita/schema';

    /** A studio's store without a service: entries in memory, one epoch key, removed files noted. */
    export class KeyedStore extends MemoryStore {
      key = crypto.getRandomValues(new Uint8Array(32));
      removed: string[] = [];
      override async writeKeyNow() { return { epoch: 1, key: this.key }; }
      override async keysOf(epochs: Iterable<number>) { return new Map([...epochs].filter((e) => e === 1).map((e) => [e, this.key] as const)); }
      override async removeFiles(files: readonly MediaRef[]): Promise<void> { for (const f of files) this.removed.push(f.file); }
    }
  `, 'models-account');

  const real = { fetch: globalThis.fetch, caches: globalThis.caches, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  const cache = fakeCaches();
  const origin = fakeOrigin();
  globalThis.caches = cache.caches;
  globalThis.fetch = origin.fetch;
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage(), configurable: true, writable: true });
  const clearCache = () => cache.store.clear();
  const resetHits = () => origin.hits.splice(0);
  const DEFAULT = m.DEFAULT_MODEL_SETTINGS;
  m.writeSettings({ ...DEFAULT, backend: 'wasm' });
  m.deviceIs(false);

  try {
    /* The runtime files: ONNX Runtime's own dist folder (the same bytes the registry names). */
    const dist = join(kit.FRONTEND, 'node_modules', 'onnxruntime-web', 'dist');
    const runtime = m.REGISTRY_FILES.filter((f) => f.owner === 'runtime');
    const runtimeBytes = new Map(runtime.map((f) => [f.sha256, readFileSync(join(dist, f.name.slice(f.name.lastIndexOf('/') + 1)))]));
    const distOk = runtime.every((f) => sha256(runtimeBytes.get(f.sha256)) === f.sha256);
    row('ONNX Runtime in node_modules is the registry\'s (both builds, by SHA-256)', distOk ? 'yes' : 'no', '', `onnxruntime-web ${m.ORT_VERSION}`, distOk);
    const fileOf = (f, bytes) => new File([bytes], f.name.slice(f.name.lastIndexOf('/') + 1));
    const modelsDir = join(kit.FRONTEND, 'public', 'cantorium', 'models');
    const swift = m.filesOfOwner('swiftf0')[0];
    const swiftBytes = existsSync(join(modelsDir, swift.name)) ? readFileSync(join(modelsDir, swift.name)) : null;

    /* -- Step 0: the runtime installs like a model ------------------------------------------------------------------------- */
    {
      clearCache();
      const r = await m.installFromFiles(runtime.map((f) => fileOf(f, runtimeBytes.get(f.sha256))));
      const cached = (await Promise.all(runtime.map((f) => m.isCached(f)))).filter(Boolean).length;
      const ok = r.installed.length === 6 && r.installed.every((i) => i.owner === 'runtime') && r.unmatched === 0 && cached === 6;
      row('install from file: the six runtime files (ort/, both builds)', `${r.installed.length} installed, ${r.unmatched} unmatched, ${cached} cached`, '', '6, 0, 6', ok);
    }
    {
      clearCache();
      const entries = [{ name: 'package/package.json', data: Buffer.from('{"name":"onnxruntime-web"}') }, { name: 'package/dist/ort.min.mjs', data: Buffer.from('// another build') }];
      for (const f of runtime) entries.push({ name: `package/dist/${f.name.slice(f.name.lastIndexOf('/') + 1)}`, data: runtimeBytes.get(f.sha256) });
      const tgz = gzipSync(tar(entries));
      const r = await m.installFromFiles([new File([tgz], `onnxruntime-web-${m.ORT_VERSION}.tgz`)]);
      const ok = r.installed.length === 6 && r.unmatched === 0;
      row('install from file: an onnxruntime-web package (.tgz, package/dist/…)', `${r.installed.length} installed, ${r.unmatched} unmatched`, '', '6, 0', ok);
    }
    {
      const path = process.env.ORT_PACKAGE;
      if (path !== undefined && existsSync(path)) {
        clearCache();
        const bytes = readFileSync(path);
        const r = await m.installFromFiles([new File([bytes], m.RUNTIME_PACKAGE.name)]);
        const ok = sha256(bytes) === m.RUNTIME_PACKAGE.sha256 && r.installed.length === 6 && r.unmatched === 0;
        row('install from file: the official npm package (ORT_PACKAGE)', `${r.installed.length} installed, sha ${sha256(bytes) === m.RUNTIME_PACKAGE.sha256 ? 'ok' : 'differs'}`, '', `6, ${m.RUNTIME_PACKAGE.sha256.slice(0, 8)}…`, ok);
      } else row('install from file: the official npm package', 'not given', '', 'ORT_PACKAGE=<path> to include it', null);
    }
    {
      clearCache();
      const picked = [new File([randomBytes(4096)], 'notes.bin'), ...m.runtimeFiles('wasm').map((f) => fileOf(f, runtimeBytes.get(f.sha256)))];
      if (swiftBytes !== null) picked.push(fileOf(swift, swiftBytes));
      const r = await m.installFromFiles(picked);
      const want = 3 + (swiftBytes === null ? 0 : 1);
      row('install from file: model + ort/ picked together (the bug of the live site)', `${r.installed.length} installed, ${r.unmatched} unmatched`, '', `${want}, 1 (the stray file)`, r.installed.length === want && r.unmatched === 1);
    }

    /* -- Studios over the real adapter ------------------------------------------------------------------------------------- */
    const studioOf = (name, writes = true) => {
      const store = new m.KeyedStore(`lib-${name}`, `area-${name}`);
      const svc = memService();
      const studio = m.storeStudio(store, { libraryId: `lib-${name}`, name, writes }, svc.t);
      let reads = 0;
      const read = studio.read;
      studio.read = (copy, p) => { reads += 1; return read(copy, p); };
      return { studio, store, svc, reads: () => reads };
    };
    const rulesNow = () => ({ settings: m.readSettings(), phone: m.isPhone() });
    const A = studioOf('Chor');
    const B = studioOf('Schola');
    const reader = m.accountReader(async () => [A.studio, B.studio], rulesNow);
    m.setAccountSource(() => reader);
    const wasmFile = m.RUNTIME.wasm.wasm;
    const mainFile = m.RUNTIME.wasm.main;
    const glueFile = m.RUNTIME.wasm.glue;
    const reg = (f) => m.REGISTRY_FILES.find((x) => x.sha256 === f.sha256);
    const blobOf = (f) => new Blob([runtimeBytes.get(f.sha256)]);

    /* -- The sealed round trip ---------------------------------------------------------------------------------------------- */
    {
      const put = await m.uploadFiles(A.studio, [wasmFile, mainFile, glueFile].map((f) => ({ file: reg(f), blob: async () => blobOf(f) })), rulesNow());
      const copy = A.studio.copies().find((c) => c.doc.sha256 === wasmFile.sha256);
      const back = copy === undefined ? null : await A.studio.read(copy);
      const same = back !== null && sha256(back) === wasmFile.sha256 && back.length === wasmFile.bytes;
      row('upload → download through the sealed pieces: identical bytes (14.8 MB, several pieces)', same ? `identical, ${copy.doc.file.pieces} pieces` : 'differs', '', 'identical, > 1 piece', same && copy.doc.file.pieces > 1);
      row('upload run: three runtime files into one studio', `${put.uploaded.length} uploaded, ${put.already.length} already`, '', '3, 0', put.uploaded.length === 3 && put.already.length === 0);
      const doc = copy === undefined ? null : m.readModelFile(copy.doc);
      const docBytes = JSON.stringify(copy?.doc ?? {}).length;
      row('the entry: kind model, id, name, bytes, SHA-256, registry version, uploaded at — no file bytes', doc !== null && doc.registry === m.REGISTRY_VERSION && docBytes < 2048 ? `readable, ${docBytes} B` : 'no', '', 'readable, < 2 KB', doc !== null && doc.registry === m.REGISTRY_VERSION && docBytes < 2048);
      const sealed = A.svc.files.get(copy.doc.file.file);
      const plain = runtimeBytes.get(wasmFile.sha256);
      let leak = 0;
      for (const at of [0, 4096, 1 << 20, 5_000_000, plain.length - 64]) if (Buffer.from(sealed).indexOf(plain.subarray(at, at + 64)) >= 0) leak += 1;
      row('the service holds ciphertext: no 64-byte run of the file in what it stores', leak === 0 ? 'none found' : `${leak} found`, '', 'none (5 probes)', leak === 0);
      row('what the service stores for 14.8 MB (head + 48 B per piece)', MB(sealed.length), 'MB', `≤ sealedBytes ${MB(m.sealedBytes(plain.length))} MB`, sealed.length <= m.sealedBytes(plain.length));
    }
    {
      const svc = memService();
      const key = randomBytes(32);
      const keys = { newest: { epoch: 3, key: new Uint8Array(key) }, keyOf: async (e) => (e === 3 ? new Uint8Array(key) : undefined) };
      const data = randomBytes(3_500_000);
      const blob = new Blob([data]);
      let state = null;
      svc.ctl.failAt = 3;
      let failed = false;
      try { await m.putSealed(svc.t, keys, blob, { name: 'x.bin', type: 'application/octet-stream' }, null, { onState: (s) => { state = s; } }); } catch { failed = true; }
      const before = svc.ctl.puts;
      svc.ctl.drop.add(4);
      const done = await m.putSealed(svc.t, keys, blob, { name: 'x.bin', type: 'application/octet-stream' }, state, { onState: (s) => { state = s; } });
      const after = svc.ctl.puts - before;
      const back = await m.getSealed(svc.t, keys.keyOf, done);
      const same = sha256(back) === sha256(data);
      const resumed = failed && done.fileId === state.fileId && after === done.pieces + 1 - 2 + 1;
      row('an interrupted upload goes on: only the missing parts are sent, lost parts again', `${failed ? 'stopped' : 'did not stop'}, then ${after} parts for ${done.pieces + 1}`, '', `stopped, then ${done.pieces + 1 - 2 + 1} (2 kept, 1 lost and resent)`, resumed);
      row('round trip of 3.5 MB in pieces after the interruption: identical bytes', same ? `identical, ${done.pieces} pieces` : 'differs', '', 'identical', same && done.pieces > 1);
    }
    {
      /* The adapter keeps where an upload stands on this device and resumes it. */
      const C = studioOf('Kantorei');
      C.svc.ctl.failAt = 6;
      let threw = false;
      try { await C.studio.add(reg(wasmFile), blobOf(wasmFile), {}); } catch { threw = true; }
      const half = C.studio.halfway(wasmFile.sha256);
      const puts = C.svc.ctl.puts;
      const copy = await C.studio.add(reg(wasmFile), blobOf(wasmFile), {});
      const again = C.svc.ctl.puts - puts;
      const back = await C.studio.read(copy);
      const ok = threw && half && !C.studio.halfway(wasmFile.sha256) && again === copy.doc.file.pieces + 1 - 5 && sha256(back) === wasmFile.sha256;
      row('a studio resumes its own interrupted upload (kept on this device)', `${threw ? 'stopped' : '—'}, halfway ${half}, then ${again} of ${copy.doc.file.pieces + 1} parts`, '', `stopped, true, then ${copy.doc.file.pieces + 1 - 5}`, ok);
    }

    /* -- No duplicates ------------------------------------------------------------------------------------------------------ */
    {
      const before = A.store.all().filter((e) => e.kind === m.MODEL).length;
      const r = await m.uploadFiles(A.studio, [{ file: reg(wasmFile), blob: async () => blobOf(wasmFile) }, { file: reg(wasmFile), blob: async () => blobOf(wasmFile) }], rulesNow());
      const after = A.store.all().filter((e) => e.kind === m.MODEL).length;
      row('the same file again into the same studio: not stored twice', `${r.uploaded.length} uploaded, ${r.already.length} already, entries ${before} → ${after}`, '', '0, 1, unchanged', r.uploaded.length === 0 && r.already.length === 1 && after === before);
      /* Two devices at once: two entries of one file — the older counts, removal takes both with their files. */
      const D = studioOf('Doppel');
      await D.studio.add(reg(glueFile), blobOf(glueFile), {});
      const first = D.studio.copies()[0];
      await D.store.save(m.saveOf('dup-entry', m.MODEL, { ...first.doc, uploadedAt: '2027-01-01T00:00:00.000Z', file: { ...first.doc.file, file: 'other-file' } }));
      const idx = m.studioIndex(D.store).models.get(glueFile.sha256);
      const n = await D.studio.remove(new Set([glueFile.sha256]));
      const ok = idx?.id === first.entryId && n === 2 && D.studio.copies().length === 0 && D.store.removed.length === 2;
      row('two entries of one file (two devices at once): the older counts; removal takes both and their files', `older ${idx?.id === first.entryId}, removed ${n} entries, ${D.store.removed.length} files`, '', 'true, 2, 2', ok);
    }

    /* -- The load order ----------------------------------------------------------------------------------------------------- */
    {
      clearCache(); resetHits();
      const got = await m.loadFileFrom(wasmFile, undefined, reader);
      const cachedNow = await m.isCached(wasmFile);
      row('load order: nothing on the origin → the account (pieces, opened, checked, cached)', `${got.from}, ${sha256(new Uint8Array(got.bytes)) === wasmFile.sha256 ? 'identical' : 'differs'}, cached ${cachedNow}`, '', 'account, identical, true', got.from === 'account' && cachedNow && sha256(new Uint8Array(got.bytes)) === wasmFile.sha256);
      resetHits();
      const readsBefore = A.reads();
      const again = await m.loadFileFrom(wasmFile, undefined, reader);
      row('load order: a cache hit fetches nothing', `${again.from}, ${origin.hits.length} requests, ${A.reads() - readsBefore} account reads`, '', 'cache, 0, 0', again.from === 'cache' && origin.hits.length === 0 && A.reads() === readsBefore);
      clearCache(); resetHits();
      origin.files.set(`/cantorium/models/${mainFile.name}`, runtimeBytes.get(mainFile.sha256));
      const readsB = A.reads();
      const o = await m.loadFileFrom(mainFile, undefined, reader);
      row('load order: the origin wins over the account', `${o.from}, ${A.reads() - readsB} account reads`, '', 'origin, 0', o.from === 'origin' && A.reads() === readsB);
      origin.files.clear();
      clearCache();
      let key = null;
      try { await m.loadFileFrom(m.RUNTIME.webgpu.glue, undefined, reader); } catch (e) { key = e.key; }
      row('load order: in none of the three → notInstalled (install from file or upload is offered)', key ?? 'loaded', '', 'notInstalled', key === 'notInstalled');
    }

    /* -- A wrong hash ------------------------------------------------------------------------------------------------------- */
    {
      clearCache();
      const bad = Buffer.from(runtimeBytes.get(mainFile.sha256));
      bad[1000] ^= 0xff;
      origin.files.set(`/cantorium/models/${mainFile.name}`, bad);
      let key = null;
      try { await m.loadFileFrom(mainFile, undefined, null); } catch (e) { key = e.key; }
      const kept = await m.isCached(mainFile);
      row('a wrong file from the origin: refused (verifyFailed), not cached', `${key ?? 'loaded'}, cached ${kept}`, '', 'verifyFailed, false', key === 'verifyFailed' && !kept);
      origin.files.clear();
      /* A copy in the account whose bytes are not the registry file's. */
      const E = studioOf('Falsch');
      const fake = reg(m.RUNTIME.webgpu.main);
      const wrongBytes = Buffer.from(runtimeBytes.get(fake.sha256));
      wrongBytes[7] ^= 0x55;
      await E.studio.add(fake, new Blob([wrongBytes]), {});
      const r2 = m.accountReader(async () => [E.studio], rulesNow);
      let key2 = null;
      try { await m.loadFileFrom(fake, undefined, r2); } catch (e) { key2 = e.key; }
      const kept2 = await m.isCached(fake);
      row('a wrong copy in the account: refused (verifyFailed), not cached', `${key2 ?? 'loaded'}, cached ${kept2}`, '', 'verifyFailed, false', key2 === 'verifyFailed' && !kept2);
    }

    /* -- The NC switch ------------------------------------------------------------------------------------------------------ */
    {
      const nc = m.REGISTRY_FILES.find((f) => f.owner === 'pc-nsf-hifigan');
      const N = studioOf('Vocoder');
      /* An entry for the NC file (its bytes are not needed for this). */
      await N.store.save(m.saveOf('nc-entry', m.MODEL, m.copyDoc(nc, { fileId: 'nc-file', epoch: 1, piece: 1 << 20, pieces: 57 }, 'lib-Vocoder')));
      const rNc = m.accountReader(async () => [N.studio], rulesNow);
      const on = await rNc.find(nc);
      m.writeSettings({ ...DEFAULT, backend: 'wasm', allowNonCommercial: false });
      const off = await rNc.find(nc);
      let key = null;
      try { await m.ensureLocal('pc-nsf-hifigan', 'wasm'); } catch (e) { key = e.key; }
      const up = await m.uploadFiles(A.studio, [{ file: nc, blob: async () => new Blob([randomBytes(16)]) }], rulesNow());
      m.writeSettings({ ...DEFAULT, backend: 'wasm' });
      row('NC switch off: the account copy of an NC model is not offered', `${on !== null ? 'found' : 'missing'} with NC on, ${off === null ? 'hidden' : 'offered'} with NC off`, '', 'found, hidden', on !== null && off === null);
      row('NC switch off: an NC model is not loaded (ncOff) nor uploaded', `${key ?? 'loaded'}, ${up.uploaded.length + up.already.length} taken`, '', 'ncOff, 0', key === 'ncOff' && up.uploaded.length + up.already.length === 0);
    }

    /* -- Phones ------------------------------------------------------------------------------------------------------------- */
    {
      const offered = m.MODELS.filter((x) => x.available && m.offeredHere(x, true)).map((x) => x.id);
      const gpu = m.MODELS.filter((x) => x.backend === 'webgpu' && m.offeredHere(x, true)).map((x) => x.id);
      row('phone: the models offered', offered.join(', '), '', 'swiftf0, crepe-tiny, deepfilternet3 (CPU, ≤ 20 MB)', gpu.length === 0 && offered.join() === 'swiftf0,crepe-tiny,deepfilternet3');
      const G = studioOf('Telefon');
      await G.store.save(m.saveOf('gpu-runtime', m.MODEL, m.copyDoc(reg(m.RUNTIME.webgpu.wasm), { fileId: 'g', epoch: 1, piece: 1 << 20, pieces: 28 }, 'lib-Telefon')));
      await G.store.save(m.saveOf('cpu-runtime', m.MODEL, m.copyDoc(reg(m.RUNTIME.wasm.wasm), { fileId: 'c', epoch: 1, piece: 1 << 20, pieces: 15 }, 'lib-Telefon')));
      m.deviceIs(true);
      const rPhone = m.accountReader(async () => [G.studio], rulesNow);
      const gpuCopy = await rPhone.find(m.RUNTIME.webgpu.wasm);
      const cpuCopy = await rPhone.find(m.RUNTIME.wasm.wasm);
      let key = null;
      try { await m.ensureLocal('rmvpe', 'wasm'); } catch (e) { key = e.key; }
      const build = await m.runtimeBuild();
      m.deviceIs(false);
      row('phone: no WebGPU model and no WebGPU runtime build from the account', `rmvpe ${key ?? 'loaded'}, webgpu build ${gpuCopy === null ? 'hidden' : 'offered'}, wasm build ${cpuCopy === null ? 'hidden' : 'offered'}, runtime ${build}`, '', 'notOnPhone, hidden, offered, wasm', key === 'notOnPhone' && gpuCopy === null && cpuCopy !== null && build === 'wasm');
    }

    /* -- Asking before a large first download ------------------------------------------------------------------------------- */
    {
      clearCache(); resetHits();
      const fcpe = m.filesOfOwner('fcpe');
      for (const f of [...fcpe, ...m.runtimeFiles('wasm')]) origin.files.set(`/cantorium/models/${f.name}`, { head: f.bytes });
      let key = null;
      try { await m.ensureLocal('fcpe', 'wasm'); } catch (e) { key = e.key; }
      const offer = m.fetchingNow().offers.find((o) => o.model === 'fcpe');
      row('a first download above 20 MB asks first (askFirst, the offer names the size), fetches nothing', `${key ?? 'loaded'}, offer ${offer === undefined ? 'none' : `${MB(offer.bytes)} MB`}, ${origin.gets('/cantorium/')} downloads`, '', 'askFirst, ~62.7 MB, 0', key === 'askFirst' && offer !== undefined && offer.bytes > m.ASK_ABOVE && origin.gets('/cantorium/') === 0);
      const before = await m.usableNow('fcpe');
      m.allowFetch('fcpe');
      const after = await m.usableNow('fcpe');
      row('after a yes on this device the model counts as usable (it then loads by itself)', `${before} → ${after}`, '', 'false → true', before === false && after === true);
      origin.files.clear();
    }
    {
      clearCache(); resetHits();
      /* The model's own files in the cache, the runtime nowhere: the panel and the loader name the runtime, not the model. */
      const swiftFile = m.filesOfOwner('swiftf0')[0];
      await (await globalThis.caches.open('x')).put(m.fileUrl(swiftFile.name), new Response(new Uint8Array(swiftFile.bytes), { headers: { 'X-Sha256': swiftFile.sha256 } }));
      const empty = m.accountReader(async () => [], rulesNow);
      m.setAccountSource(() => empty);
      let key = null, which = null;
      try { await m.ensureLocal('swiftf0', 'webgpu'); } catch (e) { key = e.key; which = e.file; }
      m.setAccountSource(() => reader);
      row('model here, runtime build missing: runtimeMissing (not notInstalled), naming the build', `${key ?? 'loaded'} (${which})`, '', 'runtimeMissing (webgpu)', key === 'runtimeMissing' && which === 'webgpu');
    }

    /* -- Room in the studio ------------------------------------------------------------------------------------------------- */
    {
      const F = studioOf('Klein');
      const small = { ...F.studio, space: async () => ({ used: 9_000_000, quota: 20_000_000 }) };
      const puts = F.svc.ctl.puts;
      let err = null;
      try { await m.uploadFiles(small, [{ file: reg(wasmFile), blob: async () => blobOf(wasmFile) }], rulesNow()); } catch (e) { err = e; }
      const ok = err instanceof m.AccountFull && err.needed >= wasmFile.bytes && F.svc.ctl.puts === puts;
      row('too little room in the studio: refused before anything goes up, naming the size needed', ok ? `AccountFull: needs ${MB(err.needed)} MB, ${MB(err.quota - err.used)} MB free` : String(err), '', `AccountFull ≥ ${MB(wasmFile.bytes)} MB, 0 parts`, ok);
    }

    /* -- Network off after the first load ---------------------------------------------------------------------------------- */
    {
      clearCache(); resetHits();
      if (swiftBytes !== null) {
        await m.uploadFiles(B.studio, [{ file: reg(swift), blob: async () => new Blob([swiftBytes]) }], rulesNow());
        /* The runtime from file, the weights from the account (≤ 20 MB: no question). */
        await m.installFromFiles(m.runtimeFiles('wasm').map((f) => fileOf(f, runtimeBytes.get(f.sha256))));
        await m.ensureLocal('swiftf0', 'wasm');
        const firstFrom = (await m.isCached(swift)) ? 'cached' : 'not cached';
        origin.state.offline = true;
        B.svc.ctl.failAt = B.svc.ctl.puts + 1;
        resetHits();
        const readsB = B.reads();
        let ok = true;
        try { await m.ensureLocal('swiftf0', 'wasm'); for (const f of [...m.runtimeFiles('wasm'), swift]) if ((await m.loadFileFrom(f, undefined, reader)).from !== 'cache') ok = false; } catch { ok = false; }
        origin.state.offline = false;
        B.svc.ctl.failAt = null;
        row('network off after the first load: the model and its runtime come from the cache, nothing asked', `${firstFrom}, ${ok ? 'all from cache' : 'failed'}, ${origin.hits.length} requests, ${B.reads() - readsB} account reads`, '', 'cached, all from cache, 0, 0', firstFrom === 'cached' && ok && origin.hits.length === 0 && B.reads() === readsB);
      } else row('network off after the first load', 'SwiftF0 not installed', '', 'node scripts/cantorium-models.mjs', null);
    }
  } finally {
    globalThis.fetch = real.fetch;
    if (real.caches === undefined) delete globalThis.caches; else globalThis.caches = real.caches;
    if (real.localStorage === undefined) delete globalThis.localStorage; else Object.defineProperty(globalThis, 'localStorage', real.localStorage);
  }

  rows.push(...await inBrowser(kit));
  return rows;
}

/* -- In Edge: the worker ------------------------------------------------------------------------------------------------------- */

const PAGE = (app) => `
import { installFromFiles, isCached } from '${app}cantorium/models/loader';
import { accountReader, copyDoc, type ModelStudio, type StudioCopy } from '${app}cantorium/models/account';
import { getSealed, putSealed, type PieceTransport } from '${app}cantorium/models/sealedPieces';
import { deviceIs, setAccountSource } from '${app}cantorium/models/fetching';
import { prepareModel, trackF0Model } from '${app}cantorium/models/ortClient';
import { DEFAULT_MODEL_SETTINGS, readSettings, writeSettings } from '${app}cantorium/models/settings';
import { filesOfOwner, runtimeFiles } from '${app}cantorium/models/registry';
import type { OrtReply } from '${app}cantorium/models/ortProtocol';

const w = window as any;

/** A studio of the account in this page: the sealed pieces in memory, opened with a key only this page holds. */
function memStudio(): ModelStudio & { reads: number } {
  const files = new Map<string, Uint8Array>();
  const parts = new Map<string, Map<number, Uint8Array>>();
  const t: PieceTransport = {
    async putPart(id, n, sealed) { if (!parts.has(id)) parts.set(id, new Map()); parts.get(id)!.set(n, sealed.slice()); },
    async finish(id, _e, count) {
      const p = parts.get(id)!; let size = 0;
      for (let n = 0; n < count; n++) size += p.get(n)!.length;
      const out = new Uint8Array(size); let at = 0;
      for (let n = 0; n < count; n++) { out.set(p.get(n)!, at); at += p.get(n)!.length; }
      files.set(id, out); return { missing: [] };
    },
    async range(id, from, length) { return files.get(id)!.slice(from, from + length); }
  };
  const key = crypto.getRandomValues(new Uint8Array(32));
  const keyOf = async (e: number) => (e === 1 ? key : undefined);
  const copies: StudioCopy[] = [];
  const s = {
    libraryId: 'lib-page', name: 'Chor', writes: true, reads: 0,
    copies: () => copies, async refresh() {},
    async add(file, blob) {
      const sealed = await putSealed(t, { newest: { epoch: 1, key }, keyOf }, blob, { name: file.name, type: 'application/octet-stream' }, null);
      const c = { entryId: 'e' + copies.length, doc: copyDoc(file, sealed, 'lib-page') };
      copies.push(c); return c;
    },
    async read(copy) { s.reads += 1; return getSealed(t, keyOf, { fileId: copy.doc.file.file, epoch: copy.doc.epoch }); },
    async remove() { return 0; }, async space() { return null; }, halfway: () => false
  } as ModelStudio & { reads: number };
  return s;
}

const tone = (hz: number, seconds: number, sr: number): Float32Array => {
  const x = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < x.length; i++) x[i] = 0.4 * Math.sin(2 * Math.PI * hz * i / sr) + 0.15 * Math.sin(4 * Math.PI * hz * i / sr);
  return x;
};
const medianVoiced = (cents: Float32Array, voiced: Float32Array): { median: number; n: number } => {
  const v: number[] = [];
  for (let i = 0; i < cents.length; i++) if (voiced[i]! > 0.5 && Number.isFinite(cents[i])) v.push(cents[i]!);
  v.sort((a, b) => a - b);
  return { median: v.length === 0 ? NaN : v[Math.floor(v.length / 2)]!, n: v.length };
};

w.__t = {
  async first() {
    writeSettings({ ...DEFAULT_MODEL_SETTINGS, backend: 'wasm' });
    deviceIs(false);
    /* ONNX Runtime from "picked files" (fetched here from a fixture path, not from cantorium/models/ — that path is empty). */
    const picked = await Promise.all(runtimeFiles('wasm').map(async (f) => new File([await (await fetch('/fixture/' + f.name)).blob()], f.name.split('/').pop()!)));
    const inst = await installFromFiles(picked);
    /* SwiftF0's weights into a studio of the account. */
    const file = filesOfOwner('swiftf0')[0]!;
    const studio = memStudio();
    await studio.add(file, await (await fetch('/fixture/' + file.name)).blob(), {});
    setAccountSource(() => accountReader(async () => [studio], () => ({ settings: readSettings(), phone: false })));
    const before = await isCached(file);
    const info = await prepareModel('swiftf0');
    const r = await trackF0Model('swiftf0', tone(220, 2, 48000), 48000, 440);
    const m = medianVoiced(r.track.cents, r.track.voiced);
    return { installed: inst.installed.length, unmatched: inst.unmatched, before, after: await isCached(file), reads: studio.reads, build: info.build, ...m };
  },
  startWorker() { w.__w2 = new Worker(new URL('./ort.worker.ts', import.meta.url), { type: 'module' }); return true; },
  async second() {
    const worker: Worker = w.__w2;
    let id = 100;
    const ask = (job: object, transfer: Transferable[] = []) => new Promise<OrtReply>((resolve, reject) => {
      const me = ++id;
      const on = (e: MessageEvent<OrtReply>) => {
        if (e.data.id !== me || e.data.progress !== undefined) return;
        worker.removeEventListener('message', on);
        if (e.data.error !== undefined) reject(new Error(e.data.error.message)); else resolve(e.data);
      };
      worker.addEventListener('message', on);
      worker.postMessage({ ...job, id: me }, transfer);
    });
    await ask({ op: 'prepare', model: 'swiftf0', backend: 'wasm', build: 'wasm' });
    const audio = tone(220, 2, 48000);
    const r = await ask({ op: 'f0', model: 'swiftf0', audio, sr: 48000, a4: 440 }, [audio.buffer]);
    return medianVoiced(r.track!.cents, r.track!.voiced);
  }
};
w.__ready = true;
`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8' };

async function inBrowser(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1') { row('in Edge: SwiftF0 from file + account in the worker, then offline', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  const exe = findBrowser();
  if (exe === null) { row('in Edge: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }
  const modelsDir = join(kit.FRONTEND, 'public', 'cantorium', 'models');
  if (!existsSync(join(modelsDir, 'swiftf0', 'model.onnx'))) { row('in Edge: SwiftF0 in the worker', 'not installed', '', 'node scripts/cantorium-models.mjs', null); return rows; }
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-models-account-'));
  const profile = await mkdtemp(join(tmpdir(), 'cantorium-models-account-edge-'));
  const dist = join(kit.FRONTEND, 'node_modules', 'onnxruntime-web', 'dist');
  const log = [];
  const mode = { offline: false };
  let server = null, proc = null, ws = null;
  try {
    await writeFile(join(dir, 'page.ts'), PAGE(kit.APP));
    const common = { bundle: true, format: 'esm', platform: 'browser', logLevel: 'error', nodePaths: [join(kit.FRONTEND, 'node_modules')], target: 'es2022', jsx: 'automatic',
      define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }) } };
    await build({ ...common, entryPoints: [join(dir, 'page.ts')], outfile: join(dir, 'page.js') });
    await build({ ...common, entryPoints: [join(kit.APP, 'cantorium/models/ort.worker.ts')], outfile: join(dir, 'ort.worker.ts') });
    await writeFile(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/page.js"></script></body></html>');

    server = createServer(async (req, res) => {
      const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
      log.push({ path, offline: mode.offline });
      if (mode.offline) { res.writeHead(503); res.end(); return; }
      /* The app's own model path is empty — like the live site. */
      if (path.startsWith('/cantorium/models/')) { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end('<!doctype html>'); return; }
      let file;
      if (path.startsWith('/fixture/ort/')) file = join(dist, path.slice('/fixture/ort/'.length));
      else if (path.startsWith('/fixture/')) file = join(modelsDir, path.slice('/fixture/'.length));
      else file = join(dir, path === '/' ? 'index.html' : path.slice(1));
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(body);
      } catch { res.writeHead(404); res.end(); }
    });
    const url = await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}/`)));

    const port = 9300 + Math.floor(Math.random() * 600);
    proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=800,600', 'about:blank'], { stdio: 'ignore' });
    let ver = null;
    for (let i = 0; i < 80 && ver === null; i += 1) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
    if (ver === null) throw new Error('browser did not start');
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page');
    ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const waiting = new Map();
    const problems = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') problems.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300));
      if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    });
    const send = (method, params = {}) => new Promise((resolve) => { id += 1; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expr, ms = 120000) => {
      const late = new Promise((r) => setTimeout(() => r({ late: true }), ms));
      const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), late]);
      if (r?.late === true) { problems.push(`timeout: ${expr}`); return undefined; }
      if (r?.result?.exceptionDetails) { problems.push(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return undefined; }
      return r?.result?.result?.value;
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Page.navigate', { url });
    for (const end = Date.now() + 30000; Date.now() < end;) { if (await evaluate('window.__ready === true', 5000)) break; await sleep(100); }

    const want = 5700;
    const first = await evaluate('window.__t.first()');
    const originModels = log.filter((l) => l.path.startsWith('/cantorium/models/')).length;
    const ok1 = first !== undefined && first.installed === 3 && first.before === false && first.after === true && first.reads === 1 && first.build === 'wasm' && Math.abs(first.median - want) <= 20 && first.n > 100;
    row('Edge, origin empty: runtime from file, SwiftF0 from the account → f0 in the worker (220 Hz)',
      first === undefined ? `failed: ${problems.slice(-1)[0] ?? ''}` : `${first.installed} runtime files, ${first.reads} account read, cached ${first.after}, ${(first.median - want).toFixed(1)} ct over ${first.n} frames`,
      '', '3, 1, true, |error| ≤ 20 ct', ok1);
    row('Edge: requests to cantorium/models/ on the origin (all 404, the page still runs)', originModels, '', 'any; nothing served there', null);

    await evaluate('window.__t.startWorker()');
    for (const end = Date.now() + 10000; Date.now() < end && log.filter((l) => l.path === '/ort.worker.ts').length < 2;) await sleep(100);
    await sleep(500);
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    mode.offline = true;
    const mark = log.length;
    const second = await evaluate('window.__t.second()');
    const during = log.length - mark;
    const ok2 = second !== undefined && Math.abs(second.median - want) <= 20 && second.n > 100 && during === 0;
    row('Edge, network off: a new worker runs SwiftF0 from the cache, no request at all',
      second === undefined ? `failed: ${problems.slice(-1)[0] ?? ''}` : `${(second.median - want).toFixed(1)} ct over ${second.n} frames, ${during} requests`, '', '|error| ≤ 20 ct, 0 requests', ok2);
  } catch (e) {
    row('Edge: the worker check', `failed: ${e instanceof Error ? e.message : String(e)}`, '', 'runs', false);
  } finally {
    try { ws?.close(); } catch { /* gone */ }
    if (proc !== null) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill();
    }
    server?.close();
    await sleep(500);
    for (let i = 0; i < 20; i += 1) { try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(500); } }
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
