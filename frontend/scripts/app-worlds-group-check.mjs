/**
 * 2026-12-26 — GROUPS OF WORLDS AND THEIR MAP (documentation/COGITA-WORLDS.md, 4b), pure:
 *   1. what a world says of its groups (`readGroups`), the newest name, members without additions, joining, renaming, leaving;
 *   2. who needs whom (`needsBetween`): over towers, stories and laboratories, by the names of the world that wrote them;
 *   3. the layout (`layoutGroup`): the same for any order of the input, no overlaps, water between all, whole numbers; worlds everybody reads
 *      lie exactly as if the others were not there; one more world at the end moves nobody; whoever needs each other lies closer; 40 worlds fast.
 *
 *   node scripts/app-worlds-group-check.mjs [--svg=<file>]     draws a made-up group, with the coasts of the height maps, to look at
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { madeUpGroup, random } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-group-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/groups';
export * from '${app}cogita/worlds/groupLayout';
export * from '${app}cogita/worlds/types';
export { heightMapOf } from '${app}cogita/worlds/heightMap';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };

/* -- 1. Groups ------------------------------------------------------------------------------------------------------------------ */

const read = m.readGroups([{ id: ' G1 ', name: '  Nature \n science ', at: '2026-12-01' }, { id: 'g1', name: 'Twice', at: '' }, { id: '', name: 'x' }, { id: 'g2', name: ' ' }, null, { id: 'g3', name: 'Languages' }]);
assert.deepEqual(read, [{ id: 'g1', name: 'Nature science', at: '2026-12-01' }, { id: 'g3', name: 'Languages', at: '' }]);
assert.deepEqual([m.readGroups(undefined), m.readGroups(Array.from({ length: 12 }, (_, i) => ({ id: `g${i}`, name: 'n' }))).length], [[], m.GROUPS_MAX]);
const g = (id, name, at) => ({ id, name, at });
const says = [
  { libraryId: 'b', groups: [g('g1', 'Nature', '2026-12-02')] }, { libraryId: 'a', groups: [g('g1', 'Nature and Numbers', '2026-12-20'), g('g2', 'Art', '1')] },
  { libraryId: 'c', groups: [] }, { libraryId: 'd', groups: [g('g1', 'Of an addition', '2027-01-01')], home: 'a' }
];
assert.deepEqual(m.groupsIn(says), [{ id: 'g2', name: 'Art', members: ['a'] }, { id: 'g1', name: 'Nature and Numbers', members: ['a', 'b'] }]);
assert.deepEqual(m.membersOf('G1', says).map((w) => w.libraryId), ['b', 'a']);
const one = [g('g1', 'Nature', '1')];
assert.deepEqual([m.withGroup(one, g('g1', 'Nature', '2')), m.withGroup(one, g('g1', 'New', '2')), m.withGroup(one, g('g2', 'Art', '2')).length], [null, [g('g1', 'New', '2')], 2]);
assert.equal(m.withGroup(Array.from({ length: m.GROUPS_MAX }, (_, i) => g(`x${i}`, 'x', '')), g('g2', 'Art', '2')), null);
assert.deepEqual(m.withoutGroup(one, 'G1'), []);
{
  /* One world of a group says a moment that never comes: it does not name the group for everybody for ever. A clock a little ahead still counts. */
  const w = (libraryId, name, at) => ({ libraryId, groups: [{ id: 'g', name, at }] }), hour = 3_600_000, iso = (t) => new Date(t).toISOString(), now = Date.now();
  const name = (...worlds) => m.groupsIn(worlds)[0].name;
  assert.deepEqual([name(w('a', 'Ours', iso(now - hour)), w('b', 'Theirs', '9999-12-31T00:00:00.000Z')), name(w('a', 'Ours', iso(now - hour)), w('b', 'Theirs', 'zzz')), name(w('a', 'Ours', iso(now - hour)), w('b', 'Theirs', iso(now + hour)))], ['Ours', 'Ours', 'Theirs']);
}
ok('groups: read, the newest name counts (never one from the future), additions are no members, joining, renaming, leaving');

/* -- 2. Who needs whom ---------------------------------------------------------------------------------------------------------- */

