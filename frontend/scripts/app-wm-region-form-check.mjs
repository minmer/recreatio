/**
 * 2026-12-26 — HOW A REGION IS BUILT: A CHAIN OR A SET (`src/app/cogita/worldmap/regions/rgForm.ts` and everything that follows it),
 * without a browser, on small synthetic worlds only (invented names):
 *   1. detection: a pure chain of 10 behind one overview stays a chain; a set; 79 % / 80 % / 81 % of the towers on one common direct
 *      prerequisite; an overview inside the region; a written "build" always wins
 *   2. the keys "build" and "base" of `settings.mapHints.regions[]`: read, wrong values named, references with their path
 *   3. the warnings: `regionLoose` (chains only, as before), `regionNoBase`, `regionBaseUnused` (names the towers), `regionChainByOrder`
 *      (asked once, at the innermost region that is one line) — each fires, each is silent where it should be
 *   4. the map: a chain region lies exactly where it lay before (a stored checksum of its places), "build": "chain" moves nothing, a set that
 *      is only detected moves nothing; a written set: its base at the entrance, the others a fan in the order of the list; a base outside; a
 *      large set is cut along its list
 *   5. learning: "Teach me" and the next step take the base first (also outside the region), then the order of the list; an open tower
 *      stays open; a chain as before
 *   6. import: "@name" in "base" is stored as an id, the setup gives both keys back as stored; `world.dimensions` counts chains and sets; cutting the set away
 *      from its base keeps both keys, the base named across
 *   7. the guides: guide-world-map §5d and the text on mapHints in the knowledge-base format (en, de, pl) carry one example of each form,
 *      which the app reads without a complaint, and name the threshold as it is; every guide names the four checks
 *
 *   node scripts/app-wm-region-form-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.BroadcastChannel = undefined;
const workspace = await mkdtemp(join(tmpdir(), 'app-wm-region-form-'));
const APP = resolve('src/app');
await build({
  stdin: {
    contents: `
export * as FORM from './cogita/worldmap/regions/rgForm';
export * as H from './cogita/worldmap/regions/rgHints';
export * as C from './cogita/worldmap/regions/rgChecks';
export * as RG from './cogita/worldmap/regions/rgBuild';
export * as IS from './cogita/worldmap/regions/rgIsland';
export { readWorld } from './cogita/worldmap/wmGraph';
export { linesOf } from './cogita/worldmap/wmLines';
export * as A from './cogita/worldmap/model/advice';
export * as N from './cogita/worldmap/model/nextStep';
export { buildModelWorld } from './cogita/worldmap/model/world';
export { regionsIn } from './cogita/worldmap/model/fromWorld';
export { checkKnowledge } from './importCheck/knowledge';
export { memoryBase } from './cogita/memoryBase';
export { worldChecks } from './cogita/worldChecks';
export { exportCourse, exportSetup } from './cogita/json';
export { planCut } from './cogita/worlds/cut/plan';
export { tryPlan } from './cogita/worlds/cut/tryCut';
`,
    resolveDir: APP, loader: 'ts', sourcefile: 'region-form-entry.ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'x.mjs'), logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [resolve('node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'x.mjs')).href);
await rm(workspace, { recursive: true, force: true });
const { FORM, H, C, RG, IS, A, N } = X;

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const ids = (n, from = 1) => Array.from({ length: n }, (_, i) => `t${i + from}`);
/** t1 needs `first`, every next one the one before. */
const chainOf = (list, first) => Object.fromEntries(list.map((id, i) => [id, i === 0 ? [first].flat() : [list[i - 1]]]));
const allOn = (list, ...bases) => Object.fromEntries(list.map((id) => [id, bases]));
const form = (needs, towers, hint = {}) => { const f = FORM.regionForm(hint, new Set(towers), (id) => needs[id] ?? []); return [f.build, ...f.base]; };

