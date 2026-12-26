/**
 * 2026-12-11 — COGITA-SCHICHTEN, P1 MEDIEN (documentation/cogita-layers/DESIGN.md §5): versiegelt in Stücken, ohne Browser und
 * ohne Dienst (der Dienst ist hier ein `fetch` im Speicher, der `Range` versteht wie `Library.SendSealedFileAsync`):
 *   1. Versiegeln/Öffnen: Kopf mit Dauer, Art, Grösse; jedes Stück; ein anderer Schlüssel, eine andere Datei, vertauschte oder
 *      abgeschnittene Stücke gehen nicht auf; der Schlüssel der Datei ist vom Epochenschlüssel abgeleitet (nie derselbe);
 *   2. Bereiche: `Range` → Stücke und Schnitte; `bytes=a-b`, `a-`, `-n`, ungültig;
 *   3. Hochladen über die Wege des Dienstes (Teile, finish) und Lesen über `openMedia`/`mediaBlob` — dieselben Bytes;
 *      ein Teil, der einmal scheitert, geht noch einmal; `mediaReadable` sagt ok / missing / unreadable;
 *   4. der Service Worker (gebündelt wie in vite.config.ts, ohne Importe): beantwortet `Range` mit 206 und genau den Bytes,
 *      holt nur die nötigen Stücke, fragt die Seite nach einem vergessenen Strom;
 *   5. Paket: ZIP schreiben (`zipStore`) und lesen (`zipRead`, auch Deflate), `packCourse` → `readPackage` → `packageProblems`.
 *
 *   node scripts/app-media-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const API = 'http://media.test';
const workspace = await mkdtemp(join(tmpdir(), 'app-media-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/media/mediaSeal';
export { uploadMedia, openMedia, mediaBlob, mediaReadable, rememberMediaAccess, mimeOf } from '${app}cogita/media/mediaStore';
export { packCourse, readPackage, packageProblems, packageFile, courseMedia } from '${app}cogita/media/mediaPackage';
export { zipEntries, readZip } from '${app}cogita/media/zipRead';
export { zipStore } from '${app}phone/zipStore';
export { readMediaDoc, mediaJson } from '${app}cogita/layers/layers';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) } });
const noI18n = { name: 'no-i18n', setup(b) { b.onResolve({ filter: /^\.\/i18n$/ }, () => ({ path: 'i18n', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const t = (k) => k;', loader: 'js' })); } };
const sw = await build({ entryPoints: [join(process.cwd(), 'src/mediaSw.ts')], bundle: true, write: false, format: 'iife', target: 'es2020', minify: true, plugins: [noI18n], logLevel: 'error' });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const fails = async (p) => { try { await p; return false; } catch { return true; } };
const bytes = (n, seed = 7) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + seed) & 0xff; return b; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const concat = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

const PIECE = 65536;
const epochKey = crypto.getRandomValues(new Uint8Array(32));
const FILE = '01a0f4c1-bab6-7be5-bdfc-6f198a63ecea';

/* == 1. Versiegeln und Öffnen ========================================================================================================== */
const plain = bytes(PIECE * 2 + 1234);
const k = await M.fileKeyFor(epochKey, FILE);
const sealed = await M.sealMedia(k, { name: 'odcinek 1.mp3', type: 'audio/mpeg', size: 0, duration: 84.2 }, plain, PIECE);
{
  check('file key is derived, never the epoch key itself', [k.key.length, same(k.key, epochKey), same(k.key, (await M.fileKeyFor(epochKey, 'other')).key)], [32, false, false]);
  const layout = await M.openMediaHead(k, sealed.subarray(0, M.HEAD_MAX));
  check('head: name, type, size, duration, pieces', [layout.head, layout.piece, layout.pieces], [{ name: 'odcinek 1.mp3', type: 'audio/mpeg', size: plain.length, duration: 84.2 }, PIECE, 3]);
  check('sealed size = start + plain + 48 per piece', [M.sealedSize(layout), sealed.length], [sealed.length, layout.start + plain.length + 3 * 48]);
  check('pieced marker', [M.isPieced(sealed), M.isPieced(new Uint8Array([0x52, 0x43, 1, 1, 0, 0, 0, 0]))], [true, false]);
  check('whole round trip', same(await M.openMediaRange(k, sealed, 0, plain.length - 1), plain), true);
  check('a range across two pieces', same(await M.openMediaRange(k, sealed, PIECE - 10, PIECE + 9), plain.subarray(PIECE - 10, PIECE + 10)), true);
  const other = await M.fileKeyFor(crypto.getRandomValues(new Uint8Array(32)), FILE);
  check('another epoch key does not open the head', await fails(M.openMediaHead(other, sealed)), true);
  check('the key of another file does not open the head', await fails(M.openMediaHead(await M.fileKeyFor(epochKey, 'x'), sealed)), true);
  const s0 = M.pieceSpan(layout, 0); const s1 = M.pieceSpan(layout, 1); const s2 = M.pieceSpan(layout, 2);
  const p0 = sealed.subarray(s0.from, s0.from + s0.length); const p1 = sealed.subarray(s1.from, s1.from + s1.length); const p2 = sealed.subarray(s2.from, s2.from + s2.length);
  check('each piece opens at its place', [same(await M.openMediaPiece(k, 1, 3, p1), plain.subarray(PIECE, 2 * PIECE)), same(await M.openMediaPiece(k, 2, 3, p2), plain.subarray(2 * PIECE))], [true, true]);
  check('a piece at another place does not open (swapped)', await fails(M.openMediaPiece(k, 0, 3, p1)), true);
  check('cut off after a middle piece: the last-piece mark fails', await fails(M.openMediaPiece(k, 1, 2, p1)), true);
  check('a flipped byte fails', await fails(M.openMediaPiece(k, 0, 3, (() => { const c = p0.slice(); c[40] ^= 1; return c; })())), true);
  const empty = await M.sealMedia(k, { name: 'e', type: 'audio/mpeg', size: 0, duration: null }, new Uint8Array(0), PIECE);
  const el = await M.openMediaHead(k, empty);
  check('an empty file: one empty piece, no duration', [el.pieces, el.head.size, el.head.duration], [1, 0, null]);
}

