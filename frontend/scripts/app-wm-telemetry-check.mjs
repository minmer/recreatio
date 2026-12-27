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
writeFileSync(join(work, 'entry.ts'), `export * from '${FE}/src/app/cogita/worldmap/wmTelemetry.ts';\nexport * from '${FE}/src/app/telemetry/reports.ts';\n`);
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
  const page = await buildPage(join(work, 'out'), 'mapstart', `${FE}/scripts/harness/mapStart.tsx`, {
    alias: [[/^\.\/wmInput$/, join(work, 'wmInputStub.ts')], [/worksheet\/LayerLinks$/, `${FE}/scripts/harness/stubLayers.ts`], [/(^|\/)pageBase$/, join(work, 'pageBaseStub.ts')],
      [/(^|\/)pageLearner$/, join(work, 'pageLearnerStub.ts')], [/(^|\/)pageRewards$/, join(work, 'pageRewardsStub.ts')]],
    pre, body: 'margin:0;padding:0'
  });
  const b = await launch({ page, width: 1280, height: 800 });
  const sentNow = async () => JSON.parse(await b.eval('JSON.stringify(window.__sent)'));
  try {
    await b.open('mode=whole&kind=view');
    ok(await b.until('window.__sent.some((x) => x.body.kind === "load")', 40000), 'the load is told once the map stands', await sentNow());
    const load = (await sentNow()).find((x) => x.body.kind === 'load');
    const f = load?.body ?? {};
    console.log(JSON.stringify(f));
    ok(load?.cred === 'omit' && load?.type === 'text/plain' && load?.keep === true, 'without cookies, without a question beforehand', load);
    ok(f.totalMs > 0 && f.sinceOpenMs >= f.totalMs - 50 && f.buildMs > 0 && f.towers > 0 && f.mode !== undefined && f.gpu !== undefined, 'the load: its time, the build, the size, the picture, the device', f);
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
    /* A page that died: its mark is still there when the next one loads. */
    await b.eval('Storage.prototype.removeItem = () => undefined; sessionStorage.setItem("wm-telemetry-open", "stands"); true');
    await b.open('mode=whole&kind=view');
    ok(await b.until('window.__sent.some((x) => x.body.kind === "crash" && x.body.problem === "crash-map")', 30000), 'a page that died is told by the next one', await sentNow());
  } finally { await b.close(); }
}
try { rmSync(work, { recursive: true, force: true }); } catch { /* the browser still holds it */ }
console.log(`${passed} passed, ${fails.length} failed`);
if (fails.length > 0) process.exit(1);
