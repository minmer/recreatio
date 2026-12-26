/**
 * 2026-12-25 — „UCZ SIĘ" FROM A QUESTION OF THE LIBRARY INTO THE WORLD AND BACK (Common goal, Cogita package 4; joint 9, DECISIONS.md
 * A3.9; COGITA.md §14 „Joint 9").
 *
 * Without a browser (pure: `learnHere/nextTower.ts`, `ui/stage/stageModel.ts`, `routes.ts`, `pointsHere/{towerAddress,questionsHereModel}.ts`):
 *   P1 the rule: the first of the given towers that is not conquered, in their order (what is no tower is left out, a tower named twice
 *      counts once); all conquered → the one that has faded most (the map's own measure `guardianTone`; the same tone → the one whose
 *      falls first; no questions → counts as fully known); none → null
 *   P2 the address: the lasting tower address with the way back (`?z=`); the world reads the same tower from it (the way back does not
 *      leak into the trail); the way back is exactly the page it came from (its own query too); a second way back replaces the first
 *   P3 „In my questions": nodes of an index naming the tower in `about` (Temat / Dla kogo), nothing else, each once
 * In a browser (headless Edge/Chrome, `harness/cdp.mjs`, own profile, deleted afterwards; the harness `harness/learnHere.tsx`: a made-up
 * question page with the real `LearnHere`, the real world screen over a made-up world, a local learner with made-up answers):
 *   B1 the question page shows „Ucz się" with the first tower not conquered, its name and „1 of 3 conquered"; the link has the way back
 *   B2 a click opens the world at that tower (its box); ‹ says „Back to the previous page"; the entry notes where it came from
 *   B3 what this package reads of every tower is what the map's own model says (conquered, how faded)
 *   B4 ‹ (first the box, then the world) ends at exactly that question page — no new entry in the history
 *   B5 the browser's Back does the same
 *   B6 all conquered → the one that has faded most; B7 no tower → no button
 *   B8 the address opened by itself (a new tab, no entry it came from): ‹ still ends at the question page, replacing the world's entry
 *   B9 the tower's „More": „In my questions" with a link to that question page
 *   B10 the keyboard: Tab to „Ucz się", Enter, Esc back to the question page
 *   B11 how long joint 9 takes (the world and its model without drawing, 117 towers, CPU 4×)
 *   B12 pictures at 390×844 and 1280×800, light and dark, keyboard (with a shots folder); 360 px: nothing sticks out
 *
 *   node scripts/app-learn-here-check.mjs [shots-dir]      (NO_BROWSER=1: only the pure part)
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
const work = await mkdtemp(join(tmpdir(), 'learn-here-'));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const ok = (cond, name) => check(name, cond === true, true);

/* -- The pure part --------------------------------------------------------------------------------------------------------- */
await build({
  stdin: {
    contents: `export { pickTower } from '${APP}cogita/learnHere/nextTower'; export { buildModel, buildModelWorld, guardianTone } from '${APP}cogita/worldmap/model';
export { parsePath, viewPath } from '${APP}routes'; export { readWorldTrail, withBack, backOf } from '${APP}ui/stage/stageModel';
export { towerHash } from '${APP}cogita/pointsHere/towerAddress'; export { questionsHere } from '${APP}cogita/pointsHere/questionsHereModel';
export { cogitaPath } from '${APP}cogita/parts';`,
    resolveDir: FE, loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'pure.mjs'), logLevel: 'error', jsx: 'automatic',
  loader: { '.json': 'json', '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false }) }
});
const M = await import(pathToFileURL(join(work, 'pure.mjs')).href);
const BASE = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
const WRITING = '7a3e0c1d-2b4f-4c5a-8d6e-000000000c01';
const NODE = '7a3e0c1d-2b4f-4c5a-8d6e-c00000000011';
{
  const NOW = Date.UTC(2026, 11, 25, 12);
  const D = 86_400_000;
  /* The model's own states (2026-12-26: knowness): towers of two questions, answered at different times; `n` has no questions. */
  const H = D / 24;
  const seenAt = { a: [[NOW - 4 * D, NOW - 1 * D], [NOW - 4 * D, NOW - 1 * D]], b: [[NOW - 1 * H], []], c: [[], []], d: [[NOW - 20 * D, NOW - 18 * D], [NOW - 20 * D, NOW - 18 * D]], e: [[NOW - 2 * H], [NOW - 2 * H]], n: [] };
  const groupsOf = (id) => seenAt[id].map((_, i) => `g/${id}/${i}`);
  const ids = Object.keys(seenAt);
  const mw = M.buildModelWorld({ towers: ids.map((id) => ({ id, needs: [], groups: groupsOf(id) })), cardGroup: new Map(ids.flatMap(groupsOf).map((g) => [`c/${g}`, g])) });
  const answers = ids.flatMap((id) => seenAt[id].flatMap((ts, i) => ts.map((at) => ({ key: `c/g/${id}/${i}`, group: `g/${id}/${i}`, at, correctness: 1, via: 'rev' }))));
  const S = M.buildModel(mw, answers, NOW).towers;
  const of = (id) => S.get(id);
  check('P1 the made-up towers: a, d, e, n are won, b (one of two known) and c are open', ids.map((id) => of(id).conquered), [true, false, false, true, true, true]);
  check('P1 the first not conquered, in the given order', M.pickTower(['a', 'b', 'c'], of, NOW), { id: 'b', done: 1, all: 3, why: 'open' });
  check('P1 the order is the given one (c before b)', M.pickTower(['a', 'c', 'b'], of, NOW)?.id, 'c');
  check('P1 what is no tower is left out; a tower named twice counts once', M.pickTower(['zzz', 'a', 'a', 'c'], of, NOW), { id: 'c', done: 1, all: 2, why: 'open' });
  /* a: repeated after 3 days, a day ago → firm. d: interval 6 days, 18 days ago → √(10/28) = 0.598. e: 15 minutes, 2 hours ago → √(10/73) = 0.370;
     the tone is (knowness − 0.1)/0.9 of what the win needs (three quarters, here with both questions the same). */
  const toneFrom = (k) => Math.min(1, ((k - 0.1) / 0.9) / 0.75);
  const three = (x) => Math.round(x * 1000) / 1000;
  check('P1 the tones the map would draw (a, d, e)', ['a', 'd', 'e'].map((id) => three(M.guardianTone(of(id), NOW))), [1, three(toneFrom(Math.sqrt(10 / 28))), three(toneFrom(Math.sqrt(10 / 73)))]);
  check('P1 all conquered → the one that has faded most', M.pickTower(['a', 'd'], of, NOW), { id: 'd', done: 2, all: 2, why: 'faded' });
  check('P1 all conquered → the one that has faded most, wherever it stands', M.pickTower(['a', 'e', 'd'], of, NOW), { id: 'e', done: 3, all: 3, why: 'faded' });
  const later = new Map([['x', { ...of('d'), id: 'x' }], ['y', { ...of('d'), id: 'y', fallsAt: of('d').fallsAt - 1 }]]);
  check('P1 the same tone → the one that falls first', M.pickTower(['x', 'y'], (id) => later.get(id), NOW), { id: 'y', done: 2, all: 2, why: 'faded' });
  check('P1 a tower without questions counts as fully known (another one is more faded)', M.pickTower(['n', 'd'], of, NOW)?.id, 'd');
  check('P1 all equally held → the first given', M.pickTower(['n', 'n'], of, NOW), { id: 'n', done: 1, all: 1, why: 'faded' });
  check('P1 none of them a tower → null', [M.pickTower([], of, NOW), M.pickTower(['zzz', 'yyy'], of, NOW)], [null, null]);

  const href = (...tail) => M.cogitaPath(BASE, ...tail);
  const address = M.towerHash(href, 'T1', null, null);
  const question = M.viewPath('library', 'polka', 'temat', WRITING, NODE);
  check('P2 the lasting tower address', address, `#/workspace/learn/${BASE}/swiat/wieza/T1`);
  const target = M.withBack(address, question);
  check('P2 with the way back (`?z=`, the page without "#/")', target, `${address}?z=${encodeURIComponent(question.slice(2))}`);
  const tail = M.parsePath(target).tail;
  check('P2 the world reads the same tower (the way back stays out of the trail)', [tail.slice(0, 3), M.readWorldTrail(tail.slice(3))], [['learn', BASE, 'swiat'], { view: null, focus: { kind: 'tower', id: 'T1' } }]);
  check('P2 the way back is exactly the question page', M.backOf(target), question);
  const searched = '#/workspace/library/polka/szukaj/krzy%C5%BC?q=a&b=1';
  check('P2 a page with its own query comes back whole', M.backOf(M.withBack(address, searched)), searched);
  check('P2 a second way back replaces the first', M.backOf(M.withBack(M.withBack(address, question), searched)), searched);
  check('P2 other keys stay', M.withBack(`${address}?part=2`, question), `${address}?part=2&z=${encodeURIComponent(question.slice(2))}`);
  check('P2 no way back → null (also an empty one)', [M.backOf(address), M.backOf(`${address}?z=`), M.backOf(`${address}?z=%20`)], [null, null, null]);
  ok(M.backOf(`${address}?z=${encodeURIComponent('https://example.org/x')}`)?.startsWith('#/') === true, 'P2 only an address of this app comes out (`#/…`)');

  const P = 'p-index', O = 'p-occasion', B = 'p-booklet';
  const look = new Map([[P, { kind: 'project', data: { projectType: 'index', entrance: 'theme' } }], [O, { kind: 'project', data: { projectType: 'index', entrance: 'occasion' } }], [B, { kind: 'project', data: { projectType: 'booklet' } }]]);
  const hit = (id, kind, data, field = 'about') => ({ thing: { id, kind, data }, libraryId: WRITING, field });
  const rows = M.questionsHere([
    hit('n1', 'node', { project: [P], title: ' Skąd zło? ', about: ['T1'] }),
    hit('n2', 'node', { project: O, title: 'Na pogrzeb', about: ['T1'] }),
    hit('n1', 'node', { project: [P], title: 'Skąd zło?', about: ['T1'] }),
    hit('t1', 'text', { about: ['T1'] }),
    hit('n3', 'node', { project: [P], title: 'Pod', parent: ['T1'] }, 'parent'),
    hit('n4', 'node', { project: [B], title: 'Broszura', about: ['T1'] }),
    hit('n5', 'node', { project: ['p-gone'], title: 'Bez indeksu', about: ['T1'] })
  ], (lib, id) => (lib === WRITING ? look.get(id) : undefined));
  check('P3 the nodes of an index that name the tower in `about`, each once, in order', rows.map((r) => [r.nodeId, r.title]), [['n1', 'Skąd zło?'], ['n2', 'Na pogrzeb']]);
  check('P3 each links to its page on the shelf (Temat / Dla kogo)', rows.map((r) => r.href), [M.viewPath('library', 'polka', 'temat', WRITING, 'n1'), M.viewPath('library', 'polka', 'dla-kogo', WRITING, 'n2')]);
}

/* -- The browser part ------------------------------------------------------------------------------------------------------ */
async function buildHarness(outDir) {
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
  await writeFile(join(outDir, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'harness/learnHere.tsx'))};\n`);
  /* the world comes from the fixture (the map's core and this package's reading of it); placeKindsOf stays the real one */
  await writeFile(join(outDir, 'wmInputStub.ts'), `export { placeKindsOf } from ${lit(join(FE, 'src/app/cogita/worldmap/wmInput.ts'))};\nexport const worldInputOf = () => (globalThis as any).__wmInput;\n`);
  /* the base, its questions and the learner: this page's */
  await writeFile(join(outDir, 'openStub.ts'), `const o = () => (globalThis as any).__lhOpen;
export const basesOf = (ids: readonly string[]) => o().basesOf(ids);
export const openBase = (_me: unknown, id: string) => o().openBase(id);
export const cardsOf = (lib: unknown) => o().cardsOf(lib);
export const learnerOf = (_me: unknown, id: string) => o().learnerOf(id);\n`);
  /* who is signed in, for „Ucz się": somebody (the page's made-up one) */
  await writeFile(join(outDir, 'meStub.ts'), `export const useWho = () => ({ harness: true });\nexport const useMe = () => (globalThis as any).__lhMe ?? null;\n`);
  const patch = (b, filter, edit) => b.onLoad({ filter }, async (a) => ({ contents: edit(await readFile(a.path, 'utf8'), a.path), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: dirname(a.path) }));
  const must = (src, what, file) => { if (!src.includes(what)) throw new Error(`harness: ${file} no longer has ${what}`); return src; };
  await build({
    entryPoints: { learn: join(outDir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(outDir, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
    plugins: [{ name: 'harness', setup(b) {
      b.onResolve({ filter: /worksheet\/LayerLinks$/ }, () => ({ path: join(HERE, 'harness/stubLayers.ts') }));
      b.onResolve({ filter: /^\.\/wmInput$/ }, (a) => (/mapCore\.ts$/.test(a.importer) ? { path: join(outDir, 'wmInputStub.ts') } : undefined));
      b.onResolve({ filter: /^\.\.\/worldmap\/wmInput$/ }, (a) => (/towerStates\.ts$/.test(a.importer) ? { path: join(outDir, 'wmInputStub.ts') } : undefined));
      b.onResolve({ filter: /^\.\/learnHereOpen$/ }, () => ({ path: join(outDir, 'openStub.ts') }));
      b.onResolve({ filter: /core\/me$/ }, (a) => (/LearnHere\.tsx$/.test(a.importer) ? { path: join(outDir, 'meStub.ts') } : undefined));
      patch(b, /[\\/]library[\\/]libraryStore\.ts$/, (src, f) => `${must(src, 'const stores = new Map<string, LibraryStore>();', f)}\n;(globalThis as any).__harnessStores = stores;\n`);
      patch(b, /[\\/]library[\\/]library\.ts$/, (src, f) => `${must(src, 'const openedRows = new Map<string, LibraryRow>();', f)}\n;(globalThis as any).__harnessRows = { rows: openedRows, names: openedNames, kinds: openedKinds };\n`);
      /* the map's handle and its own model, for the driver */
      patch(b, /[\\/]worldmap[\\/]WorldLandscape\.tsx$/, (src, f) => must(must(src, 'useRegisterPlaces(opener);', f), 'const modelState = model.ready ? model.state : null;', f)
        .replace('useRegisterPlaces(opener);', 'useRegisterPlaces(opener); (globalThis as any).__wlMap = mapRef;')
        .replace('const modelState = model.ready ? model.state : null;', 'const modelState = model.ready ? model.state : null; (globalThis as any).__wlModel = model;'));
    } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.clear();sessionStorage.clear();var g=q.get("gfx");if(g)localStorage.setItem("cg-wm-graphics",g);localStorage.setItem("cg-wm-invite","0");}catch(e){}
window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const html = join(outDir, 'learn.html');
  await writeFile(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>*{box-sizing:border-box}body{margin:0;padding:0}.wk-main{padding:16px}</style><link rel="stylesheet" href="out/learn.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/learn.js"></script></body></html>`);
  return html;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (api, name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); };