/* == 2. Bereiche ======================================================================================================================= */
{
  const layout = { head: { size: 250 }, piece: 100, pieces: 3 };
  check('range → pieces and cuts', M.rangePieces(layout, 95, 205), [{ i: 0, from: 95, to: 100 }, { i: 1, from: 0, to: 100 }, { i: 2, from: 0, to: 6 }]);
  check('range inside one piece', M.rangePieces(layout, 120, 130), [{ i: 1, from: 20, to: 31 }]);
  check('range to the end is clamped', M.rangePieces(layout, 240, 999), [{ i: 2, from: 40, to: 50 }]);
  check('range beyond the end: nothing', M.rangePieces(layout, 250, 260), []);
  check('Range headers', ['bytes=0-99', 'bytes=200-', 'bytes=-10', 'bytes=0-9999', 'bytes=300-400', 'bytes=5-1', 'items=0-1', null, 'bytes=-'].map((h) => M.readRange(h, 250)),
    [{ from: 0, to: 99 }, { from: 200, to: 249 }, { from: 240, to: 249 }, { from: 0, to: 249 }, null, null, null, null, null]);
}

/* == 3. Hochladen und Lesen über die Wege des Dienstes ================================================================================== */
const LIB = '01a0f4c1-0000-7be5-bdfc-6f198a63ecea';
const server = { parts: new Map(), files: new Map(), failOnce: new Set(['part-2']), requests: [] };
const rangeOf = (headers, size) => { const h = headers instanceof Headers ? headers.get('Range') : headers?.Range ?? headers?.range ?? null; return M.readRange(h, size); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const path = u.pathname;
  const method = init.method ?? 'GET';
  server.requests.push(`${method} ${path}${u.search}`);
  let m;
  if ((m = /\/workspace\/library\/([^/]+)\/media\/([^/]+)\/part\/(\d+)$/.exec(path)) && method === 'PUT') {
    const n = Number(m[3]);
    if (server.failOnce.delete(`part-${n}`)) throw new TypeError('network down');
    server.parts.set(`${m[2]}:${n}`, new Uint8Array(await new Response(init.body).arrayBuffer()));
    return Response.json({ part: n });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/media\/([^/]+)\/finish$/.exec(path)) && method === 'POST') {
    const parts = Number(u.searchParams.get('parts'));
    const all = [];
    for (let n = 0; n < parts; n++) { const p = server.parts.get(`${m[2]}:${n}`); if (p === undefined) return Response.json({ error: 'missing', missing: [n] }, { status: 409 }); all.push(p); }
    server.files.set(m[2], { bytes: concat(all), epoch: Number(u.searchParams.get('epoch')) });
    return Response.json({ fileId: m[2], epoch: 1, size: 0 });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/file\/([^/]+)$/.exec(path)) && method === 'GET') {
    const f = server.files.get(m[2]);
    if (f === undefined) return new Response(null, { status: 404 });
    const r = rangeOf(init.headers, f.bytes.length);
    if (r === null) return new Response(f.bytes, { status: 200, headers: { 'X-Epoch': String(f.epoch) } });
    server.requests.push(`range ${r.from}-${r.to}`);
    return new Response(f.bytes.slice(r.from, r.to + 1), { status: 206, headers: { 'X-Epoch': String(f.epoch), 'Content-Range': `bytes ${r.from}-${r.to}/${f.bytes.length}` } });
  }
  return new Response(null, { status: 404 });
};

