/**
 * 2026-12-27 (0164) — WHAT THE MAP COSTS ON THIS DEVICE (`worldmap/wmTelemetry.ts`, `telemetry/reports.ts`).
 *   pure     the spread of times, the covered time, the problem named for a load and for moving, families of browsers, the counting
 *            on the page; every field sent stands in the service's list (`MapTelemetry.cs`)
 *   browser  the real map (`harness/mapStart.tsx`, the whole page): one report of the load with its phases, one of moving when the page
 *            is hidden, "crash" from a page that died; no cookie, and nothing that could name a person or a base
 *
 *   node scripts/app-wm-telemetry-check.mjs      (NO_BROWSER=1: the browser part is skipped)
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
let passed = 0;
const fails = [];
const ok = (cond, name, detail) => { if (cond) { passed += 1; console.log(`ok   ${name}`); } else { fails.push(name); console.error(`FAIL ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`); } };
const work = mkdtempSync(join(tmpdir(), 'wm-tel-'));

/* -- Pure ------------------------------------------------------------------------------------------------------------------------ */
writeFileSync(join(work, 'entry.ts'), `export * from '${FE}/src/app/cogita/worldmap/wmTelemetry.ts';\nexport * from '${FE}/src/app/telemetry/reports.ts';\nexport * from '${FE}/src/app/core/steps.ts';\nexport * from '${FE}/src/app/cogita/worldmap/map3d/m3Pace.ts';\n`);
await build({ entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'tel.mjs'), logLevel: 'error', jsx: 'automatic',
  nodePaths: [`${FE}/node_modules`], loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false }) } });
const T = await import(pathToFileURL(join(work, 'tel.mjs')).href);
ok(T.spread([]) === null && T.spread([10, 20, 30, 40]).max === 40 && T.spread([10, 20, 30, 40]).avg === 25, 'the spread of times');
ok(T.covered([[0, 10], [5, 20], [30, 40], [31, 32]]) === 30, 'times beside each other count once');
const phases = { world: 1000, map: 6000, progress: 200, draw: 900 };
ok(T.loadProblem({ totalMs: 8100, sinceOpenMs: 9000, phases }) === 'slow-map', 'the longest phase is the problem');
ok(T.loadProblem({ totalMs: 1500, sinceOpenMs: 12000, phases: { world: 900 } }) === 'slow-app', 'the start of the app is the problem');
ok(T.loadProblem({ totalMs: 1500, sinceOpenMs: 2500, phases }) === 'none', 'a fast load has none');
ok(T.moveProblem({ frameP95: 140 }) === 'slow-frames' && T.moveProblem({ drawP95: 80 }) === 'slow-drawing' && T.moveProblem({ longMax: 900 }) === 'blocked' && T.moveProblem({ frameP95: 20 }) === 'none', 'what makes moving hard');
const fam = T.familyOf('Mozilla/5.0 (Linux; Android 13; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', true);
ok(fam.os === 'Android 13' && fam.browser === 'Chrome 140', 'families, never the model of the phone', fam);
const r = (id, visit, kind, problem, body) => ({ id, at: '', visit, kind, problem, body });
const some = [r(1, 'a', 'load', 'slow-map', { os: 'iOS 17', totalMs: 9000 }), r(2, 'a', 'move', 'none', { os: 'iOS 17', frameP95: 30 }), r(3, 'b', 'load', 'none', { os: 'Windows', totalMs: 1000 })];
ok(T.problemsOf(some)[0].problem === 'slow-map' && T.problemsOf(some).at(-1).problem === 'none', 'problems before what went well');
ok(T.devicesOf(some)[0].device === 'iOS 17' && T.devicesOf(some)[0].frameP95 === 30, 'devices with troubles first');
/* Which work blocked the page. */
const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
T.step('outer', () => { busy(20); T.step('inner', () => busy(30)); });
const steps = T.takeSteps(performance.now());
ok(steps.length === 2 && steps[0].name === 'inner' && steps[1].self < 28 && T.takeSteps(1e12).length === 0, 'a named calculation inside another is counted once', steps);
const bl = T.blamed([{ at: 100, ms: 900 }, { at: 3000, ms: 100 }], [{ name: 'island', from: 150, self: 600 }, { name: 'cards', from: 3010, self: 40 }, { name: 'cards', from: 3055, self: 30 }, { name: 'free', from: 2000, self: 50 }]);
ok(JSON.stringify(bl) === '{"by":["island 600 ms","cards 70 ms x2"],"other":330}', 'the blocking tasks by name, and what no name explains', bl);
const sn = (s) => T.scriptName(s, 'https://recreatio.pl');
ok(sn({ sourceURL: 'https://recreatio.pl/assets/m3Gl-ab.js?x=1', sourceCharPosition: 1234, sourceFunctionName: 'frame', invoker: 'FrameRequestCallback', invokerType: 'user-callback' }) === 'm3Gl-ab.js:1234 frame FrameRequestCallback'
  && sn({ sourceURL: 'https://other.example/a/secret.js', invoker: 'DIV#anna.onclick', invokerType: 'event-listener' }) === 'foreign click'
  && sn({ sourceURL: 'https://recreatio.pl/assets/a.js', sourceCharPosition: 5, invoker: 'SubtleCrypto.decrypt.then', invokerType: 'resolve-promise' }) === 'a.js:5 SubtleCrypto.decrypt.then'
  && sn({ sourceURL: '', invoker: 'https://other.example/x', invokerType: 'classic-script' }) === 'page classic-script', 'program files by name, no addresses and no elements');
