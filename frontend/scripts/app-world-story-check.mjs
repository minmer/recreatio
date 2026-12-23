/**
 * 2026-12-23 (STORY, documentation/cogita-workspaces/WORKBENCH-ORDER.md C.3–C.6, ledger W5, W6, W8, W19, W20) — THE PLACES PLAY IN
 * THE MAP, without a browser (the drive with pictures is `world-stage-drive.mjs`, part "story"):
 *   1. the fixture world (`fixtures/world-story.json`, synthetic and neutral) imports through the app's own import without a warning:
 *      four towers in a row (Voltage → Current → Resistor → Capacitor), Capacitor's path with two slides, a story with a person, a
 *      ruin laboratory with a bench task (the shipped kit "electronics") and a plain one;
 *   2. a path is played on its road and ends at its tower;
 *   3. the story's scenes stand where their steps say: Voltage, Current, Current (the question stands where the picture was), the
 *      laboratory ("Now you." is the author's text in the data — no code says it);
 *   4. a leg: the scene gives way and comes back in ≤ 400 ms each, she travels ≤ 1.2 s with full motion; reduced: soft changes and a
 *      cut; off: nothing moves; a tap ends a leg at once (W19);
 *   5. she leads her story: hers first among the walkers, where a tower lies on her way, the share of a leg by the motion setting,
 *      where she stands half way and at its end; a laboratory beside her way: she steps off it to its door (no jump after);
 *   6. the stage: a story, lesson or path entered with the camera approaches; contest and class never fly; reduced soft; off none;
 *   7. a defence goes tower by tower in the map's order (what is learnt first comes first), questions of no tower last;
 *   8. the laboratory's stage from its tasks: 0 → 5 → 10, never down, stored only when it rises.
 *
 *   node scripts/app-world-story-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-story-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { memoryBase } from '${app}cogita/memoryBase';
export { worldInputOf, placeKindsOf } from '${app}cogita/worldmap/wmInput';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export * from '${app}cogita/worldmap/play/storyWalk';
export { episodesOf, episodeFlowOf, walkModelOf } from '${app}cogita/episode/episodeLib';
export { alongTo, doorOf, ledWalkers, legPath, legShare, walkerAt } from '${app}cogita/worldmap/map3d/m3Walkers';
export { APPROACH_MS, changeOf, SOFT_MS, STEP_MS, TRAVEL_MS } from '${app}ui/stage/stageModel';
export { labStagesFor } from '${app}cogita/worldmap/model/labStage';
export { readWorksheet } from '${app}cogita/layers/layers';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == 1. the fixture ===================================================================================================================== */
const doc = JSON.parse(await readFile('scripts/fixtures/world-story.json', 'utf8'));
const made = await M.memoryBase(doc, { libraryId: 'wstory00-0000-4000-8000-000000000001', areaId: 'wstory-area' });
check('1 the fixture imports through the app import', 'error' in made ? made.error : 'ok', 'ok');
if ('error' in made) { console.log(`\n${passed} passed, ${failed + 1} failed`); process.exit(1); }
const { lib } = made;
check('1 … without a warning', made.warnings, []);
const ids = new Map();
for (const e of lib.store.all()) { const r = e.data?._ref; if (typeof r === 'string' && r !== '') ids.set(`@${r}`, e.id); }
const id = (ref) => ids.get(ref) ?? `?${ref}`;
const refOf = new Map([...ids].map(([r, i]) => [i, r]));
const { cards, context } = await lib.cards('world-story');
const view = lib.docs('view').find((d) => d.data?.landscape?.style === 'world');
const input = M.worldInputOf(lib, cards, { placeKinds: view === undefined ? [] : M.placeKindsOf(view.data) });
const world = M.readWorld(input);
const towers = ['@wst/t/voltage', '@wst/t/current', '@wst/t/resistor', '@wst/t/capacitor'];
check('1 four towers, in the order they are learnt (Voltage → Current → Resistor → Capacitor)', world.order.map((x) => refOf.get(x) ?? x), towers);
const labDoc = lib.docs('worksheet')[0];
const labId = labDoc?.id ?? '?lab';
const bench = context.find((c) => c.answer?.form === 'interactive');
check('1 the ruin laboratory: one worksheet, a bench task on the shipped kit (build: close the circuit) beside a plain question',
  [lib.docs('worksheet').length, bench?.answer?.sceneTask?.kind ?? null, JSON.stringify(bench?.answer ?? {}).includes('electronics'), M.readWorksheet(labId, labDoc?.data).phases.flatMap((p) => p.tasks.map((t) => t.title))],
  [1, 'build', true, ['Close the circuit', 'Fill it up']]);

