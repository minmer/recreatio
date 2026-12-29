/**
 * ORBIS — LOOKING AT THE MAP without a service: the real screen (`orbis/ui/map/MapScreen.tsx`, and the start page with a made-up
 * store) with a made-up world (`orbis-map-world.mjs`) in a headless browser. Saves pictures and prints how long the first picture
 * and the pictures while dragging took. Not part of `app:check` (needs a browser).
 *
 *   node scripts/orbis-map-look.mjs [pictures-folder] [only,words]
 */
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
/* ORBIS_CDP: another driver, e.g. one that lets the browser use the graphics card. */
const { launch } = await import(process.env.ORBIS_CDP ?? './harness/cdp.mjs');

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const shots = process.argv[2] ?? join(tmpdir(), 'orbis-map-look');
const only = (process.argv[3] ?? '').split(',').filter((s) => s !== '');
await mkdir(shots, { recursive: true });
const dir = await mkdtemp(join(tmpdir(), 'orbis-map-page-'));

const files = (lang) => readdirSync(`${FE}/src/locales/${lang}`).filter((f) => f.endsWith('.json'));
let dicts = '';
const parts = {};
for (const lang of ['en', 'de', 'pl']) {
  parts[lang] = files(lang).map((f) => { const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`; dicts += `import ${id} from '${FE}/src/locales/${lang}/${f}';\n`; return `${JSON.stringify(f.slice(0, -5))}: ${id}`; });
}
dicts += `const lang = new URLSearchParams(location.search).get('lang') || 'en';\n(globalThis as any).__recreatioI18n = { app: lang, dicts: { ${['en', 'de', 'pl'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
await writeFile(join(dir, 'dicts.ts'), dicts);

await writeFile(join(dir, 'page.tsx'), `
import { createRoot } from 'react-dom/client';
import '${FE}/src/app/app.css';
import '${FE}/src/app/ui/ui.css';
import '${FE}/src/app/orbis/ui/orbis.css';
import { MapScreen } from '${FE}/src/app/orbis/ui/map/MapScreen';
import OrbisHome from '${FE}/src/app/orbis/ui/OrbisHome';
import { placeNew } from '${FE}/src/app/orbis/place/place';
import { makeSession, makeWorld } from '${FE}/scripts/orbis-map-world.mjs';

const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('mode') || 'light';
localStorage.setItem('cg-wm-light', q.get('light') || 'light');
/* "hour": the clock of the page stands at this hour. */
if (q.get('hour')) { Date.prototype.getHours = () => Number(q.get('hour')); Date.prototype.getMinutes = () => 0; Date.prototype.getSeconds = () => 0; }
const towers = Number(q.get('towers') || 30);
let screen;
if (q.get('page') === 'home') {
  (globalThis as any).__empty = q.get('empty') === '1';
  (globalThis as any).__missing = q.get('missing') === '1';
  localStorage.setItem('recreatio.orbis.opened', JSON.stringify(['b', 'a']));
  location.hash = '#/workspace/cogita/orbis';
  screen = <OrbisHome />;
} else {
  const t0 = performance.now();
  const world = makeWorld(placeNew, towers > 1000 ? { towers, continents: 6, subs: 12 } : towers < 20 ? { towers, continents: 5, subs: 1 } : { towers, continents: 2, subs: 2 });
  const session = makeSession(world, { fresh: q.get('fresh') === '1' });
  (window as any).__made = performance.now() - t0;
  (window as any).__session = session;
  (window as any).__world = world;
  if (q.get('at')) {
    const [kind, k] = q.get('at').split(':');
    const id = kind === 'region' ? world.top[Number(k)] : [...world.towers.keys()][Number(k)];
    (window as any).__linked = { kind, id };
  }
  if (q.get('cam')) {
    /* Around a tower, at a zoom: "tower number, pixels per unit". */
    const [k, s] = q.get('cam').split(',').map(Number);
    const tower = [...world.towers.values()][k];
    session.keepPlace(JSON.stringify({ x: tower.x, y: tower.y, s }));
  }
  (window as any).__from = performance.now();
  /* The moment of the first picture, taken in the page. */
  new MutationObserver((_, seen) => { (window as any).__first = performance.now() - (window as any).__from; seen.disconnect(); }).observe(document.getElementById('root')!, { subtree: true, attributeFilter: ['data-ms'] });
  screen = <MapScreen session={session} linked={(window as any).__linked ?? null} open={() => undefined} mirror={() => undefined} />;
}
createRoot(document.getElementById('root')!).render(
  <div className="wk-root wk-app"><aside className="wk-side" /><main className="wk-main">{screen}</main></div>
);
`);
await writeFile(join(dir, 'entry.ts'), `import './dicts';\nimport './page';\n`);

/* The start page asks a service: here it answers out of the page. */
const stubs = {
  features: `export const orbisFeatures = async () => (globalThis as any).__missing ? { orbis: false, why: 'migrationMissing' } : { orbis: true }; export const missingText = (why, t) => t('orbisStore.missing.' + why);`,
  layer: `const rows = () => (globalThis as any).__empty ? [] : [{ libraryId: 'a', areaId: 'mine', name: 'Physics', writes: true }, { libraryId: 'b', areaId: 'class', name: 'Physics in Kraków', writes: true }, { libraryId: 'c', areaId: 'all', name: 'Basic knowledge', writes: false }];
    const base = { a: 'c', b: 'a' };
    export const myLayers = async () => rows();
    export const openLayer = async (_r, id) => ({ layer: { writes: id !== 'c', world: { data: { title: rows().find((r) => r.libraryId === id).name, language: 'en', state: 1, ...(base[id] ? { base: { library: base[id], state: 1 } } : {}) } } } });
    export const createLayer = async () => 'x'; export const startWorld = async () => undefined;`,
  me: `export const useWho = () => ({ accountId: 'a' }); const me = { ring: {}, person: {} }; export const useMe = () => me;`,
  area: `export const loadAreas = async () => ({ areas: [{ areaId: 'mine', name: 'Mine', personal: true, publicLevel: 'none', myLevel: 'admin', heldEpochs: 1, parentAreaId: null }, { areaId: 'class', name: 'Class', publicLevel: 'none', myLevel: 'write', heldEpochs: 1, parentAreaId: null }, { areaId: 'all', name: 'All', publicLevel: 'read', myLevel: 'read', heldEpochs: 1, parentAreaId: null }] });`,
  none: `export default function None() { return null; } export const ensurePrivateArea = async () => 'mine'; export function AreaPick() { return null; }`
};
await build({
  entryPoints: { page: join(dir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(dir, 'out'), logLevel: 'error', minify: true,
  jsx: 'automatic', nodePaths: [`${FE}/node_modules`], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'stubs', setup(b) {
    /* Only what the start page itself imports; the rest of the app keeps the real modules. */
    const to = (filter, name) => b.onResolve({ filter }, (a) => (/OrbisHome\.tsx$/.test(a.importer) ? { path: name, namespace: 'stub' } : undefined));
    to(/store\/features$/, 'features');
    to(/store\/layer$/, 'layer');
    to(/core\/me$/, 'me');
    to(/areas\/area$/, 'area');
    to(/areas\/AreaPick$|calendar\/agenda$|^\.\/OrbisPage$/, 'none');
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'ts', resolveDir: FE }));
  } }]
});
const html = join(dir, 'page.html');
await writeFile(html, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/page.css"></head><body><div id="root"></div><script src="out/page.js"></script></body></html>');

const PHONE = [390, 760]; const DESK = [1280, 800]; const SMALL = [320, 640];
/* name, size, query, what to do before the picture */
const PICTURES = [
  ['desk-17-night', [1366, 860], 'towers=17&fresh=1&light=day&hour=23'],
  ['desk-17-crumbs', [1366, 860], 'towers=17&light=day&hour=10&crumbs=1'],
  ['desk-17-noon', [1366, 860], 'towers=17&light=day&hour=13'],
  ['phone-17-night', PHONE, 'towers=17&fresh=1&light=day&hour=23'],
  ['phone-17-dark', PHONE, 'towers=17&mode=dark&light=dark'],
  ['phone-17-evening', PHONE, 'towers=17&light=day&hour=19&lang=pl'],
  ['desk-300-night', [1366, 860], 'towers=300&light=day&hour=23'],
  ['phone-300-noon', PHONE, 'towers=300&light=day&hour=13'],
  ['desk-100k-night-far', [1366, 860], 'towers=100000&light=day&hour=23'],
  ['desk-30-light-far', DESK, 'towers=30'],
  ['desk-30-light-near-tower', DESK, 'towers=30&at=tower:9'],
  ['desk-30-light-region', DESK, 'towers=30&at=region:0'],
  ['desk-30-light-names', DESK, 'towers=30&cam=4,1.1'],
  ['phone-30-light', PHONE, 'towers=30'],
  ['phone-30-dark-tower', PHONE, 'towers=30&mode=dark&light=dark&at=tower:9&lang=de'],
  ['phone-30-light-region', PHONE, 'towers=30&at=region:0&lang=pl'],
  ['small-30-tower', SMALL, 'towers=30&at=tower:9&lang=de'],
  ['desk-100k-far', DESK, 'towers=100000'],
  ['desk-100k-dark-far-region', DESK, 'towers=100000&mode=dark&light=dark&at=region:0'],
  ['desk-100k-middle', DESK, 'towers=100000&cam=500,0.08'],
  ['desk-100k-near', DESK, 'towers=100000&cam=500,0.45'],
  ['desk-100k-day-names', DESK, 'towers=100000&cam=500,1&light=day'],
  ['phone-100k-far', PHONE, 'towers=100000&lang=pl'],
  ['phone-100k-dark-middle', PHONE, 'towers=100000&cam=500,0.15&mode=dark&light=dark'],
  ['phone-100k-near', PHONE, 'towers=100000&cam=500,0.7'],
  ['phone-home', PHONE, 'page=home'],
  ['desk-home-dark', DESK, 'page=home&mode=dark&lang=de'],
  ['phone-home-empty', PHONE, 'page=home&empty=1&lang=pl'],
  ['phone-home-missing', PHONE, 'page=home&missing=1']
];
const api = await launch({ page: html, width: PHONE[0], height: PHONE[1] });
const figures = [];
try {
  for (const [name, [w, h], query] of PICTURES) {
    if (only.length > 0 && !only.some((o) => name.includes(o))) continue;
    const phone = w < 700;
    await api.size(w, h, phone);
    await api.open(query, 200);
    const home = query.includes('page=home');
    const ready = await api.until(home ? "!!document.querySelector('[data-orbis=home]') && !document.querySelector('[data-orbis=home] .ui-loading-line')" : "!!document.querySelector('.orb-canvas')?.dataset.ms", 60000);
    /* "crumbs": something above the screen arrives late; the map must still end inside the window. */
    if (query.includes('crumbs=1')) { await api.sleep(400); await api.eval("document.querySelector('.orb-screen').insertAdjacentHTML('beforebegin', '<div style=\"height:110px\">crumbs</div>')"); }
    await api.sleep(1300);
    await api.shot(join(shots, `${name}.png`));
    const small = await api.eval(`[...document.querySelectorAll('button, a.wk-line, summary')].filter((e) => { const r = e.getBoundingClientRect(); return !e.closest('.orb-sight') && r.width > 1 && (r.height < 43.5 || r.width < 43.5); }).map((e) => (e.textContent || e.getAttribute('aria-label')) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))`);
    const wide = await api.eval('document.documentElement.scrollWidth - innerWidth');
    if (!home) { const below = await api.eval("Math.round(document.querySelector('.orb-stage').getBoundingClientRect().bottom - innerHeight)"); if (below > 0) console.log(`${name}: the map ends ${below}px below the window`); }
    let line = `${name}: ${ready ? '' : 'NOT READY '}${wide > 0 ? `wider than the screen by ${wide}px ` : ''}${small?.length ? `small targets: ${small.join(' | ')} ` : ''}`;
    if (!home) {
      const first = await api.eval("(() => { const c = document.querySelector('.orb-canvas'); return { ms: c.dataset.ms, tier: c.dataset.tier, towers: c.dataset.towers, made: Math.round(window.__made) }; })()");
      line += `tier ${first.tier}, ${first.towers} towers, last picture ${first.ms} ms, world made in ${first.made} ms`;
      if (query.includes('100000')) {
        /* From "data is there" to the first picture: the screen is mounted again with the world already made. */
        const drag = await api.eval(`new Promise((done) => {
          const c = document.querySelector('.orb-canvas'); const box = c.getBoundingClientRect(); let x = box.x + box.width / 2; const y = box.y + box.height / 3;
          const send = (type, px) => c.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: px, clientY: y, bubbles: true, button: 0, pointerType: 'mouse' }));
          c.setPointerCapture = () => undefined;
          const draw = []; const gaps = []; let last = 0; let n = 0;
          send('pointerdown', x);
          const step = (now) => { if (last) gaps.push(now - last); last = now; if (n > 1) draw.push(Number(c.dataset.ms)); x += n < 60 ? -5 : 5; send('pointermove', x); n += 1;
            if (n < 120) requestAnimationFrame(step); else { send('pointerup', x); const mid = (a) => [...a].sort((p, q) => p - q)[a.length >> 1]; const p95 = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length * 0.95)]; done({ draw: mid(draw), draw95: p95(draw), gap: mid(gaps) }); } };
          requestAnimationFrame(step);
        })`);
        line += `; dragging: picture ${drag.draw} ms (95 %: ${drag.draw95}), a frame every ${drag.gap.toFixed(1)} ms`;
      }
    }
    figures.push(line);
    console.log(line);
  }
  if (only.length === 0 || only.includes('first')) {
    await api.size(DESK[0], DESK[1], false);
    const times = [];
    for (let i = 0; i < 5; i += 1) {
      await api.open(`towers=100000&run=${i}`, 200);
      await api.until('window.__first !== undefined', 60000);
      times.push(await api.eval('Math.round(window.__first)'));
    }
    console.log(`100,000 towers: from data to the first picture ${times.join(', ')} ms (five loads) — ${cpus()[0].model.trim()}, headless Edge/Chrome`);
  }
  if (api.problems.length > 0) console.log(`PROBLEMS:\n${api.problems.join('\n')}`);
} finally {
  await api.close();
  await rm(dir, { recursive: true, force: true });
}
