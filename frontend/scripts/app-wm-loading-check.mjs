/**
 * 2026-12-19 — THE WORLD SCREEN'S LOADING LAYER (`worldmap/worldLoad.ts`, `WorldLoading.tsx`, the gate in `WorldLandscape.tsx`).
 *
 * Without a browser (pure):
 *   1. the four phases in their order and their rules: the map waits for the questions, the progress is read in only with the map,
 *      the picture only after the map; real fractions where counted, none otherwise; a failure names its phase;
 *   2. the gate (`allDone`) stays closed until every phase is done or not needed;
 *   3. the session: no layer for loads under 300 ms, a hand-over between levels stays one session (never a second delay or flash),
 *      a finished load starts a new session (the second visit), measured phase times;
 *   4. the review offered while loading counts what the map counts: `worldDue` = the union of every tower's `dueOf`, a variant group once.
 * In a browser (headless Edge/Chrome; the real WorldScreen → WorldLandscape on synthetic worlds, `harness/loading.tsx`):
 *   5. phase order in the real path, the gate closed (map inert, no invitation) until all four are done, then open at once — and
 *      never a question how to open the map (2026-12-22, order M5: the world screen opens the map on the stage, no grey veil);
 *   6. the review appears only once the progress and the map are in, with the map's own count (the host's `data-world-due`, the menu's
 *      „Do powtórki (N)") and the run asks exactly that many; loading goes on behind the review (the gate opens during it); answering
 *      and leaving shows the already-loaded map at once (same canvas, no layer) with the answers in it (fewer due);
 *   7. a fast load shows no layer at all; the second visit has no layer for what is still in memory;
 *   8. errors: a failed phase (store, questions, progress, the map's program) says so and its retry goes on.
 *
 *   node scripts/app-wm-loading-check.mjs        (NO_BROWSER=1: the browser part is skipped; SHOTS=<dir>: screenshots)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildLoading } from './harness/build.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- The pure parts ---------------------------------------------------------------------------------------------------------- */