/* == 2. a path on its road ============================================================================================================== */
const lines = M.linesOf(world, input.flows);
const capFlow = input.flows.find((f) => f.name === 'Capacitor');
const capSection = [...lines.sections.values()].find((s) => s.line === capFlow?.id && s.kind !== 'return');
check('2 Capacitor\'s path: two slides on its road, which ends at its tower — where one stands when it is over',
  [capSection?.slides ?? null, capSection === undefined ? null : M.pathEnd(capSection)], [2, { kind: 'tower', id: id('@wst/t/capacitor') }]);
check('2 a path to every tower', towers.map((t) => [...lines.sections.values()].some((s) => s.to === id(t))), [true, true, true, true]);

/* == 3. the story's scenes ============================================================================================================== */
const eps = M.episodesOf(lib);
const ep = eps[0];
const flow = ep === undefined ? null : M.episodeFlowOf(lib, ep);
const model = ep === undefined || flow === null ? null : M.walkModelOf(lib, ep, flow);
const isLab = (x) => lib.docs('worksheet').some((d) => d.id === x);
const along = model === null ? [] : M.scenesAlong(['sc1', 'sc2', 'q1', 'sc3'], model.linksOf, (x) => world.places.has(x), isLab);
check('3 one story with a person; its scenes stand at Voltage, Current, Current (the question where the picture was), the laboratory',
  [eps.length, ep?.name, along.map((p) => (p === null ? null : `${p.kind}:${p.kind === 'lab' ? 'lab' : refOf.get(p.id)}`))],
  [1, "Mia's circuit", ['tower:@wst/t/voltage', 'tower:@wst/t/current', 'tower:@wst/t/current', 'lab:lab']]);
check('3 between two scenes at one place nobody walks; to another place one leg', [M.samePlace(along[1], along[2]), M.samePlace(along[2], along[3]), M.samePlace(null, null)], [true, false, true]);
const nowYou = lib.store.all().find((e) => e.data?._ref === 'wst/s/now-you');
const srcFiles = async (dir) => (await readdir(dir, { withFileTypes: true })).flatMap((d) => (d.isDirectory() ? [] : [join(dir, d.name)]));
const walk = async (dir) => { const out = []; for (const d of await readdir(dir, { withFileTypes: true })) { const p = join(dir, d.name); if (d.isDirectory()) out.push(...await walk(p)); else if (/\.(ts|tsx|json)$/.test(d.name)) out.push(p); } return out; };
const codeFiles = [...await walk('src/app'), ...await srcFiles('src/locales/pl'), ...await srcFiles('src/locales/en'), ...await srcFiles('src/locales/de')];
let saidInCode = 0;
for (const f of codeFiles) if ((await readFile(f, 'utf8')).includes('Now you.')) saidInCode += 1;
check('3 "Now you." is the author\'s text in the data, never code', [JSON.stringify(nowYou?.data ?? {}).includes('Now you.'), saidInCode], [true, 0]);

/* == 4. a leg ============================================================================================================================ */
const full = M.legTiming('full');
check('4 full motion: the scene gives way ≤ 400 ms, she travels ≤ 1.2 s (what the camera\'s flight takes, never more), the next scene ≤ 400 ms',
  [full.out <= 400, full.travel <= 1200, full.travel === M.TRAVEL_MS, full.in <= 400, M.legTiming('full', 640).travel, M.legTiming('full', 5000).travel, full.soft], [true, true, true, true, 640, M.TRAVEL_MS, false]);