/* -- 1. Detection ------------------------------------------------------------------------------------------------------------ */
{
  const ten = ids(10);
  check('detection: a pure chain of 10 behind one overview stays a chain (they share the overview only transitively)', form({ over: [], ...chainOf(ten, 'over') }, ten), ['chain']);
  check('detection: ten towers side by side on one overview — a set on it', form({ over: [], ...allOn(ten, 'over') }, ten), ['set', 'over']);
  /* 100 towers: `on` of them need the overview, each of the others something of its own outside the region. */
  const mixed = (on) => ({ over: [], ...Object.fromEntries(ids(100).map((id, i) => [id, [i < on ? 'over' : `other${i}`]])) });
  check('detection: 79 % on the overview — a chain; 80 % and 81 % — a set', [79, 80, 81].map((k) => form(mixed(k), ids(100))), [['chain'], ['set', 'over'], ['set', 'over']]);
  check('detection: the threshold is one named constant', FORM.SET_SHARE, 0.8);
  check('detection: enough prerequisites inside go before the shared one (a chain in which every tower also names the overview)', form({ over: [], ...Object.fromEntries(ten.map((id, i) => [id, i === 0 ? ['over'] : ['over', ten[i - 1]]])) }, ten), ['chain']);
  check('detection: the overview inside the region — its links are links inside, so it is a chain until it says "set"',
    [form({ over: [], ...allOn(ten, 'over') }, ['over', ...ten]), form({ over: [], ...allOn(ten, 'over') }, ['over', ...ten], { build: 'set' })], [['chain'], ['set', 'over']]);
  check('detection: nothing shared, nothing inside — a chain (and loose)', form(Object.fromEntries(ten.map((id, i) => [id, [`o${i}`]])), ten), ['chain']);
  check('detection: a few short chains in a set — still a set', form({ over: [], ...allOn(ten, 'over'), t2: ['over', 't1'] }, ten), ['set', 'over']);
  check('written: "chain" over a detected set, "set" over a detected chain', [form({ ...allOn(ten, 'over') }, ten, { build: 'chain' }), form(chainOf(ten, 'over'), ten, { build: 'set' }), form(chainOf(ten, 'over'), ten, { build: 'set', base: ['over'] })], [['chain'], ['set'], ['set', 'over']]);
  check('written: "base" wins over the shared one; without "set" it says nothing', [form(allOn(ten, 'over'), ten, { build: 'set', base: ['x', 'y'] }), form(allOn(ten, 'over'), ten, { base: ['x'] })], [['set', 'x', 'y'], ['set', 'over']]);
}

/* -- 2. The keys ------------------------------------------------------------------------------------------------------------- */
{
  const raw = { regions: [{ name: 'A', towers: ['a'], build: 'SET', base: ['@o', '@o'] }, { name: 'B', towers: ['b'], build: 'chain' }, { name: 'C', towers: ['c'], build: 'flat', base: 'a' }, { name: 'D', towers: ['d'] }] };
  const r = H.readMapHints(raw).regions;
  check('read: "build" in any case, "base" once each or as one string; an unreadable "build" = none; absent stays absent',
    [r[0].build, r[0].base, r[1].build, 'base' in r[1], 'build' in r[2], r[2].base, Object.keys(r[3])], ['set', ['@o'], 'chain', false, false, ['a'], ['name', 'towers', 'areas', 'regions']]);
  check('problems: neither key is unknown; a wrong "build" and a wrong "base" are named with their value',
    H.mapHintsProblems({ regions: [{ name: 'A', towers: ['a'], build: 'set', base: ['b'] }, { name: 'B', build: 'flat' }, { name: 'C', build: 'chain', base: [1] }] }).map((p) => `${p.kind}:${p.key}@${p.where}=${p.value}`),
    ['badValue:build@mapHints.regions[1]=flat', 'badValue:base@mapHints.regions[2]=[1]']);
  const listed = await Promise.all(['en', 'de', 'pl'].map(async (l) => /regions \[([^\]]*)\]/.exec(JSON.parse(await readFile(`src/locales/${l}/cogitaData.json`, 'utf8')).import.mapHints.unknownKey)?.[1].split(', ')));
  check('problems: the message about an unknown key lists every key a region may have', listed.map((keys) => H.mapHintsProblems({ regions: [Object.fromEntries(keys.map((k) => [k, undefined]))] }).filter((p) => p.kind === 'unknownKey').length === 0 && ['question', 'hub', 'build', 'base'].every((k) => keys.includes(k))), [true, true, true]);
  check('references: "base" is asked for a tower, with its path', H.hintRefs({ regions: [{ name: 'A', towers: ['a'], regions: [{ name: 'B', base: ['x', 'y'] }] }] }).filter((x) => x.path.includes('base')).map((x) => [x.ref, x.path, x.want]),
    [['x', 'mapHints.regions[0].regions[0].base[0]', 'tower'], ['y', 'mapHints.regions[0].regions[0].base[1]', 'tower']]);
}

