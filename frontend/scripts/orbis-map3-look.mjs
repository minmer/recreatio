/**
 * ORBIS 3D — LOOKING AT IT without a service: the real screen (`orbis/ui/map/MapScreen.tsx`) with the trial `orbis-3d` on, with
 * invented worlds (`orbis-map-world.mjs`) in a headless browser. Saves pictures, or measures. Not part of `app:check` (needs a browser).
 *
 *   node scripts/orbis-map3-look.mjs [pictures-folder] [only,words]     pictures: <world->distance-<desk|phone>-<light|dark>.png
 *   node scripts/orbis-map3-look.mjs walk                               by hand: search, flat and back, keys, a tap, 3D taken away
 *   node scripts/orbis-map3-look.mjs measure [desk|phone]               the large world: loading, pictures per second, memory
 *
 * ORBIS_GPU=0: draw in software. ORBIS_CDP: another driver. The large world is made once and kept in the system temp folder.
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeLargeWorld, packWorld } from './orbis-map-world.mjs';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const measuring = process.argv[2] === 'measure';
const walking = process.argv[2] === 'walk';
const shots = measuring || walking ? null : process.argv[2] ?? join(tmpdir(), 'orbis-map3-look');
const only = (process.argv[3] ?? '').split(',').filter((s) => s !== '');
if (shots !== null) await mkdir(shots, { recursive: true });
const dir = await mkdtemp(join(tmpdir(), 'orbis-map3-page-'));

/* -- The large world, kept ------------------------------------------------------------------------------------------ */
const sources = [`${FE}/scripts/orbis-map-world.mjs`, ...readdirSync(`${FE}/src/app/orbis/place`).sort().map((f) => `${FE}/src/app/orbis/place/${f}`)];
const version = createHash('sha1').update(sources.map((f) => readFileSync(f, 'utf8')).join('\n')).digest('hex').slice(0, 10);
const kept = join(tmpdir(), `orbis-map3-world-${version}.js`);
if (!existsSync(kept)) {
  const out = join(dir, 'place.mjs');
  await build({ entryPoints: [`${FE}/src/app/orbis/place/place.ts`], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  const { placeNew } = await import(pathToFileURL(out).href);
  const at = performance.now();
  const world = makeLargeWorld(placeNew);
  console.log(`large world made in ${Math.round(performance.now() - at)} ms: ${world.top.length} continents, ${world.regions.size} regions, ${world.towers.size} towers (kept in ${kept})`);
  await writeFile(kept, `window.__said = ${JSON.stringify(packWorld(world))};\n`);
}
await copyFile(kept, join(dir, 'world.js'));

/* -- The page ------------------------------------------------------------------------------------------------------- */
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
import { knowWho } from '${FE}/src/app/core/session';
import { MapScreen } from '${FE}/src/app/orbis/ui/map/MapScreen';
import { placeNew } from '${FE}/src/app/orbis/place/place';
import { makeSession, makeWorld, unpackWorld } from '${FE}/scripts/orbis-map-world.mjs';

const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('mode') || 'light';
localStorage.setItem('cg-wm-light', q.get('mode') || 'light');
/* The trial is on, for an invented account, by the app's own means. */
knowWho({ accountId: 'look' } as never);
localStorage.setItem('recreatio:trials:look', JSON.stringify({ 'orbis-3d': true }));
if (q.get('flat') === '1') localStorage.setItem('recreatio.orbis.flat', '1'); else localStorage.removeItem('recreatio.orbis.flat');

/* Every 3D picture that is made, for counting. */
(window as any).__contexts = [];
const plainGet = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: any[]) { const gl = (plainGet as any).apply(this, a); if (gl && a[0] === 'webgl2' && !(window as any).__contexts.includes(gl)) (window as any).__contexts.push(gl); return gl; } as any;

const named = q.get('world') || 'large';
const world = named === 'large' ? unpackWorld(JSON.parse((window as any).__said))
  : makeWorld(placeNew, { ...(Number(named) < 20 ? { towers: Number(named), continents: 5, subs: 1 } : { towers: Number(named), continents: 2, subs: 2 }), rich: true });
delete (window as any).__said;

/* The tower one looks at from near: in the large world in a well filled region, in a small one the highest. */
const leaves = [...world.regions.values()].filter((r: any) => r.towers.length >= (named === 'large' ? 10 : 1)) as any[];
const leaf = leaves[Math.floor(leaves.length * 0.4)];
const won = new Map<string, { level: number; care: number }>();
if (named === 'large') leaf.towers.slice(0, 6).forEach((id: string, k: number) => won.set(id, { level: [1, 2, 3, 1, 2, 1][k]!, care: [0, 1, 0, 2, 0, 0][k]! }));
const all = [...world.towers.values()] as any[];
const focus = named === 'large'
  ? world.towers.get(leaf.towers.find((id: string) => !won.has(id) && world.towers.get(id).entrances[0].needs.length > 0) ?? leaf.towers[0])
  : [...all].sort((a, b) => b.height - a.height)[0];
const session = makeSession(world, { groups: true, won: named === 'large' ? won : null });
const up: any[] = [];
for (let id = focus.region; id !== null; id = world.regions.get(id).parent) up.unshift(world.regions.get(id));

const box = (circles: any[]) => ({ x0: Math.min(...circles.map((c) => c.x - c.r)), y0: Math.min(...circles.map((c) => c.y - c.r)), x1: Math.max(...circles.map((c) => c.x + c.r)), y1: Math.max(...circles.map((c) => c.y + c.r)) });
/* About what the map gets of the window. */
const room = { w: innerWidth > 700 ? innerWidth - 250 : innerWidth, h: innerHeight - 100 };
const into = (land: any[]) => { const b = box(land); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, s: Math.min(room.w / (b.x1 - b.x0), room.h / (b.y1 - b.y0)) * 0.94 }; };
const places: Record<string, unknown> = {
  far: into(up[0].land), middle: into((up[1] ?? up[0]).land),
  close: { x: focus.x, y: focus.y, s: 110 / 120 }, veryclose: { x: focus.x, y: focus.y, s: 2.7 },
  /* Far out, but over the tower: where a zoom towards it starts. */
  over: { x: focus.x, y: focus.y, s: 0.0001 }
};
(window as any).__session = session;
(window as any).__focus = { x: focus.x, y: focus.y, title: focus.title, id: focus.id };
const dist = q.get('dist') || 'veryfar';
if (places[dist] !== undefined) session.keepPlace(JSON.stringify(places[dist]));
const whole = box([...world.regions.values()].flatMap((r: any) => r.land));
(window as any).__least = Math.min(room.w / (whole.x1 - whole.x0), room.h / (whole.y1 - whole.y0)) * 0.75;

