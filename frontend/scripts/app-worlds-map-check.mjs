/**
 * 2026-12-26 — THE MAP OF A GROUP OF WORLDS AND THE WAYS BETWEEN THEM (documentation/COGITA-WORLDS.md, 4b).
 *
 * Without a browser (pure):
 *   1 what the learner has on the map (`hadIn`): from the picture, fallen towers not, towers the map does not know not; not looked up = null
 *   2 the drawing (`groupLand.ts`): an island is never too small for a finger, the coast fits its disc, no name lies on an island or on another name
 *   3 the addresses (`groupPaths.ts`, `parts.ts`, `menu.ts`): there and back, no address that grows, the old site's answer to an unknown word
 *   4 joining and renaming (`groupSave.ts`): an open world never names a closed one; the full list; all worlds renamed together or none
 *   5 the camera of the tab (`cameraKept.ts`)
 * In a browser (headless, `harness/worldsPage.tsx`: the real pages over bases in memory):
 *   6 the page on a phone and on a desktop, 3 and 12 worlds: every island a link of 44 px, the list the same worlds, no page that scrolls
 *     sideways, the one one came from marked, the keyboard; a world this person cannot read is nowhere, not even in the code of the page
 *   7 the panel of the settings: a new group, an existing one, renaming, leaving, who reads the name, the lists
 *   8 the journey: from a world to its group, into another world, out of it back to the map, and home to the same place
 *
 *   node scripts/app-worlds-map-check.mjs [shots-dir]      (NO_BROWSER=1: only the pure part; ONLY=journey: of the browser only 8; GFX=full: 8 on the 3D map)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { madeUpWorld } from './lib/madeUpWorld.mjs';

const work = await mkdtemp(join(tmpdir(), 'app-worlds-map-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(work, 'entry.ts'), `
export * from '${app}cogita/worlds/groups';
export * from '${app}cogita/worlds/groupLayout';
export * from '${app}cogita/worlds/groupLand';
export * from '${app}cogita/worlds/groupPaths';
export * from '${app}cogita/worlds/groupSave';
export * from '${app}cogita/worlds/cameraKept';
export { readNear } from '${app}cogita/worlds/near';
export { heightMapOf } from '${app}cogita/worlds/heightMap';
export { memoryBase } from '${app}cogita/memoryBase';
export { WORLDS_MAX } from '${app}cogita/store';
export * as MENU from '${app}cogita/menu';
export { cogitaTrail } from '${app}cogita/parts';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: work, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(work, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };

/* -- Made-up worlds: a school's group, and one closed world that this person cannot read ------------------------------------------- */

const GROUP = { id: '00000000-0000-7000-9000-000000000001', name: 'Unsere Schule', at: '2026-12-26T00:00:00.000Z' };
/** name, towers, regions, share the learner has (null: not looked up), whom it needs */
const PLAN = [
  ['Physik', 100, 5, 0.25, [1]], ['Mathematik', 140, 6, 0.6, []], ['Chemie', 64, 4, 1, [0, 1]], ['Biologie', 110, 5, 0.1, [2]],
  ['Geschichte Europas', 130, 6, 0.45, []], ['Erdkunde', 48, 3, 0, [4]], ['Musik', 36, 3, null, []], ['Philosophie', 80, 4, 0.8, [4]],
  ['Latein', 90, 4, 0.3, [4]], ['Astronomie', 30, 2, null, [0]], ['Kunst', 24, 2, 0.5, [4]], ['Informatik', 72, 4, 0.05, [1]]
];
const idOf = (k) => `00000000-0000-7000-8000-${String(k + 1).padStart(12, '0')}`;
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
const SECRET = 'Verborgene Welt';
const made = [];
async function world(k) {
  const [name, towers, regions, share, near] = PLAN[k];
  const { doc, facts } = madeUpWorld({
    seed: 100 + k, name, handle: `w${k + 1}`, prefix: `w${k + 1}`, towers, questions: towers + 10, regions, stories: 1, labs: 0, groups: [GROUP],
    worlds: near.map((j) => ({ id: idOf(j), handle: `w${j + 1}`, name: PLAN[j][0] })),
    outer: near.map((j) => ({ handle: `w${j + 1}`, towers: made[j]?.facts.towers ?? ['@x/t0'], questions: [], needs: 0.12 }))
  });
  const base = await m.memoryBase(doc, { libraryId: idOf(k), areaId: AREA });
  assert.equal(base.error, undefined);
  const map = await m.heightMapOf(base.lib);
  return { libraryId: idOf(k), areaId: AREA, name, open: true, settings: base.lib.settingsEntry().data, map, doc, facts, share, base };
}
const wanted = process.env.NO_BROWSER === '1' ? 3 : PLAN.length;
for (const k of [1, 0, ...Array.from({ length: wanted - 2 }, (_, i) => i + 2)]) made[k] = await world(k);
const NOTHING = { v: 1, at: 1, map: ['', 0], seen: '', has: [], asked: [], from: [], in: [] };
for (const w of made) w.picture = w.share === null ? undefined : { ...NOTHING, has: w.map.ids.slice(0, Math.round(w.share * w.map.ids.length)).map((id) => [id, 0]) };
const nearOf = (w) => m.readNear(w, [{ id: 's', kind: 'settings', data: w.settings, updatedAt: '' }], w.map);