/* -- 3. The warnings --------------------------------------------------------------------------------------------------------- */
const warn = (needs, regions) => {
  const raw = { regions };
  return C.viewChecks({ isTower: (id) => id in needs, needs: (id) => needs[id] ?? [], hints: H.readMapHints(raw), rawHints: raw, label: (id) => '@' + id }).map((w) => ({ code: w.code, path: w.path, message: w.message, ids: w.ids }));
};
const codes = (needs, regions) => warn(needs, regions).map((w) => `${w.code}@${w.path}`);
{
  const ten = ids(10), six = ids(6);
  const flat = { over: [], ...allOn(ten, 'over') };
  const scattered = { ...Object.fromEntries(six.map((id, i) => [id, [`o${i}`]])), ...Object.fromEntries(six.map((_, i) => [`o${i}`, []])) };
  check('regionLoose: six towers that share nothing — as before', warn(scattered, [{ name: 'A', towers: six }]).map((w) => w.message),
    ['Map: the towers of the region "A" (mapHints.regions[0]) hardly need each other — 0 prerequisites inside for 6 towers. A region is a group that is built up together: link the towers that build on each other, or split the region.']);
  check('regionLoose: a detected set has none, no other warning either', codes(flat, [{ name: 'A', towers: ten }]), []);
  check('regionLoose: the same region that says "chain" is loose again', codes(flat, [{ name: 'A', towers: ten, build: 'chain' }]), ['regionLoose@mapHints.regions[0]']);
  check('regionLoose: silent under 5 towers', codes(scattered, [{ name: 'A', towers: six.slice(0, 4) }]), []);
  check('regionNoBase: says "set", shares nothing, names no base', warn(scattered, [{ name: 'A', towers: six, build: 'set' }]).map((w) => w.message),
    ['Map: the region "A" (mapHints.regions[0]) is a set, but its 6 towers share no direct prerequisite and it names no "base". Let them all require one overview tower directly, or name what they stand on in "base".']);
  check('regionNoBase: silent with a common prerequisite, with a base, and for a region of one tower', [
    codes(flat, [{ name: 'A', towers: ten, build: 'set' }]), codes(flat, [{ name: 'A', towers: ten, build: 'set', base: ['over'] }]), codes(scattered, [{ name: 'A', towers: ['t1'], build: 'set' }])
  ], [[], [], []]);
  const half = { root: [], over: ['root'], ...allOn(['t1', 't2', 't3'], 'over'), t4: ['t3'], t5: ['root'], t6: [] };
  check('regionBaseUnused: names the towers that do not stand on the base — through another tower counts', warn(half, [{ name: 'A', towers: six, build: 'set', base: ['over'] }]).map((w) => [w.code, w.message, w.ids]),
    [['regionBaseUnused', 'Map: the region "A" (mapHints.regions[0]) is a set on @over, but these towers do not stand on it: @t5, @t6. Let them require it, directly or through another tower, or take it out of "base".', ['over', 't5', 't6']]]);
  check('regionBaseUnused: the base inside, and what the base itself stands on, are not asked', codes({ root: [], over: ['root'], ...allOn(six, 'over') }, [{ name: 'A', towers: ['root', 'over', ...six], build: 'set', base: ['over'] }]), []);
  check('regionBaseUnused: every named base for itself', warn({ a: [], b: [], ...allOn(['t1', 't2'], 'a', 'b'), t3: ['a'] }, [{ name: 'A', towers: ['t1', 't2', 't3'], build: 'set', base: ['a', 'b'] }]).map((w) => w.ids), [['b', 't3']]);
  check('unknownRef: a base that names nothing — its path, and no regionBaseUnused about it', codes(flat, [{ name: 'A', towers: ten, build: 'set', base: ['nothing'] }]), ['unknownRef@mapHints.regions[0].base[0]']);

  const line = (n) => ({ over: [], ...chainOf(ids(n), 'over') });
  check('regionChainByOrder: 8 towers, each needing only the one before', warn(line(8), [{ name: 'A', towers: ids(8) }]).map((w) => [w.code, w.message, w.ids.length]),
    [['regionChainByOrder', 'Map (a question, no mistake): in the region "A" (mapHints.regions[0]) each of the 8 towers requires exactly the one before it. Is each of these needed for the next, or is it only the order of the source? If only the order: let the towers require the overview and keep the order in the list.', 8]]);
  check('regionChainByOrder: silent under 8 towers; with a second prerequisite; with a fork; for a set', [
    codes(line(7), [{ name: 'A', towers: ids(7) }]), codes({ ...line(8), t5: ['t4', 't2'] }, [{ name: 'A', towers: ids(8) }]),
    codes({ ...line(8), t5: ['t3'] }, [{ name: 'A', towers: ids(8) }]), codes(line(8), [{ name: 'A', towers: ids(8), build: 'set', base: ['over'] }])
  ], [[], [], [], []]);
  check('regionChainByOrder: the overview inside, the order of the list does not matter', codes(line(8), [{ name: 'A', towers: ['over', ...ids(8)].reverse() }]), ['regionChainByOrder@mapHints.regions[0]']);
  check('regionChainByOrder: asked once — at the innermost region that is one line', codes(line(16), [{ name: 'All', regions: [{ name: 'A', towers: ids(8) }, { name: 'B', towers: ids(8, 9) }] }]),
    ['regionChainByOrder@mapHints.regions[0].regions[0]', 'regionChainByOrder@mapHints.regions[0].regions[1]']);
  check('regionChainByOrder: parts too small to ask — asked at the region above', codes(line(8), [{ name: 'All', regions: [{ name: 'A', towers: ids(4) }, { name: 'B', towers: ids(4, 5) }] }]), ['regionChainByOrder@mapHints.regions[0]']);
}

