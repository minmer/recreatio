/**
 * 2026-12-23 — LONG UPLOADS KEEP WHAT IS FINISHED (library/uploadRun.ts, cogita/files.ts uploadFile, sermons/home/folderRun.ts,
 * sermons/pictures/packageRun.ts), without a browser and without the service (a store in memory, a fake `fetch`):
 *
 *   space       „Needs 3.2 GB, 1.9 GB free." before the first upload, and whether it fits; progress in files and bytes
 *   retry       a request that did not reach the service is tried again (at most 3 times); a no of the service stands;
 *               one envelope sent again with the same id — 409 „already there" means it arrived
 *   folder      three recordings; the save of the second is refused → the first stays saved, only the second's files are
 *               removed; the folder chosen again: the first is „already stored" and skipped, the rest is uploaded — nothing twice
 *   package     the entries first in one save, then file by file; the run breaks off at the fourth file → the entries and three
 *               files stay (also at an entry without id and key: packageIds); the same package again uploads only the missing
 *               file, no entry twice
 *
 *   node scripts/app-library-resume-upload-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'http://resume.test';
const workspace = await mkdtemp(join(tmpdir(), 'app-resume-upload-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as UR from '${app}library/uploadRun';
export { uploadFile } from '${app}cogita/files';
export { Unreachable, WorkspaceError } from '${app}core/session';
export * as FM from '${S}home/folderMatch';
export * as FR from '${S}home/folderRun';
export * as PK from '${S}package';
export * as PR from '${S}pictures/packageRun';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { zipStore } from '${app}phone/zipStore';
export { entryTitle } from '${app}library/libraryKinds';
export { t } from '${app}core/i18n';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) }
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'e.js')).href);
const { UR, FM, FR, PK, PR } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const caught = async (p) => { try { await p; return null; } catch (e) { return e; } };
const MB = 1024 * 1024;
const GB = 1024 * MB;
const LIB = '01a0f4c1-0000-7be5-bdfc-6f198a63ecea';

/* -- A store in memory: entries, uploads (counted by name), saves that can be made to fail --------------------------------- */
function storeOf() {
  const list = [];
  let made = 0;
  const s = {
    libraryId: LIB, revision: 1, loaded: true, areaId: 'area', list, uploads: [], removed: [], failSave: [], failUpload: [],
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
    get: (id) => list.find((e) => e.id === id), byKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: () => [], title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined,
    openFile: async () => null, texts: () => [],
    put(inputs, remove = []) {
      for (const id of remove) { const i = list.findIndex((e) => e.id === id); if (i >= 0) list.splice(i, 1); }
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId: LIB, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
    },
    async upload(file, onProgress) {
      const no = s.failUpload.shift();
      if (no !== undefined && no !== null) throw no;
      onProgress?.(file.size, file.size);
      s.uploads.push(file.name);
      made += 1;
      return { file: `00000000-0000-4000-8000-${String(made).padStart(12, '0')}`, type: /\.(mp3|vtt)$/.test(file.name) ? 'audio' : 'image', name: file.name, mime: file.type || 'application/octet-stream', library: LIB };
    },
    async saveAll(inputs) {
      const no = s.failSave.shift();
      if (no !== undefined && no !== null) throw no;
      s.put(inputs);
      return inputs;
    }
  };
  return s;
}
const removeSpy = (store) => async (_lib, fileId) => { store.removed.push(fileId); return { deleted: true }; };