const map = (outer, asks) => ({ v: 2, at: '', count: 0, ids: ['x', 'y'], refs: ['x', 'y'], labels: ['X', 'Y'], xy: [[0, 0], [1, 1]], h: [0, 0], needs: [[], []], outer, proves: [], asks, regions: [], coast: [] });
const needs = m.needsBetween([
  { libraryId: 'A', handle: 'phy', worlds: [{ id: 'B', handle: 'mathe' }, { id: 'Z', handle: 'far' }], map: map([[0, '@@mathe:@x'], [1, '@@mathe:@y'], [1, '@@far:@x'], [1, '@@phy:@x']], ['@@mathe:@z']) },
  { libraryId: 'B', handle: 'mathe', worlds: [], map: map([[0, '@@phy:@x']], []) },
  { libraryId: 'C', handle: 'bio', worlds: [{ id: 'A', handle: 'mathe' }], map: map([[0, '@@mathe:@x']], []) },
  { libraryId: 'D', worlds: [{ id: 'A', handle: 'a' }], map: null }
]);
assert.deepEqual([...needs].map(([k, v]) => [k, [...v]]), [['A', [['B', 3]]], ['C', [['A', 1]]]]);
ok('who needs whom: towers, stories and laboratories, by the names of the world that wrote them');

/* -- 3. The layout -------------------------------------------------------------------------------------------------------------- */

const made = (seed, n) => {
  const r = random(seed);
  const worlds = Array.from({ length: n }, (_, i) => ({ libraryId: `w${String(Math.floor(r() * 1e9)).padStart(9, '0')}-${i}`, open: r() < 0.6, towers: Math.floor(4 + 600 * r() ** 3) }));
  const between = new Map();
  worlds.forEach((w, i) => { if (i > 0 && r() < 0.7) between.set(w.libraryId, new Map([[worlds[Math.floor(r() * i)].libraryId, 1 + Math.floor(r() * 12)]])); });
  return { worlds, between };
};
const shuffled = (list, seed) => { const r = random(seed); return list.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x); };
let least = Infinity, slowest = 0;
for (let seed = 1; seed <= 60; seed += 1) {
  const { worlds, between } = made(seed, 2 + (seed % 39));
  const t0 = performance.now();
  const lies = m.layoutGroup(worlds, between);
  slowest = Math.max(slowest, performance.now() - t0);
  assert.equal(lies.length, worlds.length);
  assert.deepEqual([lies[0].x, lies[0].y], [0, 0]);
  assert.deepEqual(m.layoutGroup(shuffled(worlds, seed + 100), between), lies, 'the order of the input does not matter');
  for (const [i, a] of lies.entries()) {
    assert.ok(Number.isInteger(a.x) && Number.isInteger(a.y) && a.r >= 56);
    for (const b of lies.slice(0, i)) { const water = (Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r) / (a.r + b.r); least = Math.min(least, water); assert.ok(water > 0.33, `water ${water}`); }
  }
  const open = worlds.filter((w) => w.open);
  assert.deepEqual(m.layoutGroup(open, between), lies.slice(0, open.length), 'worlds everybody reads lie as if the others were not there');
  const last = { libraryId: 'zzz', open: false, towers: 0 };
  assert.deepEqual(m.layoutGroup([...worlds, last], between).slice(0, -1), lies, 'one more at the end moves nobody');
}
assert.deepEqual([m.layoutGroup([], new Map()), m.groupBox([])], [[], { x: 0, y: 0, w: 0, h: 0 }]);
assert.deepEqual(m.groupBox([{ libraryId: 'a', x: 0, y: 0, r: 56 }, { libraryId: 'b', x: 200, y: 10, r: 60 }], 10), { x: -66, y: -66, w: 336, h: 146 });
ok(`layout: 60 groups of 2 to 40 worlds, always the same, at least ${least.toFixed(2)} · (R₁ + R₂) of water, whoever everybody reads first; slowest ${slowest.toFixed(1)} ms`);