if (process.env.NO_BROWSER !== '1') {
  if (findBrowser() === null) { failed += 1; console.error('FAIL no browser (NO_BROWSER=1 runs only the pure part)'); }
  else {
    const t0 = Date.now();
    const page = await buildHarness(join(work, 'page'));
    console.log(`     (harness built in ${Date.now() - t0} ms)`);
    const urlOf = (query, hash = '') => `${pathToFileURL(page).href}?${query}${hash}`;
    const go = async (api, url) => { await api.send('Page.navigate', { url: 'about:blank' }); await sleep(100); await api.send('Page.navigate', { url }); };
    const api = await launch({ page, width: 390, height: 844, touch: false });
    const L = async (k) => JSON.parse(await api.eval(`JSON.stringify(window.__lh.${k})`));
    const hash = () => api.eval('location.hash');
    const learnReady = () => api.until(`document.querySelector('[data-learn-here-go]') !== null`, 15000);
    const gate = () => api.until(`document.querySelector('[data-world-gate="open"]') !== null && !!window.__lh && window.__lh.wlMap() !== null`, 60000);
    const boxOf = () => api.eval(`document.querySelector('.rg-box:not([inert])')?.dataset.rgBoxTower ?? null`);
    const standing = () => api.until(`(() => { const b = document.querySelector('.rg-box:not([inert])'); return b !== null && b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running') && !(window.__m3 && window.__m3.busy()); })()`, 8000);
    const rect = async (sel) => JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })())`));
    const clickOn = async (sel) => { const r = await rect(sel); if (r === null) return false; await api.click(r.x, r.y); return true; };
    const backButton = () => api.eval(`(() => { const b = document.querySelector('[data-stage-back]'); return b === null ? null : { at: b.dataset.stageBack, says: b.getAttribute('aria-label') }; })()`);
    /** The map's own way out: ☰ (its travel book) → the last button (the stage's header row is hidden on the map). */
    const bookLeave = async () => {
      if (!(await clickOn('[data-rg-ring]'))) return null;
      if (!(await api.until(`document.querySelector('[data-rg-book-leave]') !== null`, 3000))) return null;
      /* the book slides in and its parts come: a tap at once would land beside the button on a busy machine */
      await sleep(700);
      return api.eval(`document.querySelector('[data-rg-book-leave]').textContent`);
    };
    /** Out until the address is `want` (or `max` steps): `book` the map's way out, `esc` the key, `history` the browser's Back. */
    const steps = [];
    const backUntil = async (want, max = 4, how = 'book') => {
      steps.length = 0;
      for (let i = 1; i <= max; i += 1) {
        const box = await api.eval(`document.querySelector('.rg-box:not([inert])') !== null`);
        if (how === 'book') { if ((await bookLeave()) === null) steps.push('no way out'); else await clickOn('[data-rg-book-leave]'); }
        else if (how === 'esc') await api.key('Escape');
        else await api.eval('history.back()');
        /* the book's way out closes the map first (≈1 s with the motion), then steps back */
        await api.until(`location.hash === ${JSON.stringify(want)}`, how === 'book' ? 6000 : 2500);
        await sleep(250);
        const at = await hash();
        steps.push(`${box ? 'box open' : 'map'} → ${at === want ? 'the question page' : at.includes('/swiat/') ? 'still the world' : at}`);
        if (at === want) return i;
      }
      return null;
    };
    try {
      await go(api, urlOf('gfx=simple', '#/workspace/library/polka/temat'));
      const up = await api.until('!!window.__lh', 20000);
      ok(up, `the harness page is up (${await api.eval(`document.getElementById('err')?.textContent?.slice(0, 300) ?? ''`)} ${JSON.stringify(api.problems.slice(0, 2))})`);
      if (!up) throw new Error('harness page not up');
      const Q = await L('questions');
      const open = await L('open'), conquered = await L('conquered');
      const qHash = (id) => api.eval(`window.__lh.hashOf(${JSON.stringify(id)})`);
      console.log(`     (made-up world: ${open.length + conquered.length} towers, ${conquered.length} conquered by the made-up answers)`);
      ok(conquered.length >= 6 && open.length >= 6, 'the made-up learner has conquered towers and open ones');

      /* B1 — the question page */
      const qOpen = await qHash(Q.open.id);
      await go(api, urlOf('gfx=simple', qOpen));
      ok(await learnReady(), `B1 the question page shows „Ucz się" (${JSON.stringify(api.problems.slice(0, 2))})`);
      const want = Q.open.about[1];
      check('B1 … at the first tower of the question not conquered (the given order: a conquered one, then two open ones)', await api.eval(`document.querySelector('[data-learn-here]').dataset.learnHere`), want);
      check('B1 joint 9 returns the same (address, title, 1 of 3)', await api.eval(`(() => { const n = window.__lh.next(${JSON.stringify(Q.open.about)}); return n && [n.id, n.done, n.all, n.why, n.address]; })()`), [want, 1, 3, 'open', `#/workspace/learn/${BASE}/swiat/wieza/${want}`]);
      const title = await api.eval(`window.__lh.next(${JSON.stringify(Q.open.about)}).title`);
      ok(typeof title === 'string' && title !== '' && title !== want, `B1 the tower has a name of its own („${title}")`);
      check('B1 the tower\'s name and how many are conquered', await api.eval(`[document.querySelector('.cg-lh-tower').textContent, document.querySelector('.cg-lh-meta').textContent]`), [title, '1 of 3 towers conquered']);
      const href = await api.eval(`document.querySelector('[data-learn-here-go]').getAttribute('href')`);
      check('B1 the link: the lasting tower address with the way back', href, `#/workspace/learn/${BASE}/swiat/wieza/${want}?z=${encodeURIComponent(qOpen.slice(2))}`);
      ok(await api.eval(`document.querySelector('[data-learn-here-go]').textContent.includes('Learn')`), 'B1 the button says „Learn" (en; „Ucz się" in Polish)');
      await shot(api, 'question-390-light');

      /* B2 — click → the world at that tower */
      /* the question page's own entry, marked: coming back must land on it, not on a new entry that only looks like it */
      await api.eval("history.replaceState({ ...(history.state ?? {}), lhMark: 'question' }, '')");
      const entryOf = () => api.eval('navigation.currentEntry.index');
      const entryQ = await entryOf();
      ok(await clickOn('[data-learn-here-go]'), 'B2 click „Learn"');
      ok(await gate(), `B2 the world screen is open (${JSON.stringify(api.problems.slice(0, 2))})`);
      ok(await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000), `B2 … at that tower: its box (${await boxOf()})`);
      await standing();
      check('B2 the entry notes where it came from', await api.eval('history.state?.cgFrom ?? null'), qOpen);
      check('B2 the stage\'s ‹ says it goes back to the previous page', await backButton(), { at: 'out', says: 'Back to the previous page' });
      check('B2 … and so does the map\'s own way out (☰ → the last button)', await bookLeave(), 'Back to the previous page');
      await shot(api, 'world-book-390-light');
      await api.key('Escape');
      await api.until(`document.querySelector('[data-rg-book-leave]') === null`, 3000);
      await shot(api, 'world-at-tower-390-light');

      /* B3 — what the map knows */
      ok(await api.until('window.__lh.map() !== null', 8000), 'B3 the map\'s model is there');
      const ours = await L('ours()'), map = await L('map()');
      const differ = Object.keys(map).filter((id) => JSON.stringify(map[id]) !== JSON.stringify(ours[id]));
      check(`B3 every tower: conquered and how faded as the map's own model says (${Object.keys(map).length} towers)`, differ, []);

      /* B4 — ‹ back to the question page */
      const presses = await backUntil(qOpen, 2, 'book');
      ok(presses === 1, `B4 ☰ → „Back to the previous page" ends at exactly the question page at once, the box and the map's levels with it (${steps.join('; ')})`);
      ok(await learnReady(), 'B4 „Learn" stands there again');
      check('B4 on the question page\'s own entry again (not a new one that only looks like it)', await api.eval('history.state?.lhMark ?? null'), 'question');
      check('B4 … the very entry it left from (the world\'s entries lie ahead, gone at the next step)', await entryOf(), entryQ);

      /* B5 — the browser's Back */
      ok(await clickOn('[data-learn-here-go]'), 'B5 click „Learn" again');
      ok(await gate(), 'B5 the world screen is open');
      await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000);
      await standing();
      const backs = await backUntil(qOpen, 6, 'history');
      ok(backs !== null, `B5 the browser's Back steps outwards (the box, the map's levels, the world) and ends at exactly the question page (${steps.join('; ')})`);
      ok(await learnReady(), 'B5 „Learn" stands there again');
      check('B5 … on its own entry', await api.eval('history.state?.lhMark ?? null'), 'question');

      /* B6 — all conquered → the one that has faded most */
      const toneOf = await L('ours()');
      const [fresh, faded] = Q.faded.about;
      ok(toneOf[fresh][0] && toneOf[faded][0] && toneOf[fresh][1] > toneOf[faded][1], `B6 precondition: both conquered, the second more faded (${toneOf[fresh][1]} > ${toneOf[faded][1]})`);
      await go(api, urlOf('gfx=simple', await qHash(Q.faded.id)));
      ok(await learnReady(), 'B6 the question page of two conquered towers shows „Learn"');
      check('B6 … at the one that has faded most (named second)', [await api.eval(`document.querySelector('[data-learn-here]').dataset.learnHere`), await api.eval(`document.querySelector('[data-learn-here]').dataset.learnHereWhy`)], [faded, 'faded']);
      check('B6 the words', await api.eval(`document.querySelector('.cg-lh-meta').textContent`), 'All 2 conquered · this one has faded most');

      /* B7 — no tower → no button */
      await go(api, urlOf('gfx=simple', await qHash(Q.none.id)));
      await api.until(`document.querySelector('[data-shelf-question]') !== null`, 8000);
      await sleep(1500);
      ok(await api.eval(`document.querySelector('[data-learn-here]') === null`), 'B7 a question that names no tower: no „Learn"');

      /* B8 — the address opened by itself */
      await go(api, `${pathToFileURL(page).href}?gfx=simple${href}`);
      ok(await gate(), 'B8 the address opened by itself: the world screen');
      await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000);
      await standing();
      const entryW = await api.eval("navigation.entries().find((e) => e.url.includes('/swiat/wieza/'))?.index ?? -1");
      const pressOwn = await backUntil(qOpen, 2, 'book');
      ok(pressOwn === 1, `B8 „Back to the previous page" still ends at the question page (${steps.join('; ')})`);
      check('B8 … in place of the world\'s own entry (replaced, nothing new behind it)', await entryOf(), entryW);

      /* B9 — the tower's „More": In my questions */
      await go(api, urlOf('gfx=simple', `#/workspace/learn/${BASE}/swiat/wieza/${want}`));
      ok(await gate(), 'B9 the world screen at the tower');
      await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000);
      await standing();
      ok(await clickOn('.rg-box [data-rg-action="more"]'), 'B9 „More"');
      ok(await api.until(`Number(document.querySelector('.rg-more [data-questions-here]')?.dataset.questionsHere ?? 0) > 0`, 10000), 'B9 „In my questions" stands in „More"');
      check('B9 … with the question that names this tower, linking to its page', await api.eval(`[...document.querySelectorAll('.rg-more [data-question-here]')].map((a) => [a.textContent, a.getAttribute('href')])`), [[Q.open.title, qOpen]]);
      ok(await api.eval(`document.querySelector('.rg-more [data-texts-here]') !== null && document.querySelector('.rg-more [data-copy-address]') !== null`), 'B9 „Where I spoke about this" and „Copy address" are still there');
      ok(await api.eval(`[...document.querySelectorAll('.rg-more .cg-ph-ask-link')].every((a) => a.getBoundingClientRect().height >= 40)`), 'B9 the links are big enough to tap');
      await shot(api, 'more-questions-390-light');

      /* B10 — the keyboard */
      await go(api, urlOf('gfx=simple', qOpen));
      ok(await learnReady(), 'B10 the question page');
      let reached = false;
      for (let i = 0; i < 12 && !reached; i += 1) {
        await api.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        reached = await api.eval(`document.activeElement?.matches('[data-learn-here-go]') === true`);
      }
      ok(reached, 'B10 Tab reaches „Learn"');
      await shot(api, 'question-keyboard-390');
      await api.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      await api.send('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      ok(await gate(), 'B10 Enter opens the world');
      await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000);
      await standing();
      check('B10 … noting where it came from', await api.eval('history.state?.cgFrom ?? null'), qOpen);
      const escs = await backUntil(qOpen, 6, 'esc');
      ok(escs !== null, `B10 Esc steps outwards the same way and ends at the question page (${steps.join('; ')})`);

      /* B11 — how long joint 9 takes */
      await api.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const ms = await api.eval('window.__lh.time(5)');
      await api.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const ms1 = await api.eval('window.__lh.time(5)');
      console.log(`     (joint 9 over the open base, ${open.length + conquered.length} towers: ${ms1} ms; CPU 4×: ${ms} ms)`);
      ok(ms <= 1500, `B11 joint 9 computes within 1.5 s on a slow phone (CPU 4×): ${ms} ms`);

      /* B12 — pictures, and 360 px */
      for (const [w, h, dark] of [[390, 844, true], [1280, 800, false], [1280, 800, true], [360, 740, false]]) {
        await api.size(w, h, w < 800);
        await go(api, urlOf(`gfx=simple${dark ? '&dark=1' : ''}`, qOpen));
        ok(await learnReady(), `B12 the question page at ${w}×${h}${dark ? ', dark' : ''}`);
        ok(await api.eval(`(() => { const s = document.querySelector('.cg-lh'); const r = s.getBoundingClientRect(); const b = document.querySelector('[data-learn-here-go]').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth + 1 && r.right <= innerWidth + 1 && b.height >= (innerWidth < 800 ? 40 : 30); })()`), `B12 nothing sticks out, the button high enough to tap (≥ 40 px on a phone) at ${w}×${h}${dark ? ', dark' : ''}`);
        await shot(api, `question-${w}-${dark ? 'dark' : 'light'}`);
        if (w === 360) continue;
        ok(await clickOn('[data-learn-here-go]'), `B12 „Learn" at ${w}×${h}`);
        await gate();
        await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(want)}`, 15000);
        await standing();
        await shot(api, `world-at-tower-${w}-${dark ? 'dark' : 'light'}`);
        if (await clickOn('.rg-box [data-rg-action="more"]')) {
          await api.until(`Number(document.querySelector('.rg-more [data-questions-here]')?.dataset.questionsHere ?? 0) > 0`, 10000);
          await sleep(300);
          await shot(api, `more-questions-${w}-${dark ? 'dark' : 'light'}`);
        }
      }
      const errors = api.problems.filter((p) => !p.startsWith('eval:') && !/favicon|ERR_FILE_NOT_FOUND|net::/.test(p));
      for (const p of errors.slice(0, 5)) console.log(`     (page: ${p})`);
      ok(errors.length === 0, `no errors on the page (${errors.length})`);
    } catch (e) { failed += 1; console.error(`FAIL the browser part stopped: ${e?.stack ?? e}`); } finally { await api.close(); }
  }
}

await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
