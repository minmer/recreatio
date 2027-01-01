/**
 * 2026-12-25 — A TOWER'S LASTING ADDRESS AND „WHERE I SPOKE ABOUT THIS" (Common goal, Cogita package 2; COGITA.md §14 „Addresses").
 *
 * Without a browser (pure: `routes.ts` parsePath, `ui/stage/stageModel.ts`, `cogita/pointsHere/{towerAddress,textsHere}.ts`):
 *   P1 `…/swiat/wieza/@zs%2Ft%2Fkrzyz` (and with a view before it) is read — every segment decoded — to the focus
 *      {kind:'tower', id:'@zs/t/krzyz'}; written without %2F the name falls apart (why it must be percent-encoded)
 *   P2 the copied address: the base's `href` + `wieza/<uuid>` (the view only when it is not the base's own world), origin + path
 *      before the hash; read back it is the same tower
 *   P3 the rows: newest first as given, the place in the text (a point of the plan → the address opens there), the newest delivery,
 *      where it was spoken, one row per text
 * In a browser (headless Edge/Chrome, `harness/cdp.mjs`, own profile, deleted afterwards; the harness `harness/towerTexts.tsx`:
 * the real world screen over a made-up world, 700 long made-up texts in an open Scriptorium, one Scriptorium closed):
 *   B1 the address with the lasting name (and with the view) opens that tower's box; `byImportRef` resolves the name to its id
 *   B2 „More" holds „Copy address"; the address is the lasting one and opens the same tower again
 *   B3 a tap on a tower → its box stands: as quickly with this package as without it (390×844, CPU 4×, 5 taps each)
 *   B4 „More" → the list of texts is shown within 2 s (390×844, CPU 4×), the first time (the index cold) and again
 *   B5 with a Scriptorium closed the Missing line names it; its button opens it and the list grows by its texts
 *   B6 a tower no text points at: one quiet line (and the Missing line while a Scriptorium is closed)
 *   B7 Tab reaches the links of the list and the copy button
 *   B8 pictures at 390×844 and 1280×800, light and dark (with a shots folder)
 *
 *   node scripts/app-tower-address-check.mjs [shots-dir]      (NO_BROWSER=1: only the pure part)
 */
import { build } from 'esbuild';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const APP = join(FE, 'src/app/').split(sep).join('/');
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const work = await mkdtemp(join(tmpdir(), 'tower-address-'));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const ok = (cond, name) => check(name, cond === true, true);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.floor((s.length - 1) / 2)]; };

