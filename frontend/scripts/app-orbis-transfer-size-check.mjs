/**
 * 2026-12-29 — A BIG EARLIER WORLD ON THE PAGE "TAKE INTO ORBIS": 2,000 towers with 20,000 questions, invented and built here (harness/earlierBig.mjs),
 * stored nowhere. First every step alone, then the page in a headless browser: how long, how much, and how long the page ever stood still.
 *
 *   node scripts/app-orbis-transfer-size-check.mjs [towers]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { earlierBig } from './harness/earlierBig.mjs';
import { transferPage } from './harness/transferPage.mjs';

const towers = Number(process.argv[2] ?? 2000), out = mkdtempSync(join(tmpdir(), 'app-orbis-transfer-size-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 900)}\n  want ${JSON.stringify(want)?.slice(0, 900)}`);
};
const doc = earlierBig(towers);

/* -- Every step alone ----------------------------------------------------------------------------------------------------- */
writeFileSync(join(out, 'entry.ts'), `
export { trial } from '${app}orbis/transfer/keep';
export { readEarlier } from '${app}orbis/transfer/read';
export { draft } from '${app}orbis/transfer/map';
export { memoryBase } from '${app}cogita/memoryBase';`);
await build({ entryPoints: [join(out, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'entry.mjs'), loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'http://orbis.test' }) } });
const M = await import(pathToFileURL(join(out, 'entry.mjs')).href);
const took = {};
const time = async (name, work) => { const at = performance.now(); const x = await work(); took[name] = Math.round(performance.now() - at); return x; };
const made = await M.memoryBase(doc, { libraryId: '99999999-9999-4999-8999-999999999999', areaId: 'a' });
if (made.error !== undefined) throw new Error(made.error);
const world = await time('read', () => M.readEarlier(made.lib, doc.name));
const draft = await time('documents', () => M.draft(world));
const tried = await time('plan', () => M.trial(draft));
const goes = Object.fromEntries(draft.report.goes.map((g) => [g.code, g.count]));
check('everything comes along', [goes.towers, goes.questions, goes.groups, goes.slides, goes.regions], [towers, towers * 10, towers * 4, towers * 2, Math.ceil(towers / 50)]);
check('and the import refuses nothing', [tried.errors.slice(0, 3), draft.report.blocks], [[], []]);
console.log(`     ${towers} towers: read ${took.read} ms, documents ${took.documents} ms (${(JSON.stringify(draft.documents).length / 1e6).toFixed(1)} MB in ${draft.documents.length}), plan ${took.plan} ms`);
check('no step grows out of hand (10 s each)', Object.values(took).every((ms) => ms < 10_000));

/* -- The page --------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) console.log('SKIP: no browser');
else {
  const page = await transferPage(out, doc);
  const api = await launch({ page, width: 390, height: 844 });
  const WATCH = 'window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ["longtask"] }); window.__shares = new Set(); setInterval(() => { const p = document.querySelector("[data-tr-share]"); if (p !== null) window.__shares.add(p.value.toFixed(2)); }, 50); 0';
  try {
    await api.size(390, 844, true);
    await api.open('x=1', 0);
    await api.eval(WATCH);
    check('the trial run stands on the page', await api.until('document.querySelector("[data-tr=trial]") !== null', 90_000));
    const shown = await api.eval('({ opened: Math.round(window.__opened), at: Math.round(performance.now()), long: window.__long.filter(([at]) => at >= window.__opened - 5), shares: window.__shares.size, nodes: document.querySelectorAll("*").length })');
    console.log(`     on the page: ${shown.at - shown.opened} ms from the opened world to the report, ${shown.shares} steps of progress, ${shown.nodes} elements; pauses over 100 ms: ${JSON.stringify(shown.long.filter(([, ms]) => ms > 100).map(([at, ms]) => [at - shown.opened, ms]))}`);
    check('progress was to be seen', shown.shares > 5);
    await api.eval('window.__long.length = 0; window.__from = performance.now(); 0');
    await api.eval('document.querySelector("[data-tr-go]").click()');
    check('the real step ends', await api.until('document.querySelector("[data-tr=done]") !== null', 90_000));
    const real = await api.eval('({ ms: Math.round(performance.now() - window.__from), long: window.__long.map(([at, ms]) => [Math.round(at - window.__from), ms]) })');
    console.log(`     the real step: ${real.ms} ms; pauses over 100 ms: ${JSON.stringify(real.long.filter(([, ms]) => ms > 100))}`);
    check('both plans were made beside the page', await api.eval('window.__workers'), 2);
    check('no errors in the console', api.problems, []);
  } finally { api.close(); }
}
console.log(`\norbis-transfer-size: ${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
