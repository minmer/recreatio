/**
 * "TAKE INTO ORBIS" AS A PAGE FOR A HEADLESS BROWSER, over a service that is only a map in the memory (orbisMemory.mjs) and an earlier world that
 * the app's own import builds from `doc` — for `app-orbis-transfer-view-check.mjs` and `app-orbis-transfer-size-check.mjs`.
 * Address: `lang`, `mode`, `reader`, `id`, `off`, `at` (where in the earlier world the quiet line stands, parts by "~").
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { buildPage } from './build.mjs';
import { answer, stubs } from './orbisMemory.mjs';

const APP = fileURLToPath(new URL('../../src/app/', import.meta.url)).replace(/\\/g, '/');
export const OLD = '99999999-9999-4999-8999-999999999999';

export async function transferPage(out, doc) {
  /* The worker as text: a page out of one file has no second one to load. */
  const worker = await build({ entryPoints: [`${APP}orbis/transfer/plan.worker.ts`], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error', define: { 'import.meta.env': '{"DEV":false,"VITE_APP_API":"http://orbis.test"}', 'import.meta.hot': 'undefined' } });
  writeFileSync(join(out, 'spawn.js'), `const text = ${JSON.stringify(worker.outputFiles[0].text)}; export const planWorker = () => { globalThis.__workers = (globalThis.__workers ?? 0) + 1; return new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })), { type: 'module' }); };`);
  writeFileSync(join(out, 'earlier.json'), JSON.stringify(doc));
  const ENTRY = `
  import { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import '${APP}styles/base.css';
  import '${APP}ui/ui.css';
  import TransferView from '${APP}orbis/ui/transfer/TransferView';
  import AlsoInOrbis from '${APP}orbis/ui/transfer/AlsoInOrbis';
  import { InOrbis } from '${APP}cogita/pointsHere/InOrbis';
  import { UiHosts } from '${APP}ui/dialogs';
  const q = new URLSearchParams(location.search);
  const lang = q.get('lang') ?? 'en';
  document.documentElement.dataset.mode = q.get('mode') ?? 'light';
  (globalThis as any).__recreatioI18n.app = lang;
  document.documentElement.lang = lang;
  if (q.get('off') === null) localStorage.setItem('recreatio.orbis', 'on'); else localStorage.removeItem('recreatio.orbis');
  for (const k of Object.keys(localStorage)) if (k.startsWith('recreatio.orbis.transfer')) localStorage.removeItem(k);
  (globalThis as any).__mem.libs.set('${OLD}', { libraryId: '${OLD}', areaId: 'area', name: '${doc.name}', kind: 'knowledge', writes: q.get('reader') === null, entries: new Map() });
  function Page() {
    const [n, setN] = useState(0);
    (window as any).__anew = () => setN((x) => x + 1);
    return <><div data-line=""><AlsoInOrbis key={'a' + n} libraryId="${OLD}" trail={(q.get('at') ?? '').split('~')} /></div><div data-panel=""><InOrbis libraryId="${OLD}" id="@vw/t/rain" /></div><TransferView key={n} libraryId={q.get('id') ?? '${OLD}'} go={(path) => { (window as any).__went = path; }} /><UiHosts /></>;
  }
  createRoot(document.getElementById('root')!).render(<Page />);
  `;
  const written = {};
  const member = `
  /* What a row of the list says is enough for the way; whether somebody answers shows when it is asked. */
  export const memberAccess = (ring, row) => {
    const ask = async () => accessTo(ring, row.libraryId);
    return { library: row.libraryId, areaId: row.areaId, door: 'member', writes: row.writes, nameSealed: '', nameEpoch: 1, entries: async (...a) => (await ask()).entries(...a), key: async () => new Uint8Array(32), newest: async () => ({ epoch: 1, key: new Uint8Array(32) }), file: async (f) => (await ask()).file(f) };
  };`;
  for (const [name, was] of Object.entries(stubs)) {
    const text = name === 'store/access' && !was.includes('memberAccess') ? was + member : was;
    written[name] = join(out, `${name.replace('/', '-')}.js`); writeFileSync(written[name], text); }
  const own = {
    me: `export const useWho = () => ({ id: 'me' }); const me = { ring: {}, person: { id: 'p', wrapPublicKey: 'AAAA' }, roles: [], names: new Map() }; export const useMe = () => me; export const loadMe = async () => me;`,
    area: `export const loadAreas = async () => ({ areas: [{ areaId: 'area', name: 'My class', myLevel: 'admin', heldEpochs: 1, personal: false, publicLevel: 'none' }] });`,
    agenda: `export const ensurePrivateArea = async () => 'area';`,
    pick: `export const AreaPick = ({ label }) => <select aria-label={label}><option>My class</option></select>;`,
    features: `export const orbisFeatures = async () => ({ orbis: true }); export const missingText = () => '';`,
    /* Beside the tab: the invented world, built by the app's own import. A picture is a few bytes, one is missing. */
    worlds: `import { memoryBase } from '${APP}cogita/memoryBase'; import earlier from './earlier.json';
  let kept;
  export async function openAside(_me, id) { if (kept !== undefined) return { lib: kept, missing: 0 }; const made = await memoryBase(earlier, { libraryId: id, areaId: 'area' }); if (made.error) throw new Error(made.error);
    made.lib.store.fileBlob = async (ref) => (ref.file.startsWith('1111') ? null : new Blob([new Uint8Array(40)])); kept = made.lib; globalThis.__opened = performance.now(); return { lib: made.lib, missing: 0 }; }`
  };
  for (const [name, text] of Object.entries(own)) { written[name] = join(out, `own-${name}.${name === 'pick' ? 'jsx' : 'js'}`); writeFileSync(written[name], text); }
  const entry = join(out, 'entry.tsx');
  writeFileSync(entry, ENTRY);
  return buildPage(out, 'transfer', entry, {
    lang: 'en', body: 'margin:0;padding:12px',
    setup: (b) => {
      b.onResolve({ filter: /^\.\/spawn$/ }, (a) => (/orbis[\\/]transfer$/.test(a.resolveDir) ? { path: join(out, 'spawn.js') } : undefined));
      /* The store is asked from `orbis/transfer` as well. */
      b.onResolve({ filter: /^\.\.\/store\/(access|copy)$/ }, (a) => ({ path: written[`store/${a.path.slice(9)}`] }));
      answer(written, APP)(b);
      for (const [filter, file] of [[/core\/me$/, written.me], [/areas\/area$/, written.area], [/calendar\/agenda$/, written.agenda], [/areas\/AreaPick$/, written.pick], [/store\/features$/, written.features], [/cogita\/worlds$/, written.worlds]]) {
        b.onResolve({ filter }, (a) => (/\/app\/orbis(\/|$)/.test(a.resolveDir.replace(/\\/g, '/')) ? { path: file } : undefined));
      }
    }
  });
}