const pace = new T.FramePace();
for (let i = 0; i < 7; i += 1) pace.feed(150);
ok(pace.step === 0 && pace.feed(150) && pace.step === 1, 'eight slow pictures: fewer pixels');
for (let i = 0; i < 39; i += 1) pace.feed(20);
ok(pace.step === 1 && pace.feed(20) && pace.step === 0, 'forty quick pictures in a row: one step back up');
for (let i = 0; i < 8; i += 1) pace.feed(150);
for (let i = 0; i < 200; i += 1) pace.feed(12);
ok(pace.step === 1, 'too slow again up there: down, and no second try on this page');
{ const q = new T.FramePace(3, 3); for (let i = 0; i < 200; i += 1) q.feed(12); ok(q.step === 3, 'what the device failed at is never tried within the page'); }
{ const l = new T.LateFrames(); l.next({ from: 0, free: 5, to: 100 }); l.ran(20, 90); const a = l.next({ from: 100, free: 104, to: 250 }); l.ran(98, 240); const b = l.next({ from: 250, free: 255, to: 266 }), c = l.next(null), d = l.next(null);
  ok(a === null && b === 150 && c === 16 && d === null, 'a picture that waited for the work of the page says nothing about the chip; one whose own drawing took long does', [a, b, c, d]); l.stop(); }
for (let i = 0; i < 40; i += 1) pace.feed(150);
ok(pace.step === T.PACE_MOST && T.pacedDpr(2, 0, true) === 2 && T.pacedDpr(1.25, 2, false) === 0.75 && T.pacedDpr(2, 3, true) === 1, 'at most three steps');
{ const q = new T.FramePace(); ok(!q.feed(450) && !q.feed(450) && !q.feed(450) && q.feed(450), 'four are enough when they took more than a second'); }
{ const q = new T.FramePace(); for (let i = 0; i < 40; i += 1) q.feed(i % 8 === 0 ? 900 : 17); ok(q.step === 0, 'single long pictures do not lower it'); }
ok(T.stepFor([0.25, 3], [0.6, 4], 2, 1.25) === 0 && T.stepFor([0.25, 12], [0.6, 60], 1.5, 1.25) > 0 && T.stepFor([0.25, 100], [0.6, 500], 1.5, 1.25) === T.PACE_MOST, 'two small pictures tell how large one may be');
ok(Math.abs(T.msFor([0.25, 10], [0.5, 40], 1) - 160) < 0.01, 'the time grows with the pixels');
{ const q = new T.FramePace(1); q.atLeast(3); q.atLeast(0); ok(q.step === 3, 'the measure only lowers'); }
const p2 = new T.Pace('x', 5); busy(12); ok(p2.due() === false, 'nothing to give way to outside a browser');
const service = new Set([...readFileSync(`${FE}/../backend/Api/Cogita/MapTelemetry.cs`, 'utf8').split('Keys = new(')[1].split('};')[0].matchAll(/"([A-Za-z0-9]+)"/g)].map((m) => m[1]));