check('4 reduced motion: two soft changes and a cut; off: nothing moves', [M.legTiming('reduced'), M.legTiming('off'), M.legMs(M.legTiming('off'))],
  [{ out: M.SOFT_MS, travel: 0, in: M.SOFT_MS, soft: true }, { out: 0, travel: 0, in: 0, soft: false }, 0]);
const t0 = 1000;
check('4 a leg goes out, travels, comes in, is done', [100, 500, 1600, 2000].map((d) => M.legPhase(full, t0, t0 + d)), ['out', 'travel', 'in', 'done']);
check('4 every tap skips: a tap ends the leg at once, whatever part it is in (W19)', [M.legPhase(full, t0, t0 + 120, t0 + 120), M.legPhase(full, t0, t0 + 700, t0 + 600), M.legPhase(full, t0, t0 + 500, t0 + 900)], ['done', 'done', 'travel']);

/* == 5. she leads her story ============================================================================================================= */
const pts = [0, 0, 100, 0, 100, 100];
const walker = (k) => ({ key: k, id: k, colour: [1, 2, 3], points: pts });
const lead = { from: M.alongTo(pts, 0, 0), to: M.alongTo(pts, 100, 50), t0: 5000, ms: 1000 };
const led = M.ledWalkers([walker('a'), walker('b'), walker('c')], 'b', lead);
check('5 where a tower lies on her way; hers first among the walkers (a crowded view never leaves her out), only she leads',
  [lead.from, lead.to, led.map((w) => w.id), led.map((w) => w.lead !== undefined)], [0, 150, ['b', 'a', 'c'], [true, false, false]]);
check('5 her story closed: nobody leads any more', M.ledWalkers(led, null, null).map((w) => w.lead !== undefined), [false, false, false]);
check('5 the share of a leg: half way at half time (full motion), at once without full motion',
  [M.legShare(lead, 5500, 'full'), M.legShare(lead, 6000, 'full'), M.legShare(lead, 5100, 'reduced'), M.legShare(lead, 5100, 'off')],
  [{ k: 0.5, walking: true }, { k: 1, walking: false }, { k: 1, walking: false }, { k: 1, walking: false }]);
/* She walks BESIDE the road (WALKER_SIDE, 44 units): near the road's point at that distance, far from the other two. */
const roadAt = { 0: [0, 0], 75: [75, 0], 150: [100, 50] };
const at = (now, motion) => { const p = M.walkerAt(led[0], now, motion); const near = Object.entries(roadAt).filter(([, [x, y]]) => Math.hypot(p.x - x, p.y - y) <= 50).map(([d]) => Number(d)); return [near, p.step === -1 ? 'stands' : 'walks']; };
check('5 where she is: setting off at the scene, half way along the road, at the next scene standing; reduced: already there',
  [at(5000, 'full'), at(5500, 'full'), at(6000, 'full'), at(5500, 'reduced')], [[[0], 'walks'], [[75], 'walks'], [[150], 'stands'], [[150], 'stands']]);
/* A laboratory beside her way (her way runs through the towers only): the leg's ground goes from where she stands, beside her way,
   and off it to the laboratory's door; she stands there, and the next leg starts there (no jump). */
const door = M.doorOf({ x: 100, y: 220 }, 100, 120, 76);
const path = M.legPath(pts, { x: 5, y: 7 }, 0, 150, door);
const offLeg = { ...walker('b'), lead: { from: 0, to: 150, t0: 0, ms: 1000, path } };
const stand = (now, motion) => { const p = M.walkerAt(offLeg, now, motion); return [Math.round(p.x), Math.round(p.y), p.step === -1 ? 'stands' : 'walks']; };
check('5 a laboratory beside her way: its door faces her way (null where her way passes it); the leg starts where she stands and ends at the door',
  [door, M.doorOf({ x: 0, y: 0 }, 50, 0, 76), path.slice(0, 2), path.slice(-2), path.length, stand(0, 'full'), stand(500, 'full')[2], stand(1000, 'full'), stand(10, 'reduced')],
  [{ x: 100, y: 144 }, null, [5, 7], [100, 144], 2 + 2 * Math.ceil(150 / 12) + 2, [5, 7, 'walks'], 'walks', [100, 144, 'stands'], [100, 144, 'stands']]);

