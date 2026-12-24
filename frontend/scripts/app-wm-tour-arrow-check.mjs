/**
 * 2026-12-22 (owner's order, part A; ledger M1–M4) — THE MAP TOUR NEVER OPENS BY ITSELF; A NEW PERSON SEES AN ARROW TO THE HOUSE.
 *
 *   1  a new person (no answer, run, position, value; nothing on the device) → arrow, and no tour starts by itself
 *   2  a person with one stored answer (or run, position, value) → neither arrow nor tour
 *   3  without an account or a link: the device decides — never saw the tour here → arrow; saw it → none
 *   4  while loading, while a class is led or followed, or something runs → no arrow
 *   5  the arrow, once gone, never comes back (the memory survives a full, throwing storage)
 *   6  the house opens the tour in both cases: its buttons carry "tour" for everybody, the Start panel opens without an account,
 *      and no code path starts the tour by itself (source of MapView / WorldLandscape)
 *
 *   node scripts/app-wm-tour-arrow-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const dir = resolve(root, 'src/app/cogita/worldmap');
const workspace = await mkdtemp(join(tmpdir(), 'app-wm-tour-arrow-'));
const out = join(workspace, 'bundle.mjs');
await build({
  stdin: { contents: "export * from './regions/tourArrow'; export * as Seen from './regions/tourSeen';", resolveDir: dir, loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent'
});
const A = await import(pathToFileURL(out).href);

let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { if (cond) { pass += 1; console.log(`  ok   ${name}`); } else { fail += 1; console.log(`  FAIL ${name} ${more}`); } };
const empty = { answers: new Map(), positions: new Map(), runs: new Map(), values: {} };
const base = { loading: false, hasLearner: true, tourSeen: false, arrowGone: false, busy: false };

/* 1 */
ok('1 new person: nothing left behind', A.leftSomething(empty) === false);
ok('1 new person: the arrow stands', A.arrowWanted({ ...base, left: A.leftSomething(empty) }) === true);
/* 2 */
for (const [what, p] of [
  ['an answer', { ...empty, answers: new Map([['k', {}]]) }],
  ['a run', { ...empty, runs: new Map([['r', {}]]) }],
  ['a position', { ...empty, positions: new Map([['f', {}]]) }],
  ['a value (points)', { ...empty, values: { '~points': 3 } }]
]) ok(`2 a person with ${what}: no arrow`, A.arrowWanted({ ...base, left: A.leftSomething(p) }) === false);
/* 3 */
ok('3 no learner, device never saw the tour: arrow', A.arrowWanted({ ...base, hasLearner: false, left: null }) === true);
ok('3 no learner, device saw the tour: none', A.arrowWanted({ ...base, hasLearner: false, left: null, tourSeen: true }) === false);
/* 4 */
ok('4 progress not there yet: none', A.arrowWanted({ ...base, left: A.leftSomething(undefined) }) === false);
ok('4 still loading: none', A.arrowWanted({ ...base, loading: true, left: false }) === false);
ok('4 a class led or followed / something runs: none', A.arrowWanted({ ...base, busy: true, left: false }) === false);
/* 5 */
const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
let cookie = '';
const jar = { get: () => cookie, set: (c) => { cookie = `${cookie}; ${c.split(';')[0]}`; } };
const s1 = A.Seen.tourSeenStore(() => storage, () => jar, A.ARROW_GONE_PREFIX);
ok('5 before: not gone', s1.seen('lib-1') === false);
s1.keep('lib-1');
const s2 = A.Seen.tourSeenStore(() => storage, () => jar, A.ARROW_GONE_PREFIX);
ok('5 gone for good (a new page load)', s2.seen('lib-1') === true && mem.get('cg-wm-arrow:lib-1') === '1');
const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
let c2 = '';
const jar2 = { get: () => c2, set: (c) => { c2 = `${c2}; ${c.split(';')[0]}`; } };
A.Seen.tourSeenStore(() => full, () => jar2, A.ARROW_GONE_PREFIX).keep('lib-2');
ok('5 a full storage: the cookie holds it', A.Seen.tourSeenStore(() => full, () => jar2, A.ARROW_GONE_PREFIX).seen('lib-2') === true);
ok('5 the arrow and the tour have separate marks', A.Seen.tourSeenStore(() => storage, () => jar).seen('lib-1') === false);
/* 6 */
const mapView = await readFile(join(dir, 'regions/MapView.tsx'), 'utf8');
const host = await readFile(join(dir, 'WorldLandscape.tsx'), 'utf8');
ok('6 MapView starts no tour by itself (no timer, no `tour.auto`)', !/tour\.auto|tourWanted\(\)|setTimeout\(\(\) => \{ keepTourSeen/.test(mapView));
ok('6 WorldLandscape gives no `auto` to the tour', !/tour=\{\{ auto/.test(host) && !/tourAuto/.test(host));
ok('6 the Start panel opens for everybody (no account needed)', /case 'start': \{?\s*houseTouched\(\);/.test(mapView) && !/case 'start': if \(!p\.canLearn\) return;/.test(mapView));
ok('6 the house carries the tour button for everybody', /houseButtons[\s\S]{0,400}key: 'tour'[\s\S]{0,120}tourStep\(0\)/.test(mapView));
ok('6 the arrow stands only when the host says so, never over the tour, the open house or a challenge / a talk', /p\.tour\?\.arrow === true && tourAt === null && !startPanel && !covering && <HouseArrow/.test(mapView));
ok('6 touching the house or starting the tour takes the arrow away', (mapView.match(/onArrowGone\?\.\(\)/g) ?? []).length >= 2);

console.log(`\napp-wm-tour-arrow-check: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
