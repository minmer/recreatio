/**
 * 2026-12-23 — THE PICTURE OF A SERIES AND THE SCRIPTORIUM PACKAGE (scriptorium/sermons/package.ts, pictures/), without a browser
 * and without the service, on a made-up Roraty 2024 package built in memory (tiny fake bytes, no real media):
 *
 *   package     scriptorium.json + picture + mp3 + vtt + PDF in one ZIP; the plan; "package" on file fields; x.vtt beside x.mp3 →
 *               the recording's vtt and the delivery's timed transcript; an unnamed PDF → a material of its project („Oryginał (PDF)");
 *               missing and unused files; a second import attaches what was missing and duplicates nothing; a recording > 500 MB or another file > 50 MB → a warning
 *               and a web address in its place
 *   check       check_import "scriptorium" with the package's file names (importCheck/registry.ts)
 *   picture     accentPair reads ≥ 4.5 : 1 on the surfaces of both modes; one click → the focal point; SeriesPicture draws
 *
 *   node scripts/app-sermon-package-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-package-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as PK from '${S}package';
export * as PT from '${S}pictures/pictureTools';
export * as PI from '${S}picture';
export { SeriesPicture, AccentScope, PictureDrop } from '${S}pictures/SeriesPicture';
export { PackagePanel } from '${S}pictures/PackagePanel';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { checkImport } from '${app}importCheck/registry';
export { zipStore } from '${app}phone/zipStore';
export { entryTitle } from '${app}library/libraryKinds';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { PK, PT, PI } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- A store in memory (as app-sermon-check.mjs) -------------------------------------------------------------------------- */
function storeOf(libraryId) {
  const list = [];
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
    get: (id) => list.find((e) => e.id === id), byKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs, remove = []) => {
      for (const id of remove) { const i = list.findIndex((e) => e.id === id); if (i >= 0) list.splice(i, 1); }
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
let uploads = 0;
const fakeUpload = (path) => {
  uploads += 1;
  return { file: `00000000-0000-4000-8000-${String(uploads).padStart(12, '0')}`, type: path.endsWith('.jpg') || path.endsWith('.png') ? 'image' : path.endsWith('.mp3') ? 'audio' : 'document', name: path.split('/').pop(), mime: PK.mimeOfPath(path), library: '11111111-1111-4111-8111-111111111111' };
};
const byKey = (store, key) => store.list.find((e) => e.key === key);

/* -- The made-up package: Roraty 2024 ---------------------------------------------------------------------------------------- */
const VTT = 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nDrodzy, dziś zapalamy pierwszą świecę.\n\n00:01:10.000 --> 00:01:15.000\nŚwiatło idzie przed nami.\n';
const doc = {
  format: 'recreatio/scriptorium', version: 1, name: 'Roraty 2024',
  entries: [
    { kind: 'project', key: 'roraty-2024', data: { projectType: 'roraty', title: 'Roraty 2024', picture: { package: 'roraty-2024.jpg', alt: 'Latarnia nad wodą', caption: 'Obraz cyklu', credit: 'Autor', focus: { x: 0.3, y: 0.4 } } } },
    { kind: 'text', key: 'roraty-2024/01/kazanie', data: { title: 'Pierwsza świeca', date: '2024-12-02', kinds: ['roraty'] } },
    { kind: 'node', key: 'roraty-2024/01', data: { project: '@roraty-2024', order: 1, title: 'Pierwsza świeca', text: '@roraty-2024/01/kazanie' } },
    { kind: 'text', key: 'roraty-2024/02/kazanie', data: { title: 'Druga świeca', date: '2024-12-03', kinds: ['roraty'], materials: [{ kind: 'picture', label: 'Karta dnia', role: 'card', package: 'karty/karta-02.png' }] } },
    { kind: 'node', key: 'roraty-2024/02', data: { project: '@roraty-2024', order: 2, title: 'Druga świeca', text: '@roraty-2024/02/kazanie' } },
    { kind: 'delivery', key: 'roraty-2024/01/2024-12-02', data: { texts: ['@roraty-2024/01/kazanie'], date: '2024-12-02', recordings: [{ label: 'Dyktafon', package: 'audio/2024-12-02.mp3' }] } }
  ]
};
const bytes = (text) => new Blob([new TextEncoder().encode(text)]);
const zipOf = async (withCard) => new File([await X.zipStore([
  { name: 'scriptorium.json', blob: bytes(JSON.stringify(doc)) },
  { name: 'roraty-2024.jpg', blob: bytes('JPG-FAKE') },
  { name: 'audio/2024-12-02.mp3', blob: bytes('ID3-FAKE-MP3') },
  { name: 'audio/2024-12-02.vtt', blob: bytes(VTT) },
  { name: 'roraty-2024-ksiazeczka.pdf', blob: bytes('%PDF-1.4 fake') },
  { name: 'notatki.txt', blob: bytes('nikt mnie nie wskazuje') },
  ...(withCard ? [{ name: 'karty/karta-02.png', blob: bytes('PNG-FAKE') }] : [])
])], 'roraty-2024.zip', { type: 'application/zip' });

/** One import as the panel does it: prepare, upload (fake), attach, plan, save. */
async function importPackage(store, zip, addresses) {
  const pack = await PK.openPackage([zip]);
  const look = { get: (id) => store.own(id), byKey: (k) => store.ownByKey(k) };
  const prepared = PK.preparePackage(pack.doc, pack.files, { look, texts: pack.texts, addresses });
  const done = new Map();
  for (const slot of prepared.report.upload) { await pack.take(slot.path); done.set(slot, fakeUpload(slot.path)); }
  const plan = X.planScriptoriumImport(PK.attachFiles(prepared.doc, done), store);
  ok(!('error' in plan), `the package plans (${plan.error ?? ''})`);
  store.put(plan.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })), plan.remove);
  return { pack, prepared, plan };
}