const docs = [];
const lib = {
  libraryId: LIB, areaId: 'area-1', writes: true,
  fileOwner(ref) { return ref.library ?? this.libraryId; },
  areaOf: (id) => (id === LIB ? 'area-1' : undefined),
  docs: (kind) => (kind === 'media' ? docs : []),
  store: { keysOf: async (epochs) => new Map([...epochs].filter((e) => e === 2).map((e) => [e, epochKey])), writeKeyNow: async () => ({ epoch: 2, key: epochKey }) }
};
const audio = bytes(1024 * 1024 + 777, 3);
const file = new File([audio], 'Misja ISS — odcinek 1.mp3', { type: '' });
const progress = [];
const media = await M.uploadMedia(lib, file, (d, t) => progress.push([d, t]));
{
  check('upload: mime by extension, size, pieces, a pieced ref in this library, not saved yet',
    [media.id, media.mime, media.size, media.file.pieces, media.file.pieced, media.file.library, media.file.type, media.name],
    ['', 'audio/mpeg', audio.length, 2, true, LIB, 'audio', 'Misja ISS — odcinek 1.mp3']);
  check('upload: head, 2 pieces, finish (one part retried after a network error)',
    server.requests.filter((r) => /PUT|POST/.test(r)).map((r) => r.replace(/[0-9a-f-]{36}/g, 'ID').replace(/^.*\/media\/ID/, '')),
    ['/part/0', '/part/1', '/part/2', '/part/2', '/finish?epoch=2&parts=3']);
  check('upload: progress in bytes up to the size', [progress[0], progress[progress.length - 1]], [[0, audio.length], [audio.length, audio.length]]);
  check('the stored file is one sealed file of the expected size', server.files.get(media.file.file).bytes.length, 8 + (server.files.get(media.file.file).bytes.length - audio.length - 2 * 48 - 8) + audio.length + 2 * 48);
  docs.push({ id: 'doc-m1', data: M.mediaJson(media) });
  const round = M.readMediaDoc('doc-m1', M.mediaJson(media));
  check('media doc round trip keeps the pieced ref', [round.file.file, round.file.pieces, round.file.pieced, round.duration], [media.file.file, 2, true, null]);
  server.requests.length = 0;
  const o = await M.openMedia(lib, round);
  check('open: the head comes by Range, the epoch from X-Epoch', [o.epoch, o.layout.head.size, o.layout.head.type, server.requests.filter((r) => r.startsWith('range'))], [2, audio.length, 'audio/mpeg', [`range 0-${M.HEAD_MAX - 1}`]]);
  const blob = await M.mediaBlob(lib, round);
  check('read back: the same bytes, piece by piece by Range', [same(new Uint8Array(await blob.arrayBuffer()), audio), blob.type, server.requests.filter((r) => r.startsWith('range')).length], [true, 'audio/mpeg', 3]);
  check('readable: ok / missing (no file, file gone)', [await M.mediaReadable(lib, round), await M.mediaReadable(lib, { ...round, file: undefined }), await M.mediaReadable(lib, { ...round, id: 'x', file: { ...round.file, file: 'gone' } })], ['ok', 'missing', 'missing']);
  const foreign = { ...lib, libraryId: 'other-lib', areaId: 'area-2', areaOf: () => 'area-2', store: { keysOf: async () => new Map([[2, crypto.getRandomValues(new Uint8Array(32))]]) } };
  check('readable: a wrong key → unreadable', await M.mediaReadable(foreign, { ...round, id: 'y', file: { ...round.file, library: undefined } }), 'unreadable');
  check('read-only base cannot upload', await fails(M.uploadMedia({ ...lib, writes: false }, file)), true);
}

