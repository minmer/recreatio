/**
 * ORBIS — a service in the memory for the checks of import and export: the real planning, saving, taking back and reading of a layer, on files and
 * entries that are only maps. Used by `app-orbis-import-check.mjs` and `app-orbis-sample-check.mjs`. Nothing real is ever asked.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'orbis-import-kit-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
globalThis.BroadcastChannel = undefined;
globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).endsWith('/files/remove') ? { deleted: 0 } : { error: 'no' }), { status: String(url).endsWith('/files/remove') ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
/* The service: files by id, entries by library. The seals are checked in app-orbis-store-check. */
export const disk = globalThis.__orbis = { files: new Map(), refuse: null };
const stubs = {
  library: `const no = async () => { throw new Error('not here'); };
export const ORBIS_KIND = 'orbis';
export const listedLibraryRow = () => undefined;
export const sealEntry = async (_key, doc) => JSON.stringify(doc);
export const putEntries = async (_library, rows) => ({ saved: rows.length, removed: [], entries: rows.map((r) => ({ entryId: r.entryId, version: r.version + 1 })) });
export { ${['loadEntries', 'loadLibraries', 'loadOpen', 'loadPublicKeyAt', 'loadSeatEntries', 'loadSeatLibrary', 'newest', 'orbisRows', 'createLibraryAs', 'deleteLibrary', 'libraryNameWith', 'openEntry', 'openLibraries'].map((n) => `no as ${n}`).join(', ')} };`,
  files: `const { files } = globalThis.__orbis;
export const putFileBytes = async (_library, _newest, id, bytes) => { files.set(id, bytes); return bytes.length; };
export const openFileBytes = async (_key, _id, bytes) => bytes;
export const removeFile = async (_library, id) => { files.delete(id); };
export const loadFiles = async () => ({ files: [] });
export const fetchSealed = async () => 404;`,
  keptFiles: 'export const keptFile = async () => null; export const keepFile = async () => {}; export const dropFile = async () => {};'
};
for (const [name, text] of Object.entries(stubs)) await writeFile(join(workspace, `${name}.js`), text);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, [
  ...['import/plan', 'import/export', 'import/state', 'import/recognise', 'import/findings', 'import/changes', 'import/example', 'import/tree', 'import/guide', 'import/check', 'import/formats', 'import/ownFilter', 'import/zip', 'import/stories', 'import/cogitaStory', 'store/readStory', 'store/media', 'core/filters', 'store/choice', 'store/readFilter', 'store/save', 'store/planState'].map((m) => `export * from '${app}orbis/${m}';`),
  `export * from '${app}orbis/content/says';`, `export { standsAt } from '${app}pages/motion/scene/scheme/standing';`, `export { layerFrom } from '${app}orbis/store/layer';`, `export { Contents } from '${app}orbis/store/openStack';`, `export { mergeWorld } from '${app}orbis/world/stack';`,
  `export { cardOf } from '${app}orbis/questions/card';`, `export { matchMistake } from '${app}orbis/questions/answerKey';`, `export { checkCard } from '${app}cogita/cards';`,
  `export { buildOrbis } from '${app}aiAccess/orbisSnapshot';`, `export { lexiconScheme } from '${app}cogita/lexicon/scheme';`, `export { recreatioDrawingCheck } from '${app}importCheck/server';`, `export { samplesOf } from '${app}core/jsonTree';`, `export { tFor } from '${app}core/i18n';`, `export { checkImport } from '${app}importCheck/registry';`, `export { stepOf, exitsOf, holds, begin, go, again, optionsOf, musicAt, troubles, toEnd, soon } from '${app}orbis/content/story';`, `export { zipStore } from '${app}phone/zipStore';`, `export { STORY_EXAMPLE } from '${app}cogita/story/storyExample';`
].join('\n'));
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'http://orbis.test' }) },
  plugins: [{ name: 'memory', setup(b) {
    b.onResolve({ filter: /(library\/library|cogita\/files|core\/keptFiles)$/ }, (a) => (/[\\/]orbis[\\/]store$/.test(a.resolveDir) ? { path: join(workspace, `${/(\w+)$/.exec(a.path)[1]}.js`) } : undefined));
  } }]
});
export const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0, passed = 0;
/** Something stopped the check itself. */
export const stopped = (e) => { failed += 1; console.error('FAIL the check stopped:', e); };
export const finish = (name) => { console.log(failed === 0 ? `\n${name}: ${passed} ok` : `\n${name}: ${failed} failed, ${passed} ok`); process.exit(failed === 0 ? 0 : 1); };
export const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`);
};

/* -- Worlds in the memory ------------------------------------------------------------------------------------------- */
export const start = (library, handle, base) => {
  const id = randomUUID();
  const data = { v: 1, handle, title: '', language: 'en', audience: '', viewpoint: '', shelves: [], state: 0, next: { tower: 1, region: 1, inner: 1 }, ...(base === undefined ? {} : { base }) };
  const access = {
    library, areaId: 'area', door: 'account', writes: true, nameSealed: '', nameEpoch: 1, entries: async () => ({ entries: [], now: '' }), key: async () => new Uint8Array(32),
    newest: async () => ({ epoch: 1, key: new Uint8Array(32) }), file: async (f) => (disk.files.has(f) ? { bytes: disk.files.get(f), epoch: 1 } : 404)
  };
  return M.layerFrom({ access, name: handle, offline: false, now: new Date().toISOString(), raw: new Map([[id, { id, kind: 'orbis-world', version: 1, epoch: 1, data }]]), files: new Map(), rowFaults: [] });
};
export const stackOf = (...layers) => ({ layers, top: layers.at(-1), cut: null, faults: layers.flatMap((l) => l.faults) });
export const stateOf = (layers, others) => { const stack = stackOf(...layers); return M.planState(stack, new M.Contents(stack), others); };
export const clone = (x) => structuredClone(x);
export const codes = (list) => list.map((f) => f.code);
export const lines = (p) => p.changes.map((c) => M.changeLine(c));
export const refused = (p) => p.errors.map((e) => M.findingLine(e));
/** Import into the top one of the layers; the new top. */
export const importInto = async (layers, docs, others = async () => [], media = undefined) => {
  const p = await M.plan(docs, stateOf(layers, others), media === undefined ? {} : { media });
  if (p.change === null) throw new Error(`no change: ${p.empty ? 'empty' : refused(p).join('\n')}`);
  const saved = await M.commit(layers.at(-1), p.change);
  if (!saved.ok) throw new Error(`not saved: ${saved.why} ${saved.message}`);
  if (saved.layer.faults.length > 0) throw new Error(`faults: ${JSON.stringify(saved.layer.faults).slice(0, 600)}`);
  return { layer: saved.layer, p };
};
export const inside = (layer) => ({ world: layer.world.data, regions: [...layer.regions].map(([k, r]) => [k, r.data]), chunks: [...layer.chunks].map(([k, c]) => [k, c.data]), skeleton: [...layer.skeleton] });
/** Without what may count on: state and the counters. */
export const still = (layer) => { const all = clone(inside(layer)); delete all.world.state; delete all.world.next; delete all.world.stamp; return JSON.stringify([all.world, all.regions.sort(), all.chunks.sort(), all.skeleton.sort()]); };