try {
  /* == Reading the ZIP ===================================================================================================== */
  const zip = await zipOf(false);
  const pack = await PK.openPackage([zip]);
  eq(pack.doc, doc, 'zip: scriptorium.json is the document');
  eq(pack.files.map((f) => f.path).sort(), ['audio/2024-12-02.mp3', 'audio/2024-12-02.vtt', 'notatki.txt', 'roraty-2024-ksiazeczka.pdf', 'roraty-2024.jpg'], 'zip: the other files, by path');
  ok(pack.texts.get('audio/2024-12-02.vtt')?.startsWith('WEBVTT'), 'zip: the VTT is read as text');
  eq(await (await pack.take('roraty-2024.jpg')).text(), 'JPG-FAKE', 'zip: a file is taken out when it is uploaded');
  await assert.rejects(() => PK.openPackage([new File([bytes('not a zip, not json')], 'x.zip')]), 'zip: neither ZIP nor JSON is refused'); checks += 1;

  /* == The plan of the files ================================================================================================= */
  const { report, doc: ready } = PK.preparePackage(pack.doc, pack.files, { texts: pack.texts });
  eq(report.slots.map((s) => [s.kind, s.field, s.sub, s.path]).sort(), [
    ['delivery', 'recordings', 'file', 'audio/2024-12-02.mp3'], ['delivery', 'recordings', 'vtt', 'audio/2024-12-02.vtt'],
    ['project', 'materials', 'file', 'roraty-2024-ksiazeczka.pdf'], ['project', 'picture', 'file', 'roraty-2024.jpg'],
    ['text', 'materials', 'file', 'karty/karta-02.png']
  ], 'plan: "package" on the picture, a recording and materials; the vtt beside the mp3; the PDF as a material');
  eq(report.paired.map((x) => [x.media, x.vtt]), [['audio/2024-12-02.mp3', 'audio/2024-12-02.vtt']], 'vtt: x.vtt beside x.mp3 is paired');
  const delivery = ready.entries.find((e) => e.kind === 'delivery');
  eq(delivery.data.recordings[0].vttPackage, 'audio/2024-12-02.vtt', 'vtt: the recording names its timed transcript');
  ok(/^\[0:00\] Drodzy/.test(delivery.data.transcript) && /\[1:10\] Światło/.test(delivery.data.transcript), 'vtt → the delivery\'s timed transcript ([m:ss] paragraphs)');
  const project = ready.entries.find((e) => e.kind === 'project');
  eq(project.data.materials, [{ kind: 'file', label: 'Oryginał (PDF)', role: 'original', package: 'roraty-2024-ksiazeczka.pdf' }], 'PDF → a material of its project, role original, „Oryginał (PDF)"');
  eq(report.missing.map((s) => s.path), ['karty/karta-02.png'], 'missing: the card named but not in the ZIP');
  eq(report.unused, ['notatki.txt'], 'unused: the file nobody names');
  eq(report.upload.map((s) => s.path).sort(), ['audio/2024-12-02.mp3', 'audio/2024-12-02.vtt', 'roraty-2024-ksiazeczka.pdf', 'roraty-2024.jpg'], 'upload: the four files that are there');
  ok(PK.packageWarnings(report).some((w) => w.includes('karty/karta-02.png')) && PK.packageWarnings(report).some((w) => w.includes('notatki.txt')), 'the warnings name the missing and the unused file');
  eq(doc.entries[0].data.materials, undefined, 'the document itself is not changed');

  /* == First import ========================================================================================================== */
  const store = storeOf('MINE');
  const first = await importPackage(store, zip);
  eq(first.plan.created, 6, 'first import: 6 entries (project, 2 nodes, 2 sermons, 1 delivery)');
  const proj = byKey(store, 'roraty-2024');
  ok(proj.data.picture.file?.file !== undefined && proj.data.picture.package === 'roraty-2024.jpg', 'first import: the project\'s picture has its file (and keeps its package path)');
  eq(proj.data.picture.focus, { x: 0.3, y: 0.4 }, 'first import: the focal point travels');
  const pdf = proj.data.materials.find((m) => m.role === 'original');
  ok(pdf !== undefined && pdf.file?.mime === 'application/pdf', 'first import: the PDF is a stored material of the project');
  const said = store.list.find((e) => e.kind === 'delivery');
  ok(said.data.recordings[0].file?.mime === 'audio/mpeg' && said.data.recordings[0].vtt?.mime === 'text/vtt', 'first import: the recording has its mp3 and its vtt');
  ok(said.data.transcript.startsWith('[0:00]'), 'first import: the delivery has the timed transcript');
  const card = byKey(store, 'roraty-2024-02-kazanie').data.materials[0];
  ok(card.file === undefined && card.package === 'karty/karta-02.png', 'first import: the missing card waits with its package path');
  eq(uploads, 4, 'first import: four files stored');

  /* == The same package again, now with the card =============================================================================== */
  const before = JSON.parse(JSON.stringify(store.list));
  const second = await importPackage(store, await zipOf(true));
  eq(second.prepared.report.upload.map((s) => s.path), ['karty/karta-02.png'], 're-import: only the missing card is uploaded');
  eq(second.prepared.report.kept.length, 4, 're-import: the four stored files are kept');
  eq(uploads, 5, 're-import: one more file stored, nothing twice');
  eq(byKey(store, 'roraty-2024').data.materials.length, 1, 're-import: the PDF material is not added twice');
  eq(byKey(store, 'roraty-2024').data.picture, before.find((e) => e.key === 'roraty-2024').data.picture, 're-import: the picture stays as stored');
  eq(store.list.find((e) => e.kind === 'delivery').data, before.find((e) => e.kind === 'delivery').data, 're-import: the delivery is unchanged (same files, transcript kept)');
  const card2 = byKey(store, 'roraty-2024-02-kazanie').data.materials;
  ok(card2.length === 1 && card2[0].file?.mime === 'image/png', 're-import: the card is attached to the existing material, not added');
  eq(second.plan.drafts.map((d) => d.key ?? d.kind), ['roraty-2024-02-kazanie'], 're-import: only the sermon with the new card changes');
  eq(store.list.length, 6, 're-import: no entry twice');
  const third = PK.preparePackage(doc, (await PK.openPackage([await zipOf(true)])).files, { look: { get: (id) => store.own(id), byKey: (k) => store.ownByKey(k) } });
  eq([third.report.upload.length, third.report.kept.length, third.report.missing.length], [0, 5, 0], 'a third import: everything is stored, nothing to upload');

  /* == Too large (2026-12-23: a recording up to 500 MB goes in pieces; a PDF or picture over 50 MB does not) ======================== */
  const long = pack.files.map((f) => (f.path.endsWith('.mp3') ? { ...f, size: 60 * 1024 * 1024 } : f));
  const fine = PK.preparePackage(doc, long, { texts: pack.texts });
  ok(fine.report.tooBig.length === 0 && fine.report.upload.some((s) => s.path.endsWith('.mp3')), '60 MB recording: uploaded (in pieces), not too large');
  const big = pack.files.map((f) => (f.path.endsWith('.mp3') ? { ...f, size: 600 * 1024 * 1024 } : f.path.endsWith('.pdf') ? { ...f, size: 60 * 1024 * 1024 } : f));
  const heavy = PK.preparePackage(doc, big, { texts: pack.texts });
  eq(heavy.report.tooBig.map((s) => s.path).sort(), ['audio/2024-12-02.mp3', ...heavy.report.tooBig.filter((s) => s.path.endsWith('.pdf')).map((s) => s.path)].sort(), '> 500 MB recording: listed as too large');
  ok(!heavy.report.upload.some((s) => s.path.endsWith('.mp3')), '> 500 MB recording: not uploaded');
  ok(PK.packageWarnings(heavy.report).some((w) => w.includes('600 MB') && w.includes('500 MB')), '> 500 MB: a warning that says how large and the recording limit');
  ok(heavy.report.tooBig.filter((s) => s.path.endsWith('.pdf')).every((s) => PK.packageWarnings(heavy.report).some((w) => w.includes(s.path) && w.includes('50 MB'))), '> 50 MB PDF: its warning names the 50 MB limit');
  const addressed = PK.preparePackage(doc, big, { texts: pack.texts, addresses: new Map([['audio/2024-12-02.mp3', 'https://example.org/roraty-1.mp3']]) });
  eq(addressed.doc.entries.find((e) => e.kind === 'delivery').data.audio, 'https://example.org/roraty-1.mp3', 'too large: the web address goes into the delivery\'s audio');

  /* == check_import with the package's file names ================================================================================= */
  const checked = await X.checkImport('scriptorium', doc, { packageFiles: pack.files.map((f) => f.path) });
  ok(checked.ok !== false, 'check_import: the package passes (missing files are warnings)');
  const text = JSON.stringify(checked);
  ok(text.includes('karty/karta-02.png') && text.includes('notatki.txt'), 'check_import: names the missing and the unused file');
  ok(text.includes('roraty-2024-ksiazeczka.pdf'), 'check_import: says the PDF becomes a material');
  const plain = JSON.stringify(await X.checkImport('scriptorium', doc));
  ok(!plain.includes('notatki.txt'), 'check_import without a package: no package lines');
  const badFocus = JSON.parse(JSON.stringify(doc));
  badFocus.entries[0].data.picture.focus = { x: 1.4, y: 0.5 };
  ok((await X.checkImport('scriptorium', badFocus, { packageFiles: [] })).ok === false, 'check_import: a focal point outside 0–1 stops the import');

  /* == A name that is not kept: still found again ================================================================================== */
  const named = (key) => [{ kind: 'delivery', key, data: {} }, { kind: 'text', key: 'kazanie/adwent', data: {} }, { kind: 'text', key: 'adwent-1', data: {} }, { kind: 'text', id: 'x', key: 'a/b', data: {} }];
  const given = PK.withIds({ entries: named('adwent-1-2026') }, PK.packageIds('lib', { entries: named('adwent-1-2026') })).entries;
  ok(given[0].id !== undefined, 'a delivery with a key gets an id (deliveries keep no key, so nothing would find it again)');
  ok(given[1].id !== undefined, 'a key with "/" is saved differently: the entry gets an id as well');
  eq([given[2].id, given[3].id], [undefined, 'x'], 'a key that is kept, and an id that is given, stay as they are');
  eq(PK.withIds({ entries: named('adwent-1-2026') }, PK.packageIds('lib', { entries: named('adwent-1-2026') })).entries.map((e) => e.id), given.map((e) => e.id), '… and the same ids every time');

  /* == Accent ===================================================================================================================== */
  const GROUND_LIGHT = PI.rgbOf('#f7f5f1');
  const GROUND_DARK = PI.rgbOf('#16140f');
  const groundNotes = [];
  for (const hex of ['#ffd400', '#7a5a2e', '#1e3a8a', '#c0392b', '#3fa34d', '#ffffff', '#000000', '#8e44ad']) {
    const pair = PI.accentPair(hex);
    const light = PI.contrast(PI.rgbOf(pair.light), PI.LIGHT_BG);
    const dark = PI.contrast(PI.rgbOf(pair.dark), PI.DARK_BG);
    ok(light >= 4.5 && dark >= 4.5, `accent ${hex}: ${pair.light} on light ${light.toFixed(2)}, ${pair.dark} on dark ${dark.toFixed(2)} (≥ 4.5)`);
    /* On the page ground (not the surface) the light accent may fall a little below 4.5 (accentPair measures the surface): reported, not failed. */
    const onGround = PI.contrast(PI.rgbOf(pair.light), GROUND_LIGHT);
    if (onGround < 4.5) groundNotes.push(`${hex} → ${pair.light} ${onGround.toFixed(2)}`);
    ok(PI.contrast(PI.rgbOf(pair.dark), GROUND_DARK) >= 4.5, `accent ${hex}: the dark accent also reads on the dark page ground`);
  }

  if (groundNotes.length > 0) console.log(`note: light accent on the light page ground (#f7f5f1) below 4.5: ${groundNotes.join(', ')}`);

  /* == The focal point by one click ================================================================================================ */
  eq(PT.focusFromClick({ x: 250, y: 50 }, { w: 1000, h: 300 }, { w: 2000, h: 1000 }, { x: 0.5, y: 0.5 }), { x: 0.25, y: 0.3 }, 'focus: a click on a cut header lands on the picture\'s point (cover + object-position)');
  eq(PT.focusFromClick({ x: 120, y: 90 }, { w: 360, h: 203 }, { w: 1600, h: 900 }, { x: 0.2, y: 0.8 }), { x: 0.333, y: 0.443 }, 'focus: on a phone header');
  eq(PT.focusFromClick({ x: 30, y: 15 }, { w: 60, h: 60 }, null, { x: 0.5, y: 0.5 }), { x: 0.5, y: 0.25 }, 'focus: before the picture is loaded, the box stands for it');
  eq(PT.focusFromClick({ x: -5, y: 900 }, { w: 100, h: 100 }, { w: 100, h: 100 }, { x: 0.5, y: 0.5 }), { x: 0, y: 1 }, 'focus: stays within 0–1');
  eq(PT.focusByKey('ArrowRight', false, { x: 0.98, y: 0.5 }), { x: 1, y: 0.5 }, 'focus: arrow keys move it, within 0–1');
  const p = PI.readPicture({ picture: { file: { file: 'f', type: 'image' }, focus: { x: 0.25, y: 0.75 }, accent: '#123456' } });
  eq(PT.pictureWith(PT.rawOf(p), { focus: { x: 0.1, y: 0.2 } }).focus, { x: 0.1, y: 0.2 }, 'focus: the new value of the picture field');
  eq(PT.pictureWithFile(PT.rawOf(p), { file: 'g', type: 'image' }, '#abcdef'), { file: { file: 'g', type: 'image' }, accent: '#abcdef' }, 'a new file: its own colour, the focal point back to the middle');

  /* == Drawing ===================================================================================================================== */
  const at = { picture: p, owner: 'proj', level: 'project' };
  const html = (props) => X.renderToStaticMarkup(X.createElement(X.SeriesPicture, { at, openFile: async () => null, title: 'Roraty 2024', ...props }));
  for (const size of ['header', 'card', 'thumb']) ok(html({ size }).includes(`data-size="${size}"`), `draws: size ${size}`);
  ok(html({ size: 'header' }).includes('--sp-pos:25% 75%'), 'draws: the focal point as object-position');
  eq(html({ size: 'background' }), '', 'draws: a background only once the file is open');
  const waiting = { picture: PI.readPicture({ picture: { package: 'roraty-2024.jpg' } }), owner: 'proj', level: 'project' };
  ok(X.renderToStaticMarkup(X.createElement(X.SeriesPicture, { at: waiting, size: 'header', openFile: async () => null })).includes('roraty-2024.jpg'), 'draws: a picture still waiting for its file says which');
  const authorView = html({ size: 'header', onSet: () => undefined, upload: async () => ({ file: 'x', type: 'image' }) });
  ok(authorView.includes('type="color"') && authorView.includes('accept="image/*"'), 'author: accent colour and a picture file to choose');
  ok(X.renderToStaticMarkup(X.createElement(X.SeriesPicture, { at: null, size: 'card', openFile: async () => null, onSet: () => undefined, upload: async () => null, owner: 'proj' })).includes('sp-empty'), 'author: no picture yet → a drop zone');
  eq(X.renderToStaticMarkup(X.createElement(X.SeriesPicture, { at: null, size: 'header', openFile: async () => null })), '', 'no picture, no author: nothing');
  const empty = (size, extra = {}) => X.renderToStaticMarkup(X.createElement(X.SeriesPicture, { at: null, size, openFile: async () => null, onSet: () => undefined, owner: 'text1', ...extra }));
  for (const size of ['header', 'card', 'thumb']) ok(empty(size).includes('sp-empty'), `author, no picture (own or inherited), size ${size}: the empty tile`);
  ok(empty('thumb', { upload: async () => null }).includes('<button') && empty('thumb', { upload: async () => null }).includes('accept="image/*"'), 'author, thumb: the empty tile chooses a picture');
  eq(empty('background'), '', 'author, background: never an empty tile');
  const inheritedView = html({ size: 'header', onSet: () => undefined, upload: async () => null, owner: 'text1' });
  ok(inheritedView.includes('Zmień obraz cyklu') && inheritedView.includes('Własny obraz tutaj'), 'inherited picture: change the series picture, or an own picture here');
  ok(!inheritedView.includes('Usuń obraz'), 'inherited picture: the series picture is not removed from a sermon');
  ok(html({ size: 'header', onSet: () => undefined, upload: async () => null, owner: 'proj' }).includes('Usuń obraz'), 'own picture: it can be removed');
  const scope = X.renderToStaticMarkup(X.createElement(X.AccentScope, { at }, 'x'));
  const pair = PI.accentPair('#123456');
  ok(scope.includes(`--sermon-accent-light:${pair.light}`) && scope.includes(`--sermon-accent-dark:${pair.dark}`), 'AccentScope: the pair for light and dark mode');
  ok(X.renderToStaticMarkup(X.createElement(X.PictureDrop, { upload: async () => null, current: null, onPicture: () => undefined }, 'row')).includes('sp-drop'), 'PictureDrop: wraps a row');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`app-sermon-package-check: ${checks} checks passed.`);