/* -- The real map ---------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null || process.env.NO_BROWSER === '1') console.log('SKIP the browser part');
else {
  const real = (p) => JSON.stringify(`${FE}/src/app/${p}`);
  writeFileSync(join(work, 'wmInputStub.ts'), `export * from ${real('cogita/worldmap/wmInput.ts')};\nexport const worldInputOf = () => (globalThis as any).__wmInput;\n`);
  writeFileSync(join(work, 'pageBaseStub.ts'), `export * from ${real('cogita/pageBase.ts')};\nexport function usePageBase() { return (globalThis as any).__pageBase; }\n`);
  writeFileSync(join(work, 'pageLearnerStub.ts'), `export * from ${real('cogita/pageLearner.tsx')};\nexport function usePageLearner() { return { learner: null, as: 'local', ready: true, name: null, problem: null }; }\n`);
  writeFileSync(join(work, 'pageRewardsStub.ts'), `export * from ${real('cogita/pageRewards.ts')};\nexport function usePageRewards() { return null; }\n`);
  const pre = `(function(){try{localStorage.setItem("cg-wm-invite","0");localStorage.setItem("wm-telemetry","on");}catch(e){}window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};
    window.__sent=[];var was=window.fetch;window.fetch=function(u,o){if(String(u).indexOf("/telemetry/map")>=0){window.__sent.push({body:JSON.parse(o.body),cred:o.credentials,type:o.headers["Content-Type"],keep:o.keepalive});return Promise.resolve(new Response(null,{status:204}));}return was.apply(this,arguments);};})()`;
  /* Devices that fail in the ways the reports told (`?break=`): `aa` one colour with smoothed edges only, `blank` always one colour, `lost` the
     context taken away while the first map makes its programs, `link` a program of the first map that fails without a word. */
  const broken = `(function(){var q=new URLSearchParams(location.search);try{if(!q.has("again")){localStorage.removeItem("cg-wm-tried");localStorage.removeItem("cg-wm-pace");}}catch(e){}if(q.has("feel"))window.__m3Pace=true;q=q.get("break");if(!q)return;var maps=0,gc=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(k,a){if(k==="webgl2"&&window.__refuse)return null;var c=gc.apply(this,arguments),el=this;if(k!=="webgl2"||!c||c.__seen||!a||!("premultipliedAlpha" in a))return c;c.__seen=1;maps+=1;var first=maps===1,smooth=a.antialias===true;
      if(q==="aa"||q==="blank"){var rp=c.readPixels;c.readPixels=function(x,y,w,h,f,t,p){rp.apply(c,arguments);if(q==="blank"||smooth){p[0]=p[1]=p[2]=0;p[3]=255}}}
      if(q==="lostall"){var gr=c.getProgramParameter,off=false;c.getProgramParameter=function(p,n){if(n!==c.LINK_STATUS)return gr.apply(c,arguments);if(!off){off=true;window.__refuse=true;c.getExtension("WEBGL_lose_context").loseContext()}return false};c.getProgramInfoLog=c.getShaderInfoLog=function(){return""}}
      if(q==="link"&&first){var gp=c.getProgramParameter;c.getProgramParameter=function(p,n){return n===c.LINK_STATUS?false:gp.apply(c,arguments)};c.getProgramInfoLog=c.getShaderInfoLog=function(){return""}}
      if(q==="lost"&&first){var gq=c.getProgramParameter,gone=false;c.getProgramParameter=function(p,n){if(n!==c.LINK_STATUS)return gq.apply(c,arguments);if(!gone){gone=true;c.getExtension("WEBGL_lose_context").loseContext()}return false};c.getProgramInfoLog=c.getShaderInfoLog=function(){return""}}
      return c}})();`;
  const page = await buildPage(join(work, 'out'), 'mapstart', `${FE}/scripts/harness/mapStart.tsx`, {
    alias: [[/^\.\/wmInput$/, join(work, 'wmInputStub.ts')], [/worksheet\/LayerLinks$/, `${FE}/scripts/harness/stubLayers.ts`], [/(^|\/)pageBase$/, join(work, 'pageBaseStub.ts')],
      [/(^|\/)pageLearner$/, join(work, 'pageLearnerStub.ts')], [/(^|\/)pageRewards$/, join(work, 'pageRewardsStub.ts')]],
    pre: `${pre};\n${broken}`, body: 'margin:0;padding:0'
  });
  const b = await launch({ page, width: 1280, height: 800 });
  const sentNow = async () => JSON.parse(await b.eval('JSON.stringify(window.__sent)'));
  /* One part alone: `node … load`, `broken` or `again` (without a word: all of them). */
  const part = (name) => process.argv[2] === undefined || process.argv[2] === name;
  try {
    if (part('load')) {
    await b.open('mode=whole&kind=view');
    ok(await b.until('window.__sent.some((x) => x.body.kind === "load")', 40000), 'the load is told once the map stands', await sentNow());
    const load = (await sentNow()).find((x) => x.body.kind === 'load');
    const f = load?.body ?? {};
    console.log(JSON.stringify(f));
    ok(load?.cred === 'omit' && load?.type === 'text/plain' && load?.keep === true, 'without cookies, without a question beforehand', load);
    ok(f.totalMs > 0 && f.sinceOpenMs >= f.totalMs - 50 && f.buildMs > 0 && f.towers > 0 && f.mode !== undefined && f.gpu !== undefined && f.beforeMs >= 0 && typeof (f.heavy1 ?? f.early1) === 'string', 'the load: its time, the build, the size, the picture, the device', f);
    /* Moved with the wheel, then hidden. */
    for (let i = 0; i < 25; i += 1) { await b.wheel(640, 400, i % 10 < 5 ? 120 : -120); await b.sleep(60); }
    await b.drag(640, 300, 500);
    await b.sleep(800);
    await b.eval(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); true`);
    await b.until('window.__sent.some((x) => x.body.kind === "move")', 5000);
    const all = await sentNow();
    const move = all.find((x) => x.body.kind === 'move')?.body;
    ok(move !== undefined && ((move.frames ?? 0) + (move.draws ?? 0)) > 0 && move.seconds > 0 && move.problem !== undefined, 'moving is told when the page is hidden', all.map((x) => x.body));
    console.log(JSON.stringify(move));
    ok(all.filter((x) => x.body.kind === 'load').length === 1, 'one report of one load');
    const keys = new Set(all.flatMap((x) => Object.keys(x.body)));
    ok([...keys].every((k) => ['visit', 'kind', 'problem'].includes(k) || service.has(k)), 'the service knows every field', [...keys].filter((k) => !service.has(k)));
    ok(await b.eval('sessionStorage.getItem("wm-telemetry-open") === null'), 'a page that is left leaves no mark of a crash');
    }
    await b.size(560, 420, false);
    if (part('broken')) for (const [how, problem, mode] of [['aa', 'gl-blank', 'full'], ['link', 'gl-compile', 'full'], ['lost', 'gl-lost', 'full'], ['blank', 'gl-blank,gl-blank-plain', 'simple']]) {
      await b.open(`mode=whole&kind=view&break=${how}`);
      await b.until('window.__sent.some((x) => x.body.kind === "load")', 30000);
      const got = (await sentNow()).map((x) => x.body);
      const load2 = got.find((x) => x.kind === 'load');
      ok(got.filter((x) => x.kind === 'error').map((x) => x.problem).join() === problem && load2?.mode === mode && (mode === 'simple' || (load2.plain === true && load2.samples === 0)),
        `a device that fails (${how}): tried once more, then ${mode === 'full' ? 'the 3D map stands' : 'the simple map'}`, got.map((x) => [x.kind, x.problem, x.detail, x.mode, x.plain, x.samples]));
    }
    /* 2026-12-27 — the Android tablet: the context goes while the programs are made, and this page is given none any more. Each next page
       begins gentler, the fourth with the simple map at once; a choice in the menu tries again from the start. */
    if (part('again')) {
    for (const [n, want, errors, tried] of [[1, 'lost', 2, 1], [2, 'lost', 2, 2], [3, 'lost', 2, 3], [4, 'lost', 0, 3]]) {
      await b.open(`mode=whole&kind=view&break=lostall${n === 1 ? '' : '&again=1'}`);
      await b.until('window.__sent.some((x) => x.body.kind === "load")', 30000);
      const got = (await sentNow()).map((x) => x.body);
      const l = got.find((x) => x.kind === 'load'), kept = await b.eval('localStorage.getItem("cg-wm-tried")');
      ok(got.filter((x) => x.kind === 'error').length === errors && l?.mode === 'simple' && l?.notice === want && String(kept).startsWith(`${tried}@`),
        `no graphics any more after a loss, opening ${n}: ${errors === 0 ? 'the simple map at once' : 'the simple map, gentler the next time'}`, [kept, got.map((x) => [x.kind, x.problem, x.detail, x.mode, x.notice, x.plain])]);
    }
    await b.open('mode=whole&kind=view&again=1');
    await b.until('window.__sent.some((x) => x.body.kind === "load")', 30000);
    ok((await sentNow()).find((x) => x.body.kind === 'load')?.body.mode === 'simple', 'given up: also when the device could again');
    await b.eval('localStorage.setItem("cg-wm-tried", "2@" + Date.now()); true');
    await b.open('mode=whole&kind=view&again=1');
    await b.until('window.__sent.some((x) => x.body.kind === "load")', 30000);
    if (process.env.SHOT) await b.shot(process.env.SHOT);
    { const l = (await sentNow()).find((x) => x.body.kind === 'load')?.body; ok(l?.mode === 'full' && l.plain === true && l.samples === 0 && l.pace === 3, 'the third way: plain and with the fewest pixels, and it stands', l); }
    }
    if (part('load')) {
    /* The small pictures before the first one: this software drawing is slow, so it begins with fewer pixels, and still stands. */
    await b.size(1280, 800, false);
    await b.open('mode=whole&kind=view&feel=1');
    await b.until('window.__sent.some((x) => x.body.kind === "load")', 40000);
    { const l = (await sentNow()).find((x) => x.body.kind === 'load')?.body; console.log('feel', JSON.stringify([l?.mode, l?.pace, l?.firstFrameMs, l?.canvasW])); ok(l?.mode === 'full' && l.pace > 0, 'a slow device is measured before the first large picture', l); }
    /* A page that died: its mark is still there when the next one loads. */
    await b.eval('Storage.prototype.removeItem = () => undefined; sessionStorage.setItem("wm-telemetry-open", "stands"); true');
    await b.open('mode=whole&kind=view');
    ok(await b.until('window.__sent.some((x) => x.body.kind === "crash" && x.body.problem === "crash-map")', 30000), 'a page that died is told by the next one', await sentNow());
    }
  } finally { await b.close(); }
}
try { rmSync(work, { recursive: true, force: true }); } catch { /* the browser still holds it */ }
console.log(`${passed} passed, ${fails.length} failed`);
process.exit(fails.length > 0 ? 1 : 0);