/* == 6. the stage ======================================================================================================================== */
const ch = (kind, motion, place, opts) => M.changeOf(kind, motion, place, opts);
check('6 touching her (or entering a lesson, walking a path): the camera goes down first, then the place grows',
  [ch('enter', 'full', 'story', { camera: true }), ch('enter', 'full', 'lesson', { camera: true }), ch('enter', 'full', 'path', { camera: true })].map((c) => [c.style, c.ms]),
  [['approach', M.APPROACH_MS + M.STEP_MS], ['approach', M.APPROACH_MS + M.STEP_MS], ['approach', M.APPROACH_MS + M.STEP_MS]]);
check('6 from a list (no camera): the place grows out of what was touched',
  [ch('enter', 'full', 'story', { from: true }), ch('enter', 'full', 'story', { from: false })].map((c) => [c.style, c.ms]), [['grow', M.STEP_MS], ['fade', M.STEP_MS]]);
check('6 contest and class never fly (time counts); reduced: soft; off: none',
  [ch('enter', 'full', 'contest', { camera: true }), ch('enter', 'full', 'class', { camera: true }), ch('enter', 'reduced', 'story', { camera: true }), ch('enter', 'off', 'story', { camera: true })].map((c) => [c.style, c.ms]),
  [['fade', M.SOFT_MS], ['fade', M.SOFT_MS], ['fade', M.SOFT_MS], ['none', 0]]);
check('6 the laboratory: approach by default, soft by the setting', [ch('enter', 'full', 'lab', {}).style, ch('enter', 'full', 'lab', { labApproach: 'soft' }).style], ['approach', 'fade']);

/* == 7. a defence ======================================================================================================================== */
const core = cards.filter((c) => (world.cardPlaces.get(c.key)?.length ?? 0) > 0).map((c) => c.key);
const stops = M.defenceOrder([...core].reverse(), (k) => world.cardPlaces.get(k)?.[0], world.order);
check('7 a defence goes tower by tower, what is learnt first comes first (whatever order the questions came in)', stops.map((s) => refOf.get(s.tower) ?? s.tower), towers);
check('7 every due question is asked once, at its tower', [stops.reduce((n, s) => n + s.cards.length, 0), core.length, stops.every((s) => s.cards.every((k) => world.cardPlaces.get(k)?.[0] === s.tower))], [core.length, core.length, true]);
const loose = M.defenceOrder(['x', core[0], 'y'], (k) => (k === 'x' || k === 'y' ? undefined : world.cardPlaces.get(k)?.[0]), world.order);
check('7 questions of no tower are asked last, where one stands', loose.map((s) => [s.tower === null ? null : 'tower', s.cards.length]), [['tower', 1], [null, 2]]);

/* == 8. the laboratory's stage ========================================================================================================== */
const labTasks = [{ id: labId, tasks: M.readWorksheet(labId, labDoc?.data).phases.flatMap((p) => p.tasks.map((t) => ({ id: t.id }))) }];
const stageOf = (pos, values) => { const r = M.labStagesFor({ labs: labTasks, position: (k) => (k === `worksheet:${labId}` ? pos : undefined), values }); return [r.stages.get(labId), Object.values(r.write)]; };
check('8 a ruin at first; one of two tasks finished → stage 5 (stored); both → 10; kept 5 never goes down',
  [stageOf(undefined, {}), stageOf({ visited: ['t2'] }, {}), stageOf({ visited: ['t1', 't2'] }, {}), stageOf(undefined, { [`~labstage.${labId}`]: 5 }), stageOf({ visited: ['t2'] }, { [`~labstage.${labId}`]: 5 })],
  [[0, []], [5, [5]], [10, [10]], [5, []], [5, []]]);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