(window as any).__from = performance.now();
new MutationObserver((_, seen) => { (window as any).__first = performance.now() - (window as any).__from; seen.disconnect(); }).observe(document.getElementById('root')!, { subtree: true, attributeFilter: ['data-ms'] });
createRoot(document.getElementById('root')!).render(
  <div className="wk-root wk-app"><aside className="wk-side" /><main className="wk-main"><MapScreen session={session as never} linked={q.get('pick') === 'tower' ? { kind: 'tower', id: focus.id } : q.get('pick') === 'region' ? { kind: 'region', id: up[1]?.id ?? up[0].id } : null} open={() => undefined} mirror={() => undefined} /></main></div>
);

/* -- Moving, for measuring ------------------------------------------------------------------------------------------ */
const canvas = () => document.querySelector<HTMLCanvasElement>('.orb-canvas')!;
const pointer = (type: string, x: number, y: number) => canvas().dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, button: 0, pointerType: 'mouse' }));
const wheel = (x: number, y: number, deltaY: number) => canvas().dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY, bubbles: true, cancelable: true }));
/** Runs \`each\` once per frame for \`ms\`; counts the pictures the map drew meanwhile. */
const during = (ms: number, each: (dt: number, n: number) => void) => new Promise((done) => {
  const times: number[] = []; const cost: number[] = [];
  const seen = new MutationObserver(() => { times.push(performance.now()); cost.push(Number(canvas().dataset.ms)); });
  seen.observe(canvas(), { attributes: true, attributeFilter: ['data-ms'] });
  let from = 0; let last = 0; let n = 0;
  const step = (now: number) => {
    if (from === 0) { from = now; last = now; }
    each(Math.min(250, now - last), n); last = now; n += 1;
    if (now - from < ms) requestAnimationFrame(step);
    else requestAnimationFrame(() => {
      seen.disconnect();
      const gaps = times.slice(1).map((t, i) => t - times[i]!).sort((a, b) => a - b);
      const sorted = [...cost].sort((a, b) => a - b);
      const span = times.length > 1 ? times[times.length - 1]! - times[0]! : 0;
      done({ fps: span > 0 ? Math.round(((times.length - 1) * 1000) / span) : 0, worst: Math.round(gaps[Math.floor(gaps.length * 0.95)] ?? 0), draw: sorted[sorted.length >> 1] ?? 0, pictures: times.length });
    });
  };
  requestAnimationFrame(step);
});
(window as any).__drag = async (ms: number) => {
  const c = canvas(); c.setPointerCapture = () => undefined;
  const b = c.getBoundingClientRect(); let x = b.x + b.width / 2; const y = b.y + b.height / 2;
  pointer('pointerdown', x, y);
  const out = await during(ms, (dt, n) => { x += (Math.floor(n / 45) % 2 === 0 ? -1 : 1) * 5; pointer('pointermove', x, y); });
  pointer('pointerup', x, y);
  return out;
};
/** The wheel, evenly over the time, from one zoom to another (as factors). */
(window as any).__zoom = (ms: number, factor: number, fx = 0.5, fy = 0.5) => {
  const b = canvas().getBoundingClientRect();
  return during(ms, (dt) => wheel(b.x + b.width * fx, b.y + b.height * fy, (-Math.log(factor) / 0.0016) * (dt / ms)));
};
/** The button "whole world": a glide there. */
(window as any).__glide = () => { document.querySelectorAll<HTMLButtonElement>('.orb-tools .orb-tool')[2]!.click(); return during(1200, () => undefined); };
`);
await writeFile(join(dir, 'entry.ts'), `import './dicts';\nimport './page';\n`);
await build({
  entryPoints: { page: join(dir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(dir, 'out'), logLevel: 'error', minify: true,
  jsx: 'automatic', nodePaths: [`${FE}/node_modules`], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
});
const html = join(dir, 'page.html');
await writeFile(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/page.css"></head><body><div id="root"></div>
<script>if (!/world=(?!large)/.test(location.search)) document.write('<script src="world.js"><\\/script>');</script><script src="out/page.js"></script></body></html>`);

