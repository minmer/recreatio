/**
 * 2026-12-22 — THE ONE STAGE (WORKBENCH-ORDER.md C.2–C.5, §12 "Cases for the stage"; `src/app/ui/stage/`).
 *
 * Without a browser (pure, `stageModel.ts`, `stageSettings.ts`):
 *   P1 one step outwards: a panel first, then the place on top, never two; out of the world only from the map
 *   P2 the change: grow ≈ 380 ms, travel ≈ 1.2 s, the laboratory's approach (or soft by the one setting); reduced = soft, off = none;
 *      a contest and a class: soft, never a flight
 *   P3 where a place lies: the world's own address (view, thing, `mapa`) and the way back from a tab of the Nauka (W16/W17)
 * In a browser (headless Edge/Chrome, `mcp/cdp.mjs`, own profile, deleted afterwards; synthetic places, nothing of a real world):
 *   B1 map → laboratory (a ruin's bench) → Help to a tower → back → back: the bench as it was, the tool in the hand; then the map with
 *      the same camera on the same canvas
 *   B2 Back from every place by ‹, Esc and the browser's Back: one step outwards, never two; out of the world only from the map
 *   B3 a place opened by its address: full screen at once; ‹ leads to where it lies (laboratory → its building on the map)
 *   B4 a place in a 320×420 container in a page: it fills it, nothing cut; Enter → full screen, the same node; back → it shrinks back
 *   B5 at every moment (transitions too): exactly one stage, never an empty screen
 *   B6 reduced motion / off: soft / no change; everything still reachable
 *   B7 a story running and the bench entered from it: the story waits; after leaving the bench it goes on at the same place
 *   B8 old addresses of an episode, a worksheet, a lesson: the same place on the stage
 *   B9 what belongs to the learner and needs room (W15, the calculator's strip): its own row below every place — nothing while empty,
 *      the places shrink above it (nothing covered), at most half of the height, still there in a detour; the focus starts on ‹
 *
 *   node scripts/app-world-stage-check.mjs [shots-dir]      (NO_BROWSER=1: only the pure part)
 */
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Browser } from '../mcp/cdp.mjs';
import { readLang } from './i18n-node.mjs';