/* -- 1. What the learner has ---------------------------------------------------------------------------------------------------- */
{
  const { map } = made[0];
  const now = 2_000_000_000_000;
  const has = [[map.ids[0], 0], [map.ids[1], now / 1000 + 60], [map.ids[2], now / 1000 - 60], ['nowhere', 0]];
  assert.deepEqual([...m.hadIn(map, { ...NOTHING, has }, now)], [0, 1]);
  assert.deepEqual([m.hadIn(map, undefined, now), m.hadIn(null, { ...NOTHING, has }, now), m.hadIn(map, { ...NOTHING }, now)?.size], [null, null, 0]);
  assert.deepEqual([[0, 9], [1, 9], [3, 9], [5, 9], [8, 9], [9, 9], [0, 0]].map(([a, b]) => m.wonOf(a, b)), [0, 1, 1, 2, 3, 4, 0]);
  ok('what the learner has: standing towers of the picture; not looked up is not "none"');
}

/* -- 2. The drawing --------------------------------------------------------------------------------------------------------------- */

const apart = (a, b) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;
for (const n of [1, 3, 12]) {
  if (n > made.length) continue;
  const nears = made.slice(0, n).map(nearOf);
  const needs = m.needsBetween(nears);
  const placed = m.layoutGroup(nears.map((w) => ({ libraryId: w.libraryId, open: w.open, towers: w.map.ids.length })), needs);
  for (const [wide, high] of [[366, 0], [1100, 560]]) {
    const k = m.groupScale(placed, wide, high);
    const by = new Map(nears.map((w) => [w.libraryId, w]));
    const { discs, labels } = m.spread(placed, k, placed.map((p) => ({ name: by.get(p.libraryId).name, small: ['25 von 100'] })), { name: 14, small: 12 });
    if (process.env.SHOW === '1') console.log(n, wide, k, discs[0].r / (placed[0].r * k), discs.map((d) => Math.round(d.r)).join(' '));
    if (n < 12 || wide > 640) assert.ok(discs[0].r <= placed[0].r * k * 1.2, `${n} worlds, ${wide} px: ${discs[0].r / (placed[0].r * k)}`);
    assert.ok(Math.min(...discs.map((d) => d.r)) >= m.LEAST_R - 0.01, `${n} worlds, ${wide} px: ${Math.min(...discs.map((d) => d.r))}`);
    assert.equal(labels.length, n);
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) assert.ok(apart(labels[i].box, labels[j].box), `${n} worlds, ${wide} px: names ${i} and ${j} lie on each other`);
      for (const [j, d] of discs.entries()) if (j !== i) {
        const b = labels[i].box, dx = d.x - Math.max(b.x, Math.min(d.x, b.x + b.w)), dy = d.y - Math.max(b.y, Math.min(d.y, b.y + b.h));
        assert.ok(Math.hypot(dx, dy) >= d.r - 0.5, `${n} worlds, ${wide} px: name ${i} lies on island ${j}`);
      }
    }
    for (const [i, p] of placed.entries()) {
      const w = by.get(p.libraryId);
      const land = m.landOf(w.map, new Set([0, 1]), discs[i].x, discs[i].y, discs[i].r);
      const nums = land.coast.match(/-?\d+(\.\d+)?/g).map(Number);
      for (let q = 0; q + 1 < nums.length; q += 2) assert.ok(Math.hypot(nums[q] - discs[i].x, nums[q + 1] - discs[i].y) <= discs[i].r + 1.5, 'the coast stays in its disc');
    }
  }
}
assert.deepEqual([m.nameLines('Physik'), m.nameLines('Geschichte Europas im Mittelalter').length <= 2, m.landOf(null, null, 0, 0, 40)], [['Physik'], true, null]);
ok('the drawing: islands of a finger\'s size, coasts in their discs, names free of islands and of each other (1, 3, 12 worlds; phone, desktop)');