/* -- The browser, if possible with the graphics card ---------------------------------------------------------------- */
let driver = process.env.ORBIS_CDP;
if (driver === undefined && process.env.ORBIS_GPU !== '0' && process.platform === 'win32') {
  const own = readFileSync(`${FE}/scripts/harness/cdp.mjs`, 'utf8');
  const swapped = own.replace("'--use-angle=swiftshader', '--enable-unsafe-swiftshader'", "'--use-angle=d3d11', '--enable-gpu'");
  if (swapped === own) console.log('the driver has changed: drawing in software');
  await writeFile(join(dir, 'cdp-gpu.mjs'), swapped);
  driver = pathToFileURL(join(dir, 'cdp-gpu.mjs')).href;
}
const { launch } = await import(driver ?? './harness/cdp.mjs');

const DESK = [1366, 860]; const PHONE = [390, 760];
const FIVE = ['veryfar', 'far', 'middle', 'close', 'veryclose'];
const READY = "!!document.querySelector('.orb-canvas')?.dataset.ms";
const FACTS = "(() => { const c = document.querySelector('.orb-canvas'); const d = c.dataset; return { three: !!document.querySelector('[data-orbis-map3], [data-orb-map3]'), ms: d.ms, tier: d.tier, towers: d.towers, lands: d.lands, names: d.names, calls: d.calls, triangles: d.triangles, dpr: d.dpr }; })()";
const api = await launch({ page: html, width: DESK[0], height: DESK[1] });
try {
  await api.open('world=6', 300);
  const renderer = await api.eval("(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'no WebGL'; const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })()");
  console.log(`WebGL: ${renderer}${/swiftshader|software|basic render/i.test(renderer) ? ' — SOFTWARE, not the graphics card' : ''}; ${cpus()[0].model.trim()}; headless (at most the display's rate)`);

  if (walking) {
    const ok = (what, good, more = '') => { console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : ` — ${more}`}`); if (!good) process.exitCode = 1; };
    const place = async () => { await api.sleep(1500); return JSON.parse(await api.eval('window.__session.place()')); };
    const near = (p, to, by = 90) => Math.hypot(p.x - to.x, p.y - to.y) < by;
    await api.size(DESK[0], DESK[1], false);
    await api.open('world=large', 100);
    await api.until(READY, 60000);
    await api.sleep(800);
    const to = await api.eval('window.__focus');
    await api.eval("document.querySelector('.orb-find button').click()");
    await api.send('Input.insertText', { text: to.title });
    await api.sleep(400);
    await api.eval("document.querySelector('.orb-find-row').click()");
    let p = await place();
    ok('search leads from the whole world to the tower and chooses it', p.id === to.id && near(p, to, 260), JSON.stringify(p));
    const three = p;
    const menu = async (k) => { await api.eval("document.querySelector('.ui-more').click()"); await api.sleep(200); await api.eval(`[...document.querySelectorAll('[role=menuitemradio], [role=menuitemcheckbox], [role=menuitem]')].find((b) => b.textContent.trim() === '${k}').click()`); };
    await menu('Flat');
    p = await place();
    ok('the flat map stands at the same place', await api.eval("!document.querySelector('[data-orb-map3]')") && near(p, three, 30), JSON.stringify(p));
    await menu('3D');
    p = await place();
    ok('and 3D again', await api.eval("!!document.querySelector('[data-orb-map3]')") && near(p, three, 60), JSON.stringify(p));
    /* A wheel turned slowly is no slow device; and switching leaves nothing behind. */
    await api.eval("new Promise((done) => { const c = document.querySelector('.orb-canvas'); let n = 0; const one = () => { c.dispatchEvent(new WheelEvent('wheel', { deltaY: n % 2 ? 40 : -40, clientX: 700, clientY: 400, bubbles: true, cancelable: true })); n += 1; if (n < 14) setTimeout(one, 100); else done(1); }; one(); })");
    ok('a slow hand does not make the picture coarse', await api.eval("document.querySelector('.orb-canvas').dataset.dpr === String(Math.min(2, devicePixelRatio))"));
    for (let k = 0; k < 20; k += 1) { await menu('Flat'); await api.sleep(60); await menu('3D'); await api.sleep(120); }
    await api.sleep(600);
    ok('twenty changes of the map leave one 3D picture', await api.eval("window.__contexts.filter((gl) => !gl.isContextLost()).length") === 1, String(await api.eval('window.__contexts.length')));
    p = await place();
    const press = (key) => api.eval(`document.querySelector('.orb-canvas').dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true }))`);
    await press('Escape'); await press('q'); await press('ArrowRight'); await press('+');
    const q2 = await place();
    ok('keys turn, move and zoom', q2.s > p.s * 1.3 && q2.id === undefined && await api.eval("!!document.querySelector('.orb-north')"), JSON.stringify(q2));
    await api.eval("document.querySelector('.orb-north').click()");
    await place();
    ok('north again', await api.eval("!document.querySelector('.orb-north')"));
    await press('0');
    p = await place();
    const far = p.s;
    const mid = await api.eval("(() => { const b = document.querySelector('.orb-canvas').getBoundingClientRect(); return { x: b.x + b.width * 0.55, y: b.y + b.height * 0.35, over: document.elementFromPoint(b.x + b.width * 0.55, b.y + b.height * 0.35)?.className }; })()");
    await api.click(mid.x, mid.y);
    p = await place();
    ok('a tap chooses the land and does not move away', p.k === 'region' && p.s >= far * 0.999, JSON.stringify([p, mid]));
    await api.eval("document.querySelector('.orb-ground').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");
    await api.sleep(800);
    ok('3D taken away: the flat map by itself, with a word', await api.eval("!document.querySelector('[data-orb-map3]') && !!document.querySelector('.orb-canvas') && !!document.querySelector('.orb-lost')"));
    /* Two fingers on a phone: apart, and turned a little. */
    await api.size(PHONE[0], PHONE[1], true);
    await api.open('world=large&dist=close', 100);
    await api.until(READY, 60000);
    const held = await place();
    const touch = (type, ...points) => api.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [150, 400], [230, 400]);
    for (let k = 1; k <= 8; k += 1) { await touch('touchMove', [150 - 6 * k, 400 - 4 * k], [230 + 6 * k, 400 + 4 * k]); await api.sleep(20); }
    await touch('touchEnd');
    p = await place();
    ok('two fingers: nearer and turned, nothing chosen', p.s > held.s * 1.5 && p.id === undefined && Math.hypot(p.x - held.x, p.y - held.y) < 200 && await api.eval("!!document.querySelector('.orb-north')"), JSON.stringify(p));
    await touch('touchStart', [200, 500]); await touch('touchMove', [200, 440]); await touch('touchMove', [200, 380]); await touch('touchEnd');
    const slid = await place();
    ok('one finger moves the land', Math.hypot(slid.x - p.x, slid.y - p.y) > 30 && slid.s === p.s, JSON.stringify(slid));
    await api.open('world=1', 100);
    ok('a world of one tower', await api.until(READY, 20000) && Number(await api.eval("document.querySelector('.orb-canvas').dataset.towers")) === 1);
  } else if (!measuring) {
    const list = [];
    for (const [device, size] of [['desk', DESK], ['phone', PHONE]]) for (const mode of ['light', 'dark']) {
      for (const dist of FIVE) {
        list.push([`${dist}-${device}-${mode}`, size, `world=large&dist=${dist}&mode=${mode}`]);
        list.push([`flat-${dist}-${device}-${mode}`, size, `world=large&dist=${dist}&mode=${mode}&flat=1`]);
      }
      for (const towers of [6, 30, 300]) for (const dist of ['veryfar', 'close', 'veryclose']) list.push([`small${towers}-${dist}-${device}-${mode}`, size, `world=${towers}&dist=${dist}&mode=${mode}`]);
    }
    for (const [device, size] of [['desk', DESK], ['phone', PHONE]]) for (const mode of ['light', 'dark']) for (const pick of ['tower', 'region']) list.push([`chosen-${pick}-${device}-${mode}`, size, `world=large&pick=${pick}&mode=${mode}`]);
    for (const [name, [w, h], query] of list) {
      if (only.length > 0 && !only.some((o) => name.includes(o))) continue;
      const before = api.problems.length;
      await api.size(w, h, w < 700);
      await api.open(query, 100);
      const ready = await api.until(READY, 60000);
      await api.sleep(1500);
      await api.shot(join(shots, `${name}.png`));
      const f = ready ? await api.eval(FACTS) : null;
      const flat = name.startsWith('flat-');
      console.log(`${name}: ${f === null ? 'NOT READY' : `${!flat && !f.three ? 'FELL BACK TO THE FLAT MAP, ' : ''}tier ${f.tier}, ${f.towers} towers${f.lands ? `, ${f.lands} lands, ${f.names} names, ${f.calls} calls, ${f.triangles} triangles, dpr ${f.dpr}` : ''}, ${f.ms} ms`}`);
      for (const p of api.problems.slice(before)) console.log(`  PROBLEM ${p}`);
    }
    console.log(`pictures in ${shots}`);
  } else {
    const heap = async () => { await api.send('HeapProfiler.collectGarbage'); const r = await api.send('Runtime.getHeapUsage'); return Math.round(r.result.usedSize / 1e6); };
    const say = (what, m) => console.log(`  ${what}: ${m.fps} pictures/s (95 % within ${m.worst} ms, drawing ${m.draw} ms, ${m.pictures} pictures)`);
    const open = async (query) => { await api.open(query, 100); if (!(await api.until(READY, 90000))) throw new Error(`not ready: ${query}`); await api.sleep(900); };
    for (const [device, size, throttle] of [['desk', DESK, 1], ['phone', PHONE, 4]]) {
      if (only.length > 0 && !only.includes(device)) continue;
      console.log(`${device} ${size[0]}x${size[1]}${throttle > 1 ? `, processor ${throttle}x slower` : ''}`);
      await api.size(size[0], size[1], device === 'phone');
      await api.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      const times = [];
      for (let i = 0; i < 5; i += 1) {
        await api.open(`world=large&run=${i}`, 100);
        await api.until('window.__first !== undefined', 90000);
        times.push(await api.eval('Math.round(window.__first)'));
      }
      console.log(`  from data to the first picture: ${times.join(', ')} ms`);
      for (const dist of FIVE) {
        await open(`world=large&dist=${dist}`);
        const m = await api.eval('window.__drag(2000)');
        const f = await api.eval(FACTS);
        say(`dragging ${dist} (${f.towers} towers, ${f.lands} lands, ${f.calls} calls, ${f.triangles} triangles, dpr ${f.dpr})`, m);
      }
      await open('world=large&dist=over');
      say('wheel, very far to very close', await api.eval('window.__zoom(5000, 2.7 / window.__least)'));
      await api.sleep(400);
      say('glide to the whole world', await api.eval('window.__glide()'));
      await open('world=large');
      const start = await heap();
      const after = [];
      for (let round = 0; round < 2; round += 1) {
        for (const [fx, fy] of [[0.35, 0.4], [0.65, 0.45], [0.45, 0.65], [0.6, 0.3]]) {
          await api.eval(`window.__zoom(900, 300, ${fx}, ${fy})`);
          await api.eval('window.__drag(500)');
          await api.eval('window.__glide()');
        }
        after.push(await heap());
      }
      console.log(`  JS heap: ${start} MB at the start, ${after[0]} MB after one tour, ${after[1]} MB after two`);
      await api.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
  }
  if (api.problems.length > 0) console.log(`PROBLEMS (${api.problems.length}):\n${[...new Set(api.problems)].slice(0, 10).join('\n')}`);
  else console.log('no errors in the page');
} finally {
  await api.close();
  await rm(dir, { recursive: true, force: true });
}