/* -- The pure part --------------------------------------------------------------------------------------------------------- */
await build({
  stdin: {
    contents: `export { parsePath } from '${APP}routes'; export { readWorldTrail, worldTrail } from '${APP}ui/stage/stageModel';
export { towerHash, fullAddress } from '${APP}cogita/pointsHere/towerAddress'; export { textsHere, bestPlace } from '${APP}cogita/pointsHere/textsHereModel';
export { cogitaPath } from '${APP}cogita/parts';`,
    resolveDir: FE, loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'pure.mjs'), logLevel: 'error', jsx: 'automatic',
  loader: { '.json': 'json', '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false }) }
});
const M = await import(pathToFileURL(join(work, 'pure.mjs')).href);
const BASE = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
const TOWER = '7a3e0c1d-2b4f-4c5a-8d6e-e00000000042';
/** The world's own trail as the workspace reads an address: learn/<base>/swiat/… */
const worldOf = (hash) => { const tail = M.parsePath(hash).tail; return tail[0] === 'learn' && tail[2] === 'swiat' ? { base: tail[1], ...M.readWorldTrail(tail.slice(3)) } : null; };
{
  check('P1 …/swiat/wieza/@zs%2Ft%2Fkrzyz → the tower by its lasting name', worldOf(`#/workspace/learn/${BASE}/swiat/wieza/@zs%2Ft%2Fkrzyz`), { base: BASE, view: null, focus: { kind: 'tower', id: '@zs/t/krzyz' } });
  check('P1 with a view before it', worldOf(`#/workspace/learn/${BASE}/swiat/v-world/wieza/@zs%2Ft%2Fkrzyz`), { base: BASE, view: 'v-world', focus: { kind: 'tower', id: '@zs/t/krzyz' } });
  check('P1 %40 for „@" reads the same', worldOf(`#/workspace/learn/${BASE}/swiat/wieza/%40zs%2Ft%2Fkrzyz`)?.focus, { kind: 'tower', id: '@zs/t/krzyz' });
  check('P1 without %2F the name falls apart (so it must be percent-encoded)', worldOf(`#/workspace/learn/${BASE}/swiat/wieza/@zs/t/krzyz`)?.focus, { kind: 'tower', id: '@zs' });
  const href = (...tail) => M.cogitaPath(BASE, ...tail);
  const hash = M.towerHash(href, TOWER, 'v-world', 'v-world');
  check('P2 the hash of a tower in the base\'s own world: no view in it', hash, `#/workspace/learn/${BASE}/swiat/wieza/${TOWER}`);
  check('P2 in another world view the view stands before it', M.towerHash(href, TOWER, 'v-other', 'v-world'), `#/workspace/learn/${BASE}/swiat/v-other/wieza/${TOWER}`);
  const full = M.fullAddress(hash, { origin: 'https://recreatio.pl', pathname: '/', href: 'https://recreatio.pl/?x=1#/workspace/learn' });
  check('P2 the copied address: origin + path + the hash', full, `https://recreatio.pl/#/workspace/learn/${BASE}/swiat/wieza/${TOWER}`);
  check('P2 read back it is the same tower', worldOf(new URL(full).hash), { base: BASE, view: null, focus: { kind: 'tower', id: TOWER } });
  check('P2 a file: page (no origin): the address up to its query', M.fullAddress(hash, { origin: 'null', pathname: '/C:/x/t.html', href: 'file:///C:/x/t.html?gfx=simple#/old' }), `file:///C:/x/t.html${hash}`);

  const text = (id, data) => ({ id, data });
  const st = { libraryId: 'w1', name: 'Kazania' };
  const texts = [
    { text: text('t1', { title: 'Krzyż i chleb', place: 'Tyniec' }), store: st, deliveries: [text('d1', { date: '2026-03-02', place: 'Kraków, Mariacki' }), text('d0', { date: '2025-01-01', place: 'Tyniec' })], date: '2026-03-02', place: '' },
    { text: text('t2', { title: '' }), store: st, deliveries: [], date: '2025-11-09', place: 'J 19,25' },
    { text: text('t3', { title: 'Z wygłoszenia' }), store: st, deliveries: [text('d3', { date: '2024-05-05', occasion: 'Rekolekcje' })], date: '2024-05-05', place: '' },
    { text: text('t1', { title: 'Krzyż i chleb' }), store: st, deliveries: [], date: '2020-01-01', place: '' }
  ];
  const places = new Map([
    ['t1', [{ from: 't1', field: 'about', where: '' }, { from: 't1', field: 'plan', at: 'z2', where: 'plan, point 2' }]],
    ['t2', [{ from: 't2', field: 'about', where: '' }]],
    ['d3', [{ from: 'd3', field: 'transcript', where: 'transcript' }]]
  ]);
  const rows = M.textsHere(texts, (ids) => ids.flatMap((id) => places.get(id) ?? []));
  check('P3 one row per text, newest first as given', rows.map((r) => r.textId), ['t1', 't2', 't3']);
  check('P3 a point of the plan: the place in words, the address opens there with the newest delivery', [rows[0].where, rows[0].point, rows[0].delivery, rows[0].href],
    ['plan, point 2', 'z2', 'd1', '#/workspace/scriptorium/w1/kazania/kazanie/t1/-/z2/d1']);
  check('P3 where it was spoken: the newest delivery\'s place; the number of deliveries', [rows[0].spokenAt, rows[0].deliveries], ['Kraków, Mariacki', 2]);
  check('P3 the text as a whole (about): no point; without deliveries the locator is the place; the page of the text', [rows[1].point, rows[1].delivery, rows[1].where, rows[1].href, rows[1].title],
    [null, null, 'J 19,25', '#/workspace/scriptorium/w1/kazania/kazanie/t2', '']);
  check('P3 a pointer in a delivery opens that delivery; its occasion when it has no place', [rows[2].delivery, rows[2].where, rows[2].spokenAt, rows[2].href],
    ['d3', 'transcript', 'Rekolekcje', '#/workspace/scriptorium/w1/kazania/kazanie/t3/-/-/d3']);
  check('P3 the best place: a plan point before words, words before nothing', [M.bestPlace([{ from: 'a', field: 'body', where: 'text' }, { from: 'a', field: 'plan', at: 'z1', where: 'plan' }])?.at, M.bestPlace([{ from: 'a', field: 'about', where: '' }])],
    ['z1', null]);
}

/* -- The browser part ------------------------------------------------------------------------------------------------------ */
const OLD_EXTRA = 'towerExtra={(id) => <>{readingAt(id)}<WorldsSection data={lib.entry(id)?.data} compact /></>}';
const EXTRA = /towerExtra=\{\(id\) => <>[\s\S]*?<\/>\}/;

/** The harness page (`harness/towerTexts.tsx`) with every dictionary; `before`: the tower's „More" as it was before this package. */
async function buildHarness(outDir, before) {
  await mkdir(outDir, { recursive: true });
  const lit = (p) => JSON.stringify(p.split(sep).join('/'));
  let dicts = '';
  const parts = {};
  for (const lang of ['pl', 'en', 'de']) {
    parts[lang] = [];
    for (const f of (await readdir(join(FE, 'src/locales', lang))).filter((x) => x.endsWith('.json'))) {
      const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dicts += `import ${id} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dicts += `(globalThis as any).__recreatioI18n = { app: 'en', dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  await writeFile(join(outDir, 'dicts.ts'), dicts);
  await writeFile(join(outDir, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'harness/towerTexts.tsx'))};\n`);
  await writeFile(join(outDir, 'wmInputStub.ts'), 'export const worldInputOf = () => (globalThis as any).__wmInput;\n');
  /** Change a file only in this bundle: `edit(src)` → the new source, or throws when the file no longer looks as expected. */
  const patch = (b, filter, edit) => b.onLoad({ filter }, async (a) => ({ contents: edit(await readFile(a.path, 'utf8'), a.path), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: dirname(a.path) }));
  const must = (src, what, file) => { if (!src.includes(what)) throw new Error(`harness: ${file} no longer has ${what}`); return src; };
  await build({
    entryPoints: { tower: join(outDir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(outDir, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
    plugins: [{ name: 'harness', setup(b) {
      b.onResolve({ filter: /worksheet\/LayerLinks$/ }, () => ({ path: join(HERE, 'harness/stubLayers.ts') }));
      /* The world comes from the fixture: the map's core reads it instead of the store. */
      b.onResolve({ filter: /^\.\/wmInput$/ }, (a) => (/mapCore\.ts$/.test(a.importer) ? { path: join(outDir, 'wmInputStub.ts') } : undefined));
      /* Where `loadedStores()` and the library rows look: handed to the page (nothing of them changes). */
      patch(b, /[\\/]library[\\/]libraryStore\.ts$/, (src, f) => `${must(src, 'const stores = new Map<string, LibraryStore>();', f)}\n;(globalThis as any).__harnessStores = stores;\n`);
      patch(b, /[\\/]library[\\/]library\.ts$/, (src, f) => `${must(src, 'const openedRows = new Map<string, LibraryRow>();', f)}\n;(globalThis as any).__harnessRows = { rows: openedRows, names: openedNames, kinds: openedKinds };\n`);
      /* A ring, so the Missing line's button may open the closed Scriptorium (its store answers `ready()` itself). */
      patch(b, /[\\/]core[\\/]ringOf\.ts$/, (src, f) => must(src, 'export const ringHere = (): Ring | null => cached?.keys.ring ?? null;', f)
        .replace('export const ringHere = (): Ring | null => cached?.keys.ring ?? null;', 'export const ringHere = (): Ring | null => (globalThis as any).__harnessRing ?? cached?.keys.ring ?? null;'));
      /* The map's handle for the driver (where a tower stands on the screen); `before`: the tower's „More" as before this package. */
      patch(b, /[\\/]worldmap[\\/]WorldLandscape\.tsx$/, (src, f) => {
        let out = must(src, 'useRegisterPlaces(opener);', f).replace('useRegisterPlaces(opener);', 'useRegisterPlaces(opener); (globalThis as any).__wlMap = mapRef;');
        if (before) { if (!EXTRA.test(out)) throw new Error(`harness: ${f} no longer has towerExtra={(id) => <>…</>}`); out = out.replace(EXTRA, OLD_EXTRA); }
        return out;
      });
    } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.clear();sessionStorage.clear();var g=q.get("gfx");if(g)localStorage.setItem("cg-wm-graphics",g);localStorage.setItem("cg-wm-invite","0");}catch(e){}
window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const html = join(outDir, 'tower.html');
  await writeFile(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>body{margin:0;padding:0}</style><link rel="stylesheet" href="out/tower.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/tower.js"></script></body></html>`);
  return html;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (api, name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); };

if (process.env.NO_BROWSER !== '1') {
  if (findBrowser() === null) { failed += 1; console.error('FAIL no browser (NO_BROWSER=1 runs only the pure part)'); }
  else {
    const t0 = Date.now();
    const pageAfter = await buildHarness(join(work, 'after'), false);
    const pageBefore = await buildHarness(join(work, 'before'), true);
    console.log(`     (harness built in ${Date.now() - t0} ms)`);
    const urlOf = (page, query, hash = '') => `${pathToFileURL(page).href}?${query}${hash}`;
    const go = async (api, url) => { await api.send('Page.navigate', { url: 'about:blank' }); await sleep(100); await api.send('Page.navigate', { url }); };
    const gate = (api) => api.until(`document.querySelector('[data-world-gate="open"]') !== null && !!window.__tt && window.__tt.map() !== null`, 60000);
    const boxOf = (api) => api.eval(`document.querySelector('.rg-box:not([inert])')?.dataset.rgBoxTower ?? null`);
    const rect = async (api, sel) => JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })())`));
    const tap = async (api, x, y, touch) => { if (touch) { await api.touch('touchStart', [[x, y]]); await sleep(40); await api.touch('touchEnd', []); } else await api.click(x, y); };
    const throttle = (api, rate) => api.send('Emulation.setCPUThrottlingRate', { rate });
    /* 2026-12-25 — "stands" also means the box no longer travels with the camera (the glide to the tower can outlast the box's own
       animations, most at CPU 4×): the same place six times, 150 ms apart (twice was not enough, 2027-01-01: the glide can begin later than that). A tap measured while it still moved went to the map and closed it. */
    const standing = async (api) => {
      const calm = await api.until(`(() => { const b = document.querySelector('.rg-box:not([inert])'); return b !== null && b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running') && !(window.__m3 && window.__m3.busy()); })()`, 8000);
      let last = null, same = 0;
      for (const t0 = Date.now(); Date.now() - t0 < 12000; await sleep(150)) {
        const at = await api.eval(`(() => { const b = document.querySelector('.rg-box:not([inert])'); if (b === null) return null; const r = b.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); })()`);
        same = at !== null && at === last ? same + 1 : 0;
        if (same >= 5) return calm;
        last = at;
      }
      return false;
    };
    const openMore = async (api, touch) => {
      const at = await rect(api, '.rg-box [data-rg-action="more"]');
      if (at === null) return false;
      await tap(api, at.x, at.y, touch);
      return api.until(`document.querySelector('.rg-more [data-texts-here="ready"]') !== null`, 15000);
    };
    const closeMore = async (api) => { await api.eval(`document.querySelector('[data-rg-more-back]')?.click()`); await api.until(`document.querySelector('.rg-more') === null`, 3000); };
    const towers = async (api) => JSON.parse(await api.eval('JSON.stringify(window.__tt.towers)'));
    const T = async (api, k) => api.eval(`window.__tt.${k}`);

    /** B3: taps on towers whose box is closed → the box stands. `ms` per tap (from the page's own clocks). */
    async function tapTimes(page, label) {
      const api = await launch({ page, width: 390, height: 844, touch: true });
      try {
        await go(api, urlOf(page, 'gfx=simple'));
        ok(await gate(api), `${label}: the world screen is open (${JSON.stringify(api.problems.slice(0, 2))})`);
        const list = await towers(api);
        const picks = [list[5], list[20], list[40], list[60], list[80], list[100]].filter((x) => x !== undefined);
        await throttle(api, 4);
        const seen = [], still = [];
        for (const id of picks) {
          /* bring it into view with its box, close the box, then tap it as a finger would */
          await api.eval(`window.__tt.map().show('place', ${JSON.stringify(id)})`);
          await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(id)}`, 8000);
          await standing(api);
          await api.key('Escape');
          await api.until(`document.querySelector('.rg-box:not([inert])') === null`, 3000);
          await sleep(700);
          const spot = JSON.parse(await api.eval(`JSON.stringify(window.__tt.map().spot('place', ${JSON.stringify(id)}))`));
          if (spot === null) continue;
          const free = await api.eval(`(() => { const e = document.elementFromPoint(${spot.x}, ${spot.y}); return e !== null && e.closest('.rg-pillars, .rg-stage canvas, canvas') !== null && e.closest('.wk-above, .rg-ring, .rg-help, .rg-page') === null; })()`);
          if (!free) continue;
          await api.eval(`window.__tt.armBox(${JSON.stringify(id)})`);
          await tap(api, spot.x, spot.y, true);
          await api.until('window.__tt.mark().still !== null', 8000);
          const m = JSON.parse(await api.eval('JSON.stringify(window.__tt.mark())'));
          if (m.t0 !== null && m.still !== null && m.seen !== null) { seen.push(m.seen - m.t0); still.push(m.still - m.t0); }
          await api.key('Escape');
          await sleep(300);
        }
        await throttle(api, 1);
        for (const p of api.problems.slice(0, 3)) console.log(`     (${label}: ${p})`);
        return { seen, still };
      } finally { await api.close(); }
    }

    /* B1, B2, B4–B8 on the page with this package */
    const api = await launch({ page: pageAfter, width: 390, height: 844, touch: true });
    const numbers = {};
    try {
      /* B1 — the address with the lasting name */
      await go(api, urlOf(pageAfter, 'gfx=simple', '#/workspace/learn/7a3e0c1d-2b4f-4c5a-8d6e-000000000b01/swiat/wieza/@zs%2Ft%2Fkrzyz'));
      ok(await gate(api), `B1 the world screen is open (${JSON.stringify(api.problems.slice(0, 2))})`);
      const chosen = await T(api, 'chosen');
      check('B1 byImportRef resolves the lasting name to the tower\'s id', await api.eval(`window.__tt.lib.byImportRef('zs/t/krzyz', 'entity')?.id ?? null`), chosen);
      ok(await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(chosen)}`, 15000), `B1 …/swiat/wieza/@zs%2Ft%2Fkrzyz opens the box of that tower (${await boxOf(api)})`);
      await standing(api);
      await shot(api, 'tower-by-name-390');
      await go(api, urlOf(pageAfter, 'gfx=simple', '#/workspace/learn/7a3e0c1d-2b4f-4c5a-8d6e-000000000b01/swiat/v-world/wieza/@zs%2Ft%2Fkrzyz'));
      ok(await gate(api), 'B1 (with the view) the world screen is open');
      ok(await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(chosen)}`, 15000), `B1 …/swiat/v-world/wieza/@zs%2Ft%2Fkrzyz opens the same tower (${await boxOf(api)})`);
      await standing(api);

      /* B4 (and B5) — „More" → the list, CPU 4×, the index cold: the first time in this page */
      const texts = await T(api, 'texts'), chars = await T(api, 'chars');
      console.log(`     (made-up Scriptorium: ${texts} texts, ${(chars / 1e6).toFixed(1)} M characters, ~${Math.round(chars / texts / 6.5)} words each)`);
      await throttle(api, 4);
      await api.eval('window.__tt.armMore()');
      ok(await openMore(api, true), 'B4 „More" shows the list of texts');
      const cold = JSON.parse(await api.eval('JSON.stringify(window.__tt.mark())'));
      numbers.moreCold = Math.round(cold.seen - cold.t0);
      ok(numbers.moreCold <= 2000, `B4 the list follows within 2 s on a phone (CPU 4×, index cold): ${numbers.moreCold} ms`);
      check('B4 the 17 texts that point at the tower, newest first', await api.eval(`(() => { const s = document.querySelector('.rg-more [data-texts-here]'); return s === null ? null : Number(s.dataset.textsHereCount); })()`), 17);
      ok(await api.eval(`(() => { const d = [...document.querySelectorAll('.rg-more .cg-ph-day')].map((e) => e.getAttribute('datetime')); return d.length > 1 && d.every((x, i) => i === 0 || d[i - 1] >= x); })()`), 'B4 the days are newest first');
      ok(await api.eval(`[...document.querySelectorAll('.rg-more [data-text-here] a')].every((a) => a.getAttribute('href').startsWith('#/workspace/scriptorium/7a3e0c1d-2b4f-4c5a-8d6e-000000000c01/kazania/kazanie/'))`), 'B4 each row links to the one page of its text');
      ok(await api.eval(`[...document.querySelectorAll('.rg-more [data-text-here-point="z2"] a')].length === 5 && [...document.querySelectorAll('.rg-more [data-text-here-point="z2"] a')].every((a) => /\\/z2(\\/|$)/.test(a.getAttribute('href')))`), 'B4 the 5 texts that name it at a point of their plan open at that point');
      /* B5 — the closed Scriptorium */
      ok(await api.eval(`(() => { const m = document.querySelector('.rg-more [data-texts-here] [data-missing-stores]'); return m !== null && m.dataset.missingStores === '1' && m.textContent.includes('Kazania 2018'); })()`), 'B5 the Missing line names the closed Scriptorium');
      await throttle(api, 1);
      await shot(api, 'more-texts-390-light');
      await api.eval(`document.querySelector('.rg-more [data-missing-open]').click()`);
      ok(await api.until(`document.querySelector('.rg-more [data-texts-here] [data-missing-stores]') === null && Number(document.querySelector('.rg-more [data-texts-here]').dataset.textsHereCount) === 20`, 8000), 'B5 its button opens it: the line goes, its 3 texts join the list (20)');
      ok(await T(api, 'closed()'), 'B5 the closed store is open now');
      /* B7 — the keyboard: Tab from „‹ Back" reaches the links and the copy button */
      await api.eval(`document.querySelector('[data-rg-more-back]').focus()`);
      const reached = new Set();
      for (let i = 0; i < 60 && !(reached.has('link') && reached.has('copy')); i += 1) {
        await api.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        const at = await api.eval(`(() => { const e = document.activeElement; return e === null ? '' : e.matches('.cg-ph-link') ? 'link' : e.matches('[data-copy-address-btn]') ? 'copy' : e.matches('[data-missing-open]') ? 'open' : e.tagName; })()`);
        reached.add(at);
      }
      ok(reached.has('link') && reached.has('copy'), `B7 Tab reaches the links and the copy button (${[...reached].join(', ')})`);
      await shot(api, 'more-keyboard-390');
      /* B2 — Copy address */
      const address = await api.eval(`document.querySelector('.rg-more [data-copy-address]')?.dataset.copyAddress ?? null`);
      check('B2 „More" offers the tower\'s lasting address (its UUID, no view: the base\'s own world)', address, `${pathToFileURL(pageAfter).href}#/workspace/learn/7a3e0c1d-2b4f-4c5a-8d6e-000000000b01/swiat/wieza/${chosen}`);
      await api.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => undefined);
      await api.eval(`document.querySelector('.rg-more [data-copy-address-btn]').click()`);
      ok(await api.until(`['copied', 'manual'].includes(document.querySelector('.rg-more [data-copy-address-btn]').dataset.copyAddressBtn)`, 3000), `B2 the button copies (or shows the address to copy by hand): ${await api.eval(`document.querySelector('.rg-more [data-copy-address-btn]').dataset.copyAddressBtn`)}`);
      if ((await api.eval(`document.querySelector('.rg-more [data-copy-address-btn]').dataset.copyAddressBtn`)) === 'manual') check('B2 the field holds the address', await api.eval(`document.querySelector('.rg-more [data-copy-address-field]')?.value ?? null`), address);
      await shot(api, 'more-copied-390');
      /* B4 again: the index warm */
      await closeMore(api);
      await throttle(api, 4);
      await api.eval('window.__tt.armMore()');
      ok(await openMore(api, true), 'B4 „More" again');
      const warm = JSON.parse(await api.eval('JSON.stringify(window.__tt.mark())'));
      numbers.moreWarm = Math.round(warm.seen - warm.t0);
      ok(numbers.moreWarm <= 2000, `B4 again (index warm): ${numbers.moreWarm} ms`);
      await throttle(api, 1);
      await closeMore(api);
      /* B2 — the copied address opens the same tower */
      await go(api, address);
      ok(await gate(api), 'B2 the copied address opens the world screen');
      ok(await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(chosen)}`, 15000), `B2 … at the same tower (${await boxOf(api)})`);
      /* B6 — a tower no text points at (a fresh page: the second Scriptorium closed again) */
      const lonely = await T(api, 'lonely');
      await api.eval(`window.__tt.map().show('place', ${JSON.stringify(lonely)})`);
      await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(lonely)}`, 8000);
      await standing(api);
      ok(await openMore(api, true), 'B6 „More" of a tower no text points at');
      ok(await api.eval(`document.querySelector('.rg-more [data-texts-here-none]') !== null && document.querySelector('.rg-more [data-texts-here] [data-missing-stores="1"]') !== null`), 'B6 one quiet line, and the Missing line while a Scriptorium is closed');
      await shot(api, 'more-empty-390');
      await closeMore(api);
      /* B8 — pictures: 390×844 and 1280×800, light and dark */
      for (const [w, h, dark] of [[390, 844, true], [1280, 800, false], [1280, 800, true]]) {
        await api.size(w, h, w < 800);
        await go(api, urlOf(pageAfter, `gfx=simple${dark ? '&dark=1' : ''}`, `#/workspace/learn/7a3e0c1d-2b4f-4c5a-8d6e-000000000b01/swiat/wieza/${chosen}`));
        await gate(api);
        await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(chosen)}`, 15000);
        await standing(api);
        const opened = await openMore(api, w < 800);
        ok(opened, `B8 „More" with the list at ${w}×${h}${dark ? ', dark' : ''}`);
        /* nothing wider than the page; the list's links are big enough to tap */
        ok(await api.eval(`(() => { const s = document.querySelector('.rg-more [data-texts-here]'); const p = document.querySelector('.rg-more .rg-page-body'); if (!s || !p) return false; const a = [...s.querySelectorAll('.cg-ph-link')]; return s.scrollWidth <= p.clientWidth + 1 && a.every((x) => x.getBoundingClientRect().height >= 40); })()`), `B8 nothing sticks out, rows ≥ 40 px high at ${w}×${h}${dark ? ', dark' : ''}`);
        await shot(api, `more-texts-${w}-${dark ? 'dark' : 'light'}`);
      }
      /* the page's own errors (a failing look of the driver, `eval:`, is a FAIL above already) */
      const errors = api.problems.filter((p) => !p.startsWith('eval:') && !/favicon|ERR_FILE_NOT_FOUND|net::/.test(p));
      for (const p of errors.slice(0, 5)) console.log(`     (page: ${p})`);
      ok(errors.length === 0, `no errors on the page (${errors.length})`);
    } finally { await api.close(); }

    /* B3 — a tap → the box stands, without and with this package */
    const was = await tapTimes(pageBefore, 'B3 before');
    const now = await tapTimes(pageAfter, 'B3 after');
    const mb = median(was.still), ma = median(now.still);
    numbers.boxBefore = Math.round(mb); numbers.boxAfter = Math.round(ma);
    numbers.boxSeenBefore = Math.round(median(was.seen)); numbers.boxSeenAfter = Math.round(median(now.seen));
    console.log(`     (B3 box stands, ms per tap — before: ${was.still.map(Math.round).join(', ')}; after: ${now.still.map(Math.round).join(', ')})`);
    ok(was.still.length >= 3 && now.still.length >= 3, `B3 enough taps measured (${was.still.length} / ${now.still.length})`);
    ok(ma <= mb * 1.15 + 40, `B3 the box of a tower stands as quickly as before (median ${numbers.boxAfter} ms with, ${numbers.boxBefore} ms without; box there after ${numbers.boxSeenAfter} / ${numbers.boxSeenBefore} ms)`);
    console.log(`     numbers: ${JSON.stringify(numbers)}`);
  }
}

await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