/* -- 3. The addresses ------------------------------------------------------------------------------------------------------------- */
{
  const [a, b] = [idOf(0), idOf(1)];
  const inside = `#/workspace/learn/${a}/swiat/v1/wieza/t9?z=${encodeURIComponent('page/x?z=y')}`;
  const map = m.groupHash(a, GROUP.id, inside);
  assert.ok(map.startsWith(`#/workspace/learn/${a}/swiaty/${GROUP.id}?z=`));
  assert.equal(m.groupHash(a, GROUP.id, `#/workspace/learn/${a}/nauka`), `#/workspace/learn/${a}/swiaty/${GROUP.id}`);
  const other = m.worldHash(b, map), home = m.worldHash(a, map);
  assert.ok(other.startsWith(`#/workspace/learn/${b}/swiat?z=`) && `#/${decodeURIComponent(other.split('?z=')[1])}` === map, other);
  assert.ok(home.startsWith(`#/workspace/learn/${a}/swiat/v1/wieza/t9?z=`), home);
  /* There and back ten times: no address grows. */
  let at = map;
  for (let i = 0; i < 10; i += 1) at = m.groupHash(a, GROUP.id, m.worldHash(a, at));
  assert.ok(at.length <= map.length, `${at.length} > ${map.length}`);
  const F = { writes: false, leads: false, teaching: false, world: true, rewards: false, stories: 2, labs: 1, flows: 0, classSessions: 0, landscapes: 0, templates: 0, oldEntries: 0, openForMe: 0, groups: 1 };
  const { menuOf, standing, placeOf } = m.MENU;
  assert.equal(menuOf('learn', F).bar.some((e) => e.id === 'worlds'), true);
  assert.equal(menuOf('learn', { ...F, groups: 0 }).bar.some((e) => e.id === 'worlds'), false);
  const phone = standing(menuOf('learn', F), F, 3);
  assert.deepEqual([phone.shown.some((e) => e.id === 'worlds'), phone.rest.some((e) => e.id === 'worlds')], [false, true]);
  assert.deepEqual([placeOf('learn', ['swiaty', GROUP.id], F).trail, placeOf('learn', ['swiaty'], F).entry?.id], [['swiaty', GROUP.id], 'worlds']);
  assert.deepEqual(placeOf('learn', ['swiaty'], { ...F, groups: 0 }).trail, ['swiaty'], 'the address opens also without the entry');
  assert.deepEqual(placeOf('learn', ['ein-unbekanntes-wort'], F).trail, ['swiat'], 'what the old site does with the new word: its first page');
  assert.deepEqual(m.cogitaTrail(['swiaty', 'g'], 'learn'), { part: 'learn', tail: ['swiaty', 'g'] });
  ok('the addresses: the map of the group and back to the same place, nothing grows; the menu has "Worlds" only in a group, on the phone under "More"');
}