/* -- 4. The map -------------------------------------------------------------------------------------------------------------- */
const worldOf = (needs) => {
  const entries = [], cards = [];
  for (const [id, ns] of Object.entries(needs)) {
    entries.push({ id, kinds: ['t'], label: id, refs: ns.map((to) => ({ field: 'wymaga', to, prerequisite: 'up', structure: 'up' })) });
    for (let i = 0; i < 4; i += 1) { const q = `q/${id}/${i}`; entries.push({ id: q, kinds: ['question'], label: q, refs: [{ field: 'about', to: id }] }); cards.push({ key: q, question: q, about: [id] }); }
  }
  const world = X.readWorld({ entries, cards, flows: [] });
  return { world, lines: X.linesOf(world, []) };
};
const islandOf = (needs, regions) => { const { world, lines } = worldOf(needs); return IS.islandFresh(world, lines, RG.rgInputOf(world, () => undefined, H.readMapHints({ regions })), []); };
const places = (is, towers) => towers.map((id) => is.pos.get(id).slice(0, 2).map((v) => Math.round(v * 100) / 100));
const START = { a: [], b: ['a'], c: ['b'] };
const start = { name: 'Start', towers: ['a', 'b', 'c'] };
/** Do the towers stand round the base in the order of the list, one way round? A step back of up to BACK degrees is allowed: the short
 *  settling at the end moves each tower a little. */