const twelve = Array.from({ length: 12 }, (_, i) => ({ libraryId: `w${String(i).padStart(2, '0')}`, open: true, towers: 40 }));
const pairs = new Map([['w11', new Map([['w04', 6]])], ['w10', new Map([['w05', 6]])], ['w09', new Map([['w06', 6]])]]);
const gap = (lies, a, b) => { const [p, q] = [a, b].map((id) => lies.find((x) => x.libraryId === id)); return Math.hypot(p.x - q.x, p.y - q.y); };
const [tied, free] = [m.layoutGroup(twelve, pairs), m.layoutGroup(twelve, new Map())];
for (const [a, b] of [['w11', 'w04'], ['w10', 'w05'], ['w09', 'w06']]) assert.ok(gap(tied, a, b) < 1.4 * 1.35 * 2 * tied[0].r && gap(tied, a, b) <= gap(free, a, b), `${a} lies near ${b}: ${gap(tied, a, b)} (without the need ${gap(free, a, b)})`);
const box = m.groupBox(free);
assert.ok(Math.max(box.w, box.h) / Math.min(box.w, box.h) < 1.6, `a group without needs is round: ${box.w} × ${box.h}`);
ok('layout: worlds that need each other are neighbours; without needs the group stays round');

/* -- To look at ----------------------------------------------------------------------------------------------------------------- */

const svg = process.argv.find((a) => a.startsWith('--svg='))?.slice(6);
if (svg !== undefined) {
  const sizes = [130, 24, 60, 12, 40, 90, 24, 8, 30];
  const worlds = [];
  for (const [i, towers] of sizes.entries()) {
    const { doc, facts, id } = madeUpGroup(3, { seed: 20 + i, towers, questions: towers * 2, regions: Math.max(2, Math.round(towers / 14)) })[2];
    const b = await m.memoryBase({ ...doc, name: facts.handle }, { libraryId: `${id}-${i}`, areaId: 'area' });
    worlds.push({ libraryId: `${id}-${i}`, open: i < 6, towers, map: await m.heightMapOf(b.lib) });
  }
  const between = new Map(worlds.flatMap((w, i) => (i === 0 ? [] : [[w.libraryId, new Map([[worlds[[0, 0, 0, 2, 0, 1, 4, 3, 0][i]].libraryId, 1 + (i % 4)]])]])));
  const lies = m.layoutGroup(worlds, between);
  const vb = m.groupBox(lies, 60);
  const path = (ring, f) => { let d = ''; for (let i = 0; i < ring.length; i += 2) { const [x, y] = f(ring[i], ring[i + 1]); d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`; } return `${d}Z`; };
  const parts = lies.map((p) => {
    const w = worlds.find((x) => x.libraryId === p.libraryId);
    const xs = w.map.coast.filter((_, i) => i % 2 === 0), ys = w.map.coast.filter((_, i) => i % 2 === 1);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const far = Math.max(...xs.map((x, i) => Math.hypot(x - cx, ys[i] - cy)));
    const k = (0.92 * p.r) / far;
    const f = (x, y) => [p.x + (x - cx) * k, p.y + (y - cy) * k];
    return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${w.open ? '#cfe3ea' : '#e4dccb'}"/><path d="${path(w.map.coast, f)}" fill="#e9efd9" stroke="#7a8f5a" stroke-width="1.5"/>`
      + w.map.regions.filter((r) => r.ring.length > 0 && r.level === 0).map((r) => `<path d="${path(r.ring, f)}" fill="none" stroke="#a9b98a"/>`).join('')
      + w.map.xy.map(([x, y]) => { const [a, b] = f(x, y); return `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="2.2" fill="#4a5a7a"/>`; }).join('')
      + `<text x="${p.x}" y="${p.y + p.r + 16}" text-anchor="middle" font-size="14" font-family="sans-serif">${w.towers} towers${w.open ? '' : ' (closed)'}</text>`;
  });
  const lines = [...between].flatMap(([a, l]) => [...l].map(([b, n]) => { const [p, q] = [a, b].map((id) => lies.find((x) => x.libraryId === id)); return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="#c08a5a" stroke-width="${n}" opacity=".6"/>`; }));
  await writeFile(svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w}" height="${vb.h}"><rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#f7f7f4"/>${lines.join('')}${parts.join('')}</svg>`);
  console.log(`     drawn: ${svg}`);
}

console.log(`\napp-worlds-group-check: ${passed} passed`);