/* -- 4. Joining and renaming ------------------------------------------------------------------------------------------------------- */
{
  const w = (id, open, extra = {}) => ({ libraryId: id, areaId: extra.area ?? 'a1', name: id.toUpperCase(), open, known: true, worlds: [], groups: [GROUP], from: [], movedTo: [], sessions: new Set(), map: null, ...extra });
  const nears = [w('pub', true), w('pub2', true, { area: 'a2' }), w('closed', false), w('closed2', false, { area: 'a2' })];
  const names = (l) => l.map((x) => x.id);
  const empty = { groups: [], worlds: [] };
  assert.deepEqual(names(m.joinPatch(empty, { libraryId: 'new', areaId: 'a1', open: true }, GROUP, nears).worlds), ['pub', 'pub2'], 'an open world never names a closed one');
  assert.deepEqual(names(m.joinPatch(empty, { libraryId: 'new', areaId: 'a1', open: false }, GROUP, nears).worlds), ['pub', 'pub2', 'closed'], 'a closed one names what its own readers read');
  assert.equal(m.joinPatch({ groups: [GROUP], worlds: [] }, { libraryId: 'new', areaId: 'a1', open: true }, GROUP, nears), null);
  const full = Array.from({ length: m.WORLDS_MAX - 1 }, (_, i) => ({ id: `f${i}`, handle: `f${i}`, name: 'F' }));
  const near = m.listPatch(full, { libraryId: 'new', areaId: 'a1', open: true }, [GROUP.id], nears);
  assert.deepEqual([near.added, near.left, near.worlds.length], [1, 1, m.WORLDS_MAX], 'a full list says who found no room');

  const bases = made.slice(0, 3).map((x) => x.base);
  const open = async (id) => bases.find((b) => b.writer.libraryId === id)?.writer ?? null;
  const said = () => bases.map((b) => b.writer.settings().groups[0].name);
  const ids = bases.map((b) => b.writer.libraryId);
  const before = JSON.stringify(bases[1].writer.settingsEntry().data.mapHints);
  bases[2].writer.store.failWith = 'nein';
  await assert.rejects(m.renameGroup(ids, { ...GROUP, name: 'Neu', at: '2027' }, open));
  assert.deepEqual(said(), Array(3).fill(GROUP.name), 'one refuses: none is renamed');
  bases[2].writer.store.failWith = null;
  assert.equal(await m.renameGroup([...ids, 'unreadable'], { ...GROUP, name: 'Neu', at: '2027' }, open), 3);
  assert.deepEqual(said(), Array(3).fill('Neu'));
  assert.equal(JSON.stringify(bases[1].writer.settingsEntry().data.mapHints), before, 'the other settings stay');
  assert.equal(await m.renameGroup(ids, { ...GROUP, name: 'Neu', at: '2028' }, open), 0);
  ok('joining and renaming: an open world never names a closed one, a full list says so, all are renamed together or none');
}

/* -- 5. The camera of the tab ------------------------------------------------------------------------------------------------------ */
{
  const cam = { cx: 1, cy: 2, rot: 0, fore: 0.5, spanW: 300, spanH: 200 };
  const box = new Map();
  const store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } };
  const slot = m.cameraSlot('#/workspace/learn/ABC/swiat?z=page');
  assert.deepEqual(slot, { key: 'recreatio:cogita:camera:abc', view: '', starts: true });
  m.keepCamera(slot, cam, store);
  assert.deepEqual(m.keptCamera(slot, store), cam);
  assert.equal(m.keptCamera(m.cameraSlot('#/workspace/learn/abc/swiat/v2'), store), null, 'another view has its own place');
  assert.equal(m.keptCamera(m.cameraSlot('#/workspace/learn/abc/swiat/wieza/t1'), store), null, 'an address that names a tower leads there');
  assert.equal(m.keptCamera(m.cameraSlot('#/workspace/learn/abc/swiat?go=review:r'), store), null);
  assert.deepEqual(['#/p/x', '#/workspace/learn/abc/swiaty/g', '#/workspace/learn/abc/nauka', ''].map(m.cameraSlot), [null, null, null, null]);
  box.set(slot.key, '{"view":"","cam":{"cx":"x"}}');
  assert.equal(m.keptCamera(slot, store), null);
  m.keepCamera(slot, cam, { getItem: () => null, setItem: () => { throw new Error('full'); } });
  ok('the camera of the tab: kept by world and view, only numbers, never against an address that names a thing');
}

if (process.env.NO_BROWSER === '1') { await rm(work, { recursive: true, force: true }); console.log(`\n${passed} passed (no browser)`); process.exit(0); }

/* -- The browser --------------------------------------------------------------------------------------------------------------------- */