const workspace = await mkdtemp(join(tmpdir(), 'app-wm-loading-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worldmap/worldLoad';
export { worldDue, dueOf, dueCount } from '${app}cogita/worldmap/wmViews';
export { gospelsShaped, fakeLearner } from '${app}cogita/worldmap/wmFixtures';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { stateOf } from '${app}cogita/worldmap/wmState';
`);
await build({ entryPoints: { e: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

const F = M.NO_FACTS;
const st = (facts) => M.phasesOf(facts).map((p) => `${p.id}:${p.status}`);
const loadedStore = { loaded: true, opening: null, failed: null, entries: 1226 };
check('1 the phases in order: world, map, progress, draw', M.phasesOf(F).map((p) => p.id), ['world', 'map', 'progress', 'draw']);
check('1 at the very start: the world loads, the rest waits', st(F), ['world:now', 'map:wait', 'progress:wait', 'draw:wait']);
check('1 opening the entries is counted (a real fraction)', M.phasesOf({ ...F, store: { ...F.store, opening: { step: 'open', done: 300, total: 1200 } } })[0].fraction, 0.25);
check('1 fetching has no fraction (an indeterminate bar)', M.phasesOf({ ...F, store: { ...F.store, opening: { step: 'fetch', done: 0, total: 0 } } })[0].fraction, null);
check('1 entries open, questions in the making: world still now', st({ ...F, store: loadedStore, cards: 'busy', code: 'busy' }).slice(0, 2), ['world:now', 'map:now']);
check('1 the map program loaded but no questions yet: the build waits (line says so)', M.phasesOf({ ...F, store: loadedStore, cards: 'busy', code: 'done' })[1].line.key, 'line.codeDone');
check('1 the progress: answers counted', M.phasesOf({ ...F, learner: { status: 'loading', done: 50, total: 200 } })[2].fraction, 0.25);
check('1 answers in, the map not built: progress still now (read in with the map)', st({ ...F, store: loadedStore, cards: 545, code: 'done', learner: { status: 'ready', answers: 9 } })[2], 'progress:now');
check('1 the picture waits for the map', st({ ...F, draw: 'done' })[3], 'draw:done');
check('1 … and is „now" once the map is built', st({ ...F, store: loadedStore, cards: 545, code: 'done', map: { towers: 117, regions: 4, ms: 90 } })[3], 'draw:now');
check('1 failures name their phase', [st({ ...F, store: { ...F.store, failed: 'x' } })[0], st({ ...F, cards: 'failed' })[0], st({ ...F, code: 'failed' })[1], st({ ...F, map: 'failed' })[1], st({ ...F, learner: { status: 'failed', error: 'x' } })[2]],
  ['world:failed', 'world:failed', 'map:failed', 'map:failed', 'progress:failed']);
const all = { store: loadedStore, cards: 545, code: 'done', map: { towers: 117, regions: 4, ms: 90 }, learner: { status: 'ready', answers: 9 }, model: 'ready', draw: 'done', offline: false };
check('2 everything there: the gate opens', M.allDone(M.phasesOf(all)), true);
check('2 nobody learns here: the progress is not needed', M.allDone(M.phasesOf({ ...all, learner: { status: 'none' } })), true);
for (const [k, v] of [['cards', 'busy'], ['map', 'busy'], ['model', 'wait'], ['draw', 'gpu'], ['draw', 'wait']]) check(`2 the gate stays closed while ${k} = ${v}`, M.allDone(M.phasesOf({ ...all, [k]: v })), false);
check('2 … and while the map program loads', M.allDone(M.phasesOf({ ...all, code: 'busy', map: 'wait' })), false);
check('2 … and while the answers load', M.allDone(M.phasesOf({ ...all, learner: { status: 'loading', done: 1, total: 2 } })), false);
M.resetSessions();
const s0 = M.sessionOf('w', 1000);
check('3 a new session: no layer before 300 ms', [M.layerVisible(s0, 1000 + 299), M.layerVisible(s0, 1000 + 300)], [false, true]);
s0.mounted = 1;
check('3 a hand-over (another level mounts) keeps the session', M.sessionOf('w', 5000) === s0, true);
s0.mounted = 0; s0.lastSeen = 5000;
check('3 … also right after the last level unmounted', M.sessionOf('w', 5500) === s0, true);
check('3 nothing showed it for long: a new session', M.sessionOf('w', 9000) === s0, false);
const s1 = M.sessionOf('w', 9000);
s1.shown = true; s1.mounted = 1;
check('3 once shown, a later mount shows at once (no second delay)', M.layerVisible(s1, 9001), true);
s1.finished = true;
check('3 a finished load: the second visit is a new session (no layer before 300 ms)', [M.sessionOf('w', 9100) !== s1, M.layerVisible(M.sessionOf('w', 9100), 9200)], [true, false]);
const s2 = M.sessionOf('t', 0);
M.notePhases(s2, M.phasesOf({ ...F, store: loadedStore, cards: 'busy' }), 100);
M.notePhases(s2, M.phasesOf({ ...F, store: loadedStore, cards: 545 }), 450);
check('3 measured: the world phase took from first seen „now" to done', M.phaseMs(s2, 'world'), 350);
check('3 … a phase never seen done has no time', M.phaseMs(s2, 'draw'), null);
{
  const c = M.gospelsShaped();
  const world = M.readWorld(c.world);
  const lines = M.linesOf(world, c.world.flows);
  const ids = world.order.slice(0, 50);
  const knowness = Object.fromEntries(ids.flatMap((id, i) => world.places.get(id).cards.map((k) => [k, i % 3 === 0 ? 0.3 : 3])));
  const levels = Object.fromEntries(ids.filter((_, i) => i % 2 === 0).map((id) => [id, 1]));
  const state = M.stateOf(world, lines, M.fakeLearner({ knowness, levels }), { levels: 0, knownShare: 0.8 });
  const due = M.worldDue(state);
  const union = new Set([...world.places.keys()].flatMap((id) => M.dueOf(state, id)));
  check('4 the review counts every due card of the world once (the union of the towers’ „Powtórz")', [due.keys.length, due.count], [union.size, union.size]);
  check('4 … and there is something due in the synthetic state', due.count > 0, true);
  const grouped = M.stateOf(world, lines, { ...M.fakeLearner({ knowness, levels }), unitOf: (k) => k.replace(/\/\d+$/, '') }, { levels: 0, knownShare: 0.8 });
  check('4 a variant group counts once (as the run asks it)', M.worldDue(grouped).count, new Set([...union].map((k) => k.replace(/\/\d+$/, ''))).size);
}

/* -- The browser part ---------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('SKIP browser part (no browser, NO_BROWSER=1)');
  else { failed += 1; console.error('FAIL no browser found (set NO_BROWSER=1 to skip the browser part)'); }
} else {
  const dir = await mkdtemp(join(tmpdir(), 'app-wm-loading-page-'));
  const page = await buildLoading(dir);
  const SHOTS = process.env.SHOTS ?? null;
  if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
  const api = await launch({ page, width: 1280, height: 860 });
  const shot = async (name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); };
  const timeline = async () => JSON.parse(await api.eval('JSON.stringify(window.__lh.timeline)'));
  const at = (tl, what) => tl.find((e) => e.what === what)?.at ?? null;
  const gateOpen = () => api.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);

  /* 5 — the real path, Gospels-shaped world (117 towers), the layer shown. */
  await api.open('w=gospels&store=900&cards=600&code=400&learner=900', 300);
  check('5 the gate opens (Gospels-shaped world)', await gateOpen(), true);
  await api.sleep(800);
  const tl = await timeline();
  console.log('     timeline:', tl.map((e) => `${e.at} ${e.what}`).join(' · '));
  const done = (id) => at(tl, `${id}:done`);
  check('5 the layer became visible (the load takes longer than 300 ms)', at(tl, 'layer:1') !== null && at(tl, 'layer:1') >= 290, true);
  check('5 order: the world before the map, the map before the progress and the picture', [done('world') <= done('map'), done('map') <= done('progress'), done('map') <= done('draw')], [true, true, true]);
  check('5 the gate opens only after all four phases are done', ['world', 'map', 'progress', 'draw'].every((id) => done(id) !== null && done(id) <= at(tl, 'gate:open')), true);
  const samples = JSON.parse(await api.eval('JSON.stringify(window.__lh.gateSamples)'));
  const closed = samples.filter((x) => x[0] === 'closed');
  check('5 while closed the map is inert and nothing invites into it', [closed.length > 0, closed.every((x) => x[1] === true && x[2] === false)], [true, true]);
  check('5 open: the map is usable at once (not inert), on the stage, and no invitation veils it (M5)', await api.eval(`(() => { const h = document.querySelector('[data-world-gate]'); const box = h.querySelector('.cg-wm-inline, .cg-wm-fullview.is-map'); return [box.hasAttribute('inert'), h.closest('[data-stage-layer]')?.dataset.placeKind ?? 'page', document.querySelector('[data-world-invite]') !== null]; })()`), [false, 'map', false]);
  check('5 the layer is gone after its fade', await api.until(`document.querySelector('.cg-wl') === null`, 2000), true);
  await shot('5-open');
  /* 7 — the second visit: the Nauka keeps the questions and the progress; the island is cached. */
  const before = (await timeline()).length;
  await api.eval('window.__lh.learnerBefore = window.__lh.learner');
  const t0 = await api.eval('Math.round(performance.now() - window.__lh.t0)');
  await api.eval('window.__lh.revisit()');
  await api.sleep(400);
  check('7 second visit: the gate opens again', await gateOpen(), true);
  await api.sleep(300);
  const tl2 = (await timeline()).slice(before);
  const t1 = await api.eval('Math.round(performance.now() - window.__lh.t0)');
  console.log(`     second visit (${t1 - t0} ms):`, tl2.map((e) => `${e.at} ${e.what}`).join(' · '));
  const nowAgain = tl2.filter((e) => /:(now)$/.test(e.what)).map((e) => e.what.split(':')[0]);
  const lines2 = tl2.filter((e) => e.what.includes('=')).map((e) => e.what.split('=')[1]);
  check('7 second visit: the world (entries, questions) does not load again', nowAgain.includes('world'), false);
  check('7 second visit: the answers are not loaded again (the same learner, no „answers" line)', [await api.eval('window.__lh.learnerBefore === window.__lh.learner'), lines2.some((l) => /^line\.(answers|answersOpen|opening|copy|fetch|cards)$/.test(l))], [true, false]);
  const shownAgain = tl2.some((e) => e.what === 'layer:1');
  check('7 second visit: no layer, or one only for what really reloads (the map, the picture)', !shownAgain || nowAgain.every((id) => id === 'draw' || id === 'map' || id === 'progress'), true);

  /* 7 — a fast load: no layer at all. */
  /* (The 600-tower world comes last: its software-GL compile keeps the shared GPU process busy, and a page opened right after it waits for a context.) */
  await api.open('w=gospels&store=0&cards=0&code=0&learner=0&gfx=simple', 300);
  check('7 a fast load opens the gate', await gateOpen(), true);
  await api.sleep(600);
  await api.sleep(300);
  const tl3 = await timeline();
  console.log('     fast:', tl3.map((e) => `${e.at} ${e.what}`).join(' · '));
  const fastOpen = at(tl3, 'gate:open'), fastLayer = at(tl3, 'layer:1');
  console.log(`     fast: gate open at ${fastOpen} ms, layer ${fastLayer === null ? 'never shown' : `shown at ${fastLayer} ms`}`);
  check('7 a fast load never shows the layer before 300 ms (under 300 ms: never at all)', fastOpen !== null && (fastLayer === null || (fastLayer >= 290 && fastOpen >= 290)), true);

  /* 8 — errors and their retry. */
  for (const [fail, phase] of [['store', 'world'], ['cards', 'world'], ['progress', 'progress'], ['code', 'map']]) {
    await api.open(`w=gospels&store=300&cards=300&code=300&learner=300&fail=${fail}`, 100);
    const shown = await api.until(`document.querySelector('[data-world-load-phase="${phase}"][data-world-load-status="failed"] [data-world-load-retry]') !== null`, 60000);
    check(`8 fail=${fail}: the ${phase} phase says it failed and offers a retry`, shown, true);
    if (fail === 'progress') await shot('8-error-progress');
    await api.eval(`document.querySelector('[data-world-load-retry="${phase}"]').click()`);
    check(`8 fail=${fail}: after the retry the world loads`, await gateOpen(), true);
  }

  /* Screenshots only: every phase on a slow load (SHOTS=<dir>), one in the dark look. */
  if (SHOTS !== null) {
    await api.open('w=gospels&store=4000&cards=1500&code=2500&learner=3000', 100);
    for (const [phase, name] of [['world', '1-world'], ['map', '2-map'], ['progress', '3-progress']]) {
      if (await api.until(`document.querySelector('[data-world-loading-visible="1"] [data-world-load-phase="${phase}"][data-world-load-status="now"]') !== null`, 30000)) await shot(`${name}`);
    }
    await api.open('w=gospels&store=2500&cards=300&code=200&learner=300&dark=1', 100);
    if (await api.until(`document.querySelector('[data-world-loading="world"][data-world-loading-visible="1"] [data-world-load-fraction]') !== null`, 10000)) await shot('dark-1-world');
  }

  /* 6 — the review while the world loads (a 600-tower world: the 3D map takes long). */
  await api.open('w=600&store=300&cards=300&code=200&learner=300&due=0.6', 300);
  const clicked = await api.until(`(() => { const b = document.querySelector('[data-world-loading-review]'); if (b === null) return false; const h = document.querySelector('[data-world-gate]'); window.__lh.offer = { n: Number(b.dataset.worldLoadingReview), due: Number(h.dataset.worldDue), gate: h.dataset.worldGate, phases: [...document.querySelectorAll('[data-world-load-phase]')].map((e) => e.dataset.worldLoadPhase + ':' + e.dataset.worldLoadStatus), canvas: !!h.querySelector('[data-world-canvas]') }; const c = h.querySelector('[data-world-canvas]'); if (c) c.__harnessMark = 1; b.click(); return true; })()`, 60000);
  const offer = JSON.parse(await api.eval('JSON.stringify(window.__lh.offer ?? null)'));
  console.log('     offer:', JSON.stringify(offer));
  check('6 the review is offered while the world still loads', [clicked, offer?.gate], [true, 'closed']);
  check('6 … only once the map and the progress are in', offer?.phases.filter((p) => /^(world|map|progress):/.test(p)), ['world:done', 'map:done', 'progress:done']);
  check('6 its count is the map’s count (the host’s due)', offer !== null && offer.n > 0 && offer.n === offer.due, true);
  await api.sleep(300);
  check('6 the review runs as its own place, the map stays mounted under it', await api.eval(`[!!document.querySelector('[data-world-running]'), !!document.querySelector('[data-place-kind="map"] [data-world-canvas]'), document.querySelector('[data-place-kind="map"] [data-world-canvas]')?.__harnessMark === 1]`), [true, true, true]);
  const left = await api.eval(`document.querySelector('.cg-ls-run')?.innerText.match(/Zostało (\\d+)/)?.[1] ?? ''`);
  check('6 the run asks exactly that many', Number(left), offer?.n);
  check('6 a small status says the world still loads', await api.eval(`document.querySelector('[data-world-loading-strip]')?.dataset.worldLoadingStrip ?? 'none'`) !== 'none', true);
  const answersBefore = await api.eval('window.__lh.learner.progress.answers.size');
  /* Answer five questions right (the right option says so in the synthetic cards). */
  let answered = 0;
  for (let i = 0; i < 5; i += 1) {
    const ok = await api.until(`(() => { const b = [...document.querySelectorAll('.cg-ls-run button')].find((x) => x.textContent.trim() === 'Dobra odpowiedź'); if (!b) return false; b.click(); return true; })()`, 8000);
    if (!ok) break;
    answered += 1;
    await api.sleep(250);
    await api.eval(`(() => { const b = [...document.querySelectorAll('.cg-ls-run button')].find((x) => /^(Dalej|Następne|Next)/.test(x.textContent.trim())); b?.click(); })()`);
    await api.sleep(250);
  }
  const answersAfter = await api.eval('window.__lh.learner.progress.answers.size');
  check('6 answers given during the review are kept', [answered, answersAfter - answersBefore >= answered && answered > 0], [5, true]);
  check('6 the world finished loading during the review (gate open, the status says so)', await api.until(`document.querySelector('[data-world-loading-strip="ready"]') !== null && document.querySelector('[data-world-gate="open"]') !== null`, 60000), true);
  await shot('6-review-world-ready');
  await api.eval(`document.querySelector('[data-world-loading-go]').click()`);
  await api.sleep(150);
  const back = JSON.parse(await api.eval(`JSON.stringify((() => { const h = document.querySelector('[data-world-gate]'); const c = h.querySelector('[data-world-canvas]'); return { running: !!document.querySelector('[data-world-running]'), layer: !!document.querySelector('.cg-wl'), behind: !!document.querySelector('[data-place-kind="review"]'), same: c?.__harnessMark === 1, due: Number(h.dataset.worldDue), inert: h.querySelector('.cg-wm-inline, .cg-wm-fullview.is-map')?.hasAttribute('inert'), invite: !!document.querySelector('[data-world-invite]') }; })())`));
  console.log('     back:', JSON.stringify(back));
  check('6 leaving the review: the map at once, no layer, no question before it, no second load (the same canvas)', [back.running, back.layer, back.behind, back.same, back.inert, back.invite], [false, false, false, true, false, false]);
  check('6 … with the answers in it (fewer due than offered)', back.due < offer.n && back.due >= offer.n - answered - 2, true);
  await api.eval(`document.querySelector('[data-world-menu]')?.click()`);
  check('6 … and the menu’s „Do powtórki" shows the map’s new count', await api.until(`(document.querySelector('[data-world-mode="due"]')?.textContent ?? '').includes('(${back.due})')`, 3000), true);
  await api.eval(`document.querySelector('[data-world-menu]')?.click()`);
  await shot('6-back-on-map');

  /* 6b — the same with the drawing held (`hold=1`, as on a slow graphics card): the offer stands, the status names the phase, then „ready". */
  const offerShown = `document.querySelector('[data-world-gate="closed"] [data-world-loading-review]') !== null`;
  const strip = () => api.eval(`document.querySelector('[data-world-loading-strip]')?.dataset.worldLoadingStrip ?? 'none'`);
  const clickEl = (sel) => api.eval(`document.querySelector('${sel}').click()`);
  await api.open('w=gospels&store=300&cards=300&code=200&learner=300&gfx=simple&hold=1', 300);
  check('6b drawing held: the review is offered and the gate stays closed', await api.until(offerShown, 60000), true);
  await api.sleep(1500);
  check('6b … still offered later (nothing opens the gate by itself), as the first action of the layer', await api.eval(`[${offerShown}, document.querySelector('[data-world-loading-actions] button')?.hasAttribute('data-world-loading-review')]`), [true, true]);
  await shot('5-review-offered');
  await clickEl('[data-world-loading-review]');
  await api.sleep(400);
  check('6b during the review the status names the phase that still loads', await strip(), 'draw');
  await shot('6-review-while-loading');
  /* 2026-12-22 (order C.5) — the one Back of the stage leaves the review (its own „‹ do mapy" is gone). */
  await clickEl('[data-stage-back]');
  check('6b leaving early: back at the loading layer, the gate still closed, the review offered again', await api.until(offerShown, 5000), true);
  await clickEl('[data-world-loading-review]');
  await api.sleep(300);
  await api.eval('window.__release()');
  check('6b drawn during the review: the status turns to „ready"', await api.until(`document.querySelector('[data-world-loading-strip="ready"]') !== null`, 5000), true);
  await clickEl('[data-world-loading-go]');
  check('6b … and leaving shows the map without the layer', await api.until(`document.querySelector('.cg-wl') === null && document.querySelector(':is(.cg-wm-inline, .cg-wm-fullview.is-map):not([inert]) [data-world-canvas]') !== null`, 5000), true);
  await api.open('w=gospels&store=300&cards=300&code=200&learner=300&gfx=simple&hold=1&due=0', 300);
  const spareShown = await api.until(`document.querySelector('[data-world-loading-spare], [data-world-loading-none-due]') !== null`, 60000);
  check('6b nothing due: no review offered, „na zapas" or a note instead', [spareShown, await api.eval(`document.querySelector('[data-world-loading-review]') === null && document.querySelector('[data-world-gate]').dataset.worldDue === '0'`)], [true, true]);

  /* Phone size: the layer and the review on a small screen. */
  await api.size(390, 844, true);
  await api.open('w=600&store=2500&cards=300&code=200&learner=300', 300);
  await api.until(`document.querySelector('[data-world-load-phase="world"] [data-world-load-fraction]') !== null`, 10000);
  await api.sleep(400);
  await shot('phone-1-world');
  await api.open('w=gospels&store=300&cards=300&code=200&learner=300&gfx=simple&hold=1', 300);
  if (await api.until(offerShown, 60000)) { await api.sleep(400); await shot('phone-2-review-offered'); await clickEl('[data-world-loading-review]'); await api.sleep(400); await shot('phone-3-review-while-loading'); }
  await api.size(1280, 860);
  const problems = api.problems.filter((p) => !/Failed to fetch|NetworkError|ERR_|net::|api\/|404|\(harness\)/.test(p));
  check('no page errors', problems.slice(0, 5), []);
  await api.close();
  await rm(dir, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
