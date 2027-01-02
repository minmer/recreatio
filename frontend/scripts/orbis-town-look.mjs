/**
 * ORBIS TOWN — LOOKING AT IT without a service: the real screen (`orbis/ui/map/MapScreen.tsx`) with the trial `orbis-town` on and an invented world in a
 * headless browser. Not part of `app:check` (needs a browser). The large world (16,003 towers) is made once and kept in the system temp folder.
 *
 *   node scripts/orbis-town-look.mjs <pictures-folder> [only,words]
 *   node scripts/orbis-town-look.mjs walk        by hand: in from a region, a house, its needs, the town hall, from the whole world into a city, keys, phone, back
 *   node scripts/orbis-town-look.mjs measure [computer|phone]   the large world; a window of a phone's size with a processor four times slower is no real phone
 */
import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const mode = process.argv[2] ?? 'pictures', only = (process.argv[3] ?? '').split(',').filter((s) => s !== '');
const shots = mode === 'walk' || mode === 'measure' ? null : mode;
if (shots !== null) await mkdir(shots, { recursive: true });
const dir = await mkdtemp(join(tmpdir(), 'orbis-town-page-'));

/* -- The page ------------------------------------------------------------------------------------------------------- */
let dicts = '';
const parts = {};
for (const lang of ['en', 'de', 'pl']) {
  parts[lang] = readdirSync(`${FE}/src/locales/${lang}`).filter((f) => f.endsWith('.json')).map((f) => { const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`; dicts += `import ${id} from '${FE}/src/locales/${lang}/${f}';\n`; return `${JSON.stringify(f.slice(0, -5))}: ${id}`; });
}
dicts += `const lang = new URLSearchParams(location.search).get('lang') || 'en';\n(globalThis as any).__recreatioI18n = { app: lang, dicts: { ${['en', 'de', 'pl'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
await writeFile(join(dir, 'dicts.ts'), dicts);
await writeFile(join(dir, 'page.tsx'), `
import { createRoot } from 'react-dom/client';
import '${FE}/src/app/app.css';
import '${FE}/src/app/ui/ui.css';
import '${FE}/src/app/orbis/ui/orbis.css';
import { knowWho } from '${FE}/src/app/core/session';
import { MapScreen } from '${FE}/src/app/orbis/ui/map/MapScreen';
import { placeNew } from '${FE}/src/app/orbis/place/place';
import { makeSession, makeWorld, unpackWorld } from '${FE}/scripts/orbis-map-world.mjs';
const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('mode') || 'light';
localStorage.setItem('cg-wm-light', q.get('mode') || 'light');
knowWho({ accountId: 'look' } as never);
localStorage.setItem('recreatio.orbis.town', q.get('region') ? '0' : '1');
localStorage.setItem('recreatio:trials:look', JSON.stringify({ 'orbis-3d': true, 'orbis-town': true }));
const world = q.get('world') === 'large' ? unpackWorld(JSON.parse((window as any).__said)) : makeWorld(placeNew, { towers: Number(q.get('towers') || 66), continents: Number(q.get('lands') || 1), subs: Number(q.get('subs') || 3), rich: true });
if (q.get('level')) (world as any).layers = [{ world: { cityLevel: Number(q.get('level')) } }];
const session: any = makeSession(world, { groups: true });
const region = [...world.regions.values()].find((r: any) => r.towers.length > 0) as any;
(window as any).__open = [];
createRoot(document.getElementById('root')!).render(
  <div className="wk-root wk-app"><aside className="wk-side" /><main className="wk-main"><MapScreen session={session as never} linked={q.get('region') ? { kind: 'region', id: region.id } : null} open={(...a) => { (window as any).__open.push(a); }} mirror={() => undefined} /></main></div>
);
`);
await writeFile(join(dir, 'entry.ts'), "import './dicts';\nimport './page';\n");
/* The large world, and the worker that plans cities, both as plain files of the page. */
const kept = join(tmpdir(), 'orbis-large-world.json');
if (!existsSync(kept)) {
  await build({ stdin: { contents: `import { placeNew } from '${FE}/src/app/orbis/place/place'; import { makeLargeWorld, packWorld } from '${FE}/scripts/orbis-map-world.mjs'; export const said = () => packWorld(makeLargeWorld(placeNew));`, resolveDir: dir, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'large.mjs'), logLevel: 'error' });
  writeFileSync(kept, (await import(pathToFileURL(join(dir, 'large.mjs')).href)).said());
}
await writeFile(join(dir, 'large.js'), `if (location.search.includes('world=large')) window.__said = ${JSON.stringify(readFileSync(kept, 'utf8'))};`);
const worker = (await build({ entryPoints: [`${FE}/src/app/orbis/ui/town/plan.worker.ts`], bundle: true, format: 'iife', minify: true, write: false, logLevel: 'error' })).outputFiles[0].text;
const beside = { name: 'worker', setup: (b) => b.onLoad({ filter: /town[\\/]spawn\.ts$/ }, () => ({ contents: `export const planWorker = () => new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker)}], { type: 'text/javascript' })));`, loader: 'ts' })) };
await build({
  entryPoints: { page: join(dir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(dir, 'out'), logLevel: 'error', minify: true,
  plugins: [beside], jsx: 'automatic', nodePaths: [`${FE}/node_modules`], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
});
const html = join(dir, 'page.html');
await writeFile(html, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/page.css"></head><body><div id="root"></div><script src="large.js"></script><script src="out/page.js"></script></body></html>');

/* -- The browser, with the graphics card where there is one --------------------------------------------------------- */
const own = readFileSync(new URL('./harness/cdp.mjs', import.meta.url), 'utf8');
await writeFile(join(dir, 'cdp-gpu.mjs'), process.env.ORBIS_GPU === '0' || process.platform !== 'win32' ? own : own.replace("'--use-angle=swiftshader', '--enable-unsafe-swiftshader'", "'--use-angle=d3d11', '--enable-gpu'"));
const { launch } = await import(pathToFileURL(join(dir, 'cdp-gpu.mjs')).href);
const DESK = [1366, 860], PHONE = [390, 760];
const api = await launch({ page: html, width: DESK[0], height: DESK[1] });
const READY = "!!document.querySelector('[data-orb-town] .orb-canvas')?.dataset.ms";
const facts = async () => JSON.parse(await api.eval("JSON.stringify({ ...document.querySelector('[data-orb-town] .orb-canvas').dataset })"));
/** The screen as towns, and nothing left to be made for the picture. */
const calm = async (most = 25000) => { const at = Date.now(); for (;;) { await api.until("document.querySelector('[data-orb-town] .orb-canvas')?.dataset.waits === ''", most); await api.sleep(350); if (await api.eval("document.querySelector('[data-orb-town] .orb-canvas')?.dataset.waits === ''") || Date.now() - at > most) return; } };
const into = async (query, size) => {
  await api.size(size[0], size[1], size[0] < 700);
  await api.open(query, 200);
  if (query.includes('region=')) { await api.until("!!document.querySelector('[data-orb-to-town]')", 20000); await api.eval("document.querySelector('[data-orb-to-town]').click()"); }
  if (!(await api.until(READY, 40000))) throw new Error(`no town: ${query} ${api.problems.join(' | ').slice(0, 1200)}`);
  await calm();
};
const show = (v) => api.eval(`(() => { const s = document.querySelector('.orb-town-try select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${v}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const evening = () => api.eval("document.querySelector('.orb-town-bar [aria-pressed]').click()");
const close = () => api.eval("document.querySelector('.orb-close')?.click()");
const press = (key) => api.eval(`document.querySelector('.orb-canvas').dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true }))`);
const named = (k) => api.eval(`(() => { const all = [...document.querySelectorAll('[data-orb-town] .orb-sight button')]; (${k}).click(); })()`);
/* Runs in the page: a hand that drags to and fro for 2.5 seconds, and what the picture makes of it. */
const DRAG = `new Promise((done) => {
  const c = document.querySelector('.orb-canvas'); c.setPointerCapture = () => undefined;
  const b = c.getBoundingClientRect(), y = b.y + b.height / 2; let x = b.x + b.width / 2, n = 0;
  const hand = (t) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true, button: 0, pointerType: 'mouse' }));
  const times = [], cost = [];
  const seen = new MutationObserver(() => { times.push(performance.now()); cost.push(Number(c.dataset.ms)); });
  seen.observe(c, { attributes: true, attributeFilter: ['data-ms'] });
  hand('pointerdown');
  const from = performance.now();
  const step = () => {
    x += (Math.floor(n / 40) % 2 === 0 ? -1 : 1) * 4; n += 1; hand('pointermove');
    if (performance.now() - from < 2500) { requestAnimationFrame(step); return; }
    hand('pointerup'); seen.disconnect();
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((p, q) => p - q); cost.sort((p, q) => p - q);
    done(JSON.stringify({ perSecond: Math.round(((times.length - 1) * 1000) / (times.at(-1) - times[0])), worst: Math.round(gaps[Math.floor(gaps.length * 0.95)]), drawing: cost[cost.length >> 1] }));
  };
  requestAnimationFrame(step);
})`;

try {
  if (mode === 'walk') {
    const ok = (what, good, more = '') => { console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : ` — ${more}`}`); if (!good) process.exitCode = 1; };
    await into('region=1', DESK);
    ok('a region opens as a part of its town', (await facts()).houses === '66' && Number((await facts()).built) > 0, JSON.stringify(await facts()));
    await close(); await show('0.3'); await api.sleep(1800);
    ok('thirty percent are shown, with a word that nothing changes', await api.eval("document.querySelector('.orb-town-told')?.textContent.length > 10"));
    const walkers = Number((await facts()).walks);
    ok('residents are on their way', walkers > 5, String(walkers));
    await named("all.find((b) => b.textContent.includes('Building land'))"); await api.sleep(1300);
    ok('building land opens the panel of its tower', await api.eval("!!document.querySelector('.orb-panel .orb-level') && document.querySelector('.orb-town-told').textContent.includes('begin')"));
    await show(''); await press('-'); await press('-'); await api.sleep(700); await calm(); await api.sleep(600);
    await named("all.find((b) => b.textContent.includes('Meadow'))"); await api.sleep(1300);
    ok('a meadow says what is missing', await api.eval("document.querySelector('.orb-panel .orb-needs li') !== null"));
    await close(); await press('0'); await calm(); await api.sleep(600);
    const mid = await api.eval("(() => { const b = document.querySelector('.orb-canvas').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()");
    let hits = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.4, 0.5], [0.6, 0.55]]) { await close(); await api.sleep(200); await api.click(mid[0] + mid[2] * fx, mid[1] + mid[3] * fy); await api.sleep(500); if (await api.eval("!!document.querySelector('.orb-panel')")) hits += 1; }
    ok('a tap on the town finds houses and markets', hits >= 1, `${hits} of 5`);
    await close(); await press('0'); await calm();
    const far = Number((await facts()).dist);
    await press('+'); await press('q'); await press('ArrowRight'); await api.sleep(300);
    ok('keys move, turn and come nearer', Number((await facts()).dist) < far && await api.eval("!!document.querySelector('.orb-north')"));
    await api.eval("document.querySelector('.orb-town-bar button').click()"); await api.sleep(1500);
    ok('back on the map', await api.eval("!document.querySelector('[data-orb-town]') && !!document.querySelector('.orb-canvas')?.dataset.ms"));
    /* Where the houses stand: kept, laid out anew, seen before it is kept, and back. */
    await into('', DESK); await press('0'); await calm();
    const tap = async (word) => { await api.eval(`[...document.querySelectorAll('.orb-town-places button')].find((b) => b.textContent.includes('${word}'))?.click()`); await api.sleep(300); await api.until("!document.querySelector('.orb-town-acts button[disabled]')", 20000); await api.sleep(200); };
    const text = () => api.eval("document.querySelector('.orb-town-places')?.textContent ?? ''"), how = () => api.eval("document.querySelector('.orb-town-places')?.dataset.orbPlaces");
    await api.eval("document.querySelector('[data-orb-places-open]').click()"); await api.sleep(200); const at0 = await how(); await tap('Keep these places'); const at1 = await how(), at1text = await text();
    ok('places are kept', at0 === 'none' && at1 === 'kept' && at1text.includes('The places are kept'), `${at0}, ${at1}`);
    await tap('Lay out anew'); const same = await text(); await tap('Another arrangement'); const other = await text(); await calm(); await api.sleep(400);
    ok('laid out anew: nothing would move; another arrangement says how many', same.includes('where it stands now') && /\d+ of 66 houses/.test(other) && (await facts()).planned === '1', other.slice(0, 70));
    await tap('Keep this arrangement'); await tap('Back to the places before'); ok('back to the places before', (await text()).includes('places before are back'), await how());
    /* From the whole world into a city, and out again. */
    await into('towers=420&lands=3&subs=5&level=2', DESK);
    const wide = await facts(); ok('the whole world: lands with names, cities by the depth the world says', Number(wide.names) >= 2 && Number(wide.cities) > 10, `${wide.cities} cities, ${wide.names} names`);
    await named('all[0]'); await api.sleep(1900); await close(); await calm(); const inner = await facts();
    ok('a land opens and its cities say their names', Number(inner.dist) < Number(wide.dist) && Number(inner.names) >= 2, `${inner.names} names at ${inner.dist}`);
    await named('all[0]'); await api.sleep(1900); await close(); await calm(); const city = await facts();
    ok('a city opens: real houses', Number(city.built) > 0, `${city.built} houses at ${city.dist}`);
    await into('', PHONE);
    ok('on a phone', await api.eval('document.documentElement.scrollWidth <= innerWidth') && Number((await facts()).calls) > 0);
    await api.eval("document.querySelector('[data-orb-town] .orb-ground').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()"); await api.sleep(1200);
    ok('3D taken away: the flat map by itself', await api.eval("!document.querySelector('[data-orb-town]') && !!document.querySelector('.orb-canvas')"));
  } else if (mode === 'measure') {
    for (const [name, size, slower] of [['computer', DESK, 1], ['window of a phone, processor 4 times slower', PHONE, 4]]) {
      if (only.length > 0 && !name.includes(only[0])) continue;
      for (const [world, query] of [['the large world', 'world=large'], ['one town', '']]) {
        await api.size(size[0], size[1], size[0] < 700); await api.send('Emulation.setCPUThrottlingRate', { rate: slower }); await api.open(query, 200);
        await api.eval(`new Promise((done) => { const look = () => (${READY} ? done(1) : setTimeout(look, 20)); look(); })`);
        /* From the moment the page is there: the world is read and laid out too. */
        const first = await api.eval('Math.round(performance.now())'); await calm(); const all = await api.eval('Math.round(performance.now())');
        await show(world === 'one town' ? '1' : '0.7'); await calm();
        console.log(`${name} (${size.join(' x ')}), ${world}: first picture ${first} ms after opening the page, complete after ${all} ms at most`);
        const say = async (where) => { const m = JSON.parse(await api.eval(DRAG)), f = await facts(); console.log(`  ${where}: ${m.perSecond} pictures a second, 95 % within ${m.worst} ms, drawing ${m.drawing} ms; ${f.calls} things, ${f.triangles} triangles, ${f.trees} trees, ${f.built} houses, ${f.walks} people, dpr ${f.dpr}, dist ${f.dist}`); };
        await say('from afar');
        if (world !== 'one town') { await named('all[0]'); await api.sleep(1700); await close(); await say('a land, just arrived'); await calm(); await named('all[0]'); await api.sleep(1700); await close(); await say('a city, just arrived'); await calm(); await say('a city'); }
        for (let k = 0; k < 4; k += 1) await press('+'); await calm(); await say('in the lanes');
        const heap = await api.eval('Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576)'); console.log(`  memory of the page: ${heap} MB`);
      }
    }
    await api.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  } else {
    /* Name, window, world, how much is won, evening, and what one does: keys, or `go:` a word of what is in sight. */
    const MID = 'towers=420&lands=3&subs=5', BIG = 'world=large';
    const list = [
      ['world', DESK, MID, '0.7', false, []], ['world-zero', DESK, MID, '0', false, []], ['world-evening', DESK, MID, '0.7', true, []], ['lands', DESK, MID, '0.7', false, ['+', '+', '+']], ['city', DESK, MID, '0.7', false, ['+', '+', '+', '+', '+', '+']],
      ['large', DESK, BIG, '0.3', false, []], ['large-land', DESK, BIG, '0.3', false, ['in:1', '+']], ['large-cities', DESK, BIG, '0.7', false, ['in:0', '+', '+', 'in:0', '-', '-', '-']], ['large-city', DESK, BIG, '0.7', false, ['in:0', '+', '+', 'in:0']],
      ['eight', DESK, 'towers=900&lands=8&subs=4&level=1', '0.3', false, []], ['eight-grown', DESK, 'towers=900&lands=8&subs=4&level=1', '1', false, []], ['eight-near', DESK, 'towers=900&lands=8&subs=4&level=1', '1', false, ['+', '+', '+']], ['seam', DESK, 'towers=900&lands=8&subs=4&level=1', '1', false, ['+', '+', '+', '+', '+', '+']],
      ['one', DESK, '', '0.7', false, []], ['one-asis', DESK, '', '', false, []], ['one-zero', DESK, '', '0', false, []], ['lanes', DESK, '', '0.7', false, Array(5).fill('+')], ['one-evening', DESK, '', '1', true, ['+']], ['chosen', DESK, '', '', false, ['go:Meadow']], ['dark', DESK, 'mode=dark', '0.7', false, ['+']], ['world-dark', DESK, 'mode=dark&' + MID, '0.7', false, []], ['rising', DESK, '', '0.7', false, ['-', '-', '+']], ['risen', DESK, MID, '0.7', false, ['in:0', '+']],
      ['phone', PHONE, MID, '0.7', false, []], ['phone-one', PHONE, '', '0.7', false, ['+']], ['phone-chosen', PHONE, '', '', false, ['go:Meadow']]
    ];
    for (const [name, size, query, share, late, steps] of list) {
      if (only.length > 0 && !only.includes(name)) continue;
      await into(query, size); await show(share);
      if (late) await evening();
      for (const k of steps) { if (k.startsWith('in:')) { await calm(); await named(`all[${Number(k.slice(3))}]`); await api.sleep(1900); await close(); } else if (k.startsWith('go:')) { await calm(); await named(`all.find((b) => b.textContent.includes('${k.slice(3)}')) ?? all.at(-1)`); await api.sleep(1600); } else await press(k); }
      await calm(); await api.sleep(300);
      await api.shot(join(shots, `${name}.png`));
      console.log(name, JSON.stringify(await facts()));
    }
  }
  const problems = [...new Set(api.problems)];
  console.log(problems.length === 0 ? 'no errors in the page' : `PROBLEMS\n${problems.slice(0, 6).join('\n').slice(0, 2500)}`);
  if (problems.length > 0) process.exitCode = 1;
} finally {
  await api.close();
  await rm(dir, { recursive: true, force: true });
}