const { buildPage } = await import('./harness/build.mjs');
const { launch } = await import('./harness/cdp.mjs');
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const HERE = join(process.cwd(), 'scripts/harness/').replace(/\\/g, '/');
const plain = (w, more = {}) => ({ libraryId: w.libraryId, areaId: w.areaId, name: w.name, open: w.open, settings: w.settings, map: w.map, ...(w.picture === undefined ? {} : { picture: w.picture }), ...more });
/* The closed world: Chemistry needs something of it and names it; the others do not know of it. */
const closed = { ...plain(made[3]), libraryId: '00000000-0000-7000-8000-0000000000ff', name: SECRET, open: false, hidden: true };
const three = made.slice(0, 3).map((w) => plain(w));
three[2] = { ...three[2], settings: { ...three[2].settings, worlds: [...three[2].settings.worlds, { id: closed.libraryId, handle: 'geheim', name: SECRET }] }, map: { ...three[2].map, asks: ['@@geheim:@x/t1'] } };
const outside = { ...plain(made[0]), libraryId: '00000000-0000-7000-8000-0000000000ee', name: 'Eine neue Welt', settings: { handle: 'neu' }, open: true };
const home = made.slice(0, 2).map((w) => plain(w, { doc: w.doc }));
await writeFile(join(work, 'sets.js'), `window.__sets = ${JSON.stringify({ three: [...three, closed], twelve: [...made.map((w) => plain(w)), closed], set: [outside, ...three, closed], home })}; window.__worlds = window.__sets[new URLSearchParams(location.search).get('worlds')];`);
const page = await buildPage(work, 'worlds', join(HERE, 'worldsPage.tsx'), {
  lang: 'de', body: 'margin:0}.wk-app{display:block!important}.wk-main{margin-inline:auto!important',
  alias: [[/(^|\/)near$/, join(HERE, 'stubNear.ts')], [/(^|\/)beside$/, join(HERE, 'stubBeside.ts')]],
  pre: `document.write('<script src="sets.js"></' + 'script>');`
});
const b = await launch({ page, width: 390, height: 844, touch: true });
const J = (x) => JSON.stringify(x);
const GFX = process.env.GFX ?? 'simple';
/** The map is there: the simple one painted, or the 3D one with its first frame. */
const THERE = GFX === 'full' ? `document.querySelector('.cg-wm-m3:not(.is-pending)') !== null` : `document.querySelector('[data-world-canvas]') !== null`;
const url = (query, hash) => `${query}${hash === undefined ? '' : hash}`;
const LEARN = `#/workspace/learn/${idOf(0)}`;
const FACTS = `(() => {
  const r = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.width), Math.round(x.height)]; };
  const isles = [...document.querySelectorAll('[data-group-world]')], rows = [...document.querySelectorAll('[data-group-row]')];
  const sea = document.querySelector('.gm').getBoundingClientRect(), here = document.querySelector('[data-group-world="${idOf(0)}"] .gm-ring')?.getBoundingClientRect();
  return {
    err: document.getElementById('err')?.textContent ?? null, isles: isles.map((e) => e.dataset.groupWorld).sort(), rows: rows.map((e) => e.dataset.groupRow).sort(),
    links: isles.every((e) => (e.getAttribute('href') ?? '').startsWith('#/workspace/learn/') && e.tabIndex === 0), small: [...isles, ...rows].map(r).filter(([w, h]) => w < 44 || h < 44),
    wide: document.documentElement.scrollWidth - window.innerWidth, here: here !== undefined && here.left >= sea.left - 1 && here.right <= sea.right + 1,
    secret: document.documentElement.outerHTML.includes(${J(SECRET)}) && !document.querySelector('#root').outerHTML.includes(${J(SECRET)}) ? 'no' : document.querySelector('#root').outerHTML.includes(${J(SECRET)}) || document.querySelector('#root').outerHTML.includes('0000000000ff') ? 'SEEN' : 'no',
    sum: document.querySelector('[data-group-sum]')?.dataset.groupSum ?? null
  };
})()`;
try {
  if (process.env.ONLY !== 'journey') {
  /* 6 */
  for (const [set, n] of [['three', 3], ['twelve', 12]]) {
    for (const [screen, w, h, phone] of [['phone', 390, 844, true], ['desktop', 1280, 800, false]]) {
      await b.size(w, h, phone);
      for (const dark of [false, true]) {
        await b.open(url(`page=group&worlds=${set}&lang=de${dark ? '&dark=1' : ''}`, `${LEARN}/swiaty`), 300);
        assert.ok(await b.until(`document.querySelector('[data-group-looked="1"] [data-group-world]') !== null || document.getElementById('err') !== null`, 20000), `${set} ${screen}: the page did not come — ${b.problems.join(' | ')}`);
        await b.sleep(250);
        const f = await b.eval(FACTS);
        if (SHOTS !== null) await b.shot(join(SHOTS, `worlds-group-${n}-${screen}-${dark ? 'dark' : 'light'}.png`));
        assert.equal(f.err, null);
        assert.deepEqual([f.isles.length, f.rows], [n, f.isles], `${set} ${screen}`);
        assert.deepEqual([f.links, f.small, f.wide <= 0, f.here, f.secret], [true, [], true, true, 'no'], `${set} ${screen} ${J(f)}`);
      }
    }
  }
  assert.equal(await b.eval(`window.__asked.some((x) => x.endsWith('ff'))`), false, 'nobody even asks for a world this person cannot read');
  ok('the page: 3 and 12 worlds, phone and desktop, light and dark; islands and list are the same worlds, every one a link of 44 px; the closed world is nowhere');

  /* the keyboard: every island and every row by Tab */
  await b.open(url('page=group&worlds=three&lang=en', `${LEARN}/swiaty`), 300);
  await b.until(`document.querySelector('[data-group-looked="1"] [data-group-world]') !== null`, 20000);
  const reached = new Set();
  for (let i = 0; i < 14; i += 1) {
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    reached.add(await b.eval(`(() => { const e = document.activeElement; return e?.dataset?.groupWorld !== undefined ? 'isle ' + e.dataset.groupWorld : e?.dataset?.groupRow !== undefined ? 'row ' + e.dataset.groupRow : ''; })()`));
  }
  reached.delete('');
  assert.equal(reached.size, 6, [...reached].join());
  const spoken = await b.eval(`[...document.querySelectorAll('[data-group-world]')].map((e) => e.getAttribute('aria-label') ?? e.textContent)`);
  assert.ok(spoken.some((x) => x.includes('Physik') && x.includes('25')), J(spoken));
  ok('the keyboard reaches every island and every line; an island says its name and what one has');

  /* 7 */
  await b.size(390, 844, true);
  const IN = `document.querySelector('[data-settings-groups]')`;
  const type = (sel, text) => b.eval(`(() => { const e = document.querySelector(${J(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${J(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const press = (sel) => b.eval(`document.querySelector(${J(sel)}).click()`);
  const NOW = `(() => { const s = window.__libs.get('${outside.libraryId}').settings(); return { groups: (s.groups ?? []).map((g) => g.name), worlds: s.worlds.map((w) => w.name) }; })()`;
  await b.open(url('page=set&worlds=set&lang=de', `#/workspace/knowledge/${outside.libraryId}/ustawienia`), 300);
  assert.ok(await b.until(`document.querySelector('[data-settings-group-pick]') !== null || document.getElementById('err') !== null`, 20000), b.problems.join(' | '));
  assert.equal(await b.eval(`document.getElementById('err')?.textContent ?? null`), null);
  if (SHOTS !== null) await b.shot(join(SHOTS, 'worlds-group-settings-phone-1.png'));
  await type('[data-settings-group-new]', '  Meine   Gruppe ');
  await b.sleep(80);
  await press('[data-settings-group-do]');
  assert.ok(await b.until(`${NOW}.groups.length === 1`));
  assert.deepEqual(await b.eval(NOW), { groups: ['Meine Gruppe'], worlds: [] });
  await b.eval(`(() => { const e = document.querySelector('[data-settings-group-pick]'); e.value = ${J(GROUP.id)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await b.sleep(80);
  await press('[data-settings-group-do]');
  assert.ok(await b.until(`${NOW}.groups.length === 2`));
  assert.deepEqual(await b.eval(NOW), { groups: ['Meine Gruppe', GROUP.name], worlds: ['Physik', 'Mathematik', 'Chemie'] });
  await b.sleep(150);
  assert.equal(await b.eval(`${IN}.outerHTML.includes(${J(SECRET)})`), false);
  assert.equal(await b.eval(`document.querySelectorAll('[data-settings-group="${GROUP.id}"] [data-settings-member]').length`), 4);
  await press(`[data-settings-group="${GROUP.id}"] [data-settings-group-rename]`);
  await b.sleep(80);
  await type('[data-settings-group-name]', 'Schule am Fluss');
  await b.sleep(80);
  if (SHOTS !== null) await b.shot(join(SHOTS, 'worlds-group-settings-phone-2.png'));
  assert.ok(await b.eval(`${IN}.textContent.includes('In 3 Welten dieser Gruppe kannst du nicht schreiben')`));
  await press('[data-settings-group-save]');
  assert.ok(await b.until(`${NOW}.groups.includes('Schule am Fluss') && document.querySelector('[data-settings-group-name]') === null`));
  assert.equal(await b.eval(`document.querySelector('[data-settings-group="${GROUP.id}"] h4').textContent`), 'Schule am Fluss', 'the newest name counts');
  await press('[data-settings-group-leave]');
  assert.ok(await b.until(`${NOW}.groups.length === 1`));
  assert.ok(await b.eval(`document.documentElement.scrollWidth <= window.innerWidth`));
  ok('the settings: a new group, an existing one with its worlds in the list, renaming, leaving; the closed world stays unsaid');

  }

  /* 8 */
  await b.size(390, 844, true);
  await b.open(url('page=home&worlds=home&lang=de&gfx=simple', `${LEARN}/swiat`), 500);
  assert.ok(await b.until(`document.querySelector('[data-world-start-go]') !== null || document.getElementById('err') !== null`, 60000), b.problems.join(' | '));
  assert.equal(await b.eval(`document.getElementById('err')?.textContent ?? null`), null);
  await b.eval(`localStorage.setItem('cg-wm-graphics', ${J(GFX)}); window.__wmGlSoftware = true`);
  await b.eval(`document.querySelector('[data-world-start-go]').click()`);
  assert.ok(await b.until(THERE, 90000), `the map opens ${b.problems.join(' | ')}`);
  await b.sleep(1500);
  await b.eval(`sessionStorage.setItem('recreatio:cogita:camera:${idOf(1)}', '')`);
  /* Closer to the map, so that "the same place" is not simply the whole island. */
  for (let i = 0; i < 6; i += 1) { await b.wheel(195, 420, -240); await b.sleep(60); }
  await b.sleep(900);
  await b.eval(`location.hash = ${J(m.groupHash(idOf(0), GROUP.id, `${LEARN}/swiat`))}`);
  assert.ok(await b.until(`document.querySelector('[data-group-world="${idOf(1)}"]') !== null`, 30000), 'the map of the group');
  const cam = await b.eval(`JSON.parse(sessionStorage.getItem('recreatio:cogita:camera:${idOf(0)}') ?? 'null')`);
  assert.ok(cam !== null && cam.cam.spanW > 0, 'leaving the world kept its camera');
  await b.eval(`document.querySelector('[data-group-row="${idOf(1)}"]').click()`);
  assert.ok(await b.until(`document.querySelector('[data-harness-world="${idOf(1)}"] [data-world-canvas]') !== null || document.querySelector('[data-world-canvas]') !== null`, 60000), 'the other world opens at once');
  assert.ok((await b.eval(`location.hash`)).startsWith(`#/workspace/learn/${idOf(1)}/swiat?z=`));
  await b.sleep(800);
  await b.eval(`history.back()`);
  assert.ok(await b.until(`location.hash.includes('/swiaty/') && document.querySelector('[data-group-world="${idOf(0)}"]') !== null`, 30000), 'back on the map of the group');
  await b.eval(`document.querySelector('[data-group-row="${idOf(0)}"]').click()`);
  assert.ok(await b.until(THERE, 90000), 'home');
  await b.sleep(1800);
  await b.eval(`window.dispatchEvent(new Event('pagehide'))`);
  const again = await b.eval(`JSON.parse(sessionStorage.getItem('recreatio:cogita:camera:${idOf(0)}') ?? 'null')`);
  const near = (x, y, of) => Math.abs(x - y) <= of * 0.03;
  /* The same middle and the same zoom; the frame itself may have another shape (then one of its sides is longer). */
  const zoomed = Math.max(cam.cam.spanW / again.cam.spanW, cam.cam.spanH / again.cam.spanH);
  assert.ok(near(cam.cam.cx, again.cam.cx, cam.cam.spanW) && near(cam.cam.cy, again.cam.cy, cam.cam.spanH) && near(zoomed, 1, 1), `${J(cam)} → ${J(again)}`);
  console.log('     ' + J(await b.eval(`({ w: innerWidth, doc: document.documentElement.scrollWidth, stage: document.querySelector('[data-world-canvas]').clientWidth })`)));
  ok('the journey: world → group → another world → group → home, to the same place of the map');
  assert.deepEqual(b.problems, []);
} finally {
  await b.close();
  await rm(work, { recursive: true, force: true });
}
console.log(`\n${passed} passed`);
process.exit(0);