const BACK = 8;
const inFan = (is, base, list) => {
  const o = is.pos.get(base);
  const at = list.map((id) => { const p = is.pos.get(id); return Math.atan2(p[1] - o[1], p[0] - o[0]) * 180 / Math.PI; });
  const steps = at.slice(1).map((v, i) => ((v - at[i] + 540) % 360) - 180);
  return Math.abs(steps.reduce((s, d) => s + d, 0)) > 20 && [1, -1].some((way) => steps.every((d) => d * way >= -BACK));
};
{
  const ten = ids(10);
  const chain = { ...START, over: ['c'], ...chainOf(ten, 'over') };
  const plain = [start, { name: 'Part', towers: ['over', ...ten] }];
  const is = islandOf(chain, plain);
  const sum = createHash('sha256').update(JSON.stringify(places(is, Object.keys(chain)))).digest('hex').slice(0, 16);
  /* Taken from the code before 2026-12-26: a change here means that chains moved. */
  check('map: a chain region lies exactly where it lay before the build forms', sum, 'e93198258195c4d2');
  const said = islandOf(chain, [start, { ...plain[1], build: 'chain' }]);
  check('map: "build": "chain" moves nothing — the same places, the same stored island', [said.hash === is.hash, JSON.stringify([...said.pos]) === JSON.stringify([...is.pos])], [true, true]);

  const twelve = ids(12);
  const inner = { ...START, over: ['c'], ...allOn(twelve, 'over') };
  const part = { name: 'Part', towers: ['over', ...twelve] };
  const loose = islandOf(inner, [start, part]);
  const fan = islandOf(inner, [start, { ...part, build: 'set' }]);
  check('map: a set is only laid out as one when it is written', [loose.map.nodes.get('h:1').set, fan.map.nodes.get('h:1').set?.base], [undefined, ['over']]);
  const detected = islandOf(inner, [{ name: 'Start', towers: ['a', 'b', 'c', 'over'] }, { name: 'Part', towers: twelve }]);
  check('map: a detected set moves nothing (no fan)', detected.map.nodes.get('h:1').set, undefined);
  check('map: a set — no two towers too close, none outside its region, every one on a place of its own', [fan.placement.closePairs, fan.placement.outside, fan.placement.fallback], [0, 0, 0]);
  /* Its base lies at the entrance: nearer to the region it comes from than nearly all the others. */
  const far = (i, id) => { const p = i.pos.get(id), q = i.pos.get('c'); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  check('map: a set — its base stands at the entrance', twelve.filter((id) => far(fan, id) < far(fan, 'over')).length <= 1, true);
  check('map: a set — the others stand round the base in the order of the list', [inFan(fan, 'over', twelve), inFan(loose, 'over', twelve)], [true, false]);
  const back = islandOf(inner, [start, { ...part, towers: ['over', ...[...twelve].reverse()], build: 'set' }]);
  check('map: the order of the list decides, not the names', places(back, [...twelve].reverse()), places(fan, twelve));

  const outer = [{ name: 'Start', towers: ['a', 'b', 'c', 'over'] }, { name: 'Part', towers: twelve, build: 'set', base: ['over'] }];
  const wide = islandOf(inner, outer);
  check('map: the base outside — it stays in its region, the fan opens toward it in the order of the list', [wide.map.leafOf?.get('over') ?? 'h:0', inFan(wide, 'over', twelve), wide.placement.closePairs], ['h:0', true, 0]);

  const thirty = ids(30);
  const big = islandOf({ ...START, over: ['c'], ...allOn(thirty, 'over') }, [start, { name: 'Part', towers: ['over', ...thirty], build: 'set' }]);
  const cut = [...big.map.nodes.values()].filter((n) => n.children.length === 0 && n.key.startsWith('h:1')).map((n) => n.set.order);
  check('map: a large set is cut along its list, every part a set on the same base', [cut.length > 1, cut.flat(), [...big.map.nodes.values()].filter((n) => n.key.startsWith('h:1')).every((n) => n.set.base[0] === 'over')], [true, ['over', ...thirty], true]);
}

/* -- 5. Learning ------------------------------------------------------------------------------------------------------------- */
{
  const list = ['t3', 't1', 't4', 't2', 't5'];
  const needs = { ...START, over: ['c'], ...allOn(ids(5), 'over'), t2: ['over', 't1'] };
  const model = (regions) => { const { world } = worldOf(needs); const map = RG.regionMapOf(RG.rgInputOf(world, () => undefined, H.readMapHints({ regions }))); return X.buildModelWorld({ towers: Object.entries(needs).map(([id, n]) => ({ id, needs: n, groups: [`g-${id}`] })), regions: X.regionsIn(map), cardGroup: new Map() }); };
  const state = (w, won) => ({ now: 1e12, towers: new Map(w.order.map((id) => [id, { id, phase: won.includes(id) ? 'won' : 'never', conquered: won.includes(id), met: won.includes(id), faded: false, warns: false, level: 0, warnsAt: null, fallsAt: null, wonAt: null }])), regions: new Map() });
  const teach = (w, won, region) => A.wholeOf(w, state(w, won), region).towers;
  const next = (w, won, region) => { const s = state(w, won); return N.chapterTower({ world: w, state: s, training: () => [] }, region, { kind: 'towers', state: 'now', towers: w.regions.get(region).towers.filter((t) => !won.includes(t)) }); };
  const known = ['a', 'b', 'c'];

  const inner = model([start, { name: 'Part', towers: ['over', ...list], build: 'set' }]);
  check('Teach me: a set with its base inside — the base, then the list', teach(inner, known, 'h:1'), ['over', 't3', 't1', 't4', 't2', 't5']);
  check('Teach me: the base known — the list alone; a won tower is left out', teach(inner, [...known, 'over', 't1'], 'h:1'), ['t3', 't4', 't2', 't5']);
  const outer = model([{ name: 'Start', towers: ['a', 'b', 'c', 'over'] }, { name: 'Part', towers: list, build: 'set', base: ['over'] }]);
  check('Teach me: the base outside and not known — it comes first, with what it stands on', [teach(outer, ['a'], 'h:1'), teach(outer, known, 'h:1'), teach(outer, [...known, 'over'], 'h:1')], [['b', 'c', 'over', ...list], ['over', ...list], list]);
  const early = model([start, { name: 'Part', towers: ['over', 't2', 't1', 't3', 't4', 't5'], build: 'set' }]);
  check('Teach me: a tower that continues another one never comes before it', teach(early, [...known, 'over'], 'h:1'), ['t1', 't2', 't3', 't4', 't5']);
  const chain = model([start, { name: 'Part', towers: ['over', ...list] }]);
  check('Teach me: without the word "set" as before — by depth, then the order of the world', teach(chain, known, 'h:1'), ['over', 't1', 't3', 't4', 't5', 't2']);

  check('next step: the base first (inside, outside), then the first open tower of the list', [next(inner, known, 'h:1'), next(outer, known, 'h:1'), next(inner, [...known, 'over'], 'h:1'), next(inner, [...known, 'over', 't3'], 'h:1'), next(inner, [...known, 'over', 't3', 't1'], 'h:1')], ['over', 'over', 't3', 't1', 't4']);
  check('next step: what the base outside stands on comes before it', next(outer, ['a'], 'h:1'), 'b');
  const step = { world: outer, state: state(outer, known), chapters: new Map([['h:1', { key: 'h:1', steps: [{ kind: 'towers', state: 'now', towers: list }], labs: [], stories: [], conquered: false, foundationsMissing: true }]]) };
  check('next step: a base in another region — the step names the region where it stands', (({ region, tower }) => [region, tower])(N.chapterStepOf(step, 'h:1')), ['h:0', 'over']);
}

/* -- 6. Import, setup, world.dimensions -------------------------------------------------------------------------------------- */
{
  const kinds = [{ ref: '@f/scena', name: 'Scena', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@f/scena'], multi: true, prerequisite: 'up' }] }];
  const scene = (id, wymaga) => ({ ref: `@f/${id}`, kinds: ['@f/scena'], data: { nazwa: id, wymaga: wymaga.map((x) => `@f/${x}`) } });
  const question = (id) => ({ ref: `@f/q/${id}`, kinds: ['question'], data: { form: 'one', prompt: `${id}?`, options: ['A', 'B'], correct: [0], about: [`@f/${id}`] } });
  const needs = { a: [], b: ['a'], c: ['b'], d: ['c'], over: ['d'], ...allOn(ids(6), 'over') };
  const at = (list) => list.map((id) => `@f/${id}`);
  const course = (second) => ({
    format: 'recreatio.cogita.course', version: 1, name: 'Dwie budowy', kinds, entities: [...Object.entries(needs).map(([id, n]) => scene(id, n)), ...Object.keys(needs).map(question)],
    views: [{ ref: '@f/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@f/scena' } }], landscape: { style: 'world' } }],
    settings: [{ mapHints: { regions: [{ name: 'Wstęp', towers: at(['a', 'b', 'c', 'd', 'over']), build: 'chain' }, { name: 'Część', towers: at(ids(6)), ...second }] } }]
  });
  const doc = course({ build: 'set', base: ['@f/over'] });
  const map = (r) => (r.warnings ?? []).filter((w) => /map|Map/.test(w));
  const good = await X.checkKnowledge(doc);
  check('import: a chain and a set — no error, no word about the map', [good.errors ?? [], map(good)], [[], []]);
  const quiet = await X.checkKnowledge(course({}));
  check('import: the same without the keys — detected, no regionLoose', map(quiet), []);
  const bad = map(await X.checkKnowledge(course({ build: 'flat', base: ['@f/nie-ma'] })));
  check('import: a wrong "build" and an unknown base are named, nothing is stopped', [bad.some((w) => /"flat"|„flat”|flat/.test(w)), bad.some((w) => w.includes('mapHints.regions[1].base[0]'))], [true, true]);

  const made = await X.memoryBase(doc);
  if ('error' in made) throw new Error(made.error);
  const id = (ref) => made.lib.byImportRef(ref, 'entity').id;
  const stored = made.lib.settingsEntry().data.mapHints.regions;
  check('import: "build" and "base" are stored, the base as an id', [stored[0].build, stored[1].build, stored[1].base], ['chain', 'set', [id('f/over')]]);
  const out = X.exportCourse(made.lib, 'x').settings[0].mapHints.regions;
  check('export: both keys come back, the base by its lasting name', [out[0].build, out[1].build, out[1].base], ['chain', 'set', ['@f/over']]);
  const setup = JSON.stringify(await X.exportSetup(made.lib, 'x'));
  check('get_knowledge_setup (the setup snapshot): both keys as stored', [setup.includes('"build":"chain"'), setup.includes('"build":"set","base":["@f/over"]')], [true, true]);
  const handled = await X.memoryBase({ ...doc, settings: [{ ...doc.settings[0], handle: 'whole' }] });
  const plan = await X.planCut(handled.lib, { name: 'Part', handle: 'part', regions: ['h:1'] }, { name: 'Whole', at: '2026-12-26T12:00:00.000Z' });
  const cut = [...(await X.tryPlan([handled.lib], plan, [], Date.parse('2026-12-26T12:01:00.000Z'))).libs.values()].map((l) => l.settingsEntry()?.data).filter((d) => d?.mapHints !== undefined);
  const over = handled.lib.byImportRef('f/over', 'entity').id;
  check('cut: the set goes to a world of its own, its base stays — both worlds keep the keys, the new one names the base across', [plan.refused.length, cut.map((d) => [d.handle, d.mapHints.regions.map((r) => r.build)]), H.readMapHints(cut.find((d) => d.handle === 'part').mapHints).regions[0].base?.map((b) => [b.startsWith('@@whole:'), b.includes(over) || b.includes('f/over')])], [0, [['whole', ['chain', 'set']], ['part', ['set']]], [[true, true]]]);
  const report = X.worldChecks(made.writer ?? made.lib, { cards: (await (made.writer ?? made.lib).cards()).cards });
  check('world.dimensions: counts one chain and one set', /Regions: 1 built as a chain, 1 as a set\.$/.test(report.findings.find((f) => f.code === 'world.dimensions')?.message ?? ''), true);
}