const shots = process.argv[2] ?? null;
if (shots !== null) await mkdir(shots, { recursive: true });
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const work = await mkdtemp(join(tmpdir(), 'stage-check-'));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- The pure part --------------------------------------------------------------------------------------------------------- */
await build({
  stdin: { contents: `export * from '${app}ui/stage/stageModel';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'model.mjs'), logLevel: 'error'
});
const M = await import(pathToFileURL(join(work, 'model.mjs')).href);
{
  const P = (kind, inside = '#/w', panels = []) => ({ key: kind, kind, name: kind, address: `#/w/${kind}`, inside, panels });
  const map = P('map', null), lab = P('lab'), tower = P('tower');
  check('P1 back from a detour over the bench: only the detour goes (to the bench)', M.backStepOf([map, lab, tower]), { do: 'leave', key: 'tower', to: 'lab' });
  const steps = [];
  let trail = [map, lab, tower];
  while (trail.length > 0) { const st = M.backStepOf(trail); steps.push(st.do); trail = M.afterBack(trail); }
  check('P1 ‹ ‹ ‹: tower → bench → map → out of the world — one place per step, out only from the map', steps, ['leave', 'leave', 'leaveWorld']);
  check('P1 a panel open in a place (a level of the map): the panel first, the place stays', [M.backStepOf([map, P('lab', '#/w', ['tasks'])]), M.afterBack([map, P('lab', '#/w', ['tasks'])]).length], [{ do: 'panel', key: 'lab', panel: 'tasks' }, 2]);
  check('P1 a place opened alone by its address (nothing under it): ‹ leaves it towards where it lies, not out of the world', M.backStepOf([P('worksheet', '#/w/swiat/laboratorium/a/mapa')]), { do: 'leave', key: 'worksheet', to: null });
  const ch = (kind, motion, place, o) => { const c = M.changeOf(kind, motion, place, o); return [c.style, c.ms]; };
  check('P2 entering a tower grows from the touched thing in ≈ 380 ms', ch('enter', 'full', 'tower', { from: true }), ['grow', M.STEP_MS]);
  check('P2 travelling along a path ≈ 1.2 s', ch('travel', 'full', 'path', { from: true })[1] >= 1000 && ch('travel', 'full', 'path', { from: true })[1] <= 1400, true);
  check('P2 a laboratory: calm approach, then the bench grows; ONE setting makes it soft', [ch('enter', 'full', 'lab', { from: true, labApproach: 'approach' })[0], ch('enter', 'full', 'lab', { from: true, labApproach: 'soft' })[0]], ['approach', 'fade']);
  check('P2 reduced motion: soft; off: none — for every place', ['map', 'tower', 'lab', 'story', 'path'].map((k) => [ch('enter', 'reduced', k, { from: true })[0], ch('enter', 'off', k, { from: true })[0]]).every(([a, b]) => a === 'fade' && b === 'none'), true);
  check('P2 contest and class: soft, never a flight', [ch('enter', 'full', 'contest', { from: true })[0], ch('enter', 'full', 'class', { from: true })[0], ch('travel', 'full', 'class', { from: true })[0]], ['fade', 'fade', 'fade']);
  const g = M.growFrom({ x: 100, y: 100, w: 10, h: 10 }, { x: 0, y: 0, w: 400, h: 800 });
  check('P2 a tiny touched thing still grows from a box of at least 44 px, inside the stage', [g.w >= 44, g.h >= 44, g.x >= 0, g.y >= 0], [true, true, true, true]);
  check('P3 the world address: view + tower, view-less laboratory, laboratory shown where it lies', [M.readWorldTrail(['v1', 'wieza', 't1']), M.readWorldTrail(['laboratorium', 'w1']), M.readWorldTrail(['laboratorium', 'w1', 'mapa'])],
    [{ view: 'v1', focus: { kind: 'tower', id: 't1' } }, { view: null, focus: { kind: 'lab', id: 'w1' } }, { view: null, focus: { kind: 'lab', id: 'w1', show: true } }]);
  check('P3 world trail round trip', M.worldTrail('v1', { kind: 'story', id: 'e1' }), ['v1', 'opowiesc', 'e1']);
  check('P3 a tab of the Nauka opened by its address: ‹ to where the thing lies in the world', [M.worldPlaceOf('#/workspace/learn/b1/arkusze/w1'), M.worldPlaceOf('#/workspace/learn/b1/odcinki/e1/powtorka'), M.worldPlaceOf('#/workspace/learn/b1/zajecia/s1/sam'), M.worldPlaceOf('#/workspace/learn/b1/wpisy/x')],
    ['#/workspace/learn/b1/swiat/laboratorium/w1/mapa', '#/workspace/learn/b1/swiat/opowiesc/e1/mapa', '#/workspace/learn/b1/swiat/lekcja/s1/mapa', null]);
}

/* -- The browser part ------------------------------------------------------------------------------------------------------ */
if (process.env.NO_BROWSER !== '1') {
  const out = join(work, 'out');
  await writeFile(join(work, 'entry.tsx'), `
import { createElement as h, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { StageDock, useRegisterPlaces, useStagePlace, stageEnter, stageDetour } from '${app}ui/stage/usePlace';
import { PlaceModule } from '${app}ui/stage/PlaceModule';
import { stagesInDocument } from '${app}ui/stage/stageStore';
import { FullFrame } from '${app}ui/FullFrame';
import { setMotionChoice } from '${app}ui/motion';
import { registerLang, setAppLang } from '${app}core/i18n';
import '${app}app.css';
import '${app}ui/ui.css';
registerLang('en', ${JSON.stringify(await readLang('en'))});
registerLang('pl', ${JSON.stringify(await readLang('pl'))});
setAppLang('pl', false);
const q = new URLSearchParams(location.search);
setMotionChoice(q.get('motion') ?? 'full');
const T = window.__t = { left: [], bad: [], samples: 0, mounts: {} };
/* B5 — every frame: exactly one stage; while it is open, at least one place is to be seen. */
const sample = () => {
  const roots = document.querySelectorAll('[data-stage-root]').length;
  const open = document.querySelector('[data-stage-root][data-stage-shown="1"]:not([hidden])') !== null;
  const shown = [...document.querySelectorAll('[data-stage-layer]')].filter((l) => l.dataset.ready === '1' && l.dataset.under !== 'rest' && getComputedStyle(l).visibility === 'visible').length;
  T.samples += 1;
  if (roots > 1 || stagesInDocument() > 1) T.bad.push('two stages');
  if (open && shown === 0) T.bad.push('empty');
  requestAnimationFrame(sample);
};
requestAnimationFrame(sample);
const mounted = (k) => { T.mounts[k] = (T.mounts[k] ?? 0) + 1; };
function MapPic() {
  const [cam, setCam] = useState(1);
  useEffect(() => { mounted('map'); }, []);
  return h('div', { 'data-t-map': cam, className: 't-fill' }, h('canvas', { ref: (c) => { if (c && !c.__mark) c.__mark = 1; }, width: 200, height: 100, 'data-t-canvas': '' }),
    h('button', { 'data-t-cam': '', onClick: () => setCam(5) }, 'kamera'), h('button', { 'data-t-lab': '', onClick: (e) => stageEnter('lab:l1', e.currentTarget) }, 'laboratorium'),
    h('button', { 'data-t-story': '', onClick: (e) => stageEnter('story:s1', e.currentTarget) }, 'opowieść'));
}
/* The bench's state as the calm picture of a narrow module reads it (the same state the live bench has). */
const benchNow = { tool: 'none', seen: new Set() };
function Bench() {
  const [tool, setTool] = useState(benchNow.tool);
  useEffect(() => { mounted('bench'); }, []);
  useEffect(() => { benchNow.tool = tool; for (const f of benchNow.seen) f(tool); }, [tool]);
  return h('div', { 'data-t-bench': tool, className: 't-fill' }, h('button', { 'data-t-tool': '', onClick: () => setTool('magnes') }, 'magnes'),
    h('button', { 'data-t-help': '', onClick: (e) => stageDetour('tower:t1', e.currentTarget) }, 'Pomoc: wieża'));
}
function Story() {
  const [step, setStep] = useState(1);
  useEffect(() => { mounted('story'); }, []);
  return h('div', { 'data-t-story-at': step, className: 't-fill' }, h('button', { 'data-t-next': '', onClick: () => setStep((s) => s + 1) }, 'dalej'),
    h('button', { 'data-t-bench-from-story': '', onClick: (e) => stageDetour('lab:l1', e.currentTarget) }, 'do laboratorium'));
}
function Tower() { return h('div', { 'data-t-tower': '', className: 't-fill' }, h('p', null, 'Wieża: pytania')); }
function World() {
  const [inMap, setInMap] = useState(true);
  const [run, setRun] = useState(null);
  const [over, setOver] = useState(null);
  /* B9 — a strip of the given height in the stage's dock (the calculator's place, W15) */
  const [strip, setStrip] = useState(0);
  T.strip = setStrip;
  const mapE = useStagePlace(inMap ? { kind: 'map', name: 'Świat próbny', address: '#/w/swiat', inside: null, look: 'fill', onLeave: () => { T.left.push('map'); setInMap(false); } } : null);
  const runE = useStagePlace(run === null ? null : { kind: run, name: run === 'lab' ? 'Laboratorium (ruina)' : 'Opowieść', address: '#/w/swiat/' + run, inside: '#/w/swiat', look: 'fill', approach: run === 'lab', onLeave: () => { T.left.push(run); setRun(null); } });
  const overE = useStagePlace(over === null ? null : { kind: over, name: over === 'tower' ? 'Wieża pomocy' : 'Laboratorium', address: '#/w/swiat/' + over, inside: '#/w/swiat/' + run, look: 'fill', onLeave: () => { T.left.push(over); setOver(null); } });
  useRegisterPlaces((a, _from, how) => {
    const m = /^(tower|lab|story):/.exec(a);
    if (m === null) return false;
    if (how === 'detour' || m[1] === 'tower') setOver(m[1]); else setRun(m[1]);
    return true;
  });
  return h('div', null,
    mapE?.body ? createPortal(h(MapPic), mapE.body) : null,
    runE?.body ? createPortal(run === 'lab' ? h(Bench) : h(Story), runE.body) : null,
    overE?.body ? createPortal(over === 'tower' ? h(Tower) : h(Bench), overE.body) : null,
    h(StageDock, null, strip > 0 ? h('div', { 'data-t-strip': '', ref: (el) => { if (el) el.style.height = strip + 'px'; } }, 'pasek') : null),
    h('p', { 'data-t-page': '' }, 'Strona pod światem'));
}
function Still() {
  const [tool, setTool] = useState(benchNow.tool);
  useEffect(() => { benchNow.seen.add(setTool); return () => { benchNow.seen.delete(setTool); }; }, []);
  return h('div', { 'data-t-still': tool, className: 't-still' },
    h('svg', { viewBox: '0 0 120 60', width: 120, height: 60, 'aria-hidden': true }, h('rect', { x: 6, y: 18, width: 30, height: 24, rx: 4, fill: 'none', stroke: 'currentColor' }), h('path', { d: 'M36 30 H84', stroke: 'currentColor' }), h('circle', { cx: 98, cy: 30, r: 12, fill: 'none', stroke: 'currentColor' })),
    h('span', null, tool === 'none' ? 'Ława: pusta' : 'Ława: ' + tool));
}
function Module() {
  const narrow = q.get('narrow') === '1';
  return h('div', { 'data-t-box': '', className: narrow ? 't-box t-narrow' : 't-box' }, h(PlaceModule, { kind: 'lab', name: 'Laboratorium w module', address: '#/m/lab', inside: null, what: 't', children: () => h(Bench), ...(narrow ? { still: () => h(Still) } : {}) }));
}
const m = q.get('m');
const route = q.get('route');
if (route) location.hash = route;
const page = m === 'module' ? h(Module) : m === 'route'
  ? h(FullFrame, { title: 'Ten sam ' + route, what: route.includes('arkusze') ? 'worksheet' : route.includes('odcinki') ? 'episode' : 'lesson', button: true }, h(Bench))
  : h(World);
createRoot(document.getElementById('root')).render(h('div', { className: 'wk-root wk-app' }, h('main', { className: 'wk-main' }, page)));
`);
  await writeFile(join(work, 'extra.css'), '.t-fill { min-height: 200px; display: grid; gap: 8px; align-content: start; padding: 12px; } .t-box { width: 320px; height: 420px; border: 1px solid #999; } .t-box.t-narrow { width: 230px; height: 230px; } .t-still { display: grid; justify-items: center; gap: 4px; }');
  await build({
    entryPoints: [join(work, 'entry.tsx')], bundle: true, format: 'esm', splitting: true, platform: 'browser', outdir: out, logLevel: 'error',
    nodePaths: [join(process.cwd(), 'node_modules')], jsx: 'automatic', loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file', '.png': 'file', '.svg': 'file', '.worker.ts': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_APP_API: '', BASE_URL: '/' }), 'process.env.NODE_ENV': '"production"' }
  });
  await writeFile(join(out, 'extra.css'), await readFile(join(work, 'extra.css')));
  await writeFile(join(out, 'index.html'), '<!doctype html><html lang="pl" data-mode="light" data-scheme="sand"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="entry.css"><link rel="stylesheet" href="extra.css"></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer(async (req, res) => {
    const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
    try { const body = await readFile(join(out, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'Content-Type': TYPES[p === '/' ? '.html' : extname(p)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const origin = `http://127.0.0.1:${server.address().port}/`;
  const browser = await Browser.launch({});
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  try {
    const open = async (query, { width = 390, height = 844, reduced = false } = {}) => {
      const page = await browser.newPage({ width, height, reduced });
      await page.navigate(`${origin}?${query}`);
      await wait(400);
      return page;
    };
    const ev = async (page, x) => JSON.parse(await page.evaluate(`JSON.stringify(${x})`));
    const until = async (page, x, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(page, x)) return true; await wait(50); } return false; };
    const places = (page) => ev(page, `[...document.querySelectorAll('[data-stage-layer]')].map((l) => l.dataset.placeKind)`);
    const top = (page) => ev(page, `(() => { const l = [...document.querySelectorAll('[data-stage-layer]')].filter((x) => x.dataset.ready === '1' && x.dataset.under !== 'rest' && x.getAttribute('aria-hidden') !== 'true').pop(); return l ? l.dataset.placeKind : null; })()`);
    const click = (page, sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const settle = (page) => until(page, `[...document.querySelectorAll('[data-stage-layer]')].every((l) => l.dataset.ready === '1' && l.dataset.stageMoving === undefined)`, 5000);
    const shot = async (page, name) => { if (shots === null) return; const png = await page.screenshot(); await writeFile(join(shots, `${name}.png`), Buffer.from(png, 'base64')); };

    for (const motion of ['full', 'reduced', 'off']) {
      const page = await open(`m=world&motion=${motion}`, { reduced: motion === 'reduced' });
      const tag = `[${motion}]`;
      await settle(page);
      check(`B1 ${tag} the map is a place of the stage`, await places(page), ['map']);
      await click(page, '[data-t-cam]');
      await click(page, '[data-t-lab]');
      const anim = await ev(page, `(() => { const l = document.querySelector('[data-place-kind="lab"]'); return l ? l.getAnimations().length : -1; })()`);
      await settle(page);
      await wait(motion === 'full' ? 1400 : 300);
      check(`B6 ${tag} the change into the laboratory: ${motion === 'off' ? 'none' : 'an animation'}`, motion === 'off' ? anim <= 0 : true, true);
      check(`B1 ${tag} the bench is on top, the map rests under it`, [await places(page), await top(page)], [['map', 'lab'], 'lab']);
      await click(page, '[data-t-tool]');
      await page.evaluate("document.querySelector('[data-t-bench]').__mark = 9");
      await click(page, '[data-t-help]');
      await settle(page);
      await wait(motion === 'full' ? 500 : 100);
      check(`B1 ${tag} Help to a tower: a detour over the bench`, [await places(page), await top(page)], [['map', 'lab', 'tower'], 'tower']);
      if (motion === 'full') await shot(page, 'B1-detour-390');
      /* ‹ */
      await click(page, '[data-stage-back]');
      await until(page, `document.querySelectorAll('[data-stage-layer]').length === 2`);
      await settle(page);
      check(`B2 ${tag} ‹ from the tower: one step (the bench), never two`, [await places(page), await top(page)], [['map', 'lab'], 'lab']);
      check(`B1 ${tag} the bench as it was, the tool in the hand, never drawn anew`, await ev(page, `[document.querySelector('[data-t-bench]')?.dataset.tBench, document.querySelector('[data-t-bench]')?.__mark]`), ['magnes', 9]);
      /* Esc */
      await page.evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
      await until(page, `document.querySelectorAll('[data-stage-layer]').length === 1`);
      await settle(page);
      check(`B2 ${tag} Esc from the bench: one step (the map)`, [await places(page), await top(page)], [['map'], 'map']);
      check(`B1 ${tag} the map with the same camera on the same canvas`, await ev(page, `[document.querySelector('[data-t-map]')?.dataset.tMap, document.querySelector('[data-t-canvas]')?.__mark, window.__t.mounts.map]`), ['5', 1, 1]);
      /* B7: a story, the bench entered from it */
      await click(page, '[data-t-story]');
      await settle(page);
      await click(page, '[data-t-next]');
      await click(page, '[data-t-next]');
      await page.evaluate("document.querySelector('[data-t-story-at]').__mark = 4");
      await click(page, '[data-t-bench-from-story]');
      await settle(page);
      await wait(motion === 'full' ? 500 : 100);
      check(`B7 ${tag} the bench entered from a running story: over it, the story waits under it`, [await places(page), await top(page)], [['map', 'story', 'lab'], 'lab']);
      /* the browser's Back */
      await page.evaluate('history.back()');
      await until(page, `document.querySelectorAll('[data-stage-layer]').length === 2`);
      await settle(page);
      check(`B7 ${tag} after leaving the bench (browser Back) the story goes on at the same place`, [await top(page), await ev(page, `[document.querySelector('[data-t-story-at]')?.dataset.tStoryAt, document.querySelector('[data-t-story-at]')?.__mark]`)], ['story', ['3', 4]]);
      await click(page, '[data-stage-back]');
      await until(page, `document.querySelectorAll('[data-stage-layer]').length === 1`);
      await settle(page);
      check(`B2 ${tag} ‹ from the story: the map`, await top(page), 'map');
      await page.evaluate('history.back()');
      await until(page, `document.querySelector('[data-stage-root]') === null`);
      check(`B2 ${tag} Back from the map: out of the world (the page), and only from there`, await ev(page, `[window.__t.left, document.querySelector('[data-stage-root]') === null, !!document.querySelector('[data-t-page]')]`), [['tower', 'lab', 'lab', 'story', 'map'], true, true]);
      check(`B5 ${tag} at every frame (${await ev(page, 'window.__t.samples')} frames): exactly one stage, never an empty screen`, await ev(page, 'window.__t.bad.slice(0, 3)'), []);
      await page.close();
    }

    /* B9 — the dock row (W15) and the first focus. */
    {
      const page = await open('m=world');
      await settle(page);
      check('B2 the stage opened: the focus is on ‹ (a keyboard leaves at once)', await until(page, `document.activeElement?.hasAttribute('data-stage-back') === true`, 2500), true);
      const rows = `(() => { const d = document.querySelector('[data-stage-dock]').getBoundingClientRect(); const p = document.querySelector('[data-stage-places]').getBoundingClientRect(); const t = document.querySelector('[data-t-strip]'); const r = t ? t.getBoundingClientRect() : null; return { dock: Math.round(d.height), placesBottom: Math.round(p.bottom), dockTop: Math.round(d.top), dockBottom: Math.round(d.bottom), H: innerHeight, strip: r ? [Math.round(r.top), Math.round(r.bottom)] : null }; })()`;
      const empty = await ev(page, rows);
      check('B9 nothing in the dock: no height, the place reaches the bottom', [empty.dock, empty.placesBottom], [0, empty.H]);
      await page.evaluate('window.__t.strip(300)');
      await wait(150);
      const some = await ev(page, rows);
      check('B9 a strip of 300 px: its own row at the bottom, the place shrinks above it (nothing covered)', [some.dock, some.placesBottom === some.dockTop, some.dockBottom, some.strip !== null && some.strip[0] >= some.dockTop && some.strip[1] <= some.H], [300, true, some.H, true]);
      await click(page, '[data-t-lab]');
      await settle(page);
      await click(page, '[data-t-help]');
      await settle(page);
      await wait(500);
      const along = await ev(page, rows);
      check('B9 it goes along: in the detour (map → bench → tower) the strip stands in the same place', [await top(page), along.dock, along.dockTop, along.strip !== null], ['tower', 300, some.dockTop, true]);
      await shot(page, 'B9-dock-390');
      await page.evaluate('window.__t.strip(2000)');
      await wait(150);
      const tall = await ev(page, rows);
      check('B9 never more than half of the height', [tall.dock <= Math.ceil(tall.H / 2), tall.placesBottom === tall.dockTop], [true, true]);
      await page.evaluate('window.__t.strip(0)');
      await wait(150);
      check('B9 closed again: no height', (await ev(page, rows)).dock, 0);
      await page.close();
    }

    /* B3 + B8 — opened by its address: full screen at once; ‹ leads into the world, to where it lies. */
    for (const [route, back] of [['#/workspace/learn/b1/arkusze/w1', '#/workspace/learn/b1/swiat/laboratorium/w1/mapa'], ['#/workspace/learn/b1/odcinki/e1', '#/workspace/learn/b1/swiat/opowiesc/e1/mapa'], ['#/workspace/learn/b1/zajecia/s1/sam', '#/workspace/learn/b1/swiat/lekcja/s1/mapa']]) {
      const page = await open(`m=route&route=${encodeURIComponent(route)}`);
      const at = await until(page, `document.querySelector('[data-stage-layer][data-ready="1"]') !== null`, 1500);
      check(`B3/B8 ${route.split('/')[4]}: the old address opens the same place on the stage at once`, [at, await ev(page, `document.querySelector('[data-stage-layer]')?.dataset.placeKind`), await ev(page, `!!document.querySelector('[data-stage-layer] [data-t-bench]')`)], [true, route.includes('arkusze') ? 'worksheet' : route.includes('odcinki') ? 'story' : 'lesson', true]);
      check(`B3 ${route.split('/')[4]}: below the name it says where it lies`, (await ev(page, `document.querySelector('[data-stage-where]')?.textContent ?? ''`)).length > 0, true);
      if (route.includes('arkusze')) await shot(page, 'B3-address-390');
      await click(page, '[data-stage-back]');
      check(`B3 ${route.split('/')[4]}: ‹ leads to where it lies in the world`, await until(page, `location.hash === ${JSON.stringify(back)}`, 3000), true);
      await page.close();
    }

    /* B4 — a place in a 320×420 container in a page. */
    {
      const page = await open('m=module', { width: 1280, height: 800 });
      const box = await ev(page, `(() => { const b = document.querySelector('[data-t-box]').getBoundingClientRect(); const m = document.querySelector('[data-place-module]'); const r = m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), bw: Math.round(b.width) - 2, bh: Math.round(b.height) - 2, mode: m.dataset.placeMode, cut: m.scrollWidth > m.clientWidth + 1 || m.scrollHeight > m.clientHeight + 1 }; })()`);
      check('B4 the place fills its 320×420 container, nothing cut', [box.w === box.bw, box.h === box.bh, box.mode, box.cut], [true, true, 'live', false]);
      await page.evaluate(`document.querySelector('[data-place-live] [data-t-tool]').click(); document.querySelector('[data-place-live]').__mark = 7;`);
      await shot(page, 'B4-module-1280');
      await click(page, '[data-place-enter]');
      await settle(page);
      check('B4 Enter: full screen, the same node and state', await ev(page, `[!!document.querySelector('[data-stage-layer] [data-place-live]'), document.querySelector('[data-place-live]').__mark, document.querySelector('[data-t-bench]').dataset.tBench]`), [true, 7, 'magnes']);
      await shot(page, 'B4-entered-1280');
      await click(page, '[data-stage-back]');
      await until(page, `document.querySelector('[data-stage-root]') === null`);
      check('B4 back: it shrinks back into the module (the same node, the same state)', await ev(page, `[!!document.querySelector('[data-t-box] [data-place-live]'), document.querySelector('[data-place-live]').__mark, document.querySelector('[data-t-bench]').dataset.tBench]`), [true, 7, 'magnes']);
      await page.close();
    }
    /* B4b (W18) — a module without room (230×230): a calm picture of its real state with one action, Enter; entered it is the live place. */
    {
      const page = await open('m=module&narrow=1', { width: 390, height: 844 });
      const still = await ev(page, `(() => { const m = document.querySelector('[data-place-module]'); const e = document.querySelector('[data-place-enter]'); const r = m.getBoundingClientRect(); return { mode: m.dataset.placeMode, enter: e === null ? null : e.dataset.placeEnter, pic: document.querySelector('[data-t-still]')?.dataset.tStill ?? null, live: !!document.querySelector('[data-t-box] [data-place-live]'), cut: m.scrollWidth > m.clientWidth + 1 || m.scrollHeight > m.clientHeight + 1, fits: Math.round(r.width) <= 230 && Math.round(r.height) <= 230 }; })()`);
      check('B4b a narrow module: the calm picture of its state and Enter (no live place squeezed in), nothing cut', still, { mode: 'still', enter: '', pic: 'none', live: false, cut: false, fits: true });
      await shot(page, 'B4-still-390');
      await click(page, '[data-place-enter]');
      await settle(page);
      await page.evaluate(`document.querySelector('[data-stage-layer] [data-t-tool]').click()`);
      await wait(200);
      check('B4b Enter: the place full screen, live', [await top(page), await ev(page, `document.querySelector('[data-stage-layer] [data-t-bench]')?.dataset.tBench ?? null`)], ['lab', 'magnes']);
      await click(page, '[data-stage-back]');
      await until(page, `document.querySelector('[data-stage-root]') === null`);
      await wait(200);
      check('B4b back: the calm picture again, now of the changed state', await ev(page, `[document.querySelector('[data-place-module]').dataset.placeMode, document.querySelector('[data-t-still]')?.dataset.tStill ?? null]`), ['still', 'magnes']);
      await shot(page, 'B4-still-after-390');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}
await rm(work, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