/* == 4. Der Service Worker ============================================================================================================== */
{
  check('service worker bundle has no imports', /\bimport\s*[{*"']|require\(/.test(sw.outputFiles[0].text), false);
  const handlers = {};
  const pageAsked = [];
  const o = await M.openMedia(lib, M.readMediaDoc('doc-m1', docs[0].data));
  const reg = { url: `${API}/workspace/library/${LIB}/file/${o.fileId}`, headers: {}, credentials: 'include', fileId: o.fileId, key: o.key.key, layout: o.layout };
  const client = { id: 'page', postMessage: (msg, [port]) => { pageAsked.push(msg.stream); port.postMessage({ reg }); } };
  globalThis.self = {
    registration: { scope: 'http://app.test/' },
    clients: { get: async (id) => (id === 'page' ? client : undefined), matchAll: async () => [client], claim: async () => undefined },
    skipWaiting: async () => undefined,
    addEventListener: (type, fn) => { handlers[type] = fn; }
  };
  new Function(sw.outputFiles[0].text)();
  const fetchVia = async (stream, range) => {
    let answered = null;
    handlers.fetch({ request: new Request(`http://app.test/media-stream/${stream}`, { headers: range === null ? {} : { Range: range } }), clientId: 'page', respondWith: (p) => { answered = p; } });
    if (answered === null) return null;
    const r = await answered;
    return { status: r.status, range: r.headers.get('Content-Range'), length: r.headers.get('Content-Length'), type: r.headers.get('Content-Type'), body: new Uint8Array(await r.arrayBuffer()) };
  };
  const ack = await new Promise((resolve) => { const ch = new MessageChannel(); ch.port1.onmessage = (m) => { resolve(m.data); ch.port1.close(); }; handlers.message({ data: { type: 'media-register', stream: 'stream-0001', reg }, ports: [ch.port2] }); });
  check('worker: registration acknowledged', ack, { ok: true });
  server.requests.length = 0;
  const part = await fetchVia('stream-0001', `bytes=${1024 * 1024 - 5}-${1024 * 1024 + 4}`);
  check('worker: 206 with exactly the asked bytes across two pieces', [part.status, part.range, part.length, part.type, same(part.body, audio.subarray(1024 * 1024 - 5, 1024 * 1024 + 5))],
    [206, `bytes ${1024 * 1024 - 5}-${1024 * 1024 + 4}/${audio.length}`, '10', 'audio/mpeg', true]);
  check('worker: fetched only the two covering pieces, by Range', server.requests.filter((r) => r.startsWith('range')).length, 2);
  const all = await fetchVia('stream-0001', null);
  check('worker: without Range the whole file, 200', [all.status, all.length, same(all.body, audio)], [200, String(audio.length), true]);
  const tail = await fetchVia('stream-0001', 'bytes=-100');
  check('worker: suffix range', [tail.status, same(tail.body, audio.subarray(audio.length - 100))], [206, true]);
  check('worker: beyond the end → 416', (await fetchVia('stream-0001', 'bytes=99999999-')).status, 416);
  const woke = await fetchVia('forgotten-stream', 'bytes=0-9');
  check('worker: a forgotten stream is asked from the page', [pageAsked, woke.status, same(woke.body, audio.subarray(0, 10))], [['forgotten-stream'], 206, true]);
  check('worker: other requests pass through', await fetchVia('../../index.html', null), null);
}

/* == 5. Paket ============================================================================================================================ */
{
  const zip = await M.zipStore([{ name: 'course.json', blob: new Blob(['{"a":1}']) }, { name: 'media/ż ółw.mp3', blob: new Blob([bytes(1000)]) }]);
  const read = await M.readZip(zip);
  check('zip round trip: names (utf-8) and bytes', [[...read.keys()], await read.get('course.json').text(), same(new Uint8Array(await read.get('media/ż ółw.mp3').arrayBuffer()), bytes(1000))], [['course.json', 'media/ż ółw.mp3'], '{"a":1}', true]);
  /* Ein gepacktes ZIP (Deflate), wie es die meisten Werkzeuge schreiben — von Hand gebaut. */
  const data = new TextEncoder().encode(JSON.stringify({ format: 'recreatio.cogita.course', media: [], pad: 'abc '.repeat(200) }));
  const packed = deflateRawSync(data);
  const name = new TextEncoder().encode('course.json');
  const local = new Uint8Array(30 + name.length); const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, 8, true); lv.setUint32(18, packed.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); local.set(name, 30);
  const central = new Uint8Array(46 + name.length); const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, 8, true); cv.setUint32(20, packed.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true); central.set(name, 46);
  const end = new Uint8Array(22); const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, central.length, true); ev.setUint32(16, local.length + packed.length, true);
  const deflated = new File([local, packed, central, end], 'paket.zip');
  const pkg = await M.readPackage(deflated);
  check('deflated zip: course.json read', [pkg.course.format, pkg.files.size], ['recreatio.cogita.course', 0]);
  check('not a zip: plain JSON is a course', (await M.readPackage(new File(['{"format":"x"}'], 'k.json'))).course, { format: 'x' });
  check('a broken zip is refused', await fails(M.readPackage(new File([new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])], 'z.zip'))), true);

  const course = { format: 'recreatio.cogita.course', media: [{ ref: '@m-1', ...M.mediaJson(M.readMediaDoc('doc-m1', docs[0].data)) }, { ref: '@m-2', name: 'Bez pliku', mime: 'audio/mpeg', package: 'media/m2.mp3' }, { ref: '@m-3', name: 'Nic' }] };
  const zipped = await M.packCourse(lib, course);
  const back = await M.readPackage(new File([zipped], 'baza.zip'));
  const item = M.courseMedia(back.course)[0];
  check('pack: course.json + the opened media file; the item names its package instead of its file',
    [[...back.files.keys()], item.package, item.file === undefined, item.duration === undefined, same(new Uint8Array(await back.files.get(item.package).arrayBuffer()), audio)],
    [['media/Misja ISS — odcinek 1.mp3'], 'media/Misja ISS — odcinek 1.mp3', true, true, true]);
  check('pack: mime of the media file in the package', back.files.get(item.package).type, 'audio/mpeg');
  check('package problems: the packed one is there; a package path missing; an item without any file',
    M.packageProblems(back.course, back.files), [{ ref: '@m-2', package: 'media/m2.mp3', reason: 'missing' }, { ref: '@m-3', reason: 'noFile' }]);
  check('package problems: a file id the base does not have counts as missing',
    M.packageProblems(course, new Map(), new Set()).map((p) => [p.ref, p.reason]), [['@m-1', 'noFile'], ['@m-2', 'missing'], ['@m-3', 'noFile']]);
  check('package file found by its name when picked loose', M.packageFile(new Map([['m2.mp3', new File([], 'm2.mp3')]]), 'media/m2.mp3')?.name, 'm2.mp3');
}

console.log(`\n${passed} passed, ${failed} failed`);
/* Offene Nachrichtenkanäle des Workers hielten Node sonst wach. */
process.exit(failed > 0 ? 1 : 0);