/* -- 7. The guides ----------------------------------------------------------------------------------------------------------- */
{
  const text = async (p) => (await readFile(p, 'utf8')).replace(/\r\n/g, '\n');
  const map = await text('../templates/cogita/weltkarte-AI.md');
  const good = await text('../templates/cogita/dobry-swiat-AI.md');
  const formats = await Promise.all(['en', 'de', 'pl'].map(async (l) => JSON.parse(await readFile(`src/locales/${l}/cogitaDataFormat.json`, 'utf8')).course.head.s19MapHints));
  const written = (raw) => { const [r] = H.readMapHints({ regions: [raw] }).regions; return [r.build, r.base?.length ?? 0, H.mapHintsProblems({ regions: [raw] }).length, (r.base ?? []).every((b) => r.towers.includes(b))]; };
  const examples = [...map.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]).filter((x) => x.includes('"build"')).map((x) => JSON.parse(x).settings.mapHints.regions[0]);
  check('guide-world-map §5d: one example of each form, read without a complaint', examples.map(written), [['chain', 0, 0, true], ['set', 1, 0, true]]);
  check('knowledge-base: the same two examples in every language', formats.map((f) => [...f.matchAll(/\{"name": "[^"]+", "question": "[^"]+", "build"[^}]*\}/g)].map((m) => JSON.stringify(JSON.parse(m[0])))), formats.map(() => examples.map((x) => JSON.stringify(x))));
  check('the guides name the thresholds as they are', [...formats, map].map((f) => f.includes(`${FORM.SET_SHARE * 100} %`) && /0[.,]2 (per tower|je Turm|na wieżę)/.test(f)), [true, true, true, true]);
  check('every guide names the four checks of the build form', [...formats, map, good].map((f) => ['regionLoose', 'regionNoBase', 'regionBaseUnused', 'regionChainByOrder'].filter((c) => !f.includes(c) || !C.VIEW_CHECKS.includes(c))), [[], [], [], [], []]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