try {
  /* == 1. The space before the first upload, progress ======================================================================= */
  {
    const space = { total: Math.round(8.1 * GB), quota: 10 * GB };
    eq(UR.freeOf(space), 10 * GB - Math.round(8.1 * GB), 'space: free = quota − what is stored');
    eq(UR.freeOf({ total: 11 * GB, quota: 10 * GB }), 0, 'space: never below 0');
    eq([UR.sizeWords(Math.round(3.2 * GB)), UR.sizeWords(640 * MB), UR.sizeWords(1000), UR.sizeWords(0)], ['3.2 GB', '640 MB', '1 MB', '0 MB'], 'space: sizes in GB from 1 GB, else MB');
    const short = UR.spaceNeed(Math.round(3.2 * GB), space);
    ok(short.fits === false && short.text.startsWith('Needs 3.2 GB, 1.9 GB free.') && short.text.includes('1.3 GB more'), `space: „Needs 3.2 GB, 1.9 GB free." and how much more (${short.text})`);
    const fits = UR.spaceNeed(500 * MB, space);
    eq([fits.fits, fits.text], [true, 'Needs 500 MB, 1.9 GB free.'], 'space: what fits says only the two sizes');
    eq(UR.spaceNeed(10 * GB - Math.round(8.1 * GB), space).fits, true, 'space: exactly the free bytes fit');
    eq(UR.progressText(3, 12, Math.round(0.4 * GB), Math.round(1.2 * GB)), 'File 3 of 12 · 410 MB of 1.2 GB', 'progress: in files and in bytes');
  }

  /* == 2. Requests again when the service did not answer ===================================================================== */
  {
    let n = 0;
    eq(await UR.retrying(async () => { n += 1; if (n < 3) throw new X.Unreachable(); return 'ok'; }, 3, 1), 'ok', 'retry: two lost requests, the third arrives');
    n = 0;
    const lost = await caught(UR.retrying(async () => { n += 1; throw new X.Unreachable(); }, 3, 1));
    ok(lost instanceof X.Unreachable && n === 3, 'retry: at most three times, then the error stands');
    n = 0;
    const no = await caught(UR.retrying(async () => { n += 1; throw new X.WorkspaceError('no'); }, 3, 1));
    ok(no?.message === 'no' && n === 1, 'retry: a no of the service is never asked again');

    /* uploadFile: the first PUT is lost on the way back, the second answers 409 „already there" — it is there. */
    const puts = [];
    let arrived = null;
    globalThis.fetch = async (url, init = {}) => {
      const path = new URL(String(url)).pathname;
      if ((init.method ?? 'GET') !== 'PUT') return new Response(null, { status: 404 });
      puts.push(path);
      if (arrived === null) { arrived = path; throw new TypeError('network down after sending'); }
      return Response.json({ error: 'already there' }, { status: 409 });
    };
    const key = crypto.getRandomValues(new Uint8Array(32));
    const ref = await X.uploadFile(LIB, { epoch: 2, key }, new File([new Uint8Array(1000)], 'karta.png', { type: 'image/png' }));
    ok(puts.length === 2 && puts[0] === puts[1] && puts[0].endsWith(`/file/${ref.file}`), 'retry: one envelope sent again with the same id');
    eq([ref.name, ref.library, ref.type], ['karta.png', LIB, 'image'], 'retry: 409 on the second try means it arrived — the ref is returned');
    globalThis.fetch = async () => Response.json({ error: 'already there' }, { status: 409 });
    ok((await caught(X.uploadFile(LIB, { epoch: 2, key }, new File([new Uint8Array(10)], 'x.png')))) !== null, 'retry: 409 on the FIRST try is a no, never „arrived"');
  }

  /* == 3. A folder of recordings, interrupted and continued ================================================================== */
  {
    const store = storeOf();
    store.put([
      { id: 'd11', kind: 'delivery', data: { date: '2026-06-07', occasion: 'Msza 11.00' } },
      { id: 'd1230', kind: 'delivery', data: { date: '2026-06-07', occasion: 'Msza 12.30' } },
      { id: 'd18', kind: 'delivery', data: { date: '2026-06-07', occasion: 'Msza 18.00' } }
    ]);
    const file = (name, size) => new File([new Uint8Array(size)], name, { type: name.endsWith('.vtt') ? 'text/vtt' : 'audio/mpeg' });
    const folder = [file('2026-06-07_1109_Tr1.mp3', 3000), file('2026-06-07_1109_Tr1.vtt', 100), file('2026-06-07_1235_Tr1.mp3', 2000), file('2026-06-07_1801_Tr1.mp3', 1000), file('2026-06-07_1235_Tr1.vtt', 50)];
    const deliveries = () => store.ofKind('delivery');
    const first = FM.matchFolder(folder, deliveries());
    eq(first.files.map((m) => [m.file.name, m.delivery, m.stored]), [['2026-06-07_1109_Tr1.mp3', 'd11', false], ['2026-06-07_1235_Tr1.mp3', 'd1230', false], ['2026-06-07_1801_Tr1.mp3', 'd18', false]], 'folder: three recordings, each at its Mass, none stored');
    const run1 = FR.goingOf(first.files, new Set());
    eq([run1.going.length, run1.already.length], [3, 0], 'folder: the first run uploads all three');
    eq(run1.going.reduce((n, m) => n + FR.bytesOf(m), 0), 6150, 'folder: the bytes weighed before (sound + VTT)');

    /* The save of the second recording: once lost (asked again), then refused — the run stops there. */
    store.failSave.push(null, new X.Unreachable(), new X.WorkspaceError('refused'));
    const said = [];
    const stopped = await caught(FR.runFolder(store, LIB, run1.going, new Set(), (line) => said.push(line), 'failed', removeSpy(store)));
    ok(stopped instanceof FR.FolderStopped && stopped.cause?.message === 'refused', 'folder: the run stops with the cause');
    eq([...stopped.saved], ['2026-06-07_1109_Tr1.mp3'], 'folder: the first recording is saved and reported');
    const d11 = store.get('d11').data.recordings;
    eq([d11.length, d11[0].file.name, d11[0].vtt?.name], [1, '2026-06-07_1109_Tr1.mp3', '2026-06-07_1109_Tr1.vtt'], 'folder: the first recording stays at its delivery, with its VTT');
    eq(store.get('d1230').data.recordings, undefined, 'folder: nothing half-saved at the second');
    eq(store.removed.length, 2, 'folder: only the two files of the refused recording are removed again');
    eq(store.uploads, ['2026-06-07_1109_Tr1.mp3', '2026-06-07_1109_Tr1.vtt', '2026-06-07_1235_Tr1.mp3', '2026-06-07_1235_Tr1.vtt'], 'folder: the third was never started');
    ok(said[0] === 'File 1 of 3 · 0 MB of 1 MB' && said.some((l) => l.startsWith('File 2 of 3')), 'folder: progress says the file and the bytes');

    /* The same folder chosen again: the first is already stored and skipped, the rest goes. */
    const again = FM.matchFolder(folder, deliveries());
    eq(again.files.map((m) => [m.file.name, m.stored]), [['2026-06-07_1109_Tr1.mp3', true], ['2026-06-07_1235_Tr1.mp3', false], ['2026-06-07_1801_Tr1.mp3', false]], 'folder again: the saved recording is marked stored');
    const run2 = FR.goingOf(again.files, new Set());
    eq([run2.going.map((m) => m.file.name), run2.already.map((m) => m.file.name)], [['2026-06-07_1235_Tr1.mp3', '2026-06-07_1801_Tr1.mp3'], ['2026-06-07_1109_Tr1.mp3']], 'folder again: only the two missing go; the stored one is skipped');
    eq(FR.goingOf(again.files, new Set(['2026-06-07_1109_Tr1.mp3'])).going.length, 3, 'folder again: ticked, a stored file is uploaded again on purpose');
    store.uploads.length = 0;
    const saved = await FR.runFolder(store, LIB, run2.going, new Set(), () => undefined, 'failed', removeSpy(store));
    eq([...saved], ['2026-06-07_1235_Tr1.mp3', '2026-06-07_1801_Tr1.mp3'], 'folder again: the rest is saved');
    eq(store.uploads, ['2026-06-07_1235_Tr1.mp3', '2026-06-07_1235_Tr1.vtt', '2026-06-07_1801_Tr1.mp3'], 'folder again: nothing uploaded twice');
    eq(['d11', 'd1230', 'd18'].map((id) => store.get(id).data.recordings.length), [1, 1, 1], 'folder again: one recording per Mass, none doubled');
    eq(FR.goingOf(FM.matchFolder(folder, deliveries()).files, new Set()).going.length, 0, 'folder a third time: nothing left to upload');
  }

  /* == 4. A package, interrupted and continued ============================================================================== */
  {
    const VTT = 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nDrodzy, dziś zapalamy pierwszą świecę.\n';
    const doc = {
      format: 'recreatio/scriptorium', version: 1, name: 'Roraty 2024',
      entries: [
        { kind: 'project', key: 'roraty-2024', data: { projectType: 'roraty', title: 'Roraty 2024', picture: { package: 'roraty-2024.jpg', alt: 'Latarnia nad wodą' } } },
        { kind: 'text', key: 'roraty-2024/01/kazanie', data: { title: 'Pierwsza świeca', date: '2024-12-02', kinds: ['roraty'], materials: [{ kind: 'picture', label: 'Karta dnia', role: 'card', package: 'karty/karta-01.png' }] } },
        { kind: 'node', key: 'roraty-2024/01', data: { project: '@roraty-2024', order: 1, title: 'Pierwsza świeca', text: '@roraty-2024/01/kazanie' } },
        { kind: 'delivery', data: { texts: ['@roraty-2024/01/kazanie'], date: '2024-12-02', recordings: [{ label: 'Dyktafon', package: 'audio/2024-12-02.mp3' }] } }
      ]
    };
    const bytes = (text) => new Blob([new TextEncoder().encode(text)]);
    const zip = new File([await X.zipStore([
      { name: 'scriptorium.json', blob: bytes(JSON.stringify(doc)) },
      { name: 'roraty-2024.jpg', blob: bytes('JPG-FAKE') },
      { name: 'karty/karta-01.png', blob: bytes('PNG-FAKE') },
      { name: 'audio/2024-12-02.mp3', blob: bytes('ID3-FAKE-MP3-LONGER') },
      { name: 'audio/2024-12-02.vtt', blob: bytes(VTT) }
    ])], 'roraty-2024.zip', { type: 'application/zip' });

    const store = storeOf();
    const plan = (d) => X.planScriptoriumImport(d, store);
    const runOf = async (say = () => undefined) => {
      const pack = await PK.openPackage([zip]);
      const prepared = PK.preparePackage(pack.doc, pack.files, { look: { get: (id) => store.own(id), byKey: (k) => store.ownByKey(k) }, texts: pack.texts, ids: PK.packageIds(LIB, pack.doc) });
      return {
        prepared,
        go: () => PR.runPackage({
          store, doc: prepared.doc, source: pack.doc, report: prepared.report, plan, take: (p) => pack.take(p), say, remove: removeSpy(store),
          save: async (p) => { store.put(p.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })), p.remove); return { lines: [...p.lines], warnings: [...p.warnings] }; }
        })
      };
    };

    const one = await runOf();
    const paths = one.prepared.report.upload.map((s) => s.path);
    eq([...paths].sort(), ['audio/2024-12-02.mp3', 'audio/2024-12-02.vtt', 'karty/karta-01.png', 'roraty-2024.jpg'], 'package: four files to upload');
    /* The fourth upload (the VTT) is refused (the disk is full) — after the entries and three files were saved, the recording of the delivery without a key among them. */
    store.failUpload.push(null, null, null, new X.WorkspaceError('disk full'));
    const said = [];
    const runOne = await runOf((l) => said.push(l));
    const stopped = await caught(runOne.go());
    ok(stopped instanceof PR.PackageStopped && stopped.saved === true && stopped.attached === 3 && stopped.cause?.message === 'disk full', 'package: stopped after the entries and three files');
    eq(store.list.map((e) => e.kind).sort(), ['delivery', 'node', 'project', 'text'], 'package: every entry is saved — in one save, before any file');
    const stored = (path) => store.list.some((e) => JSON.stringify(e.data).includes(`"name":"${path.split('/').pop()}"`));
    eq(paths.map(stored), [true, true, true, false], 'package: each file is attached to its saved entry at once, the refused one is not');
    const ids = PK.packageIds(LIB, doc);
    ok(ids(3) === ids(3) && ids(3) !== ids(2) && ids(3) !== PK.packageIds('01a0f4c1-0000-7be5-bdfc-000000000000', doc)(3) && /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(ids(3)),
      'package: an entry without id and key gets the same id for the same package and library (shaped as core/ids.ts)');
    eq(store.list.find((e) => e.kind === 'delivery').id, ids(3), 'package: the delivery without a key is saved under that id');
    eq(store.uploads, paths.slice(0, 3).map((p) => p.split('/').pop()), 'package: three files uploaded');
    ok(said.some((l) => l.startsWith('File 1 of 4')) && said.some((l) => l.startsWith('File 4 of 4')), 'package: progress in files');

    /* The same package again: the entries are found (also the one without a key), three files are kept, only the VTT goes. */
    const two = await runOf();
    eq(two.prepared.report.upload.map((s) => s.path), paths.slice(3), 'package again: only the missing file is planned for upload');
    eq(two.prepared.report.kept.length, 3, 'package again: the attached files are kept');
    store.uploads.length = 0;
    const done = await two.go();
    eq(done.attached, 1, 'package again: one file attached');
    eq(store.uploads, paths.slice(3).map((p) => p.split('/').pop()), 'package again: nothing uploaded twice');
    eq(store.list.map((e) => e.kind).sort(), ['delivery', 'node', 'project', 'text'], 'package again: no entry twice');
    eq(paths.map(stored), [true, true, true, true], 'package again: every file is attached');
    const delivery = store.list.find((e) => e.kind === 'delivery');
    eq([delivery.data.recordings.length, delivery.data.recordings[0].file?.name, delivery.data.recordings[0].vtt?.name], [1, '2024-12-02.mp3', '2024-12-02.vtt'], 'package again: one recording with its sound and VTT');
    eq(store.list.find((e) => e.kind === 'project').data.picture.file?.name, 'roraty-2024.jpg', 'package again: the picture of the series');
    const three = await runOf();
    eq([three.prepared.report.upload.length, three.prepared.report.kept.length], [0, 4], 'package a third time: nothing left to upload');
  }

  console.log(`app-library-resume-upload-check: ${checks} passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
